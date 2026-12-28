// Starts Bob when a stage of the work is due in a target. See specs/factory.md.
// Memory: his reactions on GitHub (👀 seen, 🚀 building) and his comments on failed checks.
import { sign } from 'node:crypto';
import { readFileSync } from 'node:fs';

const { GITHUB_REPOSITORY: factory, APP_CLIENT_ID, APP_PRIVATE_KEY, GITHUB_TOKEN, DRY_RUN, FINISHED } = process.env;
const MAX_BUILDS = 3;
const me = factory.split('/')[0];
const REPAIRS = ['Checks failed. I am repairing them, 1 of 2.', 'Checks failed again. I am repairing them, 2 of 2.'];
const GIVE_UP = 'Checks still fail after two repairs. A person needs to look.'; // the client reads these three
const mention = new RegExp(`(?<![\\w/-])@${me}(?![\\w/-])`, 'i');
const since = new Date(Date.now() - 24 * 3600_000).toISOString();

let appToken; // for the target it is looking at
async function api(method, path, body, token = appToken) {
  const response = await fetch(`https://api.github.com/${path}`, {
    method, body: body && JSON.stringify(body), headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
  });
  const result = response.status === 204 ? null : await response.json();
  if (!response.ok || result?.errors) throw new Error(`${method} ${path}: ${response.status} ${JSON.stringify(result)}`);
  return result;
}

// The App signs in as itself, then asks for a token that works in this one repository, for an hour.
async function tokenFor(repo) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const claim = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: APP_CLIENT_ID, iat: now - 60, exp: now + 300 })}`;
  const app = `${claim}.${sign('sha256', claim, APP_PRIVATE_KEY).toString('base64url')}`;
  const { id } = await api('GET', `repos/${repo}/installation`, undefined, app).catch((error) => {
    throw error.message.includes(': 404 ') ? new Error('the App factory-nandan is not installed there') : error;
  });
  const { token } = await api('POST', `app/installations/${id}/access_tokens`, { repositories: [repo.split('/')[1]] }, app);
  console.log(`::add-mask::${token}`);
  return token;
}

const graphql = (query, variables) => api('POST', 'graphql', { query, variables });

const { workflow_runs: runs } = await api('GET', `repos/${factory}/actions/runs?per_page=100`, undefined, GITHUB_TOKEN);
const active = runs.filter((run) => run.status !== 'completed' && `${run.id}` !== FINISHED).map((run) => run.display_title).filter((title) => /^(bug-hunt|triage|build|review|revise) /.test(title)); // "build owner/name #3"

const QUERY = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {
  isPrivate
  issues(first: 100, states: OPEN, orderBy: { field: CREATED_AT, direction: DESC }) { nodes {
    id number authorAssociation labels(first: 30) { nodes { name } } assignees(first: 10) { nodes { login } } reactionGroups { content viewerHasReacted } } }
  pullRequests(first: 100, states: OPEN, orderBy: { field: CREATED_AT, direction: DESC }) { nodes {
    id number body isDraft headRefName headRepository { nameWithOwner } viewerDidAuthor comments(last: 100) { nodes { viewerDidAuthor body } } reactionGroups { content viewerHasReacted }
    reviewRequests(first: 20) { nodes { requestedReviewer { ... on User { login } } } }
    latestOpinionatedReviews(first: 20, writersOnly: true) { nodes { id url state author { __typename } reactionGroups { content viewerHasReacted } } }
    commits(last: 1) { nodes { commit { statusCheckRollup { state } } } } } } } }`;

