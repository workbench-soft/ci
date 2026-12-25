import { globSync } from "node:fs";

/** The Android bundles that the comma separated patterns match. */
export function bundles(patterns: string): string[] {
  const files = patterns
    .split(",")
    .map((pattern) => pattern.trim())
    .filter(Boolean)
    .flatMap((pattern) => {
      const found = globSync(pattern);
      if (found.length === 0) throw new Error(`No bundle matches ${pattern}`);
      return found;
    });
  if (files.length === 0) throw new Error("release_files is empty");
  const other = files.find((file) => !file.endsWith(".aab"));
  if (other) throw new Error(`${other} is not an Android bundle`);
  return files;
}
