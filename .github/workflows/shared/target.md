---
# Everything a worker needs to work on another repository: its checkout, and the App that writes to it.
checkout:
  - fetch-depth: 1
  - repository: ${{ github.event.inputs.target_repo }}
    path: target
    current: true
    fetch-depth: 200 # full history of a large target takes too long
    fetch: ["refs/pulls/open/*"]
steps:
  - name: Commit as the factory
    run: |
      git -C target config user.name "factory-nandan[bot]"
      git -C target config user.email "374394942+factory-nandan[bot]@users.noreply.github.com"
tools:
  bash: true
  github:
    toolsets: [issues, repos, pull_requests]
network:
  allowed: [defaults, node, bob.ibm.com, "*.bob.ibm.com"]
safe-outputs:
  staged: ${{ github.event.inputs.stage != 'live' }} # the target's stage in targets.json; anything but live is a preview
  github-app:
    client-id: ${{ vars.FACTORY_APP_CLIENT_ID }}
    private-key: ${{ secrets.FACTORY_APP_PRIVATE_KEY }}
    repositories: ["${{ github.event.inputs.target_name }}"] # without this the token covers the factory, not the target
---

## The target repository

You work on `${{ github.event.inputs.target_repo }}`. It is checked out in `target/`. Run `cd target` first and stay there: the
folder above it is the factory, which you never change. The factory's `targets.json` has this repository's entry, with
its `base` branch, its `setup` command (run it before anything else; empty means none) and its `test` command. Follow
the target's own `AGENTS.md` and contributing guide where it has them, and the entry's `notes`. Setup can take ten minutes:
give that command a long timeout.

Never mention an issue, pull request or person of any other repository, in a commit message or anywhere else, not even
as a link: GitHub would show it there. The target itself is the only exception; write its issues as `#12`.
