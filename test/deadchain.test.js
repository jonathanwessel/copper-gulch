/* The newcomer's Locomotive Works box (PLAN.md M6b, found 2026.11.29-3): the Gulch's charter took its Toolsmith away,
   the strip asked the Ridge for its Locomotive Works anyway, and it stood idle on tools for hours. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame } from '../src/core/setup.js';
import { produce } from '../src/core/economy.js';
import { goalNow } from '../src/core/goals.js';
import { GOALS } from '../src/data/goals.js';

const run = (t, s) => { for (let i = 0; i < s * 4; i++) produce(t, .25); };
/* The Ridge with every goal done up to "build the Locomotive Works" and its lot open, and a Gulch just after its
   charter: no Toolsmith, a Sawmill and a Smelter at level 1. */
function ridge() {
  const g = newGame('loco', 'gulch');
  g.addTown('ridge');
  g.active = 'ridge';
  const r = g.towns.ridge, gu = g.towns.gulch, done = g.shared.goals.done;
  for (const x of GOALS) { if (x.id === 'r-loco') break; done[x.id] = true; }
  for (const t of [r, gu]) Object.assign(t.waves, { phase: 'break', timer: 999, hold: false });
  Object.assign(r.buildings, { rquarry: 5, ironmine: 5, colliery: 5, furnace: 5, steelmill: 5, boilershop: 5, rolling: 5 });
  Object.assign(gu.buildings, { camp: 5, mine: 5, pit: 5, kiln: 1, saw: 1, smelter: 1 });
  Object.assign(r.goods, { boilers: 1e6, rails: 1e6, tools: 0 });
  return { g, r, gu };
}

test('a goal to build a workshop whose good no building makes first asks for that building, there and here', () => {
  const { g, r, gu } = ridge();
  const s = goalNow(g);
  assert.equal(s.text, 'Tap Map, Copper Gulch, then upgrade the Sawmill to level 10 to open the Toolsmith. The Locomotive Works needs more tools'); // the first thing to do there (clarity fix 8ak)
  assert.deepEqual(s.there, ['gulch', 'toolsmith']);
  g.active = 'gulch';
  const f = goalNow(g);
  assert.equal(f.text, 'Tap the Sawmill and upgrade it to level 10 to open the Toolsmith', 'the Gulch asks for the step that opens it');
  gu.buildings.saw = 10; gu.buildings.smelter = 5;
  assert.equal(goalNow(g).text, 'Tap the Toolsmith lot, then tap Build. Iron Ridge needs more tools');
  g.active = 'ridge';
  assert.equal(goalNow(g).text, 'Tap Map, Copper Gulch, then build a Toolsmith. The Locomotive Works needs more tools', 'with its lot open, the Ridge asks for the Toolsmith itself');
  g.active = 'gulch';
  gu.buildings.toolsmith = 1;
  g.active = 'ridge';
  assert.equal(goalNow(g).id, 'r-loco', 'with the Toolsmith up, the goal itself');
  void r;
});

test('a built workshop whose good nothing makes gets its own step once the town has no goal left', () => {
  const { g, r } = ridge();
  r.buildings.loco = 1;
  for (const x of GOALS) if (x.town === 'ridge') g.shared.goals.done[x.id] = true;
  run(r, 40);
  const s = goalNow(g);
  assert.equal(s.text, 'Tap Map, Copper Gulch, then upgrade the Sawmill to level 10 to open the Toolsmith. The Locomotive Works needs more tools'); // the first thing to do there (clarity fix 8ak)
  g.active = 'gulch';
  assert.equal(goalNow(g).text, 'Tap the Sawmill and upgrade it to level 10 to open the Toolsmith');
  g.active = 'ridge';
  g.towns.gulch.buildings.toolsmith = 1;
  assert.ok(!/Locomotive/.test(goalNow(g).text), 'gone once its maker stands');
});
