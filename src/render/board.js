/* A town's board in 3D: the ground with its road and plots, mesas beyond, scenery, the vault, and a model on every
   plot (survey stakes until it is built, then the building at its milestone tier). Moving parts run while a building
   works, and chimneys smoke. `new Board(town, { lod })`: lod 'low' trims scenery for background boards and weak phones.
   The board reads the town; it never changes it. */
import * as THREE from 'three';
import { makeGround, makeMesas, polyDist, fbm, sstep, lerp } from './terrain.js';
import { rng, mergeStatic, mergeMeshes, relMatrix, Kit, MAT } from './kit.js';
import { makeBuilding, makeVault, makeStockpile, PROPS } from '../assets/models/gulch.js';
import { BUILDINGS } from '../data/buildings.js';
import { Rise } from './rise.js';
import { unlocked } from '../core/economy.js';
import { Entrance } from './entrance.js';
import { isPitSpot } from '../data/towns/index.js';
import { groundDetail, tufts, edgeStones, rim, Blobs } from './dress.js';
import { Life } from './life.js';
import { waterCut, crossings, bridgePlan, RAMP } from './bridge-plan.js';
import { Militia } from './militia.js';
import { makeAirfield, AIRFIELD } from './air.js';
import { Detail } from './detail.js';
import '../assets/models/ridge.js'; // adds the Iron Ridge and Pine Hollow recipes to makeBuilding
import '../assets/models/falls.js'; // and the Silver Falls and Sandy Bend ones
import '../assets/models/mesa.js'; // and Thunder Mesa's
import '../assets/models/radium.js'; // and Radium Springs'

// scratch objects reused every frame (no garbage for the collector to stutter on)
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _sc = new THREE.Vector3(), _pos = new THREE.Vector3();
export const tierOf = level => level >= 100 ? 4 : level >= 50 ? 3 : level >= 25 ? 2 : level >= 10 ? 1 : 0;
const MAXPUFF = 80;
const FIT = .96; // how far a building may reach from its plot's middle (a plot is 2 across, pads stand 1.5 away)
/* The scale a building model takes on its plot (1, or less when it reaches past FIT), and its box before that scale.
   The contact sheet (tools/sheet.html) draws buildings through this too, so it judges their size as play does. */
export function plotFit(obj) {
  const bx = new THREE.Box3().setFromObject(obj), reach = Math.max(-bx.min.x, bx.max.x, -bx.min.z, bx.max.z);
  return { fit: reach > FIT ? FIT / reach : 1, bx };
}
/* Whether a ground point lies on a board's Airfield site (B.airfield, Thunder Mesa), with a margin m: the runway and the
   hangar on its west side. */
export const onAirfield = (B, x, z, m = 0) => !!B.airfield && Math.abs(x - (B.airfield.at[0] - .2)) <= .95 + m && Math.abs(z - B.airfield.at[1]) <= AIRFIELD.len / 2 + m;

/* The river's water: its path to a stone landing in front of the vault, DOCK short of the vault's middle, so the vault
   stands on dry ground at the water's end and never in the river (clarity fix 8aq: in falls-built the river ran into
   the vault and stopped, so it read as standing in the water). Boats tie up at the landing (src/render/battle.js). */
export const DOCK = .85;
export function riverWater(B) {
  const p = B.river.path, [ax, az] = p[p.length - 1], [vx, vz] = B.vault, d = Math.hypot(vx - ax, vz - az);
  if (d <= DOCK + .05) return p.slice();
  const k = (d - DOCK) / d;
  return p.concat([[ax + (vx - ax) * k, az + (vz - az) * k]]);
}
/* The landing at the water's end: a stone quay wall across the end, and a plank deck from it to the vault's plinth. */
function landing(B, w) {
  const W = riverWater(B), [ex, ez] = W[W.length - 1], [vx, vz] = B.vault, L = Math.hypot(vx - ex, vz - ez) || 1, ux = (vx - ex) / L, uz = (vz - ez) / L, ry = Math.atan2(ux, uz), k = new Kit();
  k.box(ex, -.16, ez, w + .3, .22, .18, 'stone', { ry, jit: .05 });                       // the quay wall across the end
  k.box(ex + ux * .02, .06, ez + uz * .02, w + .36, .05, .22, 'stoneL', { ry });            // its cap stones
  const len = L - .45, mx = ex + ux * (len / 2 - .12), mz = ez + uz * (len / 2 - .12);
  k.box(mx, .07, mz, .62, .05, len + .24, 'woodL', { ry });                                 // the plank deck up to the plinth
  for (let i = 0; i < 4; i++) { const t = -.1 + i * (len + .1) / 4; k.box(ex + ux * t, .12, ez + uz * t, .64, .012, .04, 'woodD', { ry, ao: false }); }
  for (const q of [-1, 1]) for (const t of [-.3, -.05]) k.box(ex + ux * t + uz * q * .27, -.1, ez + uz * t - ux * q * .27, .07, .3, .07, 'woodD'); // posts in the water
  return k.build();
}

