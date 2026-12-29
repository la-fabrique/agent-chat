---
status: accepted
date: 2026-12-02
elements: [chatApi, agentRegistry, aiAgent, identityProvider, openBao]
supersedes: null
superseded-by: null
---
# 0004. Per-agent authentication: none, oidc or static

## Context

Agents are run by other teams and may protect their endpoint. Docker Agent's `--auth-token` compares a fixed
string, without JWT validation, and is required on a non-loopback listener. A gateway such as agentgateway can
validate Keycloak JWTs, but none is deployed in V1. Agent Registry gives agents no identity, its `AgentSpec` is
closed (free data goes to `metadata.annotations`) and its `Secret` values cannot be read over the API.

## Options considered

1. **A fixed token for every agent.** + Works with Docker Agent today. − Rules out agents behind a gateway
   that checks JWTs.
2. **A Keycloak token for every agent.** + Standard, no shared secret. − Docker Agent cannot validate it
   without a gateway.
3. **One mode per agent, declared in the registry.** + Fits every kind of agent, open ones included.
   − Several code paths in the chat API.

## Decision

Option 3. Each `Agent` declares its mode in annotations, validated by Agent Registry when the agent is declared:

- `ai-build.dev/auth: oidc` with `ai-build.dev/audience`: a Keycloak token obtained with the chat API's service
  account, sent to a gateway;
- `ai-build.dev/auth: static`: a fixed value checked by `serve ag-ui --auth-token`, stored in the vault at
  `agent-tokens/<agent>` ([ADR 5](0005-openbao-for-agent-tokens.md));
- no `ai-build.dev/auth`: the agent is called without a token.

## Consequences

- Keycloak gets a confidential `chat-api` client with a service account.
- The agent authenticates the chat API, not the person: it does not know who writes.
- The `oidc` mode waits for a gateway. agentgateway up to 1.4 lets a token without `iss` or `aud` pass: pin a
  later version.
- The model shows the chat API getting its service account token from Keycloak and reading fixed tokens from
  OpenBao.
