import { createPrivateKey, sign } from "node:crypto";

const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

// Apple answers 401 to a token that ends over 20 minutes from its own clock, so a fast runner clock needs room.
// The three callers retain their own credential validation and token creation timing.
export function ascJwt(
  pem: string,
  kid: string | undefined,
  iss: string | undefined,
  now = Math.floor(Date.now() / 1000),
): string {
  const head = `${b64({ alg: "ES256", kid, typ: "JWT" })}.${b64({ iss, iat: now - 60, exp: now + 1080, aud: "appstoreconnect-v1" })}`;
  return `${head}.${sign("sha256", Buffer.from(head), { key: createPrivateKey(pem), dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
}
