---
# gh-aw's own AI threat scan cannot run on Bob: it needs an engine that signs in through gh-aw's proxy. This step stops
# secrets from being published. It does not look for prompt injection or malicious code, so a person reads every change
# before it is merged. It must stay inside the publishing job: that job runs even when a job it needs has failed.
safe-outputs:
  allowed-github-references: [repo] # others are shown as code, so GitHub does not link them
  runs-on: ubuntu-latest # the small default machine has no Docker
  threat-detection:
    engine: false
  steps:
    - name: Block secrets in what the agent wants to publish
      run: |
        mkdir /tmp/scan
        find /tmp/gh-aw \( -name agent_output.json -o -name '*.patch' \) -exec cp {} /tmp/scan/ \;
        ls -la /tmp/scan
        test -s /tmp/scan/agent_output.json
        if find /tmp/gh-aw -name '*.bundle' | grep -q .; then echo "::error::A bundle cannot be scanned"; exit 1; fi
        docker run --rm --network none -v /tmp/scan:/scan:ro \
          ghcr.io/gitleaks/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f dir /scan --redact --no-banner
    # GitHub shows a mention of an issue on that issue, so a fork's work must not reach the original's. gh-aw does not
    # look at commit messages or full links.
    - name: Block links to other repositories' issues
      env:
        REPO: ${{ github.event.inputs.target_repo }}
      run: |
        cd /tmp/scan
        links='github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+/(issues|pull|discussions)/[0-9]+'
        short='[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+#[0-9]+'
        find . -name '*.patch' -exec awk '/^Subject: /{m=1} /^---$/{m=0} m' {} + > messages.txt
        { grep -oE "$links" agent_output.json; grep -oE "$links|$short" messages.txt; } | sed 's#^github\.com/##' | sort -u > found.txt || true
        if grep -vE "^${REPO}[/#]" found.txt; then echo "::error::These would show up in someone else's repository"; exit 1; fi
    # gh-aw and GitHub both create a label that does not exist, and gh-aw can only tell pull requests apart by label or title.
    - name: Keep to existing labels and the factory's own pull requests
      env:
        GH_TOKEN: ${{ github.token }}
        REPO: ${{ github.event.inputs.target_repo }}
        NUMBER: ${{ github.event.inputs.number }}
      run: |
        out=/tmp/gh-aw/agent_output.json
        if jq -e 'any(.items[]; .type == "push_to_pull_request_branch" or .type == "update_pull_request")' "$out" > /dev/null; then
          gh api "repos/$REPO/pulls/$NUMBER" --jq .user.login > /tmp/author.txt
          if ! grep -qxF 'factory-nandan[bot]' /tmp/author.txt; then echo "::error::Pull request $NUMBER is not the factory's, so Bob may not change it"; exit 1; fi
        fi
        gh api --paginate "repos/$REPO/labels?per_page=100" --jq '.[].name' | jq -R . | jq -s . > /tmp/labels.json
        jq --slurpfile known /tmp/labels.json '
          (.items[] | select(.labels) | .labels) |= map(select((if type == "object" then .name else . end) as $name | $known[0] | index([$name])))
          | .items |= map(select(.type != "add_labels" or (.labels | length) > 0))' "$out" > /tmp/checked.json
        cp /tmp/checked.json "$out"
---
