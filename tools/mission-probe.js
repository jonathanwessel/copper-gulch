// node tools/mission-probe.js [--seeds 6]: which goals (the game's missions) the long-run bot has not done by the
// Convention's offer, read from .checks/conv-snap-N.json (kept by tools/radium-road.js --conv 45).
import fs from 'node:fs';
import path from 'node:path';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';
import { GOALS } from '../src/data/goals.js';
import { badgesLeft } from '../src/core/badges.js';

const argv = process.argv, arg = (k, d) => { const i = argv.indexOf('--' + k); return i > 0 ? argv[i + 1] : d; };
const seeds = +arg('seeds', 6);
const miss = {};
for (let s = 1; s <= seeds; s++) {
  const file = path.join('.checks', 'conv-snap-' + s + '.json');
  if (!fs.existsSync(file)) { console.log('seed ' + s + ' no snap'); continue; }
  const g = loadGame(decode(fs.readFileSync(file, 'utf8')).game);
  const done = (g.shared.goals && g.shared.goals.done) || {};
  const left = GOALS.filter(x => !done[x.id]);
  console.log('seed ' + s + ' at ' + (g.stats.steps * .25 / 3600).toFixed(2) + ' h: ' + (GOALS.length - left.length) + ' / ' + GOALS.length + ' done' + (left.length ? ', left ' + left.map(x => x.id).join(' ') : ''));
  // badges (Juice and extras part 5): a snap from before badges gets the ones its state shows as it loads, never Perfect boss wave
  console.log('  badges not earned: ' + (badgesLeft(g).join(' ') || 'none'));
  for (const x of left) miss[x.id] = (miss[x.id] || 0) + 1;
}
console.log('goals ' + GOALS.length + ', never done on some seed: ' + (Object.keys(miss).length ? Object.entries(miss).map(([k, v]) => k + 'x' + v).join(' ') : 'none'));
