#!/usr/bin/env bash
set -euo pipefail
say() { echo "$1"; }
pr=$(gh api "repos/$GH_REPO/pulls?head=$GITHUB_REPOSITORY_OWNER:$BRANCH&state=open" |
  jq -r --arg repo "$GH_REPO" '[.[] | select(
    .user.login == "dependabot[bot]" and .head.repo.full_name == $repo
  )][0] | if . == null then "" else "\(.number) \(.head.sha) \(.base.ref)" end')
[ -n "$pr" ] || { say "No eligible open Dependabot PR." stop; exit 0; }
read -r number SHA BASE <<< "$pr"
commits=$(gh api "repos/$GH_REPO/pulls/$number/commits?per_page=100")
if [[ $BASE != main || $SHA != "${TESTED_SHA:-}" ]]; then
  say "No successful validation for this head." stop
  exit 0
fi
jobs=$(gh api "repos/$GH_REPO/actions/runs/$RUN_ID/jobs?per_page=100")
if ! jq -e '.total_count > 0 and .total_count == (.jobs | length) and
  all(.jobs[]; .conclusion == "success")' <<< "$jobs" >/dev/null; then
  say "Validation jobs are missing, skipped or unsuccessful." stop
  exit 0
fi
# The commit list and the guarded merge must refer to the same head.
if ! jq -e --arg head "$SHA" 'last.sha == $head' <<< "$commits" >/dev/null; then
  say "Commit list does not match the current PR head." stop
  exit 0
fi
# dependency-policy-start: signed bot metadata is always required.
if ! jq -e 'length > 0 and length < 100 and all(.[];
  (.author.login == "dependabot[bot]" and .commit.verification.verified == true and
    (.commit.message | test("(?m)^  update-type: version-update:semver-(major|minor|patch)$"))) or
  (.author.login == "github-actions[bot]" and .commit.verification.verified == true and
    (.commit.message | contains("[dependabot-fix]"))))'   <<< "$commits" >/dev/null; then
  say "Unverified or unclassified commits require review." stop
  exit 0
fi
types=$(jq -r '.[] | select(.author.login == "dependabot[bot]") | .commit.message' <<< "$commits" |
  sed -nE 's/^  update-type: (version-update:semver-(major|minor|patch))$/\1/p')
if [ -z "$types" ] || { [ "$ALLOW_MAJOR" != true ] && grep -qx 'version-update:semver-major' <<< "$types"; }; then
  say "Major or missing version metadata requires review." stop
  exit 0
fi
# dependency-policy-end
labels=$(gh pr view "$number" --json labels --jq '[.labels[].name] | join(" ")')
case " $labels " in *" needs-person "*) say "PR #$number needs a decision." stop; exit 0 ;; esac
# Ensure post-merge validation and publication can start after PR validation.
active=$(gh api "repos/$GH_REPO/actions/workflows?per_page=100"   --jq '.workflows[] | select(.state == "active") | .path | select(startswith(".github/workflows/")) | ltrimstr(".github/workflows/")')
for paired in $active; do
  yaml=$(gh workflow view "$paired" --ref "$BASE" --yaml) || continue
  grep -Eq '^  push:' <<< "$yaml" || continue
  grep -Eq "wait-for-checks.sh|release-gate.sh" <<< "$yaml" || continue
  check=$(sed -nE 's/^[[:space:]]*CHECKS_WORKFLOW:[[:space:]]*([^[:space:]]+).*$/\1/p' <<< "$yaml" | tr -d '\042\047' | head -n 1)
  case " $WORKFLOWS " in *" ${check:-checks.yml} "*) ;; *) continue ;; esac
  case " $WORKFLOWS " in *" $paired "*) ;; *) WORKFLOWS="$WORKFLOWS $paired" ;; esac
done
for workflow in $WORKFLOWS; do
  if ! gh workflow view "$workflow" --ref "$BASE" --yaml |
    grep -Eq '^[[:space:]]*workflow_dispatch:'; then
    echo "::error::$workflow cannot dispatch post-merge; leave PR safe."
    exit 1
  fi
done
# A green head behind main could yield an untested squash tree.
status=$(gh api "repos/$GH_REPO/compare/$BASE...$SHA" --jq '.status')
if [ "$status" != ahead ]; then
  if [[ "$status" =~ ^(behind|diverged)$ ]] &&
    jq -e 'all(.[]; .author.login == "dependabot[bot]") and (last.commit.committer.date | type == "string")' <<< "$commits" >/dev/null; then
    committed_at=$(jq -r 'last.commit.committer.date' <<< "$commits")
    requested=$(gh api --paginate "repos/$GH_REPO/issues/$number/comments?per_page=100" --jq '.[] | select(.body == "@dependabot rebase") | .created_at')
    if ! awk -v since="$committed_at" '$0 >= since { found = 1 } END { exit !found }' <<< "$requested"; then
      gh api --method POST "repos/$GH_REPO/issues/$number/comments" -f body='@dependabot rebase' >/dev/null
    fi
  fi
  echo "Main is not an ancestor of the tested head; wait for fresh bot checks."
  exit 0
fi
# GitHub rejects stale heads and any mandatory branch protection.
gh api --method PUT "repos/$GH_REPO/pulls/$number/merge"   -f merge_method=squash -f sha="$SHA" >/dev/null
echo "Merged #$number at head $SHA after successful validation."
if [ -z "$DISPATCH_TOKEN" ]; then
  echo "::warning::No dispatch_token; downstream workflow_run releases may not trigger."
  DISPATCH_TOKEN=$GH_TOKEN
fi
for workflow in $WORKFLOWS; do
  GH_TOKEN=$DISPATCH_TOKEN gh workflow run "$workflow" --ref "$BASE"
done
