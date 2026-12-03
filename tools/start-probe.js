// The map label placer from any start (box "the map label placer gives the same labels from any start", 2026.12.03):
// replays every captured trial in test/*.json from its own pins, from no pins and from every other capture's pins (only
// pins whose places are on this map), and prints where the results part: which labels show their name alone, and any
// label that lands more than 1 px away.
// Run: node tools/start-probe.js [--sides] (with --sides, the trial's last sides are cleared too, not only the pins)
import fs from 'node:fs';
import { trialLabels, trialClash, BADGE_GAP } from '../src/ui/map.js';

const dir = new URL('../test/', import.meta.url);
const caps = [];
for (const f of fs.readdirSync(dir).filter(f => /^map-trial.*\.json$/.test(f))) {
  const j = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8'));
  if (j.rs) caps.push([f.replace('.json', ''), j]);
  else for (const [k, v] of Object.entries(j)) caps.push([f.replace('.json', '') + ':' + k, v]);
}
const clearSides = process.argv.includes('--sides');
const run = (input, pins, sides) => {
  const { rs, cand, ...o } = JSON.parse(JSON.stringify(input));
  o.pins = pins ? JSON.parse(JSON.stringify(pins)) : null;
  if (sides !== undefined) o.sides = sides;
  const t0 = performance.now();
  const r = trialLabels(rs, cand, o);
  const bad = r.judged.filter(x => trialClash(x, r.judged, o.boxes, o.avoid, BADGE_GAP, o.open)).map(x => x.id);
  return { small: [...r.small].sort().join(','), at: Object.fromEntries(r.judged.map(x => [x.id, [x.x, x.y]])), bad: bad.join(','), ms: performance.now() - t0 };
};
let parts = 0, worst = 0;
for (const [name, input] of caps) {
  const ids = new Set(input.rs.map(r => r.id));
  const starts = [['own', input.pins || null], ['none', null]];
  for (const [n2, other] of caps) {
    if (n2 === name || !other.pins) continue;
    const p = Object.fromEntries(Object.entries(other.pins).filter(([id]) => ids.has(id)));
    if (Object.keys(p).length) starts.push([n2, p]);
  }
  const res = starts.map(([s, p]) => [s, run(input, p, clearSides ? {} : undefined)]);
  const base = res[1][1];
  const diff = res.filter(([, r]) => r.small !== base.small || Object.keys(base.at).some(id => Math.hypot(r.at[id][0] - base.at[id][0], r.at[id][1] - base.at[id][1]) > 1));
  worst = Math.max(worst, ...res.map(([, r]) => r.ms));
  if (diff.length) {
    parts++;
    console.log('PARTS ' + name + '  none: small [' + base.small + '] bad [' + base.bad + ']');
    for (const [s, r] of diff) {
      const moved = Object.keys(base.at).filter(id => Math.hypot(r.at[id][0] - base.at[id][0], r.at[id][1] - base.at[id][1]) > 1);
      console.log('   from ' + s + ': small [' + r.small + '] bad [' + r.bad + '] moved [' + moved.join(',') + ']');
    }
  } else console.log('same  ' + name + ' (' + starts.length + ' starts) small [' + base.small + '] bad [' + base.bad + ']');
}
console.log(parts ? 'start-probe: ' + parts + ' of ' + caps.length + ' captures part' : 'start-probe: all ' + caps.length + ' captures the same from every start', '(slowest ' + worst.toFixed(1) + ' ms)');
