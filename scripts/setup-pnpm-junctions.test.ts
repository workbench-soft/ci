import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

// NODE_OPTIONS reads a backslash inside quotes as an escape, so the path takes forward slashes,
// as cygpath -m gives the action.
const preload = fileURLToPath(
  new URL("../actions/setup/pnpm-junctions.cjs", import.meta.url),
).replaceAll("\\", "/");
const action = readFileSync(new URL("../actions/setup/action.yml", import.meta.url), "utf8");
const prepare = readFileSync(new URL("../actions/setup/prepare-pnpm.sh", import.meta.url), "utf8");

it("loads the junction preload for every Node process of a Windows job", () => {
  expect(prepare).toContain("$GITHUB_ACTION_PATH/pnpm-junctions.cjs");
  expect(prepare).toContain('NODE_OPTIONS="--require \\"$preload\\" ${NODE_OPTIONS:-}"');
  expect(prepare).toContain('echo "node_options<<$delimiter"');
  expect(prepare).toContain('} >>"$GITHUB_OUTPUT"');
  expect(prepare).not.toContain("NODE_OPTIONS<<");
  expect(action).toContain("value: ${{ steps.prepare-windows-pnpm.outputs.node_options }}");
  expect(action).toContain("id: prepare-windows-pnpm");
  const nodeOptions = [
    "NODE_OPTIONS: ${{ runner.os == 'Windows' && ",
    "steps.prepare-windows-pnpm.outputs.node_options || env.NODE_OPTIONS }}",
  ].join("");
  expect(action).toContain(nodeOptions);
});

it("prepares pnpm for nested installs even when the root install is disabled", () => {
  const setup = action.indexOf("name: Prepare Windows pnpm environment for nested installs");
  const rootInstall = action.indexOf("- if: inputs.pnpm-install == 'true'");
  expect(setup).toBeGreaterThan(-1);
  expect(setup).toBeLessThan(rootInstall);
  expect(action.slice(setup, rootInstall)).toContain('bash "$GITHUB_ACTION_PATH/prepare-pnpm.sh"');
  expect(prepare).toContain('echo "pnpm_config_store_dir=$store"');
  expect(prepare).toContain('echo "pnpm_config_package_import_method=copy"');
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
