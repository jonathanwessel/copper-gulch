// Marks theme 5 (PLAN.md M6b): what a tower's level pill owes. The pill's up mark and red line and the tower card's
// buy buttons read one state (buyState), so the board never says a tower cannot be upgraded while its card can.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { foundTown } from '../src/core/empire.js';
import { buildTower, towerCost, canPay, upgradeTower, towerAt } from '../src/core/defense.js';
import { buyState, chooseNeed } from '../src/ui/short.js';

const ridgeGame = seed => {
  const g = newGame(seed, 'gulch'), gu = g.town;
  gu.bestWave = 40; gu.coins = 1e7;
  assert.ok(foundTown(g, 'ridge'));
  g.go('ridge');
  return g;
};

test('level-1 towers with the goods in the yard can be upgraded, and the pill says so (ridge-towers)', () => {
  const g = ridgeGame('m5a'), r = g.town;
  r.coins = 1e8; Object.assign(r.goods, { stone: 1710, iron: 888, coal: 1200, pigiron: 1070 });
  assert.ok(buildTower(g, r, 0, 'crossbow'));
  assert.ok(buildTower(g, r, 1, 'cannon'));
  for (const t of r.towers) {
    const c = towerCost(r, t.kind, t.level), s = buyState(r, c);
    assert.equal(s.can, true, t.kind);
    assert.equal(s.word, '');
    assert.equal(s.short, false);
  }
});

test('buyState is the buy itself: can exactly when the upgrade goes through, and a gray button always has a word', () => {
  const g = ridgeGame('m5b'), r = g.town;
  r.coins = 1e6; r.goods.stone = 100;
  assert.ok(buildTower(g, r, 0, 'crossbow'));
  const t = towerAt(r, 0);
  // walk coins and stone through every mix of short and enough, and check the state against the real upgrade
  for (const coins of [0, 10, 1e6]) for (const stone of [0, 5, 10.9999999, 11, 500]) {
    r.coins = coins; r.goods.stone = stone; t.level = 1;
    const c = towerCost(r, t.kind, t.level), s = buyState(r, c);
    assert.equal(s.can, canPay(r, c));
    if (!s.can) assert.ok(s.word.startsWith('Need'), 'gray with no word at ' + coins + '/' + stone);
    else assert.equal(s.word, '');
    if (!s.can && chooseNeed(r, c)) assert.equal(s.word, chooseNeed(r, c));
    // short: the coins are there and a good is not, the pill's red line
    assert.equal(s.short, !s.can && coins >= c.coins, 'short at ' + coins + '/' + stone);
    const lv = t.level, ok = upgradeTower(g, r, 0);
    assert.equal(ok, s.can, 'upgrade went ' + ok + ' where the state said ' + s.can);
    assert.equal(t.level, lv + (ok ? 1 : 0));
  }
});
