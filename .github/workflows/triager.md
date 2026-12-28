---
name: "Bob: Triage"
description: A new issue. Bob labels it and asks for what is missing.
run-name: "triager ${{ inputs.owner }}/${{ inputs.repo }} #${{ inputs.number }}"
on:
  workflow_dispatch:
    inputs:
      owner: { description: "Owner of the repository", required: true, type: string }
      repo: { description: "Name of the repository", required: true, type: string }
      number: { description: "Issue or pull request", required: true, type: string }
permissions: { contents: read, issues: read, pull-requests: read, actions: read }
concurrency:
  group: triager-${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}-${{ github.event.inputs.number }}
  queue: max
  job-discriminator: ${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}-${{ github.event.inputs.number }}
engine: { id: bob }
imports:
  - shared/bob.md
  - shared/target.md
  - shared/memory.md
timeout-minutes: 15
safe-outputs:
  add-labels: { target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}", target: "${{ github.event.inputs.number }}", max: 1 }
  add-comment: { target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}", target: "${{ github.event.inputs.number }}" }
---

# Triage an issue

Triage issue #${{ github.event.inputs.number }}. Only read: no setup, no tests, no changes.

1. Read the issue and the code it is about.
2. Search for the same problem in other issues. Call it a duplicate only if you are sure.
3. Add the few labels that fit best.
4. Comment in a few sentences: the cause or the need, and what is missing or must be decided first. A person starts the work by assigning
   the issue to `@software-factory-nandan`.
