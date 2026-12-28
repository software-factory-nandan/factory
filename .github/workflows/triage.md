---
description: A new issue by someone who works on the target. Bob labels it and asks for what is missing.
run-name: "triage ${{ inputs.target_repo }} #${{ inputs.number }}"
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
  add-labels: { target-repo: "${{ github.event.inputs.target_repo }}", target: "${{ github.event.inputs.number }}", max: 1 }
  add-comment: { target-repo: "${{ github.event.inputs.target_repo }}", target: "${{ github.event.inputs.number }}" }
---

# Triage an issue

Triage issue #${{ github.event.inputs.number }}. Only read: no setup, no tests, no changes.

1. Read the issue and the code it is about. The repository's issue templates show what its maintainers need to know.
2. Search open and recently closed issues for the same problem. Call it a duplicate only if you are sure.
3. Label it.
4. Comment in a few sentences: the cause or the need, similar issues, and whether you could build it now. Name any decision a
   person has to make first. If something is missing, ask for exactly that. Do not
   offer to build it: a person starts that by assigning it to `@software-factory-nandan`.
