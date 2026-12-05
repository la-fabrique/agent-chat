---
status: accepted
date: 2026-12-05
elements: [chatApi, chatDb, chatUi, aiAgent]
supersedes: "0010"
superseded-by: null
---
# 0011. Agent's actions kept and shown, not sent back; an action without a result ends with the reply

## Context

[ADR 10](0010-agent-actions-shown-not-resent.md) keeps the agent's actions to show them, without sending them back,
and shows an action without a result as interrupted once the reply ended without failing. AG-UI 1.0 says otherwise:
`TOOL_CALL_RESULT` may never arrive in the stream, `TOOL_CALL_END` only closes the call's arguments, and text and tool
calls may interleave, even within one text message. An agent that streams no result would show every action of a
finished reply as interrupted; text written after an action in a message begun before it would be kept before it.

## Options considered

1. **Keep ADR 10's states.** + Nothing to change. − A finished reply shows actions as interrupted for agents that
   follow the protocol; the text after an action lands before it.
2. **End an action without a result with its reply, and keep text after the action it follows.** + Every agent that
   follows the protocol is shown as it ran. − One more state to keep; a message continued after an action becomes two.

## Decision

Option 2, the rest of ADR 10 unchanged: the chat API keeps each call of a tool other than `ask_person` as an action,
in the order of the agent's events, and sends the agent only messages and questions. An action without a result is
running while the reply runs, done once the reply finished (kept as `finished`), failed once it failed, interrupted
once it was stopped. What the agent writes after a call goes after it, even when it goes on with a message begun
before; that part's id derives from the agent's message and call, so that the Chat UI following the run again finds it.

## Consequences

- The Chat database stores whether an action finished without a result.
- An action is never shown as failed while the reply goes on, nor done before the reply finishes: the protocol says
  neither.
- An agent's message continued after a call is kept as two messages, sent back as such on the next run.
- The model needs no new relationship: the [dynamic view](../workspace.html#seeAgentActions) of ADR 10 still holds.
