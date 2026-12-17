# Tutorial: your first agent in Agent Chat

In about fifteen minutes, on your machine: you build "Leave", an HR assistant, with
[Docker Agent](https://docker.github.io/docker-agent/), declare it, and Marie chats with it. Along the way you use
what a real deployment uses: an AG-UI endpoint, a fixed token kept in the vault, a declaration in the registry.

[![Built with Docker Agent: your agent, from a YAML file](../../assets/docker-agent.svg)](https://docker.github.io/docker-agent/)

Requirements: Docker with the Compose plugin, Node.js, `keycloak.chat.local` pointing to `127.0.0.1` in
`/etc/hosts`, and an Anthropic API key.

## 1. Start Agent Chat

```bash
git clone https://github.com/la-fabrique/agent-chat.git
cd agent-chat
npm run chat:up        # ends with "Chat : http://localhost:5175"
```

This starts the chat with what a company provides: an identity provider (Keycloak here), the vault (OpenBao), the agent registry.

## 2. Get Docker Agent

Agent Chat offers every agent a tool to ask the person a question, and the released Docker Agent refuses such tools
(its [AG-UI server](https://docker.github.io/docker-agent/features/ag-ui/) requires `tools` to be empty).
Build Docker Agent from the fork that accepts them, at the commit Agent Chat is tested with (a few minutes):

```bash
docker build -t docker-agent:ag-ui-attachments \
  --build-arg GIT_TAG=ag-ui-attachments \
  --build-arg GIT_COMMIT=079b14ad12fa36052a30642f7570b27ebc0c3c37 \
  https://github.com/la-fabrique/docker-agent.git#079b14ad12fa36052a30642f7570b27ebc0c3c37
```

## 3. Write the agent

`leave/agent.yaml`, in the [Docker Agent format](https://docker.github.io/docker-agent/configuration/overview/):

```yaml
agents:
  root:
    model: claude
    description: Answers questions about leave.
    instruction: |
      You are the HR leave assistant. Answer briefly, in the language the person writes in.
      Before booking leave, ask the person to confirm with the ask_person tool, offering "Confirm" and "Cancel".

models:
  claude:
    provider: anthropic
    model: claude-haiku-5-5
```

Each key in Docker Agent's docs: [agent](https://docker.github.io/docker-agent/configuration/agents/), [model](https://docker.github.io/docker-agent/configuration/models/),
[Anthropic provider](https://docker.github.io/docker-agent/providers/anthropic/). Another LLM: [providers](https://docker.github.io/docker-agent/providers/overview/). Give your agent
tools with `toolsets`: [tools](https://docker.github.io/docker-agent/configuration/tools/), such as an [MCP server](https://docker.github.io/docker-agent/tools/mcp/) or
[RAG](https://docker.github.io/docker-agent/tools/rag/).

## 4. Run it

```bash
export ANTHROPIC_API_KEY=…
docker run -d --name leave --network "$(basename "$PWD")_default" \
  -v "$PWD/leave/agent.yaml:/agent.yaml:ro" -e ANTHROPIC_API_KEY \
  docker-agent:ag-ui-attachments serve ag-ui /agent.yaml \
  --listen 0.0.0.0:8080 --auth-token my-leave-token
```

`docker logs leave` ends with `AG-UI endpoint: http://[::]:8080/ag-ui`. The agent runs on the chat's Docker network,
under the name `leave`, and answers only with the token `my-leave-token`.

[![Docker Agent docs: serve ag-ui](https://img.shields.io/badge/Docker_Agent-serve_ag--ui-f5c36e?logo=docker&logoColor=white&labelColor=2d3c4b)](https://docker.github.io/docker-agent/features/ag-ui/) every flag of the command.

## 5. Give its token to the vault

Agent Chat reads the token of the agent `leave` at `agent-tokens/leave` in the vault:

```bash
curl -H 'x-vault-token: dev-agent-tokens-admin' -H 'content-type: application/json' \
  --data '{"token": "my-leave-token"}' http://localhost:8200/v1/agent-tokens/leave
```

`dev-agent-tokens-admin` is the vault's administrator token on this development stack only.

## 6. Declare it in the registry

`leave/registry.yaml`:

```yaml
apiVersion: ar.dev/v1alpha1
kind: Runtime
metadata:
  name: external
spec:
  type: External
---
apiVersion: ar.dev/v1alpha1
kind: Agent
metadata:
  name: leave
  tag: v1
  annotations:
    la-fabrique.github.io/auth: static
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
kind: Deployment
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
    host: leave
```

```bash
curl -H 'content-type: application/yaml' --data-binary @leave/registry.yaml http://localhost:12121/v0/apply
```

Each of the three documents comes back `"status":"created"`; sent again unchanged, `"unchanged"`.

## 7. Chat with it

Open http://localhost:5175, sign in as `marie` / `marie`, choose **Leave** among the agents and send:

```
How many days of leave do I get?
```

The reply streams in. Then send `Book me leave from December 12 to December 16.`: the agent asks Marie to confirm,
with **Confirm** and **Cancel** to click.

## 8. Clean up

```bash
docker rm -f leave
npm run stack:down
```

## Next

- Make the agent yours with Docker Agent: [tools](https://docker.github.io/docker-agent/configuration/tools/),
  [several agents in one](https://docker.github.io/docker-agent/concepts/multi-agent/), [another model](https://docker.github.io/docker-agent/providers/overview/).
- [What Agent Chat does with your agent](features.md), feature by feature.
- In production: [declare your agent](how-to/declare.md), with a [fixed token](how-to/fixed-token.md) or
  [OpenID Connect](how-to/oidc.md).
