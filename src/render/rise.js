/* Builds rise (M7, Juice and extras part 1), drawn: the timing is in rise-plan.js (node tests read it). A first build
   climbs inside a scaffold (four poles, two plank decks and braces) that comes down with a ring of dust, a new tier pops,
   a plain level puffs a little dust at its foot, and a foreman's buy shows nothing, so a busy town stays calm.
   Pooled: at most RISE.max scaffolds stand at once, sharing one model; a build past the pool climbs with none. Every
   effect ends by itself at the building's own size (state() is read by smoke). The board calls mark() from the build
   event, start() when it places the plot's model, stop() when it takes a model away, and update() every frame. */
import { part } from './kit.js';
import { RISE, riseMark, riseKind, riseAt } from './rise-plan.js';

// the scaffold's reach from the plot's middle (a model keeps within .96 of it, board.js FIT) and its height before scaling
const R = .9, H = 1.2;
let MODEL = null;
/* One scaffold model, built once and shared by every pool. */
function scaffoldModel() {
  if (MODEL) return MODEL;
  MODEL = part(k => {
    for (const x of [-R, R]) for (const z of [-R, R]) k.cyl(x, 0, z, .035, H, 'woodD', { seg: 5 });
    for (const y of [H * .45, H * .9]) {
      // a plank deck on two sides and a rail on the other two
      for (const z of [-R, R]) k.box(0, y, z, R * 2 + .1, .04, .16, 'plank', { ao: false });
      for (const x of [-R, R]) k.box(x, y + .02, 0, .04, .04, R * 2, 'woodL', { ao: false });
    }
    // a cross brace on each side
    const a = Math.atan2(H * .45, R * 2);
    for (const s of [-1, 1]) {
      k.box(0, H * .2, s * R, R * 2.2, .035, .035, 'woodD', { rz: a * s });
      k.box(s * R, H * .2, 0, .035, .035, R * 2.2, 'woodD', { rx: a * s });
    }
  }, { cast: false });
  MODEL.name = 'scaffold';
  return MODEL;
}

export class Rise {
  constructor(group) {
    this.group = group;
    this.marks = new Map();  // plot id -> riseMark, set by the build event before the model is placed
    this.active = new Map(); // plot id -> { kind, t, obj, base, scaf, x, z }
    this.pool = [];
    for (let i = 0; i < RISE.max; i++) { const s = scaffoldModel().clone(); s.visible = false; group.add(s); this.pool.push(s); }
  }
  /* A build happened on this plot (by: who bought it, 'foreman' stays quiet). */
  mark(id, level, by) { this.marks.set(id, riseMark(level, by)); }
  /* The board placed this plot's model: fresh is a new model (a first build or a new tier), b its { obj, top }. dust(x,
     z, n, r) puts a ring of n puffs of radius r on the ground. Returns the kind started, or null. */
  start(id, b, fresh, dust) {
    const kind = riseKind(this.marks.get(id), fresh); this.marks.delete(id);
    if (!kind) return null;
    const x = b.obj.position.x, z = b.obj.position.z;
    if (kind === 'dust') { dust(x, z, 6, .55); return kind; }
    this.stop(id);
    const base = b.obj.scale.clone();
    let scaf = null;
    if (kind === 'new') {
      scaf = this.pool.find(s => !s.visible) || null;
      if (scaf) { scaf.visible = true; scaf.position.set(x, 0, z); scaf.scale.set(1, Math.max(.6, (b.top || H) / H), 1); }
    } else dust(x, z, 8, .7);
    this.active.set(id, { kind, t: 0, obj: b.obj, base, scaf, x, z });
    this.apply(this.active.get(id));
    return kind;
  }
  apply(a) {
    const s = riseAt(a.kind, a.t);
    a.obj.scale.set(a.base.x * s.xz, a.base.y * s.y, a.base.z * s.xz);
    return s;
  }
  /* A plot's model went away (rebuilt, or the board is cleared): stop its effect and hand its scaffold back. */
  stop(id) { const a = this.active.get(id); if (!a) return; if (a.scaf) a.scaf.visible = false; a.obj.scale.copy(a.base); this.active.delete(id); }
  get rising() { return this.active.size > 0; }
  /* Step every effect; returns the plot ids that ended this frame (the board merges their still parts again). */
  update(dt, dust) {
    const done = [];
    for (const [id, a] of this.active) {
      a.t += dt;
      const s = this.apply(a);
      if (a.scaf && a.scaf.visible && !s.scaf) { a.scaf.visible = false; a.scaf = null; dust(a.x, a.z, 14, .95); }
      if (s.done) { this.active.delete(id); done.push(id); }
    }
    return done;
  }
  /* What is on screen now, for smoke: effects running, scaffolds standing, build events not yet placed. */
  state() { return { active: this.active.size, scaffolds: this.pool.filter(s => s.visible).length, marks: this.marks.size, kinds: [...this.active.values()].map(a => a.kind) }; }
  /* Take the scaffolds out before the board's own geometry is freed: their model is shared by every board. */
  dispose() { for (const s of this.pool) this.group.remove(s); this.pool = []; this.active.clear(); this.marks.clear(); }
}
