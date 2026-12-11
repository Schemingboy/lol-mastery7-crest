import * as THREE from "./vendor/three.module.js"
import { GLTFLoader } from "./vendor/GLTFLoader.js"

/**
 * Two League 14.9 particle systems, rebuilt from Riot's own definitions instead of by eye:
 *   Loadouts/SummonerEmotes/Particles/Masteries/Crest_Skin07_01  (the pre-14.10 level 7 mastery emote)
 *   Shared/Particles/SR_Pings_Missing                            (the "?" enemy-missing ping)
 * Every number below is copied from the decoded .bin (timeline/mastery7-timeline.md and ping/ping-missing-timeline.md);
 * only the random tables, which the decoder does not expand, are stood in for by plain uniform ranges.
 * Positions and sizes are in League units and converted with `unit` (world metres per League unit).
 */

import { assets } from './assets.js';
export const vfxUrl = name => assets[name];

const clamp01 = (v) => Math.min(1, Math.max(0, v))
/** Piecewise-linear curve over particle age 0..1, keys as [t, value|array]. */
const curve = (keys) => (u) => {
  if (u <= keys[0][0]) return keys[0][1]
  for (let i = 1; i < keys.length; i++) {
    if (u <= keys[i][0]) {
      const [t0, a] = keys[i - 1], [t1, b] = keys[i], k = (u - t0) / (t1 - t0)
      return Array.isArray(a) ? a.map((x, j) => x + (b[j] - x) * k) : a + (b - a) * k
    }
  }
  return keys[keys.length - 1][1]
}
const rand = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646 }
const ONE = () => [1, 1, 1, 1]
const fadeOut = curve([[0, [1, 1, 1, 1]], [1, [1, 1, 1, 0]]])
const ringGrow = curve([[0, 0.2], [0.3, 0.8], [1, 1]])

// ---- Crest_Skin07_01: the 12 emitters, in the order the .bin lists them -----------------------------------------
// start = time before first emission, span = emitter lifetime, life = particle lifetime, rate per second.
// Sparks_1 is flagged `disabled: True` in Riot's data and is kept here only so the table stays complete.
const CREST = [
  { name: "Glow_01", tex: "mastery_glow_01.png", start: 0, span: 0.1, life: 0.15, single: true, pos: [0, 330, 0], size: 60, color: fadeOut, flip: [3, 3, 9, 30] },
  { name: "Temp_MeshAnim", mesh: true, start: 0, span: 0.1, life: 4, single: true, pos: [0, 250, 0] },
  { name: "Ring_1", tex: "mastery_glow_06.png", start: 0, span: 0.1, life: 0.3, single: true, pos: [0, 330, 0], size: 80, scale: ringGrow, color: fadeOut, flip: [4, 4, 16, 30] },
  { name: "sparkles1", tex: "mastery_sparks_06.png", start: 0, span: 4, life: 2.5, rate: 8, pos: [0, 280, 0], onCrest: 1.2, size: [15, 22], birthVel: [25, 50, 25], birthDrag: 1,
    vel: curve([[0, [2.075, 31.875, 2.15]], [0.4, [1.575, 22.875, 1.65]], [0.7, [0.725, 11.25, 0.975]], [1, [0, 0, 0]]]),
    color: curve([[0, [1, 1, 1, 1]], [0.5, [1, 1, 1, 1]], [1, [1, 1, 1, 0]]]),
    scaleX: curve([[0, 1], [0.6, 1], [0.7, 0.525], [0.8, 0.2], [1, 0]]) },
  { name: "Glow_2", tex: "mastery_glow_01.png", start: 0.21, span: 0.31, life: 0.1, single: true, pos: [-30, 310, 0], size: 60, color: fadeOut, flip: [3, 3, 9, 30], spin: true },
  { name: "Glow_3", tex: "mastery_glow_01.png", start: 0.3, span: 0.4, life: 0.3, single: true, pos: [0, 300, 0], size: 120, color: fadeOut, flip: [3, 3, 9, 30] },
  { name: "SparklesRight", tex: "mastery_sparks_02.png", start: 1.2, span: 8.2, life: 0.3, single: true, pos: [0, 330, 0], size: [10, 16], burst: 300,
    birth: [1, 0.972549, 0.560784, 1], color: curve([[0, [1, 1, 1, 1]], [0.3, [1, 1, 1, 1]], [1, [0.729412, 0.564706, 0.07451, 1]]]),
    scale: curve([[0, 0], [0.1, 2], [0.2, 1], [1, 0]]) },
  { name: "Ring_2", tex: "mastery_glow_06.png", start: 1.2, span: 1.3, life: 0.3, single: true, pos: [0, 330, 0], size: 80, scale: ringGrow, color: fadeOut, flip: [4, 4, 16, 30] },
  { name: "Sparks_1", disabled: true },
  { name: "Ring_3", tex: "malphite_skin06_z_ring_01.png", start: 1.3, span: 1.4, life: 0.3, single: true, pos: [0, 330, 0], size: 120, scale: ringGrow, color: fadeOut },
  { name: "Aura", tex: "mastery_glow_09.png", start: 1.5, span: 3.5, life: 1, rate: 3, pos: [0, 315, 0], size: [100, 130], spin: true, behind: true,
    birth: [1, 1, 1, 0.588235], color: curve([[0, [1, 1, 1, 0]], [0.3, [1, 1, 1, 1]], [1, [1, 1, 1, 0]]]), scale: curve([[0, 0.3], [1, 1]]) },
  { name: "Glow_end", tex: "mastery_glow_01.png", start: 5.7, span: 5.8, life: 0.3, single: true, pos: [0, 280, 0], size: 30, color: fadeOut, flip: [3, 3, 9, 30] },
]
export const CREST_EMITTERS = CREST.map((e) => e.name)
const CREST_CENTER = 312 // mesh emitter y 250 + the crest's animated "Main" joint (~62): the point the stage anchors over the head
const CREST_TOTAL = 6.0 // Glow_end 5.7 + 0.3; the 5.87 s buffactivate sound ends inside it

