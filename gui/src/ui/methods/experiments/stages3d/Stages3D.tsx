// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Stages3D (C1004 S3): a turbine or a compressor in a glass cut-away, stage by
 *  stage.  A horizontal casing with its upper half cut away, a rotor drum on a
 *  shaft, one fixed row (stator) and one moving row (rotor) per stage, the gas
 *  segment of each stage tinted by the engine's outlet temperature, a dial and
 *  a thermometer over the stations, and (intercooled compressor) a cooler
 *  between two stages.  Every reading is a row of a recorded run
 *  (stagesScene.ts); the blades, the taper and the speed are DRAWN.  Reusable
 *  by a chapter with another chain of machines: the layer is rebuilt from the
 *  stage count, the direction and the cooler flag.  Without WebGL2 the
 *  consumer's fallback (the SVG strip) is shown instead.
 */
import { useMemo, type ReactNode } from "react";
import { Paper, Text } from "@mantine/core";
import type * as T from "three";
import { GlassLabView } from "../../../glassLab/GlassLabView.js";
import type { Kit, KitScene } from "../../../glassLab/mountGlassLab.js";
import type { RoomOptions } from "../../../glassLab/room.js";
import type { ViewMode } from "../../../glassLab/modes.js";
import type { TierName } from "../../../glassLab/quality.js";
import { buildDial, buildThermometer, makeParts } from "../glass3dParts.js";
import {
  BANNER, MAX_STAGES, P_MAX_BAR, STAGES_DRAW as D, T_SCALE, bannerFor, casingRadius, casingSections, exchangerPlacement, gaugeAngle, layout, rampRgb,
  slotKey, stationOf, stationsShown, thermoFraction, tintPosition, type CardRow, type StagesSceneState,
} from "./stagesScene.js";

export { BANNER, bannerFor };
const SILENT = (): Record<string, never> => ({});
export const STAGES_ROOM: RoomOptions = { benchY: 0, height: 2.0 };
export const STAGES_CAMERA = { position: [0.0, 0.85, 1.6] as [number, number, number], target: [0, 0.2, 0] as [number, number, number], fov: 40, far: 30 };
export const STAGES_LIGHT = { position: [-1.0, 1.4, 1.7] as [number, number, number], target: [0, 0.15, 0] as [number, number, number], extent: 1.1 };

interface Layer { set(s: StagesSceneState, t: number): void; dispose(): void }

