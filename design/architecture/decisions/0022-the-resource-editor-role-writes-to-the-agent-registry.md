---
status: accepted
date: 2026-12-17
elements: [agentRegistry, identityProvider]
supersedes: "0018"
superseded-by: null
---
# 0022. The `resource-editor` role writes to the agent registry

## Context

Agent Registry 0.3.0-rc.1 changed its rights: `resource-editor` applies and deletes every resource and sees every
agent; `resource-admin` does the same and also reads the secrets. `agent-publisher`, the role the chat's pipelines,
demo script and tests held to declare agents, no longer grants anything there. The registry reads these two names;
the identity provider must give them.

## Options considered

1. **Give `resource-editor` to the `agent-publisher` client's service account, drop the `agent-publisher` role.**
   + The token carries the name the registry reads, nothing else to maintain. − A provider already set up for 0.2
   must give the new role.
2. **Keep `agent-publisher` as a composite role holding `resource-editor`.** + The publishers' role keeps its name.
   − A role that grants nothing by itself, and a nesting not every identity provider offers.

## Decision

Option 1. Declaring, changing or removing anything in the registry takes `resource-editor`. The development realm
gives it to the service account of the `agent-publisher` client, which keeps its name: it designates the pipelines
that publish agents, not a right. The chat API still reads the registry with the person's exchanged token and never
writes to it.

## Consequences

- An installation upgrading from Agent Registry 0.2 gives `resource-editor` to whoever declares agents.
- The chat needs no `resource-admin`: it reads no secret of the registry.
- The model is unchanged: the registry already checks tokens with the identity provider.
