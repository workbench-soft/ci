# Shared CI for the workbench-soft repos

## One-pager

- **Problem** setup installs npm tools with one mise installer, but caller steps may resolve them with another.
- **Fix** persist the selected npm package manager across the whole job.
- **How** write `MISE_NPM_PACKAGE_MANAGER=npm` to `GITHUB_ENV` before mise setup.
- **Risk** a caller that needs another installer must use an explicit, consistent action contract.
- **Next** roll out real Dependabot-only checks and safe automated recovery; preserve main-first checks for ordinary PRs. See DB01–DB05 below.

## 2026-10-29 First version

The app repos copied the same CI steps by hand, and the copies drifted. This repo holds the shared parts. Each app repo keeps its own repo and calls them.

- **Setup action** `actions/setup` installs the mise tools and the pnpm dependencies.
- **Dependabot metadata** `dependabot-metadata.yml` stores the update type of a Dependabot PR.
- **Dependabot auto-merge** `dependabot-auto-merge.yml` merges a Dependabot PR once its checks pass, and leaves a major update for a person.
- **Version** app repos call `@main`, so a merge here reaches each repo on its next run.
- **Access** this repo is public since 2026-11-18, so the public repos of the org can load `actions/affected` too. A private repo shares actions with private repos only: a public repo failed with "Unable to resolve action workbench-soft/ci, not found".
- **Left per repo** the app checks and the release jobs. Their steps differ by stack.

## 2026-10-30 Merge Dependabot PRs on open

PR checks are off in the app repos, so the merge can't wait for them. The first version waited on `workflow_run` and read the update type from an artifact.

- **Trigger** a repo calls `dependabot-auto-merge.yml` from `pull_request_target`, which runs from main and gets a write token. The job checks out no PR code.
- **Metadata** the job runs `dependabot/fetch-metadata` itself. `dependabot-metadata.yml` is gone.
- **Major updates** wait for a person, unless the repo sets `allow_major: true`.
- **Checks after the merge** a merge made with the workflow token starts no push run. The job runs each file in the `workflows` input on main, and each one needs `workflow_dispatch`.
- **Who merges** the job merges only when Dependabot opened the PR and Dependabot made the event. A commit a person pushes to the branch waits for that person.
- **Run twice** a run that finds the PR already merged or closed stops, so the checks start once.

## 2026-11-01 A bad `workflows` list stops the merge

`gh workflow run` fails for a file without `workflow_dispatch`, and the step ran it after the merge. The merged commit then got no check and no release, and the loop stopped at the first file.

- **Check first** the job reads each listed file on the base branch with `gh workflow view --yaml` and looks for a `workflow_dispatch:` line. A miss fails the run before the merge with an error that names the file, so the PR stays open.

## 2026-11-03 This repo merges its own Dependabot PRs

The app repos called the workflow, and this repo didn't. Its Dependabot PRs, such as ci#7, stayed open.

- **Caller** `merge-dependabot.yml` calls `dependabot-auto-merge.yml` from `pull_request_target`, with `workflows: lint.yml`.
- **Lint on dispatch** `lint.yml` gets `workflow_dispatch`, so the check before the merge passes.

## 2026-11-06 Keep mise shims in each job

On self-hosted runners, a running process can keep a machine-wide mise shim open while a workflow tries to update it. This makes `mise-action` fail during setup before the job starts its checks or deploy.

- **Setup** set `MISE_SHIMS_DIR` to `runner.temp/mise-shims` for `jdx/mise-action`; keep installed tools in the shared mise data directory.
- **Trade-off** each job recreates a small shim directory, while installed tool versions remain cached on the runner.

## 2026-11-09 Week review: shims reach every step

The 2026-11-06 fix set `MISE_SHIMS_DIR` on the `jdx/mise-action` step only. A step's `env` doesn't reach later steps, so the separate `mise install` step and the caller's own steps still wrote the shared shim folder.

- **Env for the job** the first step of `actions/setup` writes `MISE_SHIMS_DIR` to `$GITHUB_ENV`, so mise-action, the install steps and the caller's steps all use the job's own shim folder.
- **Plain PowerShell** the Windows install step runs with `shell: powershell`, in place of a script written from Git Bash.
- **Lint dogfoods the action** `lint.yml` calls `./actions/setup`, so a broken setup action fails this repo's Lint first. It also runs `mise run test`, and pins `actions/checkout` to a commit.

## 2026-11-10 Dependabot merges dispatch the new release shape

