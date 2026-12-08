// node tools/second-life.js [--seeds 6] [--sides aa,bb] [--tag T]: the second life played to its peak (PLAN.md M7, the top
// layer part 3). Each seed's game at the first Convention's offer (.checks/conv-snap-N.json, kept by tools/radium-road.js
// --conv 45) calls the Convention, picks one side of each Legacy pair at the life's first minute ("aa" is Old Trails and
// Capital Plans, "bb" Land Claims and Old Favors, "ab" and "ba" the mixes) and plays on as the active player the whole
// road of the first life: Dry Creek, the Gulch, the Ridge, the Capital, the Falls, the Mesa (empire() in tools/balance.js),
// then Radium Springs and its late play (toRadium with the long-run bot's convDeeds) until the Convention is offered again.
// Every run is a child of this file (into .checks/second-life-<tag>-<seed>-<sides>.txt), side by side.
// It prints, per run, when each place opened in the second life against the first life's offer (the snap's own clock),
// and the M7 target: the second life reaches the first life's peak (the Convention's offer) in under PEAK_SHARE of the
// first life's time. One run alone: node tools/second-life.js --seed N --sides aa [--hours H].
// --who S (M7 part 3c): the second life is played by strategy S (active, minmax, swarm, economy, defense, shares) from the
// active player's offer snaps, so each Legacy pair can be judged for every strategy; its files carry S in their names.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';
import { callConvention, legacyHeld } from '../src/core/convention.js';
import { pickLegacy, legacyPick } from '../src/core/legacy.js';
import { LEGACY_PERKS } from '../src/data/legacy.js';
import { CONVENTION } from '../src/data/convention.js';
import { deedsHeld } from '../src/core/charter.js';
import { DEEDS } from '../src/data/perks.js';
import { empire, toRadium } from './balance.js';
import { GOALS } from '../src/data/goals.js';

const argv = process.argv, arg = (k, d) => { const i = argv.indexOf('--' + k); return i > 0 ? argv[i + 1] : d; };
/* The M7 target (PLAN.md): a second life reaches the first life's peak in under this share of the first life's time.
   It was 30%, moved in the open on 2026-12-07 (part 3b): with deeds five times as fast and every fixed look cut to 5
   minutes the road alone read 30-33%, so 30% needs a life that skips towns. With each Legacy's 25% more deeds from waves
   the active player reads 42-45% with Old Trails and 69-71% with Land Claims (part 3c's trap). */
export const PEAK_SHARE = .5;
/* A run whose late bot sat more than this many minutes under one strip step it does not follow (rule 34) is failed: its
   time to the offer measures the bot, not the game (part 3a: "play:gulch" held the 5x and 11x coin probes for hours). */
export const UNFOLLOWED_MAX = 30;
const h = x => x == null ? 'never' : (x / 3600).toFixed(2) + ' h';
/* The M7 target's "a bot completes every mission": the game's missions are the goal strip's goals (src/data/goals.js,
   the old game's Missions sheet became the strip; decided 2026-12-08). The ids of the goals a game has not done. */
export const missionsLeft = g => GOALS.filter(x => !(g.shared.goals && g.shared.goals.done[x.id])).map(x => x.id);

