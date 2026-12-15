import { execFileSync } from "node:child_process";
import { selectGreen, successfulRunArgs } from "./workflow-baseline.ts";

export { selectGreen } from "./workflow-baseline.ts";

export function git(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", maxBuffer: 128 * 1024 * 1024 });
}

function lastGreen(head: string): string | undefined {
  const repo = process.env.GITHUB_REPOSITORY;
  const workflow = process.env.GITHUB_WORKFLOW_REF?.split("@")[0]?.split("/").pop();
  if (!repo || !workflow) return undefined;
  try {
    const runs = execFileSync(
      "gh",
      successfulRunArgs(repo, workflow),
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
