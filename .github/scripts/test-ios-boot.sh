#!/bin/sh
# Runs actions/ios-boot/boot.sh against a pretend xcrun that answers, hangs or fails.
set -eu

root=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir "$work/bin"

cat >"$work/bin/xcrun" <<'EOF'
#!/bin/sh
echo "$*" >>"$CALLS"
case "$*" in
  *"available -j") echo '{"devices":{"com.apple.CoreSimulator.SimRuntime.iOS-27-1":[{"udid":"DUO","name":"iPhone Duo"},{"udid":"PLAIN","name":"iPhone 17"}]}}' ;;
  "simctl boot "*)
    if [ "$MODE" = hang ] || { [ "$MODE" = hang-once ] && [ ! -e "$RESTARTED" ]; }; then sleep 60; fi
    if [ "$MODE" = fail ]; then exit 5; fi
    ;;
esac
EOF
cat >"$work/bin/killall" <<'EOF'
#!/bin/sh
touch "$RESTARTED"
EOF
chmod +x "$work/bin/xcrun" "$work/bin/killall"

# check <mode> <device> <exit code> <restarted: yes or no> <text in the output>
check() {
  rm -f "$work/restarted" "$work/env" "$work/calls"
  touch "$work/env"
  code=0
  PATH="$work/bin:$PATH" MODE=$1 DEVICE=$2 CALLS="$work/calls" RESTARTED="$work/restarted" GITHUB_ENV="$work/env" \
    BOOT_LIMIT_SECONDS=12 RESTART_PAUSE_SECONDS=0 bash "$root/actions/ios-boot/boot.sh" >"$work/out" 2>&1 || code=$?
  restarted=no
  if [ -e "$work/restarted" ]; then restarted=yes; fi
  if [ "$code" != "$3" ] || [ "$restarted" != "$4" ] || ! grep -qF -- "$5" "$work/out"; then
    echo "FAILED $1: code $code, restarted $restarted"
    cat "$work/out"
    exit 1
  fi
  if [ "$3" = 0 ] && ! grep -qx 'SIM_UDID=PLAIN' "$work/env"; then
    echo "FAILED $1: SIM_UDID is missing"
    exit 1
  fi
  echo "ok $1"
}

check answer '' 0 no 'Booting PLAIN iPhone 17'
check hang-once '' 0 yes 'gave no answer for 12 seconds'
check hang '' 1 yes 'also after a restart'
check fail '' 1 yes 'failed with code 5'
check answer 'iPhone 99' 1 no "No iPhone simulator matches 'iPhone 99'"
