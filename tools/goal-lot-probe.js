// node tools/goal-lot-probe.js <dir> [sizes] [scenes]: the goal's lot with a card open, in a probe (rule 12, the fix box
// "the goal's lot is plain to find with a card open", 2026-12-12). It runs the shots' Gulch run (`SHOT_SIZES`, default
// phone,land) and at each named scene (default path,pit,fork,foreman) prints, in the check's own state (rule 12b,
// tools/goal-lot-page.js), the lot the goal names: its middle and its plot's box on screen, how much of the plot is clear
// of every bar, card and strip, its tag, and the strip, card and selection boxes. It prints "goal-lot red" for a scene
// where the goal names a lot that is not seen (under 9 of its 25 points clear) while no card names it as a button.
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = process.argv[2];
if (!dir) { console.log('usage: node tools/goal-lot-probe.js <dir> [sizes] [scenes]'); process.exit(2); }
const scenes = (process.argv[4] || 'path,pit,fork,foreman').split(',');
const env = { ...process.env, SHOT_SIZES: process.argv[3] || 'phone,land', SHOT_NAMES: scenes.join(','), SHOT_PROBE: "import(new URL('tools/goal-lot-page.js', location.href).href).then(m => m.look())" };
const kid = spawn(process.execPath, [path.join(root, 'tools/shots.js'), dir, 'gulch'], { cwd: root, env });
let text = '';
kid.stdout.on('data', d => { text += d; });
kid.stderr.on('data', d => { text += d; });
const code = await new Promise(r => kid.on('close', r));
let red = 0, seen = 0;
for (const line of text.split('\n')) {
  const m = line.match(/^([\w-]+) (\w+) (\{.*\})\s*$/); if (!m || !scenes.includes(m[1])) continue;
  const o = JSON.parse(m[3]); seen++;
  const clear = o.plotSeen ? +o.plotSeen.split(' ')[0] : 0, bad = o.plot && o.card && clear < 9;
  if (bad) red++;
  console.log(m[1] + '-' + m[2], '"' + o.goal + '" lot', o.plot, 'open', o.open, bad ? '  LOT NOT SEEN' : '');
  console.log('  ground mark', JSON.stringify(o.lotMark), 'slide', JSON.stringify(o.slide));
  console.log('  mid', JSON.stringify(o.mid), 'plot', JSON.stringify(o.plotBox), o.plotSeen || '');
  console.log('  tag', JSON.stringify(o.tag), '\n  strip', JSON.stringify(o.strip), 'card', JSON.stringify(o.card), 'sel', JSON.stringify(o.sel), 'goods', JSON.stringify(o.goods));
}
for (const line of text.split('\n')) if (/lotMiss|its tag reads|page errors|exit/.test(line)) console.log('shots:', line.trim());
if (!seen) { console.log('no scene printed (shots exit ' + code + ')'); red++; }
console.log(red ? 'goal-lot red (' + red + ')' : 'goal-lot ok');
process.exit(red ? 1 : 0);
