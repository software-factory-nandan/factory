import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide, itemOf, parseRun, targetOf } from './decide.js';

const factory = 'me/factory';
const body = (repo) => `### Target repository\n\n${repo}\n\n### Request\n\nFix it`;
const issue = (number, extra = {}) => ({
  number, body: body('me/app'), labels: ['ready-to-build'], approval: { id: number * 10, permission: 'write' }, ...extra,
});
const pull = (extra = {}) => ({
  repo: 'me/app', number: 5, body: 'Closes me/factory#1', draft: false, sha: 'abc', labels: ['factory'], ci: 'passed', reviews: [], ...extra,
});
const review = (extra = {}) => ({ id: 7, state: 'CHANGES_REQUESTED', login: 'ann', permission: 'write', own: false, ...extra });
const run = (title, status = 'completed') => ({ title, status });
const go = (state) => decide({ factory, targets: [{ repo: 'me/app' }], issues: [], pulls: [], runs: [], privateRepos: [], ...state });
const reviewed = run('review me/app #5 ready');

test('reads the target, the work item and the run name', () => {
  assert.equal(targetOf(body('me/app')), 'me/app');
  assert.equal(targetOf('Target repository me/app'), null);
  assert.equal(targetOf(null), null);
  assert.equal(itemOf('Done.\n\nCloses me/factory#12', factory), 12);
  assert.equal(itemOf('Closes other/factory#12', factory), null);
  assert.deepEqual(parseRun(run('build me/app #3 label-30', 'queued')), { worker: 'build', repo: 'me/app', number: 3, key: 'label-30', active: true });
  assert.equal(parseRun(run('CI')), null);
});

test('starts an approved item once', () => {
  assert.deepEqual(go({ issues: [issue(1)] }), [{ do: 'start', worker: 'build', repo: 'me/app', number: 1, key: 'label-10' }]);
  for (const status of ['in_progress', 'completed']) assert.deepEqual(go({ issues: [issue(1)], runs: [run('build me/app #1 label-10', status)] }), []);
});

test('builds again when the label is added again, but not while a build runs', () => {
  const again = issue(1, { approval: { id: 99, permission: 'admin' } });
  assert.equal(go({ issues: [again], runs: [run('build me/app #1 label-10')] })[0].key, 'label-99');
  assert.deepEqual(go({ issues: [again], runs: [run('build me/app #1 label-10', 'in_progress')] }), []);
});

test('ignores an item without the label', () => assert.deepEqual(go({ issues: [issue(1, { labels: [], approval: null })] }), []));

test('refuses what it must not build', () => {
  const reason = (state) => { const [a, ...rest] = go(state); assert.equal(a.do, 'refuse'); assert.equal(rest.length, 0); return a.reason; };
  assert.match(reason({ issues: [issue(1, { body: body('evil/app') })] }), /not in targets/);
  assert.match(reason({ issues: [issue(1, { body: 'hi' })] }), /does not name/);
  assert.match(reason({ issues: [issue(1)], privateRepos: ['me/app'] }), /private/);
  assert.match(reason({ issues: [issue(1, { approval: { id: 1, permission: 'triage' } })] }), /write access/);
  assert.match(reason({ issues: [issue(1)], pulls: [pull({ draft: true })] }), /already has an open pull request/);
});

test('runs three builds at most, oldest first', () => {
  const issues = [4, 3, 2, 1].map((n) => issue(n));
  assert.deepEqual(go({ issues }).map((a) => a.number), [1, 2, 3]);
  assert.deepEqual(go({ issues, runs: [run('build me/app #1 label-10', 'in_progress'), run('build me/app #2 label-20', 'queued')] }).map((a) => a.number), [3]);
});

test('reviews a pull request once, when it is ready', () => {
  assert.equal(go({ pulls: [pull()] })[0].worker, 'review');
  assert.deepEqual(go({ pulls: [pull({ draft: true })] }), []);
  assert.deepEqual(go({ pulls: [pull()], runs: [reviewed] }), []);
  assert.deepEqual(go({ pulls: [pull({ repo: 'evil/app' })] }), []);
  assert.deepEqual(go({ pulls: [pull()], privateRepos: ['me/app'] }), []);
});

test('answers a review that requests changes once', () => {
  const state = { pulls: [pull({ reviews: [review()] })], runs: [reviewed] };
  assert.deepEqual(go(state), [{ do: 'start', worker: 'respond', repo: 'me/app', number: 5, key: 'review-7', reason: 'review 7 by ann', reviewer: 'ann' }]);
  assert.deepEqual(go({ ...state, runs: [reviewed, run('respond me/app #5 review-7')] }), []);
});

test('answers the factory\'s own reviewer too, after people, one review at a time', () => {
  const own = review({ id: 8, login: 'factory[bot]', permission: null, own: true });
  const pulls = [pull({ reviews: [review(), own] })];
  assert.deepEqual(go({ pulls, runs: [reviewed] }).map((a) => a.key), ['review-7']);
  const [next] = go({ pulls, runs: [reviewed, run('respond me/app #5 review-7')] });
  assert.equal(next.key, 'review-8');
  assert.equal(next.reviewer, undefined); // a bot cannot be asked to look again
  assert.deepEqual(go({ pulls: [pull({ reviews: [{ ...own, state: 'DISMISSED' }] })], runs: [reviewed] }), []);
});

test('does not answer other bots, outsiders, or reviews that ask for nothing', () => {
  for (const r of [review({ login: 'other[bot]', permission: 'none' }), review({ permission: 'read' }), review({ state: 'APPROVED' }), review({ state: 'COMMENTED' })])
    assert.deepEqual(go({ pulls: [pull({ reviews: [r] })], runs: [reviewed] }), []);
});

test('repairs failed CI once per commit, on drafts too, before any review', () => {
  assert.equal(go({ pulls: [pull({ ci: 'failed', draft: true })] })[0].key, 'ci-abc');
  assert.deepEqual(go({ pulls: [pull({ ci: 'failed' })], runs: [run('respond me/app #5 ci-abc')] }), []);
});

test('does one thing at a time on a pull request', () => {
  assert.deepEqual(go({ pulls: [pull({ reviews: [review()] })], runs: [run('review me/app #5 ready', 'in_progress')] }), []);
});

test('hands over to a person instead of a third repair, once', () => {
  const runs = [reviewed, run('respond me/app #5 review-1'), run('respond me/app #5 ci-old')];
  const state = { issues: [issue(1, { labels: [], approval: null })], pulls: [pull({ reviews: [review()] })], runs };
  assert.deepEqual(go(state), [{ do: 'hand-over', item: 1, repo: 'me/app', number: 5, reason: 'review 7 by ann' }]);
  assert.deepEqual(go({ ...state, issues: [issue(1, { labels: ['needs-person'], approval: null })] }), []);
});
