// Words theme 7 (fresh-eyes read of 2026.12.08-6): the charter's pay sits inside the button's own line and its sources on
// one line under it (rows of "Best wave 38 / 3 deeds" over "You have No deeds yet" read as deeds held), the gray button
// says why on its own row, the Convention's row never says "Call now" (the wave bar's button), and both worked examples
// name what they count.
import test from 'node:test';
import assert from 'node:assert/strict';
import { payWords, deedFromWords, signWhen } from '../src/ui/sheets.js';
import { deedParts, nextDeed, waveDeedsAt } from '../src/core/charter.js';
import { DEEDS } from '../src/data/perks.js';
import { newGame } from '../src/core/setup.js';
import { textIssues } from '../tools/audit.js';

test('what signing and calling pay sits in one line with its count', () => {
  assert.equal(payWords('Signing', 3, 'deed'), 'Signing gives you 3 deeds');
  assert.equal(payWords('Signing', 1, 'deed'), 'Signing gives you 1 deed');
  assert.equal(payWords('Calling', 4, 'Legacy'), 'Calling gives you 4 Legacy');
  assert.doesNotMatch(payWords('Calling', 4, 'Legacy'), /Call now/);
});

test('where the deeds come from is one line, never a row with a bare count', () => {
  const g = newGame('w7', 'gulch'), t = Object.values(g.towns)[0];
  t.bestWave = 38; t.lifetime = 0; t.fromOutposts = 0;
  assert.equal(deedFromWords(t, deedParts(t)), 'For best wave 38.');
  t.lifetime = 1e5;
  const p = deedParts(t);
  assert.equal(p.coins, 1);
  assert.equal(deedFromWords(t, p), p.wave + ' for best wave 38 and 1 for 100K coins earned here.');
  t.bestWave = 1; t.lifetime = 0;
  assert.equal(deedFromWords(t, deedParts(t)), '');
  // the gray button's reason names the charter's own next marks
  const n = nextDeed(t);
  assert.equal(signWhen(n, 12345), 'You can sign at wave ' + n.wave + ' or at 85K coins earned here (12.3K so far).');
  for (const s of [payWords('Signing', 3, 'deed'), 'For best wave 38.', signWhen(n, 12345)]) assert.deepEqual(textIssues(s), [], s);
});

test('a best wave pays what the charter counts', () => {
  const g = newGame('w7b', 'gulch'), t = Object.values(g.towns)[0];
  for (const w of [0, 32, 33, 37, 38, 43, 60]) { t.bestWave = w; assert.equal(waveDeedsAt(w, t.mods.factor('deeds')), deedParts(t).wave, 'wave ' + w); }
  assert.equal(waveDeedsAt(DEEDS.wave + 2 * DEEDS.waveStep, 2), 5);
  assert.equal(waveDeedsAt(DEEDS.wave + 2 * DEEDS.waveStep, 3), 7);
});
