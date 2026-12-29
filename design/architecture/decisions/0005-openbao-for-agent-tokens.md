---
status: accepted
date: 2026-12-02
elements: [openBao, chatApi, identityProvider]
supersedes: null
superseded-by: null
---
# 0005. OpenBao for agent tokens

## Context

The fixed tokens of the `static` agents ([ADR 4](0004-per-agent-authentication.md)) must be read by the chat
API at call time. Agent Registry's `Secret` values are resolved in-process only, never returned over its API.

## Options considered

1. **HashiCorp Vault.** + Reference secrets vault. − Under BSL since 2023.
2. **OpenBao.** + Open fork of Vault (MPL 2.0), same API. − One more service to run.

## Decision

Option 2. OpenBao runs in Compose. The chat API reads the agent tokens at call time and signs in with the
Keycloak token of its service account: OpenBao JWT auth, role bound to the `chat-api` client, read-only policy
on `agent-tokens/*`.

## Consequences

- The chat API stores no agent secret; a changed token applies on the next call.
- The Keycloak token issuer (`iss`) must be the same URL for the browser, the chat API and OpenBao.
- The model shows OpenBao as an external system, read by the chat API and checking its token with Keycloak.
