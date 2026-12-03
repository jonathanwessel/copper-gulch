// Clarity fixes 8av2 and 8az: a louder map label keeps its full size where it fits on any side, and a place's cover is
// judged by its outline as smoke measures it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { placeShare, coverShare, trialLabels, trialClash, BADGE_GAP } from '../src/ui/map.js';

test('8av2: a label in the empty corner of a turned board covers none of it', () => {
  const q = { l: 40, t: 20, r: 140, b: 120, x: 90, y: 70, hull: [[90, 20], [140, 70], [90, 120], [40, 70]] };
  const corner = { l: 40, t: 20, r: 60, b: 40 };
  assert.ok(coverShare(corner, q) > .03, 'by box it covers a corner');
  assert.equal(placeShare(corner, q), 0, 'by outline it covers nothing');
  const { hull, ...box } = q;
  assert.equal(placeShare(corner, box), coverShare(corner, box), 'a place with no outline is judged by its box');
  assert.ok(Math.abs(placeShare({ l: 40, t: 20, r: 140, b: 120 }, q) - 1) < 1e-9, 'all of it');
});

// Map shots of the last release (2026.12.02-7) with `SHOT_TRIALS=1 node tools/shots.js <dir> mesa`, rounded to 0.1 px
const CASES = JSON.parse(fs.readFileSync(new URL('./map-trials-8av2.json', import.meta.url), 'utf8'));
const run = name => { const { rs, cand, ...o } = JSON.parse(JSON.stringify(CASES[name])); return { o, rs, ...trialLabels(rs, cand, o) }; };

test('8av2: mesa-map-desk: a fighting Silver Falls keeps its full label, which fits over its far side', () => {
  const { small, judged, o } = run('mesa-map-desk.png');
  assert.ok(!small.has('falls'), 'Silver Falls shows its name alone: ' + [...small]);
  const f = judged.find(r => r.id === 'falls');
  assert.ok(!trialClash(f, judged, o.boxes, o.avoid, BADGE_GAP, o.open), 'and lands on no trouble');
});

// falls-map-phone of this build (the Capital's label its name alone): on the last release's placer the Capital and Iron
// Ridge lay nearer other places and Silver Falls' label was on trouble (it hid)
test('8az: falls-map-phone: every label finds a spot, and the Ridge, Pine Hollow and the Gulch keep their full labels', () => {
  const { small, judged, o } = run('falls-map-phone-8az.png');
  const bad = judged.filter(r => trialClash(r, judged, o.boxes, o.avoid, BADGE_GAP, o.open)).map(r => r.id);
  assert.deepEqual(bad, [], 'on trouble');
  for (const id of ['ridge', 'pinehollow', 'gulch']) assert.ok(!small.has(id), id + ' shows its name alone');
});

test('8av2: a louder label that grows adds no trouble to the others', () => {
  for (const name of Object.keys(CASES)) {
    const { judged, o, rs, small } = run(name);
    const open = judged.find(r => r.id === o.open);
    if (open) assert.ok(!trialClash(open, judged, o.boxes, o.avoid, BADGE_GAP, o.open), name + ': the open place\'s label on trouble');
    for (const r of judged) if (!small.has(r.id) && rs.find(x => x.id === r.id).rank >= 2 && r.id !== o.open) assert.ok(!trialClash(r, judged, o.boxes, o.avoid, BADGE_GAP, o.open), name + ': ' + r.id + ' full and on trouble');
  }
});
