#!/usr/bin/env bash
# Usage: .claude/skills/core-ui-audit/scripts/core-ui-audit.sh [ui…]   (default: every package depending on core-ui)
# Gathers the facts needed to decide what a web app should move up into core-ui: versions, what core-ui exports
# and what the app uses of it, the signals of code that redoes or works around core-ui, and the outside
# dependencies of each candidate file. Read-only: the verdicts are left to the reader.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
source scripts/core-ui-lib.sh

uis=("$@")
[ ${#uis[@]} -gt 0 ] || mapfile -t uis < <(core_ui_apps)
[ ${#uis[@]} -gt 0 ] || fail "aucun package ne dépend de core-ui"

latest="$(core_ui_latest_release 2>/dev/null || echo "inconnue")"

for ui in "${uis[@]}"; do
  src="packages/$ui/src"
  lib="packages/$ui/node_modules/core-ui"
  [ -d "$src" ] || fail "$src introuvable"
  [ -d "$lib" ] || fail "$lib absent : lancer npm install dans packages/$ui"

  echo "═══ $ui ═══"
  echo "core-ui épinglé : $(core_ui_pinned "$ui") · dernière release : $latest"
  echo

  echo "── Modules de core-ui (✓ importé par $ui)"
  modules="$( (cd "$lib/src" && find . -name '*.tsx' -o -name '*.css' -o -path './auth/oidc.ts') | sed 's|^\./||; s|\.tsx\?$||; s|auth/oidc|auth|' | sort)"
  for module in $modules; do
    if grep -rqE "from ['\"]core-ui/$module['\"]|import ['\"]core-ui/$module['\"]" "$src"; then mark="✓"; else mark=" "; fi
    echo "  $mark core-ui/$module"
  done
  echo

  echo "── Signaux : $ui refait ou contourne core-ui"
  core_ui_signals "$src" | sed 's/^/  /' | grep . || echo "  aucun"
  echo

  echo "── Fichiers candidats et leurs imports extérieurs (ni relatifs, ni core-ui, ni react)"
  find "$src" -type f \( -name '*.ts' -o -name '*.tsx' \) 2>/dev/null | sort | while read -r file; do
    deps="$( { grep -hoE "from ['\"][^.'\"][^'\"]*['\"]" "$file" || true; } | sed -E "s/from ['\"]([^'\"]*)['\"]/\1/" \
      | { grep -vE '^(core-ui|react$|react/|react-dom)' || true; } | sort -u | paste -sd ' ' -)"
    echo "  ${file#"$src"/} ($(wc -l <"$file") l.) : ${deps:-—}"
  done
  echo
done
