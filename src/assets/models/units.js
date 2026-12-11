/* Raiders and towers, modeled in code (adapted from the old game). People are three moving parts (body, left leg,
   right leg) so a walking crowd stays cheap to draw. makeFoe(kind) faces +z; makeTower(kind, path, level) has a
   head that turns to aim (barrel along +x). */
import * as THREE from 'three';
import { part, rng } from '../../render/kit.js';

const G = () => new THREE.Group();
function legs(k, pants, boot, w = .075, h = .3) { k.box(0, -h, 0, w, h, w * 1.1, pants, { ao: false }); k.box(0, -h, .015, w + .01, .07, w * 1.4, boot, { ao: false }); }
/* A person facing +z, feet at y = 0, about .8 tall. o: shirt, pants, hat ('cowboy'|'bowler'|'cap'|'bandana'|'none'), extra(k). */
export function person(o) {
  const root = G(), body = part(k => {
    const s = o.wide || 1, skin = o.skin || 'skin';
    k.box(0, .3, 0, .22 * s, .26, .14, o.shirt, { ao: false });
    if (o.vest) k.box(0, .32, .002, .225 * s, .22, .145, o.vest, { ao: false });
    k.box(0, .3, 0, .23 * s, .04, .15, o.belt || 'bark', { ao: false });
    for (const sx of [-1, 1]) { k.box(sx * (.14 * s), .32, 0, .065, .22, .08, o.shirt, { ao: false, rz: sx * .12 }); k.box(sx * (.15 * s), .29, 0, .06, .05, .06, skin, { ao: false }); }
    k.box(0, .56, 0, .14, .14, .13, skin, { ao: false });
    if (o.mask) k.box(0, .57, .055, .145, .05, .03, o.mask, { ao: false });
    k.box(0, .6, .067, .1, .02, .01, 'ink', { ao: false });
    const hc = o.hatC || 'bark';
    if (o.hat === 'cowboy') { k.cyl(0, .68, 0, .16, .02, hc, { seg: 10, ao: false }); k.cyl(0, .69, 0, .07, .09, hc, { r2: .065, seg: 8, ao: false }); }
    else if (o.hat === 'bowler') { k.cyl(0, .68, 0, .11, .02, hc, { seg: 10, ao: false }); k.ball(0, .72, 0, .075, hc, { det: 1, sy: .8, ao: false }); }
    else if (o.hat === 'cap') { k.box(0, .67, 0, .15, .05, .14, hc, { ao: false }); k.box(0, .67, .08, .12, .02, .08, hc, { ao: false }); }
    else if (o.hat === 'bandana') k.box(0, .64, 0, .15, .05, .14, hc, { ao: false });
    if (o.extra) o.extra(k);
  }, { ao: false });
  const L = part(k => legs(k, o.pants || 'denim', 'bark'), { ao: false }), Rl = part(k => legs(k, o.pants || 'denim', 'bark'), { ao: false });
  L.position.set(-.06 * (o.wide || 1), .3, 0); Rl.position.set(.06 * (o.wide || 1), .3, 0);
  root.add(body, L, Rl); root.userData = { body, legs: [L, Rl] };
  return root;
}
const gun = k => { k.box(.17, .2, .09, .03, .05, .14, 'iron', { ao: false }); };
const FOE = {
  raider: () => person({ shirt: 'paintR', pants: 'cloth', hat: 'cowboy', hatC: 'bark', mask: 'paintR', extra: gun }),
  // the war wagon's crew: they jump off at its first stage and run on (src/data/foes.js, stages)
  crew: () => person({ shirt: 'cloth', vest: 'black', pants: 'black', hat: 'cap', hatC: 'iron', extra: gun }),
  // the pirate airship's crew (M6b part 2c): a red head scarf and a striped shirt; they slide down ropes to the road
  pirate: () => person({ shirt: 'white', vest: 'paintR', pants: 'black', hat: 'bandana', hatC: 'paintR', extra: k => { gun(k); k.box(.035, .58, .068, .05, .04, .012, 'ink', { ao: false }); } }),
  // the Jammer (Radium Springs part 2b): a dark coat and a bowler, a copper coil on its back and a rod up from it with
  // a glowing green tip, the fissure's green, so the thing that sends the spark reads from the far view
  jammer: () => person({ shirt: 'iron', vest: 'black', pants: 'black', hat: 'bowler', hatC: 'black', extra: k => {
    k.box(0, .24, -.12, .18, .3, .08, 'woodD', { ao: false });
    k.cyl(0, .22, -.19, .065, .3, 'copper', { seg: 8, ao: false });
    // glowing green bands round the coil and a big green light on the rod, so it reads apart from the raiders beside it
    // at phone size (fresh-eyes read of part 2b: a few dark pixels with a small bulb, taken for the purple raider next to it)
    for (let i = 0; i < 3; i++) k.cyl(0, .26 + i * .08, -.19, .08, .03, '#7dff9a', { seg: 8, mat: 'glow', ao: false });
    k.box(0, .52, -.19, .025, .4, .025, 'steel', { ao: false });
    k.ball(0, .98, -.19, .1, '#7dff9a', { mat: 'glow', det: 1, ao: false });
  } }),
  brute: () => person({ shirt: 'paintP', pants: 'black', hat: 'bandana', hatC: 'ink', wide: 1.35, skin: 'skinD', extra: k => { k.cyl(.22, .1, .1, .04, .4, 'woodD', { r2: .07, rx: .5, seg: 6, ao: false }); } }),
};
function horse(k, c = 'woodD') {
  k.box(0, .3, 0, .18, .18, .48, c, { ao: false }); k.box(0, .4, .26, .1, .2, .12, c, { rx: -.5, ao: false }); k.box(0, .52, .36, .09, .08, .18, c, { ao: false });
  k.box(0, .44, .2, .03, .16, .14, 'ink', { rx: -.5, ao: false }); k.box(0, .38, -.26, .04, .2, .04, 'ink', { rx: .5, ao: false });
}
FOE.runner = () => {
  const root = G(), body = part(k => {
    horse(k, 'woodD'); k.box(0, .47, -.02, .2, .05, .18, 'paintR', { ao: false });
    k.box(0, .5, -.04, .2, .24, .13, 'paintY'); k.box(0, .76, -.04, .13, .13, .12, 'skin'); k.cyl(0, .87, -.04, .15, .02, 'bark', { seg: 10 }); k.cyl(0, .88, -.04, .065, .08, 'bark', { seg: 8 });
    for (const sx of [-1, 1]) k.box(sx * .12, .42, 0, .06, .16, .14, 'denim', { ao: false });
  }, { ao: false });
  const legsA = [[-.06, .17], [.06, .17], [-.06, -.17], [.06, -.17]].map(([x, z]) => { const l = part(k => k.box(0, -.3, 0, .05, .3, .05, 'woodD', { ao: false }), { ao: false }); l.position.set(x, .32, z); return l; });
  root.add(body, ...legsA); root.userData = { body, legs: legsA, gallop: 1 }; return root;
};
/* A wheel in its xy plane, turning on z: a rim, three spokes across the hub (each turned about its middle) and a hub. */
function spokes(k, r, c, n = 3, w = r * .14, d = r * .14) { for (let i = 0; i < n; i++) { const a = i * Math.PI / n; k.box(r * Math.sin(a), -r * Math.cos(a), 0, w, r * 2, d, c, { rz: a }); } }
function wheel(r, c = 'woodD', hub = 'iron', rim = c) { return part(k => { k.torus(0, 0, 0, r, r * .16, rim, { ts: 12 }); spokes(k, r, c); k.cyl(0, 0, -.03, r * .25, .06, hub, { rx: Math.PI / 2, seg: 8 }); }); }
/* Wheels at [x, r, z]: each in a holder whose child turns (src/render/battle.js), set across the vehicle. */
function wheelSet(root, list, c, hub, rim) { root.userData.wheels = list.map(([x, r, z]) => { const w = wheel(r, c, hub, rim), h = G(); h.add(w); w.rotation.y = Math.PI / 2; h.position.set(x, r, z); root.add(h); return h; }); }
/* A team of horses side by side at xs, their middles at z, harnessed toward -z; legs are their own parts (gallop). */
function team(k, xs, z, c = 'wood', mane = 'bark', s = 1) {
  for (const x of xs) {
    k.box(x, .3 * s, z, .15 * s, .17 * s, .44 * s, c, { ao: false });
    k.box(x, .38 * s, z + .24 * s, .09 * s, .2 * s, .11 * s, c, { rx: -.5, ao: false }); k.box(x, .5 * s, z + .33 * s, .08 * s, .08 * s, .17 * s, c, { ao: false });
    k.box(x, .43 * s, z + .18 * s, .03 * s, .16 * s, .13 * s, mane, { rx: -.5, ao: false }); k.box(x, .36 * s, z - .24 * s, .035 * s, .18 * s, .035 * s, mane, { rx: .5, ao: false });
  }
}
function teamLegs(root, xs, z, c = 'bark', s = 1) {
  const hl = [];
  for (const x of xs) for (const dz of [-.16, .16]) { const l = part(k => k.box(0, -.3 * s, 0, .04 * s, .3 * s, .04 * s, c, { ao: false }), { ao: false }); l.position.set(x, .32 * s, z + dz * s); root.add(l); hl.push(l); }
  return hl;
}
FOE.wagon = () => {
  // the war wagon: a wagon under an arched iron cover with spikes down its sides and a cannon out of its front, drawn
  // by two brown horses side by side (Sharper part 3a: with black horses one behind the other, a flat top and small dark
  // wheels under its sides, it read head-on as a dark standing figure). The arch, the big light wheels out from its sides
  // and the pair of horses say wagon from any heading, head-on out of an entrance too.
  const root = G(); root.userData = {};
  root.add(part(k => {
    k.box(0, .16, -.17, .54, .07, .96, 'woodD');                                                         // the bed
    k.box(0, .23, -.2, .46, .2, .8, 'iron', { mat: 'metal' });                                           // the plated sides
    k.cyl(0, .43, -.6, .25, .8, 'steel', { rx: Math.PI / 2, seg: 12 });                                   // the arched iron cover
    for (const z of [-.58, -.33, -.08, .17]) k.cyl(0, .43, z, .262, .04, 'iron', { rx: Math.PI / 2, seg: 12, mat: 'metal' }); // its hoops
    k.cyl(0, .43, .2, .2, .02, 'black', { rx: Math.PI / 2, seg: 12 });                                  // the dark front opening
    k.cyl(0, .43, .18, .055, .3, 'ink', { rx: Math.PI / 2, seg: 8 });                                   // the cannon out of it
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) k.cone(sx * .24, .3, -.5 + i * .2, .03, .1, 'steel', { rz: -sx * Math.PI / 2, mat: 'metal', seg: 5 });
    k.box(0, .28, .3, .34, .05, .14, 'wood');                                                           // the driver's bench
    k.box(0, .68, -.56, .03, .3, .03, 'woodD'); k.box(.09, .86, -.56, .18, .13, .01, 'paintR');         // the flag
    for (const sx of [-1, 1]) k.box(sx * .15, .26, .4, .025, .025, .36, 'woodL', { ao: false });         // the shafts
    // the horses stand wider than the cover, with a yoke across them, so head-on they flank it (fresh-eyes read of part
    // 3a: packed under its front, they read as its legs)
    team(k, [-.22, .22], .66); k.box(0, .44, .5, .58, .03, .04, 'woodL', { ao: false });
    for (const x of [-.22, .22]) k.box(x, .465, .66, .16, .025, .26, 'steel', { mat: 'metal', ao: false }); // a plate over each back
  }));
  // light wooden wheels on iron rims, set out from the sides: big at the back, smaller at the front
  wheelSet(root, [[-.3, .21, -.46], [.3, .21, -.46], [-.3, .17, .1], [.3, .17, .1]], 'woodL', 'woodD', 'iron');
  // the crew: a driver on the bench and two gunners on the tailboard; they jump off at half health (crewStage)
  const crew = part(k => {
    for (const [x, y, z] of [[0, .33, .3], [-.13, .23, -.68], [.13, .23, -.68]]) {
      k.box(x, y, z, .12, .14, .1, 'cloth', { ao: false }); k.box(x, y + .13, z, .09, .09, .09, 'skin', { ao: false }); k.box(x, y + .19, z, .11, .03, .1, 'iron', { ao: false });
    }
  }, { ao: false });
  root.add(crew); root.userData.crew = crew;
  root.userData.legs = teamLegs(root, [-.22, .22], .66); root.userData.gallop = 1; return root;
};
FOE.bandits = () => {
  // the bandit wagon (Dry Creek's boss): a patched red canvas wagon with a driver in a red bandana and a rider on the
  // tailboard, drawn by two small horses side by side (Sharper part 3a: one horse in front read head-on as a figure)
  const root = G(); root.userData = {};
  root.add(part(k => {
    k.box(0, .2, -.14, .42, .07, .72, 'woodD'); for (const sx of [-1, 1]) k.box(sx * .19, .27, -.12, .03, .12, .62, 'wood');
    k.cyl(0, .38, -.42, .19, .5, 'paintR', { rx: Math.PI / 2, seg: 10 }); // the canvas cover, lying along the wagon, red like its picture (clarity fix 8l)
    for (const z of [-.4, -.17, .06]) k.torus(0, .38, z, .2, .012, 'woodD', { ts: 10 });
    k.box(.19, .4, -.25, .01, .09, .1, 'sand'); k.box(-.19, .44, -.05, .01, .08, .09, 'cloth'); // patches
    barrelBits(k);
    k.box(0, .3, .2, .3, .05, .12, 'wood'); // the driver's bench
    for (const sx of [-1, 1]) k.box(sx * .12, .3, .32, .02, .02, .3, 'woodL', { ao: false }); // the shafts
    team(k, [-.18, .18], .62, 'wood', 'bark', .85); k.box(0, .38, .47, .46, .03, .04, 'woodL', { ao: false });
  }));
  wheelSet(root, [[-.24, .13, -.35], [.24, .13, -.35], [-.24, .13, .08], [.24, .13, .08]], 'wood', 'iron', 'woodD');
  // its crew, on the bench and on the tailboard: they ride off at half health
  const crew = part(k => {
    k.box(0, .42, .2, .14, .2, .1, 'cloth'); k.box(0, .58, .2, .1, .1, .1, 'skin'); k.box(0, .56, .26, .11, .05, .02, 'paintR');
    k.cyl(0, .64, .2, .12, .02, 'bark', { seg: 8 }); k.cyl(0, .66, .2, .055, .06, 'bark', { seg: 8 });
    k.box(.1, .27, -.56, .12, .14, .1, 'paintY', { ao: false }); k.box(.1, .4, -.56, .09, .09, .09, 'skin', { ao: false }); k.cyl(.1, .46, -.56, .1, .02, 'bark', { seg: 8, ao: false });
  }, { ao: false });
  root.add(crew); root.userData.crew = crew;
  root.userData.legs = teamLegs(root, [-.18, .18], .62, 'bark', .85); root.userData.gallop = 1; return root;
};
FOE.train = () => {
  // the armored train (Iron Ridge's boss): a locomotive with a round boiler, a black smokebox face with a pale door and
  // a headlamp, a tall flared stack, a brass dome, a cab with an overhanging roof, red drive wheels, a red buffer beam
  // over the cowcatcher, and a coal tender with a gun turret (Sharper part 3a: a box boiler read as a capsule head-on)
  const root = G(); root.userData = {};
  root.add(part(k => {
    k.box(0, .08, -.12, .44, .06, 1.3, 'ink');                                                          // the frame
    k.cyl(0, .34, -.16, .17, .62, 'iron', { rx: Math.PI / 2, seg: 12, mat: 'metal' });                 // the round boiler
    k.cyl(0, .34, .46, .18, .07, 'black', { rx: Math.PI / 2, seg: 12 });                                // the smokebox face
    k.cyl(0, .34, .53, .11, .015, 'ironL', { rx: Math.PI / 2, seg: 10, mat: 'metal' });                // its pale door
    k.box(0, .52, .47, .08, .07, .06, 'black'); k.box(0, .53, .5, .055, .05, .02, 'glowW', { mat: 'glow' }); // the headlamp
    k.cyl(0, .48, .32, .05, .22, 'black', { r2: .1, seg: 8 }); k.cyl(0, .7, .32, .1, .04, 'black', { seg: 8 }); // the flared stack
    k.ball(0, .5, .08, .075, 'copper', { det: 1, sy: .8, mat: 'metal' });                              // the brass dome
    k.box(0, .12, -.36, .42, .44, .3, 'iron', { mat: 'metal' });                                        // the cab
    k.box(0, .56, -.38, .5, .04, .4, 'ironL', { mat: 'metal' });                                        // its roof, overhanging
    for (const sx of [-1, 1]) k.box(sx * .212, .36, -.36, .01, .1, .14, 'black');                       // its windows
    k.box(0, .12, -.66, .4, .26, .28, 'iron', { mat: 'metal' }); k.box(0, .38, -.66, .34, .05, .24, 'coal'); // the tender and its coal
    k.cyl(0, .43, -.68, .08, .07, 'ink', { seg: 8 }); k.cyl(0, .47, -.62, .03, .24, 'black', { rx: Math.PI / 2, seg: 6 }); // the turret gun
    k.box(0, .1, .5, .46, .08, .05, 'paintR');                                                          // the buffer beam
    for (const sx of [-1, 1]) k.box(sx * .1, .02, .56, .14, .1, .12, 'steel', { ry: -sx * .5, mat: 'metal' }); // the cowcatcher
  }));
  // red drive wheels under the boiler, small iron ones under the cab and the tender
  const ws = [];
  for (const [z, r, c] of [[.3, .1, 'iron'], [.08, .14, 'paintR'], [-.18, .14, 'paintR'], [-.6, .09, 'iron']]) for (const sx of [-1, 1]) {
    const w = wheel(r, c, 'ink'); const h = G(); h.add(w); w.rotation.y = Math.PI / 2; h.position.set(sx * .21, r, z); root.add(h); ws.push(h);
  }
  root.userData.wheels = ws;
  // the armor: bands round the boiler and skirts over the wheels' tops; they fall off at half health
  const plates = part(k => {
    for (const z of [-.1, .14, .36]) k.cyl(0, .34, z, .185, .05, 'ironL', { rx: Math.PI / 2, seg: 12, mat: 'metal' });
    for (const sx of [-1, 1]) k.box(sx * .245, .2, -.15, .03, .12, .9, 'ironL', { mat: 'metal' });
  });
  root.add(plates); root.userData.plates = plates;
  return root;
};
FOE.boat = () => {
  // a riverboat (Silver Falls): a flat plank hull with a raised bow, two masked raiders aboard and a pole oar that
  // dips as it goes; it sits on the water, so its "legs" are the oar
  const root = G(); root.userData = {};
  root.add(part(k => {
    k.box(0, -.04, 0, .42, .12, .8, 'woodD'); k.box(0, .08, 0, .46, .04, .84, 'wood');
    k.box(0, .02, .42, .34, .12, .12, 'woodD', { rx: -.4 });
    k.box(0, .06, -.2, .3, .12, .16, 'woodL'); barrelBits(k);
    for (const [x, z] of [[-.08, .12], [.1, -.05]]) { k.box(x, .1, z, .14, .2, .1, 'paintR', { ao: false }); k.box(x, .32, z, .1, .1, .1, 'skin', { ao: false }); k.box(x, .33, z + .04, .11, .04, .03, 'paintR', { ao: false }); k.cyl(x, .38, z, .1, .015, 'bark', { seg: 8, ao: false }); }
  }));
  const oar = part(k => k.box(0, -.55, 0, .03, .7, .03, 'woodL', { ao: false }), { ao: false });
  oar.position.set(.22, .45, -.15); root.add(oar); root.userData.legs = [oar];
  return root;
};
FOE.steamer = () => {
  // the ironclad steamer (Silver Falls' boss): a long iron hull with a pointed bow and a white bow wave, a sloped plated
  // casemate, a white pilot house, twin tall stacks, and a red-housed paddle wheel out at each side (Sharper part 3a: a
  // square hull with one stack read head-on as a gravestone; side wheels and a bow say boat from any heading)
  const root = G(); root.userData = {};
  root.add(part(k => {
    k.box(0, -.05, -.12, .5, .14, .88, 'iron');                                                         // the hull
    k.box(0, -.05, .32, .354, .14, .354, 'iron', { ry: Math.PI / 4 });                                   // the pointed bow
    k.box(0, .09, -.12, .52, .03, .9, 'steel', { mat: 'metal' });
    for (const sx of [-1, 1]) k.box(sx * .26, .02, -.12, .02, .05, .86, 'paintR');                       // a red waterline
    for (const sx of [-1, 1]) k.box(sx * .14, -.04, .62, .03, .03, .32, 'white', { ry: sx * .6, ao: false }); // the bow wave
    k.cyl(0, .12, -.1, .3, .22, 'ironL', { r2: .2, seg: 4, ry: Math.PI / 4, sz: 1.5, mat: 'metal' });  // the casemate
    for (const z of [-.3, -.1, .1]) k.box(0, .12, z, .4, .02, .02, 'steel', { mat: 'metal' });
    k.box(0, .2, .18, .08, .05, .02, 'glowO', { mat: 'glow' });                                         // the gun port
    k.box(0, .34, .12, .18, .14, .14, 'white'); k.box(0, .48, .12, .22, .03, .18, 'woodD');              // the pilot house
    k.box(-.05, .38, .195, .08, .05, .01, 'black'); k.box(.05, .38, .195, .08, .05, .01, 'black');
    k.cyl(0, .34, -.5, .025, .24, 'woodD', { seg: 5 }); k.box(.05, .52, -.5, .1, .07, .01, 'paintR');   // the stern flag
    // the paddle drums: a round red housing out at each side
    for (const sx of [-1, 1]) k.cyl(sx * .26, .1, -.1, .21, .15, 'paintR', { rz: -sx * Math.PI / 2, seg: 14 });
  }));
  // the paddle wheels turn on their child's z axis like a wagon wheel (src/render/battle.js); each holder turns that
  // axis across the hull, and its spokes lie on the drum's outer face
  const ws = [-1, 1].map(sx => {
    const wheel = part(k => { k.torus(0, 0, 0, .15, .02, 'woodD', { ts: 12 }); spokes(k, .15, 'woodD', 3, .03, .01); k.cyl(0, 0, -.01, .04, .02, 'ink', { rx: Math.PI / 2, seg: 8 }); });
    const hold = G(); hold.add(wheel); hold.rotation.y = Math.PI / 2; hold.position.set(sx * .415, .1, -.1); root.add(hold); return hold;
  });
  root.userData.wheels = ws;
  // the stacks are hinged at their foot, so they fold back under the bridges (src/render/battle.js)
  const stack = part(k => { for (const sx of [-1, 1]) { k.cyl(sx * .08, 0, 0, .055, .4, 'black', { r2: .07, seg: 8 }); k.cyl(sx * .08, .37, 0, .08, .05, 'paintR', { seg: 8 }); } });
  stack.position.set(0, .3, -.12); root.add(stack); root.userData.stack = stack;
  return root;
};
FOE.airship = () => {
  // the airship (Thunder Mesa's sky lane): a fat, round-nosed cream gas bag with red bands and four tail fins, a dark
  // wooden gondola of masked raiders slung under it, and two engines out on struts with turning propellers, so from
  // above it reads as an airship and not a shell (fresh-eyes read of 2026.11.26-11: "they look like bombs"). It faces +z
  // like every raider and is drawn at the sky lane's height (src/render/battle.js); its "wheels" are the propellers.
  const root = G(); root.userData = { air: true };
  root.add(part(k => {
    k.ball(0, .58, 0, .34, 'white', { det: 2, sz: 1.75 });
    for (const z of [-.24, .24]) k.ball(0, .58, z, .342, 'paintR', { det: 2, sz: .16 });
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.box(Math.cos(a) * .17, .58 + Math.sin(a) * .17, -.52, .02 + Math.abs(Math.sin(a)) * .22, .02 + Math.abs(Math.cos(a)) * .22, .2, 'paintR'); }
    for (const sx of [-1, 1]) for (const z of [-.14, .16]) k.box(sx * .11, .3, z, .012, .2, .012, 'bark', { rz: sx * .25, ao: false });
    k.box(0, .12, 0, .26, .13, .5, 'woodD'); k.box(0, .25, 0, .28, .02, .52, 'wood');
    for (const z of [-.1, .12]) { k.box(0, .27, z, .1, .09, .08, 'paintR', { ao: false }); k.box(0, .36, z, .08, .08, .08, 'skin', { ao: false }); }
    // the engines: a strut out from each side of the bag to a dark pod
    for (const sx of [-1, 1]) { k.box(sx * .33, .42, -.12, .26, .025, .04, 'iron', { mat: 'metal' }); k.cyl(sx * .46, .42, -.02, .06, .24, 'black', { rx: Math.PI / 2, seg: 8 }); }
  }));
  const props = [-1, 1].map(sx => {
    const prop = part(k => { for (let i = 0; i < 2; i++) k.box(0, 0, 0, .035, .26, .015, 'woodL', { rz: i * Math.PI / 2 }); });
    const hold = G(); hold.add(prop); hold.position.set(sx * .46, .42, -.28); root.add(hold); return hold;
  });
  root.userData.wheels = props;
  return root;
};
FOE.skypirate = () => {
  // the pirate airship (Thunder Mesa's boss from wave 20, part 2c): a long dark gas bag patched in red and tan, a black
  // flag on a mast at its tail, a big armored gondola with a cannon at each side and a crew of pirates, and two engines.
  // It is drawn bigger than an airship, as every boss is. At half health its crew slides down ropes (userData.crew
  // hides, userData.ropes shows) and it sinks low over the town (src/render/battle.js).
  const root = G(); root.userData = { air: true };
  root.add(part(k => {
    k.ball(0, .62, 0, .36, 'ironL', { det: 2, sz: 1.9 }); // lighter than the road, so it stands out from above (fresh-eyes read of 2026.11.27-1)
    for (const [x, y, z, c] of [[.2, .82, .18, 'paintR'], [-.24, .74, -.22, 'sand'], [.27, .6, -.36, 'paintR'], [-.18, .9, .3, 'sand']]) k.box(x, y, z, .14, .1, .14, c, { ao: false });
    for (const z of [-.3, .3]) k.ball(0, .62, z, .362, 'paintR', { det: 2, sz: .12 }); // red bands, like its picture
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2; k.box(Math.cos(a) * .18, .62 + Math.sin(a) * .18, -.6, .02 + Math.abs(Math.sin(a)) * .24, .02 + Math.abs(Math.cos(a)) * .24, .22, 'black'); }
    // the flag: a mast up from the tail fin and a black flag with a white mark
    k.box(0, 1.0, -.6, .02, .3, .02, 'bark', { ao: false }); k.box(0, 1.12, -.78, .02, .22, .34, 'black', { ao: false }); for (const sx of [-1, 1]) k.box(sx * .012, 1.13, -.78, .01, .08, .09, 'white', { ao: false }); // a big black flag with a white mark, seen from above
    for (const sx of [-1, 1]) for (const z of [-.18, .2]) k.box(sx * .13, .3, z, .012, .2, .012, 'bark', { rz: sx * .25, ao: false });
    // the gondola: dark planks with iron bands and a cannon out of each side
    k.box(0, .12, 0, .34, .15, .62, 'woodD'); k.box(0, .26, 0, .36, .03, .64, 'iron', { mat: 'metal' });
    for (const z of [-.2, .2]) k.box(0, .12, z, .35, .16, .03, 'iron', { mat: 'metal' });
    for (const sx of [-1, 1]) k.cyl(sx * .22, .14, .05, .04, .16, 'black', { rz: Math.PI / 2, seg: 8 });
    for (const sx of [-1, 1]) { k.box(sx * .36, .44, -.14, .3, .025, .04, 'iron', { mat: 'metal' }); k.cyl(sx * .52, .44, -.04, .065, .26, 'black', { rx: Math.PI / 2, seg: 8 }); }
  }));
  const crew = part(k => {
    for (const [x, z] of [[-.08, -.16], [.08, .04], [-.06, .22]]) { k.box(x, .32, z, .1, .1, .08, 'white', { ao: false }); k.box(x, .4, z, .08, .08, .08, 'skin', { ao: false }); k.box(x, .45, z, .09, .03, .09, 'paintR', { ao: false }); }
  }, { ao: false });
  root.add(crew); root.userData.crew = crew;
  // the ropes the crew slid down, hanging from the gondola once they are off
  const ropes = part(k => { for (const [x, z] of [[-.15, -.2], [.15, .1], [-.1, .24]]) k.box(x, -.3, z, .015, .8, .015, 'sand', { ao: false }); }, { ao: false });
  ropes.visible = false; root.add(ropes); root.userData.ropes = ropes;
  const props = [-1, 1].map(sx => {
    const prop = part(k => { for (let i = 0; i < 2; i++) k.box(0, 0, 0, .035, .28, .015, 'woodD', { rz: i * Math.PI / 2 }); });
    const hold = G(); hold.add(prop); hold.position.set(sx * .52, .44, -.31); root.add(hold); return hold;
  });
  root.userData.wheels = props;
  return root;
};
FOE.giant = () => {
  // the steam giant (Radium Springs' boss from wave 20, part 2c): a tall steam walker. A riveted boiler lies along its
  // back with a glowing furnace mouth in front, a stack, a cab at the rear with glowing side windows and a green radium
  // tank, two arms with gun barrels, and two tall iron legs set wide of the boiler, so they show from the game's camera,
  // that stride (userData.legs). Its plates are copper (bands round the boiler, shoulder plates), so from
  // above it reads warm and not as the armored train's dark iron; they blow off at half health (userData.plates) and
  // leave it dark, and its stack puffs steam from then on (src/render/battle.js).
  const root = G(); root.userData = { barY: 2.1 }; // taller than the other bosses: its health bar sits clear over its tank from the game's high camera (fresh-eyes read: at 1.5 it crossed the cab)
  root.add(part(k => {
    k.box(0, .64, -.2, .4, .08, .5, 'ink');                                                                   // the hips
    k.cyl(0, .88, -.32, .22, .66, 'iron', { rx: Math.PI / 2, seg: 10, mat: 'metal' });                        // the boiler
    k.cyl(0, .88, .34, .23, .03, 'ironL', { rx: Math.PI / 2, seg: 10, mat: 'metal' });
    k.box(0, .76, .37, .18, .1, .02, 'glowO', { mat: 'glow' });                                               // the furnace mouth
    k.box(0, .74, -.66, .36, .36, .26, 'iron', { mat: 'metal' }); k.box(0, 1.1, -.66, .4, .04, .3, 'ironL', { mat: 'metal' }); // the cab
    for (const sx of [-1, 1]) k.box(sx * .185, .92, -.66, .01, .08, .14, 'glowW', { mat: 'glow' });
    k.cyl(0, 1.14, -.72, .06, .16, 'verd', { seg: 8, mat: 'glow' });                                          // the radium tank
    for (const sx of [-1, 1]) { k.box(sx * .32, .72, -.05, .08, .08, .34, 'iron', { mat: 'metal' }); k.cyl(sx * .32, .76, .29, .035, .18, 'black', { rx: Math.PI / 2, seg: 6 }); } // arms and guns
  }));
  const plates = part(k => {
    for (const z of [-.24, -.02, .2]) k.cyl(0, .88, z, .245, .06, 'copper', { rx: Math.PI / 2, seg: 10, mat: 'metal' });
    for (const sx of [-1, 1]) k.box(sx * .27, .9, -.2, .06, .18, .46, 'copper', { mat: 'metal' });
  });
  root.add(plates); root.userData.plates = plates;
  const stack = part(k => { k.cyl(0, 0, 0, .05, .28, 'black', { r2: .07, seg: 8 }); k.cyl(0, .26, 0, .08, .04, 'paintR', { seg: 8 }); });
  stack.position.set(0, 1.08, .14); root.add(stack); root.userData.stack = stack;
  root.userData.legs = [-1, 1].map(sx => {
    const l = part(k => { k.box(0, -.66, 0, .12, .66, .14, 'ironL', { mat: 'metal' }); k.box(0, -.68, .05, .2, .06, .3, 'ink'); });
    l.position.set(sx * .26, .68, -.18); root.add(l); return l;
  });
  return root;
};
function barrelBits(k) { k.cyl(-.1, .24, -.42, .06, .12, 'wood', { seg: 8 }); k.box(.1, .24, -.42, .1, .08, .08, 'woodL'); }

