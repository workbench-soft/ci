import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";

const workflow = readFileSync(".github/workflows/dependabot-auto-merge.yml", "utf8");
const mergeScript = readFileSync("scripts/dependabot-merge-now.sh", "utf8");
const policy = mergeScript
  .split("# dependency-policy-start:")[1]!
  .split("\n")
  .slice(1)
  .join("\n")
  .split("# dependency-policy-end")[0]!;
const commit = (type: string, login = "dependabot[bot]", verified = true) => ({
  author: { login },
  commit: {
    verification: { verified },
    message: `Bump dependency\n\n---\nupdated-dependencies:\n- dependency-name: example\n  update-type: version-update:semver-${type}\n...\n`,
  },
});
function decision(commits: unknown[], allow = false) {
  const result = spawnSync(
    "bash",
    ["-eo", "pipefail", "-c", `say() { echo "$2"; }\n${policy}\necho eligible`],
    {
      encoding: "utf8",
      env: { ...process.env, commits: JSON.stringify(commits), ALLOW_MAJOR: String(allow) },
    },
  );
  expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: "" });
  return result.stdout.trim();
}

test.each(["patch", "minor"])("%s updates remain eligible", (type) => {
  expect(decision([commit(type)])).toBe("eligible");
});
test("major metadata blocks a mixed group without relying on a label", () => {
  expect(decision([commit("patch"), commit("major")])).toBe("stop");
  expect(decision([commit("major")], true)).toBe("eligible");
});
test("unknown, unsigned and human commits remain blocked", () => {
  for (const value of [
    [],
    [commit("unknown")],
    [commit("patch", "dependabot[bot]", false)],
    [commit("patch", "person")],
    Array.from({ length: 100 }, () => commit("patch")),
  ]) {
    expect(decision(value)).toBe("stop");
  }
});
test("only a marked automation fix can accompany verified bot metadata", () => {
  const fix = {
    author: { login: "github-actions[bot]" },
    commit: { verification: { verified: true }, message: "fix [dependabot-fix]" },
  };
  expect(decision([commit("patch"), fix])).toBe("eligible");
  expect(decision([fix])).toBe("stop");
  for (const verification of [undefined, { verified: false }]) {
    expect(decision([commit("patch"), { ...fix, commit: { ...fix.commit, verification } }])).toBe(
      "stop",
    );
  }
  expect(
    decision([commit("patch"), { ...fix, commit: { ...fix.commit, message: "unrelated change" } }]),
  ).toBe("stop");
});
test("public PR validation does not require a privileged PR trigger", () => {
  expect(readFileSync(".github/workflows/lint.yml", "utf8")).toMatch(/^  pull_request:/m);
  expect(readFileSync(".github/workflows/merge-dependabot.yml", "utf8")).not.toMatch(
    /^  pull_request_target:/m,
  );
  expect(mergeScript).toContain('-f sha="$SHA"');
  expect(workflow).not.toContain("pull_request_target");
  expect(workflow).not.toContain("gh pr checks");
  expect(readFileSync(".github/workflows/dependabot-ready.yml", "utf8")).toMatch(
    /^  pull_request:/m,
  );
});
