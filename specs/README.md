# Specs

A software factory: IBM Bob works on GitHub repositories as a teammate, on
[GitHub Agentic Workflows](https://github.github.com/gh-aw/) (gh-aw). People decide what is built and what is merged.

| Spec | What it covers |
| --- | --- |
| [factory.md](factory.md) | The stages of the work, what starts each one, and its limits |
| [connections.md](connections.md) | How a workflow gets MCP servers and knowledge bases |
| [client.md](client.md) | The web client |

## Rules

1. **The spec comes first.** Change the spec, then the code, then the test. Each spec ends in acceptance criteria.
2. **Workflows are plain gh-aw files.** One stage, one file, with only the permissions that stage needs.
3. **GitHub is the database.** Labels, reactions and runs hold the state. The only thing hosted elsewhere is a doorbell, the
   webhook worker, which holds no state. No format of our own.
4. **Use what gh-aw has** before writing code. Code exists only where gh-aw cannot do it across repositories.
5. **Everything lives in this repository.** A target gets branches, pull requests, issues and comments, never factory files.
