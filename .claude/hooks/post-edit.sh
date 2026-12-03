#!/usr/bin/env bash
# Fast checks only: long ones (tests, C4 model) run in the Stop hook. Exit code 2 hands stderr back to the agent.
set -uo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
file=$(node -e 'const i = JSON.parse(require("node:fs").readFileSync(0, "utf8")); console.log(i.tool_input?.file_path ?? "")')
[ -n "$file" ] && [ -f "$file" ] || exit 0
rel="${file#"$root"/}"
[[ "$rel" =~ ^packages/([^/]+)/ ]] || exit 0
pkg="${BASH_REMATCH[1]}"
dir="$root/packages/$pkg"
bin="$root/node_modules/.bin"
out=""
fail=0
step() { local label="$1"; shift; local r; if ! r=$("$@" 2>&1); then fail=1; out+="✗ $label"$'\n'"$r"$'\n'; fi; }

case "$rel" in
    *.ts | *.tsx | *.mjs)
        "$bin/biome" check --write "$file" >/dev/null 2>&1
        step "lint (biome) : $rel" "$bin/biome" check --diagnostic-level=error "$file"
        [ -f "$dir/tsconfig.json" ] && step "types (tsc) : packages/$pkg" "$bin/tsc" -p "$dir"
        step "dépendances : packages/$pkg" node "$root/scripts/architecture/check.mjs" --only=dependencies "$pkg"
        ;;
    *.go)
        gofmt -w "$file" >/dev/null 2>&1
        step "analyse (go vet) : packages/$pkg" bash -c "cd '$dir' && go vet ./..."
        ;;
    *) exit 0 ;;
esac

if [ $fail -ne 0 ]; then
    printf '%s\nRègles : .claude/rules/architecture.md et .claude/rules/<archétype>.md (packages/archetypes.json).\n' "$out" | head -n 80 >&2
    exit 2
fi
exit 0
