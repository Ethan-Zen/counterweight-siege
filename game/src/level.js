// The three siege problems: what you are shooting at, and the engine you start with. Every call
// here is one the builder makes too, so a preset engine can be taken apart piece by piece.

import { WORLD } from './config.js';

const BRICK = { w: 44, h: 26, pitchX: 44, pitchY: 26 };

/** One sandstone block, laid on the east bank. */
function brick(rig, x, y, opts = {}) {
  const w = opts.w ?? BRICK.w;
  const h = opts.h ?? BRICK.h;
  const b = rig.M.Bodies.rectangle(x, y, w, h, {
    density: 0.0013,
    friction: 0.82,
    frictionStatic: 1,
    frictionAir: 0.006,
    restitution: 0.02,
    angle: opts.angle ?? 0,
    label: 'brick',
  });
  const part = rig.register({
    id: rig.nextId++,
    kind: 'brick',
    key: 'brick',
    spec: { thick: h, give: 12 },
    body: b,
    len: w,
    ang0: b.angle,
    pos0: { x, y },
    alive: true,
    owner: 'target',
  });
  rig.bricks.push(part);
  return part;
}

/** A course of bricks. `count` blocks from (x0,y0) running right. */
function course(rig, x0, y0, count, opts = {}) {
  for (let i = 0; i < count; i++) {
    brick(rig, x0 + i * BRICK.pitchX + BRICK.w / 2, y0, opts);
  }
}

/** The keep: a squat sandstone tower with crenellations. */
function buildKeep(rig) {
  const base = WORLD.eastTop;
  const x0 = 1192;
  const rows = 12;
  for (let r = 0; r < rows; r++) course(rig, x0, base - BRICK.h / 2 - r * BRICK.pitchY, 5);
  const top = base - rows * BRICK.pitchY;
  // three merlons standing on the roof, one every other bay
  for (const i of [0, 2, 4]) course(rig, x0 + i * BRICK.pitchX, top - BRICK.h / 2, 1);
}

/** The gatehouse: two braced piers, a lintel and a timber gate. */
function buildGate(rig) {
  const base = WORLD.eastTop;
  const rows = 9;
  for (const x of [1176, 1344]) {
    for (let r = 0; r < rows; r++) course(rig, x, base - BRICK.h / 2 - r * BRICK.pitchY, 2);
  }
  const top = base - rows * BRICK.pitchY;
  // the lintel: one cut slab bridging the opening, with a course of blocks loading it
  brick(rig, 1262, top - BRICK.h / 2, { w: 204, h: 28 });
  for (let i = 0; i < 4; i++) brick(rig, 1198 + i * BRICK.pitchX, top - BRICK.h / 2 - BRICK.pitchY);
  // the gate itself: four vertical timbers between the piers, standing on the bank
  for (let i = 0; i < 4; i++) {
    const b = rig.M.Bodies.rectangle(1266 + i * 20, base - 74, 16, 148, {
      density: 0.0014, friction: 0.7, frictionAir: 0.006, restitution: 0.02, label: 'gate',
    });
    rig.register({
      id: rig.nextId++, kind: 'brick', key: 'gate', spec: { thick: 16, give: 10 },
      body: b, len: 16, ang0: 0, pos0: { x: b.position.x, y: b.position.y }, alive: true, owner: 'target',
    });
    rig.bricks.push(rig.parts[rig.parts.length - 1]);
  }
}

/**
 * The curtain wall: a long run of masonry standing on the east bank, with a buttress at its
 * foot. The shape is a parameter so the tuning pass can find a wall that one stone can breach;
 * the game always builds the shipped numbers.
 */
function buildWall(rig, o = {}) {
  const base = WORLD.eastTop;
  const x0 = o.x0 ?? 1176;
  const bays = o.bays ?? 3;
  const rows = o.rows ?? 12;
  for (let r = 0; r < rows; r++) course(rig, x0, base - BRICK.h / 2 - r * BRICK.pitchY, bays);
  const top = base - rows * BRICK.pitchY;
  // merlons along the rampart walk, one every other bay
  for (let i = 0; i < bays; i += 2) course(rig, x0 + i * BRICK.pitchX, top - BRICK.h / 2, 1);
  // a buttress on the outer face, the way a real curtain wall is thickened at its base
  for (let r = 0; r < 3; r++) course(rig, x0 + BRICK.pitchX * bays, base - BRICK.h / 2 - r * BRICK.pitchY, 1);
}

export const TARGETS = { keep: buildKeep, gate: buildGate, wall: buildWall };

/**
 * The counterweight engine: a foot frame, an A-frame, a throwing arm with its weight, a release pin
 * and one stone in the sling. `cfg` exists so the tuning pass can move the numbers; the game
 * always builds the shipped values.
 */
