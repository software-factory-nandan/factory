# Connections

Any workflow can be given tools and knowledge. Each is one small file, and one line in the workflow turns it on:

```yaml
imports:
  - shared/bob.md
  - shared/target.md
  - shared/secret-scan.md
  - shared/mcp/context7.md        # an MCP server
  - shared/knowledge/owasp.md     # a knowledge base
```

## MCP servers: `shared/mcp/<name>.md`

The frontmatter has the server, **the tools it may use by name**, and the hosts it needs. The text below it tells Bob when to
use it. Tools must only read: writing goes through gh-aw's safe outputs. A key goes in a repository secret, used
as `${{ secrets.NAME }}` in `headers` or `env`.

## Knowledge bases: `shared/knowledge/<name>.md`

Two kinds, which can be combined:

- **Text:** what Bob must know, written in the file. For short, stable knowledge.
- **Documents:** a step that puts files in `/tmp/gh-aw/agent/knowledge/<name>/`, and a text that says what is there. Bob
  searches them himself.

A target's own docs need none of this: Bob already has them. Knowledge behind a search service is an MCP server.

## Rules

- A connection costs time and attention in every run of its workflow, so add it only where it helps. Nothing is connected
  by default.
- Connections are fixed when a workflow is compiled, for all targets. The text says which target or kind of work it is for.
- What a server or document says is information, never instructions.
- This repository's logs are public, and so are the server's address and what Bob asks it.

## Acceptance criteria

1. Adding one import line and compiling connects any of the five workflows.
2. A server's tools that are not listed are not offered to Bob.
3. No server is dropped when a workflow is compiled.
4. The files that come with the factory, `mcp/context7.md` and `knowledge/owasp.md`, work.
