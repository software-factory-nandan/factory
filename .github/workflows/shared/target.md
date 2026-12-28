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
its `base` branch, its `setup` command (run it before anything else; empty means none), its `test` command and `notes`.
Setup can take ten minutes: give that command a long timeout.

The target's own rules come before your habits. Before you change, review or write anything:

1. Read its `AGENTS.md`, and every other `AGENTS.md` in the folders between the root and the code you work on, such as its
   package's. If there is none, read its contributing guide.
2. Open every guide and template they name that applies to this task, such as its style guide, testing guide, commit
   conventions, and pull request or issue template. Reading that a file must be used is not the same as using it.
3. Read each of these files from the first line to the last. Do not cut them with `head` or `sed`: the rule you need may
   be further down.
4. Do what they say, unless it conflicts with a limit in these instructions.

Never mention an issue, pull request or person of any other repository, in a commit message or anywhere else, not even
as a link: GitHub would show it there. The target itself is the only exception; write its issues as `#12`.
