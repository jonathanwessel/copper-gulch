import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAD, stick, readPad, PadState, pickToward, nearest } from '../src/ui/pad-plan.js';

/* A stub pad in the standard layout: 17 buttons and 4 axes, with the named ones down. */
const pad = ({ down = [], axes = [0, 0, 0, 0], lt = 0, rt = 0 } = {}) => ({
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: i === 6 ? lt : i === 7 ? rt : down.includes(i) ? 1 : 0 })),
  axes,
});

test('a stick at rest inside the dead middle reads nothing, and full tilt reads 1', () => {
  assert.deepEqual(stick(.1, -.1), [0, 0]);
  const [x, y] = stick(1, 0); assert.equal(x, 1); assert.equal(y, 0);
  const m = Math.hypot(...stick(.6, .6)); assert.ok(m > .6 && m <= 1);
});

test('readPad names the buttons, the arrows, both sticks and the triggers', () => {
  const r = readPad(pad({ down: [0, 9, 12, 15], axes: [0, 0, 1, 0], lt: .2, rt: 1 }));
  assert.equal(r.down.a, true); assert.equal(r.down.start, true); assert.equal(r.down.b, false);
  assert.deepEqual(r.arrow, [1, -1]);
  assert.deepEqual(r.right, [1, 0]);
  assert.ok(Math.abs(r.zoom - .8) < 1e-9);
  assert.equal(readPad(pad({ rt: 1 })).zoom, 1); // RT zooms in at full, LT out
  assert.equal(readPad(pad({ down: [5] })).zoom, 0); // LB and RB step through the buttons, never zoom
  assert.equal(readPad(pad({ down: [4], lt: 1 })).zoom, -1);
  assert.deepEqual(readPad(null).arrow, [0, 0]); // a pad gone between looks reads as nothing held
});

test('a press counts once, on the way down', () => {
  const s = new PadState();
  assert.deepEqual(s.step(readPad(pad({ down: [0] })), 0).press, ['a']);
  assert.deepEqual(s.step(readPad(pad({ down: [0] })), .1).press, []);
  assert.deepEqual(s.step(readPad(pad()), .2).press, []);
  assert.deepEqual(s.step(readPad(pad({ down: [0, 1] })), .3).press, ['a', 'b']);
});

test('a held push moves at once, waits, then repeats; a turned push moves at once', () => {
  const s = new PadState(), right = readPad(pad({ down: [15] }));
  assert.deepEqual(s.step(right, 0).move, [1, 0]);
  assert.equal(s.step(right, PAD.first - .01).move, null);
  assert.deepEqual(s.step(right, PAD.first).move, [1, 0]);
  assert.equal(s.step(right, PAD.first + PAD.again - .01).move, null);
  assert.deepEqual(s.step(right, PAD.first + PAD.again).move, [1, 0]);
  assert.deepEqual(s.step(readPad(pad({ down: [13] })), PAD.first + PAD.again + .01).move, [0, 1]);
  assert.equal(s.step(readPad(pad()), 2).move, null);
  // the left stick pushes too, once past PAD.push, but a small tilt does not
  assert.equal(new PadState().step(readPad(pad({ axes: [.4, 0, 0, 0] })), 0).move, null);
  assert.ok(new PadState().step(readPad(pad({ axes: [-1, 0, 0, 0] })), 0).move[0] < -.99);
});

test('a push picks the nearest thing that way, and a thing far off the push counts as farther', () => {
  const at = { x: 100, y: 100 }, pts = [{ x: 200, y: 100, id: 'ahead' }, { x: 140, y: 160, id: 'aside' }, { x: 40, y: 100, id: 'behind' }, { x: 100, y: 300, id: 'below' }];
  assert.equal(pickToward(at, pts, [1, 0]).id, 'ahead'); // aside is 72 away but 56 degrees off
  assert.equal(pickToward(at, pts, [-1, 0]).id, 'behind');
  assert.equal(pickToward(at, pts, [0, 1]).id, 'aside');
  assert.equal(pickToward(at, pts, [0, -1]), null); // nothing above
  assert.equal(pickToward(at, [at], [1, 0]), null); // never the thing it stands on
  assert.equal(nearest({ x: 0, y: 0 }, pts).id, 'behind');
  assert.equal(nearest(at, []), null);
});

test('the A hint by a lit button names what it does, from the button itself (Controller hints part 2 item 3)', async () => {
  const { keyWord } = await import('../src/ui/gamepad.js');
  const b = (text, label = '') => ({ textContent: text, getAttribute: k => (k === 'aria-label' ? label : null) });
  assert.equal(keyWord(b('Menu')), 'Menu');
  assert.equal(keyWord(b('  Hold\n waves ')), 'Hold waves');
  assert.equal(keyWord(b('', 'Read aloud')), 'Read aloud');
  assert.equal(keyWord(b('Pick the Lumber Camp and upgrade it to level 3')), 'Press');
  assert.equal(keyWord(b('20+0/s')), 'Press');
  assert.equal(keyWord(null), 'Press');
});
