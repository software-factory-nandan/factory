// Everything the client asks of GitHub: a small fetch, and a hook for each thing a page shows. There is no
// database: GitHub holds the runs, the workflow files, the pull requests and the memory. See specs/web-client.md.
import { useSyncExternalStore } from 'react';
import { QueryClient, useMutation, useQuery } from '@tanstack/react-query';
import { APP, FACTORY, isLive, MEMORY, parseDecision, parseRun, toStatus, workflowIdOf, type Job, type RawIssue, type RawRun, type Run } from './factory.ts';
import { settingsText, type Settings } from './settings.ts';
import { importsOf, readWorkflow, type Workflow } from './workflow.ts';

// ---------- the token: shared by this browser's tabs, until the person signs out or GitHub ends it ----------
const KEY = 'factory-token';
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((on) => on());
const subscribe = (on: () => void) => { listeners.add(on); return () => { listeners.delete(on); }; };
const token = () => localStorage.getItem(KEY);
// Another tab signed in or out: this one follows, and forgets what the earlier account saw.
window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) { ended = ''; queryClient.clear(); changed(); } });
export const useSignedIn = () => !!useSyncExternalStore(subscribe, token);
let ended = '';
/** Why the person was signed out, if GitHub refused the token. */
export const whySignedOut = () => ended;
export function signOut(reason = '') { ended = reason; localStorage.removeItem(KEY); queryClient.clear(); changed(); }

export class GitHubError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

async function ask(path: string, { method = 'GET', body, as = token(), raw = false }: { method?: string; body?: object; as?: string | null; raw?: boolean } = {}) {
  const answer = await fetch(`https://api.github.com/${path}`, {
    method, body: body && JSON.stringify(body), cache: 'no-store',
    headers: { authorization: `Bearer ${as}`, accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json' },
  });
  if (answer.ok) return answer;
  const said = await answer.json().then((a: { message?: string }) => a.message, () => undefined) ?? answer.statusText;
  if (/rate limit/i.test(said)) throw new GitHubError(429, "GitHub's limit for your account is used up for now.");
  throw new GitHubError(answer.status, said);
}
export async function api<T>(path: string, options?: Parameters<typeof ask>[1]): Promise<T> {
  const as = token();
  try {
    const text = await (await ask(path, options)).text();
    return (text ? JSON.parse(text) : null) as T;
  } catch (e) {
    if (e instanceof GitHubError && e.status === 401 && as === token()) signOut('Your sign-in has ended. It lasts 8 hours.');
    throw e;
  }
}

/** Who is signed in, and what GitHub lets them do in the factory's repository. The roles are GitHub's; there are no others. */
export type Me = { login: string; role: string; canRun: boolean };
async function whoIs(as: string | null): Promise<Me> {
  const [user, { permissions: may = {} }] = await Promise.all([
    ask('user', { as }).then((a) => a.json() as Promise<{ login: string }>),
    ask(`repos/${FACTORY}`, { as }).then((a) => a.json() as Promise<{ permissions?: Record<string, boolean> }>),
  ]);
  const role = [['admin', 'Admin'], ['maintain', 'Maintain'], ['push', 'Write'], ['triage', 'Triage']].find(([key]) => may[key])?.[1] ?? 'Read';
  return { login: user.login, role, canRun: !!may.push };
}
export const useMe = () => useQuery({ queryKey: ['me'], staleTime: 60_000, queryFn: () => whoIs(token()) });

/** Keeps the token of anyone who can see the factory's repository; throws, saying why, if they cannot. */
export async function signIn(value: string) {
  const me = await whoIs(value).catch((e) => {
    if (e instanceof GitHubError && e.status === 401) throw new Error('GitHub did not accept the sign-in. Try again.');
    if (e instanceof GitHubError && e.status === 404) throw new Error(`This account cannot see ${FACTORY}.`);
    throw e;
  });
  ended = '';
  queryClient.setQueryData(['me'], me);
  localStorage.setItem(KEY, value);
  changed();
}

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 5000, retry: (n, e) => n < 2 && !(e instanceof GitHubError && e.status < 500) } },
});

export const SECONDS = 1000;

// ---------- workflows ----------
export interface WorkflowInfo { id: string; api: number; name: string; enabled: boolean }

