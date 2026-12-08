---
status: accepted
date: 2026-12-08
elements: [chatApi, chatDb, chatUi, agentRegistry, aiAgent]
supersedes: null
superseded-by: null
---
# 0012. An agent speaks first through a hidden opening message it declares in the registry

## Context

An agent may want to greet the person before they write, in their language. AG-UI has no welcome message: an agent
only answers a run, and Docker Agent refuses a run whose messages do not end with a user message. Docker Agent's
`welcome_message` is specific to it and never sent over AG-UI.

## Options considered

1. **A welcome text shown by the Chat UI.** + No run. − Static, not in the person's language, and the agent never
   knows it was said.
2. **A first run started by the chat with a user message the agent declares.** + Any AG-UI agent gets a normal run;
   the greeting is written by the agent, in the person's language. − The chat keeps a message the person never wrote.

## Decision

Option 2. The agent declares its opening message in the annotation `la-fabrique.github.io/opening-message`; the
registry's admission hook refuses an empty one. When the Chat UI shows a new conversation with such an agent, it starts
a run without any message; the Chat API then sends the agent a single user message: the declared text, followed by `The
user's language is: <language>`, the language the person's browser prefers (`Accept-Language`) among those the chat
speaks, as for every text the chat writes for them. The Chat API refuses such a run on a conversation it already keeps,
and from an agent that declares no opening message.

The Chat database keeps the opening message flagged as such: the agent receives it on every run, the person never
sees it, and it does not title the conversation. A conversation is listed once the person writes in it, or answers a
question the agent asked in its greeting, so that a greeting left without an answer stays out of the list. A greeting
that fails is removed with its conversation: the person is greeted again in a new one.

## Consequences

- The Chat database stores whether a message is an opening message and whether a conversation is listed.
- The catalog tells the Chat UI whether an agent speaks first, never the text of its opening message.
- An agent declares its opening message in English or in any language it understands; the greeting's language comes
  from the person's browser, not from the declaration nor from their account.
