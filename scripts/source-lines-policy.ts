import { type Blob, limit } from "./source-lines-tree.ts";

type ReadCounts = (blobs: Iterable<Blob>, counts?: Map<string, number>) => Map<string, number>;

function countFor(blob: Blob, counts: Map<string, number>): number {
  const count = counts.get(blob.sha);
  if (count === undefined) throw new Error(`Source lines: missing count for ${blob.sha}`);
  return count;
}

/** Evaluate the ratchet independently of Git access and CLI output. */
export function auditSourceLines(
  head: ReadonlyMap<string, Blob>,
  previous: ReadonlyMap<string, Blob>,
  readCounts: ReadCounts,
) {
  const changed = [...head].filter(([path, blob]) => previous.get(path)?.sha !== blob.sha);
  const counts = readCounts(changed.map(([, blob]) => blob));
  const oversized = changed.filter(([, blob]) => countFor(blob, counts) > limit);
  // Git blobs are immutable: reuse counts when a baseline blob also occurs in HEAD.
  const beforeCounts = readCounts(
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
  return {
    total: head.size,
    checked: changed.length,
    limit,
    violations,
    excessLines: violations.reduce((sum, file) => sum + file.lines - limit, 0),
  };
}
