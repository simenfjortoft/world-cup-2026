#!/usr/bin/env bash
# Commit refreshed data/ and push it to main, surviving pushes that land meanwhile.
# Tested by test/unit/push-data.test.mjs.
set -euo pipefail

git add data
if git diff --staged --quiet; then echo "No data changes."; exit 0; fi
git commit -qm "data: auto-update results [skip ci]"
ours=$(git rev-parse HEAD)

for i in 1 2 3 4 5; do
  if git push -q origin HEAD:main; then echo "Pushed on attempt $i."; exit 0; fi
  echo "Push attempt $i rejected; replaying on top of the new main..."
  sleep "${PUSH_RETRY_S:-$((RANDOM % 5 + 2))}"
  git fetch -q origin main
  # Both sides touched the same data file: a half-finished rebase would make every later
  # attempt fail too. Start from their main and put our freshly generated files on top.
  if ! git rebase -q FETCH_HEAD; then
    git rebase --abort
    files=$(git diff --name-only "$ours~1" "$ours")
    git reset -q --hard FETCH_HEAD
    # shellcheck disable=SC2086 # our own data/*.json names, no spaces
    git checkout "$ours" -- $files
    git diff --staged --quiet || git commit -qm "data: auto-update results [skip ci]"
  fi
done
echo "::error::Push failed after 5 attempts."
exit 1
