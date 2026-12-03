// Clarity fix 8au: a map label nearer another place than its own reads as that place's name. A board turned on the ring
// fills only part of its box on screen, so nearness is judged by each place's outline (its hull on screen).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { polyGap, placeGap, gapTo } from '../src/ui/map.js';

test('8au: the gap from a label to an outline', () => {
  const a = { l: 0, t: 0, r: 10, b: 10 };
  assert.equal(polyGap(a, [[20, 0], [30, 0], [30, 10], [20, 10]]), 10, 'beside');
  assert.equal(polyGap(a, [[5, 5], [30, 0], [30, 10]]), 0, 'a corner inside the label');
  assert.equal(polyGap(a, [[-5, -5], [20, -5], [20, 20], [-5, 20]]), 0, 'the label inside the outline');
  assert.equal(polyGap(a, [[-5, 15], [5, -5], [15, 15]]), 0, 'edges crossing');
  assert.ok(Math.abs(polyGap(a, [[20, 20], [30, 20], [25, 30]]) - Math.hypot(10, 10)) < 1e-9, 'corner to corner');
});

test('8au: a turned board is far by its outline while its box touches the label', () => {
  // a diamond (a square board turned 45 degrees) whose box reaches the label's corner
  const label = { l: 0, t: 0, r: 40, b: 20 }, q = { l: 40, t: 20, r: 140, b: 120, x: 90, y: 70, hull: [[90, 20], [140, 70], [90, 120], [40, 70]] };
  assert.equal(gapTo(label, q), 0);
  assert.ok(placeGap(label, q) > 30);
  // a place with no outline is judged by its box
  const { hull, ...box } = q;
  assert.equal(placeGap(label, box), 0);
});

// Map shots of the 8au build (`SHOT_TRIALS=1 node tools/shots.js`, rounded to 0.1 px). On the last release's placer 26
// of 72 map shots had a label nearer another place's outline than its own (`node tools/near-probe.js` with its map.js),
// these nine among them; on this one none does, once the open place's label and quiet labels with a card open hide there.
import fs from 'node:fs';
import { trialLabels, badgeBox, nearerOther, trialClash, BADGE_GAP } from '../src/ui/map.js';
const CASES = JSON.parse(fs.readFileSync(new URL('./map-trials-8au.json', import.meta.url), 'utf8'));
for (const [name, input] of Object.entries(CASES)) {
  test('8au: ' + name + ': no label shown nearer another place than its own', () => {
    const { rs, cand, ...o } = JSON.parse(JSON.stringify(input)), rank = Object.fromEntries(rs.map(r => [r.id, r.rank]));
    const { judged } = trialLabels(rs, cand, o), near = [];
    for (const r of judged) {
      const me = badgeBox(r);
      const on = Object.entries(o.boxes).filter(([id, q]) => id !== r.id && q && q.hull && q.r > 0 && q.l < o.W && q.b > 0 && q.t < o.H && nearerOther(me, o.boxes[r.id], q));
      if (on.length && !(o.open && (r.id === o.open || rank[r.id] <= 1))) near.push(r.id + ' nearer ' + on.map(([id]) => id).join());
    }
    assert.deepEqual(near, []);
    assert.ok(Object.values(o.boxes).filter(Boolean).every(q => q.hull && q.hull.length >= 3), 'every place has its outline');
  });
}

test('8au: a label lying on two places reads as the one it covers more', () => {
  const own = { l: 0, t: 0, r: 100, b: 100, x: 50, y: 50, hull: [[0, 0], [100, 0], [100, 100], [0, 100]] };
  const other = { l: 90, t: 0, r: 300, b: 100, x: 200, y: 50, hull: [[90, 0], [300, 0], [300, 100], [90, 100]] };
  assert.equal(nearerOther({ l: 60, t: 40, r: 120, b: 60 }, own, other), false, 'more on its own');
  assert.equal(nearerOther({ l: 80, t: 40, r: 200, b: 60 }, own, other), true, 'more on the other (glowrock-map-desk: Thunder Mesa on the Gulch)');
});

// radium-map-land on the 8au build as a search met it, starting from the last search's pin (the Gulch's label left):
// the search left Silver Falls on trouble and the frames drew the last pin it tried, not the ones it kept, so the Falls,
// which needs you, hid in two of four shots runs
test('8au: a search from the last pins draws what it judged, and a louder label keeps its room', () => {
  const input = JSON.parse(fs.readFileSync(new URL('./map-trial-8au-pins.json', import.meta.url), 'utf8'));
  const { rs, cand, ...o } = JSON.parse(JSON.stringify(input));
  assert.ok(o.pins && Object.keys(o.pins).length, 'the state starts from pins');
  const one = trialLabels(rs, cand, o);
  const bad = j => j.map((r, i) => i).filter(i => trialClash(j[i], j, o.boxes, o.avoid, BADGE_GAP, o.open)).map(i => rs[i].id);
  assert.ok(!bad(one.judged).includes('falls'), 'Silver Falls on trouble: ' + bad(one.judged));
  const next = trialLabels(rs, cand, { ...o, keep: one.small, pins: one.pins });
  assert.deepEqual(next.judged.map(r => [r.id, Math.round(r.x), Math.round(r.y)]), one.judged.map(r => [r.id, Math.round(r.x), Math.round(r.y)]));
});
