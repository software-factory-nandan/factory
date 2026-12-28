// A workflow file (gh-aw Markdown): its YAML header, Bob's instructions, and his subagents.
import { parse } from 'yaml';

export type Yaml = Record<string, any>;

/** The YAML header and the text under it. */
export function readFile(source: string): { front: Yaml; body: string } {
  const m = /^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/.exec(source.replaceAll('\r\n', '\n'));
  return m ? { front: (parse(m[1]) as Yaml) ?? {}, body: m[2].trim() } : { front: {}, body: source.trim() };
}

/** A subagent's part of the text: its own small header and its instructions. */
export interface Block { name: string; inner: string }
export interface Body { prompt: string; blocks: Block[] }
export interface Subagent { name: string; about: string; text: string }

/** gh-aw's inline subagents: each ends at its end marker, or without one at the next `##` heading. */
export function readBody(body: string): Body {
  const blocks: Block[] = [];
  let prompt = '';
  let rest = body;
  for (let m; (m = /^## agent: `([a-z][\w-]*)`[ \t]*\n/m.exec(rest));) {
    prompt += rest.slice(0, m.index);
    rest = rest.slice(m.index + m[0].length);
    const end = new RegExp(`^## end agent: \`${m[1]}\`[ \\t]*\\n?`, 'm').exec(rest);
    const at = end?.index ?? /^## /m.exec(rest)?.index ?? rest.length;
    blocks.push({ name: m[1], inner: rest.slice(0, at).trim() });
    rest = rest.slice(at + (end?.[0].length ?? 0)).replace(/^\n+/, '');
  }
  return { prompt: (prompt + rest).trim(), blocks };
}
export const subagent = ({ name, inner }: Block): Subagent => { const { front, body } = readFile(inner); return { name, about: String(front.description ?? ''), text: body }; };
