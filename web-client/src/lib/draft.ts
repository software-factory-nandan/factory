// A workflow's unsaved edits, kept in this tab until they are saved or discarded. See specs/web-client.md → Changing a workflow.
import { useState } from 'react';

/** The changed files by their path under the workflows' folder, and the hash each had when it was first changed. */
export interface Draft { texts: Record<string, string>; from: Record<string, string | undefined> }
export const workflowBranch = (id: string) => `workflow/${id}`;

const key = (id: string) => `factory-draft-${id}`;
function kept(id: string): Draft | undefined {
  try { return JSON.parse(sessionStorage.getItem(key(id)) ?? 'null') ?? undefined; } catch { return undefined; }
}
export function keep(id: string, draft: Draft | undefined) {
  try { if (draft) sessionStorage.setItem(key(id), JSON.stringify(draft)); else sessionStorage.removeItem(key(id)); } catch { /* then a reload loses it */ }
}
export function useDraft(id: string) {
  const [draft, set] = useState(() => kept(id));
  return [draft, (next: Draft | undefined) => { set(next); keep(id, next); }] as const;
}