export class Board {
  constructor(town, { lod = 'full' } = {}) {
    this.town = town; this.def = town.def.board; this.lod = lod;
    this.group = new THREE.Group(); this.group.name = 'board:' + town.id;
    this.bld = {}; this.pickables = [];
    // every building's still parts, merged into one mesh per material (Perf headroom part 3b): see mergeBuildings
    this.built = new THREE.Group(); this.built.name = 'buildings'; this.group.add(this.built);
    // builds rise in scaffolding (Juice part 1): a rising building draws its own meshes until it settles
    this.rise = new Rise(this.group);
    // a ring of n dust puffs of radius r on the ground at x, z, from the smoke's pool
    this.dust = (x, z, n, r) => { if (this.lod === 'low') return; for (let i = 0; i < n && this.puffs.length < MAXPUFF; i++) { const a = i / n * 6.283; this.puffs.push({ p: new THREE.Vector3(x + Math.cos(a) * r, .06, z + Math.sin(a) * r), age: 0, drift: a, life: .8, out: [Math.cos(a), Math.sin(a)] }); } };
    this.mergeOn = true; this.mergeDirty = true; this.merges = 0;
    const B = this.def, look = B.look, RIV = B.river ? riverWater(B) : null;
    const riverD = (x, z) => RIV ? polyDist(x, z, RIV).d : Infinity, RW = B.river ? B.river.width || 1.1 : 0;
    const gates = [B.entrance, B.river && B.river.entrance].filter(Boolean);
    this.center = new THREE.Vector3(B.cols / 2, 0, B.rows / 2);
    const plots = Object.values(B.plots);
    const onPlot = (x, z, m = 1.05) => plots.some(([px, pz]) => Math.abs(x - px) < m && Math.abs(z - pz) < m);
    const outside = (x, z) => Math.max(0 - x, x - B.cols, -1 - z, z - B.rows, 0);
    const height = (x, z) => {
      const o = outside(x, z);
      let h = sstep(1.5, 8, o) * (fbm(x * .18, z * .18) * 2.8 + o * .07) + (fbm(x * .9, z * .9) - .5) * .08;
      const r = polyDist(x, z, B.road);
      if (r.d < .8) h = lerp(-.05, h, sstep(.5, .8, r.d));
      const rd = riverD(x, z);
      if (rd < 1.2) h = lerp(-.14, h, sstep(.55, 1.2, rd)); // the riverbed, a little under the water
      if (onPlot(x, z, 1.15) || onAirfield(B, x, z, .3)) h = Math.min(h, 0); // plots are level, and the Airfield's ground
      // so are the pads, and a wider floor round each mortar pit (its dead zone lies on it)
      (B.spots || []).forEach(([sx, sz], i) => { const pit = isPitSpot(B, i), d = Math.hypot(x - sx, z - sz), a = pit ? 1.7 : .8, b = pit ? 2.8 : 1.4; if (d < b) h = lerp(Math.min(h, 0), h, sstep(a, b, d)); });
      return h;
    };
    const sand = new THREE.Color(look.sand), sandD = new THREE.Color(look.sandD), dirt = new THREE.Color(look.dirt), rut = new THREE.Color(look.rut);
    // a plot's yard: the town's own ground, a little toward its dirt (review of 2026.11.20-6: a fixed orange on the gray
    // Ridge and Falls ground read as every building glowing at once); in Copper Gulch it is the old #c79b6b, near enough
    const pad = sand.clone().lerp(dirt, .28), packed = sand.clone().lerp(dirt, .62);
    // how far a point is from the nearest plot's middle, as a square (a plot is 2 across)
    const plotD = (x, z) => { let d = Infinity; for (const [px, pz] of plots) d = Math.min(d, Math.max(Math.abs(x - px), Math.abs(z - pz))); return d; };
    const color = (x, z, c) => {
      c.copy(sand).lerp(sandD, fbm(x * .5 + 3, z * .5));
      c.lerp(sandD, Math.max(0, fbm(x * 1.7 + 11, z * 1.7) - .55) * .9); // darker patches, smaller than the dunes
      // a yard: the town's ground toward its dirt, and darker packed dirt in a ragged band round it (the look pass)
      const pd = plotD(x, z), edge = pd + (fbm(x * 1.3, z * 1.3 + 7) - .5) * .5;
      if (onPlot(x, z)) c.lerp(pad, .7);
      c.lerp(packed, (1 - sstep(1.05, 1.7, edge)) * (1 - sstep(0, .75, 1.05 - pd)) * .85);
      const r = polyDist(x, z, B.road);
      if (r.d < 1.1) c.lerp(dirt, (1 - sstep(.6, 1.1, r.d)) * .5 * (RIV ? sstep(RW / 2, RW / 2 + .45, riverD(x, z)) : 1)); // trampled verges, never on the water; the road itself is a ribbon
      if (RIV) { const rd = riverD(x, z); if (rd < 1.4) c.lerp(GREEN, (1 - sstep(.7, 1.4, rd)) * .55); } // reeds and grass on the banks
    };
    // sand ripples show on open sand, never on a yard, a pad, the road or a riverbank
    const rip = (x, z) => sstep(1.2, 1.9, plotD(x, z)) * sstep(.9, 1.6, polyDist(x, z, B.road).d) * sstep(1.2, 2, riverD(x, z))
      * (B.spots || []).reduce((k, [sx, sz]) => k * sstep(.55, 1, Math.hypot(x - sx, z - sz)), 1) * (.55 + fbm(x * .3 + 21, z * .3) * .9);
    this.ground = makeGround({ cx: B.cols / 2, cz: B.rows / 2, w: 64, d: 56, seg: lod === 'low' ? 72 : 112, height, color, rip, detail: groundDetail });
    // the road stops at the water's edge, so the river runs unbroken under each bridge (owner, 2026-11-22)
    this.group.add(this.ground, roadRibbon(B.road, [dirt, rut, sand.clone().lerp(dirt, .55)], 1, .015, null, RIV ? waterCut(RIV, RW) : null));
    if (RIV) this.group.add(riverRibbon(RIV, look, RW), landing(B, RW)), this.group.add(...bridges(B.road, RIV, { width: RW }));
    const cx = B.cols / 2, cz = B.rows / 2;
    const scenery = [makeMesas([[cx - 16, cz - 17, 4.5], [cx - 11, cz - 21, 6], [cx + 9, cz - 18, 5], [cx + 20, cz - 11, 4], [cx - 22, cz - 5, 3.5], [cx + 23, cz + 3, 3], [cx - 21, cz + 9, 3]], look.mesa)];
    // scenery outside the yard, never on the road or a plot
    const R = rng(town.id.length * 31 + 5), n = lod === 'low' ? 14 : 46;
    for (let i = 0, placed = 0; i < n * 4 && placed < n; i++) {
      const x = -4 + R() * (B.cols + 8), z = -3 + R() * (B.rows + 6);
      const inGate = gates.some(e => Math.abs(x - e.mouth[0]) < e.width / 2 + 3.2 && z < e.mouth[1] + 1.4); // the canyon and its walls
      if (inGate || polyDist(x, z, B.road).d < 1.1 || riverD(x, z) < 1.3 || onPlot(x, z, 1.4) || Math.hypot(x - B.vault[0], z - B.vault[1]) < 1.4 || onAirfield(B, x, z, .8) || (B.spots || []).some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 1.35)) continue; // a big boulder never touches a pad (review of 2026.11.21-2)
      const kind = R() < .4 ? 'cactus' : R() < .55 ? 'rock' : R() < .7 ? 'shrub' : 'boulder', o = PROPS[kind](1, i * 13);
      o.position.set(x, Math.max(0, height(x, z)), z); o.rotation.y = R() * 6; o.scale.setScalar(.7 + R() * .6);
      scenery.push(o); placed++;
    }
    // grass tufts (no shadows: too small to cast one) and stones along the road's edges
    const grass = tufts(B, height, town.id.length * 17 + 3, lod === 'low' ? 40 : 130);
    scenery.push(edgeStones(B, height, town.id.length * 13 + 1));
    // all of it is static: one mesh per material instead of a draw call (and a shadow draw) per rock and cactus
    this.group.add(mergeStatic(scenery));
    this.group.add(mergeStatic(grass, { cast: false }));
    scenery.forEach(disposeTree); grass.forEach(disposeTree);
    // rock ledges round the board, so the town sits in a valley; each side sinks when the camera looks across it
    this.rim = rim(B, height, town.id.length * 7 + 2, lod);
    this.group.add(this.rim.obj);
    // soft contact shadows under the pads, the vault and every building
    this.blobs = new Blobs(B); this.group.add(this.blobs.mesh);
    // townsfolk, a wagon, tumbleweeds and birds (src/render/life.js); never picked, so taps go through them
    this.life = new Life(this, height, (x, z) => (RIV ? bridgeLift(polyDist(x, z, B.river.path).d) : 0), lod === 'low' ? 'low' : 'med'); // its path only, as for raiders (src/render/battle.js)
    this.group.add(this.life.group);
    // Call to arms: the workers by the road while they fight (src/render/militia.js), on every tier
    this.militia = new Militia(this, height); this.group.add(this.militia.group);
    // the close-up detail (Sharper part 2): props, lamp posts and tower crews, drawn only while the camera is close
    this.detail = new Detail(this); this.group.add(this.detail.group); this.near = false;
    this.vault = town.def.store === 'stockpile' ? makeStockpile() : makeVault(1); this.vault.position.set(B.vault[0], 0, B.vault[1]); this.vault.rotation.y = 0; this.group.add(this.vault);
    // the Airfield's site (Thunder Mesa): surveyed until it is built (setAir), with an invisible tap box over it
    this.air = null; this.airBuilt = null;
    if (B.airfield) {
      const hit = new THREE.Mesh(new THREE.BoxGeometry(1.9, .8, AIRFIELD.len), new THREE.MeshBasicMaterial({ visible: false }));
      hit.position.set(B.airfield.at[0] - .2, .4, B.airfield.at[1]); hit.userData.air = true; hit.updateMatrixWorld(true);
      this.group.add(hit); this.pickables.push(hit); this.airHit = hit;
      this.setAir(false);
    }
    // where the raiders come from (every lane has one; see src/assets/models/entrances.js)
    this.entrances = gates.map(e => new Entrance(this, e));
    // the sky lane's cloud bank (part 2b)
    if (B.sky && B.sky.entrance) this.entrances.push(new Entrance(this, { ...B.sky.entrance, height: B.sky.height }, true));
    this.entrance = this.entrances[0] || null;
    // smoke puffs: one instanced mesh for the whole board
    this.puffs = []; this.smokeT = 0;
    this.smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.09, 0), new THREE.MeshLambertMaterial({ color: '#ece6de', flatShading: true, transparent: true, opacity: .75, depthWrite: false }), MAXPUFF);
    this.smoke.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.smoke.count = 0; this.smoke.frustumCulled = false;
    this.group.add(this.smoke);
    // tap targets for towers (owner: towers were hard to tap): a tower is tall, so a tap on its top used to land on the
    // ground behind it. An invisible post a little wider and taller than a tower stands on every pad; pick.js tests the
    // posts of pads that have a tower (an empty pad is flat and found on the ground, and its post would hide what is
    // behind it). Buildings are tested by their own models, then the ground.
    this.hits = [];
    const hidden = new THREE.MeshBasicMaterial({ visible: false }), post = new THREE.CylinderGeometry(.62, .62, 1.6, 8); post.translate(0, .8, 0);
    (B.spots || []).forEach(([sx, sz], i) => { const m = new THREE.Mesh(post, hidden); m.position.set(sx, 0, sz); m.userData.spot = i; m.updateMatrixWorld(true); this.hits.push(m); this.group.add(m); });
    this.sync();
  }

  /* Make each plot's model match the town: rebuilt only when a plot's tier (or built/locked state) changes. */
  sync() { const built = id => this.town.level(id) > 0; for (const id of Object.keys(this.def.plots)) this.place(id); this.blobs.sync(built); this.life.sync(built); if (this.mergeDirty) this.mergeBuildings(); if (this.lod !== 'low') this.detail.syncBuildings(); }
  /* The close look (src/render/detail-plan.js, nearNow): the props and crews show, and the walkers wear their close
     build (src/render/life.js). */
  setNear(on) { on = !!on && this.lod !== 'low'; if (on === this.near) return; this.near = on; this.detail.setNear(on); this.life.near = on; }
  /* Draw every building's still parts as one mesh per material (about 3 draw calls for the whole town instead of 2 or 3
     a building, and the same again in the shadow map). Each building keeps its own model for taps (three's raycaster
     reads hidden meshes too) and for its moving parts, which stay their own meshes; only its still meshes stop drawing.
     Rebuilt when a model changes (a tier, a building built, a plot opened). mergeOn false draws the separate models
     (perf.js --ab). */
  mergeBuildings() {
    this.mergeDirty = false; this.merges++;
    for (const m of this.built.children.slice()) { this.built.remove(m); m.geometry.dispose(); }
    const list = [];
    for (const [id, b] of Object.entries(this.bld)) if (!this.rise.active.has(id)) for (const o of b.still) if (MERGED.has(o.material)) list.push([o, relMatrix(o, this.group)]);
    if (list.length) for (const m of mergeMeshes(list).children.slice()) { m.receiveShadow = true; this.built.add(m); }
    this.setMerged(this.mergeOn);
  }
  /* Draw the merged mesh (true) or each building's own still meshes (false). */
  setMerged(on) {
    this.mergeOn = !!on; this.built.visible = this.mergeOn;
    for (const [id, b] of Object.entries(this.bld)) { const own = !this.mergeOn || this.rise.active.has(id); for (const o of b.still) o.visible = own || !MERGED.has(o.material); }
  }
  place(id) {
    const level = this.town.level(id), key = level > 0 ? 'b' + tierOf(level) : unlocked(this.town, id) ? 'lot' : 'lock';
    const cur = this.bld[id];
    if (cur && cur.key === key) { cur.level = level; this.rise.start(id, cur, false, this.dust); return; }
    if (cur) { this.rise.stop(id); this.group.remove(cur.obj); this.pickables = this.pickables.filter(o => o.userData.plot !== id); disposeTree(cur.obj); }
    const b = level > 0 ? makeBuilding(BUILDINGS[id].model, tierOf(level)) : makeBuilding('_lot');
    const [x, z] = this.def.plots[id];
    // every model stays on its plot, clear of the pads beside it (review of 2026.11.21-2: the Logging Camp reached 1.09)
    const { fit, bx } = plotFit(b.obj);
    if (fit < 1) { b.obj.scale.setScalar(fit); b.top *= fit; }
    // the model's reach from the plot's middle, for the close look's props (src/render/detail.js)
    const box = { x0: bx.min.x * fit, x1: bx.max.x * fit, z0: bx.min.z * fit, z1: bx.max.z * fit };
    b.obj.position.set(x, 0, z);
    if (key === 'lock') b.obj.scale.setScalar(.85);
    b.obj.traverse(o => { o.userData.plot = id; if (o.isMesh) this.pickables.push(o); });
    // moving parts cast no sun shadow, so the shadow map is drawn only when something still changes (town-view.js)
    const moving = new Set();
    for (const m of b.movers) m.node.traverse(o => { moving.add(o); if (o.isMesh) o.castShadow = false; });
    this.group.add(b.obj);
    // its still meshes, drawn in the board's merged mesh (mergeBuildings)
    const still = []; b.obj.traverse(o => { if (o.isMesh && !moving.has(o)) still.push(o); });
    this.bld[id] = { ...b, key, level, born: cur ? 0 : 1, still, box };
    if (key !== 'lot' && key !== 'lock') this.rise.start(id, this.bld[id], true, this.dust);
    this.mergeDirty = true;
  }
  /* What the camera frames at home: the town's frame from its data, or else every plot that is built or can be built. */
  focus() {
    if (this.def.frame) { // the town's frame, grown to take in every pad whole (the look pass: the new edge pads)
      const f = this.def.frame, sp = this.def.spots || [], M = .62;
      let x0 = f.x - f.w / 2, x1 = f.x + f.w / 2, z0 = f.z - f.d / 2, z1 = f.z + f.d / 2;
      for (const [x, z] of sp) { x0 = Math.min(x0, x - M); x1 = Math.max(x1, x + M); z0 = Math.min(z0, z - M); z1 = Math.max(z1, z + M); }
      return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
    }
    const xs = [], zs = [];
    for (const [id, [x, z]] of Object.entries(this.def.plots)) if (this.town.level(id) > 0 || unlocked(this.town, id)) { xs.push(x); zs.push(z); }
    if (!xs.length) { xs.push(this.center.x); zs.push(this.center.z); }
    let x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1;
    if (x1 - x0 < 8) { const c = (x0 + x1) / 2; x0 = Math.max(0, c - 4); x1 = x0 + 8; }
    // from the top of the yard down past the road and its far-side tower spots
    const z0 = Math.min(...zs) - 1, z1 = Math.max(...this.def.spots.map(s => s[1])) + .6;
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0 + .6, d: z1 - z0 };
  }
  /* Show the Airfield built or as surveyed land (the board reads the town, the Airfield is the empire's: the view sets it). */
  setAir(built) {
    if (!this.def.airfield || this.airBuilt === !!built) return;
    if (this.air) { this.group.remove(this.air); disposeTree(this.air); }
    this.airBuilt = !!built; this.air = makeAirfield(this.airBuilt);
    this.air.position.set(this.def.airfield.at[0], 0, this.def.airfield.at[1]); this.air.rotation.y = this.def.airfield.ry || 0;
    this.group.add(this.air);
  }
  /* The plot under a ground point, or null. */
  plotAt(x, z) {
    for (const [id, [px, pz]] of Object.entries(this.def.plots)) if (Math.abs(x - px) <= 1 && Math.abs(z - pz) <= 1) return id;
    return null;
  }
  /* The tower spot within reach of a ground point, or null. */
  spotAt(x, z, reach = .6) {
    let best = null, bd = reach;
    this.def.spots.forEach(([sx, sz], i) => { const d = Math.hypot(x - sx, z - sz); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  /* A point above a plot's model, for labels. */
  anchor(id, out = new THREE.Vector3()) { const [x, z] = this.def.plots[id], b = this.bld[id]; return out.set(x, (b ? b.top : 1) + .3, z); }

  /* Animate: t is seconds; working(id) says whether a building is producing right now; fighting: a wave is on. */
  update(dt, t, working = () => true, view = null, fighting = false) {
    if (this.lod !== 'low') this.life.update(dt, t, fighting);
    this.militia.update(dt, t);
    for (const e of this.entrances) e.update(dt, view);
    if (view) this.rim.update(view.yaw, dt);
    // a building that settled draws in the merged mesh again
    if (this.rise.rising && this.rise.update(dt, this.dust).length) this.mergeBuildings();
    for (const [id, b] of Object.entries(this.bld)) {
      const on = b.level > 0 && working(id);
      for (const m of b.movers) {
        if (m.kind === 'spin' && on) m.node.rotation[m.axis] += m.speed * dt * .5;
        else if (m.kind === 'hot') m.node.visible = on;
        else if (m.kind === 'cart' && on) m.node.position.z = (m.z0 ??= m.node.position.z) + Math.sin(t * 1.6) * .14;
        else if (m.kind === 'hammer') m.node.rotation.z = on ? -Math.abs(Math.sin(t * 5)) * .9 : 0;
        else if (m.kind === 'flag') m.node.rotation.y = Math.sin(t * 3 + b.obj.position.x) * .3;
      }
      if (on && b.smoke.length && this.lod !== 'low') {
        b.puffT = (b.puffT || Math.random() * .7) - dt;
        if (b.puffT <= 0) {
          b.puffT = .7;
          for (const s of b.smoke) if (this.puffs.length < MAXPUFF) this.puffs.push({ p: b.obj.localToWorld(s.clone()), age: 0, drift: Math.random() * 6.28 });
        }
      }
    }
    // smoke: rises, swells, drifts, and shrinks away
    const m = _m, q = _q, sc = _sc, pos = _pos;
    this.puffs = this.puffs.filter(p => (p.age += dt) < (p.life || 3.2));
    this.puffs.forEach((p, i) => {
      // dust from a build rolls out along the ground and thins (Juice part 1)
      if (p.out) { const a = p.age / p.life; pos.set(p.p.x + p.out[0] * a * .45, p.p.y + a * .2, p.p.z + p.out[1] * a * .45); sc.setScalar((1 + a * 1.4) * (1 - a)); m.compose(pos, q, sc); this.smoke.setMatrixAt(i, m); return; }
      const a = p.age / 3.2, s = (.7 + a * 1.6) * (a > .6 ? (1 - a) / .4 : 1);
      pos.set(p.p.x + Math.sin(p.drift + a * 3) * .15 + a * .35, p.p.y + p.age * .42, p.p.z + Math.cos(p.drift) * .1);
      sc.setScalar(s); m.compose(pos, q, sc); this.smoke.setMatrixAt(i, m);
    });
    this.smoke.count = this.puffs.length; this.smoke.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.rise.dispose(); disposeTree(this.group); }
}

const GREEN = new THREE.Color('#7f9150');
/* The river: a ribbon of water, darker in the middle where it runs deep, with pale foam along the banks. One mesh, no
   moving parts (the boats show the current). w is its width in board units. */
export function riverRibbon(pts, look, w = 1.1) {
  const water = new THREE.Color(look.water || '#3f7fa8'), deep = new THREE.Color(look.waterD || '#2f6488'), foam = new THREE.Color(look.foam || '#9cc8d8');
  const m = roadRibbon(pts, [water, deep, foam], w / 1.32, -.03, [[-.66, foam], [-.56, water], [-.3, water], [-.18, deep], [.18, deep], [.3, water], [.56, water], [.66, foam]]);
  m.name = 'river'; m.material.userData.own = true;
  return m;
}
/* A plank bridge wherever the road crosses the river: [mesh]. It arches up to BRIDGE over the water, high enough
   that boats and the steamer's hull pass under it (review of 2026.11.20-10: the steamer sailed through a 0.22 deck),
   and raiders on the road walk over it along the same curve (bridgeLift, used by src/render/battle.js). */
export const BRIDGE = .55;
/* How high the road stands at a point d from the river's middle: flat at BRIDGE over the water, easing down to the
   ground RAMP away. */
export const bridgeLift = d => { const s = Math.min(1, Math.max(0, (RAMP - d) / (RAMP - .55))); return BRIDGE * s * s * (3 - 2 * s); };
export function bridges(road, river, { width = 1.1, waterY = -.03 } = {}) {
  const wet = waterCut(river, width, 0), k = new Kit(), lift = (x, z) => bridgeLift(polyDist(x, z, river).d);
  for (const run of crossings(road, river)) {
    const P = bridgePlan(run, wet, { deckHalf: DECK }), { a: [ax, az], len, ry, ux, uz, sx, sz } = P, segs = Math.max(4, Math.round(len / .16));
    if (!P.wet) continue; // the road meets the river only where both end at the vault: no water to cross
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs * len, t1 = (i + 1) / segs * len, x0 = ax + ux * t0, z0 = az + uz * t0, x1 = ax + ux * t1, z1 = az + uz * t1;
      const h0 = lift(x0, z0), h1 = lift(x1, z1), sl = t1 - t0, rx = -Math.atan2(h1 - h0, sl), l = Math.hypot(sl, h1 - h0) + .02, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, mh = (h0 + h1) / 2;
      k.box(mx, mh - .06, mz, DECK * 2, .06, l, 'woodL', { ry, rx });                                     // the deck, no wider than the road
      k.box(mx, mh - .075, mz, DECK * 2 - .12, .02, l, 'woodD', { ry, rx, ao: false });                  // its dark underside
      if (i % 2) k.box(mx, mh, mz, DECK * 2 + .02, .012, .045, 'woodD', { ry, ao: false });               // a plank
      for (const q of [-1, 1]) k.box(mx + sx * q * (DECK - .03), mh + .15, mz + sz * q * (DECK - .03), .035, .035, l, 'wood', { ry, rx }); // the rails
      if (i % 3 === 0) for (const q of [-1, 1]) k.box(x0 + sx * q * (DECK - .03), h0 - .01, z0 + sz * q * (DECK - .03), .035, .18, .035, 'woodD'); // a baluster
    }
    // the ends of the rails, then the posts: in the water only, each with a pale ring where the current meets it
    for (const t of [0, len]) for (const q of [-1, 1]) k.box(ax + ux * t + sx * q * (DECK - .03), lift(ax + ux * t, az + uz * t) - .01, az + uz * t + sz * q * (DECK - .03), .05, .2, .05, 'woodD');
    for (const [px, pz] of P.posts) {
      const top = lift(px, pz) - .06;
      k.box(px, waterY - .12, pz, .09, top - waterY + .12, .09, 'woodD');
      k.torus(px, waterY + .008, pz, .085, .012, '#cfe6ee', { rx: Math.PI / 2, ts: 12, ao: false });
    }
    // a cross brace under the middle, between the posts of each pair
    for (let i = 0; i + 1 < P.posts.length; i++) { if (P.posts[i][2] !== P.posts[i + 1][2]) continue; const [x0, z0] = P.posts[i], [x1, z1] = P.posts[i + 1], m = lift((x0 + x1) / 2, (z0 + z1) / 2); k.box((x0 + x1) / 2, m - .2, (z0 + z1) / 2, DECK * 2 - .1, .04, .04, 'woodD', { ry }); }
  }
  return k.parts.solid.length ? [k.build()] : [];
}
/* The deck's half width: the road ribbon is 0.66 each side, the deck a little less, so the road leads onto it and
   water shows past its rails. */
const DECK = .5;

/* The road: a flat ribbon of packed dirt along the polyline, with two dark wheel ruts and lighter edges; w scales
   its width (the empire map's routes are narrower). */
export function roadRibbon(pts, [dirt, rut, edge], w = 1, y = .015, cross = null, cut = null) {
  const path = new THREE.CurvePath();
  for (let i = 0; i < pts.length - 1; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(pts[i][0], 0, pts[i][1]), new THREE.Vector3(pts[i + 1][0], 0, pts[i + 1][1])));
  const n = Math.ceil(path.getLength() / .2), samples = path.getSpacedPoints(n);
  // smooth the corners a little so the road bends instead of kinking
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < samples.length - 1; i++) samples[i].lerp(samples[i - 1].clone().add(samples[i + 1]).multiplyScalar(.5), .5);
  // bands across the road: [offset from center, color]
  const bands = cross || [[-.66, edge], [-.52, dirt], [-.3, dirt], [-.24, rut], [-.17, dirt], [.17, dirt], [.24, rut], [.3, dirt], [.52, dirt], [.66, edge]];
  const pos = [], col = [], idx = [], gone = [];
  samples.forEach((p, i) => {
    const a = samples[Math.max(0, i - 1)], b = samples[Math.min(samples.length - 1, i + 1)], dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1;
    const nx = -dz / L, nz = dx / L, j = ((i * 7919) % 13) / 13 * .06;
    for (const [o, c] of bands) { const x = p.x + nx * o * w, z = p.z + nz * o * w; pos.push(x, y, z); col.push(c.r * (1 - j), c.g * (1 - j), c.b * (1 - j)); gone.push(!!cut && cut(x, z)); }
    if (i) {
      const w = bands.length, s0 = (i - 1) * w, s1 = i * w, tri = (a, b, c) => { if (!gone[a] && !gone[b] && !gone[c]) idx.push(a, b, c); };
      for (let k = 0; k < w - 1; k++) { tri(s0 + k, s0 + k + 1, s1 + k); tri(s0 + k + 1, s1 + k + 1, s1 + k); } // counter-clockwise from above
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.receiveShadow = true; m.name = 'road';
  return m;
}

/* The shared kit materials a building's still meshes are merged by (a mesh with its own material keeps drawing alone). */
export const MERGED = new Set(Object.values(MAT));
export function disposeTree(o) {
  o.traverse(n => { if (n.geometry) n.geometry.dispose(); if (n.material && n.material.userData && n.material.userData.own) n.material.dispose(); });
}
