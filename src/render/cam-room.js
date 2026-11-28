/* How far the town camera may go round its town, and round a selected thing while its card is open (no three.js here,
   so the tests can run it). r: the room round the town's middle; a selection gets more room the farther the camera
   has stepped back, so a tall pick card never hides its tower (clarity fix 8ab: the Frost Lens under its fork card on
   a phone, 5.8 units round it). Returns { lx, hx, lz, hz }. */
export function camRoom(cx, cz, r, keepAt, dist, homeDist) {
  if (!keepAt) return { lx: cx - r, hx: cx + r, lz: cz - r * .8, hz: cz + r * .8 };
  const kr = r * Math.max(1, dist / (homeDist || dist)) * 1.25;
  return { lx: Math.min(cx - r, keepAt.x - kr), hx: Math.max(cx + r, keepAt.x + kr), lz: Math.min(cz - r * .8, keepAt.z - kr), hz: Math.max(cz + r * .8, keepAt.z + kr) };
}
