// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Throttle3D (C679 L4): an insulated glass tube with a needle valve, a high
 *  pressure side and a low pressure side, a thermometer and a dial gauge on
 *  each, the gas tinted by temperature so that the cooling (or the warming) of
 *  the gas across the valve is seen; the reversible piston between the same
 *  pressures stands beside it.  Every reading is an engine row
 *  (throttleModel.ts).  SCHEMATIC: the piston's volume is not computed and is
 *  drawn at one fixed height; the tint and the scales are a drawing choice.
 *  Without WebGL2 the consumer's fallback (the SVG bench) is shown instead.
 */
import { useMemo, type ReactNode } from "react";
import { Paper, Text } from "@mantine/core";
import type * as T from "three";
import { GlassLabView } from "../../../glassLab/GlassLabView.js";
import type { Kit, KitScene } from "../../../glassLab/mountGlassLab.js";
import type { RoomOptions } from "../../../glassLab/room.js";
import type { GripSet } from "../../../glassLab/grips.js";
import type { ViewMode } from "../../../glassLab/modes.js";
import type { TierName } from "../../../glassLab/quality.js";
import { buildDial, buildThermometer, makeParts } from "../glass3dParts.js";
import {
  P_HIGH_MAX, P_LOW_MAX, T_SCALE, THROTTLE_DRAW as D, gaugeAngle, readout, thermoFraction, tintPosition, type ThrottleSceneState,
} from "./throttleScene.js";

export const BANNER = "States computed by the engine.  The tint and the scales are a drawing choice; the piston is drawn at one fixed height (its volume is not drawn to scale).  The motion between two rests is eased and ILLUSTRATIVE.";
const SILENT = (): Record<string, never> => ({});
const RO = D.ri + D.wall;

export const THROTTLE_ROOM: RoomOptions = { benchY: 0, height: 2.0 };
export const THROTTLE_CAMERA = { position: [0.46, 0.3, 1.85] as [number, number, number], target: [0.16, 0.2, 0] as [number, number, number], fov: 22, far: 30 };
export const THROTTLE_LIGHT = { position: [-1.0, 1.3, 1.6] as [number, number, number], target: [0.16, 0.2, 0] as [number, number, number], extent: 0.9 };

