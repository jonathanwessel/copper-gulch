// node tools/tesla-probe.js --strategy <who> [--seed N] [--hours H]: the Tesla Coil's fork waits on a strategy that
// raises one to level 20 (PLAN.md, second fork part 5; rule 20: every town the bots play). Plays toRadium
// (tools/balance.js) from a Mesa-hour game (.checks/strat-snap-<who>-<seed>.json, kept by tools/strategy-empire.js) and
// prints every hour each town's Tesla Coils (level, path, fork) and its best tower of any kind, and the first time a Tesla
// Coil reaches levels 15, 18 and 20.
import fs from 'node:fs';
import { capitalPick, toRadium } from './balance.js';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const who = arg('strategy', 'active'), seed = +arg('seed', 1), file = arg('from', `.checks/strat-snap-${who}-${seed}.json`);
const g = loadGame(decode(fs.readFileSync(file, 'utf8')).game);
const now = () => g.stats.steps * .25, out = {}, h = () => (now() / 3600).toFixed(1) + ' h';
out.pick = capitalPick(g, out, now, t => Object.values(g.towns).filter(x => x !== t));
const firsts = {}, marks = [15, 18, 19, 20];
const look = () => {
  for (const [id, t] of Object.entries(g.towns)) for (const x of t.towers || []) if (x.kind === 'tesla') for (const m of marks) if (x.level >= m && !firsts[m]) firsts[m] = h() + ' in ' + id;
};
const line = () => {
  const parts = [];
  for (const [id, t] of Object.entries(g.towns)) {
    if (!t.towers || !t.towers.length) continue;
    const ts = t.towers.filter(x => x.kind === 'tesla').map(x => x.level + (x.path || '') + (x.fork || ''));
    const best = Math.max(...t.towers.map(x => x.level));
    parts.push(id + ' w' + t.wave + ' tesla[' + (ts.join(' ') || '-') + '] best ' + best);
  }
  console.log(`${who} ${seed} ${h()} | ${parts.join(' | ')}`);
};
let next = Math.ceil(now() / 3600 + 1e-9) * 3600;
const step = g.step.bind(g);
g.step = dt => { step(dt); if (Math.round(now() * 4) % 40 === 0) look(); if (now() >= next) { next += 3600; line(); } };
line();
const hours = +arg('hours', 10);
toRadium(seed, g, who, out, now, { maxMinutes: now() / 60 + hours * 60 });
look(); line();
console.log(`${who} ${seed}: Radium ${out.radiumFound == null ? 'never' : (out.radiumFound / 3600).toFixed(2) + ' h'} | Tesla first at ${marks.map(m => m + ': ' + (firsts[m] || 'never')).join(', ')}`);
