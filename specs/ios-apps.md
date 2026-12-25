# iOS pieces for the app repos

## One-pager

- **Problem** the phone apps ship on Android only, and each app repo would
  copy the same iOS check and macOS build by hand.
- **Check** `scripts/ios-check.ts` lists each Android only piece of an app
  that has no iOS plan, and fails until the app lists it in `ios-check.json`
  with a reason.
- **Build** `.github/workflows/ios-simulator.yml` builds an Expo or Capacitor
  app for the iPhone simulator, runs its Maestro flows and uploads the
  screenshots and logs as the `ios-simulator` artifact.
- **Use** an app repo runs the check through a mise task on the PC and the
  `actions/ios-check` action in CI, and calls the workflow by hand.
- **Cost** a macOS minute counts as 10, so the workflow runs on dispatch or on
  release, and the check runs on a cheap runner before the macOS job starts.
- **Plan** the org plan sits in `specs/ios-apps.md` of the `workspace` repo.

## What it does for the person

- **The owner** sees which parts of an app still block an iPhone build, and
  gets screenshots of each app on an iPhone simulator without a Mac.

## User flows

### An agent ports an app

1. The agent runs `mise run ios-check` in the app repo. Each item prints with
   `missing` or `allowed`.
2. The agent ports each missing item, or lists it in `ios-check.json` with the
   reason the app hides it on iOS.
3. The agent starts the app's `ios.yml` by hand. The check job runs first,
   then the macOS job builds, installs and runs the flows.
4. The agent downloads the `ios-simulator` artifact with `gh run download`
   and reads each screenshot.

## How it works: modules, files, data

### The check

`node scripts/ios-check.ts <app dir>` reads fixed paths only, so it skips
`node_modules`. `scripts/ios-check-native.ts` owns native module, package and
Gradle detection; the entry point retains platform detection, allow-file
validation and reporting. An item has an id and a detail line:

| Id               | Found when                                                                                   |
| ---------------- | -------------------------------------------------------------------------------------------- |
| `module:<name>`  | `modules/<name>/expo-module.config.json` lacks `apple` and `ios` in `platforms` and as a key |
| `package:<name>` | `package.json` depends on a package from the Android only list                               |
| `gradle:<coord>` | a Gradle file pulls an Android only library, such as Shizuku                                 |
| `capacitor:ios`  | a Capacitor app has `android/` and no `ios/`                                                 |
| `wrapper:<path>` | a Gradle app that is neither Expo nor Capacitor, with no Xcode project beside it             |

- **Allow file** `ios-check.json` in the app folder maps an id to its reason:
  `{ "allow": { "package:expo-intent-launcher": "calls sit behind Platform.OS" } }`.
  An empty reason fails the run.
- **Exit code** 1 when an item is missing from the allow file, 0 otherwise.
  A listed id that no longer shows prints as stale, without a failure.

### The simulator workflow

- **Check job** runs `actions/ios-check` on the org's `CI_RUNNER`, so a
  missing plan fails before a macOS minute is spent.
- **Build** `actions/setup`, then `expo prebuild --platform ios` or the web
  build with `cap sync ios`, `pod install` when a `Podfile` exists, and
  `xcodebuild` in Release for `iphonesimulator` with signing off.
- **Run** boots the newest iPhone simulator, installs the `.app`, launches it
  for a first screenshot, then runs `e2e/maestro/` with Maestro `cli-2.12.1`,
  the version the PC pins.
- **Kept build** the job copies the `.app` to `~/wbs-apps/<bundle id>.app`
  of the runner. On the `ios-vm` VM, `mac-ios-apps.sh` of `workspace`
  installs each kept app into one simulator the owner taps through.
- **Artifact** `ios-simulator` holds the screenshots, the Maestro output and
  the last 300 lines of the xcodebuild log.
- **Failed flows** print the app's JavaScript, app subsystem and native network
  errors. The network section includes only the app process, errors or faults,
  and the last 60 lines from 15 minutes; collecting it cannot hide the flow failure.
- **Secrets** one optional secret `build_env` holds `KEY=value` lines for the
  build, such as Firebase keys. Each value gets masked.

## Limits

- **Simulator** no camera, compass or real sensors. Those need Test Lab.
- **Minutes** each run costs macOS minutes, so callers SHOULD start it by hand
  or on release.
- **Check scope** the check reads the app folder only. A workspace package of
  a monorepo counts when the app's `package.json` names it.

## Changes

### 2026-11-13 shared iOS check and simulator workflow

