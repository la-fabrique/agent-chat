---
status: accepted
date: 2026-12-29
elements: [aiChat, chatUi, chatApi, chatDb, agentRegistry, aiAgent]
supersedes: "0028"
superseded-by: null
---
# 0029. An agent joins a conversation with the first message sent to it

## Context

[ADR 28](0028-agents-named-by-their-full-name-in-the-message.md) had an agent join the conversation as soon as the person chose it, and stay there even when they never wrote
to it. The header now shows the agents of the conversation: agents that took no part in it would appear there.

The rest of ADR 28 still holds and is restated below: the person names an agent only in the text, by its full name
after `@`, and a message to several agents that names none is not sent. A conversation has one person, its owner.

## Options considered

When an agent joins:

1. **When the person chooses it, as in ADR 28.** + The choice survives a reload. − The conversation holds agents that
   were never written to, and a name erased before sending leaves its agent behind.
2. **With the first message sent to it.** + The conversation holds only the agents that took part in it. − The web app
   keeps the choice until the message leaves, and loses it on a reload.

## Decision

Option 2.

- Choosing an agent after `@` only writes its name. The web app adds the agents the message goes to that the
  conversation does not hold yet, then starts their runs.
- Before the person writes, an agent that speaks first joins when it is chosen, since it greets them at once
  ([ADR 26](0026-an-agent-speaks-first-only-before-the-person-writes.md)); the other agents chosen do not join with it.
- A message that names none goes to the only agent of the conversation, even when another one is chosen.
- The web app names an agent of the conversation, or one the person chose, when its full name follows `@` in the text.
  The text reaches the agents as written, name included.
- The web app starts one AG-UI run per agent named, on `/api/agents/<agent>/ag-ui`, with the conversation as
  `threadId` and the person's message under the same `id`. The chat API stores the message once and links each reply
  to it and to its agent.
- A message sent to no agent, on `/api/conversations/<conversation>/ag-ui`, is refused: the chat API stores nothing and
  starts no run. It checks that an agent is designated; it does not read the names in the text.

Unchanged from ADR 23 and ADR 28:

- AG-UI rather than A2A; agents are built and run by their owners and join without code written for them.
- An agent joins a conversation only through a chat API request, accepted only if the agent registry offers it to the
  person, asked with their token ([ADR 17](0017-agents-filtered-per-keycloak-group-by-the-agent-registry.md)). A run
  to an agent the conversation does not hold is refused.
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
- The agents a conversation holds are the ones the person wrote to or was greeted by: the list the web app shows is
  what happened, not what was picked.
- An agent chosen and not written to is lost when the page is reloaded or the message leaves without it: the person
  chooses it again.
- An agent that joins and whose first run then fails stays in the conversation.
- The chat API still accepts an agent added without a message: another client can leave one nobody wrote to.
- The web app follows several streams at once, and one chat API instance holds all the runs in memory
  ([ADR 7](0007-agent-run-detached-from-the-browser.md), [R4](../overview.md#accepted-risks)).
- The model does not change: it already shows one run per agent named.
