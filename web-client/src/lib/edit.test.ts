// Edits the factory's own workflow files, so the editor keeps up with them.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  addOutput, addSubagent, dropKey, dropSubagent, editBody, offered, OUTPUTS, problems, serverText, setImport, setKey, setPrompt, setSubagent, workflowText,
} from './edit.ts';
import { readBody, readFile, subagent } from './file.ts';
import { readWorkflow } from './workflow.ts';

const dir = new URL('../../../.github/workflows/', import.meta.url);
const ids = readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
const read = (id: string) => readFileSync(new URL(`${id}.md`, dir), 'utf8');
/** The lines that differ: taken out, and put in. */
const diff = (a: string, b: string) => { const [x, y] = [a.split('\n'), b.split('\n')]; return [x.filter((l) => !y.includes(l)), y.filter((l) => !x.includes(l))]; };

test('writing back what was read leaves every file the same to the letter, and none has a problem', () => {
  for (const id of ids) {
    const s = read(id);
    assert.equal(editBody(s, (b) => b), s, id);
    const { front, body } = readFile(s);
    assert.equal(setPrompt(s, readBody(body).prompt), s, id);
    assert.equal(setKey(s, ['timeout-minutes'], front['timeout-minutes']), s, id);
    readBody(body).blocks.forEach((b, i) => assert.equal(setSubagent(s, i, subagent(b)), s, `${id}: ${b.name}`));
    assert.deepEqual(problems(s), [], id);
  }
});

test('an edit changes only its own lines', () => {
  const s = read('reviewer');
  assert.deepEqual(diff(s, setKey(s, ['timeout-minutes'], 20)), [['timeout-minutes: 30'], ['timeout-minutes: 20']]);
  assert.deepEqual(diff(s, setKey(s, ['description'], 'Bugs: finds "them" # all')).map((l) => l.length), [1, 1]);
  assert.equal(readFile(setKey(s, ['description'], 'Bugs: finds "them" # all')).front.description, 'Bugs: finds "them" # all');
  const [, more] = diff(s, setKey(s, ['safe-outputs', 'submit-pull-request-review', 'max'], 2));
  assert.equal(more.length, 1);
  assert.match(more[0], /allowed-events: \[COMMENT\], max: 2 \}$/);
  assert.match(setKey(s, ['safe-outputs', 'create-pull-request-review-comment', 'max'], 3), /review-comment: .*max: 3 \}\n/);
});

test('outputs and imports are added and taken out as lines, and back again', () => {
  for (const id of ids) {
    const s = read(id);
    const has = Object.keys(readFile(s).front['safe-outputs']);
    for (const o of offered(has, true)) {
      const more = addOutput(s, o.key);
      assert.ok(readFile(more).front['safe-outputs'][o.key]['target-repo'], `${id}: ${o.key}`);
      assert.equal(dropKey(more, ['safe-outputs', o.key]), s);
    }
    const none = has.reduce((t, key) => dropKey(t, ['safe-outputs', key]), s);
    assert.deepEqual(problems(none).map((p) => p.step), ['publish']);
    assert.deepEqual(Object.keys(readFile(addOutput(none, 'add-comment')).front['safe-outputs']), ['add-comment']);
    const more = setImport(s, 'shared/mcp/new.md', true);
    assert.deepEqual(readFile(more).front.imports, [...readFile(s).front.imports, 'shared/mcp/new.md']);
    assert.equal(setImport(more, 'shared/mcp/new.md', false), s);
    assert.equal(setImport(s, 'shared/bob.md', true), s);
  }
  assert.deepEqual(offered([], false).map((o) => o.key), ['create-issue', 'create-pull-request']);
  assert.ok(OUTPUTS.every((o) => !/merge|approve/i.test(o.key)));
});

test('other ways to write the same YAML are edited too', () => {
  const s = '---\ndescription: >\n  Two\n  lines\nimports: [a.md, b.md] # both\nsafe-outputs:\n  add-comment:\n    max: 1 # one\n    target-repo: x\n---\nText\n';
  assert.equal(readFile(setKey(s, ['description'], 'One')).front.description, 'One');
  assert.match(setImport(s, 'c.md', true), /imports: \[a\.md, b\.md, c\.md\] # both\n/);
  assert.match(setKey(s, ['safe-outputs', 'add-comment', 'max'], 4), /    max: 4 # one\n    target-repo: x\n/);
  assert.match(addOutput(s, 'create-issue'), /    target-repo: x\n  create-issue: \{ .* \}\n---/);
  assert.equal(readFile(dropKey(s, ['safe-outputs', 'add-comment'])).front['safe-outputs'], null);
});

test('subagents are added, changed and taken out, keeping what the editor does not show', () => {
  const s = read('reviewer');
  const more = addSubagent(s, 'tester');
  assert.equal(readBody(readFile(more).body).blocks.length, 4);
  assert.deepEqual(problems(more).map((p) => p.step), ['agent-3', 'agent-3']);
  const full = setSubagent(more, 3, { name: 'test-runner', about: 'Runs: tests', text: 'Run them.\n\n## How\nFast.' });
  assert.deepEqual(subagent(readBody(readFile(full).body).blocks[3]), { name: 'test-runner', about: 'Runs: tests', text: 'Run them.\n\n## How\nFast.' });
  assert.equal(dropSubagent(full, 3), s);
  const own = '---\na: 1\n---\n\nGo, helper.\n\n## agent: `helper`\n---\nmodel: small\ndescription: Old\n---\nHi\n\n## Then\nEnd\n';
  assert.deepEqual(readBody(readFile(own).body).prompt, 'Go, helper.\n\n## Then\nEnd');
  assert.match(setSubagent(own, 0, { name: 'helper', about: 'New', text: 'Hi' }), /model: small\ndescription: New\n---\nHi\n## end agent: `helper`/);
});

test('a new workflow and a new MCP server are files the client reads', () => {
  for (const numbered of [true, false]) {
    const s = workflowText({ id: 'doc-writer', title: 'Write docs', about: 'Writes: docs', numbered });
    assert.equal(readFile(s).front.description, 'Writes: docs');
    assert.equal(readFile(s).front.name, 'Bob: Write docs');
    assert.deepEqual(problems(s), numbered ? [] : [{ step: 'agent', text: "Write Bob's instructions." }]);
    const file = serverText({ name: 'my-docs', url: 'https://mcp.example.com/mcp', tools: ['search', 'read'], about: 'Has the docs.' });
    const wf = readWorkflow('doc-writer', setImport(s, 'shared/mcp/my-docs.md', true), { 'shared/mcp/my-docs.md': file });
    assert.deepEqual(wf.steps.find((x) => x.id === 'mcp-my-docs')!.details, [['Address', 'https://mcp.example.com/mcp'], ['Tools', 'search, read']]);
    assert.equal(wf.inputs.length, numbered ? 3 : 2);
  }
});
