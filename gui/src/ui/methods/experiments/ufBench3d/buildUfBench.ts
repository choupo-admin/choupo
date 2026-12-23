// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The meshes of the ultrafiltration bench (C702 S6, design section 3): a
 *  graduated tank, a circulation pump, a stack of round plates between two steel
 *  flanges pressed by a hydraulic piston, two gauges on stand-pipes, the
 *  back-pressure valve (an orange wheel the reader turns, UfBench3D.tsx), the
 *  return to the tank, and a silicone hose that carries the permeate to a
 *  graduated cylinder.  In the augmented view one channel of the stack is drawn
 *  enlarged on a panel at the right.  Geometry only: every number comes from
 *  sceneParams.ts.
 */
import type * as T from "three";
import type { Kit, KitScene } from "../../../glassLab/mountGlassLab.js";
import { buildBalance, buildDial, buildTag, buildThermometer, buildTintBody, buildTube, declutterTags, makeParts, paintSolid } from "../glass3dParts.js";
import { rampRgb } from "../sceneKit.js";
import { CYLINDER_ML } from "../ufBenchModel.js";
import { GAUGE_MAX_BAR, TANK_L, T_SCALE, collection, cylinderTag, fluxArrow, gaugeAngle, pegTint, sceneTags, thermoFraction, type UfSceneState } from "./sceneParams.js";

/** Geometry, metres, bench at y = 0 (a drawing). */
export const UF_DRAW = {
  tank: { x: -0.62, r: 0.1, floor: 0.24, h: 0.32 },
  pump: { x: -0.4, y: 0.09 },
  stack: { r: 0.115, y0: 0.2, plate: 0.017, plates: 9 },
  gauge: { x: 0.2, y: 0.8, r: 0.085 },
  valve: { x: 0.33, y: 0.52 },
  cylinder: { x: 0.32, z: 0.12, r: 0.03, h: 0.24 },
  meter: { x: 0.75, z: 0.12 },
  panel: { x: 0.75, y: 0.5, w: 0.46, h: 0.5 },
} as const;
export const UF_FOV = 30;

