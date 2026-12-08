---
status: accepted
date: 2026-12-08
elements: [chatApi, agentRegistry, aiAgent]
supersedes: null
superseded-by: null
---
# 0012. Agent annotations under the la-fabrique.github.io prefix

## Context

Agents declare how the chat API authenticates to them through annotations
([ADR 4](0004-per-agent-authentication.md)), keyed under `ai-build.dev`, a domain neither Agent Chat nor Agent
Factory holds. Kubernetes-style annotation prefixes are DNS names so that each owner keeps its own keys: a prefix
someone else may register lets their annotations collide with ours. Agent Factory writes the same keys in the same
registry and moves to `la-fabrique.github.io`, held by the GitHub organisation of both projects.

## Options considered

1. **Keep `ai-build.dev`.** + Nothing to change. − A domain we do not hold; Agent Factory no longer writes it, so
   its agents would be called without a token.
2. **Read both prefixes for a while.** + Agents declared earlier keep working. − Two keys for one meaning, and a
   precedence rule to define when both are set.
3. **Move to `la-fabrique.github.io`, old prefix dropped.** + A domain the organisation holds, the same keys as
   Agent Factory. − Agents declared with the old prefix must be declared again.

## Decision

Option 3. The annotations are `la-fabrique.github.io/auth` and `la-fabrique.github.io/audience`, with the
meaning [ADR 4](0004-per-agent-authentication.md) gives them. ADRs 4 and 8 keep the old keys in their text.

## Consequences

- An agent already stored with `ai-build.dev/auth` is seen as declaring no mode: it is called without a token
  until it is declared again. The deployment docs say so.
- The admission hook refuses any `ai-build.dev/` key, naming its new key: a declaration copied from an old
  example fails instead of losing its token.
- The model is unchanged.
