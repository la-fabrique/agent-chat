---
status: proposed
date: 2026-12-19
elements: [chatApi, chatDb, chatUi, agentRegistry, aiAgent]
supersedes: "0012"
superseded-by: null
---
# 0026. An agent speaks first only in a conversation where the person has not written yet

## Context

A conversation now starts with one or several agents, and agents are added to it later
([ADR 23](0023-several-agents-in-a-conversation-one-ag-ui-run-per-named-agent.md)). Under
[ADR 12](0012-agent-opening-message.md) the chat API refuses an opening run on a conversation it already keeps: the
second agent chosen at the start could never greet. An agent added once the person has written must not greet: the
conversation is already under way. Everything else in ADR 12 still holds and is restated here.

An agent may want to greet the person before they write, in their language. AG-UI has no welcome message: an agent
only answers a run, and Docker Agent refuses a run whose messages do not end with a user message. Docker Agent's
`welcome_message` is specific to it and never sent over AG-UI.

## Options considered

The options of ADR 12, unchanged:

1. **A welcome text shown by the Chat UI.** + No run. − Static, not in the person's language, and the agent never
   knows it was said.
2. **A first run started by the chat with a user message the agent declares.** + Any AG-UI agent gets a normal run;
   the greeting is written by the agent, in the person's language. − The chat keeps a message the person never wrote.

## Decision

Option 2. The agent declares its opening message in the annotation `la-fabrique.github.io/opening-message`; the
registry refuses an empty one. When the Chat UI shows a new conversation, it starts a run without any message for each
agent chosen that declares one, after adding the agents chosen to the conversation
([ADR 23](0023-several-agents-in-a-conversation-one-ag-ui-run-per-named-agent.md)); the Chat API then sends that agent a
single user message: the declared text, followed by `The user's language is: <language>`, the language the person's
browser prefers (`Accept-Language`) among those the chat speaks, as for every text the chat writes for them. The Chat
API refuses such a run on a conversation where the person has already written, on an agent already sent its opening
message, and from an agent that declares none. An agent added once the person has written never gets its opening
message. An agent the person names before it greeted, its greeting late or failed, replies to their message and never
gets its opening message either. An agent chosen that declares none gets no run before the person names it.

The Chat database keeps the opening message flagged as such: its agent receives it on every run, the other agents
never, though they receive its greeting; the person never sees it, and it does not title the conversation. A
conversation is listed once the person writes in it, or answers a question an agent asked in its greeting, so that
greetings left without an answer stay out of the list. A greeting that fails is removed; a conversation left with no
greeting is removed with it, and the person is greeted again in a new one.

## Consequences

- The Chat database stores whether a message is an opening message and whether a conversation is listed.
- The catalog tells the Chat UI whether an agent speaks first, never the text of its opening message.
- An agent declares its opening message in English or in any language it understands; the greeting's language comes
  from the person's browser, not from the declaration nor from their account.
