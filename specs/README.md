# The factory

**One repository, many targets.** All workflows live here. A target needs only the App and the account; it gets branches, pull
requests, issues and comments, never factory files. This is gh-aw's
[central automation repository](https://github.github.com/gh-aw/patterns/central-repo-ops/).

```mermaid
flowchart LR
  target["Target repository"] -->|"App webhook"| hook["webhook/"]
  client["Web client"] -->|"start"| flows
  hook -->|"start"| flows["Workflows"]
  flows -->|"publish as the App"| target
  flows <--> memory[("Branch memory/bob")]
```

## Workflows

| Workflow | Starts when | May only |
| --- | --- | --- |
| `triager` | Someone of the team opens an issue | Label and comment |
| `builder` | An issue is assigned to `software-factory-nandan` | Open one draft pull request, or comment |
| `reviewer` | Bob opens a pull request, or a person asks the account for a review | Comment on the pull request |
| `fixer` | Someone of the team mentions the account, or requests changes on Bob's pull request | Update that pull request, and comment |
| `bug-hunter` | A person starts it | Open issues, 2 at most |

Each can also be started by hand, with the repository and number. On GitHub, Bob's workflows are named `Bob: …`, and the jobs that check and
publish this repository `Factory: …`.

The web client has its own spec: [web-client.md](web-client.md).

## Rules

1. **Do it as gh-aw documents it.** Before writing code, look for what gh-aw has. A deviation is listed below, with its reason.
2. **People decide.** No workflow can approve or merge.
3. **Bob never writes.** He runs read-only, and gh-aw publishes what he asks for, with a token for that one target.
4. **The webhook decides only which workflow starts.** It checks GitHub's signature, lets in only the accounts in the settings, and
   ignores strangers, bots and forks. The team is GitHub's owner, member or collaborator.
5. **Labels:** only those the target has. gh-aw refuses others.
6. **Limits:** the settings cap what a run may spend, and one run at a time for a workflow on the same issue or pull request. Others wait.

## Settings

`settings.json` holds what gh-aw has no place for. It is read when a run or an event starts, so a change counts from the next one and needs no
compiling.

| Setting | What it does | Read by |
| --- | --- | --- |
| `maxBobcoins` | The most a run may spend. Without a valid number no run starts | Bob's harness, in `shared/bob.md` |
| `owners` | The accounts whose repositories may use the factory | The webhook |

## Subagents and MCP servers

`reviewer.md` has its team in it: `code-reviewer`, `security-reviewer` and `ux-reviewer`, as gh-aw's
[inline subagents](https://github.github.com/gh-aw/reference/inline-sub-agents/). An MCP server is one file in `shared/mcp/`, with the tools it
may use, all read-only. It serves the whole workflow, not one subagent.

## Memory

Bob keeps what people teach him in Markdown files on the branch `memory/bob`, with gh-aw's
[repo memory](https://github.github.com/gh-aw/reference/repo-memory/): `general.md`, and one file per target. Anyone can read them, and a
person can correct them like any file. Gitleaks does not see them, so Bob is told to save no secrets.

## Deviations from gh-aw's defaults

| Deviation | Why |
| --- | --- |
| Bob is an [imported engine](https://github.github.com/gh-aw/reference/third-party-agent/), which is experimental | gh-aw has no built-in one for him |
| The AI threat scan is off. Gitleaks looks for secrets instead, so commits travel as text (`patch-format: am`), which it can read | The scan needs a Copilot, Claude or Codex key. Until there is one, nothing looks for malicious code: a person reads every change |

## Acceptance criteria

1. Each row of the table of workflows starts its workflow, once, within a minute.
2. A stranger, a bot, a fork and an account that is not allowed start nothing.
3. An issue becomes a draft pull request that follows the target's template, gets a review by the subagents, and is changed on request.
   Whoever requested the changes is then a requested reviewer again.
4. A correction by a person is in `memory/bob` after the run, and the next run uses it.
5. Every compiled workflow is up to date, and looks for secrets before it publishes.
