// The sun's shadow box (Sharper part 3d): the home view keeps the full box, a closer view gets a smaller one that always
// holds the ground it sees (with room for tall things), its edges land on whole texels of a 1024 map, and the same view
// gives the same box. The view's corners in the sun's frame are worked out in town-view.js, which smoke reads.
import test from 'node:test';
import assert from 'node:assert/strict';
import { shadowBox, sameBox, SHADOW } from '../src/render/shadow-plan.js';

const holds = (b, x0, y0, x1, y1) => b.x - b.half <= x0 - SHADOW.spare + 1e-9 && b.x + b.half >= x1 + SHADOW.spare - 1e-9
  && b.y - b.half <= y0 - SHADOW.spare + 1e-9 && b.y + b.half >= y1 + SHADOW.spare - 1e-9;

test('the home view keeps the full box', () => {
  // the Falls' home view on a phone spans about 29 by 21 units in the sun's frame (tools/ground-look.js, 2026-12-12)
  assert.deepEqual(shadowBox(-14.5, -10.5, 14.5, 10.5), { x: 0, y: 0, half: 12 });
  assert.deepEqual(shadowBox(NaN, 0, 1, 1), { x: 0, y: 0, half: 12 });
});

test('a close view gets a smaller box that holds what it sees', () => {
  // a phone zoomed in to 9 units away (about half the home view's distance) sees about 10 by 7 units
  const b = shadowBox(3, -2, 13, 5);
  assert.ok(b.half < SHADOW.full / 1.4, 'half ' + b.half);
  assert.ok(holds(b, 3, -2, 13, 5));
});

test('every box holds its view, never grows past the full one, and lands on whole texels', () => {
  let s = 7;
  const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < 5000; i++) {
    const w = .5 + R() * 30, h = .5 + R() * 30, x0 = (R() - .5) * 30, y0 = (R() - .5) * 30, b = shadowBox(x0, y0, x0 + w, y0 + h);
    assert.ok(b.half <= SHADOW.full);
    if (b.half < SHADOW.full) {
      assert.ok(holds(b, x0, y0, x0 + w, y0 + h), JSON.stringify({ x0, y0, w, h, b }));
      const texel = 2 * b.half / 1024, k = (b.x - b.half) / texel;
      assert.ok(Math.abs(k - Math.round(k)) < 1e-6, 'edge off the texel grid ' + k);
    }
  }
});

test('the same view gives the same box, and a small pan keeps it', () => {
  const a = shadowBox(2, 1, 11, 8), b = shadowBox(2, 1, 11, 8);
  assert.ok(sameBox(a, b));
  // a pan of a hundredth of a unit (a frame of a slow drag) keeps the box in nearly every view
  let kept = 0, n = 0;
  for (let x = 0; x < 10; x += .37) for (let w = 5; w < 12; w += .9) { n++; if (sameBox(shadowBox(x, 1, x + w, 7), shadowBox(x + .01, 1, x + w + .01, 7))) kept++; }
  assert.ok(kept / n > .95, 'kept ' + kept + ' of ' + n);
});
