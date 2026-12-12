// node tools/sheet.js <dir> [set,...] [cell]: the model contact sheet (Evaluation 3, Sharper part 3). Every model the
// game draws, one cell each, from the town view's camera angle under the game's lights (tools/sheet.html), one PNG per
// set: buildings (tier 0), tall (tier 4, the top level mark), towers (each kind at level 1, each path at 10, each fork
// at 20, and fails when a tower's two paths draw under 0.25 of their colors apart at 10 or under either fork at 20),
// foes (every raider and boss) and capital (the six institutions). The buildings and tall sets draw each model at its
// plot's size from one shared frame, so they compare cell by cell, and tall fails a building whose level-100 drawing
// is under 1.03 times its level-50 one (Sharper part 3c). The cell is 120 px by default (about twice
// a building's size in a phone's home view); pass 60 to see them near the size play draws them.
import fs from 'node:fs';
import path from 'node:path';
import { start } from './serve.js';
import { chromium } from './cdp.js';

const dir = path.resolve(process.argv[2] || 'shots');
const SETS = (process.argv[3] || 'buildings,tall,towers,foes,capital').split(',');
const CELL = +(process.argv[4] || 120);
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(dir, { recursive: true });

const srv = await start(0), b = await chromium.launch();
let bad = 0;
try {
  for (const set of SETS) {
    const p = await b.newPage({ viewport: { width: 1200, height: 1400 } });
    await p.goto(srv.url + 'tools/sheet.html?set=' + set + '&cell=' + CELL);
    let s = null;
    for (let i = 0; i < 150 && !(s = await p.evaluate(() => window.__sheet || null)); i++) await sleep(100);
    if (!s) { console.log('FAIL', set, 'the sheet never finished'); bad++; await p.close(); continue; }
    const errs = s.out.filter(([, v]) => String(v).startsWith('error'));
    for (const [l, v] of errs) console.log('FAIL', set, l, v);
    // the towers set's pair lines (Sharper part 3b): how far apart each tower's two paths draw, with the line they need
    for (const [l, v] of s.out) if (l.includes(' / ') && !String(v).startsWith('error')) console.log(set, l, v);
    bad += errs.length;
    const f = path.join(dir, `sheet-${set}${CELL === 120 ? '' : '-' + CELL}.png`);
    await p.screenshot({ path: f, clip: { x: 0, y: 0, width: s.cols * s.cell, height: s.rows * s.cell } });
    console.log(set, s.n, 'models', f);
    await p.close();
  }
} finally { await b.close(); srv.close(); }
console.log(bad ? 'sheet FAIL ' + bad : 'sheet ok');
process.exit(bad ? 1 : 0);
