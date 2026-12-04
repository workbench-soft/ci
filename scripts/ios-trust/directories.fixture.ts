import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach } from "vitest";

const directories: string[] = [];
export const temp = () => {
  const path = mkdtempSync(join(tmpdir(), "ci-trust-test-"));
  directories.push(path);
  return path;
};
afterEach(() => {
  for (const directory of directories.splice(0))
    rmSync(directory, { recursive: true, force: true });
});
