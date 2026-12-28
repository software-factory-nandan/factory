# The web client

A single-page app in `site/`, on GitHub Pages: `software-factory-nandan.github.io/factory`. It reads and writes GitHub
from the browser. No server, no database.

| Page | See | Do |
| --- | --- | --- |
| **Home** | What needs a person: issues to assign, reviewed pull requests, questions, `needs-person`, failed runs. What Bob is doing | Assign, check now, pause and resume |
| **Work** | Every item by stage and target, and one item's story with each run, its time and its Bobcoins | File an issue, cancel or rerun |
| **Flow** | The stages, their connections and the targets as a diagram | Edit a workflow, connect an MCP server or knowledge base, turn a stage on or off |
| **Targets** | Each target's settings and setup check: App, labels, access, its own workflows, the factory's secrets | Add, change and remove targets, `staged` to `live`, add missing labels, turn the target's own workflows on or off |
| **Insights** | Bobcoins, success rate and time by target and workflow. Merged and closed pull requests, time to merge, repairs | Filter by period |

## Rules

- Stays on GitHub, linked from here: diffs, merging, raw logs, secrets and access.
- **The gh-aw file is the only source.** The client changes only the fields you edit, and saves as a pull request.
- Drawing a link gh-aw cannot run is refused, with the reason.
- Sign-in is a fine-grained GitHub token of the factory account, kept for the browser session. Strict content security policy, no
  outside scripts.
- Such a token cannot write to another owner's repository, not even as a collaborator. A target of another owner needs a second
  token, of someone who can write there. It is used only to change that owner's targets, never to read.
- Changes to `targets.json` are pull requests too.
- The numbers come from GitHub's run history and the cost note on each run, so nothing is stored. Only current targets count.
- Stack: React, TypeScript, Vite, React Flow, `@carbon/react` 11, TanStack Query, `yaml`. Pinned.

## Steps

1. **Run it:** Home and Work. 2. **Manage it:** Targets and Insights. 3. **Change it:** Flow. Each is shown working before the next.

## Acceptance criteria

1. One item goes from issue to merged with only the client and the pull request page.
2. A second repository is added from the client, and the numbers match GitHub's.
3. Opening and saving a workflow without a change gives the same file. A connection added in Flow is used in a real run.
4. Works in both themes, by keyboard alone, and with no, a wrong and an expired token.
