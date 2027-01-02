import { spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

type Run = { id: number; status: string; conclusion: string | null; head_branch?: string };
type Options = {
  head?: string;
  commitHead?: string;
  major?: boolean;
  allowMajor?: boolean;
  labels?: string[];
  unsigned?: boolean;
  unclassified?: boolean;
  human?: boolean;
  dispatchable?: boolean;
  rejectMerge?: boolean;
  baseStatus?: string;
  rebased?: boolean;
};
export function decide(runs: Run[], options: Options = {}) {
  const dir = mkdtempSync(join(tmpdir(), "dependency-state-"));
  const branch = "dependabot/npm/example";
  const trace = join(dir, "trace");
  const bot = options.human ? "a-person" : "dependabot[bot]";
  const update = options.unclassified ? "unknown" : options.major ? "major" : "patch";
  const fixture = {
    prs: [
      {
        number: 42,
        user: { login: "dependabot[bot]" },
        head: { sha: options.head ?? "tested", repo: { full_name: "fixture/repo" } },
        base: { ref: "main" },
      },
    ],
    commits: [
      {
        sha: options.commitHead ?? options.head ?? "tested",
        author: { login: bot },
        commit: {
          verification: { verified: !options.unsigned },
          committer: { date: "2027-01-01T00:00:00Z" },
          message: "Bump package\n  update-type: version-update:semver-" + update,
        },
      },
    ],
    labels: { labels: (options.labels ?? []).map((name) => ({ name })) },
    runs,
    dispatchable: options.dispatchable !== false,
    rejectMerge: !!options.rejectMerge,
    baseStatus: options.baseStatus ?? "ahead",
    rebased: !!options.rebased,
  };
  const gh = join(dir, "gh");
  try {
    copyFileSync(new URL("./dependabot-state-gh-mock.cjs", import.meta.url), gh);
    chmodSync(gh, 0o755);
    writeFileSync(trace, "");
    const script = readFileSync(new URL("./dependabot-merge-now.sh", import.meta.url), "utf8");
    const result = spawnSync("bash", ["-eo", "pipefail", "-c", script], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: dir + ":" + process.env.PATH,
        DEPENDENCY_FIXTURE: JSON.stringify(fixture),
        GH_TRACE: trace,
        GH_TOKEN: "fixture-token",
        GH_REPO: "fixture/repo",
        GITHUB_REPOSITORY_OWNER: "fixture",
        TESTED_SHA: "tested",
        RUN_ID: "123",
        BRANCH: branch,
        ALLOW_MAJOR: String(!!options.allowMajor),
        WORKFLOWS: "lint.yml",
        DISPATCH_TOKEN: "fixture-token",
      },
    });
    return {
      status: result.status,
      error: result.stderr,
      output: result.stdout,
      trace: readFileSync(trace, "utf8"),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
