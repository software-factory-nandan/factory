---
description: A person assigned an issue to the account. Bob builds it.
run-name: "build ${{ inputs.target_repo }} #${{ inputs.number }}"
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
timeout-minutes: 30
safe-outputs:
  create-pull-request: { target-repo: "${{ github.event.inputs.target_repo }}", draft: true, fallback-as-issue: false, patch-format: am, auto-close-issue: false }
  add-comment: { target-repo: "${{ github.event.inputs.target_repo }}", target: "${{ github.event.inputs.number }}" }
---

# Build an issue

Build issue #${{ github.event.inputs.number }}.

1. Read the issue, its comments and the code it is about. If it is too unclear to build, ask your questions in a comment and stop.
2. For a bug, write a test that fails because of it. Then make the smallest change that solves the issue, and run the tests.
3. Open one draft pull request, and label it. Fill in the repository's pull request template if it has one: tick only what you
   did, strike through what does not apply, and cut the `#` and what follows from its links to files. Checks have not run yet.
   Include `Closes #${{ github.event.inputs.number }}`.

If you cannot get it to work, do not open a pull request. Say in a comment what you tried and what stops you.
