import assert from 'node:assert/strict';
import { test } from 'node:test';
import { logText, reviewText } from './evidence.js';

const comment = (id, login, review, extra = {}) => ({
  id, user: { login }, pull_request_review_id: review, path: 'a.js', line: 3, diff_hunk: '@@ -1 +1 @@', body: `says ${id}`, ...extra,
});

test('passes on the accepted review only, with the factory comment it answers', () => {
  const comments = [
    comment(1, 'factory[bot]', 50), comment(2, 'stranger', 51),
    comment(3, 'ann', 7), comment(4, 'ann', 7, { in_reply_to_id: 1 }), comment(5, 'ann', 7, { in_reply_to_id: 2, line: null, original_line: 9 }),
  ];
  const text = reviewText({ id: 7, user: { login: 'ann' }, body: 'Please\nfix' }, comments, 'factory[bot]');
  assert.match(text, /# Review 7 by ann\n\n> Please\n> fix/);
  assert.match(text, /a\.js:3 \(reply to comment 3\)/);
  assert.match(text, /a\.js:3 \(reply to comment 1\)[^]*> says 1\n\n> says 4/);
  assert.match(text, /a\.js:9 \(reply to comment 2\)/);
  assert.doesNotMatch(text, /says 2/);
});

test('keeps the end of a log, without colours and times', () => {
  const log = Array.from({ length: 400 }, (_, i) => `2026-12-27T20:14:49.2958775Z \x1b[31mline ${i + 1}\x1b[0m`).join('\n');
  const text = logText('test', log);
  assert.match(text, /# Failed job: test\n\n\(the last 300 of 400 lines\)\n\n> line 101\n/);
  assert.ok(text.endsWith('> line 400'));
});
