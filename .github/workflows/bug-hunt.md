---
description: Looks for a real bug in a target, once a week. Off unless the target lists it in targets.json.
run-name: "bug-hunt ${{ inputs.target_repo }}"
on:
  workflow_dispatch:
    inputs:
      target_repo: { description: "owner/name", required: true, type: string }
      target_name: { description: "name", required: true, type: string }
      branch: { description: "Branch to work from", required: true, type: string }
      stage: { description: "live, or staged to publish nothing", default: staged, type: string }
concurrency:
  group: ${{ github.event.inputs.target_repo }}-bug-hunt
  job-discriminator: ${{ github.run_id }}
permissions: { contents: read, issues: read, pull-requests: read }
engine: { id: bob }
imports:
  - shared/bob.md
  - shared/target.md
  - shared/secret-scan.md
timeout-minutes: 30
safe-outputs:
  create-issue: { target-repo: "${{ github.event.inputs.target_repo }}", labels: [bug], max: 2 }
---

# Hunt for bugs

Find real bugs in this repository that nobody has reported.

1. Pick one part: what changed in the last month (`git log`), or code with many branches and few tests. Do not try to
   cover everything.
2. Suspect something, then prove it: write a small test that fails because of it. No proof, no bug.
3. Search open and recently closed issues, and drop what is already known or was decided on purpose.
4. Open an issue for each proven bug, two at most, following the repository's bug report template. Say what goes wrong for a user,
   how to see it, and the failing test. Do not fix it.

Finding nothing is a good result. A security hole does not belong in a public issue: say only in this run's summary that a
person should look at that part.
