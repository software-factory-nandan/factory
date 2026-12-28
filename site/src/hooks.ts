import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';
import { getRuns, getTarget, getTargets, isPaused } from './github';
import { itemsOf, updatedOf } from './model';

export const useHash = () =>
  useSyncExternalStore((changed) => { addEventListener('hashchange', changed); return () => removeEventListener('hashchange', changed); }, () => location.hash.replace(/^#\/?/, ''));

/** Everything the pages show, refreshed every 30 seconds while the page is visible. One target's error doesn't hide the others. */
export function useFactory() {
  const every = { refetchInterval: 30_000 };
  const targets = useQuery({ queryKey: ['targets'], queryFn: getTargets, ...every });
  const runs = useQuery({ queryKey: ['runs'], queryFn: getRuns, ...every });
  const paused = useQuery({ queryKey: ['paused'], queryFn: isPaused, ...every });
  const repos = useQueries({ queries: (targets.data ?? []).map((target) => ({ queryKey: ['target', target.repo], queryFn: () => getTarget(target), ...every })) });
  const items = (targets.data ?? []).flatMap((target, i) => { const data = repos[i].data; return data && runs.data ? itemsOf(target, data.issues, data.pulls, runs.data) : []; });
  return {
    targets: targets.data ?? [], runs: runs.data ?? [], paused: paused.data,
    items: items.sort((a, b) => updatedOf(b).localeCompare(updatedOf(a))),
    loading: targets.isPending || runs.isPending || repos.some((repo) => repo.isPending),
    error: [targets, runs, paused, ...repos].find((query) => query.error)?.error ?? null,
  };
}

/** Does something on GitHub, then reads everything again. */
export function useAction<T>(action: (value: T) => Promise<unknown>, onSuccess?: () => void) {
  const client = useQueryClient();
  return useMutation({ mutationFn: action, onSuccess: () => { onSuccess?.(); return client.invalidateQueries(); } });
}
