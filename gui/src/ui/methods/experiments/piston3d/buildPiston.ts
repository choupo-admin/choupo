// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The scene of the glass adiabatic piston (C679 P1), built from the glass lab
 *  kit: a thick-walled borosilicate cylinder on a steel plate, a steel piston
 *  with a PTFE seal and a platform on a rod, lots of weights waiting on a
 *  shelf, a dial pressure gauge and a liquid-in-glass thermometer.  The
 *  schematic is its own flat drawing (smooth ribbons, labels, the external
 *  pressure against volume in a small inset).
 *
 *  ENGINE (sceneParams.ts): T, P, v of each resting state.  ILLUSTRATIVE: the
 *  motion between two rests, the fall of a lot, the sand, the drawing scale.
 *  The kit tweens between the engine's states; nothing is simulated.
 *  TODO(onWeightLanded): `opts.onWeightLanded(lot)` fires when a lot lands on
 *  the platform, the hook for the thud of the sound module.
 */
import type * as T from "three";
import type { Kit, KitScene } from "../../../glassLab/mountGlassLab.js";
import type { RoomOptions } from "../../../glassLab/room.js";
import { ease } from "../../../glassLab/tween.js";
import { rect, stroke, verticalArrow, type Pt } from "../../glassColumn3d/schematicShapes.js";
import {
  DRAW, T_RANGE, fmt, gasHeight, gasTintPosition, gaugeAngle, lotThickness, pistonY,
  platformTop, thermoFraction, type PistonPlan, type PistonSceneState,
} from "./sceneParams.js";

const RI = DRAW.ri, RO = DRAW.ri + DRAW.wall;
const SCHEM_Z = 0.25;
const SHELF_Z = -0.085;
/** the schematic is straight-on at this distance: its group is scaled to cancel the perspective of its plane */
export const SCHEM_CAMERA = { position: [0, 0.31, 1.85] as [number, number, number], target: [0, 0.31, 0] as [number, number, number], fov: 22, far: 30 };
const SCHEM_K = (SCHEM_CAMERA.position[2] - SCHEM_Z) / SCHEM_CAMERA.position[2];
const GAUGE = { x: -0.17, y: 0.3, r: 0.055 };
const THERMO = { x: -0.29, tx: -0.0225, bulbY: 0.12, len: 0.2 };
const css = (T3: typeof import("three"), n: number) => new T3.Color(n).getStyle();
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (x: number) => ease(Math.min(1, Math.max(0, x)));

export interface BuildOptions { onWeightLanded?: (lot: number) => void }

export function pistonRoom(): RoomOptions {
  return { benchY: 0, height: 2.0, stand: { outerRadius: RO, clampYs: [0.11], rodTop: 0.64 } };
}
export const PISTON_CAMERA = { position: [0.5, 0.4, 1.85] as [number, number, number], target: [0.0, 0.31, 0] as [number, number, number], fov: 22, far: 30 };
export const PISTON_LIGHT = { position: [-1.3, 1.3, 1.5] as [number, number, number], target: [0, 0.3, 0] as [number, number, number], extent: 0.75 };

export function makeBuildPiston(plan: PistonPlan, opts: BuildOptions = {}) {
  return (kit: Kit): KitScene<PistonSceneState> => buildPiston(kit, plan, opts);
}

