// node tools/goal-save-probe.js [--era falls,mesa,radium] [--seeds 6] [--strategy active] [--wait]: the goal saves box
// (PLAN.md M6b, 2026-12-03). In each era's road bot, every goal save (from the first second the coins wait for the goal
// strip's building until a level of it is bought, r.goalSaves in tools/balance.js), how long it was held against twice
// its price over the mean income plus 10 minutes, and what spent the purse meanwhile (a setter on the purse, summed by
// the bot's helper and the game's function that spent it). Eras: falls (a new game through the Capital to an hour of
// Silver Falls, tools/balance.js empire), mesa (from .checks/mesa-snap-N.json to an hour of the Mesa, toMesa), radium
// (from .checks/radium-snap-N.json to an hour of Radium Springs, toRadium). Each seed and era is a child of this file.
// --nowait: the helpers spend while a goal saves, as before 2026-12-03 (the A/B; tools/balance.js GOAL_WAIT).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { empire, capitalPick, toMesa, toRadium, goalHooks, GOAL_OPEN, goalSaveLimit } from './balance.js';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const k = n => n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : Math.round(n / 1e3) + 'K';
const NL = String.fromCharCode(10);

if (arg('seed') == null) {
  const me = fileURLToPath(import.meta.url), eras = arg('era', 'falls,mesa,radium').split(','), seeds = +arg('seeds', 6), t0 = Date.now();
  const pass = process.argv.slice(2).filter((x, i, a) => x !== '--era' && a[i - 1] !== '--era' && x !== '--seeds' && a[i - 1] !== '--seeds');
  const jobs = [];
  for (const era of eras) for (let s = 1; s <= seeds; s++) jobs.push(new Promise(done => {
    let text = '';
    const p = spawn(process.execPath, [me, '--seed', String(s), '--era1', era, ...pass], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, CG_GOAL_WAIT: process.argv.includes('--nowait') ? '0' : (process.env.CG_GOAL_WAIT || '') } });
    p.stdout.on('data', d => { text += d; });
    p.on('exit', code => done({ era, seed: s, code, text }));
  }));
  const res = await Promise.all(jobs), over = [], spentAll = {};
  for (const r of res) {
    const lines = r.text.split(NL).filter(Boolean);
    for (const l of lines) if (!l.startsWith('GS ')) console.log(`${r.era} ${r.seed}: ${l}`);
    for (const l of lines.filter(x => x.startsWith('GS '))) {
      const x = JSON.parse(l.slice(3)), lim = goalSaveLimit(x), m = v => (v / 60).toFixed(1);
      const top = Object.entries(x.spent).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w, v]) => `${w} ${k(v)}`).join(', ');
      const bad = lim !== null && x.held > lim;
      for (const [w, v] of Object.entries(x.spent)) spentAll[r.era + ' ' + w] = (spentAll[r.era + ' ' + w] || 0) + v;
      console.log(`${r.era} ${r.seed}: ${x.town} ${x.id} ${k(x.price)} held ${m(x.held)} min (waited ${m(x.saving)}, ${x.pieces} piece${x.pieces > 1 ? "s" : ""}), limit ${lim === null ? '-' : m(lim)}, ${k(x.inc)} a minute, ${x.end}${bad ? ' OVER' : ''}${top ? ' | spent ' + top : ''}`);
      if (bad) over.push(`${r.era} seed ${r.seed} ${x.town} ${x.id} ${m(x.held)} min over ${m(lim)}`);
    }
    if (r.code) over.push(`${r.era} seed ${r.seed} exit ${r.code}`);
  }
  console.log('spent while a goal saved, every seed:');
  for (const [w, v] of Object.entries(spentAll).sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${w} ${k(v)}`);
  console.log((over.length ? 'FAIL ' + over.join('; ') : 'ok every goal save within twice its price over the income plus 10 minutes') + ` (${((Date.now() - t0) / 60000).toFixed(1)} min)`);
  process.exitCode = over.length ? 1 : 0;
} else {
  const SEED = +arg('seed'), era = arg('era1'), strategy = arg('strategy', 'active');
  // the purse's spending while a goal saves, by the bot's helper (the first tools/balance.js frame) and the game's
  // function (the first src/core frame past the town's coins setter)
  const watched = new WeakSet();
  const label = () => {
    const st = (new Error().stack || '').split(NL).slice(2), name = l => { const a = l.indexOf('at '), b = l.indexOf(' ('); return a >= 0 && b > a ? l.slice(a + 3, b) : '?'; };
    // past economy.js too, so a foreman's level reads foremenWork, not build (economy's build when nothing else called it)
    const inCore = l => l.includes('/src/core/') && !l.includes('/src/core/town.js');
    const core = st.find(l => inCore(l) && !l.includes('/src/core/economy.js')) || st.find(inCore);
    const bot = st.find(l => l.includes('/tools/balance.js') && !l.includes('goalSave'));
    return (bot ? name(bot) : '-') + ':' + (core ? name(core) : '-');
  };
  goalHooks.onOpen = g => {
    const p = g.shared.purse;
    if (watched.has(p)) return;
    watched.add(p);
    let v = p.coins;
    Object.defineProperty(p, 'coins', { get: () => v, set: n => { const x = GOAL_OPEN.get(g); if (x && n < v) { const w = v - n === x.price ? 'the goal itself' : label(); x.spent[w] = (x.spent[w] || 0) + v - n; } v = n; }, enumerable: true, configurable: true });
  };
  const saves = [];
  const walk = (o, seen = new Set()) => {
    if (!o || typeof o !== 'object' || seen.has(o)) return;
    seen.add(o);
    if (Array.isArray(o.goalSaves)) saves.push(...o.goalSaves);
    for (const v of Object.values(o)) if (v && typeof v === 'object' && !(v.towns && v.bus)) walk(v, seen);
  };
  let out;
  if (era === 'falls') {
    out = empire(SEED, strategy, { capital: true, falls: true });
  } else {
    const file = path.join('.checks', era + '-snap-' + SEED + '.json');
    if (!fs.existsSync(file)) { console.log('no ' + file); process.exit(1); }
    const g = loadGame(decode(fs.readFileSync(file, 'utf8')).game), now = () => g.stats.steps * .25;
    out = { capital: now() };
    out.pick = capitalPick(g, out, now, t => Object.values(g.towns).filter(x => x !== t));
    if (era === 'mesa') toMesa(SEED, g, strategy, out, now);
    else toRadium(SEED, g, strategy, out, now);
  }
  walk(out);
  for (const x of saves.sort((a, b) => a.from - b.from)) console.log('GS ' + JSON.stringify(x));
  console.log(`${saves.length} goal saves`);
}
