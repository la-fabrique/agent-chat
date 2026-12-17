---
status: superseded
date: 2026-12-10
elements: [agentRegistry, keycloak]
supersedes: null
superseded-by: "0022"
---
# 0018. Only the `agent-publisher` role writes to the agent registry

## Context

Since the registry checks a Keycloak token on every call
([ADR 17](0017-agents-filtered-per-keycloak-group-by-the-agent-registry.md)), declaring an agent needs one too.
Until now anyone who reached the registry could declare, change or remove an agent. The Chat API holds tokens
exchanged on behalf of people: they must let it read, not write.

## Options considered

1. **A realm role `agent-publisher`, required to write.** + Writing is granted in Keycloak, to a service account
   or a person; a person's exchanged token never writes. − One more role and client in the realm.
2. **Any token issued for the registry may write.** + Nothing to add. − The Chat API could declare agents on
   behalf of any signed-in person.

## Decision

Option 1. The registry accepts the `apply` and `delete` of every kind only from a token carrying the realm role
`agent-publisher`; such a token also sees every agent, whatever its groups. The realm holds a confidential
`agent-publisher` client whose service account has the role, for the pipelines that declare agents.

## Consequences

- Declaring an agent takes a token of a holder of `agent-publisher`: the pipelines, the demo script and the tests
  get one by client credentials.
- The Chat API reads the registry and never writes to it.
- The model is unchanged: the registry already checks tokens with Keycloak.
