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
