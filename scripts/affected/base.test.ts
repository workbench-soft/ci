import { afterEach, describe, expect, it, vi } from "vitest";
import { checksBase, compareBase, releaseBase } from "./base.ts";
import { git, tryRun } from "./commands.ts";
import { decide } from "./decide.ts";

vi.mock("./commands.ts", () => ({
  git: vi.fn<typeof git>(),
  tryRun: vi.fn<typeof tryRun>(),
}));

const head = "a".repeat(40);
const wrapper = "b".repeat(40);
const source = "c".repeat(40);
const older = "d".repeat(40);

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});

describe("affected baseline selection", () => {
  it("skips ambiguous callback wrappers and checks the actual recorded source", () => {
    vi.stubEnv("GITHUB_REPOSITORY", "fixture/repo");
    vi.mocked(tryRun).mockReturnValue(
      [
        `${wrapper}\tworkflow_run\tRelease ${source} ${older}`,
        `${wrapper}\tworkflow_run\tRelease ${source}`,
      ].join("\n"),
    );
    vi.mocked(git).mockReturnValue("");
    expect(checksBase(".github/workflows/checks.yml", head)).toEqual([source, ""]);
    expect(tryRun).toHaveBeenCalledWith("gh", [
      "api",
      "repos/fixture/repo/actions/workflows/checks.yml/runs?branch=main&status=success&per_page=30",
      "--jq",
      ".workflow_runs[] | [.head_sha, .event, .display_title] | @tsv",
    ]);
    expect(git).toHaveBeenCalledWith("merge-base", "--is-ancestor", source, "HEAD");
    expect(git).not.toHaveBeenCalledWith("merge-base", "--is-ancestor", wrapper, "HEAD");
  });

  it("checks everything if the successful run inventory cannot be read", () => {
    vi.stubEnv("GITHUB_REPOSITORY", "fixture/repo");
    vi.mocked(tryRun).mockReturnValue(null);
    expect(checksBase(".github/workflows/checks.yml", head)).toEqual([
      null,
      "the runs of checks.yml could not be read, so every check runs",
    ]);
    expect(git).not.toHaveBeenCalled();
  });

  it("resolves release tags to their checked commit", () => {
    vi.mocked(git).mockReturnValueOnce("v1.2.3").mockReturnValueOnce(source);
    expect(releaseBase("v*")).toEqual([source, ""]);
    expect(git).toHaveBeenLastCalledWith("rev-list", "-n", "1", "v1.2.3");
  });
});

describe("affected change comparison", () => {
  it("runs all checks when Git cannot compare the baseline", () => {
    vi.mocked(git).mockReturnValue(null);
    const result = decide({
      ...compareBase(source, ""),
      config: {},
      product: "",
      workflowFile: ".github/workflows/checks.yml",
      workspace: [],
      changed: [],
      closures: {},
    });
    expect(git).toHaveBeenCalledWith("diff", "--name-only", source, "HEAD", "--");
    expect(result).toMatchObject({ run: true, all: true, base: "" });
    expect(result.reasons).toContain(`could not compare ${source} with HEAD, so everything runs`);
  });

  it("preserves a successfully compared baseline with no changes", () => {
    vi.mocked(git).mockReturnValue("");
    expect(compareBase(source, "")).toEqual({ base: source, why: "", files: [] });
  });
});
