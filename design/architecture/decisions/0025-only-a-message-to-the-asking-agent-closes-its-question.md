---
status: proposed
date: 2026-12-19
elements: [chatApi, chatUi, aiAgent]
supersedes: "0009"
superseded-by: null
---
# 0025. Agent asks the person through a frontend tool; only a message to that agent closes its question

## Context

A conversation now holds several agents ([ADR 23](0023-several-agents-in-a-conversation-one-ag-ui-run-per-named-agent.md)).
Under [ADR 9](0009-agent-asks-the-person-through-a-frontend-tool.md), any message written while a question waits
closes it: asking Payroll how much the week costs would close Leave's question about booking it. Everything else in
ADR 9 still holds and is restated here.

Some agents must not act without the person's approval (booking leave, sending a message). The agent decides when
to ask and which choices to offer; the chat shows the question, sends the answer back, and the agent goes on. The
question waits for the answer, also after the person leaves, and stays in the conversation.

AG-UI offers two ways to pause a run: interrupts (`RUN_FINISHED` with an `interrupt` outcome, answered by
`resume`) and frontend tools (tools the client offers in `tools`, whose calls the client answers with a `tool`
message in the next run). Docker Agent 1.170 implements interrupts only for its own tool approval (fixed choices:
approve, approve in context, reject) and for MCP elicitations, and holds paused runs in memory. Frontend tools are
implemented on the branch `feat/ag-ui-frontend-tools` of la-fabrique/docker-agent (upstream pull request
docker/docker-agent#5122, open), which keeps a pending call across a restart.

## Options considered

The options of ADR 9, unchanged:

1. **AG-UI interrupts.** + The agent's own approval policy decides. − Choices fixed by the agent runtime, or an
   MCP server needed to word the question; a paused run is lost when the agent restarts.
2. **A frontend tool `ask_person` offered by the chat API on every run.** + Any question with the choices the
   agent words; the agent's instruction decides when to call it; the pending call survives restarts. − The tool's
   name and schema are a contract of the chat; an agent that rejects frontend tools cannot be reached.

## Decision

Option 2. The chat API adds the tool `ask_person` (`question`, `choices`) to the `tools` of every run, whatever the
browser sends. It stores the call with its question and choices in the history, and the answer as the result of
the call. A run that answers a question carries that result and no new message. The Chat UI shows the question with
its choices and sends the choice.

A question belongs to the agent that asked it:

- Several agents can each have a question waiting. The person answers each one on its own, in a run to its agent:
  with a question of Leave and one of Payroll waiting, they answer both, or one and leave the other waiting.
- A message closes the waiting question of each agent it names, and of no other: the agent tells the model the
  question got no answer. A message that names Leave and Payroll closes both questions; one that names Leave alone
  leaves Payroll's waiting; one that names no agent closes none. The only agent of a conversation is named by every
  message.
- Another agent never receives the question nor its answer.

An answer that cannot be taken changes nothing but its own question:

- A choice the agent did not offer is refused, and the question keeps waiting.
- A second answer, or an answer to a question a message has closed, is refused: the first answer, or the closing,
  stands.
- An answer the agent never received, the agent being unreachable or no longer offered to the person, is withdrawn:
  the question waits again and the person can answer once more.

The demo agent runs a Docker Agent image built from la-fabrique/docker-agent at commit `5490758`
(`feat/ag-ui-frontend-tools`), until a Docker Agent release includes frontend tools.

## Consequences

- An agent must accept frontend tools in AG-UI; Docker Agent releases up to 1.170.1 reject them.
- The Chat database stores tool calls and their results next to the messages; a waiting question survives a chat
  API restart.
- The demo agent's image is built locally from the fork until it is released upstream.
- The person can ask another agent before answering a question; what was said meanwhile reaches the asking agent
  with the answer ([ADR 24](0024-each-agent-reads-the-other-turns-quoted-in-the-message-it-answers.md)).
- Several questions can wait at once in a conversation, each answered or closed on its own.
- The model needs no new relationship: the question and the answer travel on the existing Chat UI → chat API →
  AI agent links.
