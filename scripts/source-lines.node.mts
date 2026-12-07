import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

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
  const check = (...args: string[]) => {
    const result = spawnSync(process.execPath, [...process.execArgv, script, ...args], {
      cwd,
      encoding: "utf8",
      env: { ...process.env, GITHUB_REPOSITORY: "", SOURCE_LINES_EVENT_BASE: "" },
    });
    assert.ifError(result.error);
    return result;
  };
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
  write("legacy.ts", 121);
  write("with space.swift", 101);
  commit();
  const failure = check("--base", base);
  assert.equal(failure.status, 1);
  assert.match(failure.stderr, /legacy\.ts.*121 lines/);
  assert.match(failure.stderr, /with space\.swift.*101 lines/);
  assert.equal(check().status, 1);
  write("legacy.ts", 100);
  rmSync(join(cwd, "with space.swift"));
  commit();
  assert.equal(check("--base", base).status, 0);
  assert.equal(check("--all").status, 0);
});
