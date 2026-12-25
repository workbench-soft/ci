# Play upload with What's New

## 2026-11-28 First version

The nightly bundles of the app repos go straight to the Play `production` track (workspace#338). On 2026-11-27 most of those releases had empty notes, since each repo called `r0adkll/upload-google-play` with no `whatsNewDirectory`.

- **Action** `actions/play-upload` writes a `whatsnew-<locale>` file per store language, then calls `r0adkll/upload-google-play` with `whatsNewDirectory`, `status: completed` and `changesNotSentForReview` false.
- **Languages** `en-US`, `en-AU`, `ru-RU`, `de-DE`, `fr-FR`, `es-ES`, `zh-CN`, `ja-JP`, `ko-KR` and `no-NO`, from `notes.json` keyed by language prefix. The text matches `scripts/store-notes.json` of `workspace`.
- **Missing listing language** a Play edit with notes for a language the listing lacks still passes validation (checked on 2026-11-27), so all 10 files go every time.
- **Own notes** a repo passes `notes_dir` to send its own `whatsnew-*` files in place of the shared text.
- **Extras** `mapping_file` sends the R8 mapping, and `changes_not_sent_for_review: true` keeps the fallback upload of a repo whose app Play won't send for review on its own.
- **Format** `notes.json` keeps one `"lang": "text"` line per language with no escaped quotes, since the step reads it with `sed` and needs no Node on the runner.

## 2026-12-08 Reject empty custom release notes

Custom notes directories must contain at least one regular `whatsnew-*` file.
Each such file must contain non-whitespace text. A missing directory or empty
notes fail before the upload step receives a directory. Valid custom notes
remain unchanged. The default still writes all ten locales from the nine
shared language strings.

Acceptance: execute the actual composite shell step with temporary directories;
verify all ten shared files, a valid custom override and rejected missing,
empty, unrelated-only and whitespace-only custom notes without calling Play.

## 2026-12-25 Resume a dropped upload

**Problem.** The action sent the whole bundle as one request through `r0adkll/upload-google-play`. A dropped connection ended the release with `socket hang up`.

**Evidence.**

- **Shuttrix** runs 51644781049 and 51672303826 of `memories` lost the upload after 282 and 113 seconds.
- **property-trends** run 51649765614 lost it twice in a row, after 98 and 97 seconds. A plain second try did not help.
- **Same PC** all of them ran on NIFELHEIM. FENRIR sent 15 of 15 bundles from 2026-12-19 to 2026-12-24.
- **Not only Play** `fetch failed` ended 2 Store release runs on FENRIR at 18:54 and 19:07 UTC, around the first drop. What drops the line is not known.

**Plan.**

- [x] P01: `scripts/play/` opens a resumable upload and sends the bundle in 8 MB parts. After a drop it asks Play how much arrived and goes on from there. It gives up after 8 failures with no progress between them. Tests: `pnpm test play`, against a local server that drops connections.
- [x] P02: the action runs on the runner's own Node, with the same inputs, notes, track check, `status: completed` and review flag. `r0adkll/upload-google-play` goes, since it has no resume and always sends the file itself.
- [x] P03: a Shuttrix bundle from `main` reaches its Play track through the new action.

**Commit rule.** The request that publishes the release goes out once. A drop there has an unknown result, so the step fails and says to check Play Console.

**Verified.** Run 51684021262 of `memories` at f4d74d07 sent 106.7 MB in 14 parts from NIFELHEIM on 2026-12-25 and put v2026.12.25.4 on the `production` track. The line held, so a resume against the real Play is still unseen. The tests cover it with a local server.

## 2026-12-25 First release of a new app

**Problem.** Play takes only draft releases while an app is unpublished. The action always sent `status: completed`, so the first bundle of a new app needed an upload by hand.

- [x] P04: when Play refuses the commit for that reason, the action sends the same bundle again as a draft release in the same edit. A warning says to publish it in Play Console. Any other refusal still fails. Tests: `pnpm test play`. The first real run is Foldwell.
