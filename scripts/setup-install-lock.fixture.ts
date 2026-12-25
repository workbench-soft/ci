import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("../actions/setup/install-tools.ps1", import.meta.url));

// ping is the wait that works without a console. "broken" stands for a download that fails.
const mise = [
  "@echo off",
  'if "%1"=="ls" (echo {}& exit /b 0)',
  'echo start %2>>"%~dp0log.txt"',
  'if "%2"=="slow" ping -n 60 127.0.0.1 >nul',
  "ping -n 2 127.0.0.1 >nul",
  'echo end %2>>"%~dp0log.txt"',
  'if "%2"=="broken" exit /b 1',
  "exit /b 0",
].join("\r\n");

export type Job = { pid: number; done: Promise<{ status: number | null; output: string }> };

/** A private lock and a stand-in mise, so the test leaves the CI jobs of this PC alone. */
export function setup() {
  const temp = mkdtempSync(join(tmpdir(), "install lock "));
  const lock = `Local\\ci-test-${randomUUID()}`;
  const pids: number[] = [];
  writeFileSync(join(temp, "mise.cmd"), mise);
  writeFileSync(join(temp, "log.txt"), "");
  const log = () =>
    readFileSync(join(temp, "log.txt"), "utf8")
      .trim()
      .split(/\s*\r?\n/);
  const kill = (pid: number) => spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"]);

  function start(tool: string, limitSeconds = 40): Job {
    const flags = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "RemoteSigned"];
    const args = [...flags, "-File", script, "-LockName", lock, "-LimitSeconds", `${limitSeconds}`];
    const child = spawn("powershell", args, {
      env: {
        ...process.env,
        PATH: `${temp}${delimiter}${process.env.PATH}`,
        MISE_INSTALL_ARGS: tool,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    const done = new Promise<{ status: number | null; output: string }>((resolve) => {
      child.on("close", (status) => resolve({ status, output }));
    });
    pids.push(child.pid ?? 0);
    return { pid: child.pid ?? 0, done };
  }

  async function logged(line: string) {
    for (let i = 0; i < 200 && !log().includes(line); i++) await sleep(100);
  }

  function clean() {
    for (const pid of pids) kill(pid);
    rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
  return { start, log, logged, kill, clean };
}