function buildPiston(kit: Kit, plan: PistonPlan, opts: BuildOptions): KitScene<PistonSceneState> {
  const { THREE: T3, materials: M } = kit;
  const disposables: Array<{ dispose(): void }> = [];
  const keep = <X extends { dispose(): void }>(x: X) => (disposables.push(x), x);
  const sceneObjs: T.Object3D[] = [];
  const addOpaque = <O extends T.Object3D>(o: O): O => { kit.scene.add(o); sceneObjs.push(o); return o; };
  const v2 = (r: number, y: number) => new T3.Vector2(r, y);
  const steel = M.steel(), ptfe = M.ptfe();
  const thick = lotThickness(plan);
  const mesh = (g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0, shadow = true) => {
    const o = new T3.Mesh(keep(g), m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o;
  };

  // ------------------------------------------------ the cylinder: a thick glass tube on a steel plate
  const yb = DRAW.baseY, yTop = DRAW.rimY, yF = DRAW.floorY;
  addOpaque(mesh(new T3.CylinderGeometry(0.075, 0.08, yb, 64), steel, 0, yb / 2, 0));
  const prof = [v2(0.0001, yb + 0.002), v2(RO - 0.006, yb + 0.002), v2(RO - 0.002, yb + 0.006), v2(RO, yb + 0.012), v2(RO, yTop - 0.004),
    v2(RO - 0.0015, yTop), v2(RI + 0.0015, yTop), v2(RI, yTop - 0.003), v2(RI, yF + 0.004), v2(RI - 0.003, yF), v2(0.0001, yF)];
  const wall = kit.see(new T3.Mesh(keep(new T3.LatheGeometry(prof, 96)), M.glassSkin("wall")), 10);
  wall.castShadow = false; kit.pickable(wall, "gas");

  // ------------------------------------------------ the gas: the one transmissive body, tinted by T
  const gasMat = M.liquid({ tint: kit.ramp(0.1) });
  gasMat.ior = 1.02;
  const gas = new T3.Mesh(keep(new T3.CylinderGeometry(RI - 0.0004, RI - 0.0004, 1, 64)), gasMat);
  kit.see(gas, 3); kit.pickable(gas, "gas");

  // ------------------------------------------------ the piston, its seal, the rod and the platform (one group)
  const mov = new T3.Group(); addOpaque(mov);
  const pist = mesh(new T3.CylinderGeometry(RI - 0.0012, RI - 0.0012, DRAW.pistonH, 64), steel, 0, DRAW.pistonH / 2, 0);
  const seal = mesh(new T3.CylinderGeometry(RI - 0.0003, RI - 0.0003, 0.006, 64), ptfe, 0, 0.005, 0);
  const rod = mesh(new T3.CylinderGeometry(0.005, 0.005, DRAW.rod + 0.01, 24), steel, 0, DRAW.pistonH + DRAW.rod / 2, 0);
  const plat = mesh(new T3.CylinderGeometry(0.056, 0.056, DRAW.platformH, 64), steel, 0, DRAW.pistonH + DRAW.rod + DRAW.platformH / 2, 0);
  mov.add(pist, seal, rod, plat);
  kit.pickable(pist, "piston"); kit.pickable(plat, "piston");

  // ------------------------------------------------ the shelf with the lots waiting, and the lots
  //  the shelf hangs from the retort stand's rod (room.ts: x 0.105, z -0.085) on a clamped arm
  addOpaque(mesh(new T3.CylinderGeometry(0.052, 0.052, 0.008, 48), steel, DRAW.shelfX, DRAW.shelfY - 0.004, SHELF_Z));
  const arm = mesh(new T3.CylinderGeometry(0.004, 0.004, DRAW.shelfX - 0.105, 16), steel, (DRAW.shelfX + 0.105) / 2, DRAW.shelfY - 0.012, SHELF_Z);
  arm.rotation.z = Math.PI / 2; addOpaque(arm);
  addOpaque(mesh(new T3.BoxGeometry(0.026, 0.026, 0.026), steel, 0.105, DRAW.shelfY - 0.012, SHELF_Z));
  const brass = keep(new T3.MeshStandardMaterial({ color: 0x8a8d92, roughness: 0.3, metalness: 1 }));
  const weights: T.Mesh[] = [];
  if (!plan.sand) for (let j = 0; j < plan.lots; j++) {
    const w = mesh(new T3.CylinderGeometry(DRAW.weightR, DRAW.weightR, thick[j]!, 56), brass);
    const knob = mesh(new T3.CylinderGeometry(0.007, 0.007, 0.006, 20), brass, 0, thick[j]! / 2 + 0.003, 0); w.add(knob);
    addOpaque(w); weights.push(w);
  }
  const sandMat = keep(new T3.MeshStandardMaterial({ color: 0xc9b48a, roughness: 0.95 }));
  const heapGeo = keep(new T3.ConeGeometry(0.045, 0.034, 40, 1)); heapGeo.translate(0, 0.017, 0);
  const heapPlat = new T3.Mesh(heapGeo, sandMat), heapShelf = new T3.Mesh(heapGeo, sandMat);
  heapPlat.castShadow = heapShelf.castShadow = true;
  if (plan.sand) { addOpaque(heapPlat); addOpaque(heapShelf); heapShelf.position.set(DRAW.shelfX, DRAW.shelfY, SHELF_Z); }

  // ------------------------------------------------ pressure gauge: dial face on a canvas, glass cover, needle
  addOpaque(mesh(new T3.CylinderGeometry(0.006, 0.006, GAUGE.y, 20), steel, GAUGE.x, GAUGE.y / 2, 0.0));
  addOpaque(mesh(new T3.CylinderGeometry(0.05, 0.05, 0.012, 40), steel, GAUGE.x, 0.006, 0.0));
  const housing = mesh(new T3.CylinderGeometry(GAUGE.r + 0.004, GAUGE.r + 0.004, 0.03, 64), steel, GAUGE.x, GAUGE.y, 0.0);
  housing.rotation.x = Math.PI / 2; addOpaque(housing); kit.pickable(housing, "gauge");
  const dial = document.createElement("canvas"); dial.width = dial.height = 512;
  {
    const g = dial.getContext("2d")!, c = 256;
    g.fillStyle = css(T3, 0xf4f2ec); g.fillRect(0, 0, 512, 512);
    g.strokeStyle = css(T3, 0x1b2430); g.fillStyle = css(T3, 0x1b2430); g.textAlign = "center"; g.textBaseline = "middle";
    for (let b = 0; b <= 12; b++) {
      const a = gaugeAngle(b * 1e5), sx = Math.sin(a), sy = -Math.cos(a), major = b % 2 === 0;
      g.lineWidth = major ? 6 : 3; g.beginPath(); g.moveTo(c + sx * 218, c + sy * 218); g.lineTo(c + sx * (major ? 178 : 194), c + sy * (major ? 178 : 194)); g.stroke();
      if (major) { g.font = "700 46px system-ui, sans-serif"; g.fillText(String(b), c + sx * 136, c + sy * 136); }
    }
    g.font = "700 40px system-ui, sans-serif"; g.fillText("bar", c, c + 105);
    g.font = "500 28px system-ui, sans-serif"; g.fillText("P of the gas", c, c + 150);
  }
  const dialTex = keep(new T3.CanvasTexture(dial)); dialTex.colorSpace = T3.SRGBColorSpace; dialTex.anisotropy = 8;
  addOpaque(mesh(new T3.CircleGeometry(GAUGE.r, 64), keep(new T3.MeshBasicMaterial({ map: dialTex, toneMapped: false })), GAUGE.x, GAUGE.y, 0.0155, false));
  const needleGeo = keep(new T3.BoxGeometry(0.003, 0.046, 0.0015)); needleGeo.translate(0, 0.016, 0);
  const needle = mesh(needleGeo, keep(new T3.MeshBasicMaterial({ color: 0xc0392b, toneMapped: false })), GAUGE.x, GAUGE.y, 0.0175, false); addOpaque(needle);
  addOpaque(mesh(new T3.CylinderGeometry(0.0045, 0.0045, 0.004, 20), steel, GAUGE.x, GAUGE.y, 0.0185, false)).rotation.x = Math.PI / 2;
  const cover = kit.see(new T3.Mesh(keep(new T3.CircleGeometry(GAUGE.r + 0.002, 64)), M.glassSkin("tube")), 12);
  cover.position.set(GAUGE.x, GAUGE.y, 0.021);

  // ------------------------------------------------ thermometer: board with a scale, glass tube, liquid column
  const board = new T3.Mesh(keep(new T3.BoxGeometry(0.07, 0.26, 0.006)), keep(new T3.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.6 })));
  board.position.set(THERMO.x, THERMO.bulbY + 0.1, -0.012); board.castShadow = true; addOpaque(board);
  const sc = document.createElement("canvas"); sc.width = 140; sc.height = 520;
  {
    const g = sc.getContext("2d")!; g.fillStyle = css(T3, 0xf0eee8); g.fillRect(0, 0, 140, 520);
    g.strokeStyle = css(T3, 0x1b2430); g.fillStyle = css(T3, 0x1b2430); g.textBaseline = "middle";
    for (let t = T_RANGE.lo; t <= T_RANGE.hi; t += 100) {
      const y = 520 * (1 - ((THERMO.bulbY + 0.01 + thermoFraction(t) * THERMO.len) - (THERMO.bulbY + 0.1 - 0.13)) / 0.26);
      const major = (t - T_RANGE.lo) % 200 === 0; g.lineWidth = major ? 3 : 2;
      g.beginPath(); g.moveTo(44, y); g.lineTo(major ? 66 : 58, y); g.stroke();
      if (major) { g.font = "700 24px system-ui, sans-serif"; g.textAlign = "left"; g.fillText(String(t), 72, y); }
    }
    g.font = "700 24px system-ui, sans-serif"; g.textAlign = "center"; g.fillText("K", 70, 22);
  }
  const scTex = keep(new T3.CanvasTexture(sc)); scTex.colorSpace = T3.SRGBColorSpace; scTex.anisotropy = 8;
  addOpaque(mesh(new T3.PlaneGeometry(0.07, 0.26), keep(new T3.MeshBasicMaterial({ map: scTex, toneMapped: false })), THERMO.x, THERMO.bulbY + 0.1, -0.0088, false));
  addOpaque(mesh(new T3.CylinderGeometry(0.006, 0.006, THERMO.bulbY, 20), steel, THERMO.x, THERMO.bulbY / 2, -0.016));
  addOpaque(mesh(new T3.CylinderGeometry(0.04, 0.04, 0.012, 40), steel, THERMO.x, 0.006, -0.016));
  const tube = kit.see(new T3.Mesh(keep(new T3.CylinderGeometry(0.0065, 0.0065, THERMO.len + 0.03, 20)), M.glassSkin("tube")), 12);
  tube.position.set(THERMO.x + THERMO.tx, THERMO.bulbY + 0.015 + THERMO.len / 2, 0.0); kit.pickable(tube, "thermometer");
  const bulb = kit.see(new T3.Mesh(keep(new T3.SphereGeometry(0.0125, 24, 16)), M.glassSkin("tube")), 12); bulb.position.set(THERMO.x + THERMO.tx, THERMO.bulbY, 0.0);
  const fluid = keep(new T3.MeshStandardMaterial({ color: 0xb3202a, roughness: 0.25, emissive: 0x3a0608 }));
  addOpaque(mesh(new T3.SphereGeometry(0.0095, 24, 16), fluid, THERMO.x + THERMO.tx, THERMO.bulbY, 0.0, false));
  const column = mesh(new T3.CylinderGeometry(0.0033, 0.0033, 1, 16), fluid, THERMO.x + THERMO.tx, THERMO.bulbY, 0.0, false); addOpaque(column);

  // ------------------------------------------------ the schematic: its own flat drawing
  const sch = buildSchematic(kit, plan, disposables);

  let landed = 0, lastTint = -1;
  return {
    update(s) {
      const yp = pistonY(s.v, s.vmax), h = gasHeight(s.v, s.vmax);
      gas.scale.set(1, Math.max(1e-4, h), 1); gas.position.set(0, DRAW.floorY + h / 2, 0);
      mov.position.y = yp;
      const tintX = gasTintPosition(s.T);
      if (Math.abs(tintX - lastTint) > 1e-4) {
        (gasMat.userData.tint as T.Color).copy(kit.ramp(tintX)); gasMat.emissive.copy(kit.ramp(tintX)).multiplyScalar(0.12); M.setWeights(M.weights()); lastTint = tintX;
      }
      // lots: waiting on the shelf, falling, or stacked on the platform
      const plTop = platformTop(yp);
      const cum = (n: number) => thick.slice(0, n).reduce((a, b) => a + b, 0);
      weights.forEach((w, j) => {
        const u = Math.min(1, Math.max(0, s.dropped - j)), t = thick[j]!;
        const waitY = DRAW.shelfY + (cum(plan.lots) - cum(j + 1)) + t / 2, stackY = plTop + cum(j) + t / 2;
        const x = lerp(DRAW.shelfX, 0, smooth(u / 0.4)), fall = smooth((u - 0.3) / 0.7);
        w.position.set(x, lerp(waitY, stackY, fall * fall), lerp(SHELF_Z, 0, smooth(u / 0.4)));
      });
      if (plan.sand) {
        const u = Math.min(1, Math.max(0, s.dropped));
        heapPlat.position.set(0, plTop, 0); heapPlat.scale.set(1, Math.max(1e-3, u), 1); heapPlat.visible = u > 0.01;
        heapShelf.scale.set(1, Math.max(1e-3, 1 - u), 1); heapShelf.visible = u < 0.99;
      }
      const n = Math.floor(s.dropped + 1e-6);
      if (n > landed) { for (let k = landed; k < n; k++) opts.onWeightLanded?.(k + 1); }
      landed = n;
      needle.rotation.z = -gaugeAngle(s.P);
      const hf = 0.012 + thermoFraction(s.T) * THERMO.len;
      column.scale.set(1, hf, 1); column.position.y = THERMO.bulbY + hf / 2;
      sch.update(s, yp, plTop, cum);
    },
    dispose() {
      sch.dispose();
      sceneObjs.forEach((o) => kit.scene.remove(o));
      disposables.forEach((d) => d.dispose());
    },
  };
}

