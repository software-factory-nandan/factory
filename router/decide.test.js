import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide, itemOf, mentionsOf, parseRun } from './decide.js';

const issue = (number, extra = {}) => ({
  repo: 'me/app', number, labels: ['ready-to-build'], author: 'write', approval: { id: number * 10, by: 'label', permission: 'write' }, ...extra,
});
const pull = (extra = {}) => ({
  repo: 'me/app', number: 5, body: 'Closes #1', draft: false, sha: 'abc', labels: ['factory'], ci: 'passed', asked: null, mentions: [], reviews: [], ...extra,
});
const review = (extra = {}) => ({ id: 7, state: 'CHANGES_REQUESTED', login: 'ann', permission: 'write', own: false, ...extra });
const run = (title, status = 'completed') => ({ title, status });
const go = (state) => decide({ targets: [{ repo: 'me/app' }], issues: [], pulls: [], runs: [], privateRepos: [], ...state });
const reviewed = run('review me/app #5 ready');

test('reads the work item and the run name', () => {
  assert.equal(itemOf('Done.\n\nCloses #12'), 12);
  assert.equal(itemOf('Closes other/app#12'), null);
  assert.equal(itemOf(null), null);
  assert.deepEqual(parseRun(run('build me/app #3 label-30', 'queued')), { worker: 'build', repo: 'me/app', number: 3, key: 'label-30', active: true });
  assert.equal(parseRun(run('CI')), null);
});

test('starts an approved item once', () => {
  assert.deepEqual(go({ issues: [issue(1)] }), [{ do: 'start', worker: 'build', repo: 'me/app', number: 1, key: 'label-10' }]);
  for (const status of ['in_progress', 'completed']) assert.deepEqual(go({ issues: [issue(1)], runs: [run('build me/app #1 label-10', status)] }), []);
});

test('builds again when the label is added again, but not while a build runs', () => {
  const again = issue(1, { approval: { id: 99, by: 'label', permission: 'admin' } });
  assert.equal(go({ issues: [again], runs: [run('build me/app #1 label-10')] })[0].key, 'label-99');
  assert.deepEqual(go({ issues: [again], runs: [run('build me/app #1 label-10', 'in_progress')] }), []);
});

test('triages a new issue by someone with write access once, and builds nothing yet', () => {
  const opened = issue(1, { labels: [], approval: null });
  assert.deepEqual(go({ issues: [opened] }), [{ do: 'start', worker: 'triage', repo: 'me/app', number: 1, key: 'opened' }]);
  assert.deepEqual(go({ issues: [opened], runs: [run('triage me/app #1 opened')] }), []);
  for (const author of ['read', 'triage', 'none']) assert.deepEqual(go({ issues: [{ ...opened, author }] }), []);
});

test('keeps the targets apart', () => {
  const targets = [{ repo: 'me/app' }, { repo: 'me/lib' }];
  const issues = [issue(1), issue(1, { repo: 'me/lib' })];
  assert.deepEqual(go({ targets, issues, runs: [run('build me/app #1 label-10')] }).map((a) => a.repo), ['me/lib']);
  assert.deepEqual(go({ targets, issues: [issues[1]], pulls: [pull({ draft: true })] }).map((a) => a.do), ['start']);
});

test('refuses what it must not build', () => {
  const reason = (state) => { const [a, ...rest] = go(state); assert.equal(a.do, 'refuse'); assert.equal(rest.length, 0); return a.reason; };
  assert.deepEqual(go({ issues: [issue(1, { repo: 'evil/app' })] }), []);
  assert.deepEqual(go({ issues: [issue(1)], privateRepos: ['me/app'] }), []);
  assert.match(reason({ issues: [issue(1, { approval: { id: 1, by: 'label', permission: 'triage' } })] }), /write access/);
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
  const state = { issues: [issue(1, { labels: [], approval: null, author: 'none' })], pulls: [pull({ reviews: [review()] })], runs };
  assert.deepEqual(go(state), [{ do: 'hand-over', item: 1, repo: 'me/app', number: 5, reason: 'review 7 by ann' }]);
  assert.deepEqual(go({ ...state, issues: [issue(1, { labels: ['needs-person'], approval: null, author: 'none' })] }), []);
});