const workflows = {
  queryKey: ['workflows'], staleTime: 30_000,
  queryFn: async (): Promise<WorkflowInfo[]> => {
    const { workflows: all } = await api<{ workflows: { id: number; name: string; path: string; state: string }[] }>(`repos/${FACTORY}/actions/workflows?per_page=100`);
    return all.flatMap((w) => { const id = workflowIdOf(w.path); return id ? [{ id, api: w.id, name: w.name, enabled: w.state === 'active' }] : []; });
  },
};
export const useWorkflows = () => useQuery(workflows);
const namesOf = (all: WorkflowInfo[]) => Object.fromEntries(all.map((w) => [w.id, w.name]));

/** A text file of the factory's repository. One at a commit never changes. */
export const file = (path: string, ref: string) => queryClient.fetchQuery({
  queryKey: ['file', ref, path], staleTime: ref === 'main' ? 60_000 : Infinity,
  queryFn: async () => (await ask(`repos/${FACTORY}/contents/${path}?ref=${encodeURIComponent(ref)}`, { raw: true })).text(),
});
export const DIR = '.github/workflows';
async function loadWorkflow(id: string, ref: string): Promise<Workflow> {
  const source = await file(`${DIR}/${id}.md`, ref);
  const files = await Promise.all(importsOf(source).map(async (path) => [path, await file(`${DIR}/${path}`, ref)] as const));
  return readWorkflow(id, source, Object.fromEntries(files));
}
/** A workflow as its file says, on `main` or as it was for a run. */
export const useWorkflow = (id: string | undefined, ref: string | undefined = 'main') =>
  useQuery({ queryKey: ['workflow', id, ref], enabled: !!id && !!ref, staleTime: ref === 'main' ? 60_000 : Infinity, queryFn: () => loadWorkflow(id!, ref) });
export const editUrl = (id: string) => `https://github.com/${FACTORY}/edit/main/${DIR}/${id}.md`;

export const setEnabled = (w: WorkflowInfo, on: boolean) => api(`repos/${FACTORY}/actions/workflows/${w.api}/${on ? 'enable' : 'disable'}`, { method: 'PUT' });
export const startWorkflow = (id: string, inputs: Record<string, string>) =>
  api(`repos/${FACTORY}/actions/workflows/${id}.lock.yml/dispatches`, { method: 'POST', body: { ref: 'main', inputs } });

// ---------- runs ----------
/** The latest runs of the workflows there are now, newest first; asked again every 10 seconds. */
export const useRuns = () => useQuery({
  queryKey: ['runs'], refetchInterval: 10 * SECONDS,
  queryFn: async (): Promise<Run[]> => {
    const [known, { workflow_runs: raw }] = await Promise.all([
      queryClient.fetchQuery(workflows), api<{ workflow_runs: RawRun[] }>(`repos/${FACTORY}/actions/runs?event=workflow_dispatch&per_page=100`),
    ]);
    const names = namesOf(known);
    return raw.flatMap((r) => parseRun(r, names) ?? []).filter((r) => r.workflowId in names);
  },
});

interface RawJob { id: number; name: string; status: string; conclusion: string | null; started_at: string | null; completed_at: string | null; html_url: string; steps?: { name: string; status: string; conclusion: string | null }[] }
/** One run and its jobs, followed closely until it ends. */
export const useRun = (id: string) => useQuery({
  queryKey: ['run', id], refetchInterval: (q) => (q.state.data && !isLive(q.state.data.run) ? false : 5 * SECONDS),
  queryFn: async (): Promise<{ run: Run; jobs: Job[] }> => {
    const [known, raw, { jobs }] = await Promise.all([
      queryClient.fetchQuery(workflows), api<RawRun>(`repos/${FACTORY}/actions/runs/${id}`), api<{ jobs: RawJob[] }>(`repos/${FACTORY}/actions/runs/${id}/jobs?per_page=100`),
    ]);
    const run = parseRun(raw, namesOf(known));
    if (!run) throw new GitHubError(404, "This is not a run of one of the factory's workflows.");
    const time = (t: string | null) => (t ? Date.parse(t) : undefined);
    return {
      run, jobs: jobs.map((j) => ({
        id: j.id, name: j.name, status: toStatus(j.status, j.conclusion), url: j.html_url, startedAt: time(j.started_at), finishedAt: time(j.completed_at),
        steps: (j.steps ?? []).map((s) => ({ name: s.name, status: s.status === 'queued' || s.status === 'pending' ? 'pending' : toStatus(s.status, s.conclusion) })),
      })),
    };
  },
});
export const cancelRun = (id: string) => api(`repos/${FACTORY}/actions/runs/${id}/cancel`, { method: 'POST' });
export const rerun = (id: string) => api(`repos/${FACTORY}/actions/runs/${id}/rerun`, { method: 'POST' });

