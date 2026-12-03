#!/usr/bin/env bash
# Usage:
#   scripts/stack-verify.sh                       full run, without @slow scenarios
#   scripts/stack-verify.sh --slow                @slow scenarios only
#   scripts/stack-verify.sh <epic>… [options]     targeted run, @slow included; cucumber-js options (--tags, --name…)
#   scripts/stack-verify.sh --failed              reruns the scenarios that failed last time (reports/rerun.txt)
# Targeted runs write a separate report: spec:status only counts the full and @slow runs.
set -euo pipefail
cd "$(dirname "$0")/.."

reports=packages/dev-test-agent/reports
cucumber=()
compose_files=(-f compose.yml -f compose.dev.yml -f compose.test.yml)
profile=partial
if [ "${1:-}" = --failed ]; then
  [ $# -eq 1 ] || { echo "usage : npm run stack:verify:failed" >&2; exit 2; }
  if [ ! -s "$reports/rerun.txt" ]; then
    echo "==> Aucun scénario en échec au dernier passage ($reports/rerun.txt vide ou absent)"
    exit 0
  fi
  # Read before the run, which rewrites rerun.txt. Passed as arguments because cucumber-js 13 ignores an @rerun.txt
  # file with the partial profile, and the line filter of a ../ path: ../epics paths therefore become absolute.
  mapfile -t failed < <(sed -n 's#^\.\./epics/#/epics/#p' "$reports/rerun.txt")
  echo "==> Relance des scénarios en échec : ${#failed[@]} fichier(s) de scénarios"
  cucumber=(--profile partial "${failed[@]}")
elif [ "${1:-}" = --slow ]; then
  [ $# -eq 1 ] || { echo "usage : npm run stack:verify:slow" >&2; exit 2; }
  cucumber=(--profile slow)
elif [ $# -gt 0 ]; then
  with_path=false
  for arg in "$@"; do
    if [[ $arg != -* && $arg != */* && -d design/epics/$arg ]]; then
      cucumber+=("/epics/$arg")
      with_path=true
    else
      cucumber+=("$arg")
      [[ $arg == */* && $arg != -* ]] && with_path=true
    fi
  done
  $with_path || cucumber+=(/epics)
  cucumber=(--profile "$profile" "${cucumber[@]}")
fi

# npm ci is slow: skipped unless package.json or the lockfile changed. STACK_VERIFY_NPM_CI=1 forces it.
npm_ci() {
  local stamp=node_modules/.stack-verify-lock.sha256 sum
  sum=$(cat package.json package-lock.json | sha256sum | cut -d' ' -f1)
  if [ "${STACK_VERIFY_NPM_CI:-}" != 1 ] && [ "$(cat "$stamp" 2>/dev/null)" = "$sum" ]; then
    return
  fi
  echo "    npm ci : ${PWD#"$root"/}"
  npm ci --silent --no-audit --no-fund
  # A package without dependencies has no node_modules/ after npm ci, and the stamp lives there.
  mkdir -p node_modules
  echo "$sum" >"$stamp"
}
root=$PWD
echo "==> Dépendances des outils et des packages TypeScript (npm ci si package.json ou le lockfile a changé)"
npm_ci
for lock in packages/*/package-lock.json; do
  [ -f "$lock" ] || continue
  (cd "$(dirname "$lock")" && npm_ci)
done

echo "==> Vérifications d'architecture et tests unitaires (npm run check)"
npm run --silent check

if [ ! -f compose.yml ]; then
  echo "==> compose.yml absent : pas de pile à démarrer, scénarios Cucumber non joués"
  exit 0
fi

compose=(docker compose "${compose_files[@]}")
trap 'echo "==> Arrêt de la pile"; "${compose[@]}" down --remove-orphans >/dev/null 2>&1' EXIT

echo "==> Démarrage d'une pile neuve"
"${compose[@]}" down --remove-orphans >/dev/null 2>&1 || true
"${compose[@]}" up -d --build --quiet-pull

echo "==> Scénarios (Cucumber)"
"${compose[@]}" run --rm --build --no-deps test-agent "${cucumber[@]}"
if [ ${#cucumber[@]} -eq 0 ]; then
  echo "==> Rapport : $reports/cucumber.html (scénarios @slow : npm run stack:verify:slow)"
elif [ "${cucumber[1]}" = slow ]; then
  echo "==> Rapport des scénarios @slow : $reports/slow/cucumber.html"
else
  echo "==> Rapport du passage ciblé : $reports/partial/cucumber.html (spec:status garde le dernier passage complet)"
fi
