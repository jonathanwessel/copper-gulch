/* The sold-meanwhile gate of tools/mesa-road.js, on its own so a test can feed it readings (the sold-meanwhile gate's
   luck box, PLAN.md M6b). A reading is each seed's `stalls`: { workshop: [stalled, built, stalled while the market sold
   its good that minute] }, minutes in the Mesa's first hour.

   Per seed the share moved by luck alone about as much as its margin: a workshop's count is a few minutes (2-4 of 27-41
   for the Airship Works), so one minute moves a 25-minute reading by 4 points against a 15% line, and three nudges of one
   build (a change that should not touch the Mesa) put the same seed on either side. So the line is judged on the pool:
   every seed's sold minutes over every seed's built minutes for that workshop. The pool is six times the minutes, and its
   luck about a third of one seed's. A single seed still fails on its own over twice the line (SOLD_ONE), where one road
   with a real bug lands (the old route rule's Tire Works read 57-64% on every seed) and luck never reaches. */
export const SOLD_MOST = .15, SOLD_ONE = .30, STALL_FROM = 10;

/* runs: [{ seed, stalls }]. Returns { misses, close, pooled: { id: [sold, built, seeds] } }. */
export function soldVerdict(runs) {
  const misses = [], close = [], pooled = {};
  for (const { seed, stalls } of runs) {
    for (const [id, [, b, c]] of Object.entries(stalls || {})) {
      if (b < STALL_FROM) continue;
      const p = pooled[id] ||= [0, 0, 0];
      p[0] += c; p[1] += b; p[2]++;
      if (c / b > SOLD_ONE) misses.push(`seed ${seed}: the Mesa's ${id} waited ${c} of ${b} minutes for a good the market sold meanwhile (want at most ${Math.round(100 * SOLD_ONE)}% on one seed)`);
    }
  }
  for (const [id, [c, b, n]] of Object.entries(pooled)) {
    const words = `the Mesa's ${id} waited ${c} of ${b} minutes over ${n} seeds for a good the market sold meanwhile`;
    if (c / b > SOLD_MOST) misses.push(`${words} (want at most ${Math.round(100 * SOLD_MOST)}%)`);
    else if (c / b > SOLD_MOST * .8) close.push(words);
  }
  return { misses, close, pooled };
}

/* The towers' hold (the aluminum box, PLAN.md M6b, 2026-12-01): a Mesa workshop held back for the towers' reserve
   (stallOf's held) in over HELD_MOST of its minutes, pooled over the seeds as above. A tower's goods grow 1.35 times a
   level, so a few high towers keep thousands of a good a workshop needs too; seen twice (the Ridge Still's iron,
   2026.11.21-8, and the Mesa's aluminum, 34% of the Airship Works' minutes until the Tesla took 3 aluminum, not 5). The
   fourth number of each reading is the held minutes. */
export const HELD_MOST = 1 / 3;
export function heldVerdict(runs) {
  const misses = [], close = [], pooled = {};
  for (const { stalls } of runs) for (const [id, [, b, , h]] of Object.entries(stalls || {})) {
    if (b < STALL_FROM || h == null) continue;
    const p = pooled[id] ||= [0, 0, 0];
    p[0] += h; p[1] += b; p[2]++;
  }
  for (const [id, [h, b, n]] of Object.entries(pooled)) {
    const words = `the Mesa's ${id} was held for the towers ${h} of ${b} minutes over ${n} seeds`;
    if (h / b > HELD_MOST) misses.push(`${words} (want at most a third)`);
    else if (h / b > HELD_MOST * .8) close.push(words);
  }
  return { misses, close, pooled };
}
