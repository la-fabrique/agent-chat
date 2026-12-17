# Instructions

## Échanges

- Une question à la fois. Réponses honnêtes, esprit critique.
- Court : la réponse d'abord, rien qui n'ait été demandé. Vaut aussi pour les ADR, les specs et les règles.
- Mots simples ; termes techniques en anglais tels quels, aucun vocabulaire inventé.
- Explique un écart, une option ou une décision par un exemple concret déroulé pas à pas (« Paul crée l'agent support RH »), avec un schéma ASCII (`┌─┐│└┘`, `──▶`), 100 colonnes max, jamais de Mermaid. Diagramme à conserver : dans le modèle C4 (`design/architecture/workspace.json`, skill `c4-design`).

## Choix techniques

- Point d'entrée : `design/vision.md`. Un besoin hors de son périmètre se signale avant d'écrire.
- La vision reste fonctionnelle : ce que vivent les personnes, jamais une technologie, un format ou un
  protocole (ni AG-UI, ni Agent Registry, ni Docker Agent). Le technique va dans `design/architecture/`.
- Produits tiers (Agent Registry — https://github.com/la-fabrique/agent-registry/ —, Docker Agent de l'agent de démo, Keycloak, OpenBao) : capacités natives d'abord, en citant la page de leur documentation ; version épinglée.
- Systèmes extérieurs par standards seulement : agents par AG-UI, identité par OIDC, LLM de l'agent de démo par API compatible Anthropic (Messages) ou OpenAI (Chat Completions).
- AG-UI au plus près de sa spec : événements et champs standards, relayés tels quels ; un besoin que la spec ne couvre pas passe par ses points d'extension (`CUSTOM`), jamais par un sens ajouté à un champ standard.
- Backend en TypeScript (archétype `domain-service`). Le registre d'agents est un système extérieur : Agent Registry, lancé depuis son image publiée.

## Architecture (`design/architecture/`)

- Modèle C4 en JSON (`workspace.json`), écrit, validé et rendu en `workspace.html` par le skill `c4-design` (plugin `c4-architecture`, scope projet). Un ADR par fichier Markdown dans `decisions/`, au format du skill `c4-adr`. Modèle, ADR et rapports de drift s'écrivent en anglais, même si l'échange est en français.
- Une décision qui change ne se réécrit pas : un nouvel ADR remplace l'ancien (`superseded`), skill `c4-adr`. Seule exception, sur demande explicite de l'utilisateur : compacter les ADR (fusion des remplacés, renumérotation), skill `compact-adrs`. Écarts modèle ↔ code et ADR ↔ modèle : skill `c4-drift`.
- Aucun ADR pour le harnais (`.claude/`, `scripts/architecture/`, hooks, règles de vérification) : il se décrit dans ses règles.

## Code

- Tout en anglais (identifiants, fichiers, dossiers, scripts npm, services Docker, images, commits, commentaires), doc comprise (`README.md`, `docs/`) et `design/` (vision, roadmap, specs, scénarios, ADR, modèle C4). Nos échanges restent en français.
- `README.md` est la page de présentation du projet (marketing) ; la doc développeur est dans `docs/development.md`.
- Le code fait foi : un commentaire dit seulement le *pourquoi* (contrainte, choix non évident), jamais le *quoi* ni le *comment* que le code révèle. Il est autoportant : compréhensible sans ouvrir un autre document.
- Aucune référence aux ADR (ADR-…, H…, X…, R…, P…) ni dans les commentaires, ni dans les messages renvoyés (erreurs, logs, réponses d'API, sorties de scripts).
- Commande récurrente : script dans `package.json` ; au-delà d'une ligne, logique dans `scripts/`. Un script utilisé par un seul skill va dans `.claude/skills/<skill>/scripts/`, un hook Claude Code dans `.claude/hooks/` ; un script obsolète (aucun appelant) se supprime.
- Tests en local : pendant le travail, le seul scénario en cours (`npm run stack:verify -- <épique> --name "<scénario>"`, `stack:verify:failed`, `npm run <web-app>:e2e -- --grep "<scénario>"`), jamais compté par `spec:status`. Pour clore un spec run, son périmètre entier : `npm run stack:verify -- <jalon|épique>` (check, scénarios API `@slow` compris, preuves navigateur), compté par `spec:status`. Le passage complet de tous les jalons est le CI de la PR, requis pour merger ; en local seulement à la demande. `npm run spec:pull` ramène ses rapports pour `spec:status`.
- Avant d'ajouter une fonction : chercher par intention dans le package (synonymes, couche équivalente, fichier hérité) si elle existe déjà. Annoncer les candidats trouvés.
