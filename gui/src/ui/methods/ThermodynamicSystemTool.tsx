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
  ThermodynamicSystemTool -- the chapter "System, state and balances", the
  FIRST chapter of the Thermodynamics family (tool id `thermodynamic-system`;
  BACKLOG C674 point 4), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: given a physical system, the student draws its
  boundary, writes its mass, energy and entropy balances, fixes each state
  with two variables, computes the answer on paper and checks every line
  against an engine run of the same state.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The turbine and the condenser
  of the worked examples are live runs of steady/power/rankine03_wet_exhaust
  and rankine04_wet_condenser as shipped; the states of problems 1 and 2 are
  live runs of the flashSpec operation, and problem 3 reads a live run of
  steady/thermo/air01_heater_expand (thermodynamicSystemFacts.ts).  Specific
  properties from flows, the two sides of each balance, the entropy
  generation at a boundary other than the engine's and the constant-heat-
  capacity solution are arithmetic of the page, each under its origin mark.

  THE FIGURE names no fluid and no machine.  The examples are that figure
  with switches thrown.

  THE PROBLEMS are open: a statement on a new state and, apart from it and
  folded, the worked solution with the error most often made.  There is no
  multiple-choice quiz on this chapter.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useCaseFilesRun, useMethodRun, type DictOverride } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { StateFunctionExample } from "./StateFunctionExample.js";
import { STATE_FUNCTION_CASE, problemPaths } from "./stateFunctionFacts.js";
import type { EngineRun } from "./originKinds.js";
import {
  SYSTEM_LIMITS, SYSTEM_OPENING, SYSTEM_PROBLEM, SYSTEM_PROBLEMS, SYSTEM_STEPS,
} from "./thermodynamicSystemLesson.js";
import {
  AIR_WITNESS, CONDENSER, CONDENSER_WITNESS, COOLING_WATER_T, FLASH_WITNESS, TURBINE, TURBINE_WITNESS,
  deviceFacts, firstOperations, flashCase, generationAt, isentropicReference, realExhaustH, secondOperations,
  solveHeater, solveTurbine, solveValve, type DeviceFacts,
} from "./thermodynamicSystemFacts.js";

export const SYSTEM_THEORY_LABEL = "sec:thermo-system-balances";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4), g5 = sig(5);
/** A residual of a balance: fixed decimals, so a rounding remainder prints as zero. */
const fx = (d: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d) : "—";
const r3 = fx(3);
const bar = (Pa: number | null): string => (Pa === null ? "—" : g4(Pa / 1e5));
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly DictOverride[] = [];

function liveRun(witness: string, busy: boolean, key: string): EngineRun {
  return { mode: "live", case: witness, busy, runKey: key };
}

// ---- the figure: one control volume, no fluid named ----------------------------

/** The figure as data: a test reads the labels and the switches. */
export const SYSTEM_FIGURE = {
  inside: ["system", "m (kg),  U (kJ),  S (kJ/K)", "entropy generated: S_gen ≥ 0 (kW/K)"],
  streamIn: ["stream in", "ṁ_in (kg/s)", "h_in (kJ/kg)", "s_in (kJ/(kg K))"],
  streamOut: ["stream out", "ṁ_out (kg/s)", "h_out (kJ/kg)", "s_out (kJ/(kg K))"],
  heat: ["heat Q (kW)", "positive into the system", "boundary at T_b (K) where Q crosses"],
  work: ["work W (kW)", "positive into the system", "shaft, moving wall or electrical"],
  switches: [
    { id: "closed", title: "Closed", effect: "no stream arrows: the sums over streams vanish" },
    { id: "steady", title: "Steady", effect: "m, U and S constant: the left sides are zero" },
    { id: "adiabatic", title: "Adiabatic", effect: "no heat arrow: Q = 0 and no Q / T_b term" },
  ],
} as const;

