# ci

Shared GitHub Actions steps for the workbench-soft repos. A fix here reaches each repo on its next run.

## What is here

| Path                                          | What it does                                                                                                  |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `actions/setup`                               | Installs pinned tools and prepares safe Windows pnpm for nested installs; root dependency install is optional |
| `.github/workflows/dependabot-auto-merge.yml` | Verifies signed bot commits, requests immediate merge and dispatches main Checks; major updates can be gated  |
| `.github/workflows/merge-dependabot.yml`      | Calls that workflow for this repo's own Dependabot PRs, after a read-only readiness event                     |
| `scripts/ios-check.ts`                        | Lists each Android only piece of an app with no iOS plan, and fails on one missing from `ios-check.json`      |
| `actions/affected`                            | Says whether a product changed since its last green run or release, so CI skips the jobs of an unchanged one  |
| `actions/ios-check`                           | Runs `ios-check.ts` in a job of the app repo                                                                  |
| `actions/ios-boot`                            | Boots a clean iPhone simulator with a 4 minute limit and one retry                                            |
| `actions/ios-flows`                           | Runs the Maestro flows, and again after a restart when the simulator itself hung                              |
| `actions/ios-trusted-root`                    | Validates independently approved CA roots for a temporary curl bundle and the selected simulator              |
| `actions/play-upload`                         | Sends an Android bundle to a Google Play track with What's New in 9 languages                                 |
| `.github/workflows/ios-simulator.yml`         | Builds an Expo or Capacitor app for the iPhone simulator, runs its Maestro flows, uploads the screenshots     |

## Use it in a repo

The setup step in a job, after `actions/checkout`:

```yaml
- uses: workbench-soft/ci/actions/setup@main
  with:
    install_args: node pnpm # optional, defaults to every tool in mise.toml
```

The action keeps mise shims and the selected npm installer under `runner.temp`
for the whole job, including caller steps. On Windows it installs tools one
job at a time, since the PC runners share one mise folder. The generated PowerShell installer
script runs with process-scoped RemoteSigned policy; the user's and machine's
policies remain unchanged, and Group Policy restrictions still apply.
On Windows the action also prepares a runner-local copy store and directory
junction preload for every later pnpm install, including nested tasks when
`pnpm-install: false` skips a root install.

GitHub-hosted runners restore the mise tool cache and save it after installing
the configured tools inside the mise action. The cache key includes
the platform, tool configuration and selected `install_args`. Every run still
calls `mise install` and uses the frozen pnpm lockfile, so an empty cache remains
a supported build path. Self-hosted runners keep using their local installs
without downloading or uploading a GitHub cache.

Install `.github/workflows/dependabot-ready.yml` from this repository in each caller.
It uses a read-only `pull_request` event and executes no PR code. Then call
the shared merge workflow on its completed event:

```yaml
on:
  workflow_run:
    workflows: [Dependabot ready]
    types: [completed]
    branches: ["dependabot/**"]
permissions:
  contents: write
  pull-requests: write
  actions: write
jobs:
  merge:
    uses: workbench-soft/ci/.github/workflows/dependabot-auto-merge.yml@main
    with:
      workflows: checks.yml # dispatch on main after guarded merge
      allow_major: false # optional major-update security gate
    secrets:
      dispatch_token: ${{ secrets.CI_DISPATCH_TOKEN }}
```

- **Immediate merge** the privileged job verifies the signed Dependabot commit metadata and current SHA, then asks GitHub to merge without waiting for optional branch checks.
- **Safety** the privileged job reads a trusted script from `workbench-soft/ci` main; it never executes PR code. Major, unclassified or unsigned changes require review; GitHub-required protections still apply.
- **Checks** after the merge, the workflow dispatches the listed main checks and their paired release or deploy workflows. The `CI_DISPATCH_TOKEN` starts downstream `workflow_run` publication; with only `GITHUB_TOKEN`, publication may remain blocked.
- **Prerequisite** each listed check workflow must support `workflow_dispatch`. Missing triggers prevent merging rather than publishing an unverified build.

## Approved iOS roots

Managed iOS networks can opt into approved-root provisioning with paired
protected certificate and SHA256 secrets. The default trust remains unchanged
when unset. See [approved roots](specs/ios-trusted-roots.md) for the one-time
configuration, strict validation and probe integration.

## Source module size

Handwritten source modules, including tests and scripts, have a limit of 100
physical lines including comments and blank lines. The check fails a new
oversized module or growth of an existing oversized module. Existing debt
does not break an unrelated build; it can be reduced in small refactoring PRs.

