// node tools/close-shots.js <dir> [tag]: Copper Gulch at phone size, zoomed in close on its buildings, its townsfolk
// and its towers, the view where the close-up detail shows (Sharper part 2). Takes the same three close views and the
// home view, so a before and an after can be laid side by side for the fresh-eyes reviewer. Prints whether the close
// detail was on in each (window.CG.town.board.near, null on a build without it).
import { start } from './serve.js';
import { chromium } from './cdp.js';
import fs from 'fs';
import path from 'path';

const dir = process.argv[2] || '.', tag = process.argv[3] || 'now';
fs.mkdirSync(dir, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const srv = await start(0), b = await chromium.launch({ args: ['--use-angle=swiftshader', '--use-gl=angle'] });
let bad = 0;
try {
  const p = await b.newPage({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, mobile: true });
  p.on('pageerror', e => { console.log('page error', e.message); bad++; });
  await p.goto(srv.url + '?coach=off&start=gulch');
  for (let i = 0; i < 100 && !(await p.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('cg-gfx', JSON.stringify({ tier: 'med', auto: false })); document.getElementById('play').click(); });
  for (let i = 0; i < 100 && !(await p.evaluate(() => !!(CG.town && CG.town.frames > 3))); i++) await sleep(100);
  await p.evaluate(() => {
    const t = CG.game.town; t.coins = 1e9;
    for (const [id, n] of Object.entries({ camp: 12, mine: 8, pit: 6, saw: 8, smelter: 5, kiln: 6, toolsmith: 4 })) t.buildings[id] = n;
    // a few towers on the pads nearest the yard, so the close view of a tower has one to show
    const spots = CG.game.town.def.board.spots;
    for (const [i, kind] of [[0, 'crossbow'], [1, 'cannon'], [2, 'crossbow'], [3, 'still']]) if (spots[i] && !t.towers.some(x => x.spot === i)) t.towers.push({ spot: i, kind, level: 6, path: 'a', fork: null, cd: 0, spent: 0, pulses: 0 });
  });
  await sleep(1500);
  // the views: [name, the thing to look at (a plot id, 'spot:N' or 'home'), distance, yaw turn]
  const views = [['home', 'home', 0, 0], ['yard', 'saw', 8, 0], ['folk', 'mine', 7, .5], ['tower', 'spot:0', 7, -.4]];
  for (const [name, at, dist, yaw] of views) {
    const r = await p.evaluate(async ([at, dist, yaw]) => {
      const tv = CG.town, rig = tv.rig, B = CG.game.town.def.board;
      if (at === 'home') rig.reset();
      else {
        const [x, z] = at.startsWith('spot:') ? B.spots[+at.slice(5)] : B.plots[at];
        rig.atHome = false; rig.t.x = x; rig.t.z = z + .6; rig.t.dist = Math.max(rig.min, dist); rig.t.yaw = (rig.home ? rig.home.yaw : rig.t.yaw) + yaw;
      }
      await new Promise(res => setTimeout(res, 1800));
      return { dist: +rig.c.dist.toFixed(1), near: tv.board.near === undefined ? null : tv.board.near, calls: tv.view.renderer.info.render.calls };
    }, [at, dist, yaw]);
    await p.screenshot({ path: path.join(dir, `close-${tag}-${name}.png`) });
    console.log(name, JSON.stringify(r));
  }
} finally { await b.close(); srv.close(); }
console.log(bad ? 'close-shots FAIL ' + bad : 'close-shots ok');
process.exit(bad ? 1 : 0);
