// The close-up detail (Sharper buildings and people, part 2, src/render/detail-plan.js): on every board, no prop or
// tower crew stands on a pad, the road, another building, the vault, the river or an entrance; most built buildings
// get props; the close look switches with a gap, so a resting pinch never flickers; and the walkers' limbs swing
// against each other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOWNS } from '../src/data/towns/index.js';
import { nearNow, NEAR_IN, NEAR_OUT, propSpots, propClear, crewSpot, besideCrew, limbSwing } from '../src/render/detail-plan.js';
import { lineDist, PAD_GAP } from '../src/render/life-plan.js';

// a model's reach from its plot's middle, as the board measures it (src/render/board.js keeps every model within 0.96)
const BOX = { x0: -.8, x1: .8, z0: -.7, z1: .75 };

test('the close look comes in below NEAR_IN and goes past NEAR_OUT, never on the low tier', () => {
  assert.ok(NEAR_OUT > NEAR_IN, 'a gap between the two lines');
  assert.equal(nearNow(false, 25, 'med'), false, 'a phone home view is far');
  assert.equal(nearNow(false, NEAR_IN - .1, 'med'), true);
  assert.equal(nearNow(true, (NEAR_IN + NEAR_OUT) / 2, 'med'), true, 'stays on inside the gap');
  assert.equal(nearNow(false, (NEAR_IN + NEAR_OUT) / 2, 'med'), false, 'stays off inside the gap');
  assert.equal(nearNow(true, NEAR_OUT + .1, 'high'), false);
  assert.equal(nearNow(false, 6, 'low'), false, 'a weak phone never draws it');
  // a pinch that rests on the line and wobbles a little never flips it more than once
  let on = false, flips = 0;
  for (let i = 0; i < 200; i++) { const d = NEAR_IN + Math.sin(i * .7) * .4, n = nearNow(on, d, 'med'); if (n !== on) flips++; on = n; }
  assert.ok(flips <= 1, `flips ${flips}`);
});

for (const [id, T] of Object.entries(TOWNS)) {
  test(`close detail on ${id}: props and crews stand clear of pads, the road and other buildings`, () => {
    const B = T.board, taken = [];
    let props = 0, withProps = 0;
    for (const pid of Object.keys(B.plots)) {
      const s = propSpots(B, pid, BOX, 3, taken);
      if (s.length) withProps++;
      for (const [x, z] of s) {
        props++;
        assert.ok(propClear(B, x, z, pid), `${id} ${pid}: a prop at ${x.toFixed(2)},${z.toFixed(2)} is not clear`);
        for (const [sx, sz] of B.spots) assert.ok(Math.hypot(x - sx, z - sz) >= PAD_GAP, `${id} ${pid}: a prop on a pad`);
        assert.ok(lineDist(x, z, B.road) >= .6, `${id} ${pid}: a prop on the road`);
        const [px, pz] = B.plots[pid], dx = x - px, dz = z - pz;
        assert.ok(!(dx > BOX.x0 && dx < BOX.x1 && dz > BOX.z0 && dz < BOX.z1), `${id} ${pid}: a prop inside its own model`);
        assert.ok(Math.hypot(dx, dz) <= 1.4, `${id} ${pid}: a prop too far from its building to read as its own`);
      }
    }
    // no two props on one spot
    for (let i = 0; i < taken.length; i++) for (let j = i + 1; j < taken.length; j++) assert.ok(Math.hypot(taken[i][0] - taken[j][0], taken[i][1] - taken[j][1]) >= .3, `${id}: two props on one spot`);
    assert.ok(withProps >= Object.keys(B.plots).length * .6, `${id}: ${withProps} of ${Object.keys(B.plots).length} buildings have props`);
    // a crew member by most pads, each off the road and off every other pad
    const ct = [];
    let crews = 0, stacks = 0;
    B.spots.forEach(([sx, sz], i) => {
      const c = crewSpot(B, i, ct);
      if (!c) return;
      crews++;
      assert.ok(lineDist(c[0], c[1], B.road) >= .6, `${id} pad ${i}: crew on the road`);
      B.spots.forEach(([ox, oz], j) => { if (j !== i) assert.ok(Math.hypot(c[0] - ox, c[1] - oz) >= PAD_GAP, `${id} pad ${i}: crew on pad ${j}`); });
      assert.ok(Math.abs(Math.hypot(c[0] - sx, c[1] - sz) - .7) < 1e-9, `${id} pad ${i}: crew beside its own pad`);
      // the stack of shot stands at the crew member's side, off the road and every pad
      const s = besideCrew(B, i, c, ct);
      if (!s) return;
      stacks++;
      assert.ok(Math.abs(Math.hypot(s[0] - c[0], s[1] - c[1]) - .2) < 1e-9, `${id} pad ${i}: the stack is not at the crew's side`);
      assert.ok(lineDist(s[0], s[1], B.road) >= .6, `${id} pad ${i}: stack on the road`);
      B.spots.forEach(([ox, oz], j) => assert.ok(Math.hypot(s[0] - ox, s[1] - oz) >= PAD_GAP, `${id} pad ${i}: stack on pad ${j}`));
    });
    assert.ok(crews >= B.spots.length * .6, `${id}: crew by ${crews} of ${B.spots.length} pads`);
    assert.ok(stacks >= crews * .6, `${id}: a stack by ${stacks} of ${crews} crews`);
    assert.ok(props > 0);
  });
}

test('a walker swings each arm against the leg on its side, and left against right', () => {
  for (let ph = 0; ph < 7; ph += .3) {
    const w = limbSwing(ph);
    assert.ok(Math.abs(w.legL + w.legR) < 1e-9 && Math.abs(w.armL + w.armR) < 1e-9);
    assert.ok(w.legL * w.armL <= 0, 'the left arm goes back as the left leg goes forward');
  }
});
