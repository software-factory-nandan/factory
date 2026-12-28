---
name: "Bob: Review"
description: A pull request by the factory was opened, or a person asked for a review. A team of subagents reviews it.
run-name: "review ${{ inputs.owner }}/${{ inputs.repo }} #${{ inputs.number }}"
on:
  workflow_dispatch:
    inputs:
      owner: { description: "Owner of the repository", required: true, type: string }
      repo: { description: "Name of the repository", required: true, type: string }
      number: { description: "Issue or pull request", required: true, type: string }
permissions: { contents: read, issues: read, pull-requests: read, actions: read }
concurrency:
  group: review-${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}-${{ github.event.inputs.number }}
  queue: max
  job-discriminator: ${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}-${{ github.event.inputs.number }}
engine: { id: bob }
imports:
  - shared/bob.md
  - shared/target.md
  - shared/memory.md
  - shared/mcp/context7.md
  - shared/mcp/carbon.md
timeout-minutes: 30
checkout: # as in shared/target.md, with the code of every pull request
  - repository: ${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}
    path: target
    current: true
    fetch-depth: 100
    fetch: ["refs/pulls/open/*"]
safe-outputs:
  create-pull-request-review-comment: { target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}", target: "${{ github.event.inputs.number }}", max: 5 }
  submit-pull-request-review: { target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}", target: "${{ github.event.inputs.number }}", allowed-events: [COMMENT] }
---

# Review a pull request

Review pull request #${{ github.event.inputs.number }}.

1. Read the change and the issue it closes. Check out its code, `origin/pull/${{ github.event.inputs.number }}/head`, and install the dependencies, so that code and tests can run.
2. Start these subagents at the same time. Tell each where the code is and which files changed: `code-reviewer`, `security-reviewer`, and `ux-reviewer` if the change
   can be seen or used by people.
3. Check what they report yourself. Keep only real problems, and drop matters of taste.
4. Comment on the exact line of each problem, five at most. Then submit one short review for the person who decides: does it do what the issue
   asked, what must be fixed, and what you could not check.

## agent: `code-reviewer`
---
description: Finds wrong behaviour and missing tests
---
Look for wrong behaviour, missed cases, and tests that would pass without the change. When you suspect a wrong result, run the code to prove it.
Report each problem with its file, line, input, and actual and expected result.
## end agent: `code-reviewer`

## agent: `security-reviewer`
---
description: Finds security problems
---
Look for input that reaches a dangerous place unchecked, leaked secrets, missing permission checks and risky dependencies.
Report each problem with its file, line and how someone could use it.
## end agent: `security-reviewer`

## agent: `ux-reviewer`
---
description: Finds usability and accessibility problems
---
Look at what people see and use: keyboard, focus, names for screen readers, contrast, wording, and consistency with the components around it.
For Carbon components, check the guidance in the Carbon MCP server.
Report each problem with its file, line and who it affects.
## end agent: `ux-reviewer`