/** The drawing for one stage count, direction, cooler flag and set of stations; rebuilt when one of them changes. */
function makeLayer(kit: Kit, n: number, down: boolean, cooled: boolean, stations: number[]): Layer {
  const { THREE: T3, materials: M } = kit;
  const tracked: T.Object3D[] = [];
  const wrapped: Kit = { ...kit, see: (o, order) => { tracked.push(o); return kit.see(o, order); } };
  const P = makeParts(wrapped);
  const steel = M.steel();
  const AX = D.axisY, v2 = (r: number, y: number) => new T3.Vector2(r, y);
  const { stages, coolers } = layout(n, cooled);
  const x0 = -D.len / 2;
  const R = (x: number) => casingRadius(x, down);
  const pickId = (k: number) => `stage-${k}`;

  //  glass casing, upper half cut away, one section per stretch between coolers: an intercooler is OUTSIDE the machine
  for (const [sa, sb] of casingSections(n, cooled)) {
    const xs = [sa, ...stages.flatMap(([a, b]) => [a, b]).filter((x) => x > sa && x < sb), sb];
    const outer = xs.map((x) => v2(R(x) + D.wall, x)), inner = xs.map((x) => v2(R(x), x)).reverse();
    const wall = kit.see(new T3.Mesh(P.keep(new T3.LatheGeometry([...outer, ...inner, outer[0]!], 64, 0, Math.PI)), M.glassSkin("wall")), 10);
    wall.rotation.z = -Math.PI / 2; wall.position.y = AX; wall.castShadow = false; tracked.push(wall); kit.pickable(wall, "casing");
  }

  //  rotor drum, shaft stubs, bearing pedestals
  const alongX = (g: T.BufferGeometry, m: T.Material, x: number) => { const o = P.mesh(g, m, x, AX, 0); o.rotation.z = Math.PI / 2; return P.addOpaque(o); };
  alongX(new T3.CylinderGeometry(D.hubR, D.hubR, D.len, 32), steel, 0);
  for (const sx of [-1, 1]) {
    alongX(new T3.CylinderGeometry(0.008, 0.008, 0.12, 20), steel, sx * (D.len / 2 + 0.06));
    P.addOpaque(P.mesh(new T3.BoxGeometry(0.06, AX - 0.012, 0.08), steel, sx * (D.len / 2 + 0.03), (AX - 0.012) / 2, 0));
  }

  //  gas segments (lower half), each tinted by its own state; the inlet duct and, when cooled, the cooler gaps
  const mats: T.MeshPhysicalMaterial[] = [];
  const gasBody = (a: number, b: number, id: string | null) => {
    const m = M.liquid({ tint: kit.ramp(0.1) }); mats.push(m);
    const ra = R(a) - 0.0006, rb = R(b) - 0.0006;
    const prof = [v2(ra, a), v2(rb, b), v2(D.hubR, b), v2(D.hubR, a), v2(ra, a)];
    const mesh = new T3.Mesh(P.keep(new T3.LatheGeometry(prof, 48, 0, Math.PI)), m);
    mesh.rotation.z = -Math.PI / 2; mesh.position.y = AX; kit.see(mesh, 3); tracked.push(mesh);
    if (id) kit.pickable(mesh, id);
    return mats.length - 1;
  };
  const stageMat = stages.map(([a, b], i) => gasBody(a, b, pickId(i + 1)));
  //  the exchanger of each cooler stands beside the machine; two pipes leave section k and re-enter section k+1
  const pipeMat = () => P.keep(new T3.MeshStandardMaterial({ color: 0x888888, roughness: 0.35, metalness: 0.3 }));
  const pipes: { m: T.MeshStandardMaterial; at: "out" | "in"; k: number }[] = [];
  const exMat: { m: T.MeshPhysicalMaterial; k: number }[] = [];
  coolers.forEach(([a, b], k) => {
    const ex = exchangerPlacement(a, b), yp = AX - 0.05;
    const shell = kit.see(new T3.Mesh(P.keep(new T3.CylinderGeometry(ex.r, ex.r, ex.len, 32)), M.glassSkin("wall")), 10);
    shell.rotation.z = Math.PI / 2; shell.position.set(ex.x, ex.y, ex.z); shell.castShadow = false; tracked.push(shell);
    const gm = M.liquid({ tint: kit.ramp(0.1) }); mats.push(gm); exMat.push({ m: gm, k });
    const body = new T3.Mesh(P.keep(new T3.CylinderGeometry(ex.r - 0.003, ex.r - 0.003, ex.len - 0.01, 32)), gm);
    body.rotation.z = Math.PI / 2; body.position.set(ex.x, ex.y, ex.z); kit.see(body, 3); tracked.push(body);
    for (const sx of [-1, 1]) {
      const cap = P.mesh(new T3.CylinderGeometry(ex.r + 0.004, ex.r + 0.004, 0.008, 32), steel, ex.x + sx * ex.len / 2, ex.y, ex.z); cap.rotation.z = Math.PI / 2; P.addOpaque(cap);
    }
    for (const [at, x] of [["out", a - 0.008], ["in", b + 0.008]] as const) {
      const m = pipeMat(); pipes.push({ m, at, k: k + 1 });
      const len = ex.z - 0.0, pipe = P.mesh(new T3.CylinderGeometry(0.006, 0.006, len, 16), m, x, yp, len / 2); pipe.rotation.x = Math.PI / 2; P.addOpaque(pipe);
      const riser = P.mesh(new T3.CylinderGeometry(0.006, 0.006, Math.abs(yp - ex.y) + 0.006, 16), m, x, (yp + ex.y) / 2, ex.z); P.addOpaque(riser);
    }
  });

  //  blade rows: a stator (fixed, darker) and a rotor (turning) in every stage
  const bladeGeo = P.keep(new T3.BoxGeometry(D.rowThick, 1, 0.014));
  const statorMat = P.keep(new T3.MeshStandardMaterial({ color: 0x59636e, roughness: 0.45, metalness: 0.8 }));
  const rotor = new T3.Group(); rotor.position.y = AX; kit.scene.add(rotor); P.objs.push(rotor);
  const dummy = new T3.Object3D(), q = new T3.Quaternion(), ax = new T3.Vector3(1, 0, 0);
  const row = (x: number, isRotor: boolean) => {
    const h = Math.max(0.004, R(x) - 0.002 - D.hubR), im = new T3.InstancedMesh(bladeGeo, isRotor ? steel : statorMat, D.blades);
    for (let i = 0; i < D.blades; i++) {
      const a = (i / D.blades) * 2 * Math.PI, rm = D.hubR + h / 2;
      q.setFromAxisAngle(ax, a); dummy.position.set(x, rm * Math.cos(a), rm * Math.sin(a)); dummy.quaternion.copy(q); dummy.scale.set(1, h, 1);
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    }
    im.castShadow = true; im.receiveShadow = true;
    if (isRotor) rotor.add(im); else { im.position.y = AX; kit.scene.add(im); P.objs.push(im); }
  };
  for (const [a, b] of stages) { row(a + 0.3 * (b - a), false); row(a + 0.7 * (b - a), true); }

  //  instruments over the stations: a thermometer dips into the gas, a dial sits above it
  const thermo = { lo: T_SCALE.lo, hi: T_SCALE.hi, step: 50, major: 250, len: D.thermoLen };
  const xOf = (i: number) => (i === 0 ? x0 : stages[i - 1]![1]);
  const setters = stations.map((i) => {
    const x = xOf(i) + (i === 0 ? 0.03 : -0.03), top = AX + R(xOf(i)) + D.wall;
    const t = buildThermometer(wrapped, P, { x, bulbY: AX, foot: false, id: `thermometer-${i}`, ...thermo });
    const p = buildDial(wrapped, P, { x: x + 0.07, y: AX + D.dialLift, r: D.dialR, max: P_MAX_BAR, unit: "bar", caption: i === 0 ? "feed" : `stage ${i} out`,
      minor: 1, major: 5, angleOf: gaugeAngle, id: `gauge-${i}`, stemFromY: top });
    return { i, t, p };
  });

  const ramp = (x: number) => { const [r, g, b] = rampRgb(x); return new T3.Color().setRGB(r / 255, g / 255, b / 255, T3.SRGBColorSpace); };
  const tint = (m: T.MeshPhysicalMaterial, Tk: number, s: StagesSceneState) => { const c = ramp(tintPosition(Tk, s.tLo!, s.tHi!)); (m.userData.tint as T.Color).copy(c); m.emissive.copy(c).multiplyScalar(0.12); };
  return {
    set(s, t) {
      stages.forEach((_, k) => tint(mats[stageMat[k]!]!, s[slotKey("To", k + 1)]!, s));
      exMat.forEach(({ m, k }) => tint(m, s[slotKey("Ti", k + 2)]!, s));
      //  pipe out: the outlet of stage k; pipe in: the cooler's outlet, the inlet of stage k + 1
      for (const { m, at, k } of pipes) m.color.copy(ramp(tintPosition(s[slotKey(at === "out" ? "To" : "Ti", at === "out" ? k : k + 1)]!, s.tLo!, s.tHi!)));
      M.setWeights(M.weights());
      for (const { i, t: th, p } of setters) { const st = stationOf(s, i); th(thermoFraction(st.T)); p(st.P / 1e5); }
      rotor.rotation.x = t * 1.2;  //  ILLUSTRATIVE speed
    },
    dispose() {
      tracked.forEach((o) => kit.scene.remove(o));
      P.objs.forEach((o) => kit.scene.remove(o));
      P.disposables.forEach((d) => d.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}

export function buildStages(kit: Kit): KitScene<StagesSceneState> {
  let layer: Layer | null = null, key = "";
  return {
    update(s, _dt, t) {
      const n = Math.max(1, Math.min(MAX_STAGES, Math.round(s.n!))), down = s.down! > 0.5, cooled = s.cooled! > 0.5, sel = Math.round(s.sel!);
      const stations = stationsShown(n, sel), k = `${n}|${down}|${cooled}|${stations.join(",")}`;
      if (k !== key) { layer?.dispose(); layer = makeLayer(kit, n, down, cooled, stations); key = k; }
      layer!.set(s, t);
    },
    dispose() { layer?.dispose(); layer = null; },
  };
}

export interface Stages3DProps {
  state: StagesSceneState;
  /** the card of the picked stage (rows of the run) */
  card: CardRow[];
  title: string;
  onPick?(stage: number): void;
  fallback: ReactNode;
  height?: number;
  mode?: ViewMode;
  tier?: TierName;
  frozenTime?: number;
}

export default function Stages3D(p: Stages3DProps) {
  const build = useMemo(() => buildStages, []);
  const card = (
    <Paper p="xs" withBorder shadow="xs" style={{ flex: "0 0 260px", maxWidth: "100%", alignSelf: "flex-start", background: "var(--mantine-color-body)" }} data-testid="stages-card">
      <Text size="sm" fw={600}>{p.title}</Text>
      {p.card.map((r) => <Text size="xs" key={r.label}>{r.label}: {r.value}</Text>)}
      <Text size="xs" c="dimmed">click a gas segment to pick its stage</Text>
    </Paper>
  );
  const onPick = (id: string) => { const m = /^stage-(\d+)$/.exec(id); if (m && p.onPick) p.onPick(Number(m[1])); };
  //  the card is a SIBLING of the scene, never inside its overlay: beside it on a wide screen, below it on a phone
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-start", padding: "0 16px" }} data-testid="stages-layout">
      <div style={{ flex: "1 1 520px", minWidth: 0 }} data-testid="stages-scene">
        <GlassLabView build={build} state={p.state} room={STAGES_ROOM} soundMap={SILENT} camera={STAGES_CAMERA} light={STAGES_LIGHT}
          fallback={p.fallback} height={p.height ?? 480} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime} onPick={onPick}
          banner={<Text size="xs" c="dimmed" data-testid="stages-banner">{bannerFor(p.state.tLo!, p.state.tHi!)}</Text>} />
      </div>
      {card}
    </div>
  );
}
