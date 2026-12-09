---
status: accepted
date: 2026-12-09
elements: [chatUi, chatApi, chatDb, aiAgent]
supersedes: null
superseded-by: null
---
# 0015. Files carried in the AG-UI message and kept in the Chat database

## Context

A person attaches files to a message; the agent must read them, and the person must find and open them again in the
conversation. AG-UI 1.0 carries media in a user message as `image` and `document` parts whose `data` source holds the
bytes in base64. Docker Agent accepts them since la-fabrique/docker-agent `079b14ad1` (docker/docker-agent#5162), up
to 32 MiB per request by default, and advises clients to replace the media of finished runs by text. The chat resends
the whole conversation on every run ([ADR 3](0003-history-kept-by-the-chat-api.md)).

## Options considered

1. **Bytes in the Chat database (`bytea`).** + Nothing new to deploy, one engine
   ([ADR 6](0006-one-shared-postgresql-engine.md)); files go with their conversation. − The database grows with the
   files, at most 20 MB per message.
2. **Bytes in an object store, a reference in the Chat database.** + The database stays small. − One more service to
   deploy, secure and back up; two writes to keep consistent.

## Decision

Option 1. The Chat UI sends each file inside the AG-UI user message, as an `image` part for an image and a
`document` part otherwise, with a `data` source and the file name in the part's `metadata` (`{ "name": … }`): the run
stays pure AG-UI, with no upload route. The Chat API accepts at most 5 files and 20 MB in all per message, of the types
PDF, PNG, JPEG, GIF, WebP, plain text, Markdown, CSV and JSON, and checks that the bytes match the declared type; it
refuses the whole run otherwise, before reaching the agent. It stores each file with its message, in order. The agent
gets a file's part only in a run that answers the message it is attached to; in later runs, each earlier file becomes
a `text` part naming it. The conversation read by the Chat UI lists each file's name, type and size; the bytes are
read through a route of their own, for the owner of the conversation only.

## Consequences

- The Chat database stores files next to the messages; a removed conversation removes its files.
- The Chat API and its proxy accept requests of about 30 MB.
- An agent that keeps no history of its own reads a file only once: later it knows only its name.
- The demo agent runs Docker Agent `079b14ad1` until a release includes docker/docker-agent#5162.
