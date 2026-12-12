/* Copper Gulch models, built in code. Each building sits on its 2x2 yard plot (local x and z from -0.9 to 0.9; the
   front faces +z, toward the camera). makeBuilding(id, tier) returns { obj, movers, smoke, lights, top }:
   - obj: one group whose static parts are merged by material;
   - movers: named moving parts (spin turns while the building works, hot glows, flag waves);
   - smoke: chimney sockets; lights: lamp positions for night lighting.
   Adapted from the old game's buildings and units. */
import * as THREE from 'three';
import { Kit, part, rng } from '../../render/kit.js';

// --- shared pieces ---------------------------------------------------------------------------------------------------
export function shed(k, x, z, w, d, h, wall, roof, o = {}) {
  const y = o.y || 0;
  k.box(x, y, z, w, h, d, wall, { jit: .08 });
  // corner posts and a sill: the trims that make a box read as a building
  const tc = o.trim || 'woodD';
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(x + sx * (w / 2 - .02), y, z + sz * (d / 2 - .02), .07, h, .07, tc);
  k.box(x, y + h - .04, z + d / 2, w + .04, .06, .04, tc);
  const rh = o.rh === undefined ? .34 : o.rh;
  if (o.flat) { k.box(x, y + h, z, w + .08, .06, d + .08, roof); }
  else if (o.hip) k.hip(x, y + h, z, w + .14, d + .14, rh, roof);
  else k.gable(x, y + h, z, w + .14, d + .16, rh, roof, { jit: .05 });
  return y + h + (o.flat ? .06 : rh);
}
// a Western false front: a tall flat board facing +z, with a stepped top and a sign board
export function falseFront(k, x, z, w, h, c, sign) {
  k.box(x, 0, z, w, h, .07, c, { jit: .06 });
  k.box(x, h, z, w * .55, .14, .07, c);
  k.box(x, h - .04, z + .02, w + .06, .05, .09, 'woodD');
  k.box(x, h * .62, z + .045, w * .78, h * .2, .03, sign || 'cream');
  return h + .14;
}
export function door(k, x, z, o = {}) { const w = o.w || .26, h = o.h || .42; k.box(x, 0, z, w + .06, h + .04, .03, 'woodD'); k.box(x, 0, z + .012, w, h, .03, o.c || 'bark'); k.box(x - w * .3, 0, z + .035, .12, .05, .14, 'stoneD'); }
export function windows(k, xs, y, z, w = .16, h = .18, o) { for (const x of xs) k.win(x, y, z, w, h, o); }
export function chimney(k, x, y, z, h, c = 'brick', r = .09) { k.box(x, y, z, r * 2, h, r * 2, c, { jit: .1 }); k.box(x, y + h - .05, z, r * 2 + .05, .07, r * 2 + .05, 'stoneD'); return new THREE.Vector3(x, y + h + .04, z); }
export function stack(k, x, y, z, h, r = .07, c = 'iron') { k.cyl(x, y, z, r, h, c, { r2: r * .85, seg: 8 }); k.cyl(x, y + h - .06, z, r * 1.25, .06, 'black', { seg: 8 }); return new THREE.Vector3(x, y + h + .04, z); }
export function barrel(k, x, z, y = 0, c = 'wood') { k.cyl(x, y, z, .085, .22, c, { r2: .075, seg: 8 }); k.cyl(x, y + .045, z, .089, .022, 'iron', { seg: 8, ao: false }); k.cyl(x, y + .155, z, .087, .022, 'iron', { seg: 8, ao: false }); }
export function crate(k, x, z, s = .2, y = 0, ry = 0) { k.box(x, y, z, s, s, s, 'woodL', { ry }); k.box(x, y + s * .45, z, s + .012, s * .12, s + .012, 'woodD', { ry, ao: false }); }
export function sacks(k, x, z) { for (const [dx, dz, y] of [[0, 0, 0], [.13, .02, 0], [.065, .01, .1]]) k.ball(x + dx, y + .06, z + dz, .075, 'cream', { sy: .75 }); }
export function logpile(k, x, z, n = 3, len = .6, ry = 0) { const c = Math.cos(ry), s = Math.sin(ry); for (let row = 0; row < n; row++) for (let i = 0; i < n - row; i++) { const off = (i - (n - row - 1) / 2) * .13; k.log(x - s * off, row * .11, z + c * off, len, .065, i % 2 ? 'log' : 'woodL', { ry: ry + Math.PI / 2 * 0, seg: 6 }); } }
export function planks(k, x, z, n = 4) { for (let i = 0; i < n; i++) k.box(x, i * .045, z, .5, .04, .2, i % 2 ? 'plank' : 'woodL'); }
export function ingots(k, x, z, c = 'steel') { for (let row = 0; row < 3; row++) for (let i = 0; i < 3 - row; i++) k.box(x + (i - (2 - row) / 2) * .1, row * .05, z, .08, .05, .16, c, { mat: 'metal' }); }
export function rocks(k, x, z, c1, c2, n, r, seed) { const R = rng(seed); for (let i = 0; i < n; i++) { const a = R() * 6.28, d = R() * r; k.dode(x + Math.cos(a) * d, .05 + R() * .1, z + Math.sin(a) * d * .7, .14 + R() * .18, R() < .5 ? c1 : c2, { ry: R() * 3, sy: .7 + R() * .4 }); } }
let LAMPS = null; // filled while a building is made, so it knows where its lamps are
export function lantern(k, x, z, h = .62, y = 0) { if (LAMPS) LAMPS.push(new THREE.Vector3(x + .12, y + h - .11, z)); k.box(x, y, z, .04, h, .04, 'woodD'); k.box(x + .06, y + h - .02, z, .14, .03, .03, 'woodD'); k.box(x + .12, y + h - .16, z, .07, .1, .07, 'glowW', { mat: 'glow' }); k.box(x + .12, y + h - .065, z, .1, .015, .1, 'woodD'); }
export function flag(k, x, y, z, c = 'paintR', h = .5) { k.box(x, y, z, .025, h, .025, 'woodD'); k.box(x + .13, y + h - .16, z, .24, .14, .015, c); }
export function rails(k, x, z, len, ry = 0) { const c = Math.cos(ry), s = Math.sin(ry); for (const o of [-.07, .07]) k.box(x + c * o, 0, z - s * o, .025, .025, len, 'steel', { ry, mat: 'metal' }); for (let i = -len / 2 + .05; i < len / 2; i += .12) k.box(x + s * i, 0, z + c * i, .22, .015, .04, 'woodD', { ry }); }
export function cart(k, y = 0, load = 'rock', x = 0, z = 0) { k.box(x, y + .05, z, .2, .12, .26, 'iron', { mat: 'metal' }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.cyl(x + sx * .1, y + .04, z + sz * .08, .04, .02, 'black', { rz: Math.PI / 2, seg: 8 }); k.dode(x, y + .17, z, .09, load, { sy: .6 }); }

// --- the recipes: (kit, add) => top height. add(name, group, pos, axis, speed) registers a moving part ----------
const R = {
  camp(k, add) {
    // a log cabin with a stone chimney, a log pile and a chopping block
    for (let i = 0; i < 6; i++) { k.log(-.15, i * .085, .26, 1.08, .045, i % 2 ? 'log' : 'woodL'); k.log(-.15, i * .085, -.36, 1.08, .045, i % 2 ? 'woodL' : 'log'); }
    k.box(-.15, 0, -.05, 1.02, .5, .6, 'wood');
    k.gable(-.15, .5, -.05, 1.28, .92, .36, 'woodD', { jit: .08 });
    door(k, -.15, .3, { h: .38 }); windows(k, [-.46, .17], .2, .3, .14, .14);
    const sm = chimney(k, .3, 0, -.25, 1.02, 'stone', .09);
    logpile(k, .58, .45, 3, .55);
    k.cyl(-.62, 0, .55, .1, .14, 'woodL', { seg: 8 }); k.box(-.62, .14, .55, .03, .2, .03, 'woodD', { rz: .4 }); k.box(-.57, .3, .55, .1, .06, .02, 'steel', { mat: 'metal' });
    add('smoke', null, sm);
    return .86;
  },
  mine(k, add, c = { r1: 'rock', r2: 'rockD', ore: 'stoneD' }) {
    rocks(k, 0, -.38, c.r1, c.r2, 9, .65, 3); k.dode(0, .3, -.45, .5, c.r1, { sy: .8, ry: .4 }); k.dode(-.45, .15, -.3, .34, c.r2, { ry: 1 });
    // timbered tunnel mouth
    k.box(0, 0, -.02, .42, .42, .2, 'black'); for (const sx of [-1, 1]) k.box(sx * .22, 0, .08, .07, .48, .07, 'wood'); k.box(0, .46, .08, .55, .08, .09, 'wood');
    rails(k, 0, .45, .8);
    const ct = part(k2 => cart(k2, 0, c.ore)); add('cart', ct, new THREE.Vector3(0, .02, .45));
    k.cone(.55, 0, .45, .2, .2, c.ore, { seg: 6 }); if (!c.bin) { k.box(-.55, 0, .45, .04, .5, .04, 'woodD'); k.box(-.55, .42, .45, .2, .14, .03, 'cream'); }
    return .85;
  },
  cumine(k, add) {
    // (Sharper part 3c: the mines were one rock and one tunnel) an ore house on stilts under a green copper roof
    const top = R.mine(k, add, { r1: 'verd', r2: 'rock', ore: 'copper', bin: true });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(.6 + sx * .14, 0, -.05 + sz * .14, .05, .55, .05, 'woodD');
    k.box(.6, .55, -.05, .4, .3, .38, 'woodL', { jit: .06 }); k.gable(.6, .85, -.05, .48, .46, .2, 'verd');
    k.box(.47, .45, .2, .1, .04, .34, 'woodD', { rx: .5 });
    return Math.max(top, 1.05);
  },
  pit(k, add) {
    k.cyl(-.15, 0, -.1, .52, .05, 'stoneD', { seg: 10 }); k.cyl(-.15, 0, -.1, .42, .055, 'black', { seg: 10 });
    // the headframe: two A-legs and the winding wheel on top
    for (const sx of [-1, 1]) { k.box(-.15 + sx * .3, 0, -.1, .07, 1.25, .07, 'wood', { rz: sx * .22 }); k.box(-.15 + sx * .24, 0, .18, .05, 1.1, .05, 'woodD', { rx: -.35, rz: sx * .2 }); }
    k.box(-.15, 1.12, -.1, .4, .06, .1, 'woodD');
    const wh = part(k2 => { k2.torus(0, 0, 0, .2, .025, 'iron', { mat: 'metal', ts: 12 }); for (let i = 0; i < 4; i++) k2.box(0, -.2, 0, .03, .4, .02, 'iron', { rz: i * .785, mat: 'metal' }); });
    add('spin', wh, new THREE.Vector3(-.15, 1.22, -.03), 'z', 3);
    k.cone(.55, 0, .42, .28, .3, 'coal', { seg: 7 }); k.cone(.38, 0, .62, .16, .17, 'coal', { seg: 6 }); k.box(.6, 0, -.45, .32, .34, .32, 'tinD'); k.gable(.6, .34, -.45, .38, .38, .12, 'roofS');
    return 1.4;
  },
  saw(k, add) {
    // an open sawmill shed with a spinning circular saw over the log carriage
    k.box(0, 0, 0, 1.6, .06, 1.1, 'woodD');
    for (const sx of [-.72, 0, .72]) for (const sz of [-.45, .45]) k.box(sx, .06, sz, .07, .62, .07, 'wood');
    k.gable(0, .68, 0, 1.7, 1.24, .32, 'roofR', { jit: .06 }); k.box(-.3, .06, -.45, 1, .5, .05, 'woodL');
    k.box(0, .06, .05, 1.2, .22, .2, 'woodD'); k.log(-.2, .28, .05, .7, .07, 'log');
    const bl = part(k2 => k2.gear(0, 0, 0, .19, .02, 'steel', { teeth: 14, mat: 'metal' }));
    add('spin', bl, new THREE.Vector3(.25, .4, .05), 'z', -14);
    planks(k, .45, .62, 4); logpile(k, -.55, .66, 2, .5); barrel(k, .76, -.3);
    return 1;
  },
  smelt(k, add) {
    const top = shed(k, -.1, -.1, 1.1, .8, .62, 'stone', 'roofS', { trim: 'stoneD' });
    // an arched furnace mouth that glows while it works
    k.box(-.3, 0, .3, .36, .34, .05, 'brickD'); k.box(-.3, .02, .31, .26, .24, .05, 'black');
    const hot = part(k2 => k2.box(0, 0, 0, .24, .22, .03, 'glowO', { mat: 'fire' })); add('hot', hot, new THREE.Vector3(-.3, .03, .335));
    windows(k, [.2], .3, .31, .18, .16, { c: 'glowO' });
    const sm = chimney(k, .4, 0, -.35, 1.42, 'brick', .12);
    ingots(k, .55, .55); cart(k, 0, 'rockR', -.62, .62);
    add('smoke', null, sm);
    return top;
  },
  market(k) {
    // a general store: false front, striped awning, crates and barrels of goods
    k.box(0, 0, -.2, 1.3, .62, .8, 'wood', { jit: .08 }); k.gable(0, .62, -.2, 1.4, .92, .28, 'roofRD');
    const top = falseFront(k, 0, .22, 1.34, .92, 'paintB', 'cream');
    k.cyl(0, .66, .27, .1, .02, 'gold', { rx: Math.PI / 2, seg: 10, mat: 'metal' });
    for (let i = 0; i < 7; i++) k.box(-.54 + i * .18, .42, .38, .18, .03, .34, i % 2 ? 'white' : 'paintR', { rx: .32 });
    for (const sx of [-.6, .6]) k.box(sx, 0, .53, .04, .48, .04, 'woodD');
    door(k, 0, .26, { w: .28 }); windows(k, [-.4, .4], .16, .26, .22, .2);
    crate(k, -.5, .72); crate(k, -.32, .78, .15); barrel(k, .5, .74); barrel(k, .66, .66); sacks(k, .28, .8);
    return top;
  },
  hall(k, add) {
    // the foremen's hall: a two-story saloon with a balcony and a flag
    k.box(0, 0, -.12, 1.3, 1.1, .85, 'paintG', { jit: .07 }); k.box(0, 1.1, -.12, 1.36, .06, .9, 'woodD');
    falseFront(k, 0, .3, 1.32, 1.28, 'paintG', 'cream');
    k.box(0, .52, .45, 1.34, .05, .32, 'woodL'); for (let i = 0; i < 9; i++) k.box(-.62 + i * .155, .57, .6, .025, .16, .025, 'woodD'); k.box(0, .71, .6, 1.3, .03, .03, 'woodD');
    for (const sx of [-.62, .62]) k.box(sx, 0, .6, .05, .52, .05, 'woodD');
    door(k, 0, .34, { w: .3, h: .4, c: 'woodL' }); windows(k, [-.42, .42], .16, .34, .2, .2); windows(k, [-.4, 0, .4], .66, .34, .16, .22);
    const fl = part(k2 => k2.box(.13, 0, 0, .26, .15, .015, 'paintR')); k.box(.55, 1.42, .3, .025, .55, .025, 'woodD'); add('flag', fl, new THREE.Vector3(.56, 1.78, .3));
    return 1.6;
  },
  claypit(k, add) {
    // a terraced pit of red clay with a puddle at the bottom, a lean-to and a barrow on a plank ramp
    k.cyl(-.15, -.02, -.1, .72, .05, '#a8603e', { seg: 10, jit: .06 }); k.cyl(-.15, .0, -.1, .56, .06, '#bf6d45', { seg: 10 });
    k.cyl(-.15, .02, -.1, .4, .06, '#9c5434', { seg: 9 }); k.cyl(-.15, .05, -.1, .24, .02, 'water', { seg: 8, mat: 'metal' });
    for (let i = 0; i < 5; i++) k.box(-.15 + Math.cos(i * 1.3) * .62, .03, -.1 + Math.sin(i * 1.3) * .62, .16, .1, .14, i % 2 ? '#c97a4f' : '#a8603e', { ry: i });
    k.box(.42, .02, .5, .5, .04, .12, 'plank', { rz: -.12 });
    const bar = part(k2 => { k2.box(0, .08, 0, .2, .1, .14, 'iron', { mat: 'metal' }); k2.cyl(.12, .04, 0, .04, .02, 'black', { rx: Math.PI / 2, seg: 8 }); k2.box(-.18, .12, 0, .2, .02, .1, 'woodD'); k2.dode(0, .17, 0, .06, '#bf6d45', { sy: .6 }); });
    add('cart', bar, new THREE.Vector3(.48, .03, .5));
    // a lean-to with stacked clay blocks
    for (const sx of [-.2, .2]) k.box(.6 + sx, 0, -.55, .05, .5, .05, 'wood');
    k.box(.6, .48, -.5, .56, .04, .42, 'roofS', { rx: .25 });
    for (let i = 0; i < 3; i++) k.box(.6, i * .07, -.6, .3, .06, .16, '#bf6d45', { jit: .1 });
    return .7;
  },
  kiln(k, add) {
    // a brick beehive kiln with a glowing mouth, a tall stack, and stacks of finished bricks
    k.cyl(-.15, 0, -.1, .55, .45, 'brick', { r2: .5, seg: 12, jit: .08 });
    k.ball(-.15, .42, -.1, .5, 'brickD', { det: 1, sy: .62, jit: .06 });
    k.box(-.15, 0, .38, .3, .3, .12, 'brickD'); k.box(-.15, .02, .43, .2, .2, .05, 'black');
    const hot = part(k2 => k2.box(0, 0, 0, .18, .17, .03, 'glowO', { mat: 'fire' })); add('hot', hot, new THREE.Vector3(-.15, .03, .46));
    const sm = stack(k, .5, 0, -.45, 1.35, .09, 'brickD'); add('smoke', null, sm);
    for (let r = 0; r < 3; r++) for (let i = 0; i < 3 - r; i++) k.box(.48 + (i - (2 - r) / 2) * .13, r * .07, .4, .12, .065, .2, r % 2 ? 'brick' : '#c46a4e', { jit: .08 });
    k.box(-.7, 0, .5, .3, .06, .3, 'woodD'); k.box(-.7, .06, .5, .26, .06, .26, '#bf6d45');
    return 1.4;
  },
  toolsmith(k, add) {
    // a smithy: stone forge with a hood, an open front, an anvil, and a rack of tools
    // (Sharper part 3c: the Smelter beside it wore the same gray roof) a blue roof
    const top = shed(k, 0, -.25, 1.3, .7, .6, 'wood', 'roofB', { trim: 'woodD' });
    k.box(-.35, 0, .2, .5, .36, .4, 'stone', { jit: .1 }); k.box(-.35, .36, .2, .54, .04, .44, 'stoneD');
    const hot = part(k2 => k2.box(0, 0, 0, .3, .05, .26, 'glowO', { mat: 'fire' })); add('hot', hot, new THREE.Vector3(-.35, .37, .2));
    k.cyl(-.35, .45, .2, .22, .3, 'iron', { r2: .06, seg: 4, mat: 'metal', ry: Math.PI / 4 }); const sm = stack(k, -.35, .75, .2, .55, .06); add('smoke', null, sm);
    // the anvil on its stump, and a hammer that rises and falls
    k.cyl(.25, 0, .35, .1, .2, 'woodL', { seg: 8 }); k.box(.25, .2, .35, .26, .08, .1, 'iron', { mat: 'metal' }); k.cone(.42, .22, .35, .04, .1, 'iron', { rz: -Math.PI / 2, seg: 4, mat: 'metal' });
    const ham = part(k2 => { k2.box(0, 0, 0, .025, .22, .025, 'woodD'); k2.box(0, .2, 0, .09, .05, .05, 'steel', { mat: 'metal' }); });
    add('hammer', ham, new THREE.Vector3(.2, .3, .35));
    // a tool rack on the wall
    k.box(.35, .25, .1, .5, .04, .03, 'woodD'); for (let i = 0; i < 4; i++) k.box(.18 + i * .11, .12, .12, .02, .2, .02, i % 2 ? 'steel' : 'woodL', { mat: i % 2 ? 'metal' : 'solid' });
    barrel(k, .72, .55); crate(k, .7, .2, .18);
    return top;
  },
  wagonworks(k, add) {
    // a big red barn with open doors, a wagon on blocks being built, and spare wheels
    k.box(0, 0, -.3, 1.4, .72, .9, 'paintR', { jit: .07 }); k.gable(0, .72, -.3, 1.52, 1.06, .45, 'woodD', { jit: .06 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * .69, 0, -.3 + sz * .44, .07, .72, .07, 'white');
    k.box(0, 0, .16, .62, .56, .03, 'black'); for (const sx of [-1, 1]) k.box(sx * .5, 0, .2, .3, .56, .04, 'paintR', { ry: sx * .5 });
    k.box(0, .6, .16, .5, .14, .03, 'white');
    // the wagon in the yard: a bed, a canvas hoop, wheels
    const wy = .12; k.box(.15, 0, .58, .12, wy, .12, 'woodD'); k.box(.75, 0, .58, .12, wy, .12, 'woodD');
    k.box(.45, wy, .58, .78, .1, .36, 'wood');
    for (let i = 0; i < 3; i++) k.torus(.18 + i * .26, wy + .1, .58, .2, .015, 'white', { ry: Math.PI / 2, ts: 8, arc: Math.PI });
    for (const [x, z] of [[.13, .4], [.13, .76], [.77, .4], [.77, .76]]) { k.torus(x, .17, z, .14, .025, 'woodD', { ts: 10 }); }
    for (let i = 0; i < 2; i++) k.torus(-.62, .02 + i * .06, .55, .16, .025, 'woodL', { rx: Math.PI / 2, ts: 10 });
    return 1.2;
  },
  // --- Dry Creek Outpost ---
  quarry(k, add) {
    // a stone camp: a cut rock face with stepped ledges, a timber boom crane with a turning pulley, blocks of cut
    // stone in rows, and a canvas tent for the crew
    for (let i = 0; i < 3; i++) k.box(-.25, i * .28, -.5 + i * .02, 1.25 - i * .3, .3, .55 - i * .12, i % 2 ? 'stoneL' : 'stone', { jit: .08 });
    rocks(k, -.25, -.25, 'stoneL', 'stoneD', 6, .55, 11);
    k.box(-.5, 0, -.18, .3, .25, .2, 'stoneL', { jit: .06 }); k.box(-.1, 0, -.15, .26, .2, .2, 'stone', { jit: .06 });
    // the boom crane: a mast, a slanted boom, a pulley that turns while it works, and a block on the rope
    k.box(.35, 0, -.05, .08, 1.15, .08, 'woodD'); k.box(.35, 1.0, .1, .06, .06, .7, 'wood', { rx: .45 });
    const wh = part(k2 => { k2.torus(0, 0, 0, .09, .02, 'iron', { mat: 'metal', ts: 10 }); k2.box(0, -.09, 0, .02, .18, .02, 'iron', { mat: 'metal' }); });
    add('spin', wh, new THREE.Vector3(.35, .4, .05), 'x', 4);
    k.box(.35, .55, .38, .015, .5, .015, 'ink'); k.box(.35, .38, .38, .16, .16, .16, 'stoneL');
    // cut blocks waiting to go
    for (let r = 0; r < 2; r++) for (let i = 0; i < 3 - r; i++) k.box(-.6 + (i - (2 - r) / 2) * .19, r * .13, .55, .17, .12, .2, r % 2 ? 'stoneL' : 'stone');
    // the crew's tent
    k.gable(.62, 0, .55, .5, .55, .36, 'cream', { jit: .04 }); k.box(.62, 0, .83, .14, .24, .02, 'cloth');
    return 1.2;
  },
  dmine(k, add) {
    // a mining camp: a timbered adit in a rocky bank, a cart on short rails, an ore heap, a rocker box and a tent
    // (Sharper part 3c: its rust rock read as the Iron Mine) plain brown rock and a big white crew tent
    rocks(k, -.1, -.45, 'rock', 'rockD', 8, .6, 7); k.dode(-.1, .25, -.55, .45, 'rock', { sy: .8, ry: .6 }); k.dode(.4, .12, -.4, .3, 'rockD', { ry: 1.4 });
    k.box(-.1, 0, -.12, .36, .36, .2, 'black'); for (const sx of [-1, 1]) k.box(-.1 + sx * .19, 0, -.02, .06, .42, .06, 'wood'); k.box(-.1, .4, -.02, .48, .07, .08, 'wood');
    rails(k, -.1, .35, .7);
    const ct = part(k2 => cart(k2, 0, 'copper')); add('cart', ct, new THREE.Vector3(-.1, .02, .35));
    k.cone(.45, 0, .3, .24, .22, 'copper', { seg: 6 }); k.cone(.6, 0, .5, .13, .12, 'rockR', { seg: 5 });
    // the rocker box by a water barrel
    k.box(.5, .05, -.05, .36, .1, .16, 'woodL', { rz: -.15 }); k.box(.5, 0, -.05, .05, .08, .2, 'woodD'); barrel(k, .78, -.2);
    k.gable(-.58, 0, .5, .6, .66, .46, 'white', { jit: .04 }); k.box(-.58, 0, .84, .16, .3, .02, 'cloth');
    k.box(.2, 0, .7, .03, .32, .03, 'woodD', { rz: .5 }); k.box(.27, .26, .7, .14, .03, .03, 'steel', { mat: 'metal', rz: .5 });
    return .95;
  },
};


/* The steps every building grows by, at the same level marks (the look pass, part 3; GDD.md, Look and sound):
   - level 10 (tier 1): crates and a barrel by the front;
   - level 25 (tier 2): two lanterns, and the windows are lit (dark glass before);
   - level 50 (tier 3): the building stands on a stone foundation and grows a course taller, with a flag;
   - level 100 (tier 4): a wide gold band round the top of the foundation and a gold flag.
   Decision (review of 2026.11.21-4 before release): a shop sign on its own post read as a gallows or a road barrier,
   and no recipe says where its wall is, so level 10 has no sign. */
export const GROW = { found: .14, tall: 1.16, top: 1.42, wide: 1.12, reach: .94 };
/* Sharper part 3c (Evaluation 3: "tier 4 is the first model on a slab"): at level 100 the main mass grows past level
   50's, over two fifths taller than the first model and a tenth wider, as far as the plot allows (GROW.reach, under the board's
   FIT, which would shrink the whole model). */
const growOf = tier => tier >= 4 ? { tall: GROW.top, wide: GROW.wide } : { tall: GROW.tall, wide: 1 };
function milestones(k, tier, top, id, base) {
  const at = (x, z) => base && base.has(x, z) ? GROW.found : 0; // on the foundation
  if (tier >= 1) { crate(k, .78, .78, .16, at(.78, .78)); barrel(k, -.8, .8, at(-.8, .8)); }
  // lanterns at the plot's front corners, clear of the barrel and the crate (review of 2026.11.21-4: they stood on them)
  if (tier >= 2) for (const [x, z] of [[-.92, .92], [.56, .92]]) lantern(k, x, z, .62, at(x, z));
  // the flag stands on the foundation's front corner, so it belongs to its own building (it stood at the back of the
  // plot, by a pad or a neighbor, in the same review)
  // level 100's gold flag flies from a pole half again as tall, so even a flat pit or farm grows (Sharper part 3c)
  if (tier >= 3 && !['hall'].includes(id)) { const c = tier >= 4 ? 'gold' : 'paintR', h = tier >= 4 ? .8 : .5; if (base) flag(k, base.x0 + .07, GROW.found, base.z1 - .07, c, h); else flag(k, -.7, top - .25, -.6, c, h); }
  if (tier >= 4 && base) { // a wide gold band round the foundation's top course
    const { x0, x1, z0, z1 } = base, y = GROW.found * .5 - .045, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, t = .035; // over the line between the courses
    for (const [x, z, w, d] of [[cx, z1, x1 - x0 + 2 * t, t], [cx, z0, x1 - x0 + 2 * t, t], [x0, cz, t, z1 - z0], [x1, cz, t, z1 - z0]]) k.box(x, y, z, w, .09, d, 'gold', { mat: 'metal' });
  }
}
/* Level 50 and up: the building's main mass (every part taller than a prop, standing on the ground) goes up onto a
   stone foundation and grows a course taller; yard props outside the foundation stay on the ground. Returns the
   foundation's box with has(x, z) (for what stands on it), or null when nothing is tall enough. */
const _grow = new THREE.Matrix4(), _lift = new THREE.Matrix4(), _back = new THREE.Matrix4();
function foundation(k, grow = growOf(3)) {
  const all = Object.values(k.parts).flat(), bb = new THREE.Box3();
  for (const g of all) g.computeBoundingBox();
  // the main mass: parts standing on the ground taller than a prop, or (a low building such as the Clay Bank's cut
  // bank) taller than a crate
  for (const h of [.3, .15]) { for (const g of all) { const b = g.boundingBox; if (b.max.y - b.min.y > h && b.min.y < .06) bb.union(b); } if (!bb.isEmpty()) break; }
  if (bb.isEmpty()) return null;
  const c = v => Math.max(-.9, Math.min(.9, v)), m = .05;
  // which parts go up: those whose middle stands inside the main mass's box (before it widens)
  const sel = { x0: c(bb.min.x - m), x1: c(bb.max.x + m), z0: c(bb.min.z - m), z1: c(bb.max.z + m) };
  const inSel = (x, z, e = 0) => x >= sel.x0 - e && x <= sel.x1 + e && z >= sel.z0 - e && z <= sel.z1 + e;
  const up = all.filter(g => { const b = g.boundingBox; return inSel((b.min.x + b.max.x) / 2, (b.min.z + b.max.z) / 2, .02); });
  // how much wider it may grow about its middle: every part that goes up (roofs and eaves too) stays within GROW.reach
  const cx0 = (bb.min.x + bb.max.x) / 2, cz0 = (bb.min.z + bb.max.z) / 2, ub = new THREE.Box3();
  for (const g of up) ub.union(g.boundingBox);
  let wd = grow.wide;
  for (const [v, mid] of [[ub.min.x, cx0], [ub.max.x, cx0], [ub.min.z, cz0], [ub.max.z, cz0]]) {
    const d = v - mid, room = (d > 0 ? GROW.reach - mid : -GROW.reach - mid) / (d || 1e-9);
    if (Math.abs(d) > 1e-6 && room > 0) wd = Math.min(wd, room);
  }
  wd = Math.max(1, wd);
  _grow.makeTranslation(-cx0, 0, -cz0).premultiply(_back.makeScale(wd, grow.tall, wd)).premultiply(_lift.makeTranslation(cx0, GROW.found, cz0));
  for (const g of up) g.applyMatrix4(_grow);
  const sx = x => cx0 + (x - cx0) * wd, sz = z => cz0 + (z - cz0) * wd;
  const base = { x0: c(sx(bb.min.x) - m), x1: c(sx(bb.max.x) + m), z0: c(sz(bb.min.z) - m), z1: c(sz(bb.max.z) + m) };
  base.has = (x, z, e = 0) => x >= base.x0 - e && x <= base.x1 + e && z >= base.z0 - e && z <= base.z1 + e;
  // moves a point that stood on the main mass (a moving part, a chimney's smoke, a lamp) the way its parts moved
  base.lift = v => { if (inSel(v.x, v.z, .02)) { v.x = sx(v.x); v.z = sz(v.z); v.y = v.y * grow.tall + GROW.found; } };
  base.tall = grow.tall;
  const w = base.x1 - base.x0, d = base.z1 - base.z0, cx = (base.x0 + base.x1) / 2, cz = (base.z0 + base.z1) / 2, F = GROW.found;
  // two courses of dressed stone, the top one set back a little, and joints on every side so it reads as laid stone
  k.box(cx, 0, cz, w, F * .5, d, 'stoneD', { jit: .14, ao: false });
  k.box(cx, F * .5, cz, w - .08, F * .5, d - .08, 'stone', { jit: .14, ao: false }); // set back, so the two courses read apart
  for (const [y, h, off, i] of [[0, F * .5, 0, 0], [F * .5, F * .5, .12, .04]]) { // i: how far the course is set back
    for (let x = base.x0 + .1 + off; x < base.x1 - .05 - i; x += .24) for (const z of [base.z1 - i + .002, base.z0 + i - .002]) k.box(x, y + .01, z, .014, h - .02, .01, 'rockD', { ao: false });
    for (let z = base.z0 + .1 + off; z < base.z1 - .05 - i; z += .24) for (const x of [base.x1 - i + .002, base.x0 + i - .002]) k.box(x, y + .01, z, .01, h - .02, .014, 'rockD', { ao: false });
  }
  k.box(cx, F * .5 - .006, base.z1 + .002, w, .012, .01, 'rockD', { ao: false }); // the line between the courses
  return base;
}
/* Below level 25 the windows are dark glass; at 25 they light up. */
function darkWindows(k) {
  k.win = (x, y, z, w, h, o = {}) => {
    if (o.c) return Kit.prototype.win.call(k, x, y, z, w, h, o); // a furnace's glow or a colored pane stays as it is
    const f = o.frame || 'woodD', ry = o.ry || 0, dz = .012, cs = Math.cos(ry), sn = Math.sin(ry);
    k.box(x, y - .03, z, w + .06, h + .06, .03, f, { ry, ao: false });
    return k.box(x + sn * dz, y, z + cs * dz, w, h, .03, '#3b4652', { ry, ao: false });
  };
}
/* A plot not built yet: survey stakes and a little sign. */
function emptyLot(k) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * .72, 0, sz * .72, .05, .18, .05, 'woodL');
  for (const [x, z, w, d] of [[0, .72, 1.44, .012], [0, -.72, 1.44, .012], [.72, 0, .012, 1.44], [-.72, 0, .012, 1.44]]) k.box(x, .14, z, w, .012, d, 'white', { ao: false });
  k.box(.45, 0, .55, .04, .34, .04, 'woodD'); k.box(.45, .26, .57, .26, .14, .02, 'cream');
  rocks(k, -.3, -.2, 'rock', 'rockD', 3, .3, 17);
}

