---
status: accepted
date: 2026-12-02
elements: [chatApi, chatUi, aiAgent]
supersedes: null
superseded-by: null
---
# 0007. Agent run detached from the browser

## Context

A reply cut by the person's connection must go on when they come back; a reply they stop must end, keeping what
the agent had written. Closing the AG-UI connection to the agent cancels its run, so the chat API cannot tie the
run to the browser's connection: a dropped connection and a stop would end the same way.

## Options considered

1. **Run tied to the browser connection.** + Nothing held by the chat API. − A dropped connection cancels the
   reply: no resume.
2. **Run detached, events of the run in progress held in the chat API's memory.** + Resume and stop each get
   their own path. − One chat API instance only: a browser back on another instance would not find the run.
3. **Run detached, events shared between instances (database or message bus).** + Several instances. − A
   shared event store to build and run, not needed by V1.

## Decision

Option 2. A dropped browser connection only detaches it; the run goes on and its reply is stored. Stopping is an
explicit request, which closes the connection to the agent. A returning browser gets the events of the run in
progress from memory, then the stored reply.

## Consequences

- One chat API instance in V1; several instances need option 3.
- A chat API restart ends the runs in progress; what was written is kept, the rest is lost.
- The model needs no change: stopping a reply is one of the Chat UI's exchanges with the chat API.
- Accepted risk [R4](../overview.md#accepted-risks).
