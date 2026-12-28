# The factory

```
bug-hunt → issue → triage → [a person assigns] → build → review → [a person decides] → merge
 (off)                                              ↑        |
                                                    └ revise ┘   also when checks fail
```

## Stages

| Workflow | Starts when | May only |
| --- | --- | --- |
| `bug-hunt.md` | Once a week. **Off** unless a target turns it on | Open issues, 2 at most |
| `triage.md` | Someone who works on the target opens an issue without labels | Label and comment |
| `build.md` | A person assigns the issue to the account | Open one draft pull request, or comment |
| `review.md` | The factory's own pull request has no failing or running checks (once), or a person asks the account for a review | Comment on the pull request |
| `revise.md` | A person mentions the account or requests changes, or checks fail on the factory's own pull request | Update the factory's own pull request, and comment |

"The account" is the owner of this repository, `software-factory-nandan`. GitHub does not allow assigning or mentioning
an App, so people call the account and the App `factory-nandan[bot]` does the work.

## Rules

- **People:** only those with write access can start work by a comment or a review. GitHub itself limits who can assign
  and ask for a review. No workflow can approve or merge.
- **Code of strangers:** nothing starts on a pull request from a fork, because Bob runs its code.
- **Limits:** three builds at once. One run at a time per issue or pull request. Two repairs of failed checks per pull
  request, then he comments that a person needs to look. A person who asks is always answered. 5 Bobcoins a run.
- **The target's rules win:** Bob reads its `AGENTS.md`, guides and templates, and follows them.
- **Labels:** Bob uses the repository's own, the few that fit best, on issues and on his pull requests. He never makes one: a name
  that does not exist is dropped before publishing. The factory needs none of its own; his pull requests are those the App
  opened, and he can change no others.
- **Honesty:** Bob says only what is true on GitHub. A change that was not pushed is not "done".
- **Access:** the App `factory-nandan` is public, so that other owners can install it. A stranger who does gets nothing: only
  repositories in `targets.json` are looked at. The router and Bob each use a token for one target only.
- **Publishing:** gh-aw publishes what Bob asks for, never Bob himself. Secrets, and links to issues of other repositories, are
  blocked first. gh-aw's AI threat scan does not support Bob, so nothing looks for malicious code: a person reads
  every change.

## Targets

`targets.json` is a list. Each entry has:

| Field | Meaning |
| --- | --- |
| `repo` | `owner/name`, of any owner who installed the App. Public, because the logs here are |
| `base` | The branch to build from |
| `stage` | `live`, or `staged`: Bob does the work and publishes nothing |
| `workflows` | The workflows that are on |
| `setup`, `test` | Commands |
| `notes` | What Bob must know that the target's own guides do not say |

## Starting work

`route.js` looks at every target and starts what is due. It stores nothing. On GitHub, 👀 means seen, 🚀 means building, and
its comments on failed checks count repairs. Taking back an assignment and giving it again builds again.

It runs when:

- **something happens in a target:** the App's webhook calls `webhook/worker.js`, a small Cloudflare Worker, which starts it. The
  worker checks GitHub's signature and does nothing else: it passes on no content and decides nothing. Its token can only
  start this repository's workflows;
- **one of Bob's runs ends**, so that whatever waited for it starts. The run asks for it after publishing and gives its own
  number, so that it no longer counts as running;
- **on a schedule**, as a backup only: GitHub runs schedules hours late or not at all.

## Acceptance criteria

1. Each row of the table of stages starts its workflow, once.
2. A workflow that a target does not list never starts there.
3. A stranger, a bot, a fork and a private repository start nothing.
4. A fourth build waits, and starts when one of the three ends. Instead of a third repair, a comment asks for a person.
5. Two calls on the same pull request run one after the other.
6. Every compiled workflow scans for secrets before it publishes, and publishes nothing unless the target is `live`.
7. The worker refuses a call without GitHub's signature. A comment that mentions the account starts a run within a minute.
8. On a real target: an issue becomes a draft pull request that follows the target's template, gets a review, and is changed on
   request.
