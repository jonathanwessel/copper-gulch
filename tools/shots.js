// node tools/shots.js <dir> [gulch|outpost|ridge|falls]: saves screenshots of every screen at phone, landscape and desktop sizes into <dir>,
// for a look before each release (and for fresh-eyes reviews). Prints the files it wrote.
import fs from 'node:fs';
import path from 'node:path';
import { start } from './serve.js';
import { chromium } from './cdp.js';

const dir = path.resolve(process.argv[2] || 'shots');
const ALL = { phone: [400, 860], land: [860, 400], desk: [1366, 800] };
// SHOT_SIZES=phone,land: only those sizes (for a quick look while fixing; a release takes them all)
const SIZES = process.env.SHOT_SIZES ? Object.fromEntries(process.env.SHOT_SIZES.split(',').map(k => [k, ALL[k]])) : ALL;
// each screen: a name and a function run in the page to reach it (screens grow with the game)
const SCREENS = [
  ['title', () => { const n = document.getElementById('newsOk'); if (n) n.click(); }], // What's new is checked by smoke.js
  ['town', () => { localStorage.clear(); document.getElementById('play').click(); }],
  // looking along the road toward where raiders come in, a few seconds before a wave (the dust plume) and as it starts
  ['entry', () => { const t = CG.game.town, r = CG.town.rig, v = { x: .4, z: 1.2, yaw: .35, pitch: .72, dist: 13 }; Object.assign(r.t, v); Object.assign(r.c, v); Object.assign(t.waves, { phase: 'break', timer: 4.5, hold: false, queue: [], foes: [] }); }],
  ['entry2', () => {}],
  ['card', () => { CG.town.rig.reset(); const t = CG.game.town; t.coins = 400; CG.play.open('camp'); }],
  ['spot', () => { const t = CG.game.town; t.coins = 5000; t.goods.timber = 99; CG.play.openSpot(3); }],
  ['fight', () => { const t = CG.game.town; CG.play.close(); t.coins = 1e6; Object.assign(t.goods, { timber: 500, ore: 500, copper: 500, bricks: 500, tools: 500, planks: 500, clay: 500 }); t.sell = { timber: false, ore: false, copper: false, bricks: false, tools: false, planks: false, clay: false }; for (const [s, k] of [[2, 'crossbow'], [3, 'cannon'], [8, 'frost'], [9, 'still']]) { CG.play.openSpot(s); document.querySelector('#card .build[data-kind="' + k + '"]').click(); } CG.play.close(); document.getElementById('callWave').click(); }],
  ['selected', () => { CG.play.openSpot(3); }],
  // the raider card (owner, 2026-11-22): a raider on the road with poison, a slow and the armor poison ate, then the
  // moment it falls
  ['raider', async () => {
    const t = CG.game.town, v = CG.town, wait = ms => new Promise(r => setTimeout(r, ms)), cv = document.getElementById('view');
    CG.play.close();
    if (t.waves.phase === 'break') document.getElementById('callWave').click();
    for (let i = 0; i < 150; i++) {
      const f = t.waves.foes.find(f => { const p = v.projectFoe(f.id); return p && f.hp > 0 && p.x > 20 && p.x < cv.clientWidth - 20 && p.y > 90 && p.y < cv.clientHeight - 40; });
      // a brute beside it (armored, so the card has its armor row), with poison, a slow and some armor eaten
      if (f) { const ws = t.waves, b = { id: ws.nextId++, kind: 'brute', lane: f.lane || 0, hp: 6200, max: 10000, s: f.s + .4, slow: .3, slowT: 1.8, frozenT: 0, poison: .1, poisonT: 3.6, rot: 0, eat: .4, brittle: .2 }; ws.foes.push(b); await wait(150); CG.play.openFoe(b.id); break; }
      await wait(100);
    }
    await wait(400);
  }],
  ['raider-down', async () => { const t = CG.game.town, id = +(CG.play.current() || '').slice(4), f = t.waves.foes.find(f => f.id === id); if (f) f.hp = -1; for (let i = 0; i < 40 && !document.querySelector('#card.gonefoe'); i++) await new Promise(r => setTimeout(r, 30)); }], // the shot as soon as it says so (a slow capture outlasted its moment)
  // the boss bar (owner, 2026-11-22): the war wagon on the road with its bar under the top bar, then at its stage with
  // its crew off and running, then its card from a tap on the bar
  ['boss', async () => {
    const t = CG.game.town, v = CG.town, ws = t.waves, wait = ms => new Promise(r => setTimeout(r, ms)), cv = document.getElementById('view');
    CG.play.close();
    if (ws.phase === 'break') document.getElementById('callWave').click();
    let at = null;
    for (let i = 0; i < 150 && !at; i++) { const f = ws.foes.find(f => { const p = v.projectFoe(f.id); return p && f.hp > 0 && p.x > 40 && p.x < cv.clientWidth - 40 && p.y > 140 && p.y < cv.clientHeight - 120; }); if (f) at = f; else await wait(100); }
    // the wave may have ended while looking (landscape, 2026.11.22-10: the wagon sat still on the road in a break)
    for (let i = 0; i < 30 && ws.phase !== 'wave'; i++) { const c = document.getElementById('callWave'); if (c && !c.disabled) c.click(); await wait(100); }
    const max = 48000, w = { id: ws.nextId++, kind: 'wagon', lane: 0, hp: max * .62, max, s: at ? at.s + .3 : 6, slow: 0, slowT: 0, frozenT: 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 };
    ws.foes.push(w); window.__boss = w; await wait(700);
  }],
  ['boss-stage', async () => { const w = window.__boss; if (w) w.hp = w.max * .44; await new Promise(r => setTimeout(r, 900)); }],
  ['boss-card', async () => { const b = document.getElementById('bossBar'); if (b && !b.hidden) b.click(); await new Promise(r => setTimeout(r, 300)); }],
  ['boss-down', async () => { CG.play.close(); const w = window.__boss; if (w) w.hp = -1; for (let i = 0; i < 40 && !document.querySelector('#bossBar.gone'); i++) await new Promise(r => setTimeout(r, 30)); }],
  // the boss's entrance (Juice part 2): a war wagon comes out of the canyon, the camera leans toward it and its bar is
  // in. The shot waits for the lean at its height and fails when it never comes (rule 22)
  ['boss-lean', async () => {
    const t = CG.game.town, ws = t.waves, wait = ms => new Promise(r => setTimeout(r, ms));
    CG.play.close(); await wait(1800); // the last wagon's bar has gone
    for (let i = 0; i < 30 && ws.phase !== 'wave'; i++) { const c = document.getElementById('callWave'); if (c && !c.disabled) c.click(); await wait(100); }
    const max = 48000, w = { id: ws.nextId++, kind: 'wagon', lane: 0, hp: max, max, s: .2, slow: 0, slowT: 0, frozenT: 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 };
    const v = CG.town, leans0 = v.leanState().leans, g0 = t.t, w0 = performance.now(), f0 = v.frames;
    ws.foes.push(w); window.__leanBoss = w;
    // the moment's own signs (rule 22), in the game's time: the battle first sees the wagon (inside the mouth, or the
    // lean never comes), then it comes out and the lean reaches its height, about 1.4 game seconds in. The old wait was
    // 3 s of the page's clock, which slow frames (each caps its step at 0.1 s) can spend before the wagon is out: four
    // Gulch runs read "no lean" on 2026-12-09 while the release's bots ran, and 9 races after (6 on a quiet machine, 3
    // beside a 16-thread load) were all green, so its cause was never printed. The miss below prints it if it comes back
    let first;
    for (let i = 0; i < 3000 && first === undefined; i++) { const u = v.battle.foes.get(w.id); if (u) first = { out: u.out, s: +w.s.toFixed(2) }; else await wait(10); }
    while (!(v.leanState().k > .97) && t.t - g0 < 4 && performance.now() - w0 < 30000) await wait(20);
    // the failure names the battle's first sight of the wagon, the game and page time spent, the frames drawn, what
    // can refuse a lean (a pause, calm, a card's cover), the bosses on the road and the lean's state
    if (!(v.leanState().k > .97)) window.__tipMiss = 'the camera lean toward the war wagon (' + JSON.stringify(v.leanState().k) + ', ' + JSON.stringify({ first, game: +(t.t - g0).toFixed(2), page: Math.round(performance.now() - w0), frames: v.frames - f0, started: v.leanState().leans - leans0, phase: ws.phase, paused: v.paused, calm: document.documentElement.classList.contains('calm'), cover: !!v.rig.view.cover, bosses: ws.foes.filter(f => f.kind === 'wagon').map(f => [f.id, +f.s.toFixed(2), Math.round(f.hp), !!f.dead]), lean: v.leanState() }) + ')';
  }],
  // the workers called to arms (roadmap review 2026.11.22-9): a tap on a pair by the road opens their card
  ['workers', async () => {
    const t = CG.game.town, v = CG.town, wait = ms => new Promise(r => setTimeout(r, ms)), cv = document.getElementById('view');
    // boss-lean's wagon leaves the road, and the camera is the scene's (the cleanup of the scene before, rule 22)
    if (window.__leanBoss) { t.waves.foes = t.waves.foes.filter(f => f !== window.__leanBoss); window.__leanBoss = null; v.rig.settle(); }
    t.arms = { t: 30, cd: 300, clock: 0 }; await wait(800);
    const id = Object.keys(t.def.board.plots || {}).filter(k => t.level(k) > 0).find(k => { const q = v.projectWorker(k); return q && q.x > 30 && q.x < cv.clientWidth - 30 && q.y > 200 && q.y < cv.clientHeight - 260; });
    if (id) CG.play.openWorker(id); await wait(400);
  }],
  ['workers-back', async () => { CG.game.town.arms.t = 0; for (let i = 0; i < 40 && !document.querySelector('#card.gonefoe'); i++) await new Promise(r => setTimeout(r, 30)); }], // the shot as soon as it says so
  // a tower card short of a good: how much there is, about how long, and which building to upgrade
  // a controller (Juice part 4): a stubbed pad's push puts the white box on the thing nearest the middle, then its
  // first-time card with the spotlight on the box; the stub goes at the start of the next scene (rule 22)
  ['pad', async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    CG.play.close(); CG.coach.dismiss();
    // the view as found, put back by the strip scene (the box now starts on the goal, and the tip's spotlight slid the view there)
    window.__padView = { t: { ...CG.town.rig.t }, c: { ...CG.town.rig.c } };
    // a player in the Gulch met Goods in Dry Creek, so its button is out (fix 3c item 4, rule 47: this run's test start
    // never held Dry Creek, and pad-tip's skipAll brought Goods out between two controller shots, so LB and RB stepped
    // through buttons that moved; the core keeps a fresh Gulch without it, test/reveal.test.js). Set in place: the coach
    // holds this very object, and a new one left pad-tip and arms-tip with no card (the first run of fix 3c)
    CG.game.shared.seen.goods = true;
    const pad = { id: 'stub', index: 0, connected: true, mapping: 'standard', buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] };
    window.__pad = { real: navigator.getGamepads && navigator.getGamepads.bind(navigator) };
    navigator.getGamepads = () => [pad]; const e = new Event('gamepadconnected'); e.gamepad = pad; dispatchEvent(e);
    pad.buttons[15] = { pressed: true, value: 1 }; await wait(120); pad.buttons[15] = { pressed: false, value: 0 }; await wait(250);
    const b = document.querySelector('.padcursor'); if (!b || b.hidden) window.__tipMiss = 'the controller box';
    // the strip says Pick while the pad is in use (the fresh-eyes read of 2026.12.09-3: "Tap the Lumber Camp")
    const s = document.querySelector('.gtext'); if (s && /\btap/i.test(s.textContent)) window.__tipMiss = 'Pick on the strip (' + s.textContent + ')';
  }],
  ['pad-tip', async () => {
    const g = CG.game, wait = ms => new Promise(r => setTimeout(r, ms));
    CG.coach.skipAll(); delete g.shared.seen.gamepad; g.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'gamepad'; i++) await wait(100);
    if (CG.coach.current !== 'gamepad') window.__tipMiss = 'the controller';
  }],
  // RB steps the focus onto the buttons on screen (2026-12-10): the Menu button lit with its ring, the box stepped aside
  ['pad-rb', async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), pad = navigator.getGamepads()[0];
    CG.coach.dismiss(); await wait(200);
    for (let i = 0; i < 30 && document.activeElement !== document.getElementById('menuBtn'); i++) { pad.buttons[5] = { pressed: true, value: 1 }; await wait(90); pad.buttons[5] = { pressed: false, value: 0 }; await wait(90); }
    const b = document.querySelector('.padcursor');
    if (document.activeElement !== document.getElementById('menuBtn')) window.__tipMiss = 'RB on the Menu button';
    else if (b && !b.hidden) window.__tipMiss = 'the box stepping aside for a lit button';
  }],
  ['strip', () => { if (window.__pad) { if (document.activeElement) document.activeElement.blur(); CG.coach.dismiss(); CG.coach.wake(false); navigator.getGamepads = window.__pad.real || (() => []); dispatchEvent(new Event('gamepaddisconnected')); window.__pad = null; window.__padView = null; } /* the pad scenes' stub and card go first. The view stays where the tip's spotlight slid it (the box starts on the goal's Lumber Camp), a start the later scenes must handle: fork-crossbow-desk judged its goal lot's slide on a stale card cover from it (the stale cover fix, 2026-12-12) */ const t = CG.game.town; CG.play.close(); t.goods.timber = 124; t.goods.planks = 18; t.goods.ore = 6; t.goods.clay = 40; }],
  ['short', () => { const t = CG.game.town; t.goods.ore = 2; t.buildings.mine = Math.max(5, t.level('mine')); CG.play.close(); CG.play.openSpot(3); }],
  ['foreman', () => { const t = CG.game.town; t.buildings.camp = Math.max(10, t.level('camp')); t.coins = 600; CG.play.close(); CG.play.open('camp'); }],
  ['foreman-wait', () => { const t = CG.game.town; delete t.sell.timber; t.coins = 1e6; t.foremen.camp = true; CG.game.shared.market.rate.timber = 1e5; t.goods.timber = 1e6; CG.play.close(); CG.play.open('camp'); }],
  ['pit', () => { CG.play.openSpot(CG.game.town.def.board.far); }],
  ['mortar', async () => { // a shell in flight, and the Mortar selected with both of its circles
    const t = CG.game.town, B = t.def.board, wait = ms => new Promise(r => setTimeout(r, ms));
    CG.play.close(); t.flags['open:mortar'] = true; t.coins = 1e7; Object.assign(t.goods, { copper: 900, bricks: 900 });
    for (const s of [B.far, B.far + 2]) { CG.play.openSpot(s); const b = document.querySelector('#card .build[data-kind="mortar"]'); if (b) b.click(); }
    CG.play.openSpot(B.far);
    Object.assign(t.waves, { phase: 'break', timer: 0, hold: false, queue: [], foes: [] });
    for (let i = 0; i < 150; i++) { await wait(100); const sh = t.waves.shells || []; if (sh.some(x => x.t > .9)) break; }
  }],
  ['path', async () => { const D = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town, tw = t.towers.find(x => x.spot === t.def.board.far); if (tw) { let spent = 0; for (let L = 0; L < 4; L++) spent += D.towerCost(t, tw.kind, L).coins; Object.assign(tw, { level: 4, spent }); } CG.play.close(); CG.play.openSpot(t.def.board.far); }], // spent counts every level, so its sell price is real (review of 2026.11.19-5: a level 4 Mortar sold for 240 like a new one)
  // the second fork at level 20 (M6a): a level-19 Still with both sides on its card, then a Still that took Slow Rot
  ['fork', async () => { const D = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town; CG.play.close(); t.towers = t.towers.filter(x => x.spot !== 2); let spent = 0; for (let L = 0; L < 19; L++) spent += D.towerCost(t, 'still', L).coins; t.towers.push({ spot: 2, kind: 'still', level: 19, path: 'a', fork: null, cd: 0, spent, pulses: 0 }); CG.play.openSpot(2); }],
  ['fork-rot', async () => { const t = CG.game.town, tw = t.towers.find(x => x.spot === 2); if (tw) Object.assign(tw, { level: 20, fork: 'a' }); CG.play.close(); CG.play.openSpot(2); }],
  ['fork-last', async () => { const t = CG.game.town, tw = t.towers.find(x => x.spot === 2); if (tw) Object.assign(tw, { level: 20, fork: 'b' }); CG.play.close(); CG.play.openSpot(2); }],
  // part 2: a level-19 Cannon with Rocket Battery and Big Shell on its card, a Big Shell's card, then a Rocket Battery
  // selected with a volley in flight
  ['fork-cannon', async () => { const D = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town; CG.play.close(); t.towers = t.towers.filter(x => x.spot !== 3); let spent = 0; for (let L = 0; L < 19; L++) spent += D.towerCost(t, 'cannon', L).coins; t.towers.push({ spot: 3, kind: 'cannon', level: 19, path: 'a', fork: null, cd: 0, spent, pulses: 0 }); CG.play.openSpot(3); }],
  ['fork-big', async () => { const t = CG.game.town, tw = t.towers.find(x => x.spot === 3); if (tw) Object.assign(tw, { level: 20, fork: 'b' }); CG.play.close(); CG.play.openSpot(3); }],
  ['rockets', async () => {
    const t = CG.game.town, tw = t.towers.find(x => x.spot === 3), wait = ms => new Promise(r => setTimeout(r, ms));
    if (tw) Object.assign(tw, { level: 20, fork: 'a', cd: 0 }); CG.play.close(); CG.play.openSpot(3);
    Object.assign(t.waves, { phase: 'break', timer: 0, hold: false, queue: [], foes: [] });
    const D = await import(new URL('src/core/defense.js', location.href).href), P = await import(new URL('src/core/path.js', location.href).href), at = t.def.board.spots[3];
    const near = x => { const f = t.waves.foes.find(f => f.id === x.foe); return f && P.dist(at, P.pointAt(D.lanesOf(t)[f.lane || 0], f.s)) < 3.5; }; // a volley at raiders near the tower, so it shows by the card
    for (let i = 0; i < 400; i++) { await wait(100); for (const f of t.waves.foes) if (f.max < 1e9) f.hp = f.max = 1e9; /* a level-20 battery kills a wave-2 raider far out, so they ride on for the shot */ const sh = t.waves.shells || []; if (sh.filter(x => x.foe != null && x.t < .5 && x.t > .3 && near(x)).length >= 2) break; }
  }],
  // the Crossbow's fork (owner, 2026-11-22): a level-19 Crossbow with Piercing Bolts and Sharpshooter on its card, then
  // each side's card (the model shows which it took)
  ['fork-crossbow', async () => { const D = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town; CG.play.close(); t.towers = t.towers.filter(x => x.spot !== 4); let spent = 0; for (let L = 0; L < 19; L++) spent += D.towerCost(t, 'crossbow', L).coins; t.towers.push({ spot: 4, kind: 'crossbow', level: 19, path: 'b', fork: null, cd: 0, spent, pulses: 0 }); CG.play.openSpot(4); }],
  ['fork-pierce', async () => { const t = CG.game.town, tw = t.towers.find(x => x.spot === 4); if (tw) Object.assign(tw, { level: 20, fork: 'a' }); CG.play.close(); CG.play.openSpot(4); }],
  ['fork-sharp', async () => { const t = CG.game.town, tw = t.towers.find(x => x.spot === 4); if (tw) Object.assign(tw, { level: 20, fork: 'b' }); CG.play.close(); CG.play.openSpot(4); }],
  // the Frost Lens's fork (2026-11-24): a level-19 lens with Blizzard and Cold Snap on its card, then each side's card
  ['fork-frost', async () => { const D = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town; CG.play.close(); t.towers = t.towers.filter(x => x.spot !== 4); let spent = 0; for (let L = 0; L < 19; L++) spent += D.towerCost(t, 'frost', L).coins; t.towers.push({ spot: 4, kind: 'frost', level: 19, path: 'b', fork: null, cd: 0, spent, pulses: 0 }); CG.play.openSpot(4); }],
  ['fork-blizzard', async () => { const t = CG.game.town, tw = t.towers.find(x => x.spot === 4); if (tw) Object.assign(tw, { level: 20, fork: 'a' }); CG.play.close(); CG.play.openSpot(4); }],
  ['fork-coldsnap', async () => { const t = CG.game.town, tw = t.towers.find(x => x.spot === 4); if (tw) Object.assign(tw, { level: 20, fork: 'b' }); CG.play.close(); CG.play.openSpot(4); }],
  // the Mortar's fork (2026.12.02-7): a level-19 Mortar in the far pit with Barrage and Shockwave on its card, then each
  // side selected with its shells in flight (Barrage's three in a row, Shockwave's one), raiders kept alive for the shot
  // a Gulch with copper and bricks has the Smelter and the Kiln that made them, as any player at a level-19 Mortar has
  // (clarity fix 8bd item 4: "Build a Smelter to make copper" under "have 888" was this shot's hand-made state)
  ['fork-mortar', async () => { const D = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town, s = t.def.board.far; CG.play.close(); t.buildings.smelter = Math.max(5, t.level('smelter')); t.buildings.kiln = Math.max(5, t.level('kiln')); t.towers = t.towers.filter(x => x.spot !== s); let spent = 0; for (let L = 0; L < 19; L++) spent += D.towerCost(t, 'mortar', L).coins; t.towers.push({ spot: s, kind: 'mortar', level: 19, path: 'a', fork: null, cd: 0, spent, pulses: 0 }); CG.play.openSpot(s); }],
  ['fork-barrage', async () => { const t = CG.game.town, s = t.def.board.far, tw = t.towers.find(x => x.spot === s), wait = ms => new Promise(r => setTimeout(r, ms)); if (tw) Object.assign(tw, { level: 20, fork: 'a', cd: 0 }); CG.play.close(); CG.play.openSpot(s); Object.assign(t.waves, { phase: 'break', timer: 0, hold: false, queue: [], foes: [] }); for (let i = 0; i < 400; i++) { await wait(100); for (const f of t.waves.foes) if (f.max < 1e9) f.hp = f.max = 1e9; const sh = (t.waves.shells || []).filter(x => x.spot === s); if (sh.length >= 3 && sh.every(x => x.t > .5 && x.t < 1.1)) break; } }],
  // (clarity fix 8bb: the shot was taken after the wave ended, so a landing was never seen) the shot is a shell that just
  // landed, its dust ring out and the raider it hit stepped back along the road
  ['fork-shockwave', async () => {
    const t = CG.game.town, s = t.def.board.far, tw = t.towers.find(x => x.spot === s), wait = ms => new Promise(r => setTimeout(r, ms));
    const { PUSH } = await import(new URL('src/data/towers.js', location.href).href);
    if (tw) Object.assign(tw, { level: 20, fork: 'b', cd: 0 }); CG.play.close(); CG.play.openSpot(s);
    const last = new Map(); let hit = null;
    for (let i = 0; i < 800 && !hit; i++) {
      await wait(50);
      for (const f of t.waves.foes) if (f.max < 1e9) f.hp = f.max = 1e9;
      if (t.waves.phase !== 'wave') Object.assign(t.waves, { phase: 'break', timer: 0, hold: false });
      for (const f of t.waves.foes) { const was = last.get(f.id); if (was && f.pushT > PUSH.again - .4 && !(was.pushT > PUSH.again - .4) && was.s - f.s > .05) hit = f; last.set(f.id, { s: f.s, pushT: f.pushT }); }
    }
    if (!hit) setTimeout(() => { throw new Error('fork-shockwave: no Shockwave shell landed on a raider and threw it back'); });
    await wait(150);
  }],
  // Call to arms (M6a): the To arms button and its sheet with what a call costs, then the workers out by the road in a
  // wave, with the button's fight time
  ['arms', async () => {
    const g = CG.game, t = g.town, wait = ms => new Promise(r => setTimeout(r, ms));
    for (const f of t.waves.foes) if (f.max >= 1e9) f.hp = f.max = 1; // the Shockwave shot's tough raiders fall
    CG.coach.dismiss(); CG.play.close(); t.bestWave = Math.max(t.bestWave, 20);
    const E = await import(new URL('src/core/empire.js', location.href).href), C = await import(new URL('src/core/capital.js', location.href).href), T = await import(new URL('src/core/tree.js', location.href).href);
    if (!g.towns.ridge) E.foundTown(g, 'ridge'); g.towns.ridge.bestWave = 30; g.towns.ridge.waves.hold = true; g.shared.purse.coins = Math.max(g.shared.purse.coins, 1e9);
    C.foundCapital(g); g.shared.purse.coins = Math.max(g.shared.purse.coins, 1e9); T.foundInstitution(g, 'war'); C.capitalOf(g).influence = 1e4;
    for (let i = 0; i < 3; i++) T.buyNode(g, 'war');
    for (const id of t.def.buildings) t.buildings[id] = Math.max(t.buildings[id] || 0, 12);
    // ready to call, so the sheet shows the cost before the tap and arms-out can call (fresh-eyes read of 2026.11.26-7:
    // a rest left from an earlier frame kept the button gray and arms-out never called anyone)
    t.arms = { t: 0, cd: 0, clock: 0 };
    await wait(400); document.getElementById('armsBtn').click();
  }],
  ['arms-out', async () => {
    const t = CG.game.town, wait = ms => new Promise(r => setTimeout(r, ms));
    CG.play.sheets.close(); Object.assign(t.waves, { phase: 'break', timer: 0, hold: false, queue: [], foes: [] });
    for (let i = 0; i < 40 && t.waves.phase !== 'wave'; i++) await wait(100);
    document.getElementById('armsBtn').click(); await wait(300); document.getElementById('callArms').click(); await wait(200); CG.play.sheets.close();
    for (let i = 0; i < 60 && !t.waves.foes.some(f => f.s > 6); i++) await wait(100);
  }],
  // the wave bar (owner, 2026-11-19): the raiders card from the wave number, then the bar twice a few seconds apart, to
  // show it keeps its width while the timer runs, and the quiet building tags
  // the To arms tip card, as a player meets it the first time the button shows (fix 3c item 6: no shot ever held it,
  // since every scene dismisses the coach, and the first-hour read took To arms for a button no card explains)
  ['arms-tip', async () => {
    const g = CG.game, wait = ms => new Promise(r => setTimeout(r, ms));
    CG.play.sheets.close(); CG.coach.skipAll(); delete g.shared.seen.arms; g.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'arms'; i++) await wait(100);
    if (CG.coach.current !== 'arms') window.__tipMiss = 'the To arms card';
  }],
  ['wave-card', () => { CG.coach.dismiss(); CG.play.close(); CG.play.sheets.close(); CG.play.openWave(); }],
  ['bar-1', () => { CG.play.sheets.close(); const ws = CG.game.town.waves; Object.assign(ws, { phase: 'break', hold: false, timer: Math.max(ws.timer, 20) }); }],
  ['bar-2', async () => { await new Promise(r => setTimeout(r, 3000)); }],
  // dots on Goods (a new good) and Research (nothing running, an item can be paid)
  ['dots', () => { CG.play.close(); const g = CG.game, t = g.town; (g.shared.seen ||= {}).goods = true; t.flags['open:research'] = true; t.coins = Math.max(t.coins, 5000); t.lab = null; for (const k of Object.keys(t.flags)) if (k.startsWith('listed:')) delete t.flags[k]; }],
  ['goods', () => { CG.play.close(); CG.play.openGoods(); }],
  // a boom on the first good of the strip, and its row's four sell modes open (Market depth, part 1)
  ['goods-boom', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), m = CG.game.shared.market, chip = document.querySelector('#goodsStrip .goodchip'), g = chip ? chip.dataset.good : 'timber'; m.boom = { good: g, f: 1.6, left: 72 }; m.event = { [g]: 1.6 }; m.wait = 999; m.rate[g] = 0; CG.play.close(); CG.play.openGoods(g); await wait(300); const b = document.querySelector('#sheet .option button[data-good="' + g + '"]'); if (b) b.click(); }],
  // a bust on the same good, its row opened to say why the price is low (review of 2026.11.23-1: the words in a boom and a bust)
  ['goods-bust', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), m = CG.game.shared.market, chip = document.querySelector('#goodsStrip .goodchip'), g = chip ? chip.dataset.good : 'timber'; m.boom = { good: g, f: .45, left: 48 }; m.event = { [g]: .45 }; m.wait = 999; CG.play.sheets.close(); CG.play.openGoods(g); await wait(300); }],
  // the same row with its causes unfolded by a tap on Pays now (clarity fix 8x)
  ['goods-bust-parts', async () => { const b = document.querySelector('#sheet .paysrow'); if (b) b.click(); await new Promise(r => setTimeout(r, 300)); }],
  // town orders on the Goods sheet (Market depth, part 2): a board with a rush offer, then one order running
  ['orders', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), g = CG.game, t = g.town, o = g.shared.orders; const m = g.shared.market; m.boom = null; m.event = {}; o.wait = 0;
    o.towns[t.id] = { rep: 64, offers: [{ id: 1, good: 'timber', need: 330, got: 0, coins: 412, minutes: 5.5, time: 660, left: 660, rush: false, age: 0 }, { id: 2, good: 'planks', need: 60, got: 0, coins: 318, minutes: 2.5, time: 210, left: 210, rush: true, age: 0 }], active: null, n: 3, wait: 999, filled: 7, missed: 1 };
    CG.play.close(); CG.play.sheets.close(); CG.play.openGoods(); await wait(200); }],
  ['order-run', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), g = CG.game, t = g.town, st = g.shared.orders.towns[t.id]; st.active = { id: 3, good: 'ore', need: 240, got: 96, coins: 505, minutes: 4, time: 480, left: 377, rush: false, age: 0 }; CG.play.sheets.close(); CG.play.openGoods(); await wait(200); }],
  ['menu', () => { CG.play.openMenu(); }],
  // the Motion row (Juice part 2), under the Menu's fold: scrolled into view, so a read sees it
  ['menu-motion', async () => { const m = document.getElementById('motionSeg'); if (!m) { window.__tipMiss = 'the Motion row'; return; } m.scrollIntoView({ block: 'center' }); await new Promise(r => setTimeout(r, 200)); }],
  ['research', () => { const t = CG.game.town; t.flags['open:research'] = true; t.coins = 5000; t.research = { saws: 2 }; t.lab = { id: 'walls', left: 14, total: 20 }; CG.play.openResearch(); }],
  // the Perks sheet the first time: no deeds yet, the charter pays 1 for the coins earned here (clarity fix 9)
  ['perks-first', async () => { CG.play.sheets.close(); const g = CG.game, t = g.town; Object.assign(g.shared.charter, { deeds: 0, offered: true, perks: {} }); t.lifetime = Math.max(t.lifetime, 9e4); (await import(new URL('src/core/charter.js', location.href).href)).applyAll(g); CG.play.openPerks(); }],
  // the Perks sheet: a charter ready to sign, two deeds held, one pair picked and one open
  ['perks', async () => { CG.play.sheets.close(); const g = CG.game, t = g.town; Object.assign(g.shared.charter, { deeds: 2, offered: true, perks: { trade: 'a' } }); t.bestWave = Math.max(t.bestWave, 34); t.lifetime = Math.max(t.lifetime, 1e5); (await import(new URL('src/core/charter.js', location.href).href)).applyAll(g); CG.play.openPerks(); }],
  // tap a number: where coins come from, the vault, a tower's damage, a building's output and a good's price
  ['why-income', () => { CG.play.sheets.close(); CG.game.town.sell = {}; CG.play.openIncome(); }], // waits 6 s so the numbers settle
  ['why-vault', () => { CG.play.sheets.close(); const t = CG.game.town; t.vault.hp = Math.max(1, Math.round(t.vault.max * .8)); CG.play.openVault(); }], // the same hits at every size (clarity fix 8h)
  ['why-tower', async () => { CG.play.sheets.close(); const D = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town, tw = t.towers.find(x => x.spot === 3); if (tw) { let spent = 0; for (let L = 0; L < 6; L++) spent += D.towerCost(t, tw.kind, L).coins; Object.assign(tw, { level: 6, path: 'a', fork: null, spent }); } const R = await import(new URL('src/core/research.js', location.href).href); t.research.gunsmith = 2; R.applyResearch(t); CG.play.openSpot(3); const b = document.querySelector('#card [data-why="dmg"]'); if (b) b.click(); }], // spent counts every level, so its sell price is real
  // a signed town back on old ground: the tower's damage breakdown shows the Old ground factor, Call now is lit
  ['why-old', () => { CG.play.close(); const t = CG.game.town; t.record = Math.max(t.record || 0, t.wave + 20); Object.assign(t.waves, { phase: 'break', timer: 50, hold: true }); setTimeout(() => { CG.play.openSpot(3); const b = document.querySelector('#card [data-why="dmg"]'); if (b) b.click(); }, 400); }],
  // Powder Kegs, the research that opens at wave 26
  ['kegs', () => { CG.play.close(); const t = CG.game.town; t.record = 0; t.bestWave = Math.max(t.bestWave, 26); t.flags['open:research'] = true; t.coins = Math.max(t.coins, 9000); t.lab = null; setTimeout(() => { CG.play.openResearch(); setTimeout(() => { const b = document.querySelector('[data-research="kegs"]'); if (b) b.scrollIntoView({ block: 'center' }); }, 200); }, 400); }],
  ['why-output', () => { CG.play.close(); CG.play.open('camp'); document.querySelector('#card .stat').click(); }],
  ['why-price', () => { CG.play.close(); CG.play.openGoods(); const b = document.querySelector('#sheet [data-why="timber"]'); if (b) b.click(); }],
  ['built', () => { CG.play.sheets.close(); const t = CG.game.town; t.coins = 1e7; for (const [id, n] of Object.entries({ camp: 12, mine: 6, pit: 5, saw: 6, smelter: 3 })) { CG.play.open(id); for (let i = 0; i < n; i++) document.getElementById('buy').click(); } CG.play.close(); }],
  // boss waves are gates: the war wagon got through, the card says so and the waves hold
  // a stone pad once the town has as many towers as it had pads: its card says why a new one costs more (2026.11.20-17)
  ['crowd', async () => { CG.play.close(); CG.play.sheets.close(); const D = await import(new URL('src/core/defense.js', location.href).href), g = CG.game, t = g.town, B = t.def.board; g.shared.purse.coins = Math.max(g.shared.purse.coins, 1e8); for (const k of Object.keys(t.goods)) t.goods[k] = Math.max(t.goods[k] || 0, 1e5); const free = B.spots.map((_, i) => i).filter(i => !B.pits.includes(i) && !D.towerAt(t, i)); while (D.normalTowers(t) < B.crowd && free.length) D.buildTower(g, t, free.shift(), 'crossbow'); CG.play.openSpot(free[0]); }],
  // a boss fight with few hits left: the goal stays on the fight and names a tower (clarity fix 5)
  ['boss-low', async () => { CG.play.close(); CG.play.sheets.close(); const m = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town; t.wave = 20; t.bestWave = 19; Object.assign(t.waves, { hold: false, autoHold: false, phase: 'break', timer: 0, queue: [], foes: [] }); m.startWave(CG.game, t); t.vault.hp = Math.floor(t.vault.max * .3); }],
  // after a charter the strip asks for each old tower back on its pad, swapping a low one of another kind (the
  // newcomer's Ridge wall): the strip and the lit Crossbow, then its card with Sell lit
  ['rebuild-swap', async () => {
    CG.play.close(); CG.play.sheets.close();
    const D = await import(new URL('src/core/defense.js', location.href).href), g = CG.game, t = g.town, B = t.def.board;
    Object.assign(t.waves, { hold: false, autoHold: false, phase: 'break', timer: 50 }); t.lost = null;
    g.shared.purse.coins = Math.max(g.shared.purse.coins, 1e6);
    for (const k of ['timber', 'planks', 'clay', 'ore']) t.goods[k] = Math.max(t.goods[k] || 0, 500);
    let spot = -1;
    for (let i = 0; i < B.spots.length && spot < 0; i++) if (!D.towerAt(t, i) && D.fitsSpot(t, i, 'crossbow') && D.buildTower(g, t, i, 'crossbow')) spot = i;
    if (spot < 0) { const x = t.towers.find(y => !D.isPit(t, y.spot)); spot = x.spot; x.kind = 'crossbow'; x.level = 2; x.path = null; }
    t.plan = [{ spot, kind: 'frost' }];
    window.__rebuildSpot = spot;
    CG.town.bring({ spot }, innerWidth / 2, innerHeight * .62); // the Crossbow in view, so its spotlight shows
  }],
  ['rebuild-sell', () => { CG.play.openSpot(window.__rebuildSpot); }],
  ['boss-lost', async () => { CG.play.close(); const m = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town; t.wave = 20; t.bestWave = 19; t.recent = Math.max(t.recent || 0, 600); m.fall(CG.game, t, 'boss'); }],
  // the Gulch's loss loop box: a second fall in a row with no new best wave holds the town in play, and its card asks for upgrades
  ['wall-lost', async () => { const o = document.getElementById('lostCard'); if (o) o.remove(); for (const x of document.querySelectorAll('.toast')) x.remove(); const m = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town; Object.assign(t.waves, { hold: false, autoHold: false, phase: 'break', queue: [], foes: [] }); t.wave = 26; t.bestWave = 26; t.wall = { best: 26, n: 1 }; t.recent = Math.max(t.recent || 0, 600); m.fall(CG.game, t, 'vault'); }],
  // the card closed: the goal strip says the same
  ['wall-strip', () => { const b = document.getElementById('lostOk'); if (b) b.click(); }],
];
// a new game, which starts in Dry Creek Outpost (cards on, so the win card can be shown)
/* The old-save bonus (M7): a new game on a device with the old game's save (200K lifetime coins, so 2 deeds) shows its
   card, then the coins' breakdown the card points at. The run checks the grant was real: 2 deeds, the device marked. */
