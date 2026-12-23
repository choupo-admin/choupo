// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  UfBench3D (C702 S6): the bench of the ultrafiltration laboratory as an
 *  apparatus.  Real: what stands on the bench and what its instruments read.
 *  Augmented: the PEG tint and one channel of the stack enlarged, with the layer
 *  at the wall.  Schematic: the flow sheet of the page (also the fallback
 *  without WebGL2).  The reader turns the back-pressure valve and slides the
 *  solution; both step through the recorded points and nothing between them.
 */
import { useMemo, type ReactNode } from "react";
import { listGrip, type GripSpec } from "../../../glassLab/grips.js";
import type { ViewMode } from "../../../glassLab/modes.js";
import type { TierName } from "../../../glassLab/quality.js";
import type { RoomOptions } from "../../../glassLab/room.js";
import { SceneLayout } from "../SceneLayout.js";
import { RUN, type UfRun } from "../ufBenchModel.js";
import { UF_DRAW, UF_FOV, buildUfBench } from "./buildUfBench.js";
import { BANNER, pegScale, sceneCard, sceneState, soundMap, type UfSceneState } from "./sceneParams.js";

const ROOM: RoomOptions = { benchY: 0, height: 2.2, bench: "light" };
const CAMERA = { position: [0.02, 0.72, 2.45] as [number, number, number], target: [0.02, 0.4, 0] as [number, number, number], fov: UF_FOV, far: 30, minAspect: 1.6 };
const LIGHT = { position: [-1.0, 1.7, 1.8] as [number, number, number], target: [0, 0.2, 0] as [number, number, number], extent: 1.3 };

/** The recorded pressures and solutions, in the order the parts step through them. */
export const pressures = (run: UfRun = RUN): number[] => [...run.tmp_bar].sort((a, b) => a - b);
export const solutions = (run: UfRun = RUN): string[] => [...run.solutions].sort((a, b) => a.c_PEG_gL - b.c_PEG_gL).map((s) => s.id);
export function ufGrips(run: UfRun = RUN): GripSpec[] {
  const V = UF_DRAW.valve, k = UF_DRAW.tank;
  return [
    listGrip("pressure", "back-pressure valve", pressures(run).map((p) => `${p} bar`), { kind: "wheel", at: [V.x, V.y, 0.075], r: 0.038, turns: 0.66 }, "above"),
    listGrip("solution", "solution in the tank", solutions(run).map((id) => { const c = run.solutions.find((s) => s.id === id)!.c_PEG_gL; return c > 0 ? `PEG ${c} g/L` : "water"; }),
      { kind: "slide", from: [k.x - 0.08, 0.02, 0.24], to: [k.x + 0.18, 0.02, 0.24] }, "below"),
  ];
}

export interface UfBench3DProps {
  id: string; tmp: number; run?: UfRun;
  onSolution(id: string): void; onPressure(tmp: number): void;
  /** the flow sheet: the schematic view and the fallback */
  drawing: ReactNode;
  mode?: ViewMode; tier?: TierName; frozenTime?: number;
}

export default function UfBench3D({ run = RUN, ...p }: UfBench3DProps): JSX.Element {
  const state = useMemo(() => sceneState(p.id, p.tmp, run), [p.id, p.tmp, run]);
  const specs = useMemo(() => ufGrips(run), [run]), ps = pressures(run), ids = solutions(run);
  return (
    <SceneLayout<UfSceneState> id="uf-bench" build={buildUfBench} state={state} room={ROOM} camera={CAMERA} light={LIGHT} soundMap={soundMap}
      title="On the bench" rows={sceneCard(state)} below banner={BANNER} scales={[pegScale(run)]} height={540} aspect={1.6}
      grips={{ specs, values: { pressure: ps.indexOf(p.tmp), solution: ids.indexOf(p.id) },
        onCommit: (what, v) => (what === "pressure" ? p.onPressure(ps[v]!) : p.onSolution(ids[v]!)) }}
      fallback={p.drawing} drawing={p.drawing} mode={p.mode} tier={p.tier} frozenTime={p.frozenTime} attrs={{ "data-uf-scene": "" }} />
  );
}
