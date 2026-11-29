// The rig: the world, the parts a player bolts together, the joints that hold them, and the
// stress those joints feel. Everything the builder does at run time goes through this class, and
// the level blueprints in level.js are written with the same calls, so a preset engine is just a
// rig someone already built.

import { PARTS, PHYS, WORLD, STEP, GRID } from './config.js';
import { clamp, distance, rng } from './util.js';

/** Rotate a body-space offset by an angle (screen axes: +y is down). */
function rot(x, y, a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: x * c - y * s, y: x * s + y * c };
}

export class Rig {
  constructor(M, level, opts = {}) {
    this.M = M;
    this.level = level;
    this.seed = opts.seed ?? 7;
    this.random = rng(this.seed);
    this.engine = M.Engine.create({ gravity: { x: 0, y: PHYS.gravityY }, enableSleeping: false });
    this.engine.positionIterations = PHYS.iterations;
    this.engine.velocityIterations = PHYS.iterations;
    this.world = this.engine.world;

    this.parts = [];
    this.joints = [];
    this.bricks = [];
    this.statics = [];
    this.debris = [];
    this.dust = [];
    this.marks = [];
    this.sparks = [];
    this.nextId = 1;

    this.time = 0;
    this.fired = false;
    this.launch = { at: 0, vx: 0, vy: 0, x: 0, y: 0 };
    this.releaseAt = PHYS.releaseRad;
    this.launchDeg = PHYS.launchDeg;
    this.released = false;
    this.done = false;
    this.budget = level.budget;
    this.spent = 0;
    this.hits = 0;
    this.impact = 0;
    this.lastImpactAt = -99;

    this.arm = null;
    this.sling = null;
    this.ammo = null;
    this.crushed = 0;

    this.buildSite();
    this.watchImpacts();
  }

  // ---------------------------------------------------------------- terrain

  /** The two banks, the gorge between them, and the loading trestle. */
  buildSite() {
    const { Bodies } = this.M;
    const groundOpts = { isStatic: true, friction: 0.9, restitution: 0.02, label: 'ground' };
    const westW = WORLD.gorge.from;
    this.addStatic(Bodies.rectangle(westW / 2, WORLD.westTop + 120, westW, 240, groundOpts));
    const eastW = WORLD.width - WORLD.gorge.to;
    this.addStatic(Bodies.rectangle(WORLD.gorge.to + eastW / 2, WORLD.eastTop + 130, eastW, 260, groundOpts));
    // A shelf of rock at the bottom of the gorge, so a short shot lands somewhere it can be seen.
    this.addStatic(
      Bodies.rectangle((WORLD.gorge.from + WORLD.gorge.to) / 2, WORLD.gorge.floor + 60, WORLD.gorge.to - WORLD.gorge.from, 120, {
        ...groundOpts,
        friction: 0.8,
      }),
    );

    // Two static posts that a release pin and the axle can bite into.
    this.axle = this.addStatic(
      Bodies.circle(500, 450, 10, { isStatic: true, label: 'axle', collisionFilter: { group: 0, category: 1, mask: 0 } }),
    );
    this.trestle = this.addStatic(
      Bodies.rectangle(290, 622, 130, 16, { isStatic: true, friction: 0.6, label: 'trestle' }),
    );
    this.addStatic(Bodies.rectangle(240, 658, 14, 56, { isStatic: true, label: 'trestle leg' }));
    this.addStatic(Bodies.rectangle(340, 658, 14, 56, { isStatic: true, label: 'trestle leg' }));
  }

