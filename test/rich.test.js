// Radium Springs part 1e (2026-12-02): a coins-first player with the empire's purse behind it builds as many towers as
// the active player at a new town's first waves (rich in STRATEGIES, tools/balance.js). The line is 2000 new towers'
// coins: at 100 it read rich at the Gulch's wave 1 on Dry Creek's 3K, which would have changed the economy player's
// whole Gulch game, where its style is set.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { STRATEGIES, richNow, newTowerCoins, RICH_WAVES } from '../tools/balance.js';

test('rich reads the purse against the cheapest new tower, only at a town\'s first waves, only for economy', () => {
  const g = newGame('rich1', 'gulch'), t = g.town, S = STRATEGIES.economy;
  assert.ok(newTowerCoins(t) > 0);
  t.wave = 1; t.coins = 3100; assert.equal(richNow(S, t), false, 'the Gulch at wave 1 on Dry Creek\'s coins');
  assert.equal(richNow({ ...S, rich: 100 }, t), true, 'seen red: the old line of 100 read it rich');
  t.coins = 160000; assert.equal(richNow(S, t), true, 'a Radium-sized purse');
  t.wave = RICH_WAVES + 1; assert.equal(richNow(S, t), false, 'past the first waves');
  t.wave = 3; for (const k of ['active', 'minmax', 'swarm', 'defense']) assert.equal(richNow(STRATEGIES[k], t), false, k);
});
