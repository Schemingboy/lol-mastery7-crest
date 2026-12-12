import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { assets } from '../assets.js';
import {
  clamp01,
  curve,
  loadTextures,
  makeNodes,
  poseParticles,
  spawnList,
} from './particle-engine.js';

const fadeOut = curve([[0, [1, 1, 1, 1]], [1, [1, 1, 1, 0]]]);
const ringGrow = curve([[0, 0.2], [0.3, 0.8], [1, 1]]);

/**
 * Level 7 mastery crest particle system (`Crest_Skin07_01`, 12 decoded emitters).
 * Coordinates and sizes are in game units scaled by `unit` (world metres per game unit).
 * `Sparks_1` is flagged `disabled: true` in the decoded timeline and kept for table parity.
 */
const CREST = [
  { name: 'Glow_01', tex: 'mastery_glow_01.png', start: 0, span: 0.1, life: 0.15, single: true, pos: [0, 330, 0], size: 60, color: fadeOut, flip: [3, 3, 9, 30] },
  { name: 'Temp_MeshAnim', mesh: true, start: 0, span: 0.1, life: 4, single: true, pos: [0, 250, 0] },
  { name: 'Ring_1', tex: 'mastery_glow_06.png', start: 0, span: 0.1, life: 0.3, single: true, pos: [0, 330, 0], size: 80, scale: ringGrow, color: fadeOut, flip: [4, 4, 16, 30] },
  {
    name: 'sparkles1',
    tex: 'mastery_sparks_06.png',
    start: 0,
    span: 4,
    life: 2.5,
    rate: 8,
    pos: [0, 280, 0],
    onCrest: 1.2,
    size: [15, 22],
    birthVel: [25, 50, 25],
    birthDrag: 1,
    vel: curve([
      [0, [2.075, 31.875, 2.15]],
      [0.4, [1.575, 22.875, 1.65]],
      [0.7, [0.725, 11.25, 0.975]],
      [1, [0, 0, 0]],
    ]),
    color: curve([[0, [1, 1, 1, 1]], [0.5, [1, 1, 1, 1]], [1, [1, 1, 1, 0]]]),
    scaleX: curve([[0, 1], [0.6, 1], [0.7, 0.525], [0.8, 0.2], [1, 0]]),
  },
  { name: 'Glow_2', tex: 'mastery_glow_01.png', start: 0.21, span: 0.31, life: 0.1, single: true, pos: [-30, 310, 0], size: 60, color: fadeOut, flip: [3, 3, 9, 30], spin: true },
  { name: 'Glow_3', tex: 'mastery_glow_01.png', start: 0.3, span: 0.4, life: 0.3, single: true, pos: [0, 300, 0], size: 120, color: fadeOut, flip: [3, 3, 9, 30] },
  {
    name: 'SparklesRight',
    tex: 'mastery_sparks_02.png',
    start: 1.2,
    span: 8.2,
    life: 0.3,
    single: true,
    pos: [0, 330, 0],
    size: [10, 16],
    burst: 300,
    birth: [1, 0.972549, 0.560784, 1],
    color: curve([[0, [1, 1, 1, 1]], [0.3, [1, 1, 1, 1]], [1, [0.729412, 0.564706, 0.07451, 1]]]),
    scale: curve([[0, 0], [0.1, 2], [0.2, 1], [1, 0]]),
  },
  { name: 'Ring_2', tex: 'mastery_glow_06.png', start: 1.2, span: 1.3, life: 0.3, single: true, pos: [0, 330, 0], size: 80, scale: ringGrow, color: fadeOut, flip: [4, 4, 16, 30] },
  { name: 'Sparks_1', disabled: true },
  { name: 'Ring_3', tex: 'malphite_skin06_z_ring_01.png', start: 1.3, span: 1.4, life: 0.3, single: true, pos: [0, 330, 0], size: 120, scale: ringGrow, color: fadeOut },
  {
    name: 'Aura',
    tex: 'mastery_glow_09.png',
    start: 1.5,
    span: 3.5,
    life: 1,
    rate: 3,
    pos: [0, 315, 0],
    size: [100, 130],
    spin: true,
    behind: true,
    birth: [1, 1, 1, 0.588235],
    color: curve([[0, [1, 1, 1, 0]], [0.3, [1, 1, 1, 1]], [1, [1, 1, 1, 0]]]),
    scale: curve([[0, 0.3], [1, 1]]),
  },
  { name: 'Glow_end', tex: 'mastery_glow_01.png', start: 5.7, span: 5.8, life: 0.3, single: true, pos: [0, 280, 0], size: 30, color: fadeOut, flip: [3, 3, 9, 30] },
];

