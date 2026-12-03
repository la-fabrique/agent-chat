#!/usr/bin/env bash
# Usage: pull-ci-reports.sh [branch]   (main by default)
# The full runs happen on CI: their reports replace the local ones, where spec:status reads them.
set -euo pipefail
cd "$(dirname "$0")/../../../.."
branch=${1:-main}
run=$(gh run list --workflow ci --branch "$branch" --status completed --limit 1 --json databaseId --jq '.[0].databaseId // empty')
[ -n "$run" ] || { echo "No completed CI run on $branch" >&2; exit 1; }
rm -rf packages/dev-test-agent/reports packages/*/playwright-report packages/*/test-results
gh run download "$run" --name reports --dir packages
echo "Reports of CI run $run ($branch): https://github.com/$(gh repo view --json nameWithOwner --jq .nameWithOwner)/actions/runs/$run"
