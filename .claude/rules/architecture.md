---
paths:
  - "packages/**"
  - "scripts/**"
---

# Architecture du code : règles communes

Chaque dossier de `packages/` déclare un archétype dans `packages/archetypes.json`. L'archétype fixe l'organisation du code et les règles vérifiées ; ses règles propres sont dans `.claude/rules/<archétype>.md`. TypeScript et Go sont vérifiés ; Go demande `go` et `gofmt` dans le `PATH`.

| Archétype | Pattern | Règles |
|---|---|---|
| `domain-service` | hexagone par module métier | `domain-service.md` |
| `go-service` | bibliothèque Go embarquée et ses extensions | `go-service.md` |
| `web-app` | feature slices | `web-app.md` |
| `config` | configuration as code validée | `config.md` |
| `test-double` | mock piloté par scénarios | `test-double.md` |
| `acceptance-tests` | steps fins et clients | `acceptance-tests.md` |
| `static-site` | site statique sans build | `static-site.md` |

## Vérifier

- `npm run check` : tous les packages ; `npm run check -- <package>` : un seul ; `npm run check:changed` : ceux modifiés depuis le dernier commit.
- Les hooks Claude Code vérifient chaque fichier modifié, puis les packages modifiés avant la fin d'une tâche. Une tâche n'est pas terminée tant que `npm run check:changed` échoue.
- `npm run fix` applique le formatage et les corrections sûres (Biome).

## Règles communes à tous les packages

- **Types vérifiés** : `tsc` strict, sans erreur (base commune `tsconfig.node.json` pour le code exécuté directement par Node : seule la syntaxe effaçable est admise, pas d'`enum` ni de `namespace`).
- **Lint et format** : Biome (`biome.json`). Pas de `any` ni d'assertion non nulle `!` dans le code de production : typer, ou traiter le cas absent.
- **SQL paramétré** : le texte passé à `.query()` ne contient ni interpolation ni concaténation, les valeurs passent en paramètres (`$1`, `$2`…) ; seule une constante en MAJUSCULES (liste de colonnes, `SELECT` commun) peut y être insérée. Un filtre optionnel s'écrit `($n::text IS NULL OR colonne = $n)`. Vérifié par le plugin Biome `scripts/architecture/biome-plugins/no-sql-interpolation.grit`.
- **Aucune dépendance circulaire**, aucun import d'un autre package : un package est déployé seul. Exception, pour du code jamais déployé : les tests end-to-end d'une web-app (`e2e/`) importent les clients de `dev-test-agent/steps/clients/`.
- **Taille des fichiers** : 300 lignes en TypeScript (250 pour un composant `.tsx`), 500 pour un fichier de test. Au-delà : découper par responsabilité.
- **Suppression d'une règle** (`biome-ignore`) : seulement avec la raison dans le commentaire, et jamais pour une règle d'architecture.
- **Clean code** : nommage expressif, fonctions courtes à responsabilité unique, lisibilité, règle du boy-scout ; détail dans `clean-code.md`.

## Dette existante : listes de référence

`architecture-baseline.json` (taille, fichiers hors organisation cible, motifs interdits) et `.dependency-cruiser-known-violations.json` (dépendances interdites) listent la dette tolérée de chaque package. Elle peut diminuer, jamais augmenter :

- un nouveau fichier suit l'organisation cible de l'archétype ;
- dans un fichier hérité, on corrige sans ajouter de dépendance interdite ni de ligne au-delà de la taille tolérée ;
- la migration d'un fichier hérité vers l'organisation cible est une tâche à part entière, pas un effet de bord d'une correction.

Ces listes ne se modifient jamais pour faire passer une vérification : seul l'humain lance `npm run architecture:baseline`, après une migration. Quand une règle bloque, corriger le code ; si la règle paraît fausse, s'arrêter et le signaler.

## Nouveau package

1. Choisir l'archétype et l'ajouter à `packages/archetypes.json`.
2. Ajouter `packages/<package>/**` aux `paths` de `.claude/rules/<archétype>.md`.
3. Package TypeScript : `tsconfig.json` qui étend `../../tsconfig.node.json` (ou propre à Vite pour une `web-app`).
4. Rattacher le package au modèle C4 : propriété `code` du container (`.claude/rules/c4-docs.md`, « Lien avec le code »).
5. `npm run check -- <package>` doit passer avant tout commit.
