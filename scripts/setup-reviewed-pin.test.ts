import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const reviewed = "da9b5f5430e10b8fa536ce980474e22c8ff6451f";

for (const action of ["affected", "source-lines"]) {
  it(`${action} uses the same immutable reviewed setup revision`, () => {
    const path = new URL(`../actions/${action}/action.yml`, import.meta.url);
    const source = readFileSync(path, "utf8");
    expect(source.match(/workbench-soft\/ci\/actions\/setup@([^\s]+)/)?.[1]).toBe(reviewed);
  });
}
