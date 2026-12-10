---
name: Offer agents by group
status: done
milestone: C7
priority: 1
adr: [2, 17]
packages: [agent-registry, chat-api]
---

# Offer agents by group

## Goal

Some agents are not meant for everyone: the "Payroll" agent reads data only HR may see. Marie, in HR, finds it among
her agents; Jean, in finance, neither sees it nor reaches it. The agent registry says which groups may use each agent,
and the chat follows it.

## Out of scope

- Who decides which groups may use an agent, and how it is declared: the agent registry's concern, not the chat's.
- Managing groups and their members: the company's identity provider.
- Hiding the conversations of an agent Marie may no longer use: they stay listed, like those of an agent no longer
  offered.

## Business rules

- An agent meant for some groups is offered only to their members
- An agent meant for no group in particular is offered to everyone
- Only a member of its groups can write to an agent

## Open questions

None for now.
