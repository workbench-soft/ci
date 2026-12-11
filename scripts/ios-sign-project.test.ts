import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("./ios-sign-project.ts", import.meta.url));
const usage =
  "Usage: node scripts/ios-sign-project.ts <project.pbxproj> <bundle id> <team> <profile name>";
const run = (...args: string[]) =>
  spawnSync(
    process.execPath,
    ["--experimental-strip-types", "--disable-warning=ExperimentalWarning", script, ...args],
    { encoding: "utf8" },
  );
const bundle = "com.example.app";
const team = "TEAM123";
const profile = "App Store CI";
const project = `buildSettings = {
  PRODUCT_BUNDLE_IDENTIFIER = com.example.app;
  CODE_SIGN_STYLE = Automatic;
};
buildSettings = {
  PRODUCT_BUNDLE_IDENTIFIER = com.example.other;
  CODE_SIGN_STYLE = Automatic;
};
`;

function withProject(callback: (path: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), "ios-sign-project-"));
  const path = join(dir, "project.pbxproj");
  try {
    writeFileSync(path, project);
    callback(path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("ios-sign-project CLI", () => {
  it.each(["--help", "-h"])("prints help for %s", (flag) => {
    const result = run(flag);
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe(usage);
    expect(result.stderr).toBe("");
  });

  it.each([
    { args: [] },
    { args: ["project.pbxproj", bundle] },
    { args: ["project.pbxproj", bundle, team, ""] },
    { args: ["project.pbxproj", bundle, team, profile, "extra"] },
  ])("rejects invalid arguments $args", ({ args }) => {
    const result = run(...args);
    expect(result.status).toBe(2);
    expect(result.stderr.trim()).toBe(usage);
    expect(result.stdout).toBe("");
  });

  it("explains a missing project without a stack trace", () => {
    withProject((path) => {
      const result = run(`${path}.missing`, bundle, team, profile);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("Cannot read project:");
      expect(result.stderr).not.toContain("at readFileSync");
    });
  });

  it("explains an unmatched bundle without editing the project", () => {
    withProject((path) => {
      const result = run(path, "com.example.missing", team, profile);
      expect(result.status).toBe(1);
      expect(result.stderr.trim()).toBe(
        `ios-sign-project: No build configuration of ${path} has PRODUCT_BUNDLE_IDENTIFIER com.example.missing`,
      );
      expect(readFileSync(path, "utf8")).toBe(project);
    });
  });

  it("updates only the requested target", () => {
    withProject((path) => {
      const result = run(path, bundle, team, profile);
      expect(result.status).toBe(0);
      expect(result.stdout.trim()).toBe(
        `Manual App Store signing on 1 configurations of ${bundle}`,
      );
      const contents = readFileSync(path, "utf8");
      expect(contents).toContain(`DEVELOPMENT_TEAM = ${team};`);
      expect(contents).toContain(`PROVISIONING_PROFILE_SPECIFIER = "${profile}";`);
      expect(contents).toContain(
        "PRODUCT_BUNDLE_IDENTIFIER = com.example.other;\n  CODE_SIGN_STYLE = Automatic;",
      );
    });
  });
});
