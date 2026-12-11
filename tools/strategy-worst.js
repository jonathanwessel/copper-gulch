// The worst seed of each strategy, against the best median (Evaluation 3 fix 3e part 2, REVIEW.md theme 6). The strategy
// table in tools/strategy-empire.js gates each strategy's median within 25% of the best one; a median hides one seed's
// wall: on 2026.12.10-9 defense's seed 5 founded Thunder Mesa at 18.73 h and swarm's at 15.96 h, against a best median
// of 9.78 h, while their medians read 10% and 15% behind. So every seed's time is also held to WORST times the best
// median of that milestone. Pure, so `test/eval3e.test.js` sees it red on those numbers.
export const WORST = 1.5;

/* runs: strategy-empire's results ({ who, seed, [field] }); field: 'falls', 'mesa' or 'radium'; best: the best median in
   seconds; skip: strategies left out of this milestone (a copied run, SAME_TO_MESA); ran: whether a run played on to
   this milestone at all (a run that did and never got there is a miss too). Returns the lines for the gate. */
export function worstMisses(runs, field, best, name, skip = () => false, ran = () => true) {
  if (!Number.isFinite(best)) return [];
  const out = [];
  for (const x of runs) {
    if (skip(x.who) || !ran(x)) continue;
    if (x[field] == null) { out.push(`${x.who} ${x.seed}: ${name} never, in its own empire run`); continue; }
    if (x[field] <= best * WORST) continue;
    out.push(`${x.who} ${x.seed}: ${name} at ${(x[field] / 3600).toFixed(2)} h, over ${WORST} times the best median (${(best / 3600).toFixed(2)} h): a wall the median hides`);
  }
  return out;
}
