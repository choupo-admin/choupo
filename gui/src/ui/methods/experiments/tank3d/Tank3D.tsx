// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Tank3D (C679, the sealed tank): a rigid, sealed tank of water in laboratory
 *  glass on the glass lab kit: a thick-walled tube on a steel plate with a
 *  steel cap, the liquid and the vapour as two tinted bodies, a dial gauge and
 *  a liquid-in-glass thermometer.  Every reading is the engine's resting state
 *  (tankModel.ts); the level is the page's lever rule on engine rows.  The
 *  motion of the level between two rests is eased and ILLUSTRATIVE.  Without
 *  WebGL2 the consumer's fallback (the SVG bench) is shown instead.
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
import {
  GAUGE_ARC, P_GAUGE_MAX, T_SCALE, TANK_DRAW, gaugeAngle, liquidHeight, readout, thermoFraction, tintPosition,
  type TankSceneState,
} from "./tankScene.js";

export const BANNER = "Resting states computed by the engine; the level is the lever rule on engine rows.  The motion between two rests is drawn (eased) and is ILLUSTRATIVE.";
const SILENT = (): Record<string, never> => ({});
const RO = TANK_DRAW.ri + TANK_DRAW.wall;
const GAUGE = { x: -0.17, y: 0.3, r: 0.055 };
const THERMO = { x: -0.29, tx: -0.0225, bulbY: 0.12, len: 0.2 };
const css = (T3: typeof import("three"), n: number) => new T3.Color(n).getStyle();

export const TANK_ROOM: RoomOptions = { benchY: 0, height: 2.0, stand: { outerRadius: RO, clampYs: [0.11], rodTop: 0.64 } };
export const TANK_CAMERA = { position: [0.5, 0.4, 1.85] as [number, number, number], target: [0.0, 0.31, 0] as [number, number, number], fov: 22, far: 30 };
export const TANK_LIGHT = { position: [-1.3, 1.3, 1.5] as [number, number, number], target: [0, 0.3, 0] as [number, number, number], extent: 0.75 };

