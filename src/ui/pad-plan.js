/* Gamepad play (Juice and extras part 4): what a controller's buttons and sticks ask for, and which thing on screen a
   push of the stick moves to. No page and no three.js here, so test/gamepad.test.js reads it with a stub pad.
   The standard layout (the browser's "standard" mapping): 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Back,
   9 Start, 12-15 the pad's up, down, left and right; axes 0-1 the left stick, 2-3 the right stick. */
export const PAD = {
  dead: .25,     // a stick inside this is at rest (worn sticks drift)
  push: .55,     // a stick past this is a push toward the next thing, as the pad's arrows are
  first: .38,    // seconds a held push waits before it repeats
  again: .14,    // and then between repeats
  cone: .5,      // cos of the widest angle a move takes a thing at (60 degrees off the push)
  pan: 700,      // screen pixels a second the right stick pans at full tilt
  zoom: 1.2,     // the camera's distance changes by this share a second at full trigger
};
export const NAMES = { 0: 'a', 1: 'b', 2: 'x', 3: 'y', 4: 'lb', 5: 'rb', 8: 'back', 9: 'start' };
const ARROWS = { 12: [0, -1], 13: [0, 1], 14: [-1, 0], 15: [1, 0] };

const val = b => (b == null ? 0 : typeof b === 'number' ? b : b.value || (b.pressed ? 1 : 0));
const held = b => (b == null ? false : typeof b === 'number' ? b > .5 : !!b.pressed || val(b) > .5);
/* A stick's two axes with the dead middle taken out and the rest stretched back to 0-1. */
export function stick(x = 0, y = 0) {
  const m = Math.hypot(x, y);
  if (m < PAD.dead) return [0, 0];
  const k = Math.min(1, (m - PAD.dead) / (1 - PAD.dead)) / m;
  return [x * k, y * k];
}
/* One look at a pad: which buttons are down, the arrows' push, both sticks and the triggers. */
export function readPad(gp) {
  const b = (gp && gp.buttons) || [], ax = (gp && gp.axes) || [];
  const down = {};
  for (const [i, n] of Object.entries(NAMES)) down[n] = held(b[i]);
  let ax0 = 0, ay0 = 0;
  for (const [i, [dx, dy]] of Object.entries(ARROWS)) if (held(b[i])) { ax0 += dx; ay0 += dy; }
  // the triggers zoom by how far they are pulled, LB and RB at full (RT and RB in, LT and LB out)
  const zoom = Math.max(-1, Math.min(1, val(b[7]) - val(b[6]) + (down.rb ? 1 : 0) - (down.lb ? 1 : 0)));
  return { down, arrow: [ax0, ay0], left: stick(ax[0], ax[1]), right: stick(ax[2], ax[3]), zoom };
}

/* Turns looks at a pad into what the player asks for: presses (once per press, on the way down), moves (a push of
   the arrows or the left stick, repeating while held), and the pan and zoom the right stick and triggers hold. */
export class PadState {
  constructor() { this.was = {}; this.dir = null; this.next = 0; }
  step(look, t) {
    const out = { press: [], move: null, pan: look.right, zoom: look.zoom };
    for (const [n, d] of Object.entries(look.down)) { if (d && !this.was[n]) out.press.push(n); this.was[n] = d; }
    // the arrows first, else the left stick when pushed far enough
    let d = null;
    if (look.arrow[0] || look.arrow[1]) d = look.arrow;
    else if (Math.hypot(look.left[0], look.left[1]) >= PAD.push) d = look.left;
    if (!d) { this.dir = null; return out; }
    const m = Math.hypot(d[0], d[1]), u = [d[0] / m, d[1] / m];
    // a new push (or one turned more than 45 degrees) moves at once; a held one repeats
    const fresh = !this.dir || this.dir[0] * u[0] + this.dir[1] * u[1] < Math.SQRT1_2;
    if (fresh) { this.dir = u; this.next = t + PAD.first; out.move = u; }
    else if (t >= this.next) { this.next = t + PAD.again; out.move = this.dir; }
    return out;
  }
}

/* The thing a push in direction dir (a unit vector, screen y down) moves to from point at: the nearest one inside
   the cone round the push, where a thing off to the side counts as farther. Points are { x, y } in screen pixels;
   null when nothing lies that way. */
export function pickToward(at, points, dir) {
  let best = null, score = Infinity;
  for (const p of points) {
    const dx = p.x - at.x, dy = p.y - at.y, d = Math.hypot(dx, dy);
    if (d < 1) continue;
    const c = (dx * dir[0] + dy * dir[1]) / d;
    if (c < PAD.cone) continue;
    const s = d * (1 + 2 * (1 - c));
    if (s < score) { score = s; best = p; }
  }
  return best;
}
/* The point nearest to at (the first place the cursor lands), or null. */
export function nearest(at, points) {
  let best = null, dist = Infinity;
  for (const p of points) { const d = Math.hypot(p.x - at.x, p.y - at.y); if (d < dist) { dist = d; best = p; } }
  return best;
}
