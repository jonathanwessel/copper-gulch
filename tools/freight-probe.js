// node tools/freight-probe.js --seed N [--minutes 60]: the airfield, part 2 (PLAN.md M6b). Before freight is built, what
// would it carry? The active player plays from the Falls-era game in .checks/mesa-snap-N.json (tools/mesa-road.js keeps
// it) to Thunder Mesa and its first hour, as mesa-road --snap does. Once the Airfield stands, once a minute, the probe reads
// every stalled workshop in every place (stallOf, src/core/stall.js) and, for the good it waits for, what each other place
// holds above its own workshops' buffer and its tower reserve (the same spare a route ships). Prints, per stalled good,
// the minutes it stalled and the minutes some other place had spare of it, and where.
import fs from 'node:fs';
import path from 'node:path';
import { capitalPick, toMesa } from './balance.js';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';
import { buildingsOf, demand, KEEP_SECONDS } from '../src/core/economy.js';
import { stallOf } from '../src/core/stall.js';
import { airBuilt } from '../src/core/air.js';
import { BUILDINGS } from '../src/data/buildings.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const SEED = +arg('seed', 1);
const g = loadGame(decode(fs.readFileSync(path.join('.checks', 'mesa-snap-' + SEED + '.json'), 'utf8')).game);
const now = () => g.stats.steps * .25, out = { capital: now() };
const pick = capitalPick(g, out, now, t => Object.values(g.towns).filter(x => x !== t));
const rows = {}, soldBy = {}, lastSold = {};

let mins = 0, last = -1;
out.pick = (g2, t, r) => {
  pick(g2, t, r);
  if (!airBuilt(g2)) return;
  const m = Math.floor(now() / 60);
  if (m === last) return;
  last = m; mins++;
  for (const town of Object.values(g2.towns)) for (const id of buildingsOf(town)) {
    if (!Object.keys(BUILDINGS[id].inputs).length) continue;
    const s = stallOf(g2, town, id);
    if (!s || !s.good) continue;
    const key = town.id + ' ' + id + ' <- ' + s.good + (s.held ? ' (held)' : '');
    const row = rows[key] ||= { stalled: 0, spare: 0, from: {} };
    row.stalled++;
    const M = g2.shared.market || {};
    let any = false;
    for (const o of Object.values(g2.towns)) {
      if (o === town) continue;
      const sp = (o.goods[s.good] || 0) - (demand(o)[s.good] || 0) * KEEP_SECONDS - ((o.keep || {})[s.good] || 0);
      if (sp > 1) { any = true; row.from[o.id] = Math.max(row.from[o.id] || 0, Math.round(sp)); }
    }
    if (any) row.spare++;
    const sold = ((M.sold || {})[s.good] || 0), was = lastSold[s.good] ?? sold; lastSold[s.good] = sold; row.sold = (row.sold || 0) + (sold - was);
    row.stock = Math.round(town.goods[s.good] || 0); row.keepUse = Math.round((town.keepUse || {})[s.good] || 0); row.buf = Math.round((demand(town)[s.good] || 0) * KEEP_SECONDS);
  }
};
toMesa(SEED, g, 'active', out, now, {});
console.log(`seed ${SEED}: Mesa ${out.mesaFound == null ? 'never' : (out.mesaFound / 3600).toFixed(2) + ' h'}, Airfield ${out.air && out.air.built != null ? 'built' : 'not built'}, ${mins} minutes sampled`);
for (const [k, r] of Object.entries(rows).sort((a, b) => b[1].stalled - a[1].stalled)) console.log(`  ${k}: stalled ${r.stalled} min, spare elsewhere ${r.spare} min ${JSON.stringify(r.from)}, sold on the market meanwhile ${Math.round(r.sold || 0)}, last stock ${r.stock} kept for towers ${r.keepUse} buffer ${r.buf}`);