// ---------- decisions: Bob's pull requests ----------
export const useDecisions = () => useQuery({
  queryKey: ['decisions'], refetchInterval: 30 * SECONDS,
  queryFn: async () => {
    const q = encodeURIComponent(`is:pr author:app/${APP}`);
    const { items } = await api<{ items: RawIssue[] }>(`search/issues?q=${q}&sort=created&order=desc&per_page=100`);
    return items.map(parseDecision);
  },
});

export interface PullState { sha: string; checks: Record<'passed' | 'failed' | 'running', number>; reviews: { by: string; state: string; at: number }[] }
/** What a person needs to know before deciding: the repository's own checks, and who said what. */
export const usePullState = (repo: string, number: number, open: boolean, every = 30) => useQuery({
  queryKey: ['pull', repo, number], refetchInterval: open ? every * SECONDS : false,
  queryFn: async (): Promise<PullState> => {
    const pull = await api<{ head: { sha: string } }>(`repos/${repo}/pulls/${number}`);
    const [{ check_runs: checks }, reviews] = await Promise.all([
      api<{ check_runs: { status: string; conclusion: string | null }[] }>(`repos/${repo}/commits/${pull.head.sha}/check-runs?per_page=100`),
      api<{ user: { login: string } | null; state: string; submitted_at: string | null }[]>(`repos/${repo}/pulls/${number}/reviews?per_page=100`),
    ]);
    const states = checks.map((c) => toStatus(c.status, c.conclusion));
    return {
      sha: pull.head.sha,
      checks: { passed: states.filter((s) => s === 'done').length, failed: states.filter((s) => s === 'failed' || s === 'cancelled').length, running: states.filter((s) => s === 'running' || s === 'queued').length },
      reviews: reviews.flatMap((r) => (r.submitted_at ? [{ by: r.user?.login ?? 'someone', state: r.state, at: Date.parse(r.submitted_at) }] : [])),
    };
  },
});

// ---------- memory ----------
export const useMemory = () => useQuery({
  queryKey: ['memory'], staleTime: 30_000,
  queryFn: async () => {
    const { tree } = await api<{ tree: { path: string; type: string }[] }>(`repos/${FACTORY}/git/trees/${encodeURIComponent(MEMORY)}?recursive=1`);
    const paths = tree.filter((f) => f.type === 'blob' && f.path.endsWith('.md')).map((f) => f.path);
    return Promise.all(paths.map(async (path) => ({
      path, text: await (await ask(`repos/${FACTORY}/contents/${path}?ref=${encodeURIComponent(MEMORY)}`, { raw: true })).text(),
    })));
  },
});
export const memoryEditUrl = (path: string) => `https://github.com/${FACTORY}/edit/${MEMORY}/${path}`;

export type SettingsFile = { settings: Settings; sha: string };
export const useSettings = () => useQuery({
  queryKey: ['settings'], staleTime: 30_000,
  queryFn: async (): Promise<SettingsFile> => {
    const { content, sha } = await api<{ content: string; sha: string }>(`repos/${FACTORY}/contents/settings.json?ref=main`);
    return { settings: JSON.parse(atob(content)) as Settings, sha };
  },
});
/** Commits the settings, unless someone else changed them since this person read them. */
export async function saveSettings(settings: Settings, sha: string) {
  try {
    const { content } = await api<{ content: { sha: string } }>(`repos/${FACTORY}/contents/settings.json`, {
      method: 'PUT', body: { message: 'chore: change the settings', content: btoa(settingsText(settings)), sha, branch: 'main' },
    });
    queryClient.setQueryData(['settings'], { settings, sha: content.sha });
  } catch (e) {
    throw e instanceof GitHubError && e.status === 409 ? new Error('Someone else changed the settings. Discard your changes to see theirs.') : e;
  }
}

/** Something a person does on GitHub from here; what the pages show is asked again after it. */
export const useAction = <A extends unknown[], R>(action: (...args: A) => Promise<R>) =>
  useMutation({ mutationFn: (args: A) => action(...args), onSettled: () => queryClient.invalidateQueries() });
