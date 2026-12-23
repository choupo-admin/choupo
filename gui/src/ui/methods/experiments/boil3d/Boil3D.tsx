// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Boil3D (C679 L5): a binary charge boiled in a glass cylinder under a
 *  weighted piston at constant pressure, on a hot plate.  The liquid falls and
 *  the vapour grows as the vapour fraction rises and the piston lifts with it;
 *  bubbles rise while both phases are present; the liquid and the vapour are
 *  tinted by their benzene fraction (augmented colours) and a thermometer reads
 *  the charge.  Every reading is an engine row (boilModel.ts).  SCHEMATIC: the
 *  heights follow the vapour fraction and are not to scale; the bubbles are
 *  drawn.  Without WebGL2 the consumer's fallback (the SVG bench) is shown.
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
import { buildThermometer, makeParts } from "../glass3dParts.js";
import {
  BOIL_DRAW as D, T_SCALE, bubbleActivity, liquidHeight, pistonRise, readout, thermoFraction, tintPosition, vapourHeight, type BoilSceneState,
} from "./boilScene.js";

export const BANNER = "States computed by the engine.  Schematic: the heights follow the vapour fraction and are NOT to scale, the bubbles are drawn.  The liquid and the vapour are tinted by their benzene fraction.";
const SILENT = (): Record<string, never> => ({});
const RO = D.ri + D.wall;

export const BOIL_ROOM: RoomOptions = { benchY: 0, height: 2.0, stand: { outerRadius: RO, clampYs: [0.14], rodTop: 0.7 } };
export const BOIL_CAMERA = { position: [0.5, 0.4, 1.85] as [number, number, number], target: [-0.05, 0.3, 0] as [number, number, number], fov: 22, far: 30 };
export const BOIL_LIGHT = { position: [-1.3, 1.3, 1.5] as [number, number, number], target: [0, 0.3, 0] as [number, number, number], extent: 0.75 };

