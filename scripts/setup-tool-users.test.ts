import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../actions/setup/refresh-linked-tools.ps1", import.meta.url));

describe.skipIf(process.platform !== "win32")("a tool that another job runs", () => {
  let temp = "";
  let tool = "";
  beforeEach(() => {
    temp = mkdtempSync(join(tmpdir(), "tool users "));
    tool = join(temp, "npm-demo", "1.0.0");
    mkdirSync(join(tool, "node_modules", ".mise"), { recursive: true });
    writeFileSync(join(tool, "cli.mjs"), "console.log('ready'); setTimeout(() => {}, 60_000);");
    writeFileSync(join(temp, "log.txt"), "");
    const list = { "npm:demo": [{ version: "1.0.0", install_path: tool }] };
    writeFileSync(join(temp, "tools.json"), JSON.stringify(list));
    const mise = [
      "@echo off",
      'if "%1"=="ls" (type "%~dp0tools.json" & exit /b 0)',
      'echo %*>>"%~dp0log.txt"',
    ];
    writeFileSync(join(temp, "mise.cmd"), mise.join("\r\n"));
  });
  afterEach(() => rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }));

  function refresh() {
    const flags = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "RemoteSigned"];
    const { stdout } = spawnSync("powershell", [...flags, "-File", script, "-Elevated"], {
      env: { ...process.env, PATH: `${temp}${delimiter}${process.env.PATH}` },
      encoding: "utf8",
      timeout: 60_000,
    });
    return { stdout, log: readFileSync(join(temp, "log.txt"), "utf8").trim() };
  }

  it.each(["script", "program"])(
    "stays whole while its %s runs",
    async (kind) => {
      const own = join(tool, "demo.exe");
      if (kind === "program") copyFileSync(process.execPath, own);
      // Forward slashes, as Git Bash steps write them.
      const args =
        kind === "script"
          ? [join(tool, "cli.mjs").replaceAll("\\", "/")]
          : ["-e", "console.log(1);setTimeout(()=>{},6e4)"];
      const user = spawn(kind === "script" ? process.execPath : own, args);
      try {
        await once(user.stdout, "data");
        const { stdout, log } = refresh();
        expect(stdout).toMatch(
          /::warning::npm:demo@1\.0\.0 stays as it is, in use by (node|demo)\.exe \(\d+\)/,
        );
        expect(log).toBe("");
      } finally {
        user.kill();
        await once(user, "close");
      }
      expect(refresh().log).toBe("install --force npm:demo@1.0.0");
    },
    130_000,
  );
});
