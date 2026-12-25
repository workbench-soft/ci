import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { fakePlay } from "./fake-play.fixture.ts";
import { bundles } from "./bundles.ts";
import { release } from "./release.ts";

const notes = [{ language: "en-US", text: "Fixes" }];
let root: string;
let close = () => {};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "play-release-"));
  writeFileSync(join(root, "app.aab"), "bundle");
  writeFileSync(join(root, "mapping.txt"), "mapping");
});
afterEach(() => {
  close();
  rmSync(root, { recursive: true, force: true });
});

async function setup(change = {}) {
  const fake = await fakePlay();
  close = fake.close;
  const files = join(root, "app.aab").replaceAll("\\", "/");
  const base = { files, name: "v1.2.3", track: "production", notes, mapping: "", unsent: false };
  return { fake, job: { ...base, ...change } };
}

test("uploads, sets the track with notes and commits once", async () => {
  const { fake, job } = await setup();
  expect(await release(fake.play, job)).toEqual(["42"]);
  expect(fake.calls).toEqual([
    "POST app.test/edits",
    "GET app.test/edits/7/tracks",
    "POST app.test/edits/7/bundles?uploadType=resumable",
    "PUT app.test/edits/7/tracks/production",
    "POST app.test/edits/7:commit?changesNotSentForReview=false",
  ]);
  const entry = { name: "v1.2.3", status: "completed", versionCodes: ["42"], releaseNotes: notes };
  expect(fake.bodies["PUT"]).toEqual({ track: "production", releases: [entry] });
});

test("sends the mapping file and the review flag", async () => {
  const { fake, job } = await setup({ mapping: join(root, "mapping.txt"), unsent: true });
  await release(fake.play, job);
  expect(fake.files.map(String)).toEqual(["bundle", "mapping"]);
  expect(fake.calls[3]).toContain("/apks/42/deobfuscationFiles/proguard");
  expect(fake.calls.at(-1)).toContain("changesNotSentForReview=true");
});

test("stops at an unknown track before the upload", async () => {
  const { fake, job } = await setup({ track: "produciton" });
  await expect(release(fake.play, job)).rejects.toThrow("Play has: production");
  expect(fake.files).toEqual([]);
});

test("does not repeat a commit with an unknown result", async () => {
  const { fake, job } = await setup();
  fake.dropCommit();
  await expect(release(fake.play, job)).rejects.toThrow("Check Play Console");
  expect(fake.calls.filter((line) => line.includes(":commit"))).toHaveLength(1);
});

test("leaves a draft release for an app Play has not published", async () => {
  const { fake, job } = await setup();
  fake.refuseCommits(1, "Only releases with status draft may be created on draft app.");
  expect(await release(fake.play, job)).toEqual(["42"]);
  expect(fake.bodies["PUT"]).toMatchObject({ releases: [{ status: "draft" }] });
  expect(fake.files).toHaveLength(1);
});

test("keeps any other refusal", async () => {
  const { fake, job } = await setup();
  fake.refuseCommits(1, "The caller does not have permission");
  await expect(release(fake.play, job)).rejects.toThrow("does not have permission");
  expect(fake.calls.filter((line) => line.includes(":commit"))).toHaveLength(1);
});

test("refuses a missing bundle and any other file", () => {
  expect(() => bundles(`${root}/none*.aab`)).toThrow("No bundle matches");
  expect(() => bundles(join(root, "mapping.txt").replaceAll("\\", "/"))).toThrow("not an Android");
  expect(() => bundles(" , ")).toThrow("release_files is empty");
});
