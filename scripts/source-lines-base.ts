import { execFileSync } from "node:child_process";

export function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 128 * 1024 * 1024 });
}

export function selectGreen(
  runs: string,
  head: string,
  ancestor: (sha: string) => boolean,
  includeHead = false,
): string | undefined {
  for (const line of runs.split(/\r?\n/)) {
    const [sha, event, title] = line.split("\t");
    if (!event || !["push", "workflow_dispatch", "schedule", "workflow_run"].includes(event)) {
      continue;
    }
    const sources = title?.match(/\b[0-9a-f]{40}\b/g) ?? [];
    if (event === "workflow_run" && sources.length !== 1) continue;
    const candidate = event === "workflow_run" ? sources[0] : sha;
    if (
      candidate &&
      /^[0-9a-f]{40}$/.test(candidate) &&
      (includeHead || candidate !== head) &&
      ancestor(candidate)
    )
      return candidate;
  }
  return undefined;
}

function lastGreen(head: string): string | undefined {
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
        ".workflow_runs[] | [.head_sha, .event, .display_title] | @tsv",
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    );
    return selectGreen(runs, head, (sha) => {
      try {
        git("merge-base", "--is-ancestor", sha, head);
        return true;
      } catch {
        return false;
      }
    });
  } catch {
    console.warn("Source lines: last successful Checks run could not be read.");
    return undefined;
  }
}

function mergeBase(ref: string | undefined, head: string): string | undefined {
  if (!ref || /^0+$/.test(ref)) return undefined;
  const sha = git("rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`).trim();
  const base = git("merge-base", sha, head).trim();
  return base !== head ? base : undefined;
}

export function resolveBase(explicit: string | undefined): string | undefined {
  const head = git("rev-parse", "HEAD").trim();
  const requested = mergeBase(explicit, head);
  if (requested) return requested;
  const green = lastGreen(head);
  if (green) return green;
  try {
    const event = mergeBase(process.env.SOURCE_LINES_EVENT_BASE, head);
    if (event) return event;
  } catch {
    console.warn("Source lines: event base could not be resolved in this history.");
  }
  if (git("rev-parse", "--is-shallow-repository").trim() === "true")
    throw new Error("Source lines: full Git history is required to resolve the baseline.");
  const parents = git("rev-list", "--parents", "-n", "1", head).trim().split(" ");
  console.warn("Source lines: no green baseline or event base; comparing with the first parent.");
  return parents[1];
}
