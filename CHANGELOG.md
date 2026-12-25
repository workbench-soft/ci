# Changelog

## Unreleased

- **Hung simulator** `ios-simulator.yml` runs the flows through `actions/ios-flows`. When the simulator itself hung, it restarts and the flows run again, at most 3 tries. A fault of the app still fails at once. A SpotTheCam run lost both flows to such a hang.
- **Setup on Windows** the shell lookup step runs again. The runner gives its script no `.ps1` extension, so PowerShell refused it and each Windows job failed in setup.
- **Shell lookup on Windows** `actions/setup` puts the folders of bash and PowerShell ahead of the mise tool folders. A SpotTheCam run failed with "The process cannot access the file" on a mise link that another job was using.
- **Boot limit** `actions/ios-boot` gives a simulator boot 4 minutes, restarts the simulator service, tries once more, then fails with a clear error. A Tick-a-Lot run hung in the boot for 55 minutes and held the one Mac.
- **Mac freed sooner** `ios-simulator.yml` gives the simulator 2 minutes to shut down. A simulator that stopped answering held the one Mac past a cancel, and other apps waited for it.
- **First Play release** `actions/play-upload` leaves a draft release when the app is not published yet. Play refuses any other kind there.
- **Calm Mac first** `ios-simulator.yml` waits up to 5 minutes for the load to drop below 10 before the flows, and a failed flow lists the web pages that iOS ended.
- **Stuck simulator** `ios-simulator.yml` prints the busiest processes before the flows and after a failed one, with the call stack of the app. Two SpotTheCam runs ended with no screen and no log.
- **Dropped Play uploads** `actions/play-upload` sends a bundle in 8 MB parts and goes on from the last stored part after a dropped connection. Shuttrix and property-trends releases failed with `socket hang up`.
- **Files in iPhone flows** `ios-simulator.yml` takes `phone_files` and `phone_files_after`. A flow can work on real files in "On My iPhone", and the run compares what it left there.
- **conda-forge outage** `actions/setup` leaves out each named tool that is on disk at its exact pin. A Shuttrix release failed on `ffmpeg`, since `mise install ffmpeg` asks conda-forge for versions even then.
- **App Store 401** a runner clock a second fast no longer makes Apple refuse the token. It starts 1 minute back and ends 18 minutes ahead, inside Apple's 20 minute limit.
- **Old npm tools on Windows** `actions/setup` installs npm tools again on an elevated runner when mise had linked them with true symlinks. TypeScript on FENRIR failed with `Unable to resolve @typescript/typescript-win32-x64`.

