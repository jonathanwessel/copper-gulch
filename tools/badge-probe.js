// node tools/badge-probe.js [--seeds 3] [--who active]: badges (PLAN.md M7, Juice and extras part 5) as a player earns them
// from a new game to Iron Ridge's founding and on through the Falls (empire() in tools/balance.js): the minute each badge
// came, and every boss wave cleared with how many of its raiders got through, so "Perfect boss wave" is read before
// its gate (tools/radium-road.js --conv) runs for an hour.
import { newGame } from '../src/core/setup.js';
import { empire } from './balance.js';

const argv = process.argv, arg = (k, d) => { const i = argv.indexOf('--' + k); return i > 0 ? argv[i + 1] : d; };
const seeds = +arg('seeds', 3), who = arg('who', 'active');
for (let s = 1; s <= seeds; s++) {
  const g = newGame('balance-' + s), got = [], bossWaves = [];
  const min = () => (g.stats.steps * .25 / 60).toFixed(0);
  g.bus.on('badge', e => got.push(e.id + ' ' + min()));
  g.bus.on('wave:clear', e => { if (e.boss) bossWaves.push(e.town + ' ' + e.wave + (e.clean ? ' clean' : '') + ' ' + min()); });
  const e = empire(s, who, { game: g });
  console.log(`seed ${s} ${who}: ${(g.stats.steps * .25 / 3600).toFixed(2)} h, places ${Object.keys(g.towns).join(' ')}, Ridge founded ${e.found == null ? 'never' : (e.found / 60).toFixed(0) + ' min'}`);
  console.log('  badges (id minute): ' + (got.join(', ') || 'none'));
  console.log('  boss waves cleared (town wave [clean] minute): ' + (bossWaves.join(', ') || 'none'));
}
