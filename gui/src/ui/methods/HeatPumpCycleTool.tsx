/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  HeatPumpCycleTool -- the chapter "How a heat pump works" (tool id
  `heat-pump-cycle`; BACKLOG C776, slice A1: steps 1-5), in the handbook form
  (lessonDocument.tsx).  STATUS `planned`: the live knobs and the diagrams are the
  slices A2 and A3.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Rows marked "engine" are rows of the
  live run of steady/power/heatPump01_ammonia_cycle or of the properties case
  props/thermo/refEoS03_ammonia_dome; rows marked "page" are the page's arithmetic on
  engine numbers (a division by a mass flow, a sum, a ratio of two powers), every one
  computed by heatPumpCycleFacts.ts and copArithmetic.ts.
\*---------------------------------------------------------------------------*/

import { Box, Group, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { HEATPUMP_LIMITS, HEATPUMP_OPENING, HEATPUMP_STEPS } from "./heatPumpCycleLesson.js";
import {
  COMPRESSOR, COND_ROW, DOME_WITNESS, EVAP_ROW, HEATPUMP_WITNESS, STATES, VALVE,
  boundaryResidual, carnot, carnotFraction, cops, energy, kpi, leverRule, loopSum, saturationRow,
  saturationTemperatures, state,
} from "./heatPumpCycleFacts.js";

export const HEATPUMP_THEORY_LABEL = "sec:heat-pump-cycle";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4), g5 = sig(5);
const bar = (pa: number | null): number | null => (pa === null ? null : pa / 1e5);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly never[] = [];

const live = (c: string, busy: boolean, key: string): EngineRun => ({ mode: "live", case: c, busy, runKey: key });

function Row({ what, value, unit, by }: { what: string; value: string; unit: string; by: string }): JSX.Element {
  return (
    <Table.Tr data-number-of={by}>
      <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{value}</Table.Td>
      <Table.Td>{unit}</Table.Td><Table.Td>{by}</Table.Td>
    </Table.Tr>
  );
}
const HEAD = (
  <Table.Thead><Table.Tr>
    <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>number of</Table.Th>
  </Table.Tr></Table.Thead>
);

