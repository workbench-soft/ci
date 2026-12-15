#!/usr/bin/env bash
set -eu

# Keep Windows pnpm files private to the runner. A hoisted install needs no Node preload.
store="$(cygpath -w "$(dirname "$(dirname "$RUNNER_WORKSPACE")")")\\_pnpm-store"
{
  echo "pnpm_config_store_dir=$store"
  echo "pnpm_config_package_import_method=copy"
} >>"$GITHUB_ENV"

# GitHub blocks NODE_OPTIONS in GITHUB_ENV. Hoisted mode avoids directory links on Windows.
if [[ "${pnpm_config_node_linker:-}" != "hoisted" ]]; then
  preload="$(cygpath -m "$GITHUB_ACTION_PATH/pnpm-junctions.cjs")"
  NODE_OPTIONS="--require \"$preload\" ${NODE_OPTIONS:-}"
  delimiter="WBS_NODE_OPTIONS_$(date +%s)_$$"
  while [[ "$NODE_OPTIONS" == *"$delimiter"* ]]; do
    delimiter="${delimiter}_"
  done
  {
    echo "NODE_OPTIONS<<$delimiter"
    printf '%s\n' "$NODE_OPTIONS"
    echo "$delimiter"
  } >>"$GITHUB_ENV"
fi
