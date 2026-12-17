import { generateKeyPairSync, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import { ascJwt } from "./asc-jwt.ts";

describe("App Store Connect JWT", () => {
  it("preserves ES256 claims, a lifetime that fits a runner clock 1 minute off and raw P-256 signature", () => {
    const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    const pem = privateKey.export({ type: "pkcs8", format: "pem" }).toString();
    const token = ascJwt(pem, "key-id", "issuer-id", 1000);
    const [header = "", payload = "", signature = ""] = token.split(".");
    expect(token.split(".")).toHaveLength(3);
    expect(JSON.parse(Buffer.from(header, "base64url").toString())).toEqual({
      alg: "ES256",
      kid: "key-id",
      typ: "JWT",
    });
    expect(JSON.parse(Buffer.from(payload, "base64url").toString())).toEqual({
      iss: "issuer-id",
      iat: 940,
      exp: 2080,
      aud: "appstoreconnect-v1",
    });
    const bytes = Buffer.from(signature, "base64url");
    expect(bytes).toHaveLength(64);
    expect(
      verify(
        "sha256",
        Buffer.from(`${header}.${payload}`),
        { key: publicKey, dsaEncoding: "ieee-p1363" },
        bytes,
      ),
    ).toBe(true);
  });
});