function ControlVolumeFigure(): JSX.Element {
  const F = SYSTEM_FIGURE;
  const ink = "currentColor";
  const t = { fontSize: 11, fill: ink } as const;
  const b = { fontSize: 11, fill: ink, fontWeight: 700 } as const;
  const lines = (x: number, y: number, rows: readonly string[], anchor: "start" | "middle" | "end"): JSX.Element => (
    <>
      {rows.map((row, i) => (
        <text key={row} x={x} y={y + 14 * i} textAnchor={anchor} {...(i === 0 ? b : t)}>{row}</text>
      ))}
    </>
  );
  const arrow = (x1: number, y1: number, x2: number, y2: number): JSX.Element => (
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={1.6} markerEnd="url(#cv-arrow)" />
  );
  return (
    <Box px="sm" py={8} style={CARD} data-card="control-volume" data-figure-bench="">
      <Box style={SCROLL}>
        <svg viewBox="0 0 700 330" width="100%" style={{ minWidth: 560, maxWidth: 760, display: "block" }} role="img"
          aria-label="A system inside a closed boundary, with one stream in, one stream out, a heat flow and a work flow, each positive into the system">
          <defs>
            <marker id="cv-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
              <path d="M0,0 L8,4 L0,8 z" fill={ink} />
            </marker>
          </defs>
          {/* the boundary */}
          <rect x={220} y={110} width={240} height={110} rx={18} fill="none" stroke={ink} strokeWidth={1.4} strokeDasharray="7 5" />
          <text x={228} y={102} {...t}>boundary</text>
          {lines(340, 148, F.inside, "middle")}
          {/* streams */}
          {arrow(120, 165, 218, 165)}
          {arrow(462, 165, 560, 165)}
          {lines(108, 144, F.streamIn, "end")}
          {lines(572, 144, F.streamOut, "start")}
          {/* heat, from above */}
          {arrow(340, 40, 340, 108)}
          {lines(352, 30, F.heat, "start")}
          {/* work, from below */}
          {arrow(340, 290, 340, 222)}
          {lines(352, 268, F.work, "start")}
          <text x={340} y={322} textAnchor="middle" {...t}>any number of streams, heats and works</text>
        </svg>
      </Box>
      <Table withTableBorder withColumnBorders fz="xs" mt={4} data-switches="">
        <Table.Tbody>
          {F.switches.map((s) => (
            <Table.Tr key={s.id} data-switch={s.id}>
              <Table.Th style={{ width: "22%" }}>{s.title}</Table.Th><Table.Td>{s.effect}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        A system and its boundary.  Matter crosses as streams with mass flow ṁ (kg/s), specific enthalpy h
        (kJ/kg) and specific entropy s (kJ/(kg K)); heat Q and work W (kW) are positive into the system, and
        T_b (K) is the absolute temperature of the boundary where the heat crosses.  The inventories are the
        mass m, the internal energy U and the entropy S; entropy is generated inside the boundary and is
        never negative.  The three switches give the closed, the steady and the adiabatic system.
      </Text>
      <OriginMark of="page" note="a schematic of the page; it holds for every system of the chapter and names no fluid and no machine" />
    </Box>
  );
}

// ---- the tables ----------------------------------------------------------------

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

function Busy({ busy, err, what }: { busy: boolean; err: string | null; what: string }): JSX.Element {
  return (
    <>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">{what}</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
    </>
  );
}

/** The state rows shared by the two examples. */
function StateRows({ f }: { f: DeviceFacts }): JSX.Element {
  return (
    <>
      <Row what="mass flow, ṁ" value={g5(f.m)} unit="kg/s" by="engine" />
      <Row what="inlet: pressure" value={bar(f.P_in)} unit="bar" by="engine" />
      <Row what="inlet: temperature" value={g5(f.T_in)} unit="K" by="engine" />
      <Row what="inlet: vapour fraction" value={g4(f.vf_in)} unit="–" by="engine" />
      <Row what="inlet: enthalpy flow, ṁ h_in" value={g5(f.H_in)} unit="kW" by="engine" />
      <Row what="inlet: specific enthalpy, h_in" value={g5(f.h_in)} unit="kJ/kg" by="page" />
      <Row what="inlet: entropy flow, ṁ s_in" value={g5(f.ledger.S_in)} unit="W/K" by="engine" />
      <Row what="inlet: specific entropy, s_in" value={g5(f.s_in)} unit="kJ/(kg K)" by="page" />
      <Row what="outlet: pressure" value={bar(f.P_out)} unit="bar" by="engine" />
      <Row what="outlet: temperature" value={g5(f.T_out)} unit="K" by="engine" />
      <Row what="outlet: vapour fraction" value={g4(f.vf_out)} unit="–" by="engine" />
      <Row what="outlet: enthalpy flow, ṁ h_out" value={g5(f.H_out)} unit="kW" by="engine" />
      <Row what="outlet: specific enthalpy, h_out" value={g5(f.h_out)} unit="kJ/kg" by="page" />
      <Row what="outlet: entropy flow, ṁ s_out" value={g5(f.ledger.S_out)} unit="W/K" by="engine" />
      <Row what="outlet: specific entropy, s_out" value={g5(f.s_out)} unit="kJ/(kg K)" by="page" />
    </>
  );
}

function TurbineExample({ f, busy, err }: { f: DeviceFacts; busy: boolean; err: string | null }): JSX.Element {
  const ref = isentropicReference(f);
  return (
    <Box p="xs" style={CARD} data-card="example-turbine">
      <Title order={5}>Example 1. Steam turbine: steady and adiabatic (engine run)</Title>
      <Text size="sm" mt={4}>
        Superheated steam expands in a turbine to a pressure at which the exhaust is wet.  The case declares
        the shaft work and the isentropic efficiency; the exhaust pressure and the exhaust state are results.
        Two switches of the figure are thrown: steady and adiabatic.  The case is run as shipped.
      </Text>
      <Busy busy={busy} err={err} what="solving the turbine" />
      <OriginMark of="engine" run={liveRun(TURBINE_WITNESS, busy, `turbine:${f.H_out ?? "-"}`)}
        note="flows, pressures, temperatures, vapour fractions, enthalpy flows, shaft work and efficiency are stream rows and kpis of the run; the entropy flows and the entropy generated are the unit's row of the run's entropy balance" />
      <OriginMark of="page"
        arithmetic="h = enthalpy flow / ṁ; s = entropy flow / ṁ; energy residual = W + ṁ h_in − ṁ h_out; isentropic work = w / η_s; h_out,s = h_in + w / η_s; entropy generated = ṁ s_out − ṁ s_in"
        note="specific properties, the residual of the energy balance, the isentropic reference and the second reading of the entropy generated are the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-turbine-table="">
          {HEAD}
          <Table.Tbody>
            <StateRows f={f} />
            <Row what="shaft work, W (negative: extracted)" value={g5(f.W)} unit="kW" by="engine" />
            <Row what="energy balance: W + ṁ h_in − ṁ h_out" value={r3(f.energyResidual)} unit="kW" by="page" />
            <Row what="work per kg, w = W / ṁ" value={g5(ref?.w)} unit="kJ/kg" by="page" />
            <Row what="isentropic efficiency, η_s" value={g4(f.eta)} unit="–" by="engine" />
            <Row what="isentropic work per kg, w / η_s" value={g5(ref?.ws)} unit="kJ/kg" by="page" />
            <Row what="isentropic outlet enthalpy, h_out,s" value={g5(ref?.hs)} unit="kJ/kg" by="page" />
            <Row what="entropy generated, the unit's row of the entropy balance" value={g5(f.ledger.S_gen)} unit="W/K" by="engine" />
            <Row what="entropy generated, ṁ s_out − ṁ s_in" value={g5(f.SgenPage)} unit="W/K" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The energy balance closes on the engine's own numbers: the work extracted is the enthalpy the steam
        loses.  No heat crosses the boundary, so the entropy generated is the entropy rise of the stream,
        and the two readings of it are one number.  The exhaust is a mixture of saturated liquid and
        vapour: its temperature is the saturation temperature at the exhaust pressure, and its state is
        fixed by the pressure and the enthalpy, not by the pressure and the temperature.
      </Text>
    </Box>
  );
}

function CondenserExample({ f, busy, err }: { f: DeviceFacts; busy: boolean; err: string | null }): JSX.Element {
  const atWater = generationAt(f, COOLING_WATER_T);
  return (
    <Box p="xs" style={CARD} data-card="example-condenser">
      <Title order={5}>Example 2. Condenser of that exhaust: steady, with heat (engine run)</Title>
      <Text size="sm" mt={4}>
        The wet exhaust of Example 1 is condensed to saturated liquid at its own pressure.  One switch is
        thrown: steady.  No shaft crosses the boundary, and the duty is the enthalpy change of the stream.  The case is
        the turbine followed by the condenser, run as shipped.
      </Text>
      <Busy busy={busy} err={err} what="solving the turbine and the condenser" />
      <OriginMark of="engine" run={liveRun(CONDENSER_WITNESS, busy, `condenser:${f.H_out ?? "-"}`)}
        note="stream rows, the duty and the unit's row of the entropy balance, with the temperature at which the engine prices the heat" />
      <OriginMark of="page"
        arithmetic="h = enthalpy flow / ṁ; s = entropy flow / ṁ; energy residual = Q + ṁ h_in − ṁ h_out; entropy generated = ṁ s_out − ṁ s_in − Q / T_b"
        note="specific properties, the residual of the energy balance and the entropy generated at each boundary temperature are the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-condenser-table="">
          {HEAD}
          <Table.Tbody>
            <StateRows f={f} />
            <Row what="duty, Q (negative: removed)" value={g5(f.Q)} unit="kW" by="engine" />
            <Row what="energy balance: Q + ṁ h_in − ṁ h_out" value={r3(f.energyResidual)} unit="kW" by="page" />
            <Row what="temperature at which the engine prices the heat rejected, T_b" value={g5(f.ledger.T_rejected)} unit="K" by="engine" />
            <Row what="entropy leaving with the heat, Q / T_b" value={g5(f.ledger.SQ)} unit="W/K" by="engine" />
            <Row what="entropy generated, the unit's row of the entropy balance" value={r3(f.ledger.S_gen)} unit="W/K" by="engine" />
            <Row what="entropy generated, ṁ s_out − ṁ s_in − Q / T_b" value={r3(f.SgenPage)} unit="W/K" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-heat-convention="">
        The engine prices the heat rejected at the coldest stream of the unit, here the condensing
        temperature.  With the boundary there, the entropy that leaves with the heat equals the entropy the
        steam loses, and the entropy generated is zero within the tolerance of the balance: condensation
        at one temperature, with the heat taken at that temperature, is reversible.  This zero is a
        statement about that boundary, not about a real condenser.
      </Text>
      <OriginMark of={["page", "assumption"]}
        assumed={<>cooling water at {COOLING_WATER_T} K as the boundary where the heat crosses</>}
        arithmetic="entropy generated = ṁ s_out − ṁ s_in − Q / T_b, with T_b the cooling-water temperature"
        note="the same streams and the same duty, with the boundary drawn at the cooling water; no engine run prices this boundary" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-boundary-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="boundary temperature, T_b" value={g5(COOLING_WATER_T)} unit="K" by="assumption" />
            <Row what="entropy leaving with the heat, Q / T_b" value={g5(f.Q === null ? null : 1000 * f.Q / COOLING_WATER_T)} unit="W/K" by="page" />
            <Row what="entropy generated" value={g4(atWater)} unit="W/K" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        With the boundary at the cooling water the same duty carries more entropy out than the steam
        loses, and the difference is generated by the heat transfer across the temperature difference
        between the steam and the water.  Both numbers are correct, each for its boundary.  A calculation
        states the boundary temperature with the result.
      </Text>
    </Box>
  );
}

// ---- the problems: statement, then the worked solution, apart and folded -----

export interface ProblemRuns { first: RunResult | null; second: RunResult | null; air: RunResult | null; gas?: RunResult | null }

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(runs: ProblemRuns): Readonly<Record<number, { lines: string[]; error: string }>> {
  const B = SYSTEM_PROBLEM;
  const t = solveTurbine(runs.first, runs.second), v = solveValve(runs.first), a = solveHeater(runs.air);
  const gp = problemPaths(runs.gas);
  const J = (x: number | null): string => (x === null ? "—" : g4(1000 * x));
  return {
    1: {
      lines: [
        `Inlet, ${B.turbine.Pin} bar and ${B.turbine.Tin} K (superheated vapour): h_in = ${g5(t.inlet.h)} kJ/kg, s_in = ${g5(t.inlet.s)} kJ/(kg K).`,
        `Isentropic exhaust, ${B.turbine.Pout} bar and s = s_in: inside the saturation dome at ${g5(t.isen.T)} K; x_s = (s_in − s_f) / (s_g − s_f) = ${g4(t.isen.x)}, h_out,s = h_f + x_s (h_g − h_f) = ${g5(t.isen.h)} kJ/kg.`,
        `Isentropic work = h_in − h_out,s = ${g5(t.ws)} kJ/kg; work delivered = ${B.turbine.eta.toFixed(2)} × ${g5(t.ws)} = ${g5(t.w)} kJ/kg.`,
        `Real exhaust: h_out = h_in − w = ${g5(t.hOut)} kJ/kg at ${B.turbine.Pout} bar; x = (h_out − h_f) / (h_g − h_f) = ${g4(t.outlet.x)}, s_out = ${g5(t.outlet.s)} kJ/(kg K).`,
        `Entropy generated = s_out − s_in = ${g4(t.sgen)} kJ/(kg K).`,
      ],
      error: "Applying the efficiency to the vapour fraction or to the temperature in place of the enthalpy drop; "
        + "or reading the real exhaust at the isentropic entropy, which gives zero entropy generated.",
    },
    2: {
      lines: [
        "Switches: steady and adiabatic, and no shaft.  The energy balance reduces to h_out = h_in.",
        `Inlet, ${B.valve.Pin} bar and ${B.valve.Tin} K (liquid below its boiling point at ${B.valve.Pin} bar): h_in = ${g5(v.inlet.h)} kJ/kg, s_in = ${g5(v.inlet.s)} kJ/(kg K).`,
        `Outlet, ${B.valve.Pout} bar and h = h_in: inside the saturation dome at ${g5(v.outlet.T)} K; x = (h_in − h_f) / (h_g − h_f) = ${g4(v.outlet.x)}.`,
        `s_out = s_f + x (s_g − s_f) = ${g5(v.outlet.s)} kJ/(kg K); entropy generated = s_out − s_in = ${g3(v.sgen)} kJ/(kg K), or ${J(v.sgen)} J/(kg K).`,
      ],
      error: "Taking the temperature as unchanged across the valve: the enthalpy is unchanged, the temperature "
        + "falls to the saturation temperature at the outlet pressure.  The entropy generated is positive "
        + "with no heat and no work, because the pressure drop is dissipated.",
    },
    3: {
      lines: [
        `T_out = T_in + Q / (n c_p) = ${B.heater.Tin} + ${1000 * B.heater.Q} / (${B.heater.n} × ${B.heater.cp}) = ${g5(a.Tout)} K.`,
        `Entropy rise of the stream = n c_p ln(T_out / T_in) = ${g4(a.dS)} W/K; the pressure is constant, so the pressure term is zero.`,
        `Boundary at the outlet temperature of the air: entropy generated = ${g4(a.dS)} − ${1000 * B.heater.Q} / ${g5(a.Tout)} = ${g3(a.sgenAtOutlet)} W/K.`,
        `Boundary at the source, ${B.heater.Tsource} K: entropy generated = ${g4(a.dS)} − ${1000 * B.heater.Q} / ${B.heater.Tsource} = ${g3(a.sgenAtSource)} W/K.`,
        `Engine, with a heat capacity that rises with temperature: T_out = ${g5(a.engineTout)} K, a mean heat capacity of ${g4(a.engineCp)} J/(mol K); entropy rise ${g4(a.engineDS)} W/K; entropy generated ${g3(a.engineSgen)} W/K with the heat priced at ${g5(a.engineTb)} K, the hottest stream of the unit, and ${g3(a.engineSgenAtSource)} W/K with the source at ${B.heater.Tsource} K.`,
      ],
      error: "Quoting an entropy generation without its boundary.  The engine's figure is for the boundary at "
        + "the hottest stream of the unit and is the least the duty allows; a furnace at a higher temperature "
        + "generates more, and the difference is the heat transfer across the temperature difference.",
    },
    4: {
      lines: [
        "Path (i), D to E at 0.5 bar: Q = h(E) − h(D), the heat of an isobaric leg; E to B at 600 K: Q = T (s(B) − s(E)), the heat of an isothermal leg.",
        "Path (ii), D to C2 at 300 K: Q = T (s(C2) − s(D)); C2 to B at 5 bar: Q = h(B) − h(C2).",
        `Path (i): Q = ${g5(gp?.Qi)} J/mol; path (ii): Q = ${g5(gp?.Qii)} J/mol.`,
        `The entropy change is ${g5(gp?.dSi)} J/(mol K) by path (i) and ${g5(gp?.dSii)} J/(mol K) by path (ii): the same, because s(B) − s(D) is a difference of two values.`,
        "The two heats differ, and no table of states can give the heat of a process without the path; the table gives the energy and entropy changes, which are the same on every path.",
      ],
      error: "Taking the heat of the process as a difference between the end states: it is the heat of a path, "
        + "and the same end states are joined by many paths with many heats.",
    },
  };
}

function Problems({ runs, busy, err }: { runs: ProblemRuns; busy: boolean; err: string | null }): JSX.Element {
  const sol = problemSolutions(runs);
  const key = `${runs.first ? 1 : 0}${runs.second ? 1 : 0}${runs.air ? 1 : 0}${runs.gas ? 1 : 0}`;
  return (
    <Stack gap="sm" data-problems="">
      <Busy busy={busy} err={err} what="computing the states of the problems" />
      <OriginMark of="engine" run={liveRun(FLASH_WITNESS, busy, `problems:${key}`)}
        note="problems 1 and 2: every h, s, temperature and vapour fraction of the worked solutions is a state returned by the engine's flashSpec operation for the pairs pressure and enthalpy or pressure and entropy, on water by IAPWS-IF97; problem 3: the engine line is a run of the air heater case as shipped; problem 4: the enthalpy and entropy of the states D, E, C2 and B of the case of Example 3" />
      <OriginMark of={["page", "assumption"]}
        assumed={<>the states of the three statements; in problem 3 a constant heat capacity
          of {SYSTEM_PROBLEM.heater.cp} J/(mol K) and a source at {SYSTEM_PROBLEM.heater.Tsource} K</>}
        arithmetic="the balances of sections 2, 5 and 6 on the numbers of each statement; real exhaust enthalpy = h_in − η_s (h_in − h_out,s)"
        note="the differences, the work and the constant-heat-capacity solution are the page's arithmetic" />
      {SYSTEM_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {sol[p.n]!.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Frequent error. {sol[p.n]!.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

// ---- the chapter ---------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function systemBlocks(parts: {
  figure: React.ReactNode; stateFunctions: React.ReactNode; turbine: React.ReactNode; condenser: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: SYSTEM_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("boundary", 1, bench(parts.figure)),
    section("balances", 2),
    section("state", 3),
    section("state-functions", 4, bench(parts.stateFunctions)),
    section("enthalpy", 5, bench(parts.turbine)),
    section("entropy-generation", 6, bench(parts.condenser)),
    section("divides", 7),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

/** The runs a test hands in place of the live ones. */
export interface SystemRuns extends ProblemRuns { turbine: RunResult | null; condenser: RunResult | null }

export function ThermodynamicSystemTool({ runs }: { runs?: SystemRuns } = {}): JSX.Element {
  const live = runs === undefined;
  const turbineRun = useMethodRun(live ? TURBINE_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const condenserRun = useMethodRun(live ? CONDENSER_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const airRun = useMethodRun(live ? AIR_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const gasRun = useMethodRun(live ? STATE_FUNCTION_CASE : null, NO_OVERRIDES, "", "choupoProps");
  const firstRun = useCaseFilesRun(live ? () => flashCase(firstOperations()) : null, "first", "choupoProps");
  const H2 = realExhaustH(live ? firstRun.result : null);
  const secondRun = useCaseFilesRun(
    live && H2 !== null ? () => flashCase(secondOperations(H2)) : null, `second:${H2 ?? "-"}`, "choupoProps");

  const turbine = deviceFacts(live ? turbineRun.result : runs.turbine, TURBINE);
  const condenser = deviceFacts(live ? condenserRun.result : runs.condenser, CONDENSER);
  const problemRuns: ProblemRuns = live
    ? { first: firstRun.result, second: secondRun.result, air: airRun.result, gas: gasRun.result }
    : { first: runs.first, second: runs.second, air: runs.air, gas: runs.gas ?? null };
  const tBusy = live && turbineRun.busy;

  const doc: LessonDoc = {
    form: "handbook",
    title: "System, state and balances",
    question: SYSTEM_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          A steam turbine, steady and adiabatic: {g5(turbine.W === null ? null : -turbine.W)} kW of shaft work
          from {g5(turbine.m)} kg/s of steam, with {g4(turbine.ledger.S_gen)} W/K of entropy generated.
        </Text>
        <OriginMark of="engine" run={liveRun(TURBINE_WITNESS, tBusy, `open:${turbine.H_out ?? "-"}`)} />
      </Group>
    ),
    steps: SYSTEM_STEPS,
    quiz: [],
    limits: SYSTEM_LIMITS,
    blocks: systemBlocks({
      figure: <ControlVolumeFigure />,
      stateFunctions: <StateFunctionExample run={problemRuns.gas ?? null} busy={live && gasRun.busy} err={live ? gasRun.err : null} />,
      turbine: <TurbineExample f={turbine} busy={tBusy} err={live ? turbineRun.err : null} />,
      condenser: <CondenserExample f={condenser} busy={live && condenserRun.busy} err={live ? condenserRun.err : null} />,
      problems: <Problems runs={problemRuns}
        busy={live && (firstRun.busy || secondRun.busy || airRun.busy || gasRun.busy)}
        err={live ? firstRun.err ?? secondRun.err ?? airRun.err ?? gasRun.err : null} />,
    }),
  };
  return <LessonDocument tool="thermodynamic-system" doc={doc} />;
}
