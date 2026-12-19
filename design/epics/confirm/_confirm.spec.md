---
name: Confirm an agent's action
status: in progress
milestone: C2
priority: 1
adr: [3, 7, 24, 25]
packages: [chat-api, chat-ui]
---

# Confirm an agent's action

## Goal

Some agents must not act without Marie's approval: booking leave, sending a message, deleting data. The agent
asks her in the conversation and offers the choices; Marie answers with one click and the agent goes on. The
question and her answer stay in the conversation.

## Out of scope

- Deciding when an agent must ask: the agent's rule, not the chat's (vision: no control over what agents do).
- Questions with fields to fill (a date, a text): only a choice among those the agent offers.

## Business rules

- The chat offers every agent a way to ask Marie a question
- The agent's question appears in the conversation with the choices it offers
- Marie's answer goes back to the agent, which goes on with its reply
- An answer the agent never received leaves the question waiting
- Once Marie has answered, the reply that follows cannot be asked again
- A question waits for Marie's answer, also after she leaves
- Marie answers a question only once
- Marie answers the question of each agent on its own
- A question left unanswered is closed when Marie writes again to its agent
- The question and Marie's answer stay in the conversation

## Open questions

None for now.
