// Evaluation 3 fix 3j part 2 (PLAN.md M7): a tower card's short line with a good nothing makes yet names how to get
// the other goods short too (item 8: "Build a Sawmill to make planks." over a red copper ore said nothing of the ore).
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { shortLines, namedPlots } from '../src/ui/short.js';
import { textIssues } from '../tools/audit.js';

function gulch(seed) {
  const g = newGame(seed, 'gulch'), t = g.town;
  for (const k of Object.keys(t.goods)) t.goods[k] = 0;
  t.buildings.camp = 40; t.buildings.mine = 1; t.buildings.smelter = 30; t.buildings.saw = 0;
  return { g, t };
}

test('a good nothing makes, then the other short good: its maker when it has no end in sight', () => {
  const { g, t } = gulch('f3j2a');
  const [l] = shortLines(g, t, { coins: 0, goods: { planks: 20, ore: 50 } });
  assert.equal(l, 'Build a Sawmill to make planks. Upgrade the Copper Mine to make more copper ore.');
  assert.deepEqual(textIssues(l), []);
  // both buildings are buttons in the line
  assert.deepEqual(namedPlots(t, l).map(h => h.id), ['saw', 'mine']);
});

test('a good nothing makes, then the other short good on its way: its time', () => {
  const { g, t } = gulch('f3j2b');
  t.buildings.smelter = 0;
  const [l] = shortLines(g, t, { coins: 0, goods: { planks: 20, ore: 500 } });
  assert.match(l, /^Build a Sawmill to make planks[.] Enough copper ore in about \d+ (second|minute)s?[.]$/);
  // the other good comes in soon: the line names the Sawmill alone, the count above rises as you watch
  const [s] = shortLines(g, t, { coins: 0, goods: { planks: 20, ore: 2 } });
  assert.equal(s, 'Build a Sawmill to make planks.');
});

test('two goods nothing makes: the second is built too', () => {
  const { g, t } = gulch('f3j2c');
  t.buildings.pit = 0;
  const [l] = shortLines(g, t, { coins: 0, goods: { planks: 20, clay: 20 } });
  assert.equal(l, 'Build a Sawmill to make planks. Build a Clay Pit to make clay.');
});
