import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setup } from "./setup-install-lock.fixture.ts";

describe.skipIf(process.platform !== "win32")("the shared install lock", () => {
  let lab: ReturnType<typeof setup>;
  beforeEach(() => {
    lab = setup();
  });
  afterEach(() => lab.clean());

  it("runs one install at a time, for the same tool and for another one", async () => {
    const jobs = ["jq", "jq", "zig"].map((tool) => lab.start(tool));
    const results = await Promise.all(jobs.map(({ done }) => done));
    expect(results.map(({ status }) => status)).toEqual([0, 0, 0]);
    const log = lab.log();
    expect(log).toHaveLength(6);
    // An overlap would put 2 start lines in a row.
    for (let i = 0; i < log.length; i += 2) {
      expect(log[i]).toMatch(/^start/);
      expect(log[i + 1]).toBe(log[i]?.replace("start", "end"));
    }
  }, 90_000);

  it("frees the lock after a failed download", async () => {
    const failed = await lab.start("broken").done;
    expect(failed.status).toBe(1);
    expect(failed.output).toContain("mise install failed");
    expect((await lab.start("jq", 5).done).status).toBe(0);
  }, 90_000);

  it("goes on after the job that holds the lock is killed", async () => {
    const holder = lab.start("slow");
    await lab.logged("start slow");
    const next = lab.start("jq");
    lab.kill(holder.pid);
    expect((await next.done).status).toBe(0);
    expect(lab.log()).toEqual(["start slow", "start jq", "end jq"]);
  }, 90_000);

  it("stops with an error when a live job keeps the lock past the limit", async () => {
    lab.start("slow");
    await lab.logged("start slow");
    const late = await lab.start("jq", 1).done;
    expect(late.status).toBe(1);
    expect(late.output).toContain("Timed out waiting");
    expect(lab.log()).toEqual(["start slow"]);
  }, 90_000);
});
