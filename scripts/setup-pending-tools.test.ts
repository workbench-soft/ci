import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const script = fileURLToPath(new URL("../actions/setup/pending-tools.ps1", import.meta.url));
const install = readFileSync(
  new URL("../actions/setup/install-tools.ps1", import.meta.url),
  "utf8",
);

it("drops installed tools under the install lock, before mise install", () => {
  const at = install.indexOf("pending-tools.ps1");
  expect(at).toBeGreaterThan(install.indexOf("$mutex.WaitOne"));
  expect(at).toBeLessThan(install.indexOf("& mise install @tools"));
});

const copy = (version: string, requested_version = version, installed = true) => [
  { version, requested_version, installed },
];

// A stand-in mise answers `mise ls --current --json` with these tools.
function pending(names: string[], exit = 0) {
  const temp = mkdtempSync(join(tmpdir(), "pending tools "));
  try {
    const tools = {
      ffmpeg: copy("9.0.2"),
      "github:bbqsrc/cargo-ndk": copy("4.1.2"),
      node: copy("24.24.0", "24"),
      ktlint: copy("1.8.0", "1.8.0", false),
      rust: copy("1.99.1"),
    };
    writeFileSync(join(temp, "tools.json"), JSON.stringify(tools));
    writeFileSync(
      join(temp, "mise.cmd"),
      `@echo off\r\ntype "%~dp0tools.json"\r\nexit /b ${exit}\r\n`,
    );
    const list = names.map((name) => `'${name}'`).join(",");
    const command = `& '${script}' -Tools @(${list}) 3>$null`;
    const args = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "RemoteSigned"];
    const result = spawnSync("powershell", [...args, "-Command", command], {
      env: { ...process.env, PATH: `${temp}${delimiter}${process.env.PATH}` },
      encoding: "utf8",
      timeout: 60_000,
    });
    return result.stdout.split(/\r?\n/).filter(Boolean);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

it.skipIf(process.platform !== "win32")(
  "leaves out tools installed at their exact pin",
  { timeout: 70_000 },
  () => {
    expect(pending(["ffmpeg", "github:bbqsrc/cargo-ndk"])).toEqual([]);
  },
);

it.skipIf(process.platform !== "win32")(
  "keeps missing, loose, unpinned and rust tools",
  { timeout: 70_000 },
  () => {
    const kept = ["node", "ktlint", "rust", "zig", "node@24.22.2"];
    expect(pending(["ffmpeg", ...kept])).toEqual(kept);
  },
);

it.skipIf(process.platform !== "win32")(
  "keeps each tool when mise ls fails",
  { timeout: 70_000 },
  () => {
    expect(pending(["ffmpeg", "node"], 1)).toEqual(["ffmpeg", "node"]);
  },
);
