import { sign } from "node:crypto";
import { parse } from "./api.ts";
import { retry, send } from "./retry.ts";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

export function playAssertion(json: string, now = Math.floor(Date.now() / 1000)): string {
  let account: { client_email?: string; private_key?: string };
  try {
    account = JSON.parse(json);
  } catch {
    // The parser's own message quotes the input, which is the key.
    throw new Error("service_account_json is not valid JSON");
  }
  if (!account.private_key || !account.client_email)
    throw new Error("service_account_json has no private_key or client_email");
  // A runner clock a few seconds fast would sign a token Google calls early.
  const head = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/androidpublisher",
    aud: TOKEN_URL,
    iat: now - 60,
    exp: now + 3480,
  })}`;
  const signature = sign("sha256", Buffer.from(head), account.private_key);
  return `${head}.${signature.toString("base64url")}`;
}

export async function playToken(json: string): Promise<string> {
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: playAssertion(json),
  });
  const what = "Signing in to Google";
  const reply = await retry(what, () => send(TOKEN_URL, { method: "POST", body }));
  const { access_token: token } = await parse<{ access_token?: string }>(what, reply);
  if (!token) throw new Error(`${what}: the answer holds no token`);
  return token;
}
