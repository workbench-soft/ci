import { expect, test } from "vitest";
import { decide } from "./dependabot-state.fixture.js";

const green = { id: 1, status: "completed", conclusion: "success" };
test("the real decision step permits only the current verified green head", () => {
  const result = decide([green]);
  expect(result.status).toBe(0);
  expect(result.error).toBe("");
  expect(result.output).toContain("action=merge");
});
test("a moved head stops even when old checks passed", () => {
  expect(decide([green], { head: "new-untested-head" }).output).toContain("action=stop");
});
test("a newer pending or cancelled attempt blocks an older success", () => {
  for (const run of [
    { id: 2, status: "in_progress", conclusion: null },
    { id: 2, status: "completed", conclusion: "cancelled" },
  ]) {
    expect(decide([green, run]).output).toContain("action=stop");
  }
});
test("missing checks and checks on another branch stop the decision", () => {
  expect(decide([]).output).toContain("action=stop");
  expect(decide([{ ...green, head_branch: "other" }]).output).toContain("action=stop");
});
test("major metadata and needs-person labels require review", () => {
  expect(decide([green], { major: true }).output).toContain("action=stop");
  expect(decide([green], { labels: ["needs-person"] }).output).toContain("action=stop");
});
