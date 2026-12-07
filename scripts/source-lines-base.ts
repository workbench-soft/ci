import { execFileSync } from "node:child_process";

export function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 128 * 1024 * 1024 });
}

function lastGreen(): string | undefined {
  const repo = process.env.GITHUB_REPOSITORY;
  const workflow = process.env.GITHUB_WORKFLOW_REF?.split("@")[0]?.split("/").pop();
  if (!repo || !workflow) return undefined;
  try {
    const runs = execFileSync(
      "gh",
      [
        "api",
        `repos/${repo}/actions/workflows/${workflow}/runs?branch=main&status=success&per_page=30`,
        "--jq",
        ".workflow_runs[] | [.head_sha, .display_title] | @tsv",
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    for (const line of runs.split("\n")) {
      const [head, title] = line.split("\t");
      const sha = title?.match(/\b[0-9a-f]{40}\b/)?.[0] ?? head;
      if (!sha || !/^[0-9a-f]{40}$/.test(sha)) continue;
      try {
        git("merge-base", "--is-ancestor", sha, "HEAD");
        return sha;
      } catch {
        // The run can belong to history that was replaced by a force push.
      }
    }
  } catch {
    console.warn("Source lines: last successful Checks run could not be read.");
  }
  return undefined;
}

export function resolveBase(explicit: string | undefined): string | undefined {
  if (explicit && !/^0+$/.test(explicit)) return explicit;
  const green = lastGreen();
  if (green) return green;
  const event = process.env.SOURCE_LINES_EVENT_BASE;
  if (event && !/^0+$/.test(event)) return event;
  const parents = git("rev-list", "--parents", "-n", "1", "HEAD").trim().split(" ");
  console.warn("Source lines: no green baseline or event base; comparing with the first parent.");
  return parents[1];
}
