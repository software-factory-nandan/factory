// Reads the state from GitHub, asks decide.js what to do, and does it. Run by .github/workflows/route.yml.
//   GITHUB_TOKEN  this repository: starting the workers
//   TARGET_TOKEN  the App's token: the target repositories. It can write to issues only
import { readFileSync } from 'node:fs';
import { decide, HANDED_OVER, READY } from './decide.js';

const { GITHUB_REPOSITORY: factory, GITHUB_REF_NAME: ref, GITHUB_TOKEN, TARGET_TOKEN, APP_SLUG, DRY_RUN } = process.env;
const targets = JSON.parse(readFileSync(new URL('../targets.json', import.meta.url), 'utf8'));

async function api(token, path, { method = 'GET', body } = {}) {
  const response = await fetch(`https://api.github.com/${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw Object.assign(new Error(`${method} ${path}: ${response.status} ${await response.text()}`), { status: response.status });
  return response.status === 204 ? null : response.json();
}

async function all(token, path, pick = (page) => page) {
  const items = [];
  for (let page = 1; ; page++) {
    const batch = pick(await api(token, `${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`));
    items.push(...batch);
    if (batch.length < 100) return items;
  }
}

const permission = async (token, repo, login) => {
  try {
    return (await api(token, `repos/${repo}/collaborators/${login}/permission`)).permission;
  } catch (error) {
    if (error.status === 404) return 'none';
    throw error;
  }
};

const FAILED = ['failure', 'timed_out'];
async function ciOf(repo, sha) {
  const checks = await all(TARGET_TOKEN, `repos/${repo}/commits/${sha}/check-runs?filter=latest`, (page) => page.check_runs);
  if (checks.some((check) => check.status !== 'completed')) return 'pending';
  return checks.some((check) => FAILED.includes(check.conclusion)) ? 'failed' : 'passed';
}

async function pullsOf(repo) {
  const open = await all(TARGET_TOKEN, `repos/${repo}/pulls?state=open`);
  // Only what the App itself opened: agents run the code of these pull requests.
  const ours = open.filter((pull) => pull.user.login === `${APP_SLUG}[bot]` && pull.head.repo?.full_name === repo);
  return Promise.all(ours.map(async (pull) => {
    const reviews = await all(TARGET_TOKEN, `repos/${repo}/pulls/${pull.number}/reviews`);
    // A plain comment does not take back an earlier "Request changes". Of the bots, only the factory's own reviewer counts.
    const isOwn = (review) => review.user.login === `${APP_SLUG}[bot]`;
    const decisions = reviews.filter((r) => r.user && (r.user.type !== 'Bot' || isOwn(r)) && ['CHANGES_REQUESTED', 'APPROVED', 'DISMISSED'].includes(r.state));
    const newest = [...new Map(decisions.map((review) => [review.user.login, review])).values()].sort((a, b) => isOwn(a) - isOwn(b));
    return {
      repo, number: pull.number, body: pull.body, draft: pull.draft, sha: pull.head.sha, created: pull.created_at,
      labels: pull.labels.map((label) => label.name),
      ci: await ciOf(repo, pull.head.sha),
      reviews: await Promise.all(newest.map(async (review) => ({
        id: review.id, state: review.state, login: review.user.login, own: isOwn(review),
        permission: isOwn(review) ? null : await permission(TARGET_TOKEN, repo, review.user.login),
      }))),
    };
  }));
}

async function issuesOf(repo) {
  const open = (await all(TARGET_TOKEN, `repos/${repo}/issues?state=open`)).filter((issue) => !issue.pull_request);
  return Promise.all(open.map(async (issue) => {
    const labels = issue.labels.map((label) => label.name);
    return {
      repo, number: issue.number, labels, created: issue.created_at,
      author: issue.user ? await permission(TARGET_TOKEN, repo, issue.user.login) : 'none',
      approval: labels.includes(READY) ? await approvalOf(repo, issue.number) : null,
    };
  }));
}

async function approvalOf(repo, number) {
  const events = await all(TARGET_TOKEN, `repos/${repo}/issues/${number}/events`);
  const label = events.filter((event) => event.event === 'labeled' && event.label.name === READY).at(-1);
  return label ? { id: label.id, permission: await permission(TARGET_TOKEN, repo, label.actor.login) } : null;
}

async function runsOf(worker, since) {
  const runs = await all(GITHUB_TOKEN, `repos/${factory}/actions/workflows/${worker}.lock.yml/runs?created=%3E%3D${since}`, (page) => page.workflow_runs);
  return runs.map((run) => ({ title: run.display_title, status: run.status }));
}

async function read() {
  const privateRepos = [];
  const pulls = [];
  const issues = [];
  const installed = await all(TARGET_TOKEN, 'installation/repositories', (page) => page.repositories.map((repo) => repo.full_name));
  for (const { repo } of targets) {
    try {
      // A public repository can be read without the App, but not written to.
      if (!installed.includes(repo)) throw new Error('the GitHub App is not installed on it');
      if ((await api(TARGET_TOKEN, `repos/${repo}`)).private) privateRepos.push(repo);
      else {
        const [theirPulls, theirIssues] = await Promise.all([pullsOf(repo), issuesOf(repo)]);
        pulls.push(...theirPulls);
        issues.push(...theirIssues);
      }
    } catch (error) {
      // One unreachable target must not stop the others, and must not get work.
      console.log(`::warning::Skipping ${repo}: ${error.message}`);
      targets.splice(targets.findIndex((target) => target.repo === repo), 1, { repo: `unreachable:${repo}` });
    }
  }
  // Every run that could concern an open item: none is older than the oldest of them.
  const since = [...issues, ...pulls].map((item) => item.created).sort()[0]?.slice(0, 10);
  const runs = since ? (await Promise.all(['triage', 'build', 'review', 'respond'].map((worker) => runsOf(worker, since)))).flat() : [];
  return { targets, issues, pulls, runs, privateRepos };
}

const comment = (repo, number, body) => api(TARGET_TOKEN, `repos/${repo}/issues/${number}/comments`, { method: 'POST', body: { body } });

async function start({ worker, repo, number, key, reason, reviewer }) {
  const { stage } = targets.find((target) => target.repo === repo);
  const inputs = { stage, target_repo: repo, target_name: repo.split('/')[1], number: String(number), key, ...(reason && { reason }), ...(reviewer && { reviewer }) };
  await api(GITHUB_TOKEN, `repos/${factory}/actions/workflows/${worker}.lock.yml/dispatches`, { method: 'POST', body: { ref, inputs } });
  // The run's name is our only memory, so wait until GitHub lists it: the next router run must see it.
  const title = `${worker} ${repo} #${number} ${key}`;
  const today = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  for (let i = 0; i < 20; i++) {
    if ((await runsOf(worker, today)).some((run) => run.title === title)) return;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error(`Started "${title}", but GitHub does not list it`);
}

const perform = {
  start,
  async refuse({ repo, item, reason }) {
    await api(TARGET_TOKEN, `repos/${repo}/issues/${item}/labels/${READY}`, { method: 'DELETE' });
    await comment(repo, item, `Not started: ${reason}. Fix that, then add \`${READY}\` again.`);
  },
  async 'hand-over'({ item, repo, number, reason }) {
    await api(TARGET_TOKEN, `repos/${repo}/issues/${item}/labels`, { method: 'POST', body: { labels: [HANDED_OVER] } });
    await comment(repo, item, `Over to you: Bob has already made two rounds of changes to #${number}, and it needs more (${reason}).`);
  },
};

const actions = decide(await read());
console.log(actions.length ? actions.map((action) => JSON.stringify(action)).join('\n') : 'Nothing to do.');
if (DRY_RUN !== 'true') for (const action of actions) await perform[action.do](action);