// ======================================================================= schematic

function buildSchematic(kit: Kit, plan: PistonPlan, disposables: Array<{ dispose(): void }>) {
  const { THREE: T3, materials: M } = kit;
  const keep = <X extends { dispose(): void }>(x: X) => (disposables.push(x), x);
  const sg = new T3.Group(); sg.position.set(0, SCHEM_CAMERA.target[1] * (1 - SCHEM_K), SCHEM_Z); sg.scale.set(SCHEM_K, SCHEM_K, 1);
  kit.scene.add(sg);
  const objs: T.Object3D[] = [sg];
  const CAP = 24000;
  const dyn = (mat: T.Material, order: number) => {
    const g = keep(new T3.BufferGeometry());
    const attr = new T3.BufferAttribute(new Float32Array(CAP), 3); attr.setUsage(T3.DynamicDrawUsage);
    g.setAttribute("position", attr); g.setDrawRange(0, 0);
    const m = new T3.Mesh(g, mat); m.renderOrder = order; m.frustumCulled = false;
    sg.add(m); kit.schematicOnly(m);
    return (tris: number[]) => {
      const n = Math.min(CAP, tris.length); (attr.array as Float32Array).set(tris.slice(0, n)); attr.needsUpdate = true; g.setDrawRange(0, n / 3);
    };
  };
  const INK = 0.0045;
  const paper = M.schematicFill(0xe8eef2, 1), gasFill = M.schematicFill(0xb4d3ea, 1), ink = M.schematicFill(0x1b2430, 1);
  const metal = M.schematicFill(0x8e99a6, 1), loadFill = M.schematicFill(0x5f7388, 1), orange = M.schematicFill(0xd9822b, 1), green = M.schematicFill(0x2f8f5b, 1);
  const cyl = dyn(ink, 24), gasMesh = dyn(gasFill, 21), pistMesh = dyn(metal, 22), loadMesh = dyn(loadFill, 23), arrowMesh = dyn(orange, 26), insetMesh = dyn(ink, 25), dotMesh = dyn(green, 27);
  const scratch = dyn(paper, 20); scratch(rect(-RI, DRAW.floorY, RI, DRAW.rimY));

  const label = (text: string, x: number, y: number, h: number, align: "left" | "right" | "center" = "left") => {
    const cv = document.createElement("canvas"), g = cv.getContext("2d")!;
    const tex = keep(new T3.CanvasTexture(cv)); tex.colorSpace = T3.SRGBColorSpace;
    const mat = keep(new T3.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
    const sp = new T3.Sprite(mat); sp.position.set(x, y, 0.01); sp.renderOrder = 30;
    let cur = "";
    const set = (t: string) => {
      if (t === cur) return; cur = t;
      const px = 56; g.font = `600 ${px}px system-ui, sans-serif`;
      const wd = Math.ceil(g.measureText(t).width) + 16; cv.width = wd; cv.height = px + 16;
      g.font = `600 ${px}px system-ui, sans-serif`; g.fillStyle = css(T3, 0x1b2430); g.textBaseline = "middle"; g.textAlign = "left"; g.fillText(t, 8, (px + 16) / 2);
      tex.needsUpdate = true; sp.scale.set(h * wd / (px + 16), h, 1);
      sp.center.set(align === "right" ? 1 : align === "left" ? 0 : 0.5, 0.5);
    };
    set(text);
    sg.add(sp); kit.schematicOnly(sp, (w) => { mat.opacity = w; }); return Object.assign(set, { sprite: sp });
  };
  const lT = label("", -0.075, 0.12, 0.022, "right"), lP = label("", -0.075, 0.093, 0.022, "right"), lV = label("", -0.075, 0.066, 0.022, "right");
  const lW = label("", -0.075, 0.43, 0.022, "right"), lS = label("", -0.075, 0.4, 0.022, "right");
  label("cylinder", RO + 0.012, 0.05, 0.02);
  const lPist = label("piston", RO + 0.012, 0.1, 0.02);
  label("weights: arrow width follows P", 0.05, 0.47, 0.02);

  // inset: the weights' pressure against volume, the staircase whose area is the work
  const IX0 = 0.17, IX1 = 0.44, IY0 = 0.1, IY1 = 0.34;
  const vx = (v: number) => IX0 + (IX1 - IX0) * (v / plan.vmax), py = (P: number) => IY0 + (IY1 - IY0) * (P / plan.Pmax);
  const inset: number[] = [...stroke([[IX0, IY1 + 0.01], [IX0, IY0], [IX1 + 0.01, IY0]], INK * 0.9)];
  const stairs: Pt[] = [[vx(plan.volumes[0]!), py(plan.pext[0]!)]];
  for (let k = 1; k < plan.volumes.length; k++) {
    stairs.push([vx(plan.volumes[k - 1]!), py(plan.pext[k]!)], [vx(plan.volumes[k]!), py(plan.pext[k]!)]);
  }
  if (stairs.length > 1) inset.push(...stroke(stairs, INK * 0.8));
  if (plan.reversibleEnd) { const [x, y] = [vx(plan.reversibleEnd.v), py(plan.reversibleEnd.P)]; inset.push(...stroke([[x - 0.006, y - 0.006], [x + 0.006, y - 0.006], [x + 0.006, y + 0.006], [x - 0.006, y + 0.006]], INK * 0.7, true)); }
  insetMesh(inset);
  label("P of the weights", IX0 - 0.012, IY1 + 0.03, 0.018, "left");
  label("V", IX1 + 0.014, IY0, 0.02, "left");
  label("start", vx(plan.volumes[0]!) - 0.008, py(plan.pext[0]!) + 0.02, 0.018, "right");
  label("green dot: state now", IX0 + 0.02, IY0 - 0.08, 0.018, "left");
  label("area = work received", IX0 + 0.02, IY0 - 0.03, 0.018, "left");
  if (plan.reversibleEnd) label("square: reversible end", IX0 + 0.02, IY0 - 0.055, 0.018, "left");

  return {
    update(s: PistonSceneState, yp: number, plTop: number, cum: (n: number) => number) {
      const h = yp - DRAW.floorY;
      cyl(stroke([[-RI, DRAW.rimY], [-RI, DRAW.floorY], [RI, DRAW.floorY], [RI, DRAW.rimY]], INK * 1.8));
      gasMesh(rect(-RI + INK, DRAW.floorY + INK / 2, RI - INK, Math.max(DRAW.floorY + 0.002, yp)));
      void h;
      lPist.sprite.position.y = yp + DRAW.pistonH / 2;
      const top = yp + DRAW.pistonH, rodTop = top + DRAW.rod;
      pistMesh([...rect(-RI + 0.0015, yp, RI - 0.0015, top), ...rect(-0.005, top, 0.005, rodTop), ...rect(-0.056, rodTop, 0.056, rodTop + DRAW.platformH)]);
      const load: number[] = [];
      const n = Math.min(plan.lots, Math.floor(s.dropped + 1e-6));
      if (plan.sand) { const u = Math.min(1, s.dropped); load.push(...fanTri(0, plTop, 0.05 * u + 1e-4, 0.034 * u)); }
      else for (let j = 0; j < n; j++) load.push(...rect(-DRAW.weightR, plTop + cum(j) + 0.0008, DRAW.weightR, plTop + cum(j + 1) - 0.0008));
      loadMesh(load);
      // the external pressure's arrow: width proportional to the pressure the weights hold
      const bar = s.P / 1e5, stackTop = plTop + (plan.lots ? cum(n) : 0);
      arrowMesh(verticalArrow(0, stackTop + 0.11, stackTop + 0.004, 0.0025 * Math.min(bar, 10) + 0.003, 0.12).tris);
      // the inset marker: the resting state now
      const mx = vx(s.v), my = py(s.P);
      dotMesh(fan8(mx, my, 0.0065));
      lT(`T = ${fmt(s.T, 5)} K`); lP(`P = ${fmt(s.P / 1e5)} bar`); lV(`V = ${fmt(s.v * 1000)} L/mol`);
      lW(`w received = ${fmt(s.work, 5)} J/mol`); lS(`s generated = ${fmt(s.sgen, 4)} J/(mol K)`);
    },
    dispose() { objs.forEach((o) => kit.scene.remove(o)); },
  };
}

function fanTri(cx: number, y: number, r: number, h: number): number[] {
  return [cx - r, y, 0, cx + r, y, 0, cx, y + h, 0];
}
function fan8(cx: number, cy: number, r: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 2 * Math.PI, b = ((i + 1) / 16) * 2 * Math.PI;
    out.push(cx, cy, 0, cx + r * Math.cos(a), cy + r * Math.sin(a), 0, cx + r * Math.cos(b), cy + r * Math.sin(b), 0);
  }
  return out;
}
