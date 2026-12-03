// Min-max's high levels in the Mesa (2026-12-03): at the Mesa's wall the min-max player's towers waited on coins, never
// on goods, while half or more of its coins went to buildings in other towns. From the Falls on, while its vault falls
// at a wall (no new best wave since), it saves for its towers' next levels and its helpers wait (wallSave in
// STRATEGIES, wallOn in tools/balance.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { STRATEGIES, wallOn } from '../tools/balance.js';

test('wallOn: only min-max, only from the Falls on, only while its vault fell since its best wave moved', () => {
  const g = newGame('wall1', 'gulch'), S = STRATEGIES.minmax, gulch = g.town;
  const r = { wall: 2, wallBest: 40 };
  gulch.bestWave = 40;
  assert.equal(wallOn(S, gulch, r), false, 'the Gulch, before the Falls');
  g.addTown('falls');
  const falls = g.towns.falls;
  assert.ok(falls, 'the Falls added for the test');
  falls.bestWave = 40;
  assert.equal(wallOn(S, falls, r), true, 'two vault falls at best wave 40');
  assert.equal(wallOn(S, falls, { wall: 0, wallBest: 40 }), false, 'no fall');
  assert.equal(wallOn(S, falls, {}), false, 'no wall read yet');
  falls.bestWave = 41;
  assert.equal(wallOn(S, falls, r), false, 'its best wave moved past the wall');
  falls.bestWave = 40;
  for (const k of ['active', 'swarm', 'economy', 'defense']) assert.equal(wallOn(STRATEGIES[k], falls, r), false, k);
});
