// node tools/gift-probe.js [--seeds 3] [--gifts 0,1,2,3,5,9]: the old-save bonus (PLAN.md M7, Old-save bonus) probed
// before its size is set. A new game starts holding N deeds (as the bonus gives them) and the active player plays to
// Iron Ridge's founding; it prints when Dry Creek is won, the Gulch's wave 10 and the Ridge founded, beside no gift.
import { newGame } from '../src/core/setup.js';
import { applyAll } from '../src/core/charter.js';
import { empire } from './balance.js';

const argv = process.argv, arg = (k, d) => { const i = argv.indexOf('--' + k); return i > 0 ? argv[i + 1] : d; };
const seeds = +arg('seeds', 3), gifts = arg('gifts', '0,1,2,3,5,9').split(',').map(Number);
const m = x => x == null ? 'never' : (x / 60).toFixed(1);
console.log('gift | seed | Dry Creek won | Gulch wave 10 | Ridge founded (minutes)');
for (const n of gifts) for (let s = 1; s <= seeds; s++) {
  const g = newGame('balance-' + s);
  g.shared.charter.deeds = n;
  applyAll(g);
  const e = empire(s, 'active', { game: g });
  // the Gulch's wave 10 on its own clock (from when it opened), Dry Creek's win by the goal that follows it
  const w10 = e.gulch && e.gulch.wave10;
  const won = Object.entries(e.goals).filter(([id]) => id.startsWith('dc-')).reduce((a, [, t]) => Math.max(a, t), 0);
  console.log(`${n} | ${s} | ${m(won)} | ${m(w10)} | ${m(e.found)}`);
}
