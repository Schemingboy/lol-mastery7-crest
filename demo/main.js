import { assets } from './assets.js';
import { createCrestEmote, createMiaPing } from './vfx/index.js';
import { BACKGROUNDS, createStage } from './player/stage.js';
import { createPlaybackClock } from './player/clock.js';
import { createSoundPlayer } from './player/audio.js';
import { bindControls } from './player/controls.js';
import { exportTransparentPack } from './player/exporter.js';

const params = new URLSearchParams(location.search);
const cleanMode = params.get('clean') === '1' || params.get('clean') === 'true';
const initialBg = BACKGROUNDS[params.get('bg')] ? params.get('bg') : 'transparent';

if (cleanMode) {
  document.documentElement.classList.add('clean');
  document.body.classList.add('clean');
}

const canvas = document.querySelector('#view');
const stage = createStage(canvas, { background: initialBg });
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const modes = {
  crest: {
    effect: createCrestEmote({ scene: stage.scene, camera: stage.camera, reduced }),
    camera: { position: [0, 0, 8], target: [0, 0, 0], half: 1.0 },
    audioFile: 'crest7.ogg',
    exportPrefix: 'mastery7-crest',
  },
  ping: {
    effect: createMiaPing({ scene: stage.scene, reduced }),
    camera: { position: [0, 3, 6], target: [0, 0.18, 0], half: 1.05 },
    audioFile: 'ping_mia.ogg',
    exportPrefix: 'mia-ping',
  },
};

const audio = createSoundPlayer({
  crest: assets['crest7.ogg'],
  ping: assets['ping_mia.ogg'],
});

let mode = params.get('mode') === 'ping' ? 'ping' : 'crest';
let soundEnabled = false;
let exporting = false;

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

function poseAt(age) {
  for (const [key, entry] of Object.entries(modes)) {
    entry.effect.update(age, key === mode ? age : -1);
  }
  stage.render();
}

function renderFrame() {
  const { age, finished } = clock.tick();
  poseAt(age);
  ui.setProgress(age, getDuration());
  if (finished) audio.stop();
}

async function replay(withSound = true) {
  if (exporting) return;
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

function selectBackground(nextBg) {
  stage.setBackground(nextBg);
  ui.setBackground(stage.background);
  renderFrame();
}

async function handleExport() {
  if (exporting) return;
  exporting = true;
  const resumeAt = clock.age;
  audio.stop();
  clock.pauseAt(resumeAt);
  ui.setExportState(true, '导出 0%');

  const current = modes[mode];
  try {
    await exportTransparentPack({
      stage,
      canvas,
      renderAt: poseAt,
      duration: current.effect.total,
      audioUrl: assets[current.audioFile],
      audioFilename: current.audioFile,
      prefix: current.exportPrefix,
      onProgress: (ratio) => {
        ui.setExportState(true, `导出 ${Math.round(ratio * 100)}%`);
      },
    });
  } finally {
    exporting = false;
    ui.setExportState(false);
    pauseAt(resumeAt);
  }
}

const ui = bindControls(
  {
    canvas,
    modeSelect: document.querySelector('#mode'),
    bgSelect: document.querySelector('#bg'),
    speedSelect: document.querySelector('#speed'),
    seek: document.querySelector('#seek'),
    playButton: document.querySelector('#play'),
    exportButton: document.querySelector('#export'),
    timeOutput: document.querySelector('#time'),
    statusBanner: document.querySelector('#status'),
  },
  {
    onModeChange(nextMode) {
      if (exporting) return;
      audio.stop();
      selectMode(nextMode);
      replay(true);
    },
    onBackgroundChange(nextBg) {
      if (exporting) return;
      selectBackground(nextBg);
    },
    onRateChange(nextRate) {
      if (exporting) return;
      audio.stop();
      clock.setRate(nextRate);
      syncAudio();
      renderFrame();
    },
    onSeek(value) {
      if (exporting) return;
      pauseAt(value);
    },
    onReplay() {
      replay(true);
    },
    onToggleMode() {
      if (exporting) return;
      audio.stop();
      selectMode(mode === 'crest' ? 'ping' : 'crest');
      replay(true);
    },
    onExport: handleExport,
  }
);

await Promise.all(Object.values(modes).map((entry) => entry.effect.ready));
ui.setBackground(stage.background);
selectMode(mode);
window.addEventListener('resize', () => {
  if (exporting) return;
  stage.resize();
  renderFrame();
});
reduced.addEventListener('change', () => {
  if (!exporting) renderFrame();
});
ui.hideStatus();

const fixedTime = Number(params.get('t'));
if (params.has('t') && Number.isFinite(fixedTime)) pauseAt(fixedTime);
else replay(false);

function loop() {
  if (clock.running && !exporting) renderFrame();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// Read-only state snapshot for automated verification.
globalThis.demoState = () => ({
  mode,
  bg: stage.background,
  clean: cleanMode,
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
