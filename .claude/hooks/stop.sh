#!/usr/bin/env bash
# Single safety net before the agent hands back, whatever tool wrote the files (Edit, Write or Bash).
# Exit code 2 hands stderr back to the agent. Only one retry: once relaunched by this hook (stop_hook_active), the
# agent hands back and the human gets the result through systemMessage.
set -uo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
active=$(node -e 'const i = JSON.parse(require("node:fs").readFileSync(0, "utf8")); console.log(i.stop_hook_active ? "1" : "0")')

failures=""
warnings=""

changed=$(git -C "$root" status --porcelain --untracked-files=all | cut -c4- | sed 's/.* -> //')

# Remaining errors are reported by check:changed.
while IFS= read -r file; do
    [ -f "$root/$file" ] || continue
    case "$file" in
        packages/*.ts | packages/*.tsx | packages/*.mjs) "$root/node_modules/.bin/biome" check --write "$root/$file" >/dev/null 2>&1 ;;
        packages/*.go) gofmt -w "$root/$file" >/dev/null 2>&1 ;;
    esac
done <<<"$changed"

# Only failing packages go back to the agent, to keep its context short.
only_failures() { awk '/^==> /{header=$0; next} /^  ✓/{next} /^ /{if (header != "") {print header; header=""}} {print}'; }
if ! out=$(node "$root/scripts/architecture/check.mjs" --changed 2>&1); then
    failures+="Vérifications d'architecture (npm run check:changed) :"$'\n'"$(echo "$out" | only_failures | head -n 120)"$'\n'
fi

# The overview only drifts when a decision, the model or the overview itself changes.
if echo "$changed" | grep -qE '^design/architecture/(overview\.md|decisions/|workspace\.json|systems/)'; then
    out=$(node "$root/scripts/architecture/check-overview.mjs" 2>&1) || failures+="$out"$'\n'"Règle : .claude/rules/c4-docs.md, « overview.md à jour »."$'\n'
fi

# core-ui: grep only, and only on the changed sources of the web apps that use it, so most stops cost nothing.
ui_sources=$(echo "$changed" | grep -E '^packages/[^/]+/src/.+\.(ts|tsx|css)$')
if [ -n "$ui_sources" ]; then
    signals=$(cd "$root" && source scripts/core-ui-lib.sh && apps="$(core_ui_apps)" \
        && echo "$ui_sources" | while IFS= read -r file; do
            pkg="${file#packages/}"
            grep -qxF "${pkg%%/*}" <<<"$apps" && echo "$file"
        done | xargs -r bash -c 'source scripts/core-ui-lib.sh; core_ui_signals "$@"' _)
    [ -n "$signals" ] && failures+="Code qui refait ou contourne core-ui : utiliser sa brique (packages/<ui>/node_modules/core-ui), ou la corriger dans core-ui (skill core-ui-audit) :"$'\n'"$(echo "$signals" | head -n 40)"$'\n'
fi

# Files reserved to the human (permissions.deny in .claude/settings.json): an Edit(...) rule does not see Bash.
reserved=$(echo "$changed" | grep -E '(^|/)(architecture-baseline\.json|\.dependency-cruiser-known-violations\.json)$|^design/vision\.md$|^"?POC[^/]*\.md"?$' | tr '\n' ' ')
[ -n "$reserved" ] && warnings+="Fichiers réservés à l'humain modifiés depuis le dernier commit : $reserved"

# JSON on stdout is the only channel read when the hook exits with 0.
notify() { node -e 'console.log(JSON.stringify({ systemMessage: process.argv[1] }))' "$1"; }

if [ -z "$failures" ]; then
    [ -n "$warnings" ] && notify "$warnings"
    exit 0
fi
if [ "$active" = "1" ]; then
    notify "Vérifications toujours en échec à la fin de la tâche : $(echo "$failures" | head -n 20) $warnings"
    exit 0
fi
printf "Vérifications en échec : corriger avant de terminer (ne pas modifier les listes de référence).\n%s%s\n" "$failures" "$warnings" >&2
exit 2
