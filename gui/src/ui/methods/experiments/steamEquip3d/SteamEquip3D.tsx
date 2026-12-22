// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  SteamEquip3D (C1005 S3): the boiler and the surface condenser in a glass
 *  cut-away.  Boiler: three gas compartments (superheater, evaporator,
 *  economiser) with a tube bank each, a steam drum, the stack; the gas and the
 *  water tinted by the temperatures of the recorded run.  Condenser: a shell
 *  with a tube bundle (bench A: coolant, wall and saturation temperature and
 *  the three resistance bars) or with a main zone, a baffled air-cooling zone,
 *  a hotwell and the vent (bench B).  Every reading is a row of the recorded
 *  table (steamEquipScene.ts); the geometry is DRAWN.  The card is a SIBLING
 *  of the scene, never inside it.  Without WebGL2 the consumer's fallback shows.
 *  S4 adds the deaerator: a storage tank under a spray dome, the vent plume, the
 *  residual oxygen and the Henry ratio of each gas as log bars.
 */
import { useMemo, type ReactNode } from "react";
import { Text } from "@mantine/core";
import type * as T from "three";
import type { Kit, KitScene } from "../../../glassLab/mountGlassLab.js";
import type { RoomOptions } from "../../../glassLab/room.js";
import type { ViewMode } from "../../../glassLab/modes.js";
import type { TierName } from "../../../glassLab/quality.js";
import { buildDial, buildLabel, buildThermometer, makeParts } from "../glass3dParts.js";
import { SceneLayout } from "../SceneLayout.js";
import { SECTIONS } from "../../steamCycleEquipmentChapterFacts.js";
import {
  AIR_X_MAX, DO_RANGE, VENT_MAX_KMOL_H, VENT_O2_RANGE, YX_DECADES, T_SCALE_DEA, deaeratorBanner, lawWord, logFraction, GASES, DUTY_MAX_BOILER_MW, DUTY_MAX_COND_MW, T_SCALE_BOILER, T_SCALE_COND, bannerFor, ctrlBar, dutyKey, gasKey, gaugeAngle, mw, rampRgb,
  thermoFraction, tintPosition, waterKey, type CardRow, type EquipKind, type EquipState,
} from "./steamEquipScene.js";

export { bannerFor };
const SILENT = (): Record<string, never> => ({});
export const EQUIP_ROOM: RoomOptions = { benchY: 0, height: 2.4 };
export const EQUIP_CAMERA = {
  boiler: { position: [0.0, 0.95, 2.2] as [number, number, number], target: [0, 0.62, -0.15] as [number, number, number], fov: 40, far: 30 },
  condenserA: { position: [0.0, 0.8, 2.0] as [number, number, number], target: [0, 0.4, -0.15] as [number, number, number], fov: 40, far: 30 },
  condenserB: { position: [0.0, 0.8, 2.05] as [number, number, number], target: [0, 0.4, -0.15] as [number, number, number], fov: 40, far: 30 },
  deaerator: { position: [0.0, 0.95, 2.5] as [number, number, number], target: [0, 0.76, -0.15] as [number, number, number], fov: 40, far: 30 },
};
export const EQUIP_LIGHT = { position: [-1.0, 1.6, 1.8] as [number, number, number], target: [0, 0.3, 0] as [number, number, number], extent: 1.4 };
/** Geometry, metres (a drawing): the boiler's compartments and the condenser's shell. */
export const EQUIP_DRAW = { W: 0.42, H: 0.4, Dz: 0.3, Y0: 0.38, ZC: -0.25, tubeR: 0.011, shellR: 0.2, shellLen: 1.0, shellY: 0.62 } as const;

interface Layer { set(s: EquipState, t: number): void; dispose(): void }
type RGB = readonly [number, number, number];

