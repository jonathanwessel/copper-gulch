/* The boss's entrance (M7, Juice and extras part 2), with no three.js so node tests read it (camera.js draws it).
   When a boss comes out of its entrance, the camera leans toward it: it eases a share of the way toward putting the
   boss in the middle of the free part of the screen (between the top bar and the goods strip) and a little closer, over
   LEAN.in seconds, holds, and eases back over LEAN.out, LEAN.t seconds in all. The lean is drawn over the camera's own
   state and never changes it, so when it ends the view is where the player left it. Anything else that moves the camera
   (a drag, a pinch, the wheel, a card, a tip's slide, a pause) hands the camera back at once: the view stays where the
   lean had it and the lean stops (settle in camera.js), so nothing jumps. Calm motion: no lean.
   First shots (2026.12.09-1): leaning toward the camera's own middle, a phone's wagon came out under the boss bar and
   the zoom pushed it higher, so the lean aims at the free part's middle. */
// seconds: the whole lean, its ease in and its ease out; the share of the way, at most `reach` times the camera's
// distance (a phone looks from about 25 units, so a cap in units left its wagon under the bar: the probe of
// 2026.12.09-1 read it at 222 px against the bar's foot at 228 with a cap of 5); how much closer (a share of the distance)
export const LEAN = { t: 3.2, in: .8, out: 1, share: .75, reach: .35, closer: .15 };
const ease = k => k * k * (3 - 2 * k);
/* How far the lean is (0 to 1), age seconds in: eases in, holds, eases out; 0 before it and after it. */
export function leanK(age) {
  if (!(age >= 0) || age >= LEAN.t) return 0;
  return ease(Math.min(1, age / LEAN.in, (LEAN.t - age) / LEAN.out));
}
/* The age that starts the ease out at the lean's height now: the boss fell or went out of sight, so the lean heads home
   at once without a jump (its height stays where it was). */
export function leanOut(age) {
  if (!(age >= 0) || age >= LEAN.t) return age;
  const raw = Math.min(1, age / LEAN.in, (LEAN.t - age) / LEAN.out);
  return Math.max(age, LEAN.t - LEAN.out * raw);
}
/* The drawn camera state for camera state c leaning k of the way toward world point p ({ x, z }). m: the ground under
   the free part's middle less the camera's own middle, at c's distance (the camera puts p there when its middle is
   p - m); it shrinks with the camera's distance as the lean closes in. */
export function leanPose(c, p, k, out = {}, m = null) {
  const s = 1 - LEAN.closer * k, mx = m ? m.x * s : 0, mz = m ? m.z * s : 0;
  let dx = (p.x - mx - c.x) * LEAN.share, dz = (p.z - mz - c.z) * LEAN.share;
  const d = Math.hypot(dx, dz);
  const most = LEAN.reach * c.dist;
  if (d > most) { dx *= most / d; dz *= most / d; }
  out.x = c.x + dx * k; out.z = c.z + dz * k; out.yaw = c.yaw; out.pitch = c.pitch; out.dist = c.dist * s;
  return out;
}
