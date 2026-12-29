---
status: accepted
date: 2026-12-03
elements: [chatApi, identityProvider, aiAgent, openBao]
supersedes: null
superseded-by: null
---
# 0008. Audience-restricted tokens through client scopes

## Context

The chat API uses its Keycloak service account for two targets: the `oidc` agents and OpenBao
([ADR 4](0004-per-agent-authentication.md), [ADR 5](0005-openbao-for-agent-tokens.md)). OAuth 2.1 security
best practice restricts each access token to the audience it is meant for: a token that every target accepts
lets any of them replay it against the others. An agent that received a token carrying the vault's audience
could read every agent token. Keycloak adds an audience to a token through an audience mapper, either on the
client itself (always applied) or on a client scope (applied when the scope is requested).

## Options considered

1. **Audience mapper on the `chat-api` client.** + Nothing to request. − Every token carries every audience: a
   token presented to an agent also opens the vault.
2. **One optional client scope per audience, requested by the chat API.** + Each token carries only the
   audience asked for. − One client scope per `oidc` agent in the realm, attached to the `chat-api` client.
3. **One Keycloak client per target.** + Separate credentials per target. − As many secrets to hold as targets.

## Decision

Option 2. The chat API obtains each token by the client credentials grant with `scope` set to the audience of
the target: the `ai-build.dev/audience` of an `oidc` agent, `openbao` for the vault. The realm holds one
optional client scope per audience, carrying an audience mapper, attached to the `chat-api` client. A token
obtained without a scope carries no audience.

## Consequences

- A token presented to an agent never opens the vault, nor another agent.
- Declaring an `oidc` agent also takes a client scope named after its audience in the realm, attached to the
  `chat-api` client; without it, Keycloak refuses the scope and the agent cannot be reached.
- Declaring client scopes in the realm import replaces Keycloak's default ones: the realm lists them too.
- The model is unchanged: the chat API already gets its tokens from Keycloak.
