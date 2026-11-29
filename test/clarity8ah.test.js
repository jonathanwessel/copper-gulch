// Clarity fix 8ah, the crowded map with a card open: the camera frames the open place and its nearest neighbors, so a
// busy place has room for its label (in the Mesa era nine places shared a phone's strip above the card).
import test from 'node:test';
import assert from 'node:assert/strict';
import { focusSites, FOCUS_OVER, FOCUS_N, mapSites } from '../src/core/map.js';

const ring = n => Array.from({ length: n }, (_, i) => ({ id: 's' + i, at: [Math.cos(i) * 10, Math.sin(i) * 10] }));

test('8ah: a map with room keeps its whole view when a card opens', () => {
  assert.equal(focusSites(ring(FOCUS_OVER), 's2'), null);
  assert.equal(focusSites(ring(3), 's0'), null);
});

test('8ah: a crowded map frames the open place first and its nearest neighbors', () => {
  const list = [{ id: 'a', at: [0, 0] }, { id: 'b', at: [1, 0] }, { id: 'c', at: [5, 0] }, { id: 'd', at: [2, 0] }, { id: 'e', at: [9, 0] }, { id: 'f', at: [3, 0] }, { id: 'g', at: [20, 0] }];
  assert.deepEqual(focusSites(list, 'a'), ['a', 'b', 'd', 'f', 'c']);
  assert.equal(focusSites(list, 'a', { n: 4 }).length, 4); // a side card frames one place fewer
  assert.equal(focusSites(list, 'zz'), null); // a place not on the home view (a locked outpost)
  assert.equal(FOCUS_N, 5);
});

test('8ah: the Mesa-era empire is crowded, and each place frames itself with its neighbors on the map', () => {
  const g = { towns: {}, shared: {} };
  const all = mapSites({ towns: Object.fromEntries(['drycreek', 'gulch', 'pinehollow', 'ridge', 'sandybend', 'falls', 'mesa', 'tarseep'].map(k => [k, {}])), shared: g.shared }).filter(s => s.id);
  assert.ok(all.length > FOCUS_OVER);
  for (const s of all) {
    const ids = focusSites(all, s.id);
    assert.equal(ids[0], s.id);
    assert.equal(new Set(ids).size, FOCUS_N);
  }
});

test('8ah: a label may touch a corner of the open place, never more', async () => {
  const { trialClash, OPEN_EDGE } = await import('../src/ui/map.js');
  // the open place's box is 100 x 100; a 60 x 30 label whose box lies 2 px into its top left corner
  const boxes = { open: { l: 100, t: 100, r: 200, b: 200, x: 150, y: 150 } };
  const corner = { id: 'a', x: 72, y: 102, w: 60, h: 30 };
  assert.equal(trialClash(corner, [corner], boxes, [], 8, 'open'), false);
  // half of it over the open place's side: a clash
  const over = { id: 'a', x: 100, y: 140, w: 60, h: 30 };
  assert.equal(trialClash(over, [over], boxes, [], 8, 'open'), true);
  assert.ok(OPEN_EDGE > 0 && OPEN_EDGE < .1);
});

test('8ah: a close frame picks its neighbors from places the player has and the open one', async () => {
  const { ownedSites } = await import('../src/core/map.js');
  // the Iron Ridge era: the home view frames Silver Falls and Thunder Mesa too, still locked
  const ridge = { towns: Object.fromEntries(['drycreek', 'gulch', 'pinehollow', 'ridge'].map(k => [k, {}])), shared: {} };
  const all = mapSites(ridge).filter(s => !s.outpost || ridge.towns[s.id]);
  assert.ok(all.length > FOCUS_OVER);
  assert.deepEqual(ownedSites(ridge, all).map(s => s.id).sort(), ['capital', 'drycreek', 'gulch', 'pinehollow', 'ridge']);
  // no locked town among the Gulch's neighbors, and a locked place's own card still frames it first
  const g = focusSites(ownedSites(ridge, all, 'gulch'), 'gulch', { over: 0, n: 3 });
  assert.equal(g[0], 'gulch');
  assert.ok(g.every(id => id === 'capital' || ridge.towns[id]));
  assert.equal(focusSites(ownedSites(ridge, all, 'falls'), 'falls', { over: 0 })[0], 'falls');
});
