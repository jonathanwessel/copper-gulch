/* Coins fly to the coin counter when a lump of coins comes in at once (M7, Juice and extras part 3): a boss falls, an
   order or a Capital contract pays, Call now pays its bonus. They fan out from where the coins came from (the boss,
   the good's count on the goods strip, the Call now button), then fly to the counter, and the counter counts up as
   they land: it shows the purse less the coins still in flight, so the sum it reaches is the purse, and its cell keeps
   its size (fmtLive keeps 4 characters; the live numbers rule).
   Decided in the open: a cleared wave pays no lump in this game (each raider pays as it falls, and the counter already
   counts those), so a burst there would show coins that are not new; the boss wave's clear is the boss falling.
   The coins come from a pool made once and are hidden again as each one lands, so a burst makes nothing new. Calm
   motion, a hidden page and catch-up show none, and the counter then shows the purse at once. */

export const BURST = { pool: 24, most: 10, fan: .28, fly: .55, gap: .045 };

/* How many coins a lump of this size sends: 3 for small change, one more each tenfold, at most BURST.most. */
export const coinsFor = amount => Math.max(3, Math.min(BURST.most, 2 + Math.floor(Math.log10(Math.max(1, amount)))));

/* The seconds after its burst starts that coin i lands. */
export const landsAt = i => i * BURST.gap + BURST.fan + BURST.fly;
const EPS = 1e-6; // a landing time read back from a sum of seconds can miss by a rounding

/* The coins in flight: each burst's amount, split evenly over its coins, lands coin by coin. Time is in seconds on
   any clock the caller keeps (the page's own, so it never waits on the game's pause). */
export class Flights {
  constructor() { this.list = []; }
  add(amount, n, t0) { if (amount > 0 && n > 0) this.list.push({ amount, n, t0 }); }
  /* The coins not landed yet at time t. */
  pending(t) {
    let left = 0;
    for (const f of this.list) { let landed = 0; for (let i = 0; i < f.n; i++) if (t - f.t0 >= landsAt(i) - EPS) landed++; left += f.amount * (f.n - landed) / f.n; }
    return left;
  }
  /* Drop bursts whose every coin has landed; true while any coin is still in flight. */
  tidy(t) { this.list = this.list.filter(f => t - f.t0 < landsAt(f.n - 1) - EPS); return this.list.length > 0; }
  clear() { this.list.length = 0; }
}

/* Where coin i of n turns from its fan toward the counter, as an offset from where it starts (px): a fan upward. */
export function fanOffset(i, n) {
  const a = -Math.PI / 2 + (n > 1 ? (i / (n - 1) - .5) * 2.4 : 0), d = 34 + (i % 3) * 9;
  return [Math.round(Math.cos(a) * d), Math.round(Math.sin(a) * d * .8 - 6)];
}

let layer = null;
const pool = [], busy = new Set();
/* The pool, made once per page: BURST.pool coins in a layer over the play screen that takes no touches. */
function coinsLayer() {
  if (layer && layer.isConnected) return layer;
  layer = document.createElement('div'); layer.className = 'coinfx'; layer.setAttribute('aria-hidden', 'true');
  pool.length = 0; busy.clear();
  for (let i = 0; i < BURST.pool; i++) { const c = document.createElement('span'); c.className = 'flycoin'; c.hidden = true; layer.append(c); pool.push(c); }
  document.body.append(layer);
  return layer;
}
/* For the smoke test: the pool's size, coins showing, and coins in flight. */
export const burstState = () => ({ pool: layer && layer.isConnected ? layer.children.length : 0, shown: pool.filter(c => !c.hidden).length, busy: busy.size });

/* Send a burst of coins for `amount` from the screen point (x, y) to the box `to` (a DOMRect of the counter's coin).
   flights counts them for the counter; onLand runs as each coin lands. Returns the coins sent. */
export function burst(flights, amount, x, y, to, now, onLand = null) {
  if (!(amount > 0) || !to || !to.width) return 0;
  coinsLayer();
  const want = coinsFor(amount), free = pool.filter(c => !busy.has(c)), n = Math.min(want, free.length);
  if (!n) return 0;
  flights.add(amount, n, now);
  const tx = to.left + to.width / 2, ty = to.top + to.height / 2, total = (BURST.fan + BURST.fly) * 1000, turn = BURST.fan / (BURST.fan + BURST.fly);
  for (let i = 0; i < n; i++) {
    const c = free[i], [fx, fy] = fanOffset(i, n);
    busy.add(c); c.hidden = false;
    const at = (px, py, s) => `translate(${Math.round(px)}px, ${Math.round(py)}px) scale(${s})`;
    const a = c.animate([
      { transform: at(x, y, .5), opacity: 0 },
      { transform: at(x + fx, y + fy, 1), opacity: 1, offset: turn, easing: 'ease-in' },
      { transform: at(tx, ty, .7), opacity: 1 },
    ], { duration: total, delay: i * BURST.gap * 1000, easing: 'ease-out', fill: 'both' });
    const done = () => { a.cancel(); c.hidden = true; busy.delete(c); if (onLand) onLand(); };
    a.onfinish = done; a.oncancel = () => { c.hidden = true; busy.delete(c); };
  }
  return n;
}

/* Every coin back in the pool at once (the play screen closing): the counter then shows the purse. */
export function stopBursts(flights) {
  for (const c of pool) for (const a of c.getAnimations()) a.cancel();
  for (const c of pool) c.hidden = true;
  busy.clear();
  if (flights) flights.clear();
}
