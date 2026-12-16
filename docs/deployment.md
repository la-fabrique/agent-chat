# Deploying Agent Chat

Agent Chat ships as two images. Everything else is the company's own systems, which the chat reaches at the
addresses you give it.

![chat-ui relays /api/ to chat-api, which reaches the agent registry, the agents over AG-UI, PostgreSQL and OpenBao; people and the chat API sign in with Keycloak](../assets/deployment.svg)

## Images

| Image | What it is |
|---|---|
| `ghcr.io/la-fabrique/agent-chat/chat-ui` | the web app, served by nginx, which also relays `/api/` to the chat API |
| `ghcr.io/la-fabrique/agent-chat/chat-api` | the chat API |

Both are `linux/amd64` and always carry the same tags:

| Tag | Points to |
|---|---|
| `1.2.0`, `1.2`, `latest` | a release (`v1.2.0` tag) |
| `main` | the latest commit of `main` that changed the web app or the API, once its checks passed |
| `sha-<commit>` | that commit of `main` |

For a deployment that never moves, use the digest: `ghcr.io/la-fabrique/agent-chat/chat-api@sha256:…`.

## chat-ui

| Variable | Default | |
|---|---|---|
| `OIDC_AUTHORITY` | none, required | Keycloak realm URL as the browser reaches it, e.g. `https://sso.example.com/realms/acme`; without it nginx does not start (`unknown "oidc_authority" variable`) |
| `OIDC_CLIENT_ID` | `chat-ui` | the web app's Keycloak client |
| `CHAT_API_URL` | `http://chat-api:8400` | the chat API's address |

Listens on port 80. nginx resolves `CHAT_API_URL` with the nameservers of the container's `/etc/resolv.conf`, but
ignores its search domains: on Kubernetes, give a full name (`http://chat-api.<namespace>.svc.cluster.local:8400`).

Texts are files under `/usr/share/nginx/html/locales/`: mount a directory there to add a language. The company's own
texts go in `/usr/share/nginx/html/company-locales/<language>.json` (mount that directory): they name the links to
other apps and override any text of the chat with the same key, e.g. `{ "shell": { "otherApps": "Our tools" } }`. A
language without its file uses the chat's texts.

## chat-api

| Variable | Default | |
|---|---|---|
| `KEYCLOAK_ISSUER` | none, required | Keycloak realm URL, identical to the `iss` of the tokens (so, to `OIDC_AUTHORITY`) |
| `CHAT_API_AUDIENCE` | `chat-api` | audience required in people's tokens |
| `CHAT_API_CLIENT_ID` | `chat-api` | the chat API's own Keycloak client |
| `CHAT_API_CLIENT_SECRET` | none, required | its secret |
| `DATABASE_URL` | none, required | `postgres://user:password@host:5432/database` |
| `AGENT_REGISTRY_URL` | none, required | the agent registry API |
| `AGENT_REGISTRY_SCOPE` | `agent-registry` | Keycloak scope the person's token is exchanged for, to read the registry |
| `OPENBAO_URL` | none, required | the vault |
| `OPENBAO_ROLE` | `chat-api` | the vault's JWT role the chat API signs in with |
| `APP_LINKS_FILE` | none | path of the links to other apps file; without it, no link |
| `PORT` | `8400` | |
| `OTEL_*` | | OpenTelemetry export (traces, metrics and logs), see below |

`GET /health` answers 200 once the database answers. The chat API creates and updates its schema (`chat`) itself at
start: its database user needs the right to create a schema and the trusted extension `pg_trgm`, from PostgreSQL's
contrib modules (owning the database is enough).

**Links to other apps.** The bottom of the chat's menu shows links to the company's other apps, each to the people
of its Keycloak groups. Mount a JSON file and point `APP_LINKS_FILE` to it; it is read at start, so restart the chat
API after a change. A faulty link stops the start, naming it.

```json
[
    { "label": { "key": "appLinks.intranet", "fallback": "Intranet" }, "url": "https://intranet.example.com/", "icon": "house" },
    {
        "label": { "key": "appLinks.hrPortal", "fallback": "HR portal" },
        "url": "https://hr.example.com/",
        "icon": "users",
        "newTab": true,
        "groups": ["hr"]
    }
]
```

