---
name: Chat with an agent
status: done
milestone: C1
priority: 1
adr: [1, 2, 3, 4, 12]
packages: [chat-api, chat-ui]
---

# Chat with an agent

## Goal

Marie, a business user, chats from one place with the agents the company offers, each run elsewhere by its
owner. She picks an agent, sees its reply arrive as it is written, and finds her conversations again from one
session to the next.

## Out of scope

- Several agents in one conversation, building or publishing agents: out of the vision.
- An agent asking Marie a question mid-reply, an agent asking her to sign in elsewhere, files produced by an
  agent: not in V1.
- The agent's tool calls and reasoning: ignored in V1, only the reply text is shown.
- Agents that do not stream their reply.
- Resuming a reply cut between the chat and the agent: the reply ends in error.

## Business rules

- The chat offers the agents declared and deployed in the agent registry
- An agent is shown by its title and description
- A conversation talks with the single agent chosen when it starts
- An agent that declares an opening message speaks first
- The opening message is never shown to Marie
- A conversation is listed once Marie writes in it
- The reply appears as the agent writes it
- A web address in a reply opens in a new tab
- The agent receives the whole conversation with every message
- The chat authenticates to each agent the way the agent declares
- An agent error is shown in the conversation
- Marie can stop a reply while it is written
- A stopped reply keeps what the agent had already written
- Marie can ask the agent for a new reply to her last message
- A new reply replaces the previous one
- A reply cut by Marie's connection goes on when she comes back
- Each person sees only their own conversations
- The most recent conversation comes first
- A conversation is titled by the start of its first message
- Marie goes on with a conversation where she left it
- Marie can rename her conversation
- An archived conversation leaves the list without being deleted

## Open questions

None for now.
