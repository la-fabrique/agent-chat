---
paths:
  - "packages/dev-agent-mock/**"
---

# Archétype test-double : mock piloté par scénarios

Un mock simule un système extérieur au chat pour les scénarios de test : un agent AG-UI ou le registre d'agents (contrats OpenAPI de `design/architecture/contracts/`).

## Règles

- Le comportement se décrit dans des données (`src/scenarios.ts`) ; le serveur se contente d'aiguiller vers le bon scénario.
- Un mock simule l'extérieur, jamais le chat : aucune logique du chat (agents proposés, historique) n'y est recopiée.
- Il ne parle que le standard qu'il simule.
- Aucun package de production ne dépend d'un mock, et un mock ne se lance que pour les tests et le développement.
- Seules les règles communes s'appliquent (types, lint, taille) : pas d'organisation imposée.
