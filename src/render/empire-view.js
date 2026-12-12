/* The empire map in 3D (GDD.md, Empire map): open country with every town as a small diorama of its board (its
   buildings at their tiers, its road and entrance, its vault and towers) standing on land that fits it (the plan is in
   src/render/empire-plan.js, the models in src/render/empire-land.js), surveyed land with a surveyors' camp where a
   town is not open yet and in the middle where the Capital will stand, and a road from each place's depot in to a
   station at the Capital once it carries goods, with wagons running in and back on it (more as it gets busier), laid
   with rails and run by trains once the Rail Office is founded (their timetable is src/render/empire-trains.js). Cloud shadows drift over all of it. The game keeps running while the map is up. Every gesture
   moves the map under the fingers (src/render/camera.js). startEmpireView returns an api the interface uses. */
import * as THREE from 'three';
import { createScene } from './scene.js';
import { startQuality, autoStep } from './autoquality.js';
import { CameraRig } from './camera.js';
import { makeGround, fbm, sstep, lerp } from './terrain.js';
import { Kit, rng } from './kit.js';
import { roadRibbon, riverRibbon, bridges, disposeTree, tierOf } from './board.js';
import { waterCut, crossings } from './bridge-plan.js';
import { makeBuilding, makeVault, makeStockpile, PROPS } from '../assets/models/gulch.js';
import { makeTower } from '../assets/models/units.js';
import { BUILDINGS } from '../data/buildings.js';
import { TOWNS } from '../data/towns/index.js';
import { DIORAMA, CAPITAL } from '../data/empire.js';
import { mapSites, mapRoutes, focusSites, ownedSites, FOCUS_N, FOCUS_OVER } from '../core/map.js';
import { GOODS } from '../data/goods.js';
import { pathOf, trackOf, shedOf, fleet as timetable, startFleet, stepFleet, placeFleet, wantFor, busy, SHAPE, LANE } from './empire-trains.js';
import { capitalOpen } from '../core/capital.js';
import { Planes } from './air.js';
import { patrolOf, jobCount } from '../core/air.js';
import { makeCity, makeInstitution, cityState } from '../assets/models/capital.js';
import { CITY } from '../data/capital.js';
import { rectDist, gateDist, polyDist, blockers, mesaPlan, flavor, camp, routeKind, duneHeight, turnOf, toMap, footprint, spokeLine, plazaArc, STATION_R, ROUTE_CLEAR } from './empire-plan.js';
import { CLOUD, cloudy, mapMaterials, mesas, flavorModels, fallsModels, creekModels, entranceModels, surveyed, roadModel, railModel, routeBridges, depotModel, stationModel, DECK_Y, engineGeometry, carGeometry, loadGeometry, merged } from './empire-land.js';
import '../assets/models/ridge.js';

const S = DIORAMA, MAXWAGONS = 48, MAXENGINES = 32, MAXCARS = 64;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _e = new THREE.Euler(), _v = new THREE.Vector3();
/* The outline of points on screen ([[x, y]]) as a convex hull, its points in turn (monotone chain). A board turned on the
   ring fills only part of its box on screen, so labels judge their nearness by this (clarity fix 8au). */
