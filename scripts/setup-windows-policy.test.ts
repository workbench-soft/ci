import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

const path = new URL("../actions/setup/action.yml", import.meta.url);
const action = readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const step = action.split("- name: Install the tools, one job at a time on the PC")[1] ?? "";
const windows = step.split("- name: Install the tools\n")[0] ?? "";
const script = new URL("../actions/setup/install-tools.ps1", import.meta.url);
const install = readFileSync(script, "utf8");
const shell = windows.match(/^\s+shell: (.*)\r?$/m)?.[1]?.trim();
const expected = 'powershell -NoProfile -NonInteractive -ExecutionPolicy RemoteSigned -File "{0}"';

it("scopes Windows script policy and retains the install mutex", () => {
  expect(shell).toBe(expected);
  expect(windows).toContain("runner.os == 'Windows'");
  expect(windows).toContain("install-tools.ps1");
  expect(install).toContain("$ErrorActionPreference = 'Stop'");
  expect(install).toContain("Global\\WorkbenchSoftMiseInstall");
  expect(install).toContain("$mutex.ReleaseMutex()");
  expect(install).toContain("$mutex.Dispose()");
  expect(install).toContain("if ($LASTEXITCODE -ne 0)");
  expect(windows + install).not.toMatch(/Set-ExecutionPolicy|Bypass|Unrestricted/);
});

it("checks the selected Node and pnpm binaries before waiting for the install mutex", () => {
  expect(install).toContain("mise which $tool");
  expect(install).toContain("Test-Path -LiteralPath $resolved -PathType Leaf");
  expect(install).toContain("$tools.Count -gt 0");
  expect(install.indexOf("if ($ready)")).toBeLessThan(install.indexOf("$mutex.WaitOne"));
  expect(install).toContain("mise install @tools");
});

it.skipIf(process.platform !== "win32")(
  "runs under a restricted parent policy",
  () => {
    const temp = mkdtempSync(join(tmpdir(), "ci setup policy "));
    try {
      const path = join(temp, "runner step.ps1");
      writeFileSync(path, "Get-ExecutionPolicy -Scope Process\nexit 17\n");
      expect(shell).toBe(expected);
      const result = spawnSync(
        "powershell",
        ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "RemoteSigned", "-File", path],
        {
          env: { ...process.env, PSExecutionPolicyPreference: "Restricted" },
          encoding: "utf8",
          timeout: 30_000,
        },
      );
      expect(result.error).toBeUndefined();
      expect(result.status).toBe(17);
      expect(result.stdout.trim()).toBe("RemoteSigned");
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  },
  60_000,
);

it("keeps the npm installer selection for caller steps", () => {
  const firstStep = action.split("- uses: jdx/mise-action@")[0] ?? "";
  expect(firstStep).toContain(
    'run: printf \'%s\\n\' "MISE_SHIMS_DIR=$RUNNER_TEMP/mise-shims" "MISE_NPM_PACKAGE_MANAGER=npm" >> "$GITHUB_ENV"',
  );
});
