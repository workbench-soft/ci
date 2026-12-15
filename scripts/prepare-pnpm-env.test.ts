import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const preparePath = fileURLToPath(new URL("../actions/setup/prepare-pnpm.sh", import.meta.url));

it.skipIf(process.platform === "win32")("preserves multi-line NODE_OPTIONS in GITHUB_ENV", () => {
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
        PATH: bin + delimiter + (process.env.PATH ?? ""),
        RUNNER_WORKSPACE: "/ci/4/workspace/repo",
        GITHUB_ACTION_PATH: actionPath,
        GITHUB_ENV: envFile,
        NODE_OPTIONS: "--trace-warnings\n--no-warnings",
      },
    });
    expect(result.status).toBe(0);
    const output = readFileSync(envFile, "utf8");
    expect(output).toContain("pnpm_config_store_dir=C:\\ci\\4\\_pnpm-store");
    expect(output).toContain("pnpm_config_package_import_method=copy");
    const block = output.match(/NODE_OPTIONS<<([^\r\n]+)\r?\n([\s\S]*?)\r?\n\1\r?\n/);
    expect(block?.[2]).toBe(
      '--require "' + join(actionPath, "pnpm-junctions.cjs") + '" --trace-warnings\n--no-warnings',
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

it.skipIf(process.platform === "win32")("skips restricted NODE_OPTIONS when the hoisted linker is selected", () => {
  const temp = mkdtempSync(join(tmpdir(), "ci-pnpm-hoisted-"));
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
        PATH: bin + delimiter + (process.env.PATH ?? ""),
        RUNNER_WORKSPACE: "/ci/4/workspace/repo",
        GITHUB_ACTION_PATH: actionPath,
        GITHUB_ENV: envFile,
        pnpm_config_node_linker: "hoisted",
      },
    });
    expect(result.status).toBe(0);
    const output = readFileSync(envFile, "utf8");
    expect(output).toContain("pnpm_config_store_dir=C:\\ci\\4\\_pnpm-store");
    expect(output).toContain("pnpm_config_package_import_method=copy");
    expect(output).not.toContain("NODE_OPTIONS<<");
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});