The app repos moved Release to `release-gate.sh`, which ties the build to Checks of the same commit. `dependabot-auto-merge.yml` looked only for `wait-for-checks.sh`, so a Dependabot merge in such a repo started Checks with no Release build beside them.

- **Paired release** the job dispatches a push release workflow that calls `wait-for-checks.sh` or `release-gate.sh`, when its `CHECKS_WORKFLOW` is one of the listed checks.

## 2026-11-10 Copy packages on the PC runners

`expo export` in memories and tickalot failed with `EBUSY: resource busy or locked, open '...node_modules\...'` on NIFELHEIM-1 to 8. Each `node_modules` file was a hardlink into the one pnpm store at `%LOCALAPPDATA%\pnpm\store`, so each file had up to 160 links: 8 runners, their `_trash-*` folders and the dev clones. A delete of any one link makes a read through another link fail for a moment. A test read 20 files in a loop while `rd /s /q` removed their other links, and 3210 of 210,000 reads failed with `EBUSY`. Since the disk fell under 60 GB on 2026-11-09, each job start deletes the other checkouts of its runner, so these deletes run all day.

- **Copy on Windows** `actions/setup` runs `pnpm install` with `package-import-method=copy` on Windows. A checkout then owns its files, and a delete elsewhere can't lock them. macOS and Linux keep the default.
- **Store of the runners** copy alone failed in memories run 42686695102: `ERR_PNPM_EBUSY ... copyfile` from the shared store, whose files the old checkouts still link. The runners use `C:ci_pnpm-store`, beside the work folders. Its files get no other link, since every job copies. The action writes `pnpm_config_store_dir` and `pnpm_config_package_import_method` to `$GITHUB_ENV`, since pnpm in later steps refuses a store other than the install's.
- **Fresh install on failure** on 2026-12-11 medpoisk Release failed on FENRIR and FENRIR-2 with `UNKNOWN: unknown error, open '...node_modules\...\package.json'`. Windows build 26300 refuses an elevated process that follows a link a plain process made, and the runners there now run elevated. A fresh `node_modules` failed the same way, so the links pnpm makes there fail too. A failed `pnpm install` moves `node_modules` to a `_trash-*` folder and installs once more with `node-linker=hoisted`, which puts each package in a real folder, and writes that setting to `$GITHUB_ENV` for the later steps.
- **Junctions on Windows** the hoisted retry still failed on 2026-12-11, in neuroigry Release 48767237215 on FENRIR-2 and memories Release 48784030180 on FENRIR, on links pnpm keeps for workspace packages: `apps\app\node_modules\expo\package.json`. The cause sits in `symlink-dir` of pnpm 11: on Windows it makes a true relative symlink and falls back to a junction only on `EPERM`. An elevated runner may make true symlinks, so pnpm makes them, and build 26300 won't let the elevated runner follow them. Before the runners ran elevated, creation failed and pnpm made junctions. `actions/setup` now loads `pnpm-junctions.cjs` through `NODE_OPTIONS`, which turns each directory link a Node process makes into a junction, and returns the preload as a step output. Caller steps set `NODE_OPTIONS` through their workflow `env` block, since GitHub Actions rejects that reserved variable in `$GITHUB_ENV`. A scratch install of neuroigry with it made junctions only, worker threads included. The retry stays for a `node_modules` an older run left with true symlinks.
- **Old checkouts** a `node_modules` without the `.ci-store` marker still holds hardlinks. The action moves it to `_trash-<time>-node_modules-<repo>` beside the checkouts, where the job start hook of local-ci deletes it, and installs anew.
- **Cost** a cold install copies about 1.4 GB for memories, in place of links, and the new store downloads each package once. A warm install checks the folder only, as before.

## 2026-11-14 Dispatch the checks with a token that chains

A Dependabot merge dispatched Checks with the workflow token. GitHub fires no `workflow_run` for a run that token starts, so a Release or Deploy web on `workflow_run` of Checks never followed: property-trends Checks for `2e20139` passed on 2026-11-11 with no Release after them.

- **Token** `dependabot-auto-merge.yml` takes an optional `dispatch_token` secret and starts the listed workflows with it. A run started by that token fires `workflow_run`, so the follow-up workflows run.
- **Secret** callers pass `CI_DISPATCH_TOKEN`, a Dependabot secret in each calling repo, since a run Dependabot starts reads Dependabot secrets only. It is a fine-grained token on every repo of the org with Actions read and write. The merge still takes the workflow token. An org secret reaches no private repo on the Free plan, so the merge runs of 2026-11-16 got an empty token.
- **Fallback** without the secret the job dispatches with the workflow token, as before, and a warning names the gap.
- **Dispatching Release instead** was dropped. Release run by hand looks up Checks once and fails while they run, and a Release the workflow token starts fires no Deploy web either.

