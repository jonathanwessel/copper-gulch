// The vehicle bosses' pictures show the model the road shows (Sharper buildings and people part 3a, PLAN.md M7): the
// war wagon's picture had a cream canvas cover over a wooden body while the road drew a dark iron wagon, so the boss bar
// named one thing and showed another. The models changed with it (src/assets/models/units.js; judged on the contact
// sheet, `node tools/sheet.js <dir> foes`, by the fresh-eyes reader); this pins the pictures to the models' parts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FOE_ART } from '../src/art/foes.js';

// how many pixels of each letter a picture has in rows [y0, y1) and columns [x0, x1)
function count(kind, y0 = 0, y1 = 12, x0 = 0, x1 = 12) {
  const n = {};
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const c = FOE_ART[kind][y][x]; if (c !== '.') n[c] = (n[c] || 0) + 1; }
  return n;
}
const top = n => Object.entries(n).sort((a, b) => b[1] - a[1])[0][0];

test('the war wagon picture: a pale iron cover over a plated body, with a horse in front', () => {
  assert.equal(top(count('wagon', 0, 4, 0, 8)), 'l', 'its cover is pale steel like the model, not a cream canvas');
  assert.ok(!count('wagon').c, 'no cream canvas');
  assert.ok((count('wagon', 0, 12, 8, 12).n || 0) >= 12, 'a brown horse at its front');
  assert.equal(top(count('wagon', 4, 7, 0, 8)), 'g', 'its body is iron');
});

test('the armored train picture: a near-black engine with a dark smokebox face, a stack, a brass dome and red drive wheels', () => {
  assert.ok(FOE_ART.train.slice(3, 6).every(r => 'kol'.includes(r[0])) && FOE_ART.train[4][0] === 'l', 'a dark smokebox face with a pale door at its front');
  assert.equal(top(count('train', 3, 6, 1, 7)), 'o', 'its boiler near-black like the model, not gray');
  assert.ok(count('train', 0, 3).p, 'a brass dome on top');
  assert.ok((count('train', 7, 11).r || 0) >= 8, 'red drive wheels');
  assert.ok(!count('train').y || count('train').y === 1, 'one headlamp, no yellow stripe the model does not have');
});

test('the steamer picture: twin stacks, a pilot house and a red paddle drum at its side', () => {
  assert.equal(FOE_ART.steamer[1].split('o').length - 1, 2, 'two stacks');
  assert.ok(count('steamer', 0, 3).c, 'a pale pilot house');
  assert.ok((count('steamer', 4, 9, 2, 9).r || 0) >= 14, 'a red paddle drum in the middle of its side');
  assert.ok((count('steamer', 5, 8, 3, 8).k || 0) >= 4, 'with dark spokes, so it reads as a wheel and not a box');
});