  /**
   * Masonry gives way where it is struck: a block that takes a hard enough hit cracks, and a
   * block that cracks through breaks into rubble. That is what opens a gap in a wall the stone
   * cannot simply push over.
   */
  watchImpacts() {
    this.M.Events.on(this.engine, 'collisionStart', (ev) => {
      for (const pair of ev.pairs) {
        const { bodyA, bodyB } = pair;
        const rel = Math.hypot(bodyA.velocity.x - bodyB.velocity.x, bodyA.velocity.y - bodyB.velocity.y);
        if (rel < 2.2) continue;
        const heavy = Math.max(bodyA.mass, bodyB.mass);
        for (const [brickSide, other] of [[bodyA, bodyB], [bodyB, bodyA]]) {
          const part = this.parts.find((p) => p.body === brickSide);
          if (!part || part.owner !== 'target' || !part.alive) continue;
          const blow = (rel * Math.min(heavy, 12)) / (part.key === 'gate' ? 14 : 22);
          part.crack = (part.crack ?? 0) + blow;
          if (part.crack >= 1) this.crumble(part);
          else this.puff(brickSide.position.x, brickSide.position.y, 2, 9);
        }
      }
    });
  }

  /** Break a block into rubble: it leaves the wall and four chunks take its place. */
  crumble(part) {
    if (!part.alive) return;
    const { x, y } = part.body.position;
    const angle = part.body.angle;
    part.alive = false;
    this.crushed += 1;
    this.M.Composite.remove(this.world, part.body);
    for (let i = 0; i < 4; i++) {
      const chunk = this.M.Bodies.rectangle(
        x + (this.random() - 0.5) * 26,
        y + (this.random() - 0.5) * 18,
        8 + this.random() * 12,
        6 + this.random() * 8,
        {
          angle: angle + this.random(),
          density: 0.0012,
          friction: 0.9,
          frictionAir: 0.01,
          restitution: 0.05,
          label: 'rubble',
        },
      );
      this.M.Composite.add(this.world, chunk);
      this.debris.push(chunk);
    }
    this.puff(x, y, 8, 22);
    this.burst(x, y, '#c08a56', 6);
    this.watchCrumbles?.(this.crushed);
  }

  addStatic(body) {
    this.M.Composite.add(this.world, body);
    this.statics.push(body);
    return body;
  }

  // ---------------------------------------------------------------- anchors

  /** Every joint bites into a body; a fixed point of the site is a body of its own, 2 px wide. */
  anchorAt(x, y) {
    const key = `${x},${y}`;
    if (!this.anchors) this.anchors = new Map();
    let body = this.anchors.get(key);
    if (!body) {
      body = this.addStatic(
        this.M.Bodies.rectangle(x, y, 3, 3, {
          isStatic: true,
          label: 'anchor',
          collisionFilter: { group: 0, category: 1, mask: 0 },
        }),
      );
      this.anchors.set(key, body);
    }
    return body;
  }

  // ---------------------------------------------------------------- parts

  /**
   * A beam cut to the span between two grid points. `key` picks wood, steel or rope; a rope is a
   * constraint and no body, so it is handled in `tie`.
   */
  addBeam(a, b, key = 'wood', opts = {}) {
    const spec = PARTS[key];
    if (!spec || spec.shape === 'rope') return this.tie(a, b, key, opts);
    const len = distance(a.x, a.y, b.x, b.y);
    if (len < 12) return null;
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    const cx = (a.x + b.x) / 2;
    const cy = (a.y + b.y) / 2;
    const body = this.M.Bodies.rectangle(cx, cy, len, opts.thick ?? spec.thick, {
      angle,
      density: spec.density,
      friction: spec.friction,
      frictionAir: 0.004,
      restitution: 0.04,
      label: `beam:${key}`,
    });
    const part = {
      id: this.nextId++,
      kind: 'beam',
      key,
      spec,
      body,
      len,
      ang0: angle,
      pos0: { x: cx, y: cy },
      alive: true,
      owner: opts.owner ?? 'player',
    };
    this.register(part);
    // The two ends are the joints: each one is pinned to whatever else sits on that point.
    this.pinEnd(part, a, true, { ...opts, toSite: opts.anchorA });
    this.pinEnd(part, b, false, { ...opts, toSite: opts.anchorB });
    if (!opts.free) this.spend(spec.cost);
    return part;
  }

