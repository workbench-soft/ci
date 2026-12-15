import { parseArgs } from "node:util";
import { resolveBase } from "./source-lines-base.ts";
import { auditSourceLines } from "./source-lines-policy.ts";
import { type Blob, lineCounts, tree } from "./source-lines-tree.ts";

const { values } = parseArgs({
  options: {
    base: { type: "string" },
    all: { type: "boolean" },
    json: { type: "boolean" },
  },
});
const strict = values.all || process.env.SOURCE_LINES_STRICT === "true";
const head = tree("HEAD");
const base = strict ? undefined : resolveBase(values.base);
const previous = base ? tree(base) : new Map<string, Blob>();
const audit = auditSourceLines(head, previous, lineCounts);
const { checked, limit, violations } = audit;

if (values.json) {
  console.log(JSON.stringify({ mode: strict ? "strict" : "ratchet", ...audit }));
} else {
  for (const { path, lines, previously } of violations)
    console.error(
      `${JSON.stringify(path)}: ${lines} lines (limit ${limit}, previously ${previously}); split by responsibility.`,
    );
  console.log(
    `Source lines (${strict ? "strict" : "ratchet"}): ${checked} modules checked, ${violations.length} violations.`,
  );
}
if (violations.length) process.exitCode = 1;
