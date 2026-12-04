import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

type Run = { id: number; status: string; conclusion: string | null; head_branch?: string };
export function decide(
  runs: Run[],
  options: { head?: string; major?: boolean; labels?: string[] } = {},
) {
  const dir = mkdtempSync(join(tmpdir(), "dependency-state-"));
  const workflow = readFileSync(".github/workflows/dependabot-auto-merge.yml", "utf8");
  const step = workflow.split("          say() {")[1]!.split("\n      - name: Merge")[0]!;
  const script = ("          say() {" + step).replace(/^ {10}/gm, "");
  const branch = "dependabot/npm/example";
  const fixture = {
    prs: [
      {
        number: 42,
        user: { login: "dependabot[bot]" },
        head: { sha: options.head ?? "tested" },
        base: { ref: "main" },
      },
    ],
    commits: [
      {
        author: { login: "dependabot[bot]" },
        commit: {
          author: { email: "49699333+dependabot[bot]@users.noreply.github.com" },
          verification: { verified: true },
          message:
            "Bump package\n  update-type: version-update:semver-" +
            (options.major ? "major" : "patch"),
        },
      },
    ],
    labels: { labels: (options.labels ?? []).map((name) => ({ name })) },
    runs: { workflow_runs: runs.map((run) => ({ head_branch: branch, ...run })) },
  };
  const mock = `#!${process.execPath}
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const args = process.argv.slice(2);
const data = JSON.parse(process.env.DEPENDENCY_FIXTURE);
let value;
if (args[0] === "pr" && args[1] === "view") value = data.labels;
else if (args[0] === "api" && args[1].includes("/pulls?")) value = data.prs;
else if (args[0] === "api" && args[1].includes("/commits?")) value = data.commits;
else if (args[0] === "api" && args[1].includes("/runs?")) value = data.runs;
else throw Error("Unexpected command: " + args.join(" "));
const jq = args.indexOf("--jq");
if (jq < 0) console.log(JSON.stringify(value));
else {
  const result = spawnSync("jq", ["-r", args[jq + 1]], { input: JSON.stringify(value), encoding: "utf8" });
  process.stdout.write(result.stdout);
  process.stderr.write(result.stderr);
  process.exit(result.status);
}
`;
  try {
    writeFileSync(join(dir, "gh"), mock, { mode: 0o755 });
    const result = spawnSync("bash", ["-eo", "pipefail", "-c", script], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: dir + ":" + process.env.PATH,
        DEPENDENCY_FIXTURE: JSON.stringify(fixture),
        GH_REPO: "fixture/repo",
        GITHUB_REPOSITORY_OWNER: "fixture",
        BRANCH: branch,
        SHA: "tested",
        GITHUB_OUTPUT: join(dir, "output"),
        ALLOW_MAJOR: "false",
        FIX: "false",
        WORKFLOWS: "lint.yml",
        BOT_EMAIL: "41898282+github-actions[bot]@users.noreply.github.com",
        FIX_MARK: "[dependabot-fix]",
      },
    });
    return {
      status: result.status,
      error: result.stderr,
      output: readFileSync(join(dir, "output"), "utf8"),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
