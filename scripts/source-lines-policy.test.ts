import { expect, test } from "vitest";
import { auditSourceLines } from "./source-lines-policy.ts";
import type { Blob } from "./source-lines-tree.ts";

const blob = (sha: string, lines: number): Blob => ({ sha, size: lines });
const reader = (blobs: Iterable<Blob>, counts = new Map<string, number>()) => {
  for (const { sha, size } of blobs) if (!counts.has(sha)) counts.set(sha, size);
  return counts;
};

test("ratchet checks changed modules and rejects growth or new debt", () => {
  const stable = blob("stable", 120);
  const previous = new Map([
    ["stable.ts", stable],
    ["shrink.ts", blob("old-shrink", 130)],
    ["grow.ts", blob("old-grow", 110)],
    ["deleted.ts", blob("old-deleted", 150)],
  ]);
  const head = new Map([
    ["stable.ts", stable],
    ["shrink.ts", blob("new-shrink", 120)],
    ["grow.ts", blob("new-grow", 111)],
    ["new.ts", blob("new", 101)],
    ["exact.ts", blob("exact", 100)],
  ]);
  expect(auditSourceLines(head, previous, reader)).toEqual({
    total: 5,
    checked: 4,
    limit: 100,
    violations: [
      { path: "grow.ts", lines: 111, previously: 110 },
      { path: "new.ts", lines: 101, previously: 0 },
    ],
    excessLines: 12,
  });
});

test("strict audit counts every oversized module against an empty baseline", () => {
  const head = new Map([["legacy.ts", blob("legacy", 120)]]);
  expect(auditSourceLines(head, new Map(), reader).violations).toEqual([
    { path: "legacy.ts", lines: 120, previously: 0 },
  ]);
});

test("missing blob counts fail closed", () => {
  const head = new Map([["new.ts", blob("new", 101)]]);
  expect(() => auditSourceLines(head, new Map(), () => new Map())).toThrow(
    "Source lines: missing count for new",
  );
});
