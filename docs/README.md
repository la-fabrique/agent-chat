# Agent Chat documentation

## You build an agent

- [Tutorial: your first agent](agents/tutorial.md): build an agent with Docker Agent, declare it and chat with it,
  on your machine.
- [What Agent Chat does with your agent](agents/features.md): each feature, and what your agent does for it.
- How-to:
  - [Declare your agent](agents/how-to/declare.md), take it out, remove it
  - [Protect it with a fixed token](agents/how-to/fixed-token.md)
  - [Protect it with OpenID Connect](agents/how-to/oidc.md)
  - [Learn who writes to it](agents/how-to/person-token.md)
  - [Ask the person before acting](agents/how-to/ask-the-person.md)
- Reference:
  - [Agent contract](agents/reference/agent-contract.md): what your agent receives and sends back
  - [Agent declaration](agents/reference/declaration.md): fields, auth modes, refusals

### Build it with Docker Agent

[![Built with Docker Agent: your agent, from a YAML file](../assets/docker-agent.svg)](https://docker.github.io/docker-agent/)

Agent Chat writes no code for your agent: [Docker Agent](https://docker.github.io/docker-agent/) runs it from a YAML file and serves AG-UI. Its docs:

- Start: [introduction](https://docker.github.io/docker-agent/getting-started/introduction/), [quick start](https://docker.github.io/docker-agent/getting-started/quickstart/),
  [set up a model](https://docker.github.io/docker-agent/getting-started/set-up-a-model/)
- Write the agent: [agents](https://docker.github.io/docker-agent/configuration/agents/), [models](https://docker.github.io/docker-agent/configuration/models/) and their
  [providers](https://docker.github.io/docker-agent/providers/overview/), [tools](https://docker.github.io/docker-agent/configuration/tools/) such as [MCP](https://docker.github.io/docker-agent/tools/mcp/),
  [RAG](https://docker.github.io/docker-agent/tools/rag/) or [OpenAPI](https://docker.github.io/docker-agent/tools/openapi/), [several agents in one](https://docker.github.io/docker-agent/concepts/multi-agent/)
- Serve it: [AG-UI server](https://docker.github.io/docker-agent/features/ag-ui/) (`serve ag-ui`, `--listen`, `--auth-token`),
  [CLI reference](https://docker.github.io/docker-agent/features/cli/), [secrets](https://docker.github.io/docker-agent/guides/secrets/), [troubleshooting](https://docker.github.io/docker-agent/guides/troubleshooting/)

For Agent Chat, run the release of the [tutorial](agents/tutorial.md#2-get-docker-agent) or a later one: earlier
ones refuse the tool Agent Chat offers to ask the person, or the files the person attaches.

## You run Agent Chat

- [Deploying Agent Chat](deployment.md): images, settings, identity provider, OpenBao, agent registry.

## You contribute to Agent Chat

- [Developer guide](development.md).
