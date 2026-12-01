// node tools/radium-w10-probe.js --from .checks/strat-snap-defense-6.json --strategy defense --seed 6
// Radium Springs part 1d: each of Radium's first 12 waves for one strategy's own game (start, clear, how long it
// took as a share of the pace, called or not, raiders through, the vault, the towers), to see what holds a late wave 10.
import fs from 'node:fs';
import { capitalPick, toRadium, STRATEGIES } from './balance.js';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';
import { TOWNS } from '../src/data/towns/index.js';
import { lanesOf } from '../src/core/defense.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const SEED = +arg('seed', 6), STRATEGY = arg('strategy', 'defense');
// --stand: the strategy's slowing towers use the active player's standing guess (from Silver Falls on)
if (process.argv.includes('--stand')) STRATEGIES[STRATEGY].stand = STRATEGIES.active.stand;
const g = loadGame(decode(fs.readFileSync(arg('from'), 'utf8')).game);
const F = TOWNS.radium.found;
for (const x of ['wave', 'coins', 'deeds']) if (arg(x) != null) F[x] = +arg(x);
const now = () => g.stats.steps * .25, out = { capital: now() };
out.pick = capitalPick(g, out, now, t => Object.values(g.towns).filter(x => x !== t));
// a wave started with time left on the break is a call: the break's timer after the last step
let lastTimer = null;
const rows = {}, rt = () => g.towns.radium;
let from = null;
const at = () => Math.round(rt().t - from);
g.bus.on('wave:start', e => {
  if (e.town !== 'radium') return;
  const t = rt();
  rows[e.wave] = { start: at(), type: t.waves.type, towers: t.towers.map(x => x.kind[0] + x.level).join(' '), coins: Math.round(t.coins), leaks: 0, timerLeft: Math.round(lastTimer ?? 0) };
});
g.bus.on('leak', e => { if (e.town === 'radium' && rows[rt().wave]) rows[rt().wave].leaks++; });
g.bus.on('wave:clear', e => { if (e.town === 'radium' && rows[e.wave]) { rows[e.wave].clear = at(); rows[e.wave].age = +(rt().waves.age / 70).toFixed(2); rows[e.wave].vault = Math.round(100 * rt().vault.hp / rt().vault.max); } });
const step = g.step.bind(g);
g.step = dt => {
  const t = g.towns.radium;
  if (t && from === null) from = t.t;
  step(dt);
  const u = g.towns.radium;
  if (u) lastTimer = u.waves.phase === 'break' ? u.waves.timer : 0;
  // how far down its lane the furthest raider of the wave got, as a share of the lane
  if (u && rows[u.wave] && u.waves.phase === 'wave') { const L = lanesOf(u); for (const x of u.waves.foes) if (x.hp > 0) rows[u.wave].reach = Math.max(rows[u.wave].reach || 0, x.s / L[x.lane || 0].length); }
};
toRadium(SEED, g, STRATEGY, out, now, { playMinutes: 14 });
console.log(`seed ${SEED} ${STRATEGY}: Radium wave 10 at ${out.radium && out.radium.w10 != null ? (out.radium.w10 / 60).toFixed(2) + ' min' : 'never'}`);
console.log('wave | start s | clear s | age (share of pace) | break left when it started | furthest raider (share of the road) | through | vault % | coins at start | towers at start');
for (const [w, x] of Object.entries(rows)) if (+w <= 12) console.log(`${w} ${x.type} | ${x.start} | ${x.clear ?? '-'} | ${x.age ?? '-'} | ${x.timerLeft ?? '-'} | ${(x.reach || 0).toFixed(2)} | ${x.leaks} | ${x.vault ?? '-'} | ${x.coins} | ${x.towers}`);
