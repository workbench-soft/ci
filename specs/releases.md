# Releases

## What it does for the person

Each qualifying push to `main` gets a GitHub release in this repo, such as `v2026.10.30.1`. Its notes list the commits since the
release before, so a reader sees what changed without reading the log.

## User flows

1. A PR merges into `main`.
2. Checks reports its result independently.
3. Release tags the current main commit and publishes the release notes.

## How it works

- **`.github/workflows/release.yml`** starts from a qualifying main push or a
  manual run on main. It verifies the source immediately before publication.
- **`.github/scripts/next-version.sh`** picks the tag: the date, then the
  number of the release that day. If Git cannot list the tags, it fails
  with a clear error and prints no version. A repository with no matching
  tags still starts at 1. Only tags of the form `v<date>.<number>` count;
  preview tags and tags with extra components do not change the next number.
  A shallow checkout cannot determine the next number reliably and stops
  with instructions to fetch full history and tags.
- **`.github/scripts/release-notes.sh`** writes the notes from the commits
  since the last tag. A missing or invalid commit reference fails with a clear
  error and no notes instead of producing an empty release body. Only numeric
  date tags qualify as the previous release; preview and extra-component tags
  never hide unreleased commits. If Git cannot read the commit history, stop
  with an error and recovery advice instead of publishing empty notes.

## Limits

- **Notes only** the repo builds no file, so the release carries none.
- **Markdown only** `lint.yml` skips a push that changes only Markdown, so that push gets no release.

## Changes

### 2026-12-17 Publish releases independently of Checks

REL02 in the [workspace rollout](https://github.com/workbench-soft/workspace/blob/main/specs/release-check-independence.md)
moves release dispatch to source pushes and verifies main again before
publication. Existing diagnostics continue separately.

### 2026-10-30 a release after each passing check

- **Why** the repo had checks and shipped no release, so a merge left no
  tagged point to go back to.
- **Changes** the Release workflow and its two scripts come from the
  `repo-ci` templates. `.gitattributes` keeps LF endings on `*.sh`.
- **Steps** this spec, then the workflow and scripts, then the docs.
- **Docs** `README.md`, `CHANGELOG.md`, `docs/features.md` and `docs/architecture.md`.

### 2026-11-09 week review: the release matches the repo-ci template

The week moved the release from `workflow_run` to a push run beside Lint, then dropped the open PR gate and the concurrency group. It left a bash copy of `wait-for-checks.sh` without the run bit and outside the shellcheck task, and comments about a tag push that no longer happens.

- **Template** `release.yml` and `wait-for-checks.sh` now match `repo-ci` templates. A second release side by side with the same version fails, and the next push ships its commits.
- **Lint** shellcheck checks every script in `.github/scripts`.
- **Docs** one copy of the timing text, in the release flow itself.

### 2026-11-10 docs follow the workflow_run release

- **Why** the 2026-11-09 commit moved Release to `workflow_run` of Lint and removed `wait-for-checks.sh`. The README, this spec and the diagram still said Release starts beside Lint.
- **Changes** the README, `docs/architecture.md` and the top of this spec describe the `workflow_run` start.

### 2026-12-06 Reject invalid release-note references

- **Why** a mistyped or missing commit reference can print empty notes and exit
  successfully because the Git log pipeline hides errors.
- **Changes** validate the reference before generating notes. Missing arguments
  print usage; invalid references name the requested ref and exit nonzero.
- **Checks** test invalid references, missing arguments and valid tagged refs in
  the existing throwaway repository.
- **Docs** README, feature docs, user flow and changelog.

### 2026-12-06 Stop when release tags cannot be read

- **Why** a failed Git tag lookup can look like an empty list and select the
  first version of the day.
- **Changes** stop before calculating a version if the Git tag lookup fails.
- **Checks** a missing Git directory reports an actionable error, exits
  nonzero and prints no version. An empty successful lookup still selects 1,
  and existing numeric tags retain their ordering.
- **Docs** README, feature docs, architecture, user flow and changelog.

### 2026-12-06 Count only numeric daily release tags

- **Why** a preview or extra-component tag can be interpreted as a high
  release number by numeric coercion, making published versions jump.
- **Checks** mixed numeric and nonrelease tags retain the next numeric
  version; nonrelease tags alone still yield 1.

### 2026-12-06 Keep preview changes in stable release notes

- **Why** the previous-release lookup accepted preview and extra-component tags, hiding unreleased changes from the next stable release.
- **Changes** use the same numeric date-tag format for notes and version selection. With no stable tag, list the whole history.
- **Checks** a preview between stable releases and a history with only preview tags both retain all unreleased commits.

### 2026-12-06 Stop if release history cannot be read

- **Why** a valid HEAD can have missing ancestors; the log pipeline previously hid Git failures and produced empty notes successfully.
- **Changes** read the release range once and check the Git exit status before formatting notes. Report a history error and advise checking the checkout and retrying.
- **Checks** remove a parent object from a throwaway Git repository and verify that notes fail with no output. The existing successful release-note cases retain their output.

### 2026-12-07 Reject incomplete shallow history

- **Why** a shallow checkout can successfully read only its newest commits,
  silently omitting changes and the previous release tag from the notes.
- **Changes** reject shallow history before printing notes and explain how to
  fetch the full history. Full checkouts keep the existing output.
- **Checks** clone a tagged test repository at depth one, verify that notes
  fail without output, then fetch the full history and verify the notes.

### 2026-12-07 Reject incomplete history when choosing a version

- **Why** a shallow clone can miss today's existing tags and propose a
  version that is already taken.
- **Changes** reject shallow history with the same recovery instructions as
  the notes script. Preserve the existing tag lookup error and full-clone behavior.
- **Checks** clone a repository with a numeric tag at depth one, check for
  a nonzero exit and no version, fetch full history and tags, then check the
  next numeric version.
