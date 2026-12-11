// node tools/fork-look.js <dir> [mortar|tesla|jam] : the level-20 fork marks as the home view shows them (clarity fix
// 8bb2 item 1, 8be item 6: Barrage, Shockwave and a Mortar with no fork, and Sky Hunter and Ground Strike, were told
// apart only zoomed in). `mortar2` stands both Mortar paths on the Mesa's pads, and the run fails when a tower it
// places is off screen or under a bar or button (Sharper part 3b). Puts a tower of each finish side by side in the town the bots raise it in (the Gulch's pits for
// the Mortar, the Mesa's pads for the Tesla Coil), shoots the home view at phone size with no card open, and a crop of
// each tower enlarged 3 times, so the look can be judged as a player sees it. `jam` puts a jammed Crossbow beside a
// free one in Radium Springs (8bd item 1). SHOT_SIZES=phone,land picks sizes (phone by default).
import fs from 'node:fs';
import path from 'node:path';
import { start } from './serve.js';
import { chromium } from './cdp.js';

const dir = path.resolve(process.argv[2] || 'shots');
const WHAT = (process.argv[3] || 'mortar,tesla').split(',');
const ALL = { phone: [400, 860], land: [860, 400], desk: [1366, 800] };
const SIZES = Object.fromEntries((process.env.SHOT_SIZES || 'phone').split(',').map(k => [k, ALL[k]]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(dir, { recursive: true });

// what to set up in the page: the town, then the towers (spot picks are made in the page from the board)
const CASES = {
  mortar: { town: 'gulch', setup: `(() => {
    const t = CG.game.town, B = t.def.board, pits = (B.pits || []).slice(0, 3);
    t.towers = t.towers.filter(x => !pits.includes(x.spot));
    pits.forEach((s, i) => t.towers.push({ spot: s, kind: 'mortar', level: 20, path: 'a', fork: [null, 'a', 'b'][i], cd: 0, spent: 0, pulses: 0 }));
    return pits.map((s, i) => [s, ['none', 'barrage', 'shockwave'][i]]);
  })()` },
  tesla: { town: 'mesa', setup: `(() => {
    const t = CG.game.town, B = t.def.board, pits = new Set(B.pits || []);
    const free = B.spots.map((_, i) => i).filter(i => !pits.has(i)).slice(0, 6);
    t.towers = t.towers.filter(x => !free.includes(x.spot));
    free.forEach((s, i) => t.towers.push({ spot: s, kind: 'tesla', level: 20, path: i < 3 ? 'b' : 'a', fork: [null, 'a', 'b'][i % 3], cd: 0, spent: 0 }));
    return free.map((s, i) => [s, ['rod', 'rod-sky', 'rod-ground', 'storm', 'storm-sky', 'storm-ground'][i]]);
  })()` },
  // the other kinds on the Mesa's pads, each path with no fork, side a and side b in one row of three (`mortar2` stands
  // Mortars there too, both paths: the Gulch's pits lie under the bars of a phone's home view, Sharper part 3b's read)
  ...Object.fromEntries(['crossbow', 'cannon', 'still', 'frost', 'mortar2'].map(key => [key, key === 'mortar2' ? 'mortar' : key]).map(([key, kind]) => [key, { town: 'mesa', setup: `(() => {
    const t = CG.game.town, B = t.def.board, pits = new Set(B.pits || []);
    const free = B.spots.map((_, i) => i).filter(i => !pits.has(i)).slice(0, 6);
    t.towers = t.towers.filter(x => !free.includes(x.spot));
    free.forEach((s, i) => t.towers.push({ spot: s, kind: '${kind}', level: 20, path: i < 3 ? 'a' : 'b', fork: [null, 'a', 'b'][i % 3], cd: 0, spent: 0, pulses: 0 }));
    return free.map((s, i) => [s, ['pa', 'pa-a', 'pa-b', 'pb', 'pb-a', 'pb-b'][i]]);
  })()` }])),
  jam: { town: 'radium', setup: `(() => {
    const t = CG.game.town, B = t.def.board, pits = new Set(B.pits || []);
    const free = B.spots.map((_, i) => i).filter(i => !pits.has(i)).slice(0, 4);
    t.towers = t.towers.filter(x => !free.includes(x.spot));
    free.forEach((s, i) => t.towers.push({ spot: s, kind: ['crossbow', 'cannon', 'tesla', 'frost'][i], level: 8, path: 'a', fork: null, cd: 0, spent: 0, jamT: 1e9 }));
    return free.map((s, i) => [s, 'jammed-' + ['crossbow', 'cannon', 'tesla', 'frost'][i]]);
  })()` },
};

const srv = await start(), b = await chromium.launch();
const wrote = [], errs = [], hidden = [];
try {
  for (const what of WHAT) for (const [size, [width, height]] of Object.entries(SIZES)) {
    const C = CASES[what], p = await b.newPage({ viewport: { width, height } });
    p.on('pageerror', e => errs.push(what + ' ' + size + ': ' + String(e.message).split('\n')[0]));
    await p.goto(srv.url + '?coach=off&start=' + C.town);
    for (let i = 0; i < 100 && !(await p.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
    await p.evaluate(() => { const n = document.getElementById('newsOk'); if (n) n.click(); localStorage.clear(); document.getElementById('play').click(); });
    for (let i = 0; i < 100 && !(await p.evaluate(() => !!(CG.town && CG.town.frames > 2))); i++) await sleep(100);
    await p.evaluate(() => { CG.game.town.waves.hold = true; });
    const list = await p.evaluate(C.setup);
    await p.evaluate(() => CG.town.rig.reset()); await sleep(2500);
    if (what === 'jam') await p.evaluate(() => { for (const x of CG.game.town.towers) if (x.jamT) x.jamT = 1e9; });
    const f = path.join(dir, `forklook-${what}-${size}.png`); await p.screenshot({ path: f }); wrote.push(f);
    // each tower enlarged: a box round its pad's rim and top, shot at 3 times
    for (const [spot, name] of list) {
      const r = await p.evaluate(s => { const a = CG.town.projectSpot(s), B = CG.game.town.def.board, [x, z] = B.spots[s], q = CG.town.projectPoint(x, 0, z); return a && q ? { x: q.x, y: (a.y + q.y) / 2 } : null; }, spot);
      if (!r) { console.log(name + ' off screen'); hidden.push(what + ' ' + size + ' ' + name + ' off screen'); continue; }
      // the tower stands where the world is drawn, not under a bar or a button (Sharper part 3b: the `mortar` case stood
      // its towers in the Gulch's pits, under a phone's bars, and the reader judged a shot of the bars)
      const top = await p.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y); return e ? (e.tagName === 'CANVAS' ? 'canvas' : (e.id || e.className || e.tagName)) : 'nothing'; }, r);
      if (top !== 'canvas') hidden.push(`${what} ${size} ${name} under ${top}`);
      const w = 70, clip = { x: Math.max(0, r.x - w), y: Math.max(0, r.y - w), width: w * 2, height: w * 2 };
      const g = path.join(dir, `forklook-${what}-${name}-${size}.png`);
      await p.screenshot({ path: g, clip: { ...clip, scale: 3 } }).catch(async () => p.screenshot({ path: g, clip })); wrote.push(g);
      console.log(name, 'spot', spot, 'at', Math.round(r.x), Math.round(r.y));
    }
    await p.close();
  }
} finally { await b.close(); srv.close(); }
console.log(wrote.join('\n'));
if (hidden.length) { console.log('FAIL towers not on the drawn world:\n' + hidden.join('\n')); process.exit(1); }
if (errs.length) { console.log('page errors:\n' + [...new Set(errs)].slice(0, 20).join('\n')); process.exit(1); }
