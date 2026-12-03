---
name: core-ui-audit
description: Passe en revue le code des UI React qui dépendent de core-ui (chat-ui aujourd'hui) et identifie ce qui doit ou peut remonter dans core-ui (github:la-fabrique/core-ui) — code qui refait ou contourne core-ui, composants et mécanismes génériques — selon les règles du CLAUDE.md de core-ui, via le script du skill. À utiliser quand l'utilisateur demande ce qui peut remonter, migrer, être mutualisé ou extrait dans core-ui, ou d'auditer une UI face à core-ui. Pas pour mettre à jour la version de core-ui (skill core-ui-update).
argument-hint: "[ui… ou fichiers… ; par défaut toutes les UI qui dépendent de core-ui]"
---

# Ce qui remonte dans core-ui

Entrée : `$ARGUMENTS`, zéro ou plusieurs UI (dossiers de `packages/`), ou des fichiers de leur `src/` (fin
d'épique : ceux qu'elle a touchés). Par défaut : chaque package qui dépend de core-ui. Avec des fichiers, le
script tourne sur leur UI, mais le tableau ne porte que sur eux.

Lecture seule : le skill rend un tableau, il ne modifie ni l'UI ni core-ui (autre dépôt, release, puis skill
`core-ui-update`).

```
 Exemple chat-ui, core-ui v0.2.0

 shared/ui/Markdown.tsx                 générique, tokens du thème  ──▶ peut  ── bloquant : react-markdown
 features/…/model/useWhenVisible.ts     IntersectionObserver seul   ──▶ peut  ── aucun bloquant
 features/…/ui/ConversationTable.tsx    ConversationSummary, routes ──▶ reste (métier)
 features/…/ui/ConversationsPage.tsx    <h1> + bouton faits main    ──▶ doit  ── utiliser PageHeading
```

## Verdicts

- **doit** : l'UI refait ou contourne ce que core-ui porte déjà — élément natif là où une primitive existe,
  couleur en dur ou CSS propre au lieu des tokens, `className` qui corrige un composant de core-ui, import direct
  de ses briques internes (`@base-ui/react`, `class-variance-authority`, `oidc-client-ts`). La correction est
  dans l'UI (utiliser core-ui) ou dans core-ui (corriger le composant pour tous).
- **monter** : ce que l'UI a écrit existe dans une release de core-ui plus récente que celle épinglée → skill
  `core-ui-update`.
- **peut** : générique et réutilisable hors de la plateforme, absent de core-ui. Le `CLAUDE.md` de core-ui
  réserve core-ui au code utilisé par plusieurs web-apps : tant qu'il n'y a qu'un consommateur, « peut » veut
  dire « prêt à remonter dès qu'une deuxième UI en a besoin ».
- **reste** : métier (type de l'API, route, libellé, appel à une API de la plateforme), ou propre à cette UI.

## Étapes

1. **Lire les règles de core-ui**, à la version épinglée, sans les recopier :
   `gh api 'repos/la-fabrique/core-ui/contents/CLAUDE.md?ref=<tag>' -H 'Accept: application/vnd.github.raw'`.
   Sections décisives : « Where code goes », « Library rules », « Dependencies », « Components ».
2. **Inventorier** : `.claude/skills/core-ui-audit/scripts/core-ui-audit.sh [ui…]`. Pour chaque UI, le script affiche :
   - la version épinglée et la dernière release ;
   - les modules de core-ui, cochés quand l'UI les importe ;
   - les signaux « doit » trouvables par grep (éléments natifs, couleurs en dur, `style={{`, CSS propre, briques
     internes de core-ui, `forwardRef`) ;
   - chaque fichier de `src/` avec ses imports extérieurs.
3. **Si la dernière release dépasse la version épinglée** : lire ses exports et son README
   (`gh api 'repos/la-fabrique/core-ui/contents/src?ref=<release>'`) pour repérer les verdicts « monter ».
4. **Lire chaque fichier** de `src/` (pas seulement les signaux : une surcharge de `className` ou un composant
   recopié ne se voient qu'à la lecture) et lui donner un verdict. Pour chaque module de core-ui non coché,
   chercher si l'UI le refait à la main (`PageHeading` : `<h1>` + actions ; `tooltip` : attribut `title` ;
   `skeleton` : `animate-pulse` ; `badge`, `card`…). Pour un « peut », nommer chaque bloquant :
   - dépendance absente du `package.json` de core-ui (`react-markdown`, `@assistant-ui/react`, `react-router`,
     `i18next`…) ;
   - texte tiré de `useTranslation` au lieu d'une prop ;
   - routeur, API de la plateforme ou type métier imposés ;
   - écart aux règles « Components » / « Styling » (export par défaut, pas de `className`, ternaires au lieu de
     `cva`…).
5. **Rendre compte** avec un tableau, une ligne par fichier, puis les « doit » et « peut » sans bloquant en tête
   de la synthèse :

   | Fichier | Verdict | Raison | Bloquants |
   |---|---|---|---|
   | `features/conversations/ui/ConversationsPage.tsx` | doit | `<h1>` + bouton refont `PageHeading` | — |
   | `shared/ui/Markdown.tsx` | peut | rendu Markdown générique, tokens du thème | `react-markdown` hors dépendances |
   | `features/conversations/model/useWhenVisible.ts` | peut | hook navigateur sans métier | aucun |
   | `features/conversations/ui/ConversationTable.tsx` | reste | `ConversationSummary`, routes du chat | — |

## Règles

- Aucun fichier du périmètre sans ligne ; « reste » se justifie comme les autres verdicts.
- Les critères viennent du `CLAUDE.md` de core-ui à la version épinglée, jamais du clone local d'un poste.
- Une dépendance qui manque à core-ui bloque la remontée : core-ui refuse les nouvelles bibliothèques sauf
  nécessité justifiée. La proposer seulement avec cette justification.
- Aucune issue ni PR sur `la-fabrique/core-ui` sans demande explicite de l'utilisateur.
