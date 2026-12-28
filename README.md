# factory

IBM Bob as a teammate on GitHub repositories, with [GitHub Agentic Workflows](https://github.github.com/gh-aw/). He works
on them from here. Read [specs/](specs/README.md) first: they say what this does and why.

**Use it**, in a target repository: assign an issue to `software-factory-nandan` to have it built. Mention
`@software-factory-nandan` or request changes on the pull request to have it changed. Merge it yourself.

**It answers within a minute** once the [webhook](webhook/README.md) is set up.

**The web client:** <https://software-factory-nandan.github.io/factory/>, or `npm ci && npm run dev` in `site/`. Home shows what needs you, Work shows every item, Targets
the repositories, Insights the costs and results. See [specs/client.md](specs/client.md).

**Look for work now:** `gh workflow run route.yml -R software-factory-nandan/factory`

**Add a repository:** its owner installs the App `factory-nandan` on it and invites `software-factory-nandan` to write. Then use the
client's Targets page, which shows what is still missing, or add it to `targets.json`.

**Turn a workflow on or off:** the `workflows` list in `targets.json`.

**Connect an MCP server or knowledge base:** see [specs/connections.md](specs/connections.md).

**Change a workflow:** edit its `.md`, run `gh aw compile --strict` (v1.4.8) and `npm test`, and commit it with its `.lock.yml`.

Secrets: `BOB_API_KEY`, `FACTORY_APP_PRIVATE_KEY`. Variable: `FACTORY_APP_CLIENT_ID`.
