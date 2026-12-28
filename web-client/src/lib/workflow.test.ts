// Reads the factory's own workflow files, so a change the client cannot show fails here.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseDecision, parseRun, type Job } from './factory.ts';
import { importsOf, readWorkflow, stepStates } from './workflow.ts';

const dir = new URL('../../../.github/workflows/', import.meta.url);
const read = (path: string) => readFileSync(new URL(path, dir), 'utf8');
const load = (id: string) => { const source = read(`${id}.md`); return readWorkflow(id, source, Object.fromEntries(importsOf(source).map((p) => [p, read(p)]))); };

test('every workflow has a start, Bob, a check and something to publish, all connected', () => {
  const ids = readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
  assert.equal(ids.length, 5);
  for (const id of ids) {
    const wf = load(id);
    const names = wf.steps.map((s) => s.id);
    for (const step of ['start', 'agent', 'check-0', 'publish', 'learn']) assert.ok(names.includes(step), `${id} has ${step}`);
    assert.equal(new Set(names).size, names.length);
    assert.ok(wf.steps.find((s) => s.id === 'publish')!.lines!.length > 0, `${id} publishes something`);
    assert.ok(wf.inputs.some((i) => i.name === 'repo'));
    for (const s of wf.steps) assert.ok(wf.edges.some((e) => e.includes(s.id)), `${id}: ${s.id} is connected`);
  }
});

test('the reviewer has its team and its MCP server, and Bob keeps only his own prompt', () => {
  const wf = load('reviewer');
  assert.deepEqual(wf.steps.filter((s) => s.id.startsWith('agent-')).map((s) => s.title), ['code-reviewer', 'security-reviewer', 'ux-reviewer']);
  assert.equal(wf.steps.find((s) => s.title === 'code-reviewer')!.type, 'Finds wrong behaviour and missing tests');
  assert.match(wf.steps.find((s) => s.title === 'security-reviewer')!.text!, /^Look for input[\s\S]*could use it\.$/);
  assert.deepEqual(wf.steps.find((s) => s.id === 'mcp-context7')!.details![1], ['Tools', 'resolve-library-id, query-docs']);
  assert.doesNotMatch(wf.steps.find((s) => s.id === 'agent')!.text!, /agent: `/);
});

const job = (name: string, status: Job['status'], steps: Job['steps'] = []): Job => ({ id: 1, name, status, steps, url: '' });
test("a run's jobs become its steps' states", () => {
  const wf = load('reviewer');
  const scan = wf.steps.find((s) => s.id === 'check-0')!.title;
  const states = stepStates(wf, [job('activation', 'done'), job('agent', 'done'), job('safe_outputs', 'failed', [{ name: scan, status: 'failed' }, { name: 'Process Safe Outputs', status: 'skipped' }])]);
  assert.deepEqual(states, { start: 'done', agent: 'done', 'check-0': 'failed', publish: 'skipped', learn: 'pending' });
});

test("runs are read from their names, and only Bob's", () => {
  const raw = { id: 7, run_number: 3, path: '.github/workflows/builder.lock.yml', display_title: 'builder a/b.c #10', html_url: 'u', head_sha: 's', status: 'completed', conclusion: 'failure', created_at: '2026-12-28T15:00:00Z', updated_at: '2026-12-28T15:05:00Z' };
  const run = parseRun(raw, { builder: 'Build an issue' })!;
  assert.deepEqual([run.workflowId, run.workflowName, run.target, run.issue, run.status], ['builder', 'Build an issue', 'a/b.c', 10, 'failed']);
  assert.equal(parseRun({ ...raw, display_title: 'bug-hunter a/b' }, {})!.issue, undefined);
  assert.equal(parseRun({ ...raw, path: '.github/workflows/ci.yml' }, {}), undefined);
});

test('a pull request is open, merged or closed, without its hidden notes', () => {
  const raw = { number: 11, title: 't', body: 'Text\n<!-- hidden -->', html_url: 'u', repository_url: 'https://api.github.com/repos/a/b', state: 'closed', created_at: '2026-12-28T15:00:00Z', closed_at: '2026-12-28T16:00:00Z', labels: [], pull_request: { merged_at: '2026-12-28T16:00:00Z' } };
  assert.equal(parseDecision(raw).state, 'merged');
  assert.equal(parseDecision(raw).body, 'Text');
  assert.equal(parseDecision({ ...raw, pull_request: { merged_at: null } }).state, 'closed');
});
