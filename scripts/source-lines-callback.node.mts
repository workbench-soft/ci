import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { selectGreen } from "./source-lines-base.ts";

const head = "a".repeat(40);
const wrapper = "b".repeat(40);
const source = "c".repeat(40);
const older = "d".repeat(40);
const ancestor = (sha: string) => [wrapper, source, older].includes(sha);

test("callback without a checked source cannot establish a baseline", () => {
  assert.equal(selectGreen(`${wrapper}\tworkflow_run\tRelease`, head, ancestor), undefined);
});

test("callback with ambiguous checked sources cannot establish a baseline", () => {
  const run = `${wrapper}\tworkflow_run\tRelease ${source} ${older}`;
  assert.equal(selectGreen(run, head, ancestor), undefined);
});

test("callback uses the recorded checked source, not its wrapper head", () => {
  const run = `${wrapper}\tworkflow_run\tRelease ${source}`;
  assert.equal(selectGreen(run, head, ancestor), source);
});

test("untraceable callback is skipped in favor of an older checked ancestor", () => {
  const runs = [`${wrapper}\tworkflow_run\tRelease`, `${older}\tpush\tChecks`].join("\n");
  assert.equal(selectGreen(runs, head, ancestor), older);
});

test("ordinary runs use their own revision even if the title names another", () => {
  for (const event of ["push", "workflow_dispatch", "schedule"]) {
    const run = `${wrapper}\t${event}\tChecks ${source}`;
    assert.equal(selectGreen(run, head, ancestor, true), wrapper);
    assert.equal(selectGreen(run, head, ancestor), wrapper);
  }
});

test("affected selection accepts checked HEAD but source ratchet does not", () => {
  const runs = [`${head}\tpush\tChecks`, `${older}\tpush\tChecks`].join("\n");
  const isAncestor = (sha: string) => sha === head || ancestor(sha);
  assert.equal(selectGreen(runs, head, isAncestor, true), head);
  assert.equal(selectGreen(runs, head, isAncestor), older);
});

test("affected selection skips invalid events, revisions and ambiguous callbacks", () => {
  const invalid = [
    `${wrapper}\tpull_request\tChecks`,
    "not-a-sha\tpush\tChecks",
    `${wrapper}\tworkflow_run\tRelease`,
    `${wrapper}\tworkflow_run\tRelease ${source} ${older}`,
  ].join("\r\n");
  assert.equal(selectGreen(invalid, head, ancestor, true), undefined);
  assert.equal(selectGreen(`${invalid}\n${older}\tpush\tChecks`, head, ancestor, true), older);
  assert.equal(
    selectGreen(`${wrapper}\tworkflow_run\tRelease ${source}`, head, ancestor, true),
    source,
  );
});

test("shallow Git history cannot silently establish a fallback baseline", (t) => {
  const root = mkdtempSync(join(tmpdir(), "source-lines-history-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const full = join(root, "full");
  const shallow = join(root, "shallow");
  mkdirSync(full);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: full, encoding: "utf8" }).trim();
  git("init", "-q");
  git("config", "user.name", "Fixture");
  git("config", "user.email", "fixture@example.invalid");
  git("commit", "--allow-empty", "-qm", "baseline");
  const base = git("rev-parse", "HEAD");
  git("commit", "--allow-empty", "-qm", "head");
  git("clone", "-q", "--no-local", "--depth=1", full, shallow);
  const moduleUrl = JSON.stringify(new URL("./source-lines-base.ts", import.meta.url).href);
  const code = `import { resolveBase } from ${moduleUrl}; console.log(resolveBase(undefined));`;
  const resolve = (cwd: string) =>
    spawnSync(process.execPath, [...process.execArgv, "--input-type=module", "-e", code], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, GITHUB_REPOSITORY: "", SOURCE_LINES_EVENT_BASE: "" },
    });
  const complete = resolve(full);
  assert.ifError(complete.error);
  assert.equal(complete.status, 0, complete.stderr);
  assert.equal(complete.stdout.trim(), base);
  const incomplete = resolve(shallow);
  assert.ifError(incomplete.error);
  assert.equal(incomplete.status, 1);
  assert.match(incomplete.stderr, /full Git history is required to resolve the baseline/);
  assert.equal(incomplete.stdout, "");
});
