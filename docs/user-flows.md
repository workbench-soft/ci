# User flows

Each flow starts in a workflow of an app repo, or in a push to this one, and ends on GitHub.

## Set up the tools in a job

1. A workflow in the app repo checks out the code.
2. The job calls `workbench-soft/ci/actions/setup@main`.
3. The action directs mise shims to the job's temporary directory.
4. `jdx/mise-action` installs the tools `mise.toml` pins, or the ones `install_args` names.
5. `pnpm install --frozen-lockfile` runs, unless `pnpm-install` is `"false"`. On Windows it copies each package from `C:ci_pnpm-store`, and first moves a hardlinked `node_modules` to `_trash-*`. A `NODE_OPTIONS` preload makes each link pnpm creates a junction.
6. The job's own steps run with those tools.

```mermaid
flowchart LR
  checkout["actions/checkout"] --> setup["actions/setup@main"]
  setup --> shims["Mise shims in runner temp"] --> mise["mise install"]
  mise --> pnpm{"pnpm-install?"}
  pnpm -->|true| install["pnpm install --frozen-lockfile"]
  pnpm -->|false| steps["The job's own steps"]
  install --> steps
```

## Build an app for the iPhone simulator

1. A person or an agent starts the app's `ios.yml`, which calls `ios-simulator.yml`.
2. The `ios-check` job runs `ios-check.ts`. A missing item stops the run.
3. The macOS job makes the iOS project, installs the pods and builds for the simulator.
4. A simulator is erased and boots. If approved-root secrets are configured, their exact fingerprint allowlist is verified and the roots are installed into that simulator. The app then installs and launches, and `launch.png` is taken.
5. Maestro runs the flows under `e2e/maestro/`. If the simulator itself hung, it restarts and the flows run again, at most 3 tries.
6. The `ios-simulator` artifact uploads, also after a failure.

```mermaid
flowchart LR
  start["ios.yml by hand"] --> check["ios-check"] -->|pass| build["prebuild or cap sync, pods, xcodebuild"]
  build --> sim["Boot, install, launch"] --> flows["Maestro flows"] --> art["ios-simulator artifact"]
  check -->|missing item| stop["Run fails"]
```

## Merge a Dependabot PR

1. Dependabot opens or rebases a PR in the app repo.
2. The repo's `dependabot-auto-merge.yml` runs on `pull_request_target`. It starts each file in `workflows` on the PR branch, and Claude writes the notes at the top of the PR body.
3. Each check run that ends calls the shared workflow again through `workflow_run`. It waits while another listed check runs.
4. Red checks start Claude on the PC runner. Its fix commit goes to the branch, and the checks run again. After 2 tries the PR gets `needs-person`.
5. Green checks merge the PR with `gh pr merge --squash`, unless the update is major and `allow_major` is off, or a person pushed to it.
6. `gh workflow run` starts each file in `workflows` on `main`, and each push release workflow that waits on one of them.

```mermaid
flowchart TD
  open["Dependabot opens the PR"] --> guard{"Dependabot made the event?"}
  guard -->|no| wait["Waits for a person"]
  guard -->|yes| test["Checks on the PR branch, Claude notes"]
  test --> result{"Checks pass?"}
  result -->|no, under 2 tries| fix["Claude fix commit"] --> test
  result -->|no, 2 tries| wait
  result -->|yes| major{"Major update, allow_major off?"}
  major -->|yes| wait
  major -->|no| merge["gh pr merge --squash"]
  merge --> run["gh workflow run on main"]
```

## Release this repo

1. A PR merges into `main` with a change beyond Markdown.
2. `Lint` runs independently on the PC runner. `Release` starts from the main push.
3. `next-version.sh` reads today's tags and prints the next version, such as `2026.10.30.1`. Preview and extra-component tags do not affect the number. If Git cannot list tags, it reports the error and stops; check the repository and retry. A shallow checkout also stops; run `git fetch --unshallow --tags` and retry.
4. `release-notes.sh` groups the commits since the last numeric date tag by type. Preview tags never hide changes. An invalid commit reference or unreadable Git history stops the script with a clear error; check the checkout and retry. For a shallow checkout, run `git fetch --unshallow --tags` and retry.
5. `gh release create` makes the tag and the release with the notes.

```mermaid
flowchart LR
  push["Push to main"] --> lint["Lint"]
  lint -->|success| release["Release"]
  release --> version["next-version.sh"]
  version --> notes["release-notes.sh"]
  notes --> tag["gh release create"]
```