- **Why** the iOS plan needs one portability check and one macOS build that
  each app repo reuses. `servohop` ports first.
- **Changes** `scripts/ios-check.ts` with Vitest tests, `actions/ios-check`,
  `.github/workflows/ios-simulator.yml`, Node and pnpm in `mise.toml` with
  typecheck, oxlint and Vitest in lint and test.
- **Steps** this spec, then the check with its tests, then the workflow and
  the docs.
- **Docs** README, CHANGELOG, `docs/features.md`, `docs/architecture.md`.

### 2026-11-14 npm apps in the simulator workflow

- **Why** `consdr` keeps npm and `package-lock.json`, and the workflow ran `pnpm install` and `pnpm exec cap`, which fail with no `pnpm-lock.yaml`.
- **Changes** `ios-simulator.yml` skips `pnpm install` when `app_dir` holds `package-lock.json`, and runs `cap` through `npm exec` there. The caller installs in `web_build`, such as `npm ci && npm run build`, with `install_args: node`.
- **Steps** this entry with the workflow and the docs, in one PR.
- **Docs** README, CHANGELOG.

### 2026-11-26 ios-vm runner and App Store upload

- **Why** the 4 Capacitor apps ship to the App Store, and a GitHub macOS minute counts as 10. The owner's work Mac now hosts the Tart VM runner `wbs-ios`, labels `self-hosted, macOS, ARM64, ios-vm`, with Xcode 27.1 and iOS 27.0 and 27.1 simulator runtimes.
- **Changes** `ios-simulator.yml` runs on `CI_IOS_RUNNER` or `[self-hosted, ios-vm]`, lists the runtimes, erases the simulator before each boot and shuts it down after. `upload: true` runs `actions/ios-upload` after the flows pass: `scripts/ios-profile.ts` finds or makes the App Store profile through the API, `scripts/ios-sign-project.ts` sets manual signing on the app target, then archive, export and `altool` with the API key.
- **Signing** manual on the app target, since automatic signing needs a development profile and the team has no registered device. A command line setting would also reach the Swift packages.
- **Steps** this entry with the workflow, the action, the scripts and the docs, pushed to `main`.
- **Docs** README, CHANGELOG, `docs/architecture.md`, `docs/features.md`.

### 2026-11-26 purchase review screenshots from the flows

- **Why** an in-app purchase stays `MISSING_METADATA` until it has an App Review screenshot of the app selling it. A web build sells nothing, and the org artifact storage is full, so a Maestro screenshot can't leave CI as an artifact.
- **Changes** `ios-simulator.yml` takes `iap_review_shots`, such as `keeppad_remove_ads=record-02-cancelled.png keeppad_pro=settings-02-pro.png`. After the flows, `actions/iap-review-shots` runs `scripts/iap-review-shots.ts`, which uploads each screenshot to its purchase through the API. A purchase that has a shot keeps it.
- **Docs** README, CHANGELOG, `docs/features.md`.

## 2026-12-05 Require successful flows for App Store uploads

The diagnostic flows_gate switch formerly allowed a failed Maestro suite to
continue into an App Store upload. Upload runs now always fail with their
flows, and both build and purchase-screenshot uploads require the Maestro
step to succeed. Diagnostic-only runs may still continue and collect logs.
Regression cases evaluate the actual workflow expressions for both gate
values and successful, failed, skipped and cancelled flow outcomes.

## 2026-12-08 Cover platform detection variants

Acceptance tests cover explicit `apple` and legacy `ios` module keys even when
only Android is listed in `platforms`, and billing/update coordinates in the
fixed Gradle build and version-catalog paths. Android-only modules remain
reported. This is test coverage of the existing contract, not a simulator run.

## 2026-12-08 Verify independent upload requests

For successful Maestro flows, exercise all four combinations of the build
upload flag and a nonempty purchase screenshot request. Each upload must
follow its own request, with no upload when neither is requested. Repeat
these combinations for failed, cancelled and skipped flows; neither upload
may run. Evaluate the actual workflow conditions without contacting App Store
Connect. This expands acceptance coverage without changing the workflow.

## 2026-12-09 Runner inputs for a public repo

- **Why** Workbench Games sits in the public repo `workbench-soft.github.io`.
  The PC runner group serves private repos only, so the `ios-check` job and
  the macOS job need GitHub runners there.
- **Change** `ios-simulator.yml` takes `runner` and `ios_runner`, JSON label
  lists. Each one wins over the `CI_RUNNER` and `CI_IOS_RUNNER` variables, and
  an empty input keeps today's choice. Callers that pass neither see no change.
