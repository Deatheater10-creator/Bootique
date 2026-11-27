// Lazy Three.js viewer for the forged GLB (dev test page only).
// Three.js is loaded with dynamic import() only when showModel is called.
// Reuses distanceForZoom/ZOOM_* from dev/lib/poc-3d.js and the OrbitControls, GLTFLoader and
// dispose patterns from dev/3d-poc.js (renderer/controls/geometry/material/texture disposal).
import { distanceForZoom, ZOOM_MAX, ZOOM_MIN } from './lib/poc-3d.js';

let current = null;

export function disposeCurrent() {
  if (current) {
    const d = current;
    current = null;
    d();
  }
}

/**
 * Shows the GLB at `url` in `container`. Returns dispose(). Any previous model is disposed first.
 * Throws an Error with `.cause` 'download' when the file cannot be fetched/parsed, 'webgl' without WebGL2.
 */
export async function showModel(container, url, { signal } = {}) {
  disposeCurrent();
  const THREE = await import('three');
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
  if (signal?.aborted) throw Object.assign(new Error('Cancelled.'), { cause: 'aborted' });

  let gltf;
  try {
    gltf = await new GLTFLoader().loadAsync(url);
  } catch (e) {
    throw Object.assign(new Error(`Could not download the 3D model from its link (blocked, expired or broken): ${e?.message || e}`), { cause: 'download' });
  }
  if (signal?.aborted) throw Object.assign(new Error('Cancelled.'), { cause: 'aborted' });

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true });
  } catch {
    throw Object.assign(new Error('WebGL is not available in this browser.'), { cause: 'webgl' });
  }
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.replaceChildren(renderer.domElement);
  renderer.domElement.setAttribute('aria-label', '3D model of the costume. Drag to rotate.');

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#4a4652');
  scene.add(new THREE.HemisphereLight('#e6e2f0', '#4a4450', 1.5), new THREE.DirectionalLight('#fff6ec', 2.5));
  const model = gltf.scene;
  scene.add(model);

  // Fit: centre the model and place the camera so the whole bounding sphere is visible.
  const box = new THREE.Box3().setFromObject(model);
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const centre = sphere.center;
  const FOV = 35;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 1000);
  const dMax = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(FOV / 2))) * 1.1 || 3;
  const dMin = dMax / ZOOM_MAX;
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(centre);
  controls.enablePan = false;
  controls.minDistance = distanceForZoom(ZOOM_MAX, dMin, dMax);
  controls.maxDistance = distanceForZoom(ZOOM_MIN, dMin, dMax);
  controls.enableDamping = !reduceMotion.matches;
  controls.autoRotate = !reduceMotion.matches;
  controls.autoRotateSpeed = 1.5;
  camera.position.copy(centre).add(new THREE.Vector3(0, dMax * 0.15, dMax));
  controls.update();

  const resize = () => {
    const w = container.clientWidth || 400;
    const h = container.clientHeight || 400;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  observer?.observe(container);
  resize();

  let frame = 0;
  let stopped = false;
  const loop = () => {
    if (stopped) return;
    controls.update();
    renderer.render(scene, camera);
    frame = requestAnimationFrame(loop);
  };
  loop();

  const dispose = () => {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frame);
    observer?.disconnect();
    model.traverse((o) => {
      o.geometry?.dispose();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) {
        for (const v of Object.values(m)) if (v && v.isTexture) v.dispose();
        m.dispose();
      }
    });
    controls.dispose();
    renderer.dispose();
    renderer.domElement.remove();
    if (current === dispose) current = null;
  };
  current = dispose;
  return dispose;
}
