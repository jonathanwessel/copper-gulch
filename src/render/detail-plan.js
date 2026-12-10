/* The close-up detail (Sharper buildings and people, part 2): when the camera comes in close, the town shows more of
   itself (small props round each building with a lamp post, a crew member and a
   stack of shot by each tower, and townsfolk with arms, legs, hat brims and tools that swing as they walk). Plain
   geometry with no three.js, so `node --test` checks every board: no prop stands on a pad, the road, a building, the
   vault, the river or an entrance, and the switch between the far and the close look never flickers. The models are
   in src/render/detail.js. */
import { lineDist, PAD_GAP, PLOT_GAP } from './life-plan.js';

// the close look shows below NEAR_IN and goes again past NEAR_OUT (camera distance, world units): a phone's home view
// looks from about 19 to 25, a pinch on one building from 6 to 9, so the gap between the two keeps it from flickering
// while a pinch rests near the line
export const NEAR_IN = 12, NEAR_OUT = 13.5;
/* Whether the close look shows this frame: prev is last frame's answer. The low tier (weak phones) never draws it. */
export function nearNow(prev, dist, tier) {
  if (tier === 'low' || !(dist > 0)) return false;
  return prev ? dist < NEAR_OUT : dist < NEAR_IN;
}

const ROAD_GAP = .62;  // a prop keeps this far from the road's middle (the road is 1 wide, and a raider walks on it)
const PROP_GAP = .32;  // two props keep this far apart
const MODEL_GAP = .07; // a prop keeps this far outside its own building's model
const REACH = 1.32;    // and no farther than this from its plot's middle, so it reads as that building's

/* Is a point clear for a prop on board B? own: the plot it belongs to (its own square is allowed outside the model). */
export function propClear(B, x, z, own = null) {
  for (const [sx, sz] of B.spots || []) if (Math.hypot(x - sx, z - sz) < PAD_GAP) return false;
  for (const [id, [px, pz]] of Object.entries(B.plots)) if (id !== own && Math.abs(x - px) < PLOT_GAP && Math.abs(z - pz) < PLOT_GAP) return false;
  if (Math.hypot(x - B.vault[0], z - B.vault[1]) < 1.05) return false;
  if (lineDist(x, z, B.road) < ROAD_GAP) return false;
  if (B.river && lineDist(x, z, B.river.path.concat([B.vault])) < (B.river.width || 1.1) * .5 + .35) return false;
  for (const e of [B.entrance, B.river && B.river.entrance].filter(Boolean)) if (Math.abs(x - e.mouth[0]) < e.width / 2 + .6 && z < e.mouth[1] + 1.2) return false;
  if (B.airfield && Math.hypot(x - B.airfield.at[0], z - B.airfield.at[1]) < 2) return false;
  return true;
}

// where round a plot a prop may go, nearest the model first: the sides and the back corners, never the front's middle
// (the door, where the townsfolk walk in)
const AROUND = [[1, .35], [-1, .35], [1, -.4], [-1, -.4], [.75, .95], [-.75, .95], [.6, -1], [-.6, -1], [1, .9], [-1, .9]];
/* Up to n spots for props round plot id: [x, z, turn]. box: the model's reach from the plot's middle { x0, x1, z0, z1 }
   (x0 and z0 negative). taken: spots already used on the board (other buildings' props), added to as it goes. */
