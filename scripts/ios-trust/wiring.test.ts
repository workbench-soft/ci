import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";

it("the packaged Node action preserves default trust without tools or secret inputs", () => {
  const directory = mkdtempSync(join(tmpdir(), "ci-trust-action-"));
  try {
    const output = join(directory, "output");
    const log = execFileSync(process.execPath, ["actions/ios-trusted-root/index.mjs"], {
      encoding: "utf8",
      env: {
        ...process.env,
        INPUT_CERTIFICATES: "",
        INPUT_SHA256: "",
        INPUT_SIMULATOR: "",
        RUNNER_TEMP: directory,
        GITHUB_OUTPUT: output,
        GITHUB_STATE: join(directory, "state"),
      },
    });
    expect(readFileSync(output, "utf8")).toBe("configured=false\nca_bundle=\n");
    expect(log).toContain("Using standard certificate trust");
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

it("reusable simulator provisioning happens after erase/boot and before app launch", () => {
  const workflow = readFileSync(".github/workflows/ios-simulator.yml", "utf8");
  const provision = workflow.indexOf("- name: Provision independently approved simulator roots");
  expect(provision).toBeGreaterThan(workflow.indexOf('xcrun simctl erase "$udid"'));
  expect(provision).toBeGreaterThan(workflow.indexOf('xcrun simctl bootstatus "$udid" -b'));
  expect(provision).toBeLessThan(workflow.indexOf("- name: Install and launch the app"));
  expect(workflow.slice(provision)).toContain("simulator: ${{ env.SIM_UDID }}");
});
