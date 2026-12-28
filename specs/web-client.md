# The web client

**A page over GitHub's API.** It shows what the factory does and starts it. It has no server and no database: GitHub holds the runs, the
workflow files, the pull requests and the memory. It is a static site in `web-client/`, published on GitHub Pages.

## Pages

| Page | Shows | Can do |
| --- | --- | --- |
| Overview | Runs that are live, succeeded or failed today, open pull requests, four charts, the latest runs | Open any of them |
| Decisions | Bob's pull requests: his description, the repository's checks, the reviews | Open it on GitHub, where a person approves and merges |
| Runs | The latest 100 runs, by workflow and status | Filter |
| A run | Its workflow as a graph with each step's state, and its jobs | Cancel it, or run it again |
| Workflows | Each workflow, and whether it is on | Turn it on or off |
| A workflow | Its file as a graph: start, memory, Bob, his subagents, MCP servers and limits, the checks, what he may publish | Run it, or edit it on GitHub |
| Memory | The files on `memory/bob` | Edit one on GitHub |

## Rules

1. **The workflow file is the only source.** The graph is drawn from it, and cannot be edited: a change must be compiled with its lock file.
2. **Reviews, merges and logs stay on GitHub.** The client links to them.
3. **It asks before it spends.** The form to run a workflow says that Bob starts for real, and what he may spend.
4. **Live data:** runs refresh every 10 seconds, a live run every 5, pull requests every 30.
5. **Look:** Carbon v12 beta. Every change to Carbon's look is in `src/carbon-overrides.scss`; `src/styles.scss` lays out the rest.

## Sign-in

A person pastes a fine-grained GitHub token of `software-factory-nandan`, for the factory repository only, with Actions: read and write.
It reads the public targets too, and cannot change them.

- The token stays in the tab's session storage. Closing the tab, or signing out, removes it. If GitHub refuses it, the client signs out.
- The published page may run only its own files, and connect only to GitHub's API (Content Security Policy).
- Other sites on `software-factory-nandan.github.io` would share its storage. Publish none that you do not trust.

## Limits

- Public targets only: the token cannot read a private one.
- What a run cost is not shown.

## Acceptance criteria

1. Without a token only the sign-in page shows. A refused token says why.
2. Each run in GitHub's list shows with its repository, number, workflow and status, and links to GitHub.
3. A workflow's graph shows the subagents, MCP servers and outputs that its file has.
4. Running, turning on or off, cancelling and running again each send one request to GitHub, and show an error if it fails.
5. An address that names nothing shows a 404 page with a way back.
6. Every page works in light and dark, on a phone, and by keyboard.
