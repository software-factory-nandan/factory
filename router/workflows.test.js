import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const dir = new URL('../.github/workflows/', import.meta.url);
const read = (path) => readFileSync(new URL(path, dir), 'utf8');

test('every compiled workflow scans for secrets before it publishes anything', () => {
  const locks = readdirSync(dir).filter((name) => name.endsWith('.lock.yml'));
  assert.ok(locks.length);
  for (const name of locks) {
    const job = read(name).split(/^  safe_outputs:$/m)[1];
    const scan = job.indexOf('- name: Block secrets in what the agent wants to publish');
    const publish = job.indexOf('- name: Process Safe Outputs');
    assert.ok(scan > 0 && scan < publish, name);
    assert.match(job, /^    runs-on: ubuntu-latest/m, `${name}: the scan needs Docker`);
    // A step with its own `if` could run although the scan failed.
    assert.doesNotMatch(job.slice(publish).split('\n      - name:')[0], /^        if:/m, name);
    assert.doesNotMatch(job.slice(scan, publish), /continue-on-error/, name);
    const links = job.indexOf("- name: Block links to other owners' issues");
    assert.ok(links > scan && links < publish, name);
  }
});

test('a worker publishes only for a live target', () => {
  for (const name of ['build', 'review', 'respond']) assert.match(read(`${name}.lock.yml`), /GH_AW_SAFE_OUTPUTS_STAGED: \$\{\{ github\.event\.inputs\.stage != 'live' \}\}/, name);
  for (const { repo, stage } of JSON.parse(read('../../targets.json'))) assert.ok(['staged', 'live'].includes(stage), repo);
});

test('no MCP server is dropped when a workflow is compiled', () => {
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.md'))) {
    const lock = read(file.replace('.md', '.lock.yml'));
    const imports = [...read(file).matchAll(/^  - (shared\/\S+\.md)$/gm)].map(([, path]) => read(path));
    const servers = [read(file), ...imports].flatMap((text) => {
      const block = /^mcp-servers:\n((?:[ #].*\n|\n)*)/m.exec(text)?.[1] ?? '';
      return [...block.matchAll(/^  ([\w-]+):/gm)].map(([, name]) => name);
    });
    const { mcp_servers: compiled } = JSON.parse(/^# gh-aw-manifest: (.*)$/m.exec(lock)[1]);
    for (const server of servers) assert.ok(compiled.some(({ name }) => name === server), `${file}: ${server}`);
    assert.match(lock, /GH_AW_INFO_SUPPORTS_TOOLS_ALLOWLIST: "true"/, file);
  }
});

test('the issue form offers exactly the listed targets', () => {
  const targets = JSON.parse(read('../../targets.json')).map((target) => target.repo);
  const options = read('../ISSUE_TEMPLATE/work.yml').split('options:')[1].split('validations:')[0].match(/[\w.-]+\/[\w.-]+/g);
  assert.deepEqual(options, targets);
});
