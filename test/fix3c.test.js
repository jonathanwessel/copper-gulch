// Evaluation 3 fix 3c: the two goods switches on a building card read as two switches that fight ("Sell spare timber
// Always" above "Save timber for towers On"), so one line under them says what they do together now (sellsNow in
// src/ui/format.js). The words themselves are pinned here, as in test/words.test.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sellsNow } from '../src/ui/format.js';
import { textIssues } from '../tools/audit.js';

test('the line under the goods switches says what they do together now', () => {
  assert.equal(sellsNow({ mode: 'always', have: 700, kept: 32, keepOn: true }), 'Keeps 32 for towers, sells the rest.');
  assert.equal(sellsNow({ mode: 'skip', have: 700, kept: 32, keepOn: true }), 'Keeps 32 for towers, the rest is spare.');
  assert.equal(sellsNow({ mode: 'always', have: 20, kept: 32, keepOn: true }), 'Keeps all of it for towers. None to sell yet.');
  assert.equal(sellsNow({ mode: 'always', have: 700, kept: 32, keepOn: false }), 'Keeps none for towers.');
  assert.equal(sellsNow({ mode: 'off', have: 700, kept: 32, keepOn: true }), '', 'nothing sells, so nothing to square');
  assert.equal(sellsNow({ mode: 'always', have: 5e6, kept: 12345, keepOn: true }), 'Keeps 12.3K for towers, sells the rest.');
});

test('the line never moves with the stock, only with what is kept', () => {
  const a = sellsNow({ mode: 'always', have: 100, kept: 32 }), b = sellsNow({ mode: 'always', have: 9e9, kept: 32 });
  assert.equal(a, b);
});

test('the lines pass the words audit', () => {
  for (const s of [sellsNow({ mode: 'always', have: 9, kept: 3 }), sellsNow({ mode: 'boom', have: 9, kept: 3 }), sellsNow({ mode: 'always', have: 1, kept: 3 }), sellsNow({ mode: 'always', have: 9, kept: 3, keepOn: false })]) assert.deepEqual(textIssues(s), [], s);
});