  /** Pin one end of a part to every avatar already on that point. */
  pinEnd(part, p, isA, opts) {
    const angle = part.body.angle;
    const offset = isA ? -part.len / 2 : part.len / 2;
    // local space: beams are built along +x from their centre
    const local = { x: offset, y: 0 };
    const world = {
      x: part.body.position.x + rot(local.x, local.y, angle).x,
      y: part.body.position.y + rot(local.x, local.y, angle).y,
    };
    part[isA ? 'endA' : 'endB'] = { x: p.x, y: p.y };
    this.joinPoint(part, local, world, opts);
  }

  /** Local offset of a world point on a part, used to attach pins to compound bodies. */
  localOf(part, x, y) {
    return rot(x - part.body.position.x, y - part.body.position.y, -part.body.angle);
  }

  /** Pin a part's local point to a body that is not a part (the axle, a site post). */
  pinTo(part, local, body, opts = {}) {
    return this.joint({ part, local }, { part: null, body, local: { x: 0, y: 0 } }, {
      kind: 'pin',
      give: opts.give ?? 26,
      pin: opts.pin ?? false,
      stiffness: opts.stiffness ?? 1,
    });
  }

  /** Every avatar at a world point shares a pin with the newcomer. */
  joinPoint(part, local, world, opts = {}) {
    if (!this.points) this.points = new Map();
    const key = `${Math.round(world.x / 3)},${Math.round(world.y / 3)}`;
    const here = this.points.get(key) ?? [];
    const give = (part.spec?.give ?? 8) * (opts.giveScale ?? 1);
    for (const other of here) {
      if (other.part === part) continue;
      this.joint(other, { part, local }, {
        kind: 'pin',
        give: Math.min(give, other.give),
        pin: opts.pin ?? false,
      });
    }
    if (opts.toSite) {
      const body = this.anchorAt(world.x, world.y);
      this.joint({ part: null, body, local: { x: 0, y: 0 } }, { part, local }, {
        kind: 'pin',
        give: give * 1.6,
        pin: opts.pin ?? false,
      });
    }
    const rec = { part, local, give, body: part.body };
    here.push(rec);
    this.points.set(key, here);
  }

  /** A free-standing block: a counterweight, a boulder, a wheel. */
  addBlock(x, y, key, opts = {}) {
    const spec = PARTS[key];
    if (!spec) return null;
    const { Bodies } = this.M;
    const common = {
      density: spec.density,
      friction: spec.friction,
      frictionAir: 0.004,
      restitution: key === 'boulder' ? 0.12 : 0.04,
      label: `${key}`,
    };
    let body;
    if (spec.shape === 'round') body = Bodies.circle(x, y, spec.len / 2, common);
    else if (spec.shape === 'wheel') body = Bodies.circle(x, y, spec.len / 2, { ...common, friction: 0.95 });
    else body = Bodies.rectangle(x, y, spec.len, spec.thick, common);
    const part = {
      id: this.nextId++,
      kind: 'block',
      key,
      spec,
      body,
      len: spec.len,
      ang0: body.angle,
      pos0: { x, y },
      alive: true,
      owner: opts.owner ?? 'player',
    };
    this.register(part);
    if (opts.pinTo) this.joint({ part: null, body: opts.pinTo, local: { x: 0, y: 0 } }, { part, local: { x: 0, y: 0 } }, { kind: 'pin', give: 10 });
    if (!opts.free) this.spend(spec.cost);
    return part;
  }

