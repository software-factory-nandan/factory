import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ago, closes, duration, itemsOf, parseRun, statusOf, storyOf, type Issue, type Pull, type Run, type Workflow } from './model.ts';

const issue = (extra: Partial<Issue> = {}): Issue => ({ id: 'I', number: 1, title: 'A', url: '', created: '', updated: '', closed: false, labels: ['bug'], assignees: [], author: 'ann', trusted: true, ...extra });
const pull = (extra: Partial<Pull> = {}): Pull => ({ number: 5, title: 'B', url: '', body: 'Closes #1', created: '', updated: '', author: 'factory-nandan', closed: false, merged: null, labels: ['factory'], checks: null, reviews: [], ...extra });
const run = (extra: Partial<Run> = {}): Run => ({ id: 1, workflow: 'build', repo: 'me/app', number: 1, status: 'completed', conclusion: 'success', url: '', started: '', ended: '', ...extra });
const on: Workflow[] = ['triage', 'build', 'review', 'revise'];
const see = (issue: Issue | null, pull: Pull | null, runs: Run[], workflows = on) => { const { turn, stage } = statusOf(issue, pull, runs, workflows); return `${turn} ${stage}`; };

test('reads runs, old and new', () => {
  const title = (display_title: string) => { const r = parseRun({ id: 1, display_title, status: 'queued', conclusion: null, html_url: '', run_started_at: '', updated_at: '' }); return r && [r.workflow, r.repo, r.number]; };
  assert.deepEqual(title('build me/app #3'), ['build', 'me/app', 3]);
  assert.deepEqual(title('respond me/app #3 comment-8'), ['revise', 'me/app', 3]);
  assert.deepEqual(title('bug-hunt me/app'), ['bug-hunt', 'me/app', null]);
  assert.equal(title('Route'), null);
  assert.equal(title('fix: a/b thing'), null);
});

test('an issue: whose turn is it', () => {
  assert.equal(see(issue({ labels: [] }), null, []), 'bob Triage');
  assert.equal(see(issue({ labels: [], trusted: false }), null, []), 'you Assign');
  assert.equal(see(issue(), null, [run({ workflow: 'triage' })]), 'you Assign');
  assert.equal(see(issue({ labels: ['needs-info'] }), null, []), 'you Triage');
  assert.equal(see(issue({ assignees: ['software-factory-nandan'] }), null, []), 'bob Build');
  assert.equal(see(issue({ labels: ['ready-to-build'] }), null, [run({ status: 'in_progress', conclusion: null })]), 'bob Build');
  assert.equal(see(issue({ labels: ['ready-to-build'] }), null, [run()]), 'you Build');
  assert.equal(see(issue({ labels: ['ready-to-build'] }), null, [run({ conclusion: 'failure' })]), 'you Build');
  assert.equal(see(issue({ labels: ['ready-to-build'] }), null, [], ['triage']), 'you Build', 'its step is off');
  assert.equal(see(issue({ closed: true }), null, []), 'done Done');
});

test('a pull request: whose turn is it', () => {
  const reviewed = { reviews: [{ author: 'factory-nandan', state: 'COMMENTED', at: '', url: '' }] };
  assert.equal(see(null, pull(), []), 'bob Review');
  assert.equal(see(null, pull({ checks: 'PENDING', ...reviewed }), []), 'bob Review');
  assert.equal(see(null, pull({ checks: 'SUCCESS', ...reviewed }), []), 'you Decide');
  assert.equal(see(null, pull({ checks: 'FAILURE', ...reviewed }), []), 'bob Review');
  assert.equal(see(null, pull({ checks: 'FAILURE', labels: ['needs-person'] }), []), 'you Decide');
  assert.equal(see(null, pull(), [run({ conclusion: 'timed_out' })]), 'you Decide');
  assert.equal(see(issue(), pull({ closed: true }), [run()]), 'you Build');
  const asked = pull({ checks: 'SUCCESS', reviews: [...reviewed.reviews, { author: 'ann', state: 'CHANGES_REQUESTED', at: '2026-01-02', url: '' }] });
  assert.equal(see(null, asked, [run({ workflow: 'revise', started: '2026-01-01' })]), 'bob Review');
  assert.equal(see(null, asked, [run({ workflow: 'revise', started: '2026-01-03' })]), 'you Decide');
  assert.equal(see(null, pull({ merged: 'x' }), [run({ conclusion: 'failure' })]), 'done Done');
});

test('an issue and its pull request are one item, with the runs of both', () => {
  const runs = [run({ id: 3, number: 5, workflow: 'review' }), run({ id: 2 }), run({ id: 9, repo: 'me/lib' }), run({ id: 8, number: 7 })];
  const items = itemsOf({ repo: 'me/app', base: 'main', stage: 'live', workflows: on }, [issue(), issue({ number: 2 })], [pull({ number: 4, closed: true }), pull(), pull({ number: 6, body: '' }), pull({ number: 9, labels: [], body: '' })], runs);
  assert.deepEqual(items.map((i) => [i.issue?.number, i.pull?.number, i.runs.map((r) => r.id)]), [[1, 5, [3, 2]], [2, undefined, []], [undefined, 6, []]]);
  assert.equal(closes('Closes other/app#2'), null);
});

test("an item's story is in order", () => {
  const [item] = itemsOf({ repo: 'me/app', base: 'main', stage: 'live', workflows: on }, [issue({ created: '1' })], [pull({ created: '3', merged: '5', reviews: [{ author: 'ann', state: 'APPROVED', at: '4', url: '' }] })], [run({ started: '2' })]);
  assert.deepEqual(storyOf(item).map((event) => event.text), ['ann filed the issue', 'Build', 'factory-nandan opened pull request #5', 'ann approved it', 'Merged']);
});

test('times', () => {
  assert.equal(duration('2026-01-01T00:00:00Z', '2026-01-01T01:05:00Z'), '1 h 5 min');
  assert.equal(ago('2026-01-01T00:00:00Z', Date.parse('2026-01-01T03:00:00Z')), '3 h ago');
});
