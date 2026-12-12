/** Connects player DOM controls and keyboard shortcuts to caller-supplied handlers. */
export function bindControls(elements, handlers) {
  const {
    canvas,
    modeSelect,
    bgSelect,
    speedSelect,
    seek,
    playButton,
    exportButton,
    timeOutput,
    statusBanner,
  } = elements;

  modeSelect.addEventListener('change', () => handlers.onModeChange(modeSelect.value));
  bgSelect.addEventListener('change', () => handlers.onBackgroundChange(bgSelect.value));
  speedSelect.addEventListener('change', () => handlers.onRateChange(Number(speedSelect.value)));
  seek.addEventListener('input', () => handlers.onSeek(Number(seek.value)));
  playButton.addEventListener('click', () => handlers.onReplay());
  exportButton.addEventListener('click', () => handlers.onExport());
  canvas.addEventListener('click', () => handlers.onReplay());

  document.addEventListener('keydown', (event) => {
    if (event.code === 'Space' && !['INPUT', 'SELECT', 'BUTTON'].includes(event.target.tagName)) {
      event.preventDefault();
      handlers.onReplay();
    }
    if (event.key === '?') {
      handlers.onToggleMode();
    }
  });

  return {
    setMode(mode, duration) {
      modeSelect.value = mode;
      seek.max = duration;
    },
    setBackground(bg) {
      bgSelect.value = bg;
      document.body.dataset.bg = bg;
    },
    setProgress(age, duration) {
      seek.value = age;
      timeOutput.textContent = `${age.toFixed(2)} / ${duration.toFixed(1)} s`;
    },
    setExportState(busy, label = '导出透明素材') {
      exportButton.disabled = busy;
      exportButton.textContent = label;
    },
    hideStatus() {
      statusBanner.hidden = true;
    },
  };
}
