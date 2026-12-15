#!/usr/bin/env bash
set -eu

# Keep Windows pnpm files private to the runner and make every package directory link a junction.
store="$(cygpath -w "$(dirname "$(dirname "$RUNNER_WORKSPACE")")")\\_pnpm-store"
preload="$(cygpath -m "$GITHUB_ACTION_PATH/pnpm-junctions.cjs")"
NODE_OPTIONS="--require \"$preload\" ${NODE_OPTIONS:-}"
delimiter="WBS_NODE_OPTIONS_$(date +%s)_$$"
while [[ "$NODE_OPTIONS" == *"$delimiter"* ]]; do
  delimiter="${delimiter}_"
done
{
  echo "pnpm_config_store_dir=$store"
  echo "pnpm_config_package_import_method=copy"
} >>"$GITHUB_ENV"
{
  echo "node_options<<$delimiter"
  printf '%s\n' "$NODE_OPTIONS"
  echo "$delimiter"
} >>"$GITHUB_OUTPUT"

