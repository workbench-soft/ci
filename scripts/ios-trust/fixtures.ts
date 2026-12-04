import { X509Certificate } from "node:crypto";
import { readFileSync } from "node:fs";

// Synthetic public fixtures only. Their temporary private keys were destroyed.
export const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}.pem`, import.meta.url), "utf8");
export const rootA = fixture("root-a");
export const rootB = fixture("root-b");
export const fingerprint = (pem: string | Buffer) => new X509Certificate(pem).fingerprint256;
export const pemOf = (der: Buffer) =>
  `-----BEGIN CERTIFICATE-----\n${der.toString("base64")}\n-----END CERTIFICATE-----`;
export const validTime = new X509Certificate(rootA).validFromDate.getTime() + 60_000;
export const simulator = "AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE";
