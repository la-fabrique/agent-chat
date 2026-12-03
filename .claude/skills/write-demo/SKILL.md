---
name: write-demo
description: Construit pas à pas, avec l'utilisateur, le déroulé d'un scénario de démonstration dans docs/demo/<scénario>.md (documentation utilisateur). Donne une seule action ou commande à la fois, attend le résultat que l'utilisateur rapporte, puis met à jour le document. À utiliser quand l'utilisateur demande de créer, rédiger, compléter ou rejouer une démo ou un scénario de démo.
argument-hint: "<scénario, ex. « créer un agent avec l'assistant »>"
---

# Rédiger une démo pas à pas

Entrée : `$ARGUMENTS`, le scénario à construire ou à compléter.

## Principe

La démo se construit **en la jouant** : chaque étape du document a été exécutée par l'utilisateur sur
la stack de dev, avec son résultat réel. Jamais de déroulé théorique.

```
┌────────────┐  1 action / commande  ┌──────────────┐
│   Claude   │──────────────────────▶│ Utilisateur  │
│            │◀──────────────────────│ (exécute)    │
└─────┬──────┘   résultat observé    └──────────────┘
      │ met à jour docs/demo/<scénario>.md
      ▼
  étape suivante
```

Fichiers : `docs/demo/README.md` (index ordonné, prérequis communs) et un `docs/demo/<scénario>.md`
par scénario, nommé `NN-<titre anglais en kebab-case>.md` (NN : rang dans l'index).

## Boucle

1. **Préparer** (une fois) : lire ce qui sert le scénario (`docs/development.md`, `package.json`, `compose*.yml`,
   packages, épiques de `design/epics/`) ; créer le fichier depuis le modèle, l'ajouter à l'index ;
   annoncer le chemin prévu en trois lignes.
2. **Proposer une seule étape** : but en une phrase, commande exacte (de préférence `npm run …` ;
   au-delà d'une ligne récurrente, proposer un script) ou action dans l'interface, résultat à observer.
   Puis **s'arrêter** : jamais deux étapes par message.
3. **Intégrer la réponse** :
   - succès : écrire l'étape avec le résultat réellement obtenu ;
   - échec : ne rien écrire ; diagnostiquer et proposer la correction comme étape suivante. L'incident résolu va dans « Troubleshooting » ;
   - étape inutile ou mal placée : réorganiser, ne pas empiler.
4. Reprendre en 2 jusqu'au résultat du scénario, puis relire : le document doit se rejouer de haut en
   bas sans connaissance préalable.

## Modèle

````markdown
# <Titre>

> <Value for the audience, two lines at most.>

## Steps

### 1. Start the stack

```bash
<npm command> # <URL> shows <what you see>
```

### 2. <Action, imperative>

Factory <URL>, signed in as `<account>`: **<Button>** → **<Choice>**.

| Field | Value |
| ----- | ------ |
| <screen label> | `<input>` or **<option>** |

**Result**: <proof of success, real values>

## Key takeaways

- <message for the audience, three at most>

````

## Rédaction

- Concis : ni introduction, ni « pourquoi », ni ce que l'écran rend évident.
- Une étape = une action observable ; les actions d'un même écran en une seule étape.
- Libellés exacts de l'interface et vocabulaire de `design/vision.md` ; on décrit ce que voit la
  personne qui présente, pas l'implémentation.
- Résultat : ce qui prouve la réussite (message, identifiant, état, champ de réponse), pas la sortie
  complète ; montrer l'effet côté atelier ou runtime plutôt que l'affirmer.
- Secret affiché une seule fois : « le copier », puis `export X_SECRET='<secret>'`. Jeton court :
  l'obtenir dans la même commande que l'appel.
- Valeurs réelles, jamais inventées ; `<to be completed>` pour ce qui n'a pas été joué.
- En anglais ; commandes, identifiants et noms de fichiers tels quels ; libellés de l'interface dans la langue affichée.