// ---- SR_Pings_Missing (normal-vision set, colorblindVisibility 1) -------------------------------------------------
const MIA_ALPHA = curve([[0, 1], [0.87, 1], [0.94, 0.64], [1, 0.22]]) // alpha_20_03.dds, the icon's colour-over-life strip
const RIPPLE_A = curve([[0, 0], [0.1, 1], [0.75382, 1], [1, 0]])
const PING = [
  { name: "MIA", tex: "enemymissing_128x128.png", start: 0, life: 2.25, single: true, pos: [0, 20, 0], size: 32, birthVel: [0, 170, 0], drag: 8, color: (u) => [1, 1, 1, MIA_ALPHA(u)], normal: true, order: 34 },
  { name: "Shadow2", tex: "ping_shadow_glow.png", start: 0, life: 2.25, single: true, ground: true, size: [40, 60], normal: true, order: 30,
    color: curve([[0, [0.180392, 0.180392, 0.027451, 0]], [0.1, [0.180392, 0.180392, 0.027451, 0.470588]], [0.9, [0.180392, 0.180392, 0.027451, 0.470588]], [1, [0.126276, 0.126276, 0.0192159, 0]]]) },
  { name: "silver-ring", tex: "ripple_shadow.png", start: 0, span: 2, life: 0.8, rate: 1.3, ground: true, size: 50, normal: true, order: 31,
    birth: [0.940002, 0.719997, 0.0800031, 0.500008], color: (u) => [1, 1, 1, RIPPLE_A(u)], scale: curve([[0, 0.1], [0.2, 0.7], [1, 1]]) },
  { name: "Flash", tex: "flare-omnimax.png", start: 0, life: 0.3, single: true, pos: [0, 35, 0], size: 40, order: 33, spin: true,
    birth: [1, 1, 1, 0.229999], color: () => [1, 0.917647, 0.00784314, 0.541176], scale: curve([[0, 0], [0.1, 1], [1, 0.2]]) },
  { name: "Flash1", tex: "flare-omnimax.png", start: 0, life: 0.2, single: true, pos: [0, 35, 0], size: 200, order: 33,
    birth: [1, 1, 1, 0.190005], color: curve([[0, [1, 0.988235, 0.647059, 1]], [0.6, [1, 0.988235, 0.647059, 1]], [1, [0.701961, 0.693703, 0.45421, 1]]]), scale: curve([[0, 0.5], [0.1, 1], [1, 0.1]]) },
  { name: "silver-ring1", tex: "ripple_noshadow.png", start: 0.18, span: 2, life: 0.4, rate: 1.3, ground: true, size: 50, order: 32,
    birth: [0.940002, 0.719997, 0.0800031, 0.500008], color: (u) => [1, 1, 1, RIPPLE_A(u)], scale: curve([[0, 0.1], [0.4, 0.5], [1, 1]]) },
]
const PING_TOTAL = 3.6 // last ripple: 0.18 + 2 s emitter + 0.4 s life; the icon itself lives 2.25 s

