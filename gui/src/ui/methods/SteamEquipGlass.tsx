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
import type { Knobs } from "./SteamCycleEquipmentTool.js";
import {
  boilerCard, boilerState, boilerView, condenserACard, condenserARow, condenserAState, condenserBCard, condenserBRow, condenserBState, deaeratorCard, deaeratorRowFor, deaeratorState,
} from "./experiments/steamEquip3d/steamEquipScene.js";

const SteamEquip3D = lazy(() => import("./experiments/steamEquip3d/SteamEquip3D.js"));

export function BoilerGlass({ k, frozenTime, initialExhibit = false }: { k: Knobs; frozenTime?: number; initialExhibit?: boolean }): JSX.Element {
  const [exhibit, setExhibit] = useState(initialExhibit);
  const v = boilerView(k.gas, exhibit) ?? boilerView(1.5, false)!;
  return (
    <Box data-glass="boiler">
      <SegmentedControl size="xs" value={exhibit ? "x" : "k"} onChange={(x) => setExhibit(x === "x")}
        data={[{ value: "k", label: "the knob's row" }, { value: "x", label: "crossed exhibit (not a boiler)" }]} />
      <Suspense fallback={<Text size="xs" c="dimmed">loading the glass boiler</Text>}>
        <SteamEquip3D kind="boiler" state={boilerState(v)} card={boilerCard(v)} title={v.exhibit ? "Crossed exhibit" : "Boiler, recorded run"} exhibit={v.exhibit} frozenTime={frozenTime}
          fallback={<Text size="xs">The glass view needs WebGL2; the table and the T-Q diagram carry the same rows.</Text>} />
      </Suspense>
    </Box>
  );
}
export function CondenserAGlass({ k, frozenTime }: { k: Knobs; frozenTime?: number }): JSX.Element | null {
  const r = condenserARow(k.coolant);
  if (!r) return <Text size="sm" data-glass="none">The engine stops at this coolant temperature; the coolant example's table below holds its stopping sentence.</Text>;
  return (
    <Box data-glass="condenserA"><Suspense fallback={null}>
      <SteamEquip3D kind="condenserA" state={condenserAState(r)} card={condenserACard(r)} title="Surface condenser, pure steam" frozenTime={frozenTime}
        fallback={<Text size="xs">The glass view needs WebGL2; the table carries the same rows.</Text>} />
    </Suspense></Box>
  );
}
export function CondenserBGlass({ k, frozenTime }: { k: Knobs; frozenTime?: number }): JSX.Element | null {
  const r = condenserBRow(k.air);
  if (!r) return <Text size="sm" data-glass="none">The engine stops at this air fraction; the air example's table below holds its rows.</Text>;
  return (
    <Box data-glass="condenserB"><Suspense fallback={null}>
      <SteamEquip3D kind="condenserB" state={condenserBState(r)} card={condenserBCard(r)} title="Condenser with air in the steam" frozenTime={frozenTime}
        fallback={<Text size="xs">The glass view needs WebGL2; the table carries the same rows.</Text>} />
    </Suspense></Box>
  );
}
export function DeaeratorGlass({ k, frozenTime }: { k: Knobs; frozenTime?: number }): JSX.Element | null {
  const r = deaeratorRowFor(k.steam);
  if (!r) return <Text size="sm" data-glass="none">The engine stops at this steam flow; the deaerator's table holds its rows.</Text>;
  return (
    <Box data-glass="deaerator"><Suspense fallback={null}>
      <SteamEquip3D kind="deaerator" state={deaeratorState(r)} card={deaeratorCard(r)} title="Deaerator, recorded run" frozenTime={frozenTime}
        fallback={<Text size="xs">The glass view needs WebGL2; the table above carries the same rows.</Text>} />
    </Suspense></Box>
  );
}
