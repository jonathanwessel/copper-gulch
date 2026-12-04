// The map label placer gives the same labels from any start (box of 2026.12.03-2). Three times a search's own history
// decided what the screen drew (8al, 8au, the near check): the search kept its last pins and sides across a change of
// state, so falls-map-phone shrank the Capital alone after some maps and the Gulch, Iron Ridge and Sandy Bend after
// others. The map now runs trialStep, which starts any new input from no pins and no sides and searches again from its
// own result until it repeats. Seen red with the reset in trialStep taken out (the state of the map before carried over).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { settleTrial, trialStep, trialLabels, trialClash, trialScore, BADGE_GAP } from '../src/ui/map.js';

const dir = new URL('./', import.meta.url);
const CAPS = [];
for (const f of fs.readdirSync(dir).filter(f => /^map-trial.*\.json$/.test(f))) {
  const j = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
  if (j.rs) CAPS.push([f, j]); else for (const [k, v] of Object.entries(j)) CAPS.push([f + ':' + k, v]);
}
// a captured input as the map hands it to trialStep (the pins, sides and keep it carried are the old search's history)
const parts = input => { const { rs, cand, sides, pins, keep, ...o } = JSON.parse(JSON.stringify(input)); return { rs, cand, o }; };
const shape = r => ({ small: [...r.small].sort(), at: r.judged.map(x => [x.id, x.side, Math.round(x.x), Math.round(x.y)]) });

test('placer: every captured map settles to the same labels after any other map', () => {
  const fresh = CAPS.map(([, input]) => { const { rs, cand, o } = parts(input); return shape(settleTrial(rs, cand, o)); });
  // each capture after the two captures listed next to it (every pair took 43 s)
  for (let a = 0; a < CAPS.length; a++) for (const b of [(a + 1) % CAPS.length, (a + 2) % CAPS.length]) {
    // the map showed capture b first and settled there, then capture a's state came
    const st = {};
    { const { rs, cand, o } = parts(CAPS[b][1]); settleTrial(rs, cand, o, st); }
    const { rs, cand, o } = parts(CAPS[a][1]);
    assert.deepEqual(shape(settleTrial(rs, cand, o, st)), fresh[a], CAPS[a][0] + ' after ' + CAPS[b][0]);
  }
});

test('placer: the three falls-map-phone captures settle alike, the Capital alone giving way, nothing on trouble', () => {
  const names = ['map-trials-near.json:falls-map-phone-red', 'map-trials-near.json:falls-map-phone-green', 'map-trials-8av2.json:falls-map-phone-8az.png'];
  const got = names.map(n => { const { rs, cand, o } = parts(CAPS.find(c => c[0] === n)[1]); return { o, r: settleTrial(rs, cand, o) }; });
  for (const { r } of got) assert.deepEqual([...r.small], ['capital']);
  for (const { o, r } of got) assert.deepEqual(r.judged.filter(x => trialClash(x, r.judged, o.boxes, o.avoid, BADGE_GAP, o.open)).map(x => x.id), []);
  assert.deepEqual(shape(got[1].r), shape(got[0].r));
});

test('placer: once settled, the frames between searches draw what the last search judged, and no search runs', () => {
  for (const [name, input] of CAPS) {
    const { rs, cand, o } = parts(input), st = {};
    const r = settleTrial(rs, cand, o, st);
    assert.ok(st.done && st.n <= 40, name + ' settles in ' + st.n + ' searches');
    for (let f = 0; f < 3; f++) {
      const k = trialLabels(rs, cand, { ...o, sides: { ...st.sides }, keep: r.small, pins: r.pins });
      assert.deepEqual(k.judged.map(x => [x.id, Math.round(x.x), Math.round(x.y)]), r.judged.map(x => [x.id, Math.round(x.x), Math.round(x.y)]), name + ' frame ' + f);
    }
    // the same input again: the key holds, so the map does not search (trialStep would start from the same state)
    const n = st.n; trialStep(st, rs, cand, o);
    assert.ok(st.n === n + 1 && st.done, name + ' a repeat search stays settled');
  }
});

// radium-map-land in the 2026.12.03 shots of this build, before the restarts: from no pins the Mesa (fighting) and the
// Capital lay on trouble, and the Mesa hid. Seen red with the restarts in trialStep taken out.
test('placer: no captured map leaves a label that is fighting or needs you on trouble', () => {
  for (const [name, input] of CAPS) {
    const { rs, cand, o } = parts(input);
    if (!cand.length) continue;
    const r = settleTrial(rs, cand, o), { loud } = trialScore(rs, cand, o, r);
    assert.deepEqual(loud.map(i => rs[i].id), [], name);
  }
});

// smoke's home map at phone size on 2026.12.03-3, before the restarts took quiet labels: from no pins the locked Thunder
// Mesa's name lay on trouble and, on screen, nearer the Capital than its own lot (smoke's near check). Seen red with the
// restarts limited to loud labels.
test('placer: smoke home map at phone size leaves no label on trouble or nearer another place', () => {
  const { rs, cand, o } = parts(JSON.parse(fs.readFileSync(new URL('./map-trials-start.json', import.meta.url), 'utf8'))['smoke-map-phone']);
  for (const c of [cand, []]) {
    // and with nothing crowded (no label may shrink), as smoke met it: the map searches then too
    const r = settleTrial(rs, c, o), s = trialScore(rs, c, o, r);
    assert.deepEqual({ bad: s.bad.map(i => rs[i].id), near: s.near.map(i => rs[i].id) }, { bad: [], near: [] }, 'cand ' + c);
  }
});

// The map keeps a settled placing while its input stands (the map's perf headroom, 2026-12-04): the placing took most of
// the map frame's script with the map standing still. That holds only if a placing is the same exactly from the same
// input and leaves its input as it found it. Seen red with a placing that moved a label a tenth of a pixel on each call.
test('placer: a settled placing is the same exactly from the same input, and leaves the input as it was', () => {
  for (const [name, input] of CAPS) {
    const { rs, cand, o } = parts(input), st = {};
    const r = settleTrial(rs, cand, o, st);
    const args = () => JSON.parse(JSON.stringify({ rs, cand, o: { ...o, sides: { ...st.sides }, keep: [...r.small], pins: r.pins } }));
    const run = a => { const k = trialLabels(a.rs, a.cand, { ...a.o, keep: new Set(a.o.keep) }); return JSON.parse(JSON.stringify({ small: [...k.small].sort(), pins: k.pins, trial: k.trial, judged: k.judged })); };
    const a = args(), before = JSON.stringify(a), one = run(a);
    assert.equal(JSON.stringify(a), before, name + ' the placing changed its input');
    assert.deepEqual(run(args()), one, name + ' a second placing differs');
  }
});
