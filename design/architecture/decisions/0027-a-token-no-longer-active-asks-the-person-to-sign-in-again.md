---
status: accepted
date: 2026-12-29
elements: [chatApi, chatUi, identityProvider, aiAgent, agentRegistry]
supersedes: "0020"
superseded-by: null
---
# 0027. A person's token no longer active asks them to sign in again

## Context

[ADR 20](0020-person-token-exchanged-for-the-audience-an-agent-declares.md) makes an agent unreachable whenever the
exchange of the person's token fails. A person who signs out from another app ends their session at the identity
provider, but their token stays valid for the chat API until it expires: every exchange is refused, and the chat says
that the agents are unavailable when the person only has to sign in again. The refusal alone does not tell the two
apart: [RFC 8693, section 2.2.2](https://www.rfc-editor.org/rfc/rfc8693#section-2.2.2) gives `invalid_request` for an
invalid token as for a malformed request or a policy, and Keycloak 26.8.1 does so.

## Options considered

1. **Keep ADR 20: every failure makes the agent unreachable.** + Nothing to change. − The person is not told what
   would fix it.
2. **Every `invalid_request` asks to sign in again.** + No further call. − A wrong setting sends people to sign in for
   nothing and hides its cause.
3. **On `invalid_request`, ask the provider whether the token is still active (token introspection,
   [RFC 7662](https://www.rfc-editor.org/rfc/rfc7662)).** + The provider itself says so, by a standard. − One more call
   on a refusal, and introspection is optional in the discovery document.

## Decision

Option 3, the rest of ADR 20 unchanged: an agent that needs to know who writes declares the audience in
`la-fabrique.github.io/person-audience`, and for each run the chat API exchanges the person's token for that audience
and sends the result in the `X-Forwarded-Access-Token` header, never logged nor stored.

- When the exchange is refused with `invalid_request` and the provider answers that the token is not active, the chat
  API answers that sign-in is required.
- Any other failure keeps its meaning: the agent is unreachable. So does a provider that offers no introspection, does
  not answer it, or says the token is active.
- The same holds for the exchange for the registry's audience
  ([ADR 17](0017-agents-filtered-per-keycloak-group-by-the-agent-registry.md)), whose other failures make the list of
  agents unavailable.

## Consequences

- Introspection is optional for the provider ([ADR 21](0021-any-openid-connect-provider-with-token-exchange.md)):
  without it, a person whose session has ended sees the agents as unavailable until their token expires.
- The `chat-api` client must be allowed to introspect the person's token.
- An exchange that succeeds costs no further call.
- The model shows the chat API asking the identity provider whether a refused person's token is still active.
