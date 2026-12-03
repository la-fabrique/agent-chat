---
name: core-ui-update
description: Met à jour core-ui (github:la-fabrique/core-ui) dans les UI qui en dépendent (chat-ui aujourd'hui) vers la dernière release (ou un tag donné), puis adapte leur code à chaque breaking change et vérifie, via le script du skill. À utiliser quand l'utilisateur demande de mettre à jour, monter ou bumper core-ui, ou de prendre sa dernière version. Pas pour ce qui remonte d'une UI vers core-ui (skill core-ui-audit).
argument-hint: "[tag, ex. « v0.2.0 » ; par défaut la dernière release]"
---

# Mettre à jour core-ui

Entrée : `$ARGUMENTS`, un tag de release de `la-fabrique/core-ui`. S'il est vide : la dernière release.
Jamais une branche : la version est épinglée sur un tag.

La mise à jour n'est finie que lorsque **chaque breaking change** est absorbé par chaque UI. Un build vert ne
suffit pas : un breaking change peut ne casser aucun type.

```
 Exemple v0.1.0 → v0.2.0 (feat!: shell texts supplied by the app)

 AppShell exige texts              ──▶ typecheck rouge           ──▶ vu par le build
 DialogContent : closeLabel        ──▶ bouton fermer disparaît   ──▶ invisible au build
 Breadcrumb : plus d'aria-label    ──▶ accessibilité perdue      ──▶ invisible au build
```

## Étapes

1. **Mettre à jour** : `.claude/skills/core-ui-update/scripts/core-ui-update.sh [tag]` (`--dry-run` pour
   seulement voir l'écart). Pour chaque UI à monter, le script affiche :
   - les breaking changes entre sa version et la cible (message complet des commits `feat!` / `BREAKING
     CHANGE`) ;
   - les lignes du code de l'UI qui importent core-ui.

   Puis il réinstalle core-ui et lance `npm run build` (typecheck + Vite) dans chaque UI, même si l'une casse.
2. **Lister les changements** : un breaking change par puce du message (`AppShell takes a required texts
   prop`, `DialogContent … closeLabel`…). Compléter avec le README et les types de
   `packages/<ui>/node_modules/core-ui` quand le message ne suffit pas.
3. **Adapter chaque UI, changement par changement** : chercher dans `packages/<ui>/src` les usages de l'API
   touchée (composant, prop, export), y compris ceux qui compilent encore. Adapter le code pour garder le
   comportement d'avant (texte, bouton, accessibilité), en suivant les conventions de l'UI (textes traduits par
   i18n, par exemple).
4. **Vérifier** :
   - `npm run build` dans chaque UI modifiée ;
   - `npm run check:changed` ;
   - `npm run chat-ui:e2e`, sur la pile de dev démarrée avec le mock d'agent
     (`docker compose -f compose.yml -f compose.dev.yml up -d --build --wait`).
5. **Rendre compte** avec un tableau, une ligne par breaking change et par UI :

   | Breaking change | UI | Usages | Adaptation |
   |---|---|---|---|
   | `AppShell` exige `texts` | chat-ui | `src/app/layout.tsx:12` | textes passés à `AppShell` |
   | `closeLabel` remplace `showCloseButton` | chat-ui | aucun | non concerné |

   Puis version avant → après et résultat des vérifications.

## Règles

- Aucune ligne du tableau ne reste vide : « non concerné » seulement après recherche des usages.
- Ne toucher que `core-ui` : pas de mise à jour d'autres dépendances au passage.
- Dans le lock, la disparition de lignes `"peer": true` est du bruit de version de npm, sans effet.
- Les ADR et la doc d'architecture qui citent une version de core-ui ne se réécrivent pas : signaler la mention
  à l'utilisateur.
