// Clarity fix 8ao: Radium Springs' founding card (fresh-eyes read of 2026.11.30-6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { lockedRules } from '../src/core/map.js';
import { charterStep } from '../src/core/goals.js';
import { deedsFor } from '../src/core/charter.js';
import { TOWNS } from '../src/data/towns/index.js';
import { deedsLine, nodesRow, foundButton } from '../src/ui/map.js';

const F = TOWNS.radium.found;
function mesa(seed, { wave = F.wave, deeds = F.deeds, nodes = 4, inf = 0 } = {}) {
  const g = newGame(seed, 'gulch');
  g.addTown('ridge'); g.addTown('falls'); g.addTown('mesa');
  g.towns.mesa.bestWave = wave; g.towns.mesa.wave = wave; g.town.coins = F.coins * 1.1; g.shared.charter.deeds = deeds;
  g.shared.tree.founded.push('university'); g.shared.tree.nodes.university = nodes;
  g.shared.capital.open = true;
  if (inf) g.shared.tree.influence = inf;
  return g;
}

// (1) the deeds line names the town whose charter the strip asks for, from the strip's own source
test('a short deeds row names the town to sign a charter in, as the strip does', () => {
  const g = mesa('ao1', { wave: 400, deeds: F.deeds - 10 });
  g.shared.charter.offered = true;
  assert.ok(deedsFor(g.towns.mesa) >= 10, 'the Mesa charter pays the deeds short');
  const step = charterStep(g, { id: 'radium', name: TOWNS.radium.name, f: F });
  assert.ok(step && step.charter, 'the strip asks for a charter');
  const line = deedsLine(g, 'radium');
  assert.match(line, new RegExp('Tap Perks in ' + TOWNS[step.charter].name + ', then tap Sign the charter'));
  assert.doesNotMatch(line, /[;:]/);
  // no charter offered yet: the plain line of what a charter does
  const g2 = mesa('ao2', { deeds: F.deeds - 10 });
  assert.match(deedsLine(g2, 'radium'), /^Tap Perks in a town/);
});

// (3) and (4) the University row says where it is, and the next upgrade's Influence lives in that row, as have / need
test('the upgrades row says the Capital and holds the next upgrade cost', () => {
  const g = mesa('ao3', { nodes: 2 }), r = lockedRules(g, 'radium').rules.find(x => x.kind === 'nodes');
  const nr = nodesRow(g, r);
  assert.equal(nr.where, 'In the Capital');
  // since 8av item 4 the cost shows only while the Influence is short
  if (nr.next) assert.ok(nr.next.need > 0 && !nr.next.ok && nr.next.have < nr.next.need, 'a cost in the row is one the player is short of');
  const done = lockedRules(mesa('ao4'), 'radium').rules.find(x => x.kind === 'nodes');
  assert.equal(nodesRow(mesa('ao4'), done).next, null, 'no cost once the upgrades are done');
});

// (2) the Start button shows from the first look, gray until every row is Done, from lockedRules' ready
test('the Start button is there before the town can be founded and lights with ready', () => {
  for (const [g, ready] of [[mesa('ao5', { nodes: 2 }), false], [mesa('ao6'), true]]) {
    const lr = lockedRules(g, 'radium'), fb = foundButton('radium', lr.ready);
    assert.equal(lr.ready, ready);
    assert.equal(fb.on, ready);
    assert.equal(fb.text, 'Start Radium Springs');
  }
  assert.equal(foundButton('capital', false).text, 'Build the Capital');
});
