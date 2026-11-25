// Shared constants for the PoC cape: generator, verifier and tests use the same values.
export const CAPE = {
  assetId: 'cape-black-floor',
  file: 'public/assets/3d/garments/cape-black-floor.glb', // design.md: assets in public/assets/3d/
  avatarFile: 'public/assets/models/avatar.glb',
  outerMesh: 'cape-black-floor_outer',
  liningMesh: 'cape-black-floor_lining',
  thickness: 0.0035, // outer shell to lining (edge thickness), metres
  layerOffsetPerLayer: 0.004, // design.md Layering: 4 mm per taxonomy layer
  hemY: 0.01, // hem height above the floor
  // Shoulder and neck attachment region (rest pose): vertices at or above this height may
  // rest on the body. Everywhere else the cape must clear the body by `minClearance`.
  contactRegion: { minY: 1.4 },
};

// Limits from requirements 4.x, 6.3, 6.9, 14.2, 14.8, 14.9.
export const LIMITS = {
  minEdgeThickness: 0.002,
  minClearance: 0.003,
  maxPenetration: 0.003,
  hemMin: 0,
  hemMax: 0.02,
  maxTriangles: 40000,
  maxBytes: 3_000_000, // 3 MB, decimal (stricter than MiB)
  minExtent: 0.001,
};
