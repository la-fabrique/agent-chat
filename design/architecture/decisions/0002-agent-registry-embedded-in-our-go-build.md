---
status: accepted
date: 2026-12-02
elements: [agentRegistry, registryDb, aiAgent]
supersedes: null
superseded-by: null
---
# 0002. Agent registry: agentregistry embedded in our Go build

## Context

AG-UI has no discovery: the chat needs a registry that lists the agents and their address. agentregistry
(Solo.io) declares agents with protocol endpoints, but its AG-UI support is PR #720 (`spec.source.endpoints`),
still open. Its behaviour is extended only in Go, by embedding it as a library (`registry.App`,
`AppOptions`: deployment adapters, admission hooks).

A `Deployment` gives an agent its address. It needs a known runtime type, and its status is written by the
runtime, never by the client. The built-in runtimes deploy agents (kagent on Kubernetes, Microsoft Foundry,
Copilot Studio); the local Docker runtime was removed upstream on purpose (PR #612). Our agents are run
elsewhere by their owners.

## Options considered

1. **Upstream agentregistry image.** + Nothing to build. − No AG-UI endpoint until PR #720 is merged, no way
   to add a runtime or an admission hook.
2. **Our own registry in TypeScript.** + Same language as the backend. − A registry reinvented, against the
   "nothing specific" principle.
3. **agentregistry embedded in our Go build.** + Reuses its API, storage and model, through its extension
   points. − A Go package in a TypeScript backend, and a fork to follow.

## Decision

Option 3. Our build embeds agentregistry as a Go library, from the fork `deka/agentregistry` at commit
`c750b8d` (PR #720), pinned with a `replace` in `go.mod`. It adds an `External` runtime that starts nothing:
it turns `Deployment.spec.runtimeConfig.host` into `status.runtime.endpoints`
(AGUI → `http://<host>:<port><path>`).

The backend stays in TypeScript, except where a Go library imposes Go.

## Consequences

- Declaring an agent means applying an `Agent` and a `Deployment`; nothing is deployed.
- The registry does not know whether an agent is up, and the address is plain http: an https address outside
  development is [P2](../overview.md#open-points).
- The project needs a Go toolchain and archetype. The `replace` goes away once PR #720 is merged.
- The registry stores its data in its own PostgreSQL database.
- The model shows the Agent registry container with its Registry database, and no relationship from the
  registry to the agents.