export function buildThrottle(kit: Kit): KitScene<ThrottleSceneState> {
  const { THREE: T3, materials: M } = kit;
  const P = makeParts(kit);
  const v2 = (r: number, y: number) => new T3.Vector2(r, y);
  const steel = M.steel();
  const AX = D.axisY, L = D.half;
  const foam = P.keep(new T3.MeshStandardMaterial({ color: 0xe9e2c4, roughness: 0.92 }));

  //  the tube: a lathe profile about y, laid along x
  const prof = [v2(RO, -L), v2(RO, L), v2(D.ri, L), v2(D.ri, -L), v2(RO, -L)];
  const wall = kit.see(new T3.Mesh(P.keep(new T3.LatheGeometry(prof, 64)), M.glassSkin("wall")), 10);
  wall.rotation.z = Math.PI / 2; wall.position.y = AX; wall.castShadow = false; kit.pickable(wall, "tube");
  const alongX = (g: T.BufferGeometry, m: T.Material, x: number, y = AX, z = 0) => { const o = P.mesh(g, m, x, y, z); o.rotation.z = Math.PI / 2; return P.addOpaque(o); };
  for (const sx of [-1, 1]) {
    alongX(new T3.CylinderGeometry(RO + 0.004, RO + 0.004, 0.014, 48), steel, sx * (L + 0.007));
    alongX(new T3.CylinderGeometry(0.006, 0.006, 0.06, 16), steel, sx * (L + 0.044));
    P.addOpaque(P.mesh(new T3.BoxGeometry(0.05, AX - RO - 0.002, 0.07), steel, sx * 0.22, (AX - RO - 0.002) / 2, 0));
  }

  //  the needle valve in the middle: body, plug, bonnet, handwheel, and the insulation around it
  alongX(new T3.CylinderGeometry(RO + 0.006, RO + 0.006, 2 * D.valveHalf, 48), steel, 0);
  const plug = alongX(new T3.ConeGeometry(0.014, 0.034, 24), steel, 0);
  plug.rotation.z = -Math.PI / 2;
  P.addOpaque(P.mesh(new T3.CylinderGeometry(0.011, 0.011, 0.055, 20), steel, 0, AX + RO + 0.03, 0));
  P.addOpaque(P.mesh(new T3.CylinderGeometry(0.03, 0.03, 0.008, 40), steel, 0, AX + RO + 0.062, 0));
  kit.pickable(P.objs[P.objs.length - 1]!, "valve");
  alongX(new T3.CylinderGeometry(RO + 0.014, RO + 0.014, 0.05, 48), foam, -0.045);
  alongX(new T3.CylinderGeometry(RO + 0.014, RO + 0.014, 0.05, 48), foam, 0.045);

  //  the two gas bodies, each tinted by its own temperature
  const mats = [0, 1].map(() => M.liquid({ tint: kit.ramp(0.1) }));
  const gasLen = L - D.valveHalf - 0.004;
  const bodies = mats.map((m, i) => {
    const b = new T3.Mesh(P.keep(new T3.CylinderGeometry(D.ri - 0.0004, D.ri - 0.0004, gasLen, 48)), m);
    b.rotation.z = Math.PI / 2; b.position.set((i === 0 ? -1 : 1) * (D.valveHalf + 0.002 + gasLen / 2), AX, 0);
    kit.see(b, 3); kit.pickable(b, i === 0 ? "high" : "low"); return b;
  });
  void bodies;

  //  a thermometer dips into each side; a dial gauge sits on a pipe above each end
  const thermo = { lo: T_SCALE.lo, hi: T_SCALE.hi, step: 25, major: 50, len: 0.16 };
  const setHigh = buildThermometer(kit, P, { x: -0.15, bulbY: AX, foot: false, id: "thermometer-high", ...thermo });
  const setLow = buildThermometer(kit, P, { x: 0.15, bulbY: AX, foot: false, id: "thermometer-low", ...thermo });
  const dialY = 0.33;
  const setPh = buildDial(kit, P, { x: -0.30, y: dialY, r: 0.055, max: P_HIGH_MAX / 1e5, unit: "bar", caption: "high side", minor: 10, major: 50, angleOf: (b) => gaugeAngle(b * 1e5, P_HIGH_MAX), id: "gauge-high", stemFromY: AX + RO });
  const setPl = buildDial(kit, P, { x: 0.30, y: dialY, r: 0.055, max: P_LOW_MAX / 1e5, unit: "bar", caption: "low side", minor: 0.1, major: 0.5, angleOf: (b) => gaugeAngle(b * 1e5, P_LOW_MAX), id: "gauge-low", stemFromY: AX + RO });

  //  the reversible piston beside it: a glass cylinder, a tinted gas body, a steel head and rod (one fixed height)
  const PX = D.pistonX, yF = 0.024, pr = 0.04, gasH = 0.12;
  const pprof = [v2(0.0001, 0.012), v2(pr + 0.009, 0.012), v2(pr + 0.009, yF + D.pistonH), v2(pr, yF + D.pistonH), v2(pr, yF + 0.004), v2(pr - 0.003, yF), v2(0.0001, yF)];
  const pw = kit.see(new T3.Mesh(P.keep(new T3.LatheGeometry(pprof, 64)), M.glassSkin("wall")), 10); pw.position.x = PX; pw.castShadow = false; kit.pickable(pw, "piston");
  P.addOpaque(P.mesh(new T3.CylinderGeometry(0.075, 0.08, 0.012, 48), steel, PX, 0.006, 0));
  const pmat = M.liquid({ tint: kit.ramp(0.1) });
  const pgas = new T3.Mesh(P.keep(new T3.CylinderGeometry(pr - 0.0004, pr - 0.0004, gasH, 48)), pmat);
  pgas.position.set(PX, yF + gasH / 2, 0); kit.see(pgas, 3);
  const head = P.addOpaque(P.mesh(new T3.CylinderGeometry(pr - 0.0006, pr - 0.0006, 0.012, 48), steel, PX, yF + gasH + 0.006, 0));
  const rod = P.addOpaque(P.mesh(new T3.CylinderGeometry(0.005, 0.005, 0.12, 16), steel, PX, yF + gasH + 0.07, 0));
  const group = [pw, pgas, head, rod];
  const setPiston = buildThermometer(kit, P, { x: PX + 0.14, bulbY: 0.12, foot: true, id: "thermometer-piston", ...thermo });

  const tintAll = (m: T.MeshPhysicalMaterial, T0: number) => { (m.userData.tint as T.Color).copy(kit.ramp(tintPosition(T0))); m.emissive.copy(kit.ramp(tintPosition(T0))).multiplyScalar(0.12); };
  return {
    update(s) {
      tintAll(mats[0]!, s.Tin); tintAll(mats[1]!, s.Tout); tintAll(pmat, s.Tpis);
      M.setWeights(M.weights());
      setHigh(thermoFraction(s.Tin)); setLow(thermoFraction(s.Tout)); setPiston(thermoFraction(s.Tpis));
      setPh(s.Pin / 1e5); setPl(s.Pout / 1e5);
      const on = s.hasPiston > 0.5;
      for (const o of group) o.visible = on;
    },
    dispose() {
      P.objs.forEach((o) => kit.scene.remove(o));
      P.disposables.forEach((d) => d.dispose());
    },
  };
}

export interface Throttle3DProps {
  state: ThrottleSceneState;
  fallback: ReactNode;
  /** the parts the reader operates */
  grips?: GripSet;
  height?: number;
  mode?: ViewMode;
  tier?: TierName;
  frozenTime?: number;
}

export default function Throttle3D(p: Throttle3DProps) {
  const build = useMemo(() => buildThrottle, []);
  const card = (
    <Paper p="xs" withBorder shadow="xs" style={{ maxWidth: 260 }} data-testid="throttle-readout">
      <Text size="sm" fw={600}>States of the valve</Text>
      {readout(p.state).map((r) => <Text size="xs" key={r.label}>{r.label}: {r.value}</Text>)}
    </Paper>
  );
  return (
    <GlassLabView build={build} state={p.state} room={THROTTLE_ROOM} soundMap={SILENT} camera={THROTTLE_CAMERA} light={THROTTLE_LIGHT}
      fallback={p.fallback} grips={p.grips} height={p.height ?? 460} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime}
      legend={card} banner={<Text size="xs" c="dimmed">{BANNER}</Text>} />
  );
}
