/* The Airfield in 3D (src/core/air.js): its model on Thunder Mesa's board and the two planes that fly over the place
   they patrol (up to four, with More planes). Before it is built the site is surveyed ground: a pale strip with stakes. Built, it is a packed runway
   with edge stones, a tin hangar and a windsock. The planes are biplanes made once and shared by both (cached), which
   circle over the middle of the board at their own height, one on each side, and bank into the turn; a plane's shot is
   a quick tracer from where it is drawn (src/render/battle.js). */
import * as THREE from 'three';
import { part, cached } from './kit.js';
import { AIR, AIR_UPS } from '../data/air.js';
import { blobMesh } from './dress.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
// the most planes the Airfield can have (its More planes upgrade, the airfield part 3), each drawn evenly round the loop
const MOST = AIR.planes + AIR_UPS.planes.levels.length;

/* The site: { at: [x, z], ry } on a board (B.airfield); the runway runs along the site's own z. LEN and WIDE are its
   size, for the tap area, the flat ground and the scenery that keeps off it. */
export const AIRFIELD = { len: 3.4, wide: 1.5 };

export function makeAirfield(built) {
  return part(k => {
    const L = AIRFIELD.len, W = AIRFIELD.wide;
    if (!built) {
      // surveyed land: a pale strip and a stake at each corner with a flag
      k.box(0, 0, 0, .7, .015, L - .2, 'sand', { ao: false });
      for (const [x, z] of [[-.45, -L / 2 + .2], [.45, -L / 2 + .2], [-.45, L / 2 - .2], [.45, L / 2 - .2]]) {
        k.box(x, 0, z, .05, .32, .05, 'wood');
        k.box(x + .06, .24, z, .12, .07, .02, 'paintR', { ao: false });
      }
      return;
    }
    // the runway: packed dirt with stones down both edges and a white mark at each end
    k.box(0, 0, 0, .74, .03, L, 'rockD', { ao: false });
    for (let i = 0; i < 9; i++) { const z = -L / 2 + .2 + i * (L - .4) / 8; k.box(-.42, 0, z, .08, .05, .1, 'stone'); k.box(.42, 0, z, .08, .05, .1, 'stone'); }
    for (const z of [-L / 2 + .35, L / 2 - .35]) for (const x of [-.18, 0, .18]) k.box(x, .03, z, .08, .01, .22, 'white', { ao: false });
    // the hangar beside it: tin walls and a round roof, its open door facing the runway
    const hx = -W / 2 - .05;
    k.box(hx, 0, 0, .62, .42, .9, 'tin');
    k.gable(hx, .42, 0, .96, .7, .24, 'tinD', { ry: Math.PI / 2 });
    k.box(hx + .315, .02, 0, .02, .34, .62, 'woodD', { ao: false });
    // the windsock on its pole at the far end
    k.cyl(.62, 0, L / 2 - .3, .025, .7, 'wood');
    k.cone(.62, .62, L / 2 - .3 - .12, .06, .26, 'glowO', { rx: Math.PI / 2 });
  });
}

/* One biplane, nose along +z: a body, two wings, a tail and a propeller disc. */
const plane = () => cached('biplane', () => part(k => {
  k.box(0, -.05, 0, .1, .1, .46, 'paintR');
  k.box(0, -.06, .02, .7, .02, .14, 'cream');
  k.box(0, .07, .02, .7, .02, .14, 'cream');
  for (const x of [-.26, .26]) k.box(x, -.05, .02, .015, .13, .015, 'woodD');
  k.box(0, -.04, -.22, .26, .015, .08, 'cream');
  k.box(0, -.04, -.22, .015, .12, .08, 'paintR');
  k.cyl(0, -.05, .24, .07, .02, 'iron', { rx: Math.PI / 2, seg: 8 });
}, { cast: false }));

/* The planes over a board, or over a place on the empire map (board null: put them with at()). Shared geometry, two
   groups, never disposed with a view (the geometry is cached). */
export class Planes {
  constructor(board, { height = 2.6, radius = 3.2, scale = 1 } = {}) {
    const B = board ? board.def : { cols: 0, rows: 0 };
    this.c = new THREE.Vector3(B.cols / 2, 0, B.rows / 2); this.h = height; this.B = board ? B : null; this.r = board ? Math.min(radius, Math.max(B.cols, B.rows) * .3) : radius;
    this.group = new THREE.Group(); this.group.name = 'planes';
    this.list = Array.from({ length: MOST }, () => { const g = plane().clone(); this.group.add(g); return g; });
    for (const g of this.list) g.scale.setScalar(scale);
    // a soft shadow on the ground under each plane, so it reads as flying over the town, not as a speck on it (clarity
    // fix 8ag): one draw call for all of them, the raiders' own soft blob (src/render/dress.js), wing-wide and faint
    this.shadows = blobMesh(MOST, .45); this.shadows.count = 0; this.shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shadows.name = 'planeShadows'; this.group.add(this.shadows); this.size = scale;
    this.group.visible = false; this.a = 0;
  }
  /* Circle over this point (the map: the place they patrol). */
  at(x, z) { this.c.set(x, 0, z); }
  /* Over a board, the circle drifts to the ground the view looks at, kept over the board (clarity fix 8ap: from a view
     panned to the board's edge the planes circled its middle, off a phone's screen, and no fight shot showed one). */
  follow(x, z, dt) {
    if (!this.B) return;
    const cx = Math.min(Math.max(x, 0), this.B.cols), cz = Math.min(Math.max(z, 0), this.B.rows), k = 1 - Math.exp(-dt * 1.2);
    this.c.x += (cx - this.c.x) * k; this.c.z += (cz - this.c.z) * k;
  }
  /* How wide plane k's wings are drawn, from tip to tip in world units (smoke measures them on screen). */
  get wing() { return .7 * this.size; }
  /* Move them on: they circle at their own speed, one on each side of the loop. on: how many to show (the planes on
     patrol, the airfield part 2), or true for every one. */
  update(dt, on) {
    const n = on === true ? this.list.length : Math.max(0, Math.min(this.list.length, +on || 0));
    if (this.group.visible !== n > 0) this.group.visible = n > 0;
    this.list.forEach((g, k) => { if (g.visible !== k < n) g.visible = k < n; });
    this.shadows.count = n;
    if (!n) return;
    this.a += dt * .42;
    this.list.forEach((g, k) => {
      const a = this.a + k * 2 * Math.PI / n, r = this.r * (k % 2 ? .8 : 1);
      g.position.set(this.c.x + Math.cos(a) * r, this.h + (k % 2 ? .25 : 0) + Math.sin(this.a * 2 + k) * .08, this.c.z + Math.sin(a) * r);
      g.rotation.set(0, -a, 0); g.rotateZ(.35); // nose along the circle, banked into the turn
      _m.compose(_p.set(g.position.x, .05, g.position.z), _q.setFromAxisAngle(_up, -a), _s.set(.8 * this.size, 1, .55 * this.size)); this.shadows.setMatrixAt(k, _m);
    });
    this.shadows.instanceMatrix.needsUpdate = true;
  }
  /* Where plane k is drawn now (for its shot), into v. */
  pos(k, v) { const g = this.list[k % this.list.length]; return v.copy(g.position); }
  dispose() { this.group.removeFromParent(); this.shadows.geometry.dispose(); this.shadows.material.dispose(); this.shadows.dispose(); }
}
