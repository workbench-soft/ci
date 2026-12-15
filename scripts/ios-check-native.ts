import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type Item = { id: string; detail: string };

// npm packages that work on Android only. Add one here when an app picks it up.
export const androidOnlyPackages: Record<string, string> = {
  "@memories/play-purchase": "Google Play Billing, StoreKit needs its own path",
  "@memories/self-update": "installs APKs, iOS allows installs from the App Store only",
  "expo-intent-launcher": "Android intents, its calls throw on iOS",
  "react-native-android-widget": "home screen widgets for Android only",
};
const androidOnlyPackagePattern = /shizuku/i;

// Gradle coordinates of Android only libraries, read from the build files.
export const androidOnlyGradle: Record<string, string> = {
  "dev.rikka.shizuku": "Shizuku runs privileged Android calls",
  "com.android.billingclient": "Google Play Billing",
  "com.google.android.play:app-update": "Play in-app updates",
};

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, "utf8"));
const dirs = (path: string): string[] =>
  existsSync(path)
    ? readdirSync(path, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
    : [];
export const gradleFiles = [
  "build.gradle",
  "build.gradle.kts",
  "settings.gradle",
  "settings.gradle.kts",
];

function modules(app: string): Item[] {
  return dirs(join(app, "modules")).flatMap((name) => {
    const path = join(app, "modules", name, "expo-module.config.json");
    if (!existsSync(path)) return [];
    const config = readJson(path) as { platforms?: string[]; apple?: unknown; ios?: unknown };
    const platforms = config.platforms ?? [];
    const ios =
      platforms.includes("apple") ||
      platforms.includes("ios") ||
      "apple" in config ||
      "ios" in config;
    return ios
      ? []
      : [
          {
            id: `module:${name}`,
            detail: `modules/${name} is native for ${platforms.join(", ") || "no platform"} only`,
          },
        ];
  });
}

function packages(deps: string[]): Item[] {
  return deps.flatMap((name) => {
    const reason =
      androidOnlyPackages[name] ??
      (androidOnlyPackagePattern.test(name) ? "Shizuku is Android only" : undefined);
    return reason ? [{ id: `package:${name}`, detail: reason }] : [];
  });
}

function gradle(app: string): Item[] {
  const places = [
    "",
    "app",
    "android",
    "android/app",
    ...dirs(join(app, "modules")).map((m) => `modules/${m}/android`),
  ];
  const text = places
    .flatMap((p) => [...gradleFiles, "gradle/libs.versions.toml"].map((f) => join(app, p, f)))
    .filter((f) => existsSync(f))
    .map((f) => readFileSync(f, "utf8"))
    .join("\n");
  return Object.entries(androidOnlyGradle)
    .filter(([coord]) => text.includes(coord))
    .map(([coord, detail]) => ({ id: `gradle:${coord}`, detail }));
}

export function scanNative(app: string, deps: string[]): Item[] {
  return [...modules(app), ...packages(deps), ...gradle(app)];
}