  /**
   * A compound body: several rectangles rigidly joined, used for the throwing arm and its
   * counterweight. `rects` are in world space; Matter re-centres them into one body.
   */
  addRigid(rects, opts = {}) {
    const { Body, Bodies, Vector } = this.M;
    // Pieces are given in arm space around a pivot at the origin, already turned by the arm's
    // opening angle; Matter re-centres a compound on its own centre of mass, so the body is
    // built flat and then posed, which keeps every pin point true.
    const a0 = rects[0].angle ?? 0;
    const pieces = rects.map((r) =>
      Bodies.rectangle(r.x, r.y, r.w, r.h, {
        angle: 0,
        density: r.density ?? 0.0016,
        friction: 0.6,
        frictionAir: 0.003,
        restitution: 0.02,
      }),
    );
    const body = Body.create({
      parts: pieces,
      friction: 0.6,
      frictionAir: 0.003,
      restitution: 0.02,
      label: opts.label ?? 'rigid',
    });
    const local = { x: body.position.x, y: body.position.y };
    Body.setAngle(body, a0);
    Body.setPosition(body, {
      x: (opts.pivot?.x ?? 0) + local.x * Math.cos(a0) - local.y * Math.sin(a0),
      y: (opts.pivot?.y ?? 0) + local.x * Math.sin(a0) + local.y * Math.cos(a0),
    });
    const part = {
      id: this.nextId++,
      kind: 'rigid',
      key: opts.key ?? 'arm',
      spec: { give: 26, cost: 0, thick: 16 },
      body,
      len: Math.max(...rects.map((r) => r.w)),
      ang0: body.angle,
      pos0: { x: body.position.x, y: body.position.y },
      pieces: rects,
      alive: true,
      owner: opts.owner ?? 'player',
    };
    this.register(part);
    return part;
  }

  register(part) {
    this.M.Composite.add(this.world, part.body);
    this.parts.push(part);
    return part;
  }

  /** A rope or a sling: a constraint with a length, drawn as a sagging line. */
  tie(a, b, key = 'rope', opts = {}) {
    const spec = PARTS[key] ?? PARTS.rope;
    const len = opts.length ?? distance(a.x, a.y, b.x, b.y);
    const bodyA = opts.bodyA ?? opts.partA?.body ?? null;
    const bodyB = opts.bodyB ?? opts.partB?.body ?? null;
    const pa = opts.localA ?? { x: 0, y: 0 };
    const pb = opts.localB ?? { x: 0, y: 0 };
    const joint = {
      a: { part: opts.partA ?? null, body: bodyA ?? this.anchorAt(a.x, a.y), local: pa },
      b: { part: opts.partB ?? null, body: bodyB ?? this.anchorAt(b.x, b.y), local: pb },
      kind: 'rope',
      length: len,
      give: spec.give * (opts.giveScale ?? 1),
      stiffness: opts.stiffness ?? PHYS.ropeStiffness,
      load: 0,
      alive: true,
      sling: opts.sling ?? false,
      pin: opts.pin ?? false,
      drew: 0,
    };
    joint.constraint = this.M.Constraint.create({
      bodyA: joint.a.body,
      pointA: { x: 0, y: 0 },
      bodyB: joint.b.body,
      pointB: { x: 0, y: 0 },
      length: len,
      stiffness: joint.stiffness,
      damping: 0.02,
      render: { visible: false },
    });
    this.M.Composite.add(this.world, joint.constraint);
    this.joints.push(joint);
    this.sync(joint);
    if (!opts.free && key !== 'sling') this.spend(spec.cost);
    return joint;
  }

  /** A pin between two avatars: zero length, and it tears when it is pulled past its give. */
  joint(a, b, opts = {}) {
    const joint = {
      a,
      b,
      kind: opts.kind ?? 'pin',
      length: opts.length ?? 0,
      give: opts.give ?? 8,
      stiffness: opts.stiffness ?? PHYS.jointStiffness,
      load: 0,
      alive: true,
      pin: opts.pin ?? false,
      sling: opts.sling ?? false,
    };
    joint.constraint = this.M.Constraint.create({
      bodyA: a.body,
      pointA: { x: 0, y: 0 },
      bodyB: b.body,
      pointB: { x: 0, y: 0 },
      length: joint.length,
      stiffness: joint.stiffness,
      damping: 0.04,
      render: { visible: false },
    });
    this.M.Composite.add(this.world, joint.constraint);
    this.joints.push(joint);
    this.sync(joint);
    return joint;
  }