/** Expands emitter definitions into a fixed list of particles (birth time + per-particle randoms), seeded so every play looks the same. */
function spawnList(defs, seed) {
  const r = rand(seed)
  const list = []
  defs.forEach((def) => {
    if (def.disabled || def.mesh) return
    const births = def.single ? [def.start] : Array.from({ length: Math.max(1, Math.ceil(def.span * def.rate)) }, (_, i) => def.start + i / def.rate)
    births.forEach((born) => {
      const pick = (v) => (Array.isArray(v) ? v[0] + (v[1] - v[0]) * r() : v)
      const p = { def, born, size: pick(def.size), roll: def.spin ? r() * Math.PI * 2 : 0, jitter: [r() * 2 - 1, r(), r() * 2 - 1] }
      if (def.burst) { const a = r() * Math.PI * 2, b = (r() - 0.5) * Math.PI; p.dir = [Math.cos(a) * Math.cos(b), Math.sin(b) * 0.6 + 0.4, Math.sin(a) * Math.cos(b)] }
      if (def.onCrest) p.at = [(r() * 2 - 1) * 60 * def.onCrest * 0.8, 250 + 15 + r() * 90, (r() * 2 - 1) * 8]
      list.push(p)
    })
  })
  return list
}

/** One sprite or ground quad per particle; pooled per emitter texture. */
function makeNodes({ group, list, textures, unit }) {
  return list.map((p) => {
    const def = p.def
    let map = textures[def.tex]
    if (def.flip) { map = map.clone(); map.repeat.set(1 / def.flip[0], 1 / def.flip[1]); map.needsUpdate = true }
    const blending = def.normal ? THREE.NormalBlending : THREE.AdditiveBlending
    let node
    if (def.ground) {
      node = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, blending, fog: false, opacity: 0 }))
      node.rotation.x = -Math.PI / 2
    } else {
      node = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, depthTest: false, blending, fog: false, opacity: 0 }))
    }
    node.renderOrder = def.order ?? (def.behind ? 19 : 22)
    node.visible = false
    node.userData.p = p
    group.add(node)
    return node
  })
}

/** Poses every particle at system age `e` (seconds). Returns true while anything is still visible. */
function poseParticles(nodes, e, unit, origin, reducedOn) {
  let any = false
  for (const node of nodes) {
    const p = node.userData.p, def = p.def, age = e - p.born
    if (age < 0 || age > def.life || reducedOn) { node.visible = false; continue }
    any = true
    const u = age / def.life
    const c = def.color ? def.color(u) : ONE(), b = def.birth || [1, 1, 1, 1]
    node.material.color.setRGB(c[0] * b[0], c[1] * b[1], c[2] * b[2])
    node.material.opacity = clamp01(c[3] * b[3])
    const s = p.size * (def.scale ? def.scale(u) : 1)
    let x = 0, y = 0, z = 0
    const base = p.at || def.pos || [0, 0, 0]
    if (def.birthVel && def.drag) {
      // League drag: v' = -drag * v, so the rise is v0 / drag * (1 - e^(-drag t)).
      const k = (1 - Math.exp(-def.drag * age)) / def.drag
      x = def.birthVel[0] * k; y = def.birthVel[1] * k; z = def.birthVel[2] * k
    } else if (def.birthVel) {
      const k = (1 - Math.exp(-def.birthDrag * age)) / def.birthDrag
      const v = def.vel(u)
      x = def.birthVel[0] * p.jitter[0] * k + v[0] * age * p.jitter[0]
      y = def.birthVel[1] * p.jitter[1] * k + v[1] * age
      z = def.birthVel[2] * p.jitter[2] * k + v[2] * age * p.jitter[2]
    } else if (p.dir) {
      const d = def.burst * age
      x = p.dir[0] * d; y = p.dir[1] * d; z = p.dir[2] * d
    }
    node.visible = true
    if (def.ground) {
      const sx = Array.isArray(def.size) ? def.size[0] : s, sz = Array.isArray(def.size) ? def.size[1] : s
      node.scale.set(sx * unit, sz * unit, 1)
      node.position.set(0, 0.004 + (def.order - 29) * 0.002, 0)
    } else {
      node.scale.set(2 * s * unit * (def.scaleX ? def.scaleX(u) : 1), 2 * s * unit, 1)
      node.position.set(x * unit, (base[1] + y - origin) * unit, z * unit).add(new THREE.Vector3(base[0] * unit, 0, base[2] * unit))
      node.material.rotation = p.roll
    }
    if (def.flip) {
      const [cols, rows, frames, fps] = def.flip, f = Math.min(frames - 1, Math.floor(age * fps))
      node.material.map.offset.set((f % cols) / cols, 1 - (Math.floor(f / cols) + 1) / rows)
    }
  }
  return any
}

function loadTextures(names) {
  const loader = new THREE.TextureLoader()
  return Promise.all(names.map((name) => loader.loadAsync(vfxUrl(name)).then((t) => { t.colorSpace = THREE.SRGBColorSpace; return [name, t] }))).then(Object.fromEntries)
}

