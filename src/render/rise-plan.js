/* The timing of a build going up (M7, Juice and extras part 1), with no three.js so node tests read it (rise.js draws
   it). A first build stands in a scaffold for RISE.scaf seconds while it climbs from the ground, then the scaffold comes
   down with a ring of dust and the building settles by RISE.t. A new look (a tier) pops for RISE.pop seconds. A plain
   level puffs a little dust. A foreman's buy shows nothing. */
// seconds: the whole climb, the part of it in the scaffold, a tier's pop; the most scaffolds standing at once
export const RISE = { t: 1.1, scaf: .75, pop: .35, max: 3 };
const ease = k => k * k * (3 - 2 * k);
/* What a build event asks for: 'new' (a first build), 'level', or 'quiet' (a foreman bought it). */
export const riseMark = (level, by) => by === 'foreman' ? 'quiet' : level === 1 ? 'new' : 'level';
/* What runs once the model is placed: fresh is a new model (a first build or a new tier). 'new' climbs in a scaffold,
   'pop' pops, 'dust' only puffs, null nothing. */
export function riseKind(mark, fresh) {
  if (!mark || mark === 'quiet') return null;
  if (!fresh) return 'dust';
  return mark === 'new' ? 'new' : 'pop';
}
/* The building's scale (x and z, y) against its own, whether its scaffold stands, and whether it is done, t seconds in. */
export function riseAt(kind, t) {
  if (kind === 'new') {
    if (t >= RISE.t) return { xz: 1, y: 1, scaf: false, done: true };
    if (t < RISE.scaf) return { xz: 1, y: .05 + .95 * ease(t / RISE.scaf), scaf: true, done: false };
    return { xz: 1, y: 1 + .08 * Math.sin(Math.PI * (t - RISE.scaf) / (RISE.t - RISE.scaf)), scaf: false, done: false };
  }
  if (t >= RISE.pop) return { xz: 1, y: 1, scaf: false, done: true };
  const s = 1 + .12 * Math.sin(Math.PI * t / RISE.pop);
  return { xz: s, y: s, scaf: false, done: false };
}
