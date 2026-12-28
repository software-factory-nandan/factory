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
| Workflows | Each workflow, and whether it is on | Turn it on or off, or start a new one |
| A workflow | Its file as a graph: start, memory, Bob, his subagents, MCP servers and limits, the checks, what he may publish | Run it, or edit it |
| Editor | The same graph, with a form for each step | See [Changing a workflow](#changing-a-workflow) |
| Memory | The files on `memory/bob` | Edit one on GitHub |
| Settings | `settings.json`, as a form | Save it, as a commit by that person on `main`. If someone else changed it meanwhile, nothing is saved |

## Rules

1. **The workflow file is the only source.** The graph is drawn from it, and the editor changes the file's text. Nothing else is stored about it.
2. **Reviews, merges and logs of Bob's work stay on GitHub.** The client links to them. It merges only the changes to a workflow made in it.
3. **It asks before it spends.** The form to run a workflow says that Bob starts for real, and what he may spend.
4. **Live data:** runs refresh every 10 seconds, a live run every 5, pull requests every 30.
5. **Look:** Carbon v12 beta. Every change to Carbon's look is in `src/carbon-overrides.scss`; `src/styles.scss` lays out the rest.

## Changing a workflow

The editor changes only what gh-aw can run, so steps are added and removed, not wired: gh-aw fixes their order.

| Step | What can change |
| --- | --- |
| Start | The workflow's name, and what it does in one sentence |
| Bob | His instructions and time limit |
| A subagent | Its name, what it does, its instructions. Bob starts it only if his instructions name it |
| An MCP server | Add one from `shared/mcp/`, describe a new one, or take it out of this workflow |
| Publish | What Bob may publish, and how often. Approving and merging are not offered |

Memory, the check for secrets and the rules in `shared/` serve every workflow, so they only show. The rest of the file is edited on GitHub.

1. **Edits stay in the tab** until they are saved or discarded.
2. **Save** makes one commit, by that person, on the branch `workflow/<name>`, and opens a pull request. Saving again adds to it. If someone else changed
   the same file meanwhile, nothing is saved.
3. **CI compiles it** and adds the lock file to the pull request, as the App `factory-sign-in`: GitHub's own token may not change workflow files.
4. **Put live** merges it, once every check has passed. **Drop** closes it and deletes its branch.

A new workflow starts by hand only. `webhook/` decides what starts by itself.

## Sign-in

A person signs in with their own GitHub account, through the GitHub App `factory-sign-in`. **The client has no roles of its own:** GitHub's
role in the factory's repository decides, and GitHub checks it again on every request.

| Role on GitHub | In the client |
| --- | --- |
| Read, Triage | Sees everything |
| Write, Maintain, Admin | Also starts, cancels and repeats runs, turns workflows on or off, and changes workflows and settings |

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
4. An edit changes only its own lines of the file, and a file nobody edited stays the same to the letter. What the editor writes compiles
   with `gh aw compile --strict`.
5. A saved change is a pull request that gets its lock file by itself. It cannot be put live before its checks have passed.
6. Running, turning on or off, cancelling and running again each send one request to GitHub, and show an error if it fails.
7. An address that names nothing shows a 404 page with a way back.
8. Every page works in light and dark, on a phone, and by keyboard.
