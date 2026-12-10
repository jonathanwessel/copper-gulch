// node tools/perf.js [--dpr 2] [--throttle 4] [--seconds 6] [--tier low|med|high] [--town gulch|drycreek|ridge|falls|empire|falls-empire|mesa-empire|radium-empire|map] [--limit 33] [--pre "js run before the case"] [--eval "js run in the page first"] [--report "js read after"] [--profile] [--script ms] [--calls n] [--near]
//   [--ab "on => js" [--each "js"] [--rounds 4]]: an A/B of one change inside one page (see AB below)
//   [--at s] [--warm s]: the fight's moment, and the uncounted frames before the measure (1 s)
// calls is the median frame's draw calls, callsMax the most in any frame (a shadow redraw), which --calls gates.
// --town map: the empire map with every town open, built up, wagons on the roads and the Capital's city with all five
//   institutions (no raider to follow there).
// --town radium-empire: Radium Springs in play with the Mesa case's whole empire working behind it, the Mesa built up
//   with its towers, its Tesla Coils and the Airfield (M6b, Radium Springs part 1a: a new town gets its own case).
// --town falls-empire: Silver Falls in play with the Gulch, the Ridge, the Capital, Dry Creek, Pine Hollow and Sandy Bend
//   all working behind it (M5: phone performance with every board so far).
// --town empire: Iron Ridge in play, founded from a built-up Copper Gulch, with the Gulch, Dry Creek and Pine Hollow
//   all working behind it (so every frame also steps four towns), a wave on the road. The M3 target runs it with
//   --script 10 --calls 300: the frame under the phone limit, the game's own work in it under 10 ms, fewer than 300 draw calls.
// Frame time in headless Edge or Chrome at phone size (400x860), with the CPU throttled (Emulation.setCPUThrottlingRate)
// to stand in for a mid-range phone. The page is a touch phone, so the game picks its phone tier by itself. It plays a town that is busy (buildings up, towers on the road, a wave running),
// measures every frame for a few seconds, and prints the median and 90th percentile frame time, the frames per second,
// the draw calls and triangles per frame and the render size. Fails (exit 1) when the median is over 33 ms.
// Smoothness: it follows one raider on screen every frame and fails when any frame's jump is over 3 times the median
// jump, or when the raider only moves on some frames (a sign of drawing straight from the 0.25 s simulation steps).
// A near miss on frame time (within 15%) is measured once more; "retried" in the output gives the first median.
// Each frame waits for the GPU (a one-pixel read). Headless browsers draw WebGL in software, so absolute times are
// pessimistic and the GPU part is not throttled; the numbers are for comparing builds and catching heavy drawing.
import { start } from './serve.js';
import { chromium } from './cdp.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const NEAR = process.argv.includes('--near'); // the close look (Sharper part 2), see below
// --at s: the game seconds a town case steps its wave before measuring (every case but the map)
const AT = +arg('at', 3);
// --warm s: frames drawn under the throttle before the measure, not counted (default 1)
const WARM = +arg('warm', 1);
const TOWN = arg('town', 'gulch'), DPR = +arg('dpr', 2), THROTTLE = +arg('throttle', 4), SECONDS = +arg('seconds', 6), EVAL = arg('eval', ''), REPORT = arg('report', ''), LIMIT = +arg('limit', 33);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// software WebGL (SwiftShader): its cost grows with pixels, passes, lights and shadow taps the way a phone GPU's does
const srv = await start(0), b = await chromium.launch({ args: ['--use-angle=swiftshader', '--use-gl=angle', '--disable-gpu-compositing'] });
let out = null, startTier = null;
const errs = []; // a page that throws every frame skips its work and reads fast: any error fails the run (2026-11-19)
// every town case plays one fixed fight (the Mesa perf case box, 2026-12-06): the game's clock stands still while the
// case is built (the instance's advance is a no-op) and its seed is fixed, then the wave is stepped to AT seconds of
// game time, and the clock runs again only as the measure starts. On the wall clock the Mesa's raiders on the road
// read 15 to 30 and its draw calls 62 to 82 from run to run, since slow first frames drop time (a frame feeds at most
// 0.1 s), and the frame followed them. A retry is measured on a page built again, from the same moment of the same
// fight; a second measure on the same page would read the next stretch of the wave. The map has no fight to fix.
const FIXED = TOWN !== 'map';
let p;
try {
  const setup = async () => {
  p = await b.newPage({ viewport: { width: 400, height: 860 }, deviceScaleFactor: DPR, mobile: true });
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto(srv.url + '?coach=off' + (TOWN === 'drycreek' ? '' : '&start=' + (TOWN === 'map' || TOWN === 'empire' || TOWN === 'falls-empire' || TOWN === 'mesa-empire' || TOWN === 'radium-empire' ? 'gulch' : TOWN)));
  for (let i = 0; i < 100 && !(await p.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
  const TIER = arg('tier', '');
  await p.evaluate(([t, NOAUDIO]) => { localStorage.clear(); if (t) localStorage.setItem('cg-gfx', JSON.stringify({ tier: t, auto: false })); document.getElementById('play').click(); if (!NOAUDIO) CG.audio.start(); }, [TIER, process.argv.includes('--no-audio')]);
  for (let i = 0; i < 100 && !(await p.evaluate(() => !!(CG.town && CG.town.frames > 3))); i++) await sleep(100);
  // --pre "js": run before the case is set up, for a switch the case reads (window.NO_SKY, window.NO_AIR). --eval runs
  // after it, so those switches set with --eval never took effect (found 2026.11.28-3: an A/B of the planes had them in
  // both runs)
  const PRE = arg('pre', '');
  if (PRE) await p.evaluate(PRE);
  if (FIXED) await p.evaluate(async () => { const g = CG.game, { Rng } = await import('./src/core/rng.js');
    g.advance = () => 0; g.seed = 'perf'; window.__perfT0 = g.clock.t; for (const x of Object.values(g.towns)) x.rng = new Rng('perf:' + x.id); });
  // a busy town: buildings up, four towers, a wave on the road (Dry Creek: both camps up and a Crossbow on every pad)
  if (TOWN === 'drycreek') await p.evaluate(() => {
    const t = CG.game.town; t.coins = 1e9; t.goods.stone = 5000; t.sell = { stone: false };
    Object.assign(t.buildings, { quarry: 12, dmine: 8 });
    for (let s = 0; s < t.def.board.spots.length; s++) { CG.play.openSpot(s); document.querySelector('#card .build[data-kind="crossbow"]').click(); }
    CG.play.close(); document.getElementById('callWave').click();
  });
  else if (TOWN === 'ridge') await p.evaluate(() => {
    const t = CG.game.town; t.coins = 1e9; Object.assign(t.goods, { stone: 500, iron: 500, coal: 500, pigiron: 500 }); t.sell = { stone: false, iron: false, coal: false, pigiron: false };
    for (const [id, n] of Object.entries({ rquarry: 12, ironmine: 10, colliery: 10, furnace: 10, steelmill: 8, rolling: 10, boilershop: 5, loco: 3 })) t.buildings[id] = n;
    for (const [s, k] of [[4, 'crossbow'], [5, 'cannon'], [6, 'crossbow'], [8, 'frost'], [9, 'still']]) { CG.play.openSpot(s); document.querySelector('#card .build[data-kind="' + k + '"]').click(); }
    CG.play.close(); document.getElementById('callWave').click(); // like the Gulch: wave 1, towers down the line so raiders stay on screen
  });
  else if (TOWN === 'falls') await p.evaluate(() => { // two lanes: raiders on the road and boats on the river
    const t = CG.game.town; t.coins = 1e9; Object.assign(t.goods, { sand: 500, quartz: 500, glass: 500 }); t.sell = { sand: false, quartz: false, glass: false };
    for (const [id, n] of Object.entries({ sandpit: 12, quartzmine: 10, waterwheel: 8, glassworks: 8, wiremill: 6, bulbworks: 5, dynamo: 3, telegraph: 2 })) t.buildings[id] = n;
    for (const [s, k] of [[2, 'crossbow'], [3, 'cannon'], [4, 'crossbow'], [8, 'frost'], [9, 'still']]) { CG.play.openSpot(s); document.querySelector('#card .build[data-kind="' + k + '"]').click(); }
    CG.play.close(); document.getElementById('callWave').click();
  });
  else if (TOWN === 'empire') await p.evaluate(async () => {
    const g = CG.game, t = g.town; t.coins = 1e9; t.bestWave = 20;
    for (const [id, n] of Object.entries({ camp: 12, mine: 8, pit: 6, saw: 8, smelter: 5, kiln: 6, toolsmith: 4 })) t.buildings[id] = n;
    (await import('./src/core/empire.js')).foundTown(g, 'ridge');
    const op = await import('./src/core/outpost.js'); op.grantOutpost(g, 'drycreek'); op.grantOutpost(g, 'pinehollow');
    g.towns.pinehollow.won = true;
    CG.go('ridge');
    for (let i = 0; i < 100 && !(CG.town && CG.town.frames > 3); i++) await new Promise(r => setTimeout(r, 100));
    const r = g.towns.ridge; t.coins = 1e9; Object.assign(r.goods, { stone: 500, iron: 500, coal: 500, pigiron: 500 }); r.sell = { stone: false, iron: false, coal: false, pigiron: false };
    for (const [id, n] of Object.entries({ rquarry: 12, ironmine: 10, colliery: 10, furnace: 10, steelmill: 8, rolling: 10, boilershop: 5, loco: 3 })) r.buildings[id] = n;
    for (const [s, k] of [[4, 'crossbow'], [5, 'cannon'], [6, 'crossbow'], [8, 'frost'], [9, 'still']]) { CG.play.openSpot(s); document.querySelector('#card .build[data-kind="' + k + '"]').click(); }
    CG.play.close(); document.getElementById('callWave').click();
  });
  else if (TOWN === 'falls-empire') await p.evaluate(async () => { // M5: the Falls in play, every board before it working behind it
    const g = CG.game, t = g.town, wait = () => new Promise(r => setTimeout(r, 100)); t.coins = 1e9; t.bestWave = 30;
    const tower = (x, spot, kind, level) => x.towers.push({ spot, kind, level, path: null, cd: 0, spent: 0, pulses: 0 });
    for (const [id, n] of Object.entries({ camp: 12, mine: 10, pit: 8, saw: 10, smelter: 8, kiln: 8, toolsmith: 6 })) t.buildings[id] = n;
    for (const [s, k] of [[1, 'crossbow'], [2, 'cannon'], [3, 'crossbow'], [8, 'frost'], [9, 'still']]) tower(t, s, k, 12);
    const op = await import('./src/core/outpost.js'); op.grantOutpost(g, 'drycreek');
    const r = g.addTown('ridge'); g.addTown('pinehollow'); op.grantOutpost(g, 'pinehollow'); g.towns.pinehollow.won = true; r.bestWave = 52;
    for (const [id, n] of Object.entries({ rquarry: 12, ironmine: 10, colliery: 10, furnace: 10, steelmill: 8, rolling: 10, boilershop: 5, loco: 3 })) r.buildings[id] = n;
    for (const [s, k] of [[4, 'crossbow'], [5, 'cannon'], [6, 'crossbow'], [8, 'frost'], [9, 'still']]) tower(r, s, k, 12);
    (await import('./src/core/capital.js')).foundCapital(g);
    g.addTown('falls'); op.grantOutpost(g, 'sandybend'); g.towns.sandybend.won = true;
    for (const x of Object.values(g.towns)) if (x.waves) x.waves.hold = false;
    CG.go('falls');
    for (let i = 0; i < 100 && !(CG.town && CG.town.frames > 3); i++) await wait();
    const f = g.towns.falls; f.coins = 1e9; Object.assign(f.goods, { sand: 500, quartz: 500, glass: 500 }); f.sell = { sand: false, quartz: false, glass: false };
    for (const [id, n] of Object.entries({ sandpit: 12, quartzmine: 10, waterwheel: 8, glassworks: 8, wiremill: 6, bulbworks: 5, dynamo: 3, telegraph: 2 })) f.buildings[id] = n;
    for (const [s, k] of [[2, 'crossbow'], [3, 'cannon'], [4, 'crossbow'], [8, 'frost'], [9, 'still']]) { CG.play.openSpot(s); document.querySelector('#card .build[data-kind="' + k + '"]').click(); }
    CG.play.close(); document.getElementById('callWave').click();
  });
  // M6b: Thunder Mesa in play with every town, outpost and the Capital working behind it, the heaviest scene in the game
  // (perf drift box, 2026.11.26-9: the Mesa shipped in part 1a with no frame gate, and part 2 adds its sky lane here)
  else if (TOWN === 'mesa-empire' || TOWN === 'radium-empire') await p.evaluate(async RADIUM => {
    const g = CG.game, t = g.town, wait = () => new Promise(r => setTimeout(r, 100)); t.coins = 1e9; t.bestWave = 30;
    const tower = (x, spot, kind, level) => x.towers.push({ spot, kind, level, path: null, cd: 0, spent: 0, pulses: 0 });
    for (const [id, n] of Object.entries({ camp: 12, mine: 10, pit: 8, saw: 10, smelter: 8, kiln: 8, toolsmith: 6 })) t.buildings[id] = n;
    for (const [s, k] of [[1, 'crossbow'], [2, 'cannon'], [3, 'crossbow'], [8, 'frost'], [9, 'still']]) tower(t, s, k, 12);
    const op = await import('./src/core/outpost.js'); op.grantOutpost(g, 'drycreek');
    const r = g.addTown('ridge'); g.addTown('pinehollow'); op.grantOutpost(g, 'pinehollow'); g.towns.pinehollow.won = true; r.bestWave = 52;
    for (const [id, n] of Object.entries({ rquarry: 12, ironmine: 10, colliery: 10, furnace: 10, steelmill: 8, rolling: 10, boilershop: 5, loco: 3 })) r.buildings[id] = n;
    for (const [s, k] of [[4, 'crossbow'], [5, 'cannon'], [6, 'crossbow'], [8, 'frost'], [9, 'still']]) tower(r, s, k, 12);
    (await import('./src/core/capital.js')).foundCapital(g);
    const f = g.addTown('falls'); op.grantOutpost(g, 'sandybend'); g.towns.sandybend.won = true; f.bestWave = 45;
    for (const [id, n] of Object.entries({ sandpit: 12, quartzmine: 10, waterwheel: 8, glassworks: 8, wiremill: 6, bulbworks: 5, dynamo: 3, telegraph: 2 })) f.buildings[id] = n;
    for (const [s, k] of [[2, 'crossbow'], [3, 'cannon'], [4, 'crossbow'], [8, 'frost'], [9, 'still']]) tower(f, s, k, 12);
    g.addTown('mesa'); op.grantOutpost(g, 'tarseep'); g.towns.tarseep.won = true; // its outpost behind it (part 3)
    for (const x of Object.values(g.towns)) if (x.waves) x.waves.hold = false;
    CG.go('mesa');
    for (let i = 0; i < 100 && !(CG.town && CG.town.frames > 3); i++) await wait();
    const m = g.towns.mesa; m.coins = 1e9; m.sell = {};
    for (const k of m.def.goods) { m.goods[k] = 500; m.sell[k] = false; }
    for (const [id, n] of Object.entries({ derrick: 12, bauxitepit: 10, rubberfarm: 8, refinery: 8, aluminum: 6, tireworks: 6, motorworks: 4, autoplant: 3, airshipworks: 2 })) m.buildings[id] = n;
    for (const [s, k] of [[0, 'crossbow'], [1, 'cannon'], [2, 'crossbow'], [3, 'frost'], [4, 'still']]) { CG.play.openSpot(s); const b = document.querySelector('#card .build[data-kind="' + k + '"]'); if (b) b.click(); else tower(m, s, k, 1); }
    // the sky lane (part 2b): a wave with airships and two Tesla Coils under their lane; --pre "window.NO_SKY = 1" turns
    // the airships off for an A/B of what the sky lane costs
    const D = await import('./src/core/defense.js'); m.flags['open:tesla'] = true; tower(m, 5, 'tesla', 8); tower(m, 6, 'tesla', 8);
    m.wave = D.wavesOf(m).airFrom + 2; if (window.NO_SKY) D.wavesOf(m).airFrom = 999;
    // the Airfield's planes over the Mesa (the airfield part 1); --pre "window.NO_AIR = 1" leaves it unbuilt for an A/B
    // of what the planes and their shots cost
    if (!window.NO_AIR) { const A = await import('./src/core/air.js'); for (const k of ['aluminum', 'fuel', 'motors']) m.goods[k] = 5000; A.buildAirfield(g); }
    // every town's random numbers from a fixed seed, so each run fights the same waves (perf headroom box, 2026.11.27-6:
    // the game's seed is the clock's, and wave 13 came as raiders, brutes or runners, which moved the frame 2-3 ms; and
    // the case started in Dry Creek, not the Gulch, so the Gulch worked behind it in only some runs)
    const { Rng } = await import('./src/core/rng.js'); for (const x of Object.values(g.towns)) x.rng = new Rng('perf:' + x.id);
    if (RADIUM) { // the Mesa fights on behind with its towers, and Radium Springs is in play
      m.bestWave = 32; for (const x of m.towers) x.level = Math.max(x.level, 12);
      const rs = g.addTown('radium'); rs.rng = new Rng('perf:radium');
      op.grantOutpost(g, 'glowrock'); g.towns.glowrock.won = true; g.towns.glowrock.rng = new Rng('perf:glowrock'); // its outpost behind it (part 3)
      CG.go('radium');
      for (let i = 0; i < 100 && !(CG.town && CG.game.active === 'radium' && CG.town.frames > 3); i++) await wait();
      rs.coins = 1e9; rs.sell = {};
      for (const k of rs.def.goods) { rs.goods[k] = 500; rs.sell[k] = false; }
      for (const [id, n] of Object.entries({ pitchmine: 12, heliumwell: 10, geyser: 8, saltworks: 8, tubeworks: 6, radioworks: 4, rocketworks: 2 })) rs.buildings[id] = n;
      for (const [s, k] of [[0, 'crossbow'], [1, 'cannon'], [2, 'crossbow'], [3, 'frost'], [4, 'still'], [5, 'tesla']]) { CG.play.openSpot(s); const b = document.querySelector('#card .build[data-kind="' + k + '"]'); if (b) b.click(); else tower(rs, s, k, 1); }
      // wave 12 brings Radium's airships on its sky lane (Radium part 2a); --pre "window.NO_SKY = 1" turns them off here too
      rs.wave = 12; rs.waves.timer = 1; if (window.NO_SKY) D.wavesOf(rs).airFrom = 999;
      CG.play.close(); document.getElementById('callWave').click();
      return;
    }
    m.waves.timer = 1; // called at the end of its wait, so the wave comes at its own size (no rush)
    CG.play.close(); document.getElementById('callWave').click();
  }, TOWN === 'radium-empire');
  else if (TOWN === 'map') await p.evaluate(async () => {
    const g = CG.game, t = g.town; t.coins = 1e9; t.bestWave = 20;
    for (const [id, n] of Object.entries({ camp: 12, mine: 8, pit: 6, saw: 8, smelter: 5, kiln: 3 })) t.buildings[id] = n;
    (await import('./src/core/empire.js')).foundTown(g, 'ridge'); (await import('./src/core/outpost.js')).grantOutpost(g, 'drycreek');
    for (const [id, n] of Object.entries({ rquarry: 12, ironmine: 10, colliery: 10, furnace: 10, steelmill: 8 })) g.towns.ridge.buildings[id] = n;
    t.drawn = { ore: 20 }; g.towns.ridge.shipped = { bricks: 9 }; g.towns.ridge.drawn = { timber: 5 };
    // the Capital built, with every institution standing in its city
    g.towns.ridge.bestWave = 30; (await import('./src/core/capital.js')).foundCapital(g);
    const T = await import('./src/core/tree.js'); for (const id of ['market', 'bank', 'war', 'university', 'transport']) T.foundInstitution(g, id);
    CG.openMap();
    await new Promise(r => setTimeout(r, 1500));
    for (const k of Object.keys(CG.meter.flow)) CG.meter.flow[k] = 4;
  });
  else await p.evaluate(() => {
    const t = CG.game.town; t.coins = 1e9; Object.assign(t.goods, { timber: 500, copper: 500, bricks: 500, tools: 500, planks: 500, clay: 500 }); t.sell = { timber: false, copper: false, bricks: false, tools: false, planks: false, clay: false };
    for (const [id, n] of Object.entries({ camp: 12, mine: 8, pit: 6, saw: 8, smelter: 5, kiln: 3 })) t.buildings[id] = n;
    for (const [s, k] of [[1, 'crossbow'], [2, 'cannon'], [3, 'crossbow'], [8, 'frost'], [9, 'still']]) { CG.play.openSpot(s); document.querySelector('#card .build[data-kind="' + k + '"]').click(); }
    CG.play.close(); document.getElementById('callWave').click();
  });
  // the fixed fight: the wave stepped to AT game seconds, (gameAt in the output proves the clock held while the case was built)
  if (FIXED) await p.evaluate(AT => { const g = CG.game; for (let k = 0; k < AT * 4; k++) Object.getPrototypeOf(g).advance.call(g, .25); }, AT);
  if (EVAL) await p.evaluate(EVAL);
  // --near: the camera close on the town's middle, where the close look's props, crews and walkers draw (Sharper part
  // 2); the case fails when the close look never came on. Its raiders may be off screen there, so smoothness is not read.
  if (NEAR) await p.evaluate(() => { const r = CG.town.rig, c = CG.town.board.center; r.atHome = false; r.t.x = r.c.x = c.x; r.t.z = r.c.z = c.z; r.t.dist = r.c.dist = 8; });
  // --rise: a build goes up in its scaffold every 1.2 s through the measure (Juice part 1: the frame with a build going
  // up), each one placed as a real first build is (the merged mesh made again as it starts and as it settles)
  if (process.argv.includes('--rise')) await p.evaluate(() => {
    const B = CG.town.board, ids = Object.keys(B.bld).filter(i => B.bld[i].level > 0); let n = 0;
    window.__rises = 0;
    setInterval(() => { const id = ids[n++ % ids.length]; B.rise.mark(id, 1); if (B.rise.start(id, B.bld[id], true, B.dust)) { B.mergeBuildings(); window.__rises++; } }, 1200);
  });
  await sleep(2500);
  startTier = await p.evaluate(() => (CG.town || CG.map).view.tier);
  await p.cdp('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  };
  await setup();
  const remeasure = async () => { if (FIXED) { await p.close(); await setup(); } return measure(); };
  const measure = () => p.evaluate(async ([sec, warm]) => {
    // a warm-up under the throttle, not counted, with a fixed fight's clock still held (the perf headroom box,
    // 2026-12-09): the map's first measure in a page read about 1 ms over its second, and the fight's moment stays AT
    await new Promise(done => { const w0 = performance.now(); const f = now => now - w0 < warm * 1000 ? requestAnimationFrame(f) : done(); requestAnimationFrame(f); });
    // a fixed-fight case lets its clock run from here (see the Mesa case); foesAt is the fight it starts from
    if (Object.prototype.hasOwnProperty.call(CG.game, 'advance')) delete CG.game.advance;
    const foesAt = CG.game.town.waves.foes.length, gameAt = +(CG.game.clock.t - (window.__perfT0 || 0)).toFixed(2);
    const times = [], gpu = []; let last = performance.now();
    const vw = (CG.town || CG.map).view, gl = vw.renderer.getContext(), px = new Uint8Array(4), track = [], calls = [];
    const battle = CG.town && CG.town.battle; let id = null;
    // wait for the GPU every frame (a one-pixel read), so the time includes drawing, not just the script
    await new Promise(done => { const t0 = last; const f = now => { const w0 = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); now = performance.now(); gpu.push(now - w0); times.push(now - last); last = now; if (vw.stats) calls.push(vw.stats.calls);
        // follow one raider on screen while the clock says three seconds have not passed since tracking began
        if (battle && now - t0 < 3000 && !CG.town.paused) {
          if (id === null || !battle.foes.has(id)) id = [...battle.foes.keys()].find(k => battle.foes.get(k).obj.position.x > -50) ?? null;
          const u = id !== null && battle.foes.get(id);
          if (u) { const p = CG.town.projectPoint(u.obj.position.x, .5, u.obj.position.z); if (p) track.push([p.x, p.y, id, +u.obj.position.x.toFixed(2), +u.obj.position.z.toFixed(2), times[times.length - 1], +gpu[gpu.length - 1].toFixed(1)]); }
        } if (now - t0 < sec * 1000) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
    // script: each frame's time less its wait for the GPU (the game's own work: simulation, interface, three's setup)
    const script = times.map((x, i) => Math.max(0, x - gpu[i])); script.shift(); script.sort((a, b) => a - b);
    times.shift(); times.sort((a, b) => a - b);
    const q = k => times[Math.min(times.length - 1, Math.floor(times.length * k))];
    const jumps = []; let worst = null;
    for (let i = 1; i < track.length; i++) if (track[i][2] === track[i - 1][2]) {
      const j = Math.hypot(track[i][0] - track[i - 1][0], track[i][1] - track[i - 1][1]); jumps.push(j);
      // where the biggest jump was: the raider's world spot before and after, that frame's time and its wait for the GPU
      // (2026.11.26-9: a 120 ms wait at the Mesa's first tumbleweed read as a raider's hop)
      if (!worst || j > worst.px) worst = { px: +j.toFixed(2), from: track[i - 1].slice(3, 5), to: track[i].slice(3, 5), frameMs: +(track[i][5] || 0).toFixed(1), gpuMs: track[i][6] };
    }
    const sj = jumps.slice().sort((a, b) => a - b), jmed = sj[sj.length >> 1] || 0, jmax = sj[sj.length - 1] || 0;
    const still = jumps.filter(j => j < .05).length / Math.max(1, jumps.length);
    const v = (CG.town || CG.map).view, s = v.stats || {};
    // draw calls per frame: the median frame's and the most in any frame. A frame that redraws the sun's shadow map
    // (every 60 frames, every third while tower heads turn) draws its casters twice, so the last frame's count read 68
    // to 83 on one fixed Mesa fight (the perf headroom box, 2026-12-09: 23 of 336 frames redrew it, 71-83 calls there
    // and 57-70 on the rest). The --calls gate reads the most.
    const cs = calls.slice().sort((a, b) => a - b), callsMedian = cs[cs.length >> 1] ?? s.calls, callsMax = cs[cs.length - 1] ?? s.calls;
    return { towns: Object.keys(CG.game.towns).length, inPlay: CG.game.active, frames: times.length, median: q(.5), script: script[script.length >> 1], p90: q(.9), fps: 1000 / q(.5), calls: callsMedian, callsMax, triangles: s.triangles, size: s.w + 'x' + s.h, tier: s.tier, foesAt, gameAt, foes: CG.game.town.waves.foes.length, near: CG.town ? CG.town.board.near : null, smooth: { samples: jumps.length, medianJump: +jmed.toFixed(2), maxJump: +jmax.toFixed(2), stillFrames: +still.toFixed(2), worst } };
  }, [SECONDS, WARM]);
  // --ab "on => js": flips the page between two states (on false, then true) in windows of --seconds, in the order
  // ABBA ABBA, and prints each side's median frame and script part. Runs one after another move about 1.5 ms with the
  // wave's moment and the machine (perf headroom box, 2026.11.27-6), so a change is judged inside one page and one wave.
  const AB = arg('ab', ''), EACH = arg('each', ''); // --each js: run before every window (to keep a wave on the road)
  if (AB) {
    const runs = { off: [], on: [] }, ROUNDS = +arg('rounds', 4), med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
    for (let i = 0; i < ROUNDS; i++) for (const on of i % 2 ? [true, false] : [false, true]) {
      if (EACH) await p.evaluate(EACH); await p.evaluate(`(${AB})(${on})`); await sleep(300);
      const m = await measure(); runs[on ? 'on' : 'off'].push([+m.median.toFixed(1), +m.script.toFixed(1), m.calls, m.foes]);
    }
    for (const k of ['off', 'on']) console.log(`${k.padEnd(3)} frame ${med(runs[k].map(r => r[0]))} script ${med(runs[k].map(r => r[1]))}  ` + JSON.stringify(runs[k]));
    await b.close(); srv.close(); process.exit(0);
  }
  const PROFILE = process.argv.includes('--profile');
  if (PROFILE) { await p.cdp('Profiler.enable'); await p.cdp('Profiler.start'); }
  // --trace: the page's main thread by kind of work (script, style, layout, paint, the compositor's commit), each
  // event's own time less the events inside it, per frame (perf headroom part 3: --profile files the browser's own work
  // as one "(program)" line, a third of the script part)
  const TRACE = process.argv.includes('--trace'), traced = [];
  let traceDone = null;
  if (TRACE) {
    p.cdpOn('Tracing.dataCollected', d => traced.push(...d.value));
    p.cdpOn('Tracing.tracingComplete', () => traceDone && traceDone());
    await p.cdp('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'blink', 'cc', 'gpu', 'v8'] }, transferMode: 'ReportEvents' });
  }
  out = await measure();
  // --rise: how many builds went up while it measured (a case with none measured nothing)
  if (process.argv.includes('--rise')) out.rises = await p.evaluate(() => window.__rises);
  if (TRACE) {
    await new Promise(r => { traceDone = r; p.cdp('Tracing.end'); });
    const main = new Set(traced.filter(e => e.ph === 'M' && e.name === 'thread_name' && e.args && e.args.name === 'CrRendererMain').map(e => e.pid + ':' + e.tid));
    const evs = traced.filter(e => e.ph === 'X' && main.has(e.pid + ':' + e.tid) && e.dur > 0).sort((a, b) => a.ts - b.ts || b.dur - a.dur);
    const self = new Map(), stack = [];
    for (const e of evs) {
      while (stack.length && stack[stack.length - 1].end <= e.ts) stack.pop();
      const top = stack[stack.length - 1]; if (top) top.kids += Math.min(e.dur, top.end - e.ts);
      const rec = { e, end: e.ts + e.dur, kids: 0 }; stack.push(rec); e.rec = rec;
    }
    for (const e of evs) self.set(e.name, (self.get(e.name) || 0) + Math.max(0, e.dur - e.rec.kids));
    const per = out.frames || 1;
    console.log('trace, main thread ms per frame (own time):');
    for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log((v / 1000 / per).toFixed(2).padStart(7) + '  ' + k);
  }
  if (REPORT) console.log('report ' + JSON.stringify(await p.evaluate(REPORT))); // --report "js": a value read from the page after measuring
  if (PROFILE) { // --profile: the functions that took the most time of their own while measuring, with their share
    const { profile } = await p.cdp('Profiler.stop'), self = new Map(), dt = profile.timeDeltas || [];
    const byId = new Map(profile.nodes.map(n => [n.id, n])); let total = 0;
    (profile.samples || []).forEach((id, i) => { const c = byId.get(id).callFrame, k = (c.functionName || '(anon)') + ' ' + c.url.split('/').slice(-2).join('/') + ':' + (c.lineNumber + 1);
      self.set(k, (self.get(k) || 0) + (dt[i] || 0)); total += dt[i] || 0; });
    for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 30)) console.log((100 * v / total).toFixed(1).padStart(5) + '%  ' + k);
    // and by file, the game's own files only, as a share of the time spent in them (where the script part goes)
    const files = new Map(); let own = 0;
    for (const [k, v] of self) { const f = k.slice(k.lastIndexOf(' ') + 1).split(':')[0]; if (!/^(core|ui|render|data|audio|assets|models|art|src)\//.test(f)) continue; files.set(f, (files.get(f) || 0) + v); own += v; }
    // and by kind: waiting for the GPU, three.js, the game's own files, the browser's own work, garbage collection
    const kinds = new Map();
    for (const [k, v] of self) { const name = k.split(' ')[0], url = k.slice(k.lastIndexOf(' ') + 1);
      const c = name === 'readPixels' ? 'GPU wait' : name === '(garbage' || k.startsWith('(garbage collector)') ? 'garbage' : name === '(program)' ? 'browser' : name === '(idle)' ? 'idle' : /three/.test(url) ? 'three.js' : /^(core|ui|render|data|audio|assets|models|art|src)/.test(url) ? 'game' : url.startsWith(':') ? 'native calls' : 'other';
      kinds.set(c, (kinds.get(c) || 0) + v); }
    console.log('by kind: ' + [...kinds].sort((a, b) => b[1] - a[1]).map(([c, v]) => c + ' ' + (100 * v / total).toFixed(1) + '%').join(', '));
    console.log('game files (' + (100 * own / total).toFixed(1) + '% of all):');
    for (const [f, v] of [...files].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log((100 * v / own).toFixed(1).padStart(5) + '%  ' + f);
    // and the game's hottest lines (samples by line, from each function's position ticks): a function's own time can
    // hide a forced layout or a string built every frame (perf headroom box, 2026.11.27-6)
    const lines = new Map(); let ticks = 0;
    for (const n of profile.nodes) { const u = n.callFrame.url.split('/').slice(-2).join('/'); if (!/^(core|ui|render|data|audio)\//.test(u)) continue;
      for (const pt of n.positionTicks || []) { const k = u + ':' + pt.line; lines.set(k, (lines.get(k) || 0) + pt.ticks); ticks += pt.ticks; } }
    console.log('game lines (samples):');
    for (const [k, v] of [...lines].sort((a, b) => b[1] - a[1]).slice(0, 15)) console.log(String(v).padStart(6) + '  ' + k);
  }
  // the software GPU is noisy on a busy machine: a near miss (within 15%) is measured once more, and the better run counts
  if (out.median > LIMIT && out.median <= LIMIT * 1.15) {
    const again = await remeasure(), first = +out.median.toFixed(1);
    if (again.median < out.median) out = again;
    out.retried = first;
  }
  // and so is the script part (PLAN.md: a close script gate is measured twice; 2026.11.21-3 read 8.9-10.8 ms with
  // nothing changed): a near miss is measured once more, and the better of the two runs counts
  const SCRIPT_GATE = +arg('script', 0);
  if (SCRIPT_GATE && out.script > SCRIPT_GATE && out.script <= SCRIPT_GATE * 1.15) {
    const again = await remeasure(), first = +out.script.toFixed(1);
    if (again.script < out.script) out = again;
    out.scriptRetried = first;
  }
  out.audio = await p.evaluate(() => { const s = CG.audio.state(); return s.ctx + ' ' + s.mood + ' bars ' + s.bars + ' sounds ' + s.sounds; }).catch(() => 'none'); // music and sound play during the run, as on a phone
  await p.cdp('Emulation.setCPUThrottlingRate', { rate: 1 });
} finally { await b.close(); srv.close(); }
out.startTier = startTier;
// a pass needs the frame time, no automatic step-down below the tier the phone started at, and smooth motion
const sm = out.smooth, jerky = TOWN === 'map' || NEAR ? null : sm.samples < 20 ? 'too few frames with a raider on screen to judge smoothness'
  : sm.stillFrames > .3 ? `the raider stood still on ${Math.round(sm.stillFrames * 100)}% of frames (it moves in steps)`
  : sm.maxJump > 3 * sm.medianJump ? `a raider jumped ${sm.maxJump} px in one frame, over 3 times the median ${sm.medianJump} px` : null;
const SCRIPT = +arg('script', 0); // --script ms: the median script part of a frame must stay under it too
const slowScript = SCRIPT && out.script > SCRIPT;
const CALLS = +arg('calls', 0), manyCalls = CALLS && out.callsMax >= CALLS; // --calls n: fewer draw calls than n in every frame

// a fixed fight whose clock ran while the case was built starts later than AT plus the call's own step: a broken case
const loose = FIXED && out.gameAt > AT + 1 ? `the clock ran while the case was built (game time ${out.gameAt} s at the measure, not ${AT})` : null;
const fewRises = process.argv.includes('--rise') && !(out.rises >= 3);
const farLook = NEAR && out.near !== true ? 'the close look never came on with the camera close' : null;
const ok = out && !farLook && !fewRises && !loose && !errs.length && out.median <= LIMIT && !slowScript && !manyCalls && out.tier === startTier && !jerky;
console.log(JSON.stringify({ ...out, median: +out.median.toFixed(1), script: +out.script.toFixed(1), p90: +out.p90.toFixed(1), fps: +out.fps.toFixed(1), dpr: DPR, throttle: THROTTLE }));
console.log(ok ? 'ok' : farLook ? 'FAIL ' + farLook : fewRises ? 'FAIL only ' + out.rises + ' builds went up while it measured' : loose ? 'FAIL ' + loose : errs.length ? 'FAIL the page threw: ' + errs[0].split('\n').filter((l, i) => !i || /ERROR/.test(l)).slice(0, 6).join(' | ') : manyCalls ? `FAIL ${out.callsMax} draw calls in a frame, not fewer than ${CALLS}` : slowScript ? `FAIL the script part of a frame is ${out.script.toFixed(1)} ms, over ${SCRIPT} ms` : jerky ? 'FAIL not smooth: ' + jerky : out.tier !== startTier ? `FAIL frames were slow enough to step down from ${startTier} to ${out.tier}` : `FAIL median frame ${out.median.toFixed(1)} ms is over ${LIMIT} ms`);
// gates within 10% of their limit print "close", like the bots' gate margins (2026.11.21-3: the Silver Falls script
// part sat at 9.5 ms against 10 and read 8.9-10.8 run to run, so a change that cost nothing seemed to break it)
for (const [name, v, lim] of [['frame', out.median, LIMIT], ['script', out.script, SCRIPT], ['draw calls', out.callsMax, CALLS]]) if (lim && v <= lim && v > lim * .9) console.log(`close ${name} ${+v.toFixed(1)} against ${lim}`);
process.exitCode = ok ? 0 : 1;
setTimeout(() => process.exit(), 100);
