// node scripts/iap-review-shots.ts <bundle id> <shots dir> <product=shot.png ...>: gives each in-app purchase of
// the app its App Review screenshot from the Maestro flows, through the App Store Connect API. A purchase that
// already has one keeps it. Apple holds a purchase in MISSING_METADATA until the shot is there.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { api, appOf, uploadAsset } from "./asc-api.ts";

const [bundleId, dir, ...pairs] = process.argv.slice(2);
if (!bundleId || !dir)
  throw new Error("Pass the bundle id, the shots folder and product=shot pairs");

const app = await appOf(bundleId);
const purchases = await api("GET", `/v1/apps/${app.id}/inAppPurchasesV2?limit=200`);

for (const pair of pairs) {
  const [productId = "", shot = ""] = pair.split("=");
  const file = join(dir, shot);
  const purchase = purchases.find((p) => p.attributes.productId === productId);
  if (!purchase) throw new Error(`No in-app purchase ${productId}`);
  if (!existsSync(file)) throw new Error(`No screenshot ${file} from the flows`);
  const [old] = await api("GET", `/v2/inAppPurchases/${purchase.id}/appStoreReviewScreenshot`);
  if (old) {
    console.log(`${productId} keeps its review screenshot`);
    continue;
  }
  const relationship = { inAppPurchaseV2: { data: { type: "inAppPurchases", id: purchase.id } } };
  await uploadAsset(
    "inAppPurchaseAppStoreReviewScreenshots",
    relationship,
    shot,
    readFileSync(file),
  );
  console.log(`${productId} got ${shot} as its review screenshot`);
}
