// Development-only helpers for dev/3d-poc.html (task 1.4). Not part of the app bundle.
// Kept free of DOM and WebGL so the logic can run under Node tests.
import { BufferAttribute, BufferGeometry, Skeleton, SkinnedMesh } from 'three';

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 3;

export const clampZoom = (z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Number.isFinite(z) ? z : ZOOM_MIN));

/** design.md "Camera zoom mapping": dMax at 1x, dMin at 3x, monotonically decreasing. */
export function distanceForZoom(zoom, dMin, dMax) {
  const z = clampZoom(zoom);
  return dMax - ((z - ZOOM_MIN) / (ZOOM_MAX - ZOOM_MIN)) * (dMax - dMin);
}

/** Collect every SkinnedMesh under `root`. */
export function skinnedMeshesOf(root) {
  const out = [];
  root.traverse((o) => { if (o.isSkinnedMesh) out.push(o); });
  return out;
}

/** Map bone name -> Bone for the avatar skeleton (taken from its first skinned mesh). */
export function boneMapOf(avatarRoot) {
  const map = new Map();
  for (const mesh of skinnedMeshesOf(avatarRoot)) {
    for (const bone of mesh.skeleton.bones) if (!map.has(bone.name)) map.set(bone.name, bone);
  }
  return map;
}

/**
 * Rebind garment skinned meshes to the avatar's bones by joint name.
 * For each garment mesh: build a Skeleton from the avatar bones in the garment's joint order,
 * reuse the garment's inverse bind matrices, bind with the garment's bind matrix, and move the
 * mesh under `avatarRoot` (keeping its world transform). The garment's own armature is left
 * behind in `garmentRoot`, which the caller drops.
 * Throws (before changing anything) if any joint name is missing on the avatar.
 * @returns {{ meshes: import('three').SkinnedMesh[], bonesMatched: number, skeletons: number, missing: string[] }}
 */
export function rebindToAvatar(garmentRoot, avatarRoot) {
  const bones = boneMapOf(avatarRoot);
  const meshes = skinnedMeshesOf(garmentRoot);
  const missing = new Set();
  for (const mesh of meshes) {
    for (const b of mesh.skeleton.bones) if (!bones.has(b.name)) missing.add(b.name);
  }
  if (meshes.length === 0) throw new Error('rebind: garment has no skinned meshes');
  if (missing.size) throw new Error(`rebind: avatar lacks bones ${[...missing].join(', ')}`);

  garmentRoot.updateMatrixWorld(true);
  avatarRoot.updateMatrixWorld(true);
  let bonesMatched = 0;
  // GLTFLoader gives each primitive its own Skeleton even for one glTF skin. Meshes with the same
  // joints and inverse bind matrices share one new Skeleton (one bone texture upload per frame).
  const shared = [];
  const sameSkin = (a, b) => a.bones.length === b.bones.length
    && a.bones.every((x, i) => x.name === b.bones[i].name && x.isBone === b.bones[i].isBone)
    && a.boneInverses.every((m, i) => m.equals(b.boneInverses[i]));
  for (const mesh of meshes) {
    const old = mesh.skeleton;
    let entry = shared.find((e) => sameSkin(e.old, old));
    if (!entry) {
      entry = { old, skeleton: new Skeleton(old.bones.map((b) => bones.get(b.name)), old.boneInverses.map((m) => m.clone())) };
      shared.push(entry);
    }
    const { skeleton } = entry;
    bonesMatched = Math.max(bonesMatched, skeleton.bones.length);
    const world = mesh.matrixWorld.clone();
    mesh.removeFromParent();
    // Keep the world transform: local = inverse(avatarRoot.world) * world.
    mesh.matrix.copy(avatarRoot.matrixWorld).invert().multiply(world);
    mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
    avatarRoot.add(mesh);
    mesh.bind(skeleton, mesh.bindMatrix);
    if (old !== entry.old) old.dispose();
  }
  for (const e of shared) e.old.dispose();
  avatarRoot.updateMatrixWorld(true);
  return { meshes, bonesMatched, skeletons: shared.length, missing: [] };
}

// ---------------------------------------------------------------------------------------------
// Runtime merging (task 1.4 correction A): fewer draw calls without changing the approved GLBs.
// ---------------------------------------------------------------------------------------------