/* The vault: a riveted safe on a stone plinth, with more steel bands as it is reinforced. */
export function makeVault(bands = 1) {
  return part(k => {
    k.box(0, 0, 0, .9, .14, .9, 'stoneL', { jit: .1 }); k.box(0, .14, 0, .74, .62, .7, 'iron', { mat: 'metal' }); k.box(0, .76, 0, .8, .06, .76, 'ironL', { mat: 'metal' });
    // the round door faces the road coming in (-x)
    k.cyl(-.37, .45, 0, .24, .04, 'steel', { rz: Math.PI / 2, seg: 12, mat: 'metal' }); k.torus(-.39, .45, 0, .24, .025, 'gold', { ry: Math.PI / 2, ts: 14, mat: 'metal' });
    k.torus(-.41, .45, 0, .08, .015, 'gold', { ry: Math.PI / 2, ts: 10, mat: 'metal' }); for (let i = 0; i < 3; i++) k.box(-.41, .45 - .1, 0, .015, .2, .015, 'gold', { rx: i * 1.05, mat: 'metal' });
    for (let i = 0; i < Math.min(5, bands); i++) k.box(0, .22 + i * .11, 0, .76, .025, .72, 'goldD', { mat: 'metal' });
    for (const sy of [.2, .7]) for (const sz of [-.3, .3]) k.ball(-.372, sy, sz, .02, 'steel');
    k.box(0, .82, 0, .3, .05, .3, 'gold', { mat: 'metal' });
  });
}