/**
 * The level 7 crest: Riot's skinned crest mesh with its own 9 s animation (the particle lives 4 s), plus the 11 live
 * emitters. The whole system turns to face the camera (in game it is tilted 25° toward the top-down camera instead).
 */
export function createCrestEmote({ scene, camera, reduced, unit = 0.0095, onStart }) {
  const group = new THREE.Group()
  const inner = new THREE.Group() // League space: x right, y up, origin at the crest's centre
  group.add(inner)
  group.visible = false
  scene.add(group)
  const state = { start: -1, queued: false, ready: false }
  let mixer = null, action = null, crest = null, nodes = [], crestMaterial = null
  const texNames = [...new Set(CREST.filter((d) => d.tex).map((d) => d.tex))]
  const ready = Promise.all([loadTextures(texNames), new GLTFLoader().loadAsync(vfxUrl("crest7.glb"))]).then(([textures, gltf]) => {
    crest = gltf.scene
    crest.scale.setScalar(unit)
    crest.position.y = (250 - CREST_CENTER) * unit
    crest.traverse((o) => {
      if (!o.isMesh) return
      o.frustumCulled = false
      o.renderOrder = 21
      o.material.depthTest = false
      o.material.depthWrite = false
      o.material.toneMapped = false
      crestMaterial = o.material
    })
    inner.add(crest)
    mixer = new THREE.AnimationMixer(crest)
    action = mixer.clipAction(gltf.animations[0])
    action.setLoop(THREE.LoopOnce, 1)
    action.clampWhenFinished = true
    action.play()
    action.paused = true
    nodes = makeNodes({ group: inner, list: spawnList(CREST, 7007), textures, unit })
    state.ready = true
  })
  const hide = () => { group.visible = false; state.start = -1 }
  return {
    ready,
    anchor: group.position,
    total: CREST_TOTAL,
    get playing() { return state.start >= 0 || state.queued },
    get age() { return state.start >= 0 ? performance.now() / 1000 - state.wall : -1 },
    play() { state.queued = true },
    stop: hide,
    /** @param t stage clock (s). `at` poses the system at a fixed age for debug stills. */
    update(t, at) {
      if (!state.ready) return
      if (state.queued) { state.queued = false; state.start = t; state.wall = performance.now() / 1000; onStart?.() }
      if (state.start < 0 && at === undefined) return
      const e = at === undefined ? t - state.start : at
      if (e < 0 || e >= CREST_TOTAL) { hide(); return }
      group.visible = true
      group.quaternion.copy(camera.quaternion)
      const reducedOn = reduced.matches
      // Temp_MeshAnim: one mesh particle, life 4 s. Reduced motion holds the assembled pose and fades instead.
      const meshAlive = e < 4
      crest.visible = meshAlive
      if (meshAlive) {
        action.time = reducedOn ? 2.4 : e
        mixer.update(0)
        crestMaterial.opacity = reducedOn ? Math.min(1, e / 0.3) * clamp01((4 - e) / 0.4) : 1
      }
      const any = poseParticles(nodes, e, unit, CREST_CENTER, reducedOn)
      if (!meshAlive && !any && e > 5.75) hide()
    },
  }
}

/** The "?" ping on the ground at `anchor`: icon rises and eases off, ground glow, gold ripples, one flash. */
export function createMiaPing({ scene, reduced, unit = 0.0095, onStart }) {
  const group = new THREE.Group()
  group.visible = false
  scene.add(group)
  const state = { start: -1, queued: false, ready: false }
  let nodes = []
  const ready = loadTextures([...new Set(PING.map((d) => d.tex))]).then((textures) => {
    nodes = makeNodes({ group, list: spawnList(PING, 4242), textures, unit })
    state.ready = true
  })
  return {
    ready,
    anchor: group.position,
    total: PING_TOTAL,
    get playing() { return state.start >= 0 || state.queued },
    play(at) { if (at) group.position.copy(at); state.queued = true },
    update(t, at) {
      if (!state.ready) return
      if (state.queued) { state.queued = false; state.start = t; onStart?.() }
      if (state.start < 0 && at === undefined) return
      const e = at === undefined ? t - state.start : at
      if (e < 0 || e >= PING_TOTAL) { group.visible = false; state.start = -1; return }
      group.visible = true
      // Reduced motion keeps the icon (no rise) and drops the ripples and flashes.
      const reducedOn = reduced.matches
      poseParticles(nodes, e, unit, 0, false)
      if (reducedOn) nodes.forEach((node) => { const d = node.userData.p.def; if (d.name !== "MIA") node.visible = false; else node.position.y = 20 * unit })
    },
  }
}