export function propSpots(B, id, box, n = 3, taken = []) {
  const [px, pz] = B.plots[id], out = [];
  for (const [sx, sz] of AROUND) {
    if (out.length >= n) break;
    // just outside the model on that side, then a step farther if that is not clear
    for (const step of [0, .14, .28]) {
      const out1 = MODEL_GAP + .12 + step; // the gap past the model's edge, plus the prop's own half width
      // a side spot stands past the model's left or right edge; a front or back spot past its front or back edge
      const side = Math.abs(sx) > .9;
      const dx = side ? (sx > 0 ? box.x1 + out1 : box.x0 - out1) : sx * .75;
      const dz = side ? sz * .55 : (sz > 0 ? box.z1 + out1 : box.z0 - out1);
      const x = px + dx, z = pz + dz;
      if (Math.hypot(dx, dz) > REACH) break;
      // a prop beside the model (not in front of or behind it) must stand outside the model's own box
      const inside = dx > box.x0 - MODEL_GAP && dx < box.x1 + MODEL_GAP && dz > box.z0 - MODEL_GAP && dz < box.z1 + MODEL_GAP;
      if (inside || !propClear(B, x, z, id)) continue;
      if (taken.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < PROP_GAP)) continue;
      const p = [x, z, Math.atan2(dx, dz)];
      out.push(p); taken.push(p);
      break;
    }
  }
  return out;
}

/* Where a tower's crew member stands beside pad i: on the side away from the road, at the footing's edge, or null
   when nothing there is clear. [x, z, turn toward the tower]. */
export function crewSpot(B, i, taken = []) {
  const [sx, sz] = B.spots[i];
  // the way from the road to the pad: the crew stands behind the tower, out of the raiders' way
  let best = null;
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2, r = .7, x = sx + Math.cos(a) * r, z = sz + Math.sin(a) * r;
    const road = lineDist(x, z, B.road);
    if (road < ROAD_GAP + .05) continue;
    let ok = true;
    for (const [ox, oz] of B.spots) if ((ox !== sx || oz !== sz) && Math.hypot(x - ox, z - oz) < PAD_GAP) { ok = false; break; }
    if (!ok) continue;
    for (const [px, pz] of Object.values(B.plots)) if (Math.abs(x - px) < PLOT_GAP && Math.abs(z - pz) < PLOT_GAP) { ok = false; break; }
    if (!ok || Math.hypot(x - B.vault[0], z - B.vault[1]) < 1.05) continue;
    if (B.river && lineDist(x, z, B.river.path) < (B.river.width || 1.1) * .5 + .3) continue;
    if (taken.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < PROP_GAP)) continue;
    // the camera looks from +z: a spot toward it (z larger) shows the crew in front of the tower, not hidden behind it
    const score = road + (z - sz) * .4;
    if (!best || score > best.score) best = { x, z, score, turn: Math.atan2(sx - x, sz - z) };
  }
  if (!best) return null;
  const p = [best.x, best.z, best.turn]; taken.push(p);
  return p;
}

/* Where a tower's stack of shot stands: at its crew member's side (c, from crewSpot), on whichever side is clear, or
   null. [x, z, turn]. */
export function besideCrew(B, i, c, taken = []) {
  const [sx, sz] = B.spots[i], ax = c[0] - sx, az = c[1] - sz, L = Math.hypot(ax, az) || 1;
  for (const s of [1, -1]) {
    const x = c[0] + (-az / L) * .2 * s, z = c[1] + (ax / L) * .2 * s;
    if (lineDist(x, z, B.road) < ROAD_GAP) continue;
    if (B.spots.some(([ox, oz]) => Math.hypot(x - ox, z - oz) < PAD_GAP)) continue;
    if (Object.values(B.plots).some(([px, pz]) => Math.abs(x - px) < PLOT_GAP && Math.abs(z - pz) < PLOT_GAP)) continue;
    if (Math.hypot(x - B.vault[0], z - B.vault[1]) < 1.05) continue;
    if (B.river && lineDist(x, z, B.river.path) < (B.river.width || 1.1) * .5 + .3) continue;
    if (taken.some(t => t !== c && Math.hypot(x - t[0], z - t[1]) < PROP_GAP)) continue;
    const p = [x, z, c[2]]; taken.push(p);
    return p;
  }
  return null;
}

/* A walker's limbs: how far each arm and leg swings (radians) at walk phase ph. Arms swing against the legs. */
export function limbSwing(ph, amp = .55) {
  const s = Math.sin(ph) * amp;
  return { legL: s, legR: -s, armL: -s * .8, armR: s * .8 };
}
