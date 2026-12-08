import { existsSync } from "node:fs";
import { relative } from "node:path";
import { pnpm } from "./commands.ts";
import type { Pkg } from "./decide.ts";

export function packages(filter: string[], ignore: string[]): Pkg[] {
  if (!existsSync("pnpm-workspace.yaml")) return [];
  const args = [
    "list",
    "-r",
    "--depth",
    "-1",
    "--json",
    ...filter,
    ...ignore.map((g) => `--changed-files-ignore-pattern=${g}`),
  ];
  const list = JSON.parse(pnpm(args) || "[]") as { name: string; path: string }[];
  const root = process.cwd();
  return list
    .map((p) => ({ name: p.name, dir: relative(root, p.path).replaceAll("\\", "/") }))
    .filter((p) => p.dir !== "");
}
