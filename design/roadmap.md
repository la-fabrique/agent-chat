# Roadmap

This document says in which order each product is built, and what each step lets us show.
It sets the intent, nothing more: progress is computed from the scenarios (`npm run spec:status`).

One product, with its milestones:

| Product  | Prefix | What the person experiences                                               |
| :------- | :----- | :------------------------------------------------------------------------ |
| Chat     | C      | Marie chats with the company's agents.                                    |

A **milestone** is a demo. It is reached when all its epics are `done`. Within a product, a milestone
does not start until the previous one is reached, nor until a milestone it requires (from another
product) is reached, unless explicitly decided: `spec:status` flags it.

Each epic belongs to a single product: the one where the rule it describes lives. It declares its
milestone in its sheet (`milestone: C1`); its name appears in the milestone's list, word for word. An
epic listed without a folder in `design/epics/` is "to write" (skill `write-spec`).

Format:

```markdown
## <Product>

### <Prefix>n. <What the demo proves>

Demo: <who does what, end to end>.

Requires: <milestones of other products, or "nothing">.

Hypotheses to resolve: <Hn, with a link to design/architecture/overview.md>.

Epics:

- <Exact name of the epic>
```

The words used here are defined in the [glossary](glossary.md).

## Chat

### C1. Marie chats with the company's agents

Demo: Marie opens the chat with her account, chooses an agent, writes to it, sees the reply arrive as
it streams, finds her conversations again from one session to the next, renames and archives them.

Requires: nothing.

Hypotheses to resolve: none.

Epics:

- Chat with an agent

### C2. Marie confirms what an agent is about to do

Demo: Marie asks the "Leave" agent to book her leave; the agent asks her to confirm in the conversation, she
clicks "Confirm", and the agent books it. She finds the question and her answer when she reopens the
conversation.

Requires: nothing.

Hypotheses to resolve: none.

Epics:

- Confirm an agent's action

### C3. Marie sees what an agent does

Demo: Marie asks the "Leave" agent how many days she has left; while it works, a line under its message shows
"Read leave balance". She opens the line and sees what the agent sent and what it got back. She finds the line again
when she reopens the conversation.

Requires: nothing.

Hypotheses to resolve: none.

Epics:

- See an agent's actions

### C4. Marie speaks to an agent

Demo: Marie clicks the microphone and asks the "Leave" agent out loud, in French, how many days she has left; her
words appear in the message box as she speaks, she reads them and sends. Then she chooses to send as soon as she
stops, speaks again, turns off the microphone, and her message leaves on its own.

Requires: nothing.

Hypotheses to resolve: none.

Epics:

- Speak to an agent

### C5. Marie gives a file to an agent

Demo: Marie attaches her sick-leave certificate (PDF) to a message, writes "Please record this" to the "Leave" agent,
and the agent answers about the certificate. She sees the file under her message, finds it again when she reopens the
conversation, and opens it.

Requires: nothing.

Hypotheses to resolve: none.

Epics:

- Send files to an agent

### C6. Marie reaches the company's other apps

Demo: at the bottom of the menu, Marie sees "Intranet" and "HR portal"; she opens "HR portal" in a new
tab, while the chat stays open. Jean, in finance, sees "Intranet" but not "HR portal".

Requires: nothing.

Hypotheses to resolve: none.

Epics:

- Reach other apps

### C7. Marie reaches the agents meant for her

Demo: Marie, in HR, sees the "Payroll" agent and asks it when her next payslip comes; Jean, in finance,
does not see it and cannot reach it.

Requires: nothing.

Hypotheses to resolve: none.

Epics:

- Offer agents by group

### C8. Marie sees why an agent answers

Demo: Marie asks the "Leave" agent whether she can take three weeks off in August; while it works, a folded line
"Thinking…" appears under its message. She opens it and reads why the agent answers no. She finds the line again when
she reopens the conversation.

Requires: nothing.

Hypotheses to resolve: none.

Epics:

- See an agent's reasoning

### C9. Marie finds a conversation by searching

Demo: Marie types "payslip" above the list of her conversations; the list keeps only those that mention it, in their
title or in what she and the agent wrote. She opens the one from last month and goes on.

Requires: nothing.

Hypotheses to resolve: none.

Epics:

- Search conversations

### C10. An agent knows who writes to it

Demo: Marie asks the "Leave" agent how many days she has left; its leave tools check that Marie asks and answer with
her own balance. Jean asks the same and gets his own. An agent that does not ask never learns who writes.

Requires: nothing.

Hypotheses to resolve: none.

Epics:

- Tell an agent who writes
