import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

const { api, appOf, uploadAsset } = vi.hoisted(() => ({
  api: vi.fn<typeof import("./asc-api.ts").api>(),
  appOf: vi.fn<typeof import("./asc-api.ts").appOf>(),
  uploadAsset: vi.fn<typeof import("./asc-api.ts").uploadAsset>(),
}));
vi.mock("./asc-api.ts", () => ({
  api,
  appOf,
  uploadAsset,
  query: (params: Record<string, string>) => new URLSearchParams(params).toString(),
}));

const argv = process.argv;
const locale = (id: string, language: string) => ({ id, attributes: { locale: language } });

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  process.argv = [
    ...argv.slice(0, 2),
    "com.example.app",
    fileURLToPath(new URL(".", import.meta.url)),
    "app-store-shots.test.ts",
  ];
  appOf.mockResolvedValue({ id: "app", attributes: { primaryLocale: "en-US" } });
  api.mockResolvedValueOnce([
    {
      id: "version",
      attributes: { appStoreState: "PREPARE_FOR_SUBMISSION", versionString: "1.0" },
    },
  ]);
});

afterEach(() => {
  process.argv = argv;
});

test("uploads to the exact primary locale even when another locale comes first", async () => {
  api
    .mockResolvedValueOnce([locale("other", "de-DE"), locale("primary", "en-US")])
    .mockResolvedValueOnce([{ id: "set", attributes: { screenshotDisplayType: "APP_IPHONE_67" } }])
    .mockResolvedValueOnce([]);

  await import("./app-store-shots.ts");

  expect(api).toHaveBeenNthCalledWith(
    3,
    "GET",
    "/v1/appStoreVersionLocalizations/primary/appScreenshotSets",
  );
  expect(uploadAsset).toHaveBeenCalledTimes(1);
  expect(uploadAsset).toHaveBeenCalledWith(
    "appScreenshots",
    { appScreenshotSet: { data: { type: "appScreenshotSets", id: "set" } } },
    "app-store-shots.test.ts",
    expect.any(Buffer),
  );
});

test.each([
  { name: "no localizations", localizations: [] },
  { name: "another language", localizations: [locale("other", "de-DE")] },
  { name: "another regional locale", localizations: [locale("other", "en-GB")] },
])("rejects $name without requesting a screenshot set or upload", async ({ localizations }) => {
  api.mockResolvedValueOnce(localizations);

  await expect(import("./app-store-shots.ts")).rejects.toThrow(
    "Version 1.0 has no primary locale en-US",
  );
  expect(api).toHaveBeenCalledTimes(2);
  expect(uploadAsset).not.toHaveBeenCalled();
});

test.each([undefined, "", " ", 42])("rejects invalid primary locale %s", async (primaryLocale) => {
  appOf.mockResolvedValue({ id: "app", attributes: { primaryLocale } });

  await expect(import("./app-store-shots.ts")).rejects.toThrow(
    "com.example.app has no primary locale",
  );
  expect(api).toHaveBeenCalledTimes(1);
  expect(uploadAsset).not.toHaveBeenCalled();
});
