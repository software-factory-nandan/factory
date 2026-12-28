// Changes to a workflow file, each made in its text: only the edited lines change, and comments stay.
// See specs/web-client.md → Changing a workflow.
import { isMap, isSeq, parseDocument, stringify, type Pair, type Scalar, type YAMLMap } from 'yaml';
import { readBody, readFile, subagent, type Body, type Subagent } from './file.ts';

type Value = string | number | string[];
const START = 4; // after the header's opening `---\n`
const header = (source: string) => source.slice(START, source.indexOf('\n---\n', START - 1) + 1);
const cut = (source: string, from: number, to: number, text: string) => source.slice(0, START + from) + text + source.slice(START + to);
const pairOf = (map: unknown, key: string) => (isMap(map) ? (map as YAMLMap<Scalar, any>).items.find((p) => p.key.value === key) : undefined) as Pair<Scalar, any> | undefined;
/** A value on one line. Inside braces, JSON's quotes keep commas and braces apart from the YAML around them. */
const inline = (value: Value, flow: boolean) => (typeof value === 'string' && !flow ? stringify(value.replace(/\s*\n\s*/g, ' '), { lineWidth: 0 }).trimEnd() : typeof value === 'object' ? `[${value.join(', ')}]` : JSON.stringify(value));
/** Where the line that ends a value ends. */
const lineEnd = (head: string, at: number) => (head[at - 1] === '\n' ? at - 1 : head.indexOf('\n', at) < 0 ? head.length : head.indexOf('\n', at));

/** Sets a key of the header, or of the map at `path` in it. A new key goes last. `raw` is YAML to use as it is. */
export function setKey(source: string, path: string[], value: Value | { raw: string }): string {
  const head = header(source);
  const doc = parseDocument(head);
  const key = path.at(-1)!;
  const parent: any = path.length > 1 ? doc.getIn(path.slice(0, -1), true) : doc.contents;
  const flow = !!parent?.flow;
  const text = typeof value === 'object' && 'raw' in value ? value.raw : inline(value, flow);
  const line = `${key}:${text.startsWith('\n') ? '' : ' '}${text}`;
  const old = pairOf(parent, key)?.value;
  // A block of text ends after its line break, which stays.
  if (old?.range) return cut(source, old.range[0], old.range[1] - (head[old.range[1] - 1] === '\n' ? 1 : 0), text);
  if (isMap(parent) && flow) {
    const end = parent.range![1] - 1;
    const kept = head.slice(0, end).trimEnd();
    return cut(source, kept.length, end, `${parent.items.length ? ',' : ''} ${line} `);
  }
  if (isMap(parent) && parent.items.length) {
    const [first, last] = [parent.items[0] as Pair<Scalar, any>, parent.items.at(-1) as Pair<Scalar, any>];
    const indent = first.key.range![0] - (head.lastIndexOf('\n', first.key.range![0] - 1) + 1);
    const at = lineEnd(head, (last.value ?? last.key).range[1]);
    return cut(source, at, at, `\n${' '.repeat(indent)}${line}`);
  }
  // The map is not there yet, or has nothing in it.
  const name = path.at(-2)!;
  const empty = pairOf(doc.contents, name);
  if (!empty) return setKey(source, [name], { raw: `\n  ${line}` });
  const at = lineEnd(head, empty.key.range![1]);
  return cut(source, at, at, `\n  ${line}`);
}

/** Takes a key and its lines out of the header. */
export function dropKey(source: string, path: string[]): string {
  const head = header(source);
  const doc = parseDocument(head);
  const pair = pairOf(path.length > 1 ? doc.getIn(path.slice(0, -1), true) : doc.contents, path.at(-1)!);
  if (!pair) return source;
  const from = head.lastIndexOf('\n', pair.key.range![0] - 1) + 1;
  return cut(source, from, lineEnd(head, (pair.value ?? pair.key).range[1]) + 1, '');
}

