---
paths:
  - "packages/dev-test-agent/**"
---

# Archétype acceptance-tests : steps fins et clients

Les scénarios Cucumber décrivent le comportement du chat en langage métier ; le code des steps ne fait que traduire chaque phrase en appels à des clients.

```
design/epics/*/*.feature  langage métier : pas d'URL, de code HTTP ni de champ JSON
steps/*.steps.ts        une phrase = quelques lignes qui appellent un client et vérifient le résultat
steps/clients/          un client par système (Chat API, registre d'agents, fournisseur OIDC…) : tout le HTTP est ici
steps/world.ts          état du scénario
```

## Règles

- Un fichier `*.steps.ts` n'appelle pas `fetch` directement : il passe par un client de `steps/clients/` (ou par `world.ts`). Vérifié par motif (`fetch-in-steps`).
- Pas de détail technique dans les `.feature` : un changement d'URL ou de format ne doit toucher que les clients.
- Viser un fichier de steps par fonctionnalité.
