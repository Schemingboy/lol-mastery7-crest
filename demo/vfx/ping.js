import * as THREE from '../vendor/three.module.js';
import { assets } from '../assets.js';
import {
  curve,
  loadTextures,
  makeNodes,
  poseParticles,
  spawnList,
} from './particle-engine.js';

const MIA_ALPHA = curve([[0, 1], [0.87, 1], [0.94, 0.64], [1, 0.22]]);
const RIPPLE_ALPHA = curve([[0, 0], [0.1, 1], [0.75382, 1], [1, 0]]);

/** Enemy-missing "?" ping particle system (`SR_Pings_Missing`, normal-vision emitter set). */
const PING = [
  { name: 'MIA', tex: 'enemymissing_128x128.png', start: 0, life: 2.25, single: true, pos: [0, 20, 0], size: 32, birthVel: [0, 170, 0], drag: 8, color: (u) => [1, 1, 1, MIA_ALPHA(u)], normal: true, order: 34 },
  {
    name: 'Shadow2',
    tex: 'ping_shadow_glow.png',
    start: 0,
    life: 2.25,
    single: true,
    ground: true,
    size: [40, 60],
    normal: true,
    order: 30,
    color: curve([
      [0, [0.180392, 0.180392, 0.027451, 0]],
      [0.1, [0.180392, 0.180392, 0.027451, 0.470588]],
      [0.9, [0.180392, 0.180392, 0.027451, 0.470588]],
      [1, [0.126276, 0.126276, 0.0192159, 0]],
    ]),
  },
  {
    name: 'silver-ring',
    tex: 'ripple_shadow.png',
    start: 0,
    span: 2,
    life: 0.8,
    rate: 1.3,
    ground: true,
    size: 50,
    normal: true,
    order: 31,
    birth: [0.940002, 0.719997, 0.0800031, 0.500008],
    color: (u) => [1, 1, 1, RIPPLE_ALPHA(u)],
    scale: curve([[0, 0.1], [0.2, 0.7], [1, 1]]),
  },
  {
    name: 'Flash',
    tex: 'flare-omnimax.png',
    start: 0,
    life: 0.3,
    single: true,
    pos: [0, 35, 0],
    size: 40,
    order: 33,
    spin: true,
    birth: [1, 1, 1, 0.229999],
    color: () => [1, 0.917647, 0.00784314, 0.541176],
    scale: curve([[0, 0], [0.1, 1], [1, 0.2]]),
  },
  {
    name: 'Flash1',
    tex: 'flare-omnimax.png',
    start: 0,
    life: 0.2,
    single: true,
    pos: [0, 35, 0],
    size: 200,
    order: 33,
    birth: [1, 1, 1, 0.190005],
    color: curve([
      [0, [1, 0.988235, 0.647059, 1]],
      [0.6, [1, 0.988235, 0.647059, 1]],
      [1, [0.701961, 0.693703, 0.45421, 1]],
    ]),
    scale: curve([[0, 0.5], [0.1, 1], [1, 0.1]]),
  },
  {
    name: 'silver-ring1',
    tex: 'ripple_noshadow.png',
    start: 0.18,
    span: 2,
    life: 0.4,
    rate: 1.3,
    ground: true,
    size: 50,
    order: 32,
    birth: [0.940002, 0.719997, 0.0800031, 0.500008],
    color: (u) => [1, 1, 1, RIPPLE_ALPHA(u)],
    scale: curve([[0, 0.1], [0.4, 0.5], [1, 1]]),
  },
];

export const PING_EMITTERS = PING.map((e) => e.name);
export const PING_TOTAL = 3.6;

const PING_SEED = 4242;
const defaultResolveUrl = (name) => assets[name];

/** Ground-anchored "?" ping: rising icon with drag, ground shadow glow, gold ripples, and flash. */
export function createMiaPing({
  scene,
  reduced,
  unit = 0.0095,
  onStart,
  resolveUrl = defaultResolveUrl,
}) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);

  const state = { start: -1, queued: false, ready: false };
  let nodes = [];

  const ready = loadTextures([...new Set(PING.map((d) => d.tex))], resolveUrl).then((textures) => {
    nodes = makeNodes({ group, list: spawnList(PING, PING_SEED), textures });
    state.ready = true;
  });

  const hide = () => {
    group.visible = false;
    state.start = -1;
  };

  return {
    ready,
    anchor: group.position,
    total: PING_TOTAL,
    get playing() {
      return state.start >= 0 || state.queued;
    },
    play(at) {
      if (at) group.position.copy(at);
      state.queued = true;
    },
    stop: hide,
    update(t, at) {
      if (!state.ready) return;
      if (state.queued) {
        state.queued = false;
        state.start = t;
        onStart?.();
      }
      if (state.start < 0 && at === undefined) return;

      const elapsed = at === undefined ? t - state.start : at;
      if (elapsed < 0 || elapsed >= PING_TOTAL) {
        hide();
        return;
      }

      group.visible = true;
      poseParticles(nodes, elapsed, unit, 0, false);

      // Reduced motion keeps the icon stationary and hides ripples and flashes.
      if (reduced.matches) {
        for (const node of nodes) {
          if (node.userData.p.def.name !== 'MIA') node.visible = false;
          else node.position.y = 20 * unit;
        }
      }
    },
  };
}
