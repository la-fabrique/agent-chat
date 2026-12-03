# Sourced by the core-ui skill scripts: one definition of which web apps use core-ui and at which release, so
# updating and auditing always cover the same apps.
# shellcheck shell=bash

core_ui_repo="la-fabrique/core-ui"

fail() { echo "✗ $*" >&2; exit 1; }

# Every package whose dependencies include core-ui: a new web app is covered as soon as it installs it.
core_ui_apps() {
  local manifest
  for manifest in packages/*/package.json; do
    node -e "process.exit(require('./$manifest').dependencies?.['core-ui'] ? 0 : 1)" \
      && basename "$(dirname "$manifest")"
  done
  return 0
}

core_ui_pinned() {
  local spec
  spec="$(node -p "require('./packages/$1/package.json').dependencies?.['core-ui'] ?? ''")"
  [ -n "$spec" ] || fail "packages/$1/package.json ne dépend pas de core-ui"
  echo "${spec#github:$core_ui_repo#}"
}

core_ui_latest_release() {
  gh release view -R "$core_ui_repo" --json tagName -q .tagName
}

# Code that redoes or bypasses core-ui, as far as grep can tell: one "<signal> : file:line: code" line per hit,
# nothing when clean. Only the given files are read, so a caller can limit it to what just changed.
core_ui_signals() {
  local files=() file
  for file in "$@"; do
    [ -e "$file" ] || continue
    case "$file" in
      *.css) echo "fichier CSS propre : $file" ;;
      *) [ -d "$file" ] && find "$file" -name '*.css' -printf 'fichier CSS propre : %p\n' ;;
    esac
    files+=("$file")
  done
  [ ${#files[@]} -gt 0 ] || return 0
  local -a titles=(
    "élément natif qu'une primitive couvre"
    "couleur en dur"
    "style en ligne"
    "brique interne de core-ui importée en direct"
    "forwardRef"
  )
  local -a patterns=(
    '<(button|input|textarea|select|table|dialog|label)\b'
    "#[0-9a-fA-F]{3,8}\b|(bg|text|border|ring|fill|stroke|from|to)-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone|black|white)(-[0-9]+)?\b"
    'style=\{\{'
    "from ['\"](@base-ui/|class-variance-authority|oidc-client-ts|tw-animate-css)"
    'forwardRef'
  )
  local i
  for i in "${!patterns[@]}"; do
    grep -rnHE "${patterns[$i]}" "${files[@]}" --include='*.ts' --include='*.tsx' \
      | sed "s|^|${titles[$i]} : |" || true
  done
}
