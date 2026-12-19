---
status: superseded
date: 2026-12-02
elements: [aiChat, chatApi, aiAgent]
supersedes: null
superseded-by: "0023"
---
# 0001. Multi-agent chat over AG-UI

## Context

Agents multiply in the company, each with its own chat window or none. Other teams build and run them. Any
agent must be able to join the chat through a shared open standard, without code written for it. The product
also built agents (assistant, factory, publication) and talked to them over A2A.

## Options considered

1. **Chat and agent building, over A2A.** + Agent card for discovery, task model (agent question, artifacts).
   − Building agents is not the product's job: their owners build and run them.
2. **Multi-agent chat over AG-UI.** + Protocol made for streaming between an agent and a user interface,
   served natively by Docker Agent (`serve ag-ui`) and declared in Agent Registry. − No agent card, no
   discovery, no history read: the list of agents and the history come from elsewhere.

## Decision

The product is a multi-agent chat over AG-UI: one agent per conversation, chosen in the list of available
agents. Building agents leaves the product. Everything A2A is removed.

## Consequences

- An agent joins by exposing an AG-UI endpoint and being declared in the registry.
- The chat needs a registry to list the agents ([ADR 2](0002-agent-registry-run-from-its-published-image.md)) and
  keeps the history itself ([ADR 3](0003-history-kept-by-the-chat-api.md)).
- The model has a single system, AI Chat, which talks to any AI agent over AG-UI.
