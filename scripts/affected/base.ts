import { selectGreen } from "../source-lines-base.ts";
import { git, tryRun } from "./commands.ts";

function ancestor(sha: string): boolean {
  if (git("cat-file", "-e", `${sha}^{commit}`) === null)
    git("fetch", "--quiet", "--no-tags", "origin", sha);
  return git("merge-base", "--is-ancestor", sha, "HEAD") !== null;
}

// The newest green run of the same workflow on main whose commit sits under HEAD.
export function checksBase(workflowFile: string, head: string): [string | null, string] {
  const repo = process.env.GITHUB_REPOSITORY;
  if (!repo || !workflowFile) return [null, "no GitHub run to compare with, so every check runs"];
  const file = workflowFile.split("/").pop();
  const shas = tryRun("gh", [
    "api",
    `repos/${repo}/actions/workflows/${file}/runs?branch=main&status=success&per_page=30`,
    "--jq",
    ".workflow_runs[] | [.head_sha, .event, .display_title] | @tsv",
  ]);
  if (shas === null) return [null, `the runs of ${file} could not be read, so every check runs`];
  const sha = selectGreen(
    shas,
    head,
    (candidate) => candidate === head || ancestor(candidate),
    true,
  );
  if (sha === head) return [sha, `${head} passed ${file} already`];
  if (sha) return [sha, ""];
  return [null, `no green ${file} run on main sits under ${head}, so every check runs`];
}

export function releaseBase(tag: string): [string | null, string] {
  const last = git("describe", "--tags", "--abbrev=0", "--match", tag, "HEAD");
  if (last === null) return [null, `no tag matches ${tag}, so the whole product builds`];
  return [git("rev-list", "-n", "1", last), ""];
}

export function compareBase(base: string | null, why: string) {
  if (base === null) return { base, why, files: [] };
  const diff = git("diff", "--name-only", base, "HEAD", "--");
  if (diff === null)
    return {
      base: null,
      why: `could not compare ${base} with HEAD, so everything runs`,
      files: [],
    };
  return { base, why, files: diff.split("\n").filter(Boolean) };
}
