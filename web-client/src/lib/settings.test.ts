import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { logins, problems, settingsText } from './settings.ts';

const fine = { maxBobcoins: undefined, owners: undefined };

test('the settings in the repository are valid, and saving them unchanged changes nothing', () => {
  const text = readFileSync(new URL('../../../settings.json', import.meta.url), 'utf8');
  assert.deepEqual(problems(JSON.parse(text)), fine);
  assert.equal(settingsText(JSON.parse(text)), text);
});

test('refuses what a run or the webhook could not use', () => {
  const owners = ['ann'];
  for (const maxBobcoins of [0, 51, 2.5, NaN]) assert.ok(problems({ maxBobcoins, owners }).maxBobcoins);
  for (const bad of [[], ['ann bob'], ['-ann'], ['a--b'], ['a'.repeat(40)]]) assert.ok(problems({ maxBobcoins: 5, owners: bad }).owners);
});

test('reads accounts as people type them', () => {
  assert.deepEqual(logins(' @ann, bob  Ann\ncarbon-team,'), ['Ann', 'bob', 'carbon-team']);
});
