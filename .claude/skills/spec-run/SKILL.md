---
name: spec-run
description: Implémente les scénarios à faire d'une épique de design/epics/ (scénarios @todo, steps manquants, preuves navigateur @e2e), après avoir vérifié les écarts entre l'architecture (design/architecture : modèle C4, ADR, docs) et le code. À utiliser quand l'utilisateur demande de réaliser, développer ou exécuter une spec, une épique ou une feature.
argument-hint: "<épique> [feature ou scénario]"
---

# Exécuter une épique

Entrée : `$ARGUMENTS`, le dossier de `design/epics/` et éventuellement la feature ou le scénario visé
(sinon, tous les scénarios ⏳, ⚠️, ❌ et 🌐⏳ de l'épique). Modèle de l'épique : skill `write-spec`.

## 1. Partir de l'état réel

`npm run spec:status -- <épique>` : liste ce qui reste et les alertes. Lis la fiche `_<épique>.spec.md`
(objectif, hors périmètre, questions ouvertes) : une question ouverte qui touche le scénario se tranche
avec l'humain avant de coder.

Jalons précédents, avant tout code : l'alerte « milestone started before the milestones that precede it or that
it requires are done » liste les épiques non terminées des jalons antérieurs du même produit et des jalons d'autres
produits qu'il requiert (à rédiger, pas `done`, ou scénarios qui ne passent pas, même déclarée
`done`). Propose de les terminer d'abord : scénarios restants à implémenter, régressions à corriger, épique à
rédiger (skill `write-spec`). L'humain choisit : terminer le jalon antérieur (l'épique visée devient
celle-là) ou continuer en le sachant.

Pendant le développement aussi : si un scénario de l'épique visée suppose une capacité qu'une épique d'un
jalon antérieur aurait dû porter (règle absente, cas non couvert), arrête-toi et propose de l'ajouter à
cette épique (skill `write-spec`) plutôt que de la coder dans la nouvelle.

## 2. Vérifier les écarts architecture ↔ code (avant tout développement)

- Lance le skill **`c4-drift`** sur le périmètre visé (containers des packages de l'épique) : il compare
  `workspace.json` au code et les ADR de `decisions/` au modèle.
- Relis son rapport : vérifie chaque écart dans les fichiers cités avant de le présenter ; écarte ceux qui
  ne tiennent pas, en le disant.
- Fais trancher chaque écart, un par un, avant de coder. Aucun écart : dis-le et continue.

## 3. Développer, un scénario à la fois

1. Code de production selon `CLAUDE.md` (section Code) et `.claude/rules/` (archétype du package) :
   - tests unitaires `node --test` dans `test/` du package ;
   - scénarios en anglais, une `Feature` par sujet, une `Rule` par règle de décision, tags `@ADR-n` ;
   - **attente** (garantie de la factory) ou **sentinelle** (`@sentinel`, comportement d'un produit tiers sur
     lequel le modèle s'appuie) : choisis explicitement ;
   - un nouveau service va dans `compose.yml` (produit), `compose.dev.yml` (simulé, câblage dev) ou
     `compose.test.yml` (servi aux seuls scénarios) ; un nouveau package ou module se rattache au modèle C4
     (`.claude/rules/c4-docs.md`, « Lien avec le code ») ;
   - toute brique, identité ou scénario ajouté est décrit dans `docs/development.md`, en anglais.
2. Steps API dans `packages/dev-test-agent/steps/` : une phrase = quelques lignes qui appellent un client
   (`.claude/rules/acceptance-tests.md`). Réutilise les steps existants.
3. Retire `@todo` du scénario ; ne change jamais son texte sans le signaler à l'humain.
4. Scénario `@e2e` : steps navigateur dans `packages/<web-app>/e2e/steps/` (playwright-bdd), mêmes phrases.

## 4. Vérifier et clore

1. Pendant l'itération, le seul scénario en cours, en arrière-plan :
   `npm run stack:verify -- <épique> --name "<scénario>"`, `npm run stack:verify:failed` pour rejouer les échecs
   après une correction, et pour sa preuve navigateur `npm run <web-app>:e2e -- --grep "<scénario>"`, pile de
   dev démarrée. Ces passages ne comptent pas dans `spec:status`.
2. Si le modèle C4 a changé : `validate --json` et `render` du skill `c4-design`.
3. Si l'épique a modifié `src/` d'une web-app qui dépend de core-ui : skill `core-ui-audit`, limité aux fichiers
   touchés par l'épique ; les « doit » se corrigent avant la clôture, les « peut » vont dans le compte rendu.
4. Clôture, une fois tout le code écrit : le périmètre demandé en entier, `npm run stack:verify -- <jalon|épique>`
   (check, puis épique par épique tous les scénarios API, `@slow` compris, et toutes les preuves navigateur).
   C'est lui que compte `spec:status` ; il arrête la pile en sortant. S'il échoue, corrige en ciblé puis rejoue
   la clôture. Le passage complet de tous les jalons est le CI de la PR, requis pour merger ; une fois vert,
   `npm run spec:pull -- <branche>`. Donne les chiffres réels.
5. `npm run spec:status` : aucune erreur ; lis les alertes restantes.
6. Mets à jour le `status` de la fiche (`done` seulement quand tout est ✅).
7. Rends compte : scénarios passés de ⏳ à ✅, écarts tranchés, ce qui reste (`design/status.md`), et
   l'état du jalon de l'épique (`design/roadmap.md`) : atteint, ou épiques qui restent.
