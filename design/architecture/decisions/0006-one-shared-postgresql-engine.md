---
status: accepted
date: 2026-12-02
elements: [chatDb, registryDb, keycloak, openBao]
supersedes: null
superseded-by: null
---
# 0006. One shared PostgreSQL engine

## Context

The chat API, the agent registry, Keycloak and OpenBao each need a database. All of them support PostgreSQL.

## Options considered

1. **One PostgreSQL engine per service.** + Full isolation. − Four engines to run and back up.
2. **One shared engine, one database per service.** + One engine to run and back up. − An engine outage stops
   every service.

## Decision

Option 2. A single PostgreSQL engine holds a separate database for the chat API, the agent registry, Keycloak
and OpenBao.

## Consequences

- Each service owns its database and its credentials; none reads another's.
- The model keeps one database container per owner; the shared engine is a deployment fact, not shown.
