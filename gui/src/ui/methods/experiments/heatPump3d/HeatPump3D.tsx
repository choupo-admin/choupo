// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  HeatPump3D (C1010): the four devices of a vapour-compression heat pump as a
 *  glass loop on the bench: an evaporator and a condenser cut as glass shells
 *  with the fluid drawn slice by slice (liquid pool, clear vapour, tinted by
 *  its temperature), a glass compressor with a turning rotor, an expansion
 *  valve with mist after it, pipes that carry beads in the direction of flow,
 *  four thermometers, two dials and three energy arrows on one width scale.
 *  Every reading and every tint is a row of the cycle run (heatPumpScene.ts);
 *  the organs, their sizes and the speed of the flow are DRAWN.  Without WebGL2
 *  the consumer's fallback (the SVG schematic) is shown instead.
 */
import { useMemo, type ReactNode } from "react";
import type * as T from "three";
import type { Kit, KitScene } from "../../../glassLab/mountGlassLab.js";
import type { RoomOptions } from "../../../glassLab/room.js";
import type { ViewMode } from "../../../glassLab/modes.js";
import type { TierName } from "../../../glassLab/quality.js";
import { buildDial, buildThermometer, makeParts } from "../glass3dParts.js";
import { rampRgb } from "../sceneKit.js";
import { SceneLayout } from "../SceneLayout.js";
import { Text } from "@mantine/core";
import {
  HP_DRAW as D, HP_PIPES, HP_SCALES, arrowLabel, arrowWidth, bannerFor, beadCount, beadSpeed, condenserSlices, evaporatorSlices, gaugeAngle, instruments,
  isentropicMark, mistCount, pathPoint, phaseOf, tintOf, type CardRow, type HpSceneState, type Organ,
} from "./heatPumpScene.js";

const SILENT = (): Record<string, never> => ({});
export const HP_ROOM: RoomOptions = { benchY: 0, height: 2.2 };
export const HP_CAMERA = { position: [0.08, 0.5, 1.95] as [number, number, number], target: [0.08, 0.47, 0] as [number, number, number], fov: 38, far: 30 };
export const HP_LIGHT = { position: [-1.0, 1.6, 1.8] as [number, number, number], target: [0, 0.4, 0] as [number, number, number], extent: 1.3 };
const css = (T3: typeof import("three"), n: number) => new T3.Color(n).getStyle();

interface Layer { set(s: HpSceneState, t: number): void; dispose(): void }

