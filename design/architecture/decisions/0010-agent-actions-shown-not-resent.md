---
status: superseded
date: 2026-12-05
elements: [chatApi, chatDb, chatUi, aiAgent]
supersedes: null
superseded-by: "0011"
---
# 0010. Agent's actions kept and shown, not sent back to the agent

## Context

While an agent works, the person sees nothing until the answer arrives. AG-UI already streams the tools the agent
runs itself (`TOOL_CALL_START`, `TOOL_CALL_ARGS`, `TOOL_CALL_END`, `TOOL_CALL_RESULT`); the chat API relays them to
the browser but keeps only `ask_person`. The person must find each action again when the conversation is reopened, so
the chat has to keep them ([ADR 3](0003-history-kept-by-the-chat-api.md): the chat API keeps the history). `TOOL_CALL_RESULT` carries no error flag:
only a `tool` message of a snapshot has one.

## Options considered

1. **Keep the actions and send them back to the agent on every run**, as calls and results. + What the chat keeps
   stays what the agent knows ([ADR 3](0003-history-kept-by-the-chat-api.md)). − An action stopped or failed has no result, so the chat must invent
   one; an agent that keeps its own session gets its tool calls twice; every run grows with each result.
2. **Keep the actions to show them, without sending them back.** + No result invented, nothing new for the agent,
   runs stay the size they are today. − An agent without its own history does not see its earlier actions, as today.

## Decision

Option 2. The chat API saves each call of a tool other than `ask_person` as an action of the conversation, in the
order of the agent's events: its tool, the input, the result once it comes, and whether the reply failed before the
result. It sends the agent only messages and questions, as before. The Chat UI shows each action as a line, its state
derived: no result while the reply runs is running; no result once the reply failed is failed; otherwise
interrupted.

## Consequences

- The Chat database stores actions next to the messages; their order is the order of the events.
- An action is never shown as failed while the reply goes on: the protocol's result does not say so.
- [ADR 3](0003-history-kept-by-the-chat-api.md) no longer holds word for word: the chat keeps more than the agent receives.
- The model needs no new relationship: the actions travel on the existing AI agent → chat API → Chat UI links; a
  [dynamic view](../workspace.html#seeAgentActions) shows the flow.