export function makeFoe(kind) {
  const f = (FOE[kind] || FOE.raider)();
  f.traverse(o => { if (o.isMesh) { o.castShadow = o.material.type !== 'MeshBasicMaterial'; o.receiveShadow = false; } });
  // legs and wheels are small moving parts: only the body casts a shadow, which saves a shadow draw call per part
  // (12 raiders on the road cost about 2 ms on a phone with every part casting)
  for (const p of [...(f.userData.legs || []), ...(f.userData.wheels || [])]) p.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return f;
}

/* --- towers: a base, and a head that turns to aim (barrel along +x) --------------------------------------------- */
export function makeTower(type, br, lvl, fk = null) {
  const root = G(), head = G(), bar = G(); root.add(head); head.add(bar); root.userData = { head, bar };
  const gold = lvl >= 3, R2 = rng(type.length * 7 + (br || '').length);
  const base = part(k => {
    // the Crossbow's level-5 path stays on its base past level 20, where the fork changes the head (Sharper part 3b: from
    // the home view every level-20 Crossbow was one yellow box): Repeater a red deck with a red rail and a crate of bolts,
    // Longbow a taller stand on long legs with a green deck and a green flag
    if (type === 'crossbow') { const h = br === 'b' ? .78 : .5, deck = br === 'a' ? 'roofR' : br === 'b' ? 'roofG' : 'woodL', rail = br === 'a' ? 'roofRD' : 'woodD';
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(sx * .26, 0, sz * .26, .07, h, .07, 'wood', { rz: -sx * .06, rx: sz * .06 }); k.box(0, h * .4, 0, .58, .04, .04, 'woodD', { rz: .4 }); if (br === 'b') k.box(0, h * .4, 0, .04, .04, .58, 'woodD', { rx: .4 });
      k.box(0, h, 0, .66, .07, .66, deck); for (let i = 0; i < 6; i++) k.box(-.28 + i * .112, h + .07, .3, .05, .12, .05, rail);
      if (br === 'a') { for (const sz of [-1, 1]) k.box(sz * .3, h + .07, -.02, .05, .12, .6, rail); k.box(-.21, h + .07, -.21, .16, .1, .14, 'woodD'); for (let i = 0; i < 3; i++) k.box(-.21, h + .13, -.25 + i * .04, .2, .02, .02, 'steel', { mat: 'metal' }); }
      if (br === 'b') { k.cyl(-.3, h, -.3, .02, .5, 'woodD', { seg: 5 }); k.box(-.3, h + .4, -.19, .02, .14, .22, 'roofG'); } }
    // the Mortar's path on its ring, kept past level 20 (Sharper part 3b): Siege Mortar a ring of pale stone blocks with
    // big shells stacked by it; Shrapnel the sandbags on a scorched patch with embers glowing round them
    else if (type === 'mortar') { k.cyl(0, 0, 0, .36, .08, 'woodD', { seg: 10 });
      if (br === 'a') { for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; k.box(Math.cos(a) * .37, .04, Math.sin(a) * .37, .14, .2, .24, i % 2 ? 'stoneL' : 'stone', { ry: -a }); } for (const [x, z] of [[-.1, -.1], [-.02, -.1], [-.06, -.03]]) k.ball(x, .25, z, .055, 'black', { mat: 'metal' }); }
      else for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; k.ball(Math.cos(a) * .36, .1, Math.sin(a) * .36, .1, 'sand', { sy: .55, ry: -a }); }
      k.box(-.06, .08, 0, .22, .12, .3, 'woodD');
      if (br === 'b') { k.cyl(0, .004, 0, .56, .01, 'coal', { seg: 14 }); for (let i = 0; i < 7; i++) { const a = i * .9 + .3, r = .46 + (i % 3) * .03; k.box(Math.cos(a) * r, .012, Math.sin(a) * r, .07, .02, .05, 'glowO', { ry: a, mat: 'fire' }); } }
      // Shockwave: two dark rings on the ground round the sandbags, like the ring its shells throw out (clarity fix 8bb2
      // item 1: from the home view its bell read as a hole, the same as a Mortar with no fork)
      if (fk === 'b') for (const rr of [.6, .74]) k.torus(0, .01, 0, rr, .028, 'ink', { rx: Math.PI / 2, ts: 28 }); }
    // the Cannon's path on its wall, kept past level 20 (Sharper part 3b): Heavy Cannon a dark wall with a smooth steel
    // collar and a pile of big black balls on it; Grapeshot a ring of light plank shields and two sacks of shot
    else if (type === 'cannon') { k.cyl(0, 0, 0, .36, .3, br === 'a' ? 'stoneD' : 'stone', { r2: .32, seg: 10, jit: .1 });
      if (br === 'a') { k.cyl(0, .28, 0, .345, .08, 'steel', { r2: .335, seg: 14, mat: 'metal' }); k.cyl(0, .12, 0, .365, .05, 'steel', { r2: .355, seg: 14, mat: 'metal' }); for (const [x, y, z] of [[-.27, .4, .2], [-.2, .4, .27], [-.29, .4, .29], [-.255, .48, .255]]) k.ball(x, y, z, .065, 'black', { mat: 'metal' }); }
      else if (br === 'b') { for (let i = 0; i < 10; i++) { const a = i * .628; k.box(Math.cos(a) * .31, .3, Math.sin(a) * .31, .05, .2, .17, 'woodL', { ry: -a }); } for (const [x, z] of [[.26, .3], [.33, .18]]) k.ball(x, .36, z, .08, 'cream', { sy: .8 }); }
      else for (let i = 0; i < 8; i++) k.box(Math.cos(i * .785) * .3, .3, Math.sin(i * .785) * .3, .12, .1, .12, 'stoneL', { ry: -i * .785 }); }
    // the Frost Lens's path on its pillar, kept past level 20 (Sharper part 3b): Deep Freeze a white pillar of ice with
    // icicles hanging round its top; Brittle Ice a purple pillar under a purple ring, the color of its crystal
    else if (type === 'frost') { k.cyl(0, 0, 0, .3, .12, 'stoneL', { seg: 6 }); k.cyl(0, .12, 0, br === 'a' ? .17 : .14, .42, br === 'a' ? 'white' : br === 'b' ? 'paintP' : 'stone', { r2: br === 'a' ? .13 : .1, seg: 6 }); k.cyl(0, .54, 0, .2, .05, br === 'b' ? 'paintP' : 'glowI', { seg: 6, mat: br === 'b' ? 'solid' : 'glow' });
      if (br === 'a') for (let i = 0; i < 6; i++) { const a = i * 1.047 + .5; k.cone(Math.cos(a) * .17, .54, Math.sin(a) * .17, .035, .2, 'glowI', { seg: 4, mat: 'glow', rx: Math.PI }); }
      // the level-20 fork: Blizzard three tall white shards leaning out round the pillar under six snow lumps in a ring (Sharper part 3b: a whole pale ring read as a selection ring); Cold Snap
      // a low crown of thick ice spikes round the foot, snow piled between them
      if (fk === 'a') { for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5; k.cone(Math.cos(a) * .2, .1, Math.sin(a) * .2, .045, .62, 'white', { seg: 4, rz: -Math.cos(a) * .28, rx: Math.sin(a) * .28 }); } for (let i = 0; i < 6; i++) { const a = i * 1.047 + .26; k.ball(Math.cos(a) * .3, .62 + (i % 2) * .06, Math.sin(a) * .3, .045, 'white'); } }
      if (fk === 'b') { for (let i = 0; i < 6; i++) { const a = i * 1.047; k.cone(Math.cos(a) * .3, .04, Math.sin(a) * .3, .08, .26 + (i % 2) * .1, 'glowI', { seg: 5, mat: 'glow', rz: -Math.cos(a) * .35, rx: Math.sin(a) * .35 }); } k.cyl(0, .1, 0, .3, .04, 'white', { seg: 8 }); } }
    else if (type === 'still') { k.cyl(0, 0, 0, .32, .1, 'stoneD', { seg: 8 }); for (let i = 0; i < 5; i++) k.log(Math.cos(i * 1.26) * .12, .1, Math.sin(i * 1.26) * .12, .22, .03, 'log', { ry: i * 1.26 }); k.ball(0, .14, 0, .07, 'glowO', { mat: 'fire' });
      // the pot and the marks round it tell the paths apart past level 20 (Sharper part 3b: the eight looks were one copper
      // pot): Plague Cloud a green pot under a tall chimney with big green puffs rising; Spreading Fever a copper pot in
      // red bands with red jugs set all round it
      k.ball(0, .36, 0, .24, br === 'a' ? 'verd' : 'copper', { det: 1, sy: .9, mat: 'metal' }); k.cyl(0, .55, 0, .06, .22, 'copper', { r2: .03, mat: 'metal' }); k.cyl(.12, .75, 0, .025, .3, 'copper', { rz: -1.2, mat: 'metal' });
      for (let i = 0; i < 4; i++) k.torus(.32, .3 + i * .07, 0, .07, .015, 'copper', { rx: Math.PI / 2, mat: 'metal', ts: 8 }); k.cyl(.32, 0, .18, .09, .26, 'glowT', { seg: 8, mat: 'glow' }); k.cyl(.32, .26, .18, .05, .05, 'woodD', { seg: 6 });
      if (br === 'a') { k.cyl(-.17, .3, -.06, .05, .62, 'iron', { seg: 8 }); for (let i = 0; i < 3; i++) k.ball(-.17 + i * .05, 1 + i * .14, -.06 - i * .03, .1 + i * .04, 'verd', { mat: 'glow', det: 1 }); }
      if (br === 'b') { for (const y of [.26, .46]) k.torus(0, y, 0, .23 - Math.abs(y - .36) * .4, .03, 'paintR', { rx: Math.PI / 2, ts: 12 }); for (let i = 0; i < 5; i++) { const a = i * 1.257 + 2.2; k.cyl(Math.cos(a) * .4, 0, Math.sin(a) * .4, .065, .17, 'paintR', { r2: .04, seg: 8 }); k.cyl(Math.cos(a) * .4, .17, Math.sin(a) * .4, .025, .05, 'white', { seg: 6 }); } }
      // the level-20 fork: Slow Rot a green vat bubbling over, Last Call a rack of red bottles with gold caps (each half
      // again as big, Sharper part 3b)
      if (fk === 'a') { k.cyl(-.3, 0, -.26, .16, .38, 'woodD', { seg: 8 }); k.torus(-.3, .3, -.26, .16, .02, 'iron', { rx: Math.PI / 2, ts: 10 }); k.ball(-.3, .4, -.26, .15, 'verd', { sy: .6, mat: 'glow' }); k.ball(-.22, .48, -.2, .06, 'verd', { mat: 'glow' }); k.ball(-.36, .47, -.3, .045, 'verd', { mat: 'glow' }); }
      if (fk === 'b') { k.box(.04, 0, -.34, .44, .08, .14, 'woodD'); for (let i = 0; i < 4; i++) { k.cyl(-.12 + i * .11, .08, -.34, .045, .22, 'paintR', { seg: 6 }); k.cyl(-.12 + i * .11, .3, -.34, .025, .06, 'gold', { seg: 6, mat: 'metal' }); } } }
    // the Tesla Coil: a copper coil wound round an iron mast on a stone foot, braced by three struts; Storm Coil adds two
    // small coils on arms with their own sparks, Lightning Rod a tall iron spike over the ball (the head, below)
    // (Sharper part 3b: from the far view the thin mast and blue ball read as a lamp post with a Frost Lens's ball, so
    // the coil is a fat copper drum in dark bands and its head a steel ring round a small spark; the path stays on the
    // base past level 20: Storm Coil two small coils standing out wide on their own feet, joined to the mast by iron arms,
    // Lightning Rod gold bands up the mast under a tall black spike on the head; the drum's bands blue for Storm Coil
    // and gold for Lightning Rod)
    else if (type === 'tesla') { k.cyl(0, 0, 0, .3, .1, 'stoneD', { seg: 8 }); k.cyl(0, .1, 0, .16, .5, 'copper', { r2: .14, seg: 10, mat: 'metal' });
      for (let i = 0; i < 4; i++) k.torus(0, .16 + i * .12, 0, .155 - i * .005, br ? .032 : .02, br === 'a' ? 'roofB' : br === 'b' ? 'gold' : 'woodD', { rx: Math.PI / 2, ts: 12, mat: br === 'b' ? 'metal' : 'solid' });
      k.cyl(0, .6, 0, .06, .36, 'iron', { r2: .045, seg: 8, mat: 'metal' });
      for (const a of [.5, 2.6, 4.7]) k.box(Math.cos(a) * .23, 0, Math.sin(a) * .23, .04, .26, .04, 'woodD', { rz: Math.cos(a) * .35, rx: -Math.sin(a) * .35 });
      if (br === 'a') for (const sx of [-1, 1]) { k.box(sx * .3, .6, 0, .4, .035, .035, 'iron', { mat: 'metal' }); k.cyl(sx * .5, 0, 0, .1, .06, 'stoneD', { seg: 6 }); k.cyl(sx * .5, .06, 0, .07, .5, 'copper', { r2: .06, seg: 8, mat: 'metal' }); for (let i = 0; i < 3; i++) k.torus(sx * .5, .14 + i * .14, 0, .074, .022, 'roofB', { rx: Math.PI / 2, ts: 8 }); k.ball(sx * .5, .62, 0, .07, 'glowW', { mat: 'glow' }); }
      if (br === 'b') for (let i = 0; i < 4; i++) k.torus(0, .64 + i * .07, 0, .075, .022, 'gold', { rx: Math.PI / 2, mat: 'metal', ts: 10 });
      // the level-20 fork (2026.12.03): Ground Strike three thick copper rods leaning out from the mast into the ground,
      // each ending in a glowing pool on the sand (read from above as a three-legged star round the foot); Sky Hunter's
      // ring is on the head
      // (clarity fix 8be item 6: the glowing pools at the rods' feet read as the Storm Coil's balls from the home view, so
      // each rod ends in a glowing crack bent like a bolt across the sand, a three-armed star that only this side has)
      if (fk === 'b') for (let i = 0; i < 3; i++) {
        const a = i * 2.094 + 1.2, c = Math.cos(a), sn = Math.sin(a), b2 = a + .35;
        k.cyl(c * .5, 0, sn * .5, .045, .67, 'copper', { seg: 8, mat: 'metal', rz: c * .73, rx: -sn * .73 });
        k.box(c * .44, .005, sn * .44, .34, .02, .075, 'glowI', { ry: -a, mat: 'glow' });
        k.box(c * .6 + Math.cos(b2) * .13, .005, sn * .6 + Math.sin(b2) * .13, .28, .02, .06, 'glowI', { ry: -b2, mat: 'glow' });
      } }
    else { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; k.ball(Math.cos(a) * .3, .07 + (i % 2) * .02, Math.sin(a) * .3, .1, 'sand', { sy: .6, ry: a }); } k.cyl(0, 0, 0, .06, .4, 'iron', { seg: 6 }); for (const a of [0, 2.1, 4.2]) k.box(Math.cos(a) * .12, 0, Math.sin(a) * .12, .03, .3, .03, 'iron', { rz: Math.cos(a) * .4, rx: -Math.sin(a) * .4 }); }
    if (gold) k.cyl(0, .02, 0, type === 'crossbow' ? .4 : .38, .04, 'gold', { seg: 10, mat: 'metal' });
    if (lvl >= 6) for (let i = 0; i < 3; i++) k.box(-.2 + i * .2, 0, .42, .06, .06, .06, 'gold', { mat: 'metal' });
  });
  root.add(base);
  const hy = type === 'mortar' ? .26 : type === 'still' ? .9 : type === 'crossbow' ? (br === 'b' ? .9 : .62) : type === 'cannon' ? .4 : type === 'frost' ? .85 : type === 'tesla' ? .95 : .42;
  head.position.y = hy;
  if (type === 'crossbow') bar.add(part(k => {
    // Repeater two bows one over the other with a box of bolts on top; Longbow one bow half again as wide
    const span = br === 'b' ? .78 : .52;
    k.box(.05, 0, 0, .5, .06, .07, 'woodL'); k.box(.27, -.02, 0, .04, .05, span, 'woodD', { ry: 0 });
    for (const sz of [-1, 1]) k.box(.24, -.01, sz * span / 2, .05, .04, .05, 'woodD');
    k.box(.08, .03, 0, .44, .015, .015, 'ink');
    if (br === 'a') { k.box(.27, .07, 0, .04, .05, .46, 'woodD'); k.box(.02, .08, 0, .18, .14, .14, 'iron'); }
    if (br === 'b') { k.box(-.12, 0, 0, .3, .05, .06, 'woodD'); k.cyl(.05, .07, 0, .025, .22, 'black', { rz: Math.PI / 2, seg: 6 }); }
    // the level-20 fork: Piercing Bolts a long steel bolt laid in the groove with a rack of more beside it; Sharpshooter a
    // brass scope on a long stock (Sharper part 3b: each half again as big, so it reads at phone size)
    if (fk === 'a') { k.box(.2, .06, 0, .62, .035, .035, 'steel', { mat: 'metal' }); k.cone(.53, .06, 0, .045, .12, 'steel', { rz: -Math.PI / 2, seg: 4, mat: 'metal' }); for (let i = 0; i < 4; i++) k.box(-.04, .12 + i * .05, -.12, .44, .03, .03, 'steel', { mat: 'metal' }); }
    if (fk === 'b') { k.cyl(.04, .18, 0, .06, .44, 'gold', { rz: Math.PI / 2, seg: 8, mat: 'metal' }); k.cyl(.27, .18, 0, .075, .04, 'black', { rz: Math.PI / 2, seg: 8 }); k.box(-.06, .12, 0, .04, .07, .04, 'gold', { mat: 'metal' }); k.box(-.28, -.02, 0, .26, .1, .09, 'woodD'); }
  }));
  else if (type === 'cannon') bar.add(part(k => {
    k.box(0, -.12, 0, .3, .1, .26, 'woodD'); for (const sz of [-1, 1]) k.cyl(-.05, -.12, sz * .14, .08, .03, 'woodD', { rx: Math.PI / 2, seg: 8 });
    // the level-20 fork: Rocket Battery a rack of four tubes tipped up, red rockets in them; Big Shell a fat, long barrel
    if (fk === 'a') {
      k.box(-.02, -.05, 0, .26, .05, .3, 'iron', { mat: 'metal' });
      for (let i = 0; i < 4; i++) { const y = -.01 + (i >> 1) * .11, z = i & 1 ? .075 : -.075; k.cyl(-.12, y, z, .05, .4, 'ironL', { rz: -Math.PI / 2 + .45, seg: 8, mat: 'metal' }); k.cone(.17, y + .15, z, .042, .1, 'paintR', { rz: -Math.PI / 2 + .45, seg: 8 }); }
    } else if (fk === 'b') { k.cyl(-.14, .02, 0, .15, .62, 'black', { rz: -Math.PI / 2, r2: .18, seg: 12, mat: 'metal' }); k.ball(-.18, .02, 0, .15, 'black', { mat: 'metal' }); k.cyl(.36, .02, 0, .2, .06, 'iron', { rz: -Math.PI / 2, seg: 12, mat: 'metal' }); }
    else if (br === 'a') { k.cyl(0, -.04, 0, .14, .3, 'black', { rz: -.6, seg: 10, mat: 'metal' }); }
    else { k.cyl(-.08, 0, 0, .1, .5, 'black', { rz: -Math.PI / 2, r2: br === 'b' ? .13 : .07, seg: 10, mat: 'metal' }); k.ball(-.12, 0, 0, .1, 'black', { mat: 'metal' }); }
    if (gold && !fk) k.cyl(.2, 0, 0, .085, .03, 'gold', { rz: -Math.PI / 2, seg: 10, mat: 'metal' });
  }));
  else if (type === 'mortar') bar.add(part(k => { // a short, wide barrel tipped steeply up
    const r = br === 'a' ? .17 : .14;
    // the level-20 fork (2026.12.02-7): Barrage three thin barrels side by side on one iron bed; Shockwave one fat barrel
    // flared at the mouth like a bell, with two iron bands
    // (clarity fix 8bb2 item 1: from the home view the three barrels read as one black block, so they stand apart and each
    // mouth has a red rim, three red dots in a row; Shockwave's bell has a copper rim, a bright ring where a hole read)
    if (fk === 'a') { k.box(-.02, -.06, 0, .3, .06, .68, 'iron', { mat: 'metal' }); for (const z of [-.25, 0, .25]) { k.cyl(0, 0, z, .085, .4, 'black', { r2: .095, rz: -.5, seg: 10, mat: 'metal' }); k.cyl(.17, .3, z, .115, .05, 'paintR', { rz: -.5, seg: 10 }); } }
    else if (fk === 'b') { k.cyl(0, 0, 0, .2, .44, 'black', { r2: .29, rz: -.5, seg: 14, mat: 'metal' }); for (const u of [.08, .22]) k.cyl(u * .48, u * .88, 0, .235 + u * .2, .045, 'iron', { rz: -.5, seg: 14, mat: 'metal' }); k.cyl(.205, .375, 0, .3, .05, 'copper', { rz: -.5, seg: 14, mat: 'metal' }); }
    else { k.cyl(0, 0, 0, r, .42, 'black', { r2: r * 1.1, rz: -.5, seg: 12, mat: 'metal' }); k.cyl(0, 0, 0, r * 1.25, .06, 'iron', { rz: -.5, seg: 12, mat: 'metal' }); }
    for (const sz of [-1, 1]) k.cyl(-.04, -.02, sz * .15, .05, .03, 'iron', { rx: Math.PI / 2, seg: 8 });
    if (gold && !fk) k.cyl(.17, .3, 0, r * 1.18, .04, 'gold', { rz: -.5, seg: 12, mat: 'metal' });
  }));
  else if (type === 'frost') {
    const cr = part(k => { k.cone(0, 0, 0, .14, .28, br === 'b' ? 'paintP' : 'glowI', { seg: 5, mat: 'glow' }); k.cone(0, 0, 0, .14, .16, br === 'b' ? 'paintP' : 'glowI', { seg: 5, mat: 'glow', rx: Math.PI }); if (br === 'a') for (let i = 0; i < 3; i++) k.cone(Math.cos(i * 2.1) * .2, -.05, Math.sin(i * 2.1) * .2, .05, .14, 'glowI', { seg: 4, mat: 'glow' }); }, { cast: false });
    bar.add(cr); root.userData.float = 1;
  }
  else if (type === 'still') bar.add(part(k => k.ball(0, 0, 0, .001, 'copper')));
  else if (type === 'tesla') bar.add(part(k => { // the glowing ball on top, ringed in copper (from level 6 a crown of copper points)
    k.ball(0, .02, 0, .075, 'glowI', { mat: 'glow', det: 1 }); k.torus(0, .02, 0, .17, .065, 'steel', { rx: Math.PI / 2, mat: 'metal', ts: 14 });
    if (br === 'b') { k.cone(0, .06, 0, .06, .62, 'black', { seg: 6, mat: 'metal' }); k.cyl(0, .3, 0, .05, .04, 'gold', { seg: 6, mat: 'metal' }); }
    // Sky Hunter: a wide gold ring on four spokes round the ball and three spikes leaning out at the sky (from above a
    // wheel round the light)
    // (clarity fix 8be item 6: wider and thicker, so the gold wheel reads from the home view)
    // (Marks theme 2, 8bh item 1: the gold wheel read as the yellow selection ring, and its shadow as a wagon wheel on the
    // sand, so the wheel is steel with iron spokes, its spikes red, colors no selection mark uses, and the head casts no
    // shadow: the tower's last pass below now keeps this part's cast: false)
    if (fk === 'a') { k.torus(0, .0, 0, .46, .05, 'steel', { rx: Math.PI / 2, mat: 'metal', ts: 24 }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .4; k.box(Math.cos(a) * .3, 0, Math.sin(a) * .3, .3, .03, .03, 'iron', { ry: -a, mat: 'metal' }); } for (let i = 0; i < 3; i++) { const a = i * 2.094 + .2; k.cone(Math.cos(a) * .42, .02, Math.sin(a) * .42, .045, .36, 'paintR', { seg: 5, rz: -Math.cos(a) * .5, rx: Math.sin(a) * .5 }); } }
    if (lvl >= 6) for (let i = 0; i < 5; i++) { const a = i * 1.2566; k.cone(Math.cos(a) * .15, .0, Math.sin(a) * .15, .025, .1, 'copper', { seg: 4, mat: 'metal' }); }
  }, { cast: false }));
  else {
    const spin = G(); bar.add(spin); root.userData.spin = spin;
    const n = br === 'a' ? 2 : 1;
    for (let j = 0; j < n; j++) spin.add(part(k => { const oz = n > 1 ? (j ? .1 : -.1) : 0; for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; k.cyl(-.1, Math.cos(a) * .05, oz + Math.sin(a) * .05, .018, .48, br === 'b' && i % 2 ? 'gold' : 'steel', { rz: -Math.PI / 2, seg: 5, mat: 'metal' }); } k.cyl(-.12, 0, oz, .07, .14, 'iron', { rz: -Math.PI / 2, seg: 8, mat: 'metal' }); }));
    bar.add(part(k => { k.box(-.2, -.05, 0, .16, .12, .14, 'ironL', { mat: 'metal' }); k.box(-.28, -.02, .1, .06, .06, .1, 'gold', { mat: 'metal' }); }));
  }
  const s = 1 + Math.min(lvl, 8) * .03; root.scale.setScalar(s);
  // a part built with cast: false (the Tesla Coil's head, the Frost Lens's crystal) keeps it (Marks theme 2)
  root.traverse(o => { if (o.isMesh) { o.castShadow = o.castShadow !== false && o.material.type !== 'MeshBasicMaterial'; o.receiveShadow = true; } });
  return root;
}
