---
name: spec-status
description: Calcule l'avancement des épiques et des jalons depuis les scénarios Cucumber, régénère design/status.md et met à jour le statut des fiches d'épique, via npm run spec:status. À utiliser quand l'utilisateur demande le statut, l'avancement, où en sont les épiques ou les jalons de la roadmap, ou de mettre à jour le statut.
argument-hint: "[épique… ; par défaut toutes]"
---

# Statut des épiques

Entrée : `$ARGUMENTS`, zéro ou plusieurs noms d'épiques (dossiers de `design/epics/`).

## Principe

L'avancement ne se saisit jamais : le script `scripts/status.mjs` du skill le calcule depuis les `.feature` et
les derniers résultats de tests. Seul le champ `status` de chaque fiche (`todo`, `in progress`, `done`) est
écrit à la main, et le script vérifie qu'il ne ment pas.

```
 .feature + rapports Cucumber/Playwright ──▶ npm run spec:status ──▶ design/status.md
 (CI : spec:pull ; épiques entières :            │
  stack:verify -- <jalon|épique>)               │
                                                 └──▶ erreurs / alertes ──▶ statut des fiches
```

## Étapes

1. Selon la source voulue : rien à ramener après une clôture locale (`stack:verify -- <jalon|épique>`) ;
   sinon `npm run spec:pull` (rapports du dernier CI de `main`, ou `-- <branche>`), qui remplace tous les
   rapports locaux, clôtures comprises. Puis `npm run spec:status` (toutes les épiques, régénère `design/status.md`) ou
   `npm run spec:status -- <épique…>` (ciblé : affiche seulement, n'écrit pas le fichier).
2. Code de sortie 1 = erreur de cohérence : la montrer et proposer la correction.
3. Mettre à jour le `status` des fiches `_<épique>.spec.md` d'après le résultat :
   - `done` seulement quand tous les scénarios sont faits (API ✅ et, si `@e2e`, 🌐✅ ; `@ui-only` : 🌐✅ seul) ;
   - `in progress` dès qu'un scénario est implémenté ou qu'une fiche `done` a un scénario qui ne passe plus.
   Relancer `npm run spec:status` après modification.
4. Rendre compte, court : jalon en cours et ce qui reste pour le clore, épiques changées de statut, alertes.

## Règles

- Ne jamais modifier `design/roadmap.md` : ajouter, retirer ou réordonner une épique est la décision de
  l'utilisateur. Signaler l'écart au lieu de le corriger.
- Ne jamais éditer `design/status.md` à la main.
- Les résultats comptés : le passage complet du CI (`npm run spec:pull`, qui remplace les rapports locaux) et
  les épiques jouées en entier (`npm run stack:verify -- <jalon|épique>`) ; pour chaque scénario, le plus
  récent l'emporte. Un passage ciblé (`--name`, `--grep`, `stack:verify:failed`) ne compte jamais. Préciser
  de quels passages date le statut (première ligne de la sortie).
