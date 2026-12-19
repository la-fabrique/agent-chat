# Architecture overview

AI Chat: Marie, signed in with her own account, chats with the company's AI agents. Scope: `design/vision.md`.  

**Diagrams**  
  - [context](workspace.html#chatContext)
  - [containers](workspace.html#chatContainers)

## Principles

- The chat talks with one agent per conversation over AG-UI and streams its reply
  ([ADR 1](decisions/0001-multi-agent-chat-over-ag-ui.md)).
- A conversation holds several agents; each message starts one AG-UI run per agent it names, and each reply streams
  on its own ([ADR 23](decisions/0023-several-agents-in-a-conversation-one-ag-ui-run-per-named-agent.md), proposed).
- Each agent reads the turns it did not take part in quoted in the message it answers, each with its author
  ([ADR 24](decisions/0024-each-agent-reads-the-other-turns-quoted-in-the-message-it-answers.md), proposed).
- The chat offers the agents declared in the agent registry, Agent Registry run from its published image, and
  reaches each one at the address it gives ([ADR 2](decisions/0002-agent-registry-run-from-its-published-image.md)).
- The chat API keeps the messages and resends the whole history on every run
  ([ADR 3](decisions/0003-history-kept-by-the-chat-api.md)).
- Each agent declares how the chat API authenticates to it: a token of the identity provider (`oidc`), a fixed token read from
  OpenBao (`static`), or no token at all ([ADR 4](decisions/0004-per-agent-authentication.md),
  [ADR 5](decisions/0005-openbao-for-agent-tokens.md)). Each token carries only the audience it is
  meant for ([ADR 8](decisions/0008-audience-restricted-tokens-through-client-scopes.md)).
- People sign in through the company's OpenID Connect provider, any one with discovery and standard token exchange;
  the chat API checks their token on every request
  ([ADR 21](decisions/0021-any-openid-connect-provider-with-token-exchange.md)).
- One PostgreSQL engine, one database per service
  ([ADR 6](decisions/0006-one-shared-postgresql-engine.md)).
- An agent's run goes on when the browser drops; only a stop ends it
  ([ADR 7](decisions/0007-agent-run-detached-from-the-browser.md)).
- An agent asks the person through the `ask_person` frontend tool; the answer comes back in the next run
  ([ADR 9](decisions/0009-agent-asks-the-person-through-a-frontend-tool.md)).
- Only a message to the agent that asked closes its question
  ([ADR 25](decisions/0025-only-a-message-to-the-asking-agent-closes-its-question.md), proposed).
- The chat shows the agent's actions in the conversation without sending them back to it
  ([ADR 11](decisions/0011-agent-actions-end-with-the-reply.md)).
- The chat shows the agent's readable reasoning in the conversation without sending it back; an encrypted reasoning is
  neither kept nor shown ([ADR 19](decisions/0019-agent-reasoning-shown-not-resent.md)).
- An agent speaks first through a hidden opening message it declares in the registry, sent with the person's language
  ([ADR 12](decisions/0012-agent-opening-message.md)).
- An agent speaks first only before the person writes ([ADR 26](decisions/0026-an-agent-speaks-first-only-before-the-person-writes.md),
  proposed).
- A person dictates through speech recognition run by the browser on the device, never by a remote service; the agent
  receives an ordinary written message ([ADR 13](decisions/0013-dictation-recognised-in-the-browser-on-the-device.md)).
- An agent's annotations in the registry use the `la-fabrique.github.io/` prefix, shared with Agent Factory
  ([ADR 14](decisions/0014-annotation-keys-under-la-fabrique-github-io.md)).
- Files travel inside the AG-UI message; the chat API keeps them in the Chat database, and the agent gets their bytes
  only in the run that answers their message
  ([ADR 15](decisions/0015-files-carried-in-the-ag-ui-message-and-kept-in-the-chat-database.md)).
- The links to other apps come from a file mounted in the chat API, which serves each person those of their
  groups ([ADR 16](decisions/0016-links-to-other-apps-served-by-the-chat-api-per-keycloak-group.md)).
- The agent registry lists and gives each person only the agents meant for their groups; the chat API asks it
  with the person's token, exchanged for the registry's audience
  ([ADR 17](decisions/0017-agents-filtered-per-keycloak-group-by-the-agent-registry.md)).
- Only a holder of the role `resource-editor` declares, changes or removes agents in the registry
  ([ADR 22](decisions/0022-the-resource-editor-role-writes-to-the-agent-registry.md)).
- An agent that needs to know who writes declares an audience; the chat API sends it the person's token, exchanged
  for that audience, in an HTTP header beside its own authentication
  ([ADR 20](decisions/0020-person-token-exchanged-for-the-audience-an-agent-declares.md)).

## Hypotheses to confirm

- **H1.** The demo agent answers from the turns quoted in the message, also when they follow the answer to its
  question, without taking them for its own words
  ([ADR 24](decisions/0024-each-agent-reads-the-other-turns-quoted-in-the-message-it-answers.md)).

## Out of scope

None for now.

## Accepted risks

- **R1.** The agent registry's behaviour is decided in another project, and the pinned version is a release candidate
  ([ADR 2](decisions/0002-agent-registry-run-from-its-published-image.md)).
- **R2.** An agent authenticates the chat API, not the person: it does not know who writes
  ([ADR 4](decisions/0004-per-agent-authentication.md)).
- **R3.** An outage of the shared PostgreSQL engine stops the chat, the registry, the identity provider of the development stack and OpenBao together
  ([ADR 6](decisions/0006-one-shared-postgresql-engine.md)).
- **R4.** One chat API instance: it cannot scale out, and a restart ends the replies being written
  ([ADR 7](decisions/0007-agent-run-detached-from-the-browser.md)).
- **R5.** An agent that keeps no history of its own reads a file only once: later runs give it the file's name only
  ([ADR 15](decisions/0015-files-carried-in-the-ag-ui-message-and-kept-in-the-chat-database.md)).

## Open points

- **P2.** How the chat gets an https address for each agent outside development.
- **P3.** Which gateway validates the tokens of the `oidc` agents, and from which version
  ([ADR 4](decisions/0004-per-agent-authentication.md)).
- **P4.** The chat API's errors are problem details (RFC 9457) whose `type` points to
  `https://la-fabrique.github.io/agent-chat/problems/<code>`, a page that does not exist yet. To publish one page per
  error code on the public website before the API has clients other than the chat UI.