function makeLayer(kit: Kit): Layer {
  const { THREE: T3, materials: M } = kit;
  const tracked: T.Object3D[] = [];
  const wrapped: Kit = { ...kit, see: (o, order) => { tracked.push(o); return kit.see(o, order); } };
  const P = makeParts(wrapped);
  const steel = M.steel();
  const liquidMats: { m: T.MeshPhysicalMaterial; of: (s: HpSceneState) => number }[] = [];
  const vapourMats: { m: T.MeshStandardMaterial; of: (s: HpSceneState) => number }[] = [];
  const liquidMat = (of: (s: HpSceneState) => number) => { const m = M.liquid({ tint: kit.ramp(0.1) }); liquidMats.push({ m, of }); return m; };
  const vapourMat = (of: (s: HpSceneState) => number) => {
    const m = P.keep(new T3.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, depthWrite: false, roughness: 0.4 })); vapourMats.push({ m, of }); return m;
  };
  const along = (a: readonly [number, number], b: readonly [number, number], r: number, mat: T.Material, see?: number): T.Mesh => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const o = new T3.Mesh(P.keep(new T3.CylinderGeometry(r, r, len, 20)), mat);
    o.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0);
    if (Math.abs(b[1] - a[1]) < 1e-9) o.rotation.z = Math.PI / 2;
    if (see !== undefined) kit.see(o, see); else P.addOpaque(o);
    return o;
  };

  //  the two exchangers: a glass shell and slices of fluid along it
  const exchanger = (c: { x: number; y: number; len: number; r: number }, id: Organ, slices: () => { liq: number; T: number }[]) => {
    const shell = kit.see(new T3.Mesh(P.keep(new T3.CylinderGeometry(c.r, c.r, c.len, 40, 1, true)), M.glassSkin("wall")), 10);
    shell.rotation.z = Math.PI / 2; shell.position.set(c.x, c.y, 0); shell.castShadow = false; kit.pickable(shell, id);
    kit.schematicTwin(shell);
    for (const sx of [-1, 1]) { const cap = P.mesh(new T3.CylinderGeometry(c.r + 0.006, c.r + 0.006, 0.014, 40), steel, c.x + sx * c.len / 2, c.y, 0); cap.rotation.z = Math.PI / 2; P.addOpaque(cap); }
    const n = D.slices, dx = c.len / n, ri = c.r - 0.005;
    const geo = P.keep(new T3.CylinderGeometry(ri, ri, dx * 0.985, 32));
    const parts = Array.from({ length: n }, (_, j) => {
      const x = c.x - c.len / 2 + dx * (j + 0.5);
      const v = new T3.Mesh(geo, vapourMat((s) => slices()[j]!.T * 0 + tintOf(s, slices()[j]!.T))); v.position.set(x, c.y, 0); kit.see(v, 3); kit.pickable(v, id);
      const l = new T3.Mesh(geo, liquidMat((s) => tintOf(s, slices()[j]!.T))); l.position.x = x; kit.see(l, 3); kit.pickable(l, id);
      return { v, l, x };
    });
    return { shell, update(sl: { liq: number }[]) { parts.forEach((p, j) => { const q = sl[j]!.liq; p.l.visible = q > 0.01; p.l.scale.y = Math.max(q, 0.01); p.l.position.y = c.y - ri + q * ri; }); } };
  };
  let evapNow: ReturnType<typeof evaporatorSlices> = [], condNow: ReturnType<typeof condenserSlices> = [];
  const evap = exchanger(D.evap, "evaporator", () => evapNow);
  const cond = exchanger(D.cond, "condenser", () => condNow);

  //  the pipes: a glass skin, a vapour core and a liquid core on every segment; the beads and the mist ride along them
  const pipeCores = ([1, 2, 3, 4] as const).map((n) => {
    const path = HP_PIPES[n], key = `T${n}`;
    const vm = vapourMat((s) => tintOf(s, s[key]!)), lm = liquidMat((s) => tintOf(s, s[key]!));
    const cores: { v: T.Mesh; l: T.Mesh }[] = [];
    for (let i = 0; i + 1 < path.length; i++) {
      const sk = along(path[i]!, path[i + 1]!, D.pipeR * 1.35, M.glassSkin("tube"), 10); sk.castShadow = false;
      cores.push({ v: along(path[i]!, path[i + 1]!, D.pipeR, vm, 3), l: along(path[i]!, path[i + 1]!, D.pipeR, lm, 3) });
    }
    return { n, path, cores };
  });

  //  the expansion valve and the compressor
  const vb = P.mesh(new T3.BoxGeometry(0.06, 0.1, 0.06), steel, D.valve.x, D.valve.y, 0); P.addOpaque(vb); kit.pickable(vb, "valve");
  P.addOpaque(P.mesh(new T3.CylinderGeometry(0.006, 0.006, 0.07, 16), steel, D.valve.x + 0.045, D.valve.y + 0.045, 0)).rotation.z = 0.6;
  P.addOpaque(P.mesh(new T3.CylinderGeometry(0.03, 0.03, 0.008, 24), steel, D.valve.x + 0.075, D.valve.y + 0.085, 0)).rotation.z = 0.6;
  const cc = D.comp;
  const casing = kit.see(new T3.Mesh(P.keep(new T3.CylinderGeometry(cc.r, cc.r, cc.len, 40, 1, true)), M.glassSkin("wall")), 10);
  casing.rotation.z = Math.PI / 2; casing.position.set(cc.x, cc.y, 0); casing.castShadow = false; kit.pickable(casing, "compressor"); kit.schematicTwin(casing);
  const gasN = 4, gdx = cc.len / gasN, gasGeo = P.keep(new T3.CylinderGeometry(cc.r - 0.005, cc.r - 0.005, gdx * 0.98, 32));
  Array.from({ length: gasN }, (_, j) => {
    const f = (j + 0.5) / gasN, m = vapourMat((s) => tintOf(s, s.T3! + (s.T4! - s.T3!) * f));
    const g = new T3.Mesh(gasGeo, m); g.position.set(cc.x - cc.len / 2 + gdx * (j + 0.5), cc.y, 0); kit.see(g, 3); kit.pickable(g, "compressor"); return g;
  });
  for (const sx of [-1, 1]) { const cap = P.mesh(new T3.CylinderGeometry(cc.r + 0.006, cc.r + 0.006, 0.014, 40), steel, cc.x + sx * cc.len / 2, cc.y, 0); cap.rotation.z = Math.PI / 2; P.addOpaque(cap); }
  const shaft = P.mesh(new T3.CylinderGeometry(0.012, 0.012, cc.len + 0.2, 16), steel, cc.x + 0.1, cc.y, 0); shaft.rotation.z = Math.PI / 2; P.addOpaque(shaft);
  const rotor = new T3.Group(); rotor.position.set(cc.x, cc.y, 0); kit.scene.add(rotor); P.objs.push(rotor);
  const vane = P.keep(new T3.BoxGeometry(0.012, cc.r * 1.5, 0.014));
  for (let i = 0; i < 8; i++) { const v = new T3.Mesh(vane, steel); v.rotation.x = (i / 8) * Math.PI * 2; v.position.set(((i % 4) - 1.5) * 0.04, 0, 0); v.castShadow = true; rotor.add(v); }
  const hub = new T3.Mesh(P.keep(new T3.CylinderGeometry(0.02, 0.02, cc.len * 0.9, 20)), steel); hub.rotation.z = Math.PI / 2; rotor.add(hub);

  //  beads and mist
  const bead = P.keep(new T3.IcosahedronGeometry(1, kit.tier.bubbleDetail));
  const beads = kit.pool(bead, M.bubble(), 4 * D.beadMax); kit.see(beads.mesh, 4);
  const mist = kit.pool(bead, M.bubble(), D.mistMax); kit.see(mist.mesh, 4);
  const mistSeed = Array.from({ length: D.mistMax }, () => ({ u: kit.rng(), v: 0.6 + 0.8 * kit.rng(), dy: (kit.rng() - 0.5) * 0.016, dz: (kit.rng() - 0.5) * 0.016 }));

  //  instruments
  const thermo = { lo: HP_SCALES.T.lo, hi: HP_SCALES.T.hi, step: 50, major: 100, len: D.thermoLen };
  const thermoAt: [number, number][] = [[-0.5, 0.7], [-0.5, 0.22], [0.5, 0.22], [0.5, 0.7]];
  const th = thermoAt.map(([x, y], i) => buildThermometer(wrapped, P, { x, bulbY: y, foot: false, id: `thermometer-${i + 1}`, ...thermo }));
  const dialLow = buildDial(wrapped, P, { x: 0.05, y: 0.46, r: D.dialR, max: HP_SCALES.pLow, unit: "bar", caption: "low side", minor: 1, major: 2, angleOf: (v) => gaugeAngle(v, HP_SCALES.pLow), id: "dial-low", stemFromY: D.evap.y + D.evap.r });
  const dialHigh = buildDial(wrapped, P, { x: 0.25, y: 0.93, r: D.dialR, max: HP_SCALES.pHigh, unit: "bar", caption: "high side", minor: 5, major: 10, angleOf: (v) => gaugeAngle(v, HP_SCALES.pHigh), id: "dial-high", stemFromY: D.cond.y + D.cond.r });
  const markGeo = P.keep(new T3.BoxGeometry(0.06, 0.004, 0.004));
  const mark = P.mesh(markGeo, P.keep(new T3.MeshBasicMaterial({ color: 0x0b7285, toneMapped: false })), 0.5, 0.7, -0.03, false); P.addOpaque(mark);

  //  labels: a canvas plane that redraws only when its text changes
  const label = (x: number, y: number, w: number) => {
    const cv = document.createElement("canvas"); cv.width = 512; cv.height = Math.round(512 * 0.17);
    const tex = P.keep(new T3.CanvasTexture(cv)); tex.colorSpace = T3.SRGBColorSpace;
    const m = P.keep(new T3.MeshBasicMaterial({ map: tex, toneMapped: false, transparent: true }));
    const pl = P.mesh(new T3.PlaneGeometry(w, w * 0.17), m, x, y, 0.03, false); P.addOpaque(pl);
    let last = "";
    return { plane: pl, set(text: string) {
      if (text === last) return; last = text;
      const g = cv.getContext("2d")!; g.clearRect(0, 0, cv.width, cv.height);
      g.fillStyle = css(T3, 0xf4f2ec); g.globalAlpha = 0.85; g.fillRect(0, 0, cv.width, cv.height); g.globalAlpha = 1;
      g.fillStyle = css(T3, 0x1b2430); g.font = "700 40px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, cv.width / 2, cv.height / 2);
      tex.needsUpdate = true;
    } };
  };
  const stateLab = [label(-0.5, 0.92, 0.3), label(-0.37, 0.41, 0.26), label(0.37, 0.41, 0.26), label(0.5, 0.92, 0.3)];
  const isenLab = label(0.76, 0.8, 0.3);
  const arrowQe = label(0.0, 0.03, 0.3), arrowQc = label(-0.25, 0.96, 0.3), arrowW = label(0.86, 0.55, 0.3);

  //  energy arrows: a shaft and a head of unit size, scaled to the width of ONE scale
  const arrow = (rot: number, x: number, y: number, color: number) => {
    const m = P.keep(new T3.MeshBasicMaterial({ color, toneMapped: false }));
    const g = new T3.Group(); g.position.set(x, y, 0.02); g.rotation.z = rot; kit.scene.add(g); P.objs.push(g);
    const sh = new T3.Mesh(P.keep(new T3.BoxGeometry(1, 0.1, 0.4)), m); sh.position.y = 0.05; g.add(sh);
    const hd = new T3.Mesh(P.keep(new T3.ConeGeometry(1.0, 0.05, 4)), m); hd.position.y = 0.125; g.add(hd);
    return (w: number) => { sh.scale.x = w; hd.scale.set(w * 1.8, 1, w * 0.8); sh.scale.z = w; };
  };
  const arrQe = arrow(0, -0.25, 0.04, 0x2b6cb0), arrQc = arrow(0, -0.25, D.cond.y + D.cond.r + 0.02, 0xc0392b), arrWk = arrow(Math.PI / 2, 0.95, D.comp.y, 0x1b2430);

  const ramp = (x: number) => { const [r, g, b] = rampRgb(x); return new T3.Color().setRGB(r / 255, g / 255, b / 255, T3.SRGBColorSpace); };
  const white = new T3.Color(1, 1, 1), tmp = new T3.Color();
  const { slices: N } = D;
  return {
    set(s, t) {
      evapNow = evaporatorSlices(s, N); condNow = condenserSlices(s, N);
      evap.update(evapNow); cond.update(condNow);
      const aug = M.weights().augmented;
      for (const { m, of } of liquidMats) { const c = ramp(of(s)); (m.userData.tint as T.Color).copy(c); m.emissive.copy(c).multiplyScalar(0.12); }
      for (const { m, of } of vapourMats) { tmp.copy(white).lerp(ramp(of(s)), aug); m.color.copy(tmp); }
      M.setWeights(M.weights());
      //  the phase of each pipe from the engine's vapour fraction of its state
      for (const pc of pipeCores) {
        const ph = phaseOf(s[`vf${pc.n}`]!);
        for (const c of pc.cores) { c.l.visible = ph === "liquid"; c.v.visible = ph !== "liquid"; }
      }
      //  beads: dense and slow in liquid, sparse and fast in vapour
      let k = 0;
      for (const pc of pipeCores) {
        const vf = s[`vf${pc.n}`]!, nb = beadCount(vf), sp = beadSpeed(vf);
        for (let i = 0; i < nb; i++) { const [x, y] = pathPoint(pc.path, (i / nb + t * sp) % 1); beads.set(k++, x, y, 0, 0.006, 0.006, 0.006); }
      }
      beads.setCount(k); beads.flush();
      const nm = mistCount(s.vf2!), p2 = HP_PIPES[2];
      for (let i = 0; i < nm; i++) { const m = mistSeed[i]!, [x, y] = pathPoint(p2, (m.u + t * 0.15 * m.v) % 1); mist.set(i, x + m.dy, y, m.dz, 0.0035, 0.0035, 0.0035); }
      mist.setCount(nm); mist.flush();
      rotor.rotation.x = t * 3.0;  //  ILLUSTRATIVE speed
      const ins = instruments(s);
      ins.slice(0, 4).forEach((i, n) => { th[n]!(i.fraction); stateLab[n]!.set(`${n + 1}: ${phaseOf(s[`vf${n + 1}`]!)}, ${i.label}`); });
      dialLow(ins[4]!.value); dialHigh(ins[5]!.value);
      const im = isentropicMark(s); mark.position.y = 0.7 + 0.01 + im.fraction * D.thermoLen; isenLab.plane.position.y = mark.position.y; isenLab.set(im.label);
      arrQe(arrowWidth(s.aQe!)); arrQc(arrowWidth(s.aQc!)); arrWk(arrowWidth(s.aW!));
      arrowQe.set(arrowLabel("Qe", s)); arrowQc.set(arrowLabel("Qc", s)); arrowW.set(arrowLabel("W", s));
    },
    dispose() {
      tracked.forEach((o) => kit.scene.remove(o));
      P.objs.forEach((o) => kit.scene.remove(o));
      beads.dispose(); mist.dispose();
      P.disposables.forEach((d) => d.dispose());
      liquidMats.forEach(({ m }) => m.dispose());
    },
  };
}