| Field | | |
|---|---|---|
| `label.key` | required | key of the company's texts (`company-locales/<language>.json`, see chat-ui), translated in the person's language |
| `label.fallback` | | shown when the language has no text for the key; otherwise the key is shown |
| `url` | required | `http` or `https` address |
| `icon` | `link` | [Lucide](https://lucide.dev/icons/) icon name |
| `newTab` | `false` | `true` opens the app in a new tab, otherwise in the chat's tab |
| `groups` | everyone | Keycloak group names, without their path; a person in one of them sees the link. Never empty |

**OpenTelemetry.** The chat API starts with the
[OpenTelemetry auto-instrumentation for Node](https://www.npmjs.com/package/@opentelemetry/auto-instrumentations-node/v/0.83.0),
set through the standard `OTEL_*` variables. Its export is off in the Compose files (`OTEL_SDK_DISABLED=true`). To
turn it on:

| Variable | Value |
|---|---|
| `OTEL_SDK_DISABLED` | `false` |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | the collector, OTLP over HTTP (default `http://localhost:4318`) |
| `OTEL_SERVICE_NAME` | `chat-api` (otherwise `unknown_service:node`) |
| `OTEL_EXPORTER_OTLP_HEADERS` | if the collector asks for a key, e.g. `x-api-key=…` |
| `OTEL_TRACES_EXPORTER`, `OTEL_METRICS_EXPORTER`, `OTEL_LOGS_EXPORTER` | `none` turns that signal off |

It exports:

- traces and metrics of the requests the chat API receives, of its calls to agents, the agent registry, Keycloak and
  OpenBao, and of its PostgreSQL queries;
- its technical logs (the JSON lines it writes on standard output), each with the id of its trace and a severity:
  `ERROR` for a failure, `FATAL` (`chat-api.crashed`) for an error that stops the chat API, at start or later.

On SIGTERM or SIGINT, the chat API logs `chat-api.stopping`, stops taking requests (at most 5 s for those in
progress), sends its logs to the collector (at most 2 s) and exits.

The call to an agent carries the W3C `traceparent` header: an agent that reads it continues the same trace, down to
its LLM calls. Docker Agent does with its `--otel` flag and its own `OTEL_EXPORTER_OTLP_ENDPOINT`
([OpenTelemetry](https://docker.github.io/docker-agent/configuration/opentelemetry/)).

Limits:

- **The browser exports nothing.** A trace starts at the chat API. A failure only the browser sees (network down
  before the chat API, a crash of the page, dictation, a file it cannot read) leaves no trace and no log.
- **An answer to an agent's question starts a new trace.** The agent's run ends on its question; the person's
  answer starts another run, in a trace of its own, not linked to the first.
- **Few logs.** The chat API logs its start, its migrations, each request, and the failures of an agent, of the token
  exchange and of the vault: not the steps of a reply.
- **No message text** in the chat API's traces: they carry addresses, so conversation ids.

## Keycloak

In the realm the chat uses:

- **`chat-ui`**: public client, standard flow, PKCE `S256`. Redirect URIs and post-logout redirect URIs: the
  chat's address followed by `/*`; web origin: the chat's address. An *audience* mapper adds `chat-api` to the access
  token, and a *Group Membership* mapper adds the person's groups (claim `groups`, full group path off), for the
  links to other apps.
- **`chat-api`**: confidential client, service account only (no standard flow, no direct access grants), with
  *Standard token exchange* on: it exchanges the person's token for one meant for the agent registry, or for an agent
  that needs to know who writes.
- **`agent-registry`**: client scope with an *audience* mapper adding `agent-registry` and a *Group Membership*
  mapper (claim `groups`, full group path off), set as an **optional** scope of `chat-api` and of whoever declares
  agents.
- **`agent-publisher`**: realm role of whoever declares, changes or removes agents in the registry; its holder sees
  every agent. The development realm gives it to the service account of a confidential `agent-publisher` client.
- **`openbao`**: client scope with an *audience* mapper adding `openbao`, set as an **optional** scope of `chat-api`.
- **One client scope per `oidc` agent**, named after the agent's `la-fabrique.github.io/audience`, with an
  *audience* mapper adding that same audience, set as an optional scope of `chat-api`. The chat API asks for that
  scope to get a token for the agent.
- **One client scope per person audience**, named after an agent's `la-fabrique.github.io/person-audience`, with an
  *audience* mapper adding that same audience (and a *Group Membership* mapper if the agent's tools check groups), set
  as an optional scope of `chat-api`. The chat API exchanges the person's token for that scope on every run. The
  development realm has `leave-api`, used by the scenarios.

`packages/iam-keycloak/realm-agents.json` is the development realm with all of this, for reference.

## OpenBao

The chat API reads an agent's fixed token at `agent-tokens/<agent>` (kv version 1, field `token`). It signs in with
the Keycloak token of its service account, asked for the `openbao` scope. The vault needs:

- a kv v1 secrets engine mounted at `agent-tokens/`;
- JWT auth at `auth/jwt`, trusting the realm (`oidc_discovery_url` and `bound_issuer` = `KEYCLOAK_ISSUER`);
- a policy granting `read` on `agent-tokens/*`;
- a role `chat-api` (`OPENBAO_ROLE`): `role_type=jwt`, `user_claim=azp`, `bound_audiences=["openbao"]`,
  `bound_claims={azp="chat-api"}`, that policy.

`packages/vault-openbao/openbao.hcl` sets up all of this in development.

## Agent registry

No registry image is published: how agents get declared and where they run is each company's choice. The chat
reads the API of [agentregistry](https://github.com/agentregistry-dev/agentregistry), every page of
`GET /v0/agents` and `GET /v0/deployments` (`items`, `nextCursor`), and offers an agent when:

- the agent (`kind: Agent`) declares an endpoint with `protocol: AGUI` in `spec.source.endpoints`;
- a deployment targets it (`spec.targetRef`, `kind: Agent`) with a `Ready=True` condition and an `AGUI` endpoint
  in `status.runtime.endpoints`, whose `url` is the address the chat API calls;
- its `la-fabrique.github.io/auth` annotation is absent (no token), `static` (fixed token from the vault) or `oidc`
  with a `la-fabrique.github.io/audience` annotation (token from Keycloak);
- the registry lists it for the person: the chat API reads the registry with the person's token, exchanged for the
  `agent-registry` scope.

**Agents per group.** The `la-fabrique.github.io/groups` annotation names the Keycloak groups an agent is meant for,
separated by commas (`hr,payroll`); without it, the agent is meant for everyone. Our registry build then lists an agent
and its deployment, and lets them be read, only by a member of one of its groups. Every call to it carries a Keycloak
token for the `agent-registry` audience; declaring, changing or removing anything takes the `agent-publisher` role.
It reads `AGENT_REGISTRY_OIDC_ISSUER` (required, the realm URL identical to the tokens' `iss`) and
`AGENT_REGISTRY_OIDC_AUDIENCE` (default `agent-registry`).

Upstream agentregistry does not yet accept AG-UI endpoints. `packages/agent-registry` builds agentregistry from a
fork that does, with an `External` runtime that starts nothing and turns `spec.runtimeConfig.host` into the
endpoint address: build it as is, or start from it with your own runtime. `packages/demo-agent/registry.yaml` is an
example of an agent declared this way.

Declaring an agent, its auth modes and what it receives: [the agent docs](README.md).

**Upgrading from `ai-build.dev` annotations.** A `static` or `oidc` agent stored under `ai-build.dev/…` is now
called without a token: declare it again under `la-fabrique.github.io/…`. The registry refuses the old keys.

## Releasing

Tag a commit of `main` whose checks passed (the release does not run them again), then push the tag: the `release`
workflow builds both images, pushes them with the tags above and creates the
GitHub release.

```bash
git tag v1.2.0 && git push origin v1.2.0
```
