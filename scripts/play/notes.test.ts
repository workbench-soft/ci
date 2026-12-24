import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { ownNotes, sharedNotes } from "./notes.ts";
import { playAssertion } from "./token.ts";

const NOTES = "actions/play-upload/notes.json";
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "play-notes-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

test("the shared notes give all ten store languages their text", () => {
  const texts = JSON.parse(readFileSync(NOTES, "utf8")) as Record<string, string>;
  const languages = "en-US en-AU ru-RU de-DE fr-FR es-ES zh-CN ja-JP ko-KR no-NO".split(" ");
  expect(sharedNotes(NOTES)).toEqual(
    languages.map((language) => ({ language, text: texts[language.split("-")[0]!] })),
  );
});

test("own notes go out unchanged, from a folder with a space", () => {
  const dir = join(root, "custom notes");
  mkdirSync(dir);
  writeFileSync(join(dir, "whatsnew-en-US"), "Custom release notes\n");
  expect(ownNotes(dir)).toEqual([{ language: "en-US", text: "Custom release notes\n" }]);
});

test.each(["missing", "empty", "unrelated", "blank", "whitespace", "mixed"])(
  "refuses %s own notes",
  (kind) => {
    const dir = join(root, "custom");
    if (kind !== "missing") mkdirSync(dir);
    if (kind === "unrelated") writeFileSync(join(dir, "README"), "Not a release note");
    if (kind === "blank") writeFileSync(join(dir, "whatsnew-en-US"), "");
    if (kind === "whitespace" || kind === "mixed")
      writeFileSync(join(dir, "whatsnew-en-US"), " \t\n");
    if (kind === "mixed") writeFileSync(join(dir, "whatsnew-fr-FR"), "Valid notes");
    expect(() => ownNotes(dir)).toThrow(/notes/i);
  },
);

test("the token request is signed for Play, and a bad key stays out of the error", () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" });
  const key = JSON.stringify({ client_email: "ci@test", private_key: pem });
  const claims = JSON.parse(
    Buffer.from(playAssertion(key, 1000).split(".")[1]!, "base64url").toString(),
  );
  expect(claims).toMatchObject({ iss: "ci@test", iat: 940, exp: 4480 });
  expect(() => playAssertion("SECRET")).toThrow(/^service_account_json is not valid JSON$/);
});
