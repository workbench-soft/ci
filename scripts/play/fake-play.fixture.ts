import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { Play } from "./api.ts";

export type Fault = (part: number, req: IncomingMessage) => "drop" | "lost" | "gone" | undefined;

async function read(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/** A Play that keeps upload sessions, and fails on request: "drop" cuts a part before it is stored, "lost" cuts the answer after. */
export async function fakePlay(fault: Fault = () => undefined) {
  const calls: string[] = [];
  const files: Buffer[] = [];
  const bodies: Record<string, unknown> = {};
  let parts = 0;
  let commitDrops = false;
  let refusals = 0;
  let refusal = "";
  let held = Buffer.alloc(0);

  async function put(req: IncomingMessage, res: ServerResponse) {
    const [, from, total] = /^bytes (?:(\d+)-\d+|\*)\/(\d+)$/.exec(req.headers["content-range"]!)!;
    const kind = from === undefined ? undefined : fault(++parts, req);
    if (kind === "drop") return void req.socket.destroy();
    if (kind === "gone") {
      held = Buffer.alloc(0);
      return void res.writeHead(404).end();
    }
    const body = await read(req);
    if (from !== undefined) {
      if (Number(from) !== held.length) return void res.writeHead(400).end("wrong offset");
      held = Buffer.concat([held, body]);
    }
    if (kind === "lost") return void req.socket.destroy();
    if (held.length < Number(total)) {
      const range: Record<string, string> = held.length
        ? { Range: `bytes=0-${held.length - 1}` }
        : {};
      return void res.writeHead(308, range).end();
    }
    files.push(held);
    res.end('{"versionCode":42}');
  }

  const server = createServer((req, res) => {
    void (async () => {
      const url = req.url!;
      if (url === "/session") return put(req, res);
      calls.push(`${req.method} ${url.replace(/.*\/applications\//, "")}`);
      const body = await read(req);
      if (body.length) bodies[req.method!] = JSON.parse(body.toString());
      if (url.includes("uploadType=resumable")) {
        held = Buffer.alloc(0);
        return void res.writeHead(200, { Location: `${base}/session` }).end();
      }
      if (url.includes(":commit") && commitDrops) return void req.socket.destroy();
      if (url.includes(":commit") && refusals-- > 0)
        return void res.writeHead(400).end(JSON.stringify({ error: { message: refusal } }));
      if (url.endsWith("/tracks")) return void res.end('{"tracks":[{"track":"production"}]}');
      res.end('{"id":"7"}');
    })();
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const play: Play = { base, token: "t", package: "app.test", wait: async () => {} };
  return {
    play,
    calls,
    files,
    bodies,
    dropCommit: () => (commitDrops = true),
    refuseCommits: (count: number, message: string) => {
      refusals = count;
      refusal = message;
    },
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}
