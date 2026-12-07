// node tools/mesa-road.js: the active player's road from Silver Falls to Thunder Mesa (PLAN.md M6b, part 1b), one of the
// release bots in tools/bots.js. It runs 6 seeds side by side (each a child of this file, into .checks/mesa-road-<seed>.txt)
// and gates them: the Mesa founded at 9-14 h of play on every seed and never before the Telegraph Works and the Falls'
// charter (GDD, Pacing targets; it was 20-30 h until part 1b, see PLAN.md), its wave 10 at 7-9 minutes
// from getting there with no breach in waves 1-3, and every Mesa strip step done within its `within` (src/data/goals.js).
// It is a bot of its own, not part of tools/balance.js, since balance.js plays its seeds one after another (31 minutes)
// and each seed is a 2-minute empire run and 2-4 hours of play past it.
// node tools/mesa-road.js --seed N [--snap]: one seed. It plays the empire through the Falls hour (tools/balance.js
// empire), then on with toMesa, printing one line each hour of play: the purse held unspent, what every town earned in
// the last minute, the Falls' best wave, the Rail Office's upgrades, the deeds held and what the Falls' charter would pay.
// --snap starts from the game an hour into the Falls kept in .checks/mesa-snap-<seed>.json (tools/mesa-probe.js writes
// it), for trying numbers; --deeds, --wave and --coins try another founding rule in this process only, --airhit another
// patrol shot. --perwave prints each Mesa wave's damage by the towers and the planes as it ends.
// --nudge K (with --snap) draws K numbers from every town's random stream first: a change that should not touch the Mesa,
// so three nudges of one build show how much the gates move by luck alone (the sold-meanwhile gate's luck box). A nudged
// or --tag run writes .checks/mesa-road-<tag>-<seed>.txt and keeps no Radium snap. --first F plays seeds F to F+N-1.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { empire, capitalPick, toMesa, MESA_PLAY, SHARE_MAX, SB_MAX } from './balance.js';
import { loadGame } from '../src/core/setup.js';
import { encode, decode } from '../src/core/save.js';
import { TOWNS } from '../src/data/towns/index.js';
import { GOALS } from '../src/data/goals.js';
import { BUILDINGS } from '../src/data/buildings.js';
import { stallOf } from '../src/core/stall.js';
import { AIR } from '../src/data/air.js';
import { soldVerdict, heldVerdict } from './sold-gate.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const k = n => n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : Math.round(n / 1e3) + 'K';
export const MESA_AT = [9, 14], MESA_W10 = [7, 9], SEEDS = 6;
/* The Tesla Coil (part 2a): the active player builds one in the Mesa's first hour on at least TESLA_SEEDS of the seeds. */
export const TESLA_SEEDS = 4;
/* No good is sold while a Mesa workshop waits for it (the airfield, part 2): in the Mesa's first hour no workshop the
   player built stands stalled (stallOf, src/core/stall.js) in a minute the market sold the very good it waits for, in
   over SOLD_MOST of the minutes since it was built, counted once it has stood STALL_FROM minutes. No gate saw the Tire
   Works short of rubber while Tar Seep's rubber was sold, a route bug the freight probe found (tools/freight-probe.js;
   routes filled a yard only to its workshops' buffer, under what its towers held). A stall alone is no bug: a chain
   short of its maker stalls too (the Airship Works waits on motors 41-61% of its minutes, which the strip's stall step
   names), and the old Tire Works stalled 64%, so the stall share could not tell them apart. Seen red on the old route
   rule: the Tire Works waited 57-64% of its minutes for rubber sold meanwhile on every seed. Then the Airship Works
   waited 13-31%: the Mesa sold each short run of its Motor Works' motors down to 10 seconds of use (tools/airship-trace.js,
   2026.11.29-5), fixed by KEEP_CHAIN while the maker runs in bursts (bufferOf, src/core/economy.js). A minute when the workshop is held back for the
   towers (stallOf's held) is a wait for the towers, not the market, and is not counted: the market never sells under the
   tower reserve, so its sales came at a moment the workshop ran, before a tower buy raised the reserve (the trace's
   aluminum). Counted that way, this build's most is 7% (the Airship Works, 2 of 27 minutes); the last release, from the
   same six Falls-era games, read 10-23% and fails .15 on 4 of 6 seeds. Since the gate's luck box the line is judged on
   the pool of every seed's minutes, and one seed alone only over twice the line (tools/sold-gate.js, which says why),
   and a held minute counts when another place sold the good that minute: the Mesa's own market never sells under its
   reserve, but the old route rule left its yard under what its towers hold while Tar Seep sold the rest, and with every
   held minute left out the gate read its Tire Works at 1 of 58 minutes (seen green on the bug it was built for). */
