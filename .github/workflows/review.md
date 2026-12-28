---
description: The checks on the factory's pull request passed, or a person asked for a review. Bob reviews it.
run-name: "review ${{ inputs.target_repo }} #${{ inputs.number }}"
on:
  workflow_dispatch:
    inputs:
      target_repo: { description: "owner/name", required: true, type: string }
      target_name: { description: "name", required: true, type: string }
      number: { description: "Issue or pull request", required: true, type: string }
      branch: { description: "Branch to work from", required: true, type: string }
      stage: { description: "live, or staged to publish nothing", default: staged, type: string }
concurrency:
  group: ${{ github.event.inputs.target_repo }}-${{ github.event.inputs.number }}
  job-discriminator: ${{ github.run_id }}
permissions: { contents: read, issues: read, pull-requests: read }
engine: { id: bob }
imports:
  - shared/bob.md
  - shared/target.md
  - shared/secret-scan.md
  - shared/review/correctness.md
  - shared/review/practices.md
timeout-minutes: 30
safe-outputs:
  create-pull-request-review-comment: { target-repo: "${{ github.event.inputs.target_repo }}", target: "${{ github.event.inputs.number }}", max: 5 }
  submit-pull-request-review: { target-repo: "${{ github.event.inputs.target_repo }}", target: "${{ github.event.inputs.number }}", allowed-events: [COMMENT] }
---

# Review a pull request

Review pull request #${{ github.event.inputs.number }}. Its branch is `origin/${{ github.event.inputs.branch }}`.

1. Read the change, the issue it closes and the code around it. Run the tests.
2. Go through the review areas above. Comment on the exact line of each real problem, five at most. Prove a problem before
   you report it, and skip matters of taste.
3. Submit one short review for the person who decides: does it do what the issue asked, what must be fixed, and what you
   could not check. Only wrong behaviour or a missing test must be fixed; the rest is a suggestion.
