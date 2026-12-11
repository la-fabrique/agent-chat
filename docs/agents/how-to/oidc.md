# Protect your agent with OpenID Connect

Your agent sits behind a gateway that accepts only tokens of your identity provider issued for it. Agent Chat gets
such a token from Keycloak, with its own account, for your agent's audience. Use it when your company already puts
its services behind an OpenID Connect gateway.

![Agent Chat gets a token for hr-leave from Keycloak with client credentials, then calls the gateway, which checks iss and aud before the agent](../../../assets/oidc.svg)

The token identifies Agent Chat, not the person: to also learn who writes, see [learn who writes](person-token.md).

Before you start: Keycloak is set up for Agent Chat ([deployment](../../deployment.md#keycloak)), with its client
`chat-api`.

1. **Pick the audience** your gateway expects, for example `hr-leave`.

2. **In Keycloak**, in the realm Agent Chat uses:
   - *Client scopes* → *Create client scope*: name `hr-leave`, type *None*, *Include in token scope* on.
   - In that scope, *Mappers* → *Configure a new mapper* → *Audience*: *Included Custom Audience* `hr-leave`, *Add to
     access token* on.
   - *Clients* → `chat-api` → *Client scopes* → *Add client scope*: `hr-leave`, as **Optional**.

   Keycloak 26.8 documentation: [client scopes](https://www.keycloak.org/docs/26.8.1/server_admin/#_client_scopes),
   [audience](https://www.keycloak.org/docs/26.8.1/server_admin/#audience-support).

3. **At your gateway**, accept a token only when:
   - `iss` is the realm's URL (Agent Chat's `KEYCLOAK_ISSUER`);
   - `aud` contains `hr-leave`;
   - the signature checks against the realm's keys (`<issuer>/protocol/openid-connect/certs`).

   Optionally, `azp` is `chat-api`: only Agent Chat may call your agent.

4. **Declare the mode** on the `Agent`, then [declare](declare.md) it:

   ```yaml
   metadata:
     annotations:
       la-fabrique.github.io/auth: oidc
       la-fabrique.github.io/audience: hr-leave
   ```

The scope name and the audience must be the same: Agent Chat asks Keycloak for the scope named after
`la-fabrique.github.io/audience`. Scope missing or not attached to `chat-api`: people read "the agent cannot be
reached".
