// node tools/bots.js <dir> [balance firstplay idle climb-probe stall-probe]: runs the release bots side by side, each into <dir>/<name>.txt,
// and prints one line per bot with its last verdict line and exit code. Exits 1 when any bot fails.
// (2026.11.21-8: a hand-written shell line put two of three bots in the background with no output folder, and the run
// waited ten minutes for files that were never written. How the task works, step 6, starts the bots with this.)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { root } from './serve.js';
import { closeBoxes, splitDecided } from './close-history.js';

const [dir, ...pick] = process.argv.slice(2);
if (!dir) { console.error('usage: node tools/bots.js <dir> [balance firstplay idle]'); process.exit(2); }
fs.mkdirSync(dir, { recursive: true });
const names = pick.length ? pick : ['balance', 'firstplay', 'idle', 'climb-probe', 'strategy-empire', 'mesa-road', 'mesa-newcomer', 'radium-road', 'radium-newcomer', 'stall-probe', 'goal-save-probe'];
/* A bot that reads what another writes starts once that one ends (2026.11.27-9: mesa-newcomer reads the Falls-era
   games mesa-road keeps in .checks/mesa-snap-N.json, and started beside it, so it judged the last run's build). */
// radium-road and radium-newcomer play on from the Mesa-hour games mesa-road keeps in .checks/radium-snap-N.json
// (Radium Springs parts 1b and 2a2)
// goal-save-probe plays its Mesa and Radium eras from both snaps (the goal saves box, 2026-12-03)
const AFTER = { 'mesa-newcomer': 'mesa-road', 'radium-road': 'mesa-road', 'radium-newcomer': 'mesa-road', 'goal-save-probe': 'mesa-road' };
const started = {};
const run1 = name => new Promise(done => {
  const file = path.join(dir, name + '.txt'), out = fs.openSync(file, 'w'), t0 = Date.now();
  const p = spawn(process.execPath, [path.join(root, 'tools', name + '.js')], { cwd: root, stdio: ['ignore', out, out] });
  p.on('exit', code => {
    fs.closeSync(out);
    const lines = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/), verdict = lines.filter(l => /^(ok|FAIL)/.test(l));
    done({ name, code, min: ((Date.now() - t0) / 60000).toFixed(1), verdict: verdict.length ? verdict.join(' | ') : lines[lines.length - 1] });
  });
});
const runs = [];
for (const name of names) {
  const dep = AFTER[name] && names.includes(AFTER[name]) ? started[AFTER[name]] : null;
  started[name] = dep ? dep.then(() => run1(name)) : run1(name);
  runs.push(started[name]);
}
const res = await Promise.all(runs);
for (const r of res) console.log(`${r.name}: exit ${r.code} in ${r.min} min | ${r.verdict}`);
/* Rule 67 by a check (roadmap review, 2026-12-06): a gate that prints a close line three releases in a row gets its own
   box. The rule was written, and mesa-road's "close the Mesa: the planes do 23.7%" still printed for eleven releases with
   no box until laws tipped it red. Every bot's close lines (numbers taken out) are kept per version in
   .checks/close-history.json; one close in this run and the two versions before prints BOX with the line. */
const hist = path.join(root, '.checks', 'close-history.json'), version = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).version;
const closes = [], raws = {};
for (const r of res) {
  const file = path.join(dir, r.name + '.txt');
  if (!fs.existsSync(file)) continue;
  // the lines without a backslash in the source (rule 9): split on the line feed, then drop a carriage return
  for (const raw of fs.readFileSync(file, 'utf8').split(String.fromCharCode(10))) { const l = raw.split(String.fromCharCode(13)).join(''); if (/^close /.test(l)) { const n = r.name + ': ' + l.replace(/[0-9]+([.][0-9]+)?/g, '#'); closes.push(n); (raws[n] ||= []).push(r.name + ': ' + l); } }
}
let h = { runs: [] };
try { h = JSON.parse(fs.readFileSync(hist, 'utf8')); } catch (e) { /* the first run */ }
const { kept, boxes } = closeBoxes(h, version, names, closes);
try { fs.writeFileSync(hist, JSON.stringify(kept)); } catch (e) { console.log('close history not written: ' + e.message); }
const { owed, quiet } = splitDecided(boxes, raws);
for (const b of owed) console.log(`BOX close ${b.n} releases in a row (rule 67: give it its own box): ${b.line}`);
for (const b of quiet) console.log(`decided close ${b.n} releases in a row, numbers unchanged (${b.why}): ${b.line}`);
process.exitCode = res.some(r => r.code) ? 1 : 0;
