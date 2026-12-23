// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The procedural laboratory (design 11.2, 11.3): glass is seen only by what it
 *  bends and reflects, so the room is modelled: tiled back wall, epoxy bench,
 *  plaster walls, a window, a softbox and ceiling strips (HDR MeshBasic panels
 *  that light nothing and are what PMREM sees), a retort stand with ring
 *  clamps.  No image file.  The room is the environment source; its capture
 *  needs a temporary light (a room's materials are black without one).
 *  Origin = the apparatus axis; metres.
 */
import type * as T from "three";
import { makeRng } from "./instances.js";

type Three = typeof import("three");

export interface RoomOptions {
  benchY: number;
  /** wall height above the bench, m (default 2.6); a tall apparatus raises the room */
  height?: number;
  /** a light bench top (default: dark epoxy); the EduTools scenes stand their dark steel and tints on it */
  bench?: "light";
  /** the apparatus the stand holds; omit for no stand */
  stand?: { outerRadius: number; clampYs: number[]; rodTop?: number };
}

export interface Room {
  group: T.Group;
  /** capture scene.environment from the room, then remove the capture light */
  captureEnvironment(renderer: T.WebGLRenderer, scene: T.Scene): void;
  dispose(): void;
}

/** CSS colour from a number, without writing a colour literal. */
const css = (THREE: Three, n: number) => new THREE.Color(n).getStyle();

export function buildRoom(THREE: Three, opt: RoomOptions): Room {
  const rnd = makeRng(12345);
  const { benchY } = opt;
  const group = new THREE.Group();
  const disposables: Array<{ dispose(): void }> = [];
  const keep = <D extends { dispose(): void }>(d: D) => (disposables.push(d), d);

  const tileCanvas = (): T.CanvasTexture => {
    const c = document.createElement("canvas"); c.width = c.height = 1024;
    const g = c.getContext("2d")!; const n = 4, s = 1024 / n, gr = 7;
    g.fillStyle = css(THREE, 0x9c9b96); g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = 208 + Math.floor(rnd() * 10);
      const x = i * s + gr / 2, y = j * s + gr / 2, w = s - gr;
      const lg = g.createLinearGradient(x, y, x + w, y + w);
      lg.addColorStop(0, css(THREE, ((v + 6) << 16) | ((v + 6) << 8) | (v + 3)));
      lg.addColorStop(1, css(THREE, ((v - 5) << 16) | ((v - 4) << 8) | (v - 5)));
      g.fillStyle = lg; g.beginPath(); g.roundRect(x, y, w, w, 9); g.fill();
    }
    const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
  };
  const bumpCanvas = (): T.CanvasTexture => {
    const c = document.createElement("canvas"); c.width = c.height = 512;
    const g = c.getContext("2d")!; const n = 4, s = 512 / n, gr = 4;
    g.fillStyle = css(THREE, 0x000000); g.fillRect(0, 0, 512, 512); g.fillStyle = css(THREE, 0xffffff);
    g.filter = "blur(1.5px)";
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.beginPath(); g.roundRect(i * s + gr / 2, j * s + gr / 2, s - gr, s - gr, 5); g.fill(); }
    const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  };
  const benchCanvas = (): T.CanvasTexture => {
    const c = document.createElement("canvas"); c.width = c.height = 512;
    const g = c.getContext("2d")!; const light = opt.bench === "light";
    g.fillStyle = css(THREE, light ? 0xd4d1ca : 0x4b4e52); g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 9000; i++) {
      const v = (light ? 180 : 50) + Math.floor(rnd() * 60);
      g.globalAlpha = 0.5; g.fillStyle = css(THREE, (v << 16) | (v << 8) | (v + 3)); g.fillRect(rnd() * 512, rnd() * 512, 1.5, 1.5);
    }
    const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 3); return t;
  };

  const add = (geo: T.BufferGeometry, mat: T.Material, x: number, y: number, z: number, cast = false, recv = true) => {
    keep(geo); keep(mat);
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; group.add(m); return m;
  };
  const std = (color: number, roughness: number, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const TILE = 0.4, wallW = 5, wallH = opt.height ?? 2.6, hs = wallH / 2.6;
  const tiles = tileCanvas(), bump = bumpCanvas();
  tiles.repeat.set(wallW / TILE, wallH / TILE); bump.repeat.copy(tiles.repeat);
  add(new THREE.PlaneGeometry(wallW, wallH), new THREE.MeshStandardMaterial({ map: tiles, bumpMap: bump, bumpScale: 1.2, roughness: 0.16 }),
    0, benchY + wallH / 2 - 0.02, -0.42);
  const plaster = () => std(0xe9e7e1, 0.9);
  add(new THREE.PlaneGeometry(4, wallH), plaster(), -2.2, benchY + wallH / 2, 1.2).rotation.y = Math.PI / 2;
  add(new THREE.PlaneGeometry(4, wallH), plaster(), 2.2, benchY + wallH / 2, 1.2).rotation.y = -Math.PI / 2;
  add(new THREE.PlaneGeometry(5, wallH), std(0xcfcdc8, 0.9), 0, benchY + wallH / 2, 3).rotation.y = Math.PI;
  add(new THREE.PlaneGeometry(5, 4), plaster(), 0, benchY + wallH, 1.2).rotation.x = Math.PI / 2;
  add(new THREE.PlaneGeometry(5, 4), std(0x6c6a66, 0.8), 0, benchY - 0.9, 1.2).rotation.x = -Math.PI / 2;
  add(new THREE.BoxGeometry(opt.bench === "light" ? 4.4 : 3.2, 0.04, 1.25), new THREE.MeshStandardMaterial({ map: benchCanvas(), roughness: 0.32 }), 0, benchY - 0.02, 0.2, false, true);

  const lum = (r: number, g: number, b: number) => { const m = new THREE.MeshBasicMaterial({ toneMapped: false }); m.color.setRGB(r, g, b); return m; };
  add(new THREE.PlaneGeometry(1.1, 1.5 * hs), lum(11, 12, 13.5), -2.19, benchY + 0.825 * hs, 0.75, false, false).rotation.y = Math.PI / 2;
  const mull = std(0x555555, 0.6);
  add(new THREE.BoxGeometry(0.03, 1.5 * hs, 0.04), mull, -2.17, benchY + 0.825 * hs, 0.75);
  add(new THREE.BoxGeometry(0.03, 0.04, 1.1), mull, -2.17, benchY + 0.825 * hs, 0.75);
  add(new THREE.PlaneGeometry(0.45, 1.3 * hs), lum(7, 6.6, 6), 1.5, benchY + 0.725 * hs, 2.2, false, false).lookAt(0, benchY + 0.725 * hs, 0);
  for (const x of [-0.7, 0.9]) add(new THREE.PlaneGeometry(0.16, 1.5), lum(9, 9, 8.6), x, benchY + wallH - 0.01, 0.9, false, false).rotation.x = Math.PI / 2;

  if (opt.stand) {
    const RO = opt.stand.outerRadius;
    const steel = std(0xc9ccd0, 0.22, 1), iron = std(0x1d2a3a, 0.45, 0.2), cork = std(0x9a6b3f, 0.85);
    const rx = 0.105, rz = -0.085;
    add(new THREE.BoxGeometry(0.30, 0.014, 0.20), iron, 0.03, benchY + 0.007, -0.03, true);
    const rodH = (opt.stand.rodTop ?? benchY + 0.66) - benchY;
    add(new THREE.CylinderGeometry(0.006, 0.006, rodH, 24), steel, rx, benchY + rodH / 2, rz, true);
    for (const y of opt.stand.clampYs) {
      add(new THREE.BoxGeometry(0.026, 0.026, 0.026), steel, rx, y, rz, true);
      add(new THREE.CylinderGeometry(0.007, 0.007, 0.03, 16), steel, rx + 0.026, y, rz, true).rotation.z = Math.PI / 2;
      const len = Math.hypot(rx, rz) - RO - 0.004;
      const arm = add(new THREE.CylinderGeometry(0.004, 0.004, len, 16), steel, rx - rx * 0.5 * len / Math.hypot(rx, rz), y, rz - rz * 0.5 * len / Math.hypot(rx, rz), true);
      arm.rotation.z = Math.PI / 2; arm.rotation.y = Math.atan2(rz, -rx) + Math.PI;
      add(new THREE.TorusGeometry(RO + 0.0065, 0.0035, 12, 64), steel, 0, y, 0, true).rotation.x = Math.PI / 2;
      add(new THREE.TorusGeometry(RO + 0.0018, 0.0018, 8, 64), cork, 0, y, 0, false).rotation.x = Math.PI / 2;
    }
  }

  return {
    group,
    captureEnvironment(renderer, scene) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      const cap = new THREE.HemisphereLight(0xffffff, 0x8a8880, 2.2);
      scene.add(cap);
      const rt = pmrem.fromScene(scene, 0, 0.05, 20);
      scene.environment = rt.texture;
      scene.remove(cap);
      scene.environmentIntensity = 0.75;
      pmrem.dispose();
    },
    dispose() { disposables.forEach((d) => d.dispose()); },
  };
}