/* An outpost's stockpile (its vault): crates, barrels and sacks of goods under a tarp, inside a low rail fence, with a
   lantern post and a flag. Raiders ride for it the way they ride for a town's vault. */
export function makeStockpile() {
  return part(k => {
    k.box(0, 0, 0, .95, .06, .95, 'woodD');
    for (const [x, z] of [[-.45, -.45], [.45, -.45], [-.45, .45], [.45, .45]]) k.box(x, 0, z, .05, .3, .05, 'wood');
    for (const [x, z, w, d] of [[0, -.45, .9, .03], [0, .45, .9, .03], [.45, 0, .03, .9]]) k.box(x, .22, z, w, .03, d, 'woodL');
    crate(k, -.2, -.18, .24); crate(k, .1, -.2, .2, 0, .4); crate(k, -.15, -.15, .18, .24, .2);
    barrel(k, .25, .15); barrel(k, .1, .28); sacks(k, -.25, .2);
    k.gable(-.05, .3, -.15, .55, .4, .14, '#8f8466', { jit: .05 });
    k.box(-.47, 0, .3, .04, .7, .04, 'woodD'); k.box(-.4, .5, .3, .2, .12, .02, 'paintR');
  });
}

/* --- scenery -------------------------------------------------------------------------------------------------- */
export const PROPS = {
  tree: (s, seed) => part(k => { const R2 = rng(seed); k.cyl(0, 0, 0, .07, .35, 'bark', { r2: .05, seg: 6 }); for (let i = 0; i < 3; i++) k.cone(0, .25 + i * .22, 0, .42 - i * .1, .42, i % 2 ? 'leaf' : 'leafD', { seg: 7, ry: R2() * 3, jit: .12 }); }),
  boulder: (s, seed) => part(k => { const R2 = rng(seed); k.dode(0, .25, 0, .32, 'stone', { ry: R2() * 3, sy: .8 }); k.dode(.25, .12, .1, .2, 'stoneD', { ry: R2() * 3 }); k.dode(-.2, .1, .15, .16, 'stoneL'); }),
  rock: (s, seed) => part(k => { const R2 = rng(seed); k.dode(0, .18, 0, .26, 'rock', { ry: R2() * 3, sy: .75 }); k.dode(.2, .1, .12, .14, 'rockD', { ry: R2() * 3 }); }),
  shrub: (s, seed) => part(k => { const R2 = rng(seed); k.cyl(0, 0, 0, .03, .12, 'bark', { seg: 5 }); for (let i = 0; i < 4; i++) { const a = R2() * 6.28, d = R2() * .14; k.ball(Math.cos(a) * d, .16 + R2() * .08, Math.sin(a) * d, .15 + R2() * .05, i % 2 ? '#8fa36a' : '#6f8452', { jit: .1, sy: .8 }); } for (let i = 0; i < 3; i++) k.ball((R2() - .5) * .3, .32, (R2() - .5) * .3, .025, 'paintY'); }),
  rockV: (s, seed) => part(k => { const R2 = rng(seed); k.dode(0, .18, 0, .26, 'verd', { ry: R2() * 3, sy: .75 }); k.dode(.2, .1, .12, .14, 'rock', { ry: R2() * 3 }); }),
  cactus: (s, seed) => part(k => { const R2 = rng(seed); k.cyl(0, 0, 0, .07, .5, 'cactus', { seg: 7, r2: .06 }); k.ball(0, .5, 0, .06, 'cactus', { sy: .7 }); for (const sx of [-1, 1]) { const y = .16 + R2() * .14; k.box(sx * .1, y, 0, .12, .05, .05, 'cactusD'); k.cyl(sx * .15, y, 0, .04, .16 + R2() * .08, 'cactus', { seg: 6 }); } k.ball(0, .56, 0, .025, 'paintR'); }),
  barrel: () => part(k => barrel(k, 0, 0)),
  crate: () => part(k => crate(k, 0, 0, .22, 0, .3)),
  skull: () => part(k => { k.ball(0, .06, 0, .07, 'white', { sy: .85 }); k.box(.03, .04, .06, .02, .02, .01, 'ink'); k.box(-.03, .04, .06, .02, .02, .01, 'ink'); for (const s of [-1, 1]) k.cone(s * .12, .02, -.05, .02, .14, 'white', { rz: s * 1.3, seg: 4 }); }),
  weed: () => part(k => { k.ball(0, .12, 0, .12, 'woodL', { det: 0 }); k.ball(0, .12, 0, .1, 'bark', { det: 0, ry: .7 }); }, { cast: true }),
};

