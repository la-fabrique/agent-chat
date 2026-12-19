---
name: Send files to an agent
status: in progress
milestone: C5
priority: 1
adr: [1, 3, 15]
packages: [chat-api, chat-ui]
---

# Send files to an agent

## Goal

Marie sometimes needs to give the agent a document, not only text: a sick-leave certificate, a screenshot, a
spreadsheet export. She attaches the files to her message; the agent reads them with the message, and the files stay
in the conversation, where she can open them again.

## Out of scope

- Files produced by an agent: the agent's reply stays text.
- What the agent does with a file it cannot read: its own answer, like any other reply.
- Fetching a file from a link Marie pastes: only files from her device.
- Sending a file again to the agent with a later message: the agent is told the file exists, not its content.

## Business rules

- Marie attaches one or more files to a message
- The chat states the files it accepts
- A file the chat does not accept is refused with its reason
- The agent receives the files with the message they are attached to
- The agent receives a file's content only when it answers the message the file is attached to
- The files stay in the conversation with their message

## Open questions

None for now.
