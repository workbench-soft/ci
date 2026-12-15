export function successfulRunArgs(repo: string, workflow: string): string[] {
  return [
    "api",
    `repos/${repo}/actions/workflows/${workflow}/runs?branch=main&status=success&per_page=30`,
    "--jq",
    ".workflow_runs[] | [.head_sha, .event, .display_title] | @tsv",
  ];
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
