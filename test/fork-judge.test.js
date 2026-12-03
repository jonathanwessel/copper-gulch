// The release's fork judge (tools/balance.js forkJudge, 2026.12.03-4): tools/radium-road.js judges the Mesa's Tesla Coil
// fork with it, and forkCheck the Ridge's and the Falls' forks. On every pad, a level-19 tower of each path in turn, and
// the side the active player's guess picks: every pad and path counts once, each count lands on a finish, and the town's
// own towers come back as they were.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { fitsSpot } from '../src/core/defense.js';
import { FORKS, PATHS } from '../src/data/towers.js';
import { forkJudge } from '../tools/balance.js';

test('forkJudge counts each pad and path once, adds to the finishes and gives the towers back', () => {
  const g = newGame('fj1', 'gulch'), t = g.town;
  t.def = { ...t.def, board: { ...t.def.board, road: [[0, 0], [60, 0]], vault: [61, 0], spots: [[10, 1.5], [30, 1.5], [50, 1.5]], pits: [], river: null } };
  t.towers = [{ spot: 1, kind: 'crossbow', level: 12, path: 'a', fork: null, cd: 0, spent: 100, pulses: 0 }];
  const before = JSON.stringify(t.towers), finish = { 'tesla x': 1 };
  const won = forkJudge(t, 'tesla', finish);
  assert.equal(JSON.stringify(t.towers), before, 'the towers come back as they were');
  assert.deepEqual(Object.keys(won).sort(), Object.keys(FORKS.tesla).sort());
  const pads = t.def.board.spots.filter((_, i) => fitsSpot(t, i, 'tesla')).length;
  assert.ok(pads > 0);
  const n = Object.values(won).reduce((a, b) => a + b, 0);
  assert.equal(n, pads * Object.keys(PATHS.tesla).length, 'one pick per pad and path');
  assert.equal(Object.entries(finish).filter(([k]) => k !== 'tesla x').reduce((a, [, v]) => a + v, 0), n, 'each pick is a finish');
  assert.equal(finish['tesla x'], 1, 'adds to the finishes it is given');
});
