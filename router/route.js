// Reads the state from GitHub, asks decide.js what to do, and does it. Run by .github/workflows/route.yml.
//   GITHUB_TOKEN  this repository: starting the workers
//   TARGET_TOKEN  the App's token: the target repositories. It can write to issues and pull requests, not to code
import { readFileSync } from 'node:fs';
import { decide, HANDED_OVER, mentionsOf, READY } from './decide.js';

const { GITHUB_REPOSITORY: factory, GITHUB_REF_NAME: ref, GITHUB_TOKEN, TARGET_TOKEN, APP_SLUG, DRY_RUN } = process.env;
// The account that owns this repository is the one people assign, ask for a review and mention: an App cannot be.
const account = factory.split('/')[0];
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
    const [reviews, lineComments, comments] = await Promise.all(
      ['pulls/#/reviews', 'pulls/#/comments', 'issues/#/comments'].map((path) => all(TARGET_TOKEN, `repos/${repo}/${path.replace('#', pull.number)}`)));
    // A plain comment does not take back an earlier "Request changes". Of the bots, only the factory's own reviewer counts.
    const isOwn = (review) => review.user.login === `${APP_SLUG}[bot]`;
    const decisions = reviews.filter((r) => r.user && (r.user.type !== 'Bot' || isOwn(r)) && ['CHANGES_REQUESTED', 'APPROVED', 'DISMISSED'].includes(r.state));
    const newest = [...new Map(decisions.map((review) => [review.user.login, review])).values()].sort((a, b) => isOwn(a) - isOwn(b));
    return {
      repo, number: pull.number, body: pull.body, draft: pull.draft, sha: pull.head.sha, created: pull.created_at,
      labels: pull.labels.map((label) => label.name),
      ci: await ciOf(repo, pull.head.sha),
      asked: pull.requested_reviewers.some(({ login }) => login === account)
        ? await newestEvent(repo, pull.number, (event) => event.event === 'review_requested' && event.requested_reviewer?.login === account && event.review_requester)
        : null,
      mentions: await Promise.all(mentionsOf(account, comments, reviews, lineComments).map(async (mention) => (
        { ...mention, permission: await permission(TARGET_TOKEN, repo, mention.login) }))),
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
      approval: await approvalOf(repo, issue, labels),
    };
  }));
}

/** The newest event that matches, with the permission of the person behind it. `who` returns that person. */
async function newestEvent(repo, number, who) {
  const event = (await all(TARGET_TOKEN, `repos/${repo}/issues/${number}/events`)).filter(who).at(-1);
  return event ? { id: event.id, event: event.event, permission: await permission(TARGET_TOKEN, repo, who(event).login) } : null;
}

async function approvalOf(repo, issue, labels) {
  const labelled = labels.includes(READY);
  const assigned = issue.assignees.some(({ login }) => login === account);
  if (!labelled && !assigned) return null;
  // For an assignment, `assigner` is who did it; `actor` can be the one who was assigned.
  const newest = await newestEvent(repo, issue.number, (event) =>
    (labelled && event.event === 'labeled' && event.label.name === READY && event.actor)
    || (assigned && event.event === 'assigned' && event.assignee?.login === account && event.assigner));
  return newest && { id: newest.id, by: newest.event === 'labeled' ? 'label' : 'assign', permission: newest.permission };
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
  async refuse({ repo, item, by, reason }) {
    if (by === 'label') await api(TARGET_TOKEN, `repos/${repo}/issues/${item}/labels/${READY}`, { method: 'DELETE' });
    else await api(TARGET_TOKEN, `repos/${repo}/issues/${item}/assignees`, { method: 'DELETE', body: { assignees: [account] } });
    await comment(repo, item, `Not started: ${reason}. Fix that, then ask again.`);
  },
  async 'hand-over'({ item, repo, number, reason }) {
    await api(TARGET_TOKEN, `repos/${repo}/issues/${item}/labels`, { method: 'POST', body: { labels: [HANDED_OVER] } });
    await comment(repo, item, `Over to you: Bob has already made two rounds of changes to #${number}, and it needs more (${reason}). To have him go on, say what to do in a comment there that mentions @${account}.`);
  },
  async 'clear-request'({ repo, number }) {
    await api(TARGET_TOKEN, `repos/${repo}/pulls/${number}/requested_reviewers`, { method: 'DELETE', body: { reviewers: [account] } });
  },
};

const actions = decide(await read());
console.log(actions.length ? actions.map((action) => JSON.stringify(action)).join('\n') : 'Nothing to do.');
if (DRY_RUN !== 'true') for (const action of actions) await perform[action.do](action);