- **Docs** the iOS section of `README.md`.

### 2026-12-11 store screenshots from the flows

- **Why** the org artifact storage is full, so the SongCatcher flow screenshots passed on the Mac and never left it. A new app needs them on its first version.
- **Change** `ios-simulator.yml` takes `app_store_shots`, such as `songcatcher-home.png songcatcher-songs.png`. `actions/app-store-shots` scales them with `sips` to 1320x2868 JPEG and `scripts/app-store-shots.ts` uploads them to the `APP_IPHONE_67` set of the primary language. A set with shots keeps them. `scripts/asc-api.ts` now holds the token, the call and the upload that `iap-review-shots.ts` had inline.
- **Docs** README, CHANGELOG, `docs/features.md`.

## 2026-12-14 Exact primary locale for store screenshots

The upload uses only the App Store version localization matching the app's
primary locale. Missing or invalid primary locale metadata, an empty list of
version localizations, or a list containing only other languages or regional
variants fails before requesting or creating any screenshot set. An existing
set in the matching locale still keeps its screenshots. Regression tests
exercise the script with a mocked App Store API, including a primary locale
that is not first in the list; they do not contact App Store Connect.

## 2026-12-15 Shared App Store Connect token signing

`scripts/asc-jwt.ts` constructs the same ES256 bearer token for version lookup,
provisioning profiles and screenshot uploads. Callers retain their own credential
validation, token creation timing and request handling. A regression test verifies
the JWT claims, 19-minute lifetime and raw P-256 signature using an ephemeral key;
it does not contact App Store Connect.

## 2026-12-16 Shared App Store Connect request boundary

- [x] CI-ASC-02: Extract the authenticated HTTP request and error handling
      shared by version lookup and asset management. Depends on: shared JWT signing.
      Paths: `scripts/asc-request.ts`, `scripts/ios-version.ts`,
      `scripts/asc-api.ts`, and focused tests.
      Acceptance: unchanged URL, method, headers, body, error text, response
      parsing, credential timing and upload behavior. Tests: mocked fetch only.
      State: done. Evidence: [PR #152](https://github.com/workbench-soft/ci/pull/152) merged as
      `2082302`. `scripts/asc-request.ts` serves `ios-version.ts` and
      `asc-api.ts`. On main at `86de68f` the
      [Lint run](https://github.com/workbench-soft/ci/actions/runs/51784330632)
      passed lint, types and the three mocked-fetch tests, and
      [v2026.12.25.11](https://github.com/workbench-soft/ci/releases/tag/v2026.12.25.11)
      holds the change. Baseline main
      `5e90bfc5991cc6e6207321650f2111ea109c298b`;
      both callers build the same Apple URL and bearer header and throw the same
      HTTP error. Keep parsing and JWT lifetimes in their existing callers.
      This internal refactor adds no public feature or store operation.

## 2026-12-26 Flows survive a hung simulator (WBS-37)

- **Why** the simulator's Metal can hang while WebKit opens it for a WebGL page.
  The page stays blank, or Maestro loses the simulator. SpotTheCam run
  [51829030526](https://github.com/workbench-soft/spotthecam/actions/runs/51829030526)
  failed both flows with no reason, and its `specs/ios-app.md` holds the stacks.
- **Decision** the flows get a new try only when a hang is proven, so a fault of
  the app still fails at once. The log prints the proof as a warning.
- **Proof** one of three: a WebKit GPU process stuck in
  `MTLCreateSystemDefaultDevice` in 2 samples in a row, no screenshot within
  30 seconds, or a failed flow for which Maestro gives no reason.
- **New try** the simulator service restarts, the same simulator boots with its
  apps and roots, the load drops, and all flows run again. At most 3 tries.
- **Limit** flows that change the files of `phone_files` start the new try with
  the changed files.
- [x] CI-IOS-HANG-01: `actions/ios-flows/flows.sh` runs the flows and does the
      above. Depends on: none. Paths: `actions/ios-flows/`, `actions/ios-boot/`,
      `ios-simulator.yml`. Acceptance: a hang gets a new try and a failed
      assertion does not. Tests: `.github/scripts/test-ios-flows.sh`.
      State: implemented. Evidence: 8 of 8 cases of the test pass on Windows.
- [ ] CI-IOS-HANG-02: an iOS run of an app passes through the script on the Mac.
      Depends on: CI-IOS-HANG-01. State: planned. Evidence: none.
