# Learn who writes to your agent

Your agent, or the tools it calls, must know who writes: to read the person's own data, or to check a request against
their groups. Agent Chat sends your agent the person's token, issued by the identity provider for an audience you choose, so that
your tools check it as any OpenID Connect token rather than take a name on trust.

```
Marie ──▶ Agent Chat ──exchanges Marie's token for the scope leave-api──▶ identity provider
Agent Chat ──AG-UI run, X-Forwarded-Access-Token: <Marie's token for leave-api>──▶ your agent
your agent ──MCP, Authorization: Bearer <Marie's token for leave-api>──▶ your leave tools (check iss, aud, signature)
```

It combines with any [auth mode](../reference/declaration.md#auth-modes): the mode still authenticates Agent Chat to your
agent, this token says who writes.

Before you start: the identity provider is set up for Agent Chat ([deployment](../../deployment.md#identity-provider)),
with its client `chat-api` allowed to exchange tokens.

1. **Pick the audience** your tools expect, for example `leave-api`.

2. **At your identity provider**:
   - create a scope named `leave-api`, whose tokens carry the audience `leave-api` in `aud`;
   - if your tools check groups, add the person's groups to those tokens;
   - let the `chat-api` client exchange a person's token for it
     ([standard token exchange, RFC 8693](https://www.rfc-editor.org/rfc/rfc8693)).

   The development realm, `packages/iam-keycloak/realm-agents.json`, has such a scope: `leave-api`.

3. **Declare the audience** on the `Agent`, then [declare](declare.md) it:

   ```yaml
   metadata:
     annotations:
       la-fabrique.github.io/auth: static
       la-fabrique.github.io/person-audience: leave-api
   ```

4. **Pass the token on to your tools.** Agent Chat sends it in the `X-Forwarded-Access-Token` header of every run. With
   Docker Agent, a remote MCP toolset forwards a header of the incoming request
   ([Remote MCP Servers, "Per-request header template expansion"](https://docker.github.io/docker-agent/features/remote-mcp/)):

   ```yaml
   toolsets:
     - type: mcp
       remote:
         url: https://leave-tools.hr.internal/mcp
         headers:
           Authorization: "Bearer ${headers.X-Forwarded-Access-Token}"
   ```

   Docker Agent's page describes this for its API server; check it with your AG-UI server before you rely on it.

5. **In your tools**, accept the token only when:
   - `iss` is the identity provider's issuer URL (Agent Chat's `OIDC_ISSUER`);
   - `aud` contains `leave-api`;
   - the signature checks against the provider's keys (`jwks_uri` of `<issuer>/.well-known/openid-configuration`);
   - it has not expired.

   Then `sub` is the person, and their groups are in the claim your provider puts them in, if you added them.

Agent Chat exchanges a new token for each run: a long conversation never sends an expired one. It never logs it nor
keeps it with the conversation, and sends it only to the address your deployment gives. Scope missing or not allowed
to `chat-api`: people read "the agent cannot be reached". Without the annotation, your agent never gets the person's
token.
