#!/usr/bin/env bash
set -eu

# Keep Windows pnpm files private to the runner and make every package directory link a junction.
store="$(cygpath -w "$(dirname "$(dirname "$RUNNER_WORKSPACE")")")\\_pnpm-store"
preload="$(cygpath -m "$GITHUB_ACTION_PATH/pnpm-junctions.cjs")"
NODE_OPTIONS="--require \"$preload\" \${NODE_OPTIONS:-}"
{
  echo "pnpm_config_store_dir=$store"
  echo "pnpm_config_package_import_method=copy"
  echo "NODE_OPTIONS=$NODE_OPTIONS"
} >> "$GITHUB_ENV"
