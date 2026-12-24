import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { type Fault, fakePlay } from "./fake-play.fixture.ts";
import { upload } from "./resumable.ts";

const PART = 256 * 1024;
const data = randomBytes(PART * 3 + 1000);
let root: string;
let file: string;
let close = () => {};

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "play-resume-"));
  file = join(root, "app.aab");
  writeFileSync(file, data);
});
afterEach(() => {
  close();
  rmSync(root, { recursive: true, force: true });
});

async function send(fault?: Fault) {
  const fake = await fakePlay(fault);
  close = fake.close;
  const reply = upload<{ versionCode: number }>(fake.play, "edits/7/bundles", file, PART);
  return { fake, reply };
}

test("sends the whole file in parts", async () => {
  const { fake, reply } = await send();
  expect(await reply).toEqual({ versionCode: 42 });
  expect(fake.files[0]!.equals(data)).toBe(true);
});

test.each(["drop", "lost"] as const)("goes on after a %s in the middle", async (kind) => {
  let sent = 0;
  const { fake, reply } = await send((part, req) => {
    sent += Number(req.headers["content-length"]);
    return part === 2 ? kind : undefined;
  });
  expect(await reply).toEqual({ versionCode: 42 });
  expect(fake.files[0]!.equals(data)).toBe(true);
  // A part that arrived is not sent again.
  expect(sent).toBe(data.length + (kind === "drop" ? PART : 0));
});

test("a lost answer to the last part still ends the upload", async () => {
  const { fake, reply } = await send((part) => (part === 4 ? "lost" : undefined));
  expect(await reply).toEqual({ versionCode: 42 });
  expect(fake.files[0]!.equals(data)).toBe(true);
});

test("starts over when Play forgot the session", async () => {
  const { fake, reply } = await send((part) => (part === 3 ? "gone" : undefined));
  expect(await reply).toEqual({ versionCode: 42 });
  expect(fake.files[0]!.equals(data)).toBe(true);
});

test("gives up when no part gets through", async () => {
  let parts = 0;
  const { reply } = await send((part) => ((parts = part) > 1 ? "drop" : undefined));
  await expect(reply).rejects.toThrow("The upload stopped at 0.3 of 0.8 MB");
  expect(parts).toBeLessThan(12);
});
