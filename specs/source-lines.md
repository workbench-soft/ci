# Source module size

## Goal

Every Workbench Soft repository should have the same 100-line source module
limit. Existing oversized files must not grow; reduce them in tested refactors
without blocking unrelated releases.

## Checks

- The guard reads tracked Git blobs for supported source extensions and skips
  dependencies, generated files and build caches.
- Count physical lines directly in each blob's byte range. CRLF counts as one
  separator; lone CR and LF count separately. Empty blobs count as zero.
  Preserve unterminated final lines and ignore bytes outside the blob.
- A new file with 101 lines or a growing oversized file fails Checks.
- A file at 100 lines passes. Comments, blanks and CRLF lines count.
- The affected action invokes the guard for all Checks, including product-specific
  Checks, not release selection. Repositories without that action use the standalone action.
- Baselines use the checked commit of a successful main workflow, never the
  current head or a PR run. Only workflow-run callbacks use a recorded source
  SHA in the run name. The source guard resolves its baseline independently of
  affected product selection. Both use the same pure workflow query and checked-revision
  selector, with separate Git access and fallback policies. Shallow history cannot silently pass.
  The acceptance test compares a real depth-one clone with full history: without
  a verified baseline, the clone fails and full history uses the first parent.
- The full audit lists all outstanding oversized files with `--all`.
- The ratchet policy is independently testable with an injected immutable blob
  count reader; Git access and CLI output remain outside that policy.
- Both composite actions accept `strict: "true"` or an inherited
  `SOURCE_LINES_STRICT=true`. Callers forward Actions variables in their
  workflow. Composite metadata must not directly reference the `vars` context.
  An explicit true input or inherited true enables strict mode.
- The integration test creates a real throwaway Git repository and covers
  the boundary, legacy reductions, growth, generated dependencies, spaces,
  CRLF, deletion and the strict full audit.

## Rollout

Pinned action callers and nonstandard Checks need explicit migration. An
organization-wide mandatory merge check requires GitHub administration access.
Main-first delivery remains unchanged; existing publication gates stay in place.

## Reviewed non-source repositories

The organization inventory on 2026-12-07 contains 47 active repositories.
The 42 source repositories use the guard in their validation workflows. These
five repositories do not contain authored application source:

- `farnear-site`: Generated deployment output from `farnear`.
- `aspirationstyle-site`: Generated deployment output from `aspirationstyle`.
- `medpoisk-site`: Generated deployment output from `medpoisk`.
- `songs`: Song metadata, lyrics, artwork and recordings.
- `voice-clips`: Empty repository.

The source repositories, not the generated mirrors, own the code checks. This
inventory is not permission to add unchecked handwritten source. If a non-source
repository gains source, it must adopt the guard and leave the inventory. New
source repositories must adopt the guard when their CI is initialized. Review
missing guards in the organization audit rather than silently excluding repos.

Configuration coverage is distinct from a successful CI run. Review runner
results and resolve genuine violations without disabling the guard.

## 2026-12-08 Reject untraceable callback baselines

A successful `workflow_run` wrapper can have a GitHub head SHA that differs
from the revision actually checked out. It is eligible only when its run name
records exactly one full source SHA. Skip missing or ambiguous source SHAs and
continue looking for an older verified ancestor. Never substitute the wrapper
head SHA. Ordinary push, dispatch and schedule baselines remain unchanged.

Acceptance: cover a callback with no source SHA, an ambiguous callback title,
a valid callback, and fallback to an older successful run. Update the README
and changelog with the same behavior.
