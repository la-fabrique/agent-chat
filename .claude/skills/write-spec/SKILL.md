---
name: write-spec
description: Rédige ou met à jour une épique dans design/epics/<épique>/ : sa fiche _<épique>.spec.md et ses fichiers .feature (Cucumber, un par action). À utiliser quand l'utilisateur demande d'écrire, d'ajouter ou de revoir une spec, une épique, une feature ou des scénarios.
argument-hint: "<besoin, ou dossier d'épique à revoir>"
---

# Rédiger une épique

Entrée : `$ARGUMENTS`, le besoin ou l'épique à revoir.

## Modèle

```
design/
  vision.md                        point d'entrée : problème, rôles, hors périmètre, principes d'arbitrage
  roadmap.md                       jalons ordonnés par produit (Builder, Factory, Chat, Journeys) :
                                   démonstration, jalons requis, hypothèses à lever, épiques prévues
  epics/
    resources/                     une épique = une capacité ("Manage resources")
      _resources.spec.md           fiche : le quoi et le pourquoi, sans scénario
      add.feature                  une feature = une action de l'utilisateur
      list.feature
      edit.feature
      suspend.feature
```

La fiche dit **pourquoi** et **jusqu'où** ; les `.feature` disent **quoi**, en exemples exécutables. Rien
n'est écrit deux fois, et l'avancement ne se saisit jamais : il se calcule depuis les scénarios
(`npm run spec:status`).

### Fiche `_<épique>.spec.md`

```markdown
---
name: Describe an agent
status: in progress         # todo | in progress | done
milestone: B1               # jalon de design/roadmap.md qui liste l'épique sous ce nom exact ; son préfixe
                            # dit le produit (B builder, F factory, C chat, D journeys de bout en bout)
priority: 1
adr: [12, 14, 23]           # numéros des ADR de design/architecture/decisions/ qui cadrent l'épique
packages: [workshop-api, workshop-ui]
---

# Describe an agent

## Goal

<Qui (rôle de vision.md, personnage), pour faire quoi, pourquoi. Trois phrases au plus.>

## Out of scope

- <Ce que l'épique ne fait pas, et où c'est traité (autre épique, vision.md).>

## Business rules

- <Une règle par ligne, reprise mot pour mot comme titre d'un `Rule:` dans un .feature.>

## Open questions

- <Ce qui reste à trancher par l'humain ; une question tranchée devient une règle ou sort de la liste.>
```

### Fichiers `.feature`

- Mots-clés Gherkin anglais (`Feature`, `Rule`, `Scenario`, `Given/When/Then`), texte en anglais, comme
  dans les épiques existantes.
- Un fichier par action de l'utilisateur, nommé par un verbe anglais à l'infinitif (`add.feature`).
- `Feature:` reprend l'action ; sa description dit en deux ou trois lignes ce que l'utilisateur obtient.
- `Rule:` = une règle métier de la fiche, même libellé ; ses scénarios en sont les exemples.
- Scénarios en langage métier (`.claude/rules/acceptance-tests.md`) : personnages de la vision (par
  exemple Paul qui crée l'agent support RH ; liste à fixer dans la première épique), ni URL, ni code HTTP, ni
  champ JSON ou YAML.
- Tags :

  | Tag | Sens |
  |---|---|
  | `@todo` | Scénario écrit, pas encore implémenté : exclu des exécutions, compté `todo`. |
  | `@e2e` | Un humain le vit dans un écran : prouvé aussi dans le navigateur (playwright-bdd). Au moins le cas nominal de chaque feature dont l'acteur est une personne ; pas les scénarios côté agent ou runtime. |
  | `@ui-only` | Avec `@e2e` : ce que seul le navigateur fait (micro, zone de saisie), sans rien à prouver côté API ; joué seulement par playwright-bdd, compté sur sa preuve navigateur. |
  | `@ADR-n` | Décision qui fonde la règle ou le scénario (ADR existant). |
  | `@slow` | Attend qu'un délai s'écoule (expiration, fenêtre, absence d'un avis) : hors du passage complet local, joué par `npm run stack:verify:slow` et par le CI. |

## Étapes

1. Lis `design/vision.md`, `design/roadmap.md`, la fiche et les `.feature` de l'épique si elle existe, et
   une épique voisine pour le ton. Vérifie que le besoin entre dans le périmètre de la vision et dans un
   jalon de la roadmap ; sinon, signale le conflit avant d'écrire. Une épique appartient à un seul produit,
   celui où vit la règle qu'elle décrit : un besoin qui traverse plusieurs produits se découpe en une épique
   par produit, et le bout en bout va dans un jalon « Journeys ». Ne modifie jamais la roadmap sans
   l'accord de l'humain : ajouter une épique à un jalon, ou en changer l'ordre, est sa décision.
2. Regarde les jalons précédents avant d'écrire : `npm run spec:status` (tableau des jalons) et les
   fiches des épiques déjà rédigées dans `design/epics/`.
   - Si le besoin prolonge une épique existante, surtout d'un jalon antérieur (même rôle, même capacité,
     règle manquante ou cas oublié), propose de la compléter (règle, scénario, `@todo`) plutôt que de
     créer une épique ou une feature nouvelle.
   - Si un jalon antérieur à celui du besoin n'est pas atteint (épique à rédiger, pas `done`, ou scénarios
     qui ne passent pas), dis lesquels et propose de les compléter d'abord.
   L'humain tranche ; ne crée l'épique nouvelle qu'après sa réponse.
3. Relève ce qui cadre déjà le besoin : ADR de `design/architecture/decisions/`, glossaire
   (`design/glossary.md`), scénarios existants des autres
   épiques et phrases de steps de `packages/dev-test-agent/steps/`.
4. Si le besoin est flou, pose les questions une par une (qui, pour faire quoi, ce qui est hors
   périmètre). Ce qui reste ouvert va dans « Open questions », pas dans une hypothèse silencieuse.
5. Écris ou mets à jour la fiche, puis les `.feature` :
   - chaque règle métier a au moins un scénario, cas nominal et refus ;
   - réutilise mot pour mot une phrase de step existante quand elle dit la même chose : le scénario
     devient exécutable sans code ;
   - un scénario dont une phrase n'a pas de step reçoit `@todo` ;
   - cite un ADR seulement s'il existe dans `design/architecture/decisions/`.
6. Ne modifie, ne déplace ni ne supprime jamais un scénario existant sans le signaler à l'humain : un
   scénario changé peut faire passer un test qui devrait échouer.
7. Lance `npm run spec:status -- <épique>` et corrige les alertes (règle sans scénario, tag `@todo` à
   retirer ou à poser, ADR inconnu ; « milestone started before the milestones that precede it or that it requires are done » : rappelle-la). Rends compte : règles et scénarios ajoutés, ce qui est déjà
   exécutable, questions ouvertes.
