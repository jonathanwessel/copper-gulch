// The boss's entrance (Juice part 2): the camera's lean toward a boss eases in, holds and eases home, never jumps, and
// never leans farther than its cap; the boss leaving eases it home from where it is. The rig and the view are checked in
// tools/smoke.js (lean), since they need three.js and a page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEAN, leanK, leanOut, leanPose } from '../src/render/lean-plan.js';

test('the lean eases in, holds and eases home', () => {
  assert.equal(leanK(-1), 0);
  assert.equal(leanK(0), 0);
  assert.equal(leanK(LEAN.t), 0);
  assert.equal(leanK(LEAN.t + 1), 0);
  assert.equal(leanK(LEAN.in), 1);
  assert.equal(leanK((LEAN.in + LEAN.t - LEAN.out) / 2), 1);
  assert.ok(leanK(LEAN.in / 2) > 0 && leanK(LEAN.in / 2) < 1);
  assert.ok(leanK(LEAN.t - LEAN.out / 2) > 0 && leanK(LEAN.t - LEAN.out / 2) < 1);
});

test('the lean never jumps from frame to frame', () => {
  const dt = 1 / 60;
  let last = leanK(0), most = 0;
  for (let a = dt; a <= LEAN.t + dt; a += dt) { const k = leanK(a); most = Math.max(most, Math.abs(k - last)); last = k; }
  assert.ok(most < .05, 'largest step ' + most);
});

test('a boss gone eases home from where the lean is', () => {
  for (const age of [.2, .5, 1.5, 2.5, 3]) {
    const k = leanK(age), next = leanOut(age);
    assert.ok(Math.abs(leanK(next) - k) < 1e-9, 'same height at ' + age);
    assert.ok(next >= age);
    // from there it only goes down
    assert.ok(leanK(next + .1) <= k + 1e-9);
  }
});

test('the drawn state leans a share of the way, at most its cap, and a little closer', () => {
  const c = { x: 0, z: 0, yaw: .3, pitch: .8, dist: 20 };
  const near = leanPose(c, { x: 5, z: 0 }, 1);
  assert.equal(near.x, 5 * LEAN.share); assert.equal(near.z, 0);
  assert.equal(near.yaw, .3); assert.equal(near.pitch, .8);
  assert.ok(Math.abs(near.dist - 20 * (1 - LEAN.closer)) < 1e-9);
  const far = leanPose(c, { x: 100, z: 100 }, 1);
  assert.ok(Math.abs(Math.hypot(far.x, far.z) - LEAN.reach * 20) < 1e-9);
  const none = leanPose(c, { x: 5, z: 5 }, 0);
  assert.deepEqual({ x: none.x, z: none.z, dist: none.dist }, { x: 0, z: 0, dist: 20 });
});

test('the lean aims to put the boss in the free part of the screen, not the camera middle', () => {
  // the free part's middle lies 2 units nearer (z + 2) than the camera's middle: to put a boss at z = -3 there, the
  // camera's middle goes to z = -5, a share of the way, and the offset shrinks as the camera closes in
  const c = { x: 0, z: 0, yaw: 0, pitch: .8, dist: 20 }, m = { x: 0, z: 2 };
  const at = leanPose(c, { x: 0, z: -3 }, 1, {}, m), s = 1 - LEAN.closer;
  assert.ok(Math.abs(at.z - (-3 - 2 * s) * LEAN.share) < 1e-9);
  // a boss already in the free part's middle: the camera only closes in round that spot
  const still = leanPose(c, { x: 0, z: 2 * s }, 1, {}, m);
  assert.ok(Math.abs(still.z) < 1e-9 && Math.abs(still.x) < 1e-9);
});
