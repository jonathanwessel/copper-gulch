// Rule 67 by a check (roadmap review, 2026-12-06): a gate that prints a close line three releases in a row gets its own
// box. tools/bots.js keeps every bot's close lines (numbers taken out) per version in .checks/close-history.json and
// prints BOX for a close line seen in this version and the two before it. mesa-road's "close the Mesa: the planes do
// 23.7% of the damage" printed for eleven releases with no box until laws tipped it red.
export const BOX_AFTER = 3, KEEP_RUNS = 60;
/* history: { runs: [{ version, names, closes }] }; returns { kept: the new history, boxes: [{ line, n }] }. A run of the
   same version and bots replaces the one before it (a rerun of a release's checks). */
export function closeBoxes(history, version, names, closes) {
  const runs = (history && history.runs) || [];
  const keep = runs.filter(x => x.version !== version || x.names.join() !== names.join());
  const mine = { version, names, closes: [...new Set(closes)] };
  keep.push(mine);
  const versions = [...new Set(keep.map(x => x.version))], boxes = [];
  for (const line of mine.closes) {
    let n = 0;
    for (let i = versions.length - 1; i >= 0; i--) { if (keep.some(x => x.version === versions[i] && x.closes.includes(line))) n++; else break; }
    if (n >= BOX_AFTER) boxes.push({ line, n });
  }
  return { kept: { runs: keep.slice(-KEEP_RUNS) }, boxes };
}

/* Close lines decided in the open (rule 67's box found the cause and wrote a decision in PLAN.md): each is the raw line,
   numbers and all, as its bot prints it, with the box that decided it. A decided line prints "decided" in place of BOX
   only while every copy of it in the run reads exactly the decided numbers; a number that moves (a seed's pads, a
   share) prints BOX again, so a decision never hides a drift (the balance close lines box, 2026-12-07: six lines read
   the same numbers for eight releases with the Ridge and the Falls unchanged). */
export const DECIDED = [
  { line: "balance: close seed 2: Iron Ridge wave 10 at 7.2 min (window 7-10 min)", why: "PLAN.md M7, the balance close lines: the Ridge wave 10 inside its window, unchanged eight releases" },
  { line: "balance: close seed 5: Iron Ridge wave 10 at 7.3 min (window 7-10 min)", why: "PLAN.md M7, the balance close lines: the Ridge wave 10 inside its window, unchanged eight releases" },
  { line: "balance: close seed 1: Barrage is the best pick on 1 pad in ridge", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close seed 1: Shockwave is the best pick on 1 pad in falls", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close seed 3: Blizzard is the best pick on 2 pads in ridge", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close seed 3: Barrage is the best pick on 1 pad in ridge", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close seed 4: Barrage is the best pick on 1 pad in ridge", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close seed 4: Cold Snap is the best pick on 2 pads in falls", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close seed 4: Shockwave is the best pick on 1 pad in falls", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close seed 5: Barrage is the best pick on 1 pad in ridge", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close seed 5: Cold Snap is the best pick on 2 pads in falls", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close seed 5: Shockwave is the best pick on 1 pad in falls", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close seed 6: Barrage is the best pick on 1 pad in ridge", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close seed 6: Cold Snap is the best pick on 2 pads in falls", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close seed 6: Shockwave is the best pick on 1 pad in falls", why: "PLAN.md M7, the balance close lines: the guess is narrow, the wave runs give the side real pads" },
  { line: "balance: close Iron Ridge after its first hour: frost does 35.1% of the damage (limit 36%)", why: "PLAN.md M7, the balance close lines: steady, the bots favor Blizzard, the Frost guess box" },
];
/* The box lines of this run split into those still owed a box and those decided: raws maps a numberless line to the
   raw lines it came from in this run. */
export function splitDecided(boxes, raws, decided = DECIDED) {
  const ok = new Set(decided.map(d => d.line)), owed = [], quiet = [];
  for (const b of boxes) {
    const r = raws[b.line] || [];
    if (r.length && r.every(x => ok.has(x))) quiet.push({ ...b, why: decided.find(d => d.line === r[0]).why }); else owed.push(b);
  }
  return { owed, quiet };
}
