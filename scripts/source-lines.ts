import { parseArgs } from "node:util";
import { resolveBase } from "./source-lines-base.ts";
import { type Blob, limit, lineCounts, tree } from "./source-lines-tree.ts";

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
const changed = [...head].filter(([path, blob]) => previous.get(path)?.sha !== blob.sha);
function countFor(blob: Blob, counts: Map<string, number>): number {
  const count = counts.get(blob.sha);
  if (count === undefined) throw new Error(`Source lines: missing count for ${blob.sha}`);
  return count;
}

const counts = lineCounts(changed.map(([, blob]) => blob));
const oversized = changed.filter(([, blob]) => countFor(blob, counts) > limit);
// Git blobs are immutable: reuse counts when a baseline blob also occurs in HEAD.
const beforeCounts = lineCounts(
  oversized.flatMap(([path]) => {
    const old = previous.get(path);
    return old ? [old] : [];
  }),
  counts,
);
const violations = oversized.flatMap(([path, blob]) => {
  const count = countFor(blob, counts);
  const old = previous.get(path);
  const before = old ? countFor(old, beforeCounts) : 0;
  if (before > limit && count <= before) return [];
  return [{ path, lines: count, previously: before }];
});

if (values.json) {
  console.log(
    JSON.stringify({
      mode: strict ? "strict" : "ratchet",
      total: head.size,
      checked: changed.length,
      limit,
      violations,
      excessLines: violations.reduce((sum, file) => sum + file.lines - limit, 0),
    }),
  );
} else {
  for (const { path, lines, previously } of violations)
    console.error(
      `${JSON.stringify(path)}: ${lines} lines (limit ${limit}, previously ${previously}); split by responsibility.`,
    );
  console.log(
    `Source lines (${strict ? "strict" : "ratchet"}): ${changed.length} modules checked, ${violations.length} violations.`,
  );
}
if (violations.length) process.exitCode = 1;
