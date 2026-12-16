import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const workflow = readFileSync(".github/workflows/ios-simulator.yml", "utf8");
function expression(step: string, key: string): string {
  const block = workflow.split(`      - name: ${step}\n`)[1]?.split("\n      - ")[0];
  const line = block?.match(new RegExp(`^        ${key}: (.+)$`, "m"))?.[1];
  if (!line) throw new Error(`Missing ${key} on ${step}`);
  return line.replace(/^\$\{\{\s*|\s*\}\}$/g, "");
}

// Interpret the boolean subset used by these workflow conditions without executing code.
function evaluate(condition: string, values: Record<string, boolean | string>): boolean {
  function value(source: string): boolean | string {
    if (source.startsWith("!")) return !value(source.slice(1));
    if (source in values) return values[source]!;
    const literal = /^'([^']*)'$/.exec(source);
    if (literal) return literal[1]!;
    throw new Error(`Unsupported expression value: ${source}`);
  }
  return condition.split(" && ").every((term) => {
    const comparison = /^(.+?) (==|!=) (.+)$/.exec(term);
    if (!comparison) return Boolean(value(term));
    const equal = value(comparison[1]!) === value(comparison[3]!);
    return comparison[2] === "==" ? equal : !equal;
  });
}

test.each([true, false])(
  "release-triggered simulator runs still report flow failures with flows_gate=%s",
  (gate) => {
    const values = { "inputs.flows_gate": gate, "inputs.upload": true };
    expect(evaluate(expression("Run the Maestro flows", "continue-on-error"), values)).toBe(false);
  },
);

test("diagnostic continuation remains opt-in and does not permit publication", () => {
  const values = { "inputs.flows_gate": false, "inputs.upload": false };
  expect(evaluate(expression("Run the Maestro flows", "continue-on-error"), values)).toBe(true);
  expect(
    evaluate(expression("Run the Maestro flows", "continue-on-error"), {
      ...values,
      "inputs.flows_gate": true,
    }),
  ).toBe(false);
});

test("signed device uploads have their own job without a simulator dependency", () => {
  const upload = workflow.split(/^  upload:\n/m)[1];
  expect(upload).toMatch(/^    if: inputs.upload$/m);
  expect(upload).not.toMatch(/^    needs:/m);
  expect(upload).not.toContain("steps.maestro");
  expect(upload).toContain("uses: workbench-soft/ci/actions/ios-upload@main");
  expect(upload).toContain("dist_cert_password: ${{ secrets.APPLE_DIST_CERT_PASSWORD }}");
  expect(upload).toContain("- *ios-project-paths");
});

test.each(["success", "failure", "cancelled", "skipped"])(
  "%s flows only control the screenshots they generate",
  (outcome) => {
    for (const shots of ["", "purchase"]) {
      const values = {
        "inputs.iap_review_shots": shots,
        "inputs.app_store_shots": shots,
        "steps.maestro.outcome": outcome,
      };
      expect(evaluate(expression("Upload the purchase review screenshots", "if"), values)).toBe(
        shots !== "" && outcome === "success",
      );
      expect(evaluate(expression("Upload the store screenshots", "if"), values)).toBe(
        shots !== "" && outcome === "success",
      );
    }
  },
);

test("the signed archive passes the store privacy check before export and upload", () => {
  const action = readFileSync("actions/ios-upload/action.yml", "utf8");
  const archive = action.indexOf('archive > "$work/archive.log"');
  const privacy = action.indexOf("ios-check-archive-privacy.sh");
  const exportArchive = action.indexOf("xcodebuild -exportArchive");
  expect(archive).toBeGreaterThan(0);
  expect(privacy).toBeGreaterThan(archive);
  expect(exportArchive).toBeGreaterThan(privacy);
});
