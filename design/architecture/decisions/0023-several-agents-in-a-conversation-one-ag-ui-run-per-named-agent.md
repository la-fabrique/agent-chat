---
status: proposed
date: 2026-12-19
elements: [aiChat, chatUi, chatApi, chatDb, agentRegistry, aiAgent]
supersedes: "0001"
superseded-by: null
---
# 0023. Several agents in a conversation, one AG-UI run per agent named

## Context

The vision now lets a conversation hold several agents. An agent replies only when the person names it; several
can be named in one message, each writing its own reply; the only agent of a conversation replies without being
named. A message that names no agent, in a conversation with several, gets no reply. The person can write to an
agent while another one replies; an agent still writing cannot be named again. Agents are added during the
conversation, only if they are offered to the person.

An AG-UI run joins one client and one agent: `RunAgentInput` has no field to name several agents, and one event
stream carries one run. [ADR 1](0001-multi-agent-chat-over-ag-ui.md) gave each conversation a single agent.

## Options considered

1. **One AG-UI run per agent named, on the route of each agent, all on the conversation's thread and carrying the
   same message.** + Each run stays a plain AG-UI run: its stream, stop and resume work as for one agent.
   − One message makes several requests; the chat API must store the message once and recognise it in each run.
2. **One run to the conversation, the agents named in `forwardedProps`, their events merged in one stream.** + One
   request per message. − Two runs in one AG-UI stream break the protocol's one run per stream, or need the
   events tagged by `CUSTOM` wrappers the web app must unwrap.
3. **Agents found in the text (`@Leave`).** + Nothing to send apart. − A name in a sentence would start an agent;
   renaming an agent breaks old messages. OpenBot dropped routing from the text for these reasons.

## Decision

Option 1.

- A conversation holds a list of agents. The agents of the first runs form it; the person adds one through a chat
  API request, accepted only if the agent registry offers that agent to the person, asked with their token
  ([ADR 17](0017-agents-filtered-per-keycloak-group-by-the-agent-registry.md)). A run to an agent the conversation
  does not hold is refused.
- The web app starts one run per agent named, on `/api/agents/<agent>/ag-ui`, with the conversation as `threadId`
  and the person's message under the same `id`. The chat API stores the message once and links each reply to it
  and to its agent. With a single agent, the web app runs it without the person naming it.
- A message that names no agent is stored by a chat API request of its own, without any run.
- Each agent gets its own AG-UI thread per conversation, known only to the chat API.
- The chat API holds at most one run per agent and conversation: a run to an agent already running is refused as
  busy. Following, stopping and asking a new reply work per agent.
- The catalog, the registry check and the agent's authentication run for each agent named, as before
  ([ADR 4](0004-per-agent-authentication.md), [ADR 20](0020-person-token-exchanged-for-the-audience-an-agent-declares.md)).

## Consequences

- The Chat database stores the agents of a conversation, the agent thread of each, and the agent of each reply.
- An unreachable agent fails its own reply only; the others go on.
- The web app follows several streams at once in one conversation.
- The runs held in memory grow with the agents named at once; one chat API instance still holds them all
  ([ADR 7](0007-agent-run-detached-from-the-browser.md), [R4](../overview.md#accepted-risks)).
- The model shows the Chat UI adding agents to a conversation, and a scenario where two agents reply to one
  message.
