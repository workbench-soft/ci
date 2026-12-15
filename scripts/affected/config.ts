import { posix } from "node:path";

export type Product = { packages?: string[]; paths?: string[]; tag?: string };
export type Config = { global?: string[]; ignore?: string[]; products?: Record<string, Product> };

export const DEFAULT_IGNORE = ["**/*.md", "docs/**"];
// A change here reaches each package, so the whole repo counts as changed.
export const DEFAULT_GLOBAL = [
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
  "package.json",
  "mise.toml",
  ".github/actions/**",
  // The product map itself: a change to it can move any file to another product.
  ".github/affected.json",
];

// matchesGlob skips names that start with a dot, so ** also tries the path with each leading dot swapped out.
const undot = (file: string) => file.replace(/(^|\/)\./g, "$1_");
export const hit = (file: string, globs: string[] | undefined) =>
  (globs ?? []).some((g) => posix.matchesGlob(file, g) || posix.matchesGlob(undot(file), g));

export function productOf(config: Config, name: string): Product {
  if (!name) return {};
  const product = config.products?.[name];
  if (!product) throw new Error(`.github/affected.json has no product "${name}"`);
  return product;
}
