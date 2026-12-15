import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { androidOnlyGradle, androidOnlyPackages, scan } from "./ios-check.ts";

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "ios-platform-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, content: string) {
  const file = join(root, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
}

test("recognizes explicit Apple and legacy iOS module configuration keys", () => {
  write("package.json", JSON.stringify({ dependencies: { expo: "58" } }));
  for (const platform of ["apple", "ios"]) {
    write(
      `modules/${platform}/expo-module.config.json`,
      JSON.stringify({ platforms: ["android"], [platform]: { modules: ["Example"] } }),
    );
  }
  write("modules/android/expo-module.config.json", JSON.stringify({ platforms: ["android"] }));
  expect(scan(root).map((item) => item.id)).toEqual(["module:android"]);
});

test("reports Android billing and update coordinates from fixed Gradle paths", () => {
  write("ios/README", "");
  write(
    "android/app/build.gradle.kts",
    'implementation("com.android.billingclient:billing:8.0.0")',
  );
  write(
    "android/gradle/libs.versions.toml",
    'update = { module = "com.google.android.play:app-update" }',
  );
  expect(scan(root).map((item) => item.id)).toEqual([
    "gradle:com.android.billingclient",
    "gradle:com.google.android.play:app-update",
  ]);
});

test("preserves the public rules and native finding order", () => {
  expect(androidOnlyPackages["expo-intent-launcher"]).toBe(
    "Android intents, its calls throw on iOS",
  );
  expect(androidOnlyGradle["com.android.billingclient"]).toBe("Google Play Billing");
  write("package.json", JSON.stringify({ dependencies: { "expo-intent-launcher": "58" } }));
  write("modules/speaker/expo-module.config.json", JSON.stringify({ platforms: ["android"] }));
  write("android/build.gradle", 'implementation("com.android.billingclient:billing:8.0.0")');
  expect(scan(root).map((item) => item.id)).toEqual([
    "module:speaker",
    "package:expo-intent-launcher",
    "gradle:com.android.billingclient",
    "wrapper:android",
  ]);
});
