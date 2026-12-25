import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const script = fileURLToPath(new URL("../actions/setup/refresh-linked-tools.ps1", import.meta.url));
const install = readFileSync(
  new URL("../actions/setup/install-tools.ps1", import.meta.url),
  "utf8",
);

it("replaces old npm tools under the install lock, before mise install", () => {
  const at = install.indexOf("refresh-linked-tools.ps1");
  expect(at).toBeGreaterThan(install.indexOf("$mutex.WaitOne"));
  expect(at).toBeLessThan(install.indexOf("& mise install @tools"));
});

// A stand-in mise lists one linked npm tool, one plain one and node, and logs each install.
function run(exit: number) {
  const temp = mkdtempSync(join(tmpdir(), "linked tools "));
  try {
    const at = (name: string) => join(temp, name);
    mkdirSync(join(at("old"), "node_modules", ".mise"), { recursive: true });
    mkdirSync(join(at("plain"), "node_modules"), { recursive: true });
    const tools = {
      "npm:typescript": [{ version: "7.0.2", install_path: at("old") }],
      "npm:oxfmt": [{ version: "0.75.0", install_path: at("plain") }],
      node: [{ version: "24.24.0", install_path: at("old") }],
    };
    writeFileSync(at("tools.json"), JSON.stringify(tools));
    writeFileSync(at("log.txt"), "");
    const lines = [
      "@echo off",
      'if "%1 %2"=="ls --installed" (type "%~dp0tools.json" & exit /b 0)',
      'echo %*>>"%~dp0log.txt"',
      `exit /b ${exit}`,
    ];
    writeFileSync(at("mise.cmd"), lines.join("\r\n"));
    const args = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "RemoteSigned"];
    const result = spawnSync("powershell", [...args, "-File", script, "-Elevated"], {
      env: { ...process.env, PATH: `${temp}${delimiter}${process.env.PATH}` },
      encoding: "utf8",
      timeout: 60_000,
    });
    return { ...result, log: readFileSync(at("log.txt"), "utf8").trim() };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

it.skipIf(process.platform !== "win32")(
  "installs only the linked npm tool again",
  () => {
    const { status, log } = run(0);
    expect(status).toBe(0);
    expect(log).toBe("install --force npm:typescript@7.0.2");
  },
  70_000,
);

it.skipIf(process.platform !== "win32")(
  "warns and goes on when the install fails",
  () => {
    const { stdout, status } = run(1);
    expect(status).toBe(0);
    expect(stdout).toContain("::warning::npm:typescript@7.0.2 was not replaced");
  },
  70_000,
);
