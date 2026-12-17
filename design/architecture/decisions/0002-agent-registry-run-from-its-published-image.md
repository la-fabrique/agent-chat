---
status: accepted
date: 2026-12-17
elements: [agentRegistry, chatApi, aiAgent]
supersedes: null
superseded-by: null
---
# 0002. Agent registry: Agent Registry, run from its published image

## Context

AG-UI has no discovery: the chat needs a registry that lists the agents and their address.
[Agent Registry](https://github.com/la-fabrique/agent-registry/) is the catalog of the company's agents: an `Agent`
declares its AG-UI endpoint (`spec.source.endpoints`), a `Deployment` gives it its address, and each person is listed
only the agents meant for them. It checks a Keycloak token on every call and the annotations the chat reads. It is
published as an image, `ghcr.io/la-fabrique/agent-registry/registry-api`, and Agent Factory publishes its agents to
the same registry.

Our agents are run elsewhere by their owners: the registry runs none.

## Options considered

1. **Our own registry in TypeScript.** + Same language as the backend. − A registry reinvented, against the
   "nothing specific" principle.
2. **A registry built in this repository.** + Changed with the chat, in one pull request. − A second language and
   toolchain in a TypeScript backend, and a registry to keep in step with the one Agent Factory publishes to.
3. **Agent Registry, an external system run from its published image.** + Nothing to build, one registry for the
   chat and the factory. − Its behaviour is decided in another project, and the chat follows its releases.

## Decision

Option 3. The agent registry is an external system. The Chat API reads its API, every page of `GET /v0/agents` and
`GET /v0/deployments`; the part it relies on is `contracts/agent-registry.openapi.yaml`. The development and test
stack runs the published image, pinned to a version in `compose.dev.yml`.

Its `External` runtime starts nothing: it turns `Deployment.spec.runtimeConfig.host` into
`status.runtime.endpoints` (AGUI → `http://<host>:<port><path>`).

The backend is in TypeScript.

## Consequences

- Declaring an agent means applying an `Agent` and a `Deployment`; nothing is deployed.
- The registry does not know whether an agent is up, and the address is plain http: an https address outside
  development is [P2](../overview.md#open-points).
- What the registry checks, and whom it lists an agent to, is decided in Agent Registry's own repository; the
  decisions here say what the chat relies on.
- A new version of the registry is a new pinned version, proven by the chat's scenarios.
- The model shows the Agent registry as an external system, and no relationship from the registry to the agents.
