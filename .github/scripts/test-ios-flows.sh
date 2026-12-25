#!/bin/sh
# Runs actions/ios-flows/flows.sh against a pretend Maestro and simulator that work, fail or hang.
set -eu

root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/bin"

# Each mode fails until the simulator restarts, apart from `works`, `app-fault` and `always-hung`.
cat >"$work/bin/maestro" <<'EOS'
#!/bin/sh
echo run >>"$STATE/runs"
if [ "$MODE" = works ] || { [ -e "$STATE/restarted" ] && [ "$MODE" != always-hung ]; }; then
  echo '[Passed] Open Settings (9s)'
  exit 0
fi
case "$MODE" in
  gpu-hang | gpu-slow)
    # The watcher needs time for its samples.
    i=0
    while [ "$i" -lt 60 ] && [ "$(wc -l <"$STATE/samples")" -lt 2 ]; do i=$((i + 1)); sleep 1; done
    sleep 1
    echo '[Failed] Open Settings (1m 6s) (Element not found: Text matching regex: Settings)'
    ;;
  app-fault | no-picture) echo '[Failed] Open Settings (1m 17s) (Assertion is false: "Language" is visible)' ;;
  *) echo '[Failed] Open Settings (1m 22s)' ;;
esac
exit 1
EOS
cat >"$work/bin/xcrun" <<'EOS'
#!/bin/sh
case "$*" in
  *screenshot*) if [ "$MODE" = no-picture ]; then sleep 60; fi ;;
  *bootstatus*) if [ "$MODE" = no-boot ]; then exit 1; fi ;;
esac
EOS
cat >"$work/bin/killall" <<'EOS'
#!/bin/sh
touch "$STATE/restarted"
EOS
printf '#!/bin/sh\necho "{ 2.10 3.00 4.00 }"\n' >"$work/bin/sysctl"
cat >"$work/bin/pgrep" <<'EOS'
#!/bin/sh
case "$MODE" in gpu-*) echo 65597 ;; esac
EOS
cat >"$work/bin/sample" <<'EOS'
#!/bin/sh
echo sample >>"$STATE/samples"
if [ "$MODE" = gpu-slow ] && [ "$(wc -l <"$STATE/samples")" -gt 1 ]; then
  echo '748 mach_msg2_trap  (in libsystem_kernel.dylib)' >"$5"
else
  printf '%s\n' '748 MTLCreateSystemDefaultDevice  (in Metal)' '748 MTLDeviceArrayInitialize()  (in Metal)' \
    '748 _os_unfair_lock_lock_slow  (in libsystem_platform.dylib)' >"$5"
fi
EOS
chmod +x "$work/bin"/*

# check <mode> <exit code> <Maestro runs> <text in the output>
check() {
  rm -rf "$work/state" "$work/out"*
  mkdir "$work/state"
  : >"$work/state/samples"
  code=0
  PATH="$work/bin:$PATH" MODE=$1 STATE="$work/state" SIM_UDID=PLAIN SHOT_LIMIT_SECONDS=12 WATCH_PAUSE_SECONDS=1 \
    RESTART_PAUSE_SECONDS=0 bash "$root/actions/ios-flows/flows.sh" e2e/maestro "$work/out" >"$work/log" 2>&1 || code=$?
  runs=$(wc -l <"$work/state/runs" | tr -d ' ')
  if [ "$code" != "$2" ] || [ "$runs" != "$3" ] || ! grep -qF -- "$4" "$work/log"; then
    echo "FAILED $1: code $code, runs $runs"
    cat "$work/log"
    exit 1
  fi
  echo "ok $1"
}

check works 0 1 '[Passed] Open Settings'
check app-fault 1 1 'Assertion is false'
check gpu-slow 1 1 'Element not found'
check gpu-hang 0 2 'WebKit GPU process 65597 hangs in MTLCreateSystemDefaultDevice'
check no-picture 0 2 'the simulator gives no screenshot'
check lost 0 2 'Maestro gives no reason for a failed flow'
check always-hung 1 3 'hung in each of 3 tries'
check no-boot 1 1 'did not boot again'
