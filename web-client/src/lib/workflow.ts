// A workflow file (gh-aw Markdown) as the steps the canvas draws. The file is the only source: nothing is stored about it.
// See specs/web-client.md → Workflows.
import { parse } from 'yaml';
import type { Job, Status } from './factory.ts';

export type Category = 'trigger' | 'context' | 'agent' | 'logic' | 'action';
export interface Step {
  id: string; title: string; type: string; category: Category; x: number; y: number;
  /** What the side panel shows: text (a prompt), and label and value rows. */
  text?: string; details?: [string, string][];
  /** What it may do, listed on its card. */
  lines?: string[];
}
export interface Input { name: string; description: string; required: boolean }
export interface Workflow { id: string; description: string; inputs: Input[]; steps: Step[]; edges: [from: string, to: string][] }

type Yaml = Record<string, any>;
interface File { front: Yaml; body: string }

/** The YAML header and the text under it. */
export function readFile(source: string): File {
  const m = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(source.replaceAll('\r\n', '\n'));
  return m ? { front: (parse(m[1]) as Yaml) ?? {}, body: m[2].trim() } : { front: {}, body: source.trim() };
}

export const importsOf = (source: string): string[] => ((readFile(source).front.imports ?? []) as (string | { uses?: string })[]).flatMap((i) => (typeof i === 'string' ? i : i.uses ?? []));

/** gh-aw's inline subagents: a heading naming one, its own small header, and its instructions. */
const SUBAGENT = /^## agent: `([^`]+)`\n(?:---\n([\s\S]*?)\n---\n)?([\s\S]*?)(?=^## (?:end )?agent: |$(?![\s\S]))/gm;
const END = /^## end agent: `[^`]+`\n?/gm;

const WORDS: Record<string, string> = {
  'create-pull-request': 'Open a draft pull request', 'push-to-pull-request-branch': 'Push to the pull request', 'update-pull-request': 'Update the pull request',
  'add-comment': 'Comment', 'add-labels': 'Add labels', 'add-reviewer': 'Ask for a review', 'create-issue': 'Open issues',
  'create-pull-request-review-comment': 'Comment on lines', 'submit-pull-request-review': 'Submit a review', 'reply-to-pull-request-review-comment': 'Reply to comments',
};
const COLUMN = 320;
const ROW = 104;

/** `files` holds the workflow's imports by their path. */
export function readWorkflow(id: string, source: string, files: Record<string, string>): Workflow {
  const main = readFile(source);
  const all = [main, ...Object.values(files).map(readFile)];
  const inputs = Object.entries((main.front.on?.workflow_dispatch?.inputs ?? {}) as Record<string, Yaml>)
    .map(([name, i]) => ({ name, description: String(i?.description ?? name), required: !!i?.required }));

  const servers = all.flatMap((f) => Object.entries((f.front['mcp-servers'] ?? {}) as Record<string, Yaml>));
  const remembers = all.some((f) => f.front.tools?.['repo-memory']);
  const checks = all.flatMap((f) => (f.front['safe-outputs']?.steps ?? []) as Yaml[]);
  // What it may publish: the safe outputs that name a target repository. The other keys there are settings.
  const outputs = Object.entries((main.front['safe-outputs'] ?? {}) as Record<string, Yaml>).filter(([, o]) => o?.['target-repo']);
  const subagents = [...main.body.matchAll(SUBAGENT)].map(([, name, head, text]) => ({ name, about: head ? String(parse(head)?.description ?? '') : '', text: text.trim() }));
  const prompt = main.body.replace(SUBAGENT, '').replace(END, '').trim();

  type Card = Omit<Step, 'x' | 'y'>;
  const columns: Card[][] = [
    [
      { id: 'start', title: 'Start', type: 'Webhook or by hand', category: 'trigger', text: String(main.front.description ?? ''), details: inputs.map((i) => [i.name, i.description]) },
      ...(remembers ? [{ id: 'memory', title: 'Memory', type: 'What people taught Bob', category: 'context' as const, text: 'Bob reads his notes about every repository, and about this one, before he starts.' }] : []),
      ...servers.map(([name, s]): Card => ({
        id: `mcp-${name}`, title: name, type: 'MCP server', category: 'context',
        details: [['Address', String(s?.url ?? s?.container ?? s?.command ?? '—')], ['Tools', s?.allowed ? [s.allowed].flat().join(', ') : 'All']],
      })),
    ],
    [{ id: 'agent', title: 'Bob', type: 'Agent', category: 'agent', text: prompt, details: [['Time limit', main.front['timeout-minutes'] ? `${main.front['timeout-minutes']} minutes` : '—']] }],
    subagents.map((s): Card => ({ id: `agent-${s.name}`, title: s.name, type: s.about || 'Subagent', category: 'agent', text: s.text })),
    checks.map((c, i): Card => ({ id: `check-${i}`, title: String(c.name ?? 'Check'), type: 'Check before publishing', category: 'logic', text: String(c.run ?? c.uses ?? '') })),
    [{ id: 'publish', title: 'Publish', type: 'As the GitHub App', category: 'action', lines: outputs.map(([key]) => WORDS[key] ?? key), text: 'Bob only asks for these. GitHub Agentic Workflows does them, on this one repository.' }],
    remembers ? [{ id: 'learn', title: 'Save memory', type: 'For the next run', category: 'action', text: 'New notes go to the memory branch.' }] : [],
  ].filter((column) => column.length > 0) as Card[][];

  const height = (c: Card) => ROW + (c.lines && c.lines.length > 0 ? 8 + c.lines.length * 24 : 0);
  const steps = columns.flatMap((column, i) => {
    // Each column is centred on the same line, by its cards' name rows, so a chain of single steps is a straight line.
    let y = -((column.length - 1) * ROW) / 2;
    return column.map((c) => { const step: Step = { ...c, x: i * COLUMN, y }; y += height(c); return step; });
  });
  const edges = columns.slice(1).flatMap((column, i) => columns[i].flatMap((from) => column.map((to): [string, string] => [from.id, to.id])));
  return { id, description: String(main.front.description ?? ''), inputs, steps, edges };
}

/**
 * The state of each step in a run, from gh-aw's jobs. Which subagents or servers Bob used is not in them, so those
 * steps have none.
 */
export function stepStates(wf: Workflow, jobs: Job[]): Record<string, Status> {
  const job = (name: string) => jobs.find((j) => j.name === name);
  const publish = job('safe_outputs');
  const states: Record<string, Status | undefined> = { start: job('activation')?.status, agent: job('agent')?.status, learn: job('push_repo_memory')?.status };
  for (const s of wf.steps) if (s.id.startsWith('check-')) states[s.id] = publish?.steps.find((p) => p.name === s.title)?.status ?? (publish ? 'pending' : undefined);
  states.publish = publish?.steps.find((p) => p.name === 'Process Safe Outputs')?.status ?? publish?.status;
  return Object.fromEntries(wf.steps.flatMap((s) => (s.id in states ? [[s.id, states[s.id] ?? 'pending']] : [])));
}
