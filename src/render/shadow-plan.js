/* The sun's shadow box in a town (Sharper part 3d), with no three.js so node tests read it (town-view.js draws it).
   The med tier's shadow map is 1024 texels across a 24-unit box round the board: at the home view a texel is about a
   pixel, but zoomed in to the closest view a texel covered three, and rock, fence and tower shadows drew as stairs
   (fresh-eyes read of 2026.11.22-12, and the probe of 2026-12-12, `tools/ground-look.js`). A 2048 map fixed it
   everywhere but cost 3.5 ms on every frame that redraws the shadows (falls-empire, A/B in one page), so the map stays
   1024 and, once the camera is closer than the home view, its box shrinks round the ground the camera sees.
   The box steps in sizes of the full box over 1.2^n and its middle snaps to a sixteenth of its own width (64 texels),
   so a still camera keeps one box and redraws nothing, a pan inside the box keeps it, and when it moves the texels
   land where they were (no shimmer on a shadow's edge). A box never grows past the full one: the home view draws as
   before. Every point is in the sun's own frame (x and y across the light, the board's middle at 0, 0). */
export const SHADOW = { full: 12, step: 1.2, most: 5, spare: 2 };

/* The box for a view whose ground (the four corners of the screen on the ground, and anything tall up to `spare`
   units round them) spans x0..x1 and y0..y1 in the sun's frame: { x, y, half } (its middle and half its width), the
   full box when the view needs it. */
export function shadowBox(x0, y0, x1, y1, S = SHADOW) {
  const full = { x: 0, y: 0, half: S.full };
  if (![x0, y0, x1, y1].every(Number.isFinite)) return full;
  const w = Math.max(x1 - x0, y1 - y0) + 2 * S.spare;
  // the box must hold the view wherever the snap puts its middle (at most a sixteenth of half the box off): half >= 8w/15
  let n = 0;
  while (n < S.most && S.full / S.step ** (n + 1) >= w * 8 / 15) n++;
  if (n === 0) return full;
  const half = S.full / S.step ** n, g = half / 8;
  return { x: Math.round((x0 + x1) / 2 / g) * g, y: Math.round((y0 + y1) / 2 / g) * g, half };
}

/* Whether two boxes are the same box (snapped values, so equal up to rounding). */
export const sameBox = (a, b) => !!a && !!b && Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6 && Math.abs(a.half - b.half) < 1e-6;
