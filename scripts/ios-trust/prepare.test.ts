import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { cleanupTrust, prepareTrust } from "./prepare.ts";
import { fingerprint, rootA, rootB, simulator } from "./fixtures.ts";
import { temp } from "./directories.fixture.ts";

describe("scoped simulator trust provisioning", () => {
  it("keeps built-in roots, scopes imports to one simulator and cleans temporary files", () => {
    const calls: { file: string; args: string[] }[] = [];
    const temporaryDirectory = temp();
    const result = prepareTrust({
      certificates: rootA,
      fingerprints: fingerprint(rootA),
      simulator,
      temporaryDirectory,
      platform: "darwin",
      command: (file, args) => {
        calls.push({ file, args });
        return file.endsWith("security") ? rootB : "";
      },
    })!;
    expect(readFileSync(result.bundle, "utf8")).toContain(rootB.trim());
    expect(readFileSync(result.bundle, "utf8")).toContain(rootA.trim());
    // Windows has no owner-only mode and reports read and write for all.
    const ownerOnly = process.platform === "win32" ? 0o666 : 0o600;
    expect(statSync(result.bundle).mode & 0o777).toBe(ownerOnly);
    expect(calls[0]).toEqual({
      file: "/usr/bin/security",
      args: [
        "find-certificate",
        "-a",
        "-p",
        "/System/Library/Keychains/SystemRootCertificates.keychain",
      ],
    });
    expect(calls[1]).toEqual({
      file: "/usr/bin/xcrun",
      args: [
        "simctl",
        "keychain",
        simulator,
        "add-root-cert",
        join(result.directory, "root-0.pem"),
      ],
    });
    cleanupTrust(result.directory, temporaryDirectory);
    expect(existsSync(result.directory)).toBe(false);
  });
  it("can prepare curl trust without importing into any keychain", () => {
    const calls: string[] = [];
    const result = prepareTrust({
      certificates: rootA,
      fingerprints: fingerprint(rootA),
      simulator: "",
      temporaryDirectory: temp(),
      platform: "darwin",
      command: (file) => {
        calls.push(file);
        return rootB;
      },
    });
    expect(result?.count).toBe(1);
    expect(calls).toEqual(["/usr/bin/security"]);
  });
});
