import { afterEach, describe, expect, it, vi } from "vitest";
import { ascRequest } from "./asc-request.ts";

afterEach(() => vi.unstubAllGlobals());

describe("ascRequest", () => {
  it("preserves the version lookup's implicit GET and untouched response", async () => {
    const response = new Response('{"data":[]}');
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(response);
    vi.stubGlobal("fetch", fetch);
    expect(await ascRequest("token", "/v1/apps?limit=1")).toBe(response);
    expect(fetch).toHaveBeenCalledWith("https://api.appstoreconnect.apple.com/v1/apps?limit=1", {
      headers: { Authorization: "Bearer token" },
    });
    expect(response.bodyUsed).toBe(false);
  });

  it("preserves JSON API methods, headers and bodies", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    await ascRequest("token", "/v1/apps", { method: "GET" });
    await ascRequest("token", "/v1/apps", { method: "POST", body: { data: {} } });
    expect(fetch).toHaveBeenNthCalledWith(1, "https://api.appstoreconnect.apple.com/v1/apps", {
      method: "GET",
      headers: { Authorization: "Bearer token", "Content-Type": "application/json" },
      body: null,
    });
    expect(fetch).toHaveBeenNthCalledWith(2, "https://api.appstoreconnect.apple.com/v1/apps", {
      method: "POST",
      headers: { Authorization: "Bearer token", "Content-Type": "application/json" },
      body: '{"data":{}}',
    });
  });

  it("keeps status and error text for both request styles", async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(new Response("denied", { status: 403 }))
      .mockResolvedValueOnce(new Response("denied", { status: 403 }));
    vi.stubGlobal("fetch", fetch);
    await expect(ascRequest("token", "/v1/apps")).rejects.toThrow("GET /v1/apps: 403 denied");
    await expect(ascRequest("token", "/v1/apps/1", { method: "PATCH" })).rejects.toThrow(
      "PATCH /v1/apps/1: 403 denied",
    );
  });
});
