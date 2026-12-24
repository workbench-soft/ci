import { expect, test, vi } from "vitest";
import { decide } from "./dependabot-state.fixture.js";

// Each case starts Bash and its tools, and that takes seconds on a busy Windows PC.
vi.setConfig({ testTimeout: 30_000 });

const green = { id: 1, status: "completed", conclusion: "success" };
test("signed patch merges without waiting for missing branch CI", () => {
  const r = decide([]);
  expect(r.status).toBe(0);
  expect(r.error).toBe("");
  expect(r.trace).toContain("merge:tested");
  expect(r.trace).toContain("dispatch:lint.yml");
});
test("pending, failed and cancelled optional PR CI never blocks merge", () => {
  for (const status of ["in_progress", "failure", "cancelled"]) {
    const run = { id: 2, status, conclusion: status === "in_progress" ? null : status };
    expect(decide([green, run]).trace).toContain("merge:tested");
  }
});
test("current head SHA is used for guarded merge despite earlier event", () => {
  const r = decide([green], { head: "verified-new-head" });
  expect(r.trace).toContain("merge:verified-new-head");
  expect(r.trace).not.toContain("merge:tested");
});
test("commit list for a different head blocks merge and dispatch", () => {
  const r = decide([], { head: "current-head", commitHead: "different-head" });
  expect(r.status).toBe(0);
  expect(r.output).toContain("Commit list does not match the current PR head.");
  expect(r.trace).toBe("");
});
test("unsigned, unclassified or human changes never merge", () => {
  for (const opt of [{ unsigned: true }, { unclassified: true }, { human: true }]) {
    const r = decide([], opt);
    expect(r.status).toBe(0);
    expect(r.trace).not.toContain("merge:");
  }
});
test("major updates require explicit allow_major policy", () => {
  expect(decide([], { major: true }).trace).not.toContain("merge:");
  expect(decide([], { major: true, allowMajor: true }).trace).toContain("merge:tested");
});
test("needs-person label blocks even a signed patch", () => {
  const r = decide([], { labels: ["needs-person"] });
  expect(r.trace).not.toContain("merge:");
});
test("missing post-merge dispatch prevents merge", () => {
  const r = decide([], { dispatchable: false });
  expect(r.status).not.toBe(0);
  expect(r.trace).not.toContain("merge:");
});
test("GitHub-required protection is never bypassed", () => {
  const r = decide([], { rejectMerge: true });
  expect(r.status).not.toBe(0);
  expect(r.error).toMatch(/GitHub rejected required checks/);
  expect(r.trace).not.toContain("merge:");
});
