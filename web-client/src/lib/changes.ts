// Changing a workflow: each has one branch and one pull request until it is put live or dropped.
// See specs/web-client.md → Changing a workflow.
import { useQuery } from '@tanstack/react-query';
import { workflowBranch, type Draft } from './draft.ts';
import { FACTORY } from './factory.ts';
import { readFile } from './file.ts';
import { api, DIR, file, GitHubError, queryClient, SECONDS } from './github.ts';

export interface Change { id: string; number: number; url: string }
/** The changes that wait to be put live. */
export const useChanges = () => useQuery({
  queryKey: ['changes'], refetchInterval: 30 * SECONDS,
  queryFn: async (): Promise<Change[]> => {
    const pulls = await api<{ number: number; html_url: string; head: { ref: string; repo: { full_name: string } | null } }[]>(`repos/${FACTORY}/pulls?state=open&base=main&per_page=100`);
    const ours = pulls.filter(({ head }) => head.ref.startsWith(workflowBranch('')) && head.repo?.full_name === FACTORY);
    return ours.map(({ number, html_url: url, head }) => ({ id: head.ref.slice(workflowBranch('').length), number, url }));
  },
});

/** The repository's files at a branch's latest commit: each path with its content's hash. */
async function treeOf(branch: string) {
  const { object: { sha: commit } } = await api<{ object: { sha: string } }>(`repos/${FACTORY}/git/ref/heads/${branch}`);
  const { tree } = await api<{ tree: { path: string; type: string; sha: string }[] }>(`repos/${FACTORY}/git/trees/${commit}?recursive=1`);
  return { commit, hashes: Object.fromEntries(tree.filter((f) => f.type === 'blob').map((f) => [f.path, f.sha])) as Record<string, string | undefined> };
}

/** What the editor starts from: a workflow and all shared files, by their path under the workflows' folder. */
export interface Sources { texts: Record<string, string>; hashes: Record<string, string | undefined> }
const sources = (id: string, waiting: boolean | undefined) => ({
  queryKey: ['sources', id, waiting],
  queryFn: async (): Promise<Sources> => {
    const { commit, hashes } = await treeOf(waiting ? workflowBranch(id) : 'main');
    const paths = Object.keys(hashes).filter((p) => p === `${DIR}/${id}.md` || (p.startsWith(`${DIR}/shared/`) && p.endsWith('.md')));
    const short = (p: string) => p.slice(DIR.length + 1);
    const texts = Object.fromEntries(await Promise.all(paths.map(async (p) => [short(p), await file(p, commit)] as const)));
    Object.values(texts).forEach(readFile); // a file that is not YAML shows as an error, not as a broken page
    return {
      texts,
      hashes: Object.fromEntries(paths.map((p) => [short(p), hashes[p]])),
    };
  },
});

/** From the workflow's own branch if a change waits there, else from `main`. */
export const useSources = (id: string, waiting: boolean | undefined) => useQuery({ ...sources(id, waiting), enabled: waiting !== undefined, staleTime: 30 * SECONDS });

/** Commits the changed files to the workflow's branch, and opens its pull request if there is none. Then the editor has what was saved. */
export async function saveWorkflow(id: string, title: string, draft: Draft, change: Change | undefined) {
  const branch = workflowBranch(id);
  const { commit, hashes } = await treeOf(change ? branch : 'main');
  const paths = Object.keys(draft.texts);
  if (paths.some((p) => hashes[`${DIR}/${p}`] !== draft.from[p])) throw new Error('Someone else changed this workflow meanwhile. Discard your edits to see theirs.');
  const tree = await api<{ sha: string }>(`repos/${FACTORY}/git/trees`, {
    method: 'POST', body: { base_tree: commit, tree: paths.map((p) => ({ path: `${DIR}/${p}`, mode: '100644', type: 'blob', content: draft.texts[p] })) },
  });
  const { sha } = await api<{ sha: string }>(`repos/${FACTORY}/git/commits`, { method: 'POST', body: { message: title, tree: tree.sha, parents: [commit] } });
  const move = (force: boolean) => api(`repos/${FACTORY}/git/refs/heads/${branch}`, { method: 'PATCH', body: { sha, force } });
  if (change) {
    await move(false);
    await queryClient.fetchQuery(sources(id, true));
    return;
  }
  await api(`repos/${FACTORY}/git/refs`, { method: 'POST', body: { ref: `refs/heads/${branch}`, sha } }).catch((e) => {
    // The branch is left from a pull request that was closed on GitHub, which keeps its commits.
    if (e instanceof GitHubError && e.status === 422) return move(true);
    throw e;
  });
  const pull = await api<{ number: number; html_url: string }>(`repos/${FACTORY}/pulls`, {
    method: 'POST', body: { title, head: branch, base: 'main', body: 'Made in the web client. CI adds the compiled file.' },
  });
  await queryClient.fetchQuery(sources(id, true));
  queryClient.setQueryData<Change[]>(['changes'], (all = []) => [...all, { id, number: pull.number, url: pull.html_url }]);
}

const endBranch = (id: string) => api(`repos/${FACTORY}/git/refs/heads/${workflowBranch(id)}`, { method: 'DELETE' });
/** Merges a change exactly as its checks saw it. */
export async function putLive({ id, number }: Change, sha: string) {
  await api(`repos/${FACTORY}/pulls/${number}/merge`, { method: 'PUT', body: { merge_method: 'squash', sha } });
  await endBranch(id);
}
export async function dropChange({ id, number }: Change) {
  await api(`repos/${FACTORY}/pulls/${number}`, { method: 'PATCH', body: { state: 'closed' } });
  await endBranch(id);
}
