import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import worker from './worker.js';

const env = { WEBHOOK_SECRET: 's3cret', GITHUB_TOKEN: 't', FACTORY: 'me/factory' };
async function ring(event, payload, { secret = 's3cret', signature, answer = 204, vars = env } = {}) {
  const calls = [];
  globalThis.fetch = async (url, options) => { calls.push([url, options.body]); return new Response(null, { status: answer }); };
  const body = JSON.stringify(payload);
  const headers = { 'x-github-event': event, 'x-hub-signature-256': signature ?? `sha256=${createHmac('sha256', secret).update(body).digest('hex')}` };
  const { status } = await worker.fetch(new Request('https://x', { method: 'POST', headers, body }), vars);
  return { status, calls };
}

test('starts the router when something happens, and passes on no content', async () => {
  const { status, calls } = await ring('issue_comment', { action: 'created', comment: { body: 'hi' } });
  assert.equal(status, 200);
  assert.deepEqual(calls, [['https://api.github.com/repos/me/factory/actions/workflows/route.yml/dispatches', '{"ref":"main"}']]);
});

test('refuses calls that GitHub did not sign', async () => {
  for (const options of [{ secret: 'wrong' }, { signature: '' }, { signature: 'sha256=00' }, { vars: { ...env, WEBHOOK_SECRET: undefined } }])
    assert.deepEqual(await ring('issue_comment', { action: 'created' }, options), { status: 401, calls: [] });
  assert.equal((await worker.fetch(new Request('https://x'), env)).status, 405);
});

test('ignores what starts nothing, and says when GitHub refuses', async () => {
  for (const [event, action] of [['ping'], ['issue_comment', 'deleted'], ['star', 'created']]) assert.deepEqual(await ring(event, { action }), { status: 200, calls: [] });
  assert.equal((await ring('issues', { action: 'assigned' }, { answer: 403 })).status, 502);
});
