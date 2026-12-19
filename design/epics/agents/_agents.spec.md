---
name: Add an agent to a conversation
status: todo
milestone: C1
priority: 2
adr: [17, 23, 24, 26]
packages: [chat-api, chat-ui]
---

# Add an agent to a conversation

## Goal

Marie, a business user, brings another agent into a conversation under way, so it answers knowing what was
already said. She sees at any time which agents the conversation holds.

## Out of scope

- Removing an agent from a conversation: epic "Leave a conversation".
- Inviting a person: epic "Invite a person".
- Choosing agents when the conversation starts: epic "Chat with an agent".

## Business rules

- Marie can add an agent to a conversation under way
- Only an agent offered to the person can be added
- An agent added to a conversation already started does not speak first
- Marie sees which agents a conversation holds

## Open questions

- Naming an agent the conversation does not hold yet: does it add it, or must Marie add it first?
