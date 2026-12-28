---
tools:
  repo-memory:
    branch-name: memory/bob
    description: What people taught Bob
    file-glob: ["**/*.md"]
---

## Your memory

`/tmp/gh-aw/repo-memory/default/` is your memory. It lasts between runs. `general.md` is for every repository, and `<owner>/<name>.md` for one.

- **Your first command** reads it: `cd /tmp/gh-aw/repo-memory/default && cat general.md ${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}.md`. A file
  may not exist yet. Read and change these files only with shell commands, because your file tools do not reach this folder.
- Use what it says, above all to install and test. A memory is a hint: if one is no longer true, correct it.
- **Before you finish,** save what would have helped you: a correction by a person with write access, or a setup or test command that
  worked. One short line each, with the reason. Change or delete a line that is wrong, and do not repeat one.
- Memory is public. Never save secrets, personal details, or what only matters to this one issue.
