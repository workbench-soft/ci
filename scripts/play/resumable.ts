import { openAsBlob } from "node:fs";
import { parse, type Play } from "./api.ts";
import { backoff, MAX_FAILURES, retry, send, Transient } from "./retry.ts";

// Google takes parts in multiples of 256 KB. A part of 8 MB limits what a drop costs.
export const PART = 8 * 1024 * 1024;
const PART_SECONDS = 180;
const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(1);

async function open(play: Play, path: string, size: number): Promise<string> {
  const url = `${play.base}/upload/androidpublisher/v3/applications/${play.package}/${path}?uploadType=resumable`;
  const headers = {
    Authorization: `Bearer ${play.token}`,
    "X-Upload-Content-Type": "application/octet-stream",
    "X-Upload-Content-Length": String(size),
  };
  const start = () => send(url, { method: "POST", headers });
  const reply = await retry("Opening the upload", start, play.wait ?? backoff);
  const session = reply.headers.get("location");
  if (reply.ok && session) return session;
  await parse("Opening the upload", reply);
  throw new Error("Play opened no upload session");
}

/** The bytes Play holds, from a 308 answer. No Range header means none. */
function stored(reply: Response): number {
  const end = /^bytes=0-(\d+)$/.exec(reply.headers.get("range") ?? "")?.[1];
  return end === undefined ? 0 : Number(end) + 1;
}

/** Sends a file in parts and goes on from the last stored byte after a drop. */
export async function upload<T>(play: Play, path: string, file: string, part = PART): Promise<T> {
  const data = await openAsBlob(file);
  const size = data.size;
  if (size === 0) throw new Error(`${file} is empty`);
  const started = Date.now();
  let session = await open(play, path, size);
  let offset = 0;
  let ask = false;
  let failures = 0;
  for (;;) {
    const end = Math.min(offset + part, size);
    try {
      const reply = await (ask
        ? send(session, { method: "PUT", headers: { "Content-Range": `bytes */${size}` } })
        : send(
            session,
            {
              method: "PUT",
              headers: { "Content-Range": `bytes ${offset}-${end - 1}/${size}` },
              body: data.slice(offset, end),
            },
            PART_SECONDS,
          ));
      if (reply.status === 404 || reply.status === 410) {
        session = await open(play, path, size);
        offset = 0;
        ask = false;
        throw new Transient("Play dropped the upload session");
      }
      if (reply.status !== 308) return await parse<T>(`Uploading ${file}`, reply);
      const now = stored(reply);
      if (now > offset) failures = 0;
      else if (!ask) throw new Transient("Play stored none of the last part");
      offset = now;
      ask = false;
      const seconds = Math.round((Date.now() - started) / 1000);
      console.log(`Play holds ${mb(offset)} of ${mb(size)} MB after ${seconds} s`);
    } catch (error) {
      if (!(error instanceof Transient)) throw error;
      failures += 1;
      const at = `${mb(offset)} of ${mb(size)} MB`;
      if (failures >= MAX_FAILURES)
        throw new Error(`The upload stopped at ${at}: ${error.message}`, { cause: error });
      console.log(`::warning::The upload dropped at ${at} (${error.message}), going on`);
      await (play.wait ?? backoff)(failures);
      ask = true;
    }
  }
}