## 2026-11-17 Affected: run only what a push changed

A docs push still cut a release, and a change to one package of memories started the checks and the release of each app. The plan for every repo sits in `specs/affected-ci.md` of the `workspace` repo.

- **Step** `actions/affected` runs `scripts/affected.ts`, which says whether a product of the repo changed since a base. It writes `run`, `all`, `base`, `packages` and `filter` as step outputs, and the reason to the job summary.
- **Base** `since: checks` takes the newest green run of the same workflow on `main` whose commit is an ancestor of `HEAD`, so commits of a cancelled run still count. `since: release` takes the last tag that matches `tag`.
- **Graph** in a pnpm workspace, `pnpm list -r --filter "...[<base>]"` gives each changed package and each package that depends on it.
- **Safe side** a run by hand, no base, a change to the lockfile, `mise.toml`, the root `package.json`, `.github/actions/**` or the running workflow, and a file that no package or product owns each give `all=true`.
- **Config** a repo with several products lists them in `.github/affected.json`, each with `packages`, `paths` and `tag`. A repo with one product needs none.
- **Own release** `release.yml` of this repo runs the step with `since: release`, so a push with no change outside Markdown since the last tag cuts no release.

## 2026-11-25 Merge a Dependabot PR only once its checks pass

A merge on open put each bad update straight on `main`, so the next build there failed. The new flow tests the branch first, lets Claude fix a red branch, and writes a note on the update into the PR.

- **Test first** on `pull_request_target` the job starts each listed workflow on the Dependabot branch with `dispatch_token`. It merges no code at that point.
- **Merge on green** the caller also listens to `workflow_run` of its check workflows on `dependabot/**` branches. When every listed workflow passed on the head commit of the PR, the job merges it and starts the workflows on `main`, as before.
- **Fix on red** a failed run starts the `fix` job on the PC runner. Claude Code reads the failed logs, edits the code to build with the new version, and pushes one commit marked `[dependabot-fix]`. The job then starts the checks on the branch again.
- **Two tries** after 2 fix commits the job stops, adds the `needs-person` label and comments the reason.
- **Notes** the `notes` job asks Claude what gets better, what can break and where the repo uses the package. The answer goes at the top of the PR body, between `<!-- ai-notes -->` markers, and a rebase by Dependabot writes it again.
- **Who merges** the PR merges only when each commit on it comes from Dependabot or from the fix job. A commit a person pushes leaves the PR to that person.
- **Major updates** get the checks, the fix and the notes, then wait for a person unless the repo sets `allow_major`.
- **Free** Claude runs from the login of the PC, under the Claude subscription, with no API key. GitHub Models was dropped: `actions/ai-inference` v3 calls the Copilot CLI, which needs a paid seat. A public repo skips the `fix` and `notes` jobs, since its jobs can't run on the PC.
- **Unattended Claude** it runs with `--setting-sources project`, so the hooks and rules of the person's own setup stay out, and with a short list of allowed tools. The notes job gets read tools only.
- **Token** the `workflow_run` path reads Actions secrets, since the person's token started the checks. Each calling repo needs `CI_DISPATCH_TOKEN` as an Actions secret beside the Dependabot one.

## 2026-12-05 Validate PRs and keep public Dependabot automation trusted

GitHub rejected the public `pull_request_target` trigger before a job could
start, leaving dependency updates without checks. Lint now runs on ordinary
pull requests with a read-only token. The merge workflow listens to its
completion, reads the PR's exact current head and verified commit metadata,
and leaves major or unknown updates for review. Its public jobs run on hosted
runners and its privileged job never checks out PR code. The merge API rejects
a changed head. Regression fixtures cover patch, minor, major, mixed,
unverified, unknown and human-authored commits. Agents wait for the proposed
revision's checks and verify main after merge.

## 2026-12-08 Affected uses the revision that passed Checks

A successful callback can name a source revision older than its wrapper head.
A push title can also contain a different commit SHA. Neither may replace
proof of which revision passed.