/* Recipes from the other towns' model files (src/assets/models/ridge.js...), which call addRecipes when loaded. */
const MORE = {};
export function addRecipes(o) { Object.assign(MORE, o); }
export const BUILDING_IDS = Object.keys(R);
/* Build a building: { obj, movers, smoke, lights, top } (see the top of this file). */
export function makeBuilding(id, tier = 0) {
  const k = new Kit({ aoH: .8 }), movers = [], smoke = [], obj = new THREE.Group(), lights = LAMPS = [];
  const add = (kind, node, pos, axis, speed) => {
    if (kind === 'smoke') { smoke.push(pos.clone()); return; }
    node.position.copy(pos); obj.add(node); movers.push({ kind, node, axis, speed, base: node.rotation.clone(), y0: pos.y });
  };
  let top = 1;
  if (id === '_lot') emptyLot(k);
  else if (R[id] || MORE[id]) {
    if (tier < 2) darkWindows(k);
    top = (R[id] || MORE[id])(k, add) || 1;
    let base = null;
    if (tier >= 3) { // the recipe's parts, moving parts, chimneys and lamps all go up onto the foundation
      base = foundation(k, growOf(tier));
      const up = v => { if (base) base.lift(v); };
      for (const m of movers) { up(m.node.position); m.y0 = m.node.position.y; }
      smoke.forEach(up); lights.forEach(up);
      if (base) top = top * base.tall + GROW.found;
    }
    milestones(k, tier, top, id, base);
  } else { shed(k, 0, 0, 1.2, .9, .6, 'wood', 'roofR'); }
  obj.add(k.build());
  obj.traverse(o => { if (o.isMesh) { o.castShadow = o.castShadow !== false && o.material.type !== 'MeshBasicMaterial'; o.receiveShadow = true; } });
  LAMPS = null;
  return { obj, movers, smoke, lights, top };
}
