// Clarity fix 8al: the map labels' placement and the label check's luck. The inputs are the labels' trial as the map
// had it in two landscape shots with Radium Springs' card open (`CG.mapui.trial().input`, rounded to 0.1 px), where the
// Gulch, which needed the player, had no label.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { trialLabels, trialClash, BADGE_GAP, spotBadges, onOpenEdge, badgeBox } from '../src/ui/map.js';

const CASES = JSON.parse(fs.readFileSync(new URL('./map-trials-8al.json', import.meta.url), 'utf8'));
const copy = o => JSON.parse(JSON.stringify(o));
const onTrouble = (rs, judged, o) => judged.map((r, i) => i).filter(i => trialClash(judged[i], judged, o.boxes, o.avoid, BADGE_GAP, o.open)).map(i => rs[i].id);

for (const [name, input] of Object.entries(CASES)) {
  test('8al: ' + name + ': every label that is fighting or needs you has a place, and the frames after the search draw what it judged', () => {
    const { rs, cand, ...opts } = copy(input), o = copy(opts);
    const { small, pins, judged } = trialLabels(rs, cand, o);
    const bad = onTrouble(rs, judged, o);
    assert.deepEqual(bad.filter(id => rs.find(r => r.id === id).rank >= 2), [], 'loud labels on trouble: ' + bad.join());
    // the frames between searches place the labels at the sizes and pins it found, and land where it judged them
    for (let f = 0; f < 4; f++) {
      const next = trialLabels(rs, cand, { ...o, keep: small, pins });
      assert.deepEqual(next.judged.map(r => [r.id, r.side, Math.round(r.x), Math.round(r.y)]), judged.map(r => [r.id, r.side, Math.round(r.x), Math.round(r.y)]), 'frame ' + f);
    }
  });
}

test('8al: the next search starts from the last pins and lands where the last one did, and drops pins that do not help', () => {
  for (const input of Object.values(CASES)) {
    const { rs, cand, ...opts } = copy(input), o = copy(opts);
    const one = trialLabels(rs, cand, o), two = trialLabels(rs, cand, { ...o, pins: one.pins });
    assert.deepEqual(two.judged.map(r => [r.id, r.side]), one.judged.map(r => [r.id, r.side]));
    assert.deepEqual(two.pins, one.pins);
    // a pin that sends a label onto trouble goes at the next search
    const worse = trialLabels(rs, cand, { ...copy(opts), pins: { ...one.pins, capital: 'right' } });
    assert.ok(!onTrouble(rs, worse.judged, o).some(id => rs.find(r => r.id === id).rank >= 2));
  }
});

test('8al: the Gulch keeps a label in radium-sight, where a quieter countdown gives way', () => {
  const { rs, cand, ...opts } = copy(CASES['radium-sight-land']), o = copy(opts);
  const { judged } = trialLabels(rs, cand, o);
  const bad = onTrouble(rs, judged, o);
  assert.ok(!bad.includes('gulch'), 'the Gulch on trouble');
  for (const id of bad) assert.ok(rs.find(r => r.id === id).rank < 3, id + ' is as loud as the Gulch');
});

test('8al: the placer never sets a label on the open place past its corner when another spot is free', () => {
  // place a has places all round it (b's middle above it, c and d beside it) and the open place below it
  const boxes = { a: { l: 100, t: 100, r: 200, b: 200, x: 150, y: 150 }, b: { l: 60, t: 20, r: 240, b: 96, x: 150, y: 80 }, c: { l: 0, t: 100, r: 98, b: 200, x: 49, y: 150 }, d: { l: 202, t: 100, r: 300, b: 200, x: 251, y: 150 }, open: { l: 60, t: 212, r: 240, b: 400, x: 150, y: 330 } };
  const place = open => { const rs = [{ id: 'a', x: 150, y: 98, w: 90, h: 30 }]; spotBadges(rs, boxes, { W: 800, H: 800, open, last: {} }); return onOpenEdge(badgeBox(rs[0]), boxes.open); };
  assert.equal(place(null), true, 'with no open place its cheapest spot is on that box (the test reads the open rule)');
  assert.equal(place('open'), false);
});
