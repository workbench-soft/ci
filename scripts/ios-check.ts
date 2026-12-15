// Lists each Android only piece of an app with no iOS plan: node scripts/ios-check.ts <app dir>
// An item listed in <app dir>/ios-check.json with a reason passes. Any other item fails the run.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { gradleFiles, scanNative, type Item } from "./ios-check-native.ts";

export { androidOnlyGradle, androidOnlyPackages, type Item } from "./ios-check-native.ts";

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));
const anyFile = (dir: string, names: string[]): boolean =>
  names.some((n) => existsSync(join(dir, n)));
const hasXcode = (dir: string): boolean =>
  existsSync(join(dir, "ios")) ||
  readdirSync(dir).some((n) => n.endsWith(".xcodeproj") || n.endsWith(".xcworkspace"));

function dependencies(app: string): string[] {
  const path = join(app, "package.json");
  if (!existsSync(path)) return [];
  const pkg = readJson(path) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
}

function platformsOf(app: string, deps: string[]): Item[] {
  const capacitor = anyFile(app, [
    "capacitor.config.ts",
    "capacitor.config.json",
    "capacitor.config.js",
  ]);
  if (capacitor) {
    const missing = existsSync(join(app, "android")) && !existsSync(join(app, "ios"));
    return missing
      ? [
          {
            id: "capacitor:ios",
            detail: "Capacitor app with android/ and no ios/, run cap add ios",
          },
        ]
      : [];
  }
  if (deps.includes("expo") || hasXcode(app)) return [];
  return ["", "android"]
    .filter((p) => anyFile(join(app, p), gradleFiles))
    .map((p) => ({
      id: `wrapper:${p || "."}`,
      detail: `${p || "the app"} is a Kotlin app with no iOS project`,
    }));
}

export function scan(app: string): Item[] {
  const deps = dependencies(app);
  return [...scanNative(app, deps), ...platformsOf(app, deps)];
}

export function readAllow(app: string): Record<string, string> {
  const path = join(app, "ios-check.json");
  if (!existsSync(path)) return {};
  const allow = (readJson(path) as { allow?: Record<string, unknown> }).allow ?? {};
  for (const [id, reason] of Object.entries(allow)) {
    if (typeof reason !== "string" || !reason.trim())
      throw new Error(`ios-check.json: ${id} needs a reason`);
  }
  return allow as Record<string, string>;
}

export function report(
  items: Item[],
  allow: Record<string, string>,
): { lines: string[]; failed: boolean } {
  const lines = items.map((i) =>
    allow[i.id] ? `allowed  ${i.id}: ${allow[i.id]}` : `missing  ${i.id}: ${i.detail}`,
  );
  const found = new Set(items.map((i) => i.id));
  lines.push(
    ...Object.keys(allow)
      .filter((id) => !found.has(id))
      .map((id) => `stale    ${id}: listed in ios-check.json, no longer found`),
  );
  return { lines, failed: items.some((i) => !allow[i.id]) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const app = resolve(process.argv[2] ?? ".");
  const { lines, failed } = report(scan(app), readAllow(app));
  console.log(lines.length ? lines.join("\n") : "No Android only pieces found.");
  if (failed)
    console.error(
      "\nPort each missing item to iOS, or list it in ios-check.json with the reason the app hides it on iOS.",
    );
  process.exitCode = failed ? 1 : 0;
}
