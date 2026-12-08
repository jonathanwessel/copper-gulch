// node tools/conv-life.js [--seeds 6] [--minutes 60]: the second life's first hour (M7, the top layer parts 2a3 and 2b).
// Each seed's game at the Convention's offer (.checks/conv-snap-N.json, kept by tools/radium-road.js --conv 45) calls
// the Convention and plays on as the active player from Dry Creek (balance.js empire, the release bots' own first hour),
// beside a first life of the same seed. The second life plays twice, once with the first side of every Legacy pair
// picked at its first minute (Old Trails, Capital Plans) and once with the other (Land Claims, Old Favors), so the bots
// pick every side in some run (part 2b's gate; which side is the better pick is measured by part 3's second life, which
// plays on to the Capital and the later towns, where the other sides act). It prints when Dry Creek was won and Iron
// Ridge founded in each life, and the Legacy held. Gate: every second life plays its hour with no crash, with Legacy on
// its coins and its picks held, and Old Trails opens Iron Ridge at its own wave (10 fewer than the first life's).
import fs from 'node:fs';
import path from 'node:path';
import { loadGame } from '../src/core/setup.js';
import { decode } from '../src/core/save.js';
import { callConvention, legacyHeld } from '../src/core/convention.js';
import { pickLegacy, legacyPick, foundRule } from '../src/core/legacy.js';
import { LEGACY_PERKS } from '../src/data/legacy.js';
import { TOWNS } from '../src/data/towns/index.js';
import { empire } from './balance.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? +process.argv[i + 1] : d; };
const SEEDS = arg('seeds', 6), MIN = arg('minutes', 60);
const fails = [];
const m = s => s == null ? 'never' : (s / 60).toFixed(1) + ' min';
const SIDES = ['a', 'b'];
const label = side => LEGACY_PERKS.map(p => p[side].name).join(' + ');
console.log('seed | Legacy | Dry Creek won (1st life / ' + SIDES.map(label).join(' / ') + ') | Iron Ridge founded (same)');
for (let seed = 1; seed <= SEEDS; seed++) {
  const f = path.join('.checks', 'conv-snap-' + seed + '.json');
  if (!fs.existsSync(f)) { fails.push('seed ' + seed + ': no ' + f + ' (run tools/radium-road.js --conv 45 first)'); continue; }
  const raw = fs.readFileSync(f, 'utf8');
  const one = empire(seed, 'active', { gulchMinutes: MIN, ridgeMinutes: 1 });
  const lives = [];
  for (const side of SIDES) {
    const g = loadGame(decode(raw).game);
    const paid = callConvention(g);
    if (paid < 1) { fails.push('seed ' + seed + ': the snap is not at the offer'); break; }
    for (const p of LEGACY_PERKS) if (!pickLegacy(g, p.id, side)) fails.push('seed ' + seed + ': could not pick ' + p[side].name);
    const from = g.stats.steps * .25;
    let two;
    try { two = empire(seed, 'active', { game: g, gulchMinutes: MIN, ridgeMinutes: 1 }); } catch (e) { fails.push('seed ' + seed + ' ' + label(side) + ': the second life crashed: ' + (e.stack || e).toString().split('\n').slice(0, 3).join(' / ')); continue; }
    const legacy = g.towns.drycreek.mods.explain('income', 1).parts.find(p => p.source === 'Legacy');
    if (!legacy) fails.push('seed ' + seed + ': no Legacy on the coins of the new life');
    for (const p of LEGACY_PERKS) if (legacyPick(g, p.id) !== side) fails.push('seed ' + seed + ': the pick of ' + p.id + ' was lost');
    // Old Trails: the Ridge opens at the Gulch's wave 10 fewer than its data's (the bot founds it at canFound)
    if (side === 'a' && two.found != null && g.towns.ridge && foundRule(g, 'ridge').wave !== TOWNS.ridge.found.wave - LEGACY_PERKS[0].a.found.wave) fails.push('seed ' + seed + ': Old Trails did not move the wave that opens the Ridge');
    lives.push({ g, two, from, side });
  }
  const found = (o, base) => o.found == null ? null : o.found - base;
  // empire() counts a given game's time from the life's start (2026-12-07, part 3), so no base comes off
  console.log(`  ${seed} | ${lives[0] ? legacyHeld(lives[0].g) : '-'} | ${m(one.dc && one.dc.won)} / ${lives.map(l => m(l.two.dc && l.two.dc.won)).join(' / ')} | ${m(found(one, 0))} / ${lives.map(l => m(found(l.two, 0))).join(' / ')}`);
}
if (fails.length) { console.log('FAIL second life\n' + fails.join('\n')); process.exit(1); }
console.log('ok second life: ' + SEEDS + ' seeds played their first hour after the Convention, with each side of every Legacy pair');
