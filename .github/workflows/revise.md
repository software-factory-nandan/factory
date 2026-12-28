---
description: A person mentioned the account or requested changes, or checks failed on the factory's pull request. Bob deals with it.
run-name: "revise ${{ inputs.target_repo }} #${{ inputs.number }}"
on:
  workflow_dispatch:
    inputs:
      target_repo: { description: "owner/name", required: true, type: string }
      target_name: { description: "name", required: true, type: string }
      number: { description: "Issue or pull request", required: true, type: string }
      branch: { description: "Branch to work from", required: true, type: string }
      stage: { description: "live, or staged to publish nothing", default: staged, type: string }
      reason: { description: "Link to a comment or review, or: failed checks", required: true, type: string }
concurrency:
  group: ${{ github.event.inputs.target_repo }}-${{ github.event.inputs.number }}
  job-discriminator: ${{ github.run_id }}
permissions: { contents: read, issues: read, pull-requests: read, actions: read }
engine: { id: bob }
imports:
  - shared/bob.md
  - shared/target.md
  - shared/secret-scan.md
timeout-minutes: 30
steps:
  - name: Get the logs of the failed checks
    if: github.event.inputs.reason == 'failed checks'
    env:
      GH_TOKEN: ${{ github.token }}
      REPO: ${{ github.event.inputs.target_repo }}
      BRANCH: ${{ github.event.inputs.branch }}
    run: |
      mkdir -p /tmp/gh-aw/agent
      sha=$(git -C target rev-parse "origin/$BRANCH")
      for run in $(gh run list -R "$REPO" --commit "$sha" --status failure --json databaseId -q '.[].databaseId'); do
        gh run view "$run" -R "$REPO" --log-failed | tail -300
      done > /tmp/gh-aw/agent/failed.log
safe-outputs:
  push-to-pull-request-branch: { target-repo: "${{ github.event.inputs.target_repo }}", target: "${{ github.event.inputs.number }}", fallback-as-pull-request: false, patch-format: am }
  update-pull-request: { target-repo: "${{ github.event.inputs.target_repo }}", target: "${{ github.event.inputs.number }}" }
  add-comment: { target-repo: "${{ github.event.inputs.target_repo }}", target: "${{ github.event.inputs.number }}" }
  reply-to-pull-request-review-comment: { target-repo: "${{ github.event.inputs.target_repo }}", target: "${{ github.event.inputs.number }}", max: 10 }
  add-reviewer: { target-repo: "${{ github.event.inputs.target_repo }}", target: "${{ github.event.inputs.number }}", max: 1 }
---

# Deal with what came back

On #${{ github.event.inputs.number }}, this came back: **${{ github.event.inputs.reason }}**

- **A link:** someone wrote to you. Read that comment or review and the conversation around it. If it belongs to a review, deal
  with all of that review's comments. Do what they ask, or answer. If you think it is wrong, say why instead.
- **Failed checks:** the end of each failed job's log is in `/tmp/gh-aw/agent/failed.log`. Find the cause, and do not assume a
  failure is not real because it does not happen here. If this pull request did not cause it, change nothing.

To change the pull request, check out `${{ github.event.inputs.branch }}`, commit and push. You can push only to your own pull requests.
**Wait for the result of the push** before you change the description or say anything is done.

Then reply once, where they wrote, in a few sentences. If they had requested changes, ask them for a new review. On an issue you
cannot build from here: say that assigning it to `@software-factory-nandan` starts that.
