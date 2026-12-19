# Vision

## Problem

Agents multiply in the company: each one comes with its own chat window, or none at all. \
People switch between apps, lose
their conversations, and nobody sees which agents are offered.

## Proposal

A **multi-agent chat**: one place where people chat with the company's agents. The agents live
elsewhere and work on their own: other teams build them, run them and answer for them. The chat
shows the agents made available and lets people talk with them; it builds no agent.

Any agent that speaks the shared open standard for chatting with an agent can join, whatever it is
built with.

Example: the HR team runs a "Leave" agent on its own servers and makes it available. Marie opens the
chat, picks "Leave" in the list of agents and asks how many days she has left. The answer appears as
it is written. The next day she reopens the conversation and goes on.

A conversation can hold several agents and several people. An agent answers only when someone
names it, in its own name, knowing what was said before; people can talk to each other without an
agent stepping in.

Example: Marie adds "Payroll" to her conversation with "Leave" and asks both how much a week of
unpaid leave would cost her. Leave gives her the days she has left, Payroll the amount, side by
side. She invites Paul, her manager, who reads the whole conversation; they agree on the dates
between them, then Marie asks Leave alone to book them.

## For whom

| Role          | What they expect                                                           |
| :------------ | :------------------------------------------------------------------------- |
| Business user | Chat with the company's agents from one place, with their own account, ask |
|               | several of them in one conversation, bring colleagues in, and find their   |
|               | conversations again.                                                       |

## Out of scope

- Building, hosting or publishing agents: each agent is built and run by its owner.
- Control over what agents do: their usage limits, the tracking of their actions.
- Teams of agents: an agent that asks another agent, hands it work or picks who answers.

## Trade-off principles

1. **Simple first**: the smallest solution that lets Marie chat with an agent run elsewhere.
2. **Nothing specific**: shared standards come before what we would invent; an agent joins without
   code written for it.