  /** Write a joint's current end offsets into its constraint. */
  sync(joint) {
    const e = this.ends(joint);
    joint.constraint.pointA = e.pointA;
    joint.constraint.pointB = e.pointB;
  }

  spend(cost) {
    this.spent += cost;
  }

  get remaining() {
    return this.budget - this.spent;
  }

  /** World position of a joint's two ends, following their bodies' current rotation. */
  ends(joint) {
    const bodyA = joint.a.body ?? joint.a.part?.body;
    const bodyB = joint.b.body ?? joint.b.part?.body;
    const pa = rot(joint.a.local.x, joint.a.local.y, bodyA.angle);
    const pb = rot(joint.b.local.x, joint.b.local.y, bodyB.angle);
    return {
      ax: bodyA.position.x + pa.x,
      ay: bodyA.position.y + pa.y,
      bx: bodyB.position.x + pb.x,
      by: bodyB.position.y + pb.y,
      pointA: pa,
      pointB: pb,
    };
  }

  // ---------------------------------------------------------------- demolition

  /** Pull a part out of the world, with its joints, and leave splinters or rubble behind. */
  remove(part, opts = {}) {
    if (!part || !part.alive) return;
    part.alive = false;
    for (const j of this.joints) {
      if (!j.alive) continue;
      if (j.a.part === part || j.b.part === part) this.tear(j, { silent: true });
    }
    this.M.Composite.remove(this.world, part.body);
    if (!opts.silent) {
      const p = part.body.position;
      this.puff(p.x, p.y, part.key === 'boulder' ? 6 : 10, part.key === 'wheel' ? 30 : 20);
    }
  }

  /** Break a joint. A wooden one splinters; steel bends and hangs. */
  tear(joint, opts = {}) {
    if (!joint.alive) return;
    joint.alive = false;
    this.M.Composite.remove(this.world, joint.constraint);
    if (opts.silent) return;
    const e = this.ends(joint);
    if (this.logTears) console.log('TEAR', joint.kind, joint.a.part?.key ?? 'site', joint.b.part?.key ?? 'site', 'load', joint.load.toFixed(1), 't', this.time.toFixed(2));
    this.puff((e.ax + e.bx) / 2, (e.ay + e.by) / 2, 4, 14);
    this.burst((e.ax + e.bx) / 2, (e.ay + e.by) / 2, joint.kind === 'rope' ? '#cbb083' : '#b57d42', 5);
    this.lastSnap = { x: (e.ax + e.bx) / 2, y: (e.ay + e.by) / 2, at: this.time };
  }

  /** Light the engine: drop the pins that hold it cocked. */
  fire() {
    if (this.fired) return false;
    this.fired = true;
    this.time = 0;
    for (const j of this.joints) if (j.alive && j.pin) this.M.Composite.remove(this.world, (j.alive = false, j.constraint));
    return true;
  }

  /** Cut the sling at the release angle: the stone keeps the speed the arm gave it. */
  release() {
    if (this.released || !this.sling) return;
    this.released = true;
    this.tear(this.sling, { silent: true });
    const { Body } = this.M;
    Body.setStatic(this.ammo.body, false);
    const r = this.drive.tipR + this.drive.sling;
    const v = this.armOmega * r * this.drive.efficiency;
    Body.setVelocity(this.ammo.body, {
      x: -Math.sin(this.armTheta) * v,
      y: Math.cos(this.armTheta) * v,
    });
    this.marks.push({ x: this.ammo.body.position.x, y: this.ammo.body.position.y, at: this.time, v });
  }

