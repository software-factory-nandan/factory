---
name: "Bob: Tag"
description: A person mentioned the account or requested changes. Bob answers, and changes his pull request if needed.
run-name: "fixer ${{ inputs.owner }}/${{ inputs.repo }} #${{ inputs.number }}"
on:
  workflow_dispatch:
    inputs:
      owner: { description: "Owner of the repository", required: true, type: string }
      repo: { description: "Name of the repository", required: true, type: string }
      number: { description: "Issue or pull request", required: true, type: string }
      reason: { description: "Link to the comment or review", required: true, type: string }
permissions: { contents: read, issues: read, pull-requests: read, actions: read }
concurrency:
  group: fixer-${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}-${{ github.event.inputs.number }}
  queue: max
  job-discriminator: ${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}-${{ github.event.inputs.number }}
engine: { id: bob }
imports:
  - shared/bob.md
  - shared/target.md
  - shared/memory.md
timeout-minutes: 45
safe-outputs:
  push-to-pull-request-branch: { patch-format: am, target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}", target: "${{ github.event.inputs.number }}" }
  update-pull-request: { target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}", target: "${{ github.event.inputs.number }}" }
  add-comment: { target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}", target: "${{ github.event.inputs.number }}" }
  reply-to-pull-request-review-comment: { target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}", target: "${{ github.event.inputs.number }}", max: 10 }
  add-reviewer: { target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}", target: "${{ github.event.inputs.number }}", max: 1 }
---

# Answer a person

On #${{ github.event.inputs.number }}, someone wrote to you: ${{ github.event.inputs.reason }}

1. Read that comment or review, and the conversation around it.
2. Do what they ask, or answer. If you think it is wrong, say why instead. If they ask about failed checks, read the logs of those checks.
3. To change the pull request, check out its branch, commit and push. You may change only pull requests that you opened.
4. Reply once, where they wrote, in a few sentences.
5. If they had requested changes, request their review again with `add_reviewer`. Asking in a comment does not put it on their list.

If they corrected how you work, save that in your memory.
