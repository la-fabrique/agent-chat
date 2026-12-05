---
paths:
  - "design/architecture/**"
---

# Modèle C4 et ADR : fichiers, descriptions, références et liens

## Fichiers

| Chemin (`design/architecture/`) | Contenu |
|---|---|
| `workspace.json` | modèle C4 au format du plugin `c4-architecture` (skill `c4-design`) |
| `workspace.html` | diagrammes rendus depuis `workspace.json`, jamais édités à la main |
| `decisions/00nn-title.md` | un ADR par fichier, écrit et remplacé avec le skill `c4-adr` |
| `overview.md` | synthèse, hypothèses, hors périmètre, risques acceptés, points ouverts |

- Le modèle s'écrit et se rend avec le skill `c4-design` : après chaque modification, `validate --json`, `inspect`, puis `render` vers `workspace.html`. Les deux fichiers se commitent ensemble.
- Pas de `$schema` dans `workspace.json` (le chemin du plugin change à chaque mise à jour).
- Une décision prise en modélisant (choix d'un container, d'une technologie, d'une relation) donne un ADR dans la même tâche, écrit avec le skill `c4-adr` ; ses risques et questions vont dans `overview.md` (Rn, Pn…).

## `overview.md` à jour

Dans la même tâche que l'ADR ou le modèle qui change :

- ADR accepté : une ligne de « Principles » le résume et le lie (ou un risque, un point ouvert) ; ADR remplacé : la ligne lie son remplaçant et dit ce qu'il décide.
- Risque levé ou point ouvert tranché : l'entrée se retire.
- Un diagramme va dans `workspace.json` (vue, skill `c4-design`), lié depuis « Diagrams » ; jamais dessiné en texte.

`npm run check:overview` vérifie ce qui se vérifie (ADR acceptés liés, aucun ADR remplacé lié, vues et fichiers liés existants, aucun diagramme en texte) ; le hook Stop le lance quand `design/architecture/` change, le CI à chaque PR.

## Descriptions du modèle

Une description de diagramme dit **ce que fait** l'élément, pas comment ni pourquoi : le détail et la justification vont dans l'ADR.

| Élément | Longueur maximale |
|---|---|
| personne, système, container, component | une phrase, 120 caractères |
| description d'une vue | une phrase, 120 caractères |
| relation | un groupe verbal, 60 caractères |
| technologie | 40 caractères |

- Pas d'énumération de fonctionnalités, pas de point-virgule ni de parenthèse explicative.
- Aucune référence (ADR n, Hn, Xn, Rn, Pn) et aucun lien, ni dans les descriptions, ni dans les titres de vues.

```
// Trop long
{ "id": "chatUi", "name": "Chat UI", "technology": "React, assistant-ui, nginx",
  "description": "Interface where a person picks an agent, streams its reply, stops it, renames or archives […] (ADR 3)." }
// Attendu
{ "id": "chatUi", "name": "Chat UI", "technology": "React, assistant-ui, nginx",
  "description": "Interface where a signed-in person chats with an agent and finds their conversations." }
```

## Identifiants (`overview.md`, `decisions/`)

Ne cite que des identifiants qui existent tels quels :

- « ADR n » : fichier de `decisions/` titré `# 000n.` ;
- Hn, Xn, Rn, Pn : entrée définie dans `overview.md`.

Aucune notation venant d'ailleurs (notes de conversation, docs d'un projet claude.ai), par exemple « D21 ». Dans le doute, aucune référence.

## Liens

Dans `overview.md` et `decisions/`, chaque référence est un lien Markdown relatif.

| Cible | Depuis `decisions/` | Depuis `overview.md` |
|---|---|---|
| ADR | `[ADR n](00nn-title.md)` | `[ADR n](decisions/00nn-title.md)` |
| Vue | `[View](../workspace.html#<key>)` | `[View](workspace.html#<key>)` |
| Hn, Xn, Rn, Pn | `../overview.md#<anchor>` | `#<anchor>` |

Ancres : `#hypotheses-to-confirm` (H), `#out-of-scope` (X), `#accepted-risks` (R), `#open-points` (P). Pas de lien sur la définition elle-même (`**H1.**`).

## Lien avec le code

Le modèle décrit le code. Aucune vérification automatique : le rattachement se fait à la main, dans la même tâche que le code.

| Élément | Propriété (`properties`) | Valeur |
|---|---|---|
| container construit depuis un package | `code` | chemin depuis la racine : `packages/workshop-api` |
| component d'un container dont le package est un `domain-service` | `code` | chemins relatifs au package, séparés par des virgules : `src/agents, src/yaml-generation` |
| module technique sans component (journaux, télémétrie) | `code.transverse` du container | `src/observability` |

```json
{
  "id": "workshopApi", "name": "Workshop API", "description": "…", "technology": "API REST",
  "properties": [{ "name": "code", "value": "packages/workshop-api" }],
  "components": [
    { "id": "yamlGeneration", "name": "YAML generation", "description": "…", "technology": "TypeScript",
      "properties": [{ "name": "code", "value": "src/agents, src/yaml-generation" }] }
  ]
}
```

- Nouveau module ou nouveau package : le rattacher au modèle dans la même tâche (component existant, nouveau component, ou `code.transverse` pour un module purement technique).
- Écart constaté : corriger le côté qui a tort. Le code contredit une décision : corriger le code. Le modèle est en retard sur le code : mettre à jour `workspace.json` (et remplacer l'ADR concerné, skill `c4-adr`).
