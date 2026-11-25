// Development-only 3D proof of concept (task 1.4): avatar + cape-black-floor, orbit and zoom.
// Imports from src/ are limited to colours.js and materials.js, read-only (requirement 14.1).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { getColour } from '../src/data/colours.js';
import { getMaterial } from '../src/data/materials.js';
import {
  distanceForZoom, ZOOM_MIN, ZOOM_MAX, rebindToAvatar, skinnedMeshesOf,
  mergeAvatarZones, mergeSkinnedMeshes, setHiddenZones, getHiddenZones,
} from './lib/poc-3d.js';
import {
  PRESET_VIEWS, PRESET_DURATION_MS, normalizeAngle, lerpAngleShortest, lerp, easeInOutCubic,
  createFrameCounter, formatHeap, formatCount,
} from './lib/poc-view.js';
import { parseBenchSeconds, orbitAt, WARMUP_MS, buildBenchResult, benchFilename } from './lib/poc-bench.js';

// JS heap when the module starts (page load), the baseline for the benchmark's heap increase.
const LOAD_HEAP = typeof performance.memory?.usedJSHeapSize === 'number' ? performance.memory.usedJSHeapSize : null;
const BENCH_SECONDS = parseBenchSeconds(location.search);

const AVATAR_URL = '/assets/models/avatar.glb';
const CAPE_URL = '/assets/3d/garments/cape-black-floor.glb';
const TARGET_Y = 1.0; // chest-ish height the camera orbits around
const FOV = 35;

const stage = document.getElementById('stage');
const statusList = document.getElementById('status');

function report(text, isError = false) {
  const li = document.createElement('li');
  li.textContent = text;
  if (isError) li.className = 'error';
  statusList.append(li);
  (isError ? console.error : console.info)(`[3d-poc] ${text}`);
}

// Prototype of design.md mapMaterial for the two finishes this PoC needs.
function protoMaterial(materialId, colourId, name) {
  const m = getMaterial(materialId);
  const c = getColour(colourId);
  if (!m || !c) throw new Error(`unknown material ${materialId} or colour ${colourId}`);
  const color = new THREE.Color(c.hex); // sRGB hex -> linear working space
  if (m.finish === 'velvet') {
    // design.md: roughness 0.95, sheen 1 with a sheen colour lighter than the base.
    // Tuned for the camera-relative key: a lighter sheen so the velvet folds read on the black base.
    const sheenColor = color.clone().lerp(new THREE.Color('#aaa4b6'), 0.72);
    return new THREE.MeshPhysicalMaterial({ name, color, roughness: 0.95, metalness: 0, sheen: 1, sheenRoughness: 0.5, sheenColor });
  }
  if (m.finish === 'sheen') {
    return new THREE.MeshStandardMaterial({ name, color, roughness: Math.min(1, Math.max(0.15, 1 - 0.7 * m.sheen)), metalness: 0 });
  }
  return new THREE.MeshStandardMaterial({ name, color, roughness: 0.9, metalness: 0 });
}

