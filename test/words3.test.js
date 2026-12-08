// Words theme 3 (2026-12-07): facts a card states that the screen beside it contradicts.
// Item 1: a tower card's short line counts on what the maker really makes and the workshops really take, the numbers the
// maker's own card shows, so it never says a good has no end in sight while that card shows it coming in.
// Item 3: a tower stat's breakdown names its stat on its last row, so it keeps its title when its row slides away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { shortfall } from '../src/core/defense.js';
import { madeNow, usedNow, output } from '../src/core/economy.js';
import { usedBy, explainMade } from '../src/core/explain.js';
import { shortLines } from '../src/ui/short.js';
import { WHY_TOTAL } from '../src/ui/play.js';
import { textIssues } from '../tools/audit.js';

// a Gulch whose smelter would eat every bit of ore the mine digs at full supply
function gulch(seed) {
  const g = newGame(seed, 'gulch'), t = g.town;
  for (const k of Object.keys(t.goods)) t.goods[k] = 0;
  t.buildings.camp = 40; t.buildings.mine = 1; t.buildings.smelter = 30;
  return { g, t };
}

test('a workshop held back takes little, so the good it would eat is on its way, as the maker card shows', () => {
  const { g, t } = gulch('w3a');
  const c = { coins: 0, goods: { ore: 50 } };
  // before the game has run: full want, so ore has no end in sight (the rule as before)
  assert.equal(shortfall(t, c)[0].seconds, null);
  // the smelter held off the tower reserve really makes 0.1 copper a second: the mine outruns it
  t.ran = { smelter: .1, mine: output(t, 'mine') };
  const made = madeNow(t, 'mine'), taken = usedNow(t, 'ore');
  assert.ok(made > taken, 'the mine makes more than the smelter takes: ' + made + ' / ' + taken);
  // the numbers the mine's card shows: Makes, and "The Smelter takes ..."
  assert.equal(made, explainMade(t, 'mine').value);
  assert.equal(taken, usedBy(t, 'ore').rate);
  const [s] = shortfall(t, c);
  assert.ok(Math.abs(s.seconds - 50 / (made - taken)) < 1e-6, JSON.stringify(s));
  const [l] = shortLines(g, t, c);
  assert.match(l, /^Enough copper ore in about \d+ (second|minute)s?[.] Upgrade the Copper Mine to make copper ore faster[.]$/);
  assert.deepEqual(textIssues(l), []);
  // a smelter running full takes more than the mine digs: no end in sight again
  t.ran.smelter = output(t, 'smelter');
  assert.equal(shortfall(t, c)[0].seconds, null);
});

test('a camp makes its full output on the line as on its card, while its smoothed rate still lags', () => {
  const { t } = gulch('w3b');
  t.ran = { mine: output(t, 'mine') * .5 };
  assert.equal(madeNow(t, 'mine'), output(t, 'mine'));
  assert.equal(madeNow(t, 'mine'), explainMade(t, 'mine').value);
});

test('a line of several goods names the maker of the good in last, and the fix is for the wait', () => {
  const g = newGame('w3c', 'gulch'), t = g.town;
  for (const k of Object.keys(t.goods)) t.goods[k] = 0;
  t.buildings.camp = 1; t.buildings.mine = 1; t.buildings.smelter = 0;
  const camp = output(t, 'camp'), mine = output(t, 'mine');
  // timber in by 30 seconds, ore by 120: only the mine decides the wait
  let c = { coins: 0, goods: { timber: Math.ceil(camp * 30), ore: Math.ceil(mine * 120) } };
  let [l] = shortLines(g, t, c);
  assert.match(l, /^Enough timber and copper ore in about 2 minutes[.] Upgrade the Copper Mine to wait less[.]$/);
  assert.deepEqual(textIssues(l), []);
  // timber by 110 seconds: still one building, the maker of the good in last, so the line stays two lines on a phone
  c = { coins: 0, goods: { timber: Math.ceil(camp * 110), ore: Math.ceil(mine * 120) } };
  [l] = shortLines(g, t, c);
  assert.match(l, /^Enough timber and copper ore in about 2 minutes[.] Upgrade the Copper Mine to wait less[.]$/);
  // one good keeps its own form
  c = { coins: 0, goods: { ore: Math.ceil(mine * 120) } };
  assert.equal(shortLines(g, t, c)[0], 'Enough copper ore in about 2 minutes. Upgrade the Copper Mine to make copper ore faster.');
});

test('each tower stat breakdown ends on a row that names its stat, in plain words', () => {
  for (const k of ['dmg', 'rate', 'range', 'splash']) {
    assert.ok(WHY_TOTAL[k] && WHY_TOTAL[k] !== 'Total', k);
    assert.deepEqual(textIssues(WHY_TOTAL[k]), [], k);
  }
});