export const CREST_EMITTERS = CREST.map((e) => e.name);
export const CREST_TOTAL = 6.0; // Glow_end 5.7 + 0.3; 5.87 s sound finishes inside it.

const CREST_CENTER = 312; // Mesh emitter y 250 + animated "Main" joint (~62).
const CREST_SEED = 7007;
const defaultResolveUrl = (name) => assets[name];

/**
 * Skinned level 7 crest mesh (4 s particle lifetime) plus 11 active particle emitters.
 * The whole system billboards toward `camera`.
 */
export function createCrestEmote({
  scene,
  camera,
  reduced,
  unit = 0.0095,
  onStart,
  resolveUrl = defaultResolveUrl,
}) {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  group.add(inner);
  group.visible = false;
  scene.add(group);

  const state = { start: -1, wall: 0, queued: false, ready: false };
  let mixer = null;
  let action = null;
  let crest = null;
  let nodes = [];
  let crestMaterial = null;

  const texNames = [...new Set(CREST.filter((d) => d.tex).map((d) => d.tex))];
  const ready = Promise.all([
    loadTextures(texNames, resolveUrl),
    new GLTFLoader().loadAsync(resolveUrl('crest7.glb')),
  ]).then(([textures, gltf]) => {
    crest = gltf.scene;
    crest.scale.setScalar(unit);
    crest.position.y = (250 - CREST_CENTER) * unit;
    crest.traverse((obj) => {
      if (!obj.isMesh) return;
      obj.frustumCulled = false;
      obj.renderOrder = 21;
      obj.material.depthTest = false;
      obj.material.depthWrite = false;
      obj.material.toneMapped = false;
      crestMaterial = obj.material;
    });
    inner.add(crest);

    mixer = new THREE.AnimationMixer(crest);
    action = mixer.clipAction(gltf.animations[0]);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    action.paused = true;

    nodes = makeNodes({ group: inner, list: spawnList(CREST, CREST_SEED), textures });
    state.ready = true;
  });

  const hide = () => {
    group.visible = false;
    state.start = -1;
  };

  return {
    ready,
    anchor: group.position,
    total: CREST_TOTAL,
    get playing() {
      return state.start >= 0 || state.queued;
    },
    get age() {
      return state.start >= 0 ? performance.now() / 1000 - state.wall : -1;
    },
    play() {
      state.queued = true;
    },
    stop: hide,
    /** @param {number} t stage clock (s). @param {number} [at] fixed age for scrubbing or stills. */
    update(t, at) {
      if (!state.ready) return;
      if (state.queued) {
        state.queued = false;
        state.start = t;
        state.wall = performance.now() / 1000;
        onStart?.();
      }
      if (state.start < 0 && at === undefined) return;

      const elapsed = at === undefined ? t - state.start : at;
      if (elapsed < 0 || elapsed >= CREST_TOTAL) {
        hide();
        return;
      }

      group.visible = true;
      group.quaternion.copy(camera.quaternion);

      const reducedOn = reduced.matches;
      const meshAlive = elapsed < 4;
      crest.visible = meshAlive;
      if (meshAlive) {
        action.time = reducedOn ? 2.4 : elapsed;
        mixer.update(0);
        crestMaterial.opacity = reducedOn
          ? Math.min(1, elapsed / 0.3) * clamp01((4 - elapsed) / 0.4)
          : 1;
      }

      const any = poseParticles(nodes, elapsed, unit, CREST_CENTER, reducedOn);
      if (!meshAlive && !any && elapsed > 5.75) hide();
    },
  };
}
