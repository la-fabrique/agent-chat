# Rights in conversations with several agents and several people

Note, 2026-12-19. The rights a conversation with several agents and several people follows, as
chosen. Companion of [multi-agent-conversations.md](multi-agent-conversations.md) (OpenBot study).

Vision: a conversation can hold several agents and several people. First step: one person.

## 1. What the chat enforces today

| Right | Rule today | Decided by | Source |
|---|---|---|---|
| See a conversation | Each person sees only their own conversations | Chat API, owner of the conversation | epic chat |
| See an agent | An agent meant for some groups is offered only to their members | Agent Registry, from the person's token | epic access, ADR 17 |
| Write to an agent | Only a member of its groups can write to it, checked on every run | Agent Registry, read on every run | epic access, ADR 17 |
| Agent knows who writes | The writer's token, exchanged for the agent's audience, sent with each run | Chat API + Keycloak | epic identity, ADR 20 |
| Answer an agent's question | The owner | Chat API | epic confirm, ADR 9 |

The chat can check a person's rights only with that person's token, and keeps no token (ADR 20).

## 2. Rules retained

| # | Rule |
|---|---|
| A | **Reading follows membership.** Every member reads the whole conversation, history included, checked on every request. A person removed loses it at once. |
| B | **Each member keeps their own rights on agents.** A member names only the agents offered to them, checked by the registry on every message. A member reads every reply, those of agents they may not use included. |
| C | **A run carries the identity of the person who named the agent**, never that of the person who started the conversation. Everyone reads the reply. |
| D | **Only the person who asked a reply stops it, answers its question and confirms its action.** The others see that it waits, and on whom. |
| E | **Any member invites a person or adds an agent.** An agent added must be offered to the member who adds it. |

### Example

Marie (HR) has a conversation with Leave and Payroll. She invites Jean (finance), who may use Leave
but not Payroll.

```
 Marie (HR)                         conversation                        Jean (finance)
    │ "@Payroll my net for a     ┌──────────────────────────────┐
    │  week unpaid?"  ──────────▶│ Payroll: "−480 €…"           │─── reads it (B) ──────▶
    │                            │                              │◀── "@Payroll …" ─────── refused (B)
    │ "@Leave book 3-7 March" ──▶│ Leave: "Confirm booking?"    │
    │                            │ [Confirm] [Cancel]           │─── sees "waiting on ──▶
    │ presses Confirm (D)        │                              │    Marie" (D)
    │                            └──────────────────────────────┘
    │                                                           ◀── invites Paul (E)
```

## 3. Consequences to carry into the specs and the architecture

- **B: reading is decided by whoever invites.** Jean reads Payroll's replies, HR data included. The
  registry's groups hold for asking an agent, not for reading its replies. The invitation says the
  invitee reads the whole conversation.
- **C: the asker discloses their own data.** Marie asking Leave for her balance shows it to Jean.
  Each reply says who asked it.
- **C + D: the answer keeps the asker's identity.** The answer to a question reaches the agent in a
  new run (ADR 9); since only Marie answers, that run carries Marie's token, and Leave books Marie's
  leave for Marie. The server checks it, the others get no choice to press.
- **D: a question stays open while others talk.** Today a new message closes the waiting question
  (ADR 9); it becomes: a new message **from the asker** closes it.
- **D: if the asker leaves**, their replies under way stop and their questions close unanswered.
- **E: an invitation can bring in someone who may use none of the agents.** They read and talk with
  the people; naming an agent is refused.
- **Losing an agent does not close the conversation.** A member who may no longer use an agent keeps
  reading its replies and names the others; naming it is refused (OpenBot: `unavailableBot`).
- **The agent receives the names of the people** who wrote in the history it reads.

## 4. Unchanged

- An agent's own authentication (none, `static`, `oidc`).
- Group changes are seen at the next sign-in.
- Links to other apps: per person.
- The person's token is never stored: a run is started only by someone present.
- Files: read by every member; sent only to the agents named in their message (ADR 15).

## 5. Open questions

- Who removes a person or an agent, and whether a conversation keeps at least one agent.
- Whether the person who started the conversation can leave it.