const PIONEER_SHOTS = [
  ['pioneer', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    const n = document.getElementById('newsOk'); if (n) n.click();
    localStorage.clear(); localStorage.setItem('copper-gulch-save-v1', JSON.stringify({ v: 13, stats: { coins: 2e5 } }));
    document.getElementById('play').click();
    for (let i = 0; i < 100 && !(window.CG && CG.coach && CG.town && CG.town.frames > 3); i++) await wait(100);
    const g = CG.game;
    if (g.shared.charter.deeds !== 2 || localStorage.getItem('cg-pioneer') !== '2') { window.__tipMiss = 'the grant (deeds ' + g.shared.charter.deeds + ', mark ' + localStorage.getItem('cg-pioneer') + ')'; return; }
    // its card at its own time (t over 2), after the welcome
    CG.coach.skipAll(); delete g.shared.seen.pioneer; g.cardAt = null; for (let i = 0; i < 20; i++) g.step(); CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'pioneer'; i++) await wait(100);
    if (CG.coach.current !== 'pioneer') window.__tipMiss = 'the head start card'; }],
  // no coin added by hand (fresh-eyes read of 2026.12.08-5: the pill moved beside "No coins in the last minute")
  ['pioneer-income', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const g = CG.game;
    for (let i = 0; i < 40; i++) g.step(); CG.coach.dismiss(); CG.coach.wake(false); CG.play.openIncome(); await wait(600);
    const sh = document.getElementById('sheet'); if (!sh || !/Deeds\s*50% more/.test(sh.textContent)) window.__tipMiss = 'Deeds on Income (' + (sh ? sh.textContent.replace(/\s+/g, ' ').slice(0, 120) : 'none') + ')'; }],
];
const OUTPOST = [
  ['outpost', async () => {
    const n = document.getElementById('newsOk'); if (n) n.click();
    localStorage.clear(); document.getElementById('play').click();
    for (let i = 0; i < 100 && !(window.CG && CG.coach && CG.town); i++) await new Promise(r => setTimeout(r, 100));
    CG.coach.skipAll();
  }],
  // a card being read aloud: the speaker button lit (a speech engine that only records, see speechStub)
  ['coach-read', async () => { delete CG.game.shared.seen['dc-welcome']; for (let i = 0; i < 60 && CG.coach.current !== 'dc-welcome'; i++) await new Promise(r => setTimeout(r, 100)); const b = document.getElementById('coachSpeak'); if (b && !b.hidden) b.click(); }],
  // the goal strip: a goal just done, then the next one with its spotlight
  ['goal-done', () => { CG.coach.dismiss(); const t = CG.game.town; t.coins = Math.max(t.coins, 200); t.goods.stone = Math.max(t.goods.stone || 0, 30); CG.play.openSpot(0); const b = document.querySelector('#card .build[data-kind="crossbow"]'); if (b) b.click(); CG.play.close(); }],
  ['goal', () => {}],
  // the Call now goal: three Crossbows up, two waves beaten, the wait half gone, so the button is lit and spotlit
  ['goal-call', () => { const t = CG.game.town; t.coins = Math.max(t.coins, 500); t.goods.stone = Math.max(t.goods.stone || 0, 100); for (const s of [0, 1, 2]) if (!t.towers.some(x => x.spot === s)) { CG.play.openSpot(s); const b = document.querySelector('#card .build[data-kind="crossbow"]'); if (b) b.click(); } CG.play.close(); for (const id of ['dc-tower', 'dc-first', 'dc-stone2', 'dc-mine', 'dc-three', 'dc-up']) CG.game.shared.goals.done[id] = true; t.bestWave = Math.max(t.bestWave, 2); t.wave = Math.max(t.wave, 3); Object.assign(t.waves, { phase: 'break', timer: 30, hold: false, queue: [], foes: [] }); setTimeout(() => { t.waves.timer = 30; }, 1400); }], // the timer is put back once the Done flash has gone; the shot waits for the ring (review of 2026.11.20-6: it was taken before the ring came)
  ['outpost-entry', () => { const t = CG.game.town, r = CG.town.rig, B = t.def.board, v = { x: B.entrance.mouth[0], z: 2.6, yaw: 0, pitch: .5, dist: 10 }; Object.assign(r.t, v); Object.assign(r.c, v); Object.assign(t.waves, { phase: 'break', timer: 4.5, hold: false, queue: [], foes: [] }); }],
  ['outpost-fight', () => { CG.town.rig.reset(); const t = CG.game.town; t.coins = 5000; t.goods.stone = 500; t.buildings.quarry = 6; t.buildings.dmine = 3; for (const s of [0, 1, 2]) { CG.play.openSpot(s); const b = document.querySelector('#card .build[data-kind="crossbow"]'); if (b) b.click(); } CG.play.close(); document.getElementById('callWave').click(); }],
  // Dry Creek's boss: the bandit wagon at wave 10, close up as it comes down the road
  ['bandits', async () => {
    const t = CG.game.town, r = CG.town.rig, v = { x: 3.9, z: .2, yaw: -.9, pitch: .85, dist: 11 }, w = ms => new Promise(k => setTimeout(k, ms));
    Object.assign(t.waves, { phase: 'break', timer: 0, hold: false, queue: [], foes: [] }); t.wave = 10; t.bestWave = Math.max(t.bestWave, 9); Object.assign(r.t, v); Object.assign(r.c, v);
    for (let i = 0; i < 50 && t.waves.phase !== 'wave'; i++) await w(50);
    t.waves.queue = ['bandits'];
    let f = null;
    for (let i = 0; i < 300; i++) { f = t.waves.foes.find(x => x.kind === 'bandits'); if (f) { f.hp = f.max = 1e6; if (f.s >= 5.6) break; } await w(50); }
  }],
  // the bandit wagon at its stage, its two horsemen off, and the boss bar's card the first time a boss is on the road
  ['bandits-stage', async () => { const f = CG.game.town.waves.foes.find(x => x.kind === 'bandits'); if (f) f.hp = f.max * .45; await new Promise(r => setTimeout(r, 900)); }],
  ['boss-bar-intro', async () => { delete CG.game.shared.seen['boss-bar']; for (let i = 0; i < 60 && CG.coach.current !== 'boss-bar'; i++) await new Promise(r => setTimeout(r, 100)); }],
  ['worker-intro', async () => { CG.coach.dismiss(); const t = CG.game.town; t.arms = { t: 30, cd: 300, clock: 0 }; delete CG.game.shared.seen['worker-tap']; for (let i = 0; i < 60 && CG.coach.current !== 'worker-tap'; i++) await new Promise(r => setTimeout(r, 100)); }],
  // the Selling card on the Goods button (clarity fix 7 made the Selling and Goods cards one)
  ['selling-card', async () => { CG.coach.dismiss(); CG.game.town.arms = { t: 0, cd: 0, clock: 0 }; delete CG.game.shared.seen.goods; for (let i = 0; i < 60 && CG.coach.current !== 'goods'; i++) await new Promise(r => setTimeout(r, 100)); }],
  // the bandit wagon the shots before kept alive (hp 1e6) goes: a won outpost counts down to its next raid with the road
  // empty, and its boss bar showed two minutes before a raid (clarity fix 8ar, a state of the shots and not of the game)
  ['won', () => { CG.coach.dismiss(); const t = CG.game.town; t.arms = { t: 0, cd: 0, clock: 0 }; t.waves.foes = []; delete CG.game.shared.seen['dc-won']; t.bestWave = 10; }],
  ['chip', async () => { for (let i = 0; i < 50 && (!document.getElementById('coachGo') || document.getElementById('coachGo').hidden); i++) await new Promise(r => setTimeout(r, 100)); document.getElementById('coachGo').click(); await new Promise(r => setTimeout(r, 800)); CG.coach.skipAll(); }],
  // the back button's card, the first time there is somewhere to go back to
  ['back-card', async () => { delete CG.game.shared.seen.back; for (let i = 0; i < 60 && CG.coach.current !== 'back'; i++) await new Promise(r => setTimeout(r, 100)); }],
  // the Gulch's vault tip card, which says the vault mends (clarity fix 3b part 2c; the Gulch run has the coach off)
  ['vault-card', async () => { CG.coach.dismiss(); const t = CG.game.town; t.vault.hp = Math.max(1, t.vault.max - 3); delete CG.game.shared.seen.vault; for (let i = 0; i < 60 && CG.coach.current !== 'vault'; i++) await new Promise(r => setTimeout(r, 100)); }],
  // the Frost Lens's fork tip card (2026.11.24-2), with a level-19 lens on a free pad for the shot; the next scene takes it away
  ['fork-frost-tip', async () => { CG.coach.dismiss(); const t = CG.game.town; window.__frostKeep = { id: t.id, towers: JSON.stringify(t.towers) }; const used = new Set(t.towers.map(x => x.spot)), spot = t.def.board.spots.findIndex((_, i) => !used.has(i) && !(t.def.board.pits || []).includes(i)); if (spot >= 0) t.towers.push({ spot, kind: 'frost', level: 19, path: 'b', fork: null, cd: 0, spent: 0, pulses: 0 }); delete CG.game.shared.seen['fork-frost']; for (let i = 0; i < 60 && CG.coach.current !== 'fork-frost'; i++) await new Promise(r => setTimeout(r, 100)); }],
  // the Mortar's fork tip card (2026.12.02-7), with a level-19 Mortar in the town's first pit for the shot; the contract
  // scene after it puts the towers back
  ['fork-mortar-tip', async () => { CG.coach.dismiss(); const t = CG.game.town, pit = (t.def.board.pits || [])[0]; if (window.__frostKeep) { const k = window.__frostKeep; CG.game.towns[k.id].towers = JSON.parse(k.towers); window.__frostKeep = null; } window.__mortarKeep = { id: t.id, towers: JSON.stringify(t.towers) }; if (pit != null) { t.towers = t.towers.filter(x => x.spot !== pit); t.towers.push({ spot: pit, kind: 'mortar', level: 19, path: 'b', fork: null, cd: 0, spent: 0, pulses: 0 }); } delete CG.game.shared.seen['fork-mortar']; for (let i = 0; i < 60 && CG.coach.current !== 'fork-mortar'; i++) await new Promise(r => setTimeout(r, 100)); }],
  // the Capital's rush and big contract tip cards (clarity fix 3b part 3a; the Ridge run has the coach off): the Capital
  // is opened for the frame and every other card marked seen, then both are put back
  ['contract-rush-card', async () => { CG.coach.dismiss(); for (const key of ['__frostKeep', '__mortarKeep']) if (window[key]) { const k = window[key]; CG.game.towns[k.id].towers = JSON.parse(k.towers); window[key] = null; } const c = CG.game.shared.capital; window.__cap = window.__cap || { open: c.open, opened: c.opened }; c.open = true; c.opened = { ...(c.opened || {}), rush: true }; const { EXPLAINERS } = await import('./src/data/explainers.js'), seen = CG.game.shared.seen; window.__seen = window.__seen || { ...seen }; for (const e of EXPLAINERS) if (e.id !== 'contract-rush') seen[e.id] = true; delete seen['contract-rush']; for (let i = 0; i < 80 && CG.coach.current !== 'contract-rush'; i++) await new Promise(r => setTimeout(r, 100)); }],
  ['contract-big-card', async () => { CG.coach.dismiss(); const c = CG.game.shared.capital; window.__cap = window.__cap || { open: c.open, opened: c.opened }; c.open = true; c.opened = { ...(c.opened || {}), big: true }; const { EXPLAINERS } = await import('./src/data/explainers.js'), seen = CG.game.shared.seen; window.__seen = window.__seen || { ...seen }; for (const e of EXPLAINERS) if (e.id !== 'contract-big') seen[e.id] = true; delete seen['contract-big']; for (let i = 0; i < 80 && CG.coach.current !== 'contract-big'; i++) await new Promise(r => setTimeout(r, 100)); }],
  ['contract-cards-done', () => { CG.coach.dismiss(); const c = CG.game.shared.capital; if (window.__cap) { c.open = window.__cap.open; c.opened = window.__cap.opened || {}; window.__cap = null; } }],
];
// Iron Ridge: a Gulch at wave 20 with the coins, the locked Iron Ridge button, its sheet, Start, then the Ridge itself
const RIDGE = [
  ['found-chip', async () => {
    const n = document.getElementById('newsOk'); if (n) n.click();
    localStorage.clear(); document.getElementById('play').click();
    for (let i = 0; i < 100 && !(window.CG && CG.town && CG.play); i++) await new Promise(r => setTimeout(r, 100));
    const t = CG.game.town; t.bestWave = 20; t.wave = 21; t.coins = 2e5;
    // what a player at wave 21 has built (review of 2026.11.20-11: a Gulch at wave 21 with only a Lumber Camp looked like a broken save)
    Object.assign(t.buildings, { camp: 9, mine: 7, pit: 6, saw: 5, smelter: 4, kiln: 3 });
    const D = await import('./src/core/defense.js');
    for (const [i, k, L] of [[2, 'crossbow', 4], [3, 'cannon', 3], [5, 'crossbow', 3], [8, 'frost', 2], [9, 'still', 2], [11, 'cannon', 2]]) {
      if (D.towerAt(t, i)) continue; if (!D.fitsSpot(t, i, k)) continue; t.towers.push({ spot: i, kind: k, level: L, spent: 300 * L, path: null, cd: 0, pulses: 0 });
    }
    (await import('./src/core/outpost.js')).grantOutpost(CG.game, 'drycreek'); // every player in the Gulch has won Dry Creek
  }],
  // the goal strip once wave 20 is beaten and the coins are short: hold the waves and save
  ['ridge-save', async () => {
    const t = CG.game.town, d = CG.game.shared.goals.done;
    for (const id of ['g-tower', 'g-camp3', 'g-mine', 'g-cannon', 'g-camp5', 'g-saw', 'g-research', 'g-pit', 'g-frost', 'g-mine5', 'g-smelter', 'g-path', 'g-wave10', 'g-mortar']) d[id] = true;
    t.coins = 4000;
    // the yard a Gulch at wave 21 has, past what it keeps for towers, so the market sells while its waves are held as in
    // play (fix 3a item 4, rule 28: the bare yard sold nothing, and ridge-held read +0/s beside the save)
    Object.assign(t.goods, { timber: 4000, ore: 3000, clay: 2500, planks: 900, copper: 900, bricks: 900 });
  }],
  // the saving goal once the waves are held: coins as have / need and about how soon it is ready (clarity fix 2)
  ['ridge-held', () => { document.getElementById('holdWaves').click(); }],
  ['ridge-ready', () => { CG.game.town.coins = 2e5; }],
  // the card that points at Map once Iron Ridge is in sight
  // this run has the coach off, so it wakes for this one card (it never showed in the shots before 2026.11.24-10)
  ['found-card', async () => { const sn = CG.game.shared.seen; window.__foundSeen = { ...sn }; CG.coach.skipAll(); delete sn.found; CG.coach.wake(); for (let i = 0; i < 60 && CG.coach.current !== 'found'; i++) await new Promise(r => setTimeout(r, 100)); }],
  ['found', async () => { CG.coach.dismiss(); CG.coach.wake(false); if (window.__foundSeen) { const sn = CG.game.shared.seen; for (const k of Object.keys(sn)) delete sn[k]; Object.assign(sn, window.__foundSeen, { found: true }); window.__foundSeen = null; } document.getElementById('mapBtn').click(); for (let i = 0; i < 80 && !(CG.mapui && CG.map && CG.map.frames > 10); i++) await new Promise(r => setTimeout(r, 100)); CG.mapui.openSite('ridge'); await new Promise(r => setTimeout(r, 1200)); }],
  ['ridge', async () => { document.getElementById('mapFound').click(); for (let i = 0; i < 60 && !(CG.town && CG.game.active === 'ridge'); i++) await new Promise(r => setTimeout(r, 100)); }],
  ['ridge-entry', () => { const t = CG.game.town, r = CG.town.rig, B = t.def.board, v = { x: B.entrance.mouth[0] - 1, z: 1.6, yaw: 0, pitch: .5, dist: 10 }; Object.assign(r.t, v); Object.assign(r.c, v); Object.assign(t.waves, { phase: 'break', timer: 4.5, hold: false, queue: [], foes: [] }); }],
  ['ridge-built', () => {
    CG.town.rig.reset(); const t = CG.game.town; t.coins = 1e8;
    const G = CG.game.towns.gulch; G.buildings.pit = Math.max(5, G.level('pit')); G.buildings.kiln = Math.max(3, G.level('kiln')); // as for any player who reached the Ridge (review of 2026.11.19-12: "Build a Kiln" beside a Gulch that had one)
    for (const [id, n] of Object.entries({ rquarry: 12, ironmine: 10, colliery: 10, furnace: 10, steelmill: 8, rolling: 6, boilershop: 5, loco: 2 })) { CG.play.open(id); for (let i = 0; i < n; i++) document.getElementById('buy').click(); }
    CG.play.close();
  }],
  ['ridge-route', () => { CG.play.open('boilershop'); }],
  ['ridge-fight', () => {
    const t = CG.game.town; CG.play.close(); t.flags['open:mortar'] = true; Object.assign(t.goods, { stone: 900, iron: 900, coal: 900, pigiron: 900 }); t.sell = { stone: false, iron: false, coal: false, pigiron: false };
    for (const [s, k] of [[0, 'crossbow'], [1, 'cannon'], [2, 'frost'], [3, 'still'], [4, 'crossbow'], [5, 'cannon'], [t.def.board.far, 'mortar']]) { CG.play.openSpot(s); const b = document.querySelector('#card .build[data-kind="' + k + '"]'); if (b) b.click(); }
    CG.play.close(); document.getElementById('callWave').click();
  }],
  // the armored train, close up as it comes out of the tunnel
  ['train', async () => {
    const t = CG.game.town, r = CG.town.rig, m = t.def.board.entrance.mouth, v = { x: m[0] - .4, z: m[1] + 2.2, yaw: .5, pitch: .6, dist: 10 }, w = ms => new Promise(k => setTimeout(k, ms));
    Object.assign(t.waves, { phase: 'break', timer: 0, hold: false, queue: [], foes: [] }); t.wave = 10; t.bestWave = Math.max(t.bestWave || 0, 9); Object.assign(r.t, v); Object.assign(r.c, v);
    for (let i = 0; i < 50 && t.waves.phase !== 'wave'; i++) await w(50);
    t.waves.queue = ['train'];
    let f = null;
    for (let i = 0; i < 300; i++) { f = t.waves.foes.find(x => x.kind === 'train'); if (f) { f.hp = f.max = 1e6; if (f.s >= 5.4) break; } await w(50); }
  }],
  ['ridge-goods', () => { CG.town.rig.reset(); const t = CG.game.town; t.shipped = { bricks: 12 }; t.goods.bricks = 6; CG.play.openGoods(); }],
  // a stalled workshop says why (clarity fix 6): a Boiler Shop at 12 behind a Steel Mill at 3, its row on the Goods
  // sheet and its card; the levels go back in the next frame
  ['ridge-stall', () => { CG.play.close(); CG.play.sheets.close(); const t = CG.game.town; window.__st = { s: t.buildings.steelmill, b: t.buildings.boilershop }; t.buildings.steelmill = 3; t.buildings.boilershop = 12; t.goods.steel = 0; (t.stall ||= {}).boilershop = 60; CG.play.openGoods('boilers'); }],
  ['ridge-stall-card', () => { CG.play.sheets.close(); CG.play.open('boilershop'); }],
  ['ridge-income', () => { CG.play.close(); const t = CG.game.town; if (window.__st) { t.buildings.steelmill = window.__st.s; t.buildings.boilershop = window.__st.b; window.__st = null; } CG.play.sheets.close(); CG.play.openIncome(); }], // one purse: a line for each other town and outpost (waits 6 s)
  // the Capital's save on the strip once the Ridge has beaten wave 30, ahead of the Ridge's own goals (clarity fix 3),
  // with the toast that says the Ridge beat wave 30 (part 2b; the research frame before it marks that news told)
  // the Ridge's late research, shown as it climbs toward the Capital (clarity fix 3b part 1); its best wave goes back after
  // the Ridge's strip lines new in 2026.11.23-6 (review of that release: no shot showed them): the Steel Mill, then a tower
  // goal as the best wave climbs; the goals done so far and the best wave go back after
  ['ridge-steel', async () => { CG.play.close(); CG.play.sheets.close(); const g = CG.game, t = g.town, sh = g.shared.goals, { GOALS } = await import('./src/data/goals.js'); window.__gd = { ...sh.done }; window.__gb = t.bestWave; window.__gs = t.buildings.steelmill || 0; for (const x of GOALS) if (x.town === 'ridge' && x.id !== 'r-steel') sh.done[x.id] = true; delete sh.done['r-steel']; t.buildings.steelmill = 0; await new Promise(r => setTimeout(r, 1800)); }], // past the Done strip of the goal it replaced
  ['ridge-towers', async () => { const g = CG.game, t = g.town, sh = g.shared.goals; sh.done['r-steel'] = true; t.buildings.steelmill = Math.max(1, window.__gs); delete sh.done['r-five8']; t.bestWave = Math.max(t.bestWave, 23); await new Promise(r => setTimeout(r, 1800)); }],
  ['ridge-research', () => { CG.play.sheets.close(); CG.game.shared.capital.told = true; const t = CG.game.town; if (window.__gd) { CG.game.shared.goals.done = window.__gd; t.bestWave = window.__gb; t.buildings.steelmill = window.__gs; window.__gd = null; } window.__lr = t.bestWave; t.bestWave = Math.max(t.bestWave, 37); t.flags['open:research'] = true; t.coins = Math.max(t.coins, 20000); t.lab = null; setTimeout(() => { CG.play.openResearch(); setTimeout(() => { const b = document.querySelector('[data-research="sights"]'); if (b) b.scrollIntoView({ block: 'start' }); }, 200); }, 400); }],
  ['capital-save', async () => { CG.play.sheets.close(); (await import('./src/ui/play.js')).dropToasts('here'); CG.game.shared.capital.told = false; const R = CG.game.towns.ridge; if (window.__lr != null) { R.bestWave = window.__lr; window.__lr = null; } window.__rb = R.bestWave; R.bestWave = Math.max(R.bestWave, 30); CG.game.town.coins = 21500; await new Promise(r => setTimeout(r, 600)); }],
  ['pinehollow', async () => { CG.play.sheets.close(); const R = CG.game.towns.ridge; if (window.__rb != null) R.bestWave = window.__rb; CG.go('pinehollow'); for (let i = 0; i < 60 && !(CG.town && CG.game.active === 'pinehollow'); i++) await new Promise(r => setTimeout(r, 100)); }],
  // Research from an outpost (owner, 2026-11-20): the button is there and the sheet shows what the Gulch is researching
  ['outpost-research', async () => { const G = CG.game.towns.gulch; G.flags['open:research'] = true; G.lab = { id: 'saws', left: 42, total: 80 }; await new Promise(r => setTimeout(r, 400)); CG.play.openResearch(); }],
  ['pinehollow-entry', () => { CG.play.sheets.close(); CG.game.towns.gulch.lab = null; const t = CG.game.town, r = CG.town.rig, B = t.def.board, v = { x: B.entrance.mouth[0], z: 2.6, yaw: 0, pitch: .5, dist: 10 }; Object.assign(r.t, v); Object.assign(r.c, v); Object.assign(t.waves, { phase: 'break', timer: 4.5, hold: false, queue: [], foes: [] }); }],
  ['pinehollow-fight', () => { CG.town.rig.reset(); const t = CG.game.town; t.coins = 5000; t.goods.timber = 500; t.buildings.logcamp = 6; t.buildings.claybank = 3; for (const [s, k] of [[0, 'crossbow'], [1, 'cannon'], [2, 'crossbow']]) { CG.play.openSpot(s); const b = document.querySelector('#card .build[data-kind="' + k + '"]'); if (b) b.click(); } CG.play.close(); document.getElementById('callWave').click(); }],
  // the Gulch, out of play, loses to the war wagon: its waves hold themselves and a toast says so
  // the vault rebuilt too, as play's fall() does (rule 28; fix 3h: a hurt vault beside "rebuilt" at land and desk)
  ['lost-toast', () => { const G = CG.game.towns.gulch; G.wave = 18; G.vault.hp = G.vault.max; Object.assign(G.waves, { hold: true, autoHold: true, phase: 'break', timer: 0, queue: [], foes: [] }); G.lost = { why: 'boss', wave: 20, back: 18, coins: 900, at: G.t }; CG.game.bus.emit('breach', { town: 'gulch', wave: 20, lost: 900, why: 'boss', back: 18, held: true }); }],
  // the empire map: every town as a small model with its badge, wagons on the roads, a town's card and the Capital's site
  // each size plays its own game, so the map shots set the state a reader compares across sizes first: every town's
  // vault and the Ridge's wave (clarity fix 8h: one town showed 11 hits left in landscape and 19 on a phone)
  // every vault a little hurt, but a town held after a loss keeps the vault play's fall() rebuilt, since it fights
  // nothing while held (rule 28; fix 3h: its card said rebuilt beside 16 of 20)
  ['map', async () => { const R = CG.game.towns.ridge; for (const T of Object.values(CG.game.towns)) if (!(T.lost && T.waves.autoHold)) T.vault.hp = Math.max(1, Math.round(T.vault.max * .8)); Object.assign(R.waves, { phase: 'break', queue: [], foes: [] }); R.wave = 14; R.bestWave = 13; (await import('./src/core/outpost.js')).grantOutpost(CG.game, 'drycreek'); CG.game.towns.gulch.drawn = { ore: 20 }; CG.game.towns.ridge.drawn = { timber: 8 }; CG.openMap(); for (let i = 0; i < 40 && !(CG.map && CG.map.frames > 5); i++) await new Promise(r => setTimeout(r, 100)); for (const k of ['drycreek>gulch', 'gulch>ridge', 'pinehollow>ridge']) CG.meter.flow[k] = 4; }],
  // every wave state on the map labels (owner, 2026-11-20): Iron Ridge fighting, the Gulch on hold, Dry Creek won with
  // its raids, Pine Hollow counting down; then the same map a few seconds later, where no label may change its size
  ['map-states', async () => { const D = await import('./src/core/defense.js'), g = CG.game, R = g.towns.ridge, G = g.towns.gulch; if (R.waves.phase === 'break') { R.waves.hold = false; D.startWave(g, R); } Object.assign(G.waves, { phase: 'break', queue: [], foes: [], timer: 20 }); D.setHold(g, G, true); const P = g.towns.pinehollow; if (P && P.waves.phase === 'break') Object.assign(P.waves, { timer: 40, hold: false }); window.__mb = [...document.querySelectorAll('#mapBadges .mapbadge')].filter(b => !b.hidden).map(b => [b.dataset.site, b.offsetWidth, b.offsetHeight]); }],
  ['map-states2', () => { const now = [...document.querySelectorAll('#mapBadges .mapbadge')].filter(b => !b.hidden).map(b => [b.dataset.site, b.offsetWidth, b.offsetHeight]); const was = Object.fromEntries((window.__mb || []).map(x => [x[0], x])); const bad = now.filter(x => was[x[0]] && (was[x[0]][1] !== x[1] || was[x[0]][2] !== x[2])); if (bad.length) setTimeout(() => { throw new Error('a map label changed size: ' + bad.map(x => x[0] + ' ' + was[x[0]][1] + 'x' + was[x[0]][2] + ' to ' + x[1] + 'x' + x[2]).join(', ')); }); }],
  ['map-card', () => { CG.mapui.openSite('ridge'); }],
  ['map-raids', () => { CG.mapui.openSite('drycreek'); }],
  ['map-capital', () => { CG.mapui.openSite('capital'); }],
  // fix 3h: a loss card names the wave lost beside the wave it went back to, the first loss's way back says build or
  // upgrade as Auto's does, and Hits left says Full or the most it can take (read from the drawn card, `lossCardMiss`)
  ['map-lost', async () => { CG.mapui.openSite('gulch'); await new Promise(r => setTimeout(r, 400)); const m = lossCardMiss(/even\swith\shits\sleft.+build\sor\supgrade\sa\stower/); if (m) window.__tipMiss = m; }],
  // the same Gulch at its wall: it lost twice with no new best wave, so its card asks for upgrades and the label has no red
  // (theme 3a: its label counts the upgrades its waves wait for, as the strip there does; the shot fails without it)
  ['map-wall', async () => { const G = CG.game.towns.gulch; G.lost = { ...(G.lost || { wave: 20, back: 18, coins: 900 }), why: 'vault', n: 2, best: G.bestWave || 0 }; Object.assign(G.waves, { hold: true, autoHold: true }); CG.mapui.openSite('gulch'); await new Promise(r => setTimeout(r, 400)); const w = document.querySelector('#mapBadges [data-site="gulch"] .sword'), m = w && w.parentElement && w.parentElement.querySelector('[data-mark]'); if (!w || w.textContent !== 'On hold' || !m || m.dataset.mark !== 'up') window.__tipMiss = 'the wall label (' + (w ? w.textContent : 'none') + ', mark ' + (m ? m.dataset.mark : 'none') + ')'; else { const c = lossCardMiss(/You\slost\s(twice|\d+\stimes)\sin\sa\srow/); if (c) window.__tipMiss = c; } }],
  // the Capital: ready to build, then its contracts with one running
  // the Ridge plays the wave after its best, as a beaten wave leaves it (8bj item 5: Done beside Wave 14 read as wrong),
  // and goes back to its own wave in the next scene, so the Ridge's later shots keep their state
  ['capital-ready', () => { const r = CG.game.towns.ridge; r.bestWave = 30; window.__rw = r.wave; r.wave = 31; CG.game.town.coins = 4e5; CG.mapui.openSite('capital'); }],
  ['capital', async () => { if (window.__rw) CG.game.towns.ridge.wave = window.__rw; document.getElementById('mapFound').click(); await new Promise(r => setTimeout(r, 300)); const c = CG.game.shared.capital; if (c.offers[0]) { document.querySelector('#mapCard [data-contract]').click(); const a = c.active; if (a) a.got = a.need * .4; } }],
  // rush and big contracts on the board, and a rush contract running with its clock (clarity fix 3b part 3a)
  ['capital-kinds', () => { const c = CG.game.shared.capital, seen = CG.game.shared.seen; c.opened = { rush: true, big: true }; seen['contract-rush'] = seen['contract-big'] = true; c.offers = [{ id: c.n++, good: 'rails', town: 'ridge', need: 120, got: 0, minutes: 2.5, coins: 5400, influence: 7, kind: 'rush', time: 270 }, { id: c.n++, good: 'tools', town: 'gulch', need: 900, got: 0, minutes: 16, coins: 30000, influence: 13, kind: 'big' }, ...c.offers.filter(o => !o.kind).slice(0, 1)]; const a = c.active; if (a) { a.kind = 'rush'; a.time = 480; a.left = 400; } CG.mapui.openSite('capital'); }],
  ['goal-building', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.mapui.openSite('ridge'); await wait(400); document.getElementById('mapPlay').click(); for (let i = 0; i < 60 && !(CG.town && CG.game.active === 'ridge' && CG.play); i++) await wait(100); const sh = CG.game.shared.goals, { GOALS } = await import('./src/data/goals.js'); window.__gd2 = { ...sh.done }; for (const x of GOALS) if (x.town === 'ridge') sh.done[x.id] = true; CG.game.shared.purse.coins = 21000; await wait(1800); }], // the Ridge's own goals done for this shot, so the empire's next step leads
  // the Capital's contract step on the strip: no contract running (review of 2026.11.23-7 asked for this frame)
  ['goal-contract', async () => { const c = CG.game.shared.capital; window.__ca = c.active; c.active = null; await new Promise(r => setTimeout(r, 1800)); }],
  // institutions: one founded with an upgrade bought, one ready to buy, the rest with their founding price
  ['capital-institutions', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.coach.dismiss(); if (window.__seen) { const sn = CG.game.shared.seen; for (const k of Object.keys(sn)) if (!(k in window.__seen)) delete sn[k]; Object.assign(sn, window.__seen); window.__seen = null; } if (window.__ca) { CG.game.shared.capital.active = window.__ca; window.__ca = null; } CG.game.shared.purse.coins = Math.max(CG.game.shared.purse.coins, 2e5); if (window.__gd2) { CG.game.shared.goals.done = window.__gd2; window.__gd2 = null; } const oldMap = CG.map, oldUi = CG.mapui; document.getElementById('mapBtn').click(); for (let i = 0; i < 80 && !(CG.map && CG.map !== oldMap && CG.mapui !== oldUi && CG.map.frames > 5); i++) await wait(100); await wait(300); CG.mapui.openSite('capital'); for (let i = 0; i < 30 && !document.getElementById('capTabInst'); i++) await wait(100); document.getElementById('capTabInst').click(); await new Promise(r => setTimeout(r, 200)); const c = CG.game.shared.capital; CG.game.shared.purse.coins = Math.max(CG.game.shared.purse.coins, 2e5); c.influence = 20; for (let i = 0; i < 30 && !document.querySelector('#mapCard [data-found="market"]'); i++) await wait(100); document.querySelector('#mapCard [data-found="market"]').click(); for (let i = 0; i < 30 && !document.querySelector('#mapCard [data-node="market"]'); i++) await wait(100); document.querySelector('#mapCard [data-node="market"]').click(); await new Promise(r => setTimeout(r, 200)); CG.game.shared.purse.coins = 6e4; }],
  // the Capital's city up close: four institutions standing, then the University rising out of its lot
  ['capital-city', async () => { CG.mapui.close(); (await import('./src/ui/play.js')).dropToasts('capital'); const T = await import('./src/core/tree.js'); CG.game.shared.purse.coins = 1e7; for (const id of ['bank', 'war', 'transport']) T.foundInstitution(CG.game, id); const r = CG.map.rig, v = { x: 0, z: -.3, yaw: 0, pitch: .78, dist: innerWidth < innerHeight ? 15 : 7 }; await new Promise(res => setTimeout(res, 500)); Object.assign(r.t, v); Object.assign(r.c, v); r.flick = null; await new Promise(res => setTimeout(res, 1600)); for (let i = 0; i < 20 && document.querySelector('.toast.out'); i++) await new Promise(res => setTimeout(res, 50)); }], // never mid-fade (review of 2026.11.20-4)
  ['capital-rise', async () => { const T = await import('./src/core/tree.js'); setTimeout(() => T.foundInstitution(CG.game, 'university'), 1200 - 450); }],
  ['map-fly', () => { CG.mapui.close(); const r = CG.map.rig; Object.assign(r.c, r.home); Object.assign(r.t, r.home); r.flick = null; CG.flyTo('gulch'); }], // from the whole map, as a player flies (the capital close-up dove over bare ground)
  // Automation in the Gulch (the War Office and the University stand): Auto-towers on, Auto-research off
  ['auto', async () => { for (let i = 0; i < 60 && !(CG.town && CG.game.active === 'gulch' && CG.play); i++) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 1500)); const A = await import('./src/core/automation.js'); const G = CG.game.town; if (!G.towers.length) G.towers.push({ spot: 0, kind: 'crossbow', level: 3, path: null, cd: 0, spent: 0, pulses: 0 }); A.setAuto(CG.game, G, 'towers', true); CG.play.openAuto(); }],
  // Keep trying the boss on, right after the war wagon got through: the sheet says what it waits for, then the map badge
  // the Try again tip card that opens by itself after a lost boss wave with Auto open (rule 49, Evaluation 3 fix 3i:
  // its words named the switch "Try the boss again" while the switch said another name, and no shot held the card)
  ['retry-tip', async () => {
    const A = await import('./src/core/automation.js'), g = CG.game, G = g.town, wait = ms => new Promise(r => setTimeout(r, ms));
    A.setAuto(g, G, 'retry', false); G.wave = 18;
    Object.assign(G.waves, { hold: true, autoHold: true, phase: 'break', timer: 0, queue: [], foes: [] });
    G.lost = { why: 'boss', wave: 20, back: 18, coins: 900, at: G.t };
    CG.play.sheets.close(); CG.coach.skipAll(); delete g.shared.seen.retry; g.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'retry'; i++) await wait(100);
    if (CG.coach.current !== 'retry') window.__tipMiss = 'the Try again card';
    // a first loss here (lost.n is 1) after the wall scenes: the strip counts 1 tower upgrade, as the card says (the read of
    // fix 3i: the strip kept the wall's 0 / 8 beside "After 1 tower upgrade", since both steps share the id resume)
    else { await wait(400); const s = (document.querySelector('.gtext') || {}).textContent || ''; if (!/\/\s1\stower\supgrade(?!s)/.test(s)) window.__tipMiss = 'the first loss count on the strip (' + s + ')'; }
  }],
  ['auto-retry', async () => { CG.coach.dismiss(); const A = await import('./src/core/automation.js'), G = CG.game.town; A.setAuto(CG.game, G, 'retry', true); if (!G.towers.length) G.towers.push({ spot: 0, kind: 'crossbow', level: 1, path: null, cd: 0, spent: 0, pulses: 0 }); for (const k of Object.keys(G.goods)) { G.goods[k] = Math.max(G.goods[k], 5000); G.sell[k] = false; } A.autoOf(CG.game, G).wait = 30; G.wave = 18; Object.assign(G.waves, { hold: true, autoHold: true, phase: 'break', timer: 0, queue: [], foes: [] }); G.lost = { why: 'boss', wave: 20, back: 18, coins: 900, at: G.t }; CG.play.sheets.close(); CG.play.openAuto(); await new Promise(r => setTimeout(r, 300)); const txt = (document.querySelector('.sheet') || {}).textContent || ''; if (!/Try lost waves again/.test(txt) || !/After the war wagon gets through or the vault falls/.test(txt)) window.__tipMiss = 'the switch named for the town boss (' + txt.slice(0, 200) + ')'; }],
  ['map-retry', async () => { CG.play.sheets.close(); CG.openMap(); for (let i = 0; i < 40 && !(CG.map && CG.map.frames > 5); i++) await new Promise(r => setTimeout(r, 100)); CG.mapui.openSite('gulch'); await new Promise(r => setTimeout(r, 400)); const m = lossCardMiss(/\d+\s\/\s1\stower\supgrade/, false); if (m) window.__tipMiss = m; }],
  // Evaluation 3 fix 3f: the same try at the Gulch's wall (its second loss in a row with no new best wave) waits for the
  // 8 tower upgrades the strip asks of a player there. Play sets the try's count from town.wall at the loss, so the
  // scene sets both, and the try's levels from now (the last scene of its run, so nothing after it reads them).
  ['map-retry-wall', async () => { const A = await import('./src/core/automation.js'), G = CG.game.towns.gulch, a = A.autoOf(CG.game, G); G.wall = { best: G.bestWave || 0, n: 2 }; if (a.boss) Object.assign(a.boss, { tries: 2, need: 8, power: A.towerPower(G) }); CG.mapui.openSite('gulch'); await new Promise(r => setTimeout(r, 400)); const b = document.querySelector('#mapRetry'); if (!b || !/\/\s8\stower\supgrades/.test(b.textContent)) window.__tipMiss = 'the wall count on the map card (' + (b ? b.textContent : 'no retry box') + ')'; }],
];
// Silver Falls: in sight on the map with its deeds rule, then founded: both entrances, the river with boats and the
// bridges, the power card, the ironclad steamer, and Sandy Bend
const FALLS = [
  ['falls-sight', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    const n = document.getElementById('newsOk'); if (n) n.click();
    localStorage.clear(); document.getElementById('play').click();
    for (let i = 0; i < 150 && !(window.CG && CG.game && CG.town && CG.play); i++) await wait(100);
    const g = CG.game; (await import('./src/core/outpost.js')).grantOutpost(g, 'drycreek'); g.addTown('ridge'); g.addTown('pinehollow'); g.towns.ridge.bestWave = 57; g.shared.charter.deeds = 3; g.shared.purse.coins = 2e6; // Pine Hollow too, as founding the Ridge leaves it
    CG.openMap(); for (let i = 0; i < 60 && !(CG.mapui && CG.map && CG.map.frames > 10); i++) await wait(100);
    CG.mapui.openSite('falls'); await wait(1000);
  }],
  ['falls', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.game.shared.charter.deeds = 5; CG.mapui.openSite('falls'); await wait(400); for (let i = 0; i < 60 && !document.getElementById('mapFound'); i++) await wait(100); /* under load the card took longer than 400 ms (2026.12.03-2, a race run beside the bots) */ document.getElementById('mapFound').click(); for (let i = 0; i < 60 && !(CG.town && CG.game.active === 'falls'); i++) await wait(100); }],
  ['falls-entry', () => { const t = CG.game.town, r = CG.town.rig, v = { x: 7.2, z: 1.4, yaw: 0, pitch: .5, dist: 10.5 }; Object.assign(r.t, v); Object.assign(r.c, v); Object.assign(t.waves, { phase: 'break', timer: 4.5, hold: false, queue: [], foes: [] }); }],
  ['falls-built', () => {
    CG.town.rig.reset(); const t = CG.game.town; t.coins = 1e9;
    for (const [id, n] of Object.entries({ sandpit: 12, quartzmine: 10, waterwheel: 6, glassworks: 8, wiremill: 6, bulbworks: 5, dynamo: 3, telegraph: 2 })) { CG.play.open(id); for (let i = 0; i < n; i++) document.getElementById('buy').click(); }
    CG.play.close();
  }],
  ['falls-power', () => { CG.play.open('glassworks'); }],
  ['falls-wheel', () => { CG.play.close(); CG.play.open('waterwheel'); }],
  ['falls-fight', () => {
    const t = CG.game.town; CG.play.close(); t.flags['open:mortar'] = true; Object.assign(t.goods, { sand: 900, quartz: 900, glass: 900 }); t.sell = { sand: false, quartz: false, glass: false };
    for (const [s, k] of [[0, 'crossbow'], [1, 'cannon'], [2, 'frost'], [3, 'still'], [4, 'crossbow'], [5, 'cannon'], [t.def.board.far, 'mortar']]) { CG.play.openSpot(s); const b = document.querySelector('#card .build[data-kind="' + k + '"]'); if (b) b.click(); }
    CG.play.close(); t.wave = Math.max(t.wave, 5); t.bestWave = Math.max(t.bestWave || 0, t.wave - 1); document.getElementById('callWave').click();
  }],
  // the ironclad steamer, close up as it comes round the bend under the broken bridge
  ['steamer', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    const t = CG.game.town, r = CG.town.rig, m = t.def.board.river.entrance.mouth, v = { x: m[0] + .3, z: m[1] + 2.4, yaw: -.4, pitch: .6, dist: 10 };
    Object.assign(t.waves, { phase: 'break', timer: 0, hold: false, queue: [], foes: [] }); t.wave = 10; t.bestWave = Math.max(t.bestWave || 0, 9); Object.assign(r.t, v); Object.assign(r.c, v);
    for (let i = 0; i < 50 && t.waves.phase !== 'wave'; i++) await wait(50);
    t.waves.queue = ['steamer'];
    for (let i = 0; i < 300; i++) { const f = t.waves.foes.find(x => x.kind === 'steamer'); if (f) { f.hp = f.max = 1e6; if (f.s >= 4.6) break; } await wait(50); }
  }],
  ['sandybend', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.town.rig.reset(); CG.go('sandybend'); for (let i = 0; i < 60 && !(CG.town && CG.game.active === 'sandybend'); i++) await wait(100); }],
  ['sandybend-entry', () => { const t = CG.game.town, r = CG.town.rig, B = t.def.board, v = { x: B.entrance.mouth[0], z: 2.6, yaw: 0, pitch: .5, dist: 10 }; Object.assign(r.t, v); Object.assign(r.c, v); Object.assign(t.waves, { phase: 'break', timer: 4.5, hold: false, queue: [], foes: [] }); }],
  ['falls-map', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.openMap(); for (let i = 0; i < 40 && !(CG.map && CG.map.frames > 5); i++) await wait(100); CG.mapui.openSite('falls'); }],
];
// Thunder Mesa (M6b, part 1a): in sight on the map with its Rail Office rule, then founded: its rock cut, every
// building at a few levels, the Motor Works card with its import, a fight on the road, and the map with it open
const MESA = [
  // a real late empire: the active bot's game an hour into Silver Falls (tools/fixtures/falls-hour.json, written by
  // tools/mesa-probe.js on seed 1), loaded by the runner, so the strip, the map and the back button are the player's own
  // (clarity fix 8p: a hand-made save showed the Gulch's goals and "Silver Falls · Wave 1" in the Mesa's shots). Only
  // the founding rule's last steps are added: the Falls' charter deeds, its wave 46 and the Rail Office
  ['mesa-sight', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    const n = document.getElementById('newsOk'); if (n) n.click();
    for (let i = 0; i < 150 && !(window.CG && CG.game && CG.town && CG.play); i++) await wait(100);
    const g = CG.game; g.towns.falls.bestWave = 46; g.towns.falls.wave = 46; g.shared.charter.deeds = 12;
    g.shared.tree.founded.push('transport'); g.shared.tree.nodes.transport = 1; g.shared.purse.coins = 2e9;
    // the bot's Gulch lost a wave while it played the Falls and holds, so the strip's first step is "Tap Map, Copper
    // Gulch, then tap Resume waves" (the held-away rule); the player taps it, so the Rail Office and the Mesa's steps show
    const { setHold } = await import('./src/core/defense.js'); for (const t of Object.values(g.towns)) if (t.waves && t.waves.hold) setHold(g, t, false);
    CG.openMap(); for (let i = 0; i < 60 && !(CG.mapui && CG.map && CG.map.frames > 10); i++) await wait(100);
    CG.mapui.openSite('mesa'); await wait(1000);
  }],
  // the Falls' strip once only the Rail Office's upgrades are missing (part 1b): the step names them, with its count
  ['mesa-step', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    // the player's own way back: the Falls' card on the map, then Play
    CG.mapui.openSite('falls'); await wait(400); document.getElementById('mapPlay').click(); for (let i = 0; i < 60 && !(CG.town && CG.game.active === 'falls'); i++) await wait(100); await wait(800);
  }],
  ['mesa', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.game.shared.tree.nodes.transport = 3; CG.openMap(); for (let i = 0; i < 40 && !(CG.map && CG.map.frames > 5); i++) await wait(100); CG.mapui.openSite('mesa'); await wait(400); document.getElementById('mapFound').click(); for (let i = 0; i < 60 && !(CG.town && CG.game.active === 'mesa'); i++) await wait(100); }],
  ['mesa-entry', () => { const t = CG.game.town, r = CG.town.rig, m = t.def.board.entrance.mouth, v = { x: m[0] + 2, z: 1.4, yaw: 0, pitch: .5, dist: 10.5 }; Object.assign(r.t, v); Object.assign(r.c, v); Object.assign(t.waves, { phase: 'break', timer: 4.5, hold: false, queue: [], foes: [] }); }],
  ['mesa-built', () => {
    CG.town.rig.reset(); const t = CG.game.town; t.coins = 1e10;
    for (const [id, n] of Object.entries({ derrick: 12, bauxitepit: 10, rubberfarm: 6, refinery: 8, aluminum: 6, tireworks: 6, motorworks: 5, autoplant: 3, airshipworks: 2 })) { CG.play.open(id); for (let i = 0; i < n; i++) document.getElementById('buy').click(); }
    CG.play.close();
  }],
  ['mesa-motors', () => { CG.play.open('motorworks'); }],
  // the Airfield (the airfield part 1): its card the first time (the Motor Works stands), its sheet before it is built
  // with the price over what you have, then built with the places its planes can fly over (the planes then fly over
  // the Mesa's fight and show on its map)
  ['airfield-intro', async () => {
    CG.play.close(); const { EXPLAINERS } = await import(new URL('src/data/explainers.js', location.href).href), seen = CG.game.shared.seen;
    for (const e of EXPLAINERS) seen[e.id] = e.id !== 'airfield'; delete seen.airfield; CG.game.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'airfield'; i++) await new Promise(r => setTimeout(r, 100));
  }],
  ['airfield-sheet', () => { CG.coach.dismiss(); CG.coach.wake(false); const t = CG.game.town; t.sell = { ...(t.sell || {}), motors: false, fuel: false, aluminum: false }; t.goods.motors = 1; t.goods.fuel = Math.max(t.goods.fuel || 0, 600); t.goods.aluminum = Math.max(t.goods.aluminum || 0, 600); CG.play.openAirfield(); }],
  ['airfield-built', async () => { CG.game.town.goods.motors = 3; await new Promise(r => setTimeout(r, 400)); const b = document.getElementById('buildAir'); if (b) b.click(); }],
  // the second plane on freight (the airfield, part 2): a tap on its Freight button, then one real trip for the Motor
  // Works with no aluminum, so the card shows the load it bought
  ['airfield-freight', async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), { flyFreight } = await import(new URL('src/core/air.js', location.href).href), t = CG.game.town;
    const b = document.querySelector('#sheet .airjobs .btn[data-plane="1"][data-job="freight"]'); if (b) { b.scrollIntoView({ block: 'center' }); b.click(); }
    t.goods.aluminum = 0; t.stall = { ...(t.stall || {}), motorworks: 30 }; flyFreight(CG.game); await wait(400);
  }],
  // the freight card (the airfield, part 2), the first time the Airfield stands, with its spotlight on the Airfield
  ['freight-intro', async () => {
    CG.play.sheets.close(); CG.coach.dismiss(); const seen = CG.game.shared.seen; delete seen.freight; CG.game.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'freight'; i++) await new Promise(r => setTimeout(r, 100));
  }],
  // the upgrades card (the airfield, part 3), once the purse can start one, then the sheet with More planes under way:
  // its goods sent over what it needs, the other upgrades waiting, and Auto patrol
  ['airup-intro', async () => {
    CG.coach.dismiss(); const seen = CG.game.shared.seen; delete seen.airup; CG.game.shared.purse.coins = Math.max(CG.game.shared.purse.coins, 4e5); CG.game.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'airup'; i++) await new Promise(r => setTimeout(r, 100));
  }],
  ['airfield-ups', async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.town;
    CG.coach.dismiss(); CG.coach.wake(false); CG.game.shared.purse.coins = Math.max(CG.game.shared.purse.coins, 4e5);
    t.sell = { ...(t.sell || {}), airships: false, motors: false }; t.goods.airships = 1; t.goods.motors = 2;
    CG.play.openAirfield(); await wait(300);
    const b = document.querySelector('#sheet .airup .btn[data-up="planes"]'); if (b) b.click(); await wait(400);
    // from the Auto patrol switch down, so the shot shows the switch and the upgrade under way (fresh-eyes read of 2026.11.30-1)
    const c = document.querySelector('#sheet .airauto'); if (c) c.scrollIntoView({ block: 'start' });
  }],
  ['mesa-fight', () => {
    CG.coach.dismiss(); CG.coach.wake(false); const t = CG.game.town; CG.play.close(); CG.play.sheets.close(); t.flags['open:mortar'] = true; t.flags['open:tesla'] = true; Object.assign(t.goods, { oil: 900, bauxite: 900, fuel: 900, aluminum: 900, rubber: 900 }); t.sell = { oil: false, bauxite: false, fuel: false, aluminum: false, rubber: false };
    // the Tesla Coils (part 2a) by the first passes, one of each path, so their sparks show in the fight
    for (const [s, k] of [[0, 'crossbow'], [1, 'tesla'], [2, 'frost'], [3, 'still'], [4, 'crossbow'], [5, 'cannon'], [6, 'tesla'], [t.def.board.far, 'mortar']]) { CG.play.openSpot(s); const b = document.querySelector('#card .build[data-kind="' + k + '"]'); if (b) b.click(); }
    CG.play.close(); t.wave = Math.max(t.wave, 5); t.bestWave = Math.max(t.bestWave || 0, t.wave - 1); document.getElementById('callWave').click();
  }],
  // the sky lane (part 2b): airships flying the lane over the fight, one coming out of the cloud bank, then the airship's
  // card the first time one is out, and its raider card
  ['mesa-sky', async () => {
    const t = CG.game.town, D = await import(new URL('src/core/defense.js', location.href).href), hp = D.wavesOf(t).hp(t.wave) * 1.6 * 40; // tough, so they are still up for the card shots
    CG.play.close(); CG.town.rig.reset(); t.wave = Math.max(t.wave, D.wavesOf(t).airFrom); t.bestWave = Math.max(t.bestWave || 0, t.wave); // airships come from this wave; a won wave raises the best, as in play (clarity fix 8w: the strip read Wave 10 / 10 under Wave 11)
    if (t.waves.phase !== 'wave') Object.assign(t.waves, { phase: 'wave', timer: 999, queue: [] });
    [2.6, 9, 17, 25].forEach((s, i) => t.waves.foes.push({ id: 9200 + i, kind: 'airship', lane: 1, hp: hp * (i === 1 ? .55 : 1), max: hp, s, slow: 0, slowT: 0, frozenT: 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 }));
  }],
  // this run has the cards off (?coach=off): every other card counts as seen and the cards wake for this one only
  ['mesa-airship-intro', async () => {
    const { EXPLAINERS } = await import(new URL('src/data/explainers.js', location.href).href), seen = CG.game.shared.seen;
    for (const e of EXPLAINERS) seen[e.id] = e.id !== 'airship'; delete seen.airship; CG.game.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'airship'; i++) await new Promise(r => setTimeout(r, 100));
  }],
  ['mesa-airship-card', () => { CG.coach.dismiss(); CG.coach.wake(false); const f = CG.game.town.waves.foes.find(x => x.kind === 'airship' && x.hp > 0); if (f) CG.play.openFoe(f.id); }],
  // the pirate airship (part 2c), the Mesa's boss from wave 20: its card the first time, the boss in flight over the
  // town with its bar, then at half health with its crew on the road and the airship low
  ['mesa-pirate-intro', async () => {
    CG.play.close(); const t = CG.game.town; t.wave = 19; t.bestWave = Math.max(t.bestWave || 0, 18);
    const { EXPLAINERS } = await import(new URL('src/data/explainers.js', location.href).href), seen = CG.game.shared.seen;
    for (const e of EXPLAINERS) seen[e.id] = e.id !== 'mesa-boss'; delete seen['mesa-boss']; CG.game.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'mesa-boss'; i++) await new Promise(r => setTimeout(r, 100));
  }],
  ['mesa-pirate', async () => {
    CG.coach.dismiss(); CG.coach.wake(false);
    const t = CG.game.town, D = await import(new URL('src/core/defense.js', location.href).href); CG.town.rig.reset(); t.wave = 20;
    // a town fights wave 20 only once it beat 19 (rule 28: Words theme 3 item 2, "lost wave 20" beside "Your best there
    // is wave 18" on the Laws card)
    t.bestWave = Math.max(t.bestWave || 0, 19);
    t.waves.foes = t.waves.foes.filter(f => f.kind !== 'airship'); Object.assign(t.waves, { phase: 'wave', timer: 999, queue: [] });
    const sky = D.lanesOf(t)[1], max = D.wavesOf(t).hp(20) * 400;
    const p = { id: 9300, kind: 'skypirate', lane: 1, hp: max * .8, max, s: sky.length * .45, slow: 0, slowT: 0, frozenT: 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 };
    t.waves.foes.push(p); window.__pirate = p; await new Promise(r => setTimeout(r, 900));
  }],
  ['mesa-pirate-low', async () => { const p = window.__pirate; if (p) p.hp = p.max * .44; await new Promise(r => setTimeout(r, 1800)); }],
  // the Tesla Coil's card at level 6 on Storm Coil, and the pick of its two paths on the other one
  // spent counts every level, so its sell price is real (clarity fix 8x: a level-6 Storm Coil sold for 54 like a level 4)
  ['mesa-tesla', async () => { const D = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town, x = t.towers.find(y => y.spot === 1 && y.kind === 'tesla'); if (x) { let spent = 0; for (let L = 0; L < 6; L++) spent += D.towerCost(t, 'tesla', L).coins; Object.assign(x, { level: 6, path: 'a', spent }); } CG.play.openSpot(1); }],
  ['mesa-tesla-path', async () => { const D = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town, x = t.towers.find(y => y.spot === 6 && y.kind === 'tesla'); if (x) { let spent = 0; for (let L = 0; L < 4; L++) spent += D.towerCost(t, 'tesla', L).coins; Object.assign(x, { level: 4, path: null, spent }); } t.coins = 1e10; CG.game.shared.purse.coins = 1e10; CG.play.openSpot(6); }],
  // the Tesla Coil's fork (part 5, 2026-12-03): a level-19 Lightning Rod's pick card, then each finish's card with the
  // airships of mesa-sky still up, then its tip card (with coach=off the card still shows once its seen mark goes)
  ['fork-tesla', async () => { const D = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town, x = t.towers.find(y => y.spot === 1 && y.kind === 'tesla'); if (x) { let spent = 0; for (let L = 0; L < 19; L++) spent += D.towerCost(t, 'tesla', L).coins; Object.assign(x, { level: 19, path: 'b', fork: null, spent }); } t.coins = 1e12; CG.game.shared.purse.coins = 1e12; CG.play.close(); CG.play.openSpot(1); }],
  // the level set by hand raises the rubber the towers keep, so the Tire Works is newly held and its smoothed rate falls
  // over about 5 seconds, and the short line, which counts on it, settles with it (Words theme 3); a wait here for it
  // moved the clock under the later map shots and read mesa-low-desk red twice, so the shot keeps the first read and the
  // settling is on the polish list in M7
  ['fork-sky', async () => { const D = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town, x = t.towers.find(y => y.spot === 1 && y.kind === 'tesla'); if (x) { let spent = 0; for (let L = 0; L < 20; L++) spent += D.towerCost(t, 'tesla', L).coins; Object.assign(x, { level: 20, fork: 'a', spent, cd: 0 }); } CG.play.close(); CG.play.openSpot(1); }],
  // a building the short line names is a button that opens its card (Words theme 2 part 2b1: "Upgrade the Rubber Farm"
  // named a building with nothing that led to it); the shot shows the card it opens, with the building selected. The
  // button must be in view, under nothing, at every size (part 2b2: in landscape it sat below the card's fold)
  ['fork-goto', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), b = document.querySelector('#card .goto'); if (!b) { window.__tipMiss = 'a building button on the fork card short line'; return; } const br = b.getBoundingClientRect(), hit = br.width ? document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2) : null; if (!hit || !b.contains(hit)) { window.__tipMiss = 'the building button on the short line is not in view (' + Math.round(br.top) + ' of ' + innerHeight + ')'; return; } const name = b.textContent; b.click(); await wait(500); const h = document.querySelector('#card .cardhead h2'); if (!h || !h.textContent.includes(name)) window.__tipMiss = 'the short line button opened ' + (h ? h.textContent : 'no card') + ', not ' + name; }],
  ['fork-ground', async () => { const t = CG.game.town, x = t.towers.find(y => y.spot === 1 && y.kind === 'tesla'); if (x) Object.assign(x, { fork: 'b' }); CG.play.close(); CG.play.openSpot(1); }],
  ['fork-tesla-tip', async () => { CG.play.close(); CG.coach.dismiss(); const t = CG.game.town, x = t.towers.find(y => y.spot === 6 && y.kind === 'tesla'); if (x) Object.assign(x, { level: 19, path: 'a', fork: null }); delete CG.game.shared.seen['fork-tesla']; CG.game.cardAt = null; CG.coach.wake(); for (let i = 0; i < 60 && CG.coach.current !== 'fork-tesla'; i++) await new Promise(r => setTimeout(r, 100)); if (CG.coach.current !== 'fork-tesla') window.__tipMiss = 'fork-tesla'; }],
  ['mesa-map', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.coach.dismiss(); CG.coach.wake(false); CG.openMap(); for (let i = 0; i < 40 && !(CG.map && CG.map.frames > 5); i++) await wait(100); CG.mapui.openSite('mesa'); }],
  // Tar Seep, the Mesa's outpost (part 3): its card on the map, the flight there with its welcome card, the camp, and its
  // gully under the leaning derrick with the dust before a wave
  // the Mesa's card one line taller (its Automobile Plant short of tires), as a later clock made it in the Stock
  // Exchange's first shots, where Silver Falls, fighting, lost its label (theme 3b part 2): the game held for the shot
  ['mesa-map-tall', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)), t = CG.game.towns.mesa; CG.map.pause('tall', true); t.buildings.autoplant = Math.max(1, t.level('autoplant')); t.buildings.tireworks = Math.max(1, t.level('tireworks')); t.starved = { ...(t.starved || {}), autoplant: true, tireworks: false }; t.goods.tires = 0; const f = CG.game.towns.falls; if (f.waves) Object.assign(f.waves, { phase: 'wave', hold: false }); await wait(600); const c = document.getElementById('mapCard'); if (!c || c.hidden || !c.textContent.includes('needs more tires. Upgrade the Tire Works.')) window.__tipMiss = 'the Mesa card short of tires, with its maker named'; }],
  ['tarseep-map', () => { CG.map.pause('tall', false); CG.mapui.openSite('tarseep'); }],
  // the cards behind a label's red dot and red heart number, each with its line checked (theme 3a: the fresh eyes saw the
  // dot on a fighting Gulch and Silver Falls' red 10 with no word, since no shot opened those cards)
  ['mesa-raided', async () => { CG.mapui.openSite('gulch'); await new Promise(r => setTimeout(r, 200)); const c = document.getElementById('mapCard'); if (!c || c.hidden || !c.textContent.includes('while you were away')) window.__tipMiss = 'raiders got through (the Gulch)'; }],
  ['mesa-low', async () => { CG.mapui.openSite('falls'); await new Promise(r => setTimeout(r, 200)); const c = document.getElementById('mapCard'); if (!c || c.hidden || !c.textContent.includes('less than half its hits left')) window.__tipMiss = 'vault under half (Silver Falls)'; }],
  ['tarseep-intro', async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    CG.flyTo('tarseep'); for (let i = 0; i < 80 && !(CG.town && CG.game.active === 'tarseep' && CG.town.frames > 5); i++) await wait(100);
    delete CG.game.shared.seen['ts-welcome']; CG.game.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'ts-welcome'; i++) await wait(100);
  }],
  ['tarseep', () => { CG.coach.dismiss(); CG.coach.wake(false); CG.town.rig.reset(); }],
  ['tarseep-entry', () => { const t = CG.game.town, r = CG.town.rig, B = t.def.board, v = { x: B.entrance.mouth[0] - .6, z: -1.2, yaw: .25, pitch: .55, dist: 9 }; Object.assign(r.t, v); Object.assign(r.c, v); Object.assign(t.waves, { phase: 'break', timer: 4.5, hold: false, queue: [], foes: [] }); }],
  // the Stock Exchange (Market depth part 3a), last in the run so no map shot before it sees a later clock (a run with
  // these before mesa-map read the Falls' label missing there, theme 3b): its card once Thunder Mesa opens it, its
  // Shares card once it stands, then the Capital's Shares tab with every share of Iron Ridge and three of Silver Falls
  ['stocks-tip', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.play.close(); CG.town.rig.reset(); CG.coach.dismiss(); delete CG.game.shared.seen['stocks-sight']; CG.game.cardAt = null; CG.coach.wake(); for (let i = 0; i < 60 && CG.coach.current !== 'stocks-sight'; i++) await wait(100); if (CG.coach.current !== 'stocks-sight') window.__tipMiss = 'stocks-sight'; }],
  ['shares-tip', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.coach.dismiss(); const T = await import(new URL('src/core/tree.js', location.href).href); CG.game.shared.purse.coins = Math.max(CG.game.shared.purse.coins, 1e9); T.foundInstitution(CG.game, 'stocks'); delete CG.game.shared.seen.stocks; CG.game.cardAt = null; CG.coach.wake(); for (let i = 0; i < 60 && CG.coach.current !== 'stocks'; i++) await wait(100); if (CG.coach.current !== 'stocks') window.__tipMiss = 'stocks'; }],
  // news on the shares (part 3b): bad news on Silver Falls with its toast, and its card the first time (the news stays on
  // for the Shares tab below, so its row shows the news line)
  ['news-tip', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.coach.dismiss(); const g = CG.game, S = g.shared.stocks, { NEWS } = await import(new URL('src/data/stocks.js', location.href).href); for (const [id, r] of [['gulch', 900], ['ridge', 2400], ['falls', 5200], ['mesa', 1500]]) S.rate[id] = r; for (const id of ['gulch', 'ridge', 'falls', 'mesa']) S.best[id] = Math.min(S.best[id] || 0, S.rate[id] * 300); S.wait = 900; S.news = { town: 'falls', kind: 'down', what: 0, f: NEWS.down, left: 150 }; g.bus.emit('shares:news', { town: 'falls', kind: 'down', what: 0, f: NEWS.down, left: NEWS.last }); delete g.shared.seen['share-news']; g.cardAt = null; CG.coach.wake(); for (let i = 0; i < 60 && CG.coach.current !== 'share-news'; i++) await wait(100); if (CG.coach.current !== 'share-news') window.__tipMiss = 'share-news'; }],
  // laws (M7, the top layer part 1): the Laws card on the play screen, its spotlight on Map (the Trade pair opened as
  // the note above mesa-laws-open says)
  ['laws-tip', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.coach.dismiss(); const ls = CG.game.shared.laws; if (!ls.seen.includes('trade')) ls.seen.push('trade'); delete CG.game.shared.seen.laws; CG.game.cardAt = null; CG.coach.wake(); for (let i = 0; i < 60 && CG.coach.current !== 'laws'; i++) await wait(100); if (CG.coach.current !== 'laws') window.__tipMiss = 'laws'; }],
  ['mesa-shares', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const g = CG.game, S = g.shared.stocks, St = await import(new URL('src/core/stocks.js', location.href).href); for (const [id, r] of [['gulch', 900], ['ridge', 2400], ['falls', 5200], ['mesa', 1500]]) S.rate[id] = r; CG.coach.dismiss(); g.shared.purse.coins = Math.max(g.shared.purse.coins, 5e7); for (const [id, n] of [['ridge', 10], ['falls', 3]]) for (let i = 0; i < n; i++) St.buyShare(g, g.towns[id]); CG.openMap(); for (let i = 0; i < 40 && !(CG.map && CG.map.frames > 5); i++) await wait(100); CG.mapui.openSite('capital'); for (let i = 0; i < 30 && !document.getElementById('capTabShares'); i++) await wait(100); const b = document.getElementById('capTabShares'); if (!b) { window.__tipMiss = 'the Shares tab'; return; } b.click(); await wait(400); const nl = document.querySelector('[data-share-news="falls"]'); if (!nl || nl.hidden || !nl.textContent.startsWith('A fire. Price down 12%. ') || Math.abs(St.sharePrice(g, g.towns.falls) / St.basePrice(g, g.towns.falls) - .88) > 1e-6) window.__tipMiss = 'the news line on the Silver Falls row'; }],
  // the Capital's Laws tab (M7, the top layer part 1): the Mesa of this game is at best wave 18, under the Trade pair's 20, so
  // laws-tip opens that pair as a Mesa that beat wave 20 and then signed its charter has it (a pair stays open, seen; no wave
  // is set, so nothing tied to a wave moves, rule 28), and the line under it says what opens the next; first with no pick, then Free Market picked with two taps on its
  // Pick button, as a player picks. Each fails the shot when the tab or a row is missing.
  ['mesa-laws-open', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); if (CG.coach) CG.coach.dismiss(); const g = CG.game, L = await import(new URL('src/core/laws.js', location.href).href); const b = document.getElementById('capTabLaws'); if (!b) { window.__tipMiss = 'the Laws tab'; return; } b.click(); await wait(400); const n = L.openLaws(g).length; if (!n || document.querySelectorAll('#mapCard [data-law]').length !== 2 * n || document.querySelectorAll('#mapCard [data-law-pick]').length !== 2 * n || !document.getElementById('lawNext') || document.getElementById('lawNext').hidden) window.__tipMiss = 'the Laws rows'; }],
  ['mesa-laws', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const g = CG.game, L = await import(new URL('src/core/laws.js', location.href).href); for (let k = 0; k < 2; k++) { const p = document.querySelector('#mapCard [data-law-pick="trade:a"]'); if (!p) break; p.click(); await wait(150); } await wait(400); const n = L.openLaws(g).length; if (L.lawPicked(g, 'trade') !== 'a' || document.querySelectorAll('#mapCard [data-law]').length !== 2 * n || document.querySelectorAll('#mapCard [data-law-pick]').length !== 2 * (n - 1) || !document.querySelector('#mapCard [data-law="trade:a"] .picked')) window.__tipMiss = 'Free Market picked'; }],
  // the Mesa's loss toast while the Capital's card covers its label (fix 3g item 2): the toast says to tap it, and a tap on
  // it opens the Mesa's card. The loss came by itself in this run; when its toast has gone, the same breach is told again
  ['mesa-lost-tap', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const g = CG.game;
    if (!g.towns.mesa || !g.towns.mesa.lost) { window.__tipMiss = 'a Mesa loss'; return; }
    let t = [...document.querySelectorAll('.toast.tap')].find(x => /Tap\sthis\smessage/.test(x.textContent));
    // the wait outlasts a 4 s toast still up ahead of it in the queue (2026.12.10-11: the law pick's toast from
    // mesa-laws was up, and a 3 s wait failed the shot with "Free Market is the law now." on screen)
    if (!t) { g.bus.emit('breach', { town: 'mesa', held: true }); for (let i = 0; i < 70 && !t; i++) { await wait(100); t = [...document.querySelectorAll('.toast.tap')].find(x => /Tap\sthis\smessage/.test(x.textContent) && !x.classList.contains('wait')); } }
    if (!t) { window.__tipMiss = 'the toast that says Tap this message (' + [...document.querySelectorAll('.toast')].map(x => x.textContent).join(' / ') + ')'; return; }
    const b = t.getBoundingClientRect(), hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    if (!(hit === t || t.contains(hit))) { window.__tipMiss = 'a toast on top at its middle (' + (hit ? hit.className : 'none') + ')'; return; }
    t.click(); await wait(600);
    const c = document.getElementById('mapCard');
    if (!c || c.hidden || c.dataset.site !== 'mesa' || !/lost\swave\s20|got\sthrough|fell/.test(c.textContent)) { window.__tipMiss = 'the Mesa card from a tap on the toast (' + (c ? c.dataset.site : 'none') + ')'; return; }
    // and the line that says what happened shows inside the card, not above its fold (the card kept the Capital card's
    // scroll in fix 3g's first read, at land)
    const why = [...c.querySelectorAll('p, div')].find(n => !n.children.length && /got\sthrough|fell/.test(n.textContent)), wb = why && why.getBoundingClientRect(), cb = c.getBoundingClientRect();
    if (!wb || wb.top < cb.top + 30 || wb.bottom > cb.bottom) window.__tipMiss = 'the loss line inside the Mesa card (' + (wb ? Math.round(wb.top) + ' in ' + Math.round(cb.top) + '-' + Math.round(cb.bottom) : 'none') + ')'; }],
  // the Perks sheet in Silver Falls with three of its shares held: its charter says they sell first
  ['shares-perks', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.mapui.close(); CG.flyTo('falls'); for (let i = 0; i < 150 && !(CG.town && !CG.map && CG.game.active === 'falls' && CG.town.frames > 3); i++) await wait(100); CG.coach.dismiss(); CG.coach.wake(false); const g = CG.game; g.shared.charter.offered = true; CG.play.openPerks(); await wait(400); const l = document.getElementById('charterShares'); if (!l || l.hidden || !/Signing sells your 3 shares in Silver Falls for/.test(l.textContent)) window.__tipMiss = 'the charter shares line'; }],
];
// The Convention (M7, the top layer part 2a3), from a real game at its offer: the long-run bot's seed 1 just after it
// signed Radium Springs' charter for its 45th deed (tools/radium-road.js --conv 45, .checks/conv-snap-1.json kept as
// tools/fixtures/conv-offer.json). Its explainer, the strip's call step, the Perks sheet's Convention and its second tap,
// the Capital card's line, then the call itself (the page reloads into Dry Creek) and the new life's Income with Legacy.
// Each fails the shot when what it shows is missing.
const CONV = [
  ['conv-tip', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    const n = document.getElementById('newsOk'); if (n) n.click();
    for (let i = 0; i < 150 && !(window.CG && CG.game && CG.town && CG.play && CG.town.frames > 3); i++) await wait(100);
    const g = CG.game, { setHold } = await import('./src/core/defense.js'); for (const t of Object.values(g.towns)) if (t.waves && t.waves.hold) setHold(g, t, false);
    for (const t of Object.values(g.towns)) if (t.lost) t.lost.away = false;
    CG.coach.skipAll(); delete g.shared.seen.convention; g.cardAt = null; CG.coach.wake(); // the bot's game saw no card, so every other one is marked seen first
    for (let i = 0; i < 80 && CG.coach.current !== 'convention'; i++) await wait(100);
    if (CG.coach.current !== 'convention') window.__tipMiss = 'the Convention card'; }],
  ['conv-strip', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.coach.dismiss(); CG.coach.wake(false); await wait(600);
    const gl = document.getElementById('goal'); if (!gl || gl.hidden || !/Tap Perks, then tap Call\sthe\sConvention/.test(gl.textContent)) window.__tipMiss = 'the call step (' + (gl ? gl.textContent.trim().slice(0, 60) : 'none') + ')'; }],
  ['conv-perks', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.play.openPerks(); await wait(500);
    const sec = document.getElementById('conventionSec'), b = document.getElementById('callConvention'), rows = document.getElementById('legacyRows');
    if (!sec || !b || b.textContent !== 'Call the Convention' || !rows || !/Every\s10\sdeeds\syou\shold\sgive\s1\sLegacy/.test(sec.textContent) || !/Calling\sgives\syou\s4\sLegacy/.test(sec.textContent) || /Call\snow/.test(sec.textContent) || !/^Deeds\sfor\s1\smore\sLegacy4\d\s\/\s50$/.test(document.getElementById('legacyNext').textContent)) { window.__tipMiss = 'the Convention section (' + (document.getElementById('legacyNext') || {}).textContent + ')'; return; }
    // Evaluation 3 fix 3d: Gone and You keep side by side, the deeds' coins and the Legacy's in one unit, every reset
    // named, each list whole inside its box (printed, rule 31)
    { const go = document.getElementById('convGone'), kp = document.getElementById('convKeep'), gq = go && go.getBoundingClientRect(), kq = kp && kp.getBoundingClientRect();
      const side = gq && kq && Math.abs(gq.top - kq.top) < 2 && gq.right <= kq.left, cut = [go, kp].some(x => x && [...x.querySelectorAll('li')].some(li => li.getBoundingClientRect().right > x.getBoundingClientRect().right + 1));
      if (!go || !kp || !/45\sdeeds\s·\s1125% more coins/.test(go.textContent) || !/Research, laws and shares/.test(go.textContent) || !/The Capital and the Airfield/.test(go.textContent) || !/4\sLegacy\s·\s100% more coins/.test(kp.textContent) || !/2\sLegacy\sperks\sto\spick/.test(kp.textContent) || !/With\s45\sdeeds\sagain,\syou\smake\s100% more coins/.test((document.getElementById('convAgain') || {}).textContent || '') || !side || cut) { window.__tipMiss = 'the Gone and You keep lists (' + (go ? go.textContent : 'none') + ' | ' + (kp ? kp.textContent : 'none') + (side ? '' : ' not side by side') + (cut ? ' cut' : '') + ')'; return; } }
    // Words theme 8: the Charter's heading names its town, and Perks never wears the gold of a switch that is on (printed, rule 31)
    { const hs = [...document.querySelectorAll('#sheet .sec > h3')].map(h => h.textContent); if (!hs.includes('Charter · Radium Springs')) { window.__tipMiss = 'the Charter heading (' + hs.join(' / ') + ')'; return; } }
    if (document.getElementById('perksBtn').classList.contains('on')) { window.__tipMiss = 'Perks is gold'; return; }
    // Words theme 7: the gray Sign the charter says why on its own row (on a phone its reason sat under the fold, under
    // the Convention's section): the reason beside the button everywhere, and whole in the sheet as it opens on a phone
    // (in landscape the Convention's section alone fills the short sheet, so the whole Charter section is a scroll away)
    { const h = document.getElementById('signHead'), sg = document.getElementById('signCharter'), s0 = document.getElementById('sheet').getBoundingClientRect(), hq = h && h.getBoundingClientRect(), gq = sg && sg.getBoundingClientRect();
      const beside = hq && gq && hq.right <= gq.left + 1 && hq.top < gq.bottom && hq.bottom > gq.top, phone = innerWidth < 500;
      if (!h || !/You\scan\ssign\sat\swave/.test(h.textContent) || !beside || (phone && (hq.top < s0.top || hq.bottom > s0.bottom - 8))) { window.__tipMiss = 'the reason beside Sign the charter (' + (h ? h.textContent + ' at ' + Math.round(hq.top) + '-' + Math.round(hq.bottom) + (gq ? ' button ' + Math.round(gq.top) + '-' + Math.round(gq.bottom) : '') + ' in ' + Math.round(s0.top) + '-' + Math.round(s0.bottom) : 'none') + ')'; return; } }
    // the Call button whole inside the sheet as it shows (never under its edge)
    const sh = document.getElementById('sheet').getBoundingClientRect(), q = b.getBoundingClientRect();
    if (q.top < sh.top || q.bottom > sh.bottom || q.left < sh.left || q.right > sh.right) window.__tipMiss = 'Call the Convention off the sheet'; }],
  ['conv-confirm', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const b = document.getElementById('callConvention'); b.click(); await wait(200);
    if (b.textContent !== 'Tap again to call' || CG.game.shared.legacy.held) { window.__tipMiss = 'the second tap'; return; }
    // Polish judgment part 2b: the confirm of a reset that cannot be undone shows what it takes, the whole Gone list and
    // the button on screen together (in landscape the list sat a scroll below the button, conv-confirm-land)
    await wait(400);
    const body = document.querySelector('#sheet .sheetbody'), gone = document.getElementById('convGone');
    if (!body || !gone) { window.__tipMiss = 'the Gone list'; return; }
    const v = body.getBoundingClientRect(), g = gone.getBoundingClientRect(), q = b.getBoundingClientRect(), inV = r => r.top >= v.top - 1 && r.bottom <= v.bottom + 1;
    if (!inV(g) || !inV(q)) window.__tipMiss = 'the Gone list and the button in view (list ' + Math.round(g.top) + '-' + Math.round(g.bottom) + ', button ' + Math.round(q.top) + '-' + Math.round(q.bottom) + ', view ' + Math.round(v.top) + '-' + Math.round(v.bottom) + ')'; }],
  ['conv-capital', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.play.sheets.close(); CG.openMap(); for (let i = 0; i < 60 && !(CG.mapui && CG.map && CG.map.frames > 10); i++) await wait(100);
    CG.mapui.openSite('capital'); await wait(800); const p = document.getElementById('capConvention'); if (!p || !/The Convention is ready/.test(p.textContent)) window.__tipMiss = 'the Capital line'; }],
  // the call: two taps on a fresh sheet, after this scene returns (the page reloads into the new life)
  ['conv-call', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.flyTo('radium'); for (let i = 0; i < 100 && !(!CG.map && CG.town && CG.game.active === 'radium' && CG.town.frames > 3); i++) await wait(100);
    CG.coach.dismiss(); CG.play.openPerks(); await wait(400);
    setTimeout(() => { const b = document.getElementById('callConvention'); if (!b) return; b.click(); setTimeout(() => b.click(), 150); }, 50); }],
  ['conv-new', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    for (let i = 0; i < 150 && !(window.CG && CG.game && CG.town && CG.play && CG.town.frames > 3); i++) await wait(100);
    const n = document.getElementById('newsOk'); if (n) n.click();
    const g = CG.game, b = localStorage.getItem('cg-save-backup');
    if (g.active !== 'drycreek' || (g.shared.legacy || {}).held !== 4 || !b || JSON.parse(b).game.shared.charter.deeds < 45) { window.__tipMiss = 'the new life (' + g.active + ', Legacy ' + (g.shared.legacy || {}).held + ', backup ' + !!b + ')'; return; }
    // the new life's card (Your Legacy), then the Income it points at
    CG.coach.skipAll(); delete g.shared.seen.legacy; g.cardAt = null; CG.coach.wake(); for (let i = 0; i < 60 && CG.coach.current !== 'legacy'; i++) await wait(100);
    if (CG.coach.current !== 'legacy') { window.__tipMiss = 'the Legacy card'; return; } }],
  ['conv-income', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const g = CG.game;
    // no coin added by hand (Words theme 7, rule 28: the counter rose beside "No coins in the last minute"); the coins are
    // the game's own, and the scene fails if the counter and the card disagree
    const c0 = g.shared.purse.coins; for (let i = 0; i < 40; i++) { g.step(); } CG.coach.dismiss(); CG.coach.wake(false); CG.play.openIncome(); await wait(600);
    const sh = document.getElementById('sheet'); if (!sh || !/Legacy\s*100% more/.test(sh.textContent)) { window.__tipMiss = 'Legacy on Income (' + (sh ? sh.textContent.replace(/\s+/g, ' ').slice(0, 120) : 'none') + ')'; return; }
    if (g.shared.purse.coins > c0 && /No coins in the last minute/.test(sh.textContent)) window.__tipMiss = 'the coins rose ' + Math.round(g.shared.purse.coins - c0) + ' beside No coins in the last minute'; }],
  // the Legacy perks (M7 part 2b): their card with its spotlight on Perks, which shows in Dry Creek in a new life, then
  // the Perks sheet with only the Legacy section, a Pick's second tap, and the pair picked
  ['conv-legacy-tip', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const g = CG.game;
    CG.play.sheets.close(); CG.coach.dismiss(); CG.coach.skipAll(); delete g.shared.seen.legacyPerks; g.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 80 && CG.coach.current !== 'legacyPerks'; i++) await wait(100);
    if (CG.coach.current !== 'legacyPerks') { window.__tipMiss = 'the Legacy perks card'; return; }
    // Perks on screen, on top at its middle, and a gap from every other button of the bar (a player can tap it)
    const p = document.getElementById('perksBtn'), q = p && p.getBoundingClientRect();
    if (!q || !q.width) { window.__tipMiss = 'no Perks button in Dry Creek'; return; }
    const hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
    if (q.left < 0 || q.right > innerWidth || q.top < 0 || q.bottom > innerHeight) window.__tipMiss = 'Perks off the screen';
    for (const o of document.querySelectorAll('button')) {
      if (o === p || !o.offsetParent || o.closest('#coach') || o.closest('#sheet')) continue;
      const r = o.getBoundingClientRect();
      if (r.width && r.left < q.right + 2 && r.right > q.left - 2 && r.top < q.bottom + 2 && r.bottom > q.top - 2) window.__tipMiss = 'Perks touches ' + (o.id || o.textContent);
    }
    const box = document.querySelector('#coach .hole'), b = box && box.getBoundingClientRect();
    if (!b || !(b.left <= q.left + 2 && b.right >= q.right - 2 && b.top <= q.top + 2 && b.bottom >= q.bottom - 2)) window.__tipMiss = 'the spotlight is not on Perks';
    if (!hit || !(p === hit || p.contains(hit) || hit.closest('#coach'))) window.__tipMiss = window.__tipMiss || 'Perks is under something'; }],
  ['conv-legacy', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    CG.coach.dismiss(); CG.coach.wake(false); CG.play.openPerks(); await wait(500);
    const sec = document.getElementById('legacySec'), sh = document.getElementById('sheet');
    if (!sec || document.getElementById('signCharter') || !/You\shave\s*4 Legacy/.test(sec.textContent) || (sec.textContent.match(/Pick one/g) || []).length !== 2) { window.__tipMiss = 'the Legacy section (' + (sec ? sec.textContent.replace(/\s+/g, ' ').slice(0, 160) : 'none') + ')'; return; }
    // Words theme 5: Old Trails' worked example names the next town (Iron Ridge in a new life) and Land Claims the deeds
    // row's total, and one line says a pick costs no Legacy and stays (printed when found, rule 31)
    const ex = document.querySelector('[data-example="trails:a"]'), ey = document.querySelector('[data-example="trails:b"]'), note = document.getElementById('legacyRowsNow');
    if (!ex || !/Start\sIron\sRidge\safter\swave\s10\sin\sCopper\sGulch,\snot\swave\s20/.test(ex.textContent) || !ey || !/With\syour\s4\sLegacy,\severy\s10\swaves\spast\swave\s33\spay\s4\sdeeds,\sor\s6\swith\sLand\sClaims/.test(ey.textContent) || !note || !/Picking\sa\sperk\scosts\s*Nothing/.test(note.textContent) || !/A\spicked\sperk\sstays\s*Until\syour\snext\sConvention/.test(note.textContent)) { window.__tipMiss = 'the worked examples (' + (ex ? ex.textContent : 'none') + ' / ' + (ey ? ey.textContent : 'none') + ' / ' + (note ? note.textContent : 'no note') + ')'; return; }
    // Words theme 6: Capital Plans' worked example (all its upgrades together, in Influence, since Words theme 7), and a heading that
    // says one pick in each pair (printed when found, rule 31)
    const ez = document.querySelector('[data-example="statehouse:a"]');
    if (!ez || !/So\san\supgrade\spriced\sat\s60\sInfluence\scosts\s39\.\sAll\s30\supgrades\stogether\ssave\syou\s312\sInfluence\./.test(ez.textContent) || (sec.textContent.match(/Pick\sone\sof\sthese\stwo/g) || []).length !== 2) { window.__tipMiss = 'the Capital Plans example (' + (ez ? ez.textContent : 'none') + ')'; return; }
    const b = document.querySelector('[data-legacy-pick="trails:a"]'), q = b && b.getBoundingClientRect(), s = sh.getBoundingClientRect();
    if (!q || q.top < s.top || q.bottom > s.bottom || q.left < s.left || q.right > s.right) window.__tipMiss = 'the first Pick is not whole inside the sheet'; }],
  ['conv-legacy-confirm', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    const b = document.querySelector('[data-legacy-pick="trails:a"]'), q = b.getBoundingClientRect(), hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
    if (!(hit === b || b.contains(hit))) { window.__tipMiss = 'Pick is under something'; return; }
    b.click(); window.__armAt = Date.now(); await wait(200);
    if (b.textContent !== 'Tap again' || (CG.game.shared.legacy.picks || {}).trails) window.__tipMiss = 'the second tap of Pick'; }],
  // the second tap, as a player gives it: a Pick armed over 4 s ago has gone back to Pick (confirmTap, src/ui/sheets.js),
  // since the shot and its checks between the two scenes can take that long on a busy machine (fix 3g item 4: one run in
  // several read "the pick" missed). It then takes two taps, and the run prints how long the arm stood
  ['conv-legacy-picked', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    const pb = document.querySelector('[data-legacy-pick="trails:a"]'), stood = Date.now() - (window.__armAt || 0);
    if (pb.textContent !== 'Tap again') { window.__shotNote = 'Pick was armed ' + stood + ' ms before, past its 4 s, so it took two taps'; pb.click(); await wait(150); }
    pb.click(); await wait(500);
    const sec = document.getElementById('legacySec'), pair = sec && sec.querySelector('[data-legacy="trails"]');
    if ((CG.game.shared.legacy.picks || {}).trails !== 'a' || !pair || !/Your\sfirst\sLegacy\sperk\s·\sPicked\s*Old Trails/.test(pair.textContent) || /Land Claims/.test(pair.textContent) || !pair.querySelector('[data-example="trails:a"]') || (sec.textContent.match(/Pick one/g) || []).length !== 1) window.__tipMiss = 'the pick (' + (sec ? sec.textContent.replace(/\s+/g, ' ').slice(0, 160) : 'none') + ')'; }],
  // the Legacy's deeds (M7 part 3b): in the new life the Gulch at wave 38 (its best 38 too, rule 28), its charter
  // offered, and the Perks sheet's Charter section with 3 deeds from waves (one every 2.5 waves past 33 with 4 Legacy)
  // and its Legacy line under the deed rows, scrolled into the sheet's view as a player would
  ['conv-charter', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const g = CG.game;
    CG.play.sheets.close(); CG.coach.dismiss();
    if (!g.towns.gulch) g.addTown('gulch');
    const t = g.towns.gulch; t.bestWave = 38; t.wave = 38; g.shared.charter.offered = true;
    // what a player at wave 38 has built (fix 3c item 2, rule 28: an empty Gulch read "Wave 38 in 0:34", a state no
    // player can reach), with each tower's spend counted as its levels' list price. Since fix 3g item 1 it is the active
    // bot's own new life at its first clear of wave 38 (seed 1 from .checks/conv-snap-1.json, Old Trails picked, 83 min
    // in): its buildings, research, towers and purse, so the meter and the strip read what that player sees
    Object.assign(t.buildings, { camp: 36, mine: 28, pit: 19, saw: 17, smelter: 11, kiln: 11, toolsmith: 2 });
    Object.assign(t.research, { saws: 4, walls: 4, shafts: 4, gunsmith: 3, posters: 3, stalls: 3, furnaces: 2, kegs: 2 });
    { const D = await import('./src/core/defense.js'), R = await import('./src/core/research.js');
      if (R.applyResearch) R.applyResearch(t);
      for (const [i, k, L, p] of [[6, 'crossbow', 15, 'b'], [7, 'crossbow', 15, 'b'], [0, 'cannon', 12, 'a'], [1, 'still', 12, 'a'], [18, 'frost', 11, 'a'], [4, 'frost', 11, 'a'], [12, 'mortar', 8, 'a'], [22, 'mortar', 8, 'a'], [16, 'frost', 11, 'a'], [21, 'frost', 11, 'a'], [14, 'mortar', 8, 'a'], [13, 'mortar', 8, 'a'], [15, 'mortar', 8, 'a'], [2, 'frost', 12, 'a'], [3, 'frost', 11, 'a']]) {
        if (D.towerAt(t, i) || !D.fitsSpot(t, i, k)) continue;
        let spent = 0; for (let l = 0; l < L; l++) spent += D.towerCost(t, k, l).coins;
        t.towers.push({ spot: i, kind: k, level: L, spent, path: p, fork: null, cd: 0, pulses: 0 });
      }
      // a minute of play under the top bar's meter (rule 28: the scene lets play fill it), with the waves held so wave 38
      // stays the one the charter names, then the purse that player held (it spends as it goes) and the waves as they were
      const held = !!t.waves.hold; D.setHold(g, t, true);
      for (let i = 0; i < 240; i++) g.step();
      D.setHold(g, t, held); g.shared.purse.coins = 11981; }
    // to the Gulch through the map, as conv-call goes to Radium Springs (flyTo flies from the map)
    CG.openMap(); for (let i = 0; i < 60 && !(CG.mapui && CG.map && CG.map.frames > 10); i++) await wait(100);
    CG.flyTo('gulch'); for (let i = 0; i < 100 && !(!CG.map && CG.town && CG.game.active === 'gulch' && CG.town.frames > 3); i++) await wait(100);
    CG.coach.dismiss(); CG.coach.wake(false); CG.play.openPerks(); await wait(500);
    const cl = document.getElementById('charterLegacy'), sh = document.getElementById('sheet'), rows = sh && sh.querySelector('.charterline');
    // Words theme 8: the deeds share is said once on the sheet, in the Legacy box (the Charter's line said it a second time)
    const box = document.getElementById('legacyRowsNow'), line = box && [...box.children].find(x => /Deeds\sfrom\swaves/.test(x.textContent));
    if (!cl || !cl.hidden || !line || line.hidden || !/100% more/.test(line.textContent) || [...sh.querySelectorAll('*')].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && /100% more deeds|Deeds from waves/.test(n.textContent))).length !== 1) { window.__tipMiss = 'the deeds share once (' + (line ? line.textContent : 'none') + (cl && !cl.hidden ? ' and ' + cl.textContent : '') + ')'; return; }
    { const hs = [...sh.querySelectorAll('.sec > h3')].map(h => h.textContent); if (!hs.includes('Charter · Copper Gulch')) { window.__tipMiss = 'the Charter heading (' + hs.join(' / ') + ')'; return; } }
    // Words theme 7: what signing pays on the button's row, and where it comes from on one line under it (printed, rule 31)
    const head = document.getElementById('signHead');
    if (!rows || !/^For\sbest\swave\s38\.$/.test(rows.textContent) || !head || !/^Signing\sgives\syou\s3\sdeeds$/.test(head.textContent)) { window.__tipMiss = 'the deed lines (' + (head ? head.textContent : 'none') + ' / ' + (rows ? rows.textContent : 'none') + ')'; return; }
    line.scrollIntoView({ block: 'center' }); await wait(300);
    const q = line.getBoundingClientRect(), s = sh.getBoundingClientRect();
    if (q.top < s.top || q.bottom > s.bottom) window.__tipMiss = 'the Legacy deeds row is not inside the sheet'; }],
  // Capital Plans (M7 part 3c2): picked with two taps in the new life, then the Capital built later in it (the Gulch at 38
  // from conv-charter, the Ridge at the Capital's wave 30 with its best the same, rule 28, a Market Board founded), and its
  // card's Buildings tab with the share off said above the prices and the first upgrade at its lower price
  ['conv-plans', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const g = CG.game;
    CG.play.sheets.close(); CG.coach.dismiss(); CG.play.openPerks(); await wait(500);
    const pick = document.querySelector('[data-legacy-pick="statehouse:a"]');
    if (!pick) { window.__tipMiss = 'no Capital Plans pick'; return; }
    pick.scrollIntoView({ block: 'center' }); await wait(200); pick.click(); await wait(200); pick.click(); await wait(300);
    if ((g.shared.legacy.picks || {}).statehouse !== 'a') { window.__tipMiss = 'Capital Plans was not picked'; return; }
    CG.play.sheets.close();
    const E = await import(new URL('src/core/empire.js', location.href).href), C = await import(new URL('src/core/capital.js', location.href).href), T = await import(new URL('src/core/tree.js', location.href).href);
    g.shared.purse.coins = Math.max(g.shared.purse.coins, 2e5);
    if (!g.towns.ridge && !E.foundTown(g, 'ridge')) g.addTown('ridge');
    g.towns.ridge.bestWave = 30; g.towns.ridge.wave = 30;
    C.foundCapital(g); g.shared.purse.coins = Math.max(g.shared.purse.coins, 2e5); T.foundInstitution(g, 'market');
    C.capitalOf(g).influence = 8;
    const oldMap = CG.map, oldUi = CG.mapui; CG.openMap(); for (let i = 0; i < 80 && !(CG.map && CG.map !== oldMap && CG.mapui !== oldUi && CG.map.frames > 5); i++) await wait(100); await wait(300);
    CG.mapui.openSite('capital'); for (let i = 0; i < 30 && !document.getElementById('capTabInst'); i++) await wait(100);
    const tab = document.getElementById('capTabInst'); if (!tab) { window.__tipMiss = 'no Buildings tab on the Capital card'; return; }
    tab.click(); for (let i = 0; i < 30 && !document.querySelector('[data-without="market"] .without'); i++) await wait(100);
    // Words theme 8: no share sentence over the tabs, the price without Capital Plans under the upgrade's own (printed, rule 31)
    const line = document.querySelector('[data-without="market"] .without'), card = document.getElementById('mapCard'), up = card && card.querySelector('[data-node="market"]');
    const price = T.nodeCost(g, 'market'), base = T.nodePrice(g, T.nodesOf(g, 'market'), {});
    if (!line || line.textContent !== '(' + base + ' without Capital Plans)' || /makes\severy\supgrade/.test(card.textContent)) { window.__tipMiss = 'the price without Capital Plans (' + (line ? line.textContent : 'none') + ')'; return; }
    if (!up || !(price < 10) || !new RegExp('(^|\\D)' + price + '\\sInfluence').test(up.closest('.option').textContent)) { window.__tipMiss = 'the first upgrade at its lower price ' + price + ' (' + (up ? up.closest('.option').textContent.replace(/\s+/g, ' ') : 'none') + ')'; return; }
    const q = line.getBoundingClientRect(), s = card.getBoundingClientRect();
    if (q.top < s.top || q.bottom > s.bottom || q.left < s.left || q.right > s.right) window.__tipMiss = 'the price without Capital Plans is not inside the card'; }],
  // badges (Juice and extras part 5): the new life's Menu still lists the first life's badges, the bot's game's every badge
  // its state showed when it loaded (all but Perfect boss wave, which the bot's play before badges never told)
  ['conv-badges', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const g = CG.game;
    CG.flyTo(g.active); for (let i = 0; i < 100 && !(!CG.map && CG.town && CG.town.frames > 3); i++) await wait(100);
    CG.coach.dismiss(); CG.play.sheets.close(); CG.play.openMenu(); await wait(500);
    const list = document.getElementById('badgeList'), sh = document.getElementById('sheet'), head = list && list.parentElement.querySelector('h3');
    if (!list || !head || !/^Badges\s·\s18\sof\s19$/.test(head.textContent)) { window.__tipMiss = 'the kept badges on Menu (' + (head ? head.textContent : 'none') + ')'; return; }
    if (sh.querySelector('.sec') !== list.parentElement) window.__tipMiss = 'Badges is not the first part of Menu'; }],
];
/* Badges (M7, Juice and extras part 5) in a new Gulch game: the Badges card after the war wagon, the banner a later badge
   gets (a real boss wave played to its end with no raider through), and the Menu with both. */