/* The Airfield (the airfield part 1): the active player builds it in the Mesa's first hour on at least AIR_SEEDS seeds. */
export const AIR_SEEDS = 4, PLANES_MAX = .25;
// the Mesa's steps and its outpost's (Tar Seep, part 3), which the active player wins first, as it wins Sandy Bend
const MESA_GOALS = GOALS.filter(x => (x.town === 'mesa' || x.town === 'tarseep') && x.within);

if (arg('seed') == null) {
  // the parent: six seeds side by side, then the gates
  const me = fileURLToPath(import.meta.url), t0 = Date.now(), pass = process.argv.slice(2);
  fs.mkdirSync('.checks', { recursive: true });
  const tag = arg('tag', arg('nudge') != null ? 'n' + arg('nudge') : null), first = +arg('first', 1);
  const runs = await Promise.all(Array.from({ length: +arg('seeds', SEEDS) }, (_, i) => new Promise(done => {
    const s = first + i, file = path.join('.checks', 'mesa-road-' + (tag ? tag + '-' : '') + s + '.txt'), out = fs.openSync(file, 'w');
    const p = spawn(process.execPath, [me, '--seed', String(s), ...pass.filter((x, j, a) => x !== '--first' && a[j - 1] !== '--first')], { stdio: ['ignore', out, out] });
    p.on('exit', code => {
      fs.closeSync(out);
      const txt = fs.readFileSync(file, 'utf8'), line = txt.split(/\r?\n/).find(l => l.startsWith('result '));
      done({ seed: s, code, r: line ? JSON.parse(line.slice(7)) : null, tail: txt.trim().split(/\r?\n/).slice(-3).join(' | ') });
    });
  })));
  const misses = [], close = [];
  console.log('Thunder Mesa from the active player\'s road (seed | Falls founded | Falls charter | Mesa founded | held to save | Mesa wave 10 | breaches 1-3 | Tar Seep):');
  for (const { seed, code, r, tail } of runs) {
    if (!r) { misses.push(`seed ${seed}: no result (exit ${code}): ${tail}`); continue; }
    const h = r.found == null ? null : r.found / 3600;
    console.log(`  ${seed} | ${(r.falls / 3600).toFixed(2)} h | ${r.signed ? (r.signed.at / 3600).toFixed(2) + ' h at wave ' + r.signed.wave + ', ' + r.signed.deeds + ' deeds' : 'none'} | ${h == null ? 'never' : h.toFixed(2) + ' h'} | ${Math.round(r.held / 60)} min | ${r.w10 == null ? 'never' : (r.w10 / 60).toFixed(1) + ' min'} | ${r.early.join(',') || 'none'} | Tar Seep won in ${r.ts == null ? 'never' : (r.ts / 60).toFixed(1) + ' min'}, breaches ${(r.tsBreaches || []).join(',') || 'none'}`);
    console.log(`     purse each hour: ${r.log.map(([hh, p, all]) => hh + 'h ' + k(p) + ' (' + k(all) + '/min)').join(', ')}`);
    if (h == null || h < MESA_AT[0] || h > MESA_AT[1]) misses.push(`seed ${seed}: Thunder Mesa founded at ${h == null ? 'never' : h.toFixed(2) + ' h'} (window ${MESA_AT[0]}-${MESA_AT[1]} h)`);
    else if (h < MESA_AT[0] * 1.05 || h > MESA_AT[1] * .95) close.push(`seed ${seed}: Mesa founded at ${h.toFixed(2)} h`);
    if (h != null) {
      // never before the Falls era's firsts: its top workshop and its charter (the Silver Falls floor box's rule, 2026-11-24)
      const tg = r.goals['f-telegraph'];
      if (tg == null || tg > r.found) misses.push(`seed ${seed}: the Mesa came before the Telegraph Works`);
      if (!r.signed) misses.push(`seed ${seed}: the Mesa came before the Falls' charter`);
      if (r.w10 == null || r.w10 < MESA_W10[0] * 60 || r.w10 > MESA_W10[1] * 60) misses.push(`seed ${seed}: Mesa wave 10 at ${r.w10 == null ? 'never' : (r.w10 / 60).toFixed(1) + ' min'} (want ${MESA_W10[0]}-${MESA_W10[1]})`);
      if (r.early.length) misses.push(`seed ${seed}: the Mesa breached in waves ${r.early.join(',')}`);
      // Tar Seep, its outpost (part 3): won within Sandy Bend's limit of getting there, as every outpost before it
      if (r.ts == null || r.ts > SB_MAX * 60) misses.push(`seed ${seed}: Tar Seep won at ${r.ts == null ? 'never' : (r.ts / 60).toFixed(1) + ' min'} (want within ${SB_MAX} min)`);
      for (const x of MESA_GOALS) if (r.goals[x.id] == null || r.goals[x.id] > x.within * 60) misses.push(`seed ${seed}: goal ${x.id} not done within ${x.within} min`);
    }
  }
  // no workshop waits for a good the market sold meanwhile, judged on the pool of every seed's minutes (tools/sold-gate.js)
  { const v = soldVerdict(runs.filter(x => x.r).map(({ seed, r }) => ({ seed, stalls: r.stalls })));
    console.log('Mesa first hour, minutes a workshop waited for a good sold meanwhile, over every seed: ' + Object.entries(v.pooled).map(([id, [c, b]]) => id + ' ' + c + '/' + b).join(', '));
    misses.push(...v.misses); close.push(...v.close);
    // and none is held for the towers' reserve over a third of its minutes (the aluminum box)
    const h = heldVerdict(runs.filter(x => x.r).map(({ seed, r }) => ({ seed, stalls: r.stalls })));
    console.log('Mesa first hour, minutes a workshop was held for the towers, over every seed: ' + Object.entries(h.pooled).map(([id, [c, b]]) => id + ' ' + c + '/' + b).join(', '));
    misses.push(...h.misses); close.push(...h.close); }
  // the variety report for the Mesa's first hour (part 2a): what each kind did over every seed, and where the Tesla Coil
  // was built; no kind does more than SHARE_MAX of the damage (the town gate of tools/balance.js)
  const dealt = {}, built = {};
  for (const { r } of runs) if (r && r.dealt) { for (const [kk, n] of Object.entries(r.dealt)) dealt[kk] = (dealt[kk] || 0) + n; for (const [kk, n] of Object.entries(r.bought || {})) if (n) built[kk] = (built[kk] || 0) + 1; }
  const tot = Object.values(dealt).reduce((a, b) => a + b, 0) || 1;
  console.log('Mesa first hour, damage by kind over every seed: ' + Object.entries(dealt).sort((a, b) => b[1] - a[1]).map(([kk, n]) => kk + ' ' + Math.round(100 * n / tot) + '%').join(', ') + ' | seeds that built each kind: ' + Object.entries(built).map(([kk, n]) => kk + ' ' + n).join(', '));
  for (const [kk, n] of Object.entries(dealt)) { if (n / tot > SHARE_MAX) misses.push(`the Mesa: ${kk} does ${Math.round(100 * n / tot)}% of the damage (want at most ${Math.round(100 * SHARE_MAX)}%)`); else if (n / tot > SHARE_MAX * .9) close.push(`the Mesa: ${kk} does ${(100 * n / tot).toFixed(1)}% of the damage`); }
  // the patrol helps the towers and never leads them (the airfield, part 3): with its upgrades bought in the hour, the
  // planes do at most PLANES_MAX of the Mesa's first-hour damage (part 1 read 16%; the first upgrade prices read 30%).
  // Counted on every wave of the hour, beaten or lost, for the towers and the planes alike (play in tools/balance.js
  // keeps a lost wave's damage at its breach). Until 2026-12-07 it read the planes on every wave against the towers on
  // beaten waves only, so the towers' part of each wave lost at the Mesa's wall was left out: 24.3% that way, printed
  // close for fifteen releases (the planes' share box, PLAN.md M7). The two other counts print beside it.
  { const lost = {}; for (const { r } of runs) for (const [kk, n] of Object.entries((r && r.lost) || {})) lost[kk] = (lost[kk] || 0) + n;
    const pl = (dealt.planes || 0) + (lost.planes || 0), all = tot + Object.values(lost).reduce((a, b) => a + b, 0) || 1, p = pl / all;
    const old = runs.reduce((a, { r }) => a + ((r && r.planesAll) || 0), 0);
    // after the hour, while the bot plays on (beaten waves only): printed, not gated; the patrol is meant to help most at a wall
    const late = {}; for (const { r } of runs) for (const [kk, n] of Object.entries((r && r.late) || {})) late[kk] = (late[kk] || 0) + n;
    const lt = Object.values(late).reduce((a, b) => a + b, 0);
    if (lt) console.log(`Mesa past its first hour (beaten waves): ${Object.entries(late).sort((a, b) => b[1] - a[1]).map(([kk, n]) => kk + ' ' + Math.round(100 * n / lt) + '%').join(', ')}`);
    console.log(`Mesa first hour, the planes' share of every wave ${(100 * p).toFixed(1)}% (of beaten waves ${(100 * (dealt.planes || 0) / tot).toFixed(1)}%, of lost waves ${(100 * (lost.planes || 0) / (all - tot || 1)).toFixed(1)}%; the old count ${(100 * old / (tot - (dealt.planes || 0) + old || 1)).toFixed(1)}%)`);
    if (p > PLANES_MAX) misses.push(`the Mesa: the planes do ${Math.round(100 * p)}% of the damage (want at most ${Math.round(100 * PLANES_MAX)}%)`); else if (p > PLANES_MAX * .9) close.push(`the Mesa: the planes do ${(100 * p).toFixed(1)}% of the damage`); }
  const airSeeds = runs.filter(({ r }) => r && r.air && r.air.built != null).length;
  console.log(`Airfield built in the Mesa's first hour on ${airSeeds} of ${runs.length} seeds`);
  if (airSeeds < AIR_SEEDS) misses.push(`the Airfield built on ${airSeeds} of ${runs.length} seeds (want at least ${AIR_SEEDS})`);
  if ((built.tesla || 0) < TESLA_SEEDS) misses.push(`the Tesla Coil built in the Mesa on ${built.tesla || 0} of ${runs.length} seeds (want at least ${TESLA_SEEDS})`);
  for (const c of close) console.log('close ' + c);
  console.log((misses.length ? 'FAIL ' + misses.join('; ') : 'ok Thunder Mesa founded at ' + MESA_AT.join('-') + ' h on every seed, after the Telegraph Works and the Falls charter, wave 10 at 7-9 min') + ` (${((Date.now() - t0) / 60000).toFixed(1)} min)`);
  process.exitCode = misses.length ? 1 : 0;
} else {
  const SEED = +arg('seed'), STRATEGY = arg('strategy', 'active'), t0 = Date.now();
  const snapFile = path.join('.checks', 'mesa-snap-' + SEED + '.json');
  let g, goals = {}, fallsAt = null;
  if (process.argv.includes('--snap') && fs.existsSync(snapFile)) {
    g = loadGame(decode(fs.readFileSync(snapFile, 'utf8')).game);
    for (const t of Object.values(g.towns)) for (let i = 0; i < +arg('nudge', 0); i++) t.rng.u32();
  }
  else {
    const e = empire(SEED, 'active', { capital: true, falls: true });
    if (!e.game.towns.falls) { console.log(`seed ${SEED}: Silver Falls never opened`); process.exit(1); }
    g = e.game; goals = e.goals; fallsAt = e.fallsFound;
    fs.mkdirSync('.checks', { recursive: true }); fs.writeFileSync(snapFile, encode(g, 0));
  }
  // --airhit H: another patrol shot in this process only (the planes' share gate's seen-red run: .06 read 19-37% in part 1)
  if (arg('airhit') != null) AIR.hit = +arg('airhit');
  const F = TOWNS.mesa.found;
  for (const x of ['deeds', 'wave', 'coins']) if (arg(x) != null) F[x] = +arg(x);
  const now = () => g.stats.steps * .25, out = { capital: now() };
  g.bus.on('goal:done', e => { goals[e.id] ??= now(); });
  // the freight planes' loads (the airfield, part 2): how many, and the coins paid for the bought ones
  const freight = { loads: 0, bought: 0, coins: 0, goods: {} };
  g.bus.on('air:freight', e => { freight.loads++; if (!e.from) { freight.bought++; freight.coins += e.coins; } freight.goods[e.good] = (freight.goods[e.good] || 0) + 1; });
  const pick0 = capitalPick(g, out, now, t => Object.values(g.towns).filter(x => x !== t)), stalls = {};
  let lastMin = -1, sold0 = {}, else0 = {};
  // sale coins of a good by every place but the Mesa, since load (town.tally, src/core/town.js)
  const soldElse = (g2, good) => Object.values(g2.towns).reduce((a, x) => a + (x.id === 'mesa' ? 0 : (x.tally || {})['sale:' + good] || 0), 0);
  // each minute in the Mesa: every workshop built there, and whether it stands stalled
  // --perwave: each Mesa wave as it ends, the towers' damage and the planes' in it, and the towers standing (the planes'
  // share box, PLAN.md M7)
  let pw = null;
  out.pick = (g2, t, r) => {
    pick0(g2, t, r);
    if (process.argv.includes('--perwave') && g2.towns.mesa) {
      const m2 = g2.towns.mesa, tw = Object.values((g2.dealt || {}).mesa || {}).reduce((a, b) => a + b, 0), pl = ((g2.airDealt || {}).mesa || {}).planes || 0;
      if (!pw) pw = { wave: m2.wave, tw, pl, at: now() };
      else if (m2.wave !== pw.wave) {
        const dT = tw - pw.tw, dP = pl - pw.pl;
        console.log(`  wave ${pw.wave} at ${((now() - out.mesaFound) / 60).toFixed(1)} min: towers ${Math.round(dT)}, planes ${Math.round(dP)} = ${(100 * dP / (dT + dP || 1)).toFixed(1)}% | ${m2.towers.length} towers, levels ${m2.towers.reduce((a, x) => a + x.level, 0)}, planes ${g2.shared.air && g2.shared.air.built ? JSON.stringify(g2.shared.air.ups) : 'none'}, coins ${Math.round(g2.shared.purse.coins)}`);
        pw = { wave: m2.wave, tw, pl, at: now() };
      }
    }
    const m = g2.towns.mesa, at = Math.floor(now() / 60);
    if (!m || at === lastMin) return;
    lastMin = at;
    // [stalled, built, stalled while the market sold its good this minute, held for the towers]. A minute held for the towers counts only
    // when another place sold the good: the Mesa's own market never sells under its tower reserve, but a route that
    // leaves the Mesa's yard under what its towers hold while the maker sells the rest is the bug this gate is for (the
    // sold-meanwhile gate's luck box: with held minutes left out, the old route rule's Tire Works read 1 of 58 minutes)
    const sold = { ...((g2.shared.market || {}).sold || {}) }, els = {};
    for (const id of TOWNS.mesa.buildings) if (m.level(id) > 0 && Object.keys(BUILDINGS[id].inputs).length) {
      const x = stalls[id] ||= [0, 0, 0, 0], st = stallOf(g2, m, id); x[1]++;
      if (!st) continue;
      x[0]++;
      if (st.held) x[3]++;
      if (st.held) { const e = els[st.good] ??= soldElse(g2, st.good); if (e - (else0[st.good] ?? e) > 0) x[2]++; }
      else if ((sold[st.good] || 0) - (sold0[st.good] ?? sold[st.good] ?? 0) > 1) x[2]++;
    }
    sold0 = sold;
    else0 = {};
    for (const good of Object.keys(sold)) else0[good] = soldElse(g2, good);
  };
  console.log(`founding rule: Falls wave ${F.wave}, deeds ${F.deeds || 0}, coins ${k(F.coins)}, Rail Office ${F.nodes.transport}`);
  console.log(`seed ${SEED}: from ${(now() / 3600).toFixed(2)} h of play, purse ${k(g.town.coins)}`);
  toMesa(SEED, g, STRATEGY, out, now, { saveMinutes: arg('save') == null ? undefined : +arg('save'), log: ([h, purse, all, best, rail, deeds, pays]) => console.log(`  ${h} h: purse ${k(purse)}, ${k(all)} a minute, Falls best wave ${best}, Rail Office ${rail}, deeds ${deeds}, the Falls' charter pays ${pays}`) });
  // the game an hour into the Mesa, which tools/radium-road.js plays on from (Radium Springs part 1b)
  if (out.mesa && STRATEGY === 'active' && arg('nudge') == null && arg('tag') == null) fs.writeFileSync(path.join('.checks', 'radium-snap-' + SEED + '.json'), encode(g, 0));
  const found = out.mesaFound == null ? 'never' : (out.mesaFound / 3600).toFixed(2) + ' h';
  const w10 = out.mesa && out.mesa.w10 != null ? (out.mesa.w10 / 60).toFixed(1) + ' min' : 'never';
  console.log(`seed ${SEED} ${STRATEGY}: Thunder Mesa founded at ${found} (want ${MESA_AT[0]}-${MESA_AT[1]} h), held ${Math.round((out.mHeld || 0) / 60)} min to save, Mesa wave 10 at ${w10} (want ${MESA_W10[0]}-${MESA_W10[1]}) after ${MESA_PLAY} min there, took ${((Date.now() - t0) / 60000).toFixed(1)} min`);
  if (out.mSigned) console.log(`  signed the Falls' charter at ${(out.mSigned.at / 3600).toFixed(2)} h, wave ${out.mSigned.wave}, ${out.mSigned.deeds} deeds`);
  if (out.ts) console.log(`  Tar Seep won in ${out.ts.won == null ? 'never' : (out.ts.won / 60).toFixed(1) + ' min'}, breaches ${out.ts.breaches.join(',') || 'none'}, towers ${g.towns.tarseep.towers.map(t => t.kind[0] + t.level).join(' ')}`);
  if (out.mesa) {
    const m = g.towns.mesa;
    console.log(`  Mesa breaches ${out.mesa.breaches.join(',') || 'none'}, best wave ${m.bestWave}, towers ${m.towers.map(t => t.kind[0] + t.level).join(' ')}`);
    console.log(`  buildings ${TOWNS.mesa.buildings.filter(b => m.level(b)).map(b => b + ' ' + m.level(b)).join(', ')}`);
    const A = out.mesa.air;
    console.log(`  stalled minutes of built: ${Object.entries(stalls).map(([id, [a, b, c]]) => id + ' ' + a + '/' + b + ' (' + c + ' with its good sold)').join(', ')}`);
    console.log(`  freight: ${freight.loads} loads (${freight.bought} bought for ${k(freight.coins)} coins) ${JSON.stringify(freight.goods)}, Mesa made ${JSON.stringify(Object.fromEntries(Object.entries(m.made || {}).map(([x, n]) => [x, Math.round(n)])))}`);
    console.log(`  Airfield ${A && A.built != null ? 'built ' + Math.round((A.built - out.mesaFound) / 60) + ' min after the Mesa, patrol moved ' + A.moves + ' times, minutes over ' + Object.entries(A.where).map(([id, n]) => id + ' ' + n).join(', ') : 'not built'}`);
    if (A && A.ups) console.log(`  Airfield upgrades started: ${A.ups.map(([id, L, at]) => id + ' ' + L + ' at ' + Math.round((at - out.mesaFound) / 60) + ' min').join(', ') || 'none'}; done ${JSON.stringify(g.shared.air.ups)}${g.shared.air.work ? ', under way ' + g.shared.air.work.id + ' ' + JSON.stringify(Object.fromEntries(Object.entries(g.shared.air.work.got).map(([x, n]) => [x, Math.round(n)]))) : ''}`);
  }
  console.log('result ' + JSON.stringify({ seed: SEED, falls: fallsAt, found: out.mesaFound, held: out.mHeld || 0, signed: out.mSigned, w10: out.mesa ? out.mesa.w10 : null, early: out.mesa ? out.mesa.breaches.filter(w => w <= 3) : [], ts: out.ts ? out.ts.won : null, tsBreaches: out.ts ? out.ts.breaches : [], log: out.mLog, goals, dealt: out.mesa ? { ...out.mesa.dealt, ...(out.mesa.planes ? { planes: out.mesa.planes } : {}) } : {}, planesAll: out.mesa ? out.mesa.airDealt.planes || 0 : 0, lost: out.mesa ? { ...out.mesa.lostDealt, planes: out.mesa.planesLost } : {}, late: out.mesa ? { ...out.mesa.late, planes: out.mesa.planesLate } : {}, bought: out.mesa ? out.mesa.bought : {}, air: out.mesa ? out.mesa.air : null, freight, stalls }));
}
