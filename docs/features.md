# Features

Shared GitHub Actions steps for the workbench-soft repos. A fix here reaches each repo on its next run.

## Setup step

- **What it gives** `actions/setup` installs tools from `mise.toml` and keeps
  the same npm installer selected for later caller steps. It runs
  `pnpm install --frozen-lockfile`. On Windows it copies packages instead of
  hardlinks, so deleting another checkout cannot fail a read with `EBUSY`.
- **Where** a repo adds `uses: workbench-soft/ci/actions/setup@main` after checkout.
- **Limits** `install_args` picks the tools, and `pnpm-install: "false"` skips the install in a repo without a lockfile.

Spec: [shared-workflows](../specs/shared-workflows.md).

## Affected step

- **What it gives** CI of a repo runs the checks and the release of a product only when its files, or a package it depends on, changed. A docs push builds and ships no release.
- **Where** a job adds `uses: workbench-soft/ci/actions/affected@main` and gates the others on its `run` output. Several products go in `.github/affected.json`.
- **Baseline** only a verified checked ancestor can skip checks. Callback runs must name exactly one source SHA; ordinary runs use their own head SHA.
- **Limits** a build that reads a file outside its packages and `paths` misses a rebuild until that file joins `paths` or `global`. A lockfile change runs everything.

Spec: [shared-workflows](../specs/shared-workflows.md).

### Source module size

- **What it gives** both affected Checks and the standalone guard reject new
  or growing source modules above 100 lines. Strict mode also rejects existing
  oversized modules. The guard counts newline bytes without allocating a
  decoded string or an array of lines for each blob.
- **Where** pass `strict: "true"` or forward the repository variable from the
  caller workflow. The composite action preserves an inherited true value.
- **Limits** strict mode requires clearing legacy source debt; no source cap
  exemption is introduced by the caller configuration.

Spec: [source-lines](../specs/source-lines.md).

## iOS check and simulator build

- **What it gives** a list of each Android only piece of an app with no iOS plan, and an iPhone simulator build with screenshots of its Maestro flows.
- **Where** the `ios-check` mise task of an app repo, `actions/ios-check`, and `ios-simulator.yml` called from the app's `ios.yml`.
- **Limits** the check reads fixed paths of the app folder. The simulator has no camera or real sensors, and the `ios-vm` runner takes one job at a time.
- **Upload** `upload: true` sends a signed build to App Store Connect once the flows pass. Diagnostic continuation cannot bypass this gate or upload purchase screenshots after a failed flow.
- **Purchase shots** `iap_review_shots` gives each listed in-app purchase its App Review screenshot from the flows.
- **Store shots** `app_store_shots` puts the listed flow screenshots on the App Store version being prepared, in its exact primary locale. A missing primary locale stops the upload without changing any screenshot set.
- **Hung simulator** the flows run again after a restart when the simulator itself hung, at most 3 tries. A fault of the app gets no new try.
- **Diagnostics** failed flows log the app's JavaScript and native network errors. Network output is limited to its own process, the last 15 minutes and 60 lines; the flow still fails.
- **Managed networks** optional approved-root secrets provision each freshly erased simulator and a temporary host-probe bundle. Certificate parsing, CA/self-signature/validity checks and an exact fingerprint allowlist fail closed. Both values unset keeps standard trust; partial configuration fails. See [approved roots](../specs/ios-trusted-roots.md).

Spec: [ios-apps](../specs/ios-apps.md).

## Google Play upload

- **What it gives** each nightly bundle reaches its Play track with What's New in 9 languages, so a production release shows notes.
- **Where** the bundle step of an app's release workflow, `uses: workbench-soft/ci/actions/play-upload@main`.
- **Limits** the shared text is one line per language. A repo with its own notes passes `notes_dir`; missing or blank `whatsnew-*` files stop the upload.
- **Dropped connection** the upload goes on from the last part Play holds. It stops after 8 failures in a row.

Spec: [play-upload](../specs/play-upload.md).

## Dependabot auto merge

- **What it gives** only Dependabot changes go through real read-only pre-merge checks; the trusted callback verifies successful jobs and signed dependency metadata on the exact current head. Ordinary PRs keep the main-first policy.
- **Fresh base** before merging, the callback checks that current main is an ancestor of the validated head. For an outdated, bot-only branch it requests a native Dependabot rebase once per head. A rebased head must pass fresh checks. GitHub's head guard and required protections still apply.
- **Limits** a major update remains blocked unless the repository sets `allow_major`. An unclassified or human-edited branch or a branch labeled `needs-person` cannot merge automatically. Red, missing or skipped jobs are not validation. No paid AI repair or privileged execution of PR code is enabled.
- **Checks** the callback listens to `Dependabot checks` (except this repo's Lint pilot); the `workflows` input lists main checks and release workflows to dispatch after the guarded merge. A listed file without `workflow_dispatch` stops the merge.
- **Follow-ups** pass the `CI_DISPATCH_TOKEN` secret to trigger downstream publication. Never give a dependency-validation job deployment secrets.

Spec: [shared-workflows](../specs/shared-workflows.md).

## Releases

- **What it gives** a tagged release such as `v2026.10.30.1` after a push to `main` changes more than Markdown and docs since the last tag. Its notes list the commits since the release before. Invalid commit references and unreadable commit history stop the release with a clear error. A failed tag lookup stops version selection instead of guessing a version. Both scripts reject shallow checkouts with instructions to fetch full history and tags. Preview and extra-component tags neither count toward the next daily version nor hide commits from stable release notes.
- **Where** the [Releases page](https://github.com/workbench-soft/ci/releases).
- **Limits** notes only, with no files to download. Two releases that pick the same version side by side: the later one fails, and the next push ships its commits.

Spec: [releases](../specs/releases.md).
