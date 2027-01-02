import { expect, test, vi } from "vitest";
import { decide } from "./dependabot-state.fixture.js";

// Each case starts Bash and its tools, and that takes seconds on a busy Windows PC.
vi.setConfig({ testTimeout: 30_000 });

const green = { id: 1, status: "completed", conclusion: "success" };
test("signed patch merges after validation", () => {
  const r = decide([green]);
  expect(r.status).toBe(0);
  expect(r.error).toBe("");
  expect(r.trace).toContain("merge:tested");
  expect(r.trace).toContain("dispatch:lint.yml");
});
test("missing, skipped or unsuccessful jobs block automatic merge", () => {
  expect(decide([]).trace).toBe("");
  for (const status of ["skipped", "in_progress", "failure", "cancelled"]) {
    const run = { id: 2, status, conclusion: status === "in_progress" ? null : status };
    expect(decide([green, run]).trace).not.toContain("merge:tested");
  }
});
test("a newer head requires fresh checks", () => {
  const r = decide([green], { head: "verified-new-head" });
  expect(r.trace).not.toContain("merge:verified-new-head");
  expect(r.trace).not.toContain("merge:tested");
});
test("commit list for a different head blocks merge and dispatch", () => {
  const r = decide([green], { head: "tested", commitHead: "different-head" });
  expect(r.status).toBe(0);
  expect(r.output).toContain("Commit list does not match the current PR head.");
  expect(r.trace).toBe("");
});
test("unsigned, unclassified or human changes never merge", () => {
  for (const opt of [{ unsigned: true }, { unclassified: true }, { human: true }]) {
    const r = decide([green], opt);
    expect(r.status).toBe(0);
    expect(r.trace).not.toContain("merge:");
  }
});
test("major updates require explicit allow_major policy", () => {
  expect(decide([green], { major: true }).trace).not.toContain("merge:");
  expect(decide([green], { major: true, allowMajor: true }).trace).toContain("merge:tested");
});
test("needs-person label blocks even a signed patch", () => {
  const r = decide([green], { labels: ["needs-person"] });
  expect(r.trace).not.toContain("merge:");
});
test("missing post-merge dispatch prevents merge", () => {
  const r = decide([green], { dispatchable: false });
  expect(r.status).not.toBe(0);
  expect(r.trace).not.toContain("merge:");
});
test("GitHub-required protection is never bypassed", () => {
  const r = decide([green], { rejectMerge: true });
  expect(r.status).not.toBe(0);
  expect(r.error).toMatch(/GitHub rejected required checks/);
  expect(r.trace).not.toContain("merge:");
});
test("a stale base requests one fresh Dependabot rebase, never a merge", () => {
  for (const baseStatus of ["behind", "diverged"]) {
    const r = decide([green], { baseStatus });
    expect(r.status).toBe(0);
    expect(r.trace).toBe("request-rebase\n");
    expect(decide([green], { baseStatus, rebased: true }).trace).toBe("");
    expect(decide([green], { baseStatus, human: true }).trace).toBe("");
  }
});
test("an identical or unrecognized comparison cannot merge or request a rebase", () => {
  for (const baseStatus of ["identical", "unknown"]) {
    expect(decide([green], { baseStatus }).trace).toBe("");
  }
});
