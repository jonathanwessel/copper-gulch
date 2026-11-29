// Clarity fix 8ad, the map label placer: a louder label (needs you, fighting) keeps its full size before a quieter one
// (a won outpost between raids, a locked place), the full-size trial judges each label where the real lift puts it, and
// a quiet label the lift pushes far off its spot hides.
import test from 'node:test';
import assert from 'node:assert/strict';
import { labelRank, pickSmall, trialClash, liftBadges, closeBadges } from '../src/ui/map.js';
import { newGame } from '../src/core/setup.js';
import { winOutpost } from '../src/core/outpost.js';
import { siteState } from '../src/core/map.js';
import { startWave } from '../src/core/defense.js';

test('8ad: labelRank puts needs-you over fighting over a countdown over a quiet outpost or a locked place', () => {
  assert.equal(labelRank({ s: { state: 'hold' }, needs: true }), 3);
  assert.equal(labelRank({ s: { state: 'fight' } }), 2);
  assert.equal(labelRank({ s: { state: 'next' } }), 1);
  assert.equal(labelRank({ s: { state: 'fight', won: true } }), 1); // a raid on a won outpost
  assert.equal(labelRank({ s: { state: 'raids', won: true } }), 0);
  assert.equal(labelRank({ locked: true }), 0);
  assert.equal(labelRank({ ready: true }), 2);
  assert.equal(labelRank({}), 1); // the Capital with a contract running
  // from a real game: a won outpost between raids is quieter than a town fighting its wave
  const g = newGame(3), d = g.towns.drycreek; winOutpost(g, d); d.waves.phase = 'break';
  const gulch = g.towns.gulch; if (gulch && gulch.waves.phase === 'break') startWave(g, gulch);
  const sd = siteState(g, 'drycreek');
  assert.ok(labelRank({ s: sd }) < labelRank({ s: { ...sd, state: 'fight', won: false } }));
});

// two labels that land on each other at full size: a fighting town (rank 2) and a won outpost (rank 0)
const sim = (ranks, clashes) => {
  const small = new Set();
  const out = pickSmall([0, 1, 2].slice(0, ranks.length), ranks, ranks.map((_, i) => 100 + i), () => true, i => small.add(i), () => clashes(small));
  return [...out].sort();
};

test('8ad: the quieter label gives way first, and the louder one keeps its full label once there is room', () => {
  // both clash until either is small
  assert.deepEqual(sim([2, 0], s => (s.size ? [] : [0, 1])), [1]);
  assert.deepEqual(sim([0, 2], s => (s.size ? [] : [0, 1])), [0]);
  // only the fighting town lands on trouble, but a quiet outpost beside it gives way first, and that frees the room
  assert.deepEqual(sim([2, 0], s => (s.has(1) ? [] : [0])), [1]);
  // when the quiet one giving way does not help, the louder one shrinks too
  assert.deepEqual(sim([2, 0], s => (s.has(0) ? [] : [0])), [0, 1]);
  // a quiet label far from the trouble keeps its label
  const small = new Set();
  const out = pickSmall([0, 1], [2, 0], [100, 300], () => false, i => small.add(i), () => (small.has(0) ? [] : [0]));
  assert.deepEqual([...out], [0]);
  // a quieter label that gave way and freed nothing gets its full size back (the Capital and Sandy Bend for Silver Falls)
  {
    const sm = new Set();
    const got = pickSmall([0, 1], [2, 1], [100, 120], () => true, i => sm.add(i), () => (sm.has(0) ? [] : [0]), i => sm.delete(i));
    assert.deepEqual([...got], [0]);
    assert.deepEqual([...sm], [0], 'the trial ends at the final sizes');
  }
  // and one that did free the room stays small
  {
    const sm = new Set();
    const got = pickSmall([0, 1], [2, 0], [100, 120], () => true, i => sm.add(i), () => (sm.has(1) ? [] : [0]), i => sm.delete(i));
    assert.deepEqual([...got], [1]);
  }
  // a label not crowded never shrinks
  assert.deepEqual([...pickSmall([1], [2, 0], [0, 0], () => true, () => {}, () => [0])], []);
});

test('8ad: in the trial no label may lie on the open place past a corner, as the real labels hide there', () => {
  const boxes = { a: { l: 0, t: 0, r: 100, b: 100, x: 50, y: 50 }, b: { l: 200, t: 200, r: 400, b: 400, x: 300, y: 300 } };
  const r = { id: 'a', x: 230, y: 240, w: 120, h: 30 }; // on 7% of b, well under a fifth of it
  assert.equal(trialClash(r, [r], boxes), false);
  assert.equal(trialClash(r, [r], boxes, [], 8, 'b'), true);
  // only a corner of the open place (clarity fix 8ah, OPEN_EDGE): no clash
  const c = { id: 'a', x: 150, y: 215, w: 120, h: 30 };
  assert.equal(trialClash(c, [c], boxes, [], 8, 'b'), false);
});

test('8ad: a label judged where the lift puts it is not on the label it settles off', () => {
  // two labels 7 px apart, inside the 8 px gap: on trouble where they stand, clear once the lift settles them
  const a = { id: 'a', x: 200, y: 300, w: 120, h: 30 }, b = { id: 'b', x: 200, y: 263, w: 120, h: 30 };
  assert.equal(trialClash(b, [a, b], {}), true);
  const j = [a, b].map(r => ({ ...r }));
  liftBadges(j, [], 8, { W: 800 });
  assert.equal(trialClash(j[1], j, {}), false);
  assert.ok(j[1].shift > 0 && j[1].shift < j[1].h, 'moved a little: ' + j[1].shift);
  assert.equal(j[0].shift, 0);
});

test('8ad: closeBadges is the crowd rule, judged on the towns points', () => {
  assert.equal(closeBadges({ x: 0, y: 0, w: 100, h: 40 }, { x: 90, y: 50, w: 100, h: 40 }), true);
  assert.equal(closeBadges({ x: 0, y: 0, w: 100, h: 40 }, { x: 110, y: 0, w: 100, h: 40 }), false);
});
