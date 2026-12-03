---
paths:
  - "packages/demo-agent/**"
  - "packages/iam-keycloak/**"
  - "packages/vault-openbao/**"
---

# Archétype config : configuration as code, validée

Le package ne contient pas de code mais la configuration d'un produit tiers (par exemple le realm Keycloak, ou le YAML Docker Agent de l'agent de démo). Elle est versionnée, seule source de vérité, et validée avant d'être appliquée.

## Règles

- Tout fichier JSON du package est valide (vérifié par `npm run check`).
- Un produit qui fournit une validation native (schéma, `--validate`, `validate`) l'utilise, par un script `scripts/architecture/check-<package>.sh` lancé par `stack:verify`, avec l'image épinglée de `compose.yml`.
- Avant d'écrire une configuration, vérifier si le produit sait le faire nativement, en citant la page de sa documentation.
