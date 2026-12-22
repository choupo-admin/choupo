// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  The glass views of the chapter `steam-cycle-equipment` (C1005 S3, S4): the boiler,
 *  the surface condenser on pure steam, the condenser with air in the steam and the deaerator.
 *  Each takes the chapter's knobs, reads a row of the recorded table through
 *  experiments/steamEquip3d/steamEquipScene.ts and mounts the lazy scene.  The
 *  crossed boiler row is reached only through an explicit switch, labelled.  S4 adds
 *  the deaerator (the steam-flow knob picks a recorded run of deaerator01_single_stage).
 */
import { lazy, Suspense, useState } from "react";
import { Box, SegmentedControl, Text } from "@mantine/core";
import { listGrip, type GripSet, type GripSpec } from "../glassLab/grips.js";
import { AIR_VALUES, COOLANT_VALUES, GAS_VALUES, STEAM_VALUES } from "./steamCycleEquipmentChapterFacts.js";
import type { Knobs } from "./SteamCycleEquipmentTool.js";
import {
  boilerCard, boilerState, boilerView, condenserACard, condenserARow, condenserAState, condenserBCard, condenserBRow, condenserBState, deaeratorCard, deaeratorRowFor, deaeratorState,
} from "./experiments/steamEquip3d/steamEquipScene.js";

/** Each knob of the chapter as a part of its machine, beside the stream it sets (a handle on a rail, the valve of the steam pipe):
 *  it steps through the computed cases. */
const beside = (x: number): GripSpec["part"] => ({ kind: "slide", from: [x, 0.5, -0.2], to: [x, 0.78, -0.2] });
const RAILS: Record<keyof Knobs, { values: readonly number[]; specs: readonly GripSpec[] }> = {
  gas: { values: GAS_VALUES, specs: [listGrip("gas", "gas per mole of water", GAS_VALUES.map(String), beside(-0.93), "below")] },
  coolant: { values: COOLANT_VALUES, specs: [listGrip("coolant", "cooling water in", COOLANT_VALUES.map((v) => `${v.toFixed(2)} K`), beside(-0.72), "below")] },
  air: { values: AIR_VALUES, specs: [listGrip("air", "air in the steam", AIR_VALUES.map((v) => `${v} mole fraction`), beside(-0.72), "below")] },
  steam: { values: STEAM_VALUES, specs: [listGrip("steam", "steam in", STEAM_VALUES.map((v) => `${v} kmol/h`), { kind: "wheel", at: [0.6, 0.8, 0], r: 0.045, turns: 1 }, "right")] },
};
type SetKnobs = (k: Knobs) => void;
function railGrip(id: keyof Knobs, k: Knobs, set: SetKnobs | undefined): GripSet | undefined {
  const r = RAILS[id];
  return set && { specs: r.specs, values: { [id]: r.values.indexOf(k[id]) }, onCommit: (_id, i) => set({ ...k, [id]: r.values[i]! }) };
}

const SteamEquip3D = lazy(() => import("./experiments/steamEquip3d/SteamEquip3D.js"));

export function BoilerGlass({ k, set, frozenTime, initialExhibit = false }: { k: Knobs; set?: SetKnobs; frozenTime?: number; initialExhibit?: boolean }): JSX.Element {
  const [exhibit, setExhibit] = useState(initialExhibit);
  const v = boilerView(k.gas, exhibit) ?? boilerView(1.5, false)!;
  return (
    <Box data-glass="boiler">
      <SegmentedControl size="xs" value={exhibit ? "x" : "k"} onChange={(x) => setExhibit(x === "x")}
        data={[{ value: "k", label: "the flow set above" }, { value: "x", label: "too little gas (not a boiler)" }]} />
      <Suspense fallback={<Text size="xs" c="dimmed">loading the glass boiler</Text>}>
        <SteamEquip3D kind="boiler" state={boilerState(v)} card={boilerCard(v)} title={v.exhibit ? "Too little gas" : "Boiler"} exhibit={v.exhibit} grips={v.exhibit ? undefined : railGrip("gas", k, set)} frozenTime={frozenTime}
          fallback={<Text size="xs">The glass view needs WebGL2; the table and the T-Q diagram show the same values.</Text>} />
      </Suspense>
    </Box>
  );
}
export function CondenserAGlass({ k, set, frozenTime }: { k: Knobs; set?: SetKnobs; frozenTime?: number }): JSX.Element | null {
  const r = condenserARow(k.coolant);
  if (!r) return <Text size="sm" data-glass="none">The calculation stops at this coolant temperature; its message is in the table of the coolant example below.</Text>;
  return (
    <Box data-glass="condenserA"><Suspense fallback={null}>
      <SteamEquip3D kind="condenserA" state={condenserAState(r)} card={condenserACard(r)} title="Surface condenser, pure steam" grips={railGrip("coolant", k, set)} frozenTime={frozenTime}
        fallback={<Text size="xs">The glass view needs WebGL2; the table shows the same values.</Text>} />
    </Suspense></Box>
  );
}
export function CondenserBGlass({ k, set, frozenTime }: { k: Knobs; set?: SetKnobs; frozenTime?: number }): JSX.Element | null {
  const r = condenserBRow(k.air);
  if (!r) return <Text size="sm" data-glass="none">The calculation stops at this air fraction; see the table of the air example below.</Text>;
  return (
    <Box data-glass="condenserB"><Suspense fallback={null}>
      <SteamEquip3D kind="condenserB" state={condenserBState(r)} card={condenserBCard(r)} title="Condenser with air in the steam" grips={railGrip("air", k, set)} frozenTime={frozenTime}
        fallback={<Text size="xs">The glass view needs WebGL2; the table shows the same values.</Text>} />
    </Suspense></Box>
  );
}
export function DeaeratorGlass({ k, set, frozenTime }: { k: Knobs; set?: SetKnobs; frozenTime?: number }): JSX.Element | null {
  const r = deaeratorRowFor(k.steam);
  if (!r) return <Text size="sm" data-glass="none">The calculation stops at this steam flow; see the table of the deaerator.</Text>;
  return (
    <Box data-glass="deaerator"><Suspense fallback={null}>
      <SteamEquip3D kind="deaerator" state={deaeratorState(r)} card={deaeratorCard(r)} title="Deaerator" grips={railGrip("steam", k, set)} frozenTime={frozenTime}
        fallback={<Text size="xs">The glass view needs WebGL2; the table above shows the same values.</Text>} />
    </Suspense></Box>
  );
}
