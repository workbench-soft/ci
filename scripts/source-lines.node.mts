import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { selectGreen } from "./source-lines-base.ts";

const script = fileURLToPath(new URL("./source-lines.ts", import.meta.url));

test("source line limit accepts legacy debt but rejects new or growing modules", (t) => {
  const cwd = mkdtempSync(join(tmpdir(), "source-lines-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const git = (...args: string[]) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  const write = (name: string, count: number) =>
    writeFileSync(join(cwd, name), "x\n".repeat(count));
  const commit = () => {
    git("add", "-A");
    git("commit", "-qm", "fixture");
    return git("rev-parse", "HEAD");
  };
  const env = { ...process.env, GITHUB_REPOSITORY: "", SOURCE_LINES_EVENT_BASE: "" };
  const run = (strict: string, ...args: string[]) => {
    const result = spawnSync(process.execPath, [...process.execArgv, script, ...args], {
      cwd,
      encoding: "utf8",
      env: { ...env, SOURCE_LINES_STRICT: strict },
    });
    assert.ifError(result.error);
    return result;
  };
  const check = (...args: string[]) => run("false", ...args);
  git("init", "-q");
  git("config", "user.name", "Fixture");
  git("config", "user.email", "fixture@example.invalid");
  git("config", "core.autocrlf", "false");
  write("legacy.ts", 120);
  write("exact.kt", 100);
  const base = commit();
  mkdirSync(join(cwd, "vendor"));
  write("vendor/dependency.ts", 200);
  write("clean.rs", 99);
  write("legacy.ts", 119);
  writeFileSync(join(cwd, "new.py"), `${"x\r\n".repeat(99)}x`);
  commit();
  assert.equal(check("--base", base).status, 0);
  const audit = check("--all");
  assert.equal(audit.status, 1);
  assert.match(audit.stderr, /legacy\.ts.*119 lines/);
  const strict = run("true", "--base", base, "--json");
  assert.equal(strict.status, 1);
  assert.deepEqual(JSON.parse(strict.stdout), {
    mode: "strict",
    total: 4,
    checked: 4,
    limit: 100,
    violations: [{ path: "legacy.ts", lines: 119, previously: 0 }],
    excessLines: 19,
  });
  write("legacy.ts", 121);
  write("with space.swift", 101);
  commit();
  const failure = check("--base", base);
  assert.equal(failure.status, 1);
  assert.match(failure.stderr, /legacy\.ts.*121 lines/);
  assert.match(failure.stderr, /with space\.swift.*101 lines/);
  assert.equal(check().status, 1);
  assert.equal(check("--base", "HEAD").status, 1);
  write("legacy.ts", 100);
  rmSync(join(cwd, "with space.swift"));
  commit();
  assert.equal(check("--base", base).status, 0);
  assert.equal(check("--all").status, 0);
  write("independent.ts", 120);
  const otherTip = commit();
  git("checkout", "-qb", "diverged", base);
  write("independent.ts", 110);
  commit();
  const diverged = check("--base", otherTip);
  assert.equal(diverged.status, 1);
  assert.match(diverged.stderr, /independent\.ts.*previously 0/);
});

test("green baselines use checked commits, never the current head or a PR title", () => {
  const head = "a".repeat(40);
  const older = "b".repeat(40);
  const unrelated = "c".repeat(40);
  const valid = (sha: string) => sha === older;
  const runs = [
    `${head}\tpush\tAlready green`,
    `${older}\tpull_request\tUntrusted PR`,
    `${unrelated}\tpush\tMentions ${older}`,
    `${older}\tpush\tActual verified commit`,
  ].join("\n");
  assert.equal(selectGreen(runs, head, valid), older);
  assert.equal(selectGreen(runs.split("\n").slice(0, 3).join("\n"), head, valid), undefined);
  assert.equal(selectGreen(`${head}\tworkflow_run\tChecked ${older}`, head, valid), older);
});