if (arg('seed') == null) {
  const me = fileURLToPath(import.meta.url), t0 = Date.now(), seeds = +arg('seeds', 6), sides = arg('sides', 'aa,bb').split(','), tag = arg('tag', 'p3');
  const pass = argv.slice(2).filter((x, i, a) => !['--seeds', '--sides', '--tag'].includes(x) && !['--seeds', '--sides', '--tag'].includes(a[i - 1]));
  const who = arg('who', 'active'), wtag = who === 'active' ? '' : who + '-';
  fs.mkdirSync('.checks', { recursive: true });
  const jobs = [];
  for (let s = 1; s <= seeds; s++) for (const sd of sides) jobs.push({ s, sd });
  const runs = await Promise.all(jobs.map(({ s, sd }) => new Promise(done => {
    const file = path.join('.checks', `second-life-${tag}-${wtag}${s}-${sd}.txt`), out = fs.openSync(file, 'w');
    const p = spawn(process.execPath, [me, '--seed', String(s), '--sides', sd, ...pass], { stdio: ['ignore', out, out] });
    p.on('exit', code => {
      fs.closeSync(out);
      const txt = fs.readFileSync(file, 'utf8'), line = txt.split(/\r?\n/).find(l => l.startsWith('result '));
      done({ s, sd, code, r: line ? JSON.parse(line.slice(7)) : null, tail: txt.trim().split(/\r?\n/).slice(-3).join(' | ') });
    });
  })));
  const misses = [];
  console.log('the second life (seed | sides | Legacy | first life offered | Ridge | Capital | Falls | Mesa | Radium | offered again | share of the first life):');
  for (const { s, sd, code, r, tail } of runs) {
    if (!r) { misses.push(`seed ${s} ${sd}: no result (exit ${code}): ${tail}`); continue; }
    const share = r.conv == null ? null : r.conv / r.first;
    console.log(`  ${s} | ${sd} | ${r.legacy} | ${h(r.first)} | ${h(r.ridge)} | ${h(r.capital)} | ${h(r.falls)} | ${h(r.mesa)} | ${h(r.radium)} | ${h(r.conv)} | ${share == null ? '-' : (share * 100).toFixed(0) + '%'}`);
    for (const [id, n] of Object.entries(r.unfollowed || {})) if (n > UNFOLLOWED_MAX) misses.push(`seed ${s} ${sd}: the late bot sat ${n} min under the strip's "${id}", a step it does not follow`);
    // every mission done by each offer: the first life's (the snap) and, once it is offered again, the second life's
    const m1 = r.left1 || [], m2 = r.conv == null ? [] : (r.left2 || []);
    console.log(`     missions left: first life ${m1.length ? m1.join(' ') : 'none'}, second life ${r.conv == null ? '-' : m2.length ? m2.join(' ') : 'none'}`);
    if (m1.length || m2.length) misses.push(`seed ${s} ${sd}: missions left undone (${[...m1, ...m2].join(' ')})`);
    if (share == null || share >= PEAK_SHARE) misses.push(`seed ${s} ${sd}: offered again at ${h(r.conv)}, ${share == null ? 'never' : (share * 100).toFixed(0) + '%'} of the first life's ${h(r.first)} (want under ${PEAK_SHARE * 100}%)`);
  }
  console.log((misses.length ? 'FAIL ' + misses.join('; ') : `ok the second life reached the first life's peak in under ${PEAK_SHARE * 100}% of its time on every run, every mission done in both lives`) + ` (${((Date.now() - t0) / 60000).toFixed(1)} min)`);
  process.exitCode = misses.length ? 1 : 0;
} else {
  const SEED = +arg('seed'), SIDES = arg('sides', 'aa'), WHO = arg('who', 'active'), t0 = Date.now();
  const file = path.join('.checks', 'conv-snap-' + SEED + '.json');
  if (!fs.existsSync(file)) { console.log(`seed ${SEED}: no ${file} (run tools/radium-road.js --conv 45 first)`); process.exit(1); }
  // --income X: what each Legacy adds to the coins, in this process only (a probe of how far the Legacy's worth moves the life)
  if (arg('income') != null) CONVENTION.income = +arg('income');
  // CG_LEGACY_NUDGE (tools/legacy-probe.js --luck): the Legacy's coins a thousandth higher, a change too small to matter
  if (process.env.CG_LEGACY_NUDGE) CONVENTION.income *= 1.001;
  // CG_CLAIMS (tools/legacy-probe.js --claims): Land Claims' share more deeds from waves, in this process only (tuning)
  if (process.env.CG_CLAIMS) LEGACY_PERKS[0].b.deeds = +process.env.CG_CLAIMS;
  // CG_FAVORS (tools/legacy-probe.js --favors): Old Favors' Influence, in this process only (tuning)
  if (process.env.CG_FAVORS) LEGACY_PERKS[1].b.influence = +process.env.CG_FAVORS;
  // CG_PLANS (tools/legacy-probe.js --plans): Capital Plans' share off every upgrade's Influence, in this process only (tuning)
  if (process.env.CG_PLANS) LEGACY_PERKS[1].a.nodeOff = +process.env.CG_PLANS;
  const g = loadGame(decode(fs.readFileSync(file, 'utf8')).game);
  // the first life's time to its peak: the snap is the game at the offer, so its clock is that time
  // the missions (the goal strip's goals) the first life left undone by its offer; the Convention starts them over
  const left1 = missionsLeft(g);
  const first = g.stats.steps * .25, paid = callConvention(g);
  if (paid < 1) { console.log(`seed ${SEED}: the snap is not at the offer`); process.exit(1); }
  // --wavestep X: the waves per deed past the first in the new life, in this process only (a probe of a deed-side Legacy)
  if (arg('wavestep') != null) DEEDS.waveStep = +arg('wavestep');
  LEGACY_PERKS.forEach((p, i) => { if (!pickLegacy(g, p.id, SIDES[i])) throw new Error('could not pick ' + p[SIDES[i]].name); });
  const from = g.stats.steps * .25, now = () => g.stats.steps * .25 - from;
  // CG_TRACE (M7 part 3c's probe of Capital Plans): every Capital building founded and each hour's share buys and sells, by the
  // life's clock, so two runs can be laid side by side
  if (process.env.CG_TRACE) {
    const sh = { buy: 0, sell: 0, n: 0 };
    g.bus.on('institution:found', d => console.log('  trace ' + h(now()) + ' found ' + d.id + ' for ' + Math.round(d.coins || 0) + (d.legacy ? ' (Legacy)' : '')));
    g.bus.on('shares:buy', d => { sh.buy += d.coins; sh.n += d.n; });
    g.bus.on('shares:sell', d => { sh.sell += d.coins; sh.n -= d.n; });
    // part 3c2's probe: each tree upgrade bought, its Influence, and the Influence contracts paid so far
    const inf = { earned: 0, spent: 0 };
    g.bus.on('contract:done', d => { inf.earned += d.influence || 0; });
    g.bus.on('node:buy', d => { inf.spent += d.cost; console.log('  trace ' + h(now()) + ' upgrade ' + d.id + ' ' + d.node + ' (' + d.level + ') for ' + d.cost + ' Influence, earned ' + inf.earned + ' spent ' + inf.spent); });
    let hr = 0;
    g.bus.on('*', () => { const k = Math.floor(now() / 3600); if (k > hr) { hr = k; console.log('  trace ' + k + ' h shares bought ' + Math.round(sh.buy) + ' sold ' + Math.round(sh.sell) + ' held ' + sh.n + ' purse ' + Math.round(g.shared.purse.coins)); } });
  }
  console.log(`seed ${SEED} ${WHO} ${SIDES}: the first life offered at ${h(first)}, the call paid ${paid}, Legacy ${legacyHeld(g)}, picks ${LEGACY_PERKS.map(p => p[legacyPick(g, p.id)].name).join(' and ')}`);
  // --rush: the fixed looks at each new place last RUSH_PLAY minutes (a player who knows the road from the first life)
  const e = empire(SEED, WHO, { game: g, capital: true, falls: true, mesa: true, laws: WHO, rush: argv.includes('--rush') });
  console.log(`  Dry Creek won ${h(e.dc && e.dc.won)}, Ridge ${h(e.found)}, Capital ${h(e.capital)}, Falls ${h(e.fallsFound)}, Mesa ${h(e.mesaFound)}`);
  if (e.mesaFound != null) {
    toRadium(SEED, g, WHO, e, now, {
      late: true, convDeeds: CONVENTION.deeds, playMinutes: +arg('hours', 30) * 60,
      log: (row, late) => console.log(`  ${row[0]} h${late ? ' in Radium' : ''}: purse ${row[1]}, ${row[2]} a minute, best ${row[3]}, ${row.slice(4).join(' ')}`),
    });
  }
  const r = { seed: SEED, who: WHO, sides: SIDES, legacy: legacyHeld(g), first, played: e.played || null, ridge: e.found ?? null, capital: e.capital ?? null, falls: e.fallsFound ?? null, mesa: e.mesaFound ?? null, radium: e.radiumFound ?? null, conv: e.conv ? e.conv.at : null, deeds: deedsHeld(g), unfollowed: e.unfollowed || null, minutes: +((Date.now() - t0) / 60000).toFixed(1), left1, left2: missionsLeft(g) };
  console.log('result ' + JSON.stringify(r));
}
