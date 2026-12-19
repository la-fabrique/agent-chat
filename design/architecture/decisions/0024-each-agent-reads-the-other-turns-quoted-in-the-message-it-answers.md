---
status: proposed
date: 2026-12-19
elements: [chatApi, aiAgent]
supersedes: null
superseded-by: null
---
# 0024. Each agent reads the other turns quoted in the message it answers

## Context

An agent named in a conversation must answer knowing what was said, the replies of the other agents included: Payroll
answers "and over two weeks?" from the days Leave gave. The chat API resends the whole history on every run
([ADR 3](0003-history-kept-by-the-chat-api.md)), but Docker Agent, the demo agent, keeps its own session and reads only
the trailing user messages of a run: a turn placed between two earlier messages never reaches it.

AG-UI 1.0 gives user and assistant messages an optional `name`, "an optional display name for the author, for
providers that distinguish several participants in one role". The Anthropic Messages API has no author name, and an
agent framework may drop it. OpenBot, studied for this, sets `name` but none of its agents reads it; it hands another
speaker's words to an agent as "context set out inside the ask, each turn attributed to whoever said it", never as
turns of its own.

## Options considered

1. **Every turn as a message, the other agents' replies as assistant messages with their `name`.** + The standard
   field, as the spec defines it. − Docker Agent never reads them; a model that drops `name` takes them for its own.
2. **The other agents' replies as user messages with their `name`.** + Read as someone else's words. − Docker Agent
   never reads them either; gives the user role a meaning the spec does not give it: a message from the person.
3. **The turns the agent did not take part in, quoted in the user message it answers, each with its author.** + Read
   by every agent, whether it keeps a session or not, whatever its model. − A text convention of the chat, not in
   AG-UI; the quoted turns make each run larger.
4. **The turns in the `context` of `RunAgentInput`, the field AG-UI gives for context handed to the agent
   (`description`, `value`).** + A standard field; the messages stay what the person wrote. − Docker Agent does not
   read `context`: its AG-UI server reads only `threadId`, `runId`, `messages`, `tools` and `resume`
   (`pkg/agui/input.go` of la-fabrique/docker-agent at commit `5490758`).

## Decision

Option 3, with `name` set as well.

- The user message an agent answers starts with the turns of the conversation since the agent's previous message,
  that it did not take part in: the person's messages not meant for it and the other agents' replies, in the order
  they were written, inside a block the chat API introduces in English. Each turn is one line, a JSON object
  `{"author": …, "text": …}`: a line break or an author's name written inside a quoted text stays inside its string
  and cannot pass for another turn. The person's text follows the block.
- A run that answers a question carries no message of the person
  ([ADR 25](0025-only-a-message-to-the-asking-agent-closes-its-question.md)): when turns are to be quoted, the chat
  API adds, after the answer, a user message that holds the block alone.
- The agent's own replies stay assistant messages, and the messages meant for it user messages. Every assistant
  message carries the `name` of the agent that wrote it, every user message the name of the person.
- The chat API builds the same messages on every run from what it keeps: an agent without history reads what an agent
  with a session read at the time.
- Only text is quoted: the other agents' actions, reasoning and questions stay out, as an agent's own actions and
  reasoning already do ([ADR 10](0010-agent-actions-shown-not-resent.md),
  [ADR 19](0019-agent-reasoning-shown-not-resent.md)). A file of a quoted message is quoted by its name only
  ([ADR 15](0015-files-carried-in-the-ag-ui-message-and-kept-in-the-chat-database.md)).

## Consequences

- An agent answers knowing what the others said, without taking it for its own words.
- An agent reads a quoting convention of the chat: how the demo agent's model reads it must be tested,
  [H1](../overview.md#hypotheses-to-confirm).
- An agent that goes on from the answer to its question knows what was said while the question waited. Docker Agent
  reads the tool results and the user messages that follow them in one run (`pkg/agui/input.go`, same commit); that it
  goes on from both is part of H1.
- A run grows with the turns quoted, on top of the history resent.
