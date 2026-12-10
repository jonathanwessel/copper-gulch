/* The close-up detail (Sharper buildings and people, part 2): what the town adds when the camera comes in close
   (src/render/detail-plan.js decides when and where). Each built building gets a few props beside it (a stack of what
   it makes, a barrel or a crate, a lamp post; a stone sill round its foot was tried first and read as a dark outline
   round the plot, like a mark, so it went); each tower gets a crew member
   in its kind's colors and a stack of its shot. All of it is built from kit parts into one mesh per material for the
   whole board (two or three draw calls), rebuilt only when a building's look or the towers change, and drawn only
   while the camera is close, so the home view costs nothing more. None of it is pickable or casts a sun shadow, so
   taps go through to the building or pad behind and the shadow map is unchanged. The walkers' close look is in
   src/render/life.js. */
import * as THREE from 'three';
import { Kit } from './kit.js';
import { propSpots, crewSpot, besideCrew } from './detail-plan.js';
import { BUILDINGS } from '../data/buildings.js';
import { GOODS } from '../data/goods.js';
import { seeded } from './life-plan.js';

// a part's offset (dx, dz) turned by ry about a point, for models put together from parts at a turn
const turn = (x, z, ry, dx, dz) => [x + dx * Math.cos(ry) + dz * Math.sin(ry), z - dx * Math.sin(ry) + dz * Math.cos(ry)];

/* A stack of a building's goods, in the good's color: crates for made goods, a heap for raw ones (tier 0). */
function goodsStack(k, x, y, z, ry, good) {
  const g = GOODS[good], c = g ? g.color : '#9a6238';
  if (good === 'timber') { // a log pile
    for (const [dz, h] of [[-.06, 0], [.06, 0], [0, .1]]) { const [a, b] = turn(x, z, ry, 0, dz); k.log(a, y + h, b, .26, .05, 'log', { ry }); }
    return;
  }
  if (g && g.tier === 0) {
    // a heap of rock with a few chunks of the good on it: a heap all in the good's color read as a bush (copper ore's
    // green, fresh-eyes read of the close shots)
    for (const [dx, dz, r] of [[-.07, .02, .085], [.07, .03, .08], [0, -.06, .08]]) { const [a, b] = turn(x, z, ry, dx, dz); k.dode(a, y + r * .55, b, r, 'rockD', { sy: .7, jit: .12 }); }
    for (const [dx, dz] of [[-.04, .05], [.05, -.01], [0, -.03]]) { const [a, b] = turn(x, z, ry, dx, dz); k.dode(a, y + .11, b, .035, c, { jit: .1 }); }
    return;
  }
  // crates with dark slats, the good's color on their faces
  for (const [dx, dz, h] of [[-.07, 0, 0], [.07, 0, 0], [0, 0, .12]]) {
    const [a, b] = turn(x, z, ry, dx, dz);
    k.box(a, y + h, b, .12, .12, .12, c, { ry, jit: .08 });
    k.box(a, y + h + .121, b, .125, .008, .03, 'woodD', { ry, ao: false });
  }
}
function barrel(k, x, y, z) {
  k.cyl(x, y, z, .07, .16, 'wood', { r2: .062, seg: 10 });
  k.cyl(x, y + .155, z, .062, .012, 'woodD', { seg: 10 });
  for (const h of [.03, .12]) k.torus(x, y + h, z, .071, .008, 'iron', { rx: Math.PI / 2, ts: 12, ao: false });
}
function crate(k, x, y, z, ry) {
  k.box(x, y, z, .15, .13, .15, 'plank', { ry, jit: .06 });
  k.box(x, y + .131, z, .155, .008, .04, 'woodD', { ry, ao: false });
  k.box(x, y + .05, z, .158, .025, .158, 'woodD', { ry, ao: false });
}
/* A lamp post: a lantern that glows on top of a post, under a little iron cap (seen from the game's camera, a bright
   square on a stick; the first build hung it from an arm and read as a pick stuck in the ground). */
// From straight above, the first cap (iron, as wide as the glass) hid the light and read as a blue gem worth tapping
// (fresh-eyes read of the close shots): the cap is small and black now, so the warm glass shows round it.
function lantern(k, x, y, z) {
  k.box(x, y, z, .07, .03, .07, 'stoneD', { ao: false });
  k.cyl(x, y, z, .022, .34, 'woodD', { seg: 6 });
  k.box(x, y + .34, z, .085, .095, .085, 'glowW', { mat: 'glow' });
  k.box(x, y + .435, z, .04, .02, .04, 'black', { ao: false });
}

