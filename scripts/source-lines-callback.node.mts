import assert from "node:assert/strict";
import { test } from "node:test";
import { selectGreen } from "./source-lines-base.ts";

const head = "a".repeat(40);
const wrapper = "b".repeat(40);
const source = "c".repeat(40);
const older = "d".repeat(40);
const ancestor = (sha: string) => [wrapper, source, older].includes(sha);

test("callback without a checked source cannot establish a baseline", () => {
  assert.equal(selectGreen(`${wrapper}\tworkflow_run\tRelease`, head, ancestor), undefined);
});

test("callback with ambiguous checked sources cannot establish a baseline", () => {
  const run = `${wrapper}\tworkflow_run\tRelease ${source} ${older}`;
  assert.equal(selectGreen(run, head, ancestor), undefined);
});

test("callback uses the recorded checked source, not its wrapper head", () => {
  const run = `${wrapper}\tworkflow_run\tRelease ${source}`;
  assert.equal(selectGreen(run, head, ancestor), source);
});

test("untraceable callback is skipped in favor of an older checked ancestor", () => {
  const runs = [`${wrapper}\tworkflow_run\tRelease`, `${older}\tpush\tChecks`].join("\n");
  assert.equal(selectGreen(runs, head, ancestor), older);
});
