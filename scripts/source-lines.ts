import { parseArgs } from "node:util";
import { git, resolveBase } from "./source-lines-base.ts";

const limit = 100;
const source =
  /\.(?:[cm]?[jt]sx?|rs|kt|kts|swift|java|py|go|cs|c|cpp|h|hpp|m|mm|sh|bash|ps1|rb|php|dart|vue|svelte|astro|css|scss|sass|less)$/i;
const external =
  /(?:^|\/)(?:node_modules|vendor|dist|coverage|\.next|\.expo|\.open-next|\.wrangler|target)(?:\/|$)/i;
const generated = /(?:\.generated\.|\.min\.|\.g\.dart$|\.pb\.go$|\.designer\.cs$)/i;

function tree(ref: string): Map<string, string> {
  const result = new Map<string, string>();
  for (const entry of git("ls-tree", "-rz", "--full-tree", ref).split("\0")) {
    const tab = entry.indexOf("\t");
    if (tab < 0) continue;
    const [mode, kind, sha] = entry.slice(0, tab).split(" ");
    const path = entry.slice(tab + 1);
    if (
      (mode === "100644" || mode === "100755") &&
      kind === "blob" &&
      sha &&
      source.test(path) &&
      !external.test(path) &&
      !generated.test(path)
    ) {
      result.set(path, sha);
    }
  }
  return result;
}

function lines(sha: string): number {
  const text = git("cat-file", "blob", sha);
  if (!text) return 0;
  return text.split(/\r\n|\n|\r/).length - Number(/[\r\n]$/.test(text));
}

const { values } = parseArgs({
  options: { base: { type: "string" }, all: { type: "boolean" } },
});
const head = tree("HEAD");
const base = values.all ? undefined : resolveBase(values.base);
const previous = base ? tree(base) : new Map<string, string>();
let checked = 0;
let failed = 0;
for (const [path, sha] of head) {
  const old = previous.get(path);
  if (old === sha) continue;
  checked += 1;
  const count = lines(sha);
  if (count <= limit) continue;
  const before = old ? lines(old) : 0;
  if (before > limit && count <= before) continue;
  failed += 1;
  console.error(
    `${JSON.stringify(path)}: ${count} lines (limit ${limit}, previously ${before}); split by responsibility.`,
  );
}
console.log(`Source lines: ${checked} modules checked, ${failed} violations.`);
if (failed) process.exitCode = 1;
