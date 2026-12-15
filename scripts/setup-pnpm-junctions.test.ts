import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

// NODE_OPTIONS reads a backslash inside quotes as an escape, so the path takes forward slashes,
// as cygpath -m gives the action.
const preload = fileURLToPath(
  new URL("../actions/setup/pnpm-junctions.cjs", import.meta.url),
).replaceAll("\\", "/");
const action = readFileSync(new URL("../actions/setup/action.yml", import.meta.url), "utf8");
const prepare = readFileSync(new URL("../actions/setup/prepare-pnpm.sh", import.meta.url), "utf8");
const preparePath = fileURLToPath(new URL("../actions/setup/prepare-pnpm.sh", import.meta.url));

it("loads the junction preload for every Node process of a Windows job", () => {
  expect(prepare).toContain("$GITHUB_ACTION_PATH/pnpm-junctions.cjs");
  expect(prepare).toContain('NODE_OPTIONS="--require \\"$preload\\" ${NODE_OPTIONS:-}"');
  expect(prepare).toContain('echo "NODE_OPTIONS=$NODE_OPTIONS" >> "$GITHUB_ENV"');
  expect(prepare).not.toContain("\\${NODE_OPTIONS:-}");
});

it.skipIf(process.platform === "win32")(
  "exports the private store and preserves existing Node options",
  () => {
    const temp = mkdtempSync(join(tmpdir(), "ci-pnpm-env-"));
    try {
      const bin = join(temp, "bin");
      const actionPath = join(temp, "action");
      const envFile = join(temp, "github-env");
      mkdirSync(bin);
      mkdirSync(actionPath);
      writeFileSync(
        join(bin, "cygpath"),
        "#!/usr/bin/env bash\nif [ \"$1\" = \"-w\" ]; then printf '%s' 'C:\\ci\\4'; else printf '%s' \"$2\"; fi\n",
      );
      chmodSync(join(bin, "cygpath"), 0o755);
      const result = spawnSync("bash", [preparePath], {
        encoding: "utf8",
        timeout: 30_000,
        env: {
          ...process.env,
          PATH: `${bin}${delimiter}${process.env.PATH ?? ""}`,
          RUNNER_WORKSPACE: "/ci/4/workspace/repo",
          GITHUB_ACTION_PATH: actionPath,
          GITHUB_ENV: envFile,
          NODE_OPTIONS: "--trace-warnings",
        },
      });
      expect(result.status).toBe(0);
      const output = readFileSync(envFile, "utf8");
      expect(output).toContain("pnpm_config_store_dir=C:\\ci\\4\\_pnpm-store");
      expect(output).toContain("pnpm_config_package_import_method=copy");
      expect(output).toContain(
        `NODE_OPTIONS=--require "${join(actionPath, "pnpm-junctions.cjs")}" --trace-warnings`,
      );
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  },
);

it("prepares pnpm for nested installs even when the root install is disabled", () => {
  const setup = action.indexOf("name: Prepare Windows pnpm environment for nested installs");
  const rootInstall = action.indexOf("- if: inputs.pnpm-install == 'true'");
  expect(setup).toBeGreaterThan(-1);
  expect(setup).toBeLessThan(rootInstall);
  expect(action.slice(setup, rootInstall)).toContain('bash "$GITHUB_ACTION_PATH/prepare-pnpm.sh"');
  expect(prepare).toContain('echo "pnpm_config_store_dir=$store" >> "$GITHUB_ENV"');
  expect(prepare).toContain('echo "pnpm_config_package_import_method=copy" >> "$GITHUB_ENV"');
});

// pnpm imports symlinkSync and promises from "fs" as ESM, so the probe does the same.
const probe = `
import { promises, symlink, symlinkSync, readlinkSync } from "node:fs";
const kind = (link) => (/^[A-Za-z]:\\\\/.test(readlinkSync(link)) ? "junction" : "symlink");
symlinkSync("target", "sync", "dir");
await promises.symlink("target", "promise", "dir");
await new Promise((done, fail) => symlink("target", "callback", (error) => (error ? fail(error) : done())));
console.log(["sync", "promise", "callback"].map(kind).join(","));
`;

it.skipIf(process.platform !== "win32")("turns each directory link into a junction", () => {
  const temp = mkdtempSync(join(tmpdir(), "ci pnpm junctions "));
  try {
    mkdirSync(join(temp, "target"));
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", probe], {
      cwd: temp,
      env: { ...process.env, NODE_OPTIONS: `--require "${preload}"` },
      encoding: "utf8",
      timeout: 30_000,
    });
    expect(result.stderr).toBe("");
    expect(result.stdout.trim()).toBe("junction,junction,junction");
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