The `affected` step runs this guard for every `since: checks` invocation,
including product-specific Checks.
Pinned older revisions and checks that do not use that step must adopt
`actions/source-lines` explicitly after a full-history checkout with
`actions: read` permission.

```yaml
- uses: workbench-soft/ci/actions/source-lines@main
```

The comparison uses the last successful main Checks run where available.
A `workflow_run` baseline must name exactly one checked source SHA; missing
or ambiguous names are skipped, never replaced by the wrapper head SHA.
When none can be read, it uses the event base, then the first parent.
Run `node /path/to/ci/scripts/source-lines.ts --all` from a full repository
checkout to list every oversized tracked source module. Generated and vendored
files and build caches are excluded by the shared source-path classifier.
Do not rename or move handwritten code to an excluded path to evade the check.

The full-tree audit is also available as machine-readable JSON with
`node /path/to/ci/scripts/source-lines.ts --all --json`. It reports every
violation, the total number of modules and the excess line count, and exits
nonzero until the repository is clean. Git blobs are read in bounded batches.

Once a repository passes that audit, set its `SOURCE_LINES_STRICT` Actions
variable to `true` and forward it from the caller workflow using
`strict: ${{ vars.SOURCE_LINES_STRICT }}` or the step environment
`SOURCE_LINES_STRICT: ${{ vars.SOURCE_LINES_STRICT }}`. Both composite
actions accept `strict: "true"` directly and preserve an inherited true
environment value. The Actions variable context is evaluated by the caller,
not inside composite metadata. Strict mode checks every tracked source module
on each Checks run, even unchanged files. Do not enable the organization-wide
variable until every source repository has cleared its debt and forwards it.

## Run only what changed

`actions/affected` says whether a product of the repo changed since a base. A job of an unchanged product then skips. The plan sits in `specs/affected-ci.md` of the `workspace` repo.

To keep the action source fixed, pin a reviewed full commit containing the
[nested setup pin](specs/affected-pins.md). The affected action keeps its setup
revision explicit, so a later setup merge cannot silently change that chain.

```yaml
- uses: workbench-soft/ci/actions/affected@<reviewed-full-commit-sha>
  id: affected
  with:
    since: checks # or deploy or release
    product: desktop # optional, a product of .github/affected.json
```

- **Base** `checks` compares with the newest green run of the same workflow on `main` under `HEAD`. `release` compares with the last tag that matches `tag`, default the product's `tag` or `v*`.
- **Outputs** `run` is `true` when the product changed. `filter` holds the pnpm arguments for the changed packages and their dependents, such as `pnpm ${{ steps.affected.outputs.filter }} test`. `all` is `true` when everything counts as changed, and `filter` is then `-r`.
- **Everything** a run by hand, no base, a change to `pnpm-lock.yaml`, `pnpm-workspace.yaml`, the root `package.json`, `mise.toml`, `.github/actions/**`, `.github/affected.json` or the running workflow, and a file no package or product owns.
- **Skipped** a file under `ignore`, by default `**/*.md` and `docs/**`.
- **Job** the checkout needs `fetch-depth: 0`, and the job needs `actions: read` for `since: checks` and `since: deploy`.
- **Deploy** use `since: deploy` on source-driven deploys. It compares with the deploy workflow’s own successful runs. The source-line guard stays in Checks.
- **workflow_run** such a run keeps the newest commit of `main` as its own commit. A workflow on `workflow_run` with `since: checks` MUST name the commit it checks out in `run-name`, such as `run-name: Deploy web ${{ github.event.workflow_run.head_sha || github.sha }}`, and the step reads it from there. Missing or ambiguous source SHAs are skipped. Push, dispatch and schedule runs use their own head SHA. If no checked ancestor remains, all checks run.

A repo with several products lists them in `.github/affected.json`. `packages` are pnpm names, `paths` are globs for files outside pnpm, and `global` and `ignore` replace the defaults:

```json
{
  "products": {
    "desktop": { "packages": ["media-organizer"], "paths": ["crates/**"], "tag": "desktop-v*" }
  }
}
```

## iOS check and simulator build

The plan for the iPhone apps sits in `specs/ios-apps.md` of the `workspace` repo, and the details of these pieces in [specs/ios-apps.md](specs/ios-apps.md).

The app repo's `mise.toml` runs the check on the PC, from the `ci` clone in the workspace:

```toml
[tasks.ios-check]
description = "List the Android only pieces with no iOS plan"
run = "node {{env.WBS_ROOT}}/ci/scripts/ios-check.ts ."
```

Each item prints as `missing` or `allowed`. An item the app hides on iOS on purpose goes in `ios-check.json` beside `package.json`, with its reason:

