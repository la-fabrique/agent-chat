# Agent declaration

What the agent registry holds about your agent, and when Agent Chat offers it. The registry is our build of
[agentregistry](https://github.com/agentregistry-dev/agentregistry): see [deployment](../../deployment.md#agent-registry).
How to send these documents: [declare your agent](../how-to/declare.md).

Three documents, in one YAML file:

```yaml
apiVersion: ar.dev/v1alpha1
kind: Runtime                    # once per registry: agents that run outside it
metadata:
  name: external
spec:
  type: External
---
apiVersion: ar.dev/v1alpha1
kind: Agent                      # who your agent is
metadata:
  name: leave
  tag: v1
  annotations:
    la-fabrique.github.io/auth: static
    la-fabrique.github.io/opening-message: Greet the user and say you answer questions about their leave.
spec:
  title: Leave
  description: Your days of leave, from the HR policy.
  source:
    endpoints:
      - protocol: AGUI
        port: 8080
        path: /ag-ui
---
apiVersion: ar.dev/v1alpha1
kind: Deployment                 # where it answers
metadata:
  name: leave
spec:
  targetRef:
    kind: Agent
    name: leave
    tag: v1
  runtimeRef:
    kind: Runtime
    name: external
  runtimeConfig:
    host: leave.hr.internal
```

## Agent

| Field | |
|---|---|
| `metadata.name` | Your agent's identifier: its key in the vault (`agent-tokens/<name>`) and in the chat's address (`/?agent=<name>` opens a new conversation with it) |
| `metadata.tag` | Version of the declaration; the deployment targets one |
| `metadata.annotations` | Your agent's [auth mode](#auth-modes), [who writes](#who-writes), its [opening message](#opening-message) and the [groups it is meant for](#groups) |
| `spec.title` | The name people read in the list of agents |
| `spec.description` | The line people read under it |
| `spec.source.endpoints` | One endpoint with `protocol: AGUI`, its `port` and `path` |

## Deployment

| Field | |
|---|---|
| `spec.targetRef` | The `Agent` and its `tag` |
| `spec.runtimeRef` | The `External` runtime |
| `spec.runtimeConfig.host` | The host where your agent answers, as Agent Chat's API reaches it |

The address Agent Chat calls is `http://<host>:<port><path>`, here `http://leave.hr.internal:8080/ag-ui`.

## Auth modes

| `la-fabrique.github.io/auth` | `la-fabrique.github.io/audience` | Agent Chat sends | Set up |
|---|---|---|---|
| absent | absent | no token | nothing |
| `static` | absent | a fixed token, read from the vault on every run | [fixed token](../how-to/fixed-token.md) |
| `oidc` | the audience your agent expects | an OpenID Connect token of Agent Chat, for that audience | [OpenID Connect](../how-to/oidc.md) |

## Who writes

With `la-fabrique.github.io/person-audience`, your agent learns who writes: on every run, Agent Chat sends the person's
token, exchanged with Keycloak for that audience, in the `X-Forwarded-Access-Token` header. It combines with any auth
mode. Set up: [learn who writes](../how-to/person-token.md). Without the annotation, your agent never gets the person's
token.

## Opening message

With `la-fabrique.github.io/opening-message`, your agent speaks first. When someone opens a new conversation with it, Agent
Chat sends it a normal AG-UI run whose only user message is the declared text, followed by the language the person's
browser prefers, among those Agent Chat speaks:

```text
Greet the user and say you answer questions about their leave.

The user's language is: fr
```

Your agent's reply is the first message of the conversation. The person never sees the opening message; your agent
receives it again, first, on every later run. The conversation enters the person's list once they write in it.
Without the annotation, the conversation waits for the person's first message.

## Groups

With `la-fabrique.github.io/groups`, your agent is meant only for the members of some Keycloak groups, named without
their path and separated by commas:

```yaml
  annotations:
    la-fabrique.github.io/groups: hr,payroll
```

The registry lists your agent, and lets it be reached, only for a person in one of these groups: the others neither see
it nor write to it. Without the annotation, your agent is meant for everyone. A change of a person's groups applies to
their next request.

## When Agent Chat offers your agent

On every page of the list and on every run, Agent Chat asks the registry. Your agent is offered while:

- the `Agent` declares an `AGUI` endpoint;
- a `Deployment` targets it and is ready (`Ready=True`);
- its annotations are valid;
- the person is in one of its [groups](#groups), if it names any.

There is no delay: a declared agent shows up on the next refresh of the list; a removed deployment stops the next run.

## Refusals

Declaring an agent takes a Keycloak token for the `agent-registry` audience, of a holder of the `agent-publisher` role:
without it, the registry answers `401`, and refuses each document with `forbidden: only an agent publisher changes the
agent registry`.

The registry answers `200` and lists each document with its `status`: check that none is `failed`.

| `error` | Fix |
|---|---|
| `prepare: la-fabrique.github.io/auth: oidc requires la-fabrique.github.io/audience` | add the audience |
| `prepare: la-fabrique.github.io/audience is only allowed with la-fabrique.github.io/auth: oidc` | remove the audience, or switch to `oidc` |
| `prepare: la-fabrique.github.io/auth must be oidc or static, got "…"` | fix the mode, or remove the annotation |
| `prepare: la-fabrique.github.io/person-audience must be a single audience, got "…"` | name one audience, without spaces, or remove the annotation |
| `prepare: la-fabrique.github.io/opening-message must not be empty` | write the opening message, or remove the annotation |
| `prepare: la-fabrique.github.io/groups must name at least one group` | name the groups, or remove the annotation |
| `prepare: ai-build.dev/… is no longer read: use la-fabrique.github.io/…` | rename the annotation as the error says |

A deployment the registry accepts can still be not ready. Its `status.conditions` say why:

| Reason | Fix |
|---|---|
| `MissingHost` | add `spec.runtimeConfig.host` |
| `NoEndpoint` | give the agent's endpoint a `port` |
