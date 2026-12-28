// What the client knows of the factory: its names, and GitHub's answers as runs and decisions. See specs/web-client.md.

export const FACTORY = 'software-factory-nandan/factory';
export const ACCOUNT = 'software-factory-nandan';
export const APP = 'factory-nandan';
export const MEMORY = 'memory/bob';

export type Status = 'queued' | 'running' | 'done' | 'failed' | 'cancelled' | 'skipped' | 'pending';

export interface Run {
  /** GitHub's id, as text: tables and routes key on it. */
  id: string;
  /** The run's number within its workflow. */
  number: number;
  /** The workflow's file name without its ending, e.g. `builder`. */
  workflowId: string;
  workflowName: string;
  status: Status;
  createdAt: number;
  finishedAt?: number;
  /** The repository it works on and the issue or pull request, from the run's name. */
  target: string;
  issue?: number;
  title: string;
  url: string;
  sha: string;
}

/** The parts of GitHub's workflow run the client reads. */
export interface RawRun {
  id: number; run_number: number; path: string; display_title: string; html_url: string; head_sha: string;
  status: string | null; conclusion: string | null; created_at: string; updated_at: string;
}

const CONCLUSIONS: Record<string, Status> = { success: 'done', cancelled: 'cancelled', skipped: 'skipped', neutral: 'done' };
export function toStatus(status: string | null, conclusion: string | null): Status {
  if (status === 'completed') return CONCLUSIONS[conclusion ?? ''] ?? 'failed';
  return status === 'in_progress' ? 'running' : 'queued';
}

/** `builder.lock.yml` is workflow `builder`; anything else (CI, Pages) is not one of Bob's. */
export const workflowIdOf = (path: string) => /([^/]+)\.lock\.yml(?:@.*)?$/.exec(path)?.[1];

/**
 * A run of one of Bob's workflows, whose title says what it works on: `builder owner/repo #10`. GitHub gives that title as
 * the run's name too, so the workflow's own name comes from the list of workflows (`names`, by id).
 */
export function parseRun(raw: RawRun, names: Record<string, string>): Run | undefined {
  const workflowId = workflowIdOf(raw.path);
  const named = /^\S+ ([\w.-]+\/[\w.-]+)(?: #(\d+))?$/.exec(raw.display_title);
  if (!workflowId || !named) return undefined;
  const status = toStatus(raw.status, raw.conclusion);
  const [, target, issue] = named;
  return {
    id: String(raw.id), number: raw.run_number, workflowId, workflowName: names[workflowId] ?? workflowId, status, target, issue: issue ? Number(issue) : undefined,
    title: issue ? `${target} #${issue}` : target, url: raw.html_url, sha: raw.head_sha,
    createdAt: Date.parse(raw.created_at), finishedAt: raw.status === 'completed' ? Date.parse(raw.updated_at) : undefined,
  };
}

export const isLive = (run: Run) => run.status === 'queued' || run.status === 'running';

export interface Job { id: number; name: string; status: Status; startedAt?: number; finishedAt?: number; url: string; steps: { name: string; status: Status }[] }

/** A pull request of Bob's: what a person decides on. */
export interface Decision {
  id: string; number: number; repo: string; title: string; body: string; url: string; labels: string[]; draft: boolean;
  createdAt: number; closedAt?: number; state: 'open' | 'merged' | 'closed';
}

export interface RawIssue {
  number: number; title: string; body: string | null; html_url: string; repository_url: string; state: string; draft?: boolean;
  created_at: string; closed_at: string | null; labels: { name: string }[]; pull_request?: { merged_at: string | null };
}

export function parseDecision(raw: RawIssue): Decision {
  const repo = raw.repository_url.split('/').slice(-2).join('/');
  return {
    id: `${repo.replace('/', '~')}~${raw.number}`, number: raw.number, repo, title: raw.title, url: raw.html_url, labels: raw.labels.map((l) => l.name),
    body: (raw.body ?? '').replace(/<!--[\s\S]*?-->/g, '').trim(), draft: raw.draft ?? false, createdAt: Date.parse(raw.created_at),
    closedAt: raw.closed_at ? Date.parse(raw.closed_at) : undefined, state: raw.pull_request?.merged_at ? 'merged' : raw.state === 'open' ? 'open' : 'closed',
  };
}

/** The GitHub App people sign in with, and the function in webhook/ that finishes a sign-in. */
export const CLIENT_ID = 'Iv23lifM0ShCMyR36Hqu';
export const EXCHANGE = 'https://factory-webhook.devadula-nandan.workers.dev/sign-in';