const MERGED_ATTRIBUTES = ['position', 'normal', 'skinIndex', 'skinWeight', 'uv'];
/** Full (unhidden) index array per merged mesh; kept out of userData so clone/toJSON stay cheap. */
const fullIndexOf = new WeakMap();

/** Copy one attribute's values (plain or interleaved) into `target` starting at vertex `at`. */
function copyAttribute(attr, target, at) {
  const n = attr.itemSize;
  if (attr.isInterleavedBufferAttribute) {
    const { array, stride } = attr.data;
    for (let i = 0; i < attr.count; i++) {
      for (let c = 0; c < n; c++) target[(at + i) * n + c] = array[i * stride + attr.offset + c];
    }
  } else {
    target.set(attr.array.subarray(0, attr.count * n), at * n);
  }
}

/**
 * Merge skinned meshes that share one material and one skin (same bone objects in the same order,
 * same inverse bind matrices, same bind matrix and world transform) into ONE SkinnedMesh with ONE
 * index buffer and no geometry groups, so it renders in a single draw call.
 * The merged mesh replaces the first source mesh in its parent; the sources are removed and their
 * geometries and old Skeleton objects disposed (bones are never touched).
 * @param {import('three').SkinnedMesh[]} meshes
 * @param {{ name?: string, userData?: object }} [opts] userData defaults to a copy of the first mesh's.
 * @returns {{ mesh: import('three').SkinnedMesh, ranges: { start: number, count: number }[] }}
 *   ranges[i] is the slice of the merged index array (in index elements) that came from meshes[i].
 */
