---
paths:
  - "packages/chat-api/**"
---

# Archétype domain-service : hexagone par module métier

Archétype des API (TypeScript). Le code est découpé d'abord par module métier, puis, dans chaque module, en hexagone : le domaine au centre, les cas d'usage autour, les adapters à l'extérieur. Les dépendances vont toujours vers le centre.

```
src/
├─ main.ts                      racine de composition : lit la configuration, crée pool et clients,
│                               construit les adapters et les passe aux cas d'usage, démarre le serveur HTTP
├─ shared/                      noyau partagé pur (type Json, erreurs de base)
└─ <module>/
    ├─ domain/                  règles métier pures : aucune bibliothèque, aucune entrée-sortie
    ├─ application/             cas d'usage ; ports.ts : interfaces des dépendances extérieures
    ├─ adapters/                implémentations des ports (base, registre, agents, coffre) et routes HTTP
    └─ index.ts                 API publique du module, seul point d'entrée pour les autres modules

   adapters ──▶ application ──▶ domain ──▶ shared
       └── implémente ports.ts ──┘
```

## Où mettre le code

| Je veux… | Je l'écris dans… |
|---|---|
| une règle métier (calcul, validation, transition d'état) | `src/<module>/domain/` + test sans base de données |
| un enchaînement (lire, décider, écrire, tracer) | `src/<module>/application/` |
| accéder à la base, au registre d'agents, à un agent, au coffre, au réseau | un port dans `application/ports.ts`, son implémentation dans `adapters/` |
| une route HTTP | `src/<module>/adapters/http-routes.ts`, qui appelle un cas d'usage |
| un paramètre de configuration | `src/main.ts`, passé au constructeur de l'adapter |
| utiliser un autre module | ce que son `index.ts` exporte, rien d'autre |

## Règles vérifiées (dependency-cruiser, `scripts/architecture/depcruise/domain-service.cjs`)

- `domain-is-pure` : `domain/` n'importe que son propre domaine, `src/shared/` et des modules Node sans entrée-sortie (`crypto`, `assert`, `util`, `buffer`).
- `application-uses-ports` : `application/` n'importe ni `adapters/` ni bibliothèque d'infrastructure.
- `shared-is-pure` : `src/shared/` n'importe aucun module métier.
- `module-public-api` : un module n'importe un autre module que par son `index.ts`.
- `infrastructure-in-adapters` : les bibliothèques de la liste `INFRA` (base, HTTP, OIDC, client LLM, MCP, YAML, OpenTelemetry) et les modules Node d'entrée-sortie (`child_process`, `fs`, `http`, `net`, `os`…) seulement dans `adapters/` et `main.ts`.
- `configuration-in-main` : seul `src/main.ts` importe `src/config.ts`.

Tests : chaque règle du domaine et chaque cas d'usage a un test `node --test` qui tourne sans base, avec des adapters en mémoire. Les parcours HTTP et base de données sont couverts par les scénarios Cucumber de `dev-test-agent`.

## Modules techniques

Sans component métier, rattachés au modèle C4 par `code.transverse` : par exemple `observability/` (journaux, OpenTelemetry), `identity/` (jetons OIDC, gardes des routes), `api/` (serveur HTTP, traduction des erreurs). Le vocabulaire commun à plusieurs domaines va dans `src/shared/` : un domaine n'importe pas le domaine d'un autre module.
