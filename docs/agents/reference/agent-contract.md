# Agent contract

What Agent Chat sends your agent and what it reads back. Agent Chat is an [AG-UI](https://docs.ag-ui.com/) client:
any AG-UI server that follows this page works, whatever framework it is built with.

## The request

One run per message, or per answer to a question:

```http
POST <the address of your deployment>        e.g. http://leave.hr.internal:8080/ag-ui
Content-Type: application/json
Accept: text/event-stream
Authorization: Bearer <token>                only when your agent declares an auth mode
```

- The address is the one the registry gives your [deployment](declaration.md#deployment): plain `http`.
- Redirects are not followed: answer at the declared address.
- The token is the one of your agent's [auth mode](declaration.md#auth-modes): a fixed token, or an OpenID Connect
  token.

## The body: `RunAgentInput`

| Field | Value |
|---|---|
| `threadId` | One per conversation, the same for every run of it. Only Agent Chat and your agent know it |
| `runId` | New on every run |
| `messages` | The whole conversation, oldest first; see [messages](#messages) |
| `tools` | Always exactly one tool, `ask_person`; see [ask_person](#ask_person) |
| `context` | `[]` |
| `state` | `{}` |
| `forwardedProps` | `{}` |

> [!IMPORTANT]
> Your agent must accept a run whose `tools` is not empty, even if it never calls `ask_person`. An AG-UI server that
> refuses frontend tools fails every run: the released Docker Agent (1.170.1) answers
> `400 tools: frontend tools are not supported` ([its AG-UI docs](https://docker.github.io/docker-agent/features/ag-ui/)). See
> [build the agent](../tutorial.md#2-get-docker-agent).

### Messages

| Role | What it is |
|---|---|
| `user` | A message of the person, text in `content` |
| `assistant` | A reply of your agent, text in `content` |
| `assistant` with `toolCalls` | A question your agent asked with `ask_person` |
| `tool` | The answer to that question: `toolCallId` of the call, the choice in `content` |

The tools your agent ran itself are not in the history. A question the person left to write a new message instead
gets the result `The person did not answer this question and wrote a new message instead.`

## The response: AG-UI events over SSE

| Event | Required | What the person sees |
|---|---|---|
| `RUN_STARTED` | yes, first | Nothing; until it comes, the conversation is not recorded |
| `TEXT_MESSAGE_START`, `TEXT_MESSAGE_CONTENT`, `TEXT_MESSAGE_END` (or `TEXT_MESSAGE_CHUNK`) | | The reply, as it streams |
| `TOOL_CALL_START`, `TOOL_CALL_ARGS`, `TOOL_CALL_END` | | An action, running; or a question for `ask_person` |
| `TOOL_CALL_RESULT` | | The action, done, with its result; without one, the action is done when the run finishes |
| `RUN_FINISHED` | yes, last | The reply ends |
| `RUN_ERROR` | instead of `RUN_FINISHED` | Its `message`, as is, under the reply: write it for the person |

Other events (reasoning, state, steps, activity, `TOOL_CALL_CHUNK`) are relayed but not shown.

## ask_person

The tool Agent Chat offers in every run, to ask the person a question before acting:

```json
{
  "name": "ask_person",
  "description": "Ask the person a question and let them pick one of the choices, for example to confirm an action before doing it. The result is the choice the person picked.",
  "parameters": {
    "type": "object",
    "required": ["question", "choices"],
    "additionalProperties": false,
    "properties": {
      "question": { "type": "string", "description": "The question, as the person reads it." },
      "choices": { "type": "array", "items": { "type": "string" }, "minItems": 2, "description": "The answers the person can pick." }
    }
  }
}
```

Your agent calls it, then ends the run without a result. The answer comes in the next run. Walkthrough:
[ask the person](../how-to/ask-the-person.md).

## Stop

The person stops the reply: Agent Chat closes the HTTP connection. What your agent wrote until then stays in the
conversation; its unfinished actions read "interrupted".

## Errors the person sees

| The person reads | When |
|---|---|
| your `RUN_ERROR` `message` | your agent ends the run with `RUN_ERROR` |
| "the agent cannot be reached" | no connection to the address, or no token for your agent (missing in the vault, refused by the identity provider) |
| "the agent failed" | your agent answers with an HTTP error status, or a stream Agent Chat cannot read |
| "this agent is no longer available" | your agent's deployment was removed, or is not ready |
