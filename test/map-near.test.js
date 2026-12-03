// The map shots' near check flipped with timing (found 2026.12.03-1): falls-map-phone read "capital nearer ridge,
// capital nearer falls" in some runs and not others. Both inputs below come from four runs of
// `SHOT_NAMES=falls-map SHOT_SIZES=phone SHOT_TRIALS=1 node tools/shots.js <dir> falls` on 2026.12.03-1, and are the
// same but for the pins the search starts from (left by the frames before the shot). The red one left the Capital's full
// "Ready to build" between Iron Ridge and Silver Falls, nearer both than the Capital.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { trialLabels, trialClash, BADGE_GAP } from '../src/ui/map.js';

const CASES = JSON.parse(fs.readFileSync(new URL('./map-trials-near.json', import.meta.url), 'utf8'));
const run = name => { const { rs, cand, ...o } = JSON.parse(JSON.stringify(CASES[name])); return { o, rs, ...trialLabels(rs, cand, o) }; };

test('near: the same map gives the same labels from either start', () => {
  const a = run('falls-map-phone-red'), b = run('falls-map-phone-green');
  assert.deepEqual([...a.small].sort(), [...b.small].sort(), 'which labels show their name alone');
  for (const r of a.judged) {
    const q = b.judged.find(x => x.id === r.id);
    assert.ok(Math.abs(r.x - q.x) < 1 && Math.abs(r.y - q.y) < 1, r.id + ' lands at ' + r.x.toFixed(0) + ',' + r.y.toFixed(0) + ' and ' + q.x.toFixed(0) + ',' + q.y.toFixed(0));
  }
});

test('near: no label is left on trouble, the Capital nearer another place above all', () => {
  for (const name of Object.keys(CASES)) {
    const { judged, o } = run(name);
    const bad = judged.filter(r => trialClash(r, judged, o.boxes, o.avoid, BADGE_GAP, o.open)).map(r => r.id);
    assert.deepEqual(bad, [], name + ' on trouble');
  }
});

test('near: the Gulch, which needs you, keeps its full label', () => {
  for (const name of Object.keys(CASES)) assert.ok(!run(name).small.has('gulch'), name);
});