/** Adds an import, or takes one out. */
export function setImport(source: string, path: string, on: boolean): string {
  const head = header(source);
  const list: any = parseDocument(head).get('imports', true);
  if (!isSeq(list)) return on ? setKey(source, ['imports'], { raw: `\n  - ${path}` }) : source;
  const items = list.items as Scalar[];
  const at = items.findIndex((i) => i.value === path);
  if (on === at >= 0) return source;
  if (list.flow) return cut(source, list.range![0], list.range![1], inline(on ? [...items.map(String), path] : items.map(String).filter((i) => i !== path), true));
  if (on) {
    const last = items.at(-1)!;
    const dash = head.lastIndexOf('\n', last.range![0] - 1) + 1;
    const end = lineEnd(head, last.range![1]);
    return cut(source, end, end, `\n${head.slice(dash).match(/^\s*/)![0]}- ${path}`);
  }
  if (items.length === 1) return dropKey(source, ['imports']);
  return cut(source, head.lastIndexOf('\n', items[at].range![0] - 1) + 1, lineEnd(head, items[at].range![1]) + 1, '');
}

// ---------- the text under the header: Bob's instructions, then his subagents ----------
const bodyText = ({ prompt, blocks }: Body) =>
  `\n${[prompt.trim(), ...blocks.map((b) => `## agent: \`${b.name}\`\n${b.inner.trim()}\n## end agent: \`${b.name}\``)].join('\n\n')}\n`;

/** Changes the text under the header. */
export function editBody(source: string, change: (body: Body) => Body): string {
  const top = START + header(source).length + 4;
  return source.slice(0, top) + bodyText(change(readBody(source.slice(top))));
}
export const setPrompt = (source: string, prompt: string) => editBody(source, (b) => ({ ...b, prompt }));
export const addSubagent = (source: string, name: string) => editBody(source, (b) => ({ ...b, blocks: [...b.blocks, { name, inner: '---\ndescription: ""\n---' }] }));
export const dropSubagent = (source: string, index: number) => editBody(source, (b) => ({ ...b, blocks: b.blocks.filter((_, i) => i !== index) }));
/** Keeps what else the subagent's own header says. */
export const setSubagent = (source: string, index: number, { name, about, text }: Subagent) => editBody(source, (b) => ({
  ...b, blocks: b.blocks.map((old, i) => {
    if (i !== index) return old;
    const own = /^---\n[\s\S]*?\n---(?=\n|$)/.exec(old.inner)?.[0] ?? '---\ndescription: ""\n---';
    return { name, inner: `${setKey(`${own}\n`, ['description'], about)}${text.trim()}` };
  }),
}));

// ---------- what Bob may publish ----------
const TARGET = 'target-repo: "${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}"';
const NUMBER = 'target: "${{ github.event.inputs.number }}"';
/** What the editor offers, in gh-aw's words and ours. None approves or merges. `max` is gh-aw's limit when the file sets none. */
export const OUTPUTS: { key: string; label: string; max: number; yaml: string }[] = [
  { key: 'add-comment', label: 'Comment', max: 1, yaml: `${TARGET}, ${NUMBER}` },
  { key: 'add-labels', label: 'Add labels', max: 5, yaml: `${TARGET}, ${NUMBER}, max: 1` },
  { key: 'create-issue', label: 'Open issues', max: 1, yaml: `${TARGET}, max: 1` },
  { key: 'create-pull-request', label: 'Open a draft pull request', max: 1, yaml: `patch-format: am, ${TARGET}, draft: true, fallback-as-issue: false` },
  { key: 'push-to-pull-request-branch', label: 'Push to the pull request', max: 1, yaml: `patch-format: am, ${TARGET}, ${NUMBER}` },
  { key: 'update-pull-request', label: 'Update the pull request', max: 1, yaml: `${TARGET}, ${NUMBER}` },
  { key: 'create-pull-request-review-comment', label: 'Comment on lines', max: 10, yaml: `${TARGET}, ${NUMBER}, max: 5` },
  { key: 'submit-pull-request-review', label: 'Submit a review', max: 1, yaml: `${TARGET}, ${NUMBER}, allowed-events: [COMMENT]` },
  { key: 'reply-to-pull-request-review-comment', label: 'Reply to comments', max: 10, yaml: `${TARGET}, ${NUMBER}, max: 10` },
  { key: 'add-reviewer', label: 'Ask for a review', max: 3, yaml: `${TARGET}, ${NUMBER}, max: 1` },
];
export const MAX_OUTPUTS = 10;
export const addOutput = (source: string, key: string) => setKey(source, ['safe-outputs', key], { raw: `{ ${OUTPUTS.find((o) => o.key === key)!.yaml} }` });
/** The outputs a workflow can still get: those on an issue or pull request need its number. */
export const offered = (has: string[], numbered: boolean) => OUTPUTS.filter((o) => !has.includes(o.key) && (numbered || !o.yaml.includes(NUMBER)));

