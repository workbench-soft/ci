import { X509Certificate } from "node:crypto";

const pemBlock = /-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/g;
const fingerprintPattern = /^(?:[a-f\d]{64}|(?:[a-f\d]{2}:){31}[a-f\d]{2})$/i;
const normalize = (value: string) => value.replaceAll(":", "").toLowerCase();

/** Trust comes only from the supplied allowlist, never a server's observed chain. */
export function approvedRoots(pem: string, fingerprints: string, now = Date.now()): string[] {
  if (!pem.trim() && !fingerprints.trim()) return [];
  if (!pem.trim() || !fingerprints.trim())
    throw new Error("Configure both approved roots and their SHA256 fingerprints");
  if (Buffer.byteLength(pem) > 48 * 1024 || fingerprints.length > 2048)
    throw new Error("Approved-root configuration exceeds the size limit");
  const blocks = [...pem.matchAll(pemBlock)];
  if (!blocks.length || blocks.length > 8 || pem.replace(pemBlock, "").trim())
    throw new Error("Supply only one to eight PEM root certificates");
  const expected = fingerprints.trim().split(/[\s,]+/);
  if (expected.some((value) => !fingerprintPattern.test(value)))
    throw new Error("Invalid SHA256 fingerprint format");
  const allowlist = new Set(expected.map(normalize));
  if (allowlist.size !== expected.length || expected.length !== blocks.length)
    throw new Error("Each root must have exactly one distinct approved fingerprint");
  const seen = new Set<string>();
  return blocks.map((block) => {
    const base64 = (block[1] ?? "").replace(/\s/g, "");
    const der = Buffer.from(base64, "base64");
    if (!base64 || der.toString("base64") !== base64)
      throw new Error("Invalid certificate encoding");
    let certificate: X509Certificate;
    try {
      certificate = new X509Certificate(der);
    } catch {
      throw new Error("Invalid X.509 certificate");
    }
    if (!certificate.raw.equals(der)) throw new Error("Unexpected data after a certificate");
    if (
      !certificate.ca ||
      !certificate.checkIssued(certificate) ||
      !certificate.verify(certificate.publicKey)
    )
      throw new Error("Only self-signed CA root certificates are accepted");
    const from = certificate.validFromDate.getTime();
    const to = certificate.validToDate.getTime();
    if (![now, from, to].every(Number.isFinite) || now < from || now > to)
      throw new Error("An approved root is outside its validity period");
    const fingerprint = normalize(certificate.fingerprint256);
    if (!allowlist.has(fingerprint) || seen.has(fingerprint))
      throw new Error("Root certificates do not exactly match the approved SHA256 allowlist");
    seen.add(fingerprint);
    return certificate.toString();
  });
}
