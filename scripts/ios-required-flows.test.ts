import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";

const workflow = readFileSync(".github/workflows/ios-simulator.yml", "utf8");
const publication =
  "inputs.upload || inputs.iap_review_shots != '' || inputs.app_store_shots != ''";

function step(name: string): string {
  const block = workflow.split(`      - name: ${name}\n`)[1]?.split("\n      - ")[0];
  if (!block) throw new Error(`Missing step: ${name}`);
  return block;
}

function folderGuard(name: string): string {
  const guard = step(name).match(
    /^          if \[ ! -d "\$FLOWS" \]; then\n[\s\S]*?^          fi$/m,
  );
  if (!guard) throw new Error(`Missing folder guard: ${name}`);
  return guard[0];
}

function checkGuard(name: string, present: boolean, required: boolean): number | null {
  const root = mkdtempSync(join(tmpdir(), "ios-required-flows-"));
  try {
    const flows = join(root, "maestro");
    if (present) mkdirSync(flows);
    const result = spawnSync("bash", ["-c", `${folderGuard(name)}\nexit 42`], {
      env: { ...process.env, FLOWS: flows, REQUIRE_FLOWS: String(required) },
      encoding: "utf8",
    });
    if (result.error) throw result.error;
    return result.status;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("requested publication checks the flows folder before the expensive simulator job", () => {
  expect(step("Check required Maestro flows")).toContain(`if: ${publication}`);
  expect(step("Check required Maestro flows")).toContain(
    "working-directory: ${{ inputs.app_dir }}",
  );
  expect(workflow.indexOf("Check required Maestro flows")).toBeLessThan(
    workflow.indexOf("  simulator:"),
  );
  expect(workflow).toContain("    needs: ios-check");
  expect(checkGuard("Check required Maestro flows", false, true)).toBe(1);
  expect(checkGuard("Check required Maestro flows", true, true)).toBe(42);
});

test("the runtime guard fails closed for publication but allows launch-only diagnostics", () => {
  expect(step("Run the Maestro flows")).toContain("REQUIRE_FLOWS: ${{ " + publication + " }}");
  expect(checkGuard("Run the Maestro flows", false, true)).toBe(1);
  expect(checkGuard("Run the Maestro flows", false, false)).toBe(0);
  expect(checkGuard("Run the Maestro flows", true, true)).toBe(42);
});