```json
{ "allow": { "package:expo-intent-launcher": "every call sits behind Platform.OS === 'android'" } }
```

The app repo's `.github/workflows/ios.yml` calls the build. It runs by hand, on the `ios-vm` runner:

```yaml
name: iOS simulator
on:
  workflow_dispatch:
permissions:
  contents: read
jobs:
  ios:
    uses: workbench-soft/ci/.github/workflows/ios-simulator.yml@main
    with:
      kind: expo # or capacitor, or native for a Swift project under ios/
      app_dir: . # optional, such as apps/mobile
      # scheme, workspace, web_build, install_args, xcode and device are optional too
    secrets:
      build_env: |
        EXPO_PUBLIC_FIREBASE_API_KEY=${{ secrets.FIREBASE_API_KEY }}
```

- **Check first** the `ios-check` job runs on the org's `CI_RUNNER` and stops the run before the macOS job when an item is missing.
- **npm apps** an app with `package-lock.json` skips `pnpm install` and runs `cap` through `npm exec`. It passes `install_args: node` and installs in `web_build`, such as `npm ci && npm run build`.
- **Build** `expo prebuild --platform ios`, or the web build with `cap sync ios`, or for `native` the Xcode project in git as it is, then `pod install` and `xcodebuild` in Release for `iphonesimulator` with signing off.
- **Boot limit** a boot that takes over 4 minutes gets a restart of the simulator service and a second try, then the job fails.
- **Hung simulator** the flows get up to 3 tries when the simulator itself hung. Each new try starts after a restart and a warning with the proof: WebKit's GPU process stuck in Metal, no screenshot, or a failed flow with no reason from Maestro. A failed check of the app gets no new try.
- **Run** an iPhone simulator of the newest iOS boots, a plain model such as "iPhone 17 Pro" first and the foldable iPhone Duo last, the app launches for `launch.png`, and Maestro `cli-2.12.1` runs each flow under `e2e/maestro/`, or under the folder in `flows` for a repo with a second app.
- **Phone files** `phone_files` names a folder whose files go into "On My iPhone" before the flows. `phone_files_after` names the files that have to be there after them, with the same bytes. Hidden files and empty folders don't count.
- **Other repo** `repository`, `ref` and the `checkout_token` secret build an app repo other than the caller. A public repo, such as `workbench-soft.github.io`, builds a private app that way on `macos-latest` at no minutes, and only the log is public.
- **Runner** the job runs on `[self-hosted, ios-vm]`, a Tart VM with Xcode on the owner's work Mac, at no GitHub minutes. The `ios_runner` input or a repo variable `CI_IOS_RUNNER` set to `["macos-latest"]` moves it to GitHub, where a minute counts as 10 on a private repo. A public repo, such as `workbench-soft.github.io`, passes `runner: '["ubuntu-latest"]'` and `ios_runner: '["macos-latest"]'`, since the PC runner group serves private repos only.
- **Disk** the job first reads the runner's free disk. Below 25 GB it lists the biggest folders, then drops Xcode DerivedData, the simulator and pod caches, archives and runner logs over 3 days old, and the checkouts of other apps.
- **Upload** with `upload: true` and the five secrets `ASC_API_KEY_P8`, `ASC_API_KEY_ID`, `ASC_API_ISSUER_ID`, `APPLE_DIST_CERT_P12_BASE64` and `APPLE_DIST_CERT_PASSWORD`, the job archives a signed App Store build once the flows pass and uploads it with `altool`. `actions/ios-upload` finds or makes the profile `<bundle id> App Store CI` on the team's distribution certificate, sets manual signing on the app target alone, and takes the date and time as the build number. `marketing_version` sets the version string, or the project keeps its own. Once Apple approved that version, `scripts/ios-version.ts` moves the build to the next one: `1.1` becomes `1.1.1`, `2026.11.26` becomes `2026.11.27`, and a rejected or waiting version keeps its string. It needs `workspace` set to the `.xcodeproj`.
- **Flow failures** `flows_gate: false` applies to diagnostic-only runs. App Store uploads always require successful Maestro flows, and failed flows cannot upload purchase screenshots. A requested build or screenshot publication without a flows folder fails on the preflight runner before the simulator starts; launch-only diagnostics still allow a missing folder. Logs and failure images remain available. The failure log includes the app's native network errors, so a TLS or connection failure can be distinguished from a missing control.
- **Purchase shots** `iap_review_shots` takes space separated `product=screenshot` pairs. After the flows, `actions/iap-review-shots` uploads each Maestro screenshot as the App Review screenshot of its in-app purchase, with the three `ASC_API_*` secrets. A purchase that has one keeps it.
- **Store shots** `app_store_shots` takes space separated Maestro screenshot names in store order. After the flows, `actions/app-store-shots` scales each to 1320x2868 JPEG and puts them on the iPhone 6.9 inch set of the primary language of the version being prepared, with the three `ASC_API_*` secrets. Apple shows that set for each language with none of its own. A set that has shots keeps them. If the version lacks the exact primary locale, the upload fails before touching any screenshot set; it never substitutes another language.
- **Artifact** `ios-simulator` holds the screenshots, the Maestro report and debug output, crash reports and the last 300 lines of the xcodebuild log. `gh run download <run> -n ios-simulator` fetches it.
- **Another workflow** `uses: workbench-soft/ci/actions/ios-check@main` with `app_dir` runs the check alone, after `actions/setup` puts Node 24 on PATH.

