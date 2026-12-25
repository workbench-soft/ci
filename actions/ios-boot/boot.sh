#!/usr/bin/env bash
# Boots a clean iPhone simulator. A simulator service that stopped answering hangs each simctl command and held the
# one Mac until the job limit, so a try gets 4 minutes, then the service restarts and the boot gets a second try.
set -euo pipefail

seconds="${BOOT_LIMIT_SECONDS:-240}"
no_match=3

# macOS has no `timeout`. The command gets its own process group, so what it started ends with it.
limit() {
  perl -e '
    my $seconds = shift; my $pid = fork;
    if (!$pid) { setpgrp(0, 0); exec @ARGV; exit 127 }
    $SIG{ALRM} = sub { kill(-9, $pid); waitpid($pid, 0); exit 124 };
    alarm $seconds; waitpid($pid, 0); exit($? & 127 ? 1 : $? >> 8)' "$@"
}

# Picks the named iPhone, or else a plain model such as "iPhone 17" on the newest iOS runtime that has one.
# The foldable iPhone Duo of iOS 27 comes last: its status pill covers the top right corner, where apps
# put a button, so a flow can't tap it.
pick_iphone() {
  xcrun simctl list devices available -j | jq -r --arg name "${DEVICE:-}" '
    [.devices | to_entries[] | select(.key | test("SimRuntime\\.iOS-"))
      | (.key | capture("iOS-(?<a>[0-9]+)-(?<b>[0-9]+)") | [(.a | tonumber), (.b | tonumber)]) as $v
      | .value[] | select(.name | startswith("iPhone")) | select($name == "" or .name == $name)
      | {v: $v, rank: (if (.name | test("^iPhone [0-9]+( Pro)?$")) then 2 elif (.name | test("Duo|Fold")) then 0 else 1 end), udid, name}]
    | sort_by([.rank, .v]) | last // empty | "\(.udid) \(.name)"' | tr -d '\r'
}

try_boot() {
  xcrun simctl list devices available | grep -E '^-- iOS|iPhone' || true
  pick=$(pick_iphone)
  if [ -z "$pick" ]; then
    echo "::error::No iPhone simulator matches '${DEVICE:-}'"
    exit "$no_match"
  fi
  echo "Booting $pick"
  udid="${pick%% *}"
  # The ios-vm runner keeps its simulators between runs, so each run starts on a clean one.
  xcrun simctl shutdown all || true
  xcrun simctl erase "$udid"
  xcrun simctl boot "$udid"
  xcrun simctl bootstatus "$udid" -b
  echo "SIM_UDID=$udid" >>"$GITHUB_ENV"
}

if [ "${1:-}" = try ]; then
  try_boot
  exit
fi

for attempt in 1 2; do
  code=0
  limit "$seconds" bash "$0" try || code=$?
  if [ "$code" = 0 ]; then exit 0; fi
  if [ "$code" = "$no_match" ]; then exit 1; fi
  if [ "$code" = 124 ]; then reason="gave no answer for $seconds seconds"; else reason="failed with code $code"; fi
  if [ "$attempt" = 1 ]; then
    echo "::warning::The simulator boot $reason. The simulator service restarts, then the boot gets a second try."
    killall -9 com.apple.CoreSimulator.CoreSimulatorService || true
    sleep "${RESTART_PAUSE_SECONDS:-5}"
  fi
done
echo "::error::The simulator boot $reason, also after a restart of the simulator service. The Mac needs a look."
exit 1
