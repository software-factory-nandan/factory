// Everything the client asks of GitHub.
import { ACCOUNT, FACTORY, LABELS, NAMES, parseRun, type LastCheck, type Setup, type Issue, type Pull, type Run, type Target } from './model';

// In this browser tab only. The factory account's token reads everything and writes to its own repositories. A target of another
// owner needs a token of someone who can write there: see specs/client.md.
const key = (owner: string) => `factory-token:${owner}`;
export const ownerOf = (repo: string) => repo.split('/')[0];
export const token = {
  get: (owner = ACCOUNT) => sessionStorage.getItem(key(owner)),
  set: (value: string, owner = ACCOUNT) => sessionStorage.setItem(key(owner), value),
  clear: () => { for (const name of Object.keys(sessionStorage)) if (name.startsWith(key(''))) sessionStorage.removeItem(name); },
};

export class GitHubError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

async function api<T>(method: string, path: string, body?: object, given?: string): Promise<T> {
  const owner = method === 'GET' ? ACCOUNT : (/^repos\/([^/]+)/.exec(path)?.[1] ?? ACCOUNT);
  const auth = given ?? token.get(owner);
  if (!auth) throw new GitHubError(403, `This changes a repository of ${owner}. Add a token for it on the Targets page first.`);
  const response = await fetch(`https://api.github.com/${path}`, {
    method, body: body && JSON.stringify(body), cache: 'no-store',
    headers: { authorization: `Bearer ${auth}`, accept: path.includes('/contents/') ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' },
  });
  const text = await response.text();
  const result = text ? JSON.parse(text) : null;
  if (response.ok && !result?.errors) return result;
  const said = result?.message ?? result?.errors?.[0]?.message ?? response.statusText;
  if (response.status === 401) throw new GitHubError(owner === ACCOUNT ? 401 : 403, 'GitHub does not accept this token. It may be wrong, expired or revoked.');
  if (/rate limit/i.test(said)) throw new GitHubError(429, "GitHub's hourly limit for this token is used up. Try again later.");
  if (response.status === 403 && method !== 'GET') throw new GitHubError(403, 'This token is not allowed to do that. Check its repositories and permissions.');
  throw new GitHubError(response.status, `GitHub answered: ${said}`);
}

/** Throws if the token is not the factory account's. */
export async function signIn(value: string) {
  const { login } = await api<{ login: string }>('GET', 'user', undefined, value);
  if (login !== ACCOUNT) throw new GitHubError(403, `This token belongs to ${login}. Create one while signed in as ${ACCOUNT}.`);
  token.set(value);
}

/** Throws if the token's account can't write to the repository. */
export async function addAccess(repo: string, value: string) {
  const { permissions } = await api<{ permissions?: { push: boolean } }>('GET', `repos/${repo}`, undefined, value);
  if (!permissions?.push) throw new GitHubError(403, `This token's account cannot write to ${repo}.`);
  token.set(value, ownerOf(repo));
}

const QUERY = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) {
  issues(first: 100, orderBy: { field: UPDATED_AT, direction: DESC }) { nodes {
    id number title url createdAt updatedAt closed authorAssociation author { login } labels(first: 30) { nodes { name } } assignees(first: 10) { nodes { login } } } }
  pullRequests(first: 50, orderBy: { field: UPDATED_AT, direction: DESC }) { nodes {
    number title url body createdAt updatedAt state mergedAt author { login } labels(first: 30) { nodes { name } }
    reviews(last: 30) { nodes { author { login } state submittedAt url } }
    commits(last: 1) { nodes { commit { statusCheckRollup { state } } } } } } } }`;
type Nodes<T> = { nodes: T[] };
type Raw = {
  issues: Nodes<{ id: string; number: number; title: string; url: string; createdAt: string; updatedAt: string; closed: boolean; authorAssociation: string; author: { login: string } | null; labels: Nodes<{ name: string }>; assignees: Nodes<{ login: string }> }>;
  pullRequests: Nodes<{ number: number; title: string; url: string; body: string; createdAt: string; updatedAt: string; state: string; mergedAt: string | null; author: { login: string } | null; labels: Nodes<{ name: string }>;
    reviews: Nodes<{ author: { login: string } | null; state: string; submittedAt: string | null; url: string }>; commits: Nodes<{ commit: { statusCheckRollup: { state: string } | null } }> }>;
};
const names = (labels: Nodes<{ name: string }>) => labels.nodes.map((label) => label.name);
const who = (author: { login: string } | null) => author?.login ?? 'someone';

export async function getTarget({ repo }: Target): Promise<{ issues: Issue[]; pulls: Pull[] }> {
  const [owner, name] = repo.split('/');
  const { data } = await api<{ data: { repository: Raw } }>('POST', 'graphql', { query: QUERY, variables: { owner, name } });
  return {
    issues: data.repository.issues.nodes.map((issue) => ({
      id: issue.id, number: issue.number, title: issue.title, url: issue.url, created: issue.createdAt, updated: issue.updatedAt, closed: issue.closed, author: who(issue.author),
      labels: names(issue.labels), assignees: issue.assignees.nodes.map(({ login }) => login), trusted: ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(issue.authorAssociation),
    })),
    pulls: data.repository.pullRequests.nodes.map((pull) => ({
      number: pull.number, title: pull.title, url: pull.url, body: pull.body, created: pull.createdAt, updated: pull.updatedAt, closed: pull.state === 'CLOSED', merged: pull.mergedAt, author: who(pull.author),
      labels: names(pull.labels), checks: pull.commits.nodes[0]?.commit.statusCheckRollup?.state ?? null,
      reviews: pull.reviews.nodes.flatMap((review) => (review.submittedAt ? [{ author: who(review.author), state: review.state, at: review.submittedAt, url: review.url }] : [])),
    })),
  };
}

export const getTargets = () => api<Target[]>('GET', `repos/${FACTORY}/contents/targets.json`);
type RawRuns = { total_count: number; workflow_runs: Parameters<typeof parseRun>[0][] };
export const getRuns = async (): Promise<Run[]> => (await api<RawRuns>('GET', `repos/${FACTORY}/actions/runs?per_page=100`)).workflow_runs.flatMap((run) => parseRun(run) ?? []);

/** Bob's runs since a day. GitHub gives at most 1,000 per search, so ask per workflow. */
export async function getHistory(since: string): Promise<Run[]> {
  const lists = await Promise.all(Object.keys(NAMES).map(async (workflow) => {
    const all: RawRuns['workflow_runs'] = [];
    for (let page = 1; ; page++) {
      const { total_count, workflow_runs } = await api<RawRuns>('GET', `repos/${FACTORY}/actions/workflows/${workflow}.lock.yml/runs?per_page=100&page=${page}&created=%3E%3D${since}`);
      all.push(...workflow_runs);
      if (!workflow_runs.length || all.length >= Math.min(total_count, 1000)) return all;
    }
  }));
  return lists.flat().flatMap((run) => parseRun(run) ?? []);
}

/** What a run cost, from the note `shared/target.md` leaves on it. Runs of before that note have none. */
const costs = new Map<string, number | null>(); // a finished run's cost never changes
export async function getCost(run: Run): Promise<number | null> {
  const id = `${run.id} ${run.ended}`;
  if (!costs.has(id)) costs.set(id, await readCost(run));
  return costs.get(id)!;
}
/** Ten at a time: GitHub refuses too many calls at once. */
export async function getCosts(runs: Run[]) {
  const found = new Map<number, number | null>();
  for (let i = 0; i < runs.length; i += 10) await Promise.all(runs.slice(i, i + 10).map(async (run) => found.set(run.id, await getCost(run))));
  return found;
}
async function readCost(run: Run): Promise<number | null> {
  const { jobs } = await api<{ jobs: { id: number; name: string }[] }>('GET', `repos/${FACTORY}/actions/runs/${run.id}/jobs`);
  const agent = jobs.find((job) => job.name === 'agent');
  if (!agent) return null;
  const notes = await api<{ title: string | null; message: string }[]>('GET', `repos/${FACTORY}/check-runs/${agent.id}/annotations`);
  const cost = Number.parseFloat(notes.find((note) => note.title === 'Bobcoins')?.message ?? '');
  return Number.isNaN(cost) ? null : cost;
}

const ROUTER = `repos/${FACTORY}/actions/workflows/route.yml`;
export const isPaused = async () => (await api<{ state: string }>('GET', ROUTER)).state !== 'active';
export const setPaused = (paused: boolean) => api('PUT', `${ROUTER}/${paused ? 'disable' : 'enable'}`);
export const checkNow = () => api('POST', `${ROUTER}/dispatches`, { ref: 'main' });
export const cancelRun = (run: Run) => api('POST', `repos/${FACTORY}/actions/runs/${run.id}/cancel`);
export const rerun = (run: Run) => api('POST', `repos/${FACTORY}/actions/runs/${run.id}/rerun`);
export const fileIssue = (repo: string, title: string, body: string) => api<{ number: number }>('POST', `repos/${repo}/issues`, { title, body });

/** GitHub ignores an assignee it can't assign without an error, so check that it worked. */
export async function assign(repo: string, number: number) {
  const { assignees } = await api<{ assignees: { login: string }[] }>('POST', `repos/${repo}/issues/${number}/assignees`, { assignees: [ACCOUNT] });
  if (!assignees.some(({ login }) => login === ACCOUNT)) throw new GitHubError(422, 'GitHub did not assign it. Check that the token has Issues: write on that repository.');
}

/** What the setup check needs to know of a target. */
export async function getSetup({ repo }: Target): Promise<Setup> {
  const yes = (path: string) => api('GET', path).then(() => true, (error) => { if (error.status === 404) return false; throw error; });
  const [about, labels, assignable, own] = await Promise.all([
    api<{ private: boolean; has_issues: boolean }>('GET', `repos/${repo}`),
    api<{ name: string }[]>('GET', `repos/${repo}/labels?per_page=100`),
    yes(`repos/${repo}/assignees/${ACCOUNT}`),
    api<{ workflows: Setup['own'] }>('GET', `repos/${repo}/actions/workflows?per_page=100`),
  ]);
  return { isPrivate: about.private, hasIssues: about.has_issues, missing: LABELS.filter((name) => !labels.some((label) => label.name === name)), assignable, own: own.workflows.map(({ id, name, state }) => ({ id, name, state })) };
}

/** What the router said the last time it finished. An error is "owner/name: what is wrong". */
export async function getLastCheck(): Promise<LastCheck> {
  const [run] = (await api<RawRuns>('GET', `${ROUTER}/runs?per_page=1&status=completed`)).workflow_runs;
  if (!run) return null;
  const { jobs } = await api<{ jobs: { id: number }[] }>('GET', `repos/${FACTORY}/actions/runs/${run.id}/jobs`);
  const notes = await api<{ annotation_level: string; title: string | null; message: string }[]>('GET', `repos/${FACTORY}/check-runs/${jobs[0].id}/annotations`);
  return {
    at: run.updated_at, url: run.html_url, errors: notes.filter((note) => note.annotation_level === 'failure').map((note) => note.message),
    checked: notes.filter((note) => note.title === 'Checked').map((note) => note.message),
  };
}

/** The names of the factory's secrets, or null if this token may not see them. */
export const getSecrets = () =>
  api<{ secrets: { name: string }[] }>('GET', `repos/${FACTORY}/actions/secrets`).then(({ secrets }) => secrets.map(({ name }) => name), (error) => { if ([403, 404].includes(error.status)) return null; throw error; });

/** Copies the missing labels, with their colours and texts, from the factory's own. */
export async function addLabels(repo: string, missing: string[]) {
  const ours = await api<{ name: string; color: string; description: string | null }[]>('GET', `repos/${FACTORY}/labels?per_page=100`);
  for (const { name, color, description } of ours.filter((label) => missing.includes(label.name))) await api('POST', `repos/${repo}/labels`, { name, color, description: description ?? '' });
}
export const setWorkflow = (repo: string, id: number, on: boolean) => api('PUT', `repos/${repo}/actions/workflows/${id}/${on ? 'enable' : 'disable'}`);

export const getRepo = (repo: string) =>
  api<{ full_name: string; private: boolean; default_branch: string }>('GET', `repos/${repo}`).catch((error) => { throw error.status === 404 ? new GitHubError(404, `There is no public repository ${repo}.`) : error; });

/** Opens a pull request with the new list. */
export async function saveTargets(change: (targets: Target[]) => Target[], title: string) {
  const at = `repos/${FACTORY}`;
  const { object } = await api<{ object: { sha: string } }>('GET', `${at}/git/ref/heads/main`);
  const { sha } = (await api<{ name: string; sha: string }[]>('GET', `${at}/contents/?ref=${object.sha}`)).find((file) => file.name === 'targets.json')!;
  const now = await api<Target[]>('GET', `${at}/contents/targets.json?ref=${object.sha}`); // not the page's copy, which may be old
  const text = `${JSON.stringify(change(now), null, 2)}\n`;
  const branch = `targets-${Date.now()}`;
  await api('POST', `${at}/git/refs`, { ref: `refs/heads/${branch}`, sha: object.sha });
  await api('PUT', `${at}/contents/targets.json`, { message: title, branch, sha, content: btoa(String.fromCharCode(...new TextEncoder().encode(text))) });
  return api<{ html_url: string }>('POST', `${at}/pulls`, { title, head: branch, base: 'main', body: 'From the Targets page of the web client.' });
}
