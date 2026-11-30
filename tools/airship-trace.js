// node tools/airship-trace.js [--seed N] [--goods motors,aluminum,dynamos]: the Airship Works box (PLAN.md M6b, found by
// 2026.11.29-3's new mesa-road gate). Plays the active player of tools/mesa-road.js on from the Falls-era game in
// .checks/mesa-snap-<seed>.json and prints, each minute in the Mesa, every workshop there that stands stalled: the good
// it waits for, what the Mesa holds of it against its fill line, what its towers hold (keepUse) and auto-sell keeps
// (keep), and who sold that good in the minute (each place's units, from its sale coins and the market's count).
import fs from 'node:fs';
import path from 'node:path';
import { capitalPick, toMesa } from './balance.js';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';
import { TOWNS } from '../src/data/towns/index.js';
import { BUILDINGS } from '../src/data/buildings.js';
import { stallOf } from '../src/core/stall.js';
import { demand, fillTo, output, KEEP_SECONDS } from '../src/core/economy.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SEED = +arg('seed', 1), f = x => (x == null ? '-' : x >= 1000 ? Math.round(x) : Math.round(x * 10) / 10);
const snap = path.join('.checks', 'mesa-snap-' + SEED + '.json');
if (!fs.existsSync(snap)) { console.log('no ' + snap + ': run tools/mesa-road.js once first'); process.exit(1); }
const g = loadGame(decode(fs.readFileSync(snap, 'utf8')).game);
const now = () => g.stats.steps * .25, out = { capital: now() };
// units each place sold of each good this minute: sell() calls town.earn(coins, false, 'sale:' + good) after it takes the goods
const sales = {};
const wrap = t => {
  if (t.__traced) return;
  t.__traced = true;
  const earn = t.earn.bind(t);

  t.earn = (n, o, key = 'other') => {
    if (typeof key === 'string' && key.startsWith('sale:')) { const gd = key.slice(5); (sales[t.id] ||= {})[gd] = ((sales[t.id] || {})[gd] || 0) + n; }
    return earn(n, o, key);
  };

};
const pick0 = capitalPick(g, out, now, t => Object.values(g.towns).filter(x => x !== t));
let lastMin = -1, sold0 = null;
out.pick = (g2, t, r) => {
  pick0(g2, t, r);
  for (const x of Object.values(g2.towns)) wrap(x);
  const m = g2.towns.mesa, at = Math.floor(now() / 60);
  if (!m || at === lastMin) return;
  lastMin = at;
  const sold = { ...((g2.shared.market || {}).sold || {}) }, need = demand(m), rows = [];
  for (const id of TOWNS.mesa.buildings) if (m.level(id) > 0 && Object.keys(BUILDINGS[id].inputs).length) {
    const st = stallOf(g2, m, id);
    if (!st) continue;
    const gd = st.good, units = sold0 ? (sold[gd] || 0) - (sold0[gd] || 0) : 0;
    const who = Object.entries(sales).filter(([, s]) => s[gd]).map(([tid, s]) => tid + ' ' + f(s[gd]) + 'c').join(' ') || '-';
    rows.push(`${id} L${m.level(id)} ran ${f((m.ran || {})[id])}/${f(output(m, id))} ${m.starved[id] || '-'} waits ${gd}: has ${f(m.goods[gd])} fill ${f(fillTo(m, gd, need))} buf ${f((need[gd] || 0) * KEEP_SECONDS)} use ${f((m.keepUse || {})[gd])} keep ${f((m.keep || {})[gd])} sold ${f(units)} by ${who}`);
  }
  if (rows.length) console.log(`${at}m in ${g2.active} | ${rows.join(' | ')}`);
  sold0 = sold;
  for (const k of Object.keys(sales)) delete sales[k];
};
toMesa(SEED, g, 'active', out, now, {});
console.log('done, Mesa founded at ' + (out.mesaFound == null ? 'never' : (out.mesaFound / 3600).toFixed(2) + ' h'));
