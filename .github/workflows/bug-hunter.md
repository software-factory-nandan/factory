---
name: "Bob: Hunt bugs"
description: Looks for real bugs that nobody has reported.
run-name: "bug-hunter ${{ inputs.owner }}/${{ inputs.repo }}"
on:
  workflow_dispatch:
    inputs:
      owner: { description: "Owner of the repository", required: true, type: string }
      repo: { description: "Name of the repository", required: true, type: string }
permissions: { contents: read, issues: read, pull-requests: read, actions: read }
concurrency:
  group: bug-hunter-${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}
  queue: max
  job-discriminator: ${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}
engine: { id: bob }
imports:
  - shared/bob.md
  - shared/target.md
  - shared/memory.md
timeout-minutes: 45
safe-outputs:
  create-issue: { target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}", max: 2 }
---

# Hunt for bugs

1. Pick one part: what changed in the last month, or code with many branches and few tests.
2. Suspect something, then prove it with a small test that fails because of it. No proof, no bug.
3. Drop what is already reported or was decided on purpose.
4. Open an issue for each proven bug, two at most, following the repository's template. Do not fix it.

Finding nothing is a good result. A security hole does not belong in a public issue: say only in this run's summary that a person should look.
