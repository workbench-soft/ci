#!/usr/bin/env node
const { spawnSync } = require("node:child_process");
const { appendFileSync } = require("node:fs");
const args = process.argv.slice(2);
const data = JSON.parse(process.env.DEPENDENCY_FIXTURE);
const trace = (action) => appendFileSync(process.env.GH_TRACE, action + "\n");

if (args[0] === "workflow" && args[1] === "view") {
  process.stdout.write(data.dispatchable ? "on:\n  workflow_dispatch:\n" : "on:\n  push:\n");
  process.exit(0);
}
if (args[0] === "workflow" && args[1] === "run") {
  trace("dispatch:" + args[2]);
  process.exit(0);
}
if (args[0] === "api" && args.includes("PUT")) {
  if (data.rejectMerge) {
    process.stderr.write("GitHub rejected required checks\n");
    process.exit(1);
  }
  if (!args.includes("sha=" + data.prs[0].head.sha)) {
    process.stderr.write("Missing current head SHA guard\n");
    process.exit(1);
  }
  trace("merge:" + data.prs[0].head.sha);
  process.stdout.write("{}\n");
  process.exit(0);
}
if (args[0] === "api" && args.includes("POST") && args.some((s) => s.endsWith("/comments"))) {
  if (!args.includes("body=@dependabot rebase")) throw Error("Invalid command");
  trace("request-rebase");
  process.stdout.write("{}\n");
  process.exit(0);
}
if (args[1]?.includes("/jobs?")) {
  process.stdout.write(JSON.stringify({ jobs: data.runs, total_count: data.runs.length }));
  process.exit(0);
}
let value;
if (args[0] === "pr" && args[1] === "view") value = data.labels;
else if (args[0] === "api" && args[1].includes("/pulls?")) value = data.prs;
else if (args[0] === "api" && args[1].includes("/commits?")) value = data.commits;
else if (args[0] === "api" && args[1].includes("/compare/")) value = { status: data.baseStatus };
else if (args[0] === "api" && args.includes("--paginate")) {
  process.stdout.write(data.rebased ? "2027-01-02T00:00:00Z\n" : "");
  process.exit(0);
} else if (args[0] === "api" && args[1].includes("/actions/workflows?")) value = { workflows: [] };
else throw Error("Unexpected command: " + args.join(" "));
const jq = args.indexOf("--jq");
if (jq < 0) process.stdout.write(JSON.stringify(value));
else {
  const result = spawnSync("jq", ["-r", args[jq + 1]], {
    input: JSON.stringify(value),
    encoding: "utf8",
  });
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.exit(result.status);
}
