---
name: See an agent's reasoning
status: in progress
milestone: C8
priority: 1
adr: [3, 11, 19]
packages: [chat-api, chat-ui]
---

# See an agent's reasoning

## Goal

While an agent thinks before it replies, Marie sees nothing move, and cannot tell why it answers as it does. The
agent's reasoning shows in the conversation as a discreet line, where it happened, read the same way as its actions;
Marie opens it to read what the agent thought.

## Out of scope

- Reasoning the agent keeps unreadable: the chat shows nothing of it.
- Joining the reasoning to the line of adjacent actions: each reasoning keeps its own line.
- A look specific to one agent: every reasoning reads the same way.

## Business rules

- The agent's reasoning appears in the conversation, where it happened
- A reasoning says in its label whether the agent is thinking or has thought
- A reasoning is folded; open, it shows what the agent thought
- Only reasoning Marie can read is shown
- The reasoning stays in the conversation

## Open questions

None for now.
