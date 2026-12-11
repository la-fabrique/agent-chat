---
name: Tell an agent who writes
status: done
milestone: C10
priority: 1
adr: [4, 8, 20]
packages: [agent-registry, chat-api]
---

# Tell an agent who writes

## Goal

Some agents must know who writes to them: the "Leave" agent reads the leave balance of the person who asks, and its
leave tools must show Marie her own days, never Jean's. The chat tells such an agent who writes, in a form its tools
can check, without the agent having to trust the chat's word. An agent that does not ask never learns it.

## Out of scope

- What the agent and its tools do with who writes: their concern, not the chat's.
- How the agent passes who writes on to its tools: the agent's concern.
- Who may use the agent at all: epic "Offer agents by group".

## Business rules

- An agent that asks to know who writes learns it with each message
- An agent that does not ask never learns who writes
- An agent the chat cannot tell who writes cannot be reached

## Open questions

None for now.
