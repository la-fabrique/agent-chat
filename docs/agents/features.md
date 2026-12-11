# What Agent Chat does with your agent

Each feature as the person in the chat lives it, and what your agent has to do for it. Exact fields and events:
[agent contract](reference/agent-contract.md).

| Feature | What the person sees | What your agent does |
|---|---|---|
| **Agent list** | Your agent's title and description in the list of agents | Nothing: it is [declared](how-to/declare.md) in the registry |
| **Streamed replies** | The reply appears as it is written | Streams its text in `TEXT_MESSAGE_*` events, piece by piece |
| **Conversations kept** | Reopen a conversation tomorrow and go on | Nothing: every run carries the whole conversation, so your agent can stay stateless |
| **Replies that survive the network** | Closing the tab or losing the network does not lose the reply | Nothing: the run goes on without the browser |
| **Stop** | The reply stops; what was written stays | Stops working when its HTTP connection is closed |
| **New reply** | Asks for another reply to the same message | Answers a new run; see [new reply](#new-reply) |
| **Actions shown** | A line per tool your agent runs: running, done, didn't work, interrupted; open, what was sent and what came back | Streams its tool calls in `TOOL_CALL_*` events, results included |
| **Questions to the person** | A question with choices to click, for example "Confirm" / "Cancel" | Calls the `ask_person` tool; see [ask the person](how-to/ask-the-person.md) |
| **Errors** | A short message under the reply | Ends the run with `RUN_ERROR` and a `message` written for the person |
| **English and French** | The chat follows the browser language | Answers in the language the person writes in: the chat sends no language |

## Good to know

- **Your agent does not know who it talks to, unless it asks.** It receives the conversation, not the person's
  identity: with the `oidc` [auth mode](how-to/oidc.md), the token identifies Agent Chat, not the person. To learn who
  writes, declare an audience: Agent Chat then sends the person's token for it ([learn who writes](how-to/person-token.md)).
- **What an action shows, the person reads.** Its label is the tool's name (`read_leave_balance` reads "Read leave
  balance"), and its input and result are shown as they are: no secret in either.
- **An action is "done" once it has a result**, even an error message: the protocol has no way to say a result
  failed. Without a result, it is "done" when the run finishes, "didn't work" when the run ends with `RUN_ERROR`,
  "interrupted" when the person stops the reply.
- **Your agent's earlier actions are not sent back.** The history carries the messages and the questions, not the
  tools your agent ran: an agent that needs them keeps them itself, under the conversation's `threadId`.
- **Shown today:** text, tool calls and run errors. Reasoning, state, steps and activity events are not shown.

## New reply

The person asks for another reply to their last message. Your agent gets a new run, on the same `threadId`, whose
history stops at that message, under a new message `id`: the previous reply is not in it. An agent that keeps its
own session per thread sees the message a second time, as a new one.
