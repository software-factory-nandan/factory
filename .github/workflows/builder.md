---
name: "Bob: Build"
description: An issue was assigned to the account. Bob builds it.
run-name: "builder ${{ inputs.owner }}/${{ inputs.repo }} #${{ inputs.number }}"
on:
  workflow_dispatch:
    inputs:
      owner: { description: "Owner of the repository", required: true, type: string }
      repo: { description: "Name of the repository", required: true, type: string }
      number: { description: "Issue or pull request", required: true, type: string }
permissions: { contents: read, issues: read, pull-requests: read, actions: read }
concurrency:
  group: builder-${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}-${{ github.event.inputs.number }}
  queue: max
  job-discriminator: ${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}-${{ github.event.inputs.number }}
engine: { id: bob }
imports:
  - shared/bob.md
  - shared/target.md
  - shared/memory.md
timeout-minutes: 45
safe-outputs:
  create-pull-request: { patch-format: am, target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}", draft: true, fallback-as-issue: false }
  add-comment: { target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}", target: "${{ github.event.inputs.number }}" }
---

# Build an issue

Build issue #${{ github.event.inputs.number }}.

1. Read the issue, its comments and the code. If it is too unclear, ask your questions in a comment and stop.
2. For a bug, write a test that fails because of it. Then make the smallest change that solves the issue, and run its tests.
3. Open one draft pull request from a branch named `factory/issue-${{ github.event.inputs.number }}`. Follow the repository's template, add the labels
   that fit, and include `Closes #${{ github.event.inputs.number }}`.

If you cannot get it to work, open no pull request. Say in a comment what you tried and what stops you.
