/* The battle on a board: stone pads on the empty tower spots, the towers (their heads turn to their target), the
   raiders walking the road with health bars, and the shots, blasts, frost rings and poison clouds, drawn from the
   defense events. Reads the town; never changes it.
   Smooth motion: the simulation moves in 0.25 s steps, so each raider is drawn between its last two simulated
   places by the clock's alpha (how far into the next step it is) instead of jumping four times a second.
   Effects come from pools: meshes and their materials are made once and reused, never made per hit.
   Mortar pits (the far pads) get a ring of sandbags instead of a stone pad. A Mortar's shell flies a high arc for its
   flight time while a red ring on the ground closes in on where it will land; Shrapnel's burning ground is drawn from
   the town's fires, one pooled disc each. */
import * as THREE from 'three';
import { makeTower } from '../assets/models/units.js';
import { FoeBatches } from './foe-batch.js';
import { part, mergeStatic, mergeMeshes, relMatrix } from './kit.js';
import { lanesOf, speedOf, jamLeft } from '../core/defense.js';
import { isPitSpot, laneDefs, laneHides } from '../data/towns/index.js';
import { polyDist } from './terrain.js';
import { bridgeLift, DOCK } from './board.js';
import { pointAt } from '../core/path.js';
import { FOES, JAM } from '../data/foes.js';
import { FIRE } from '../data/towers.js';
import { disposeTree, MERGED } from './board.js';
import { padFooting, blobMesh } from './dress.js';
import { barPlan } from './bar-plan.js';
const _up = new THREE.Vector3(0, 1, 0), FOE_BLOBS = 96, _bm = new THREE.Matrix4(), _bp = new THREE.Vector3(), _bs = new THREE.Vector3(), _bq = new THREE.Quaternion();

