// node tools/ground-look.js <dir> [kind=falls|map|close ...] [variant ...]: the ground, shadow and edge looks of
// Sharper part 3d, side by side. Loads the late save an hour into Silver Falls (tools/fixtures/falls-hour.json) on the
// med tier and shoots, once for each variant: falls (the town at a phone's home view, as the shots draw it), map (the
// empire map in landscape) and close (the town zoomed in to 9 units at a phone's own sharpness, 3 times its pixels).
// Variants: base (the build as it is) and the page hooks below; each is put on and taken off inside one page, so a
// pair is judged in the same state (games/CLAUDE.md, "a change is judged by flipping it on and off inside one page").
// Before and after a change: run it in a worktree of the last release too, and compare the base shots.
import { start } from './serve.js';
import { chromium } from './cdp.js';
import fs from 'fs';
import path from 'path';

const dir = process.argv[2] || '.';
const want = process.argv.slice(3);
fs.mkdirSync(dir, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const VARIANTS = want.filter(w => !w.startsWith('kind=')).length ? want.filter(w => !w.startsWith('kind=')) : ['base'];
// falls and map as the shots draw them (a pixel ratio of 1), close: the Falls zoomed in at a phone's own sharpness
const ALL = [['falls', 400, 860, 1], ['map', 860, 400, 1], ['close', 400, 860, 3]];
const pick = want.filter(w => w.startsWith('kind=')).map(w => w.slice(5));
const KINDS = pick.length ? ALL.filter(k => pick.includes(k[0])) : ALL;
// a variant's page hook: (view, on) puts it on (on true) or back (on false) on a view's scene
const HOOKS = {
  base: () => {},
  // the ground drawn with smooth normals instead of one normal a triangle
  smooth: (v, on) => { v.scene.traverse(o => { if (o.name === 'ground' && o.material) { o.material.flatShading = !on; o.material.needsUpdate = true; } }); },
  // the sun's shadow box fitted round the ground the camera sees (its four corners on the ground, the far ones at most
  // 40 units out), with 2 units to spare for tall things
  tight: (v, on) => {
    const sc = v.sun.shadow.camera;
    if (!on) { Object.assign(sc, window.__box); sc.updateProjectionMatrix(); v.renderer.shadowMap.needsUpdate = true; return; }
    window.__box = { left: sc.left, right: sc.right, top: sc.top, bottom: sc.bottom };
    const V = v.cam.position.constructor, c = v.cam.position, lo = [1e9, 1e9], hi = [-1e9, -1e9];
    for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const d = new V(x, y, .5).unproject(v.cam).sub(c).normalize(), t = d.y < -1e-3 ? Math.min(40, -c.y / d.y) : 40;
      const q = c.clone().addScaledVector(d, t); q.y = 0; q.applyMatrix4(sc.matrixWorldInverse);
      lo[0] = Math.min(lo[0], q.x); lo[1] = Math.min(lo[1], q.y); hi[0] = Math.max(hi[0], q.x); hi[1] = Math.max(hi[1], q.y);
    }
    Object.assign(sc, { left: lo[0] - 2, right: hi[0] + 2, bottom: lo[1] - 2, top: hi[1] + 2 }); sc.updateProjectionMatrix();
    v.renderer.shadowMap.needsUpdate = true; window.__fit = [sc.right - sc.left, sc.top - sc.bottom].map(n => n.toFixed(1));
  },
  // the full 24-unit shadow box of the last release, in place of the box the view fits (town views only)
  fullbox: (v, on) => {
    const sc = v.sun.shadow.camera;
    if (on) { window.__box = { left: sc.left, right: sc.right, top: sc.top, bottom: sc.bottom }; Object.assign(sc, { left: -12, right: 12, top: 12, bottom: -12 }); }
    else Object.assign(sc, window.__box);
    sc.updateProjectionMatrix(); v.renderer.shadowMap.needsUpdate = true;
  },
  // a 2048 shadow map on the med tier
  sm2048: (v, on) => { const n = on ? 2048 : 1024; v.sun.shadow.mapSize.set(n, n); if (v.sun.shadow.map) { v.sun.shadow.map.dispose(); v.sun.shadow.map = null; } v.renderer.shadowMap.needsUpdate = true; },
  // FXAA with only its narrow blend (the taps a sixth along the edge), never the wide one
  fxaaA: (v, on) => { const m = v.fxaa; if (!window.__fs) window.__fs = m.fragmentShader; m.fragmentShader = on ? window.__fs.replace('vec4(lb < lo || lb > hi ? a : b, 1.)', 'vec4(a, 1.)') : window.__fs; m.needsUpdate = true; },
  // FXAA blended 60% toward its result, the rest the pixel as drawn
  fxaaMix: (v, on) => { const m = v.fxaa; if (!window.__fs) window.__fs = m.fragmentShader; m.fragmentShader = on ? window.__fs.replace('vec4(lb < lo || lb > hi ? a : b, 1.)', 'vec4(mix(m, lb < lo || lb > hi ? a : b, .6), 1.)') : window.__fs; m.needsUpdate = true; },
  // no edge pass, and the pixel ratio 1.75 with it, for the softness's two ends
  nofxaa: (v, on) => { v.__T = v.__T || null; const q = window.__q || (window.__q = import('./src/render/quality.js')); return q.then(Q => { Q.TIERS.med.fxaa = !on; v.setQuality('med', 1.5); }); },
  r175: (v, on) => { v.setQuality('med', on ? 1.75 : 1.5); },
};

