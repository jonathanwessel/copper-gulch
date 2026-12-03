// node tools/near-probe.js <trials.json> [map.js path]: replays each map shot's label trial (kept by
// `SHOT_TRIALS=1 node tools/shots.js <dir>`) through the placer and prints the labels that land nearer another place's
// outline than their own (clarity fix 8au), the labels shown with their name alone, and those on trouble. A second
// path runs another build's placer on the same inputs (an A/B against the last release in a worktree).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const file = process.argv[2], mod = path.resolve(process.argv[3] || 'src/ui/map.js');
if (!file) { console.log('usage: node tools/near-probe.js <trials.json> [map.js]'); process.exit(1); }
const M = await import(pathToFileURL(mod).href);
const all = JSON.parse(fs.readFileSync(file, 'utf8'));
const gap = M.placeGap || ((a, b) => M.gapTo(a, b));
let shots = 0, flagged = 0, labels = 0;
for (const [name, input] of Object.entries(all)) {
  const { rs, cand, ...opts } = JSON.parse(JSON.stringify(input));
  const { small, judged } = M.trialLabels(rs, cand, opts);
  const { boxes, W, H } = opts, near = [];
  // with a card open the open place's label and a quiet one (rank 1 or less) hide where they read as another place's
  // (readsElse in src/ui/map.js); --nohide judges them shown, as the last release did
  const rank = Object.fromEntries(rs.map(r => [r.id, r.rank])), hide = !process.argv.includes('--nohide'), hid = [];
  for (const r of judged) {
    const me = M.badgeBox(r), own = boxes[r.id] ? gap(me, boxes[r.id]) : 0, mine = [];
    for (const [o, q] of Object.entries(boxes)) if (o !== r.id && q && q.r > 0 && q.l < W && q.b > 0 && q.t < H) { const g = gap(me, q); if (M.nearerOther ? M.nearerOther(me, boxes[r.id], q) : g < own) mine.push(r.id + '>' + o + ' ' + Math.round(own) + '/' + Math.round(g)); }
    if (mine.length && hide && opts.open && (r.id === opts.open || rank[r.id] <= 1)) hid.push(r.id); else near.push(...mine);
  }
  const bad = judged.filter(r => M.trialClash(r, judged, boxes, opts.avoid, M.BADGE_GAP, opts.open)).map(r => r.id);
  shots++; if (near.length) flagged++; labels += near.length;
  console.log(name.padEnd(28) + ' near: ' + (near.join(', ') || '-') + ' | small: ' + ([...small].join(',') || '-') + ' | trouble: ' + (bad.join(',') || '-') + (hid.length ? ' | hidden: ' + hid.join(',') : ''));
}
console.log('shots ' + shots + ', flagged ' + flagged + ', labels near ' + labels);
