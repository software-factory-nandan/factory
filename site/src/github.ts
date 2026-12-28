// Everything the client asks of GitHub.
import { ACCOUNT, FACTORY, parseRun, type Issue, type Pull, type Run, type Target } from './model';

const KEY = 'factory-token'; // this browser tab only
export const token = { get: () => sessionStorage.getItem(KEY), set: (value: string) => sessionStorage.setItem(KEY, value), clear: () => sessionStorage.removeItem(KEY) };

export class GitHubError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

async function api<T>(method: string, path: string, body?: object, auth = token.get()): Promise<T> {
  const response = await fetch(`https://api.github.com/${path}`, {
    method, body: body && JSON.stringify(body), cache: 'no-store',
    headers: { authorization: `Bearer ${auth}`, accept: path.includes('/contents/') ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' },
  });
  const text = await response.text();
  const result = text ? JSON.parse(text) : null;
  if (response.ok && !result?.errors) return result;
  const said = result?.message ?? result?.errors?.[0]?.message ?? response.statusText;
  if (response.status === 401) throw new GitHubError(401, 'GitHub does not accept this token. It may be wrong, expired or revoked.');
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
export const getRuns = async (): Promise<Run[]> =>
  (await api<{ workflow_runs: Parameters<typeof parseRun>[0][] }>('GET', `repos/${FACTORY}/actions/runs?per_page=100`)).workflow_runs.flatMap((run) => parseRun(run) ?? []);

/** What a run cost, from the note `shared/target.md` leaves on it. Runs of before that note have none. */
export async function getCost(run: Run): Promise<number | null> {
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
