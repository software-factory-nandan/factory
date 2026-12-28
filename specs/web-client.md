# The web client

**A page over GitHub's API.** It shows what the factory does and starts it. It has no database, and no server but one step of its [sign-in](#sign-in): GitHub holds the runs, the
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
| Settings | `settings.json`, as a form | Save it, as a commit by that person on `main`. If someone else changed it meanwhile, nothing is saved |

## Rules

1. **The workflow file is the only source.** The graph is drawn from it, and cannot be edited: a change must be compiled with its lock file.
2. **Reviews, merges and logs stay on GitHub.** The client links to them.
3. **It asks before it spends.** The form to run a workflow says that Bob starts for real, and what he may spend.
4. **Live data:** runs refresh every 10 seconds, a live run every 5, pull requests every 30.
5. **Look:** Carbon v12 beta. Every change to Carbon's look is in `src/carbon-overrides.scss`; `src/styles.scss` lays out the rest.

## Sign-in

A person signs in with their own GitHub account, through the GitHub App `factory-sign-in`. **The client has no roles of its own:** GitHub's
role in the factory's repository decides, and GitHub checks it again on every request.

| Role on GitHub | In the client |
| --- | --- |
| Read, Triage | Sees everything |
| Write, Maintain, Admin | Also starts, cancels and repeats runs, and turns workflows on or off |

While the repository is public, everyone on GitHub has Read. Everything the client shows is public then too.

The App is installed on that repository only, and may start its workflows and change its files, workflow files and pull requests. GitHub gives a token that can do no more than the
App and the person both can.

- GitHub's last step takes a secret, and a page cannot keep one. So `webhook/` does that step at `/sign-in`, for the client's own address
  only. It keeps and logs nothing.
- PKCE and a state tie the sign-in to the tab it started in.
- The token stays in the browser's local storage, so every tab is signed in. GitHub ends it after 8 hours. Signing out in one tab signs out
  all of them.
- The published page may run only its own files, and connect only to GitHub's API and that function (Content Security Policy).
- Other sites on `software-factory-nandan.github.io` would share its storage. Publish none that you do not trust.

## Limits

- Public targets only: the token cannot read a private one.
- What a run cost is not shown.

## Acceptance criteria

1. Signed out, only the sign-in page shows. An account that cannot see the factory's repository is refused, and told why.
   One that can only read sees every page, and no button that starts, cancels or repeats a run.
   After signing in, the person is on the page whose address they opened, and a new tab is signed in too.
2. Each run in GitHub's list shows with its repository, number, workflow and status, and links to GitHub.
3. A workflow's graph shows the subagents, MCP servers and outputs that its file has.
4. Running, turning on or off, cancelling and running again each send one request to GitHub, and show an error if it fails.
5. An address that names nothing shows a 404 page with a way back.
6. Every page works in light and dark, on a phone, and by keyboard.