  /**
   * One step of the arm: torque about the axle from the counterweight and from the stone in the
   * sling, integrated into the arm's angle. The arm is a kinematic body, so the solver cannot
   * take the throw away from it; everything past the release is ordinary rigid-body physics.
   */
  driveArm() {
    const d = this.drive;
    if (!d) return;
    const { Body } = this.M;
    const g = 0.278;
    // about the axle, positive turns the arm the way it is thrown: the weight hangs on the short
    // end (minus x), the stone rides the long one (plus x)
    const cwTorque = -g * d.cwMass * d.cwDist * Math.cos(this.armTheta);
    const stoneTorque = g * d.stoneMass * d.tipR * Math.cos(this.armTheta);
    this.armOmega += ((cwTorque + stoneTorque) / d.inertia) * 1;
    this.armOmega = Math.max(-0.09, Math.min(0.09, this.armOmega));
    this.armTheta += this.armOmega;
    Body.rotate(this.arm.body, this.armOmega, d.pivot);

    if (!this.released) {
      // the stone rides the sling: it is carried, not simulated, until the sling opens
      const r = d.tipR + d.sling;
      const px = d.pivot.x + Math.cos(this.armTheta) * r;
      const py = d.pivot.y + Math.sin(this.armTheta) * r;
      Body.setPosition(this.ammo.body, { x: px, y: py });
      const norm = ((this.armTheta % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      if (norm > d.releaseAt) this.release();
    }
  }

  // ---------------------------------------------------------------- effects

  puff(x, y, count, size) {
    for (let i = 0; i < count; i++) {
      const a = this.random() * Math.PI * 2;
      const s = this.random();
      this.dust.push({
        x: x + Math.cos(a) * 6,
        y: y + Math.sin(a) * 6,
        vx: Math.cos(a) * (0.4 + s * 1.6),
        vy: Math.sin(a) * (0.4 + s * 1.2) - 0.4,
        r: 5 + this.random() * size,
        life: 1,
        decay: 0.008 + this.random() * 0.01,
        tone: 0.55 + this.random() * 0.45,
      });
    }
  }

  burst(x, y, colour, count) {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (this.random() - 0.5) * 2.4;
      const s = 1 + this.random() * 3.4;
      this.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, colour, size: 1 + this.random() * 2 });
    }
  }

  // ---------------------------------------------------------------- simulation

  step() {
    const { Engine } = this.M;
    // Re-anchor every constraint: Matter keeps constraint points in world axes, so a rotating
    // body needs its point rewritten each step for the pin to stay on the beam's end.
    for (const j of this.joints) {
      if (!j.alive) continue;
      const e = this.ends(j);
      j.constraint.pointA = e.pointA;
      j.constraint.pointB = e.pointB;
      const err = distance(e.ax, e.ay, e.bx, e.by) - j.length;
      const strain = Math.abs(err);
      // A joint's load is its stretch, smoothed: single-frame spikes are noise, a lasting pull is
      // a joint that is about to go.
      j.load = j.load * 0.82 + strain * 0.18;
      if (j.load > j.give) this.tear(j);
    }

    Engine.update(this.engine, STEP * 1000);
    this.time += STEP;

    // The arm, and the stone it carries, are driven by the equation of motion of a beam with a
    // counterweight: the weight falling turns the arm, the stone in the sling resists it, and
    // the sling lets go at the gunner's angle with the speed the arm has given the stone.
    if (this.fired) this.driveArm();

    this.trackImpact();
    this.traceStone();
    this.ageEffects();
    if (!this.done && this.fired && this.time > 1 && this.quiet()) this.done = true;
  }

  /** Keep the stone's path, so the last shot can be read as a dotted arc. */
  traceStone() {
    if (!this.released || !this.ammo) return;
    this.trail ??= [];
    if (this.trail.length > 240) return;
    this.trail.push({ x: this.ammo.body.position.x, y: this.ammo.body.position.y });
  }

  /** Watch the stone for the moment it arrives: that is the hit the scoreboard counts. */
  trackImpact() {
    if (!this.ammo || !this.ammo.body) return;
    if (!this.impacted) this.impacted = false;
    const p = this.ammo.body.position;
    if (p.x > this.maxX || !this.maxX) this.maxX = p.x;
    if (!this.impacted && p.x > WORLD.gorge.to - 40) {
      this.impacted = true;
      this.hits += 1;
      this.impact = p.x;
      this.lastImpactAt = this.time;
      this.puff(p.x, p.y, 14, 26);
      this.burst(p.x, p.y, '#d9c3a2', 10);
    }
  }

  quiet() {
    const speed = this.parts.reduce((m, p) => (p.alive ? Math.max(m, Math.hypot(p.body.velocity.x, p.body.velocity.y)) : m), 0);
    this.quietFor = speed < 0.35 ? (this.quietFor ?? 0) + 1 : 0;
    return this.time > 3 && (this.quietFor ?? 0) > 24;
  }

  ageEffects() {
    for (const d of this.dust) {
      d.x += d.vx;
      d.y += d.vy;
      d.vy += 0.02;
      d.vx *= 0.985;
      d.vy *= 0.985;
      d.r += 0.35;
      d.life -= d.decay * 1.4;
    }
    this.dust = this.dust.filter((d) => d.life > 0);
    for (const s of this.sparks) {
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.18;
      s.life -= 0.035;
    }
    this.sparks = this.sparks.filter((s) => s.life > 0);
  }

  // ---------------------------------------------------------------- scoreboard

  /** What the wall lost, and what the engine kept. */
  stats() {
    let toppled = 0;
    let bricks = 0;
    let worst = 0;
    for (const b of this.bricks) {
      bricks++;
      if (!b.alive) { toppled++; continue; }
      const dx = b.body.position.x - b.pos0.x;
      const dy = b.body.position.y - b.pos0.y;
      const da = Math.abs(b.body.angle - b.ang0);
      if (Math.hypot(dx, dy) > 22 || da > 0.32) toppled++;
    }
    let intact = 0;
    let total = 0;
    for (const p of this.parts) {
      if (p.owner !== 'engine' || p.kind === 'rigid') continue;
      total++;
      if (p.alive) intact++;
      const s = Math.hypot(p.body.position.x - p.pos0.x, p.body.position.y - p.pos0.y);
      worst = Math.max(worst, s);
    }
    return {
      toppled,
      bricks,
      pct: bricks ? toppled / bricks : 0,
      integrity: total ? intact / total : 1,
      strain: worst,
      range: this.impact ? (this.impact - WORLD.rangeOrigin) / WORLD.pxPerMetre : 0,
      hits: this.hits,
    };
  }

  // ---------------------------------------------------------------- queries

  partAt(x, y, pad = 6) {
    let best = null;
    let bestD = Infinity;
    for (const p of this.parts) {
      if (!p.alive || p.owner === 'target') continue;
      if (p.kind === 'rigid') continue;
      const local = rot(x - p.body.position.x, y - p.body.position.y, -p.body.angle);
      const halfL = p.len / 2 + pad;
      const halfT = (p.spec.thick ?? 14) / 2 + pad;
      if (Math.abs(local.x) <= halfL && Math.abs(local.y) <= halfT) {
        const d = Math.abs(local.x) + Math.abs(local.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
    }
    return best;
  }

  /** The nearest joint end to a point, for the builder's snapping reticle. */
  nearestPoint(x, y, radius = 26) {
    let best = null;
    let bestD = radius;
    for (const p of this.parts) {
      if (!p.alive || p.owner === 'target') continue;
      if (p.kind !== 'beam') continue;
      for (const k of ['endA', 'endB']) {
        const e = p[k];
        if (!e) continue;
        const d = distance(x, y, e.x, e.y);
        if (d < bestD) {
          bestD = d;
          best = e;
        }
      }
    }
    for (const s of this.anchors?.values() ?? []) {
      const d = distance(x, y, s.position.x, s.position.y);
      if (d < bestD) {
        bestD = d;
        best = { x: s.position.x, y: s.position.y };
      }
    }
    return best;
  }
}

/** Snap a point to the build grid. */
export const gridSnap = (v) => Math.round(v / GRID) * GRID;

export { rot };