test('builds an issue that is assigned to the account, like a labelled one', () => {
  const assigned = issue(1, { labels: [], approval: { id: 50, by: 'assign', permission: 'write' } });
  assert.deepEqual(go({ issues: [assigned] }).map((a) => [a.worker, a.key]), [['build', 'assign-50']]);
  assert.deepEqual(go({ issues: [assigned], runs: [run('build me/app #1 assign-50')] }), []);
  // Taking the assignment away leaves an older label, which must not start a second build.
  assert.deepEqual(go({ issues: [issue(1)], runs: [run('build me/app #1 assign-50')] }), []);
  const [refused] = go({ issues: [{ ...assigned, approval: { ...assigned.approval, permission: 'triage' } }] });
  assert.deepEqual([refused.do, refused.by], ['refuse', 'assign']);
});

test('reviews when asked, on drafts and again too, then clears the request', () => {
  const asked = { id: 60, permission: 'write' };
  assert.deepEqual(go({ pulls: [pull({ asked, draft: true })] }).map((a) => [a.worker, a.key]), [['review', 'asked-60']]);
  assert.deepEqual(go({ pulls: [pull({ asked })], runs: [reviewed] }).map((a) => a.key), ['asked-60']);
  assert.deepEqual(go({ pulls: [pull({ asked })], runs: [run('review me/app #5 asked-60', 'in_progress')] }), []);
  assert.deepEqual(go({ pulls: [pull({ asked })], runs: [run('review me/app #5 asked-60')] }), [{ do: 'clear-request', repo: 'me/app', number: 5 }]);
  assert.deepEqual(go({ pulls: [pull({ asked: { ...asked, permission: 'triage' }, draft: true })] }), []);
});

test('answers a mention once, by people with write access, even after two repairs', () => {
  const mention = { key: 'comment-70', login: 'ann', permission: 'write' };
  const runs = [reviewed, run('respond me/app #5 review-1'), run('respond me/app #5 ci-old')];
  const state = { pulls: [pull({ mentions: [mention] })], runs };
  assert.deepEqual(go(state), [{ do: 'start', worker: 'respond', repo: 'me/app', number: 5, key: 'comment-70', reason: 'comment 70 by ann' }]);
  assert.deepEqual(go({ ...state, runs: [...runs, run('respond me/app #5 comment-70')] }), []);
  assert.deepEqual(go({ ...state, pulls: [pull({ mentions: [{ ...mention, permission: 'read' }] })] }), []);
  // Answers to people do not use up the repairs.
  const talked = [reviewed, run('respond me/app #5 comment-1'), run('respond me/app #5 mention-2')];
  assert.equal(go({ pulls: [pull({ ci: 'failed' })], runs: talked })[0].key, 'ci-abc');
});

test('finds mentions, but not in quotes, code, longer names, bots or reviews answered otherwise', () => {
  const by = (id, body, extra = {}) => ({ id, body, user: { login: 'ann', type: 'User' }, ...extra });
  const comments = [
    by(1, 'Hi @Me-App, please'), by(2, '> @me-app old\n\nthanks'), by(3, 'run `@me-app`'), by(4, '```\n@me-app\n```'), by(5, '@me-app-two'),
    by(6, 'x@me-app'), by(7, '@me-app/team'), by(8, '@me-app', { user: { login: 'b[bot]', type: 'Bot' } }), by(9, null), by(10, '@me-app', { user: null }),
  ];
  const reviews = [by(20, '', { state: 'COMMENTED' }), by(21, '@me-app', { state: 'CHANGES_REQUESTED' }), by(22, '@me-app', { state: 'DISMISSED' }), by(23, '@me-app.', { state: 'APPROVED' })];
  const lines = [by(30, 'why, @me-app?', { pull_request_review_id: 20 })];
  assert.deepEqual(mentionsOf('me-app', comments, reviews, lines).map((m) => m.key), ['comment-1', 'mention-20', 'mention-23']);
});
