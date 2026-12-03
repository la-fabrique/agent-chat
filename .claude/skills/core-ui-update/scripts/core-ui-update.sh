#!/usr/bin/env bash
# Usage: .claude/skills/core-ui-update/scripts/core-ui-update.sh [--dry-run] [tag]   (default tag: latest release)
# Pins core-ui to a release tag in every web app, lists the breaking changes each app must absorb and where it
# uses core-ui, then typechecks and builds each app.
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"
source scripts/core-ui-lib.sh
repo="$core_ui_repo"

# A breaking change does not always break the build (a removed default, a prop that became opt-in): every one of
# them is listed, in full, so it can be checked against the app's code.
print_breaking_changes() {
  local from="$1" to="$2" changes
  changes="$(gh api "repos/$repo/compare/$from...$to" --jq '
    .commits[]
    | select((.parents | length) == 1)
    | .commit.message
    | select(test("^[a-z]+(\\([^)]*\\))?!:") or test("BREAKING CHANGE"))
    | . + "\n---"')" || fail "comparaison $from...$to impossible"
  if [ -z "$changes" ]; then
    echo "  aucun breaking change déclaré"
  else
    echo "$changes" | sed 's/^/  │ /'
  fi
}

print_core_ui_imports() {
  echo "  imports de core-ui :"
  grep -rnE "from ['\"]core-ui" "packages/$1/src" | sed 's/^/    /' || echo "    aucun"
}

dry_run=false
tag=""
for arg in "$@"; do
  case "$arg" in
    --dry-run) dry_run=true ;;
    -*) fail "option inconnue : $arg" ;;
    *) tag="$arg" ;;
  esac
done

command -v gh >/dev/null || fail "gh introuvable"
if [ -z "$tag" ]; then
  tag="$(core_ui_latest_release)" || fail "dernière release de $repo introuvable"
fi
# A branch would move under our feet: only a published release is a valid pin.
gh release view "$tag" -R "$repo" --json tagName >/dev/null 2>&1 || fail "$tag n'est pas une release de $repo"
echo "core-ui cible : $tag (https://github.com/$repo/releases/tag/$tag)"

mapfile -t packages < <(core_ui_apps)
[ ${#packages[@]} -gt 0 ] || fail "aucun package ne dépend de core-ui"

changed=()
for pkg in "${packages[@]}"; do
  from="$(core_ui_pinned "$pkg")"
  if [ "$from" = "$tag" ]; then
    echo "• $pkg : déjà sur $tag"
    continue
  fi
  echo "• $pkg : $from → $tag  (https://github.com/$repo/compare/$from...$tag)"
  echo "  breaking changes à absorber :"
  print_breaking_changes "$from" "$tag"
  print_core_ui_imports "$pkg"
  changed+=("$pkg")
  $dry_run || (cd "packages/$pkg" && npm install --no-audit --no-fund "core-ui@github:$repo#$tag" >/dev/null) \
    || fail "npm install a échoué dans packages/$pkg"
done

$dry_run && exit 0
[ ${#changed[@]} -gt 0 ] || { echo "Rien à mettre à jour."; exit 0; }

# Every app is checked even when one breaks, so the whole adaptation work shows up at once.
failed=()
for pkg in "${changed[@]}"; do
  echo "── $pkg : typecheck + build"
  (cd "packages/$pkg" && npm run --silent build) || failed+=("$pkg")
done

if [ ${#failed[@]} -gt 0 ]; then
  fail "build en échec : ${failed[*]} (adapter le code aux breaking changes listés plus haut)"
fi
echo "✓ core-ui $tag : ${changed[*]} buildent ; reste à vérifier chaque breaking change listé plus haut"
