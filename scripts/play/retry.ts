import { setTimeout as sleep } from "node:timers/promises";

/** A failure another try can fix: a dropped connection, a timeout, 429 or 5xx. */
export class Transient extends Error {}

export type Wait = (failures: number) => Promise<void>;
export const backoff: Wait = async (failures) => {
  await sleep(Math.min(1000 * 2 ** (failures - 1), 30_000));
};

export const MAX_FAILURES = 8;

/** fetch hides the reason, such as ECONNRESET, in the cause. */
function reason(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const cause = error.cause as { code?: string; message?: string } | undefined;
  return cause?.code ?? cause?.message ?? error.message;
}

export async function send(url: string, init: RequestInit, seconds = 60): Promise<Response> {
  let reply: Response;
  try {
    // Play answers 308 to a stored part. It is no redirect.
    reply = await fetch(url, {
      ...init,
      redirect: "manual",
      signal: AbortSignal.timeout(seconds * 1000),
    });
  } catch (error) {
    throw new Transient(reason(error), { cause: error });
  }
  if (reply.status === 429 || reply.status >= 500)
    throw new Transient(`HTTP ${reply.status}: ${await reply.text().catch(() => "")}`);
  return reply;
}

export async function retry<T>(what: string, work: () => Promise<T>, wait = backoff): Promise<T> {
  for (let failures = 1; ; failures++) {
    try {
      return await work();
    } catch (error) {
      if (!(error instanceof Transient) || failures >= MAX_FAILURES) throw error;
      console.log(`${what} failed (${error.message}), trying again`);
      await wait(failures);
    }
  }
}
