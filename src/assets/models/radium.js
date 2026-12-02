/* Radium Springs models, built in code like the Gulch's (src/assets/models/gulch.js): each recipe draws on the 2x2 plot
   (local x and z from -0.9 to 0.9, the front toward +z) and returns its top height. Loading this file adds its recipes
   to makeBuilding. Radio and radium: pale stone and tin, steam from the springs, a soft green glow, brass and glass. */
import * as THREE from 'three';
import { part } from '../../render/kit.js';
import { addRecipes, shed, door, windows, stack, rocks, rails, cart, barrel, crate } from './gulch.js';

// a terraced hot spring pool: pale mineral rims stepping down, blue-green water in each
function pool(k, x, z, r) {
  for (let i = 0; i < 3; i++) {
    const rr = r * (1 - i * .22);
    k.cyl(x + i * .05, i * .05, z + i * .06, rr, .05, i % 2 ? '#e6dcc4' : '#d8ccae', { seg: 12, jit: .04 });
    k.cyl(x + i * .05, i * .05 + .04, z + i * .06, rr * .82, .02, '#6fc4c0', { seg: 12, ao: false });
  }
}
// a brass radio mast: a thin pole with cross bars and a red lamp on top
function mast(k, x, z, h) {
  k.cyl(x, 0, z, .03, h, 'ironL', { r2: .02, seg: 6, mat: 'metal' });
  for (const y of [h * .45, h * .75]) k.box(x, y, z, .26 - y * .08, .02, .02, 'goldD', { mat: 'metal' });
  k.ball(x, h + .02, z, .04, 'glowO', { mat: 'glow' });
}
// a radio tube: a glass bulb on a dark base, glowing faintly inside
function tube(k, x, y, z, s = 1) {
  k.cyl(x, y, z, .04 * s, .04 * s, 'ink', { seg: 8 });
  k.cyl(x, y + .04 * s, z, .035 * s, .1 * s, '#cfe6ee', { r2: .03 * s, seg: 8, mat: 'metal' });
  k.ball(x, y + .09 * s, z, .018 * s, 'glowO', { mat: 'glow' });
}
// a small rocket standing on its fins, nose up
function rocket(k, x, z, h, c = '#d8dce4') {
  k.cyl(x, .08, z, .07, h, c, { seg: 10, mat: 'metal' });
  k.cone(x, .08 + h, z, .07, .18, 'paintR', { seg: 10 });
  for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2; k.box(x + Math.cos(a) * .07, 0, z + Math.sin(a) * .07, .02, .2, .1, 'paintR', { ry: -a }); }
}

