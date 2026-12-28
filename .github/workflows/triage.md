---
description: Triages a new work item - labels, missing details, duplicates and a short report.

run-name: "triage ${{ inputs.target_repo }} #${{ inputs.number }} ${{ inputs.key }}"

on:
  workflow_dispatch:
    inputs:
      target_repo: { description: "Target repository (owner/name)", required: true, type: string }
      target_name: { description: "The target's name without its owner", required: true, type: string }
      number: { description: "Issue number in the target repository", required: true, type: string }
      stage: { description: "live, or staged to publish nothing", required: false, default: staged, type: string }
      key: { description: "What started this run (set by the router)", required: false, type: string }

concurrency:
  group: triage-${{ github.event.inputs.target_repo }}-${{ github.event.inputs.number }}
  job-discriminator: ${{ github.run_id }}

permissions:
  contents: read
  issues: read

safe-outputs:
  add-labels:
    target-repo: ${{ github.event.inputs.target_repo }}
    target: ${{ github.event.inputs.number }}
    allowed: [bug, feature, question, needs-info, priority/p0, priority/p1, priority/p2, duplicate, invalid, spam]
    max: 4
  add-comment:
    target-repo: ${{ github.event.inputs.target_repo }}
    target: ${{ github.event.inputs.number }}
    max: 1

timeout-minutes: 10
source: githubnext/agentics/workflows/issue-triage.md@139fa09ef17cde4135e696ff8e7af09bc5ddfa6e

engine:
  id: bob
imports:
  - shared/bob.md
  - shared/secret-scan.md
  - shared/target.md
---

# Issue Triage Assistant

Analyze issue #${{ github.event.inputs.number }} of `${{ github.event.inputs.target_repo }}` and help maintainers understand
and route it quickly. Base every conclusion on the issue, its discussion, and
repository context. Do not invent missing details.

## 1. Gather context

1. Read the issue and its comments.
2. Inspect the repository's available labels.
3. Search open and recent closed issues for the same symptoms, request, error
   messages, affected component, or expected behavior.
4. Read the code and documentation in `target/` when it clarifies expected
   behavior. Do not run the setup or the tests: triage only reads.

## 2. Assess completeness

Decide whether the issue contains enough information for meaningful triage.

For a bug, look for reproduction steps, expected and actual behavior, relevant
logs or errors, and environment details. For a feature or task, look for the
problem being solved, desired outcome, and enough scope to understand the request.

If the target has issue templates (`.github/ISSUE_TEMPLATE/`), the one for this type of issue shows what its maintainers
need. Use it to find what is missing. An issue that has the details in another layout is complete.

If essential details are missing:

- apply `needs-info` when that label exists
- ask only the specific questions needed to proceed
- do not guess a type, priority, or solution

If the issue is clearly spam, gibberish, or a test submission, apply `spam` or
`invalid` when available and explain the assessment briefly. Do not perform the
remaining triage.

## 3. Classify and prioritize

Choose only labels that already exist and are directly supported by the issue.
Apply at most one type label and one priority label, plus `needs-info` or
`duplicate` when appropriate.

Use priority labels consistently:

- `priority/p0`: active security incident, severe data loss, or broad outage
- `priority/p1`: major regression or blocker with no reasonable workaround
- `priority/p2`: normal actionable work without immediate operational impact

Labels can trigger other automation. Prefer leaving a label unset over applying
one speculatively.

## 4. Find duplicates and related issues

Distinguish between:

- **Duplicate**: high confidence that another issue describes the same problem
  or request. Apply `duplicate` and cite the issue number.
- **Related**: shared component or context, but a distinct problem or request.
  Mention it without applying `duplicate`.

Include no more than three useful matches. Never mark an issue duplicate based
only on similar words in the title.

## 5. Assess next steps

Classify coding-agent suitability:

- **Suitable**: requirements and success criteria are clear, and the scope is
  self-contained.
- **Needs more info**: likely actionable after specific missing details arrive.
- **Needs maintainer judgment**: requires product, policy, architecture, or
  cross-team decisions.

Suggest a focused next step when the evidence supports one. Do not turn triage
into a speculative implementation plan.

## 6. Report

Post one concise comment for maintainers:

```markdown
## Triage report

[Two or three sentences summarizing the issue and recommended routing.]

| Assessment | Result | Reasoning |
|---|---|---|
| Type | [type or unset] | [brief evidence] |
| Priority | [priority or unset] | [brief evidence] |
| Coding agent | [suitability] | [brief evidence] |

### Similar issues
- #[number] — [duplicate or related, with a brief reason]

### Next step
[One focused action or the specific information still needed.]
```

Omit “Similar issues” when there are no useful matches. For an incomplete issue,
replace the table with concise clarifying questions. Keep the report factual,
respectful, and easy to scan.