export function buildBoil(kit: Kit): KitScene<BoilSceneState> {
  const { THREE: T3, materials: M } = kit;
  const P = makeParts(kit);
  const v2 = (r: number, y: number) => new T3.Vector2(r, y);
  const steel = M.steel();
  const RI = D.ri, yF = D.floorY, yTop = yF + D.height;

  //  hot plate: a steel body with a glowing element ring
  P.addOpaque(P.mesh(new T3.CylinderGeometry(0.085, 0.09, D.plateH, 64), steel, 0, D.plateH / 2, 0));
  const glow = P.keep(new T3.MeshStandardMaterial({ color: 0x3a1208, emissive: 0xff5a1a, emissiveIntensity: 1.6, roughness: 0.5 }));
  P.addOpaque(P.mesh(new T3.TorusGeometry(0.055, 0.004, 12, 64), glow, 0, D.plateH + 0.001, 0, false)).rotation.x = Math.PI / 2;

  const prof = [v2(0.0001, D.plateH + 0.002), v2(RO - 0.006, D.plateH + 0.002), v2(RO - 0.002, D.plateH + 0.006), v2(RO, D.plateH + 0.012), v2(RO, yTop),
    v2(RI, yTop), v2(RI, yF + 0.004), v2(RI - 0.003, yF), v2(0.0001, yF)];
  const wall = kit.see(new T3.Mesh(P.keep(new T3.LatheGeometry(prof, 96)), M.glassSkin("wall")), 10);
  wall.castShadow = false; kit.pickable(wall, "cylinder");

  //  liquid and vapour bodies, each tinted by its own composition
  const liqMat = M.liquid({ tint: kit.ramp(0.1) }), vapMat = M.liquid({ tint: kit.ramp(0.1) });
  vapMat.ior = 1.02;
  const body = (m: T.MeshPhysicalMaterial, id: string, order: number) => {
    const o = new T3.Mesh(P.keep(new T3.CylinderGeometry(RI - 0.0004, RI - 0.0004, 1, 64)), m); kit.see(o, order); kit.pickable(o, id); return o;
  };
  const liquid = body(liqMat, "liquid", 3), vapour = body(vapMat, "vapour", 2);

  //  bubbles in the liquid
  const NB = Math.max(8, Math.floor(kit.tier.instances * 0.12));
  const sphere = P.keep(new T3.IcosahedronGeometry(1, kit.tier.bubbleDetail));
  const bubbles = kit.pool(sphere, M.bubble(), NB); kit.see(bubbles.mesh, 4);
  const bub = Array.from({ length: NB }, () => {
    const a = kit.rng() * 6.283, r = (RI - 0.004) * Math.sqrt(kit.rng());
    return { x: r * Math.cos(a), z: r * Math.sin(a), ph: kit.rng(), v: 0.5 + 0.7 * kit.rng(), w: kit.rng() * 6.28, s: 0.75 + 0.5 * kit.rng() };
  });

  //  the weighted piston: a steel head, a rod and a stack of weights
  const head = P.addOpaque(P.mesh(new T3.CylinderGeometry(RI - 0.0006, RI - 0.0006, D.pistonH, 64), steel, 0, yF, 0));
  const rod = P.addOpaque(P.mesh(new T3.CylinderGeometry(0.005, 0.005, 0.2, 16), steel, 0, yF, 0));
  const weights = [0, 1, 2].map((k) => P.addOpaque(P.mesh(new T3.CylinderGeometry(0.036 - 0.004 * k, 0.036 - 0.004 * k, 0.014, 48), steel, 0, yF, 0)));

  const setThermo = buildThermometer(kit, P, { x: -0.19, bulbY: 0.12, len: 0.2, lo: T_SCALE.lo, hi: T_SCALE.hi, step: 20, major: 40, foot: true, id: "thermometer" });

  const tint = (m: T.MeshPhysicalMaterial, c: number) => { const p = tintPosition(c); (m.userData.tint as T.Color).copy(kit.ramp(p)); m.emissive.copy(kit.ramp(p)).multiplyScalar(0.12); };
  return {
    update(s, _dt, t) {
      const hl = liquidHeight(s.V), hv = vapourHeight(s.V);
      liquid.visible = s.V < 1 - 1e-6; vapour.visible = s.V > 1e-6;
      liquid.scale.set(1, Math.max(1e-4, hl), 1); liquid.position.set(0, yF + hl / 2, 0);
      vapour.scale.set(1, Math.max(1e-4, hv), 1); vapour.position.set(0, yF + hl + hv / 2, 0);
      tint(liqMat, s.x); tint(vapMat, s.y); M.setWeights(M.weights());
      const top = yF + pistonRise(s.V);
      head.position.y = top + D.pistonH / 2; rod.position.y = top + D.pistonH + 0.1;
      weights.forEach((w, k) => { w.position.y = top + D.pistonH + 0.2 + 0.014 * k; });
      const n = Math.round(NB * bubbleActivity(s.V));
      bubbles.setCount(n);
      for (let i = 0; i < n; i++) {
        const p = bub[i]!, fr = (p.ph + t * p.v * 0.3) % 1, r = (0.0012 + 0.0016 * fr) * p.s;
        bubbles.set(i, p.x + 0.0012 * fr * Math.sin(p.w + 19 * t), yF + 0.002 + fr * Math.max(1e-4, hl - 0.004), p.z + 0.0012 * fr * Math.cos(p.w + 17 * t), r, r * (1 - 0.25 * fr), r);
      }
      bubbles.flush();
      setThermo(thermoFraction(s.T));
    },
    dispose() {
      P.objs.forEach((o) => kit.scene.remove(o));
      P.disposables.forEach((d) => d.dispose());
    },
  };
}

export interface Boil3DProps {
  state: BoilSceneState;
  fallback: ReactNode;
  /** the parts the reader operates */
  grips?: GripSet;
  height?: number;
  mode?: ViewMode;
  tier?: TierName;
  frozenTime?: number;
}

export default function Boil3D(p: Boil3DProps) {
  const build = useMemo(() => buildBoil, []);
  const card = (
    <Paper p="xs" withBorder shadow="xs" style={{ maxWidth: 230 }} data-testid="boil-readout">
      <Text size="sm" fw={600}>State of the charge</Text>
      {readout(p.state).map((r) => <Text size="xs" key={r.label}>{r.label}: {r.value}</Text>)}
    </Paper>
  );
  return (
    <GlassLabView build={build} state={p.state} room={BOIL_ROOM} soundMap={SILENT} camera={BOIL_CAMERA} light={BOIL_LIGHT}
      fallback={p.fallback} grips={p.grips} height={p.height ?? 520} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime}
      legend={card} banner={<Text size="xs" c="dimmed">{BANNER}</Text>} />
  );
}