- Push, dispatch and schedule runs use their head SHA, not their title.
- A `workflow_run` baseline requires exactly one full source SHA in its title.
  Skip missing or ambiguous source SHAs and look for an older verified ancestor.
- Ignore untrusted event types and invalid revision identifiers. If no verified
  ancestor remains, run all checks instead of skipping a changed product.
- Affected and the source-line guard share the same event-to-revision rule.
  The source-line guard still excludes the current head from its ratchet baseline.
- Acceptance covers ordinary titles containing SHAs, callback source selection,
  missing and ambiguous callback titles, untrusted events and older-run fallback.

## 2026-12-12 Bind Dependabot commit verification to the merge head

The merge reads the PR head and its commits separately. It stops before a merge or dispatch when the last commit in the list differs from the head SHA. The existing signed metadata policy and GitHub merge SHA guard stay in place.

## Affected configuration boundary

`affected/config.ts` owns the product configuration, default ignore/global paths,
and path matching. The CLI and decision engine share the same ignore defaults;
`decide.ts` retains its existing exports and decision order. The affected action
inputs, outputs, matching of dot-prefixed paths and conservative full-run
fallbacks remain unchanged. Existing decision tests exercise these contracts.

## 2026-12-15 Prepare Windows pnpm for nested installs

A workflow may set `pnpm-install: false` because it has no root package manifest
but still run package-specific mise tasks later. Previously the Windows copy
store and junction preload were configured only inside the optional root
install step, so those nested installs bypassed the filesystem workaround.
`actions/setup` now prepares the runner-local copy store, copy import method
and junction preload independently of that input. The optional root install
uses the same settings and retains its fresh hoisted retry.

## 2026-12-15 Real release and source-command E2E

- Expose the existing actual release-script and source-line CLI scenarios
  through `mise run e2e`. Use disposable Git repositories and local history.
- Check date tags, release notes, malformed and shallow history, source-line
  acceptance and rejection, and verified-baseline selection. No external
  release or repository mutation is performed.
- Keep `mise run test` as the complete unit and E2E suite. Main Lint runs
  both stages, preserving the actual composite-action steps and publication
  guard. Hosted action execution and downstream callers remain distinct
  acceptance evidence from the CLI scenarios.

## 2026-12-15 Export Windows NODE_OPTIONS through the action output

GitHub Actions rejects `NODE_OPTIONS` when a composite action writes it to
`GITHUB_ENV`, even with the supported multiline delimiter format. The helper
now writes the preload to the action's `node_options` output instead. The
composite action applies that output to its own optional root pnpm install.
Caller workflows MUST set `env.NODE_OPTIONS` from the setup step output on
later steps that invoke Node or pnpm. The copy store and import method remain
in `GITHUB_ENV` because those variables are allowed there.

## 2026-12-15 Keep the mise npm installer consistent across the job

The shared setup action selects `npm` while mise installs tools. GitHub step-level
environment variables do not reach later caller steps. A later `mise run lint`
can therefore use the default embedded installer and resolve the same npm tool
from a different installation layout. On the Workspace Windows runner, this
produced `ERR_MODULE_NOT_FOUND: globby` for the installed Markdownlint CLI.

- **Environment** the first setup step writes both `MISE_SHIMS_DIR` and
  `MISE_NPM_PACKAGE_MANAGER=npm` to `GITHUB_ENV`. The mise action, setup
  installation steps and caller steps then use one installer identity.
- **Test** the unit suite checks that the action exports the installer setting
  job-wide. The action's own lint, unit tests and E2E tests remain enabled.
- **Scope** keep the current npm tool pins, package dependencies, pnpm setup,
  runner permissions and release gates unchanged.
- **Acceptance** a caller installs and runs an npm-backed tool through the
  same package manager. Verify the shared CI main run and a caller's main
  Checks; do not treat this spec entry as a successful runtime check.

## 2026-12-17 Replace npm tools an elevated runner can't read