export function mergeSkinnedMeshes(meshes, opts = {}) {
  if (!meshes.length) throw new Error('merge: no meshes given');
  const [first] = meshes;
  for (const m of meshes) {
    if (!m.isSkinnedMesh) throw new Error(`merge: ${m.name} is not a SkinnedMesh`);
    if (m.material !== first.material) throw new Error(`merge: ${m.name} uses a different material than ${first.name}`);
    const a = first.skeleton;
    const b = m.skeleton;
    if (a.bones.length !== b.bones.length || a.bones.some((bone, i) => bone !== b.bones[i])) {
      throw new Error(`merge: ${m.name} does not use the same bones as ${first.name}`);
    }
    if (a.boneInverses.some((inv, i) => !inv.equals(b.boneInverses[i]))) {
      throw new Error(`merge: ${m.name} has different inverse bind matrices than ${first.name}`);
    }
    if (!m.bindMatrix.equals(first.bindMatrix)) throw new Error(`merge: ${m.name} has a different bind matrix`);
    m.updateWorldMatrix(true, false);
    if (!m.matrixWorld.equals(first.matrixWorld)) throw new Error(`merge: ${m.name} has a different world transform`);
  }
  const names = MERGED_ATTRIBUTES.filter((k) => meshes.every((m) => m.geometry.attributes[k]));
  for (const k of ['position', 'skinIndex', 'skinWeight']) {
    if (!names.includes(k)) throw new Error(`merge: not every mesh has a ${k} attribute`);
  }

  const vertexCount = meshes.reduce((s, m) => s + m.geometry.attributes.position.count, 0);
  const indexCount = meshes.reduce((s, m) => s + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count), 0);
  const geometry = new BufferGeometry();
  for (const k of names) {
    const ref = first.geometry.attributes[k];
    const Ctor = (ref.isInterleavedBufferAttribute ? ref.data.array : ref.array).constructor;
    const out = new Ctor(vertexCount * ref.itemSize);
    let at = 0;
    for (const m of meshes) {
      const attr = m.geometry.attributes[k];
      if (attr.itemSize !== ref.itemSize || attr.normalized !== ref.normalized) throw new Error(`merge: ${k} layout differs in ${m.name}`);
      copyAttribute(attr, out, at);
      at += attr.count;
    }
    geometry.setAttribute(k, new BufferAttribute(out, ref.itemSize, ref.normalized));
  }
  const index = new (vertexCount > 65535 ? Uint32Array : Uint16Array)(indexCount);
  const ranges = [];
  let base = 0;
  let pos = 0;
  for (const m of meshes) {
    const src = m.geometry.index;
    const n = src ? src.count : m.geometry.attributes.position.count;
    for (let i = 0; i < n; i++) index[pos + i] = base + (src ? src.getX(i) : i);
    ranges.push({ start: pos, count: n });
    pos += n;
    base += m.geometry.attributes.position.count;
  }
  geometry.setIndex(new BufferAttribute(index, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();

  const skeleton = new Skeleton(first.skeleton.bones.slice(), first.skeleton.boneInverses.map((m) => m.clone()));
  const mesh = new SkinnedMesh(geometry, first.material);
  mesh.name = opts.name ?? first.name;
  mesh.userData = structuredClone(opts.userData ?? first.userData);
  mesh.frustumCulled = first.frustumCulled;
  const parent = first.parent;
  mesh.matrix.copy(first.matrix);
  mesh.matrix.decompose(mesh.position, mesh.quaternion, mesh.scale);
  if (parent) parent.add(mesh);
  mesh.bind(skeleton, first.bindMatrix.clone());

  const oldSkeletons = new Set(meshes.map((m) => m.skeleton));
  for (const m of meshes) {
    m.removeFromParent();
    m.geometry.dispose();
  }
  for (const s of oldSkeletons) s.dispose(); // frees bone textures only; bones stay in the tree
  if (parent) parent.updateMatrixWorld(true);
  return { mesh, ranges };
}

/**
 * Merge every `body_<zone>` SkinnedMesh (userData.bodyZone) under `avatarRoot` into one mesh.
 * userData.zones[zone] = { start, count, triangles } (slice of the full index array, in index
 * elements), userData.bodyZones = zone names in merge order, userData.hiddenZones = [].
 */
export function mergeAvatarZones(avatarRoot, name = 'avatarBody') {
  const zoneMeshes = skinnedMeshesOf(avatarRoot).filter((m) => typeof m.userData.bodyZone === 'string');
  if (!zoneMeshes.length) throw new Error('mergeAvatarZones: no body zone meshes found');
  const bodyZones = zoneMeshes.map((m) => m.userData.bodyZone);
  if (new Set(bodyZones).size !== bodyZones.length) throw new Error('mergeAvatarZones: duplicate body zone names');
  const { mesh, ranges } = mergeSkinnedMeshes(zoneMeshes, { name, userData: {} });
  const zones = {};
  bodyZones.forEach((z, i) => { zones[z] = { ...ranges[i], triangles: ranges[i].count / 3 }; });
  mesh.userData = { bodyZones, zones, hiddenZones: [] };
  fullIndexOf.set(mesh, mesh.geometry.index.array.slice());
  return mesh;
}

/**
 * Hide body zones on a merged avatar mesh while keeping one draw call: the visible zones' original
 * index ranges are packed at the front of the single index buffer and drawRange covers only them.
 * Unknown zone names are ignored and reported (requirement 3.7).
 * @returns {string[]} warnings, one per unknown zone name
 */
export function setHiddenZones(mesh, zones = []) {
  const full = fullIndexOf.get(mesh);
  if (!full) throw new Error('setHiddenZones: mesh was not produced by mergeAvatarZones');
  const { bodyZones, zones: ranges } = mesh.userData;
  const warnings = [];
  const hidden = new Set();
  for (const z of zones) {
    if (bodyZones.includes(z)) hidden.add(z);
    else warnings.push(`Unknown body zone "${z}" ignored`);
  }
  const index = mesh.geometry.index;
  let pos = 0;
  const pack = (z) => {
    const { start, count } = ranges[z];
    index.array.set(full.subarray(start, start + count), pos);
    pos += count;
  };
  const visible = bodyZones.filter((z) => !hidden.has(z));
  visible.forEach(pack);
  const visibleCount = pos;
  bodyZones.filter((z) => hidden.has(z)).forEach(pack); // keep the buffer complete, just not drawn
  index.needsUpdate = true;
  mesh.geometry.setDrawRange(0, visibleCount);
  mesh.userData.hiddenZones = bodyZones.filter((z) => hidden.has(z));
  return warnings;
}

export const getHiddenZones = (mesh) => [...(mesh.userData.hiddenZones ?? [])];
