# Source module size

## Goal

Every Workbench Soft repository should have the same 100-line source module
limit. Existing oversized files must not grow; reduce them in tested refactors
without blocking unrelated releases.

## Checks

- The guard reads tracked Git blobs for supported source extensions and skips
  dependencies, generated files and build caches.
- A new file with 101 lines or a growing oversized file fails Checks.
- A file at 100 lines passes. Comments, blanks and CRLF lines count.
- The affected action invokes the guard for all Checks, including product-specific
  Checks, not
  release selection. Repositories without that action use the standalone action.
- The full audit lists all outstanding oversized files with `--all`.
- The integration test creates a real throwaway Git repository and covers
  the boundary, legacy reductions, growth, generated dependencies, spaces,
  CRLF, deletion and the strict full audit.

## Rollout

Pinned action callers and nonstandard Checks need explicit migration. An
organization-wide mandatory merge check requires GitHub administration access.
Main-first delivery remains unchanged; existing publication gates stay in place.
