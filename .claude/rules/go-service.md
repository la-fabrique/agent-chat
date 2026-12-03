---
paths:
  - "packages/agent-registry/**"
---

# Archétype go-service : bibliothèque Go embarquée et ses extensions

Archétype du registre d'agents : un binaire Go qui embarque agentregistry comme bibliothèque et n'y ajoute que
ses extensions. Go n'est admis que là où une bibliothèque Go l'impose ; le reste du backend est en TypeScript.

```
cmd/<package>/main.go     racine de composition : lit la configuration, démarre la bibliothèque avec les extensions
internal/<extension>/     une extension par dossier (runtime External, admission des annotations), avec ses tests
go.mod, go.sum            versions de Go et des dépendances épinglées, tous deux commités
```

## Règles

- La bibliothèque s'étend par ses points d'extension (pour agentregistry : `types.AppOptions`), jamais par une
  copie ou un patch de sa source dans le package.
- Une dépendance tirée d'un fork passe par un `replace` épinglé sur un commit, retiré dès que le changement est
  publié en amont.
- `gofmt`, `go vet` et `go test ./...` passent sans erreur.
- Une erreur se renvoie avec son contexte (`fmt.Errorf("…: %w", err)`), jamais ignorée ; pas de `panic` hors de
  `main`.
- Taille des fichiers : 300 lignes, 500 pour un fichier de test.