function Frame({ id, title, marks, children }: {
  id: string; title: string; marks: React.ReactNode; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {marks}
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} note="the page's arithmetic on engine numbers" />;

interface Runs { cycle: RunResult | null; dome: RunResult | null; busy: boolean }

function MechanismCard({ r, busy }: { r: Runs; busy: boolean }): JSX.Element {
  const ev = saturationRow(r.dome, EVAP_ROW), co = saturationRow(r.dome, COND_ROW);
  const lowP = state(r.cycle, VALVE.outlet).P, highP = state(r.cycle, VALVE.inlet).P;
  return (
    <Frame id="mechanism" title="Example 1. Two pressures, two temperatures"
      marks={<><OriginMark of="engine" run={live(DOME_WITNESS, busy, "dome")} note="the saturation rows of ammonia at the two declared temperatures" />
        <OriginMark of="engine" run={live(HEATPUMP_WITNESS, busy, "cycle")} note="the pressures of the cycle's streams" />{pageMark("a pressure in Pa shown in bar")}</>}>
      <Row what="evaporating temperature declared" value={g5(ev.T)} unit="K" by="engine" />
      <Row what="saturation pressure at the evaporating temperature" value={g5(bar(ev.psat))} unit="bar" by="engine" />
      <Row what="pressure of the stream leaving the valve" value={g5(bar(lowP))} unit="bar" by="engine" />
      <Row what="condensing temperature declared" value={g5(co.T)} unit="K" by="engine" />
      <Row what="saturation pressure at the condensing temperature" value={g5(bar(co.psat))} unit="bar" by="engine" />
      <Row what="pressure of the stream leaving the condenser" value={g5(bar(highP))} unit="bar" by="engine" />
    </Frame>
  );
}

function DevicesCard({ r, busy }: { r: Runs; busy: boolean }): JSX.Element {
  const ev = saturationRow(r.dome, EVAP_ROW);
  const valveIn = state(r.cycle, VALVE.inlet), valveOut = state(r.cycle, VALVE.outlet);
  return (
    <Frame id="devices" title="Example 2. The four states and the valve"
      marks={<><OriginMark of="engine" run={live(HEATPUMP_WITNESS, busy, "cycle")} note="T, P, vapour fraction and enthalpy flow of the four streams" />
        <OriginMark of="engine" run={live(DOME_WITNESS, busy, "dome")} />{pageMark("an enthalpy flow divided by a mass flow; the lever rule")}</>}>
      {STATES.map((s) => {
        const st = state(r.cycle, s.stream);
        return (
          <Row key={s.stream} what={`state ${s.n}, ${s.role}: temperature, pressure, vapour fraction, enthalpy`}
            value={`${g5(st.T)} K, ${g5(bar(st.P))} bar, ${g4(st.vf)}, ${g5(st.h)} kJ/kg`} unit="" by="engine" />
        );
      })}
      <Row what="enthalpy before the valve" value={g5(valveIn.h)} unit="kJ/kg" by="page" />
      <Row what="enthalpy after the valve" value={g5(valveOut.h)} unit="kJ/kg" by="page" />
      <Row what="temperature fall across the valve" value={g4(valveIn.T !== null && valveOut.T !== null ? valveIn.T - valveOut.T : null)} unit="K" by="page" />
      <Row what="vapour fraction after the valve, the engine's" value={g4(kpi(r.cycle, VALVE.unit, "vf"))} unit="-" by="engine" />
      <Row what="vapour fraction after the valve, the lever rule" value={g4(leverRule(valveOut.h, ev.hL, ev.hV))} unit="-" by="page" />
    </Frame>
  );
}

function EnergyCard({ r, busy }: { r: Runs; busy: boolean }): JSX.Element {
  const e = energy(r.cycle);
  return (
    <Frame id="energy" title="Example 3. The three energy flows of the loop"
      marks={<><OriginMark of="engine" run={live(HEATPUMP_WITNESS, busy, "cycle")} note="the unit rows and the plant boundary" />{pageMark("the sum of the three engine flows")}</>}>
      <Row what="compressor shaft work, into the fluid" value={g5(e.W)} unit="kW" by="engine" />
      <Row what="evaporator duty, into the fluid" value={g5(e.Qe)} unit="kW" by="engine" />
      <Row what="condenser duty, out of the fluid" value={g5(e.Qc)} unit="kW" by="engine" />
      <Row what="sum of the three flows" value={g3(loopSum(e))} unit="kW" by="page" />
      <Row what="residual of the plant boundary" value={g3(boundaryResidual(r.cycle))} unit="kW" by="engine" />
      <Row what="compressor outlet temperature, real" value={g5(kpi(r.cycle, COMPRESSOR.unit, "T_out"))} unit="K" by="engine" />
      <Row what="compressor outlet temperature, isentropic" value={g5(kpi(r.cycle, COMPRESSOR.unit, "T_out_isen"))} unit="K" by="engine" />
    </Frame>
  );
}

function CopCard({ r, busy }: { r: Runs; busy: boolean }): JSX.Element {
  const c = cops(energy(r.cycle));
  return (
    <Frame id="cop" title="Example 4. What the work buys"
      marks={<><OriginMark of="engine" run={live(HEATPUMP_WITNESS, busy, "cycle")} />{pageMark("a heat divided by the shaft work, by one function")}</>}>
      <Row what="coefficient of performance of cooling" value={g4(c.cooling)} unit="-" by="page" />
      <Row what="coefficient of performance of heating" value={g4(c.heating)} unit="-" by="page" />
      <Row what="heating less cooling" value={g3(c.cooling !== null && c.heating !== null ? c.heating - c.cooling : null)} unit="-" by="page" />
    </Frame>
  );
}

function CarnotCard({ r, busy }: { r: Runs; busy: boolean }): JSX.Element {
  const T = saturationTemperatures(r.cycle), b = carnot(r.cycle), c = cops(energy(r.cycle));
  return (
    <Frame id="carnot" title="Example 5. The bound between the same two temperatures"
      marks={<><OriginMark of="engine" run={live(HEATPUMP_WITNESS, busy, "cycle")} note="the two saturation temperatures the units printed" />
        {pageMark("the two Carnot ratios and the fraction of the bound")}</>}>
      <Row what="evaporating temperature printed by the evaporator" value={g5(T.Te)} unit="K" by="engine" />
      <Row what="condensing temperature printed by the condenser" value={g5(T.Tc)} unit="K" by="engine" />
      <Row what="temperature lift" value={g4(T.Te !== null && T.Tc !== null ? T.Tc - T.Te : null)} unit="K" by="page" />
      <Row what="Carnot coefficient of cooling" value={g4(b.cooling)} unit="-" by="page" />
      <Row what="Carnot coefficient of heating" value={g4(b.heating)} unit="-" by="page" />
      <Row what="fraction of the Carnot value reached, cooling" value={g3(carnotFraction(r.cycle))} unit="-" by="page" />
      <Row what="the run stays below the bound (1 yes, 0 no)" value={c.cooling !== null && b.cooling !== null ? (c.cooling < b.cooling ? "1" : "0") : "—"} unit="" by="page" />
    </Frame>
  );
}

// ---- the chapter ---------------------------------------------------------------------------

export function heatPumpBlocks(parts: Record<"mechanism" | "devices" | "energy" | "cop" | "carnot", React.ReactNode>): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, node: React.ReactNode): LessonBlock =>
    ({ id, title: HEATPUMP_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, bench(node)] });
  return [
    section("mechanism", 1, parts.mechanism), section("devices", 2, parts.devices), section("energy", 3, parts.energy),
    section("cop", 4, parts.cop), section("carnot", 5, parts.carnot),
  ];
}

