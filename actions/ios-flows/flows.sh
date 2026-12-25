#!/usr/bin/env bash
# flows.sh <flows> <output folder>: runs the Maestro flows, and again when the simulator itself hung.
# The simulator's Metal can hang while WebKit opens it for a WebGL page. The page then stays blank, or Maestro
# loses the simulator. Only a proven hang gets a new try, so a fault of the app still fails at once.
set -euo pipefail

# shellcheck source=actions/ios-boot/limit.sh
. "$(dirname "$0")/../ios-boot/limit.sh"
flows=$1
out=$2
tries="${FLOW_TRIES:-3}"
work=$(mktemp -d)
watcher=""
trap '[ -z "$watcher" ] || kill "$watcher" 2>/dev/null || true; rm -rf "$work"' EXIT

# True when the GPU process waits for a lock while it opens the graphics device.
stuck() {
  rm -f "$work/stack"
  limit 30 sample "$1" 1 -mayDie -file "$work/stack" >/dev/null 2>&1 || true
  grep -A 3 'MTLCreateSystemDefaultDevice' "$work/stack" 2>/dev/null | grep -q '_os_unfair_lock_lock_slow'
}

# A slow Mac can hold the lock for a moment, so 2 samples in a row have to show it.
watch_gpu() {
  while :; do
    for pid in $(pgrep -f 'com\.apple\.WebKit\.GPU' || true); do
      if stuck "$pid" && stuck "$pid"; then
        echo "$(date -u +%H:%M:%S) WebKit GPU process $pid hangs in MTLCreateSystemDefaultDevice" >>"$work/hang"
      fi
    done
    sleep "${WATCH_PAUSE_SECONDS:-20}"
  done
}

# Prints why the simulator counts as hung, or fails when the app is to blame.
hang_reason() {
  if [ -s "$work/hang" ]; then
    head -n 1 "$work/hang"
  elif ! limit "${SHOT_LIMIT_SECONDS:-30}" xcrun simctl io "$SIM_UDID" screenshot "$work/shot.png" >/dev/null 2>&1; then
    echo "the simulator gives no screenshot"
  elif grep -qE '^\[Failed\] .*\([0-9hms ]+\)[[:space:]]*$' "$work/log"; then
    # Maestro names the failed step and its reason, except when it lost the simulator.
    echo "Maestro gives no reason for a failed flow"
  else
    return 1
  fi
}

# Keeps the installed app and the approved roots. A boot raises the load, and the flows need a calm Mac.
restart_simulator() {
  limit 60 xcrun simctl shutdown "$SIM_UDID" || true
  killall -9 com.apple.CoreSimulator.CoreSimulatorService || true
  sleep "${RESTART_PAUSE_SECONDS:-5}"
  limit "${BOOT_LIMIT_SECONDS:-240}" xcrun simctl bootstatus "$SIM_UDID" -b >/dev/null || return 1
  for _ in $(seq 1 30); do
    if [ "$(sysctl -n vm.loadavg | awk '{ print int($2) }')" -lt 10 ]; then break; fi
    sleep 10
  done
}

for attempt in $(seq 1 "$tries"); do
  rm -f "$work/hang"
  mkdir -p "$out"
  watch_gpu &
  watcher=$!
  status=0
  maestro --device "$SIM_UDID" test "$flows" --format junit --output "$out/report.xml" \
    --test-output-dir "$out" --debug-output "$out/debug" 2>&1 | tee "$work/log" || status=$?
  kill "$watcher" 2>/dev/null || true
  wait "$watcher" 2>/dev/null || true
  watcher=""
  if [ "$status" = 0 ]; then exit 0; fi
  reason=$(hang_reason) || exit "$status"
  if [ "$attempt" = "$tries" ]; then break; fi
  echo "::warning::Try $attempt of $tries: the simulator hung ($reason). It restarts, then the flows run again."
  # The pictures of the failed try would mix with the new ones.
  mv "$out" "$out-try-$attempt"
  if ! restart_simulator; then
    echo "::error::The simulator did not boot again after it hung. The Mac needs a look."
    exit 1
  fi
done
echo "::error::The simulator hung in each of $tries tries ($reason). The Mac needs a look."
exit "$status"