export function buildHeatPump(kit: Kit): KitScene<HpSceneState> {
  const layer = makeLayer(kit);
  return { update(s, _dt, t) { layer.set(s, t); }, dispose() { layer.dispose(); } };
}

export interface HeatPump3DProps {
  state: HpSceneState;
  /** the card of the picked organ and the badge rows (rows of the run, each tagged engine or page) */
  card: CardRow[];
  title: string;
  onPick?(organ: Organ): void;
  fallback: ReactNode;
  cardExtra?: ReactNode;
  height?: number;
  mode?: ViewMode;
  tier?: TierName;
  frozenTime?: number;
}

const ORGAN_IDS: Record<string, Organ> = { evaporator: "evaporator", condenser: "condenser", compressor: "compressor", valve: "valve" };

export default function HeatPump3D(p: HeatPump3DProps) {
  const build = useMemo(() => buildHeatPump, []);
  const onPick = (id: string) => { const o = ORGAN_IDS[id]; if (o && p.onPick) p.onPick(o); };
  return (
    <SceneLayout id="hp" build={build} state={p.state} room={HP_ROOM} camera={HP_CAMERA} light={HP_LIGHT} soundMap={SILENT}
      title={p.title} rows={p.card.map((r) => ({ label: `${r.label} (${r.origin})`, value: r.value }))}
      hint="click an organ to pick its card" banner={bannerFor(p.state)} onPick={onPick} fallback={p.fallback}
      height={p.height} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime}
      cardExtra={p.cardExtra ?? <Text size="xs" c="dimmed">tint: temperature, scaled to this run</Text>} />
  );
}
