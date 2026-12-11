#!/usr/bin/env bash
# Usage:
#   scripts/stack-verify.sh                       full run, without @slow scenarios
#   scripts/stack-verify.sh --slow                @slow scenarios only
#   scripts/stack-verify.sh <milestone|epic>…     epics played whole, to close a spec run: API scenarios (@slow
#                                                 included) then browser proofs, epic by epic
#   scripts/stack-verify.sh <epic>… <options>     targeted run, @slow included; cucumber-js options (--tags, --name…)
#   scripts/stack-verify.sh --failed              reruns the scenarios that failed last time (reports/rerun.txt)
#   scripts/stack-verify.sh --check               dependencies, npm run check and check:overview only, without the stack
#   scripts/stack-verify.sh --ci                  continuous integration: full run, @slow run and browser proofs
#                                                 on one stack, without npm run check (its own --check job)
# spec:status counts the full run, the @slow run and the epics played whole (one report per epic, the most recent
# result of each scenario wins); targeted and --failed runs write aside, so they never erase evidence.
set -euo pipefail
cd "$(dirname "$0")/.."

reports=packages/dev-test-agent/reports
cucumber=()
compose_files=(-f compose.yml -f compose.dev.yml -f compose.test.yml)
profile=partial
mode=local
epics=()
# Prints the epics of the arguments, each a milestone (milestone: of the sheets) or an epic folder; fails otherwise.
epics_of() {
  node --input-type=module -e '
    import { readEpics } from "./.claude/skills/spec-status/scripts/epics.mjs";
    const all = readEpics("design/epics");
    const slugs = new Set();
    for (const arg of process.argv.slice(1)) {
      const own = all.filter(epic => epic.slug === arg || epic.meta?.milestone === arg);
      if (own.length === 0) process.exit(1);
      for (const epic of own) slugs.add(epic.slug);
    }
    console.log([...slugs].join("\n"));' "$@"
}
if [ "${1:-}" = --check ] || [ "${1:-}" = --ci ]; then
  [ $# -eq 1 ] || { echo "usage: scripts/stack-verify.sh $1" >&2; exit 2; }
  mode=${1#--}
elif [ "${1:-}" = --failed ]; then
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
elif [ $# -gt 0 ] && scope=$(epics_of "$@"); then
  mode=epics
  mapfile -t epics <<<"$scope"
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
  # In a worktree node_modules links to the main copy's: installing this lockfile there would rewrite the main copy's
  # dependencies. The worktree gets its own instead.
  [ -L node_modules ] && rm node_modules
  npm ci --silent --no-audit --no-fund
  # A package without dependencies has no node_modules/ after npm ci, and the stamp lives there.
  mkdir -p node_modules
  echo "$sum" >"$stamp"
}
root=$PWD
if [ "$mode" != ci ]; then
  echo "==> Dépendances des outils et des packages TypeScript (npm ci si package.json ou le lockfile a changé)"
  npm_ci
  for lock in packages/*/package-lock.json; do
    [ -f "$lock" ] || continue
    (cd "$(dirname "$lock")" && npm_ci)
  done

  echo "==> Vérifications d'architecture et tests unitaires (npm run check)"
  npm run --silent check

  echo "==> Vue d'ensemble de l'architecture (npm run check:overview)"
  npm run --silent check:overview
fi
[ "$mode" = check ] && exit 0

if [ ! -f compose.yml ]; then
  echo "==> compose.yml absent : pas de pile à démarrer, scénarios Cucumber non joués"
  exit 0
fi

compose=(docker compose "${compose_files[@]}")
web_apps=$(node -p 'Object.entries(require("./packages/archetypes.json")).filter(([, a]) => a === "web-app").map(([p]) => p).join(" ")')

# Browser proofs of every web-app, on the started stack. $1: report, relative to the web-app, that spec:status counts;
# then Playwright arguments.
browser_proofs() {
  local report=$1 status=0
  shift
  for app in $web_apps; do
    echo "==> Browser proofs: $app"
    (cd "packages/$app" && E2E_REPORT=$report npm run e2e -- "$@") || status=1
  done
  return $status
}
# The host ports are fixed (the Keycloak client and the browser proofs only accept localhost:5175): a stack started
# from another worktree, which down below does not reach, would make this one fail halfway with "port already allocated".
holders=$("${compose[@]}" config --format json | node -e '
  const config = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  const ours = new Set(Object.values(config.services).flatMap(s => (s.ports ?? []).map(p => String(p.published))));
  const holders = new Set();
  for (const line of process.argv[1].split("\n").filter(Boolean)) {
    const [project, ports] = line.split("\t");
    if (project === config.name) continue;
    for (const [, port] of (ports ?? "").matchAll(/:(\d+)->/g)) if (ours.has(port)) holders.add(project || "(no compose project)");
  }
  console.log([...holders].join(" "));' "$(docker ps --format '{{.Label "com.docker.compose.project"}}	{{.Ports}}')")
if [ -n "$holders" ]; then
  echo "✗ Another stack holds this stack's ports: $holders. One stack at a time across worktrees: stop it with" >&2
  for holder in $holders; do echo "    docker compose -p $holder down" >&2; done
  exit 1
fi

trap 'echo "==> Arrêt de la pile"; "${compose[@]}" down --remove-orphans >/dev/null 2>&1' EXIT

# Left to Docker, the mounted folder would belong to root, and the scenario runner (user node) could not write to it.
mkdir -p "$reports"

echo "==> Démarrage d'une pile neuve"
"${compose[@]}" down --remove-orphans >/dev/null 2>&1 || true
"${compose[@]}" up -d --build --quiet-pull

if [ "$mode" = ci ]; then
  # On CI the host user is not the scenario runner's user node: the reports folder must be writable by both.
  chmod a+rwx "$reports"
  # The browser signs in on the same issuer as the stack, reached from the host.
  grep -q keycloak.chat.local /etc/hosts || echo "127.0.0.1 keycloak.chat.local" | sudo tee -a /etc/hosts >/dev/null
  status=0
  echo "==> Scenarios (Cucumber): full run, then @slow"
  "${compose[@]}" run --rm --build --no-deps test-agent || status=1
  "${compose[@]}" run --rm --no-deps test-agent --profile slow || status=1
  "${compose[@]}" up -d --wait --quiet-pull
  for app in $web_apps; do
    (cd "packages/$app" && npm ci --silent --no-audit --no-fund && npx playwright install --with-deps chromium) || status=1
  done
  browser_proofs playwright-report/epics.ndjson || status=1
  exit $status
fi

if [ "$mode" = epics ]; then
  # Every epic is played to the end, even after a failure: the report of each one must say where it stands.
  status=0
  "${compose[@]}" up -d --wait --quiet-pull
  for epic in "${epics[@]}"; do
    echo "==> Epic $epic: scenarios (Cucumber), @slow included"
    "${compose[@]}" run --rm --build --no-deps -e EPIC="$epic" test-agent --profile epic "/epics/$epic" || status=1
    # A web-app without a browser proof of this epic has nothing to play.
    browser_proofs "playwright-report/epics/$epic.ndjson" --pass-with-no-tests "epics/$epic/" || status=1
  done
  echo "==> Reports: $reports/epics/<epic>/cucumber.html, counted by npm run spec:status"
  exit $status
fi

echo "==> Scénarios (Cucumber)"
"${compose[@]}" run --rm --build --no-deps test-agent "${cucumber[@]}"
if [ ${#cucumber[@]} -eq 0 ]; then
  echo "==> Rapport : $reports/cucumber.html (scénarios @slow : npm run stack:verify:slow)"
elif [ "${cucumber[1]}" = slow ]; then
  echo "==> Rapport des scénarios @slow : $reports/slow/cucumber.html"
else
  echo "==> Rapport du passage ciblé : $reports/partial/cucumber.html (non compté par spec:status)"
fi
