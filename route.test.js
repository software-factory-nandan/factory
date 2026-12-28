// Runs route.js against a made-up GitHub and lists what it starts.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

process.env.GITHUB_REPOSITORY = 'me/factory';
process.env.APP_PRIVATE_KEY = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' });
let round = 0;
const ALL = ['triage', 'build', 'review', 'revise'];
async function starts({ issues = [], pulls = [], comments = [], running = [], hunts = [], workflows = ALL, isPrivate = false, finished = '', installed = true }) {
  process.env.FINISHED = finished;
  process.env.TARGETS = JSON.stringify([{ repo: 'me/app', base: 'main', stage: 'live', workflows }]);
  const calls = [];
  const names = (list = []) => ({ nodes: list.map((name) => ({ name, login: name })) });
  const did = (list = []) => ['EYES', 'ROCKET'].map((content) => ({ content, viewerHasReacted: list.includes(content) }));
  const repository = {
    isPrivate,
    issues: { nodes: issues.map((i) => ({ id: 'I', authorAssociation: 'OWNER', ...i, labels: names(i.labels), assignees: names(i.assignees), reactionGroups: did(i.did) })) },
    pullRequests: { nodes: pulls.map((p) => ({
      id: 'P', body: '', isDraft: true, headRefName: 'fix', headRepository: { nameWithOwner: p.repo ?? 'me/app' }, viewerDidAuthor: true, ...p, comments: { nodes: (p.said ?? []).map((body) => ({ viewerDidAuthor: true, body })) }, reactionGroups: did(p.did),
      reviewRequests: { nodes: (p.asked ?? []).map((login) => ({ requestedReviewer: { login } })) },
      latestOpinionatedReviews: { nodes: (p.reviews ?? []).map((r) => ({ id: 'R', url: 'r', state: 'CHANGES_REQUESTED', author: { __typename: 'User' }, reactionGroups: did(r) })) },
      commits: { nodes: [{ commit: { statusCheckRollup: p.checks ? { state: p.checks } : null } }] },
    })) },
  };
  globalThis.fetch = async (url, { method, body, headers }) => {
    const path = url.replace('https://api.github.com/', '');
    if (path === 'repos/me/app/installation') return installed ? { ok: true, status: 200, json: async () => ({ id: 7 }) } : { ok: false, status: 404, json: async () => ({}) };
    if (path === 'app/installations/7/access_tokens') return { ok: true, status: 201, json: async () => ({ token: `for ${JSON.parse(body).repositories}` }) };
    if (path === 'graphql') assert.equal(headers.authorization, 'Bearer for app');
    const data = JSON.parse(body ?? '{}');
    if (path.endsWith('/dispatches')) calls.push([path.split('/').at(-2).split('.')[0], data.inputs.number].filter(Boolean).join(' '));
    assert.ok(!path.endsWith('/labels'), 'the router never labels');
    if (method === 'POST' && path.endsWith('/comments')) calls.push(data.body);
    if (data.query?.includes('removeReaction')) calls.push('forget');
    const answer = path.startsWith('repos/me/factory/actions/runs') ? { workflow_runs: running.map((display_title, id) => ({ id, display_title, status: 'queued' })) }
      : path.includes('/bug-hunt.lock.yml/runs') ? { workflow_runs: hunts.map((display_title) => ({ display_title })) }
      : path === 'graphql' ? { data: { repository } }
      : path.includes('/permission') ? { permission: path.includes('/ann/') ? 'write' : 'read' }
      : path.includes('/issues/comments') ? comments.map((c) => ({ user: { login: 'ann', type: 'User' }, reactions: { eyes: 0 }, issue_url: 'x/5', ...c }))
      : method === 'GET' ? [] : {};
    return { ok: true, status: 200, json: async () => answer };
  };
  await import(`./route.js?${round++}`);
  return calls;
}

test('triage: new issues by people of the repository, once', async () => {
  assert.deepEqual(await starts({ issues: [{ number: 1 }] }), ['triage 1']);
  for (const issue of [{ did: ['EYES'] }, { labels: ['bug'] }, { authorAssociation: 'NONE' }]) assert.deepEqual(await starts({ issues: [{ number: 1, ...issue }] }), []);
});

test('build: assigned, once, three at a time, not when a pull request is open', async () => {
  assert.deepEqual(await starts({ issues: [{ number: 1, assignees: ['me'] }] }), ['build 1']);
  assert.deepEqual(await starts({ issues: [5, 4, 3, 2].map((number) => ({ number, assignees: ['me'] })) }), ['build 2', 'build 3', 'build 4']);
  const full = { issues: [{ number: 5, assignees: ['me'] }], running: ['build me/app #2', 'build me/app #3', 'build me/app #4'] };
  assert.deepEqual(await starts(full), []);
  assert.deepEqual(await starts({ ...full, finished: '0' }), ['build 5'], 'the run that ends is still running when it asks');
  assert.deepEqual(await starts({ issues: [{ number: 1, assignees: ['me'], did: ['ROCKET'] }] }), []);
  assert.deepEqual(await starts({ issues: [{ number: 1, assignees: ['me'] }], pulls: [{ number: 5, body: 'Closes #1', did: ['EYES'] }] }), []);
  assert.deepEqual(await starts({ issues: [{ number: 1, labels: ['bug'], did: ['ROCKET'] }] }), ['forget']);
});