// a tower crew member's shirt, by tower kind, and what lies stacked beside the tower
const CREW = { crossbow: '#6aa067', cannon: '#4f6a92', frost: '#b8ecff', still: '#9a6bc0', mortar: '#8a5532', tesla: '#e8b84a' };
/* A person standing at (x, z), facing ry: the same build as a close walker (src/render/life.js), still. */
export function standing(k, x, y, z, ry, shirt) {
  const S = 1.15, at = (dx, dz) => turn(x, z, ry, dx * S, dz * S), b = (dx, h, dz, w, hh, d, c, o = {}) => { const [a, c2] = at(dx, dz); k.box(a, y + h * S, c2, w * S, hh * S, d * S, c, { ry, ...o }); };
  for (const s of [-1, 1]) { b(s * .035, 0, 0, .05, .135, .06, 'denim'); b(s * .035, -.005, .008, .055, .03, .075, 'black', { ao: false }); }
  b(0, .135, 0, .13, .135, .08, shirt); b(0, .135, 0, .136, .02, .086, 'black', { ao: false });
  for (const s of [-1, 1]) { b(s * .085, .155, 0, .035, .115, .04, shirt); b(s * .085, .13, 0, .03, .03, .035, 'skin', { ao: false }); }
  b(0, .265, .02, .05, .02, .02, 'paintR', { ao: false }); // a neckerchief
  const [hx, hz] = at(0, 0);
  k.ball(hx, y + .31 * S, hz, .052 * S, 'skin', { det: 1, ao: false });
  k.cyl(hx, y + .345 * S, hz, .078 * S, .012 * S, 'bark', { seg: 10, ao: false });
  k.cyl(hx, y + .355 * S, hz, .05 * S, .05 * S, 'bark', { seg: 10, r2: .044 * S, ao: false });
  k.cyl(hx, y + .357 * S, hz, .052 * S, .012 * S, 'black', { seg: 10, ao: false });
}
function shot(k, x, y, z, ry, kind) {
  if (kind === 'cannon' || kind === 'mortar') { // a pyramid of balls
    const r = kind === 'mortar' ? .05 : .04, c = 'iron';
    for (const [dx, dz] of [[-r, -r], [r, -r], [-r, r], [r, r]]) { const [a, b] = turn(x, z, ry, dx, dz); k.ball(a, y + r, b, r, c, { det: 1 }); }
    k.ball(x, y + r * 2.4, z, r, c, { det: 1 });
  } else if (kind === 'frost') { // blocks of ice
    for (const [dx, dz, h] of [[-.05, 0, 0], [.05, 0, 0], [0, 0, .08]]) { const [a, b] = turn(x, z, ry, dx, dz); k.box(a, y + h, b, .09, .08, .09, 'glowI', { ry, jit: .05 }); }
  } else if (kind === 'still') { // clay jugs (small cream ones read as eggs)
    for (const [dx, dz] of [[-.06, 0], [.06, .02]]) { const [a, b] = turn(x, z, ry, dx, dz); k.cyl(a, y, b, .055, .12, 'brick', { r2: .04, seg: 8 }); k.cyl(a, y + .12, b, .02, .035, 'woodD', { seg: 6 }); }
  } else if (kind === 'tesla') { // a drum of copper wire
    k.cyl(x, y, z, .07, .1, 'copper', { seg: 12, rx: Math.PI / 2 });
    for (const s of [-1, 1]) { const [a, b] = turn(x, z, ry, 0, s * .05); k.cyl(a, y - .01, b, .085, .012, 'woodD', { seg: 12, rx: Math.PI / 2, ry }); }
  } else { // a crate of bolts
    crate(k, x, y, z, ry);
    for (const dx of [-.04, 0, .04]) { const [a, b] = turn(x, z, ry, dx, 0); k.box(a, y + .135, b, .012, .06, .012, 'woodL', { ao: false }); }
  }
}

export class Detail {
  /* board: the Board (its def, its built models in board.bld, the ground's height through board.life). */
  constructor(board) {
    this.board = board; this.B = board.def;
    this.group = new THREE.Group(); this.group.name = 'detail'; this.group.visible = false;
    this.props = null; this.crew = null; this.keyB = ''; this.keyT = ''; this.near = false;
    this.builds = 0; // how many times the props were made (a test: not every frame)
  }
  y(x, z) { const h = this.board.life ? this.board.life.height(x, z) : 0; return Math.max(-.05, h); }
  /* The buildings' props, made again only when a building's look changes. */
  syncBuildings() {
    const bld = this.board.bld, key = Object.entries(bld).map(([id, b]) => id + b.key).join();
    if (key === this.keyB) return;
    this.keyB = key;
    if (this.props) { this.group.remove(this.props); this.props.traverse(o => o.geometry && o.geometry.dispose()); this.props = null; }
    const k = new Kit({ aoH: .3 }), taken = [];
    for (const [id, b] of Object.entries(bld)) {
      if (!b.box || b.key === 'lot' || b.key === 'lock') continue;
      const R = seeded(id.length * 13 + id.charCodeAt(0));
      const spots = propSpots(this.B, id, b.box, 3, taken), make = BUILDINGS[id] && BUILDINGS[id].makes;
      spots.forEach(([x, z, ry], i) => {
        const y = this.y(x, z);
        if (i === 0) goodsStack(k, x, y, z, ry, make);
        else if (i === 1) (R() < .5 ? barrel(k, x, y, z) : crate(k, x, y, z, ry + R()));
        else lantern(k, x, y, z);
      });
    }
    this.props = k.build({ cast: false }); this.props.name = 'detail:props';
    this.group.add(this.props); this.builds++;
  }
  /* The towers' crews and shot, made again only when a tower is built, sold or changes kind. */
  syncTowers(towers) {
    const key = towers.map(t => t.spot + t.kind).sort().join();
    if (key === this.keyT) return;
    this.keyT = key;
    if (this.crew) { this.group.remove(this.crew); this.crew.traverse(o => o.geometry && o.geometry.dispose()); this.crew = null; }
    const k = new Kit({ aoH: .4 }), taken = [];
    for (const t of towers) {
      const c = crewSpot(this.B, t.spot, taken);
      if (!c) continue;
      standing(k, c[0], this.y(c[0], c[1]), c[1], c[2], CREW[t.kind] || '#c9543f');
      // the stack stands at the crew member's side, so the two read as the tower's (apart, they read as passers-by)
      const s = besideCrew(this.B, t.spot, c, taken);
      if (s) shot(k, s[0], this.y(s[0], s[1]), s[1], s[2], t.kind);
    }
    this.crew = k.build({ cast: false }); this.crew.name = 'detail:crew';
    this.group.add(this.crew); this.builds++;
  }
  /* Show the close look (true) or not. */
  setNear(on) { this.near = !!on; this.group.visible = this.near; }
  dispose() { this.group.traverse(o => o.geometry && o.geometry.dispose()); }
}
