import * as THREE from '../vendor/three.module.js';

export const ONE = () => [1, 1, 1, 1];

export const clamp01 = (value) => Math.min(1, Math.max(0, value));

/** Piecewise-linear curve over normalized particle age 0..1, keys as [t, value | array]. */
export function curve(keys) {
  return (u) => {
    if (u <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (u <= keys[i][0]) {
        const [t0, a] = keys[i - 1];
        const [t1, b] = keys[i];
        const k = (u - t0) / (t1 - t0);
        return Array.isArray(a) ? a.map((x, j) => x + (b[j] - x) * k) : a + (b - a) * k;
      }
    }
    return keys[keys.length - 1][1];
  };
}

export function createPrng(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

/** Expands emitter definitions into a deterministic particle list (birth time + seeded randoms). */
export function spawnList(defs, seed) {
  const rand = createPrng(seed);
  const list = [];

  for (const def of defs) {
    if (def.disabled || def.mesh) continue;
    const births = def.single
      ? [def.start]
      : Array.from(
          { length: Math.max(1, Math.ceil(def.span * def.rate)) },
          (_, i) => def.start + i / def.rate
        );

    for (const born of births) {
      const pick = (v) => (Array.isArray(v) ? v[0] + (v[1] - v[0]) * rand() : v);
      const particle = {
        def,
        born,
        size: pick(def.size),
        roll: def.spin ? rand() * Math.PI * 2 : 0,
        jitter: [rand() * 2 - 1, rand(), rand() * 2 - 1],
      };

      if (def.burst) {
        const a = rand() * Math.PI * 2;
        const b = (rand() - 0.5) * Math.PI;
        particle.dir = [
          Math.cos(a) * Math.cos(b),
          Math.sin(b) * 0.6 + 0.4,
          Math.sin(a) * Math.cos(b),
        ];
      }

      if (def.onCrest) {
        particle.at = [
          (rand() * 2 - 1) * 60 * def.onCrest * 0.8,
          250 + 15 + rand() * 90,
          (rand() * 2 - 1) * 8,
        ];
      }

      list.push(particle);
    }
  }

  return list;
}

/** Creates one sprite or ground plane per spawned particle. */
export function makeNodes({ group, list, textures }) {
  return list.map((particle) => {
    const { def } = particle;
    let map = textures[def.tex];
    if (def.flip) {
      map = map.clone();
      map.repeat.set(1 / def.flip[0], 1 / def.flip[1]);
      map.needsUpdate = true;
    }

    const blending = def.normal ? THREE.NormalBlending : THREE.AdditiveBlending;
    let node;
    if (def.ground) {
      node = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.MeshBasicMaterial({
          map,
          transparent: true,
          depthWrite: false,
          blending,
          fog: false,
          opacity: 0,
        })
      );
      node.rotation.x = -Math.PI / 2;
    } else {
      node = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map,
          transparent: true,
          depthWrite: false,
          depthTest: false,
          blending,
          fog: false,
          opacity: 0,
        })
      );
    }

    node.renderOrder = def.order ?? (def.behind ? 19 : 22);
    node.visible = false;
    node.userData.p = particle;
    group.add(node);
    return node;
  });
}

/** Poses every particle at system age `elapsed` (seconds). Returns true while any particle is visible. */
export function poseParticles(nodes, elapsed, unit, origin, reducedOn) {
  let any = false;

  for (const node of nodes) {
    const particle = node.userData.p;
    const { def } = particle;
    const age = elapsed - particle.born;

    if (age < 0 || age > def.life || reducedOn) {
      node.visible = false;
      continue;
    }

    any = true;
    const u = age / def.life;
    const c = def.color ? def.color(u) : ONE();
    const b = def.birth || [1, 1, 1, 1];
    node.material.color.setRGB(c[0] * b[0], c[1] * b[1], c[2] * b[2]);
    node.material.opacity = clamp01(c[3] * b[3]);

    const s = particle.size * (def.scale ? def.scale(u) : 1);
    let x = 0;
    let y = 0;
    let z = 0;
    const base = particle.at || def.pos || [0, 0, 0];

    if (def.birthVel && def.drag) {
      // Exponential drag: v' = -drag * v => displacement = v0 / drag * (1 - e^(-drag * t)).
      const k = (1 - Math.exp(-def.drag * age)) / def.drag;
      x = def.birthVel[0] * k;
      y = def.birthVel[1] * k;
      z = def.birthVel[2] * k;
    } else if (def.birthVel) {
      const k = (1 - Math.exp(-def.birthDrag * age)) / def.birthDrag;
      const v = def.vel(u);
      x = def.birthVel[0] * particle.jitter[0] * k + v[0] * age * particle.jitter[0];
      y = def.birthVel[1] * particle.jitter[1] * k + v[1] * age;
      z = def.birthVel[2] * particle.jitter[2] * k + v[2] * age * particle.jitter[2];
    } else if (particle.dir) {
      const d = def.burst * age;
      x = particle.dir[0] * d;
      y = particle.dir[1] * d;
      z = particle.dir[2] * d;
    }

    node.visible = true;
    if (def.ground) {
      const sx = Array.isArray(def.size) ? def.size[0] : s;
      const sz = Array.isArray(def.size) ? def.size[1] : s;
      node.scale.set(sx * unit, sz * unit, 1);
      node.position.set(0, 0.004 + (def.order - 29) * 0.002, 0);
    } else {
      node.scale.set(2 * s * unit * (def.scaleX ? def.scaleX(u) : 1), 2 * s * unit, 1);
      node.position.set(
        (base[0] + x) * unit,
        (base[1] + y - origin) * unit,
        (base[2] + z) * unit
      );
      node.material.rotation = particle.roll;
    }

    if (def.flip) {
      const [cols, rows, frames, fps] = def.flip;
      const frame = Math.min(frames - 1, Math.floor(age * fps));
      node.material.map.offset.set(
        (frame % cols) / cols,
        1 - (Math.floor(frame / cols) + 1) / rows
      );
    }
  }

  return any;
}

export function loadTextures(names, resolveUrl) {
  const loader = new THREE.TextureLoader();
  return Promise.all(
    names.map((name) =>
      loader.loadAsync(resolveUrl(name)).then((texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        return [name, texture];
      })
    )
  ).then(Object.fromEntries);
}
