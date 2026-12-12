import { assets } from './assets.js';
import { createCrestEmote, createMiaPing } from './vfx/index.js';
import { createStage } from './player/stage.js';
import { createPlaybackClock } from './player/clock.js';
import { createSoundPlayer } from './player/audio.js';
import { bindControls } from './player/controls.js';

const canvas = document.querySelector('#view');
const stage = createStage(canvas);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const modes = {
  crest: {
    effect: createCrestEmote({ scene: stage.scene, camera: stage.camera, reduced }),
    camera: { position: [0, 0, 8], target: [0, 0, 0], half: 1.0 },
  },
  ping: {
    effect: createMiaPing({ scene: stage.scene, reduced }),
    camera: { position: [0, 3, 6], target: [0, 0.18, 0], half: 1.05 },
  },
};

const audio = createSoundPlayer({
  crest: assets['crest7.ogg'],
  ping: assets['ping_mia.ogg'],
});

const params = new URLSearchParams(location.search);
let mode = params.get('mode') === 'ping' ? 'ping' : 'crest';
let soundEnabled = false;

const getDuration = () => modes[mode].effect.total;
const clock = createPlaybackClock({
  getDuration,
  getNow: () => audio.getCurrentTime(),
});

function syncAudio() {
  audio.stop();
  if (!clock.running || !soundEnabled || clock.rate !== 1) return;
  audio.schedule(mode, clock.startWall, clock.startAge);
}

function renderFrame() {
  const { age, finished } = clock.tick();
  for (const [key, entry] of Object.entries(modes)) {
    entry.effect.update(age, key === mode ? age : -1);
  }
  stage.render();
  ui.setProgress(age, getDuration());
  if (finished) audio.stop();
}

async function replay(withSound = true) {
  if (withSound) await audio.unlock();
  soundEnabled = withSound;
  clock.playFrom(0);
  syncAudio();
  renderFrame();
}

function pauseAt(time) {
  audio.stop();
  clock.pauseAt(time);
  renderFrame();
}

function selectMode(nextMode) {
  mode = nextMode;
  stage.setView(modes[mode].camera);
  stage.resize();
  ui.setMode(mode, getDuration());
}

const ui = bindControls(
  {
    canvas,
    modeSelect: document.querySelector('#mode'),
    speedSelect: document.querySelector('#speed'),
    seek: document.querySelector('#seek'),
    playButton: document.querySelector('#play'),
    timeOutput: document.querySelector('#time'),
    statusBanner: document.querySelector('#status'),
  },
  {
    onModeChange(nextMode) {
      audio.stop();
      selectMode(nextMode);
      replay(true);
    },
    onRateChange(nextRate) {
      audio.stop();
      clock.setRate(nextRate);
      syncAudio();
      renderFrame();
    },
    onSeek(value) {
      pauseAt(value);
    },
    onReplay() {
      replay(true);
    },
    onToggleMode() {
      audio.stop();
      selectMode(mode === 'crest' ? 'ping' : 'crest');
      replay(true);
    },
  }
);

await Promise.all(Object.values(modes).map((entry) => entry.effect.ready));
selectMode(mode);
window.addEventListener('resize', () => {
  stage.resize();
  renderFrame();
});
reduced.addEventListener('change', renderFrame);
ui.hideStatus();

const fixedTime = Number(params.get('t'));
if (params.has('t') && Number.isFinite(fixedTime)) pauseAt(fixedTime);
else replay(false);

function loop() {
  if (clock.running) renderFrame();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Read-only state snapshot for automated verification.
globalThis.demoState = () => ({
  mode,
  age: clock.age,
  rate: clock.rate,
  running: clock.running,
  reduced: reduced.matches,
  audioState: audio.getState(),
  sound: audio.isPlaying(),
  audioDuration: audio.getDuration(mode),
  width: innerWidth,
  height: innerHeight,
  dpr: devicePixelRatio,
});
globalThis.demoReady = true;
