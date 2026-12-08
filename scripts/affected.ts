// Says whether a product of the repo changed since a base, so CI skips the jobs of an unchanged one.
//   node affected.ts --since checks|release [--product <name>] [--tag <glob>] [--base <commit>]
// Writes run, all, base, packages and filter to $GITHUB_OUTPUT and the reasons to $GITHUB_STEP_SUMMARY.
// The plan sits in specs/affected-ci.md of the workspace repo.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { type Config, decide, productOf } from "./affected/decide.ts";
import { checksBase, releaseBase } from "./affected/base.ts";
import { git, sh } from "./affected/commands.ts";
import { packages } from "./affected/packages.ts";

const { values } = parseArgs({
  options: {
    since: { type: "string" },
    product: { type: "string" },
    tag: { type: "string" },
    base: { type: "string" },
  },
});
const config: Config = existsSync(".github/affected.json")
  ? JSON.parse(readFileSync(".github/affected.json", "utf8"))
  : {};
const product = values.product ?? "";
const head = sh("git", ["rev-parse", "HEAD"]);
// owner/repo/.github/workflows/checks.yml@refs/heads/main
const workflowFile = (process.env.GITHUB_WORKFLOW_REF ?? "")
  .replace(/^[^/]+\/[^/]+\//, "")
  .replace(/@.*$/, "");
const ignore = config.ignore ?? ["**/*.md", "docs/**"];

if (git("rev-parse", "--is-shallow-repository") === "true")
  git("fetch", "--quiet", "--unshallow", "--tags", "origin");
let [base, why]: [string | null, string] = [null, ""];
if (values.base)
  [base, why] = [git("rev-parse", values.base), `${values.base} is not a commit here`];
else if (process.env.GITHUB_EVENT_NAME === "workflow_dispatch")
  why = "a run by hand checks and builds everything";
else if (values.since === "release")
  [base, why] = releaseBase(values.tag || productOf(config, product).tag || "v*");
else if (values.since === "checks") [base, why] = checksBase(workflowFile, head);
else throw new Error("--since takes checks or release");

const files = base
  ? (git("diff", "--name-only", base, "HEAD") ?? "").split("\n").filter(Boolean)
  : [];
const result = decide({
  config,
  product,
  base: base === head ? head : base,
  why,
  files,
  workflowFile,
  workspace: base ? packages([], ignore) : [],
  changed:
    base && files.length ? packages([`--filter=...[${base}]`], ignore).map((p) => p.name) : [],
  // Each product with its packages and the workspace packages they depend on.
  closures: Object.fromEntries(
    Object.entries(base && files.length ? (config.products ?? {}) : {}).map(([name, p]) => [
      name,
      p.packages?.length
        ? packages(
            p.packages.map((n) => `--filter=${n}...`),
            [],
          ).map((q) => q.name)
        : [],
    ]),
  ),
});

const lines = [
  `run=${result.run}`,
  `all=${result.all}`,
  `base=${result.base}`,
  `packages=${JSON.stringify(result.packages)}`,
  `filter=${result.filter}`,
];
console.log([`affected ${product || "repo"}:`, ...lines, ...result.reasons].join("\n  "));
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`);
if (process.env.GITHUB_STEP_SUMMARY) {
  const state = result.all ? "everything" : result.run ? "changed" : "skipped";
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `**Affected ${product || "repo"}: ${state}**\n\n${result.reasons.map((r) => `- ${r}`).join("\n")}\n`,
  );
}
