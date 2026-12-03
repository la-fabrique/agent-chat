# Architecture overview

AI Chat: Marie, signed in with her own account, chats with the company's AI agents. Scope: `design/vision.md`.
Diagrams: [context](workspace.html#chatContext), [containers](workspace.html#chatContainers).

## Principles

- The chat talks with one agent per conversation over AG-UI and streams its reply
  ([ADR 1](decisions/0001-multi-agent-chat-over-ag-ui.md)).
- The chat offers the agents declared in the agent registry, our build of agentregistry, and reaches each one at
  the address it gives ([ADR 2](decisions/0002-agent-registry-embedded-in-our-go-build.md)).
- The chat API keeps the messages and resends the whole history on every run
  ([ADR 3](decisions/0003-history-kept-by-the-chat-api.md)).
- Each agent declares how the chat API authenticates to it: a Keycloak token (`oidc`), a fixed token read from
  OpenBao (`static`), or no token at all ([ADR 4](decisions/0004-per-agent-authentication.md),
  [ADR 5](decisions/0005-openbao-for-agent-tokens.md)).
- People sign in through Keycloak; the chat API checks their token on every request.
- One PostgreSQL engine, one database per service
  ([ADR 6](decisions/0006-one-shared-postgresql-engine.md)).

## Walkthrough: Marie asks the "Leave" agent how many days she has left

See the [chat with an agent](workspace.html#chatWithAgent) view. The "Leave" agent is declared `static`.

```
 Marie     Chat UI     Chat API      Chat DB   Agent registry  Keycloak  OpenBao   "Leave" agent
   │ "days    │            │             │            │            │         │            │
   │  left?"  │            │             │            │            │         │            │
   │─────────▶│─ message ─▶│─ save, ────▶│            │            │         │            │
   │          │            │  history    │            │            │         │            │
   │          │            │─ address, auth mode ────▶│            │         │            │
   │          │            │─ service account token ──────────────▶│         │            │
   │          │            │─ fixed token of "Leave" ────────────────────────▶│            │
   │          │            │─ AG-UI run: history + token ─────────────────────────────────▶│
   │◀─────────│◀── SSE ────│◀─ SSE events ────────────────────────────────────────────────│
   │          │            │─ save reply▶│            │            │         │            │
```

## Hypotheses to confirm

None for now.

## Out of scope

None for now.

## Accepted risks

- **R1.** The agent registry is built on an unmerged agentregistry pull request, through a fork pinned in
  `go.mod` ([ADR 2](decisions/0002-agent-registry-embedded-in-our-go-build.md)).
- **R2.** An agent authenticates the chat API, not the person: it does not know who writes
  ([ADR 4](decisions/0004-per-agent-authentication.md)).
- **R3.** An outage of the shared PostgreSQL engine stops the chat, the registry, Keycloak and OpenBao together
  ([ADR 6](decisions/0006-one-shared-postgresql-engine.md)).
- **R4.** One chat API instance: it cannot scale out, and a restart ends the replies being written
  ([ADR 7](decisions/0007-agent-run-detached-from-the-browser.md)).

## Open points

- **P1.** agentregistry's read API: is it authenticated, and how does the chat API present its credentials outside
  development?
- **P2.** How the chat gets an https address for each agent outside development.
- **P3.** Which gateway validates the Keycloak tokens of the `oidc` agents, and from which version
  ([ADR 4](decisions/0004-per-agent-authentication.md)).
- **P4.** The chat API's errors are problem details (RFC 9457) whose `type` points to
  `https://la-fabrique.github.io/agent-chat/problems/<code>`, a page that does not exist yet. To publish one page per
  error code on the public website before the API has clients other than the chat UI.

## Glossary

The words used across the vision, the roadmap, the epics and the architecture. Use them as written.

### People

| Term          | Meaning                                                                         |
| :------------ | :------------------------------------------------------------------------------ |
| Business user | Employee who chats with the company's agents, with their own account (Marie).   |

### Products

| Term           | Meaning                                                                    |
| :------------- | :------------------------------------------------------------------------- |
| Chat           | The company's web chat, where a person talks with an agent.                |
| Agent          | An AI agent the chat offers, reached at the address the registry gives.    |
| Agent registry | Lists the agents available in the chat and how to reach them.              |

### Design

| Term          | Meaning                                                                                     |
| :------------ | :------------------------------------------------------------------------------------------ |
| Epic          | A set of scenarios around one need, in `design/epics/<epic>/`, with its sheet.              |
| Milestone     | A demo in the roadmap, reached when all its epics are `done`.                               |
| Journey       | A demo that crosses several products.                                                       |
| Business rule | A rule an epic enforces; each one is a `Rule:` in the features.                             |
| Open question | A point the epic leaves undecided.                                                          |
| Out of scope  | What a vision, an epic or a decision deliberately leaves out.                               |
