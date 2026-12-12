import test from 'node:test';
import assert from 'node:assert/strict';
import { dashSquare, goalLotShown, LOT_IN, LOT_OUT, LOT_DASHES } from '../src/render/goal-lot-plan.js';

test('the goal lot square is dashed, solid at its corners and never draws a part twice', () => {
  const q = dashSquare(), a = LOT_IN, b = LOT_OUT;
  assert.ok(q.length >= 4 * LOT_DASHES - 2, 'about four dashes a side');
  for (const [x0, z0, x1, z1] of q) { assert.ok(x1 > x0 && z1 > z0); assert.ok(Math.max(Math.abs(x0), Math.abs(x1), Math.abs(z0), Math.abs(z1)) <= b + 1e-9); }
  // every quad lies in the band between the inner and outer square
  for (const [x0, z0, x1, z1] of q) { const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; assert.ok(Math.max(Math.abs(mx), Math.abs(mz)) >= a - 1e-9); }
  // the four corners are covered
  const covered = (x, z) => q.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) assert.ok(covered(sx * (b - .01), sz * (b - .01)), 'corner ' + sx + ',' + sz);
  // with gaps between dashes: the middle of a side's second piece is empty
  const L = 2 * b / (2 * LOT_DASHES - 1);
  assert.ok(!covered(-b + 1.5 * L, -b + .01));
  // no two quads overlap (a doubled part shone brighter)
  for (let i = 0; i < q.length; i++) for (let j = i + 1; j < q.length; j++) {
    const [a0, b0, c0, d0] = q[i], [a1, b1, c1, d1] = q[j];
    assert.ok(!(a0 < c1 - 1e-9 && a1 < c0 - 1e-9 && b0 < d1 - 1e-9 && b1 < d0 - 1e-9), 'quads ' + i + ' and ' + j + ' overlap');
  }
});

test('the goal lot square marks the goal plot unless that plot is the one selected', () => {
  assert.equal(goalLotShown('saw', null), 'saw');
  assert.equal(goalLotShown('saw', 'camp'), 'saw');
  assert.equal(goalLotShown('saw', 'saw'), null);
  assert.equal(goalLotShown(null, 'saw'), null);
});
