---
status: accepted
date: 2026-12-10
elements: [chatApi, agentRegistry, identityProvider]
supersedes: null
superseded-by: null
---
# 0017. Agents filtered per Keycloak group by the agent registry

## Context

Some agents are meant only for some groups of people: an HR agent that reads payroll data must be neither listed nor
reached by someone outside HR. [Agent Registry](https://github.com/la-fabrique/agent-registry/) checks a Keycloak
token on every call and lists an agent only to the members of the groups it is meant for. Each
Keycloak token is restricted to one audience ([ADR 8](0008-audience-restricted-tokens-through-client-scopes.md)).

## Options considered

1. **The Chat API filters, from an annotation it reads.** + As for the links to other apps
   ([ADR 16](0016-links-to-other-apps-served-by-the-chat-api-per-keycloak-group.md)), nothing asked of the registry. − The registry
   still hands every agent and its address to any caller: the rule holds only for the chat.
2. **The registry filters, the Chat API passes on the person's token as is.** + No exchange. − The person's token must
   carry the audiences of both the Chat API and the registry, so either one can replay it against the other.
3. **The registry filters, the Chat API sends its own token and the person's groups in a header.** + Simplest. − The
   registry takes the groups on trust: whoever holds the service account sees every agent.
4. **The registry filters, the Chat API exchanges the person's token for one meant for the registry.** + The rule
   lives where the agents are declared and holds for every client; one audience per token. − One exchange per request.

## Decision

Option 4.

- An `Agent` declares its groups in the annotation `la-fabrique.github.io/groups`, Keycloak group names separated by
  commas (`hr,payroll`). Without it, the agent is meant for everyone. Agent Registry refuses an annotation
  with no group in it.
- For each request on behalf of a person, the Chat API exchanges the person's token for a token whose audience is the
  registry, through Keycloak's standard token exchange
  ([Securing applications, "Standard token exchange"](https://www.keycloak.org/securing-apps/token-exchange), RFC 8693),
  native in Keycloak 26.8.1. The exchanged token carries the person's `groups` claim.
- Agent Registry checks this token against Keycloak's keys (issuer, audience, expiry) and reads its groups: a person
  sees an agent without the annotation, or one sharing a group with them; a deployment follows the agent it targets.
  A read refused is answered as not found.

## Consequences

- An agent's groups are declared with the agent, in the registry: the chat has no setting of its own for them.
- Every call to the registry needs a valid Keycloak token, declaring an agent included. Who may declare an agent is
  not decided here.
- A group change shows at the person's next sign-in, as for the links to other apps.
- Keycloak gets a client for the registry's audience, and the `chat-api` client is allowed to exchange tokens for it.
- The Chat API makes one token exchange per request that reads the registry, and can no longer share one read of
  the catalogue between people.
- The model shows the Chat API exchanging the person's token with Keycloak, and the registry checking tokens with
  Keycloak.