test('review: when asked, and once when the checks on his own pull request allow it', async () => {
  assert.deepEqual(await starts({ pulls: [{ number: 5, asked: ['me'], viewerDidAuthor: false }] }), ['review 5']);
  assert.deepEqual(await starts({ pulls: [{ number: 5, asked: ['me'], repo: 'stranger/app' }] }), []);
  for (const checks of [undefined, 'SUCCESS']) assert.deepEqual(await starts({ pulls: [{ number: 5, checks }] }), ['review 5']);
  for (const pull of [{ checks: 'PENDING' }, { did: ['EYES'] }, { viewerDidAuthor: false }]) assert.deepEqual(await starts({ pulls: [{ number: 5, ...pull }] }), []);
});

test('revise: failed checks twice, then a person', async () => {
  const failed = (said) => starts({ pulls: [{ number: 5, checks: 'FAILURE', said }] });
  const said = [];
  for (const starting of [['revise 5'], ['revise 5'], []]) {
    const [comment, ...rest] = await failed(said);
    assert.match(comment, /^Checks /);
    assert.deepEqual(rest, starting);
    said.push(comment);
  }
  assert.match(said[2], /A person needs to look/);
  assert.deepEqual(await failed(said), []);
});

test('revise: mentions and requested changes, by people who can write, one thing at a time', async () => {
  const body = 'hey @me, please';
  const pulls = [{ number: 5, did: ['EYES'] }];
  assert.deepEqual(await starts({ pulls, comments: [{ body }] }), ['revise 5']);
  for (const comment of [{ body: '@me-too' }, { body, reactions: { eyes: 1 } }, { body, user: { login: 'bob', type: 'Bot' } }, { body, user: { login: 'eve', type: 'User' } }])
    assert.deepEqual(await starts({ pulls, comments: [comment] }), []);
  assert.deepEqual(await starts({ pulls: [{ ...pulls[0], reviews: [[]] }] }), ['revise 5']);
  assert.deepEqual(await starts({ pulls: [{ ...pulls[0], reviews: [['EYES']] }] }), []);
  assert.deepEqual(await starts({ pulls, comments: [{ body }, { body }] }), ['revise 5']);
  assert.deepEqual(await starts({ pulls, comments: [{ body }], running: ['review me/app #5'] }), []);
  assert.deepEqual(await starts({ pulls, comments: [{ body }], running: ['Fix #5 of me/app #5'] }), ['revise 5'], 'a commit title is not a run of his');
});

test('bug-hunt: weekly, and only where it is on', async () => {
  assert.deepEqual(await starts({ workflows: ['bug-hunt'] }), ['bug-hunt']);
  assert.deepEqual(await starts({ workflows: ['bug-hunt'], hunts: ['bug-hunt me/app'] }), []);
  assert.deepEqual(await starts({}), []);
});

test('nothing starts that is off, or in a private repository', async () => {
  const due = { issues: [{ number: 1 }, { number: 2, assignees: ['me'] }], pulls: [{ number: 5 }, { number: 6, checks: 'FAILURE' }], comments: [{ body: '@me' }] };
  assert.deepEqual(await starts({ ...due, workflows: [] }), []);
  assert.deepEqual(await starts({ ...due, isPrivate: true }), []);
  assert.deepEqual(await starts({ ...due, installed: false }), []);
  process.exitCode = 0;
});

test('every workflow scans before it publishes, publishes only when live, and keeps its MCP servers', () => {
  const dir = new URL('.github/workflows/', import.meta.url);
  const read = (file) => readFileSync(new URL(file, dir), 'utf8');
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.md'))) {
    const lock = read(file.replace('.md', '.lock.yml'));
    const job = lock.split(/^  safe_outputs:$/m)[1];
    const [scan, links, limits, publish] = ['Block secrets in what', "Block links to other repositories' issues", 'Leave the labels out', 'Process Safe Outputs'].map((step) => job.indexOf(`name: ${step}`));
    assert.ok(scan > 0 && scan < links && links < limits && limits < publish, file);
    assert.match(lock, /GH_AW_SAFE_OUTPUTS_STAGED: \$\{\{ github\.event\.inputs\.stage != 'live' \}\}/, file);
    assert.match(lock.split(/^  next:$/m)[1], /name: Label it, with labels the repository has/, file);
    for (const [, name] of read(file).matchAll(/^  - shared\/mcp\/(\S+)\.md$/gm)) assert.match(lock, new RegExp(`"${name}": \\{`), `${file}: ${name}`);
  }
});
