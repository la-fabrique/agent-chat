# C4 drift — whole model

Date: 2026-12-29. Scope: whole model.

## Unmodelled
- Landing site
- Chat API → OpenTelemetry collector (OTLP/HTTP, off by default in Compose)

## Decisions
- 0025 Agent asks the person through a frontend tool; only a message to that agent closes its question: supersedes 0009, which does not point back