export function buildEngine(rig, cfg = {}) {
  const P = { x: cfg.pivotX ?? 500, y: cfg.pivotY ?? 450 };
  const armLen = cfg.armLen ?? 340;
  const back = cfg.back ?? 130; // how far the arm reaches behind the pivot
  const tipR = cfg.tipR ?? 210; // pivot to the sling
  const cwDist = cfg.cwDist ?? 96;
  const cwSize = cfg.cwSize ?? 72;
  const a0 = cfg.angle0 ?? 2.775; // 159 degrees: tip down and behind, weight high in front
  const ux = Math.cos(a0);
  const uy = Math.sin(a0);

  // foot frame, tied to the bank at both ends
  rig.addBeam({ x: P.x - 104, y: 690 }, { x: P.x + 104, y: 690 }, 'wood', {
    anchorA: true, anchorB: true, owner: 'engine', thick: 20,
  });
  // two raking legs that meet under the axle, with a brace across them: the A-frame that carries
  // the axle. Seen from the side a trebuchet is one frame, so the two legs read as a single bent
  // timber and the brace is what tells you it is a frame and not a post.
  rig.addBeam({ x: P.x - 92, y: 690 }, { x: P.x - 8, y: P.y + 26 }, 'wood', {
    anchorA: true, owner: 'engine', thick: 24,
  });
  rig.addBeam({ x: P.x + 92, y: 690 }, { x: P.x + 8, y: P.y + 26 }, 'wood', {
    anchorA: true, owner: 'engine', thick: 24,
  });
  rig.addBeam({ x: P.x - 62, y: 566 }, { x: P.x + 62, y: 566 }, 'wood', {
    owner: 'engine', thick: 15,
  });
  // the axle plate the arm swings on
  rig.addBeam({ x: P.x - 26, y: P.y }, { x: P.x + 26, y: P.y }, 'steel', {
    owner: 'engine', thick: 13,
  });
  // The frame carries the axle and nothing else. A real engine swings its weight between two
  // frames; in section there is only one, so the timber must not be a wall the arm can hit.
  for (const p of rig.parts) {
    if (p.owner === 'engine' && p.kind === 'beam') p.body.collisionFilter = { group: -9, category: 1, mask: 0 };
  }
  // the frame is bolted to the bank and carries the axle; nothing a stone does moves it
  for (const p of rig.parts) {
    if (p.owner === 'engine' && p.kind === 'beam') rig.M.Body.setStatic(p.body, true);
  }

  // the arm: one rigid body, the beam and its counterweight, laid out along +x in arm space
  const mid = (tipR - back) / 2;
  const arm = rig.addRigid(
    [
      { x: mid, y: 0, w: armLen, h: 16, angle: a0, density: 0.0018 },
      { x: -cwDist, y: 0, w: cwSize, h: cwSize, angle: a0, density: cfg.cwDensity ?? 0.08 },
    ],
    { key: 'arm', owner: 'engine', label: 'arm', pivot: P },
  );
  rig.arm = arm;
  rig.armTheta = a0;
  rig.armOmega = 0;

  // What turns the arm: a heavy weight on the short end, and the stone on the long one. The arm
  // is driven by this equation of motion rather than by the solver, so a shot does not depend on
  // how the solver happens to order its constraints that step.
  const cwMass = cwSize * cwSize * (cfg.cwDensity ?? 0.08);
  const stoneMass = Math.PI * 20 * 20 * 0.0042;
  const armMass = armLen * 16 * 0.0018;
  const armMid = mid; // the arm's centre, measured from the axle
  const inertia = cwMass * cwDist * cwDist + stoneMass * tipR * tipR + armMass * ((armLen * armLen) / 12 + armMid * armMid);

  // the stone, and the sling that carries it
  const tip = { x: P.x + ux * tipR, y: P.y + uy * tipR };
  const sling = cfg.sling ?? 26;
  const stoneAt = { x: P.x + ux * (tipR + sling), y: P.y + uy * (tipR + sling) };
  const stone = rig.addBlock(stoneAt.x, stoneAt.y, 'boulder', { owner: 'engine', free: true });
  rig.ammo = stone;
  // The stone never collides with the arm it is slung from: the sling holds it clear, and the two
  // meeting mid-swing would only rob the throw of the speed the arm just gave it.
  for (const b of [stone.body, ...arm.body.parts]) b.collisionFilter = { group: -7, category: 1, mask: 0xffffffff };
  rig.drive = {
    pivot: P,
    cwMass,
    cwDist,
    stoneMass,
    tipR,
    sling: cfg.sling ?? 26,
    inertia,
    efficiency: cfg.efficiency ?? 0.8,
    releaseAt: cfg.releaseAt ?? 4.19,
  };
  rig.M.Body.setStatic(arm.body, true);
  rig.M.Body.setStatic(stone.body, true);

  rig.sling = rig.tie(tip, stoneAt, 'rope', {
    partA: arm,
    localA: rig.localOf(arm, tip.x, tip.y),
    bodyB: stone.body,
    localB: { x: 0, y: 0 },
    length: sling,
    sling: true,
    free: true,
    stiffness: 1,
    giveScale: 40,
  });

  // the release pin: a stake through the arm's nose until the gunner pulls it
  const pin = rig.joint(
    { part: arm, local: rig.localOf(arm, tip.x, tip.y) },
    { part: null, body: rig.anchorAt(tip.x, tip.y), local: { x: 0, y: 0 } },
    { kind: 'pin', give: 999, pin: true, stiffness: 1 },
  );
  pin.drawn = 0;

  // The frame is bolted to the bank: its joints are far tougher than a beam a player nails on,
  // so a shot wrecks the wall and not the engine that threw it.
  for (const j of rig.joints) {
    const a = j.a.part;
    const b = j.b.part;
    if ((a && a.owner === 'engine') || (b && b.owner === 'engine')) j.give *= 60;
  }

  rig.engineAnchor = { x: tip.x, y: tip.y };
  return { arm, stone, pin, pivot: P, a0 };
}
