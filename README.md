# factory

A software factory on [GitHub Agentic Workflows](https://github.github.com/gh-aw/), run by IBM Bob. It lives here and
works on other repositories: those get branches, pull requests and comments, but no factory files.

| Step | Who | What happens |
| --- | --- | --- |
| Request | **person** | Opens an issue in the target repository |
| Triage | agent | Labels it, asks for missing details, looks for duplicates (`triage.md`). Only for people with write access |
| Approve | **person** | Assigns `software-factory-nandan`, or adds `ready-to-build` |
| Build | agent | Writes a failing test, fixes it, opens a draft pull request in the target (`build.md`) |
| Accept the draft | **person** | Presses **Ready for review** in the target. To have it reviewed again, or while it is a draft: requests a review from `software-factory-nandan` |
| Review | agent | Comments. It cannot approve, and a person decides what to do with its findings (`review.md`) |
| Repair | agent | Answers "Request changes" from a person, or fixes failed CI, twice at most. Also answers a comment that mentions `@software-factory-nandan`, any number of times: reply to one of its findings that way to have it fixed (`respond.md`) |
| Merge | **person** | Approves and merges |

People call the factory by its real account, because GitHub does not let anyone assign an App. The App
`factory-nandan[bot]` does the work: its tokens last an hour and reach only the targets. The account needs no token here.
Do your own work from another account.

`route.yml` starts every agent. It has no AI: `router/decide.js` holds its rules. It looks at the targets every 15 minutes,
because they cannot notify this repository. To look now: `gh workflow run route.yml -R software-factory-nandan/factory`.

## Add a target

1. Install the factory's GitHub App on the repository. It must be public: this repository's logs are.
2. Turn on its Issues (a fork has them off), and copy the labels:
   `gh label clone software-factory-nandan/factory -R owner/name`.
3. If another account owns it, invite `software-factory-nandan` with write access, so that it can be assigned.
4. Add it to `targets.json`. Agents read the target's own `AGENTS.md`, guides and templates, so list only what those
   do not say.
5. Start with `"stage": "staged"`: agents do all the work, but publish nothing. The run's summary shows what they would
   have published. Change it to `live` when that looks right.

## Set up

| Name | Kind | What it is |
| --- | --- | --- |
| `FACTORY_APP_CLIENT_ID` | variable | The GitHub App's client ID |
| `FACTORY_APP_PRIVATE_KEY` | secret | The GitHub App's private key |
| `BOB_API_KEY` | secret | A Bob API key with the Inference scope |

## Safety

- Only people with write access can start work. Bob is read-only; gh-aw publishes what he asks for, within limits.
- Everything he wants to publish is scanned for secrets first. gh-aw's AI threat scan does not support Bob, so **nothing
  looks for prompt injection or malicious code: read a change before you merge it.**
- Nothing is published that links to an issue or pull request of another owner, such as the original of a fork.
- Agents only touch pull requests that the factory's own App opened.
- gh-aw hides text by authors it does not trust from Bob, and every CI log. A repair needs some of that, so
  `router/evidence.js` hands him the one review or failed log he must answer. A CI log can hold text by anyone.
- A run is capped at 5 Bobcoins. Bob's key is visible to the commands he runs; the firewall limits where they connect.

## Change a workflow

Edit the `.md`, run `gh aw compile --strict` (gh-aw v1.4.8), and commit it with its `.lock.yml`. Run `npm test`.
