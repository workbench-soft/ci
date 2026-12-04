import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cleanupTrust, prepareTrust } from "./prepare.ts";
import { fingerprint, rootA, rootB, simulator } from "./fixtures.ts";
import { temp } from "./directories.fixture.ts";

describe("trust failures remain closed", () => {
  it("does no work when unset and rejects partial or mismatched input before executing commands", () => {
    const calls: string[] = [];
    const options = {
      simulator,
      temporaryDirectory: "",
      command: (file: string) => {
        calls.push(file);
        return "";
      },
    };
    expect(prepareTrust({ ...options, certificates: "", fingerprints: "" })).toBeUndefined();
    for (const fingerprints of ["", fingerprint(rootB)])
      expect(() => prepareTrust({ ...options, certificates: rootA, fingerprints })).toThrow(
        /Configure both|allowlist/,
      );
    expect(calls).toEqual([]);
  });
  it("fails closed on unsupported hosts, ambiguous devices, empty public roots or import failures", () => {
    const options = {
      certificates: rootA,
      fingerprints: fingerprint(rootA),
      simulator,
      temporaryDirectory: temp(),
    };
    expect(() => prepareTrust({ ...options, platform: "linux" })).toThrow(/macOS/);
    expect(() => prepareTrust({ ...options, platform: "darwin", simulator: "booted" })).toThrow(
      /UUID/,
    );
    expect(() => prepareTrust({ ...options, platform: "darwin", command: () => "" })).toThrow(
      /empty/,
    );
    expect(() =>
      prepareTrust({
        ...options,
        platform: "darwin",
        command: (file) => {
          if (file.endsWith("security")) return rootB;
          throw new Error("command failed");
        },
      }),
    ).toThrow(/Could not install/);
  });
  it("cannot clean a path outside its own temporary directory", () => {
    const directory = temp();
    expect(() => cleanupTrust(directory, directory)).toThrow(/unexpected/);
    expect(existsSync(directory)).toBe(true);
    expect(() => cleanupTrust("", directory)).not.toThrow();
  });
});