const R = {
  pitchmine(k, add) {
    // a timber headframe over the shaft with its wheel turning, heaps of black pitchblende with a green fleck, a cart
    for (const sx of [-1, 1]) k.box(-.3 + sx * .22, 0, -.3, .06, 1.2, .06, 'wood', { rz: sx * .12 });
    k.box(-.3, 0, -.05, .06, 1.05, .06, 'woodD', { rx: .25 });
    k.box(-.3, 1.12, -.3, .56, .06, .1, 'woodD');
    const wheel = part(k2 => { k2.torus(0, 0, 0, .16, .025, 'iron', { ts: 14 }); k2.box(0, -.15, 0, .02, .3, .02, 'iron'); k2.box(0, -.01, 0, .3, .02, .02, 'iron'); });
    add('spin', wheel, new THREE.Vector3(-.3, 1.22, -.3), 'z', 1.4);
    k.box(-.3, 0, -.3, .4, .05, .4, 'black', { ao: false }); // the shaft's mouth
    // the ore in a plank bin, gray-green with glowing flecks: a heap of near-black rocks read as a black blob (clarity fix 8aq)
    rocks(k, .45, -.45, '#64705e', '#4a5546', 8, .3, 31);
    for (const [x, z, w, d] of [[.45, -.8, .66, .05], [.1, -.45, .05, .66], [.8, -.45, .05, .66]]) k.box(x, 0, z, w, .16, d, 'woodL');
    for (const [x, z] of [[.55, -.35], [.35, -.6], [.6, -.62], [.3, -.32]]) k.ball(x, .17, z, .04, '#8cf08c', { mat: 'glow' });
    shed(k, .45, .4, .6, .44, .34, 'stoneL', 'tin');
    door(k, .45, .63, { w: .18, h: .26 });
    rails(k, -.3, .45, .8, 0);
    const ct = part(k2 => cart(k2, 0, '#3e4a3c')); add('cart', ct, new THREE.Vector3(-.3, .02, .4));
    return 1.4;
  },
  heliumwell(k, add) {
    // a squat drill tower over the well, two pale gas tanks on cradles, and a gauge house
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + .4; k.box(.45 + Math.cos(a) * .17, 0, -.4 + Math.sin(a) * .17, .05, .9, .05, 'iron', { rx: Math.sin(a) * .18, rz: -Math.cos(a) * .18, mat: 'metal' }); }
    k.box(.45, .86, -.4, .14, .06, .14, 'ironL');
    k.cyl(.45, 0, -.4, .2, .03, 'stoneD', { seg: 10, ao: false });
    for (const z of [-.15, .2]) {
      k.box(-.35, 0, z, .7, .1, .06, 'woodD');
      k.cyl(-.35, .26, z, .15, .66, '#cfe6ee', { rz: Math.PI / 2, seg: 12, mat: 'metal' });
      for (const s of [-1, 1]) k.ball(-.35 + s * .33, .26, z, .14, '#cfe6ee', { det: 1, sx: .4, mat: 'metal' });
    }
    shed(k, .45, .5, .4, .34, .3, 'woodL', 'tinD');
    k.cyl(.45, .18, .68, .05, .02, 'white', { rx: Math.PI / 2, seg: 10 }); // the gauge
    barrel(k, -.65, .62, 0, 'steel');
    return 1;
  },
  geyser(k, add) {
    // a geyser in a ring of pale mineral rock, steam rising, a timber hood over it and a brick engine house beside
    pool(k, -.3, -.25, .5);
    k.cyl(-.3, .1, -.25, .1, .12, '#e6dcc4', { r2: .14, seg: 8 });
    add('smoke', null, new THREE.Vector3(-.3, .3, -.25));
    add('smoke', null, new THREE.Vector3(-.15, .2, -.05));
    shed(k, .45, .35, .5, .6, .5, 'brick', 'roofS');
    windows(k, [.35, .55], .26, .66);
    k.box(.12, .32, -.05, .5, .06, .06, 'ironL', { ry: .6, mat: 'metal' }); // the steam pipe to the engine house
    const fly = part(k2 => { k2.torus(0, 0, 0, .14, .03, 'iron', { ts: 14 }); k2.box(0, 0, 0, .26, .03, .03, 'iron'); });
    add('spin', fly, new THREE.Vector3(.78, .3, .2), 'x', 1.6);
    add('smoke', null, stack(k, .55, .5, .2, .3, .05, 'brick'));
    return 1;
  },
  saltworks(k, add) {
    // a low stone works with lead-gray vats, a tall stack, and racks of glowing green salt jars
    shed(k, -.2, -.2, 1, .7, .45, 'stoneL', 'tinD');
    windows(k, [-.45, -.2, .05], .22, .16, .14, .14, { c: 'glowT' });
    door(k, .2, .16, { w: .2, h: .3 });
    add('smoke', null, stack(k, -.55, .45, -.4, .55, .07, 'iron'));
    for (const x of [.45, .7]) { k.cyl(x, 0, -.5, .13, .28, '#5c6066', { seg: 10, mat: 'metal' }); k.cyl(x, .28, -.5, .1, .02, '#8cf08c', { seg: 10, mat: 'glow' }); }
    k.box(.5, 0, .55, .7, .03, .2, 'woodD');
    for (let i = 0; i < 5; i++) { k.cyl(.22 + i * .14, .03, .55, .04, .1, '#cfe6ee', { seg: 8 }); k.cyl(.22 + i * .14, .05, .55, .03, .05, '#8cf08c', { seg: 8, mat: 'glow' }); }
    crate(k, -.6, .6, .16);
    return 1.05;
  },
  tubeworks(k, add) {
    // a long glass-roofed hall with a furnace glow inside, a glassblower's chimney and crates of radio tubes
    k.box(-.1, 0, -.2, 1.2, .38, .7, 'woodL');
    k.gable(-.1, .38, -.2, 1.24, .74, .24, '#bfe0e8', { mat: 'metal' });
    windows(k, [-.5, -.2, .1, .4], .18, .16, .14, .14, { c: 'glowW' });
    door(k, -.1, .16, { w: .2, h: .28 });
    const hot = part(k2 => k2.box(0, 0, 0, .2, .14, .02, 'glowO', { mat: 'fire' })); add('hot', hot, new THREE.Vector3(.3, .05, .16));
    add('smoke', null, stack(k, .3, .38, -.4, .3, .06, 'brick'));
    for (const [x, z] of [[-.55, .55], [-.3, .6]]) { crate(k, x, z, .18); }
    for (let i = 0; i < 4; i++) tube(k, .2 + i * .14, 0, .55);
    return .9;
  },
  radioworks(k, add) {
    // a two-story brick works with a tall radio mast, a sign and a row of finished radios by the door
    shed(k, -.15, -.15, .9, .7, .7, 'brick', 'roofS');
    windows(k, [-.4, -.15, .1], .4, .21, .14, .16);
    windows(k, [-.4, .1], .14, .21, .14, .14);
    door(k, -.15, .21, { w: .2, h: .3 });
    k.box(-.15, .58, .22, .5, .1, .02, 'woodL'); // the sign
    mast(k, .55, -.45, 1.5);
    for (const sx of [-1, 1]) k.box(.55 + sx * .25, 0, -.45, .01, 1.0, .01, 'ink', { rz: -sx * .25, ao: false }); // its guy wires
    for (let i = 0; i < 3; i++) { const x = .2 + i * .2; k.box(x, 0, .6, .16, .2, .1, '#7a4e2e'); k.box(x, .07, .655, .09, .09, .01, '#e8b04a', { mat: 'glow' }); }
    return 1.52;
  },
  rocketworks(k, add) {
    // a tall assembly tower of steel lattice beside a rocket on its pad, a hangar and two finished rockets
    k.box(.2, 0, -.3, .9, .04, .7, 'stoneD', { ao: false }); // the launch pad
    rocket(k, .35, -.3, .95);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(-.05 + sx * .1, 0, -.3 + sz * .1, .03, 1.35, .03, 'iron', { mat: 'metal' });
    for (const y of [.3, .6, .9, 1.2]) k.box(-.05, y, -.3, .24, .03, .24, 'ironL', { mat: 'metal' });
    k.box(.12, 1.0, -.3, .2, .03, .04, 'iron'); // the arm to the rocket
    shed(k, -.4, .45, .8, .7, .4, 'tin', 'tinD');
    door(k, -.4, .81, { w: .36, h: .32, c: 'ink' });
    rocket(k, .55, .55, .45); rocket(k, .75, .4, .4);
    return 1.4;
  },
  // --- Glowrock, the fifth outpost (Radium Springs part 3) ---
  bxquarry(k, add) {
    // a small quarry cut in red bauxite: two stepped ledges, a hand crane over the cut, red rock in a plank bin and a cart
    for (let i = 0; i < 2; i++) k.box(-.25, -.02 + i * .1, -.35 + i * .12, 1.1 - i * .35, .1, .8 - i * .25, i % 2 ? '#b8664a' : '#9a4a32', { jit: .08 });
    rocks(k, .5, -.55, '#c4683f', 'rockR', 6, .28, 41);
    // the crane: a timber post, a jib out over the cut and a bucket on its rope
    k.box(.45, 0, .05, .07, .95, .07, 'wood');
    k.box(.12, .9, .05, .72, .05, .05, 'woodD', { rz: -.08 });
    k.box(-.2, .55, .05, .01, .36, .01, 'ink');
    k.cyl(-.2, .42, .05, .08, .12, 'iron', { r2: .06, seg: 8 });
    for (const [x, z, w, d] of [[.55, .55, .5, .04], [.32, .35, .04, .44], [.78, .35, .04, .44]]) k.box(x, 0, z, w, .16, d, 'woodL');
    rocks(k, .55, .35, '#c4683f', '#9a4a32', 5, .16, 43);
    rails(k, -.4, .55, .7, Math.PI / 2);
    const ct = part(k2 => cart(k2, 0, '#c4683f')); add('cart', ct, new THREE.Vector3(-.5, .02, .55));
    return 1;
  },
  glowshaft(k, add) {
    // a low iron headframe over a shaft in pale rock, its wheel turning, a lamp over the mouth, a heap of gray-green ore
    // with glowing flecks, and a lead-roofed shed
    k.cyl(-.3, 0, -.3, .42, .05, 'stoneL', { seg: 10, jit: .05 });
    k.box(-.3, .03, -.3, .34, .04, .34, 'black', { ao: false }); // the shaft's mouth
    for (const sx of [-1, 1]) k.box(-.3 + sx * .2, 0, -.3, .05, .95, .05, 'iron', { rz: sx * .12, mat: 'metal' });
    k.box(-.3, .9, -.3, .5, .05, .08, 'iron', { mat: 'metal' });
    const wheel = part(k2 => { k2.torus(0, 0, 0, .13, .02, 'ironL', { ts: 14 }); k2.box(0, -.12, 0, .02, .24, .02, 'ironL'); k2.box(0, -.01, 0, .24, .02, .02, 'ironL'); });
    add('spin', wheel, new THREE.Vector3(-.3, 1.0, -.3), 'z', 1.2);
    k.ball(-.3, .7, -.08, .05, '#8cf08c', { mat: 'glow' }); // the lamp over the shaft
    rocks(k, .45, -.45, '#64705e', '#4a5546', 7, .28, 47);
    for (const [x, z] of [[.5, -.35], [.35, -.58], [.6, -.6]]) k.ball(x, .15, z, .04, '#8cf08c', { mat: 'glow' });
    shed(k, .35, .4, .62, .44, .3, 'stoneL', 'tinD');
    door(k, .35, .63, { w: .18, h: .24 });
    barrel(k, -.55, .55, 0, 'steel'); crate(k, -.25, .65, .16);
    return 1.1;
  },
};

addRecipes(R);
export const RADIUM_BUILDINGS = Object.keys(R);
