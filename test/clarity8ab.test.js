// Clarity fix 8ab, the map labels from the fresh-eyes read of 2026.11.27-9: a won outpost's raid is a raid, a share
// too small for the top bar's step has no rate on its label (its card says it in words), and the camera's room round a
// selected tower grows as it steps back, so a tall pick card never hides it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { winOutpost } from '../src/core/outpost.js';
import { siteState } from '../src/core/map.js';
import { startWave } from '../src/core/defense.js';
import { stateWord, stateMark, stateLines } from '../src/ui/state.js';
import { badgeRates, coinsCard } from '../src/ui/map.js';
import { camRoom } from '../src/render/cam-room.js';

test('8ab (1): a won outpost in a raid says Raid now, never Fighting beside Won', () => {
  const g = newGame(3), t = g.towns.drycreek;
  winOutpost(g, t);
  if (t.waves.phase === 'break') startWave(g, t);
  const s = siteState(g, 'drycreek');
  assert.equal(s.state, 'fight'); assert.ok(s.won);
  assert.equal(stateWord(s), 'Raid now'); assert.equal(stateMark(s), 'swords');
  assert.ok(stateLines(s).some(l => /raid is on now/.test(l)), 'the card says it too');
  assert.equal(stateWord({ state: 'fight' }), 'Fighting'); // a town that has not won still fights its waves
});

test('8ab (4): every label rate is per second, and a share under the step has none on its label', () => {
  const r = badgeRates(19.2, { falls: { income: 10.1 }, sandybend: { income: 9 }, gulch: { income: .18 } });
  assert.equal(r.words.gulch, '');
  for (const w of Object.values(r.words)) assert.ok(w === '' || w.endsWith('/s'), w);
  assert.equal(coinsCard(r, 'gulch'), '+11/min'); // the card, in the label's form (theme 3a: one stat, one form)
  assert.equal(coinsCard(r, 'falls'), r.words.falls); // a label with a rate: the card says the same
});

test('8ab (6): with a card open the camera may go far enough round the selected tower to lift it over a tall card', () => {
  // the phone's pick card, stepped back to the farthest: the tower at z 6 lands in the band above the card from a camera
  // target of about z 15.3 (probed in tools/shots.js, fork-frost and fork-crossbow); the old room ended at 11.76
  const far = camRoom(5.25, 5.9, 7.2, { x: 6.5, z: 6 }, 42, 24.9);
  assert.ok(far.hz >= 15.3, 'room round the tower: ' + far.hz);
  // with no card open the view stays on the board, as before
  const none = camRoom(5.25, 5.9, 7.2, null, 42, 24.9);
  assert.ok(Math.abs(none.hz - (5.9 + 7.2 * .8)) < 1e-9, String(none.hz));
  // at the home distance a selection keeps at least its old room
  const home = camRoom(5.25, 5.9, 7.2, { x: 6.5, z: 6 }, 24.9, 24.9);
  assert.ok(home.hz >= 6 + 7.2 * .8 && home.hx >= 6.5 + 7.2, JSON.stringify(home));
});
