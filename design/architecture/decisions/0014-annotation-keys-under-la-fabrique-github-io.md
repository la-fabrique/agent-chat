---
status: accepted
date: 2026-12-07
elements: [chatApi, agentRegistry, aiAgent]
supersedes: null
superseded-by: null
---
# 0014. Annotation keys under `la-fabrique.github.io`

## Context

An agent declares in the agent registry how the chat API authenticates to it with the `auth` and `audience`
annotations ([ADR 4](0004-per-agent-authentication.md), [ADR 8](0008-audience-restricted-tokens-through-client-scopes.md)).
Their prefix was `ai-build.dev`, a domain the project does not hold. A prefix is a domain its owner controls, so that
no one else's annotations collide with it. Agent Factory, which publishes agents to the same registry, uses the same
keys.

## Options considered

1. **One prefix per project** (`agent-chat.la-fabrique.github.io`, `agent-factory.la-fabrique.github.io`). + Each key
   names its owner. − Long; a company declaring an agent writes two prefixes.
2. **One prefix for both, `la-fabrique.github.io`.** + Short; held by the GitHub organisation of both projects.
   − Does not say which project reads a key.

## Decision

Option 2. The keys are `la-fabrique.github.io/auth` and `la-fabrique.github.io/audience`; ADRs 4 and 8 keep their
decisions with these names.

## Consequences

- The chat API and the registry's check of the annotations change together, with Agent Factory.
- An agent still declared with `ai-build.dev/auth` is called without a token; it must be declared again.