function hasWebGL2() {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

function start() {
  if (!hasWebGL2()) {
    report('WebGL2 is not available in this browser, so the 3D preview cannot start.', true);
    return;
  }

  const dpr = window.devicePixelRatio || 1;
  const renderer = new THREE.WebGLRenderer({ antialias: dpr <= 1, powerPreference: 'default' });
  renderer.setPixelRatio(Math.min(dpr, 1.5)); // requirement 12.8
  renderer.shadowMap.enabled = false; // requirement 12.10
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setSize(stage.clientWidth, stage.clientHeight);
  stage.append(renderer.domElement);

  // GPU strings for the overlay and the benchmark. WEBGL_debug_renderer_info gives the real adapter
  // (e.g. "ANGLE (Intel, Intel(R) HD Graphics 520 ...)"); without it RENDERER may be masked.
  const gpu = (() => {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    return ext
      ? { renderer: gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), vendor: gl.getParameter(ext.UNMASKED_VENDOR_WEBGL), source: 'WEBGL_debug_renderer_info' }
      : { renderer: gl.getParameter(gl.RENDERER), vendor: gl.getParameter(gl.VENDOR), source: 'RENDERER (may be masked)' };
  })();

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#4a4652');

  // Exactly one directional key light and one hemisphere fill (requirement 14.7).
  // The key is camera-relative (placeKeyLight, every frame): it sits above and to the left of the
  // viewer and grazes the side being inspected at KEY_ANGLE, so the back of the cape gets the same
  // fold shading as the front instead of only the flat hemisphere fill. The front keeps the same
  // light it had from a fixed front key, so it does not wash out.
  const hemi = new THREE.HemisphereLight('#e6e2f0', '#4a4450', 1.2);
  const key = new THREE.DirectionalLight('#fff6ec', 2.8);
  key.castShadow = false;
  scene.add(hemi, key, key.target);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(1.4, 48).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: '#6a6572', roughness: 1, metalness: 0 }),
  );
  floor.name = 'floorDisc';
  floor.position.y = -0.001; // just under the soles and hem
  scene.add(floor);

  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 50);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, TARGET_Y, 0);
  controls.enablePan = false;
  controls.minAzimuthAngle = -Infinity; // unlimited horizontal orbit
  controls.maxAzimuthAngle = Infinity;
  controls.minPolarAngle = THREE.MathUtils.degToRad(10); // 80 degrees above horizontal
  controls.maxPolarAngle = Math.PI / 2; // horizontal: camera never goes under the floor

  let dMin = 1;
  let dMax = 3;
  function fitDistances() {
    // Full body (0..1.80 m tall, ~1.4 m wide) in frame at 1x; 3x magnification at dMin.
    const halfV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const halfH = halfV * camera.aspect;
    const needV = Math.max(TARGET_Y - 0, 1.8 - TARGET_Y) * 1.08;
    const needH = 0.75 * 1.08;
    dMax = Math.max(needV / halfV, needH / halfH) + 0.25;
    dMin = dMax / ZOOM_MAX;
    controls.minDistance = distanceForZoom(ZOOM_MAX, dMin, dMax);
    controls.maxDistance = distanceForZoom(ZOOM_MIN, dMin, dMax);
  }

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const applyMotionPref = () => { controls.enableDamping = !reduceMotion.matches; };
  applyMotionPref();
  reduceMotion.addEventListener('change', applyMotionPref);

  // Render on demand: one frame per request; damping keeps requesting until it settles.
  const KEY_ANGLE = THREE.MathUtils.degToRad(45); // angle between view direction and key direction
  const _toCam = new THREE.Vector3();
  const _right = new THREE.Vector3();
  const _up = new THREE.Vector3();
  function placeKeyLight() {
    camera.updateMatrixWorld();
    _toCam.subVectors(camera.position, controls.target).normalize();
    _right.setFromMatrixColumn(camera.matrixWorld, 0);
    _up.setFromMatrixColumn(camera.matrixWorld, 1);
    // Offset toward the upper-left of the view (up weighted more so it reads as a top-left key).
    const side = _up.multiplyScalar(0.8).addScaledVector(_right, -0.6).normalize();
    const dir = _toCam.multiplyScalar(Math.cos(KEY_ANGLE)).addScaledVector(side, Math.sin(KEY_ANGLE));
    key.position.copy(controls.target).addScaledVector(dir, 4);
    key.target.position.copy(controls.target);
    key.target.updateMatrixWorld();
  }

  let frameQueued = false;
  let mixer = null;
  const frames = createFrameCounter(1000);
  let lastFrameMs = null;
  let renderCount = 0;
  let transition = null; // { fromAz, toAz, fromPolar, toPolar, distance, startedAt }
  const _offset = new THREE.Vector3();

  function stepTransition(now) {
    if (!transition) return;
    const t = Math.min(1, (now - transition.startedAt) / PRESET_DURATION_MS);
    const e = easeInOutCubic(t);
    const az = lerpAngleShortest(transition.fromAz, transition.toAz, e);
    const polar = lerp(transition.fromPolar, transition.toPolar, e);
    camera.position.setFromSphericalCoords(transition.distance, polar, az).add(controls.target);
    if (t >= 1) transition = null;
    else requestRender(); // rAF only while the transition runs
  }

  function frame(now = performance.now()) {
    frameQueued = false;
    const t0 = performance.now();
    stepTransition(now);
    controls.update(); // dispatches 'change' (and so another request) while damping moves
    placeKeyLight();
    if (mixer) mixer.update(0);
    renderer.render(scene, camera);
    lastFrameMs = performance.now() - t0;
    renderCount++;
    frames.tick(performance.now());
  }
  let benchActive = false; // while the benchmark loop runs it renders every frame itself
  function requestRender() {
    if (benchActive) return;
    if (!frameQueued) { frameQueued = true; requestAnimationFrame(frame); }
  }
  controls.addEventListener('change', requestRender);

  function resize() {
    const w = stage.clientWidth || 1;
    const h = stage.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fitDistances();
    requestRender();
  }
  window.addEventListener('resize', resize);
  resize();

  function setView(azimuthRad, zoom = ZOOM_MIN, polarRad = Math.PI / 2 - THREE.MathUtils.degToRad(8)) {
    const d = distanceForZoom(zoom, dMin, dMax);
    transition = null;
    camera.position.setFromSphericalCoords(d, polarRad, azimuthRad).add(controls.target);
    controls.update();
    requestRender();
  }
  setView(0, ZOOM_MIN, PRESET_VIEWS.front.polar);

  // Preset views (requirement 9.9): animate the shortest way round within PRESET_DURATION_MS,
  // keep the current distance (zoom), jump instantly with prefers-reduced-motion.
  const viewButtons = [...document.querySelectorAll('#views button[data-view]')];
  function markPreset(name) {
    for (const b of viewButtons) b.setAttribute('aria-pressed', String(b.dataset.view === name));
  }
  function currentSpherical() {
    _offset.subVectors(camera.position, controls.target);
    const s = new THREE.Spherical().setFromVector3(_offset);
    return { distance: s.radius, polar: s.phi, azimuth: normalizeAngle(s.theta) };
  }
  function setPreset(name) {
    const view = PRESET_VIEWS[name];
    if (!view) throw new Error(`unknown preset view ${name}`);
    // Flush damping left over from a drag: one update with damping off applies the remaining
    // delta and clears it, so it cannot nudge the camera off the preset afterwards.
    const damping = controls.enableDamping;
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = damping;
    const cur = currentSpherical();
    const distance = THREE.MathUtils.clamp(cur.distance, controls.minDistance, controls.maxDistance);
    if (reduceMotion.matches) {
      transition = null;
      camera.position.setFromSphericalCoords(distance, view.polar, view.azimuth).add(controls.target);
      controls.update();
    } else {
      transition = { fromAz: cur.azimuth, toAz: view.azimuth, fromPolar: cur.polar, toPolar: view.polar, distance, startedAt: performance.now() };
    }
    markPreset(name);
    requestRender();
    return name;
  }
  for (const b of viewButtons) b.addEventListener('click', () => setPreset(b.dataset.view));
  // A drag (or wheel zoom) takes the camera off the preset and cancels a running transition.
  controls.addEventListener('start', () => { transition = null; markPreset(null); });
  markPreset('front');

  // DOM overlay: 0 draw calls. The interval only reads counters; it never requests a render.
  const statEls = Object.fromEntries([...document.querySelectorAll('#stats [data-stat]')].map((el) => [el.dataset.stat, el]));
  function readStats() {
    const { render, memory } = renderer.info; // render.* describes the last rendered frame
    return {
      fps: frames.rate(performance.now()),
      frameMs: lastFrameMs,
      calls: render.calls,
      triangles: render.triangles,
      textures: memory.textures,
      geometries: memory.geometries,
      heap: formatHeap(performance.memory),
      renders: renderCount,
    };
  }
  function updateOverlay() {
    const s = readStats();
    statEls.fps.textContent = String(Math.round(s.fps));
    statEls.frameMs.textContent = s.frameMs == null ? 'n/a' : s.frameMs.toFixed(1);
    statEls.calls.textContent = formatCount(s.calls);
    statEls.triangles.textContent = formatCount(s.triangles);
    statEls.textures.textContent = formatCount(s.textures);
    statEls.geometries.textContent = formatCount(s.geometries);
    statEls.heap.textContent = s.heap;
  }
  statEls.gpu.textContent = String(gpu.renderer || 'n/a');
  updateOverlay();
  setInterval(updateOverlay, 500);

  const poc = {
    renderer, scene, camera, controls, avatar: null, avatarMesh: null, bodyZones: [], capeMeshes: [], clips: [], rebind: null, errors: [],
    setView, requestRender, setPreset, readStats,
    getSpherical: currentSpherical,
    get transitioning() { return transition !== null; },
    setHiddenZones(zones) {
      if (!poc.avatarMesh) throw new Error('avatar not loaded');
      const warnings = setHiddenZones(poc.avatarMesh, zones);
      for (const w of warnings) console.warn(`[3d-poc] ${w}`);
      requestRender();
      return warnings;
    },
    getHiddenZones() { return poc.avatarMesh ? getHiddenZones(poc.avatarMesh) : []; },
    renderNow() { frame(); },
    setPose(name) {
      if (!mixer) throw new Error('avatar not loaded');
      const clip = THREE.AnimationClip.findByName(poc.clips, name);
      if (!clip) throw new Error(`no clip ${name}`);
      mixer.stopAllAction();
      mixer.clipAction(clip).reset().play();
      mixer.update(0);
      poc.avatar.updateMatrixWorld(true);
      poc.pose = name;
      requestRender();
      return name;
    },
  };
  window.__poc = poc; // dev-only hook for manual and automated checks

  // Timed benchmark (?bench=N): 3 s warm-up (not measured), then N seconds of continuous rendering
  // with auto-orbit and zoom, then back to on-demand rendering. The scene is not changed.
  const benchStart = document.querySelector('#bench-start button');
  benchStart.addEventListener('click', () => {
    const url = new URL(location.href);
    url.searchParams.set('bench', '60');
    location.assign(url);
  });
  const BENCH_POLAR = PRESET_VIEWS.front.polar - THREE.MathUtils.degToRad(8); // same height as the start view
  const readHeap = () => (typeof performance.memory?.usedJSHeapSize === 'number' ? performance.memory.usedJSHeapSize : null);

  function runBenchmark(seconds) {
    const panel = document.getElementById('bench');
    const progress = document.getElementById('bench-progress');
    panel.hidden = false;
    benchStart.parentElement.hidden = true;
    progress.textContent = `Warming up (${WARMUP_MS / 1000} s, not measured). Please do not touch the mouse.`;
    benchActive = true;
    transition = null;
    controls.enabled = false; // no user input during the run
    let hidden = document.hidden;
    const onVisibility = () => { if (document.hidden) hidden = true; };
    document.addEventListener('visibilitychange', onVisibility);
    const stamps = [];
    const cpuMs = [];
    const heap = { load: LOAD_HEAP, start: null, peak: null, end: null };
    let t0 = null;
    let start = null;
    let lastProgress = 0;
    return new Promise((resolve) => {
      function benchFrame(now) {
        if (t0 === null) t0 = now;
        const elapsed = now - t0;
        const { azimuth, zoom } = orbitAt(elapsed / 1000);
        camera.position.setFromSphericalCoords(distanceForZoom(zoom, dMin, dMax), BENCH_POLAR, azimuth).add(controls.target);
        camera.lookAt(controls.target);
        const c0 = performance.now();
        placeKeyLight();
        if (mixer) mixer.update(0);
        renderer.render(scene, camera);
        const cpu = performance.now() - c0;
        lastFrameMs = cpu;
        renderCount++;
        frames.tick(performance.now());
        if (elapsed >= WARMUP_MS) {
          const h = readHeap();
          if (start === null) {
            start = now; // the first measured frame opens the window; frames after it are counted
            heap.start = h;
          } else {
            stamps.push(now);
            cpuMs.push(cpu);
          }
          if (h !== null && (heap.peak === null || h > heap.peak)) heap.peak = h;
          if (now - start >= seconds * 1000) {
            heap.end = readHeap();
            finish(now);
            return;
          }
          if (now - lastProgress > 250) {
            lastProgress = now;
            progress.textContent = `Running: ${Math.floor((now - start) / 1000)} of ${seconds} s. Please do not touch the mouse.`;
          }
        }
        requestAnimationFrame(benchFrame);
      }
      function finish(end) {
        document.removeEventListener('visibilitychange', onVisibility);
        const { render, memory, programs } = renderer.info;
        const lights = { directional: 0, hemisphere: 0, other: 0 };
        let meshes = 0;
        scene.traverse((o) => {
          if (o.isMesh) meshes++;
          if (o.isDirectionalLight) lights.directional++;
          else if (o.isHemisphereLight) lights.hemisphere++;
          else if (o.isLight) lights.other++;
        });
        const canvas = renderer.domElement;
        const result = buildBenchResult({
          seconds, warmupMs: WARMUP_MS, start, end, stamps, cpuMs,
          heap: heap.peak === null ? null : heap,
          info: { calls: render.calls, triangles: render.triangles, textures: memory.textures, geometries: memory.geometries, programs: programs?.length ?? null },
          gpu,
          env: {
            userAgent: navigator.userAgent,
            devicePixelRatio: window.devicePixelRatio || 1,
            pixelRatio: renderer.getPixelRatio(),
            canvas: { cssWidth: canvas.clientWidth, cssHeight: canvas.clientHeight, width: canvas.width, height: canvas.height },
            viewport: { width: window.innerWidth, height: window.innerHeight },
            hardwareConcurrency: navigator.hardwareConcurrency ?? null,
            deviceMemoryGB: navigator.deviceMemory ?? null,
          },
          scene: { meshes, lights, shadows: renderer.shadowMap.enabled, pose: poc.pose ?? null, hiddenZones: poc.getHiddenZones() },
          errors: poc.errors,
          hiddenDuringRun: hidden,
          timestamp: new Date().toISOString(),
          page: location.pathname + location.search,
        });
        benchActive = false;
        controls.enabled = true;
        controls.update();
        requestRender();
        poc.benchResult = result;
        showBenchResult(result);
        console.info(`[3d-poc] benchmark ${result.pass ? 'PASS' : 'FAIL'}: ${result.frames.avgFps} fps average over ${seconds} s`);
        resolve(result);
      }
      requestAnimationFrame(benchFrame);
    });
  }

  function showBenchResult(r) {
    const fmt = (v, d = 1) => (v == null ? 'n/a' : typeof v === 'number' ? (Number.isInteger(v) ? formatCount(v) : v.toFixed(d)) : String(v));
    document.getElementById('bench-progress').textContent = `Finished: ${r.durationS} s measured after a ${r.warmupS} s warm-up.`;
    const verdict = document.getElementById('bench-verdict');
    verdict.textContent = r.pass ? 'PASS' : 'FAIL';
    verdict.className = `verdict ${r.pass ? 'pass' : 'fail'}`;
    document.getElementById('bench-software').hidden = !r.environment.softwareRendering;
    const rows = [
      ...r.checks.map((c) => [c.label, fmt(c.value), c.limit, c.pass ? 'pass' : 'fail']),
      ['Frames rendered', fmt(r.frames.frames), '', ''],
      ['Frame ms p50 / p95 / p99', [r.frames.frameMs.p50, r.frames.frameMs.p95, r.frames.frameMs.p99].map((x) => fmt(x)).join(' / '), '', ''],
      ['Frame ms max', fmt(r.frames.frameMs.max), '', ''],
      ['CPU ms per frame p95', fmt(r.frames.cpuMs.p95, 2), '', ''],
      ['JS heap start / peak / end MB', r.heap.available ? [r.heap.startMB, r.heap.peakMB, r.heap.endMB].map((x) => fmt(x)).join(' / ') : 'n/a', '', ''],
      ['Textures / geometries', `${fmt(r.renderer.textures)} / ${fmt(r.renderer.geometries)}`, '', ''],
      ['Canvas (pixel ratio)', `${r.environment.canvas.width} x ${r.environment.canvas.height} (${r.environment.pixelRatio}; device ${r.environment.devicePixelRatio})`, '', ''],
      ['GPU', String(r.environment.gpu.renderer ?? 'n/a'), '', ''],
    ];
    const tbody = document.querySelector('#bench-table tbody');
    tbody.replaceChildren(...rows.map((cells) => {
      const tr = document.createElement('tr');
      cells.forEach((text, i) => {
        const td = document.createElement(i === 0 ? 'th' : 'td');
        if (i === 0) td.scope = 'row';
        if (i === 1) td.className = 'num';
        td.textContent = text;
        tr.append(td);
      });
      return tr;
    }));
    const json = JSON.stringify(r, null, 2);
    document.getElementById('bench-json').value = json;
    const status = document.getElementById('bench-copy-status');
    document.getElementById('bench-copy').onclick = async () => {
      try {
        await navigator.clipboard.writeText(json);
        status.textContent = 'JSON copied to the clipboard.';
      } catch {
        const ta = document.getElementById('bench-json');
        ta.closest('details').open = true;
        ta.select();
        status.textContent = 'Copy was blocked: the JSON is selected below, press Ctrl+C.';
      }
    };
    document.getElementById('bench-download').onclick = () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
      a.download = benchFilename(new Date(r.timestamp));
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      status.textContent = `Saved as ${a.download} (usually in your Downloads folder).`;
    };
    document.getElementById('bench-again').href = `?bench=${r.durationS}`;
    document.getElementById('bench-results').hidden = false;
  }
  poc.runBenchmark = runBenchmark;

  const loader = new GLTFLoader();
  const load = (url) => loader.loadAsync(url).then(
    (gltf) => ({ url, gltf }),
    (err) => ({ url, err }),
  );

  Promise.all([load(AVATAR_URL), load(CAPE_URL)]).then(([av, cape]) => {
    for (const r of [av, cape]) {
      if (r.err) {
        const msg = `Could not load ${r.url}: ${r.err?.message || r.err}`;
        poc.errors.push(msg);
        report(msg, true);
      }
    }

    if (av.gltf) {
      const avatar = av.gltf.scene;
      avatar.name = 'avatar';
      for (const m of skinnedMeshesOf(avatar)) m.frustumCulled = false; // posed bounds differ from rest bounds
      // 11 body zone meshes -> 1 skinned mesh, 1 draw call; zones stay hideable via the index buffer.
      const avatarMesh = mergeAvatarZones(avatar);
      scene.add(avatar);
      poc.avatar = avatar;
      poc.avatarMesh = avatarMesh;
      poc.bodyZones = [...avatarMesh.userData.bodyZones];
      poc.clips = av.gltf.animations;
      mixer = new THREE.AnimationMixer(avatar);
    }

    if (cape.gltf && av.gltf) {
      try {
        // Rebind first (by bone name, onto the avatar's bones), then merge the outer shell and rim
        // primitives: after rebinding they share one Skeleton of avatar bones and the same
        // `primary` material, which is what mergeSkinnedMeshes requires. The lining stays separate.
        const result = rebindToAvatar(cape.gltf.scene, poc.avatar);
        const primaries = result.meshes.filter((m) => m.material?.name !== 'lining');
        const others = result.meshes.filter((m) => !primaries.includes(m));
        let capeMeshes = result.meshes;
        if (primaries.length > 1) {
          const parts = primaries.map((m) => m.geometry.userData.part).filter(Boolean);
          const merged = mergeSkinnedMeshes(primaries, {
            name: primaries[0].name.replace(/_\d+$/, ''), // cape-black-floor_outer_1 -> _outer
            userData: { ...primaries[0].userData, parts },
          }).mesh;
          merged.geometry.userData = { slot: 'primary', parts };
          capeMeshes = [merged, ...others];
        }
        poc.rebind = { bonesMatched: result.bonesMatched, skeletons: result.skeletons, meshes: capeMeshes.map((m) => m.name), missing: result.missing };
        const outer = protoMaterial('velvet', 'black', 'cape-outer-velvet-black');
        const lining = protoMaterial('satin', 'crimson', 'cape-lining-satin-crimson');
        for (const m of capeMeshes) {
          const slot = m.material?.name === 'lining' ? 'lining' : 'primary';
          m.material?.dispose();
          m.material = slot === 'lining' ? lining : outer;
          m.userData.slot = slot;
          m.frustumCulled = false;
        }
        poc.capeMeshes = capeMeshes;
        console.info(`[3d-poc] rebind ok: ${result.meshes.length} cape primitives -> ${capeMeshes.length} meshes, ${result.bonesMatched} bones matched by name, missing: none`);
      } catch (err) {
        const msg = `Cape could not be attached to the avatar skeleton: ${err.message}`;
        poc.errors.push(msg);
        report(msg, true);
      }
    } else if (cape.gltf) {
      // Avatar missing: show the cape on its own armature so the page is not blank.
      scene.add(cape.gltf.scene);
      poc.capeMeshes = skinnedMeshesOf(cape.gltf.scene);
    }

    const pose = new URLSearchParams(location.search).get('pose');
    if (mixer) {
      try { poc.setPose(pose || 'stand'); } catch (err) { report(`Pose: ${err.message}`, true); }
    }
    poc.ready = true;
    requestRender();
    if (BENCH_SECONDS !== null) runBenchmark(BENCH_SECONDS);
  });
}

start();
