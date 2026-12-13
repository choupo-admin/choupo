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

// ---------------------------------------------------------------- packed bed (C705)

/** Close-packed layer: one particle occupies 0.866 d^2 of the wall (hexagonal pitch). */
export const WALL_PACKING = 0.866;
/** A grain smaller than this is below the resolution of the picture (0.2 mm is a third
 *  of a pixel in a 900 px view of a 0.5 m bed): always the skin, never instances. */
export const GRAIN_LIMIT_MM = 0.5;

/** Particles of the wall layer, whole bore: pi D L / (0.866 d^2) (all in metres). */
export function wallLayerCount(boreD: number, bedL: number, d: number): number {
  return Math.round(Math.PI * boreD * bedL / (WALL_PACKING * d * d));
}

/** Particles of the camera-facing half, the ones drawn. */
export function visibleWallCount(boreD: number, bedL: number, d: number): number {
  return Math.ceil(wallLayerCount(boreD, bedL, d) / 2);
}

export type PackingDrawing = { kind: "instances" | "skin"; count: number; reason: string };

/** Instances while the half layer fits the tier's cap and the grain is resolvable; else the skin. */
export function packingDrawing(count: number, cap: number, d_mm: number): PackingDrawing {
  if (d_mm < GRAIN_LIMIT_MM) return { kind: "skin", count, reason: "grains below the resolution of the picture" };
  if (count > cap) return { kind: "skin", count, reason: "more particles than the picture can draw one by one" };
  return { kind: "instances", count, reason: "every particle of the wall layer is drawn" };
}

export interface WallParticle { theta: number; y: number; jr: number; rx: number; ry: number; rz: number }

/** Scatter the camera-facing half of the wall layer: hexagonal rows of pitch d, jittered, `n`
 *  particles exactly.  theta in (-pi/2, pi/2) about +z, y from 0 to bedL.  Pure. */
export function scatterWallLayer(rng: () => number, n: number, bedL: number, d: number): WallParticle[] {
  const rows = Math.max(1, Math.round(bedL / (WALL_PACKING * d)));
  const perRow = Math.ceil(n / rows);
  const out: WallParticle[] = [];
  for (let k = 0; k < n; k++) {
    const row = k % rows, i = Math.floor(k / rows);
    const u = (i + (row & 1) * 0.5 + 0.5 + 0.35 * (rng() - 0.5)) / perRow;
    const th = (Math.min(0.999, Math.max(0.001, u)) - 0.5) * Math.PI;
    out.push({
      theta: th, y: (row + 0.5 + 0.3 * (rng() - 0.5)) * bedL / rows, jr: 0.25 * rng() * d,
      rx: rng() * Math.PI, ry: rng() * Math.PI, rz: rng() * Math.PI,
    });
  }
  return out;
}

export interface SkinDisc { x: number; y: number; r: number; shade: number }

/** Discs of one skin tile (cells x cells, unit square): one disc per cell at the true pitch,
 *  centre and radius jittered.  Pure; `skinTexture` paints them. */
export function skinDiscs(rng: () => number, cells: number): SkinDisc[] {
  const out: SkinDisc[] = [];
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    out.push({
      x: (i + (j & 1) * 0.5 + 0.5 + 0.2 * (rng() - 0.5)) / cells,
      y: (j + 0.5 + 0.2 * (rng() - 0.5)) / cells,
      r: (0.46 + 0.06 * rng()) / cells * 1.05, shade: 0.55 + 0.45 * rng(),
    });
  }
  return out;
}

const hex = (n: number): string => `#${n.toString(16).padStart(6, "0")}`;

/** Paint a skin tile on a canvas (no DOM beyond what `canvas` offers). */
export function paintSkin(canvas: { width: number; height: number; getContext(id: "2d"): CanvasRenderingContext2D | null },
  discs: readonly SkinDisc[]): void {
  const g = canvas.getContext("2d");
  if (!g) return;
  const W = canvas.width, H = canvas.height;
  g.fillStyle = hex(0x14110d); g.fillRect(0, 0, W, H);
  for (const d of discs) {
    const v = Math.round(255 * d.shade);
    g.fillStyle = hex((v << 16) | (v << 8) | v);
    g.beginPath(); g.arc(d.x * W, d.y * H, d.r * W, 0, Math.PI * 2); g.fill();
  }
}
