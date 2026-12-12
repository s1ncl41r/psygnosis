// All physics lives here: a Rapier world in sim axes (x across, y along the court, z up).
// The rest of the sim names bodies by plain numeric ids and never sees a Rapier object.
// Nothing in src/render/ imports this file. It steps once per sim step at feel.simHz.

import RAPIER from '@dimforge/rapier3d-deterministic-compat';

let ready = null;
// Rapier's engine is WebAssembly; call once before createPhysics.
export function initPhysics() {
  ready ??= RAPIER.init();
  return ready;
}

const MIN = () => RAPIER.CoefficientCombineRule.Min;

export function createPhysics(feel, court) {
  const world = new RAPIER.World({ x: 0, y: 0, z: -feel.gravity });
  world.timestep = 1 / feel.simHz;
  const entries = new Map(); // id -> { body, collider, bouncy }
  let nextId = 1;
  let bounce = feel.bounce;

  // Static court: floor slab under z = 0, and tall walls just outside the edge.
  const courtColliders = [];
  // rotZ: turn about the up axis (radians).
  const fixedBox = (x, y, z, hx, hy, hz, rotZ = 0) => {
    const desc = RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z)
      .setRotation({ x: 0, y: 0, z: Math.sin(rotZ / 2), w: Math.cos(rotZ / 2) });
    const b = world.createRigidBody(desc);
    courtColliders.push(
      world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(feel.friction).setRestitution(bounce), b),
    );
  };
  const t = feel.wallThickness;
  const h = feel.wallHeight / 2;
  const ft = feel.floorThickness / 2;
  if (court.open) {
    // (WO21) Downward: no floor slab, no walls. The floors are tiles, each its own fixed box (src/sim/down.js).
  } else if (court.shape === 'rect') {
    const { halfW, halfD } = court;
    fixedBox(0, 0, -ft, halfW + t * 2, halfD + t * 2, ft);
    fixedBox(-halfW - t / 2, 0, h, t / 2, halfD + t * 2, h);
    fixedBox(halfW + t / 2, 0, h, t / 2, halfD + t * 2, h);
    fixedBox(0, -halfD - t / 2, h, halfW + t * 2, t / 2, h);
    fixedBox(0, halfD + t / 2, h, halfW + t * 2, t / 2, h);
  } else {
    // Circle: one square slab under the whole disc (the walls keep everything on the round part), and a ring
    // of flat pieces whose inner faces touch the rim. Each piece spans its share of the outer circle, a little
    // longer, so neighbours overlap and leave no gap.
    const R = court.radius;
    fixedBox(0, 0, -ft, R + t * 2, R + t * 2, ft);
    const n = court.segments;
    const halfLen = (R + t) * Math.tan(Math.PI / n) * court.wallOverlap;
    for (let k = 0; k < n; k++) {
      const a = (2 * Math.PI * k) / n;
      const c = R + t / 2;
      fixedBox(Math.cos(a) * c, Math.sin(a) * c, h, t / 2, halfLen, h, a);
    }
  }

  // spec: { x, y, z, mass, fixed, lockRotations, damping, angDamping, ccd, actor, rotY, rotZ, upright, spin: [x,y,z] }
  // rotY / rotZ: a turn (radians) about that axis. upright: stand a cylinder's axis on z (Rapier's is y).
  function add(colliderDesc, spec) {
    let bodyDesc = spec.fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic();
    bodyDesc = bodyDesc.setTranslation(spec.x, spec.y, spec.z);
    if (spec.rotY) {
      const s = Math.sin(spec.rotY / 2);
      bodyDesc = bodyDesc.setRotation({ x: 0, y: s, z: 0, w: Math.cos(spec.rotY / 2) });
    } else if (spec.rotZ) {
      const s = Math.sin(spec.rotZ / 2);
      bodyDesc = bodyDesc.setRotation({ x: 0, y: 0, z: s, w: Math.cos(spec.rotZ / 2) });
    } else if (spec.upright) {
      bodyDesc = bodyDesc.setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 });
    }
    if (!spec.fixed) {
      bodyDesc = bodyDesc.setLinearDamping(spec.damping ?? 0).setAngularDamping(spec.angDamping ?? 0);
      if (spec.lockRotations) bodyDesc = bodyDesc.lockRotations();
      if (spec.ccd) bodyDesc = bodyDesc.setCcdEnabled(true);
      if (spec.spin) bodyDesc = bodyDesc.setAngvel({ x: spec.spin[0], y: spec.spin[1], z: spec.spin[2] });
    }
    const body = world.createRigidBody(bodyDesc);
    let desc = colliderDesc;
    if (spec.player) {
      desc = desc.setFriction(0).setRestitution(0).setFrictionCombineRule(MIN()).setRestitutionCombineRule(MIN());
    } else if (spec.actor) {
      desc = desc.setFriction(feel.actorFriction).setRestitution(feel.actorBounce)
        .setFrictionCombineRule(MIN()).setRestitutionCombineRule(MIN());
    } else {
      desc = desc.setFriction(feel.friction).setRestitution(bounce);
    }
    if (!spec.fixed) desc = desc.setMass(spec.mass);
    const collider = world.createCollider(desc, body);
    const id = nextId++;
    entries.set(id, { body, collider, bouncy: !spec.player && !spec.actor });
    return id;
  }

  const get = (id) => entries.get(id);
  const scratch = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: [0, 0, 0, 1] };

  return {
    addBall(spec) {
      return add(RAPIER.ColliderDesc.ball(spec.r), spec);
    },
    addBox(spec) {
      return add(RAPIER.ColliderDesc.cuboid(spec.half[0], spec.half[1], spec.half[2]), spec);
    },
    // A cylinder standing on z: spec.r, spec.halfHeight.
    addCylinder(spec) {
      return add(RAPIER.ColliderDesc.cylinder(spec.halfHeight, spec.r), { ...spec, upright: true });
    },
    remove(id) {
      const e = get(id);
      if (!e) return;
      world.removeRigidBody(e.body);
      entries.delete(id);
    },
    has: (id) => entries.has(id),
    // Fills and returns a shared scratch object: copy what you need before the next read.
    read(id) {
      const b = get(id).body;
      const p = b.translation();
      const v = b.linvel();
      const r = b.rotation();
      scratch.x = p.x; scratch.y = p.y; scratch.z = p.z;
      scratch.vx = v.x; scratch.vy = v.y; scratch.vz = v.z;
      scratch.q[0] = r.x; scratch.q[1] = r.y; scratch.q[2] = r.z; scratch.q[3] = r.w;
      return scratch;
    },
    setVel(id, x, y, z) {
      get(id).body.setLinvel({ x, y, z }, true);
    },
    setPos(id, x, y, z) {
      get(id).body.setTranslation({ x, y, z }, true);
    },
    setSpin(id, x, y, z) {
      get(id).body.setAngvel({ x, y, z }, true);
    },
    // Rotations locked (upright, steered) or free (tumbling). Locking also stands it upright.
    lockRotations(id, locked) {
      const b = get(id).body;
      b.lockRotations(locked, true);
      if (locked) {
        b.setAngvel({ x: 0, y: 0, z: 0 }, true);
        b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
      }
    },
    setDamping(id, linear) {
      get(id).body.setLinearDamping(linear);
    },
    // (WO16) This body's share of gravity (the moon pickup: 1 is normal).
    setGravityScale(id, scale) {
      const b = get(id).body;
      if (b.gravityScale() !== scale) b.setGravityScale(scale, true);
    },
    // A ghost moves through everything (a hugger clinging on).
    setGhost(id, ghost) {
      get(id).collider.setSensor(ghost);
    },
    // True if something is under the body: a contact whose normal points up into it.
    grounded(id) {
      return this.groundNormal(id) !== null;
    },
    // The surface under the body: the most upward-facing of its contact normals that counts as ground (pointing
    // up out of the surface, { x, y, z }), or null if nothing is under it.
    groundNormal(id) {
      const c = get(id).collider;
      let best = null;
      world.contactPairsWith(c, (other) => {
        world.contactPair(c, other, (m, flipped) => {
          if (m.numContacts() === 0) return;
          const n = m.normal();
          const s = flipped ? 1 : -1; // the normal from the ground up into the body
          const up = { x: n.x * s, y: n.y * s, z: n.z * s };
          if (up.z > feel.groundNormal && (best === null || up.z > best.z)) best = up;
        });
      });
      return best;
    },
    step() {
      world.gravity = { x: 0, y: 0, z: -feel.gravity };
      if (feel.bounce !== bounce) {
        bounce = feel.bounce;
        for (const e of entries.values()) if (e.bouncy) e.collider.setRestitution(bounce);
        for (const c of courtColliders) c.setRestitution(bounce);
      }
      world.step();
    },
    // (WO21) Downward's floating origin: move every body (and every tile) up by dz, velocities kept.
    shiftAll(dz) {
      for (const e of entries.values()) {
        const p = e.body.translation();
        e.body.setTranslation({ x: p.x, y: p.y, z: p.z + dz }, true);
      }
    },
    get bodyCount() {
      return entries.size;
    },
    free() {
      world.free();
      entries.clear();
    },
  };
}