export function HeatPumpCycleTool({ result, dome }: { result?: RunResult | null; dome?: RunResult | null } = {}): JSX.Element {
  const injected = result !== undefined;
  const cycleRun = useMethodRun(injected ? null : HEATPUMP_WITNESS, NO_OVERRIDES, "", "choupoSolve");
  const domeRun = useMethodRun(injected ? null : DOME_WITNESS, NO_OVERRIDES, "", "choupoProps");
  const runs: Runs = {
    cycle: injected ? result! : cycleRun.result, dome: injected ? dome ?? null : domeRun.result,
    busy: !injected && (cycleRun.busy || domeRun.busy),
  };
  const busy = runs.busy;
  const c = cops(energy(runs.cycle)), b = carnot(runs.cycle);

  const doc: LessonDoc = {
    form: "handbook",
    title: "How a heat pump works",
    question: HEATPUMP_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          The run moves heat uphill at a coefficient of cooling of {g4(c.cooling)} and of heating of {g4(c.heating)}, against {g4(b.cooling)} and {g4(b.heating)} for a reversible machine between the same two temperatures.
        </Text>
        <OriginMark of="page" arithmetic="heat divided by shaft work; the Carnot ratios of the two saturation temperatures" />
      </Group>
    ),
    steps: HEATPUMP_STEPS,
    quiz: [],
    limits: HEATPUMP_LIMITS,
    blocks: heatPumpBlocks({
      mechanism: <MechanismCard r={runs} busy={busy} />, devices: <DevicesCard r={runs} busy={busy} />,
      energy: <EnergyCard r={runs} busy={busy} />, cop: <CopCard r={runs} busy={busy} />, carnot: <CarnotCard r={runs} busy={busy} />,
    }),
  };
  return <LessonDocument tool="heat-pump-cycle" doc={doc} />;
}

export default HeatPumpCycleTool;
