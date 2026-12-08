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

test.each([true, false])("an upload cannot ignore a flow failure with flows_gate=%s", (gate) => {
  const values = { "inputs.flows_gate": gate, "inputs.upload": true };
  expect(evaluate(expression("Run the Maestro flows", "continue-on-error"), values)).toBe(false);
});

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

test.each(["failure", "cancelled", "skipped"])(
  "%s flows never upload builds or review shots",
  (outcome) => {
    const values = {
      "inputs.upload": true,
      "inputs.iap_review_shots": "purchase",
      "steps.maestro.outcome": outcome,
    };
    expect(evaluate(expression("Upload to App Store Connect", "if"), values)).toBe(false);
    expect(evaluate(expression("Upload the purchase review screenshots", "if"), values)).toBe(
      false,
    );
  },
);

test("successful flows permit the requested uploads only", () => {
  const values = { "inputs.upload": true, "steps.maestro.outcome": "success" };
  expect(evaluate(expression("Upload to App Store Connect", "if"), values)).toBe(true);
  expect(
    evaluate(expression("Upload to App Store Connect", "if"), {
      ...values,
      "inputs.upload": false,
    }),
  ).toBe(false);
});

test.each(["success", "failure", "cancelled", "skipped"])(
  "%s flows respect independent build and purchase screenshot requests",
  (outcome) => {
    for (const upload of [false, true]) {
      for (const shots of ["", "purchase"]) {
        const values = {
          "inputs.upload": upload,
          "inputs.iap_review_shots": shots,
          "steps.maestro.outcome": outcome,
        };
        expect(evaluate(expression("Upload to App Store Connect", "if"), values)).toBe(
          upload && outcome === "success",
        );
        expect(evaluate(expression("Upload the purchase review screenshots", "if"), values)).toBe(
          shots !== "" && outcome === "success",
        );
      }
    }
  },
);
