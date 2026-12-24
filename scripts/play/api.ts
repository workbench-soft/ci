import { backoff, retry, send, type Wait } from "./retry.ts";

export type Play = {
  base: string;
  token: string;
  package: string;
  wait?: Wait;
};

export const GOOGLE = "https://androidpublisher.googleapis.com";

export async function parse<T>(what: string, reply: Response): Promise<T> {
  const text = await reply.text();
  if (reply.ok) return (text ? JSON.parse(text) : {}) as T;
  let message = text;
  try {
    message = (JSON.parse(text) as { error?: { message?: string } }).error?.message ?? text;
  } catch {
    // A proxy or a gateway answers in HTML.
  }
  throw new Error(`${what}: ${reply.status} ${message}`);
}

type Call = { what: string; method: string; path: string; body?: unknown; once?: boolean };

/** `path` follows the app, such as "edits/12/tracks". `once` is for a call that must not run twice. */
export async function call<T>(play: Play, { what, method, path, body, once }: Call): Promise<T> {
  const url = `${play.base}/androidpublisher/v3/applications/${play.package}/${path}`;
  const init: RequestInit = {
    method,
    headers: { Authorization: `Bearer ${play.token}`, "Content-Type": "application/json" },
    body: body === undefined ? null : JSON.stringify(body),
  };
  const work = () => send(url, init);
  const reply = once ? await work() : await retry(what, work, play.wait ?? backoff);
  return parse<T>(what, reply);
}