// ---------- new files ----------
export interface Server { name: string; url: string; tools: string[]; about: string }
export const serverPath = (name: string) => `shared/mcp/${name}.md`;
export const serverText = ({ name, url, tools, about }: Server) =>
  `---\nmcp-servers:\n  ${name}:\n    url: ${JSON.stringify(url)}\n    allowed: [${tools.join(', ')}]\nnetwork:\n  allowed: [${new URL(url).hostname}]\n---\n\n**${name}:** ${about.trim()}\n`;

/** A new workflow, like the others: on one issue or pull request, or on a whole repository. */
export function workflowText({ id, title, about, numbered }: { id: string; title: string; about: string; numbered: boolean }): string {
  const target = '${{ github.event.inputs.owner }}/${{ github.event.inputs.repo }}' + (numbered ? '-${{ github.event.inputs.number }}' : '');
  const text = `---
name: ""
description: ""
run-name: "${id} \${{ inputs.owner }}/\${{ inputs.repo }}${numbered ? ' #${{ inputs.number }}' : ''}"
on:
  workflow_dispatch:
    inputs:
      owner: { description: "Owner of the repository", required: true, type: string }
      repo: { description: "Name of the repository", required: true, type: string }
${numbered ? '      number: { description: "Issue or pull request", required: true, type: string }\n' : ''}permissions: { contents: read, issues: read, pull-requests: read, actions: read }
concurrency:
  group: ${id}-${target}
  queue: max
  job-discriminator: ${target}
engine: { id: bob }
imports:
  - shared/bob.md
  - shared/target.md
  - shared/memory.md
timeout-minutes: 30
---

# ${title.trim()}
${numbered ? '\nWork on #${{ github.event.inputs.number }}.\n' : ''}`;
  return addOutput(setKey(setKey(text, ['name'], `Bob: ${title.trim()}`), ['description'], about), numbered ? 'add-comment' : 'create-issue');
}

// ---------- what must be right before saving ----------
export const MAX_MINUTES = 360; // GitHub's limit for a job
export const NAME = /^[a-z][a-z\d]*(-[a-z\d]+)*$/;
export const NAME_RULE = 'Lowercase letters, digits and hyphens, starting with a letter.';

/** What is wrong with a workflow, by the step it is in. */
export function problems(source: string): { step: string; text: string }[] {
  const { front, body } = readFile(source);
  const { prompt, blocks } = readBody(body);
  const wrong: { step: string; text: string }[] = [];
  const need = (ok: unknown, step: string, text: string) => { if (!ok) wrong.push({ step, text }); };
  need(front.name === undefined || String(front.name ?? '').trim(), 'start', 'Give the workflow a name.');
  need(String(front.description ?? '').trim(), 'start', 'Say what the workflow does.');
  need(prompt.replace(/^# .*/, '').trim(), 'agent', "Write Bob's instructions.");
  const minutes = front['timeout-minutes'];
  need(Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES, 'agent', `Bob's time limit is a whole number from 1 to ${MAX_MINUTES}.`);
  blocks.map(subagent).forEach((s, i) => {
    need(s.about.trim() && s.text, `agent-${i}`, `Say what ${s.name} does, and how.`);
    need(blocks.findIndex((b) => b.name === s.name) === i, `agent-${i}`, `Two subagents are called ${s.name}.`);
    need(prompt.includes(s.name), `agent-${i}`, `Name ${s.name} in Bob's instructions, or he will not start it.`);
  });
  const outputs = Object.entries((front['safe-outputs'] ?? {}) as Record<string, any>).filter(([, o]) => o?.['target-repo']);
  need(outputs.length, 'publish', 'Let Bob publish at least one thing.');
  for (const [key, o] of outputs) need(o.max === undefined || (Number.isInteger(o.max) && o.max >= 1), 'publish', `How often is a whole number: ${key}.`);
  return wrong;
}
