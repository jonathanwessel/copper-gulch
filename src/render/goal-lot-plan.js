/* The goal's lot on the ground (the fix "the goal's lot is plain to find with a card open", 2026-12-12), pure, so the
   tests can run it without three.js. With a card open, the lot the goal names ("Tap the Sawmill lot, then tap Build")
   looked like every other fenced lot, and its tag floated over the board with no lot to land on (path, pit, fork). The
   lot gets a dashed square in the goal's own cream, the look the goal's ring has on a pad and its mark on a button:
   never the selection's gold, which marks the thing whose card is open. */
/* The square's inner and outer half widths round a plot's middle (a plot spans about 1 each way; the selection's gold
   square lies at 1.08-1.2, and the two never mark one plot at once). */
export const LOT_IN = 1.1, LOT_OUT = 1.24;
/* Dashes a side: an odd count of pieces (dash, gap, dash...), so every corner is a dash and the square reads as one. */
export const LOT_DASHES = 4;
/* The quads of a dashed square on the ground, as [x0, z0, x1, z1] boxes, from half widths a (inner) and b (outer) and
   n dashes a side. The top and bottom sides run the full width, so the corners are solid; the left and right sides stop
   at the inner edge, so no part is drawn twice (a doubled corner shone brighter). */
export function dashSquare(a = LOT_IN, b = LOT_OUT, n = LOT_DASHES) {
  const out = [], L = 2 * b / (2 * n - 1);
  for (let i = 0; i < n; i++) {
    const t0 = -b + 2 * i * L, t1 = t0 + L;
    out.push([t0, -b, t1, -a], [t0, a, t1, b]); // the far and near sides
    const z0 = Math.max(t0, -a), z1 = Math.min(t1, a);
    if (z1 > z0) out.push([-b, z0, -a, z1], [a, z0, b, z1]); // the left and right sides, inside the corners
  }
  return out;
}
/* Which plot the ground square marks: the plot the goal names, unless its own card is open (the selection's gold
   square marks it then) or no plot is named. */
export function goalLotShown(goalPlot, selectedPlot) {
  return goalPlot && goalPlot !== selectedPlot ? goalPlot : null;
}
