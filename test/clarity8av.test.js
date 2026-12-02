// Clarity fix 8av, from the fresh-eyes read of 2026.12.01-6's map shots: items 2, 4, 5 and 6 (items 1 and 3 went to
// the placement box with 8au).
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { lockedRules } from '../src/core/map.js';
import { TOWNS } from '../src/data/towns/index.js';
import { nodesRow } from '../src/ui/map.js';

const F = TOWNS.radium.found;
function mesa(seed, inf) {
  const g = newGame(seed, 'gulch');
  g.addTown('ridge'); g.addTown('falls'); g.addTown('mesa');
  g.towns.mesa.bestWave = F.wave; g.towns.mesa.wave = F.wave; g.shared.charter.deeds = F.deeds;
  g.shared.tree.founded.push('university'); g.shared.tree.nodes.university = 2;
  g.shared.capital.open = true; g.shared.capital.influence = inf;
  return g;
}

test('8av (4): the upgrades row shows the next upgrade cost only while the Influence is short', () => {
  const rows = g => lockedRules(g, 'radium').rules.find(x => x.kind === 'nodes');
  const poor = mesa('av4a', 0), nr = nodesRow(poor, rows(poor));
  assert.ok(nr.next, 'short of Influence: the cost shows');
  assert.ok(!nr.next.ok && nr.next.have < nr.next.need);
  const rich = mesa('av4b', 1e6), nr2 = nodesRow(rich, rows(rich));
  assert.equal(nr2.where, 'In the Capital');
  assert.equal(nr2.next, null, 'a cost the player can pay leaves the row, beside its red count');
});
