import { execFileSync } from "node:child_process";
import { git } from "./source-lines-base.ts";

export const limit = 100;
const source =
  /\.(?:[cm]?[jt]sx?|rs|kt|kts|swift|java|py|go|cs|c|cpp|h|hpp|m|mm|sh|bash|ps1|rb|php|dart|vue|svelte|astro|css|scss|sass|less)$/i;
const external =
  /(?:^|\/)(?:node_modules|vendor|dist|coverage|\.next|\.expo|\.open-next|\.wrangler|target)(?:\/|$)/i;
const generated = /(?:\.generated\.|\.min\.|\.g\.dart$|\.pb\.go$|\.designer\.cs$)/i;
export type Blob = { sha: string; size: number };

export function tree(ref: string): Map<string, Blob> {
  const result = new Map<string, Blob>();
  for (const entry of git("ls-tree", "-rlz", "--full-tree", ref).split("\0")) {
    const tab = entry.indexOf("\t");
    if (tab < 0) continue;
    const [mode, kind, sha, size] = entry.slice(0, tab).split(/ +/);
    const path = entry.slice(tab + 1);
    if (
      (mode === "100644" || mode === "100755") &&
      kind === "blob" &&
      sha &&
      size &&
      source.test(path) &&
      !external.test(path) &&
      !generated.test(path)
    ) {
      result.set(path, { sha, size: Number(size) });
    }
  }
  return result;
}

export function countSourceLines(data: Uint8Array): number {
  let lines = 0;
  for (let i = 0; i < data.length; i++) {
    const byte = data[i];
    if (byte === 10 || byte === 13) {
      lines++;
      if (byte === 13 && data[i + 1] === 10) i++;
    }
  }
  const last = data[data.length - 1];
  return lines + Number(data.length > 0 && last !== 10 && last !== 13);
}

function readBatch(blobs: Blob[], counts: Map<string, number>): void {
  const data = execFileSync("git", ["cat-file", "--batch"], {
    input: `${blobs.map(({ sha }) => sha).join("\n")}\n`,
    maxBuffer: 128 * 1024 * 1024,
  });
  let cursor = 0;
  for (const { sha, size } of blobs) {
    const headerEnd = data.indexOf(10, cursor);
    const start = headerEnd + 1;
    const end = start + size;
    if (
      headerEnd < 0 ||
      data.toString("utf8", cursor, headerEnd) !== `${sha} blob ${size}` ||
      data[end] !== 10
    )
      throw new Error(`Source lines: invalid Git blob response for ${sha}`);
    counts.set(sha, countSourceLines(data.subarray(start, end)));
    cursor = end + 1;
  }
}

export function lineCounts(
  blobs: Iterable<Blob>,
  counts = new Map<string, number>(),
): Map<string, number> {
  const unique = new Map([...blobs].map((blob) => [blob.sha, blob]));
  let batch: Blob[] = [];
  let bytes = 0;
  for (const blob of unique.values()) {
    if (counts.has(blob.sha)) continue;
    if (batch.length && (bytes + blob.size > 8 * 1024 * 1024 || batch.length >= 1000)) {
      readBatch(batch, counts);
      batch = [];
      bytes = 0;
    }
    batch.push(blob);
    bytes += blob.size;
  }
  if (batch.length) readBatch(batch, counts);
  return counts;
}
