// Words theme 2 part 2b1 (the fork card's lines, 2026-12-07): a short line names every good with no end in sight and
// the goods still on their way, and each building a line names is found on the town's own board, so the card makes its
// name a button that opens that building's card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { shortfall } from '../src/core/defense.js';
import { shortLines, namedPlots } from '../src/ui/short.js';
import { BUILDINGS } from '../src/data/buildings.js';
import { textIssues } from '../tools/audit.js';

// a Gulch whose smelter eats every bit of ore the mine digs: ore has no end in sight
function gulch(seed) {
  const g = newGame(seed, 'gulch'), t = g.town;
  for (const k of Object.keys(t.goods)) t.goods[k] = 0;
  t.buildings.camp = 40; t.buildings.mine = 1; t.buildings.smelter = 30;
  return { g, t };
}

test('every good with no end in sight is named with its maker, and a good on its way gets its time after', () => {
  const { g, t } = gulch('w2b1a');
  const c = { coins: 0, goods: { ore: 50, timber: 5000 } }, sf = shortfall(t, c);
  const ore = sf.find(s => s.good === 'ore'), timber = sf.find(s => s.good === 'timber');
  assert.ok(ore && ore.seconds === null, 'ore has no end in sight: ' + JSON.stringify(sf));
  assert.ok(timber && timber.seconds !== null, 'timber is on its way: ' + JSON.stringify(sf));
  const [l] = shortLines(g, t, c);
  assert.match(l, /^Upgrade the Copper Mine to make more copper ore[.] Enough timber in about \d+ (second|minute)s?[.]$/);
  assert.deepEqual(textIssues(l), []);
  // two goods with no end in sight: both, with both makers (fork-sky named rubber alone over a red aluminum)
  t.buildings.camp = 1;
  const both = shortLines(g, t, c)[0];
  assert.equal(both, 'Upgrade the Copper Mine and the Lumber Camp to make more copper ore and timber.');
});

test('a short line finds each building it names on the town own board, the longer name first', () => {
  const { t } = gulch('w2b1b');
  const line = 'Upgrade the ' + BUILDINGS.mine.name + ' and the ' + BUILDINGS.camp.name + ' to make more.';
  const hits = namedPlots(t, line);
  assert.deepEqual(hits.map(h => h.id), ['mine', 'camp']);
  for (const h of hits) assert.equal(line.slice(h.at, h.at + h.name.length), BUILDINGS[h.id].name);
  // a building of another town is no button here
  assert.deepEqual(namedPlots(t, 'Upgrade the ' + BUILDINGS.rubberfarm.name + '.'), []);
  // the Mesa's own Rubber Farm is
  const m = newGame('w2b1c', 'gulch');
  assert.deepEqual(namedPlots({ def: { board: { plots: { rubberfarm: [0, 0] } } } }, 'Upgrade the Rubber Farm to make more rubber.').map(h => h.id), ['rubberfarm']);
  assert.ok(m);
});