## Send a bundle to Google Play

`actions/play-upload` sends a bundle to a Play track with What's New in each store language. The nightly bundle step of an app repo:

```yaml
- uses: workbench-soft/ci/actions/play-upload@main
  with:
    service_account_json: ${{ secrets.PLAY_SERVICE_ACCOUNT_JSON }}
    package: com.workbenchsoft.keeppad
    release_files: dist/keeppad.aab
    release_name: ${{ steps.version.outputs.tag }}
    track: ${{ vars.PLAY_TRACK }}
```

- **Notes** the action sends the text for `en-US`, `en-AU`, `ru-RU`, `de-DE`, `fr-FR`, `es-ES`, `zh-CN`, `ja-JP`, `ko-KR` and `no-NO` from `actions/play-upload/notes.json`. A language missing from the listing still passes Play's check.
- **Dropped connection** the bundle goes up in 8 MB parts, and a drop resumes at the last part Play holds. The log shows each part. A drop on the final commit fails the step, since its result is unknown.
- **Own notes** `notes_dir` points at a folder of the repo's own `whatsnew-*` files.
  Custom notes must contain nonblank `whatsnew-*` files; an empty override fails before upload.
- **Extras** `mapping_file` sends the R8 mapping. `changes_not_sent_for_review: "true"` uploads without a review request, for an app Play won't send on its own.
- **Release** the upload goes out with `status: completed`, so a `production` track release starts at once.

## Main-first checks and protected publication

Every agent MUST request merge as soon as a PR is ready, without waiting for
optional PR-branch CI. The exact current head SHA and GitHub-required checks,
reviews and security protections still apply. Main Checks and AutoHeal perform
validation after merging, and agents repair failures before claiming delivery.

Public PR workflows remain read-only on hosted runners; self-hosted private
checks admit only trusted same-repository code. Release and deploy publication
MUST wait for successful checks of the merged revision.

Dependabot readiness is checked on a non-privileged `pull_request` event.
The privileged `workflow_run` validates the bot's signed commits, excludes
unclassified changes, and requests an SHA-guarded merge without running PR
code or waiting for branch CI. Main checks start after merge.

## Test a change

`mise run lint` runs actionlint on the workflows and oxlint and `tsc` on the scripts. `mise run e2e` exercises the actual release and source-line commands against disposable Git repositories. `mise run test` includes those scenarios and the Vitest unit tests. CI runs the same lint and both test stages on main code pushes and when optional branch checks are enabled.

Lint runs through `actions/setup`, so a broken setup action fails here first. A repo that calls `jdx/mise-action` directly should write `MISE_SHIMS_DIR=$RUNNER_TEMP/mise-shims` to `$GITHUB_ENV` before it, as the setup action does.

A change reaches every repo on merge. Before the merge, point one repo at the branch (`@my-branch`) and run its checks.

## Releases

A push to `main` that passes Lint gets a release, such as `v2026.10.30.1`.
Release starts from main pushes and permitted manual runs. Lint reports independently.
If Git cannot list the release tags, version selection stops with an error
rather than guessing the first version of the day. Preview tags and tags with
extra components do not count as daily releases. Its notes list the commits
since the previous numeric date tag; preview and extra-component tags do not
hide unreleased changes. If a commit reference is invalid or Git cannot read
its history, the notes script stops with an error rather than publishing empty notes.
Both version selection and release notes reject shallow checkouts and explain
how to fetch full history and tags before retrying.
The repos keep calling
`@main`, so a release changes no repo by itself. To hold back changes from here,
a repo can pin a tag in place of `@main`.

## Access

This repo is public, so public repos of the org load its actions too. GitHub shares actions of a private repo with private repos only. Its own jobs run on GitHub runners, since the PC runner group serves private repos only, and its repo variable `CI_RUNNER` is `["ubuntu-latest"]` for the Dependabot merge it calls.