- **iOS releases** archive and upload the signed device build independently of simulator and Maestro diagnostics. Review screenshots keep their flow validation. See [REL02](https://github.com/workbench-soft/workspace/blob/main/specs/release-check-independence.md).

- **Affected deploys** use the deploy workflow’s own successful runs to detect changes. Source-line diagnostics stay in Checks. See [REL01](https://github.com/workbench-soft/workspace/blob/main/specs/release-check-independence.md).

- **App Store Connect requests** share the authenticated HTTP and error
  boundary for version lookup and asset management without changing parsing,
  credential timing or upload behavior.

- **Setup test formatting** use the pinned Oxfmt quoting for the npm installer assertion; runtime behavior is unchanged.

- **Mise npm installer** persist the setup action's selected package manager
  for every caller step, so npm tools use the same installation layout.

- Preserve multi-line runner NODE_OPTIONS safely through GitHub's delimiter-based environment file format.

- **E2E verification** run actual release and source-line command scenarios through `mise run e2e` in main Lint, retaining unit and composite-action checks.

- Require verified signatures on marked Dependabot automation fixes before automatic merge.

- **Nested Windows pnpm installs** prepare the runner-local copy store and junction preload even when the root dependency install is disabled, so later package-specific mise tasks inherit the filesystem workaround.

- **Workflow baselines** share the successful-run query and checked-revision selection between affected checks and the source-line guard without changing either fallback policy.

- **Affected checks** separate product configuration and path matching from the decision engine, share ignore defaults with the CLI, and preserve existing decisions.

- **Source module size** isolate the ratchet audit policy from Git and CLI output, preserving its report and failure semantics.

- **App Store Connect** share ES256 token signing across version, profile and screenshot scripts without changing credential checks or request behavior.

- **iOS check** separate native compatibility detection from the CLI and reporting, preserving rule exports and finding order.

- **Source module size** reuse immutable Git blob line counts across HEAD and baseline comparisons, avoiding repeated reads when oversized modules exchange or share content.

- **Store screenshots** refuse to upload when the version lacks the exact app primary locale instead of falling back to another language.

- Run all affected checks and builds if Git cannot compare the baseline with HEAD.

- Bind Dependabot commit verification to the requested merge head.

- **Junctions on Windows** `actions/setup` loads `pnpm-junctions.cjs` through `NODE_OPTIONS`, so pnpm links package folders with junctions. Elevated runners on Windows build 26300 can't follow the true symlinks pnpm 11 made, which failed neuroigry Release 48767237215 with `UNKNOWN: unknown error, open`.

- **Hoisted retry on Windows** the second `pnpm install` of `actions/setup` uses `node-linker=hoisted`, since a fresh isolated `node_modules` failed on FENRIR too.

- **Fresh node_modules on Windows** when `pnpm install` fails, `actions/setup` moves `node_modules` aside and installs once more. On FENRIR, medpoisk Release 48763284952 failed with `UNKNOWN: unknown error, open` on links an elevated runner can't follow.

- **Store screenshots** `ios-simulator.yml` takes `app_store_shots`, and `actions/app-store-shots` puts those Maestro screenshots, at 1320x2868, on the iPhone 6.9 inch set of the version being prepared, since a full artifact storage keeps them in CI. `scripts/asc-api.ts` holds the API calls both screenshot scripts share.

- **iOS flows folder** `ios-simulator.yml` takes `flows`, the Maestro folder under `app_dir`, so a repo with two iOS apps runs each app's own flows.

- **Reviewed setup pins** affected and source-lines use the merged Windows process-policy fix without following a mutable nested setup reference.

- **Windows setup** run the local mise installer script with process-scoped RemoteSigned PowerShell policy. Keep the global install lock, failure propagation and enforced Group Policy intact.

- Test independent iOS build and purchase screenshot requests across all four Maestro outcomes.

- **Source module size** count newline bytes directly in Git blobs to avoid decoding and splitting source text.

- Test the documented explicit Apple/iOS module keys and Android Gradle billing and update detection.

- **Google Play upload** reject missing or blank custom release notes before the upload step; test the actual notes preparation script and all ten default locales.

- **Affected checks** use the verified event revision shared with the source-line guard; skip untraceable callbacks rather than trusting their wrapper SHA.

- **Source module size** test real shallow Git history rejection and the full-history first-parent fallback.

- **Source module size** ignore successful callback runs without a unique checked source SHA instead of trusting the wrapper head.

- **Source module size** reject new handwritten modules over 100 lines and growing legacy modules in repository-wide Checks; provide a standalone action and full debt audit.

- **Release numbering** shallow checkouts now stop with recovery instructions instead of guessing a version when earlier tags are missing.

- **Release notes** shallow checkouts now stop with instructions to fetch full history instead of silently omitting earlier commits.

- **Release notes** unreadable Git history now stops note generation with recovery advice instead of silently publishing empty notes.

- **Release notes** preview tags and tags with extra components no longer hide unreleased commits from the next stable release.

- **Release numbering** preview tags and tags with extra components no longer make the daily release number jump.

- **Release version** a failed Git tag lookup now stops version selection with a clear error and no version, rather than guessing the first release of the day.

- **Release notes** a missing argument or invalid commit reference now stops note generation with a clear error and no output.

- **Dependabot main-first** verified bot PRs now request an SHA-guarded merge immediately after a read-only readiness event without waiting for optional PR checks. Main CI/AutoHeal and protected release jobs run afterward; bot signatures and GitHub-required protections remain enforced.

- **Approved simulator roots** optional paired CA and SHA256 secrets restore independently approved roots after each simulator erase. Strict validation precedes every import. Host probes use a temporary bundle that retains built-in public roots; the Mac's system trust stays unchanged.

- Show bounded native network errors when an iOS flow fails, so TLS and connection failures appear beside the app logs.

- **Hosted build tools** fresh GitHub runners reuse the mise tool cache, saved after installation and separated by selected tools. Persistent runners keep their local installs and Windows install lock; every job still runs tool installation and frozen dependency checks.
- Require passing Maestro flows before App Store build or purchase-screenshot uploads, even when diagnostic continuation is requested.

- **Checks before merge** Lint runs on every PR; public Dependabot automation uses its completed checks, verified version metadata and an exact-head merge without a privileged PR trigger. Public jobs use hosted runners.

- **Plain iPhone for the flows** the simulator job picks a plain model such as "iPhone 17 Pro" on the newest runtime that has one, any other iPhone next, the foldable iPhone Duo last, and lists the iPhones it found. It took the foldable iPhone Duo of iOS 27, whose status pill covers the top right corner, so KeepPad's Settings gear took no tap.
- **More on a failed iOS flow** the log now gives each text and id on screen with its bounds, the app's own errors and faults, each failure screenshot as a base64 JPEG, and the exception of each crash report, since the artifact can't upload while the org storage is full.
- **Disk on the iOS runner** the simulator job first checks the free disk of the runner, and below 25 GB drops the Xcode caches, old archives and logs, and the checkouts of other apps, so a full `ios-vm` disk no longer kills a build mid way.
- **Secrets script** `dependabot-ai-secrets.ps1` covers `mp3-upscaler`, which now calls the Dependabot auto merge.
- **Play upload with notes** `actions/play-upload` sends a bundle to a Google Play track with What's New in `en-US`, `en-AU` and 8 more store languages, so a nightly production release no longer goes out with empty notes.
- **iOS version** `ios-upload` moves a build past the newest version Apple approved, so a nightly build of a live app uploads.

- **Kept simulator builds** the simulator job copies each built `.app` to `~/wbs-apps/` of the runner, so the `ios-vm` VM holds the last build of every app for a hands-on look.
- **Purchase shots from nested folders** the Maestro step copies screenshots from the folders under its output dir up to the top, and the log lists them, so `iap_review_shots` finds them.
- **JS log on a failed flow** a failed Maestro flow prints the app's JavaScript log of the last 15 minutes beside the texts on screen.
- **Found workspace on upload** the upload step takes the workspace and scheme the build step found, so an Expo caller without `workspace` and `scheme` no longer fails with exit 66.
- **JS stack at launch** a stopped app prints 30 lines after each error, so a React error shows its component stack.
- **Purchase review screenshots** `ios-simulator.yml` takes `iap_review_shots`, and `actions/iap-review-shots` gives each listed in-app purchase its App Review screenshot from the Maestro flows, through the App Store Connect API.

- **Launch log of Expo apps** a stopped app prints the errors of its own process, read from `CFBundleExecutable`, in place of a process named App, which only Capacitor apps have.
- **Root privacy manifest** the simulator job also fails when the app's own `PrivacyInfo.xcprivacy` has `NSPrivacyTracking` true with no tracking domains, the ITMS-91064 cause of the first five App Store builds.
- **Expo App Store upload** `actions/ios-upload` takes the `.xcworkspace` of a CocoaPods app, such as Expo, and writes the build number and version into an `Info.plist` that holds them as text.
- **Privacy manifest check** the simulator job fails when a `PrivacyInfo.xcprivacy` in the app lists tracking domains without `NSPrivacyTracking` true, which App Store Connect rejects as ITMS-91064, and prints each manifest it finds.
- **iOS on the work Mac** `ios-simulator.yml` runs on the `ios-vm` Tart VM runner, at no GitHub minutes, and `upload: true` signs and uploads the build to App Store Connect once the flows pass.
- **Secrets script** `dependabot-ai-secrets.ps1` quotes the Git Bash path for `bws run`, which failed on the space in `Program Files`.
- **Dependabot waits for green** the shared auto-merge runs the checks on the Dependabot branch and merges once they pass, so a bad update stays off `main`. Claude Code on the PC runner fixes a red branch, 2 tries at most, then the PR gets `needs-person`. Claude also writes at the top of each PR what gets better, what can break and where the repo uses the package. Callers add a `workflow_run` trigger and an Actions secret `CI_DISPATCH_TOKEN`.
- **Repos without Node** `actions/affected` runs its script through `mise x node`, so a repo that pins no Node, such as a Rust repo, gets the newest Node in place of the runner's older one or a mise error.
- **Public** the repo is public, so public repos of the org load `actions/affected` and `actions/setup` too. Lint and Release run on `ubuntu-latest`, since the PC runner group serves private repos only.
- **Affected after workflow_run** a deploy that starts when Checks end compares with the commit its last green run shipped, read from its `run-name`, in place of the newer `main` head GitHub records for such a run.
- **Product map** a change to `.github/affected.json` counts as a change to every product. It read as "belongs to no package or product" before, and a product with `.github/**` in its paths took it alone.
- **Affected step** `actions/affected` tells a workflow whether a product changed since its last green run or release, from the diff and the pnpm package graph, so an unchanged product skips its checks and its release. This repo cuts no release for a push that changes only Markdown and docs.
- **Release after Dependabot merges** the shared auto-merge takes a `dispatch_token` secret and starts the checks with it, so Release and Deploy web on `workflow_run` of Checks follow. Without it a warning names the gap.
- **iOS simulator for npm apps** an app with `package-lock.json` skips `pnpm install` and runs Capacitor through `npm exec`.
- **iOS check** `scripts/ios-check.ts` lists the Expo modules, packages, Gradle libraries, Capacitor platforms and Kotlin wrappers of an app with no iOS side, and fails on one missing from the app's `ios-check.json`. App repos run it through a mise task and `actions/ios-check`.
- **iOS simulator** the reusable `ios-simulator.yml` builds an Expo or Capacitor app for the iPhone simulator on macOS, launches it, runs its Maestro flows and uploads the `ios-simulator` artifact.
- **TypeScript** the repo pins Node and pnpm. Lint runs oxlint and `tsc`, and test runs Vitest.

- **Older runs stop on GitHub** a newer push to `main` cancels the Checks and the release build of the older commit through `concurrency`, with the local-ci page off too.

- **Dependabot releases** a failed lookup of the workflow list stops the run before the merge, so the PR stays open in place of merging without its paired release.
- **Lint token** the Lint workflow gets a read-only token.
- **Docs** the changelog names the runner store as `C:\ci\_pnpm-store`.

- **Lint before the push** a pre-push hook runs `mise run lint`, so a lint or format error stays on the PC instead of failing Lint on `main`.

- **Setup** on Windows `pnpm install` copies packages from a store of the runners, `C:\ci\_pnpm-store`, in place of hardlinks into the shared one, so a delete of another checkout no longer fails `expo export` with `EBUSY`. A hardlinked `node_modules` moves to `_trash-*` once.
- **Dependabot releases** a Dependabot merge also dispatches a release workflow that uses `release-gate.sh`, so repos on the new Release shape get a build beside their checks.
- **Docs** the README, the architecture diagram and the release spec describe the `workflow_run` start of Release.

- **CI** Release starts on `workflow_run` once Lint passes on `main`, one at a time. It no longer holds a PC runner while it waits, which starved Checks and timed releases out.

- **Release** `release.yml` and `wait-for-checks.sh` match the `repo-ci` templates, and shellcheck checks every release script.
- **Setup** the job's own mise shim folder reaches every step, the separate install step and the caller's steps too. Lint runs through the setup action and runs `mise run test`.
- **Dependabot releases** a token merge dispatches release builds paired with
  the selected checks, so both start without waiting for the checks to finish.

- **Parallel release builds** releases build beside checks after a push. Only publication waits for matching checks; open PRs hold no build.

- **Own Dependabot PRs** `merge-dependabot.yml` merges this repo's Dependabot PRs through the shared workflow, then runs Lint on main.
- **Docs** each heading of `docs/features.md` links its spec, and each feature that had no spec got one.
- **CI** portable jobs read their runner from the org variables `CI_RUNNER` and `CI_HEAVY_RUNNER`, so they build on Oracle or Blacksmith while the free minutes last, then on the PC. Jobs that need Windows or the PC keep their PC labels.

- **Dependabot auto-merge** a listed workflow without `workflow_dispatch` stops the run before the merge, so the PR stays open and the error names the file.
- **Releases** a newer release run waits in place of cancelling the running one, and a rerun reuses the tag a failed run pushed. A release started by hand runs on `main` only.
- **Release scripts** `next-version.sh` stops without a date, the notes skip a `Co-Authored-By` line in any case, and `mise run test` checks both scripts.

- **Markdown** markdownlint-cli2 lints the docs in `mise run lint`.

- **Architecture decisions** `docs/architecture.md` gets a Decisions section. Each big choice names its reason, its cost and the rivals it beat.

- **Lint and format** `mise run lint` checks the release scripts with shellcheck and shfmt, and every file with oxfmt, next to actionlint.

- **Releases** a release built on the PC carries the Sydney date again. Before 11:00 in Sydney it got the day before.
- **Releases** each push to `main` that passes Lint gets a GitHub release such as `v2026.10.30.1`. Its notes list the commits since the release before.
- **Dependabot auto-merge** a PR a person pushed to waits for a review. A second run for a merged PR stops, so the checks start once.
- **Lint** actionlint 1.7.12 with a pinned shellcheck, and docs-only pushes skip it.
- **Docs** `docs/features.md` and `docs/architecture.md` give a high level view with a diagram.

- **Dependabot auto-merge** merges a PR as soon as it opens and then runs the checks on main. Callers switch to `pull_request_target`, and `dependabot-metadata.yml` is gone.
- **CI** runs on pushes to main only. PR runs are off, and the workflow says how to turn them back on.
- Shared setup action and Dependabot workflows for the app repos.
