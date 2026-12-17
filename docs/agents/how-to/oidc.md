# Protect your agent with OpenID Connect

Your agent sits behind a gateway that accepts only tokens of your identity provider issued for it. Agent Chat gets
such a token from that provider, with its own account, for your agent's audience. Use it when your company already puts
its services behind an OpenID Connect gateway.

![Agent Chat gets a token for hr-leave from the identity provider with client credentials, then calls the gateway, which checks iss and aud before the agent](../../../assets/oidc.svg)

The token identifies Agent Chat, not the person: to also learn who writes, see [learn who writes](person-token.md).

Before you start: the identity provider is set up for Agent Chat ([deployment](../../deployment.md#identity-provider)),
with its client `chat-api`.

1. **Pick the audience** your gateway expects, for example `hr-leave`.

2. **At your identity provider**:
   - create a scope named `hr-leave`, whose tokens carry the audience `hr-leave` in `aud`;
   - let the `chat-api` client ask for it with the client credentials grant.

3. **At your gateway**, accept a token only when:
   - `iss` is the identity provider's issuer URL (Agent Chat's `OIDC_ISSUER`);
   - `aud` contains `hr-leave`;
   - the signature checks against the provider's keys (`jwks_uri` of `<issuer>/.well-known/openid-configuration`).

   Optionally, `azp` is `chat-api`: only Agent Chat may call your agent.

4. **Declare the mode** on the `Agent`, then [declare](declare.md) it:

   ```yaml
   metadata:
     annotations:
       la-fabrique.github.io/auth: oidc
       la-fabrique.github.io/audience: hr-leave
   ```

The scope name and the audience must be the same: Agent Chat asks the identity provider for the scope named after
`la-fabrique.github.io/audience`. Scope missing or not allowed to `chat-api`: people read "the agent cannot be
reached".
