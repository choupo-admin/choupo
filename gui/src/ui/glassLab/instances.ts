// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Instance pools of the glass lab: ONE InstancedMesh each for bubbles, froth
 *  cells and drops (design 7).  The random numbers are a deterministic LCG, so
 *  a frame at a given clock is the same picture every run.
 */
import type * as T from "three";

type Three = typeof import("three");

export function makeRng(seed = 12345): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Froth cell radii in metres: 1.3 to 4.3 mm (design 11.2; at 0.44 mm a pixel
 *  anything smaller is noise).  `u` in [0, 1] is the height in the froth layer. */
export const FROTH_R = { min: 0.0013, max: 0.0043 } as const;

export interface FrothCell { x: number; z: number; u: number; r: number; w: number; f: number }

/** Scatter `n` froth cells over a disc of radius `radius`, avoiding discs
 *  `[x, z, r][]` (downcomers).  Dense at the liquid surface, thin on top. */
export function scatterFroth(rng: () => number, n: number, radius: number,
  avoid: ReadonlyArray<readonly [number, number, number]> = []): FrothCell[] {
  const out: FrothCell[] = [];
  let guard = 0;
  while (out.length < n && guard++ < n * 50) {
    const a = rng() * Math.PI * 2, r = radius * Math.sqrt(rng());
    const x = r * Math.cos(a), z = r * Math.sin(a);
    if (avoid.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar)) continue;
    const u = Math.pow(rng(), 1.5);
    out.push({ x, z, u, r: 0.0013 + 0.0016 * rng() + 0.0014 * u, w: rng() * Math.PI * 2, f: 2 + 5 * rng() });
  }
  return out;
}

export interface Pool {
  mesh: T.InstancedMesh;
  /** the number drawn; at most the capacity */
  setCount(n: number): void;
  set(i: number, x: number, y: number, z: number, sx: number, sy: number, sz: number): void;
  flush(): void;
  dispose(): void;
}

export function createPool(THREE: Three, geometry: T.BufferGeometry, material: T.Material, capacity: number): Pool {
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.frustumCulled = false;
  mesh.count = capacity;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
  return {
    mesh,
    setCount: (n) => { mesh.count = Math.max(0, Math.min(capacity, Math.floor(n))); },
    set(i, x, y, z, sx, sy, sz) { mesh.setMatrixAt(i, m4.compose(p.set(x, y, z), q, s.set(sx, sy, sz))); },
    flush() { mesh.instanceMatrix.needsUpdate = true; },
    dispose() { mesh.dispose(); },
  };
}
