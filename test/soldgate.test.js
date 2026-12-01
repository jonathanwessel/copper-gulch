// The sold-meanwhile gate's luck (PLAN.md M6b, found 2026.11.30-2): tools/mesa-road.js judges a Mesa workshop that waits
// for a good the market sold on the pool of every seed's minutes, where one minute of luck is a small part of the line,
// and a single seed only far over it. Readings below are the release runs' own (tools/sold-gate.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { soldVerdict, heldVerdict, SOLD_MOST, SOLD_ONE } from '../tools/sold-gate.js';

const run = (seed, ship) => ({ seed, stalls: { tireworks: [0, 58, 0], airshipworks: ship } });

test('one seed reading 5 of 25 among calm seeds passes on the pool', () => {
  // 2026.11.30-2's red seed: 5 of 25 minutes (20%), the other five seeds 2-4 of 27-41
  const runs = [run(1, [10, 25, 5]), run(2, [18, 41, 3]), run(3, [15, 38, 2]), run(4, [14, 27, 2]), run(5, [19, 37, 3]), run(6, [24, 34, 4])];
  const v = soldVerdict(runs);
  assert.deepEqual(v.misses, []);
  assert.deepEqual(v.pooled.airshipworks, [19, 202, 6]);
});

test('the old route rule fails: the Tire Works waits for rubber sold meanwhile on every seed', () => {
  const runs = [37, 38, 34, 36, 38, 35].map((c, i) => ({ seed: i + 1, stalls: { tireworks: [c + 1, 59, c] } }));
  const v = soldVerdict(runs);
  assert.ok(v.misses.some(m => /tireworks waited \d+ of \d+ minutes over 6 seeds/.test(m)), v.misses.join('; '));
  assert.ok(v.misses.filter(m => /^seed \d: the Mesa's tireworks/.test(m)).length === 6);
});

test('a pool over the line fails though no seed is over twice it', () => {
  const runs = [1, 2, 3, 4, 5, 6].map(seed => run(seed, [10, 40, 7]));
  const v = soldVerdict(runs);
  assert.ok(7 / 40 > SOLD_MOST && 7 / 40 < SOLD_ONE);
  assert.equal(v.misses.length, 1);
  assert.match(v.misses[0], /airshipworks waited 42 of 240 minutes over 6 seeds/);
});

test('one seed far over the line fails alone, and a workshop under STALL_FROM minutes is not counted', () => {
  const runs = [run(1, [20, 30, 11]), ...[2, 3, 4, 5, 6].map(seed => run(seed, [10, 40, 1])), { seed: 7, stalls: { autoplant: [5, 9, 5] } }];
  const v = soldVerdict(runs);
  assert.equal(v.misses.length, 1);
  assert.match(v.misses[0], /^seed 1: the Mesa's airshipworks waited 11 of 30/);
  assert.equal(v.pooled.autoplant, undefined);
});

test('the pool near its line reads close', () => {
  const v = soldVerdict([1, 2, 3, 4, 5, 6].map(seed => run(seed, [10, 40, 5.5])));
  assert.deepEqual(v.misses, []);
  assert.equal(v.close.length, 1);
});

// the towers' hold (the aluminum box, 2026-12-01): the last release's Airship Works read 10-14 of 27-41 minutes a seed
test('a workshop held for the towers over a third of its pooled minutes fails, under it passes', () => {
  const was = [[11, 36], [14, 41], [11, 38], [10, 27], [13, 37], [13, 34]].map(([h, b], i) => ({ seed: i + 1, stalls: { airshipworks: [h + 1, b, 0, h] } }));
  assert.match(heldVerdict(was).misses.join(), /airshipworks was held for the towers 72 of 213 minutes over 6 seeds/);
  const now = [[6, 40], [3, 41], [9, 39], [15, 37], [9, 37], [9, 34]].map(([h, b], i) => ({ seed: i + 1, stalls: { airshipworks: [h + 1, b, 0, h] } }));
  assert.deepEqual(heldVerdict(now).misses, []);
  // an older reading with no held count is not judged
  assert.deepEqual(heldVerdict([{ seed: 1, stalls: { airshipworks: [30, 40, 0] } }]).pooled, {});
});
