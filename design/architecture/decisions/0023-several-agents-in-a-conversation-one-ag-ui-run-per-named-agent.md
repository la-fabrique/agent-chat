---
status: superseded
date: 2026-12-19
elements: [aiChat, chatUi, chatApi, chatDb, agentRegistry, aiAgent]
supersedes: "0001"
superseded-by: "0028"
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
Everything else in ADR 1 still holds and is restated here: agents are built and run by their owners and join the
chat through a shared open standard, without code written for them. AG-UI was chosen over A2A: it is made for
streaming between an agent and a user interface, served natively by Docker Agent (`serve ag-ui`) and declared in
Agent Registry; it has no agent card, discovery or history read, so the list of agents comes from the registry
([ADR 2](0002-agent-registry-run-from-its-published-image.md)) and the history from the chat API
([ADR 3](0003-history-kept-by-the-chat-api.md)).

The vision also lets a conversation hold several people: that is not decided here. A conversation has one person,
its owner.

## Options considered

1. **One AG-UI run per agent named, on the route of each agent, all on the conversation's thread and carrying the
   same message.** + Each run stays a plain AG-UI run: its stream, stop and resume work as for one agent.
   − One message makes several requests; the chat API must store the message once and recognise it in each run.
2. **One run to the conversation, the agents named in `forwardedProps`, their events merged in one stream.** + One
   request per message. − Two runs in one AG-UI stream break the protocol's one run per stream, or need the
   events tagged by `CUSTOM` wrappers the web app must unwrap.
3. **Agents found in the text (`@Leave`).** + Nothing to send apart. − A name in a sentence would start an agent;
   renaming an agent breaks old messages. OpenBot dropped routing from the text for these reasons.
4. **One chat API request carrying the message and the agents named; the chat API starts the runs.** + The message
   is stored with all its agents at once, even if the browser closes. − The person's message travels outside
   AG-UI: the web app is no longer a plain AG-UI client of the chat.

## Decision

Option 1. The product stays a multi-agent chat over AG-UI: building agents is out of the product, and nothing in it
speaks A2A.

- A conversation holds a list of agents. An agent joins it only through a chat API request, accepted only if the
  agent registry offers that agent to the person, asked with their token
  ([ADR 17](0017-agents-filtered-per-keycloak-group-by-the-agent-registry.md)). The web app adds the agents chosen
  at the start before the first run of the conversation, and an agent added later the same way. A run to an agent
  the conversation does not hold is refused.
- Every message of the person travels in an AG-UI run, never in a request of another kind.
- The web app starts one run per agent named, on `/api/agents/<agent>/ag-ui`, with the conversation as `threadId`
  and the person's message under the same `id`. The chat API stores the message once and links each reply to it
  and to its agent. With a single agent, the web app runs it without the person naming it.
- A message that names no agent goes in a run on `/api/conversations/<conversation>/ag-ui`: the chat API stores it
  and ends the run at once, without reaching any agent.
- Each agent gets its own AG-UI thread per conversation, minted by the chat API and never sent to the web app. A
  person who sends someone else's conversation identifier cannot reach that person's session at the agent, and two
  agents served by one runtime never share a session.
- The chat API holds at most one run per agent and conversation: a run to an agent already running is refused as
  busy. Following, stopping and asking a new reply work per agent.
- The catalog, the registry check and the agent's authentication run for each agent named, as before
  ([ADR 4](0004-per-agent-authentication.md), [ADR 20](0020-person-token-exchanged-for-the-audience-an-agent-declares.md)).

## Consequences

- The Chat database stores the agents of a conversation, the agent thread of each, and the agent of each reply.
- An unreachable agent fails its own reply only; the others go on.
- A run the browser never sent, its tab closed between two requests, leaves its agent without the message: the
  message is kept as meant for the agents whose runs arrived, and the person names the other one again.
- An agent chosen at the start and not named yet stays in the conversation: it can be named later.
- The web app follows several streams at once in one conversation.
- The runs held in memory grow with the agents named at once; one chat API instance still holds them all
  ([ADR 7](0007-agent-run-detached-from-the-browser.md), [R4](../overview.md#accepted-risks)).
- The model shows the Chat UI adding agents to a conversation, and a scenario where two agents reply to one
  message.
