// node scripts/app-store-shots.ts <bundle id> <shots dir> <shot.jpg ...>: puts the Maestro screenshots, in the
// order given, on the iPhone 6.9" set of the primary language of the version being prepared. Apple shows those
// for each language with no shots of its own. A set that already has shots keeps them.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { api, appOf, query, uploadAsset } from "./asc-api.ts";

const [bundleId, dir, ...shots] = process.argv.slice(2);
if (!bundleId || !dir || shots.length === 0)
  throw new Error("Pass the bundle id, the shots folder and the shots");
const DISPLAY = "APP_IPHONE_67";
const EDITABLE = ["PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED"];

const app = await appOf(bundleId);
const versions = await api(
  "GET",
  `/v1/apps/${app.id}/appStoreVersions?${query({ "filter[platform]": "IOS" })}`,
);
const version = versions.find((v) => EDITABLE.includes(String(v.attributes.appStoreState)));
if (!version) {
  console.log(`${bundleId} has no version to edit, so the screenshots wait for the next one`);
  process.exit(0);
}
const locale = app.attributes.primaryLocale;
if (typeof locale !== "string" || !locale.trim())
  throw new Error(`${bundleId} has no primary locale`);
const locales = await api("GET", `/v1/appStoreVersions/${version.id}/appStoreVersionLocalizations`);
const primary = locales.find((l) => l.attributes.locale === locale);
if (!primary)
  throw new Error(
    `Version ${String(version.attributes.versionString)} has no primary locale ${locale}`,
  );

const sets = await api("GET", `/v1/appStoreVersionLocalizations/${primary.id}/appScreenshotSets`);
let set = sets.find((s) => s.attributes.screenshotDisplayType === DISPLAY);
if (set) {
  const old = await api("GET", `/v1/appScreenshotSets/${set.id}/appScreenshots`);
  if (old.length > 0) {
    console.log(`${locale} keeps its ${old.length} screenshots`);
    process.exit(0);
  }
} else {
  [set] = await api("POST", "/v1/appScreenshotSets", {
    data: {
      type: "appScreenshotSets",
      attributes: { screenshotDisplayType: DISPLAY },
      relationships: {
        appStoreVersionLocalization: {
          data: { type: "appStoreVersionLocalizations", id: primary.id },
        },
      },
    },
  });
}
if (!set) throw new Error("App Store Connect made no screenshot set");

for (const shot of shots) {
  const file = join(dir, shot);
  if (!existsSync(file)) throw new Error(`No screenshot ${file} from the flows`);
  const relationship = { appScreenshotSet: { data: { type: "appScreenshotSets", id: set.id } } };
  await uploadAsset("appScreenshots", relationship, shot, readFileSync(file));
  console.log(`${locale} got ${shot}`);
}
