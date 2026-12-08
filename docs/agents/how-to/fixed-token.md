# Protect your agent with a fixed token

Your agent accepts only requests with `Authorization: Bearer <token>`; Agent Chat reads that token from the vault
([OpenBao](https://openbao.org/)) on every run. Use it for an agent you reach directly, without a gateway.

![Agent Chat reads agent-tokens/leave from the vault, then calls the agent with Authorization: Bearer my-leave-token](../../../assets/fixed-token.svg)

Before you start: the vault is set up for Agent Chat ([deployment](../../deployment.md#openbao)).

1. **Your agent checks the token.** With Docker Agent (the build of the [tutorial](../tutorial.md#2-get-docker-agent)):

   ```bash
   docker run … docker-agent:ag-ui-frontend-tools serve ag-ui /agent.yaml \
     --listen 0.0.0.0:8080 --auth-token "$LEAVE_TOKEN"
   ```

   [![Docker Agent docs: auth-token](https://img.shields.io/badge/Docker_Agent-auth--token-f5c36e?logo=docker&logoColor=white&labelColor=2d3c4b)](https://docker.github.io/docker-agent/features/ag-ui/)

   Any other AG-UI server: refuse a request without that exact bearer token.

2. **Store the same token in the vault**, at `agent-tokens/<agent name>`, field `token`:

   ```bash
   bao write agent-tokens/leave token="$LEAVE_TOKEN"
   ```

   With a token allowed to write `agent-tokens/*`. Over HTTP: `POST /v1/agent-tokens/leave` with
   `{"token": "…"}`.

3. **Declare the mode** on the `Agent`, then [declare](declare.md) it:

   ```yaml
   metadata:
     annotations:
       la-fabrique.github.io/auth: static
   ```

To rotate the token, start your agent with the new token and write it to the vault: the next run uses it. Between
the two, people read "the agent failed".

Token missing from the vault: people read "the agent cannot be reached".
