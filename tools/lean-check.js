// The boss's entrance (M7, Juice and extras part 2): a boss coming out of its entrance leans the camera toward it and
// its bar slides in; left alone the view comes back where it was; a drag mid-lean takes the camera at once with no jump
// and the ground stays under the finger; calm motion keeps the camera still and the bar's slide off. smoke.js runs
// leanCheck in the town in play at every size; `node tools/lean-check.js` runs it alone in Copper Gulch at phone size
// (a short case, about a minute, for seeing it red on a broken build). Returns a list of problems.
import { pathToFileURL } from 'node:url';

export async function leanCheck(page) {
  const out = [];
  const lean = await page.evaluate(async () => {
    const t = CG.game.town, ws = t.waves, v = CG.town, wait = ms => new Promise(r => setTimeout(r, ms)), cv = document.getElementById('view');
    const { FOES } = await import('./src/data/foes.js'), M = await import('./src/render/motion.js'), bar = document.getElementById('bossBar');
    const kind = t.def.boss && FOES[t.def.boss] && FOES[t.def.boss].boss && !FOES[t.def.boss].air ? t.def.boss : 'wagon';
    CG.play.close(); M.setMotion('full'); v.rig.reset(); await wait(900);
    if (ws.phase === 'break') document.getElementById('callWave').click();
    // it waits frozen inside the entrance a moment (frozen raiders stand still), so the bar is up and the view settled
    // before it comes out
    const spawn = (frozenT = 0) => { const max = 1e9, f = { id: ws.nextId++, kind, lane: 0, hp: max, max, s: .2, slow: 0, slowT: 0, frozenT, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 }; ws.foes.push(f); return f; };
    const mine = [], [vx, vz] = t.def.board.vault, at = () => v.projectPoint(vx, 0, vz), gap = (a, b) => (a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 999);
    const until = async (ok, ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (ok()) return true; await wait(20); } return false; };
    // 1. left alone
    const n0 = v.leanState().leans;
    mine.push(spawn(2));
    await until(() => !bar.hidden, 1000); const barIn = { enter: bar.classList.contains('enter'), anim: getComputedStyle(bar).animationName };
    await wait(1200); const p0 = at(), early = v.leanState().leans !== n0;
    const started = await until(() => v.leanState().on, 3000);
    let most = 0, closer = false;
    const t0 = performance.now();
    while (performance.now() - t0 < 4500 && v.leanState().on) { const s = v.leanState(); most = Math.max(most, s.k); if (s.drawn.dist < s.own.dist - .1) closer = true; await wait(30); }
    await wait(300);
    const back = gap(p0, at()), ended = !v.leanState().on;
    // 2. a drag mid-lean
    const boss2 = spawn(); mine.push(boss2);
    const second = await until(() => v.leanState().k > .95, 3000);
    const x0 = cv.clientWidth / 2, y0 = cv.clientHeight * .55, q0 = at();
    // the finger moves toward the boss on screen, which takes the camera back toward home: the lean may stand at the
    // edge a pan can reach, and a drag past it slides under the finger by the pan limit, not by the hand back
    const bp = v.projectFoe(boss2.id) || { x: x0, y: 0 }, bl = Math.hypot(bp.x - x0, bp.y - y0) || 1, dx = (bp.x - x0) / bl * 50, dy = (bp.y - y0) / bl * 50;
    const ev = (type, x, y) => cv.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y, bubbles: true, isPrimary: true, pointerType: 'touch' }));
    ev('pointerdown', x0, y0);
    const g0 = v.rig.ground(x0, y0), off = !v.leanState().on;
    await wait(60); const jump = gap(q0, at());
    for (let i = 1; i <= 5; i++) { ev('pointermove', x0 + dx * i / 5, y0 + dy * i / 5); await wait(20); }
    const g1 = v.rig.ground(x0 + dx, y0 + dy), held = g0 && g1 ? Math.hypot(g0.x - g1.x, g0.z - g1.z) : 9;
    await wait(200); ev('pointerup', x0 + dx, y0 + dy);
    await wait(400); const stays = !v.leanState().on;
    // 3. calm
    v.rig.reset(); M.setMotion('calm'); await wait(900);
    const calmClass = document.documentElement.classList.contains('calm');
    ws.foes = ws.foes.filter(f => !mine.includes(f)); await wait(300);
    const n1 = v.leanState().leans; mine.push(spawn());
    await until(() => !bar.hidden, 2500); const calmAnim = getComputedStyle(bar).animationName;
    await wait(1500); const still = v.leanState().leans === n1;
    ws.foes = ws.foes.filter(f => !mine.includes(f)); M.setMotion(null); v.rig.reset(); await wait(400);
    // with no pick the page follows the device: calm after only where the device asks for reduced motion (fix 3i item 6:
    // the test machine began to ask, and the page's own media rule had kept the slide off after Full was picked)
    const device = matchMedia('(prefers-reduced-motion: reduce)').matches;
    return { early, started, leans: n1 - n0, most: +most.toFixed(2), closer, back: +back.toFixed(1), ended, barIn, second, off, jump: +jump.toFixed(1), held: +held.toFixed(3), stays, calmClass, calmAnim, still, device, calmAfter: document.documentElement.classList.contains('calm') !== device };
  });
  if (lean.early || !lean.started || lean.most < .95 || !lean.closer || !lean.ended || lean.back > 2) out.push('the boss entrance lean (start, reach, closer, end, back where it was): ' + JSON.stringify(lean));
  if (!lean.barIn || !lean.barIn.enter || lean.barIn.anim !== 'bossIn') out.push('the boss bar did not slide in: ' + JSON.stringify(lean.barIn));
  if (!lean.second || !lean.off || lean.jump > 3 || lean.held > .05 || !lean.stays) out.push('a drag during the boss lean (hands back at once, no jump, ground under the finger): ' + JSON.stringify(lean));
  if (!lean.calmClass || lean.calmAnim !== 'none' || !lean.still || lean.calmAfter) out.push('calm motion during a boss entrance (camera still, no slide): ' + JSON.stringify(lean));
  leanCheck.last = lean;
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { start } = await import('./serve.js'), { chromium } = await import('./cdp.js');
  const srv = await start(0), b = await chromium.launch();
  let bad = ['did not run'], at = null;
  try {
    const p = await b.newPage({ viewport: { width: 400, height: 860 } });
    await p.goto(srv.url + '?coach=off&start=gulch');
    for (let i = 0; i < 150 && !(await p.evaluate(() => !!(window.CG && CG.ready))); i++) await new Promise(r => setTimeout(r, 100));
    await p.evaluate(() => { localStorage.clear(); document.getElementById('play').click(); });
    for (let i = 0; i < 150 && !(await p.evaluate(() => !!(CG.town && CG.town.frames > 5))); i++) await new Promise(r => setTimeout(r, 100));
    await p.evaluate(() => { const n = document.getElementById('newsOk'); if (n) n.click(); });
    bad = await leanCheck(p);
    at = JSON.stringify(leanCheck.last || null);
  } finally { await b.close(); srv.close(); }
  for (const x of bad) console.log('FAIL ' + x);
  if (at) console.log('read ' + at);
  console.log(bad.length ? 'lean-check red' : 'lean-check ok');
  process.exit(bad.length ? 1 : 0);
}
