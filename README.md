# factory

IBM Bob as a teammate on GitHub repositories, on [GitHub Agentic Workflows](https://github.github.com/gh-aw/) (gh-aw).

**Use it:** install the App `factory-nandan` on a repository and invite `software-factory-nandan` to it. Then, there:

- open an issue, and Bob labels it and asks for what is missing;
- assign an issue to `software-factory-nandan`, and Bob opens a draft pull request;
- ask `software-factory-nandan` for a review, mention it, or request changes on Bob's pull request, and he answers.

People decide what is built and what is merged.

| Folder | What is in it |
| --- | --- |
| `.github/workflows/` | One Markdown file per workflow, and `shared/` for what they have in common |
| `web-client/` | The web client: a static page that reads and starts the factory through GitHub's API |
| `webhook/` | The small function that turns GitHub's events into runs, and finishes a sign-in to the web client |
| `specs/` | What the factory does, and why. Read it first |

**Open the web client on your computer:** `cd web-client && npm ci && npm run dev`, then sign in with
GitHub. Your role in this repository decides what you can do.

**Change a workflow, or add one:** use the editor in the web client. It opens a pull request here, and CI adds the compiled `.lock.yml`. By hand, edit
the `.md` in a pull request, or run `gh aw compile --strict` (v1.4.8) and commit both.

CI needs the secret `SIGN_IN_APP_PRIVATE_KEY`, a private key of the App `factory-sign-in`.

The first version is on the branch `legacy`.
