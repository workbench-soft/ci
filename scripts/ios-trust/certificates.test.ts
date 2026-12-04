import { X509Certificate } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { approvedRoots } from "./certificates.ts";
import { fingerprint, fixture, pemOf, rootA, rootB, validTime } from "./fixtures.ts";

describe("independently approved CA roots", () => {
  it("leaves default trust alone only when both values are empty", () => {
    expect(approvedRoots("", "")).toEqual([]);
    expect(() => approvedRoots(rootA, "")).toThrow(/both/);
    expect(() => approvedRoots("", fingerprint(rootA))).toThrow(/both/);
  });
  it("accepts an exact unordered allowlist and normalizes fingerprints", () => {
    const pins = `${fingerprint(rootB).replaceAll(":", "").toLowerCase()},\n${fingerprint(rootA)}`;
    expect(approvedRoots(rootA + rootB, pins, validTime)).toHaveLength(2);
    expect(approvedRoots(rootA, fingerprint(rootA), validTime)).toEqual([
      new X509Certificate(rootA).toString(),
    ]);
  });
  it("rejects missing, extra, duplicate and mismatched pins or roots", () => {
    for (const [certs, pins] of [
      [rootA, fingerprint(rootB)],
      [rootA + rootB, fingerprint(rootA)],
      [rootA, `${fingerprint(rootA)},${fingerprint(rootB)}`],
      [rootA + rootB, `${fingerprint(rootA)},${fingerprint(rootA)}`],
      [rootA + rootA, `${fingerprint(rootA)},${fingerprint(rootB)}`],
      [rootA, "not-a-fingerprint"],
    ])
      expect(() => approvedRoots(certs!, pins!, validTime)).toThrow(/fingerprint|allowlist/i);
  });
  it("rejects non-CA leaves, intermediate CAs and tampered self-signatures", () => {
    for (const name of ["leaf", "intermediate"]) {
      const pem = fixture(name);
      expect(() => approvedRoots(pem, fingerprint(pem), validTime)).toThrow(/self-signed CA/);
    }
    const der = Buffer.from(new X509Certificate(rootA).raw);
    der[der.length - 1] = der[der.length - 1]! ^ 1;
    expect(() => approvedRoots(pemOf(der), fingerprint(der), validTime)).toThrow(/self-signed CA/);
  });
  it("rejects expired or not-yet-valid roots", () => {
    const cert = new X509Certificate(rootA);
    for (const now of [
      cert.validFromDate.getTime() - 1,
      cert.validToDate.getTime() + 1,
      Number.NaN,
    ])
      expect(() => approvedRoots(rootA, fingerprint(rootA), now)).toThrow(/validity/);
  });
  it("rejects non-finite validity metadata instead of accepting NaN comparisons", () => {
    for (const property of ["validFromDate", "validToDate"] as const) {
      const spy = vi
        .spyOn(X509Certificate.prototype, property, "get")
        .mockReturnValue(new Date(Number.NaN));
      try {
        expect(() => approvedRoots(rootA, fingerprint(rootA), validTime)).toThrow(/validity/);
      } finally {
        spy.mockRestore();
      }
    }
  });
  it("rejects malformed PEM, non-certificate data, trailing DER and oversized configurations", () => {
    for (const pem of [
      "invalid",
      rootA + "unexpected text",
      rootA + "-----BEGIN PRIVATE KEY-----\nsecret\n-----END PRIVATE KEY-----",
      "-----BEGIN CERTIFICATE-----\n###\n-----END CERTIFICATE-----",
      pemOf(Buffer.concat([new X509Certificate(rootA).raw, Buffer.from([0])])),
      rootA.repeat(9),
      " ".repeat(48 * 1024) + rootA,
    ])
      expect(() => approvedRoots(pem, fingerprint(rootA), validTime)).toThrow(
        /certificate|configuration/i,
      );
  });
});