function makeLayer(kit: Kit, kind: EquipKind, isExhibit: boolean): Layer {
  const { THREE: T3, materials: M } = kit;
  const tracked: T.Object3D[] = [];
  const wrapped: Kit = { ...kit, see: (o, order) => { tracked.push(o); return kit.see(o, order); } };
  //  overlay: dials, thermometers, bars and pipes stay drawn in the schematic view (its backdrop paints over plain opaque meshes)
  const P = makeParts(wrapped, { overlay: true });
  const steel = M.steel();
  const D = EQUIP_DRAW;
  const mats: T.MeshPhysicalMaterial[] = [];
  const ramp = (x: number) => { const [r, g, b] = rampRgb(x) as RGB; return new T3.Color().setRGB(r / 255, g / 255, b / 255, T3.SRGBColorSpace); };
  const tintAt = (s: EquipState, Tk: number) => ramp(tintPosition(Tk, s.tLo!, s.tHi!));
  const setTint = (m: T.MeshPhysicalMaterial, c: T.Color) => { (m.userData.tint as T.Color).copy(c); m.emissive.copy(c).multiplyScalar(0.12); };
  //  a glass-fill volume (steam, gas or water), tinted by `fn`
  const volume = (g: T.BufferGeometry, x: number, y: number, z: number, rotZ = 0) => {
    const m = M.liquid({ tint: kit.ramp(0.1) }); mats.push(m);
    const o = new T3.Mesh(P.keep(g), m); o.position.set(x, y, z); o.rotation.z = rotZ; kit.see(o, 3); tracked.push(o); return m;
  };
  const shell = (g: T.BufferGeometry, x: number, y: number, z: number, rotZ = 0) => {
    const o = new T3.Mesh(P.keep(g), M.glassSkin("wall")); o.position.set(x, y, z); o.rotation.z = rotZ; o.castShadow = false; kit.see(o, 10); tracked.push(o); return o;
  };
  const solid = (g: T.BufferGeometry, color: number, x: number, y: number, z: number, rotZ = 0, rotX = 0) => {
    const m = P.keep(new T3.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.3 }));
    const o = P.mesh(g, m, x, y, z); o.rotation.z = rotZ; o.rotation.x = rotX; P.addOpaque(o); return m;
  };
  const cyl = (r: number, len: number) => new T3.CylinderGeometry(r, r, len, 24);
  const paint = (m: T.MeshStandardMaterial, c: T.Color) => { m.color.copy(c); };
  //  a text plate facing +z
  const plate = (text: string, x: number, y: number, z: number, w: number, h: number, bg: number, fg: number) => {
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = Math.round(512 * h / w);
    const g = cv.getContext("2d")!, css = (n: number) => new T3.Color(n).getStyle();
    g.fillStyle = css(bg); g.fillRect(0, 0, cv.width, cv.height); g.fillStyle = css(fg); g.textAlign = "center"; g.textBaseline = "middle";
    const words = text.split(" "), lines: string[] = [""];
    g.font = `700 ${Math.round(cv.height * 0.3)}px system-ui, sans-serif`;
    for (const wd of words) { const t = (lines[lines.length - 1] + " " + wd).trim(); if (g.measureText(t).width > cv.width * 0.94 && lines[lines.length - 1]) lines.push(wd); else lines[lines.length - 1] = t; }
    const fs = Math.min(Math.round(cv.height * 0.34), Math.floor(cv.height * 0.9 / lines.length)); g.font = `700 ${fs}px system-ui, sans-serif`;
    lines.forEach((l, i) => g.fillText(l, cv.width / 2, cv.height * (i + 0.5) / lines.length));
    const tex = P.keep(new T3.CanvasTexture(cv)); tex.colorSpace = T3.SRGBColorSpace;
    const o = P.mesh(new T3.PlaneGeometry(w * 1.25, h * 1.25), P.keep(new T3.MeshBasicMaterial({ map: tex, toneMapped: false })), x, y, z, false); P.addOpaque(o); return o;
  };
  const thermo = (lo: number, hi: number, step: number, major: number) => ({ lo, hi, step, major, len: 0.28 });
  const hooks: ((s: EquipState, t: number) => void)[] = [];

  if (kind === "boiler") {
    const { W, H, Dz, Y0, ZC } = D, X: Record<string, number> = { superheater: -0.46, evaporator: 0, economiser: 0.46 };
    P.addOpaque(P.mesh(new T3.BoxGeometry(1.7, 0.04, 0.4), steel, 0.1, Y0 - 0.02, ZC));
    const bubbles: T.Mesh[] = [], bubMat = P.keep(new T3.MeshBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.8 }));
    const colMats: Record<string, T.MeshStandardMaterial[]> = {}, gasM: Record<string, [T.MeshPhysicalMaterial, T.MeshPhysicalMaterial]> = {};
    for (const sec of SECTIONS) {
      const cx = X[sec]!;
      shell(new T3.BoxGeometry(W, H, Dz), cx, Y0 + H / 2, ZC);
      gasM[sec] = [volume(new T3.BoxGeometry(W / 2 - 0.01, H - 0.03, Dz - 0.03), cx - W / 4, Y0 + H / 2, ZC), volume(new T3.BoxGeometry(W / 2 - 0.01, H - 0.03, Dz - 0.03), cx + W / 4, Y0 + H / 2, ZC)];
      colMats[sec] = [];
      for (let j = 0; j < 4; j++) {
        const m = P.keep(new T3.MeshStandardMaterial({ color: 0x888888, roughness: 0.35, metalness: 0.3 })); colMats[sec]!.push(m);
        for (const f of [0.2, 0.5, 0.8]) P.addOpaque((() => { const o = P.mesh(new T3.CylinderGeometry(D.tubeR, D.tubeR, Dz + 0.05, 16), m, cx + W / 2 - W * (j + 0.5) / 4, Y0 + H * f, ZC); o.rotation.x = Math.PI / 2; return o; })());
      }
      plate(sec, cx, Y0 + 0.035, ZC + Dz / 2 + 0.004, 0.3, 0.05, 0xe9e6dd, 0x1b2430);
    }
    //  boiling bubbles in the evaporator: their number follows the latent share of the section's duty (SCHEMATIC)
    for (let i = 0; i < 24; i++) {
      const b = P.mesh(new T3.SphereGeometry(0.012, 10, 8), bubMat, -W / 2 + 0.03 + (i % 8) * ((W - 0.06) / 7), Y0 + H * (0.12 + 0.28 * Math.floor(i / 8)) + (i % 3) * 0.02, ZC + 0.05 * ((i % 2) - 0.5), false);
      b.visible = false; P.addOpaque(b); bubbles.push(b);
    }
    //  drum and pipes
    const dY = Y0 + H + 0.1;
    shell(cyl(0.06, 0.44), 0, dY, ZC, Math.PI / 2);
    const drumM = volume(cyl(0.052, 0.43), 0, dY, ZC, Math.PI / 2);
    plate("steam drum", 0, dY + 0.095, ZC, 0.24, 0.045, 0xe9e6dd, 0x1b2430);
    plate("circulation: schematic", 0, dY + 0.145, ZC, 0.34, 0.045, 0xe9e6dd, 0x1b2430);
    const pm = (c = 0x888888) => P.keep(new T3.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.3 }));
    const pipeEc = pm(), pipeSat = pm(), pipeSteam = pm(), pipeFeed = pm();
    const seg = (m: T.Material, x: number, y: number, len: number, horiz: boolean) => { const o = P.mesh(new T3.CylinderGeometry(0.01, 0.01, len, 16), m, x, y, ZC); if (horiz) o.rotation.z = Math.PI / 2; P.addOpaque(o); };
    seg(pipeEc, 0.38, (Y0 + H + dY) / 2, dY - Y0 - H, false); seg(pipeEc, 0.29, dY, 0.18, true);
    seg(pipeSat, -0.32, (Y0 + H + dY) / 2, dY - Y0 - H, false); seg(pipeSat, -0.26, dY, 0.12, true);
    seg(pipeSteam, -0.6, (Y0 + H + dY + 0.12) / 2, dY + 0.12 - Y0 - H, false);
    seg(pipeFeed, 0.76, Y0 + 0.08, 0.2, true);
    plate("steam out", -0.6, dY + 0.17, ZC, 0.2, 0.045, 0xe9e6dd, 0x1b2430);
    plate("feedwater", 0.86, Y0 + 0.14, ZC, 0.2, 0.045, 0xe9e6dd, 0x1b2430);
    plate("gas in (declared)", -0.84, Y0 + 0.28, ZC, 0.26, 0.045, 0xe9e6dd, 0x1b2430);
    //  gas inlet stub and the stack
    const inM = volume(cyl(0.04, 0.14), -0.76, Y0 + H / 2, ZC, Math.PI / 2); shell(cyl(0.045, 0.14), -0.76, Y0 + H / 2, ZC, Math.PI / 2);
    const stM = volume(cyl(0.035, 0.26), 0.58, Y0 + H + 0.13, ZC); shell(cyl(0.04, 0.26), 0.58, Y0 + H + 0.13, ZC);
    plate("stack", 0.58, Y0 + H + 0.29, ZC, 0.14, 0.045, 0xe9e6dd, 0x1b2430);
    if (isExhibit) plate("EXHIBIT: NOT A BOILER, second law VIOLATES", 0, 0.62, ZC + Dz / 2 + 0.03, 0.9, 0.1, 0x9c2f23, 0xffffff);
    //  instruments: thermometers on foot in front, duty dials on posts
    const th = thermo(T_SCALE_BOILER.lo, T_SCALE_BOILER.hi, 50, 250);
    const tf = ([["feed", 0.23], ["drum", -0.23], ["steam", -0.8], ["stack", 0.8]] as const).map(([id, x]) => [id, buildThermometer(wrapped, P, { x, bulbY: 0.03, foot: true, id: `thermometer-${id}`, ...th })] as const);
    const dials = SECTIONS.map((sec) => [sec, buildDial(wrapped, P, { x: X[sec]!, y: 0.2, r: 0.055, max: DUTY_MAX_BOILER_MW, unit: "MW", caption: sec, minor: 10, major: 40,
      angleOf: (v) => gaugeAngle(v, DUTY_MAX_BOILER_MW), id: `dial-${sec}`, stemFromY: 0 })] as const);
    hooks.push((s) => {
      const lo = s.tLo!, hi = s.tHi!, c = (Tk: number) => tintAt(s, Tk);
      for (const sec of SECTIONS) {
        setTint(gasM[sec]![0], c(s[gasKey(sec, "in")]!)); setTint(gasM[sec]![1], c(s[gasKey(sec, "out")]!));
        colMats[sec]!.forEach((m, j) => paint(m, c(s[waterKey(sec, "in")]! + (s[waterKey(sec, "out")]! - s[waterKey(sec, "in")]!) * (j + 0.5) / 4)));
      }
      setTint(drumM, c(s.tsat!)); setTint(inM, c(s[gasKey("superheater", "in")]!)); setTint(stM, c(s.stack!));
      paint(pipeEc, c(s[waterKey("economiser", "out")]!)); paint(pipeSat, c(s.tsat!)); paint(pipeSteam, c(s[waterKey("superheater", "out")]!)); paint(pipeFeed, c(s.feed!));
      bubbles.forEach((b, i) => { b.visible = i < Math.round(s.latent! * 24); });
      void lo; void hi;
      const tv: Record<string, number> = { feed: s.feed!, drum: s.tsat!, steam: s[waterKey("superheater", "out")]!, stack: s.stack! };
      for (const [id, f] of tf) f(thermoFraction(tv[id]!, T_SCALE_BOILER));
      for (const [sec, f] of dials) f(mw(s[dutyKey(sec)]!));
    });
  } else if (kind !== "deaerator") {
    const R = D.shellR, L = D.shellLen, Y = D.shellY, ZC = -0.25, bench = kind === "condenserA";
    P.addOpaque(P.mesh(new T3.BoxGeometry(1.3, 0.04, 0.3), steel, 0, Y - R - 0.03, ZC));
    shell(cyl(R + 0.008, L), 0, Y, ZC, Math.PI / 2);
    const th = thermo(T_SCALE_COND.lo, T_SCALE_COND.hi, 5, 20);
    const instr = (xs: [string, number][], dls: [string, number, string][]) => ({
      tf: xs.map(([id, x]) => [id, buildThermometer(wrapped, P, { x, bulbY: 0.03, foot: true, id: `thermometer-${id}`, ...th })] as const),
      df: dls.map(([id, x, cap]) => [id, buildDial(wrapped, P, { x, y: 0.2, r: 0.055, max: DUTY_MAX_COND_MW, unit: "MW", caption: cap, minor: 25, major: 50, angleOf: (v) => gaugeAngle(v, DUTY_MAX_COND_MW), id: `dial-${id}`, stemFromY: 0 })] as const),
    });
    if (bench) {
      const steamM = volume(cyl(R - 0.004, L - 0.02), 0, Y, ZC, Math.PI / 2), neckM = volume(cyl(0.06, 0.2), -0.25, Y + R + 0.1, ZC); shell(cyl(0.065, 0.2), -0.25, Y + R + 0.1, ZC);
      plate("exhaust steam", -0.25, Y + R + 0.24, ZC, 0.34, 0.05, 0xe9e6dd, 0x1b2430);
      const wallM: T.MeshStandardMaterial[] = [], coolM: T.MeshStandardMaterial[] = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
        const y = Y - 0.09 + r * 0.075, z = ZC + (c - 2) * 0.05;
        wallM.push(solid(cyl(0.02, L - 0.06), 0x888888, 0, y, z, Math.PI / 2));
        coolM.push(solid(cyl(0.011, L - 0.05), 0x888888, 0, y, z, Math.PI / 2));
      }
      plate("tube bundle: coolant inside", 0, Y - R - 0.07, ZC + R + 0.01, 0.5, 0.05, 0xe9e6dd, 0x1b2430);
      plate("share of each resistance", 0.74, 0.34, 0.08, 0.4, 0.05, 0xe9e6dd, 0x1b2430);
      //  the three resistance bars: height = the row's share of the total (a scale of 0.4 m at share 1); the controlling one is outlined
      const bars = ["film", "wall", "coolant"].map((nm, i) => {
        const bx = 0.62 + i * 0.12; plate(nm, bx, 0.025, 0.08, 0.11, 0.04, 0xe9e6dd, 0x1b2430);
        const m = P.keep(new T3.MeshStandardMaterial({ color: 0x5c7aa8, roughness: 0.5, metalness: 0.1 })), o = P.mesh(new T3.BoxGeometry(0.07, 1, 0.07), m, bx, 0.1, 0.0); P.addOpaque(o);
        return { o, m };
      });
      const base = bars.map(() => 0x5c7aa8), hot = 0xd9822b;
      void base;
      const { tf, df } = instr([["coolant", -0.55], ["wall", -0.4], ["sat", -0.25]], [["duty", 0, "duty"]]);
      hooks.push((s) => {
        const c = (Tk: number) => tintAt(s, Tk);
        setTint(steamM, c(s.tsat!)); setTint(neckM, c(s.tsat!));
        wallM.forEach((m) => paint(m, c(s.twall!))); coolM.forEach((m) => paint(m, c(s.tcool!)));
        const sh = [s.shFilm!, s.shWall!, s.shCool!], cb = ctrlBar(s.ctrl!);
        bars.forEach((b, i) => { const hgt = Math.max(0.004, sh[i]! * 0.4); b.o.scale.y = hgt; b.o.position.y = 0.05 + hgt / 2; b.m.color.setHex(i === cb ? hot : 0x5c7aa8); });
        const v: Record<string, number> = { coolant: s.tcool!, wall: s.twall!, sat: s.tsat! };
        for (const [id, f] of tf) f(thermoFraction(v[id]!, T_SCALE_COND));
        for (const [, f] of df) f(mw(s.q!));
      });
    } else {
      const xs = { b0: -0.5, b1: 0.22, e: 0.5 };
      //  baffle between the main zone and the air-cooling zone
      P.addOpaque(P.mesh(new T3.CylinderGeometry(R, R, 0.01, 32), steel, xs.b1, Y, ZC, false)).rotation.z = Math.PI / 2;
      const mainA = volume(cyl(R - 0.004, 0.36), -0.32, Y + 0.0, ZC, Math.PI / 2), mainB = volume(cyl(R - 0.004, 0.34), 0.03, Y, ZC, Math.PI / 2);
      const airM = volume(cyl(R - 0.004, 0.27), 0.365, Y + 0.02, ZC, Math.PI / 2);
      const hotM = volume(new T3.BoxGeometry(0.62, 0.05, 0.3), -0.15, Y - R + 0.03, ZC), drainM = volume(new T3.BoxGeometry(0.24, 0.04, 0.3), 0.37, Y - R + 0.03, ZC);
      const hazeMat = P.keep(new T3.MeshBasicMaterial({ color: 0x8a8f94, transparent: true, opacity: 0, depthWrite: false }));
      const haze = P.mesh(cyl(R - 0.02, 0.25), hazeMat, 0.365, Y + 0.02, ZC, false); haze.rotation.z = Math.PI / 2; kit.see(haze, 4); tracked.push(haze);
      const drops: T.Mesh[] = [], dropMat = P.keep(new T3.MeshBasicMaterial({ color: 0xf2f2f2, transparent: true, opacity: 0.85 }));
      for (let i = 0; i < 16; i++) { const d = P.mesh(new T3.SphereGeometry(0.009, 8, 6), dropMat, 0.26 + (i % 8) * 0.03, Y - 0.1 + 0.06 * Math.floor(i / 8) + (i % 3) * 0.03, ZC + 0.06 * ((i % 2) - 0.5), false); d.visible = false; P.addOpaque(d); drops.push(d); }
      const wallM: T.MeshStandardMaterial[] = [];
      for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) wallM.push(solid(cyl(0.012, 0.64), 0x888888, -0.18, Y - 0.04 + r * 0.06, ZC + (c - 1.5) * 0.05, Math.PI / 2));
      const neckM = volume(cyl(0.06, 0.2), -0.3, Y + R + 0.1, ZC); shell(cyl(0.065, 0.2), -0.3, Y + R + 0.1, ZC);
      const ventM = P.keep(new T3.MeshStandardMaterial({ color: 0x888888, roughness: 0.35, metalness: 0.3 }));
      P.addOpaque(P.mesh(new T3.CylinderGeometry(0.012, 0.012, 0.2, 16), ventM, 0.5, Y + R + 0.07, ZC));
      plate("exhaust steam", -0.3, Y + R + 0.24, ZC, 0.34, 0.05, 0xe9e6dd, 0x1b2430);
      plate("vent to vacuum system", 0.5, Y + R + 0.22, ZC, 0.4, 0.05, 0xe9e6dd, 0x1b2430);
      plate("main zone", -0.2, Y + R - 0.03, ZC + R + 0.01, 0.3, 0.05, 0xe9e6dd, 0x1b2430);
      plate("air-cooling zone", 0.36, Y + R - 0.03, ZC + R + 0.01, 0.36, 0.05, 0xe9e6dd, 0x1b2430);
      plate("hotwell", -0.15, Y - R - 0.07, ZC + R + 0.01, 0.2, 0.05, 0xe9e6dd, 0x1b2430);
      const { tf, df } = instr([["exhaust", -0.62], ["hotwell", -0.34], ["vent", -0.06], ["cold", 0.22]], [["main", 0.55, "main zone"], ["air", 0.85, "air zone"]]);
      hooks.push((s) => {
        const c = (Tk: number) => tintAt(s, Tk);
        setTint(mainA, c(s.tExh!)); setTint(mainB, c(s.tVent!)); setTint(airM, c(s.tCold!)); setTint(hotM, c(s.tHot!)); setTint(drainM, c(s.tDrain!)); setTint(neckM, c(s.tExh!));
        wallM.forEach((m) => paint(m, c(s.tVent!))); paint(ventM, c(s.tOut!));
        hazeMat.opacity = 0.75 * s.haze!;
        drops.forEach((d, i) => { d.visible = s.phCold! === 1 && i < Math.round(16 * (1 - s.vfCold!)); });
        const v: Record<string, number> = { exhaust: s.tExh!, hotwell: s.tHot!, vent: s.tVent!, cold: s.tCold! };
        for (const [id, f] of tf) f(thermoFraction(v[id]!, T_SCALE_COND));
        df.forEach(([id, f]) => f(mw(id === "main" ? s.qMain! : s.qAir!)));
      });
    }
  } else {
    //  the deaerator: a storage tank under a spray dome (a DRAWING); the vent, the water and the instruments are rows of one recorded run
    const Y = 0.56, R = 0.17, L = 1.1, ZC = -0.25, DX = -0.15, DR = 0.115, DH = 0.42, DY = Y + R * 0.9 + DH / 2, TOP = DY + DH / 2;
    const plateC = (text: string, x: number, y: number, z: number, w: number, h = 0.045) => plate(text, x, y, z, w, h, 0xe9e6dd, 0x1b2430);
    for (const sx of [-0.5, 0.5]) solid(new T3.BoxGeometry(0.03, Y - R, 0.26), 0x9aa3ab, sx, (Y - R) / 2, ZC);
    kit.schematicTwin(shell(cyl(R + 0.008, L), 0, Y, ZC, Math.PI / 2), { fill: 0xdbe4ea, alpha: 0.5 });
    for (const sx of [-1, 1]) P.addOpaque(P.mesh(new T3.CylinderGeometry(R + 0.012, R + 0.012, 0.014, 32), steel, sx * L / 2, Y, ZC)).rotation.z = Math.PI / 2;
    kit.schematicTwin(shell(cyl(DR + 0.006, DH), DX, DY, ZC), { fill: 0xdbe4ea, alpha: 0.5 });
    const waterM = volume(new T3.BoxGeometry(L - 0.04, 0.1, 0.22), 0, Y - 0.075, ZC);
    const domeM = volume(cyl(DR - 0.004, DH - 0.01), DX, DY, ZC);
    const ventM = volume(cyl(0.022, 0.12), DX, TOP + 0.06, ZC); shell(cyl(0.027, 0.12), DX, TOP + 0.06, ZC);
    //  trays (a drawing: the engine solves one equilibrium stage), nozzles and the spray
    for (const dy of [-0.1, -0.03, 0.04]) P.addOpaque(P.mesh(new T3.CylinderGeometry(DR - 0.006, DR - 0.006, 0.006, 32), steel, DX, DY + dy, ZC));
    for (const nx of [-0.05, 0, 0.05]) P.addOpaque(P.mesh(new T3.ConeGeometry(0.012, 0.03, 12), steel, DX + nx, DY + 0.15, ZC)).rotation.x = Math.PI;
    const dropMat = P.keep(new T3.MeshBasicMaterial({ color: 0x7fb4e0, transparent: true, opacity: 0.9 }));
    for (let i = 0; i < 24; i++) P.addOpaque(P.mesh(new T3.SphereGeometry(0.006, 8, 6), dropMat, DX + ((i % 6) - 2.5) * 0.034, DY + 0.1 - Math.floor(i / 6) * 0.065 - (i % 2) * 0.012, ZC + ((i % 3) - 1) * 0.03, false));
    //  pipes: feedwater in at the top, steam in under the trays, deaerated water out at the bottom
    const hpipe = (x0: number, x1: number, y: number) => P.addOpaque(P.mesh(new T3.CylinderGeometry(0.012, 0.012, Math.abs(x1 - x0), 16), steel, (x0 + x1) / 2, y, ZC)).rotation.z = Math.PI / 2;
    hpipe(-0.78, DX, DY + 0.17); hpipe(0.42, DX, DY - 0.17); hpipe(L / 2, L / 2 + 0.2, Y - R + 0.05);
    plateC("feedwater", -0.7, DY + 0.23, ZC, 0.22); plateC("heating steam", 0.42, DY - 0.11, ZC, 0.3);
    plateC("deaerated water out", 0.8, Y - R + 0.11, ZC, 0.36); plateC("vent", DX + 0.17, TOP + 0.07, ZC, 0.12);
    plateC("trays: a drawing, ONE equilibrium stage in the engine", -0.62, DY - 0.07, ZC, 0.42, 0.06);
    plateC("storage tank", -0.25, Y + 0.07, ZC + R + 0.01, 0.3);
    //  the vent plume: how many beads follows the vent flow (a drawing), coloured by the oxygen of the vent
    const NP = 18, plumeMat = P.keep(new T3.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }));
    const plume = Array.from({ length: NP }, (_, i) => { const b = P.mesh(new T3.SphereGeometry(0.011, 10, 8), plumeMat, DX, TOP + 0.12, ZC, false); b.visible = false; P.addOpaque(b); return { b, i }; });
    //  instruments on the bench in front: thermometer, vent dial, residual bar and the three y-over-x bars (log scales)
    const th = buildThermometer(wrapped, P, { x: -0.8, bulbY: 0.03, foot: true, id: "thermometer-mix", ...thermo(T_SCALE_DEA.lo, T_SCALE_DEA.hi, 5, 10) });
    const dial = buildDial(wrapped, P, { x: -0.62, y: 0.2, r: 0.055, max: VENT_MAX_KMOL_H, unit: "kmol/h", caption: "vent", minor: 5, major: 10, angleOf: (v) => gaugeAngle(v, VENT_MAX_KMOL_H), id: "dial-vent", stemFromY: 0 });
    const barFont = (nm: string, bx: number) => plateC(nm, bx, 0.025, 0.08, 0.12);
    const BAR_H = 0.24;
    const mkBar = (bx: number, nm: string, color: number) => {
      barFont(nm, bx);
      const m = P.keep(new T3.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1 })), o = P.mesh(new T3.BoxGeometry(0.07, 1, 0.07), m, bx, 0.1, 0.0); P.addOpaque(o);
      return { o, lab: buildLabel(wrapped, P, bx, 0.3, 0.16, 0.0) };
    };
    const resBar = mkBar(-0.3, "O2 left", 0x5c7aa8), yxBars = GASES.map((g, i) => mkBar(0.35 + i * 0.17, g, 0x5c7aa8));
    plateC("residual O2, log scale (ug/kg)", -0.3, 0.4, 0.08, 0.3); plateC(`y over x, log: 1e${YX_DECADES.lo} to 1e${YX_DECADES.hi}`, 0.52, 0.4, 0.08, 0.4);
    const ventLab = buildLabel(wrapped, P, DX + 0.3, TOP + 0.2, 0.3), ventO2Lab = buildLabel(wrapped, P, DX + 0.3, TOP + 0.12, 0.3), energyLab = buildLabel(wrapped, P, 0.28, Y, 0.34, ZC + R + 0.02);
    const g3 = (x: number) => String(Number(x.toPrecision(4))), e2 = (x: number) => x.toExponential(2);
    const setBar = (b: { o: T.Mesh; lab: { plane: T.Mesh; set(t: string): void } }, f: number, text: string) => {
      const hgt = Math.max(0.004, f * BAR_H); b.o.scale.y = hgt; b.o.position.y = 0.05 + hgt / 2; b.lab.plane.position.y = 0.05 + hgt + 0.03; b.lab.set(text);
    };
    hooks.push((s, t) => {
      const wTint = ramp(logFraction(s.doO2!, DO_RANGE.lo, DO_RANGE.hi)), vTint = ramp(logFraction(s.ventO2!, VENT_O2_RANGE.lo, VENT_O2_RANGE.hi));
      setTint(waterM, wTint); setTint(domeM, vTint); setTint(ventM, vTint); plumeMat.color.copy(vTint);
      const n = Math.max(1, Math.round(NP * Math.min(1, s.vent! / VENT_MAX_KMOL_H)));
      for (const { b, i } of plume) {
        b.visible = i < n; const u = (i / n + t * 0.2) % 1;
        b.position.set(DX + Math.sin(i * 12.9) * 0.035 * (0.4 + u), TOP + 0.12 + u * 0.3, ZC + Math.cos(i * 7.3) * 0.02); b.scale.setScalar(1 - 0.5 * u);
      }
      th(thermoFraction(s.tMix!, T_SCALE_DEA)); dial(s.vent!);
      setBar(resBar, logFraction(s.doO2!, DO_RANGE.lo / 2, DO_RANGE.hi * 2), `${g3(s.doO2!)} ug/kg`);
      GASES.forEach((g, i) => setBar(yxBars[i]!, logFraction(s[`yx${g}`]!, 10 ** YX_DECADES.lo, 10 ** YX_DECADES.hi), e2(s[`yx${g}`]!)));
      ventLab.set(`vent ${g3(s.vent!)} kmol/h`); ventO2Lab.set(`O2 in vent ${e2(s.ventO2!)}`);
      energyLab.set(`energy: ${lawWord(s.energy!)}`);
    });
  }
  return {
    set(s, t) { for (const h of hooks) h(s, t); M.setWeights(M.weights()); },
    dispose() {
      tracked.forEach((o) => kit.scene.remove(o)); P.objs.forEach((o) => kit.scene.remove(o)); P.disposables.forEach((d) => d.dispose()); mats.forEach((m) => m.dispose());
    },
  };
}

