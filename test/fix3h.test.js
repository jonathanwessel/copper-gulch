// Evaluation 3 fix 3h: the ladder after a loss, read again. One wording for a first loss on the strip, the map card and
// Auto's card (a new tower counts as much as an upgrade for both), the wall's card says the losses in a row that make it
// ask for 8, every card names the wave lost beside the wave it went back to, and Hits left after a loss says Full or
// the most it can take.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RESUME_LOST, goalNow } from '../src/core/goals.js';
import { newGame } from '../src/core/setup.js';
import { fall } from '../src/core/defense.js';
import { lostLine, lostCard, retryWaitWords } from '../src/ui/lost.js';
import { vaultSub, lossAlert, vaultHits } from '../src/ui/map.js';
import { textIssues } from '../tools/audit.js';

const town = (lost, extra = {}) => ({ def: { name: 'Copper Gulch', short: 'Copper Gulch', boss: 'wagon' }, lost, waves: {}, ...extra });
const wall = lost => town({ n: 2, ...lost }, { waves: { hold: true, autoHold: true } });

test('a first loss says build or upgrade on the strip, the map card and Auto, as both count', () => {
  assert.equal(RESUME_LOST.text, 'Build or upgrade a tower, then tap Resume waves');
  assert.ok(RESUME_LOST.text.length <= 48, 'fits the strip');
  assert.match(lostLine(town({ why: 'boss', wave: 20, back: 18 })), /build or upgrade a tower, then tap Resume waves\.$/);
  // Auto's wait after a first loss, and the strip in the same game
  const g = newGame('fix3h', 'gulch'), t = g.town;
  t.wave = 12; t.bestWave = 12; t.waves.phase = 'wave'; fall(g, t, 'boss');
  assert.equal(goalNow(g).text, RESUME_LOST.text);
  assert.equal(retryWaitWords(g, t), '1 tower upgrade');
});

test('every loss line names the wave lost beside the wave it went back to', () => {
  assert.equal(lostLine(town({ why: 'boss', wave: 20, back: 18 })), 'The war wagon got through on wave 20. That loses the wave, even with hits left. Back to wave 18. Tap Play Copper Gulch, build or upgrade a tower, then tap Resume waves.');
  assert.equal(lostLine(town({ why: 'vault', wave: 20, back: 18 })), 'The vault fell on wave 20 and was rebuilt. Back to wave 18. Tap Play Copper Gulch, build or upgrade a tower, then tap Resume waves.');
});

test('the wall says the losses in a row that make it ask for 8 upgrades', () => {
  assert.equal(lostLine(wall({ why: 'vault', wave: 20, back: 18 })), 'The vault fell on wave 20 and was rebuilt. Back to wave 18. After two losses in a row, tap Play Copper Gulch, make 8 tower upgrades, then tap Resume waves.');
  assert.match(lostLine(wall({ why: 'boss', wave: 20, back: 18, n: 3 })), /After 3 losses in a row, tap Play Copper Gulch, make 8 tower upgrades/);
  // the upgrades made, the line is the plain way back
  assert.match(lostLine(wall({ why: 'vault', wave: 20, back: 18, ups: 8 })), /Back to wave 18\. Tap Play Copper Gulch, then tap Resume waves\.$/);
  // in play the boss's card at the wall says again, as the vault's does
  // in play the card at the wall says the losses in a row, never "again" on what happened (the first may be the other kind)
  assert.equal(lostCard(wall({ why: 'boss', wave: 20, back: 18, coins: 0 })).lines[0], 'The war wagon got through. That loses the wave, even with hits left. You dropped back to wave 18. You lost two waves in a row.');
  assert.equal(lostCard(wall({ why: 'vault', wave: 26, back: 24, coins: 0, n: 3 })).lines[0], 'Your vault fell and was rebuilt. You dropped back to wave 24. You lost 3 waves in a row.');
  assert.doesNotMatch(lostCard(wall({ why: 'vault', wave: 26, back: 24, coins: 0 })).lines[0], /again/);
  assert.match(lostCard(town({ why: 'boss', wave: 20, back: 18, coins: 0 }, { waves: { hold: true, autoHold: true } })).lines[0], /^The war wagon got through\. /);
});

test('Hits left after a loss says Full, or the most it can take', () => {
  assert.equal(vaultSub({ vault: { hp: 16, max: 16 } }), 'Full');
  assert.equal(vaultSub({ vault: { hp: 15.9999999999, max: 16 } }), 'Full', 'as the count above it rounds');
  assert.equal(vaultSub({ vault: { hp: 12, max: 20 } }), 'Can take 20');
  assert.equal(vaultHits({ vault: { hp: 12, max: 20 } }), '12', 'the count above it is unchanged');
  for (const a of ['lost', 'retry', 'retrying']) assert.ok(lossAlert(a), a);
  for (const a of ['vault', 'raided', null, undefined]) assert.ok(!lossAlert(a), String(a));
});

test('the new lines pass the words audit', () => {
  const lines = [RESUME_LOST.text, lostLine(town({ why: 'boss', wave: 20, back: 18 })), lostLine(wall({ why: 'vault', wave: 20, back: 18 })), lostLine(wall({ why: 'boss', wave: 9, back: 7, n: 4 })), vaultSub({ vault: { hp: 2, max: 20 } })];
  for (const s of lines) assert.deepEqual(textIssues(s), [], s);
});
