---
name: See an agent's actions
status: in progress
milestone: C3
priority: 1
adr: [1, 3, 10]
packages: [chat-api, chat-ui]
---

# See an agent's actions

## Goal

While an agent works, Marie sees nothing until the answer arrives, and cannot tell where it comes from. Each action
the agent runs shows in the conversation as a discreet line, where it happened; Marie opens it to see what the agent
sent and what it got back.

## Out of scope

- Controlling or auditing what agents do (vision): the line only shows Marie what her agent did for her.
- The look of an action specific to one agent or one tool: every action reads the same way.
- The questions the agent asks Marie: they stay in view, as in "Confirm an agent's action".

## Business rules

- Each action the agent runs appears in the conversation, where it happened
- An action says in its label whether it runs, is done, did not work or was interrupted
- An action is folded; open, it shows what the agent sent and what it got back
- An action Marie opened stays open while the reply goes on
- Adjacent actions share one line that opens to each of them
- An action that asks Marie something stays in view
- The actions stay in the conversation

## Open questions

- An action that fails while the agent goes on with its reply: the agent's stream gives a result without saying it
  failed, so the line reads "done". Shown as "didn't work" only when the agent's reply fails before the result.
