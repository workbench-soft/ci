# Fixed action revisions for affected checks

## 2026-12-05 Preserve a caller's reviewed setup chain

Accessibility jobs pin `actions/affected` to a reviewed commit while retaining
the shared changed-product contract. Its nested `actions/setup@main` still
followed later changes, so the outer commit did not fix the action source.

`actions/affected` now calls setup at
`8f7833be6cbcbdef665beb72c6c8d6271e860cb9`, the existing reviewed source commit.
The new affected commit points back to this existing setup revision; it neither
refers to itself nor creates a dependency cycle. A future setup change requires
an explicit pin update and review in the affected action.

That setup file has one nested action:
`jdx/mise-action@3277a0f272901982804abc53abd93520db809be4`.
The referenced action uses its own committed `dist/index.js` for its Node 24
entry and post step; its manifest calls no further actions. The setup source
keeps job-owned shims, hosted/persistent installation behavior, and Windows
package-store ownership unchanged.

Affected inputs, outputs, script selection, token use and changed-product
decisions remain unchanged. Tool versions and package contents still follow
the calling repository's mise configuration and lockfile; this change fixes
action source selection rather than claiming that external tool downloads are
part of the action commit.

Validation uses the existing affected decision/action tests, complete shared
CI lint/tests and the exact-head hosted PR run. Consumers adopt the resulting
reviewed commit only after those checks pass.

## Reviewed source

- [Setup source](https://github.com/workbench-soft/ci/blob/8f7833be6cbcbdef665beb72c6c8d6271e860cb9/actions/setup/action.yml).
- [Nested mise action manifest](https://github.com/jdx/mise-action/blob/3277a0f272901982804abc53abd93520db809be4/action.yml).

## 2026-12-09 Windows runner policy fix

Both affected and source-lines now explicitly pin setup at
`da9b5f5430e10b8fa536ce980474e22c8ff6451f`, the merged process-scoped RemoteSigned fix.
The pinned mise action, job-local shims, global install mutex and all check
decisions remain unchanged. No mutable nested action reference is introduced.
The new setup revision is a parent of this pin update, not a self-reference.