const srv = await start(0), b = await chromium.launch({ args: ['--use-angle=swiftshader', '--use-gl=angle'] });
try {
  for (const [kind, width, height, dpr] of KINDS) {
    const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: dpr, mobile: dpr > 1 });
    await p.goto(srv.url + 'version.json');
    await p.evaluate(save => { localStorage.clear(); const s = JSON.parse(save); s.at = Date.now(); localStorage.setItem('cg-save', JSON.stringify(s)); localStorage.setItem('cg-gfx', JSON.stringify({ tier: 'med', auto: false })); }, fs.readFileSync(new URL('./fixtures/falls-hour.json', import.meta.url), 'utf8'));
    await p.goto(srv.url + '?coach=off#play');
    for (let i = 0; i < 100 && !(await p.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
    await p.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const n = document.getElementById('newsOk'); if (n) n.click();
      for (let i = 0; i < 150 && !(CG.game && CG.town && CG.play); i++) await wait(100); if (CG.coach) CG.coach.dismiss(); });
    if (kind === 'map') {
      await p.evaluate(() => CG.openMap());
      for (let i = 0; i < 100 && !(await p.evaluate(() => !!(CG.map && CG.map.frames > 5))); i++) await sleep(100);
    } else {
      await p.evaluate(() => { if (!CG.town) { const b = document.getElementById('play'); if (b) b.click(); } });
      for (let i = 0; i < 100 && !(await p.evaluate(() => !!(CG.town && CG.town.frames > 5))); i++) await sleep(100);
      await p.evaluate(() => CG.town.pause('shots', true));
      if (kind === 'close') await p.evaluate(() => { const r = CG.town.rig; r.t.dist = Math.max(r.min, 9); r.atHome = false; });
    }
    await sleep(1500);
    for (const name of VARIANTS) {
      if (!HOOKS[name]) { console.log('no such variant', name); continue; }
      const src = HOOKS[name].toString();
      await p.evaluate(([kind, src]) => { const v = (kind === 'map' ? CG.map : CG.town).view; return (0, eval)('(' + src + ')')(v, true); }, [kind, src]);
      await sleep(900);
      const f = path.join(dir, `${kind}-${name}.png`);
      await p.screenshot({ path: f });
      await p.evaluate(([kind, src]) => { const v = (kind === 'map' ? CG.map : CG.town).view; return (0, eval)('(' + src + ')')(v, false); }, [kind, src]);
      await sleep(300);
      console.log(kind, name, f, await p.evaluate(() => JSON.stringify({ fit: window.__fit || null, buf: (CG.map && !CG.town ? CG.map : CG.town).view.canvas.width })));
    }
    await p.close();
  }
} finally { await b.close(); srv.close(); }
