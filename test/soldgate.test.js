// The sold-meanwhile gate's luck (PLAN.md M6b, found 2026.11.30-2): tools/mesa-road.js judges a Mesa workshop that waits
// for a good the market sold on the pool of every seed's minutes, where one minute of luck is a small part of the line,
// and a single seed only far over it. Readings below are the release runs' own (tools/sold-gate.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { soldVerdict, SOLD_MOST, SOLD_ONE } from '../tools/sold-gate.js';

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
