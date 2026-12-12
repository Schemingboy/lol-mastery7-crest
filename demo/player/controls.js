/** Connects player DOM controls and keyboard shortcuts to caller-supplied handlers. */
export function bindControls(elements, handlers) {
  const { canvas, modeSelect, speedSelect, seek, playButton, timeOutput, statusBanner } = elements;

  modeSelect.addEventListener('change', () => handlers.onModeChange(modeSelect.value));
  speedSelect.addEventListener('change', () => handlers.onRateChange(Number(speedSelect.value)));
  seek.addEventListener('input', () => handlers.onSeek(Number(seek.value)));
  playButton.addEventListener('click', () => handlers.onReplay());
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
    setProgress(age, duration) {
      seek.value = age;
      timeOutput.textContent = `${age.toFixed(2)} / ${duration.toFixed(1)} s`;
    },
    hideStatus() {
      statusBanner.hidden = true;
    },
  };
}
