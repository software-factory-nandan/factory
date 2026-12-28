---
steps:
  - name: Get the OWASP cheat sheets
    run: |
      dir=/tmp/gh-aw/agent/knowledge/owasp
      mkdir -p "$dir" && cd "$dir"
      curl -fsSL https://codeload.github.com/OWASP/CheatSheetSeries/tar.gz/3e708e442163f95d3fc99dc6d208b7fd3619f2fc | tar xz --strip-components=2 --wildcards '*/cheatsheets/*.md'
      ls | wc -l
---

**OWASP cheat sheets** are in `/tmp/gh-aw/agent/knowledge/owasp/`, one Markdown file per topic. When the work touches sign-in,
permissions, user input, files, secrets or cryptography, search them with `grep -ril` and read the one that applies.