async function route({ repo, base, stage, workflows }) {
  const [owner, name] = repo.split('/');
  appToken = await tokenFor(repo);
  const { isPrivate, issues, pullRequests } = (await graphql(QUERY, { owner, name })).data.repository;
  if (isPrivate) throw new Error('it is private, and the logs here are public');
  const pulls = pullRequests.nodes;
  const did = (item, content) => item.reactionGroups.some((group) => group.content === content && group.viewerHasReacted);
  const react = (id, content) => () => graphql('mutation($id: ID!, $content: ReactionContent!) { addReaction(input: { subjectId: $id, content: $content }) { clientMutationId } }', { id, content });
  const say = (number, body) => () => api('POST', `repos/${repo}/issues/${number}/comments`, { body });

  async function start(workflow, number, remember, inputs = {}) {
    if (!workflows.includes(workflow)) return;
    const pull = pulls.find((pull) => pull.number === number);
    if (pull && pull.headRepository?.nameWithOwner !== repo) return; // Bob runs the code, so never that of a stranger's fork
    const item = number ? `${repo} #${number}` : repo;
    if (active.some((title) => title.endsWith(` ${item}`))) return; // one thing at a time; the next round finds it again
    console.log(`${workflow} ${item}`);
    active.push(`${workflow} ${item}`);
    if (DRY_RUN === 'true') return;
    await remember(); // first: a missed call can be repeated, but a call answered every five minutes costs Bobcoins
    await api('POST', `repos/${factory}/actions/workflows/${workflow}.lock.yml/dispatches`, {
      ref: 'main', inputs: { target_repo: repo, target_name: name, ...(number && { number: `${number}` }), branch: pull?.headRefName ?? base, stage, ...inputs },
    }, GITHUB_TOKEN);
  }

  // Comments that mention him, by people with write access.
  for (const kind of ['issues', 'pulls'])
    for (const comment of await api('GET', `repos/${repo}/${kind}/comments?since=${since}&per_page=100`)) {
      if (comment.user?.type !== 'User' || comment.reactions.eyes || !mention.test(comment.body)) continue;
      const { permission } = await api('GET', `repos/${repo}/collaborators/${comment.user.login}/permission`);
      if (!['admin', 'write'].includes(permission)) continue;
      const number = Number((comment.issue_url ?? comment.pull_request_url).split('/').at(-1));
      await start('revise', number, react(comment.node_id, 'EYES'), { reason: comment.html_url });
    }

  for (const pull of pulls) {
    const { id, number } = pull;
    if (pull.reviewRequests.nodes.some(({ requestedReviewer }) => requestedReviewer?.login === me))
      await start('review', number, () => api('DELETE', `repos/${repo}/pulls/${number}/requested_reviewers`, { reviewers: [me] }));

    if (!pull.viewerDidAuthor) continue; // the rest is for his own pull requests
    const changes = pull.latestOpinionatedReviews.nodes.find((review) => review.state === 'CHANGES_REQUESTED' && review.author?.__typename === 'User' && !did(review, 'EYES'));
    const checks = pull.commits.nodes[0].commit.statusCheckRollup?.state; // undefined if the target has none
    if (changes) await start('revise', number, react(changes.id, 'EYES'), { reason: changes.url });
    else if (['FAILURE', 'ERROR'].includes(checks)) {
      const said = (text) => pull.comments.nodes.some((comment) => comment.viewerDidAuthor && comment.body.startsWith(text));
      const next = REPAIRS.find((text) => !said(text));
      if (next) await start('revise', number, say(number, next), { reason: 'failed checks' });
      else if (workflows.includes('revise') && !said(GIVE_UP) && DRY_RUN !== 'true') await say(number, GIVE_UP)();
    } else if ([undefined, 'SUCCESS'].includes(checks) && !did(pull, 'EYES')) await start('review', number, react(id, 'EYES'));
  }

  if (workflows.includes('bug-hunt')) {
    const week = new Date(Date.now() - 7 * 86_400_000).toISOString();
    const hunts = await api('GET', `repos/${factory}/actions/workflows/bug-hunt.lock.yml/runs?per_page=100&created=%3E${week}`, undefined, GITHUB_TOKEN);
    if (!hunts.workflow_runs.some((run) => run.display_title === `bug-hunt ${repo}`)) await start('bug-hunt', null, () => {});
  }

  for (const issue of issues.nodes.reverse()) { // oldest first
    const { id, number } = issue;
    const wanted = issue.assignees.nodes.some(({ login }) => login === me);
    if (wanted) {
      const open = pulls.some((pull) => new RegExp(`Closes #${number}\\b`, 'i').test(pull.body));
      const builds = active.filter((title) => title.startsWith('build ')).length;
      if (!did(issue, 'ROCKET') && !open && builds < MAX_BUILDS) await start('build', number, react(id, 'ROCKET'));
    } else if (did(issue, 'ROCKET')) { // taken back, so asking again builds again
      if (DRY_RUN !== 'true') await graphql('mutation($id: ID!) { removeReaction(input: { subjectId: $id, content: ROCKET }) { clientMutationId } }', { id });
    } else if (['OWNER', 'MEMBER', 'COLLABORATOR'].includes(issue.authorAssociation) && !issue.labels.nodes.length && !did(issue, 'EYES'))
      await start('triage', number, react(id, 'EYES'));
  }
}

// The client reads these notes: which targets were looked at, and what is wrong with the others.
for (const target of JSON.parse(process.env.TARGETS ?? readFileSync('targets.json', 'utf8')))
  await route(target).then(() => console.log(`::notice title=Checked::${target.repo}`), (error) => { console.log(`::error::${target.repo}: ${error.message}`); process.exitCode = 1; });
