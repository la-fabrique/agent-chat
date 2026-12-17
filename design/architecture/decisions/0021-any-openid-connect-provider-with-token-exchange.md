---
status: accepted
date: 2026-12-17
elements: [identityProvider, chatUi, chatApi, openBao]
supersedes: null
superseded-by: null
---
# 0021. Any OpenID Connect provider with token exchange

## Context

The chat was tied to Keycloak: the Chat API built Keycloak's paths from the issuer URL
(`/protocol/openid-connect/certs`, `/protocol/openid-connect/token`). A company that runs another provider could not deploy the chat. The Chat UI
and OpenBao already found the provider through its OpenID Connect discovery document. The decisions that rely on the
provider (one audience per scope, [ADR 8](0008-audience-restricted-tokens-through-client-scopes.md); groups in the
token, [ADR 16](0016-links-to-other-apps-served-by-the-chat-api-per-keycloak-group.md) and
[ADR 17](0017-agents-filtered-per-keycloak-group-by-the-agent-registry.md); the publisher role,
[ADR 18](0018-only-the-agent-publisher-role-writes-to-the-agent-registry.md); token exchange,
[ADR 20](0020-person-token-exchanged-for-the-audience-an-agent-declares.md)) need standard capabilities, not Keycloak
itself. Where a provider puts groups and roles in the token is not standard.

## Options considered

1. **Keep Keycloak only.** + Nothing to change. − Rules out every company that runs another provider.
2. **One adapter per provider.** + Fits each provider's own features. − Code to write and test for each provider we do
   not run.
3. **Standards only: discovery, client credentials and token exchange (RFC 8693), claim names in the configuration.**
   + One code path, any provider that offers these. − Providers without RFC 8693 token exchange stay out.

## Decision

Option 3.

- The Chat API reads the provider's keys (`jwks_uri`) and token endpoint (`token_endpoint`) from
  `<issuer>/.well-known/openid-configuration`, at the first token rather than at start.
- The audience of a token is still chosen by a `scope`, for the client credentials grant as for the token exchange.
- The claims that carry the person's username and groups are named in the configuration, as is or by a dotted path;
  defaults: `preferred_username`, `groups`.
- Keycloak stays the identity provider of the development stack and of the tests.

## Consequences

- A company deploys the chat with its own provider, if it offers discovery, client credentials with a scope, and
  RFC 8693 token exchange that keeps the person's claims.
- `KEYCLOAK_ISSUER` becomes `OIDC_ISSUER`.
- Agent Registry, an external system, has its own requirements: version 0.1.0-rc.1 builds Keycloak's key path and
  reads roles from `realm_access.roles`. Until it reads discovery too, the whole stack needs a provider that matches.
- Group names are the ones the provider puts in the token: the links to other apps and the agents' annotations use
  them as is.
- The model shows a generic identity provider in place of Keycloak.