const BADGE_SHOTS = [
  ['badges-card', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    const n = document.getElementById('newsOk'); if (n) n.click();
    localStorage.clear(); document.getElementById('play').click();
    for (let i = 0; i < 100 && !(window.CG && CG.coach && CG.town && CG.town.frames > 3); i++) await wait(100);
    const g = CG.game, t = g.town, D = await import(new URL('src/core/defense.js', location.href).href);
    // every other card seen, this one not yet, as in a game that has not met it (skipAll marks it seen too, and its
    // banner then came over the card)
    CG.coach.skipAll(); delete g.shared.seen.badges;
    // Dry Creek won before the Gulch, as in every real game (third fresh-eyes read: with no Dry Creek the war wagon was
    // earned and the bandit wagon, the first chip, not, which read as a boss skipped)
    const O = await import(new URL('src/core/outpost.js', location.href).href); if (!g.towns.drycreek) O.grantOutpost(g, 'drycreek');
    // the war wagon beaten: the town on wave 11 with its best 10 (rule 28), held so the shot stays still
    D.setHold(g, t, true); t.bestWave = 10; t.wave = 11; t.t = Math.max(t.t, 300);
    for (let i = 0; i < 16; i++) g.step();
    if (!(g.shared.badges && g.shared.badges.got['boss:wagon'])) { window.__tipMiss = 'the war wagon badge'; return; }
    delete g.shared.seen.badges; g.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'badges'; i++) await wait(100);
    if (CG.coach.current !== 'badges') window.__tipMiss = 'the Badges card'; }],
  ['badges-banner', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    const g = CG.game, t = g.town, D = await import(new URL('src/core/defense.js', location.href).href);
    CG.coach.dismiss(); CG.coach.wake(false);
    // wave 20, a boss wave, played to its end with its raiders off the road and none through
    t.bestWave = 19; t.wave = 20; D.setHold(g, t, false); t.waves.phase = 'break'; t.waves.timer = 0;
    if (!D.startWave(g, t)) { window.__tipMiss = 'wave 20 did not start'; return; }
    t.waves.queue = []; t.waves.foes = []; t.waves.leaks = 0;
    g.step(); D.setHold(g, t, true);
    for (let i = 0; i < 30 && ![...document.querySelectorAll('.toast')].some(x => /New badge/.test(x.textContent)); i++) await wait(100);
    const b = [...document.querySelectorAll('.toast')].find(x => /New badge/.test(x.textContent));
    if (!b || !/^New badge\. Perfect boss wave\. You beat a boss wave with no raider getting through\.$/.test(b.textContent.trim())) window.__tipMiss = 'the badge banner (' + (b ? b.textContent : 'none') + ')'; }],
  ['badges-menu', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    for (const x of document.querySelectorAll('.toast')) x.remove();
    CG.play.openMenu(); await wait(500);
    const list = document.getElementById('badgeList'), head = list && list.parentElement.querySelector('h3');
    if (!list || !head || !/^Badges\s·\s4\sof\s19$/.test(head.textContent)) { window.__tipMiss = 'the Badges part of Menu (' + (head ? head.textContent : 'none') + ')'; return; }
    // a tap on a chip not earned says what earns it, under the list (the chip on top where the tap lands)
    const chip = list.querySelector('[data-badge="charter:ridge"]'); chip.scrollIntoView({ block: 'center' }); await wait(200);
    const q = chip.getBoundingClientRect(), top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
    if (top !== chip) { window.__tipMiss = 'the Iron Ridge charter chip is not on top'; return; }
    chip.click(); await wait(200);
    const how = document.getElementById('badgeHow');
    if (!how || !/^Iron\sRidge\scharter\.\sNot\syet\.\sSign a charter in Iron\sRidge\.\sCharters open later in the game\.$/.test(how.textContent)) { window.__tipMiss = 'the chip line (' + (how ? how.textContent : 'none') + ')'; return; }
    // and the line in view inside the sheet once tapped (second fresh-eyes read: in landscape it sat under the sheet's foot)
    await wait(300); const sh = document.getElementById('sheet').getBoundingClientRect(), hq = how.getBoundingClientRect();
    if (hq.top < sh.top || hq.bottom > sh.bottom) window.__tipMiss = 'the chip line is outside the sheet (' + Math.round(hq.top) + '-' + Math.round(hq.bottom) + ' in ' + Math.round(sh.top) + '-' + Math.round(sh.bottom) + ')'; }],
];
// Radium Springs (M6b, Radium Springs part 1a): its map card in sight, founding it, its fissure, its buildings at a few
// levels, the Tube Works card with its import and its power line, and the map with it open. A real late empire: the
// active bot's game an hour into Thunder Mesa (tools/fixtures/mesa-hour.json, tools/radium-probe.js on seed 1's
// .checks/radium-snap-1.json); only the University's upgrades, the purse and the deeds of the Mesa's charter (part 1b's
// founding rule; the bot signs it at 13.0-13.8 h, after the fixture's hour) are added.
const RADIUM = [
  ['radium-sight', async () => { const wait = ms => new Promise(r => setTimeout(r, ms));
    const n = document.getElementById('newsOk'); if (n) n.click();
    for (let i = 0; i < 150 && !(window.CG && CG.game && CG.town && CG.play); i++) await wait(100);
    const g = CG.game; g.towns.mesa.bestWave = Math.max(g.towns.mesa.bestWave, 31);
    if (!g.shared.tree.founded.includes('university')) g.shared.tree.founded.push('university');
    g.shared.tree.nodes.university = 2; g.shared.purse.coins = Math.max(g.shared.purse.coins, 5e7);
    g.shared.charter.deeds = Math.max(g.shared.charter.deeds, (await import('./src/data/towns/index.js')).TOWNS.radium.found.deeds);
    const { setHold } = await import('./src/core/defense.js'); for (const t of Object.values(g.towns)) if (t.waves && t.waves.hold) setHold(g, t, false);
    CG.openMap(); for (let i = 0; i < 60 && !(CG.mapui && CG.map && CG.map.frames > 10); i++) await wait(100);
    CG.mapui.openSite('radium'); await wait(1000);
  }],
  ['radium', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.game.shared.tree.nodes.university = 4; CG.mapui.openSite('radium'); await wait(400); document.getElementById('mapFound').click(); for (let i = 0; i < 60 && !(CG.town && CG.game.active === 'radium'); i++) await wait(100); }],
  // the fissure is in the north-east, so the camera stands at its mouth (the Mesa's stands 2 east of its cut, in the north-west:
  // mirrored here it put the Pitchblende Mine under the landscape HUD, and the goal named it there)
  ['radium-entry', () => { const t = CG.game.town, r = CG.town.rig, m = t.def.board.entrance.mouth, v = { x: m[0], z: .2, yaw: 0, pitch: .5, dist: 10.5 }; Object.assign(r.t, v); Object.assign(r.c, v); Object.assign(t.waves, { phase: 'break', timer: 4.5, hold: false, queue: [], foes: [] }); }],
  ['radium-built', () => {
    CG.town.rig.reset(); const t = CG.game.town; t.coins = 1e11;
    for (const [id, n] of Object.entries({ pitchmine: 12, heliumwell: 8, geyser: 8, saltworks: 6, tubeworks: 5, radioworks: 5, rocketworks: 2 })) { CG.play.open(id); for (let i = 0; i < n; i++) document.getElementById('buy').click(); }
    CG.play.close();
  }],
  ['radium-tubes', () => { CG.play.open('tubeworks'); }],
  ['radium-map', async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); CG.play.close(); CG.openMap(); for (let i = 0; i < 40 && !(CG.map && CG.map.frames > 5); i++) await wait(100); CG.mapui.openSite('radium'); }],
  // the sky lane (Radium part 2a), after the map so its labels are judged as before (a fighting Radium moves the
  // placer's ranks): the storm in the north-west swelling before a wave with airships, seen from its
  // mouth, then airships over the town and two Tesla Coils under their lane, with tough airships so they stay up
  ['radium-sky-entry', async () => {
    const wait = ms => new Promise(res => setTimeout(res, ms)); if (CG.map) CG.flyTo('radium'); for (let i = 0; i < 80 && !(!CG.map && CG.town && CG.game.active === 'radium' && CG.town.frames > 3); i++) await wait(100);
    await wait(2500); CG.play.close(); const t = CG.game.town, r = CG.town.rig, m = t.def.board.sky.entrance.mouth, D = await import(new URL('src/core/defense.js', location.href).href);
    const v = { x: m[0] + .8, z: m[1] + .2, yaw: 0, pitch: .6, dist: 11 };
    // held for a second: in landscape something sets the view back after the fly-in from the map
    for (let i = 0; i < 10; i++) { Object.assign(CG.town.rig.t, v); Object.assign(CG.town.rig.c, v); await wait(100); }
    t.wave = D.wavesOf(t).airFrom; t.bestWave = Math.max(t.bestWave || 0, t.wave - 1);
    Object.assign(t.waves, { phase: 'break', timer: 4.5, hold: false, queue: [], foes: [] });
  }],
  ['radium-sky', async () => {
    const t = CG.game.town, D = await import(new URL('src/core/defense.js', location.href).href), hp = D.wavesOf(t).hp(t.wave) * 1.6 * 40;
    CG.play.close(); CG.town.rig.reset(); t.flags['open:tesla'] = true; t.sell = {}; Object.assign(t.goods, { tubes: 900, helium: 900 });
    for (const k of t.def.goods) t.sell[k] = false;
    for (const s of [1, 3]) { CG.play.openSpot(s); const b = document.querySelector('#card .build[data-kind="tesla"]'); if (b) b.click(); }
    CG.play.close(); t.bestWave = Math.max(t.bestWave || 0, t.wave);
    Object.assign(t.waves, { phase: 'wave', timer: 999, queue: [] });
    [2.6, 9, 17, 25].forEach((s, i) => t.waves.foes.push({ id: 9300 + i, kind: 'airship', lane: 1, hp: hp * (i === 1 ? .55 : 1), max: hp, s, slow: 0, slowT: 0, frozenT: 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 }));
  }],
  // the Jammers (Radium part 2b): Crossbows on the pads beside the middle passes, tough raiders and two Jammers among
  // them on the road, the Jammer's card the first time (the cards wake for it alone), its raider card, then a pulse with
  // the card of a tower it stopped open
  ['radium-jam-intro', async () => {
    const t = CG.game.town, D = await import(new URL('src/core/defense.js', location.href).href), hp = D.wavesOf(t).hp(t.wave) * 60;
    CG.play.close(); CG.town.rig.reset(); t.waves.foes = t.waves.foes.filter(f => f.kind !== 'airship');
    let spent = 0; for (let L = 0; L < 8; L++) spent += D.towerCost(t, 'crossbow', L).coins; // its real spend, so its Sell price is real
    for (const s of [14, 15, 16, 17, 18]) if (!t.towers.some(x => x.spot === s)) t.towers.push({ spot: s, kind: 'crossbow', level: 8, path: 'a', fork: null, cd: 0, spent, pulses: 0 });
    t.wave = Math.max(t.wave, D.wavesOf(t).jamFrom); t.bestWave = Math.max(t.bestWave || 0, t.wave);
    Object.assign(t.waves, { phase: 'wave', timer: 999, queue: [] });
    [['raider', 34], ['brute', 36], ['jammer', 39], ['raider', 41.5], ['jammer', 44.5], ['runner', 47]].forEach(([kind, s], i) => t.waves.foes.push({ id: 9400 + i, kind, lane: 0, hp, max: hp, s, slow: 0, slowT: 0, frozenT: 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0, jamCd: 30 }));
    const { EXPLAINERS } = await import(new URL('src/data/explainers.js', location.href).href), seen = CG.game.shared.seen;
    for (const e of EXPLAINERS) seen[e.id] = e.id !== 'jammer'; delete seen.jammer; CG.game.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'jammer'; i++) await new Promise(r => setTimeout(r, 100));
    // the tip card beside its spotlight stands clear of the Goal strip (clarity fix 8aw: it covered most of it in landscape)
    await new Promise(r => setTimeout(r, 400));
    const cc = document.querySelector('.coachcard'), gl = document.getElementById('goal');
    if (cc && gl && !gl.hidden && cc.offsetParent !== null) { const a = cc.getBoundingClientRect(), b = gl.getBoundingClientRect(); if (a.left < b.right && b.left < a.right && a.top < b.bottom - 1 && b.top < a.bottom) { const m = 'the Jammer tip card covers the Goal strip by ' + Math.round(b.bottom - a.top) + ' px'; setTimeout(() => { throw new Error(m); }); } }
    // its reach circle shows round the spotlit Jammer while the tip is open (clarity fix 8bd item 3)
    const tg = CG.coach.target(), sl = CG.town.selection;
    if (CG.coach.current === 'jammer' && !(tg && sl.target && sl.target.foe === tg.foe && sl.range.visible && sl.jamReach > 0)) setTimeout(() => { throw new Error('the Jammer tip shows no reach circle round its Jammer'); });
    // and only the circle: the spotlight box marks the Jammer, so no gold ring or glow stacks on it (Marks theme 2, 8bh item 4)
    if (CG.coach.current === 'jammer' && (sl.ring.visible || sl.glow.visible)) setTimeout(() => { throw new Error('the Jammer tip stacks the selection ring on its spotlit Jammer'); });
    // and the tip's slide keeps that circle clear of the goods strip (8bh item 4: in landscape it ran under the strip)
    if (CG.coach.current === 'jammer') {
      const { JAM } = await import(new URL('src/data/foes.js', location.href).href), gs = document.getElementById('goodsStrip'), gr = gs && !gs.hidden ? gs.getBoundingClientRect() : null, g = sl.group.position;
      let under = 0;
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, p = CG.town.projectPoint(g.x + Math.cos(a) * JAM.reach, .05, g.z + Math.sin(a) * JAM.reach); if (p && gr && p.x > gr.left + 2 && p.x < gr.right - 2 && p.y > gr.top + 2 && p.y < gr.bottom - 2) under++; }
      if (under) setTimeout(() => { throw new Error('the Jammer tip\'s reach circle runs under the goods strip at ' + under + ' of 8 points'); });
    }
  }],
  ['radium-jam-card', async () => {
    CG.coach.dismiss(); CG.coach.wake(false); const f = CG.game.town.waves.foes.find(x => x.kind === 'jammer' && x.hp > 0); if (f) CG.play.openFoe(f.id);
    // a selected Jammer draws how far its pulse reaches (clarity fix 8aw), seen on the selection itself
    await new Promise(r => setTimeout(r, 300));
    const sel = CG.town.selection, { JAM } = await import(new URL('src/data/foes.js', location.href).href);
    if (f && !(sel && sel.range.visible && Math.abs(sel.range.scale.x - JAM.reach) < 1e-6 && sel.jamReach === JAM.reach)) setTimeout(() => { throw new Error('a selected Jammer shows no reach circle'); });
    // and the map keeps that circle in view, clear of the card and the goods strip, as a tower's (clarity fix 8bd item 2:
    // it ran under both). Read after the map has had time to slide
    await new Promise(r => setTimeout(r, 1500));
    const card = document.getElementById('card').getBoundingClientRect(), gs = document.getElementById('goodsStrip'), gr = gs && !gs.hidden ? gs.getBoundingClientRect() : null, g = sel.group.position;
    const under = [];
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, p = CG.town.projectPoint(g.x + Math.cos(a) * JAM.reach, .05, g.z + Math.sin(a) * JAM.reach); if (!p) continue; const inR = r => r && p.x > r.left + 2 && p.x < r.right - 2 && p.y > r.top + 2 && p.y < r.bottom - 2; if (inR(card) || inR(gr)) under.push(i); }
    if (f && under.length) { const m = 'the circle of the selected Jammer runs under its card or the goods strip at ' + under.length + ' of 8 points'; setTimeout(() => { throw new Error(m); }); }
  }],
  ['radium-jam', async () => {
    const t = CG.game.town, j = t.waves.foes.find(x => x.kind === 'jammer' && x.hp > 0);
    CG.play.close(); if (!j) return;
    // the first pulse picks the tower whose card opens; once the view has slid, the Jammer stands where it sent that
    // pulse and sends the next, the ring in the picture, so the open tower lies inside it (Marks theme 3 item 2: a ring
    // sent a second later, after the Jammer walked on, left the jammed Crossbow outside it)
    const pulse = cd => new Promise(res => { const off = CG.game.bus.on('jam', e => { if (e.foe === j.id) { off(); res(e); } }); j.jamCd = cd; setTimeout(() => { off(); res(null); }, 3000); });
    const first = await pulse(.3); if (!first || !first.spots.length) { setTimeout(() => { throw new Error('the Jammer sent no pulse that stopped a tower'); }); return; }
    // the stopped tower nearest the Jammer, so a step it walks before the next pulse leaves it well inside the reach
    const sp = t.def.board.spots, d = i => Math.hypot(sp[i][0] - first.at[0], sp[i][1] - first.at[1]);
    const s0 = j.s, spot = [...first.spots].sort((a, b) => d(a) - d(b))[0];
    j.jamCd = 99; CG.play.openSpot(spot); await new Promise(r => setTimeout(r, 1200));
    j.s = s0; const again = await pulse(.02);
    if (!again || !again.spots.includes(spot)) setTimeout(() => { throw new Error('the pulse in the picture did not reach the open tower'); });
    j.jamCd = 99;
  }],
  // the steam giant (Radium part 2c), Radium's boss from wave 20: its card the first time, the giant on the road in its
  // plates with its bar, then past half health with its plates off and steam from its stack
  ['radium-giant-intro', async () => {
    CG.play.close(); const t = CG.game.town; t.wave = 19; t.bestWave = Math.max(t.bestWave || 0, 18);
    Object.assign(t.waves, { phase: 'break', timer: 999, hold: false, queue: [], foes: [] });
    const { EXPLAINERS } = await import(new URL('src/data/explainers.js', location.href).href), seen = CG.game.shared.seen;
    for (const e of EXPLAINERS) seen[e.id] = e.id !== 'radium-boss'; delete seen['radium-boss']; CG.game.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'radium-boss'; i++) await new Promise(r => setTimeout(r, 100));
  }],
  ['radium-giant', async () => {
    CG.coach.dismiss(); CG.coach.wake(false);
    const t = CG.game.town, D = await import(new URL('src/core/defense.js', location.href).href); CG.town.rig.reset(); t.wave = 20; t.bestWave = Math.max(t.bestWave || 0, 19);
    Object.assign(t.waves, { phase: 'wave', timer: 999, queue: [], foes: [] });
    const road = D.lanesOf(t)[0], max = D.wavesOf(t).hp(20) * 400;
    const p = { id: 9500, kind: 'giant', lane: 0, hp: max * .8, max, s: road.length * .6, slow: 0, slowT: 0, frozenT: 0, poison: 0, poisonT: 0, rot: 0, eat: 0, brittle: 0 };
    t.waves.foes.push(p); window.__giant = p; await new Promise(r => setTimeout(r, 900));
  }],
  ['radium-giant-vent', async () => { const p = window.__giant; if (p) p.hp = p.max * .44; await new Promise(r => setTimeout(r, 1800)); }],
  // Glowrock, Radium's outpost (part 3), as Tar Seep's: its card on the map, the flight there with its welcome card,
  // the camp, and its cracked glowing rock face with the dust before a wave. Last, so the Radium shots above are as before.
  ['glowrock-map', async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms)); const p = window.__giant; if (p) { CG.game.towns.radium.waves.foes = []; }
    CG.coach.dismiss(); CG.play.close(); CG.openMap(); for (let i = 0; i < 40 && !(CG.map && CG.map.frames > 5); i++) await wait(100); CG.mapui.openSite('glowrock');
  }],
  ['glowrock-intro', async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    CG.flyTo('glowrock'); for (let i = 0; i < 80 && !(CG.town && CG.game.active === 'glowrock' && CG.town.frames > 5); i++) await wait(100);
    delete CG.game.shared.seen['gc-welcome']; CG.game.cardAt = null; CG.coach.wake();
    for (let i = 0; i < 60 && CG.coach.current !== 'gc-welcome'; i++) await wait(100);
  }],
  ['glowrock', () => { CG.coach.dismiss(); CG.coach.wake(false); CG.town.rig.reset(); }],
  // Radium's entry view (the camera at the mouth): Tar Seep's put the cracked face at the back under the top bar
  ['glowrock-entry', () => { const t = CG.game.town, r = CG.town.rig, B = t.def.board, v = { x: B.entrance.mouth[0], z: .2, yaw: 0, pitch: .5, dist: 10.5 }; Object.assign(r.t, v); Object.assign(r.c, v); Object.assign(t.waves, { phase: 'break', timer: 4.5, hold: false, queue: [], foes: [] }); }],
  // the Capital's card opened while its label has the gold dot (theme 3a: the dot was never explained, glowrock-map): the
  // tab that wants the player carries the same dot. Last, so the shots above are as before. Fails with no dot on the
  // label (the scene's state) or none on a tab.
  ['radium-capital', async () => {
    const wait = ms => new Promise(r => setTimeout(r, ms));
    CG.coach.dismiss(); CG.play.close(); CG.openMap(); for (let i = 0; i < 40 && !(CG.map && CG.map.frames > 5); i++) await wait(100); CG.mapui.openSite('capital'); await wait(400);
    const lab = document.querySelector('#mapBadges [data-site="capital"]');
    if (!lab || !lab.classList.contains('dot')) window.__tipMiss = 'no gold dot on the Capital label';
    else if (!document.querySelector('#mapCard .captabs .btn.dot')) window.__tipMiss = 'no tab with a dot on the Capital card';
  }],
];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ONLY = process.argv[3]; // optional: only this run (gulch, outpost, pioneer, badges, ridge, falls, mesa, conv or radium)

