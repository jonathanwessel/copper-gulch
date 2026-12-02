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

// Radium Springs part 3: the empire's last minute of income counts too, so a coins-first player that has just spent
// its purse on the new town's buildings, with 200K a minute coming in, is still rich (economy seed 6 met Radium's wave
// 10 at 9.1 min with 18K in the purse at wave 1); the Gulch's few hundred a minute never tips it
test('rich counts the empire\'s last minute of income with the purse', () => {
  const g = newGame('rich2', 'gulch'), t = g.town, S = STRATEGIES.economy;
  t.wave = 1; t.coins = 18000;
  assert.equal(richNow(S, t), false, 'the purse alone');
  assert.equal(richNow(S, t, 250000), true, 'with Radium-era income behind it');
  t.coins = 3100; assert.equal(richNow(S, t, 400), false, 'the Gulch on Dry Creek\'s coins and income');
});
