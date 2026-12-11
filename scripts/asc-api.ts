// The App Store Connect API for the CI scripts: a signed call and a file upload, keyed by the ASC_API_KEY_* variables.
import { createHash, createPrivateKey, sign } from "node:crypto";

export type Item = { id: string; attributes: Record<string, unknown> };
type Op = { method: string; url: string; offset: number; length: number };
type Upload = Op & { requestHeaders: { name: string; value: string }[] };

const { ASC_API_KEY_P8: pem, ASC_API_KEY_ID: kid, ASC_API_ISSUER_ID: iss } = process.env;
if (!pem || !kid || !iss)
  throw new Error("Set the ASC_API_KEY_P8, ASC_API_KEY_ID and ASC_API_ISSUER_ID variables");
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const head = `${b64({ alg: "ES256", kid, typ: "JWT" })}.${b64({ iss, iat: now, exp: now + 1200, aud: "appstoreconnect-v1" })}`;
const jwt = `${head}.${sign("sha256", Buffer.from(head), { key: createPrivateKey(pem), dsaEncoding: "ieee-p1363" }).toString("base64url")}`;

export async function api(method: string, path: string, body?: unknown): Promise<Item[]> {
  const res = await fetch(`https://api.appstoreconnect.apple.com${path}`, {
    method,
    headers: { Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" },
    body: body === undefined ? null : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text}`);
  const data = text ? (JSON.parse(text) as { data: Item | Item[] | null }).data : null;
  return data === null ? [] : Array.isArray(data) ? data : [data];
}

export const query = (o: Record<string, string>) => new URLSearchParams(o).toString();

export async function appOf(bundleId: string): Promise<Item> {
  const [app] = await api("GET", `/v1/apps?${query({ "filter[bundleId]": bundleId })}`);
  if (!app) throw new Error(`No app ${bundleId} in App Store Connect`);
  return app;
}

// Makes an asset of `type` under `relationship`, sends its bytes and commits it with their checksum.
export async function uploadAsset(
  type: string,
  relationship: Record<string, { data: { type: string; id: string } }>,
  fileName: string,
  bytes: Buffer,
): Promise<void> {
  const [made] = await api("POST", `/v1/${type}`, {
    data: { type, attributes: { fileName, fileSize: bytes.length }, relationships: relationship },
  });
  if (!made) throw new Error(`App Store Connect made no ${type} for ${fileName}`);
  for (const op of made.attributes.uploadOperations as Upload[]) {
    const res = await fetch(op.url, {
      method: op.method,
      headers: Object.fromEntries(op.requestHeaders.map((h) => [h.name, h.value])),
      body: new Uint8Array(bytes.subarray(op.offset, op.offset + op.length)),
    });
    if (!res.ok) throw new Error(`Upload of ${fileName} failed: ${res.status}`);
  }
  const sourceFileChecksum = createHash("md5").update(bytes).digest("hex");
  await api("PATCH", `/v1/${type}/${made.id}`, {
    data: { type, id: made.id, attributes: { uploaded: true, sourceFileChecksum } },
  });
}