fs.mkdirSync(dir, { recursive: true });
const srv = await start(0), b = await chromium.launch(), wrote = [], errs = [];
/* Each shot also records where the wave bar sits: the top-left block (place, wave bar, Pause, goal) never moves from
   screen to screen at one size (review of 2026.11.20-11: it sat 20 to 45 px lower beside a taller side column). */
const waveTops = {};
/* A map shot holds the game (a hold of its own, so no Paused banner) from just before its picture until its checks end,
   so the picture and every check read one state: a place's label follows whether it is fighting, and a wave that
   started or ended between the picture and the label check gave a different verdict from run to run (clarity fix 8al) */
async function shot(pg, f, size) {
  const froze = await pg.evaluate(() => !!(window.CG && CG.map && CG.mapui && document.querySelector('.mapui')) && (CG.map.pause('shots', true), true));
  // the labels' search runs again from its own result each frame until it settles at the held state (trialStep, the placer
  // box of 2026.12.03): the shot waits for that, so it never shows a search halfway, and fails when it never settles
  if (froze) {
    let settled = false;
    for (let i = 0; i < 60 && !settled; i++) { await sleep(100); settled = await pg.evaluate(() => !window.CG || !CG.mapui || !CG.mapui.searches || CG.mapui.searches().settled); }
    if (!settled) errs.push(size + ': ' + path.basename(f) + ' map labels never settled in 6 sec ' + JSON.stringify(await pg.evaluate(() => CG.mapui && CG.mapui.searches && CG.mapui.searches())));
    await sleep(250);
  }
  try { await shotNow(pg, f, size); } finally { if (froze) await pg.evaluate(() => CG.map && CG.map.pause('shots', false)).catch(() => {}); }
}
async function shotNow(pg, f, size) {
  await pg.screenshot({ path: f }); wrote.push(f);
  const top = await pg.evaluate(() => { const w = document.getElementById('wave'), r = w && w.getBoundingClientRect(); return r && r.height > 0 && getComputedStyle(w).visibility !== 'hidden' ? Math.round(r.top) : null; });
  if (top !== null) (waveTops[size] ||= []).push([path.basename(f), top]);
  // every red dot on a button or a map label sits whole on its corner and on the screen: the back button's dot sat inside
  // it, since the button clipped its name (clarity fix 8aj). Read from the dot's own box, worked out from its style
  const dots = await pg.evaluate(() => {
    const out = [];
    for (const n of document.querySelectorAll('.btn.dot, .mapbadge.dot')) {
      const r = n.getBoundingClientRect(); if (!r.width || n.closest('[hidden]')) continue;
      const cs = getComputedStyle(n), d = getComputedStyle(n, '::after');
      if (d.content === 'none' || d.display === 'none') continue;
      const w = parseFloat(d.width), h = parseFloat(d.height), pr = r.right - parseFloat(cs.borderRightWidth), pt = r.top + parseFloat(cs.borderTopWidth);
      const box = { l: pr - parseFloat(d.right) - w, t: pt + parseFloat(d.top), r: pr - parseFloat(d.right), b: pt + parseFloat(d.top) + h };
      const cx = (box.l + box.r) / 2, cy = (box.t + box.b) / 2, name = n.id || n.dataset.site || n.textContent.trim().slice(0, 12);
      if (Math.abs(cx - r.right) > 4 || Math.abs(cy - r.top) > 4) out.push(name + ' dot off its corner (' + Math.round(cx - r.right) + ',' + Math.round(cy - r.top) + ')');
      else if (cs.overflow !== 'visible') out.push(name + ' clips its dot');
      else if (box.t < -.5 || box.r > innerWidth + .5) out.push(name + ' dot off the screen');
      // a map label's dot never lies on its own text, read with the dot's border (clarity fix 8av item 2: it covered the
      // last digit of "Wave in 0:05"); 1.5 px of slack, since a text box is taller than its letters and a dot is round
      if (n.classList.contains('mapbadge')) {
        const bw = parseFloat(d.borderTopWidth) || 0, db = { l: box.l - 2 * bw + 1.5, t: box.t + 1.5, r: box.r - 1.5, b: box.b + 2 * bw - 1.5 }; // top and right place the border box
        const tw = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
        for (let tn = tw.nextNode(); tn; tn = tw.nextNode()) {
          if (!tn.textContent.trim() || tn.parentElement.closest('[hidden]') || tn.parentElement.offsetParent === null) continue;
          const rg = document.createRange(); rg.selectNodeContents(tn);
          for (const q of rg.getClientRects()) if (q.width && q.left < db.r && q.right > db.l && q.top < db.b && q.bottom > db.t) { out.push(name + ' dot over its text "' + tn.textContent.trim().slice(0, 14) + '"'); break; }
        }
      }
    }
    return out.join(', ');
  });
  if (dots) errs.push(size + ': ' + path.basename(f) + ' red dots: ' + dots);
  // the map card stops at a line's edge above its pinned Play, and shades the bar while more lies below (clarity fix 8ai:
  // in landscape the town card's last line sat half under Play with nothing to say there was more)
  const foot = await pg.evaluate(() => {
    const c = document.querySelector('#mapCard:not([hidden])'), pin = c && c.querySelector(':scope > .row:has(> #mapPlay, > #mapFound)');
    if (!pin || c.scrollTop > 2 || c.scrollHeight - c.clientHeight <= 4) return '';
    const p = pin.getBoundingClientRect(), cut = [...c.children].filter(n => n !== pin && n.getClientRects().length).find(n => { const r = n.getBoundingClientRect(); return r.top < p.top - 1 && r.bottom > p.top + 3; });
    if (cut) return '"' + cut.textContent.slice(0, 30) + '" half under Play';
    return c.classList.contains('morepin') ? '' : 'more below Play with no shade';
  });
  if (foot) errs.push(size + ': ' + path.basename(f) + ' the map card foot: ' + foot);
  // a tower or building card stops at a line's edge, above its pinned price bar or at its own foot (clarity fix 8af: in
  // landscape the Boiler Shop's last line sat half under Upgrade, and a fork card's Blast row ran under its foot). Read
  // from each line of text or control, never a block that holds several, which is why the trim missed them. At the foot
  // of a card with no pinned bar, a row that holds an action (Choose, Build) is left to the shade: the trim never hides
  // an action to clear a line (ACTION in src/ui/cardfoot.js)
  const cardCut = await pg.evaluate(() => {
    const c = document.querySelector('#card:not([hidden])');
    if (!c || c.scrollTop > 2 || c.scrollHeight - c.clientHeight <= 4) return '';
    const pin = c.querySelector(':scope > .buybar:not(.pathbar), :scope > .row:has(> #buy)'), cr = c.getBoundingClientRect();
    // the foot of a card with no pinned bar (an upgrade pick) too, since clarity fix 8an found why its trim missed: a
    // tappable stat row is a button whose label and number are lines of their own that fit, while its box ran under
    // the foot, so a button counts as one line here and in lineBoxes
    const edge = pin ? pin.getBoundingClientRect().top : cr.bottom - parseFloat(getComputedStyle(c).borderBottomWidth), out = []; // and its 10 px shade (SHADE)
    const walk = n => { for (const k of n.children) { if (k === pin) continue; const cs = getComputedStyle(k); if (cs.display === 'contents') { walk(k); continue; } if (!k.getClientRects().length) continue; if (cs.visibility === 'hidden' || cs.position === 'absolute') continue; const kids = [...k.children]; if (!kids.length || (!pin && k.matches('button, .switch')) || kids.every(x => getComputedStyle(x).display.startsWith('inline'))) { const r = k.getBoundingClientRect(); const act = !pin && k.closest('.option, .row'); if ((k.textContent.trim() || k.matches('button, .switch')) && r.top < edge - 3 && r.bottom > edge - 10 + 3 && !(act && act.querySelector('button.btn'))) out.push(k.textContent.trim().slice(0, 30)); } else walk(k); } };
    walk(c);
    return out.length ? '"' + out[0] + '" half under its ' + (pin ? 'price bar' : 'foot') + ' or its shade' : '';
  });
  if (cardCut) errs.push(size + ': ' + path.basename(f) + ' the card foot: ' + cardCut);
  // facts that disagree on one screen (Evaluation 3 fix 3b), read from the drawn page by themselves: (1) the Menu's
  // badges never list the Gulch opened beside its bandit wagon "Not yet" (the Gulch opens only once it falls), and (5)
  // To arms' coins lost in its seconds are never more than the top bar's income for as long (counts read with their
  // suffix, rule 46: "About 11.6K coins" beside +1.1/s)
  const disagree = await pg.evaluate(nm => {
    const out = [], got = id => { const c = document.querySelector('#badgeList [data-badge="' + id + '"]'); return c ? c.classList.contains('got') : null; };
    if (got('town:gulch') === true && got('boss:bandits') === false) out.push('the Badges list has Copper Gulch opened and the bandit wagon not yet');
    // the suffix sits on the digits ("11.6K"), never the word after them ("0.17 coins" read as a suffix on the first run)
    const num = s => { const m = /([0-9][0-9.,]*)(Qa|Qi|K|M|B|T)?/.exec(s || ''); if (!m) return NaN; const k = { K: 1e3, M: 1e6, B: 1e9, T: 1e12, Qa: 1e15, Qi: 1e18 }[m[2]] || 1; return parseFloat(m[1].replace(/,/g, '')) * k; };
    const lostRow = [...document.querySelectorAll('.sheet:not([hidden]) .explain > div')].find(r => r.firstChild && r.firstChild.textContent === 'Income lost');
    const inc = document.querySelector('#coins .inc'), secs = [...document.querySelectorAll('.sheet:not([hidden]) .explain > div')].find(r => r.firstChild && r.firstChild.textContent === 'They fight for');
    if (lostRow && inc && secs) {
      const sm = /([0-9]+)\s*(sec|min)/.exec(secs.lastChild.textContent), s = sm ? +sm[1] * (sm[2] === 'min' ? 60 : 1) : NaN;
      const lost = num(lostRow.lastChild.textContent), per = num(inc.textContent.replace('+', ''));
      if (!(lost >= 0 && per >= 0 && s > 0)) out.push('To arms numbers unread (' + lostRow.lastChild.textContent + ', ' + inc.textContent + ', ' + secs.lastChild.textContent + ')');
      else if (lost > per * s * 1.1 + 1) out.push('To arms loses ' + lostRow.lastChild.textContent + ' in ' + secs.lastChild.textContent + ' beside ' + inc.textContent);
    } else if (/^arms-(phone|land|desk)\.png$/.test(nm)) out.push('the To arms rows were not found to read');
    return out.join(', ');
  }, path.basename(f));
  if (disagree) errs.push(size + ': ' + path.basename(f) + ' facts disagree: ' + disagree);
  // a breakdown's row is never left half under the card's title (Words theme 2 part 1b, 8bg item 1: "216 a hit" sliced in
  // why-old-land, which the foot check above skips since the card is scrolled)
  const headCut = await pg.evaluate(() => {
    const c = document.querySelector('#card:not([hidden])'), h = c && c.querySelector(':scope > .cardhead'), r = c && c.querySelector('[data-why][aria-expanded="true"]');
    if (!h || !r) return '';
    const roof = h.getBoundingClientRect().bottom, q = r.getBoundingClientRect();
    return q.top < roof - 1 && q.bottom > roof + 1 ? '"' + r.textContent.trim().slice(0, 30) + '" half under the card title' : '';
  });
  if (headCut) errs.push(size + ': ' + path.basename(f) + ' the card head: ' + headCut);
  // no good's row stops half under the Goods sheet's pinned Stock for towers box (clarity fix 8ak: ridge-stall's top row
  // had its name under the box and its Sell spare cut)
  const sheetCut = await pg.evaluate(() => {
    const body = document.querySelector('#sheet .sheetbody'), pin = body && body.querySelector(':scope > .stockrow');
    if (!pin || getComputedStyle(pin).position !== 'sticky') return '';
    const p = pin.getBoundingClientRect().bottom;
    const cut = [...body.querySelectorAll('.goods > .option')].filter(n => n.getClientRects().length).find(n => { const r = n.getBoundingClientRect(); return r.top < p - 3 && r.bottom > p + 3; });
    return cut ? '"' + cut.textContent.trim().slice(0, 30) + '" half under Stock for towers' : '';
  });
  if (sheetCut) errs.push(size + ': ' + path.basename(f) + ' the Goods sheet: ' + sheetCut);
  // a goal's tag names a building the player can see: the building's point is never under a top bar button (clarity fix
  // 8p: in landscape the Mesa's Oil Derrick sat under the goal strip and its tag pointed at an empty plot)
  const hid = await pg.evaluate(() => {
    const t = document.querySelector('.tags .tag.goaltag:not([hidden])'), id = t && t.dataset.plot, p = id && CG.town && CG.town.project(id);
    if (!p || p.x < 0 || p.x > innerWidth) return '';
    const under = [...document.querySelectorAll('.hudleft .place > *, .hudleft > .wave, .hudleft .hudrow > *, .hudleft > .goal, .hudright .coins, .hudright .side > *')]
      .filter(n => !n.hidden && n.offsetParent !== null).find(n => { const b = n.getBoundingClientRect(); return p.x > b.left && p.x < b.right && p.y > b.top && p.y < b.bottom; });
    return under ? id + ' under ' + (under.id || under.className) : '';
  });
  if (hid) errs.push(size + ': ' + path.basename(f) + ' the goal names ' + hid);
  // the goal's ring on a pad is never the selection's gold (Marks theme 3 item 1: the goal's tower read as selected with
  // no card open, ridge-towers-phone), and while the goal's mark lies on a button no other button of the top bar shines
  // gold (item 3: Perks gold beside "Tap Map" in falls-built-phone). Read off the drawn colors and boxes alone
  // Evaluation 3 fix 3a items 2 and 3: the same with no mark on a button, while a card or sheet hides it (Research 0:01
  // and To arms in gold beside "Tap Map", why-tower, orders) or while it lies on a pad (Resume waves in gold above the
  // ring on a tower, wall-strip). What the goal names is read from the core's goal (goalNow), not from the page's mark
  const loudOther = await pg.evaluate(async () => {
    const m = document.getElementById('goalMark'), g = document.getElementById('goal'), coach = document.getElementById('coach');
    const rgb = c => (c.match(/[0-9.]+/g) || []).slice(0, 3).map(Number), gold = c => [[255, 211, 106], [240, 193, 74]].some(g => Math.hypot(...rgb(c).map((x, i) => x - g[i])) < 60);
    // Polish judgment part 2b: a tip card's spotlight leads the same way, nothing in the top bar shines gold beside the
    // thing it names but that thing and Pause (retry-tip: the held Resume waves in gold beside the spotlight on Auto)
    if (coach && !coach.hidden) {
      const tg = CG.coach && CG.coach.target && CG.coach.target();
      if (!tg || !CG.play) return '';
      const tb = [...document.querySelectorAll('.hud .btn')].filter(n => n.offsetParent !== null && !n.hidden), named = typeof tg.el === 'string' ? tb.find(n => n.matches(tg.el)) : null;
      const loud = tb.filter(n => n !== named && n.id !== 'pauseBtn' && gold(getComputedStyle(n).backgroundColor));
      return loud.length ? loud.map(n => '"' + n.textContent.trim().slice(0, 14) + '"').join(', ') + ' shine gold beside the tip card\'s spotlight (' + CG.coach.current + ')' : '';
    }
    if (!g || g.hidden || g.classList.contains('done') || !CG.game || !CG.play) return '';
    const ms = m && !m.hidden ? getComputedStyle(m) : null, mb = ms ? m.getBoundingClientRect() : null;
    if (ms && mb.width && ms.borderTopLeftRadius.startsWith('50') && gold(ms.borderTopColor)) return 'the goal ring on its pad is the selection gold';
    const btns = [...document.querySelectorAll('.hud .btn')].filter(n => n.offsetParent !== null && !n.hidden);
    // the button the mark lies on: the mark is the button's box grown 2 px each side
    const onMark = mb && btns.find(n => { const b = n.getBoundingClientRect(); return Math.abs(b.left - 2 - mb.left) < 3 && Math.abs(b.top - 2 - mb.top) < 3 && Math.abs(b.width + 4 - mb.width) < 3; });
    // with no mark on a button: the top bar button the core's goal names, if any (a goal on a pad or a lot names none)
    const G = await import('./src/core/goals.js'), now = G.goalNow(CG.game), at = now && now.at ? now.at(G.goalContext(CG.game, CG.game.town)) || {} : {};
    const named = !onMark && typeof at.el === 'string' ? btns.find(n => n.matches(at.el)) : null;
    const on = onMark || named || null;
    // a switch the player pressed (Pause) keeps its look
    const loud = btns.filter(n => n !== on && n.id !== 'pauseBtn' && gold(getComputedStyle(n).backgroundColor));
    const said = (now && now.text || '').slice(0, 30);
    if (!onMark) return loud.length ? loud.map(n => '"' + n.textContent.trim().slice(0, 14) + '"').join(', ') + ' shine gold beside the goal "' + said + '"' : '';
    // the goal's button is filled light, the brightest in the bar, unless it is a switch with its own look (Marks theme
    // 4 item 1: a thin dashed outline on Call now lost to the red dot on Goods in goal-phone)
    const lum = c => { const [r, g, b] = rgb(c); return .3 * r + .59 * g + .11 * b; }, onBg = getComputedStyle(on).backgroundColor;
    if (!gold(onBg) && on.getAttribute('aria-pressed') !== 'true' && lum(onBg) < 200) return 'the goal\'s button "' + on.textContent.trim().slice(0, 14) + '" is not filled';
    return loud.length ? loud.map(n => '"' + n.textContent.trim().slice(0, 14) + '"').join(', ') + ' shine gold beside the goal on "' + on.textContent.trim().slice(0, 14) + '"' : '';
  });
  if (loudOther) errs.push(size + ': ' + path.basename(f) + ' ' + loudOther);
  // the lot or building the goal names shows its name on the board while the goal's mark is off, under another card or
  // sheet too (Evaluation 3 fix 3a item 1: "Tap the Sawmill lot" beside three alike Build pills, path, pit, foreman).
  // The lot comes from the core's goal; its tag may hide only where the page draws something over its point
  const lotMiss = await pg.evaluate(async () => {
    const g = document.getElementById('goal'), coach = document.getElementById('coach');
    if (!g || g.hidden || g.classList.contains('done') || (coach && !coach.hidden) || !CG.game || !CG.play || !CG.town || !CG.town.project) return '';
    const G = await import('./src/core/goals.js'), { BUILDINGS } = await import('./src/data/buildings.js');
    const now = G.goalNow(CG.game), at = now && now.at ? now.at(G.goalContext(CG.game, CG.game.town)) || {} : {}, id = at.plot;
    if (!id || !BUILDINGS[id] || CG.play.current() === id) return '';
    const t = document.querySelector('.tags .tag[data-plot="' + id + '"]'), name = BUILDINGS[id].name;
    // shown with its name: under an open card it is the brightest thing near it, filled in the goal's white (fix 3j part
    // 2 item 5: a dark "Sawmill · Build" beside the card's orange Upgrade and the gold selection ring, foreman)
    if (t && !t.hidden && t.textContent.replace(/\s+/g, ' ').includes(name)) {
      const card = document.querySelector('#card:not([hidden])'), mk = document.getElementById('goalMark');
      if (!card || (mk && !mk.hidden && mk.getBoundingClientRect().width)) return '';
      const [r, gr, b] = (getComputedStyle(t).backgroundColor.match(/[0-9.]+/g) || []).map(Number);
      const lum = .3 * r + .59 * gr + .11 * b;
      return lum >= 200 ? '' : 'the goal names the ' + name + ' under an open card and its tag is not filled (' + Math.round(lum) + ')';
    }
    const p = CG.town.project(id); if (!p) return '';
    // drawn over its point: the side buttons, the goods strip, an open card or sheet. Never the top left bar: the tag sits
    // below it, the card open or not (fix 3j part 2's read, foreman-land: the Sawmill lot under the goal strip)
    // An open card or sheet excuses only a lot under it: beside its edge the tag slides clear (path-land, 2026.12.11-5:
    // the Sawmill lot 44 px left of the Mortar card hid its tag, past the 30 px this excuse once gave every box, rule 50)
    const over = [...document.querySelectorAll('.hudright > *, .hudright .side > *, #goodsStrip, #card:not([hidden]), #sheet')]
      .filter(n => !n.hidden && n.offsetParent !== null).some(n => { const b = n.getBoundingClientRect(), m = n.id === 'card' || n.id === 'sheet' ? 0 : 30; return p.x > b.left - m && p.x < b.right + m && p.y > b.top - m && p.y < b.bottom + m; });
    if (over) return '';
    // beside the selected tower its tag would touch the selection, which stays clear while its card is open (Selection is
    // unmistakable); fix 3a's probe printed the Sawmill lot 7-11 px from the Cannon's box in fork-cannon, fork-big and
    // rockets at land. A tag's half width (about 60 px) beside the box, and up to a tag's height below it
    const sb = CG.play.selBox && CG.play.selBox();
    if (sb && p.x > sb.l - 60 && p.x < sb.r + 60 && p.y > sb.t && p.y < sb.b + 34) return '';
    // off the screen while the open card names it as a button that opens its lot, whole and on top (fix 3g item 4: the
    // selected tower's slide out from under its card put the Sawmill lot past the left edge of land in fork-land, read
    // red in some runs and green in others, the lot standing a few pixels either side of the top bar's reach above)
    const go = document.querySelector('#card:not([hidden]) .goto[data-plot="' + id + '"]'), gb = go && go.getBoundingClientRect();
    const gHit = gb && gb.width && document.elementFromPoint(gb.left + gb.width / 2, gb.top + gb.height / 2);
    if ((p.x < 0 || p.x > innerWidth || p.y < 0 || p.y > innerHeight) && gHit && (gHit === go || go.contains(gHit))) { window.__shotNote = 'the goal lot stands off the screen at ' + Math.round(p.x) + ',' + Math.round(p.y) + ', named on the card'; return ''; }
    // what could have hidden it, printed with the miss: its point, the card's box and the selected tower's box
    const c = document.querySelector('#card:not([hidden])'), cb = c && c.getBoundingClientRect(), r = v => Math.round(v);
    return 'the goal names the ' + name + ' and its tag reads "' + (t && !t.hidden ? t.textContent.trim() : 'nothing') + '" (point ' + r(p.x) + ',' + r(p.y) + (cb ? ' card ' + r(cb.left) + ',' + r(cb.top) + '-' + r(cb.right) + ',' + r(cb.bottom) : '') + (sb ? ' selected ' + JSON.stringify(sb, (k, v) => typeof v === 'number' ? r(v) : v) : '') + (t ? ' tag ' + t.offsetWidth + 'x' + t.offsetHeight : '') + ')';
  });
  if (lotMiss) errs.push(size + ': ' + path.basename(f) + ' ' + lotMiss);
  // with a card open, the lot the goal names wears the goal's cream square on its ground, and its plot is seen: at least 9
  // of 25 points over it clear of every bar, card and strip and on screen (the goal lot fix, 2026-12-12: path-land's lot
  // under the goal strip and the card's edge, fork-land's off the screen's left edge, every lot alike on a phone). A lot
  // the view could not bring clear while the selection stays clear of its card is allowed, by the camera's own word
  // (`rig.alsoMoved.none`), and printed as a note
  const lotSeen = await pg.evaluate(async () => {
    const g = document.getElementById('goal'), coach = document.getElementById('coach'), card = document.querySelector('#card:not([hidden])');
    if (!card || !g || g.hidden || g.classList.contains('done') || (coach && !coach.hidden) || !CG.game || !CG.play || !CG.town || !CG.town.projectPoint || document.documentElement.classList.contains('flat')) return '';
    const G = await import('./src/core/goals.js');
    const now = G.goalNow(CG.game), at = now && now.at ? now.at(G.goalContext(CG.game, CG.game.town)) || {} : {}, id = at.plot;
    if (!id || CG.play.current() === id) return '';
    if (CG.town.goalLot !== id) return 'the goal names the ' + id + ' lot and its ground has no goal square (' + CG.town.goalLot + ')';
    const [x, z] = CG.game.town.def.board.plots[id];
    const covers = [...document.querySelectorAll('.hudleft > *, .hudright > *, .hudright .side > *, #goal, #goodsStrip, #card:not([hidden]), #sheet')].filter(n => !n.hidden && n.offsetParent !== null).map(n => n.getBoundingClientRect());
    let clear = 0;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
      const q = CG.town.projectPoint(x - 1 + i / 2, 0, z - 1 + j / 2);
      if (q && q.x > 0 && q.y > 0 && q.x < innerWidth && q.y < innerHeight && !covers.some(b => q.x > b.left && q.x < b.right && q.y > b.top && q.y < b.bottom)) clear++;
    }
    if (clear >= 9) return '';
    const m = CG.town.rig && CG.town.rig.alsoMoved;
    if (m && m.none && String(m.key).endsWith('|' + id)) { window.__shotNote = 'the goal lot ' + id + ' shows ' + clear + ' of 25 points, and the view found no slide that keeps the selection clear'; return ''; }
    return 'the goal names the ' + id + ' lot and ' + clear + ' of 25 points of its plot are seen (slide ' + JSON.stringify(m || null) + ')';
  });
  if (lotSeen) errs.push(size + ': ' + path.basename(f) + ' ' + lotSeen);
  // a toast that says to tap a place on the map has that place's label on screen and on top at its middle, not under an
  // open card (Evaluation 3 fix 3g item 2: "Tap Thunder Mesa to see what happened." while the Laws card covered it)
  const tapPlace = await pg.evaluate(() => {
    if (!window.CG || !CG.map) return '';
    for (const t of document.querySelectorAll('.toast:not(.out)')) {
      const m = t.textContent.match(/Tap\s(.+?)\sto\ssee\swhat\shappened/); if (!m || /^this\smessage$/.test(m[1])) continue;
      const name = m[1].replace(/\s+/g, ' '), b = [...document.querySelectorAll('.mapbadge')].find(x => !x.hidden && x.offsetParent !== null && x.textContent.replace(/\s+/g, ' ').includes(name));
      if (!b) return '"' + name + '" has no label on screen';
      const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(r.height / 2, 10));
      if (r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight || !(hit === b || b.contains(hit))) return '"' + name + '" label is ' + (getComputedStyle(b).visibility === 'hidden' ? 'hidden' : 'under ' + (hit ? (hit.closest('#mapCard') ? 'the open card' : hit.className || hit.tagName) : 'the screen edge'));
    }
    return '';
  });
  // a line about hiring a foreman never shows without its Hire foreman button (fix 3g item 3: the line stood last above a
  // phone card's fold in ridge-stall-card, the button under it): both on top at their middles, or neither
  const hireMiss = await pg.evaluate(() => {
    const c = document.querySelector('#card:not([hidden])'), h = c && c.querySelector('#hireForeman');
    if (!h) return '';
    const top = n => { const r = n.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) return false; const x = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!x && (x === n || n.contains(x)); };
    const line = [...c.querySelectorAll('p')].find(p => /foreman/i.test(p.textContent));
    return line && top(line) && !top(h) ? '"' + line.textContent.trim().slice(0, 40) + '" shows and Hire foreman does not' : '';
  });
  if (hireMiss) errs.push(size + ': ' + path.basename(f) + ' ' + hireMiss);
  if (tapPlace) errs.push(size + ': ' + path.basename(f) + ' a toast says to tap a place but its ' + tapPlace);
  // a goal that saves coins never shows +0/s beside it while the waves are held (fix 3a item 4: "Save coins to open Iron
  // Ridge. 4.00K / 15K" at +0/s in ridge-held, a Gulch built by hand that held every good for towers)
  const saveFlat = await pg.evaluate(() => {
    const g = document.getElementById('goal'), inc = document.querySelector('.hudright .coins .inc') || document.querySelector('.hudright .coins small');
    if (!g || g.hidden || g.classList.contains('done') || !inc || !/Save\s+coins/.test(g.textContent) || !/[0-9][0-9.]*[A-Za-z]*\s*\/\s*[0-9]/.test(g.textContent)) return ''; // "4.00K / 15K": a count may end in a suffix
    return /^\+0(\.0+)?\/s$/.test(inc.textContent.trim()) ? '"' + g.textContent.trim().slice(0, 40) + '" beside +0/s' : '';
  });
  if (saveFlat) errs.push(size + ': ' + path.basename(f) + ' ' + saveFlat);
  // while the strip asks for towers at a level, every tower in the open shows its level over its head (Marks theme 4
  // item 4: "Upgrade 5 towers to level 8. 0 / 5" with no level on any tower in ridge-towers). Read off what the page
  // hits just over each tower's top, from the view's own point (projectSpot), so a build with no pill reads red
  const lvMiss = await pg.evaluate(async () => {
    const g = document.getElementById('goal'); if (!g || g.hidden || g.classList.contains('done') || !CG.town || !CG.town.projectSpot) return '';
    // the core's own buy test, not the pill's state function, so a build whose pills never mark an upgrade reads red
    // (Marks theme 5: every pill a bare "1" in ridge-towers with every good there)
    const D = await import('./src/core/defense.js'), town = CG.game.town;
    // (the strip keeps a number on the line of its word with a no-break space, so the words are matched by \s)
    if (!/towers?\s+to\s+level\s+[0-9]+/i.test(g.textContent) && !/Crossbow,\s+then\s+tap\s+Upgrade|to\s+level\s+5\s+and\s+pick/.test(g.textContent)) return '';
    if (CG.play && CG.play.current()) return '';
    const out = [];
    // the bars' drawn parts (their columns take no touches, so a hit test sees through them): a tower under one is skipped
    const parts = [...document.querySelectorAll('.hudleft > *, .hudleft .place > *, .hudleft .hudrow > *, .hudright > *, .hudright .side > *, #goodsStrip')]
      .filter(n => !n.hidden && n.offsetParent !== null).map(n => n.getBoundingClientRect());
    for (const tw of CG.game.town.towers) {
      const p = CG.town.projectSpot(tw.spot); if (!p || p.x < 20 || p.x > innerWidth - 20 || p.y < 40 || p.y > innerHeight - 10) continue;
      if (parts.some(b => p.x + 20 > b.left && p.x - 20 < b.right && p.y - 36 < b.bottom && p.y + 4 > b.top)) continue;
      const n = document.elementFromPoint(p.x, p.y - 6); if (!n) continue;
      const tag = n.closest('.tag');
      if (!tag && (n.id === 'view' || n.closest('.tags'))) out.push('spot ' + tw.spot + ' level ' + tw.level + ' has no pill');
      else if (tag && tag.textContent.trim() !== String(tw.level)) out.push('spot ' + tw.spot + ' level ' + tw.level + ' wears "' + tag.textContent.trim().slice(0, 12) + '"');
      else if (tag) {
        // the drawn up mark (the pill's text's ::after) is there exactly when the upgrade can be bought
        const tl = tag.querySelector('.tl') || tag, a = getComputedStyle(tl, '::after'), drawn = a.content !== 'none' && a.display !== 'none' && parseFloat(a.width) > 0;
        const can = D.canPay(town, D.towerCost(town, tw.kind, tw.level));
        if (drawn !== can) out.push('spot ' + tw.spot + (can ? ' can be upgraded and has no up mark' : ' cannot be upgraded and wears an up mark'));
        window.__pillMarks = (window.__pillMarks || 0) + 1;
      }
    }
    return out.slice(0, 3).join('; ');
  });
  if (lvMiss) errs.push(size + ': ' + path.basename(f) + ' tower levels: ' + lvMiss);
  // rule 31: the check says it found the pills it judged, so a check that never looks cannot pass as green
  if (/ridge-towers/.test(f)) console.log(size + ': ' + path.basename(f) + ' pill marks read ' + (await pg.evaluate(() => { const n = window.__pillMarks || 0; window.__pillMarks = 0; return n; })));
  // a building's pill never lies on the selected tower, its pad's rim up to its top (clarity fix 8be item 1: a "10" on
  // the selected Tesla Coil's foot, inside its ring, read as the coil's level in fork-tesla, fork-sky and fork-ground)
  const onSel = await pg.evaluate(() => {
    // the box measured here, from the view alone (not the game's own selBox), so a build without the rule reads red
    const id = CG.play && CG.play.current(); if (!id || !id.startsWith('spot:') || !CG.town) return '';
    const i = +id.slice(5), sp = CG.game.town.def.board.spots[i], top = CG.town.projectSpot(i); if (!sp || !top) return '';
    const b = { l: top.x, r: top.x, t: top.y, b: top.y };
    // grown by 10 px after: a pill touching the tower reads as its level too (fresh-eyes read of 2026.12.03-5)
    for (let k = 0; k < 8; k++) { const q = CG.town.projectPoint(sp[0] + Math.cos(k * Math.PI / 4) * .72, .1, sp[1] + Math.sin(k * Math.PI / 4) * .72); if (q) { b.l = Math.min(b.l, q.x); b.r = Math.max(b.r, q.x); b.t = Math.min(b.t, q.y); b.b = Math.max(b.b, q.y); } }
    b.l -= 10; b.r += 10; b.t -= 10; b.b += 10;
    const on = [...document.querySelectorAll('.tags .tag:not([hidden]):not(.goaltag)')].find(n => { const r = n.getBoundingClientRect(); return r.width > 0 && r.left < b.r && r.right > b.l && r.top < b.b && r.bottom > b.t; });
    return on ? (on.dataset.plot || '?') + ' "' + on.textContent.trim() + '"' : '';
  });
  if (onSel) errs.push(size + ': ' + path.basename(f) + ' a pill on the selected tower: ' + onSel);
  // on the map, a label that is fighting or needs you never shows its name alone or hides (where its place is on screen
  // and clear of the card) while a quiet outpost's label shows in full (clarity fix 8ad: Iron Ridge's "Fighting" alone
  // beside Dry Creek's full label between raids; seen red on the build before the fix in map-states, map-raids and map-capital)
  const loud = await pg.evaluate(() => {
    if (!CG.mapui || !CG.mapui.labels || !document.querySelector('.mapui')) return '';
    // where it shows: the quiet full label lies in the room the louder one's full label would take, grown in place as
    // smoke's landscape room check does (8 px between), or, for a hidden one, within a full label's height of its place
    const L = Object.entries(CG.mapui.labels()), gap = (a, b) => Math.hypot(Math.max(0, a.l - b.r, b.l - a.r), Math.max(0, a.t - b.b, b.t - a.b));
    // every quieter rank, not only rank 0 (clarity fix 8av2: Tar Seep's "Waiting", rank 1, in full beside a small
    // fighting Iron Ridge in mesa-map-phone, which a check of rank 0 alone never saw)
    const full = L.filter(([, x]) => x.town && !x.open && x.label && !x.small);
    const out = [];
    for (const [id, x] of L) {
      if (!(x.rank >= 2 && x.owed && x.place && (x.hidden || x.small))) continue;
      const quiet = full.filter(([o, y]) => o !== id && (y.rank || 0) < x.rank);
      // a place that fills most of the screen is the one the camera is on (the Capital's close-up), and needs no label
      // (clarity fix 8ah: capital-city and capital-rise read as misses on the last release's build too)
      if ((x.place.r - x.place.l) * (x.place.b - x.place.t) > innerWidth * innerHeight * .6) continue;
      // a place that is fighting or needs you, on screen and clear of the card, always keeps a label (8ad: Iron Ridge
      // fighting had none on a phone with the Gulch's card open, and none at a desktop)
      if (x.hidden) { out.push(id + ' has no label'); continue; }
      let room = null;
      if (x.small) { const b = document.querySelector('.mapbadge[data-site="' + id + '"]'); b.classList.remove('small'); const q = b.getBoundingClientRect(); b.classList.add('small'); room = { l: q.left, t: q.top, r: q.right, b: q.bottom }; }
      for (const [o, y] of quiet) if (room ? gap(y.label, room) < 8 : gap(y.label, x.place) < 60) out.push(id + (x.hidden ? ' hidden' : ' small') + ' where ' + o + ' shows in full');
    }
    return out.join(', ');
  });
  // Places left with no room for any label: none since clarity fix 8al, which settles the trial where the frames draw it,
  // pins a quieter label to another side when a louder one has no spot, and holds the game for each map shot. The list
  // took shots that missed with a cause until then (map-retry-land, radium-sight-land, radium-map-land, falls-map-phone).
  // A miss fails; a shot named here with a cause is noted when it passes, to be taken off.
  const LEFT = {};
  if (loud) {
    const known = LEFT[path.basename(f)] || [], left = loud.split(', ').filter(x => !known.includes(x));
    if (left.length) errs.push(size + ': ' + path.basename(f) + ' map labels: ' + left.join(', '));
  }
  for (const k of LEFT[path.basename(f)] || []) if (!loud.split(', ').includes(k)) console.log('note: ' + path.basename(f) + ' ' + k + ' no longer, take it off LEFT');
  // a map label nearer another place than its own reads as that place's name (smoke measures it at the home view only;
  // clarity fix 8al (2): Thunder Mesa's cut by Iron Ridge in tarseep-map-land, Tar Seep's nearer Thunder Mesa in
  // mesa-map-desk). A note from 8al to 8au (16 to 22 shots a run), a gate since 8au, judged by each place's outline on
  // screen: by box, a label touched a turned board's empty corner; by outline, 21 of 22 were a label 2 px off its own
  // place and on another's (map-phone: Iron Ridge's on Pine Hollow's loop, read as swapped)
  const near = await pg.evaluate(() => (CG.mapui && CG.mapui.cover && document.querySelector('.mapui') ? CG.mapui.cover().near : []).join(', '));
  // A near label named here with a cause is noted, any other fails. Empty since clarity fix 8az: with its name alone the
  // Capital's label found a spot in falls-map-phone and radium-map-land, boxed in there since 8au
  // Left with a cause, in the open (2026.12.03-2): the locked Thunder Mesa's name, small, finds no spot clear of the Capital
  // between the Gulch and the Capital in landscape, and the trial leaves it on trouble on this placer and the last
  // release's alike (the captured map-land input replays the same on both); a locked name that reads as the Capital's
  // part is clarity fix 8bc item 1 (hiding it failed smoke's every-place-has-a-label check on the open map, 2026.12.03-3)
  // mesa-lost-tap-phone left Tar Seep here from fix 3g until Words theme 2 part 2c framed a short strip above a phone's
  // card with fewer places (focusOn in src/render/empire-view.js)
  const NEAR_LEFT = { 'map-land.png': ['mesa'], 'map-states-land.png': ['mesa'], 'map-states2-land.png': ['mesa'] };
  if (near) {
    const known = NEAR_LEFT[path.basename(f)] || [], left = near.split(', ').filter(x => !known.some(k => x.startsWith(k + ' ')));
    if (left.length) errs.push(size + ': ' + path.basename(f) + ' map labels nearer another place (' + left.join(', ') + ')');
    else console.log('note: ' + size + ' ' + path.basename(f) + ' map labels nearer another place, left with a cause (' + near + ')');
  }
  // a tip scene that waited for its card and never saw it says so (window.__tipMiss): the Tesla Coil's tip shot showed
  // no card in the Mesa run, whose coach is off until a scene wakes it, and passed (2026.12.03-2)
  const tipMiss = await pg.evaluate(() => { const m = window.__tipMiss || null; window.__tipMiss = null; return m; });
  const shotNote = await pg.evaluate(() => { const m = window.__shotNote || null; window.__shotNote = null; return m; });
  if (shotNote) console.log('note: ' + size + ' ' + path.basename(f) + ' ' + shotNote);
  if (tipMiss) errs.push(size + ': ' + path.basename(f) + ' shows no ' + tipMiss + ' card');
  // a tip card whose spotlight names an element on screen shows its spotlight (Juice part 4: the coach took a shown
  // element by offsetParent, which a fixed one never has, so the controller's card lit nothing in its first shot)
  const unlit = await pg.evaluate(async () => {
    const c = window.CG && CG.coach; if (!c || !c.current) return null;
    const { EXPLAINERS } = await import('./src/data/explainers.js'), e = EXPLAINERS.find(x => x.id === c.current);
    let at = null; try { at = e && e.at ? e.at({}) : null; } catch (err) { return null; } // a target read from the town is checked by its own scenes
    const n = at && at.el ? document.querySelector(at.el) : null, hole = document.querySelector('#coach .hole');
    return n && n.getClientRects().length && (!hole || hole.hidden) ? c.current + ' on ' + at.el : null;
  });
  if (unlit) errs.push(size + ': ' + path.basename(f) + ' a tip card with no spotlight on what it names (' + unlit + ')');
  // a town fights a wave only once it beat the one before, so no town stands over one wave past its best: a scene that
  // sets a wave by hand sets the best wave too (rule 28, the fourth time: the pirate scene put the Mesa on wave 20 with
  // its best at 18, and the Laws card read "Your best there is wave 18" under "Thunder Mesa lost wave 20", Words theme 3)
  const ahead = await pg.evaluate(() => { const g = window.CG && CG.game; return !g || !g.towns ? [] : Object.values(g.towns).filter(t => t && t.wave > (t.bestWave || 0) + 1).map(t => t.id + ' on wave ' + t.wave + ' with its best at ' + (t.bestWave || 0)); });
  if (ahead.length) errs.push(size + ': ' + path.basename(f) + ' a town past its best wave (' + ahead.join(', ') + ')');
  // SHOT_TRIALS=1 keeps each map shot's label trial input in <dir>/trials.json, for a probe of the placer in node
  if (process.env.SHOT_TRIALS) {
    const inp = await pg.evaluate(() => (CG.mapui && CG.mapui.trial && document.querySelector('.mapui') && CG.mapui.trial() ? CG.mapui.trial().input : null));
    if (inp) { const tf = path.join(dir, 'trials.json'), all = fs.existsSync(tf) ? JSON.parse(fs.readFileSync(tf, 'utf8')) : {}; all[path.basename(f)] = inp; fs.writeFileSync(tf, JSON.stringify(all)); }
  }
  // a tower card's Sell price is real: a shot that sets a tower's level by hand counts its spend too (seen three
  // times: a level-4 Mortar sold for 240 like a new one, 2026.11.19-5; a level-6 Storm Coil for 54 like a level 4,
  // clarity fix 8x). Half the list price is the floor, since research and perks make towers cheaper
  const sold = await pg.evaluate(async () => {
    const id = CG.play && CG.play.current && CG.play.current(), m = /^spot:(\d+)$/.exec(id || ''), sell = document.getElementById('sellTowerHead');
    if (!m || !sell || sell.offsetParent === null) return '';
    const D = await import(new URL('src/core/defense.js', location.href).href), t = CG.game.town, tw = D.towerAt(t, +m[1]);
    if (!tw) return '';
    let list = 0; for (let L = 0; L < tw.level; L++) list += D.towerCost(t, tw.kind, L).coins;
    return tw.spent < list * .5 ? tw.kind + ' level ' + tw.level + ' spent ' + Math.round(tw.spent) + ' of ' + Math.round(list) : '';
  });
  if (sold) errs.push(size + ': ' + path.basename(f) + ' a tower set by hand without its spend (' + sold + ')');
  // the selected tower shows beside its open card, never under it (clarity fix 8ab: the Frost Lens and the Crossbow under
  // their pick cards on a phone, where the camera's room round them ended short of the band above the card)
  // read at rest (rule 52): the keep's glide after a card grows ran on past the screenshot, and why-tower-phone read its
  // tower on the card's top edge (212,343, card top 343) where the shot drew it 90 px clear (2026.12.12-2 and -6)
  const under = await pg.evaluate(async () => {
    const id = CG.play && CG.play.current && CG.play.current(), m = /^spot:([0-9]+)$/.exec(id || ''), c = document.getElementById('card');
    if (!m || !c || c.hidden || !CG.town || !CG.town.projectSpot || CG.town.rig.gestures) return '';
    const rig = CG.town.rig, still = () => Math.hypot(rig.t.x - rig.c.x, rig.t.z - rig.c.z) < .01 && Math.abs(rig.t.dist - rig.c.dist) < .01;
    for (let i = 0; i < 40 && !still(); i++) await new Promise(res => setTimeout(res, 50));
    const p = CG.town.projectSpot(+m[1]), r = c.getBoundingClientRect();
    return p && p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom ? 'spot ' + m[1] + ' at ' + Math.round(p.x) + ',' + Math.round(p.y) : '';
  });
  if (under) errs.push(size + ': ' + path.basename(f) + ' the selected tower is under its card (' + under + ')');
  // an open sheet never scrolls sideways (clarity fix 8aa: the Goods sheet's open price row ran past its edge in
  // why-price, a state smoke's own Goods check never reached); cards join with box 8ac, which fixes the raider card's
  const side = await pg.evaluate(() => { const sb = document.querySelector('#sheet:not([hidden]) .sheetbody'); return sb && sb.scrollWidth > sb.clientWidth + 1 ? sb.scrollWidth + ' > ' + sb.clientWidth : ''; });
  if (side) errs.push(size + ': ' + path.basename(f) + ' the open sheet scrolls sideways (' + side + ')');
  // an open card never scrolls sideways either, and a raider card's numbers fit their cells, measured by the text's own
  // width, never scrollWidth (clarity fix 8ac: "Blocks 15%, was 25" cut at the card's edge in raider)
  const cside = await pg.evaluate(() => {
    const c = document.querySelector('#card:not([hidden])'); if (!c) return '';
    const sc = [c, ...c.querySelectorAll('*')].find(n => n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX));
    if (sc) return (sc.id || sc.className) + ' ' + sc.scrollWidth + ' > ' + sc.clientWidth;
    for (const b of c.querySelectorAll('.foestat b')) { const r = document.createRange(); r.selectNodeContents(b); const w = r.getBoundingClientRect().width; if (w > b.clientWidth + .5) return '"' + b.textContent + '" ' + w.toFixed(1) + ' > ' + b.clientWidth; }
    return '';
  });
  if (cside) errs.push(size + ': ' + path.basename(f) + ' the open card does not fit (' + cside + ')');
  // an open sell picker ends above the sheet's foot fade wherever the sheet has room for it (clarity fix 8aa: Off sat
  // under the fade in goods-boom; smoke's own Goods sheet has one good and nothing to scroll, so it could not see it)
  const cut = await pg.evaluate(() => { const p = document.querySelector('#sheet:not([hidden]) .sellpick:not([hidden])'), sb = p && p.closest('.sheetbody'); if (!p || !sb.classList.contains('more')) return ''; const r = p.getBoundingClientRect(), b = sb.getBoundingClientRect(); return r.height + 40 <= b.height && r.bottom > b.bottom - 28 ? Math.round(r.bottom) + ' > ' + Math.round(b.bottom - 28) : ''; });
  if (cut) errs.push(size + ': ' + path.basename(f) + ' the sell picker ends under the sheet fade (' + cut + ')');
  // with a sell picker open nothing in the sheet shows cut at its top or foot, the Stock for towers box (scrolling with
  // the list since 8ak) as much as a good's row (clarity fix 8ap): every box shown is whole inside the sheet or not shown
  const pickCut = await pg.evaluate(() => {
    const p = document.querySelector('#sheet:not([hidden]) .sellpick:not([hidden])'), sb = p && p.closest('.sheetbody');
    if (!sb) return '';
    const b = sb.getBoundingClientRect(), out = [], boxes = [...sb.children, ...sb.querySelectorAll('.goods > *')].filter(n => n.getBoundingClientRect().height && !n.classList.contains('goods'));
    // no allowance for a sheet shorter than the good and its modes: since clarity fix 8as they fit whole in landscape too
    for (const n of boxes) {
      const r = n.getBoundingClientRect();
      if (r.bottom > b.top + 1 && r.top < b.bottom - 1 && (r.top < b.top - 1 || r.bottom > b.bottom + 1)) out.push((n.className || n.tagName) + ' ' + Math.round(r.top) + '-' + Math.round(r.bottom));
    }
    return out.length ? out.join(', ') + ' in ' + Math.round(b.top) + '-' + Math.round(b.bottom) : '';
  });
  // a good's price line reads on one line beside its arrow (clarity fix 8ap: "Pays under 1 / coin each" on a phone)
  const payWrap = await pg.evaluate(() => [...document.querySelectorAll('#sheet:not([hidden]) .paysrow > span:first-child')].filter(s => {
    if (!s.getClientRects().length || !s.firstChild) return false;
    const r = document.createRange(); r.selectNodeContents(s); const tops = new Set([...r.getClientRects()].map(q => Math.round(q.top)));
    return tops.size > 1;
  }).map(s => s.textContent).join(', '));
  if (payWrap) errs.push(size + ': ' + path.basename(f) + ' a price line wraps (' + payWrap + ')');
  if (pickCut) errs.push(size + ': ' + path.basename(f) + ' a box shows cut with a sell picker open (' + pickCut + ')');
}
/* Every page gets a speech engine with one on-device voice that only records what it is asked to say, so the speaker
   button on the cards and the Read aloud settings show the same on every machine, and nothing is spoken. */
