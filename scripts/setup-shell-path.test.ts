import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

const file = new URL("../actions/setup/action.yml", import.meta.url);
const action = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const name = "- name: Put the shells ahead of the mise folders\n";
const step = action.split(name)[1]?.split("\n    - ")[0] ?? "";
const shell = step.match(/^\s+shell: (\S+)/m)?.[1] ?? "";
const script = (step.split("run: |\n")[1] ?? "").replaceAll(/^ {8}/gm, "");

it("runs right after mise-action, before a step that looks for a shell", () => {
  const at = action.indexOf(name);
  expect(at).toBeGreaterThan(action.indexOf("- uses: jdx/mise-action@"));
  expect(at).toBeLessThan(action.indexOf("- name: Install the tools, one job at a time on the PC"));
});

it("starts PowerShell by its full path, which the runner doesn't look up", () => {
  expect(shell).toBe(String.raw`C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe`);
});

it.skipIf(process.platform !== "win32")(
  "adds the folders of PowerShell and bash to the job's path",
  () => {
    const temp = mkdtempSync(join(tmpdir(), "ci shell path "));
    try {
      const path = join(temp, "step.ps1");
      const added = join(temp, "path.txt");
      writeFileSync(path, script);
      writeFileSync(added, "C:\\before\n");
      const args = [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "RemoteSigned",
        "-File",
        path,
      ];
      const result = spawnSync(shell, args, {
        env: { ...process.env, GITHUB_PATH: added },
        encoding: "utf8",
        timeout: 60_000,
      });
      expect(result.stderr).toBe("");
      expect(result.status).toBe(0);
      const folders = readFileSync(added, "utf8").trimEnd().split("\n");
      expect(folders.map((folder) => folder.toLowerCase())).toEqual([
        "c:\\before",
        "c:\\windows\\system32\\windowspowershell\\v1.0",
        "c:\\program files\\git\\bin",
      ]);
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  },
  60_000,
);
