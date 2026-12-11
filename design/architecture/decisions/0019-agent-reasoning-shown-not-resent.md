---
status: accepted
date: 2026-12-11
elements: [chatApi, chatDb, chatUi, aiAgent]
supersedes: null
superseded-by: null
---
# 0019. Agent's reasoning kept and shown, not sent back; encrypted reasoning neither kept nor shown

## Context

While an agent thinks before it replies, the person sees nothing move and cannot tell why it answers as it does.
AG-UI 1.0 streams the agent's reasoning as messages of their own (`REASONING_MESSAGE_START`, `_CONTENT`, `_END`, or
`REASONING_MESSAGE_CHUNK`, which may leave out its message after the first), within a phase (`REASONING_START`,
`REASONING_END`). An agent may also send its reasoning only as `REASONING_ENCRYPTED_VALUE`: an opaque artefact of its
provider, which nobody can read. The chat API already relays every event to the browser unchanged, but keeps only text,
questions and actions ([ADR 11](0011-agent-actions-end-with-the-reply.md)); the person must find the reasoning again
when the conversation is reopened ([ADR 3](0003-history-kept-by-the-chat-api.md)).

## Options considered

1. **Keep the reasoning and send it back to the agent on every run**, encrypted value included. + An agent without its
   own history gets back what it thought. − The chat keeps an artefact it cannot read; an agent that keeps its own
   session gets its reasoning twice; every run grows with each reasoning.
2. **Keep the readable reasoning to show it, without sending it back; drop the encrypted value**, as actions are kept.
   + Nothing new for the agent, runs stay the size they are today, the chat keeps only what the person can read.
   − An agent without its own history does not see its earlier reasoning, as today.

## Decision

Option 2. The chat API keeps each reasoning message of the agent as a message of the conversation, from its first
readable text, in the order of the agent's events, under an id derived from the agent's reasoning message, so that
the Chat UI following the run finds it again. A reasoning ends with its `REASONING_MESSAGE_END`, or with the reply,
however the reply ends. What the agent writes after a reasoning goes after it, as after an action. The Chat UI shows
each reasoning as a folded line, "Thinking…" while the agent thinks in the reply being written, then "Thought".
`REASONING_ENCRYPTED_VALUE` is relayed as any event, but neither kept, shown nor sent back. The agent gets only
messages and questions, as before.

## Consequences

- The Chat database stores the reasoning text, and whether it ended, next to the messages.
- A reasoning without readable text leaves no trace in the conversation.
- [ADR 3](0003-history-kept-by-the-chat-api.md) holds as [ADR 11](0011-agent-actions-end-with-the-reply.md) left
  it: the chat keeps more than the agent receives.
- The model needs no new relationship: the reasoning travels on the existing AI agent → chat API → Chat UI links; a
  [dynamic view](../workspace.html#seeAgentReasoning) shows the flow.