const towerKey = t => t.kind + (t.path || '') + (t.fork || '') + (t.level >= 6 ? 2 : t.level >= 3 ? 1 : 0);
const BAR_BACK = new THREE.Color('#1d120c'), BAR_FILL = new THREE.Color('#f07067');
const _bx = new THREE.Vector3(), _bo = new THREE.Vector3(), _br = new THREE.Vector3(), _bu = new THREE.Vector3();
const _bars = [], _plan = []; // each bar on the screen plane this frame, and its place (barPlan)
const FX = {
  bolt: new THREE.MeshBasicMaterial({ color: '#ffe6b0' }),
  ball: new THREE.MeshStandardMaterial({ color: '#2b2830', metalness: .6, roughness: .4 }),
  boom: new THREE.MeshBasicMaterial({ color: '#ffb35a', transparent: true, depthWrite: false }),
  frost: new THREE.MeshBasicMaterial({ color: '#b8ecff', transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  flask: new THREE.MeshStandardMaterial({ color: '#7ad36a', emissive: '#1e4a10' }),
  cloud: new THREE.MeshBasicMaterial({ color: '#8fd57a', transparent: true, depthWrite: false }),
  rocket: new THREE.MeshBasicMaterial({ color: '#d9573c' }),
  trail: new THREE.MeshBasicMaterial({ color: '#e8dcc8', transparent: true, depthWrite: false }),
  spark: new THREE.MeshBasicMaterial({ color: '#d8f2ff', transparent: true, depthWrite: false }),
  // a Jammer's pulse and the crackle on a jammed tower (Radium Springs part 2b), in the fissure's green
  jam: new THREE.MeshBasicMaterial({ color: '#7dff9a', transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  jamspark: new THREE.MeshBasicMaterial({ color: '#b8ffc4', transparent: true, depthWrite: false }),
  mark: new THREE.MeshBasicMaterial({ color: '#2a1408', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, fog: false }),
  // a Shockwave shell's ring of dust thrown out along the ground (the Mortar's fork, 2026.12.02-7)
  // dark, with a pale ring just inside it, so it reads on the Gulch's pale sand and the Mesa's red ground alike (clarity fix
  // 8bb2 item 3: the pale ring alone barely showed on the Gulch's ground)
  dust: new THREE.MeshBasicMaterial({ color: '#5a3a20', transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  dustpale: new THREE.MeshBasicMaterial({ color: '#f4e6c6', transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  // a jammed tower's static: a green bubble round its head, pulsing, for as long as it is jammed (clarity fix 8bd item 1)
  jambubble: new THREE.MeshBasicMaterial({ color: '#7dff9a', transparent: true, opacity: .34, depthWrite: false }),
  fire: new THREE.MeshBasicMaterial({ color: '#ff8a2a', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, fog: false }),
};
// which geometry and material each kind of effect uses; fading kinds get their own material per pooled mesh
const KINDS = {
  bolt: ['bolt', 'bolt', false], ball: ['ball', 'ball', false], flask: ['flask', 'flask', false],
  ring: ['ring', 'frost', true], boom: ['boom', 'boom', true], cloud: ['cloud', 'cloud', true],
  shell: ['shell', 'ball', false], mark: ['mark', 'mark', true], rocket: ['rocket', 'rocket', false], trail: ['cloud', 'trail', true],
  spark: ['spark', 'spark', true], jamring: ['ring', 'jam', true], jamspark: ['spark', 'jamspark', true],
  dustring: ['ring', 'dust', true], dustpale: ['ring', 'dustpale', true],
  // never taken from the pool (each tower has its own, this.bubbles): here so the warm-up builds its shader
  jambubble: ['bubble', 'jambubble', false],
};
const GEO = {
  bolt: new THREE.BoxGeometry(.32, .03, .03), ball: new THREE.IcosahedronGeometry(.08, 1), boom: new THREE.IcosahedronGeometry(1, 1),
  ring: new THREE.RingGeometry(.9, 1, 32).rotateX(-Math.PI / 2), flask: new THREE.IcosahedronGeometry(.07, 0), cloud: new THREE.IcosahedronGeometry(1, 1),
  shell: new THREE.IcosahedronGeometry(.19, 1), mark: new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), // a dark spot that grows as the shell falls, like its shadow (review of 2026.11.20-15: a red ring had no explainer and cut the Mortar's ring)
  fire: new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), bubble: new THREE.IcosahedronGeometry(1, 2),
  spark: new THREE.BoxGeometry(.045, .045, 1), // a unit length along z, stretched and pointed down each leg of a spark
  rocket: new THREE.ConeGeometry(.06, .3, 6).rotateX(Math.PI / 2), // nose along +z, so lookAt points it where it flies
};
const _ra = new THREE.Vector3();
// how high an air boss flies once its stage brings it low (the pirate airship, part 2c), against the sky lane's 1.7
const LOW_Y = .7;

export class Battle {
  constructor(board, game) {
    this.board = board; this.town = board.town; this.game = game; this.drawn = {};
    this.group = new THREE.Group(); this.group.name = 'battle'; board.group.add(this.group);
    this.lanes = lanesOf(this.town);
    this.river = this.town.def.board.river ? this.town.def.board.river.path : null; // raiders cross it on bridges (its path only: the leg into the vault lifted raiders by the vault, 2026-11-22)
    const B0 = this.town.def.board;
    this.roadPts = [...B0.road, B0.vault]; // the road as points, for the steamer's stack (the lanes are path objects) // raiders stay hidden inside their lane's entrance
    this.hideS = laneHides(B0);
    // what each lane is (road, river, sky): boats bob on the water, airships fly at the sky lane's height (part 2b)
    this.laneKeys = laneDefs(B0).map(l => l.key); this.skyY = (B0.sky && B0.sky.height) || 1.7;
    // a boat is drawn no farther than the landing at the water's end, where it ties up until it reaches the vault (8aq)
    this.dockS = this.lanes.map((L, i) => this.laneKeys[i] === 'river' ? Math.max(0, L.length - DOCK) : Infinity);
    this.pads = []; this.towers = new Map(); this.foes = new Map(); this.fx = []; this.pool = {}; this.steps = -1;
    // every tower's base (all but its turning head) merged into one mesh per material (Perf headroom part 3b): see mergeBases
    this.bases = new THREE.Group(); this.bases.name = 'towerBases'; this.group.add(this.bases);
    this.baseKey = null; this.baseMerges = 0; this.mergeOn = true; this.towerSet = 0;
    // a soft shadow under each raider, drawn over the road (which pulls itself toward the camera too)
    this.blobs = blobMesh(FOE_BLOBS, .8); this.blobs.material.polygonOffsetFactor = -6; this.blobs.renderOrder = 1;
    this.blobs.count = 0; this.blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(this.blobs);
    // an airship's shadow, lighter and softer than a raider's: at the raiders' darkness it read as a hole or an oil stain
    // on the road (clarity fix 8at item 2)
    this.skyBlobs = blobMesh(FOE_BLOBS, .32, 1); this.skyBlobs.material.polygonOffsetFactor = -6; this.skyBlobs.renderOrder = 1; this.skyBlobs.name = 'skyBlobs';
    this.skyBlobs.count = 0; this.skyBlobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(this.skyBlobs);
    // every hurt raider's health bar in one draw call: a dark back and its red fill as two copies each, drawn far to
    // near so a nearer bar lies over a farther one, as the separate meshes did (perf headroom box, 2026.11.27-5: two
    // draw calls a raider, 50 of them in a busy Mesa wave)
    this.bars = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ depthTest: false, depthWrite: false, transparent: true }), FOE_BLOBS * 2);
    this.bars.material.userData.own = true;
    this.bars.name = 'bars'; this.bars.frustumCulled = false; this.bars.renderOrder = 5; this.bars.count = 0;
    this.bars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < FOE_BLOBS * 2; i++) this.bars.setColorAt(i, i % 2 ? BAR_FILL : BAR_BACK);
    this.group.add(this.bars); this.barList = [];
    // every kind of raider drawn in batches, one draw call a part for all raiders of the kind (src/render/foe-batch.js);
    // every kind is built now, so the warm-up draws each one and no first raider builds a shader mid-wave
    this.foeBatches = new FoeBatches(this.group, Object.keys(FOES), FOE_BLOBS); this.foeList = [];
    this.shadowMoved = false;
    // a stone pad on every spot, merged into one mesh (a tap on a pad finds its spot through the ground: board.spotAt)
    const B = this.town.def.board;
    const pads = B.spots.map(([x, z], i) => {
      const pad = !isPitSpot(B, i)
        ? part(padFooting) // cut stone blocks round a flagstone top (the look pass)
        : part(k => { // a mortar pit: a dug-out floor in a ring of sandbags
          k.cyl(0, 0, 0, .5, .03, 'stoneD', { seg: 12 });
          for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; k.ball(Math.cos(a) * .52, .07, Math.sin(a) * .52, .12, 'sand', { sy: .55, ry: -a }); }
          for (let i = 0; i < 6; i++) { const a = (i + .5) / 6 * 6.283; k.ball(Math.cos(a) * .52, .16, Math.sin(a) * .52, .11, 'sand', { sy: .5, ry: -a }); }
        });
      pad.position.set(x, 0, z); return pad;
    });
    this.group.add(mergeStatic(pads, { cast: false })); pads.forEach(disposeTree);
    this.fires = []; // pooled discs for burning ground
    // a jammed tower's bubble, one per tower spot, made the first time it is jammed (clarity fix 8bd item 1: its ring and
    // crackle in the Jammer's own green read as the Jammer's, and the ring seemed to sit off the tower)
    this.bubbles = new Map();
    this.staged = []; // bosses that reached a stage since the last frame
    this.off = [
      game.bus.on('shot', e => { if (e.town === this.town.id) this.shot(e); }),
      game.bus.on('leak', e => { if (e.town === this.town.id) this.shake = .4; }),
      // a boss reaches a stage (src/data/foes.js, stages): a puff of dust where its crew jumps off or its plates fall
      game.bus.on('stage', e => { if (e.town === this.town.id) this.staged.push(e.foe); }),
      // a Jammer's pulse (part 2b): a green ring out to its reach and a spark to each tower it stopped
      game.bus.on('jam', e => { if (e.town === this.town.id) this.jam(e); }),
    ];
  }
  sync() {
    const seen = new Set();
    for (const t of this.town.towers) {
      seen.add(t.spot);
      const cur = this.towers.get(t.spot), key = towerKey(t);
      if (cur && cur.key === key) continue;
      if (cur) { this.group.remove(cur.obj); this.unpick(cur.obj); disposeTree(cur.obj); }
      const obj = makeTower(t.kind, t.path, t.level, t.fork), [x, z] = this.town.def.board.spots[t.spot];
      obj.position.set(x, .06, z);
      obj.traverse(o => { o.userData.spot = t.spot; if (o.isMesh) this.board.pickables.push(o); });
      if (cur) obj.userData.head.rotation.y = cur.obj.userData.head.rotation.y;
      // its still meshes: everything but the head, drawn in the merged bases while the tower stands still
      const head = new Set(); obj.userData.head.traverse(o => head.add(o));
      const still = []; obj.traverse(o => { if (o.isMesh && !head.has(o)) still.push(o); });
      this.group.add(obj); this.towers.set(t.spot, { obj, key, aim: cur ? cur.aim : Math.PI / 2, still });
      if (cur) obj.position.y = cur.obj.position.y;
      this.towerSet++;
    }
    for (const [spot, cur] of this.towers) if (!seen.has(spot)) { this.group.remove(cur.obj); this.unpick(cur.obj); disposeTree(cur.obj); this.towers.delete(spot); this.towerSet++; }
  }
  /* Draw every still tower's base as one mesh per material: 2 to 4 draw calls for all the towers' bases instead of 2 to 4
     a tower, and the same again in the shadow map. A tower that is lifted (its card is open) or still settling draws its
     own base, so it can rise; its head always draws on its own, since it turns. Rebuilt when the towers or the loose set
     change (a build, an upgrade, a tap). mergeOn false draws each tower's own base (perf.js --ab). */
  mergeBases(loose) {
    this.baseMerges++;
    for (const m of this.bases.children.slice()) { this.bases.remove(m); m.geometry.dispose(); }
    const list = [];
    if (this.mergeOn) for (const [spot, tw] of this.towers) {
      if (loose.has(spot)) continue;
      tw.obj.position.y = .06; // settled: the merged base and the head share one height
      for (const o of tw.still) if (MERGED.has(o.material)) list.push([o, relMatrix(o, this.group)]);
    }
    if (list.length) for (const m of mergeMeshes(list).children.slice()) this.bases.add(m);
    for (const [spot, tw] of this.towers) { const own = !this.mergeOn || loose.has(spot); for (const o of tw.still) o.visible = own || !MERGED.has(o.material); }
  }
  /* Draw the merged bases (true) or each tower's own (false). */
  setMerged(on) { this.mergeOn = !!on; this.baseKey = null; }
  unpick(obj) { const s = new Set(); obj.traverse(o => s.add(o)); this.board.pickables = this.board.pickables.filter(o => !s.has(o)); }

  shot(e) {
    if (e.kind === 'plane') { // the Airfield's patrol: a quick tracer down from where the plane is drawn (src/render/air.js)
      if (this.fx.length > 120 || !this.planes) return;
      const u = this.foes.get(e.foe), to = u ? new THREE.Vector3(u.obj.position.x, u.obj.position.y + .3, u.obj.position.z) : new THREE.Vector3(e.to[0], .35, e.to[1]);
      this.add('bolt', { from: this.planes.pos(e.plane || 0, new THREE.Vector3()), to, life: .14, arc: 0, aim: true });
      return;
    }
    if (e.kind === 'militia') { // a worker's rifle: a quick tracer from beside the road
      if (this.fx.length > 120) return;
      const u = this.foes.get(e.foe), to = u ? new THREE.Vector3(u.obj.position.x, .35, u.obj.position.z) : new THREE.Vector3(e.to[0], .35, e.to[1]);
      this.add('bolt', { from: new THREE.Vector3(e.from[0], .32, e.from[1]), to, life: .12, arc: 0, aim: true });
      return;
    }
    const tw = this.towers.get(e.spot); if (!tw) return;
    const [fx, fz] = e.from, [tx, tz] = e.to;
    tw.aim = Math.atan2(-(tz - fz), tx - fx);
    // aim at where the target is drawn (a step behind the simulation), so the shot meets it on screen
    const u = this.foes.get(e.foe), y0 = e.kind === 'still' ? .9 : e.kind === 'cannon' ? .5 : .7;
    const from = new THREE.Vector3(fx, y0, fz), to = u ? new THREE.Vector3(u.obj.position.x, .35, u.obj.position.z) : new THREE.Vector3(tx, .35, tz);
    if (this.fx.length > 120) return;
    if (e.rocket != null) { // Rocket Battery: each rocket leaves the rack on its own arc and follows its raider (it seeks)
      const muzzle = new THREE.Vector3(fx, .62 + (e.rocket >> 1) * .1, fz), r = this.add('rocket', { from: muzzle, to, life: e.flight, arc: .7 + e.rocket * .22, then: 'boom', foe: e.foe, nose: true, puff: 0 });
      r.mesh.position.copy(muzzle);
      return;
    }
    if (e.flight) { // a lobbed shell: a high arc to where it will land, and its shadow growing on the ground there
      // a Barrage's shells leave the three barrels side by side, each on its own arc (salvo, 0 the middle one)
      const j = e.salvo || 0, side = j ? (j % 2 ? .14 : -.14) : 0, land = new THREE.Vector3(tx, .05, tz), muzzle = new THREE.Vector3(fx + side, .75, fz - side);
      this.add('shell', { from: muzzle, to: land, life: e.flight + .1 + j * .06, arc: 3.2 - j * .3, then: e.push ? 'shock' : 'bigboom', splash: e.splash || 1.3 });
      const m = this.add('mark', { life: e.flight + .1, mark: e.splash || 1.3 }); m.mesh.position.set(tx, .04, tz);
      return;
    }
    if (e.chain) { // the Tesla Coil: a jagged spark from the ball to each raider in turn (two legs a jump, bent at a point beside the line)
      const at = id => { const v = this.foes.get(id); return v ? new THREE.Vector3(v.obj.position.x, v.obj.position.y + (v.obj.userData.air ? .35 : .4), v.obj.position.z) : null; };
      let a = new THREE.Vector3(fx, 1.05, fz);
      e.chain.forEach((id, j) => {
        const b = at(id) || new THREE.Vector3(e.pts[j][0], .4, e.pts[j][1]), m = a.clone().lerp(b, .5), side = ((id * 7 + j * 3) % 5 - 2) * .06;
        m.x += (b.z - a.z) * side; m.z -= (b.x - a.x) * side; m.y += .12;
        for (const [p, q] of [[a, m], [m, b]]) if (this.fx.length < 120) { const s = this.add('spark', { life: .16, seg: true }); s.mesh.position.copy(p).lerp(q, .5); s.mesh.lookAt(q); s.mesh.scale.set(1, 1, Math.max(.01, p.distanceTo(q))); }
        a = b;
      });
      return;
    }
    if (e.kind === 'crossbow') this.add('bolt', { from, to, life: e.pierce > 1 ? .24 : .18, arc: 0, aim: true });
    else if (e.kind === 'cannon') this.add('ball', { from, to, life: .45, arc: .9, then: 'boom' });
    else if (e.kind === 'still') this.add('flask', { from, to, life: .5, arc: 1.1, then: 'cloud' });
    else if (e.kind === 'frost') { const f = this.add('ring', { life: .5, ring: e.ring ? Math.max(.6, e.ring - .3) : 2.1 }); f.mesh.position.set(fx, .12, fz); }
  }
  /* A Jammer's pulse: a green ring from where it is drawn out to its reach, and a bent spark to each tower it stopped. */
  jam(e) {
    if (this.fx.length > 110) return;
    const u = this.foes.get(e.foe), x = u ? u.obj.position.x : e.at[0], z = u ? u.obj.position.z : e.at[1];
    // two rings side by side read as one thick one on the sand (fresh-eyes read of part 2b: one thin pale ring was missed)
    // the rings stay where the pulse went off for as long as its jam lasts, so a tower still jammed always stands inside
    // a ring (Marks theme 4 item 3: a Crossbow jammed by an earlier pulse wore its bubble outside the newest ring)
    for (const d of [.3, .42]) { const r = this.add('jamring', { life: JAM.seconds, snap: true, ring: Math.max(.6, e.reach - d) }); r.mesh.position.set(x, .14, z); }
    const a = new THREE.Vector3(x, .95, z);
    for (const spot of e.spots) {
      const tw = this.towers.get(spot); if (!tw || this.fx.length > 116) continue;
      const b = new THREE.Vector3(tw.obj.position.x, .8, tw.obj.position.z), m = a.clone().lerp(b, .5);
      m.x += (b.z - a.z) * .12; m.z -= (b.x - a.x) * .12; m.y += .15;
      for (const [p, q] of [[a, m], [m, b]]) { const s = this.add('jamspark', { life: .3, seg: true }); s.mesh.position.copy(p).lerp(q, .5); s.mesh.lookAt(q); s.mesh.scale.set(1.3, 1.3, Math.max(.01, p.distanceTo(q))); }
    }
  }
  /* An effect from the pool, put on a list of live effects (this.fx unless given). */
  add(kind, f, list = this.fx) {
    const free = this.pool[kind] || (this.pool[kind] = []);
    let mesh = free.pop();
    if (!mesh) {
      const [g, m, own] = KINDS[kind];
      mesh = new THREE.Mesh(GEO[g], own ? FX[m].clone() : FX[m]); // a fading kind gets its own material, once
      this.group.add(mesh); this.made = (this.made || 0) + 1;
    }
    mesh.visible = true; mesh.scale.set(1, 1, 1); mesh.rotation.set(0, 0, 0);
    f.kind = kind; f.mesh = mesh; f.age = 0; list.push(f);
    // how many of each kind were drawn, for the smoke checks (the spark of a Tesla Coil)
    this.drawn[kind] = (this.drawn[kind] || 0) + 1;
    return f;
  }
  release(f) { f.mesh.visible = false; this.pool[f.kind].push(f.mesh); }
  /* Build every shader a wave needs while the town loads: one of each raider, a health bar and one of each effect, then
     put them away (the effects into their pools). Without it the first raider on screen and the first shot of each kind
     each built a shader mid-wave, a frame of 150 ms on a slow phone and a raider that hopped (perf drift box,
     2026.11.26-9: the Mesa case found it). Many GPUs (and the software one tools/perf.js uses) finish a shader only the
     first time it draws, so the set is also drawn once, in front of the camera, into a tiny target nobody sees. */
  warm(renderer, scene, cam, target = null) {
    const tmp = new THREE.Group(); this.group.add(tmp);
    const fx = Object.keys(KINDS).map(k => this.add(k, { life: 0 }, []));
    const ahead = cam.getWorldDirection(new THREE.Vector3()).multiplyScalar(3).add(cam.position);
    tmp.position.copy(this.group.worldToLocal(ahead));
    for (const f of fx) f.mesh.position.copy(tmp.position);
    // the frame's own target when it has one (the FXAA target, which the frame then draws over), else a small one like it
    const rt = target || new THREE.WebGLRenderTarget(256, 256, { depthBuffer: true, stencilBuffer: false });
    if (!target) { rt.isXRRenderTarget = true; rt.texture.colorSpace = THREE.SRGBColorSpace; rt.texture.internalFormat = 'RGBA8'; }
    // every instanced set (tumbleweeds, birds, raider shadows) draws one copy in front of the camera too, since an empty
    // set or one whose copies are all shrunk away draws no pixels: the Mesa's first tumbleweeds cost a 130 ms frame on the
    // software GPU six seconds in, with every shader already built
    const empty = [], put = new THREE.Matrix4();
    scene.updateMatrixWorld();
    scene.traverse(o => {
      if (!o.isInstancedMesh || !o.instanceMatrix.count) return;
      const keep = { o, count: o.count, visible: o.visible, fc: o.frustumCulled, m: new THREE.Matrix4() };
      o.getMatrixAt(0, keep.m); empty.push(keep);
      o.setMatrixAt(0, put.makeTranslation(o.worldToLocal(ahead.clone()))); o.instanceMatrix.needsUpdate = true;
      o.count = Math.max(1, o.count); o.visible = true; o.frustumCulled = false;
    });
    const was = renderer.getRenderTarget();
    try { renderer.compile(scene, cam); renderer.setRenderTarget(rt); renderer.render(scene, cam); }
    catch (e) { console.warn('shader warm-up failed:', e.message); }
    renderer.setRenderTarget(was); if (!target) rt.dispose();
    for (const k of empty) { const o = k.o; o.setMatrixAt(0, k.m); o.instanceMatrix.needsUpdate = true; o.count = k.count; o.visible = k.visible; o.frustumCulled = k.fc; }
    for (const f of fx) this.release(f);
    this.group.remove(tmp);
  }

  /* The health bars of every hurt raider in sight, facing the camera: a back (the bar's full width plus a rim) and the
     fill from its left end, as wide as the health left. */
  drawBars(cam) {
    const list = this.barList; list.length = 0;
    for (const u of this.foes.values()) if (u.obj.visible && u.hp < .999) { u.camD = u.obj.position.distanceToSquared(cam.position); list.push(u); }
    list.sort((a, b) => b.camD - a.camD); // far first, so a nearer bar draws over it
    let n = 0;
    if (list.length > FOE_BLOBS) list.length = FOE_BLOBS;
    _br.set(1, 0, 0).applyQuaternion(cam.quaternion); _bu.set(0, 1, 0).applyQuaternion(cam.quaternion);
    // every bar's place on the screen plane first, then the plan: side by side they narrow over their own raiders, and
    // only bars almost on top of each other rise, far ones first (barPlan, clarity fix 8aa)
    const bars = _bars; bars.length = list.length;
    for (let i = 0; i < list.length; i++) {
      const u = list[i], k = u.obj.scale.x, at = _bp.copy(u.obj.position); at.y += u.barY * k;
      const b = bars[i] || (bars[i] = [0, 0, 0, 0]); b[0] = at.dot(_br); b[1] = at.dot(_bu); b[2] = (u.w + .06) * k; b[3] = .1 * k;
    }
    const plan = barPlan(bars, _plan);
    for (let i = 0; i < list.length; i++) {
      const u = list[i], k = u.obj.scale.x, r = u.hp, at = _bp.copy(u.obj.position); at.y += u.barY * k;
      // both ease toward the plan, so a bar never hops as raiders pass each other
      u.lift = (u.lift || 0) + (plan[i].lift - (u.lift || 0)) * .3;
      u.bs = (u.bs || 1) + (plan[i].s - (u.bs || 1)) * .3;
      if (u.lift > 1e-4) at.addScaledVector(_bu, u.lift);
      const w = u.w * u.bs;
      _bm.compose(at, cam.quaternion, _bs.set((w + .06 * u.bs) * k, .1 * k, k)); this.bars.setMatrixAt(n++, _bm);
      _bo.copy(at).add(_bx.set(-w * (1 - r) / 2 * k, 0, .001 * k).applyQuaternion(cam.quaternion));
      _bm.compose(_bo, cam.quaternion, _bs.set(Math.max(1e-4, w * r) * k, .06 * k, k)); this.bars.setMatrixAt(n++, _bm);
    }
    this.bars.count = n; this.bars.visible = n > 0; if (n) this.bars.instanceMatrix.needsUpdate = true;
  }
  /* alpha: how far the clock is into the next step (0-1); steps: the game's step count, to see when it moved. */
  update(dt, t, cam, alpha = 1, steps = 0) {
    const ws = this.town.waves, alive = new Set(), moved = steps !== this.steps;
    this.steps = steps;
    for (const f of ws.foes) {
      alive.add(f.id);
      let u = this.foes.get(f.id);
      if (!u) {
        const obj = this.foeBatches.make(f.kind), boss = FOES[f.kind].boss, w = boss ? 1.1 : .55;
        if (boss) obj.scale.setScalar(1.4);
        obj.traverse(o => { if (o.isMesh) o.castShadow = false; }); // a soft shadow under it instead (foeBlobs), on every tier
        // the bar's height over the raider's feet (in the raider's own size, so a boss's sits higher), drawn by this.bars
        this.group.add(obj); u = { obj, barY: obj.userData.barY || (boss ? 1.25 : 1.05), hp: 1, w, boss, kind: f.kind, phase: Math.random() * 6, s0: f.s, s1: f.s }; this.foes.set(f.id, u);
      }
      if (moved) { u.s0 = u.s1; u.s1 = f.s; }
      const s = u.s0 + (u.s1 - u.s0) * alpha;
      const lane = this.lanes[f.lane || 0] || this.lanes[0], sd = Math.min(s, this.dockS[f.lane || 0] ?? Infinity), [x, z] = pointAt(lane, sd), [x2, z2] = pointAt(lane, sd + .3);
      // up the bridge and over (a comment here once swallowed the next two statements, so from 2026.11.19 raiders never
      // turned along the road and showed inside their entrance: review of 2026.11.20-10)
      const key = this.laneKeys[f.lane || 0];
      // an air boss brought low (its stage, f.low) sinks from the sky lane's height to LOW_Y over about a second
      if (key === 'sky') u.lowK = Math.min(1, (u.lowK || 0) + (f.low ? dt * 1.2 : 0));
      u.obj.position.set(x, key === 'sky' ? this.skyY + (LOW_Y - this.skyY) * (u.lowK || 0) + Math.sin(t * 1.3 + u.phase * .1) * .06 : key === 'river' ? -.05 + Math.sin(t * 2.2 + u.phase) * .015 : this.river ? bridgeLift(polyDist(x, z, this.river).d) : 0, z);
      u.obj.rotation.y = Math.atan2(x2 - x, z2 - z); u.obj.visible = s >= this.hideS[f.lane || 0];
      // a boss coming out of its entrance (Juice part 2): one first seen inside it tells the view once, as it comes out
      // (every lane hides its raiders a little way in: 0.6, and 2.2 in the sky's clouds)
      if (u.boss && u.out === undefined) u.out = !(s < this.hideS[f.lane || 0]);
      if (u.boss && !u.out && u.obj.visible) { u.out = true; if (this.onBossOut) this.onBossOut(f.id); }
      // the steamer folds its stack back to pass under a bridge
      if (u.obj.userData.stack) { const want = key === 'river' && polyDist(x, z, this.roadPts).d < 1.3 ? -1.35 : 0, st = u.obj.userData.stack; st.rotation.x += (want - st.rotation.x) * Math.min(1, dt * 5); }
      const walk = f.frozenT > 0 ? 0 : (f.slowT > 0 ? .5 : 1), d = u.obj.userData;
      u.phase += dt * 9 * walk * speedOf(f);
      // a boss shows its stage: the crew gone from the wagon, the plates off the train, steam from the steamer's stack
      const staged = (f.stage || 0) > 0;
      if (d.crew && d.crew.visible === staged) d.crew.visible = !staged;
      if (d.plates && d.plates.visible === staged) d.plates.visible = !staged;
      if (d.ropes && d.ropes.visible !== staged) d.ropes.visible = staged;
      if (staged && d.stack && u.obj.visible && (u.puff = (u.puff || 0) + dt) > .12 && this.fx.length < 110) {
        u.puff = 0; d.stack.getWorldPosition(_ra); _ra.y += .5 * u.obj.scale.y;
        const p = this.add('trail', { life: .9, grow: .3, op: .7 }); p.mesh.position.copy(_ra);
      }
      if (d.legs) d.legs.forEach((l, i) => { l.rotation.x = Math.sin(u.phase + i * Math.PI) * .6 * walk; });
      if (d.wheels) for (const w of d.wheels) w.children[0].rotation.z -= dt * 4 * walk;
      u.hp = Math.max(0, f.hp / f.max);
    }
    for (const id of this.staged) { // a burst of dust at the boss as its stage starts
      const u = this.foes.get(id); if (!u || this.fx.length > 110) continue;
      const p = this.add('trail', { life: .8, grow: 1.1, op: .8 }); p.mesh.position.set(u.obj.position.x, u.obj.userData.air ? u.obj.position.y : .3, u.obj.position.z);
    }
    this.staged.length = 0;
    // a raider's tree holds no geometry of its own (its kind's batches do), so it is only taken away
    for (const [id, u] of this.foes) if (!alive.has(id)) { this.group.remove(u.obj); this.foes.delete(id); }
    this.foeList.length = 0; for (const u of this.foes.values()) this.foeList.push(u.obj);
    this.foeBatches.draw(this.foeList);
    this.drawBars(cam);
    // a soft round shadow under every raider in sight, in one draw call, so raiders need no sun shadow (that redrew the
    // shadow map every frame of a wave: Room on the Silver Falls script gate, 2026.11.21-4)
    let nb = 0, ns = 0;
    for (const u of this.foes.values()) {
      if (!u.obj.visible || nb >= FOE_BLOBS) continue;
      const air = !!u.obj.userData.air && !(u.lowK > .5), w = u.boss ? 1.7 : air ? 1.25 : .95; // an air boss brought low throws a round shadow under it
      // an airship's shadow lies on the ground far under it, long like its gas bag (part 2b)
      _bm.compose(_bp.set(u.obj.position.x, air ? .04 : Math.max(0, u.obj.position.y) + .04, u.obj.position.z), _bq.setFromAxisAngle(_up, u.obj.rotation.y), _bs.set(air ? w * .7 : w, 1, air ? w * 1.5 : w));
      if (air) this.skyBlobs.setMatrixAt(ns++, _bm); else this.blobs.setMatrixAt(nb++, _bm);
    }
    this.blobs.count = nb; this.blobs.visible = nb > 0; if (nb) this.blobs.instanceMatrix.needsUpdate = true;
    this.skyBlobs.count = ns; this.skyBlobs.visible = ns > 0; if (ns) this.skyBlobs.instanceMatrix.needsUpdate = true;
    // towers turn toward their last target; shadowMoved: a tower head turned or a tower rose, so its shadow moved
    this.shadowMoved = false;
    // the towers that draw their own base this frame: the lifted one and any still moving up or down
    const loose = new Set();
    for (const [spot, tw] of this.towers) if (spot === this.lift || Math.abs(tw.obj.position.y - .06) > 1e-3) loose.add(spot);
    let bk = this.towerSet + (this.mergeOn ? '|' : '|off|'); for (const s of loose) bk += s + ',';
    if (bk !== this.baseKey) { this.baseKey = bk; this.mergeBases(loose); }
    // a jammed tower crackles green over its head until it fires again (part 2b): a short spark now and then
    const jammed = new Set(this.town.towers.filter(x => jamLeft(x) > 0).map(x => x.spot));
    FX.jambubble.opacity = .3 + .1 * Math.sin(t * 9); // the tower shows through it (fresh-eyes read of 2026.12.03-5: at .46 it hid the tower)
    for (const [spot, m] of this.bubbles) if (m.visible && !(jammed.has(spot) && this.towers.has(spot))) m.visible = false;
    for (const spot of jammed) {
      const tw = this.towers.get(spot); if (!tw) continue;
      let m = this.bubbles.get(spot);
      if (!m) { m = new THREE.Mesh(GEO.bubble, FX.jambubble); m.renderOrder = 2; m.visible = false; this.group.add(m); this.bubbles.set(spot, m); }
      if (!m.visible) { m.visible = true; this.drawn.jambubble = (this.drawn.jambubble || 0) + 1; }
      // round the tower's head: a third of a pad wide, a little higher than the head's middle
      const o = tw.obj, hy = o.position.y + o.userData.head.position.y * o.scale.y;
      m.position.set(o.position.x, hy + .12, o.position.z); m.scale.setScalar(.42 + .03 * Math.sin(t * 9));
    }
    for (const [spot, tw] of this.towers) {
      // (no ring on the ground round its base any more: the bubble shows it from the map, and a green ring there read as
      // the Jammer's own reach circle, Marks theme 2, 8bh item 6; the ground's green rings are the Jammer's alone)
      if (jammed.has(spot) && (tw.crackle = (tw.crackle || 0) + dt) > .07 && this.fx.length < 110) {
        tw.crackle = 0;
        const a = (t * 7.3 + spot * 2.1) % 6.283, p = new THREE.Vector3(tw.obj.position.x + Math.cos(a) * .22, .7 + ((spot * 13 + Math.floor(t * 9)) % 5) * .08, tw.obj.position.z + Math.sin(a) * .22);
        const q = p.clone().add(new THREE.Vector3(Math.cos(a + 2) * .2, .14, Math.sin(a + 2) * .2)), s = this.add('jamspark', { life: .14, seg: true });
        s.mesh.position.copy(p).lerp(q, .5); s.mesh.lookAt(q); s.mesh.scale.set(1.8, 1.8, p.distanceTo(q) * 1.4);
      }
      const up = spot === this.lift ? .14 : 0, dy = loose.has(spot) ? (.06 + up - tw.obj.position.y) * Math.min(1, dt * 14) : 0; tw.obj.position.y += dy;
      const h = tw.obj.userData.head; let da = tw.aim - h.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da));
      h.rotation.y += da * Math.min(1, dt * 12);
      if (Math.abs(dy) > 1e-4 || Math.abs(da) > 2e-3) this.shadowMoved = true;
      if (tw.obj.userData.float) tw.obj.userData.bar.position.y = Math.sin(t * 2 + tw.obj.position.x) * .05;
    }
    // shots and their effects; what a finished shot sets off (a blast, a cloud) joins the list after this pass,
    // since adding to the list being filtered would lose it (it would never fade or go back to the pool)
    const after = [];
    this.fx = this.fx.filter(f => {
      f.age += dt; const k = Math.min(1, f.age / f.life);
      if (f.from) {
        if (f.foe != null) { const u = this.foes.get(f.foe); if (u) f.to.set(u.obj.position.x, .35, u.obj.position.z); } // a rocket follows its raider
        f.mesh.position.lerpVectors(f.from, f.to, k); f.mesh.position.y += Math.sin(k * Math.PI) * f.arc;
        if (f.aim) f.mesh.rotation.y = Math.atan2(-(f.to.z - f.from.z), f.to.x - f.from.x);
        if (f.nose) { // point along its path, and leave a puff of smoke now and then
          const k2 = Math.min(1, k + .03); _ra.lerpVectors(f.from, f.to, k2); _ra.y += Math.sin(k2 * Math.PI) * f.arc; if (k2 > k) f.mesh.lookAt(_ra);
          if ((f.puff += dt) > .07 && this.fx.length < 110) { f.puff = 0; const p = this.add('trail', { life: .45, grow: .12, op: .55 }, after); p.mesh.position.copy(f.mesh.position); }
        }
      } else if (f.ring) {
        // a Jammer's ring (snap) is out at its full reach in a fifth of its life and fades there, so a frame never shows
        // it inside the towers it stopped (Marks theme 3 item 2: caught mid-grow at half its reach, a jammed Crossbow
        // outside it read as out of reach yet jammed); a Frost Lens's ring still grows as it fades
        // it grows in its first 0.16 sec whatever its life (it lives as long as the jam since Marks theme 4), then fades
        // to a faint ring by the jam's end
        const g = f.snap ? 1 - (1 - Math.min(1, f.age / .16)) ** 2 : k, s = .3 + g * f.ring;
        f.mesh.scale.set(s, 1, s); f.mesh.material.opacity = f.snap ? .8 * (1 - .7 * Math.max(0, f.age - .16) / Math.max(.01, f.life - .16)) : .7 * (1 - k);
      }
      else if (f.seg) f.mesh.material.opacity = .95 * (1 - k * k);
      else if (f.mark) { const s = f.mark * (.35 + k * .65); f.mesh.scale.set(s, 1, s); f.mesh.material.opacity = .12 + .38 * k; }
      else if (f.grow) { const s = f.grow * (.4 + k * .6); f.mesh.scale.set(s, f.flat ? s * .5 : s, s); f.mesh.material.opacity = f.op * (1 - k); }
      if (k < 1) return true;
      this.release(f);
      if (f.then === 'boom') this.add('boom', { life: .3, grow: .55, op: .85 }, after).mesh.position.copy(f.to);
      if (f.then === 'bigboom' || f.then === 'shock') this.add('boom', { life: .4, grow: (f.splash || 1.3) * .75, op: .9 }, after).mesh.position.copy(f.to);
      // Shockwave: a ring of dust runs out over the blast, the raiders in it thrown back
      if (f.then === 'shock') for (const [k2, m] of [['dustring', 1.1], ['dustpale', .92]]) { const r = this.add(k2, { life: .6, ring: (f.splash || 1.3) * m }, after); r.mesh.position.set(f.to.x, .1, f.to.z); }
      if (f.then === 'cloud') this.add('cloud', { life: 1.4, grow: .7, op: .45, flat: true }, after).mesh.position.copy(f.to);
      return false;
    });
    for (const f of after) { f.mesh.scale.setScalar(.01); this.fx.push(f); } // start small: they grow from the next frame
    // burning ground: one pooled disc per fire, flickering, fading as it burns out
    const fires = ws.fires || [];
    while (this.fires.length < fires.length) { const m = new THREE.Mesh(GEO.fire, FX.fire.clone()); m.renderOrder = 2; this.group.add(m); this.fires.push(m); }
    this.fires.forEach((m, i) => {
      const fi = fires[i]; m.visible = !!fi;
      if (!fi) return;
      const k = Math.max(0, Math.min(1, fi.t / FIRE.seconds)), fl = .85 + .15 * Math.sin(t * 23 + i * 1.7);
      m.position.set(fi.at[0], .03, fi.at[1]); m.scale.set(fi.r * fl, 1, fi.r * fl); m.material.opacity = .55 * k * fl;
    });
    // the vault shudders when raiders reach it
    if (this.shake > 0) { this.shake -= dt; const v = this.board.vault; v.position.x = this.town.def.board.vault[0] + Math.sin(t * 60) * .04 * this.shake; }
  }
  dispose() { for (const off of this.off) off(); disposeTree(this.group); }
}
