#!/bin/sh
# Exercises error output and explicit tags in the throwaway repo from test-release.sh.
set -eu

scripts=$1
tmp=$2
day=$3

# Invalid input must fail before writing any notes.
for ref in missing-ref "" --help; do
  if "$scripts/release-notes.sh" "v$day.11" "$ref" >"$tmp/actual" 2>"$tmp/error"; then
    echo "release-notes.sh accepted an invalid ref"
    exit 1
  fi
  test ! -s "$tmp/actual"
  grep -F 'invalid commit reference' "$tmp/error" >/dev/null
done
if "$scripts/release-notes.sh" >"$tmp/actual" 2>"$tmp/error"; then
  exit 1
fi
test ! -s "$tmp/actual"
grep -F 'Usage: release-notes.sh' "$tmp/error" >/dev/null

# An existing tagged commit remains a supported input.
"$scripts/release-notes.sh" "v$day.10" "v$day.10" >"$tmp/actual"
grep -F '## New' "$tmp/actual" >/dev/null

# A failed lookup must not look like an empty, successful tag list.
if GIT_DIR="$tmp/missing-git-dir" "$scripts/next-version.sh" >"$tmp/actual" 2>"$tmp/error"; then
  echo "next-version.sh accepted a missing Git directory"
  exit 1
fi
test ! -s "$tmp/actual"
grep -F 'cannot read release tags' "$tmp/error" >/dev/null

# Preview tags must not hide unreleased changes from the next stable notes.
git commit -q --allow-empty -m 'feat: preview work'
git tag "v$day.999-preview"
git tag "v$day.1000.extra"
git commit -q --allow-empty -m 'fix: final work'
"$scripts/release-notes.sh" "v$day.11" >"$tmp/actual"
grep -F 'Preview work' "$tmp/actual" >/dev/null
grep -F 'Final work' "$tmp/actual" >/dev/null
grep -E "/compare/v$day\.(9|10)\.\.\.v$day\.11$" "$tmp/actual" >/dev/null

# Preview and extra-component tags are not daily release numbers.
test "$("$scripts/next-version.sh")" = "$day.11"
git tag -d "v$day.1" "v$day.9" "v$day.10" >/dev/null
test "$("$scripts/next-version.sh")" = "$day.1"

# With only preview tags, the first stable release still lists the whole history.
"$scripts/release-notes.sh" "v$day.1" >"$tmp/actual"
grep -F "chore: start" "$tmp/actual" >/dev/null
if grep -F "Full Changelog" "$tmp/actual" >/dev/null; then
  echo "release-notes.sh selected a nonrelease tag"
  exit 1
fi

# A valid HEAD with a missing parent must not look like an empty successful history.
mkdir "$tmp/broken-history"
(
  cd "$tmp/broken-history"
  git init -q -b main
  git -c gc.auto=0 commit -q --allow-empty -m 'feat: initial work'
  parent=$(git rev-parse HEAD)
  git -c gc.auto=0 commit -q --allow-empty -m 'fix: later work'
  prefix=$(printf '%s' "$parent" | cut -c1-2)
  suffix=$(printf '%s' "$parent" | cut -c3-)
  mv ".git/objects/$prefix/$suffix" "$tmp/missing-parent"
  git rev-parse --verify 'HEAD^{commit}' >/dev/null
  if "$scripts/release-notes.sh" "v$day.1" >"$tmp/actual" 2>"$tmp/error"; then
    echo 'release-notes.sh accepted unreadable history'
    exit 1
  fi
  test ! -s "$tmp/actual"
  grep -F 'cannot read commit history; check the Git checkout and retry' "$tmp/error" >/dev/null
)

# Shallow history must not omit earlier changes or existing version tags.
git tag "v$day.10" "$(git rev-list --max-parents=0 HEAD)"
git clone -q --depth 1 --no-local "$tmp" "$tmp/shallow"
(
  cd "$tmp/shallow"
  if "$scripts/next-version.sh" >"$tmp/actual" 2>"$tmp/error"; then
    exit 1
  fi
  test ! -s "$tmp/actual"
  grep -F 'git fetch --unshallow --tags' "$tmp/error" >/dev/null
  if "$scripts/release-notes.sh" "v$day.1" >"$tmp/actual" 2>"$tmp/error"; then
    echo 'release-notes.sh accepted shallow history'
    exit 1
  fi
  test ! -s "$tmp/actual"
  grep -F 'git fetch --unshallow --tags' "$tmp/error" >/dev/null
  git fetch -q --unshallow --tags
  test "$("$scripts/next-version.sh")" = "$day.11"
  "$scripts/release-notes.sh" "v$day.1" >"$tmp/actual"
  grep -F 'Preview work' "$tmp/actual" >/dev/null
  grep -F 'Final work' "$tmp/actual" >/dev/null
)