export const KIND_CODE: Record<EquipKind, number> = { boiler: 0, condenserA: 1, condenserB: 2, deaerator: 3 };
export function buildEquip(kit: Kit): KitScene<EquipState> {
  let layer: Layer | null = null, key = "";
  return {
    update(s, _dt, t) {
      const k = Math.round(s.kind!), ex = s.exhibit! > 0.5, kk = `${k}|${ex}`;
      if (kk !== key) { layer?.dispose(); layer = makeLayer(kit, (["boiler", "condenserA", "condenserB", "deaerator"] as const)[k]!, ex); key = kk; }
      layer!.set(s, t);
    },
    dispose() { layer?.dispose(); layer = null; },
  };
}

export interface SteamEquip3DProps {
  kind: EquipKind;
  state: EquipState;
  card: CardRow[];
  title: string;
  exhibit?: boolean;
  fallback: ReactNode;
  height?: number;
  mode?: ViewMode;
  tier?: TierName;
  frozenTime?: number;
}

export default function SteamEquip3D(p: SteamEquip3DProps) {
  const build = useMemo(() => buildEquip, []);
  const exhibitRow = p.card.find((r) => r.label === "EXHIBIT");
  return (
    <SceneLayout id="equip" build={build} state={p.state} room={EQUIP_ROOM} camera={EQUIP_CAMERA[p.kind]} light={EQUIP_LIGHT} soundMap={SILENT}
      title={p.title} rows={p.card.filter((r) => r !== exhibitRow).map((r) => ({ label: r.label, value: `${r.value}${r.origin === "page" ? " (page)" : ""}` }))}
      cardExtra={exhibitRow ? <Text size="xs" c="red">EXHIBIT: {exhibitRow.value}</Text> : undefined}
      hint="the card lists the recorded rows the picture is drawn from" banner={p.kind === "deaerator" ? deaeratorBanner() : bannerFor(p.state.tLo!, p.state.tHi!, !!p.exhibit)}
      fallback={p.fallback} height={p.height ?? 520} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime} attrs={{ "data-kind": p.kind }} cardWidth={300} />
  );
}
void AIR_X_MAX;
