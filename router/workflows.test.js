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
  }
});

test('the issue form offers exactly the listed targets', () => {
  const targets = JSON.parse(read('../../targets.json')).map((target) => target.repo);
  const options = read('../ISSUE_TEMPLATE/work.yml').split('options:')[1].split('validations:')[0].match(/[\w.-]+\/[\w.-]+/g);
  assert.deepEqual(options, targets);
});
