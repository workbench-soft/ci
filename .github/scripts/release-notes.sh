#!/bin/sh
# Prints Markdown release notes for the commits after the release before <ref>.
#   release-notes.sh v2026.12.06.2              notes for HEAD, about to be tagged
#   release-notes.sh v2026.12.06.1 v2026.12.06.1 notes for a tag that already exists
set -eu

if [ "$#" -lt 1 ] || [ "$#" -gt 2 ] || [ -z "$1" ]; then
  echo "Usage: release-notes.sh <tag> [commit-ref]" >&2
  exit 1
fi
tag=$1
ref=${2-HEAD}
if ! commit=$(git rev-parse --verify --end-of-options "$ref^{commit}" 2>/dev/null); then
  printf 'release-notes.sh: invalid commit reference "%s"; check the ref and run again.\n' "$ref" >&2
  exit 1
fi
ref=$commit
# Match the same numeric date-tag format as next-version.sh.
date_tag='v[0-9][0-9][0-9][0-9].[0-9][0-9].[0-9][0-9].'
previous=$(git describe --tags --abbrev=0 --match "${date_tag}[0-9]*" \
  --exclude "${date_tag}*[!0-9]*" "$ref^" 2>/dev/null || true)
range=${previous:+$previous..}$ref

commits() {
  git log --reverse --no-merges --format='%H %s' "$range" | grep -E "$1" | cut -d' ' -f1 || true
}

# The subject minus its type, then the first paragraph of the body. Later paragraphs are for developers.
note() {
  git log -1 --format='%s' "$1" | sed -E 's/^[a-z]+(\([^)]*\))?!?: //' |
    awk -v sha="$(git rev-parse --short "$1")" '{ print "- " toupper(substr($0, 1, 1)) substr($0, 2) " (" sha ")" }'
  git log -1 --format='%b' "$1" | awk '
    tolower($0) ~ /^(co-authored-by|signed-off-by):/ { next }
    /^[[:space:]]*$/ { if (seen) exit; next }
    { seen = 1; print "  " $0 }'
}

section() {
  shas=$(commits "$2")
  [ -n "$shas" ] || return 0
  printf '## %s\n\n' "$1"
  for sha in $shas; do note "$sha"; done
  echo
}

section 'New' '^[0-9a-f]+ feat(\([^)]*\))?!?: '
section 'Fixes' '^[0-9a-f]+ fix(\([^)]*\))?!?: '
section 'Faster' '^[0-9a-f]+ perf(\([^)]*\))?!?: '

others=$(git log --reverse --no-merges --format='%H %s' "$range" |
  grep -vE '^[0-9a-f]+ (feat|fix|perf)(\([^)]*\))?!?: ' | cut -d' ' -f2- || true)
if [ -n "$others" ]; then
  printf '<details><summary>Other changes</summary>\n\n'
  echo "$others" | sed 's/^/- /'
  printf '\n</details>\n\n'
fi

if [ -n "$previous" ] && [ -n "${GITHUB_REPOSITORY:-}" ]; then
  echo "**Full Changelog**: https://github.com/$GITHUB_REPOSITORY/compare/$previous...$tag"
fi
