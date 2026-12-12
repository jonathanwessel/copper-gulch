/* The town in play: the shared scene with this town's board, the camera rig, and the frame loop that advances the
   game, animates the board and draws. Returns an api the interface uses (tap handler, labels, stop). */
import * as THREE from 'three';
import { createScene } from './scene.js';
import { startQuality, autoStep } from './autoquality.js';
import { saveQuality, autoQuality } from './quality.js';
import { Board } from './board.js';
import { CameraRig, ROAD_STEP } from './camera.js';
import { lanesOf } from '../core/defense.js';
import { FOES, JAM } from '../data/foes.js';
import { laneHides } from '../data/towns/index.js';
import { pointAt } from '../core/path.js';
import { Battle } from './battle.js';
import { Selection, GoalLot } from './select.js';
import { pickTarget, pickFoe, pickWorker, hitPx, project } from './pick.js';
import { Planes } from './air.js';
import { airBuilt, planesOver } from '../core/air.js';
import { calmMotion } from './motion.js';
import { nearNow } from './detail-plan.js';
import { shadowBox, sameBox } from './shadow-plan.js';

const _a = new THREE.Vector3(), _wl = new THREE.Vector3(), _d = new THREE.Vector3();
/* onZoomOut: the player zoomed out past the farthest view (opens the empire map); flyIn: dive in from above. */
export function startTownView(canvas, game, { onTap = () => {}, onFrame = () => {}, onZoomOut = null, flyIn = false } = {}) {
  const q = startQuality(), v = createScene(canvas, { tier: q.tier, ratio: q.ratio });
  if (!v) return null;
  const step = autoStep(v, q);
  const town = game.town, board = new Board(town);
  // builds rise in scaffolding (Juice part 1): the board hears this town's builds before it places their models
  const offBuild = game.bus.on('build', e => { if (e.town === town.id) board.rise.mark(e.id, e.level, e.by); });
  v.scene.add(board.group);
  const battle = new Battle(board, game), selection = new Selection(board, battle), goalLot = new GoalLot(board);
  // the Airfield's planes, drawn while they patrol this place (src/render/air.js); its model shows built or surveyed
  // drawn half again as big as the model, so a plane reads at a phone's home view (fresh-eyes read of 2026.11.28-3);
  // 2.2 since clarity fix 8ap: at 1.5 it was about 25 px wide there and read as a sign by a building
  const planes = new Planes(board, { scale: 2.2, height: 3 }); v.scene.add(planes.group); battle.planes = planes;
  board.setAir(airBuilt(game));
  v.sun.position.set(board.center.x - 8, 12, board.center.z + 7); v.sun.target.position.copy(board.center);
  const sc = v.sun.shadow.camera; sc.left = -12; sc.right = 12; sc.top = 12; sc.bottom = -12; sc.updateProjectionMatrix();
  // the sun's own frame, for the shadow box round the ground the camera sees (src/render/shadow-plan.js); the sun never
  // moves in a town, so it is worked out once
  v.sun.updateMatrixWorld(); v.sun.target.updateMatrixWorld(); v.sun.shadow.updateMatrices(v.sun);
  let box = { x: 0, y: 0, half: 12 }, want = box;
  const camWas = new Float32Array(8);
  /* The box the camera's view wants now: the four corners of the screen on the ground (the far ones at most 40 units
     out), in the sun's frame. Kept while the camera stands still (it only reads the camera's place and lens). */
  const wantBox = () => {
    const cam = v.cam; cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements, pm = cam.projectionMatrix.elements, now = [e[8], e[9], e[10], e[12], e[13], e[14], pm[0], pm[5]];
    if (now.every((n, i) => Math.abs(n - camWas[i]) < 1e-5)) return want;
    camWas.set(now);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let k = 0; k < 4; k++) {
      _d.set(k & 1 ? 1 : -1, k & 2 ? 1 : -1, .5).unproject(cam).sub(cam.position).normalize();
      const t = _d.y < -1e-3 ? Math.min(40, -cam.position.y / _d.y) : 40;
      _a.copy(cam.position).addScaledVector(_d, t); _a.y = 0; _a.applyMatrix4(sc.matrixWorldInverse);
      x0 = Math.min(x0, _a.x); x1 = Math.max(x1, _a.x); y0 = Math.min(y0, _a.y); y1 = Math.max(y1, _a.y);
    }
    return (want = shadowBox(x0, y0, x1, y1));
  };
  // each lane's road from where its raiders come into view, for the home view to keep on screen (the phone home view box)
  const rig = new CameraRig(v.cam, canvas, { center: board.center, size: Math.max(town.def.board.cols, town.def.board.rows), pads: town.def.board.spots, roads: roadPoints(town), onZoomOut, flyIn, onTap: (x, y) => {
    // a raider when the finger is nearer its middle than the middle of the pad or building the tap would open (smoke,
    // 2026.11.22-9: a tap on a pad's middle opened a raider walking past it)
    // the same for the workers called to arms, who stand by the road in front of their own building
    const foe = pickFoe(v.cam, canvas, board, battle, x, y), hit = pickTarget(v.cam, canvas, board, x, y);
    const wk = pickWorker(v.cam, canvas, board, x, y), hp = hit ? hitPx(v.cam, canvas, board, hit, x, y) : Infinity;
    const moving = foe && (!wk || foe.px <= wk.px) ? { px: foe.px, out: { foe: foe.id } } : wk ? { px: wk.px, out: { worker: wk.id } } : null;
    onTap(moving && moving.px < hp ? moving.out : hit, x, y);
  } });
  // the boss's entrance (Juice part 2): the camera leans toward a boss as it comes out, unless motion is calm, the game
  // is paused or a card is open (the rig says no then)
  battle.onBossOut = id => {
    if (api.paused || calmMotion()) return;
    rig.lean(() => { const u = battle.foes.get(id); return u && u.obj.visible ? u.obj.position : null; });
  };
  let warmed = false, raf = 0, last = performance.now(), frames = 0, t = 0, lastLevels = '', lastTowers = '', lastStep = -1;
  /* The sun's shadow map is drawn only when something that casts a shadow changes: a building or tower built or
     raised, a tower head turning (at most every third frame), an entrance sinking as the camera turns, the graphics
     tier, and every 60 frames besides. Raiders and moving parts cast none (a soft shadow under each raider instead), so
     a still town no longer draws every object twice a frame (Room on the Silver Falls script gate, 2026.11.21-4). */
  const shadows = v.renderer.shadowMap; shadows.autoUpdate = false;
  let shadowAt = -1e9, shadowKey = '', shadowDraws = 0;
  const size = { w: 0, h: 0 }; // the canvas as measured at the top of this frame (project reads it, never the page)
  const api = {
    view: v, board, battle, rig, game, selection, holds: new Set(),
    /* Highlight what a card is open for: { plot }, { spot } or null. */
    select: target => { selection.set(target); if (!target) rig.keep(null); },
    /* The plot the goal names (or null): a dashed cream square on its ground, unless its own card is open (the fix "the
       goal's lot is plain to find with a card open"). Smoke and the shots read goalLot.plot to see it is connected. */
    setGoalLot: id => {
      goalLot.set(id || null, selection.target && selection.target.plot || null);
      const at = goalLot.plot && town.def.board.plots[goalLot.plot]; // the camera's keep slides it clear of an open card once
      rig.also = at ? { id: goalLot.plot, x: at[0], z: at[1] } : null;
    },
    get goalLot() { return goalLot.plot; },
    /* A plot's ground on screen { l, t, r, b } from its four corners (client pixels), or null when one is behind the camera. */
    lotBox: id => {
      const at = town.def.board.plots[id]; if (!at) return null;
      const b = { l: Infinity, t: Infinity, r: -Infinity, b: -Infinity };
      for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = project(v.cam, canvas, _a.set(at[0] + dx, 0, at[1] + dz), size); if (!p) return null; b.l = Math.min(b.l, p.x); b.r = Math.max(b.r, p.x); b.t = Math.min(b.t, p.y); b.b = Math.max(b.b, p.y); }
      return b;
    },
    /* What covers the board (client pixels): the top bar's lower edge, and the open card's box or null. Read by the
       interface five times a second; the camera refits its home view and keeps the selected thing clear of the card. */
    setView(top, cover, low = null, beside = null) {
      rig.setView(top, cover, low, beside);
      const tg = selection.target, B = town.def.board;
      if (!tg) return;
      // a raider: the map slides only when it walks under the card, so its ring stays in sight (it never chases it); a
      // Jammer's reach circle stays in view too, as a tower's does (clarity fix 8bd item 2, decided in the open: the circle
      // is what its card is about, which towers it can jam, and it ran under the card and the goods strip)
      if (tg.foe !== undefined) { const u = battle.foes.get(tg.foe); if (u) rig.keep({ x: u.obj.position.x, y: u.obj.position.y + .4, z: u.obj.position.z }, 'f' + tg.foe, selection.jamReach || 0); return; }
      // a building's workers by the road: kept clear of the card like a raider (smoke, 2026.11.22-11: a worker target
      // fell through to the pads and threw every frame)
      if (tg.worker !== undefined) { const p = board.militia.points().find(q => q.id === tg.worker); if (p) rig.keep({ x: p.x, y: .3, z: p.z }, 'w' + tg.worker, 0); return; }
      if (tg.air) { rig.keep({ x: B.airfield.at[0], y: .4, z: B.airfield.at[1] }, 'air', 0); return; }
      const [x, z] = tg.plot ? B.plots[tg.plot] : B.spots[tg.spot];
      rig.keep({ x, y: tg.plot ? .6 : .3, z }, tg.plot ? 'p' + tg.plot : 's' + tg.spot, selection.reach || 0); // a tower's circle stays in view too
    },
    /* Slide the map so a tip card's target ({ plot }, { spot }, { tower } or { vault }) lands on screen point (x, y). */
    bring(tg, x, y) {
      // a raider (an airship coming out of the clouds under the side buttons, part 2b): where it is drawn now
      if (tg.foe !== undefined) { const u = battle.foes.get(tg.foe); return !!u && rig.slideTo({ x: u.obj.position.x, y: u.obj.position.y + .4, z: u.obj.position.z }, x, y); }
      const B = town.def.board, at = tg.air ? B.airfield && B.airfield.at : tg.vault ? B.vault : tg.plot ? B.plots[tg.plot] : B.spots[tg.spot !== undefined ? tg.spot : tg.tower];
      return !!at && rig.slideTo({ x: at[0], y: tg.plot || tg.vault ? .6 : .3, z: at[1] }, x, y);
    },
    get paused() { return api.holds.size > 0; },
    /* Pause or resume for a reason ('player', 'coach'...); the game runs when nothing holds it. */
    pause(reason, on) { if (on) api.holds.add(reason); else api.holds.delete(reason); },
    get frames() { return frames; },
    /* How many times the sun's shadow map was drawn (smoke checks it is not every frame). */
    get shadowDraws() { return shadowDraws; },
    /* The sun's shadow box now, in its own frame (Sharper part 3d): smoke and the tests read it. */
    get shadowBox() { return { ...box }; },
    /* The Graphics setting: 'auto' (the device's tier, stepping down when slow) or a tier kept as picked. */
    get quality() { return q.auto ? 'auto' : q.tier; },
    setQuality(choice) {
      Object.assign(q, choice === 'auto' ? autoQuality() : { auto: false, tier: choice, ratio: 0 });
      saveQuality(q); v.setQuality(q.tier, q.ratio);
    },
    project: id => project(v.cam, canvas, board.anchor(id, _a), size),
    /* How many effects of a kind the battle has drawn since the town loaded (smoke: the Tesla Coil's spark). */
    fxDrawn: kind => battle.drawn[kind] || 0,
    projectPoint: (x, y, z) => project(v.cam, canvas, new THREE.Vector3(x, y, z), size),
    /* Where each raider on the road is drawn on screen (client pixels), for the level pills that step aside for them. */
    foePoints: () => { const out = []; for (const u of battle.foes.values()) if (u.obj.visible) { const p = project(v.cam, canvas, _a.set(u.obj.position.x, u.obj.position.y + .45, u.obj.position.z), size); if (p) out.push(p); } return out; },
    /* A Jammer's reach circle on the ground, as a box on screen { l, r, t, b } from 8 points round it, or null when the
       raider is gone, hidden or has no reach: the Jammer tip's slide keeps the whole circle clear of the goods strip
       (Marks theme 2). The radius comes from its kind, since the tip slides before the selection's next frame. */
    foeCircle: id => {
      const u = battle.foes.get(id), rad = u && FOES[u.kind] && FOES[u.kind].jam ? JAM.reach : 0;
      if (!u || !u.obj.visible || !(rad > 0)) return null;
      const b = { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity }, o = u.obj.position;
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, p = project(v.cam, canvas, _a.set(o.x + Math.cos(a) * rad, 0, o.z + Math.sin(a) * rad), size); if (!p) return null; b.l = Math.min(b.l, p.x); b.r = Math.max(b.r, p.x); b.t = Math.min(b.t, p.y); b.b = Math.max(b.b, p.y); }
      return b;
    },
    /* Where a raider is drawn on screen, or null when it is gone or hidden in its entrance. */
    projectFoe: id => { const u = battle.foes.get(id); return u && u.obj.visible ? project(v.cam, canvas, _a.set(u.obj.position.x, u.obj.position.y + (u.boss ? .7 : u.obj.userData.air ? .55 : .4), u.obj.position.z), size) : null; },
    /* How a raider is drawn: its height, whether it shows, and whether it flies (smoke: airships at the sky lane's height). */
    // ropes: the pirate airship's crew ropes show (part 2c), null for a raider that has none
    // plates: a boss's armor plates show (the train, the steam giant: they come off at its stage), null when it has none
    foeDrawn: id => { const u = battle.foes.get(id), d = u && u.obj.userData; return u ? { y: u.obj.position.y, visible: u.obj.visible, air: !!d.air, shadows: battle.blobs.count + battle.skyBlobs.count, ropes: d.ropes ? d.ropes.visible : null, plates: d.plates ? d.plates.visible : null } : null; },
    /* The lanes' entrances drawn on this board (smoke: the sky lane's cloud bank). */
    entrances: () => board.entrances.map(e => ({ sky: !!e.sky, kind: e.kind, puffs: e.puffs.length })),
    /* Where a building's workers stand on screen while they are called to arms, or null. */
    projectWorker: id => { const p = board.militia.points().find(q => q.id === id); return p ? project(v.cam, canvas, _a.set(p.x, .3, p.z), size) : null; },
    /* Where the Airfield (Thunder Mesa) is on screen, or null on a board without one. */
    projectAir: () => { const A = town.def.board.airfield; return A ? project(v.cam, canvas, _a.set(A.at[0], .4, A.at[1]), size) : null; },
    /* The planes over this place: whether they are drawn and where each one is on screen (smoke). */
    planesDrawn: () => ({ visible: planes.group.visible, shown: planes.list.filter(p => p.visible).length, shadows: planes.shadows.count, at: planes.list.map(p => project(v.cam, canvas, _a.copy(p.position), size)), wing: planes.list.filter(p => p.visible).map(p => { const a = project(v.cam, canvas, _a.copy(p.position).add(_wl.set(planes.wing / 2, 0, 0)), size), b = project(v.cam, canvas, _a.copy(p.position).add(_wl.set(-planes.wing / 2, 0, 0)), size); return a && b ? Math.round(Math.hypot(a.x - b.x, a.y - b.y)) : 0; }) }),
    projectSpot: i => { const [x, z] = town.def.board.spots[i], tw = town.towers.find(t => t.spot === i); return project(v.cam, canvas, new THREE.Vector3(x, tw ? 1.25 : .3, z), size); },
    /* Stop drawing and free the GPU memory; lose: also let go of the GPU context (the canvas is being replaced). */
    /* Builds going up now (smoke): effects running, scaffolds standing, builds not yet placed. */
    riseState: () => board.rise.state(),
    /* The boss's entrance (smoke): how far the camera leans now, how many leans have started, and the camera's own
       state against the one drawn. */
    leanState: () => ({ k: rig.leanNow(), on: !!rig.leaning, leans: rig.leans, own: { ...rig.c }, drawn: rig.leaning ? { ...rig.drawn } : { ...rig.c } }),
    stop(lose = false) { offBuild(); cancelAnimationFrame(raf); planes.dispose(); selection.dispose(); goalLot.dispose(); battle.dispose(); board.dispose(); v.dispose(); if (lose) v.renderer.forceContextLoss(); },
  };
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (document.hidden || v.lost) return;
    step(dt);
    if (!api.paused) game.advance(dt);
    t += dt;
    const { w, h } = v.cssSize(); // no layout here (scene.js, cssSize)
    size.w = w; size.h = h;
    v.resize(w, h); rig.fit(w / h, w, h);
    // build and draw every shader once at the real size before the first frame (Battle.warm)
    if (!warmed) { warmed = true; battle.warm(v.renderer, v.scene, v.cam, v.target); }
    // the board only changes when the simulation steps: check then, not every frame
    const stepped = game.stats.steps !== lastStep; lastStep = game.stats.steps;
    const levels = stepped || !lastLevels ? JSON.stringify(town.buildings) : lastLevels;
    if (levels !== lastLevels) { board.sync(); lastLevels = levels; const f = board.focus(); rig.frame(f.x, f.z, f.w, f.d); }
    if (board.life.tier !== v.tier) board.life.setTier(v.tier);
    // the birds shrink away near the camera (clarity fix 8at): the board sits at the world's origin, so its own places
    board.life.eye = v.cam.position;
    board.update(dt, t, id => !town.starved[id], rig.c, town.waves.foes.length > 0);
    const towers = stepped || !lastTowers ? town.towers.map(x => x.spot + x.kind + x.level + x.path + (x.fork || '')).join() : lastTowers;
    if (towers !== lastTowers) { battle.sync(); lastTowers = towers; board.detail.syncTowers(town.towers); }
    // the close look shows while the camera is close (src/render/detail-plan.js); the low tier never draws it
    board.setNear(nearNow(board.near, rig.c.dist, v.tier));
    if (stepped) board.setAir(airBuilt(game));
    planes.follow(rig.c.x, rig.c.z, dt); planes.zoom(rig.c.dist); planes.update(dt, planesOver(game, town));
    if (rig.leaning && (api.paused || calmMotion())) rig.settle(); // a pause (a tip card, the player's) or calm motion stops the lean where it is
    rig.update(dt);
    battle.update(dt, t, v.cam, game.clock.alpha, game.stats.steps);
    selection.update(t);
    goalLot.update(t);
    let gates = ''; for (const e of board.entrances) gates += e.obj.scale.y + ',';
    const key = v.tier + '|' + lastLevels + '|' + lastTowers + '|' + gates, since = frames - shadowAt;
    // a new shadow box is taken only as the map is drawn again, at most every third frame, so the box and the map
    // always agree (Sharper part 3d)
    const boxMoved = shadows.enabled && !sameBox(wantBox(), box) && since >= 3;
    if (boxMoved) { box = want; sc.left = box.x - box.half; sc.right = box.x + box.half; sc.bottom = box.y - box.half; sc.top = box.y + box.half; sc.updateProjectionMatrix(); }
    if (boxMoved || key !== shadowKey || since >= 60 || ((battle.shadowMoved || board.rise.rising) && since >= 3)) { shadows.needsUpdate = true; shadowAt = frames; shadowKey = key; shadowDraws++; }
    v.render(); frames++;
    onFrame(dt);
  }
  // the dive in from the map: the town waits until the camera settles, so its wave clock never runs out while the player
  // is still flying in (review of 2026.11.19-13: "in 1s" before the camera settled). At most 3 seconds.
  if (flyIn) {
    api.holds.add('fly');
    const t0 = performance.now(), land = () => {
      if (!api.holds.has('fly')) return;
      const near = rig.fitted && Math.abs(rig.c.dist - rig.t.dist) < rig.t.dist * .03 && Math.abs(rig.c.pitch - rig.t.pitch) < .02;
      if (near || performance.now() - t0 > 3000) api.holds.delete('fly'); else requestAnimationFrame(land);
    };
    requestAnimationFrame(land);
  }
  raf = requestAnimationFrame(frame);
  return api;
}

/* Points along each lane, every ROAD_STEP units, from where its raiders come out of the entrance to the vault. */
export function roadPoints(town) {
  const B = town.def.board, hide = laneHides(B), out = [];
  lanesOf(town).forEach((L, i) => { for (let s = hide[i] || 0; s <= L.length; s += ROAD_STEP) out.push(pointAt(L, s)); });
  return out;
}
