---
status: accepted
date: 2026-12-11
elements: [chatApi, keycloak, aiAgent, agentRegistry]
supersedes: null
superseded-by: null
---
# 0019. The person's token, exchanged for the audience an agent declares

## Context

Some agents must know who writes: an agent whose MCP tools read the person's data, or check a request against the
person's groups. The agent never learns it today: in mode `static` it gets a shared token, in mode `oidc` a token of the
Chat API's own account ([ADR 4](0004-per-agent-authentication.md)). The MCP specification (2026-07-28,
[Authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization)) requires a server to
derive the user from a token issued for it, never from an identifier it cannot verify. Each Keycloak token is restricted
to one audience ([ADR 8](0008-audience-restricted-tokens-through-client-scopes.md)), and the Chat API already exchanges
the person's token for the registry's audience ([ADR 17](0017-agents-filtered-per-keycloak-group-by-the-agent-registry.md)).
AG-UI has no field for the person's identity. Docker Agent relays an incoming HTTP header to an MCP server
(`remote.headers` with `${headers.<name>}`).

## Options considered

1. **The person's identifier in plain text, in the run.** + Simplest. − The tools would take it on trust, which the MCP
   specification forbids.
2. **The person's token as the chat received it.** + No exchange. − It carries the Chat API's audience: the agent could
   replay it against the Chat API.
3. **The person's token exchanged for an audience the agent declares, in an HTTP header beside the agent's own
   authentication.** + Standard token exchange, one audience per token, the tools check it as any OIDC token, nothing
   added to AG-UI. − One exchange per run, and one client scope per audience in the realm.
4. **MCP Enterprise-Managed Authorization (ID-JAG).** + The target design for the agent's tools. − Not supported by
   Docker Agent, experimental in Keycloak.

## Decision

Option 3.

- An `Agent` that needs to know who writes declares the audience of the token it wants in the annotation
  `la-fabrique.github.io/person-audience`. It combines with any `la-fabrique.github.io/auth` mode, which still
  authenticates the Chat API to the agent. The admission hook of our registry build accepts it.
- For each run, the Chat API exchanges the person's token for that audience, as a scope, through Keycloak's standard
  token exchange ([Securing applications, "Standard token exchange"](https://www.keycloak.org/securing-apps/token-exchange)),
  and sends the result in the `X-Forwarded-Access-Token` header of the AG-UI request, only to the address the agent's
  deployment gives.
- An exchange that fails makes the agent unreachable, as a missing `oidc` token does.
- The token is never logged nor stored with the conversation.

## Consequences

- Without the annotation, nothing changes: no person's token leaves the chat.
- The realm holds one client scope per person audience, with an audience mapper, attached to the `chat-api` client;
  without it, the agent cannot be reached.
- A new token per run: a long conversation never sends an expired one, but a run that outlasts the token's lifetime
  hands the agent an expired token for its last calls.
- Relaying the header to the tools is the agent's concern.
- The model shows the Chat API exchanging the person's token for the agent's audience, and sending it to the agent.