export function hullOf(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  for (const q of p) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (hi.length > 1 && cross(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}
/* How far a site reaches on the map (map units): an open town's board at diorama scale, the Capital's plaza, or a
   surveyed plot. */
export const siteRadius = id => {
  const d = TOWNS[id];
  return d ? Math.max(d.board.cols, d.board.rows) * S * .62 : id === 'capital' ? CITY.plaza : 2.2;
};
const RISE = .9; // seconds a newly founded institution takes to rise out of its lot

/* A town's diorama: its board at diorama scale, merged into a few meshes, standing straight on the map's ground (no
   plate under it: the ground there takes the town's own colors), with its entrance. Rebuilt when a tier or a tower
   changes. */
function diorama(town) {
  const B = town.def.board, look = B.look, objs = [];
  const RIV = B.river ? B.river.path.concat([B.vault]) : null, RW = B.river ? B.river.width || 1.1 : 0;
  objs.push(roadRibbon(B.road, [new THREE.Color(look.dirt), new THREE.Color(look.rut), new THREE.Color('#a57a52')], 1, .015, null, RIV ? waterCut(RIV, RW) : null)); // never on the water
  if (RIV) { const w = riverRibbon(RIV, look, RW); w.position.y = .05; objs.push(w, ...bridges(B.road, RIV, { width: RW, waterY: .02 })); }
  objs.push(...entranceModels(B));
  for (const [id, [x, z]] of Object.entries(B.plots)) {
    const level = town.level(id);
    if (!(level > 0) || !BUILDINGS[id]) continue;
    const b = makeBuilding(BUILDINGS[id].model, tierOf(level)); b.obj.position.set(x, 0, z); objs.push(b.obj);
  }
  const vault = town.def.store === 'stockpile' ? makeStockpile() : makeVault(1); vault.position.set(B.vault[0], 0, B.vault[1]); objs.push(vault);
  for (const t of town.towers || []) {
    const o = makeTower(t.kind, t.path, t.level, t.fork), [x, z] = B.spots[t.spot]; o.position.set(x, 0, z); objs.push(o);
  }
  const g = merged(objs);
  g.scale.setScalar(S);
  return g;
}
const signature = town => Object.keys(town.def.board.plots).map(id => tierOf(town.level(id)) * (town.level(id) > 0 ? 1 : 0)).join() + '|' + (town.towers || []).map(t => t.spot + t.kind + t.level + (t.path || '') + (t.fork || '')).join();

/* A supply wagon (one mesh, so every wagon on the map is one instanced draw): bed, canvas cover, wheels, a mule. */
function wagonGeometry() {
  const k = new Kit({ ao: false });
  k.box(0, .1, 0, .3, .1, .5, 'wood');
  k.ball(0, .2, 0, .17, 'cream', { sy: .8, sz: 1.5 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(sx * .17, .02, sz * .17, .08, .04, 'woodD', { rz: Math.PI / 2, seg: 8 });
  k.box(0, .12, .42, .12, .14, .26, 'cloth'); k.box(0, .2, .58, .08, .1, .12, 'cloth');
  for (const sz of [.34, .5]) for (const sx of [-1, 1]) k.box(sx * .04, 0, sz, .03, .13, .03, 'woodD');
  const g = k.build({ cast: true }), mesh = g.children[0], geo = mesh.geometry;
  g.remove(mesh);
  return geo;
}

/* One instanced mesh for a moving kind (wagons, engines, cars). */
function fleet(geo, mat, max) {
  const m = new THREE.InstancedMesh(geo, mat, max);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true;
  return m;
}

export function startEmpireView(canvas, game, { onTap = () => {}, onFrame = () => {}, from = null, meter = null } = {}) {
  const q = startQuality(), v = createScene(canvas, { tier: q.tier, ratio: q.ratio, fov: 36 });
  if (!v) return null;
  const step = autoStep(v, q);
  v.scene.fog.near = 60; v.scene.fog.far = 150; v.cam.far = 260; v.cam.updateProjectionMatrix();
  v.sky.scale.setScalar(2.2);
  const sites = mapSites(game), at = Object.fromEntries(sites.map(s => [s.id, s.at]));
  // the map's box: every board as turned and every entrance's far end, kept even round the Capital so it sits in the
  // middle of the first view (the ring, owner 2026-11-22)
  const span = list => {
    const ext = list.flatMap(s => { const d = TOWNS[s.id]; if (!d) return [s.at]; const B = d.board; return [[0, 0], [B.cols, 0], [0, B.rows], [B.cols, B.rows]].map(p => toMap(s.id, p)).concat(footprint(s.id).gates.map(g => g.b)); });
    const xs = ext.map(p => p[0] - CAPITAL[0]), zs = ext.map(p => p[1] - CAPITAL[1]), hx = Math.max(...xs.map(Math.abs)) + 1.5;
    return [CAPITAL[0] - hx, CAPITAL[0] + hx, CAPITAL[1] + Math.min(...zs) - 8, CAPITAL[1] + Math.max(...zs) + 3.5];
  };
  const [x0, x1, z0, z1] = span(sites); // north and south as far as the land goes, so a phone gets no empty band, with room past the far and near places for their labels
  const center = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
  // the Airfield's planes circle over the place they patrol (src/render/air.js), at the map's scale
  const planes = new Planes(null, { height: 3.2, radius: 3, scale: 3 }); v.scene.add(planes.group);
  const root = new THREE.Group(); root.name = 'empire'; v.scene.add(root);
  const mats = mapMaterials(), add = o => { root.add(mats.apply(o)); return o; };
  // every road and rail bed on the map shares one material (one draw for all of them)
  const ribbonMat = cloudy(new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 }));
  const flat = objs => { for (const o of objs) o.traverse(n => { if (n.isMesh && n.material.userData.own && n.material !== ribbonMat && (n.name === 'road' || n.name === 'rails' || n.name === 'creek')) { n.material.dispose(); n.material = ribbonMat; } }); return objs; };

  // every place's spoke (the ring, part 1b; owner, 2026-11-22: roads come from the vaults): a road from the depot by its
  // vault in to a station on the Capital's plaza, laid out once, clear of every board, entrance and the plaza. Goods
  // between two places ride one spoke in, round the plaza on the road that circles it, and the other out.
  const B = blockers(sites), river = B.river, creek = B.creek, spokes = {}, paths = {};
  for (const s of sites) if (TOWNS[s.id]) spokes[s.id] = spokeLine(s.id, B);
  const tracks = Object.fromEntries(Object.entries(spokes).map(([id, sp]) => [id, trackOf(sp.pts)])); // each spoke's two lanes (empire-trains.js)
  const linkPath = (from, to) => { const k = from + '>' + to, a = spokes[from], b = spokes[to]; if (!paths[k] && a && b) paths[k] = pathOf([...a.pts, ...plazaArc(a.station, b.station), ...b.pts.slice().reverse()]); return paths[k]; };
  const plazaLoop = Array.from({ length: 49 }, (_, i) => { const t = i / 48 * Math.PI * 2; return [CAPITAL[0] + Math.sin(t) * STATION_R(), CAPITAL[1] + Math.cos(t) * STATION_R()]; });
  const pathPts = Object.values(spokes).map(p => p.pts);
  // land not open yet takes only a hint of its town's colors (the ground is laid once, when the map opens)
  const feet = B.towns.map(([id, f]) => [id, f, TOWNS[id].board.look, game.towns[id] ? 1 : .35]);
  const height = (x, z) => {
    let h = (fbm(x * .07 + 2, z * .07) - .45) * 2.4 + (fbm(x * .4, z * .4) - .5) * .25, flat = 0, road = 0;
    for (const [, f] of feet) {
      flat = Math.max(flat, 1 - sstep(.3, 3, rectDist(x, z, f.rect)));
      for (const g of f.gates) flat = Math.max(flat, 1 - sstep(0, 2.5, gateDist(x, z, g)));
    }
    for (const s of sites) if (!TOWNS[s.id]) flat = Math.max(flat, 1 - sstep(siteRadius(s.id) + .4, siteRadius(s.id) + 3, Math.hypot(x - s.at[0], z - s.at[1])));
    for (const pts of pathPts) road = Math.max(road, 1 - sstep(1.2, 4, polyDist(x, z, pts)));
    if (river) road = Math.max(road, 1 - sstep(river.width, river.width + 3, polyDist(x, z, river.pts)));
    if (creek) road = Math.max(road, 1 - sstep(creek.width, creek.width + 2.5, polyDist(x, z, creek.pts)));
    flat = Math.max(flat, road);
    h = Math.max(-.3, h);
    return lerp(h, -.02, flat) + duneHeight(x, z) * (1 - road);
  };
  // the ground: open desert, and round each board its own town's colors, so a town sits on its land with no tile under it
  const sand = new THREE.Color('#d8b382'), sandD = new THREE.Color('#bf9465'), tint = new THREE.Color(), tint2 = new THREE.Color();
  const bank = new THREE.Color('#8f9a5a'), bedC = new THREE.Color('#e4cc9c'), pineG = new THREE.Color('#a7a072');
  const color = (x, z, c) => {
    c.copy(sand).lerp(sandD, fbm(x * .3 + 3, z * .3));
    for (const [id, f, look, open] of feet) {
      let d = rectDist(x, z, f.rect);
      for (const g of f.gates) d = Math.min(d, gateDist(x, z, g) + .8);
      if (d > 7) continue;
      tint.set(look.sand).lerp(tint2.set(look.sandD), fbm(x * .5 + 9, z * .5) * .8);
      c.lerp(tint, (1 - sstep(-1.2, 3.2, d)) * open * .8);
      if (id === 'pinehollow') c.lerp(pineG, (1 - sstep(1, 7, d)) * .35);
    }
    if (river) { const d = polyDist(x, z, river.pts); if (d < 1.8) c.lerp(bank, (1 - sstep(.4, 1.8, d)) * .4); }
    if (creek) { const d = polyDist(x, z, creek.pts); if (d < 1.4) c.lerp(bedC, (1 - sstep(.3, 1.4, d)) * .5); }
  };
  const W = Math.max(90, (x1 - x0) + 50), D = Math.max(100, (z1 - z0) + 50);
  const ground = makeGround({ cx: center.x, cz: center.z, w: W, d: D, seg: 110, height, color });
  add(ground);
  // the land: varied mesas round the edge, the land that fits each town, the river and the falls, the dry creek, and
  // scenery between the towns, merged into a few meshes
  const free = (x, z, m) => !B.hit(x, z, m) && !pathPts.some(pts => polyDist(x, z, pts) < ROUTE_CLEAR + m) && !(river && polyDist(x, z, river.pts) < river.width * .6 + m) && !(creek && polyDist(x, z, creek.pts) < creek.width * .6 + m * .5);
  const land = [...mesas(mesaPlan({ x0, x1, z0, z1 }, sites))];
  for (const s of sites) if (TOWNS[s.id]) land.push(...flavorModels(flavor(s.id, free).map(p => ({ ...p, y: Math.max(0, height(p.x, p.z)) - .02 }))));
  if (river) land.push(...fallsModels(river));
  if (creek) land.push(...flat(creekModels(creek)));
  const R = rng(41);
  for (let i = 0, placed = 0; i < 500 && placed < 60; i++) {
    const x = x0 - 3 + R() * (x1 - x0 + 6), z = z0 - 3 + R() * (z1 - z0 + 6);
    if (!free(x, z, 1.1)) continue;
    const nearPines = at.pinehollow && Math.hypot(x - at.pinehollow[0], z - at.pinehollow[1]) < 9;
    const kind = nearPines ? (R() < .55 ? 'tree' : 'shrub') : R() < .35 ? 'cactus' : R() < .55 ? 'rock' : R() < .8 ? 'shrub' : 'boulder', o = PROPS[kind](1, i * 7);
    o.position.set(x, Math.max(0, height(x, z)) - .02, z); o.rotation.y = R() * 6; o.scale.setScalar(.9 + R() * .8);
    land.push(o); placed++;
  }
  add(merged(land));

  v.sun.position.set(center.x - 14, 26, center.z + 12); v.sun.target.position.copy(center);
  const sc = v.sun.shadow.camera, half = Math.max(x1 - x0, z1 - z0) / 2 + 2; sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.far = 90; sc.updateProjectionMatrix();

  // the dioramas and the surveyed land, kept in step with the game once a second
  const dio = {}, plots = {};
  const placeSites = () => {
    for (const s of sites) {
      const town = game.towns[s.id];
      if (town) {
        if (plots[s.id]) { root.remove(plots[s.id]); disposeTree(plots[s.id]); delete plots[s.id]; }
        const sig = signature(town), cur = dio[s.id];
        if (cur && cur.sig === sig) continue;
        if (cur) { root.remove(cur.obj); disposeTree(cur.obj); }
        const board = diorama(town), TB = town.def.board, obj = new THREE.Group();
        // turned so its entrance faces away from the Capital (empire-plan.js, turnOf)
        board.position.set(-TB.cols / 2 * S, 0, -TB.rows / 2 * S); obj.add(board); obj.position.set(s.at[0], 0, s.at[1]); obj.rotation.y = turnOf(s.id);
        add(obj); dio[s.id] = { obj, sig };
      } else if (s.capital && capitalOpen(game)) {
        if (plots[s.id]) { root.remove(plots[s.id]); disposeTree(plots[s.id]); delete plots[s.id]; }
        placeCity(s);
      } else if (!plots[s.id]) {
        const o = surveyed(s.capital, camp([0, 0])); o.position.set(s.at[0], 0, s.at[1]); if (TOWNS[s.id]) o.rotation.y = turnOf(s.id);
        // a town with a river shows it running across its plot already, so the river from the falls ends somewhere
        const TB = TOWNS[s.id] && TOWNS[s.id].board;
        if (TB && TB.river) { const w = riverRibbon(TB.river.path.concat([TB.vault]).map(p => [(p[0] - TB.cols / 2) * S, (p[1] - TB.rows / 2) * S]), TB.look, (TB.river.width || 1.1) * S); w.position.y = .004; o.add(w);
          // it ends in a pond where the town's vault will stand
          const pond = new THREE.Mesh(new THREE.CircleGeometry(.62, 14).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: TB.look.water || '#3f7fa8' })); pond.material.userData.own = true;
          pond.position.set((TB.vault[0] - TB.cols / 2) * S, .006, (TB.vault[1] - TB.rows / 2) * S); o.add(pond); }
        add(o); plots[s.id] = o;
      }
    }
  };
  // the Capital's city: rebuilt when an institution is founded or the contract board changes. A newly founded
  // institution rises out of its lot on its own, then is merged back into the city.
  const rising = {};
  function placeCity(s) {
    const st = cityState(game.shared.capital, game.shared.tree), cur = dio[s.id];
    const fresh = cur ? st.founded.filter(id => !cur.founded.includes(id) && !rising[id]) : [];
    for (const id of fresh) { const o = makeInstitution(id); o.position.x += s.at[0]; o.position.z += s.at[1]; o.position.y = .02; o.scale.set(.7, .01, .7); add(o); rising[id] = { obj: o, t: 0 }; }
    const key = st.key + '|' + Object.keys(rising).join();
    if (cur && cur.sig === key) return;
    if (cur) { root.remove(cur.obj); disposeTree(cur.obj); }
    const obj = makeCity({ ...st, skip: Object.keys(rising) }); obj.position.set(s.at[0], .02, s.at[1]);
    add(obj); dio[s.id] = { obj, sig: key, founded: st.founded.slice() };
  }
  const riseCity = dt => {
    let done = false;
    for (const [id, r] of Object.entries(rising)) {
      r.t += dt;
      const u = Math.min(1, r.t / RISE), back = 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2; // ease out with a small overshoot
      r.obj.scale.set(.7 + .3 * Math.min(1, u * 1.6), Math.max(.01, back), .7 + .3 * Math.min(1, u * 1.6));
      if (u >= 1) { root.remove(r.obj); disposeTree(r.obj); delete rising[id]; done = true; }
    }
    if (done) placeCity(capSite);
  };
  const capSite = sites.find(s => s.capital);
  placeSites();

  // routes: each place's spoke is laid (a dirt road, or rails once the Rail Office is founded) when a link through it
  // first carries goods, with its depot and its station, and the road round the plaza once. A plank bridge carries a
  // route over the river. laid: what is drawn, by spoke id, and 'plaza'.
  const routes = {}, laid = {};
  let kind = routeKind(game);
  const lay = (id, pts, spoke) => {
    const wet = river ? waterCut(river.pts, river.width) : null; // the route stops at the water, the bridge carries it over
    const tr = spoke ? tracks[id] : null, rail = kind === 'rail' && spoke;
    const parts = flat(rail ? railModel(pts, wet, [tr.inLane, tr.outLane, tr.cross]) : roadModel(pts, wet));
    if (river) parts.push(...routeBridges(pts, river, rail, spoke ? [LANE, -LANE] : null));
    if (spoke) { const sh = shedOf(tr); parts.push(depotModel([sh.x, sh.z], sh.yaw), stationModel(pts, LANE)); }
    const road = merged(parts, { cast: false }); road.name = rail ? 'rails' : 'road'; add(road); laid[id] = road;
  };
  // each spoke's timetables (wagons and trains; the ring, part 2), and what its cars carry: in, the goods it sends to
  // the Capital, out, the goods it gets back (as colors)
  const fleets = {}, loads = {};
  let started = false;
  const placeRoutes = () => {
    const k = routeKind(game);
    if (k !== kind) { kind = k; for (const r of Object.values(laid)) { root.remove(r); disposeTree(r); } for (const key of Object.keys(laid)) delete laid[key]; }
    const goods = {};
    for (const l of mapRoutes(game)) {
      const path = linkPath(l.from, l.to);
      if (!path || path.pts.length < 2) continue;
      for (const id of [l.from, l.to]) {
        if (!laid[id]) lay(id, spokes[id].pts, true);
        if (!fleets[id]) fleets[id] = { road: timetable(tracks[id], 'road'), rail: timetable(tracks[id], 'rail') };
        const g = goods[id] || (goods[id] = { keys: [], in: new Set(), out: new Set() });
        g.keys.push(l.key);
        for (const good of l.goods) g[id === l.from ? 'in' : 'out'].add(good);
      }
      if (!laid.plaza) lay('plaza', plazaLoop, false);
      if (!routes[l.key]) routes[l.key] = path;
    }
    for (const [id, g] of Object.entries(goods)) loads[id] = { keys: g.keys, in: [...g.in].map(x => new THREE.Color(GOODS[x] ? GOODS[x].color : '#b08850')), out: [...g.out].map(x => new THREE.Color(GOODS[x] ? GOODS[x].color : '#b08850')) };
    // when the map opens, the vehicles are already out on their runs (at least one on a spoke that has carried goods,
    // since the flow meter may not have its first sample yet; review of 2026.11.24-7: no train in the first shots); a
    // spoke laid later starts with its sheds full
    if (!started) { started = true; for (const [id, f] of Object.entries(fleets)) { const w = wantFor(Math.max(rateOf(id), .5), f[kind]); startFleet(f[kind], w, id.length); } }
  };
  const rateOf = id => (loads[id] ? loads[id].keys.reduce((a, key) => a + (meter ? meter.flow[key] || 0 : 0), 0) : 0);
  const wagons = fleet(wagonGeometry(), mats.solid, MAXWAGONS), engines = fleet(engineGeometry(), mats.solid, MAXENGINES), cars = fleet(carGeometry(), mats.solid, MAXCARS), crates = fleet(loadGeometry(), mats.solid, MAXCARS);
  crates.setColorAt(0, new THREE.Color('#ffffff')); // made now, so the material is built with instance colors from the start
  root.add(wagons, engines, cars, crates);
  placeRoutes();
  // a wagon or train over the river rides up onto the bridge's deck (routeBridges: its top stands at DECK_Y)
  const onDeck = (x, z) => { if (!river) return 0; const d = polyDist(x, z, river.pts) - river.width / 2; return d > .18 ? 0 : (DECK_Y - .02) * Math.min(1, (.18 - d) / .12); };
  const NONE = { count: 0, cars: 0 };
  let nw = 0, ne = 0, nc = 0, nl = 0, cur = null, now = 0;
  const emit = (part, x, z, yaw, load, vid) => {
    const mesh = part === 'wagon' ? wagons : part === 'engine' ? engines : cars, n = part === 'wagon' ? nw : part === 'engine' ? ne : nc;
    if (n >= mesh.instanceMatrix.count) return;
    const bob = part === 'wagon', i = vid.charCodeAt(0);
    _e.set(0, yaw, bob ? Math.sin(now * 9 + i * 2) * .03 : 0); _q.setFromEuler(_e);
    _p.set(x, (bob ? .02 + Math.abs(Math.sin(now * 6 + i)) * .015 : .03) + onDeck(x, z), z); _s.setScalar(SHAPE[part].scale);
    _m.compose(_p, _q, _s); mesh.setMatrixAt(n, _m);
    if (part === 'wagon') nw++; else if (part === 'engine') ne++; else nc++;
    const list = load && cur ? cur[load] : null;
    if (list && list.length && nl < MAXCARS) { crates.setMatrixAt(nl, _m); crates.setColorAt(nl, list[(i + Number(vid.slice(vid.indexOf(':') + 1))) % list.length]); nl++; }
  };
  const rollWagons = (dt, t) => {
    nw = ne = nc = nl = 0; now = t;
    for (const [id, f] of Object.entries(fleets)) {
      const r = rateOf(id);
      stepFleet(f.road, dt, kind === 'road' ? wantFor(r, f.road) : NONE);
      // once the Rail Office lays rails, the wagons out on the road go home first, then the trains start
      stepFleet(f.rail, dt, kind === 'rail' && !busy(f.road) ? wantFor(r, f.rail) : NONE);
      cur = loads[id] || null;
      placeFleet(f.road, tracks[id], emit); placeFleet(f.rail, tracks[id], emit);
    }
    wagons.count = nw; engines.count = ne; cars.count = nc; crates.count = nl;
    wagons.instanceMatrix.needsUpdate = engines.instanceMatrix.needsUpdate = cars.instanceMatrix.needsUpdate = crates.instanceMatrix.needsUpdate = true;
    if (crates.instanceColor) crates.instanceColor.needsUpdate = true;
  };

  // the selected site: a pulsing ring on the ground round it, for as long as its card is open
  const ring = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 48), new THREE.MeshBasicMaterial({ color: '#f0c14a', transparent: true, opacity: .85, depthWrite: false }));
  ring.material.userData.own = true; ring.rotation.x = -Math.PI / 2; ring.visible = false; ring.renderOrder = 2; root.add(ring);
  let selected = null;

  // the camera: the whole map at home; tap a town to open its card
  const rig = new CameraRig(v.cam, canvas, { center, size: Math.max(x1 - x0, z1 - z0) * 1.1, pads: [], fitCover: true, tallPitch: 1.22, widePitch: 1, onTap: (x, y) => onTap(api.siteAt(x, y), x, y) });
  rig.min = 5; rig.max = 110;
  // the first view frames the places that matter now: every town and the Capital, and an outpost once it is open. A
  // locked outpost opens only with its town, and framing Tar Seep's land on the far east (M6b part 3) zoomed the whole
  // map out, so in landscape the labels crowded off their own towns (smoke). The land still reaches every site.
  const homeList = sites.filter(s => !s.outpost || game.towns[s.id]);
  const [hx0, hx1, hz0, hz1] = span(homeList), HOME = [(hx0 + hx1) / 2, (hz0 + hz1) / 2, hx1 - hx0, hz1 - hz0];
  rig.frame(...HOME);
  // a card open on a crowded map frames the open place and its nearest neighbors in the part of the screen the card
  // leaves, and closing it goes back to the whole map (clarity fix 8ah: nine places in a phone's strip above the card
  // left a fighting town no room for a label). Room past the places for their labels, more on the far side, where they go
  // a card at the side leaves a short strip: one place fewer, so the frame comes closer, and two fewer where the strip is
  // under 600 px (a phone turned sideways: with four places framed in 450 px, Sandy Bend's and Silver Falls' labels had
  // no spot off the next place in falls-map and mesa-sight)
  // A card at the bottom of a phone held upright whose top sits just under the screen's middle leaves a strip under
  // 400 px above it: the open place and its nearest neighbor there, so the frame comes no farther out than a taller
  // card's, which frames on the whole screen (coverSide) and slides the place up (Words theme 2 part 2c: two lines off the
  // Gulch's card put its top under the middle, and five places fit into 375 px framed eight, with Silver Falls' label on
  // Tar Seep's place). Tried in the open on the phone runs: three places under 480 px left Silver Falls' label by the
  // Capital beside the Mesa's card (375 px) and Iron Ridge's by the Capital in falls-map (430 px), and four left the
  // Mesa's label by the Gulch in radium-map (430 px); five, as before, read clean in both from 400 px up.
  // The frame follows the count, not only the card's side: a card is first measured before its lines are filled in, so
  // its side stays 'b' while its strip goes from long to short (the probe of part 2c: the Gulch kept five places).
  const focusCount = () => {
    const side = rig.coverKey ? rig.coverKey[0] : '', edge = rig.coverKey ? +rig.coverKey.slice(2) : Infinity;
    if (side === 'r') return edge < 600 ? FOCUS_N - 2 : FOCUS_N - 1;
    const strip = side === 'b' && canvas.clientWidth < 600 ? edge - rig.view.top : Infinity;
    return strip < 400 ? FOCUS_N - 3 : FOCUS_N;
  };
  let focusSide = '', focusN = 0;
  const focusOn = id => {
    focusSide = rig.coverKey ? rig.coverKey[0] : '';
    const n = focusN = focusCount();
    const ids = id && homeList.length > FOCUS_OVER ? focusSites(ownedSites(game, homeList, id), id, { over: 0, n }) : null;
    rig.focus = !!ids;
    if (!ids) { rig.frame(...HOME); return; }
    const ext = ids.flatMap(k => { const d = TOWNS[k], s = at[k]; if (!d) { const r = siteRadius(k); return [[s[0] - r, s[1] - r], [s[0] + r, s[1] + r]]; } const B = d.board; return [[0, 0], [B.cols, 0], [0, B.rows], [B.cols, B.rows]].map(p => toMap(k, p)).concat(footprint(k).gates.map(g => g.b)); });
    const xs = ext.map(p => p[0]), zs = ext.map(p => p[1]), a0 = Math.min(...xs) - 1.5, a1 = Math.max(...xs) + 1.5, b0 = Math.min(...zs) - 3, b1 = Math.max(...zs) + 1.5;
    rig.frame((a0 + a1) / 2, (b0 + b1) / 2, a1 - a0, b1 - b0);
  };
  let raf = 0, last = performance.now(), frames = 0, t = 0, sync = 0, opened = false;
  const size = { w: 0, h: 0 }; // the canvas as measured at the top of this frame (the badges read it, never the page)
  const api = {
    view: v, rig, game, holds: new Set(), sites,
    get paused() { return api.holds.size > 0; },
    pause(reason, on) { if (on) api.holds.add(reason); else api.holds.delete(reason); },
    get frames() { return frames; },
    /* The Airfield's planes on the map (smoke): whether they show and which place they circle. */
    planesShown: () => ({ visible: planes.group.visible, over: patrolOf(game), shadows: planes.shadows.count }),
    get dioramas() { return Object.keys(dio); },
    get routes() { return Object.keys(routes); },
    // where each laid route crosses the river, for the bridge shots (tools/look-shots.js map)
    get crossings() { if (!river) return []; const out = []; for (const r of Object.values(routes)) for (const run of crossings(r.pts, river.pts, river.width / 2 + .18, .05)) out.push(run[run.length >> 1]); return out; },
    get routeKind() { return kind; },
    get wagons() { return wagons.count; },
    get trains() { return engines.count; },
    /* Each spoke's timetable as it runs: how many slots are on for wagons and for trains, and how many it can hold. */
    get fleets() { return Object.fromEntries(Object.entries(fleets).map(([id, f]) => [id, { road: f.road.slots.filter(s => s.on).length, rail: f.rail.slots.filter(s => s.on).length, roadMax: f.road.nmax, railMax: f.rail.nmax }])); },
    /* What the map's land is made of, for the checks: no plate under any town, the camps on land not open yet. */
    get land() {
      let plates = 0;
      for (const d of Object.values(dio)) d.obj.traverse(o => { if (o.isMesh && o.name === 'plate') plates++; });
      return { plates, camps: Object.keys(plots), clouds: CLOUD.k.value };
    },
    /* The Capital's city as drawn: the institutions standing (merged or rising), those still rising, and how far the
       nearest road between two towns passes outside its plaza (map units, from the road's middle). */
    get city() {
      const c = dio.capital;
      return c ? { founded: c.founded.slice(), rising: Object.keys(rising), clear: Math.min(...Object.values(paths).flatMap(p => p.pts.map(q => Math.hypot(q[0] - at.capital[0], q[1] - at.capital[1])))) - CITY.plaza } : null;
    },
    /* The site under a screen point (client pixels), or null. */
    siteAt(x, y) {
      const g = rig.ground(x, y);
      if (!g) return null;
      let best = null, bd = Infinity;
      for (const s of sites) { const d = Math.hypot(g.x - s.at[0], g.z - s.at[1]); if (d < siteRadius(s.id) + .6 && d < bd) { bd = d; best = s.id; } }
      return best;
    },
    /* Where a site's badge goes on screen: just past its diorama's far side, so the roads, which mostly leave a town
       toward the screen's top and bottom, stay in view below it. */
    badgePoint(id) {
      const s = at[id], r = siteRadius(id) * .8, yaw = rig.c.yaw;
      // the built Capital is tall: its badge floats over the capitol's flag instead of covering the dome
      if (id === 'capital' && dio.capital) _v.set(s[0] + CITY.capitol.at[0], 2.35, s[1] + CITY.capitol.at[1]).project(v.cam);
      else _v.set(s[0] - Math.sin(yaw) * r, 0, s[1] - Math.cos(yaw) * r).project(v.cam);
      if (_v.z > 1) return null;
      return { x: (_v.x + 1) / 2 * (size.w || canvas.clientWidth), y: (1 - _v.y) / 2 * (size.h || canvas.clientHeight) }; // this frame's size: no layout per badge
    },
    /* The built Capital's box on screen (client pixels), or null: toasts keep off it (review of 2026.11.19-13: "upgrade
       bought" sat on the dome). The whole plaza, not only the capitol (review of 2026.11.20-3: a toast sat over the
       institutions round it). */
    capitolBox() {
      if (!dio.capital) return null;
      const s = at.capital, P = CITY.plaza, W = size.w || canvas.clientWidth, H = size.h || canvas.clientHeight;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) for (const y of [0, 2.4]) {
        _v.set(s[0] + dx * P, y, s[1] + dz * P).project(v.cam);
        if (_v.z > 1) return null;
        const x = (_v.x + 1) / 2 * W, yy = (1 - _v.y) / 2 * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy);
      }
      return x1 < 0 || x0 > W || y1 < 0 || y0 > H ? null : { l: x0, t: y0, r: x1, b: y1 };
    },
    /* A site's footprint on screen (client pixels) as { l, t, r, b, x, y }: an open town's board, the Capital's plaza with
       its height, or a surveyed plot; x, y is its middle (the capitol's dome for the Capital). null when behind the
       camera. Labels keep off these (src/ui/map.js, spotBadges). */
    siteBox(id) {
      // a town not founded yet is a surveyors' camp on the map, so its box is the camp's, not the board it will have
      // (2026.11.30-4: Radium Springs' board-sized box west of the Capital pushed the Capital's label off its dome)
      const s = at[id], d = game.towns[id] ? TOWNS[id] : null, W = size.w || canvas.clientWidth, H = size.h || canvas.clientHeight;
      const hx = d ? d.board.cols * S / 2 : id === 'capital' ? CITY.plaza : 2.2, hz = d ? d.board.rows * S / 2 : hx, hy = id === 'capital' && dio.capital ? 2.4 : d ? .5 : 0;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      // every point on screen, for the place's outline (hullOf): a board turned on the ring fills only part of its box
      const pts = [];
      const tn = d ? turnOf(id) : 0, c = Math.cos(tn), sn = Math.sin(tn);
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) for (const y of hy ? [0, hy] : [0]) {
        _v.set(s[0] + dx * hx * c + dz * hz * sn, y, s[1] + dz * hz * c - dx * hx * sn).project(v.cam);
        if (_v.z > 1) return null;
        const x = (_v.x + 1) / 2 * W, yy = (1 - _v.y) / 2 * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy);
        pts.push([x, yy]);
      }
      // an open town's entrance stands past its board: it is part of the town (review of 2026.11.21-6: the Gulch's label sat
      // on its canyon road, over Dry Creek)
      if (d && dio[id]) for (const e of [d.board.entrance, d.board.river && d.board.river.entrance].filter(Boolean)) for (const dx of [-1, 1]) for (const y of [0, 1]) {
        const [ex, ez] = toMap(id, [e.mouth[0] + dx * e.width / 2, Math.min(e.portal[1], e.mouth[1])]); _v.set(ex, y, ez).project(v.cam);
        if (_v.z > 1) continue;
        const x = (_v.x + 1) / 2 * W, yy = (1 - _v.y) / 2 * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, yy); y1 = Math.max(y1, yy);
        pts.push([x, yy]);
      }
      if (id === 'capital' && dio.capital) _v.set(s[0] + CITY.capitol.at[0], 1.2, s[1] + CITY.capitol.at[1]).project(v.cam);
      else _v.set(s[0], .3, s[1]).project(v.cam);
      return { l: x0, t: y0, r: x1, b: y1, x: (_v.x + 1) / 2 * W, y: (1 - _v.y) / 2 * H, hull: hullOf(pts) };
    },
    projectSite(id) {
      const s = at[id]; _v.set(s[0], .6, s[1]).project(v.cam);
      return _v.z > 1 ? null : { x: (_v.x + 1) / 2 * (size.w || canvas.clientWidth), y: (1 - _v.y) / 2 * (size.h || canvas.clientHeight) };
    },
    /* Ring a site (its card is open), or null. */
    select(id) { const was = selected; selected = id && at[id] ? id : null; if (!selected) rig.keep(null); if (selected !== was) focusOn(selected); },
    get selected() { return selected; },
    /* Whether the camera frames the open place and its neighbors (a crowded map with a card open, clarity fix 8ah). */
    get focus() { return !!rig.focus; },
    /* What covers the map (client pixels): the top bar's lower edge and the open card's box; the camera keeps the
       selected site clear of the card. */
    setView(top, cover) {
      rig.setView(top, cover);
      // the card's side is known once it is measured: the frame follows it
      if (selected && ((rig.coverKey ? rig.coverKey[0] : '') !== focusSide || focusCount() !== focusN)) focusOn(selected);
      // the whole place clear of the card, not only its middle (the ring, part 1c: Pine Hollow half under it on a phone)
      if (selected) rig.keep({ x: at[selected][0], y: 0, z: at[selected][1] }, selected, siteRadius(selected) * 1.3);
    },
    /* Fly down into a site, then call done (the town view takes over and finishes the dive). */
    fly(id, done) {
      const s = at[id];
      Object.assign(rig.t, { x: s[0], z: s[1], dist: 6, pitch: Math.min(1.2, rig.c.pitch + .15), yaw: rig.c.yaw }); rig.flick = null;
      setTimeout(done, 380);
    },
    stop(lose = false) { cancelAnimationFrame(raf); planes.dispose(); disposeTree(root); mats.dispose(); ribbonMat.dispose(); v.dispose(); if (lose) v.renderer.forceContextLoss(); },
  };
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - last) / 1000); last = now;
    if (document.hidden || v.lost) return;
    step(dt);
    if (!api.paused) game.advance(dt);
    if (meter) meter.update(game);
    t += dt;
    if (!api.paused) CLOUD.t.value += dt;
    const { w, h } = v.cssSize(); // no layout here (scene.js, cssSize)
    size.w = w; size.h = h;
    v.resize(w, h); rig.fit(w / h, w, h);
    if (!opened && rig.fitted) { // coming out of a town: start low over it and rise to the whole map
      opened = true;
      if (from && at[from]) Object.assign(rig.c, { x: at[from][0], z: at[from][1], dist: 7, pitch: Math.min(1.2, rig.home.pitch + .1), yaw: rig.home.yaw });
    }
    if ((sync -= dt) <= 0) { sync = 1; placeSites(); placeRoutes(); }
    rollWagons(api.paused ? 0 : dt, t);
    { const p = patrolOf(game); if (p && at[p]) planes.at(at[p][0], at[p][1]); planes.update(api.paused ? 0 : dt, p && at[p] ? jobCount(game, 'patrol') : 0); }
    if (dio.capital) placeCity(capSite); // a founding shows at once, not on the next sync
    riseCity(dt);
    ring.visible = !!selected;
    if (selected) { const r = siteRadius(selected) + .5 + Math.sin(t * 4) * .15; ring.position.set(at[selected][0], .09, at[selected][1]); ring.scale.setScalar(r); ring.material.opacity = .65 + Math.sin(t * 4) * .25; }
    rig.update(dt);
    // the whole map is seen from far away: move the near plane out with the camera, or a phone's depth buffer runs
    // short and the roads, a few hundredths above the ground, sink into it
    const near = Math.max(.3, rig.c.dist * .2);
    if (Math.abs(v.cam.near - near) > near * .05) { v.cam.near = near; v.cam.updateProjectionMatrix(); }
    // the haze starts past the far side of the map from wherever the camera is, so a phone that sees the whole ring
    // from high up sees it clear (the ring, 2026-11-24: the fixed 60-150 washed out the north half on a phone)
    v.scene.fog.near = Math.max(60, rig.c.dist * 1.1); v.scene.fog.far = Math.max(150, rig.c.dist * 2.6);
    v.render(); frames++;
    onFrame(dt);
  }
  raf = requestAnimationFrame(frame);
  return api;
}