export function buildTank(kit: Kit): KitScene<TankSceneState> {
  const { THREE: T3, materials: M } = kit;
  const disposables: Array<{ dispose(): void }> = [];
  const keep = <X extends { dispose(): void }>(x: X) => (disposables.push(x), x);
  const sceneObjs: T.Object3D[] = [];
  const addOpaque = <O extends T.Object3D>(o: O): O => { kit.scene.add(o); sceneObjs.push(o); return o; };
  const v2 = (r: number, y: number) => new T3.Vector2(r, y);
  const steel = M.steel();
  const mesh = (g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0, shadow = true) => {
    const o = new T3.Mesh(keep(g), m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; return o;
  };
  const RI = TANK_DRAW.ri, yb = TANK_DRAW.baseY, yF = TANK_DRAW.floorY, yTop = yF + TANK_DRAW.height;
  addOpaque(mesh(new T3.CylinderGeometry(0.075, 0.08, yb, 64), steel, 0, yb / 2, 0));
  const prof = [v2(0.0001, yb + 0.002), v2(RO - 0.006, yb + 0.002), v2(RO - 0.002, yb + 0.006), v2(RO, yb + 0.012), v2(RO, yTop),
    v2(RI, yTop), v2(RI, yF + 0.004), v2(RI - 0.003, yF), v2(0.0001, yF)];
  const wall = kit.see(new T3.Mesh(keep(new T3.LatheGeometry(prof, 96)), M.glassSkin("wall")), 10);
  wall.castShadow = false; kit.pickable(wall, "tank");
  addOpaque(mesh(new T3.CylinderGeometry(RO + 0.004, RO + 0.004, 0.014, 64), steel, 0, yTop + 0.007, 0));
  addOpaque(mesh(new T3.CylinderGeometry(0.006, 0.006, 0.06, 20), steel, 0, yTop + 0.044, 0));

  //  the liquid and the vapour: two see-through bodies, each tinted by T
  const liqMat = M.liquid({ tint: kit.ramp(0.1) }), vapMat = M.liquid({ tint: kit.ramp(0.1) });
  vapMat.ior = 1.02;
  const liquid = new T3.Mesh(keep(new T3.CylinderGeometry(RI - 0.0004, RI - 0.0004, 1, 64)), liqMat);
  const vapour = new T3.Mesh(keep(new T3.CylinderGeometry(RI - 0.0004, RI - 0.0004, 1, 64)), vapMat);
  kit.see(liquid, 3); kit.see(vapour, 2); kit.pickable(liquid, "liquid"); kit.pickable(vapour, "vapour");

  //  pressure gauge, 0 to 25 MPa
  addOpaque(mesh(new T3.CylinderGeometry(0.006, 0.006, GAUGE.y, 20), steel, GAUGE.x, GAUGE.y / 2, 0.0));
  addOpaque(mesh(new T3.CylinderGeometry(0.05, 0.05, 0.012, 40), steel, GAUGE.x, 0.006, 0.0));
  const housing = mesh(new T3.CylinderGeometry(GAUGE.r + 0.004, GAUGE.r + 0.004, 0.03, 64), steel, GAUGE.x, GAUGE.y, 0.0);
  housing.rotation.x = Math.PI / 2; addOpaque(housing); kit.pickable(housing, "gauge");
  const dial = document.createElement("canvas"); dial.width = dial.height = 512;
  {
    const g = dial.getContext("2d")!, c = 256;
    g.fillStyle = css(T3, 0xf4f2ec); g.fillRect(0, 0, 512, 512);
    g.strokeStyle = css(T3, 0x1b2430); g.fillStyle = css(T3, 0x1b2430); g.textAlign = "center"; g.textBaseline = "middle";
    for (let mpa = 0; mpa <= 25; mpa += 1) {
      const a = gaugeAngle(mpa * 1e6), sx = Math.sin(a), sy = -Math.cos(a), major = mpa % 5 === 0;
      g.lineWidth = major ? 6 : 3; g.beginPath(); g.moveTo(c + sx * 218, c + sy * 218); g.lineTo(c + sx * (major ? 178 : 198), c + sy * (major ? 178 : 198)); g.stroke();
      if (major) { g.font = "700 46px system-ui, sans-serif"; g.fillText(String(mpa), c + sx * 136, c + sy * 136); }
    }
    g.font = "700 40px system-ui, sans-serif"; g.fillText("MPa", c, c + 105);
    g.font = "500 28px system-ui, sans-serif"; g.fillText("P of the tank", c, c + 150);
  }
  void GAUGE_ARC; void P_GAUGE_MAX;
  const dialTex = keep(new T3.CanvasTexture(dial)); dialTex.colorSpace = T3.SRGBColorSpace; dialTex.anisotropy = 8;
  addOpaque(mesh(new T3.CircleGeometry(GAUGE.r, 64), keep(new T3.MeshBasicMaterial({ map: dialTex, toneMapped: false })), GAUGE.x, GAUGE.y, 0.0155, false));
  const needleGeo = keep(new T3.BoxGeometry(0.003, 0.046, 0.0015)); needleGeo.translate(0, 0.016, 0);
  const needle = mesh(needleGeo, keep(new T3.MeshBasicMaterial({ color: 0xc0392b, toneMapped: false })), GAUGE.x, GAUGE.y, 0.0175, false); addOpaque(needle);
  const cover = kit.see(new T3.Mesh(keep(new T3.CircleGeometry(GAUGE.r + 0.002, 64)), M.glassSkin("tube")), 12);
  cover.position.set(GAUGE.x, GAUGE.y, 0.021);

  //  thermometer, 350 to 800 K
  const board = new T3.Mesh(keep(new T3.BoxGeometry(0.07, 0.26, 0.006)), keep(new T3.MeshStandardMaterial({ color: 0xf0eee8, roughness: 0.6 })));
  board.position.set(THERMO.x, THERMO.bulbY + 0.1, -0.012); board.castShadow = true; addOpaque(board);
  const sc = document.createElement("canvas"); sc.width = 140; sc.height = 520;
  {
    const g = sc.getContext("2d")!; g.fillStyle = css(T3, 0xf0eee8); g.fillRect(0, 0, 140, 520);
    g.strokeStyle = css(T3, 0x1b2430); g.fillStyle = css(T3, 0x1b2430); g.textBaseline = "middle";
    for (let t = T_SCALE.lo; t <= T_SCALE.hi; t += 50) {
      const y = 520 * (1 - ((THERMO.bulbY + 0.01 + thermoFraction(t) * THERMO.len) - (THERMO.bulbY + 0.1 - 0.13)) / 0.26);
      const major = (t - T_SCALE.lo) % 100 === 0; g.lineWidth = major ? 3 : 2;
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

  let lastTint = -1;
  return {
    update(s) {
      //  one phase: the glass is full of it (liquid below the critical temperature of the line, vapour above)
      const hl = s.single ? (s.level === 1 ? TANK_DRAW.height : s.level === 0 ? 0 : TANK_DRAW.height) : liquidHeight(s.level);
      const hv = TANK_DRAW.height - hl;
      liquid.visible = hl > 1e-5; vapour.visible = hv > 1e-5;
      liquid.scale.set(1, Math.max(1e-4, hl), 1); liquid.position.set(0, yF + hl / 2, 0);
      vapour.scale.set(1, Math.max(1e-4, hv), 1); vapour.position.set(0, yF + hl + hv / 2, 0);
      const tx = tintPosition(s.T);
      if (Math.abs(tx - lastTint) > 1e-4) {
        for (const m of [liqMat, vapMat]) { (m.userData.tint as T.Color).copy(kit.ramp(tx)); m.emissive.copy(kit.ramp(tx)).multiplyScalar(0.12); }
        M.setWeights(M.weights()); lastTint = tx;
      }
      needle.rotation.z = -gaugeAngle(s.P);
      const hf = 0.012 + thermoFraction(s.T) * THERMO.len;
      column.scale.set(1, hf, 1); column.position.y = THERMO.bulbY + hf / 2;
    },
    dispose() {
      sceneObjs.forEach((o) => kit.scene.remove(o));
      disposables.forEach((d) => d.dispose());
    },
  };
}

export interface Tank3DProps {
  state: TankSceneState;
  fallback: ReactNode;
  /** the parts the reader operates */
  grips?: GripSet;
  height?: number;
  mode?: ViewMode;
  tier?: TierName;
  frozenTime?: number;
}

export default function Tank3D(p: Tank3DProps) {
  const build = useMemo(() => buildTank, []);
  const card = (
    <Paper p="xs" withBorder shadow="xs" style={{ maxWidth: 230 }} data-testid="tank-readout">
      <Text size="sm" fw={600}>Resting state of the tank</Text>
      {readout(p.state).map((r) => <Text size="xs" key={r.label}>{r.label}: {r.value}</Text>)}
    </Paper>
  );
  return (
    <GlassLabView build={build} state={p.state} room={TANK_ROOM} soundMap={SILENT} camera={TANK_CAMERA} light={TANK_LIGHT}
      fallback={p.fallback} grips={p.grips} height={p.height ?? 520} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime}
      legend={card} banner={<Text size="xs" c="dimmed">{BANNER}</Text>} />
  );
}
