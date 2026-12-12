// node tools/lot-edge-probe.js <dir> [sizes]: the path-land red of 2026.12.11-5 in a probe (rule 12, rule 18). It runs
// the shots' Gulch run (`SHOT_SIZES`, default land) with only the path scene shot, and at that scene, in the check's own
// state (rule 12b), tools/lot-edge-sweep.js slides the lot the goal names to points left of the Mortar card's edge, one by
// one: the shots read "its tag reads nothing" at a lot 44 px left of the card (point 290,130 card 334,97-850,390). For
// each point it prints where the lot stands, whether its tag shows and the boxes, and "lot-edge red" when a lot more than
// 30 px clear of the card (the check's own excuse) hides its tag, or when the goal names no lot there (nothing measured).
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = process.argv[2];
if (!dir) { console.log('usage: node tools/lot-edge-probe.js <dir> [sizes]'); process.exit(2); }
const env = { ...process.env, SHOT_SIZES: process.argv[3] || 'land', SHOT_NAMES: 'path', SHOT_PROBE: "import(new URL('tools/lot-edge-sweep.js', location.href).href).then(m => m.sweep())" };
const kid = spawn(process.execPath, [path.join(root, 'tools/shots.js'), dir, 'gulch'], { cwd: root, env });
let text = '';
kid.stdout.on('data', d => { text += d; });
kid.stderr.on('data', d => { text += d; });
const code = await new Promise(r => kid.on('close', r));
let red = 0, seen = 0;
for (const line of text.split('\n')) {
  const m = line.match(/^path (\w+) (\{.*\})\s*$/); if (!m) continue;
  const o = JSON.parse(m[2]); seen++;
  console.log(m[1], 'goal "' + o.goal + '" lot', o.plot, 'card', o.card, 'lot at start', JSON.stringify(o.start || null));
  if (!o.plot || !o.card) { red++; console.log('  nothing measured: the goal names no lot, or no card is open'); continue; }
  for (const r of o.rows) {
    // since the fix the tag slides clear of the card's edge, so a lot anywhere left of the card shows it (the shots' old
    // 30 px excuse is gone, rule 50)
    const bad = r.p && r.p[0] < r.card[0] && !r.shown; if (bad) red++;
    console.log('  dx', String(r.dx).padStart(3), 'lot', JSON.stringify(r.p), r.shown ? 'tag "' + r.text + '" ' + JSON.stringify(r.tag) : 'tag hidden', 'card', JSON.stringify(r.card), bad ? '  HIDDEN while its lot is clear of the card' : '');
  }
}
for (const line of text.split('\n')) if (/lotMiss|its tag reads|page errors|exit/.test(line)) console.log('shots:', line.trim());
if (!seen) { console.log('the path scene printed nothing (shots exit ' + code + ')'); red++; }
console.log(red ? 'lot-edge red (' + red + ')' : 'lot-edge ok');
process.exit(red ? 1 : 0);
