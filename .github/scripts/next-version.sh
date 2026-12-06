#!/bin/sh
# Prints the next release version: the date in Sydney, then the number of the release on that day.
#   no tag today            -> 2026.10.25.1
#   v2026.10.25.2 exists    -> 2026.10.25.3
set -eu

# Git Bash on the Windows runner has no zone data and would give the UTC date, so Windows asks itself.
if [ -e /usr/share/zoneinfo/Australia/Sydney ]; then
  day=$(TZ=Australia/Sydney date +%Y.%m.%d)
else
  day=$(powershell.exe -NoProfile -Command "[TimeZoneInfo]::ConvertTimeBySystemTimeZoneId([DateTime]::UtcNow, 'AUS Eastern Standard Time').ToString('yyyy.MM.dd')" | tr -d '\r')
fi
case $day in
  [0-9][0-9][0-9][0-9].[0-9][0-9].[0-9][0-9]) ;;
  *)
    echo "next-version.sh: no Sydney date, got '$day'" >&2
    exit 1
    ;;
esac
if ! tags=$(git tag --list "v$day.*"); then
  echo "next-version.sh: cannot read release tags; run from a valid Git repository and retry." >&2
  exit 1
fi
if ! shallow=$(git rev-parse --is-shallow-repository); then
  echo 'next-version.sh: cannot inspect Git history; check the checkout and retry.' >&2
  exit 1
fi
if [ "$shallow" = true ]; then
  echo 'next-version.sh: shallow checkout; run git fetch --unshallow --tags and retry.' >&2
  exit 1
fi
printf '%s\n' "$tags" | awk -F. -v day="$day" '
  NF == 4 && $4 ~ /^[0-9]+$/ { if ($4 + 0 > last) last = $4 + 0 }
  END { print day "." last + 1 }'
