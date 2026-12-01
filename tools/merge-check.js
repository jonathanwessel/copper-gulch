// The merged buildings (Perf headroom part 3b): every building's still parts draw as one mesh per material, and the
// building's own still meshes stop drawing but stay in the pick list. smoke.js runs mergeCheck in the town in play;
// `node tools/merge-check.js` runs it alone in Copper Gulch (a short case, for seeing it red on a broken build).
// mergeCheck(page, raise) returns a list of problems (empty when all is well). It has one building's model rebuilt and
// checks the merged mesh is rebuilt to match: with raise, by raising the building past a level mark and back (the
// standalone run); without, in the view only, so smoke's game state is never touched (a level 10 could open things).
import { pathToFileURL } from 'node:url';

export async function mergeCheck(page, raise = false) {
  return page.evaluate(async raise => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), B = CG.town.board, t = CG.game.town, out = [];
    const { MAT } = await import('./src/render/kit.js'), kit = new Set(Object.values(MAT));
    // the vertices the merged mesh should hold: every building's still meshes in a kit material
    const owed = () => { let n = 0; for (const b of Object.values(B.bld)) for (const o of b.still || []) if (kit.has(o.material)) n += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; return n; };
    const held = () => B.built ? B.built.children.reduce((n, m) => n + m.geometry.attributes.position.count, 0) : 0;
    const look = when => {
      if (!B.built || !B.built.visible || !B.built.children.length) { out.push(when + ': no merged buildings mesh drawn'); return; }
      if (held() !== owed()) out.push(when + ': the merged mesh holds ' + held() + ' vertices, the buildings ' + owed());
      const shown = []; for (const [id, b] of Object.entries(B.bld)) for (const o of b.still) if (o.visible && kit.has(o.material)) shown.push(id);
      if (shown.length) out.push(when + ': still meshes drawn twice (' + [...new Set(shown)].join(', ') + ')');
      const pick = new Set(B.pickables), lost = Object.entries(B.bld).filter(([, b]) => !b.still.some(o => pick.has(o))).map(([id]) => id);
      if (lost.length) out.push(when + ': buildings no tap finds (' + lost.join(', ') + ')');
    };
    look('at load');
    // a level mark: the building's model is replaced, and the merged mesh with it
    const id = Object.keys(t.def.board.plots).find(k => t.level(k) > 0 && t.level(k) < 10) || Object.keys(t.def.board.plots).find(k => t.level(k) > 0);
    if (!id) { out.push('no building to raise'); return out; }
    const was = t.buildings[id], n0 = B.merges, v0 = held();
    if (!raise) { // the same model built again, in the view only
      B.bld[id].key = 'stale'; B.sync();
      if (B.merges === n0) out.push('a new model for ' + id + ' did not rebuild the merged mesh');
      look('after ' + id + ' was rebuilt');
      return out;
    }
    t.buildings[id] = was < 10 ? 10 : was < 25 ? 25 : was < 50 ? 50 : 100;
    await wait(700);
    if (B.merges === n0) out.push('raising ' + id + ' past a level mark did not rebuild the merged mesh');
    if (held() === v0) out.push('raising ' + id + ' left the merged mesh as it was (' + v0 + ' vertices)');
    look('after ' + id + ' went up');
    t.buildings[id] = was; await wait(700);
    look('after ' + id + ' went back');
    return out;
  }, raise);
}

/* The towers' bases: every still tower's base drawn in the battle's merged mesh, the tower whose card is open drawing
   its own (so it can rise), and merged again once its card closes and it settles. build: put three towers on the
   board first (the standalone run); without, it checks the towers already there, and says so when there are none. */
export async function towerCheck(page, build = false) {
  return page.evaluate(async build => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), bt = CG.town.battle, t = CG.game.town, out = [];
    const { MAT } = await import('./src/render/kit.js'), kit = new Set(Object.values(MAT));
    if (build) for (const [spot, kind] of [[0, 'crossbow'], [1, 'cannon'], [2, 'crossbow']]) if (!t.towers.some(x => x.spot === spot)) t.towers.push({ spot, kind, level: 3, path: null, cd: 0, spent: 0, pulses: 0 });
    await wait(700);
    if (!bt.towers.size) { out.push('no towers to check'); return out; }
    const count = o => o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
    const look = (when, own) => {
      let owed = 0; const twice = [], gone = [];
      for (const [spot, tw] of bt.towers) for (const o of tw.still) {
        if (!kit.has(o.material)) continue;
        if (spot === own) { if (!o.visible) gone.push(spot); } else { owed += count(o); if (o.visible) twice.push(spot); }
      }
      const held = bt.bases.children.reduce((n, m) => n + m.geometry.attributes.position.count, 0);
      if (!bt.bases.visible || held !== owed) out.push(when + ': the merged bases hold ' + held + ' vertices, the still towers ' + owed);
      if (twice.length) out.push(when + ': tower bases drawn twice (' + [...new Set(twice)].join(', ') + ')');
      if (gone.length) out.push(when + ': the open tower draws no base of its own');
    };
    look('towers standing', null);
    const spot = [...bt.towers.keys()][0];
    CG.town.select({ spot }); await wait(600);
    look('tower ' + spot + ' lifted', spot);
    if (!(bt.towers.get(spot).obj.position.y > .12)) out.push('the open tower did not rise (' + bt.towers.get(spot).obj.position.y.toFixed(3) + ')');
    CG.town.select(null); await wait(1200);
    look('tower ' + spot + ' set down', null);
    return out;
  }, build);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { start } = await import('./serve.js'), { chromium } = await import('./cdp.js');
  const srv = await start(0), b = await chromium.launch();
  let bad = ['did not run'];
  try {
    const p = await b.newPage({ viewport: { width: 400, height: 860 } });
    await p.goto(srv.url + '?coach=off&start=gulch');
    for (let i = 0; i < 150 && !(await p.evaluate(() => !!(window.CG && CG.ready))); i++) await new Promise(r => setTimeout(r, 100));
    await p.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
    for (let i = 0; i < 150 && !(await p.evaluate(() => !!(CG.town && CG.town.frames > 5))); i++) await new Promise(r => setTimeout(r, 100));
    bad = [...await mergeCheck(p), ...await mergeCheck(p, true), ...await towerCheck(p, true)];
  } finally { await b.close(); srv.close(); }
  for (const x of bad) console.log('FAIL ' + x);
  console.log(bad.length ? 'merge-check red' : 'merge-check ok');
  process.exit(bad.length ? 1 : 0);
}
