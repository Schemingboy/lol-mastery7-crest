import * as THREE from '../vendor/three.module.js';

/** Manages the Three.js WebGLRenderer, Scene, and OrthographicCamera lifecycle. */
export function createStage(canvas, { clearColor = 0x080b0d } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(devicePixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(clearColor, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-4, 4, 1.3, -1.3, 0.01, 100);
  let halfHeight = 1.0;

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

  return { scene, camera, setView, resize, render };
}