Workspace Checks [49963982463](https://github.com/workbench-soft/workspace/actions/runs/49963982463) on FENRIR-2 and 49959748357 on FENRIR-4 failed with `Unable to resolve @typescript/typescript-win32-x64`. The same commit line passed lint on NIFELHEIM-3.

- **Cause** mise once installed npm tools with its own installer, which links packages under `node_modules\.mise` with true symlinks. Elevated runners on build 26300 can't follow them. `MISE_NPM_PACKAGE_MANAGER=npm` gives plain folders, but `mise install` skips a tool already on disk, so the old copy stayed.
- **Evidence** the stack trace from FENRIR names the `.mise` folder. The same layout on NIFELHEIM, where runners aren't elevated, runs fine. FENRIR's disk was not inspected.
- [x] LINK01: on an elevated Windows runner, `actions/setup` reinstalls each installed npm tool that still has `node_modules\.mise`, under the shared install lock. Depends on: none. Paths: `actions/setup/`, `scripts/setup-linked-tools.test.ts`. Acceptance: the old layout is replaced once, tools named only in a mise task count too, other tools and plain runners stay as they are, a failed reinstall warns and setup goes on. State: verified on FENRIR. Evidence: the test runs the script against a stand-in mise; `workspace` main Checks run 49992459346 passed `mise run lint` on FENRIR-4 with setup `bde9151`.
- [x] LINK02: the `workspace` repo pins the new setup revision, and its Checks pass lint on FENRIR. Depends on: LINK01. State: verified. Evidence: [workspace#884](https://github.com/workbench-soft/workspace/pull/884) pins `bde9151`; run [49992459346](https://github.com/workbench-soft/workspace/actions/runs/49992459346) passed lint on FENRIR-4. Its tests failed in `agent-activation`, a separate FENRIR-only failure.

## 2026-12-25 Setup passes while conda-forge is down (WBS-21)

Shuttrix release [51606633342](https://github.com/workbench-soft/memories/actions/runs/51606633342) failed in setup with a 403 from conda-forge, with the pinned `ffmpeg` on disk.

- **Cause** `mise install ffmpeg` lists the versions of a conda tool before it checks the disk. A bare `mise install` checks the disk first and passes. mise 2026.12.9 and 2026.12.15 both do this.
- **Choice** the setup action covers each caller and each conda tool. A swap to the Gyan `ffmpeg` build would tie the repos to Windows.
- **Limit** a tool missing from the disk still needs conda-forge, such as on a new PC or after a version bump.
- [x] CONDA01: on a Windows runner, `actions/setup` leaves out named tools installed at their exact pin. Depends on: none. Paths: `actions/setup/`, `scripts/setup-pending-tools.test.ts`. Acceptance: setup passes with conda-forge answering 403, `rust` and loose pins still go to `mise install`, and `memories` Checks on main pass setup. State: verified. Evidence: with conda-forge refused, the old step exits 1 and the new one exits 0 on the CI tools of FENRIR. On `memories` main, setup passed in [Checks 51675771443](https://github.com/workbench-soft/memories/actions/runs/51675771443) and [Shuttrix checks 51675771499](https://github.com/workbench-soft/memories/actions/runs/51675771499).

## 2026-12-26 Shells come before the mise folders

SpotTheCam run [51825407689](https://github.com/workbench-soft/spotthecam/actions/runs/51825407689) failed in setup on NIFELHEIM-4 with `The process cannot access the file 'C:\ci\_mise\installs\actionlint\latest' because it is being used by another process`.

- **Cause** the runner lists each `PATH` folder to find `bash`. Its [WhichUtil](https://github.com/actions/runner/blob/main/src/Runner.Sdk/Util/WhichUtil.cs) skips a folder it has no rights to, and stops on a folder in use. `latest` is a link that all jobs on the PC share.
- **Choice** the install lock can't cover this, since the runner does the lookup outside any step. The action puts the shell folders first, so the lookup ends before the mise links.
- **Script name** the runner gives the script of a custom shell no `.ps1` extension, and `powershell -File` refuses such a file. The first version failed every Windows job that way, as in KeepPad run [51831092683](https://github.com/workbench-soft/keeppad/actions/runs/51831092683). The step MUST read the script with `-Command`.
- **Limit** a caller step with another shell, such as `pwsh`, still walks the mise folders.
- [x] SHELL01: on Windows, `actions/setup` puts the folders of PowerShell and Git's bash first in `PATH`. Depends on: none. Paths: `actions/setup/action.yml`, `scripts/setup-shell-path.test.ts`. Acceptance: the unit test passes, and an app repo's main run passes setup and finds bash in `C:\Program Files\Git\bin`. State: done. Evidence: main runs [51838066316](https://github.com/workbench-soft/foldwell/actions/runs/51838066316) of Foldwell and [51841705163](https://github.com/workbench-soft/tickalot/actions/runs/51841705163) of Tickalot passed with this action and show `shell: C:\Program Files\Git\bin\bash.EXE`.

## 2027-01-02 Dependabot-only pre-merge checks and recovery

The owner wants dependency pull requests handled without intervention and without breaking main. Ordinary PRs retain the existing main-first policy. The shared gate in [#188](https://github.com/workbench-soft/ci/pull/188) already rejects missing or unsuccessful jobs, stale heads, unverified commits and disallowed major updates. [Foldwell #71](https://github.com/workbench-soft/foldwell/pull/71) is a caller pilot. Older callers still listen for the readiness-only event, which the new gate intentionally rejects.

- **Scope:** every active repository with Dependabot configured. Keep main Checks, AutoHeal, release and deployment rules intact. Neither a readiness echo nor a successful skipped job is validation.
- **Safety:** a separate read-only PR workflow runs real lint, types, tests and applicable build checks only for same-repository Dependabot PRs. Use isolated standard hosted runners without deployment credentials. The trusted callback consumes no PR artifacts or code; verify signed commits, a successful run and current head, and respect GitHub protections. If the candidate cannot be demonstrated safe, do not merge. Never silently ignore security updates.
- **Recovery:** rely on Dependabot's native rebase and recreate first. Bound retries and avoid overwriting human edits. If a dependency needs source changes, use the existing authorized automation lanes to deliver a separately checked repair; do not give untrusted PR code write tokens or secrets. Copilot or another paid model is not a prerequisite. Any AI fallback must stay within an explicitly free entitlement, demonstrate the same checks, and never bypass the gate.
- **Cost:** standard hosted Dependabot checks, minimal jobs, cancellation of superseded runs and no new paid service. Do not enable a general branch-check switch or spend on AI by default.

### Implementation checklist

- [x] DB01: central exact-head pre-merge gate. Evidence: #188 merged, its PR reports 15 local policy tests. Main [Lint](https://github.com/workbench-soft/ci/actions/runs/53224227091) and [Release](https://github.com/workbench-soft/ci/actions/runs/53224227153) passed on the merged revision.
- [ ] DB02: migrate callers from readiness to real Dependabot-only checks; use each repository's own quality and build commands on isolated runners. Verify ordinary PRs skip these jobs, real checks cannot be skipped, and the trusted callback listens to the validation workflow. Evidence: Foldwell #71 pilot, then [#63](https://github.com/workbench-soft/foldwell/pull/63) and [#74](https://github.com/workbench-soft/foldwell/pull/74) merged after full exact-head checks. [gh-review-notify #110](https://github.com/workbench-soft/gh-review-notify/pull/110) adds a second caller and [#111](https://github.com/workbench-soft/gh-review-notify/pull/111) repairs formatting; its [main shellcheck](https://github.com/workbench-soft/gh-review-notify/actions/runs/53263931918) and [Release](https://github.com/workbench-soft/gh-review-notify/actions/runs/53263931886) passed. Fleet rollout and caller acceptance remain open.
- [ ] DB03: deterministic conflict recovery and backlog reconciliation. Request native rebase or recreate for unchanged signed bot branches; do not merge stale, conflicting, failed or unclassified revisions. Verify a real conflict recovery and a green auto-merge. Partial: compare current main ancestry before merging, request one native rebase per unchanged signed bot head, and reject stale or unknown comparisons. The shell decision executed against the mock GitHub API passed 24 direct assertions. Live callback acceptance and the remaining backlog are open.
- [ ] DB04: evaluate a bounded AI repair fallback using existing free capacity; document actual cost and verified trust boundary. Leave it disabled if no free entitlement is verified.
- [ ] DB05: reconcile CI skill, caller instructions, organization register and fleet evidence; verify the merged main gate, automated merge and downstream checks/publication for applicable callers. Keep unverified repositories explicit.

### Continuation

On gh-review-notify, a native recreate of [#108](https://github.com/workbench-soft/gh-review-notify/pull/108) moved the signed head from `d3e37a14` to `a8e29377` and started [Dependabot checks](https://github.com/workbench-soft/gh-review-notify/actions/runs/53263900371). The check correctly failed on the older base's formatting and did not merge. The formatting repair was merged separately while this run was executing. The repaired main passed lint and E2E; a second, native rebase was requested. Verify the next exact-head check and merge. The 48 previously open bot PRs lack full green exact-head checks; do not close or merge them solely on age.

Next: inventory all configured callers, migrate stale workflows in independent PRs and request a fresh native rebase for outstanding bot PRs. Confirm main checks and production where applicable. The shared gate must remain fail-closed throughout migration.
