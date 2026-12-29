---
status: superseded
date: 2026-12-29
elements: [aiChat, chatUi, chatApi, chatDb, agentRegistry, aiAgent]
supersedes: "0023"
superseded-by: "0029"
---
# 0028. Agents named by their full name in the message, one AG-UI run each

## Context

[ADR 23](0023-several-agents-in-a-conversation-one-ag-ui-run-per-named-agent.md) had the person name agents apart from the text, and rejected finding them in it: a name in a sentence
would start an agent, and renaming an agent would break old messages. It also kept a message that names no agent,
without a reply.

The person now names an agent only in the text: `@` offers the agents, and the full name (`@Payroll`), chosen in the
list or typed by hand, names it and stays in the message. A message to several agents that names none, `@Pay` for
example, must not be sent, whatever the client.

The rest of ADR 23 still holds and is restated below. A conversation has one person, its owner.

## Options considered

Where the names are read:

1. **In the web app, when the message is sent; the chat API receives the agents as routes.** + Each run stays a plain
   AG-UI run; the text is read in one place; the agents named are stored by identifier, so renaming an agent leaves
   old messages intact. − Another client must do its own reading.
2. **In the chat API, from the text.** + The same reading for every client. − One request must start several runs,
   which AG-UI has no field for; the web app still reads the text to enable Send, so the rule lives twice.

What becomes of a message that names no agent:

1. **Refused by the chat API.** + Same rule as the Send button, for every client. − Must be loosened when several
   people share a conversation.
2. **Kept without a reply, as in ADR 23; only the web app blocks it.** + Nothing to change in the chat API. − Another
   client can still leave a message nobody answers.

## Decision

The web app reads the names, and the chat API refuses a message that names no agent.

- The web app names an agent of the conversation when its full name follows `@` in the text. The text reaches the
  agents as written, name included.
- The web app starts one AG-UI run per agent named, on `/api/agents/<agent>/ag-ui`, with the conversation as
  `threadId` and the person's message under the same `id`. The chat API stores the message once and links each reply
  to it and to its agent.
- The only agent of a conversation is run without being named.
- A message sent to no agent, on `/api/conversations/<conversation>/ag-ui`, is refused: the chat API stores nothing and
  starts no run. It checks that an agent is designated; it does not read the names in the text.

Unchanged from ADR 23:

- AG-UI rather than A2A; agents are built and run by their owners and join without code written for them.
- An agent joins a conversation only through a chat API request, accepted only if the agent registry offers it to the
  person, asked with their token ([ADR 17](0017-agents-filtered-per-keycloak-group-by-the-agent-registry.md)). The web
  app adds the agents chosen at the start before the first run. A run to an agent the conversation does not hold is
  refused.
- Every message of the person travels in an AG-UI run, never in a request of another kind.
- Each agent gets its own AG-UI thread per conversation, minted by the chat API and never sent to the web app: nobody
  reaches someone else's session at the agent, and two agents of one runtime never share a session.
- The chat API holds at most one run per agent and conversation: a run to an agent already running is refused as busy.
  Following, stopping and asking a new reply work per agent.
- The catalog, the registry check and the agent's authentication run for each agent named
  ([ADR 4](0004-per-agent-authentication.md),
  [ADR 20](0020-person-token-exchanged-for-the-audience-an-agent-declares.md)).

## Consequences

- A full name after `@` in a sentence ("as @Payroll said") starts that agent: accepted, since the person sees whom
  the message names.
- Two agents of a conversation with the same name cannot be told apart in the text; when one name starts another
  ("Leave", "Leave abroad"), the web app must take the longest.
- Messages already kept without an agent stay in their conversation.
- When several people share a conversation, they must be able to write to each other without naming an agent: the
  refusal will have to be decided again.
- The Chat database stores the agents of a conversation, the agent thread of each, and the agent of each reply.
- An unreachable agent fails its own reply only. An agent whose run never left the browser misses the message: the
  person names it again.
- An agent chosen at the start and not named yet stays in the conversation.
- The web app follows several streams at once, and one chat API instance holds all the runs in memory
  ([ADR 7](0007-agent-run-detached-from-the-browser.md), [R4](../overview.md#accepted-risks)).
- The model does not change: it already shows one run per agent named.
