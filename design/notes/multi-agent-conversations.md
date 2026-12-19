# Multi-agent conversations: what OpenBot does, and what it means for Agent Chat

Research note, 2026-12-18. Not a decision: no ADR, no spec. Agent Chat's vision puts "several agents
in one conversation" **out of scope** (`design/vision.md`). The vision must change first.

Source studied: [CopilotKit/OpenBot](https://github.com/CopilotKit/OpenBot) at commit `358da01`
(release v1.2.25, 2026-12-17), MIT. Read: `docs/`, `CHANGELOG.md`, `api/openapi*`,
`api/asyncapi.yaml`, `shared/`, `app/src`, the `agent-*` harnesses.

> **Main limit of this study.** OpenBot's **server is not in the repository**: it runs from
> published images (`backend-images.env`). Routing, history building and the per-agent prompt are
> known only from the docs, the API contract and the client. Where this note says *inferred*, the
> code that would confirm it is closed.

---

## 1. Conceptual level

### 1.1 Three different things OpenBot calls "multi-Bot"

| Mechanism | Who is in it | Who answers a message | Since |
|---|---|---|---|
| **Group conversation** | 1+ people, 2+ Bots | every Bot in turn, or only the one named | 0.2.0 |
| **Shared conversation** | several people, 1+ Bots | **only the Bots named with `@`**, side by side | 1.2.24 |
| **Hand-off** (`message_bot`) | a Bot asks another Bot | the asked Bot, in a hidden thread; its answer is copied back | 0.0.5 |

"Move to another Bot" is a fourth, unrelated feature: it changes the single Bot of a one-to-one
conversation.

The model that matches "talk with two agents at once" is the **shared conversation**. It is also
the most recent one, and the one OpenBot converges on: in 1.2.25 it dropped the LLM router.

### 1.2 Rules a person lives with (shared conversation)

1. **A Bot answers only when named.** "A Bot answers only when you name it, as in Slack and
   Microsoft Teams" (`docs/how-openbot-works.md:201`). You can name several Bots in one message.
2. **No name, no Bot.** "A message that names no Bot is for the people, unless you're alone in it
   with one Bot: then that Bot answers."
3. **No model routes.** "No model is asked, and a Bot's name in the text does not choose it"
   (`openapi`, `RoutedMessage`). An LLM router existed until 1.2.24 and was removed because it
   was slow and unpredictable.
4. **Each turn has an asker.** "Only the person who asked a Bot can stop it, answer its question
   or decide what it asks to do. Everyone else sees that it is waiting, and on whom."
5. **Bots work for the conversation, not for one person.** In a shared conversation a Bot uses
   nobody's own accounts, memory or saved sign-ins. With an admin option it may use the asker's,
   and the answer is then **private to the asker** until they press *Share with the chat*.
6. **No standing approval.** "A shared conversation offers no standing answer, so it asks each
   time": the person gets *Allow once* / *Don't allow*, never *always allow*.
7. **Everyone sees everything live**: text, tool calls, charts, cards. Late joiners see the
   whole history.
8. **At least one Bot always stays.** The starter or the Bot's owner removes a Bot. The starter
   removes people, and anyone can leave.
9. **A conversation never changes kind.** "Start a shared conversation" from an existing one
   creates a new one and copies nothing (`startedFrom`).

### 1.3 Example with Agent Chat's characters

Marie opens a conversation with the agents **Leave** and **Payroll**.

```
 Marie: "@Leave @Payroll how much does a week of unpaid leave cost me?"
          │
          ├──▶ Leave line   (queued ▶ running ▶ completed)  "You have 12 days left…"
          └──▶ Payroll line (queued ▶ running ▶ completed)  "A week unpaid is −480 €…"

 Marie: "thanks"                      ──▶ no agent answers (nobody named)
 Marie: "@Payroll and over 2 weeks?"  ──▶ Payroll only; it must see Leave's answer above
```

The last line holds the hardest question of the whole topic: **how Payroll reads what Leave
said** (§3.3).

---

## 2. Architecture level

### 2.1 The founding constraint: one thread = one agent

OpenBot, in a code comment: "AN INTELLIGENCE THREAD HAS EXACTLY ONE AGENT"
(`shared/handoff-markers.ts:31`). Everything follows from it:

```
                        ┌─────────────────────────────────────────────┐
  people read this ───▶ │ shared transcript (group_messages)          │  OpenBot's own store,
                        │ author per line: person | bot, askedBy, …   │  NOT an AG-UI thread
                        └──────────────┬──────────────────────────────┘
                     server writes     │      server builds each agent's input
             ┌─────────────────────────┼─────────────────────────┐
             ▼                         ▼                         ▼
   ┌───────────────────┐     ┌───────────────────┐     ┌───────────────────┐
   │ thread (conv,Leave)│    │thread (conv,Payroll)│   │ scratch thread    │
   │ AG-UI runs of Leave│    │AG-UI runs of Payroll│   │ (hand-off, hidden)│
   └───────────────────┘     └───────────────────┘     └───────────────────┘
```

- **One AG-UI thread per (conversation, agent)** (`group_bot_threads`). In a shared conversation
  that thread "belongs to the conversation rather than to a person".
- **One shared transcript** owned by the server, with an author on every line. It is the truth
  that people read. The AG-UI threads are what each agent reads.
- **Runs are started by the server, with no browser** ("headless"). In OpenBot the one-to-one
  chat goes through CopilotKit in the browser; group and shared conversations do not: "the person
  posts a message, the server runs every addressed Bot through the ordinary headless AG-UI path"
  (`app/src/components/channels/group-chat.tsx:94-106`).

**Agent Chat already has most of this:** the chat API keeps the history (ADR 3), runs detached from
the browser (ADR 7), and the agent's thread `context_id` is separate from the conversation id. What
is missing is one `context_id` **per agent**, an author on each message, and one run slot **per
agent**.

### 2.2 Sending a message

```
 chat-ui ── POST message {id, text, agentIds:[leave,payroll], mentions:[…]} ──▶ chat-api
                                                                                  │
   1. store the person's line (client id, idempotent)                             │
   2. for each named agent: create its reply line, status "queued", askedBy=Marie │
   3. for each agent free: start a run; a busy one stays queued (one turn/agent)  │
   4. answer {queued: true|false}                                                 │
```

- **Routing is structured** (`botIds`), not read from the text. The `@Name` stays in the text for
  people and for the model.
- **The reply lines exist before any token arrives.** So two parallel answers never mix in one
  bubble, and their order is fixed at send time, not by who answers first.
- **One turn per agent at a time.** A second `@Leave` while Leave works stays `queued` ("Waiting
  for its turn"). It can be cancelled (status `withdrawn`).

### 2.3 Live streams

- Each running line is followed **by itself**: one stream per (agent thread, `runId`). OpenBot
  allows at most 4 at once; the others are refreshed by polling the transcript every 1.5 s (for at
  most 10 min).
- A conversation-level socket carries only **hints**: turn state, presence, typing. A hint never
  carries data: the client reads the transcript again.
- **The transcript is the truth, a stream is an accelerator.** While a line runs, "the longer
  wins" between streamed text and saved text.

Agent Chat today: one SSE stream per conversation (`GET /api/conversations/:id/reply`), one slot.
It needs either one stream per running line, or one multiplexed stream where every AG-UI event is
tagged with its line. §3.5 compares the two.

### 2.4 Bot-to-Bot hand-off (a later step, not required for the first version)

- A Bot calls the `message_bot` tool. The server decides target, authority, depth and where the
  answer lands, **never the model**: "A Bot able to write its own attribution could claim to be
  another one."
- The asked Bot runs in a **hidden scratch thread** and receives the asking conversation **as
  quoted context inside the ask**, never as its own turns.
- Its answer is copied **word for word** into the asking conversation, under its own name, with no
  model rewriting it.
- Directional grants, admin only. Caps: `BOT_HANDOFF_MAX_DEPTH` (default 1),
  `BOT_HANDOFF_MAX_PER_RUN` (default 3). Both "refuse rather than truncate". Every refusal is
  audited.
- In a group, an `@Name` written **by a Bot** in its reply triggers a hop under the same caps.

This is orchestration, which the vision rejects twice ("teams of agents working together"). Keep it
out of the first version.

### 2.5 Identity and authority

- Every run carries an **actor** (the asker) and an **initiator** (person, routine, hand-off…).
  They are distinct: a hand-off runs "as the person who began the conversation".
- In a shared conversation no personal resource is used by default.

For Agent Chat this hits ADR 20: the **person's token exchanged per agent**. With one person per
conversation (the only case if we keep a single human), nothing changes: the asker is the owner.
With several people, sending Marie's token on a turn that Paul reads is exactly what OpenBot
forbids by default.

---

## 3. Implementation level: details not to miss

### 3.1 Data model

| Today (`packages/chat-api/sql/schema.sql`) | Needed |
|---|---|
| `conversations.agent`, `agent_name` NOT NULL | a `conversation_agents` table: (conversation, agent, name, `context_id`, position, added_at) |
| `UNIQUE (owner, agent, context_id)` | unique per (conversation, agent) |
| `messages` without an author | `author_kind` (person \| agent \| system) and `author_agent` / `asked_by` |
| `PK (conversation_id, id)`, the id **given by the agent** | **two agents may reuse the same id** ("1", "msg-1"…): `saveReply` would overwrite the other agent's text (`ON CONFLICT DO UPDATE`). Key by (conversation, agent, id), or mint our own id |
| no status on a reply | `queued \| running \| waiting \| completed \| failed \| stopped`, an extensible list |
| `agent_name` kept in the conversation row | keep the name **on each line** too: a removed agent must still show as "Leave", not as an unknown id |

### 3.2 Routing (`@`)

- The composer sends `agentIds[]`, **chips only**. Do not parse the text: OpenBot's client ignores
  a typed `@Name`, yet its API doc says the server reads it. Pick one rule. Chips only is simpler
  and predictable.
- If the text is ever parsed: longest match first (`@Ops Lead` vs `@Ops`), no `@` right after a
  letter or digit (`jo@sam.com`), and an ambiguous name is refused (`BOT_NAME_AMBIGUOUS`) (fixes in
  CHANGELOG 0.1.0 and 0.1.1).
- Cap the mentions (OpenBot: 20 agents per conversation, 20 mentions per message).
- A message with no agent named: decide the rule. With a single human, "no `@`" probably means
  *the last agent that answered*, or *every agent*. OpenBot's "nobody answers" only makes sense
  with several people.

### 3.3 What each agent receives: the critical point

The chat API sends the whole history on every run (ADR 3). Today messages carry only
`{id, role, content}`. With two agents, **Leave's replies would reach Payroll as Payroll's own
`assistant` messages**. Payroll would then believe it said them.

OpenBot's rule (`docs/architecture.md:372`): another speaker's words are "context set out inside
the ask, each turn attributed to whoever said it. It is never handed that conversation as turns of
its own". Their example: Marie writes "ask Knowledge, do not answer it yourself". Handed to
Knowledge as a plain user turn, this tells Knowledge **not** to answer.

Options for what Payroll receives:

```
 A. raw turns       user: "@Leave @Payroll how much…"
                    assistant: "You have 12 days left…"        ◀── Leave's words, read as its own
                    assistant: "A week unpaid is −480 €…"
                    user: "@Payroll and over 2 weeks?"

 B. name field      same, + name:"Leave" / name:"Payroll" on each assistant message

 C. other speakers  assistant (only Payroll's own replies)
    as user turns   user, name:"Leave": "You have 12 days left…"   ◀── attributed, not its own

 D. quoted context  user: "@Payroll and over 2 weeks?
                           <conversation> Marie: … / Leave: … / Payroll: … </conversation>"
```

What the AG-UI spec says: the `name` field is defined in `@ag-ui/core` 1.0.5 as "An optional
display name for the author, for providers that distinguish several participants in one role".
**Using `name` to attribute a message is therefore its spec meaning**, not a meaning we add (this
answers the open question of the previous exchange). But:

- **The model may never see `name`.** Anthropic's Messages API has no `name` field, and an agent
  framework may drop it. OpenBot sets `name` too, but none of its harnesses reads it (grep in
  `agent-*`), and Intelligence drops it on reload. That is why it attributes through the message id
  (`bot-answer:<botId>:<runId>`).
- **The demo agent (Docker Agent) reads only the trailing user messages** and keeps its own session
  (ADR 3). In options A, B and C, Leave's reply sits between two turns and **Payroll would never see
  it**. Only option D reaches it.

Inferred recommendation: **C or D, with `name` always set**. D is the only one robust to every
agent type, but it puts the transcript into the text the agent reads, a convention that is not in
AG-UI. To weigh in an ADR, with a test of the demo agent on each shape.

Other traps in the same place:

- **Actions and reasoning** of another agent: never resend them (already the rule for one agent,
  ADRs 11 and 19). Filter per author, not globally.
- **`ask_person`**: a question and its answer belong to the agent that asked. Another agent must not
  receive that tool call or tool result, which would be a `toolCallId` unknown to it, or would even
  be refused by its provider.
- **Opening message** (ADR 12): it exists today only for the first agent. Decide whether an agent
  added later greets, and whether its hidden opening message is resent only to itself.
- **Files** (ADR 15): bytes go to **every agent named** by the message (OpenBot: up to 8), then
  `[Attached file: …]` for later runs.
- **Ordering**: with parallel answers, "the history" is no longer a strict user/assistant
  alternation. Order by line creation, which is the send order, not by completion time.
- **Size**: N agents mean N runs, each resending the whole history. Watch the context size.

### 3.4 Interrupts (`ask_person`, epic *confirm*)

Today `isWaiting` / `answerTurn` look for **the** waiting question before the next user message.
With several agents:

- A question belongs to an **(agent, line)**. Several can be open at once: Leave asks something
  while Payroll is still writing.
- "A new message closes a waiting question" (ADR 9) becomes wrong: a message `@Payroll` must not
  close Leave's question. OpenBot: a message with no `@` answers; with an `@` it is a normal message.
  In a group, a pending approval is not closed by the chatter that follows (CHANGELOG 1.2.12).
- The answer goes to **that agent's** thread only, as the tool result of its own `toolCallId`.
- Races: two tabs answer, or the turn ended. Answer "already answered" / "turn over" as a success
  (`CONVERSATION_WAIT_ANSWERED`, `CONVERSATION_TURN_OVER`).

### 3.5 Live runs and streams (`live-runs.ts`, `events.ts`)

- `LiveRuns` is a `Map<conversationId, Entry>` with one slot: `reply_in_progress` on the second
  run. Key it by **(conversation, agent)**. `stop` and `follow` move to the line or the agent
  (OpenBot has both `stopConversationRun` by `runId` and `stopConversationTurn` by message).
- Every relayed event must say **which line** it belongs to. Two options:
  1. one SSE stream per running line: simple, but N connections (browser HTTP/1.1 limit of 6 per
     origin);
  2. one multiplexed stream: each AG-UI event wrapped or preceded by a `CUSTOM` event naming the
     agent and line. This follows the rule "a need the spec doesn't cover goes through `CUSTOM`",
     and standard events stay untouched.
- **Ids derived on both sides** must include the agent: `${messageId}~${toolCallId}` and
  `${messageId}~${runId}~reasoning` assume one agent. Two agents can produce `messageId: "1"`.
- **Replay**: OpenBot replays a run from its start on every reconnect, rebuilds the line from empty,
  and swaps it in only once it has "caught up" with what is shown, so a half-drawn chart never
  regresses. Agent Chat already replays from the start: keep it per line.
- **Partial failure**: one agent unreachable must not fail the other. OpenBot: "when only some
  refuse, the rest answer and each refused Bot's line says why"; if all refuse, nothing is kept
  (CHANGELOG 1.1.0).
- **Silent agent**: an agent that was named and says nothing is an error. One that was not named is
  not.
- **Lock**: OpenBot holds a renewed lock per conversation for server-started turns. A renewal blip
  once sent emails twice (CHANGELOG 0.3.0). Agent Chat is single-instance (R4); keep it so, or
  plan a lock per (conversation, agent).

### 3.6 Credentials and registry

- `credentialsFor` is already per agent and per run. With 2 agents: 2 registry reads and 2 to 4
  token exchanges per message, because the catalog has no cache. Read the registry **once per
  message**, not once per agent.
- An agent no longer offered to Marie (group changed, ADR 17) inside a conversation: OpenBot shows
  a notice and blocks only that agent (`unavailableBot`). Do not fail the whole conversation.
- Never let a reply rewrite its own author. The author is set by the server from the run, never
  from a field the agent sends.

### 3.7 UI (`chat-ui`)

- **Composer**: `@` chips with autocomplete over the conversation's agents. A chip stays editable
  (`reopenOnChipClick`), and the draft is recomputed from the chips on every keystroke. Placeholder
  "write to {agentName}" becomes plural.
- **Rendering**: name and avatar per line. Today `AgentMessage` shows a generic icon, and
  consecutive assistant blocks merge (`ChatThread.tsx:340`): never merge two different agents.
- **States per line**: "Waiting for its turn" (queued), "Thinking" (running, no text yet),
  "Waiting on Marie" (question). The single `PENDING_REPLY` placeholder becomes one per named agent.
- **Stop**: one button per running line, not one per conversation.
- **Composer never blocked** by a running agent: only a send in flight waits. OpenBot blocks the
  composer in a plain group and not in a shared conversation.
- **Optimistic message** under an id minted by the client and kept by the server (already the case),
  and a poll must not erase it before the server has it.
- **Scrolling** with several streams: follow only if the reader is at the bottom or the line is
  their own.
- **List and header**: `agentName` becomes a list (avatars). Search, title: "named from the opening
  exchange", not from the first agent's reply (CHANGELOG 1.2.25).
- **assistant-ui** (ExternalStoreRuntime): check that one thread with several concurrent assistant
  messages in `running` state is supported. assistant-ui has a multi-agent guide
  (https://www.assistant-ui.com/docs/guides/multi-agent), to read before choosing.

### 3.8 Existing specs and docs to revise

- The rule "A conversation talks with the single agent chosen when it starts":
  `design/epics/chat/_chat.spec.md:31`, `write.feature:8`, `reopen.feature`.
- ADR 1 ("one agent per conversation"), to supersede. ADR 3 (history, attribution), ADR 7 (live
  runs), ADR 9 (questions), ADR 12 (opening), ADR 20 (person token) to revise or supersede.
- `README.md:97`, `:118`, FAQ `:186`. `docs/agents/reference/agent-contract.md:26`: an agent must be
  told it can receive messages that are not its own, and how they are attributed. This is a change
  to the **contract offered to agent authors**.
- The test mock `dev-agent-mock` already serves several agents at distinct addresses.

---

## 4. Decisions to take, in order

1. **Vision**: several agents in one conversation, yes or no; with one human or several. Several
   humans brings presence, typing, mentions of people, asker-only control, and no personal token by
   default. It is a different product.
2. **Turn rule**: who answers a message with no `@`.
3. **What an agent receives from other speakers** (§3.3, options A to D). Test it on the demo agent
   first: this decides whether the feature works at all with Docker Agent.
4. **Stream**: one SSE per line, or one multiplexed SSE with `CUSTOM`.
5. **Adding or removing an agent mid-conversation**: what the new agent receives (OpenBot: the whole
   history), and whether a conversation can be converted (OpenBot: never in place).
6. **Agent to agent**: out of scope at first (vision: no teams of agents).

## 5. What OpenBot does not tell us

- The exact shape in which another speaker's lines reach an agent in a shared conversation (closed
  server).
- Whose instructions, time zone or model a run uses when several people are present.
- What happens to a turn or a question when its asker leaves.
- Whether Slack and Teams channels map to shared conversations. Apparently not: pairing is one
  person to one Bot.
