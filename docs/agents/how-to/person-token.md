# Learn who writes to your agent

Your agent, or the tools it calls, must know who writes: to read the person's own data, or to check a request against
their groups. Agent Chat sends your agent the person's token, issued by Keycloak for an audience you choose, so that
your tools check it as any OpenID Connect token rather than take a name on trust.

```
Marie ──▶ Agent Chat ──exchanges Marie's token for the scope leave-api──▶ Keycloak
Agent Chat ──AG-UI run, X-Forwarded-Access-Token: <Marie's token for leave-api>──▶ your agent
your agent ──MCP, Authorization: Bearer <Marie's token for leave-api>──▶ your leave tools (check iss, aud, signature)
```

It combines with any [auth mode](../reference/declaration.md#auth-modes): the mode still authenticates Agent Chat to your
agent, this token says who writes.

Before you start: Keycloak is set up for Agent Chat ([deployment](../../deployment.md#keycloak)), with its client
`chat-api` and *Standard token exchange* on.

1. **Pick the audience** your tools expect, for example `leave-api`.

2. **In Keycloak**, in the realm Agent Chat uses:
   - *Client scopes* → *Create client scope*: name `leave-api`, type *None*, *Include in token scope* on.
   - In that scope, *Mappers* → *Configure a new mapper* → *Audience*: *Included Custom Audience* `leave-api`, *Add to
     access token* on.
   - If your tools check groups: *Mappers* → *Configure a new mapper* → *Group Membership*: *Token Claim Name*
     `groups`, *Full group path* off, *Add to access token* on.
   - *Clients* → `chat-api` → *Client scopes* → *Add client scope*: `leave-api`, as **Optional**.

   Keycloak 26.8 documentation: [client scopes](https://www.keycloak.org/docs/26.8.1/server_admin/#_client_scopes),
   [audience](https://www.keycloak.org/docs/26.8.1/server_admin/#audience-support),
   [standard token exchange](https://www.keycloak.org/securing-apps/token-exchange).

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
   - `iss` is the realm's URL (Agent Chat's `KEYCLOAK_ISSUER`);
   - `aud` contains `leave-api`;
   - the signature checks against the realm's keys (`<issuer>/protocol/openid-connect/certs`);
   - it has not expired.

   Then `sub` is the person, and `groups` their groups if you added the mapper.

Agent Chat exchanges a new token for each run: a long conversation never sends an expired one. It never logs it nor
keeps it with the conversation, and sends it only to the address your deployment gives. Scope missing or not attached
to `chat-api`: people read "the agent cannot be reached". Without the annotation, your agent never gets the person's
token.
