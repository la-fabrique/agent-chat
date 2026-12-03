---
status: accepted
date: 2026-12-02
elements: [chatApi, chatDb, aiAgent]
supersedes: null
superseded-by: null
---
# 0003. History kept by the chat API

## Context

People reopen a conversation and go on. In AG-UI the client holds the messages. Docker Agent keeps each thread
as a server-side session, reads only the trailing user messages of a run and has no route to read a thread's
history. Other agents may keep no history at all.

## Options considered

1. **The agent's session as the source of truth.** + Nothing stored by the chat. − No way to read it back to
   show a reopened conversation; depends on each agent.
2. **The chat API stores the messages and resends them on every run.** + Reopening works with any agent.
   − The history is duplicated on agents that keep one, and every run carries all of it.

## Decision

Option 2. The chat API keeps the messages in its database and resends them in `messages` on every run.

## Consequences

- The Chat database stores the conversations and their messages.
- A run grows with the conversation.
- The model shows the chat API reading and writing the messages in the Chat database.
