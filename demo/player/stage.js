import * as THREE from '../vendor/three.module.js';

export const BACKGROUNDS = {
  transparent: { color: 0x000000, alpha: 0 },
  dark: { color: 0x080b0d, alpha: 1 },
  black: { color: 0x000000, alpha: 1 },
  magenta: { color: 0xff00ff, alpha: 1 },
};

/** Manages the Three.js WebGLRenderer, Scene, and OrthographicCamera lifecycle. */
export function createStage(canvas, { background = 'transparent' } = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-4, 4, 1.3, -1.3, 0.01, 100);
  let halfHeight = 1.0;
  let currentBackground = background;

  function setBackground(name) {
    const preset = BACKGROUNDS[name] ? name : 'transparent';
    currentBackground = preset;
    const { color, alpha } = BACKGROUNDS[preset];
    renderer.setClearColor(color, alpha);
  }

  function setPixelRatio(ratio) {
    renderer.setPixelRatio(ratio);
  }

  function setView({ position, target, half }) {
    halfHeight = half;
    camera.position.set(position[0], position[1], position[2]);
    camera.lookAt(target[0], target[1], target[2]);
    camera.updateMatrixWorld();
  }

  function resize(width = innerWidth, height = innerHeight) {
    const aspect = width / height;
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function render() {
    renderer.render(scene, camera);
  }

  setBackground(background);

  return {
    scene,
    camera,
    get background() {
      return currentBackground;
    },
    setBackground,
    setPixelRatio,
    setView,
    resize,
    render,
  };
}
