import * as THREE from './vendor/three.module.js';
import { createCrestEmote, createMiaPing } from './vfx.js';
import { assets } from './assets.js';

const canvas = document.querySelector('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
renderer.setPixelRatio(devicePixelRatio);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x080b0d, 1);
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-4, 4, 1.3, -1.3, .01, 100);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const crest = createCrestEmote({ scene, camera, reduced });
const ping = createMiaPing({ scene, reduced });
const modeSelect = document.querySelector('#mode');
const speedSelect = document.querySelector('#speed');
const seek = document.querySelector('#seek');
const output = document.querySelector('#time');
const status = document.querySelector('#status');
const params = new URLSearchParams(location.search);
let mode = params.get('mode') === 'ping' ? 'ping' : 'crest';
let rate = 1, age = 0, running = false, startAge = 0, startWall = 0;
let audioContext, source = null, buffers = {}, sound = false;
const total = () => mode === 'crest' ? crest.total : ping.total;
const now = () => audioContext ? audioContext.currentTime : performance.now() / 1000;
function clock() { return running ? Math.min(total(), startAge + (now() - startWall) * rate) : age; }
function stopSound() { if (source) { source.stop(); source.disconnect(); source = null; } }
async function unlockAudio() {
  if (!audioContext) audioContext = new AudioContext();
  await audioContext.resume();
  for (const [key, name] of [['crest','crest7.ogg'],['ping','ping_mia.ogg']]) {
    if (!buffers[key]) buffers[key] = await audioContext.decodeAudioData(await (await fetch(assets[name])).arrayBuffer());
  }
}
function scheduleSound() {
  stopSound();
  if (!running || !sound || !audioContext || rate !== 1 || age >= buffers[mode].duration) return;
  source = audioContext.createBufferSource();
  source.buffer = buffers[mode];
  source.connect(audioContext.destination);
  source.start(startWall, age);
}
async function replay(withSound = true) {
  if (withSound) await unlockAudio();
  sound = withSound; age = 0; startAge = 0; startWall = now(); running = true;
  scheduleSound(); render();
}
function pauseAt(value) {
  stopSound(); running = false; age = Math.max(0, Math.min(total(), value)); render();
}
function setMode(value) {
  mode = value; modeSelect.value = mode; seek.max = total();
  if (mode === 'crest') { camera.position.set(0,0,8); camera.lookAt(0,0,0); }
  else { camera.position.set(0,3,6); camera.lookAt(0,.18,0); }
  camera.updateMatrixWorld();
}
function render() {
  age = clock();
  crest.update(age, mode === 'crest' ? age : -1);
  ping.update(age, mode === 'ping' ? age : -1);
  renderer.render(scene, camera);
  seek.value = age; output.textContent = `${age.toFixed(2)} / ${total().toFixed(1)} s`;
  if (running && age >= total()) { running = false; stopSound(); }
}
function resize() {
  const width = innerWidth, height = innerHeight;
  const half = mode === 'crest' ? 1.0 : 1.05;
  camera.left = -half * width / height; camera.right = half * width / height;
  camera.top = half; camera.bottom = -half; camera.updateProjectionMatrix();
  renderer.setSize(width, height, false); render();
}
await Promise.all([crest.ready, ping.ready]);
setMode(mode); resize();
window.addEventListener('resize', resize);
modeSelect.onchange = () => { stopSound(); setMode(modeSelect.value); resize(); replay(true); };
speedSelect.onchange = () => {
  const current = clock(); stopSound(); age = current; startAge = current;
  rate = Number(speedSelect.value); startWall = now(); scheduleSound(); render();
};
seek.oninput = () => pauseAt(Number(seek.value));
document.querySelector('#play').onclick = () => replay(true);
canvas.onclick = () => replay(true);
document.addEventListener('keydown', event => {
  if (event.code === 'Space' && !['INPUT','SELECT','BUTTON'].includes(event.target.tagName)) {
    event.preventDefault(); replay(true);
  }
  if (event.key === '?') { setMode(mode === 'crest' ? 'ping' : 'crest'); resize(); replay(true); }
});
reduced.addEventListener('change', render);
status.hidden = true;
const fixed = Number(params.get('t'));
if (params.has('t') && Number.isFinite(fixed)) pauseAt(fixed);
else replay(false);
function frame() { if (running) render(); requestAnimationFrame(frame); }
requestAnimationFrame(frame);
// Exposed read-only state supports repeatable acceptance tests.
globalThis.demoState = () => ({mode, age:clock(), rate, running, reduced:reduced.matches,
  audioState:audioContext?.state || 'locked', sound:!!source,
  audioDuration:buffers[mode]?.duration, width:innerWidth, height:innerHeight, dpr:devicePixelRatio});
globalThis.demoReady = true;



