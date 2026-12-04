import { existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { publishTrustResult } from "./action-result.ts";
import { temp } from "./directories.fixture.ts";

it("removes prepared certificate files when either runner metadata write fails", () => {
  for (const failureAt of ["state", "output"]) {
    const temporaryDirectory = temp();
    const directory = mkdtempSync(join(temporaryDirectory, "ios-trust-"));
    const prepared = { directory, bundle: join(directory, "ca-bundle.pem"), count: 1 };
    writeFileSync(prepared.bundle, "synthetic certificate data");
    const calls: string[] = [];
    expect(() =>
      publishTrustResult(
        prepared,
        { state: "state", output: "output", temporaryDirectory },
        (file) => {
          calls.push(file);
          if (file === failureAt) throw new Error("runner file unavailable");
        },
      ),
    ).toThrow(/Could not save approved-root/);
    expect(existsSync(directory)).toBe(false);
    expect(calls).toEqual(failureAt === "state" ? ["state"] : ["state", "output"]);
  }
});

it("records cleanup state before exposing successful action outputs", () => {
  const writes: [string, string][] = [];
  const prepared = {
    directory: "/temp/ios-trust-123abc",
    bundle: "/temp/ios-trust-123abc/ca-bundle.pem",
    count: 1,
  };
  publishTrustResult(
    prepared,
    { state: "state", output: "output", temporaryDirectory: "/temp" },
    (file, content) => {
      writes.push([file, content]);
    },
  );
  expect(writes).toEqual([
    ["state", `directory=${prepared.directory}\n`],
    ["output", `configured=true\nca_bundle=${prepared.bundle}\n`],
  ]);
});