export function buildUfBench(kit: Kit): KitScene<UfSceneState> {
  const { THREE: T3, materials: M } = kit;
  const P = makeParts(kit), Q = makeParts(kit);   //  Q: the enlarged channel of the augmented view
  const D = UF_DRAW, steel = M.steel();
  const std = (color: number, roughness = 0.5, metalness = 0) => P.keep(new T3.MeshStandardMaterial({ color, roughness, metalness }));
  const cyl = (r: number, h: number, seg = 48) => new T3.CylinderGeometry(r, r, h, seg);
  const put = (g: T.BufferGeometry, m: T.Material, x: number, y: number, z = 0) => P.addOpaque(P.mesh(g, m, x, y, z));
  const lying = (o: T.Mesh): T.Mesh => { o.rotation.z = Math.PI / 2; return o; };
  const ramp = (x: number) => { const [r, g, b] = rampRgb(x); return new T3.Color().setRGB(r / 255, g / 255, b / 255, T3.SRGBColorSpace); };
  const water = new T3.Color(0xb9d9e6);
  const tint = (C: number): T.Color => { const u = pegTint(C); return u === null ? water : ramp(u); };
  const names: Array<() => void> = [];
  const label = (text: string, x: number, y: number, z = 0.02) => { const t = buildTag(kit, P, { x, y, z, rank: 0, fov: UF_FOV }); names.push(() => t.set(text)); };

  // ---- tank on its legs, graduated in litres
  const k = D.tank, black = std(0x2a2f35, 0.45, 0.3);
  for (const a of [0.5, 2.6, 4.71]) put(cyl(0.008, k.floor, 16), steel, k.x + 0.085 * Math.cos(a), k.floor / 2, 0.085 * Math.sin(a));
  put(cyl(k.r + 0.008, 0.016), steel, k.x, k.floor - 0.008);
  const rim = put(new T3.TorusGeometry(k.r + 0.003, 0.006, 12, 64), steel, k.x, k.floor + k.h); rim.rotation.x = Math.PI / 2;
  const tankH = (k.h - 0.03) * TANK_L.held / TANK_L.full;
  const tankTint = buildTintBody(kit, P, 0.85);
  const liquid = kit.see(new T3.Mesh(P.keep(cyl(k.r - 0.004, tankH)), tankTint.material), 3); liquid.position.set(k.x, k.floor + tankH / 2, 0);
  const face = kit.see(new T3.Mesh(P.keep(new T3.CircleGeometry(k.r - 0.004, 48)), M.glassSkin("meniscus")), 4); face.position.set(k.x, k.floor + tankH, 0); face.rotation.x = -Math.PI / 2;
  const wall = kit.see(new T3.Mesh(P.keep(new T3.CylinderGeometry(k.r, k.r, k.h, 64, 1, true)), M.glassSkin("wall")), 10); wall.position.set(k.x, k.floor + k.h / 2, 0);
  {
    const cv = document.createElement("canvas"); cv.width = 128; cv.height = 512;
    const g = cv.getContext("2d")!; g.fillStyle = g.strokeStyle = new T3.Color(0x1b2430).getStyle(); g.font = "700 34px system-ui, sans-serif"; g.textBaseline = "middle";
    for (let i = 1; i <= 8; i++) { const y = 512 * (1 - (i / 8) * (k.h - 0.03) / k.h) + 2; g.lineWidth = 4; g.beginPath(); g.moveTo(4, y); g.lineTo(i % 2 ? 26 : 44, y); g.stroke(); if (i % 2 === 0) g.fillText(`${i / 4 * TANK_L.full / 2} L`, 50, y); }
    const tex = P.keep(new T3.CanvasTexture(cv)); tex.colorSpace = T3.SRGBColorSpace; tex.anisotropy = 8;
    const marks = kit.see(new T3.Mesh(P.keep(new T3.CylinderGeometry(k.r + 0.001, k.r + 0.001, k.h, 24, 1, true, 0.05, 0.8)), P.keep(new T3.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false }))), 12);
    marks.position.set(k.x, k.floor + k.h / 2, 0);
  }
  //  the probe of the salt meter, hung from the rim
  put(cyl(0.007, 0.2, 20), black, k.x + 0.055, k.floor + k.h - 0.07, 0.03);
  label("tank", k.x - 0.13, k.floor + k.h + 0.03);

  // ---- pump and motor
  const pu = D.pump, motor = std(0x2f5d86, 0.45, 0.25);
  lying(put(cyl(0.05, 0.05), steel, pu.x, pu.y));
  lying(put(cyl(0.06, 0.012), steel, pu.x + 0.03, pu.y));
  lying(put(cyl(0.05, 0.15), motor, pu.x + 0.11, pu.y));
  for (let i = 0; i < 9; i++) lying(put(cyl(0.055, 0.005), motor, pu.x + 0.05 + i * 0.015, pu.y));
  put(new T3.BoxGeometry(0.06, 0.03, 0.05), motor, pu.x + 0.1, pu.y + 0.065);
  put(new T3.BoxGeometry(0.22, 0.03, 0.11), black, pu.x + 0.08, 0.015);
  const spin = put(new T3.BoxGeometry(0.004, 0.075, 0.012), black, pu.x - 0.028, pu.y);
  label("pump", pu.x + 0.08, 0.015, 0.09);

  // ---- the stack: piston, flanges, plates, tie rods
  const s = D.stack, plates = s.plates * s.plate, topY = s.y0 + 0.035 + plates + 0.035;
  put(new T3.BoxGeometry(0.34, 0.025, 0.3), black, 0, 0.0125);
  put(cyl(0.055, 0.13), std(0xb9bec4, 0.3, 0.8), 0, 0.09); put(cyl(0.032, 0.05), steel, 0, 0.18);
  put(cyl(s.r + 0.035, 0.035, 64), steel, 0, s.y0 + 0.0175); put(cyl(s.r + 0.035, 0.035, 64), steel, 0, topY - 0.0175);
  const amber = std(0xd9a552, 0.42), pale = std(0xf0ead8, 0.5), sheet = std(0xffffff, 0.6);
  const mid = (s.plates - 1) / 2;
  for (let i = 0; i < s.plates; i++) put(cyl(i === mid ? s.r + 0.006 : s.r, s.plate - 0.0025, 72), i === mid ? pale : amber, 0, s.y0 + 0.035 + (i + 0.5) * s.plate);
  const midY = s.y0 + 0.035 + (mid + 0.5) * s.plate;
  for (const e of [-1, 1]) put(cyl(s.r + 0.003, 0.003, 72), sheet, 0, midY + (e * s.plate) / 2);
  for (const a of [Math.PI / 5, (4 * Math.PI) / 5, (6 * Math.PI) / 5, (9 * Math.PI) / 5]) {
    const x = (s.r + 0.02) * Math.cos(a), z = (s.r + 0.02) * Math.sin(a);
    put(cyl(0.007, topY + 0.025, 20), steel, x, (topY + 0.025) / 2, z);
    put(new T3.CylinderGeometry(0.014, 0.014, 0.014, 6), steel, x, topY + 0.007, z);
  }
  //  the hand pump of the hydraulic piston
  const yellow = std(0xe8b400, 0.45);
  put(new T3.BoxGeometry(0.16, 0.022, 0.05), yellow, -0.02, 0.011, 0.235); lying(put(cyl(0.017, 0.12, 24), yellow, 0, 0.038, 0.235));
  const lever = put(cyl(0.005, 0.17, 12), black, -0.09, 0.09, 0.235); lever.rotation.z = 0.7;
  buildTube(kit, P, { points: [[0.06, 0.038, 0.235], [0.1, 0.03, 0.2], [0.09, 0.05, 0.12], [0.05, 0.07, 0.05]], r: 0.005, material: black, slack: true });
  label("plate stack with one membrane pair", 0, -0.02, 0.33);

  // ---- pipes, gauges and the valve
  const G = D.gauge, V = D.valve, retY = 0.62, back = -0.17;
  const inletY = s.y0 + 0.0175;
  buildTube(kit, P, { points: [[k.x, k.floor - 0.01, 0], [k.x, pu.y, 0], [pu.x - 0.02, pu.y, 0]], r: 0.011, material: steel, bend: 0.04 });
  buildTube(kit, P, { points: [[pu.x, pu.y + 0.04, 0], [pu.x, inletY, 0], [-s.r - 0.03, inletY, 0]], r: 0.011, material: steel, bend: 0.03 });
  buildTube(kit, P, { points: [[-G.x, inletY, 0], [-G.x, G.y - G.r, 0]], r: 0.007, material: steel });
  buildTube(kit, P, { points: [[0, topY - 0.005, 0], [0, V.y, 0], [V.x - 0.03, V.y, 0]], r: 0.011, material: steel, bend: 0.03 });
  buildTube(kit, P, { points: [[G.x, V.y, 0], [G.x, G.y - G.r, 0]], r: 0.007, material: steel });
  buildTube(kit, P, { points: [[V.x + 0.03, V.y, 0], [V.x + 0.11, V.y, 0], [V.x + 0.11, V.y, back], [V.x + 0.11, retY, back], [k.x, retY, back], [k.x, retY, 0], [k.x, k.floor + k.h - 0.05, 0]], r: 0.011, material: steel, bend: 0.03 });
  for (const e of [-1, 1]) { const c = put(new T3.ConeGeometry(0.026, 0.045, 24), steel, V.x + e * 0.02, V.y); c.rotation.z = (e * Math.PI) / 2; }
  const stem = put(cyl(0.006, 0.07, 16), steel, V.x, V.y, 0.035); stem.rotation.x = Math.PI / 2;
  label("retentate, back to the tank", -0.3, retY + 0.04, back);
  const dial = (id: string, x: number, caption: string) => buildDial(kit, P, { x, y: G.y, r: G.r, max: GAUGE_MAX_BAR, unit: "bar", caption, minor: 0.5, major: 2, angleOf: gaugeAngle, id, needle: 0.075 });
  const needleIn = dial("gauge-in", -G.x, "inlet"), needleOut = dial("gauge-out", G.x, "outlet");
  const thermo = buildThermometer(kit, P, { x: -0.86, bulbY: 0.05, len: 0.28, lo: T_SCALE.lo, hi: T_SCALE.hi, step: 5, major: 10, foot: true, id: "thermometer", unit: "°C" });

  // ---- permeate: silicone hose, cylinder on the balance
  const c = D.cylinder, pan = buildBalance(kit, P, { x: c.x, z: c.z, w: 0.15 }), clear = 0x8fc3dc;
  const silicone = P.keep(new T3.MeshStandardMaterial({ color: 0xf4f7f6, roughness: 0.35, transparent: true, opacity: 0.75 }));
  lying(put(cyl(0.007, 0.03, 16), pale, s.r + 0.015, midY, 0.03));
  buildTube(kit, P, { points: [[s.r + 0.025, midY, 0.03], [s.r + 0.08, midY + 0.02, 0.06], [c.x - 0.05, midY + 0.07, c.z], [c.x - 0.008, midY + 0.035, c.z], [c.x - 0.006, pan + c.h - 0.02, c.z]], r: 0.0055, material: silicone, slack: true, seeOrder: 6 });
  const glass = kit.see(new T3.Mesh(P.keep(new T3.CylinderGeometry(c.r, c.r, c.h, 48, 1, true)), M.glassSkin("wall")), 11); glass.position.set(c.x, pan + c.h / 2, c.z);
  put(cyl(c.r + 0.012, 0.006), P.keep(new T3.MeshStandardMaterial({ color: 0xdfeaee, roughness: 0.2 })), c.x, pan + 0.003, c.z);
  const markH = c.h * 0.78, permMat = P.keep(new T3.MeshBasicMaterial({ color: clear, transparent: true, opacity: 0.75, depthWrite: false, toneMapped: false }));
  const perm = kit.see(new T3.Mesh(P.keep(cyl(c.r - 0.003, 1)), permMat), 5); perm.position.set(c.x, pan, c.z);
  const ink = P.keep(new T3.MeshBasicMaterial({ color: 0x1b2430, transparent: true, toneMapped: false }));
  for (let i = 1; i <= CYLINDER_ML; i++) {
    const major = i % 5 === 0, m = kit.see(new T3.Mesh(P.keep(new T3.BoxGeometry(major ? 0.026 : 0.014, 0.0016, 0.001)), ink), 13);
    m.position.set(c.x + (major ? 0.004 : -0.002), pan + 0.006 + markH * i / CYLINDER_ML, c.z + c.r);
  }
  const drop = kit.see(new T3.Mesh(P.keep(new T3.SphereGeometry(0.0045, 12, 10)), permMat), 7);
  const cylTag = buildTag(kit, P, { x: c.x + 0.12, y: pan + 0.14, z: c.z, rank: 2, fov: UF_FOV });

  // ---- the salt meter
  const m = D.meter;
  put(new T3.BoxGeometry(0.42, 0.17, 0.1), std(0x59636e, 0.5), m.x, 0.085, m.z - 0.06);
  for (const e of [-1, 1]) put(new T3.BoxGeometry(0.19, 0.085, 0.004), black, m.x + e * 0.1, 0.07, m.z - 0.009);
  label("salt meter: NaCl", m.x, 0.143, m.z);
  buildTube(kit, P, { points: [[m.x - 0.17, 0.05, m.z - 0.06], [m.x - 0.26, 0.01, -0.12], [0.2, 0.004, -0.24], [-0.4, 0.004, -0.25], [k.x + 0.13, 0.03, -0.22], [k.x + 0.15, 0.3, -0.13], [k.x + 0.11, k.floor + k.h + 0.03, -0.03], [k.x + 0.07, k.floor + k.h + 0.05, 0.02], [k.x + 0.055, k.floor + k.h + 0.02, 0.03]], r: 0.003, material: black, slack: true });

  const reading = Object.entries({
    "gauge-in": [-G.x - 0.19, G.y + 0.02, 0.02], "gauge-out": [G.x + 0.19, G.y + 0.02, 0.02], thermometer: [-0.86, -0.02, 0.1],
    "salt-tank": [m.x - 0.1, 0.07, m.z + 0.01], "salt-permeate": [m.x + 0.1, 0.07, m.z + 0.01],
  } as const).map(([id, [x, y, z]]) => [id, buildTag(kit, P, { x, y, z, rank: 1, fov: UF_FOV })] as const);

  // ---- the enlarged channel (augmented view): plate, channel, wall layer, membrane, permeate side, plate
  const B = D.panel, group = new T3.Group(); kit.see(group, 14); group.renderOrder = 0;   //  a group's own order would lift it over the labels
 
  const faders: Array<{ m: T.Material; a: number }> = [];
  const flat = (color: number, a = 1): T.MeshBasicMaterial => { const x = P.keep(new T3.MeshBasicMaterial({ color, transparent: true, opacity: a, toneMapped: false, depthWrite: false })); faders.push({ m: x, a }); return x; };
  const y0 = B.y - B.h / 2, x0 = B.x - B.w / 2;
  const band = (lo: number, hi: number, mat: T.Material, order: number, z = 0) => {
    const o = new T3.Mesh(P.keep(new T3.PlaneGeometry(B.w, hi - lo)), mat); o.position.set(B.x, y0 + (lo + hi) / 2, z); o.renderOrder = order; o.layers.set(1); group.add(o); return o;
  };
  const Y = { plateLo: 0, slit: 0.06, membrane: 0.155, wall: 0.175, channel: 0.215, plateHi: 0.44, top: B.h } as const;
  const paper = band(-0.01, B.h + 0.01, flat(0xffffff, 0.95), 14, -0.002); paper.scale.x = 1.04;
  const amberF = flat(0xd9a552), slitMat = flat(0xe3eef2), chMat = flat(0xffffff), wallMat = flat(0xffffff), memMat = flat(0x4a5560);
  band(Y.plateLo, Y.slit, amberF, 15); band(Y.slit, Y.membrane, slitMat, 15); band(Y.membrane, Y.wall, memMat, 16);
  const layer = band(Y.wall, Y.channel, wallMat, 16); band(Y.wall, Y.plateHi, chMat, 15); band(Y.plateHi, Y.top, amberF, 15);
  //  pores: light gaps in the membrane
  const poreMat = flat(0xe3eef2);
  for (let i = 0; i < 22; i++) { const o = new T3.Mesh(P.keep(new T3.PlaneGeometry(0.004, Y.wall - Y.membrane)), poreMat); o.position.set(x0 + (i + 0.5) * (B.w / 22), y0 + (Y.membrane + Y.wall) / 2, 0.001); o.renderOrder = 17; o.layers.set(1); group.add(o); }
  const streakMat = flat(0xffffff, 0.55), streaks = Array.from({ length: 12 }, (_, i) => {
    const o = new T3.Mesh(P.keep(new T3.PlaneGeometry(0.05, 0.003)), streakMat); o.renderOrder = 17; o.layers.set(1); group.add(o); return { o, u: kit.rng(), y: Y.channel + 0.02 + (i % 6) * 0.036 };
  });
  const saltMat = flat(0x1b2430), saltRing = flat(0xffffff);
  const dotG = P.keep(new T3.CircleGeometry(0.0042, 14)), ringG = P.keep(new T3.CircleGeometry(0.006, 14));
  const dots = Array.from({ length: 34 }, (_, i) => {
    const o = new T3.Group(), a = new T3.Mesh(ringG, saltRing), b = new T3.Mesh(dotG, saltMat); a.renderOrder = 18; b.renderOrder = 19; b.position.z = 0.001; o.add(a, b); o.traverse((x) => x.layers.set(1)); group.add(o);
    return { o, u: kit.rng(), y: kit.rng(), through: i >= 24 };
  });
  const arrowMat = flat(0x1c6ea4), arrows = [0.14, 0.32, 0.5, 0.68, 0.86].map((f) => {
    const shaft = new T3.Mesh(P.keep(new T3.PlaneGeometry(0.007, 1)), arrowMat), head = new T3.Mesh(P.keep(new T3.CircleGeometry(0.012, 3, -Math.PI / 2)), arrowMat);
    for (const o of [shaft, head]) { o.renderOrder = 20; o.layers.set(1); group.add(o); }
    return { shaft, head, x: x0 + f * B.w };
  });
  //  the two lines from the stack to the panel
  const guide = P.keep(new T3.LineDashedMaterial({ color: 0x1b2430, transparent: true, dashSize: 0.012, gapSize: 0.01 })); faders.push({ m: guide, a: 0.7 });
  for (const y of [y0 - 0.01, y0 + B.h + 0.01]) {
    const l = new T3.Line(P.keep(new T3.BufferGeometry().setFromPoints([new T3.Vector3(s.r + 0.01, midY, 0), new T3.Vector3(x0 - 0.01, y, 0)])), guide); l.computeLineDistances(); l.renderOrder = 13; l.layers.set(1); group.add(l);
  }
  const pTag = (yy: number, d: { bg?: number; fg?: number; rank?: number } = {}) => buildTag(kit, Q, { x: B.x, y: y0 + yy, z: 0.01, rank: 3, fov: UF_FOV, ...d });
  const tChannel = pTag(Y.channel + 0.12), tPerm = pTag(Y.slit + 0.02), tWall = pTag(Y.wall + 0.045), tGel = pTag(Y.wall + 0.045, { bg: 0x9c2f23, fg: 0xffffff }), tTitle = pTag(Y.top - 0.02);

  /** seconds of collection, on the wall clock (the kit's own clock runs slow when the frames are slow) */
  let lastQ = NaN, since = 0, wall0 = 0;
  const wide = reading.map(([, tag]) => tag.sprite.position.clone()), cylWide = cylTag.sprite.position.clone();
  const meterTags = new Set(reading.filter(([id]) => id.startsWith("salt-")).map(([, tag]) => tag.sprite));
  /** a narrow picture: the names of the parts are left out and the readings stand clear of their instruments */
  const NARROW: Record<string, [number, number, number]> = { "gauge-in": [-0.53, 0.84, 0], "gauge-out": [0.53, 0.87, 0] };
  const memTint = new T3.Color();
  return {
    update(st, dt, t) {
      const text = sceneTags(st), w = M.weights().augmented, open = w > 0.5;
      needleIn(st.Pf); needleOut(st.Pr); thermo(thermoFraction(st.T));
      tankTint.set(tint(st.C));
      for (const f of names) f();
      const narrow = kit.renderer.domElement.clientWidth < 700;
      reading.forEach(([id, tag], i) => { tag.set(text[id]!); const n = narrow ? NARROW[id] : undefined; if (n) tag.sprite.position.set(...n); else tag.sprite.position.copy(wide[i]!); });
      if (narrow) cylTag.sprite.position.set(c.x, -0.06, 0.25); else cylTag.sprite.position.copy(cylWide);
      //  a new collection begins when the flow changes; a still picture shows the full cylinder
      const still = dt === 0, now = performance.now() / 1000, gone = now - wall0;
      wall0 = now;
      if (Number.isNaN(lastQ) || Math.abs(st.q - lastQ) > 1e-9) since = still ? st.dt : 0; else if (!still && gone < 1) since += gone;
      lastQ = st.q;
      const col = collection(st, since), h = Math.max(0.001, markH * col.mL / CYLINDER_ML);
      perm.scale.y = h; perm.position.y = pan + 0.006 + h / 2;
      const fall = pan + c.h - 0.03 - (pan + 0.006 + h), rate = 0.6 + 1.6 * fluxArrow(st.J), u = (t * rate) % 1;
      drop.visible = !col.full && !still && u < 0.55; drop.position.set(c.x - 0.006, pan + c.h - 0.03 - fall * (u / 0.55) ** 2, c.z);
      cylTag.set(cylinderTag(col));
      spin.rotation.x = t * 9;
      //  the membrane pair seen at the rim of the stack takes the tint of the wall
      paintSolid(sheet, memTint.set(0xffffff).lerp(tint(st.Cw), w));
      // the enlarged channel
      group.visible = w > 0.01;
      for (const f of faders) f.m.opacity = f.a * w;
      const gel = st.gel > 0.5;
      chMat.color.copy(tint(st.C)); wallMat.color.copy(tint(st.Cw)); layer.visible = st.Cw > 0;
      for (const k2 of streaks) { const v = (k2.u + t * 0.35) % 1; k2.o.position.set(x0 + 0.03 + v * (B.w - 0.06), y0 + k2.y, 0.002); }
      for (const d of dots) {
        d.o.visible = st.cs > 0;
        const v = (d.u + t * (d.through ? 0.12 : 0.3)) % 1;
        if (d.through) d.o.position.set(x0 + 0.02 + d.y * (B.w - 0.04), y0 + Y.channel + 0.02 - v * (Y.channel - Y.slit), 0.003);
        else d.o.position.set(x0 + 0.01 + v * (B.w - 0.02), y0 + Y.channel + 0.015 + d.y * (Y.plateHi - Y.channel - 0.03), 0.003);
      }
      const L = 0.08 * fluxArrow(st.J), aTop = Y.membrane;
      for (const a of arrows) { a.shaft.scale.y = L; a.shaft.position.set(a.x, y0 + aTop - L / 2, 0.004); a.head.position.set(a.x, y0 + aTop - L, 0.004); }
      tTitle.set("one channel, enlarged, not to scale"); tChannel.set(text.channel!); tPerm.set(text.permeate!); tWall.set(text.wall!); tGel.set(text.wall!);
      //  labels: those of the panel only in the augmented view
      for (const q of Q.tags) q.sprite.visible = false;
      const shown = Q.tags.filter((q) => q.sprite !== (gel ? tWall : tGel).sprite), own = narrow ? P.tags.filter((q) => q.rank > 0 && !meterTags.has(q.sprite)) : P.tags;
      for (const q of P.tags) q.sprite.visible = false;
      declutterTags(kit, { ...P, tags: open ? [...shown, ...own] : own });
    },
    dispose() { for (const p of [P, Q]) { p.objs.forEach((o) => kit.scene.remove(o)); p.disposables.forEach((d) => d.dispose()); } },
  };
}
