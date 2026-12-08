import { equal } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";

const action = readFileSync("actions/play-upload/action.yml", "utf8");
const script = action
  .split("      run: |\n")[1]!
  .split("\n    - name:")[0]!
  .replace(/^        /gm, "");
const locales = [
  "en-US",
  "en-AU",
  "ru-RU",
  "de-DE",
  "fr-FR",
  "es-ES",
  "zh-CN",
  "ja-JP",
  "ko-KR",
  "no-NO",
];
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "play-notes-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function run(notesDir = "", notes = resolve("actions/play-upload/notes.json")) {
  const output = join(root, "output");
  const result = spawnSync("bash", ["-e", "-c", script], {
    encoding: "utf8",
    env: {
      ...process.env,
      NOTES_DIR: notesDir.replaceAll("\\", "/"),
      NOTES: notes.replaceAll("\\", "/"),
      RUNNER_TEMP: root.replaceAll("\\", "/"),
      GITHUB_OUTPUT: output.replaceAll("\\", "/"),
    },
  });
  if (result.error) throw result.error;
  return { result, output };
}

test("shared notes produce all ten locale files with the specified text", () => {
  const { result, output } = run();
  equal(result.status, 0, result.stderr);
  const dir = join(root, "play-whatsnew");
  const notes = JSON.parse(readFileSync("actions/play-upload/notes.json", "utf8")) as Record<
    string,
    string
  >;
  expect(readdirSync(dir).sort()).toEqual(locales.map((locale) => `whatsnew-${locale}`).sort());
  for (const locale of locales) {
    expect(readFileSync(join(dir, `whatsnew-${locale}`), "utf8")).toBe(
      notes[locale.split("-")[0]!],
    );
  }
  expect(readFileSync(output, "utf8").trim()).toBe(`dir=${dir.replaceAll("\\", "/")}`);
});

test("custom notes are used unchanged, including a directory with spaces", () => {
  const dir = join(root, "custom notes");
  mkdirSync(dir);
  const file = join(dir, "whatsnew-en-US");
  writeFileSync(file, "Custom release notes\n");
  const { result, output } = run(dir);
  equal(result.status, 0, result.stderr);
  expect(readFileSync(file, "utf8")).toBe("Custom release notes\n");
  expect(readFileSync(output, "utf8").trim()).toBe(`dir=${dir.replaceAll("\\", "/")}`);
  expect(readdirSync(root)).not.toContain("play-whatsnew");
});

test.each(["missing", "empty", "unrelated", "blank", "whitespace", "mixed"])(
  "rejects %s custom notes before exposing an upload directory",
  (kind) => {
    const dir = join(root, "custom");
    if (kind !== "missing") mkdirSync(dir);
    if (kind === "unrelated") writeFileSync(join(dir, "README"), "Not a release note");
    if (kind === "blank") writeFileSync(join(dir, "whatsnew-en-US"), "");
    if (kind === "whitespace" || kind === "mixed") {
      writeFileSync(join(dir, "whatsnew-en-US"), " \t\n");
    }
    if (kind === "mixed") writeFileSync(join(dir, "whatsnew-fr-FR"), "Valid notes");
    const { result } = run(dir);
    expect(result.status).toBe(1);
    expect(result.stdout).toContain("::error::");
    expect(readdirSync(root)).not.toContain("output");
  },
);
