import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import worker from './worker.js';

const env = { WEBHOOK_SECRET: 's3cret', GITHUB_TOKEN: 't', FACTORY: 'me/factory', ACCOUNT: 'bob', APP: 'app[bot]' };
const repository = { name: 'shop', full_name: 'ann/shop', owner: { login: 'ann' } };
const sender = { type: 'User' };
const by = (login, more) => ({ number: 7, user: { login }, author_association: 'OWNER', head: { repo: { full_name: 'ann/shop' } }, ...more });
const says = (body, more) => ({ body, author_association: 'OWNER', html_url: 'link', ...more });

async function ring(event, payload, { secret = 's3cret', signature, answer = 204, vars = env, settings = Response.json({ owners: ['Ann', 'me'] }) } = {}) {
  let started;
  globalThis.fetch = async (url, { body }) => { if (url.endsWith('/contents/settings.json')) return settings; started = { workflow: url.match(/workflows\/(.+)\.lock/)[1], ...JSON.parse(body).inputs }; return new Response(null, { status: answer }); };
  const body = JSON.stringify({ repository, sender, ...payload });
  const headers = { 'x-github-event': event, 'x-hub-signature-256': signature ?? `sha256=${createHmac('sha256', secret).update(body).digest('hex')}` };
  const { status } = await worker.fetch(new Request('https://x', { method: 'POST', headers, body }), vars);
  return { status, started };
}
const starts = async (...call) => (await ring(...call)).started?.workflow;

test('starts the right workflow, in the right repository', async () => {
  assert.deepEqual((await ring('issues', { action: 'assigned', assignee: { login: 'bob' }, issue: by('eve') })).started, { workflow: 'builder', owner: 'ann', repo: 'shop', number: '7' });
  assert.equal(await starts('issues', { action: 'opened', issue: by('ann') }), 'triager');
  assert.equal(await starts('pull_request', { action: 'opened', pull_request: by('app[bot]'), sender: { type: 'Bot' } }), 'reviewer');
  assert.equal(await starts('pull_request', { action: 'review_requested', requested_reviewer: { login: 'bob' }, pull_request: by('ann') }), 'reviewer');
  assert.equal((await ring('issue_comment', { action: 'created', issue: by('ann'), comment: says('@bob why?') })).started.reason, 'link');
  assert.equal(await starts('pull_request_review_comment', { action: 'created', pull_request: by('app[bot]'), comment: says('@bob rename') }), 'fixer');
  assert.equal(await starts('pull_request_review', { action: 'submitted', pull_request: by('app[bot]'), review: says('', { state: 'changes_requested' }) }), 'fixer');
});

test('starts nothing for strangers, bots, forks and other people\'s pull requests', async () => {
  const comment = says('@bob hi');
  for (const [event, payload] of [
    ['issues', { action: 'opened', issue: by('eve', { author_association: 'NONE' }) }],
    ['issues', { action: 'assigned', assignee: { login: 'ann' }, issue: by('ann') }],
    ['issue_comment', { action: 'created', issue: by('ann'), comment: { ...comment, author_association: 'NONE' } }],
    ['issue_comment', { action: 'created', issue: by('ann'), comment, sender: { type: 'Bot' } }],
    ['issue_comment', { action: 'created', issue: by('ann'), comment: says('@bobby and me@bob.com') }],
    ['issue_comment', { action: 'created', issue: by('ann', { pull_request: {} }), comment }],
    ['pull_request', { action: 'opened', pull_request: by('ann') }],
    ['pull_request', { action: 'review_requested', requested_reviewer: { login: 'bob' }, pull_request: by('eve', { head: { repo: { full_name: 'eve/shop' } } }) }],
    ['pull_request_review', { action: 'submitted', pull_request: by('app[bot]'), review: says('', { state: 'approved' }) }],
    ['issues', { action: 'opened', issue: by('eve'), repository: { ...repository, owner: { login: 'eve' } } }],
    ['ping', { repository: undefined }],
  ]) assert.deepEqual(await ring(event, payload), { status: 200, started: undefined }, event);
});

test('refuses calls that GitHub did not sign, and says when GitHub refuses', async () => {
  const payload = { action: 'opened', issue: by('ann') };
  for (const options of [{ secret: 'wrong' }, { signature: '' }, { signature: 'sha256=00' }, { vars: { ...env, WEBHOOK_SECRET: undefined } }])
    assert.deepEqual(await ring('issues', payload, options), { status: 401, started: undefined });
  assert.equal((await worker.fetch(new Request('https://x'), env)).status, 405);
  assert.equal((await ring('issues', payload, { answer: 403 })).status, 502);
  assert.deepEqual(await ring('issues', payload, { settings: new Response('', { status: 500 }) }), { status: 502, started: undefined });
});

test('swaps a sign-in code for a token, for the web client only', async () => {
  const vars = { ...env, CLIENTS: 'https://me.dev http://localhost:4327', CLIENT_ID: 'id', CLIENT_SECRET: 'hush' };
  const enter = async (body, { origin = 'https://me.dev', says = { access_token: 'ghu', refresh_token: 'ghr' } } = {}) => {
    let asked;
    globalThis.fetch = async (url, options) => { asked = { url, ...JSON.parse(options.body) }; return Response.json(says); };
    const answer = await worker.fetch(new Request('https://x/sign-in', { method: 'POST', headers: { origin }, body: JSON.stringify(body) }), vars);
    return { status: answer.status, allowed: answer.headers.get('access-control-allow-origin'), body: await answer.text(), asked };
  };
  const good = { code: 'c', verifier: 'v' };
  assert.deepEqual(await enter(good), { status: 200, allowed: 'https://me.dev', body: '{"token":"ghu"}',
    asked: { url: 'https://github.com/login/oauth/access_token', client_id: 'id', client_secret: 'hush', code: 'c', code_verifier: 'v' } });
  assert.deepEqual(await enter(good, { says: { error: 'bad_verification_code' } }).then(({ status, body }) => ({ status, body })), { status: 401, body: '{}' });
  for (const [body, options, status] of [[good, { origin: 'https://evil.dev' }, 403], [{ code: 'c' }, {}, 400], [{ code: 1, verifier: 'v' }, {}, 400]]) {
    const answer = await enter(body, options);
    assert.equal(answer.status, status);
    assert.equal(answer.asked, undefined);
  }
});