const speechStub = () => {
  const fake = { said: [], current: null, getVoices: () => [{ name: 'Device', lang: 'en-US', localService: true }], speak(u) { this.said.push(u.text); this.current = u; }, cancel() { const u = this.current; this.current = null; if (u && u.onend) u.onend(); }, addEventListener() {} };
  Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
  window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
};
/* Fix 3h: what a town's map card after a loss must say, read from the drawn card by itself (never through lost.js):
   the loss line names the wave lost and the wave it went back to, and holds `re`; Hits left says Full or the most it
   can take. line false: a card where Auto plays back up (its state line is Fighting), so only `re` in its retry box. */
const pageHelpers = () => {
  window.lossCardMiss = (re, line = true) => {
    const c = document.querySelector('#mapCard');
    if (!c) return 'no map card';
    // every miss at once, so a seen-red run reads each part (rule 46)
    const miss = [], st = [...c.querySelectorAll('p.state')].map(p => p.textContent).join(' ');
    if (line && (!/(got\sthrough|fell)\son\swave\s\d+/.test(st) || !/Back\sto\swave\s\d+/.test(st))) miss.push('the loss line names one wave (' + st.slice(0, 160) + ')');
    const box = line ? st : ((c.querySelector('#mapRetry') || {}).textContent || '');
    if (re && !re.test(box)) miss.push('the way back (' + box.slice(0, 160) + ')');
    const hits = [...c.querySelectorAll('.statgrid > *')].find(b => /Hits\sleft/.test(b.textContent));
    if (!hits || !/(Full|Can\stake\s\d+)$/.test(hits.textContent.trim())) miss.push('Hits left with no most (' + (hits ? hits.textContent : 'none') + ')');
    // a held town's vault was rebuilt at the loss and fights nothing since, so it reads Full (its line says rebuilt)
    else if (line && !/Full$/.test(hits.textContent.trim())) miss.push('Hits left not Full beside rebuilt (' + hits.textContent + ')');
    return miss.join('; ');
  };
};
const watch = async (pg, size) => { pg.on('pageerror', e => errs.push(size + ': ' + String(e.message).split('\n')[0])); await pg.addInitScript(speechStub); await pg.addInitScript(pageHelpers); return pg; };
try {
  for (const [size, [width, height]] of Object.entries(SIZES)) {
    if (!ONLY || ONLY === 'gulch') {
    const p = await watch(await b.newPage({ viewport: { width, height } }), size);
    await p.goto(srv.url + '?coach=off&start=gulch');
    for (let i = 0; i < 100 && !(await p.evaluate(() => !!(window.CG && CG.ready && (!CG.scene || CG.scene.frames > 2)))); i++) await sleep(100);
    for (const [name, go] of SCREENS) {
      await p.evaluate(go); if (name === 'town') for (let i = 0; i < 100 && !(await p.evaluate(() => !!(window.CG && CG.game && CG.town))); i++) await sleep(100); /* a slow start once left the next scene with no game */ await sleep(name === 'town' ? 3000 : name === 'fight' ? 12000 : name === 'mortar' ? 450 : name === 'rockets' ? 30 : name === 'entry' ? 3500 : name === 'entry2' ? 4000 : name === 'why-income' ? 6000 : name === 'foreman' ? 1800 : name === 'why-old' ? 2600 : 1200); // why-old: three taps re-lay its card twice, and the view slides after each, so a busy machine caught it mid-slide with the tower on the card's edge (3 of 5 full runs, 2026.11.30-5; settled it sits 54 px above the card). foreman: past the goal's Done strip for the level the jump to 10 passed (review of 2026.11.20-7)
      if (process.env.SHOT_NAMES && !process.env.SHOT_NAMES.split(',').includes(name)) continue; // a quick look at a few screens (the others still run, in order)
      if (process.env.SHOT_PROBE) console.log(name, size, JSON.stringify(await p.evaluate(new Function('return (' + process.env.SHOT_PROBE + ')'))));
      const f = path.join(dir, `${name}-${size}.png`); await shot(p, f, size);
    }
    await p.close();
    }
    if (!ONLY || ONLY === 'outpost') {
    const q = await watch(await b.newPage({ viewport: { width, height } }), size);
    await q.goto(srv.url);
    for (let i = 0; i < 100 && !(await q.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
    for (const [name, go] of OUTPOST) {
      // the call shot waits for its own step and its mark on Call now: the mark the goal shot left on the same button
      // ended the wait at once, and the new step's mark could still be off when the picture was taken (fresh-eyes read
      // of Marks theme 4: goal-call-phone with no mark in one of two runs)
      const callMarked = () => { const m = document.getElementById('goalMark'), g = document.getElementById('goal'), b = document.getElementById('callWave'); if (!m || m.hidden || !g || g.hidden || g.classList.contains('done') || !/early\s+wave/.test(g.textContent) || !b) return false; const x = m.getBoundingClientRect(), y = b.getBoundingClientRect(); return Math.abs(x.left + 2 - y.left) < 3 && Math.abs(x.top + 2 - y.top) < 3; };
      await q.evaluate(go); if (name === 'goal-call') for (let i = 0; i < 60 && !(await q.evaluate(callMarked)); i++) await sleep(100); await sleep(name === 'outpost' ? 3000 : name === 'goal-done' ? 450 : name === 'goal' ? 2000 : name === 'outpost-entry' ? 3500 : name === 'outpost-fight' ? 9000 : name === 'bandits' ? 150 :name === 'won' ? 2500 : 1500);
      if (process.env.SHOT_NAMES && !process.env.SHOT_NAMES.split(',').includes(name)) continue; // as in the Gulch run
      // the call shot shows the call step, never an older step's Done line its own setup finished (Marks theme 4 item 2:
      // "Done, Wave 1 called" beside "Wave 3 in 0:30", since the scene set wave 3 and left dc-first open)
      if (name === 'goal-call') await q.evaluate(() => { const g = document.getElementById('goal'); if (!g || g.hidden || g.classList.contains('done') || !/Call now/.test(g.textContent)) window.__tipMiss = 'call step (' + (g ? g.textContent.trim().slice(0, 40) : 'none') + ')'; });
      if (name === 'goal-call' && !(await q.evaluate(callMarked))) await q.evaluate(() => { window.__tipMiss = window.__tipMiss || 'goal mark on Call now'; });
      const f = path.join(dir, `${name}-${size}.png`); await shot(q, f, size);
      if (process.env.SHOT_PROBE) console.log(name, size, JSON.stringify(await q.evaluate(new Function('return (' + process.env.SHOT_PROBE + ')'))));
    }
    await q.close();
    }
    if (!ONLY || ONLY === 'pioneer') {
      const q = await watch(await b.newPage({ viewport: { width, height } }), size);
      await q.goto(srv.url);
      for (let i = 0; i < 100 && !(await q.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
      for (const [name, go] of PIONEER_SHOTS) {
        await q.evaluate(go); await sleep(1200);
        if (process.env.SHOT_NAMES && !process.env.SHOT_NAMES.split(',').includes(name)) continue; // as in the Gulch run
        const f = path.join(dir, `${name}-${size}.png`); await shot(q, f, size);
      }
      await q.close();
    }
    if (!ONLY || ONLY === 'badges') {
      const q = await watch(await b.newPage({ viewport: { width, height } }), size);
      await q.goto(srv.url + '?start=gulch');
      for (let i = 0; i < 100 && !(await q.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
      for (const [name, go] of BADGE_SHOTS) {
        await q.evaluate(go); await sleep(name === 'badges-banner' ? 300 : 1200);
        if (process.env.SHOT_NAMES && !process.env.SHOT_NAMES.split(',').includes(name)) continue; // as in the Gulch run
        const f = path.join(dir, `${name}-${size}.png`); await shot(q, f, size);
      }
      await q.close();
    }
    if (!ONLY || ONLY === 'ridge') {
      const r = await watch(await b.newPage({ viewport: { width, height } }), size);
      await r.goto(srv.url + '?coach=off&start=gulch');
      for (let i = 0; i < 100 && !(await r.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
      for (const [name, go] of RIDGE) {
        await r.evaluate(go); await sleep(name === 'found-chip' ? 3000 : name === 'ridge-save' || name === 'ridge-held' ? 4000 : name === 'ridge-income' ? 6000 : name === 'ridge' || name === 'pinehollow' || name === 'map' ? 3000 : name === 'map-fly' ? 120 : name.endsWith('-entry') ? 3500 : name.endsWith('-fight') ? 9000 : name === 'train' ? 150 : 1200);
        if (process.env.SHOT_NAMES && !process.env.SHOT_NAMES.split(',').includes(name)) continue; // as in the Gulch run
        const f = path.join(dir, `${name}-${size}.png`); await shot(r, f, size);
        if (process.env.SHOT_PROBE) console.log(name, size, JSON.stringify(await r.evaluate(new Function('return (' + process.env.SHOT_PROBE + ')'))));
      }
      await r.close();
    }
    if (!ONLY || ONLY === 'falls') {
      const r = await watch(await b.newPage({ viewport: { width, height } }), size);
      await r.goto(srv.url + '?coach=off&start=gulch');
      for (let i = 0; i < 100 && !(await r.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
      for (const [name, go] of FALLS) {
        await r.evaluate(go); await sleep(name === 'falls' || name === 'sandybend' || name === 'falls-sight' ? 3000 : name.endsWith('-entry') ? 3500 : name.endsWith('-fight') ? 7000 : name === 'steamer' ? 150 : 1200);
        if (process.env.SHOT_NAMES && !process.env.SHOT_NAMES.split(',').includes(name)) continue; // as in the Gulch run
        const f = path.join(dir, `${name}-${size}.png`); await shot(r, f, size);
        if (process.env.SHOT_PROBE) console.log(name, size, JSON.stringify(await r.evaluate(new Function('return (' + process.env.SHOT_PROBE + ')'))));
      }
      await r.close();
    }
    if (!ONLY || ONLY === 'mesa') {
      const r = await watch(await b.newPage({ viewport: { width, height } }), size);
      // the late save is written from a page with no game on it (the game saves itself as it unloads)
      await r.goto(srv.url + 'version.json');
      await r.evaluate(save => { localStorage.clear(); const s = JSON.parse(save); s.at = Date.now(); localStorage.setItem('cg-save', JSON.stringify(s)); }, fs.readFileSync(new URL('./fixtures/falls-hour.json', import.meta.url), 'utf8'));
      await r.goto(srv.url + '?coach=off#play');
      for (let i = 0; i < 100 && !(await r.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
      for (const [name, go] of MESA) {
        await r.evaluate(go); await sleep(name === 'mesa' || name === 'mesa-sight' ? 3000 : name.endsWith('-entry') ? 3500 : name.endsWith('-fight') ? 7000 : 1200);
        if (process.env.SHOT_NAMES && !process.env.SHOT_NAMES.split(',').includes(name)) continue; // as in the Gulch run
        const f = path.join(dir, `${name}-${size}.png`); await shot(r, f, size);
        if (process.env.SHOT_PROBE) console.log(name, size, JSON.stringify(await r.evaluate(new Function('return (' + process.env.SHOT_PROBE + ')'))));
      }
      await r.close();
    }
    if (!ONLY || ONLY === 'conv') {
      const r = await watch(await b.newPage({ viewport: { width, height } }), size);
      await r.goto(srv.url + 'version.json');
      await r.evaluate(save => { localStorage.clear(); const s = JSON.parse(save); s.at = Date.now(); localStorage.setItem('cg-save', JSON.stringify(s)); }, fs.readFileSync(new URL('./fixtures/conv-offer.json', import.meta.url), 'utf8'));
      await r.goto(srv.url + '?coach=off#play');
      for (let i = 0; i < 100 && !(await r.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
      for (const [name, go] of CONV) {
        await r.evaluate(go); await sleep(name === 'conv-call' ? 4000 : name === 'conv-capital' ? 1500 : 1200);
        // the call reloads the page: wait for the new life to be up before its scene runs
        if (name === 'conv-call') { for (let i = 0; i < 150; i++) { let up = false; try { up = await r.evaluate(() => !!(window.CG && CG.ready && CG.game && CG.game.active === 'drycreek')); } catch (e) { up = false; } if (up) break; await sleep(100); } continue; }
        if (process.env.SHOT_NAMES && !process.env.SHOT_NAMES.split(',').includes(name)) continue; // as in the Gulch run
        const f = path.join(dir, `${name}-${size}.png`); await shot(r, f, size);
        if (process.env.SHOT_PROBE) console.log(name, size, JSON.stringify(await r.evaluate(new Function('return (' + process.env.SHOT_PROBE + ')'))));
      }
      await r.close();
    }
    if (!ONLY || ONLY === 'radium') {
      const r = await watch(await b.newPage({ viewport: { width, height } }), size);
      // the late save is written from a page with no game on it (the game saves itself as it unloads)
      await r.goto(srv.url + 'version.json');
      await r.evaluate(save => { localStorage.clear(); const s = JSON.parse(save); s.at = Date.now(); localStorage.setItem('cg-save', JSON.stringify(s)); }, fs.readFileSync(new URL('./fixtures/mesa-hour.json', import.meta.url), 'utf8'));
      await r.goto(srv.url + '?coach=off#play');
      for (let i = 0; i < 100 && !(await r.evaluate(() => !!(window.CG && CG.ready))); i++) await sleep(100);
      for (const [name, go] of RADIUM) {
        await r.evaluate(go); await sleep(name === 'radium' || name === 'radium-sight' ? 3000 : name.endsWith('-entry') ? 3500 : name.endsWith('-fight') ? 7000 : name === 'radium-jam' ? 250 : 1200);
        if (process.env.SHOT_NAMES && !process.env.SHOT_NAMES.split(',').includes(name)) continue; // as in the Gulch run
        const f = path.join(dir, `${name}-${size}.png`); await shot(r, f, size);
        if (process.env.SHOT_PROBE) console.log(name, size, JSON.stringify(await r.evaluate(new Function('return (' + process.env.SHOT_PROBE + ')'))));
      }
      await r.close();
    }
  }
} finally { await b.close(); srv.close(); }
console.log(wrote.join('\n'));
for (const [size, list] of Object.entries(waveTops)) {
  const tops = list.map(x => x[1]), lo = Math.min(...tops), hi = Math.max(...tops);
  if (hi - lo > 2) errs.push(size + ': the wave bar moves between ' + lo + ' and ' + hi + ' px (' + list.filter(x => x[1] !== lo).map(x => x[0] + ' ' + x[1]).slice(0, 6).join(', ') + ')');
}
// an error on any page fails the run (2026.11.20-11: the steamer's stack check threw every frame in Silver Falls)
// every error up to 80, and the count: the first 20 alone hid what a seen-red run had to show (fix 3a, 2026-12-10)
if (errs.length) { const u = [...new Set(errs)]; console.log('page errors (' + u.length + '):\n' + u.slice(0, 80).join('\n')); process.exit(1); }
process.exit(0);
