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
  RankineCycleTool -- the chapter "Electricity from heat: the steam cycle"
  (tool id `rankine-cycle`; BACKLOG C675, design docs/design/c675-rankine-
  chapter.md, slice R2), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: follow the working fluid of a steam power plant
  through its four devices, write the energy balance of each and of the
  cycle, see why heat must be rejected, and read the cycle on the T-s and
  h-s diagrams.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The cycle is a live run of
  steady/power/rankine05_condensing_cycle, the saturation dome and the boiler
  isobar a live run of props/steam/steam04_rankine_dome, and each problem
  re-runs the cycle with its own knob values (rankineCycleFacts.ts).
  Specific values, the sums, the efficiency, the two Carnot efficiencies and
  the isentropic exhaust are arithmetic of the page on engine numbers, each
  under its mark.  Physics is the engine's: the page holds no steam table.

  THE KNOBS (boiler pressure, steam temperature, condenser pressure and the
  two efficiencies) are the slice R3; the page is built over `knobOverrides`
  so that slice adds a panel and no arithmetic.
\*---------------------------------------------------------------------------*/

import { useRef, useState } from "react";
import { Alert, Box, Button, Group, Loader, Slider, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { LessonPredict, type Prediction } from "./lessonPredict.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  RANKINE_LIMITS, RANKINE_OPENING, RANKINE_PREDICT, RANKINE_PROBLEM, RANKINE_PROBLEMS, RANKINE_STEPS,
} from "./rankineCycleLesson.js";
import {
  ASSUMED_SINK_T, ASSUMED_SOURCE_T, BOILER, CONDENSER, DOME_WITNESS, HEAT_SOURCES, KNOBS, PUMP, RANKINE_WITNESS, TURBINE,
  backWorkRatio, carnot, carnotAssumed, carnotExtreme, carnotMean, condenserTemperature, cycleBalance,
  cycleDevices, domeOverrides, efficiency, exhaustMoisture, isentropicExhaust, knobOverrides, meanHeatTemperature,
  nearestChoice, netWork, sourceKnobValues, sourceRow, observedPressure, observedReachesCarnot, observedVacuum, observedWeakDevice, perKg, quality,
  rejectedFraction, SUPERHEAT_MARGIN_K, specific, states, steamTemperatureMin, type HeatSource, type KnobSpec,
} from "./rankineCycleFacts.js";
import { EnergyBar, EntropyAccountFigure, HsDiagram, PlantSchematic, TsDiagram } from "./rankineFigures.js";

export const RANKINE_THEORY_LABEL = "sec:rankine-cycle";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4), g5 = sig(5);
const fx = (d: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d) : "—";
const r4 = fx(4);
/** A fraction as a percentage with one decimal; the ONE formatter of every efficiency the page shows. */
export const pct = (v: number | null | undefined): string => (typeof v === "number" && Number.isFinite(v) ? `${(100 * v).toFixed(1)} %` : "—");
const bar = (Pa: number | null): string => (Pa === null ? "—" : g4(Pa / 1e5));
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

function liveRun(witness: string, busy: boolean, key: string): EngineRun {
  return { mode: "live", case: witness, busy, runKey: key };
}

function Busy({ busy, err, what }: { busy: boolean; err: string | null; what: string }): JSX.Element {
  return (
    <>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">{what}</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
    </>
  );
}

// ---- the runs ------------------------------------------------------------------

/** The runs of the page; a test hands in recorded ones in place of the live ones. */
export interface RankineRuns {
  cycle: RunResult | null; dome: RunResult | null;
  /** problems: condenser at the two pressures, the turbine upgrade, the pump upgrade, the reversible cycle */
  lowCondenser: RunResult | null; highCondenser: RunResult | null;
  betterTurbine: RunResult | null; betterPump: RunResult | null; reversible: RunResult | null;
  /** the case's own knobs, for the problems and the predictions (the knob panel moves `cycle`, not this) */
  base?: RunResult | null;
  /** predictions: the boiler pressure doubled, a weak pump, a weak turbine */
  doublePressure?: RunResult | null; weakPump?: RunResult | null; weakTurbine?: RunResult | null;
  /** heat sources: the cycle at each source's steam conditions (a source the engine refuses is in `sourceErrs`) */
  sources?: Partial<Record<HeatSource["id"], RunResult | null>>;
  sourceErrs?: Partial<Record<HeatSource["id"], string | null>>;
  /** the dome run of the page, with the isobar drawn at this boiler pressure (bar) */
  isobarBar?: number;
}

type KnobValues = Partial<Record<KnobSpec["id"], number>>;
const PQ = RANKINE_PROBLEM;
export const PROBLEM_KNOBS: Readonly<Record<"lowCondenser" | "highCondenser" | "betterTurbine" | "betterPump" | "reversible"
  | "doublePressure" | "weakPump" | "weakTurbine", KnobValues>> = {
  doublePressure: { boilerPressure: 2 * KNOBS[0]!.declared },
  weakPump: { pumpEta: RANKINE_PREDICT.weakPump },
  weakTurbine: { turbineEta: RANKINE_PREDICT.weakTurbine },
  lowCondenser: { condenserPressure: PQ.summer.before },
  highCondenser: { condenserPressure: PQ.summer.after },
  betterTurbine: { turbineEta: PQ.upgrade.turbine },
  betterPump: { pumpEta: PQ.upgrade.pump },
  reversible: { turbineEta: 1, pumpEta: 1 },
};

/** The knob values that differ from the case's own (the overrides of the panel's run). */
export function changedKnobs(values: Record<KnobSpec["id"], number>): KnobValues {
  const out: KnobValues = {};
  for (const k of KNOBS) if (Math.abs(values[k.id] - k.declared) > 1e-9) out[k.id] = values[k.id];
  return out;
}
export const declaredKnobs = (): Record<KnobSpec["id"], number> =>
  Object.fromEntries(KNOBS.map((k) => [k.id, k.declared])) as Record<KnobSpec["id"], number>;

/** The knob values that differ from the case's own, for the source of this id (the run of its table row). */
const sourceKnobs = (id: HeatSource["id"]): KnobValues => changedKnobs(sourceKnobValues(HEAT_SOURCES.find((s) => s.id === id)!));

function useRankineRuns(knobs: Record<KnobSpec["id"], number>): { runs: RankineRuns; busy: boolean; err: string | null; log: string | null } {
  const run = (k: KnobValues): ReturnType<typeof useMethodRun> => {
    const ov = knobOverrides(k);
    // eslint-disable-next-line react-hooks/rules-of-hooks -- a fixed number of calls per render
    return useMethodRun(RANKINE_WITNESS, ov, JSON.stringify(k), "choupoSolve");
  };
  const cycle = run(changedKnobs(knobs));
  const base = run({});
  //  the dome's boiler isobar follows the boiler pressure and the plateau the saturation temperature of the panel's run
  const tsat = cycle.result?.kpis?.[BOILER.unit]?.["Tsat"];
  const domeOv = domeOverrides(cycle.result ? knobs.boilerPressure : null, typeof tsat === "number" ? tsat : null);
  const dome = useMethodRun(DOME_WITNESS, domeOv, JSON.stringify(domeOv), "choupoProps");
  const lo = run(PROBLEM_KNOBS.lowCondenser), hi = run(PROBLEM_KNOBS.highCondenser);
  const bt = run(PROBLEM_KNOBS.betterTurbine), bp = run(PROBLEM_KNOBS.betterPump), rev = run(PROBLEM_KNOBS.reversible);
  const dp = run(PROBLEM_KNOBS.doublePressure), wp = run(PROBLEM_KNOBS.weakPump), wt = run(PROBLEM_KNOBS.weakTurbine);
  const so = {
    solar: run(sourceKnobs("solar")), nuclear: run(sourceKnobs("nuclear")), geothermal: run(sourceKnobs("geothermal")),
  };
  const all = [cycle, base, dome, lo, hi, bt, bp, rev, dp, wp, wt, so.solar, so.nuclear, so.geothermal];
  return {
    runs: {
      cycle: cycle.result, dome: dome.result, lowCondenser: lo.result, highCondenser: hi.result,
      betterTurbine: bt.result, betterPump: bp.result, reversible: rev.result, base: base.result,
      doublePressure: dp.result, weakPump: wp.result, weakTurbine: wt.result,
      sources: { solar: so.solar.result, nuclear: so.nuclear.result, geothermal: so.geothermal.result },
      sourceErrs: { solar: so.solar.err, nuclear: so.nuclear.err, geothermal: so.geothermal.err },
      isobarBar: domeOv.length ? knobs.boilerPressure : undefined,
    },
    busy: all.some((r) => r.busy),
    //  the panel's own run is the one whose refusal the student must read; the others' errors follow
    err: cycle.err ?? dome.err ?? all.find((r) => r.err)?.err ?? null,
    log: cycle.err ? cycle.log : null,
  };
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

function StateTable({ run, busy }: { run: RunResult | null; busy: boolean }): JSX.Element {
  const st = states(run);
  return (
    <Box p="xs" style={CARD} data-card="state-table">
      <Title order={5}>The four states of the cycle</Title>
      <OriginMark of="engine" run={liveRun(RANKINE_WITNESS, busy, `states:${st[2]?.H_kW ?? "-"}`)}
        note="temperature, pressure, vapour fraction and enthalpy flow are the stream rows of the run; the entropy flow is the unit's row of the run's entropy balance" />
      <OriginMark of="page" arithmetic="h = enthalpy flow / ṁ;  s = entropy flow / ṁ"
        note="the specific values are the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-state-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>state</Table.Th><Table.Th>stream</Table.Th><Table.Th>T / K</Table.Th><Table.Th>P / bar</Table.Th>
            <Table.Th>x</Table.Th><Table.Th>ṁ h / kW</Table.Th><Table.Th>h / (kJ/kg)</Table.Th><Table.Th>s / (kJ/(kg K))</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {st.map((s) => (
              <Table.Tr key={s.n} data-state-row={s.n}>
                <Table.Td>{s.n}</Table.Td><Table.Td>{s.stream}</Table.Td><Table.Td>{g5(s.T)}</Table.Td>
                <Table.Td>{bar(s.P)}</Table.Td><Table.Td>{g4(s.vf)}</Table.Td><Table.Td>{g5(s.H_kW)}</Table.Td>
                <Table.Td>{g5(s.h)}</Table.Td><Table.Td>{g4(s.s)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed">
        The circulating flow is {g5(perKg(1, run) === null ? null : 1 / perKg(1, run)!)} kg/s: every kW of the page scales with it and every kJ/kg does not.
      </Text>
    </Box>
  );
}

function DeviceTable({ run, busy }: { run: RunResult | null; busy: boolean }): JSX.Element {
  const d = cycleDevices(run);
  const rows = [
    { name: "pump", f: d.pump }, { name: "boiler", f: d.boiler },
    { name: "turbine", f: d.turbine }, { name: "condenser", f: d.condenser },
  ];
  return (
    <Box p="xs" style={CARD} data-card="device-table">
      <Title order={5}>Energy balance of each device</Title>
      <OriginMark of="engine" run={liveRun(RANKINE_WITNESS, busy, `devices:${d.boiler.Q ?? "-"}`)}
        note="the heat, the shaft work and the two enthalpy flows are kpis and stream rows of the run" />
      <OriginMark of="page" arithmetic="residual = Q + W + ṁ h_in − ṁ h_out"
        note="the residual of each balance is the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-device-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>device</Table.Th><Table.Th>Q / kW</Table.Th><Table.Th>W / kW</Table.Th>
            <Table.Th>ṁ h_in / kW</Table.Th><Table.Th>ṁ h_out / kW</Table.Th><Table.Th>residual / kW</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map(({ name, f }) => (
              <Table.Tr key={name} data-device-row={name}>
                <Table.Td>{name}</Table.Td><Table.Td>{g5(f.Q)}</Table.Td><Table.Td>{g5(f.W)}</Table.Td>
                <Table.Td>{g5(f.H_in)}</Table.Td><Table.Td>{g5(f.H_out)}</Table.Td><Table.Td>{r4(f.energyResidual)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function CycleBalanceTable({ run, busy }: { run: RunResult | null; busy: boolean }): JSX.Element {
  const b = cycleBalance(run);
  return (
    <Box p="xs" style={CARD} data-card="cycle-balance">
      <Title order={5}>The cycle's energy balance, as the engine closes it</Title>
      <OriginMark of="engine" run={liveRun(RANKINE_WITNESS, busy, `cycle:${b.Qboiler ?? "-"}`)}
        note="the four duties and works are kpis of the run; the plant boundary line is the engine's own energy balance" />
      <OriginMark of="page"
        arithmetic="sum = Q_boiler + Q_condenser + W_turbine + W_pump;  η = (−W_turbine − W_pump) / Q_boiler;  back-work ratio = W_pump / (−W_turbine)"
        note="the sum, the efficiency, the back-work ratio and the heat rejected as a fraction are the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-balance-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="boiler heat, Q_b" value={g5(b.Qboiler)} unit="kW" by="engine" />
            <Row what="condenser heat, Q_c (negative: rejected)" value={g5(b.Qcondenser)} unit="kW" by="engine" />
            <Row what="turbine shaft power, W_t (negative: delivered)" value={g5(b.Wturbine)} unit="kW" by="engine" />
            <Row what="pump shaft power, W_p" value={g5(b.Wpump)} unit="kW" by="engine" />
            <Row what="sum of the four" value={r4(b.sum)} unit="kW" by="page" />
            <Row what="plant boundary: heat" value={g5(b.boundaryHeat)} unit="kW" by="engine" />
            <Row what="plant boundary: shaft work" value={g5(b.boundaryWork)} unit="kW" by="engine" />
            <Row what="plant boundary: residual" value={r4(b.boundaryResidual)} unit="kW" by="engine" />
            <Row what="net work delivered" value={g5(netWork(run))} unit="kW" by="page" />
            <Row what="thermal efficiency, η" value={pct(efficiency(run))} unit="–" by="page" />
            <Row what="heat rejected / boiler heat" value={pct(rejectedFraction(run))} unit="–" by="page" />
            <Row what="back-work ratio" value={pct(backWorkRatio(run))} unit="–" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function CarnotTable({ run, busy }: { run: RunResult | null; busy: boolean }): JSX.Element {
  const Tc = condenserTemperature(run), Th = states(run)[2]!.T, Tm = meanHeatTemperature(run);
  return (
    <Box p="xs" style={CARD} data-card="carnot-table">
      <Title order={5}>The cycle against the Carnot efficiencies</Title>
      <OriginMark of="engine" run={liveRun(RANKINE_WITNESS, busy, `carnot:${Tm ?? "-"}`)}
        note="the temperatures of the states and the entropy flows of the boiler's row of the entropy balance" />
      <OriginMark of="page" arithmetic="η_C = 1 − T_c / T_h;  T_m = Q_b / (S_3 − S_2);  every efficiency by the one function of the page"
        note="the three efficiencies and the mean temperature are the page's arithmetic on engine numbers" />
      <OriginMark of="assumption"
        assumed={<>a furnace at {ASSUMED_SOURCE_T} K and a river at {ASSUMED_SINK_T} K, the last row only</>}
        note="the boundary drawn outside the engine's, to show how much larger the allowed loss is there" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-carnot-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>efficiency</Table.Th><Table.Th>value</Table.Th><Table.Th>hot / K</Table.Th><Table.Th>cold / K</Table.Th><Table.Th>number of</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr data-carnot-row="extreme"><Table.Td>Carnot between the extreme temperatures of the fluid</Table.Td>
              <Table.Td>{pct(carnotExtreme(run))}</Table.Td><Table.Td>{g5(Th)}</Table.Td><Table.Td>{g5(Tc)}</Table.Td><Table.Td>page</Table.Td></Table.Tr>
            <Table.Tr data-carnot-row="mean"><Table.Td>Carnot at the mean temperature of heat addition</Table.Td>
              <Table.Td>{pct(carnotMean(run))}</Table.Td><Table.Td>{g5(Tm)}</Table.Td><Table.Td>{g5(Tc)}</Table.Td><Table.Td>page</Table.Td></Table.Tr>
            <Table.Tr data-carnot-row="cycle"><Table.Td>the engine's cycle</Table.Td>
              <Table.Td>{pct(efficiency(run))}</Table.Td><Table.Td>–</Table.Td><Table.Td>–</Table.Td><Table.Td>page</Table.Td></Table.Tr>
            <Table.Tr data-carnot-row="assumed"><Table.Td>Carnot between a furnace and a river (assumed)</Table.Td>
              <Table.Td>{pct(carnotAssumed())}</Table.Td><Table.Td>{ASSUMED_SOURCE_T}</Table.Td><Table.Td>{ASSUMED_SINK_T}</Table.Td><Table.Td>assumption</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function IsentropicTable({ run, busy }: { run: RunResult | null; busy: boolean }): JSX.Element {
  const iso = isentropicExhaust(run), s = states(run);
  return (
    <Box p="xs" style={CARD} data-card="isentropic-table">
      <Title order={5}>The expansion in the turbine</Title>
      <OriginMark of="engine" run={liveRun(RANKINE_WITNESS, busy, `iso:${iso.T ?? "-"}`)}
        note="the isentropic exhaust temperature and the isentropic efficiency are kpis of the turbine" />
      <OriginMark of="page" arithmetic="h_4s = h_3 + w_t / η_s;  s_4s = s_3;  real drop = h_3 − h_4"
        note="the isentropic enthalpy and the drops are the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-isentropic-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="isentropic efficiency, η_s" value={g4(iso.eta)} unit="–" by="engine" />
            <Row what="isentropic exhaust temperature, T_4s" value={g5(iso.T)} unit="K" by="engine" />
            <Row what="exhaust vapour fraction, x" value={g4(quality(run))} unit="–" by="engine" />
            <Row what="inlet enthalpy, h_3" value={g5(s[2]?.h)} unit="kJ/kg" by="page" />
            <Row what="real exhaust enthalpy, h_4" value={g5(s[3]?.h)} unit="kJ/kg" by="page" />
            <Row what="isentropic exhaust enthalpy, h_4s" value={g5(iso.h)} unit="kJ/kg" by="page" />
            <Row what="isentropic drop, h_3 − h_4s" value={g5(iso.drop)} unit="kJ/kg" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the knob panel (section 5.1 of the design) -----------------------------------

const C_OFFSET = 273.15;
/** One slider's face: how the knob's value is shown, and how a slider position maps to it. */
interface KnobFace {
  id: KnobSpec["id"]; label: string; unit: string; step: number;
  /** position <-> value (the condenser pressure is logarithmic) */
  toPos: (v: number) => number; fromPos: (p: number) => number; show: (v: number) => string;
}
const log10 = Math.log10;
const FACES: readonly KnobFace[] = [
  { id: "boilerPressure", label: "boiler pressure", unit: "bar", step: 1, toPos: (v) => v, fromPos: (p) => p, show: (v) => String(Math.round(v)) },
  { id: "steamTemperature", label: "steam temperature", unit: "°C", step: 1, toPos: (v) => v - C_OFFSET, fromPos: (p) => p + C_OFFSET, show: (v) => (v - C_OFFSET).toFixed(0) },
  { id: "condenserPressure", label: "condenser pressure", unit: "bar", step: 0.005, toPos: (v) => log10(v), fromPos: (p) => Number((10 ** p).toPrecision(3)), show: (v) => g3(v) },
  { id: "turbineEta", label: "turbine isentropic efficiency", unit: "", step: 0.01, toPos: (v) => v, fromPos: (p) => Number(p.toFixed(2)), show: (v) => v.toFixed(2) },
  { id: "pumpEta", label: "pump isentropic efficiency", unit: "", step: 0.01, toPos: (v) => v, fromPos: (p) => Number(p.toFixed(2)), show: (v) => v.toFixed(2) },
];

/** The five sliders; each commits on release (one engine run per change).  The steam temperature's lower end
 *  is the saturation temperature of the LAST solved cycle plus the page's margin, never a rule of the page's own. */
function KnobPanel({ knobs, onCommit, onReset, last, busy, err, log }: {
  knobs: Record<KnobSpec["id"], number>; onCommit: (id: KnobSpec["id"], v: number) => void; onReset: () => void;
  last: RunResult | null; busy: boolean; err: string | null; log: string | null;
}): JSX.Element {
  const [draft, setDraft] = useState<Partial<Record<KnobSpec["id"], number>>>({});
  const tMin = steamTemperatureMin(last);
  return (
    <Box p="xs" style={CARD} data-card="knob-panel">
      <Title order={5}>The five knobs of the cycle</Title>
      <OriginMark of="engine" run={liveRun(RANKINE_WITNESS, busy, `knobs:${JSON.stringify(knobs)}`)}
        note="every release of a slider writes the key of the case's dictionary and the engine solves the cycle again" />
      <OriginMark of="assumption"
        assumed={<>the steam temperature up to {(KNOBS[1]!.max - C_OFFSET).toFixed(0)} °C, a materials limit of the page, and from {SUPERHEAT_MARGIN_K} K above the boiler's saturation temperature</>}
        note="the upper end is not a property of water; the lower end is the last run's saturation temperature plus the margin" />
      <Stack gap="xs" mt="xs">
        {FACES.map((f) => {
          const spec = KNOBS.find((k) => k.id === f.id)!;
          const lo = f.id === "steamTemperature" ? Math.min(tMin, knobs[f.id]) : spec.min;
          const v = draft[f.id] ?? knobs[f.id];
          return (
            <Box key={f.id} data-knob={f.id}>
              <Group justify="space-between" gap={6}>
                <Text size="xs">{f.label}</Text>
                <Text size="xs" ff="monospace" data-knob-value={f.id}>{f.show(v)} {f.unit}</Text>
              </Group>
              <Slider min={f.toPos(lo)} max={f.toPos(spec.max)} step={f.step} value={f.toPos(v)} label={null}
                aria-label={f.label} size="sm"
                onChange={(p) => setDraft((d) => ({ ...d, [f.id]: f.fromPos(p) }))}
                onChangeEnd={(p) => { setDraft((d) => { const n = { ...d }; delete n[f.id]; return n; }); onCommit(f.id, f.fromPos(p)); }} />
              <Text size="xs" c="dimmed">
                from {f.show(lo)} to {f.show(spec.max)} {f.unit}; the case declares {f.show(spec.declared)}
              </Text>
            </Box>
          );
        })}
        <Group gap="xs">
          <Button size="xs" variant="default" onClick={onReset} data-knob-reset="">Back to the case's values</Button>
          {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the cycle</Text></Group>}
        </Group>
        {err && (
          <Alert color="red" p="xs" data-engine-sentence="" title="The engine could not solve this cycle">
            <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{err}</Text>
            {log && <Text size="xs" ff="monospace" c="dimmed" style={{ whiteSpace: "pre-wrap" }}>{log.split("\n").filter((l) => l.trim()).slice(-3).join("\n")}</Text>}
          </Alert>
        )}
      </Stack>
    </Box>
  );
}

function MoistureTable({ run, busy }: { run: RunResult | null; busy: boolean }): JSX.Element {
  const x = quality(run), w = exhaustMoisture(run), s = specific(run, 4);
  return (
    <Box p="xs" style={CARD} data-card="moisture-table">
      <Title order={5}>The state of the exhaust</Title>
      <OriginMark of="engine" run={liveRun(RANKINE_WITNESS, busy, `moisture:${x ?? "-"}`)}
        note="the exhaust temperature, pressure and vapour fraction are the stream row of the run" />
      <OriginMark of="page" arithmetic="moisture = 1 − x"
        note="the liquid fraction is the page's arithmetic on the engine's vapour fraction, the one function every sentence calls" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-moisture-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="exhaust temperature, T_4" value={g5(s.T)} unit="K" by="engine" />
            <Row what="exhaust pressure, P_4" value={bar(s.P)} unit="bar" by="engine" />
            <Row what="quality, x (vapour fraction)" value={g4(x)} unit="–" by="engine" />
            <Row what="moisture, 1 − x" value={pct(w)} unit="–" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-moisture-note="">
        {w !== null && w > 0
          ? "The exhaust is wet steam: that fraction is liquid droplets at the last blade rows.  Whether the engine's own advisory on the moisture fires is read in the run's log; its limit is declared by the turbine."
          : "The exhaust leaves as dry or superheated steam: no liquid reaches the last blade rows."}
      </Text>
    </Box>
  );
}

// ---- the predictions of section 5.2 of the design ---------------------------------

/** The five predictions; `observed` is an ORDERING of numbers of the runs, never a physics rule of the page. */
export function rankinePredictions(r: RankineRuns): Prediction[] {
  const base = r.base ?? r.cycle;
  const Tc = condenserTemperature(r.reversible), Th = states(r.reversible)[2]!.T;
  const degC = (K: number | null): string => (K === null ? "—" : String(Math.round(K - C_OFFSET)));
  const P0 = KNOBS[0]!.declared, E = RANKINE_PREDICT;
  return [
    {
      id: "rk-a", q: "Of 100 kJ of heat given to the water in the boiler, how many kJ become net shaft work?",
      options: E.shares.map((s) => `about ${s} kJ`),
      observed: nearestChoice(efficiency(base) === null ? null : 100 * efficiency(base)!, E.shares),
      why: `Net work per 100 kJ of boiler heat: ${g3(efficiency(base) === null ? null : 100 * efficiency(base)!)} kJ (the thermal efficiency, ${pct(efficiency(base))}).`,
    },
    {
      id: "rk-b", q: `The condenser pressure is lowered from the case's value to ${E.vacuum} bar.  What happens to the efficiency and to the exhaust?`,
      options: ["the efficiency rises and the exhaust is drier", "the efficiency rises and the exhaust is wetter",
        "the efficiency falls and the exhaust is drier", "the efficiency falls and the exhaust is wetter"],
      observed: observedVacuum(base, r.lowCondenser),
      why: `Efficiency ${pct(efficiency(base))} to ${pct(efficiency(r.lowCondenser))}; quality of the exhaust ${g4(quality(base))} to ${g4(quality(r.lowCondenser))}.`,
    },
    {
      id: "rk-c", q: `The boiler pressure is doubled from ${P0} to ${2 * P0} bar at the same steam temperature.  Is the exhaust drier or wetter?`,
      options: ["drier", "wetter", "the same"],
      observed: observedPressure(base, r.doublePressure),
      why: `Quality of the exhaust ${g4(quality(base))} to ${g4(quality(r.doublePressure))}.`,
    },
    {
      id: "rk-d", q: `Which hurts the thermal efficiency more: a pump at ${E.weakPump.toFixed(2)} (the case's pump is better) or a turbine at ${E.weakTurbine.toFixed(2)}?`,
      options: ["the weak pump", "the weak turbine", "both the same"],
      observed: observedWeakDevice(base, r.weakPump, r.weakTurbine),
      why: `Efficiency ${pct(efficiency(base))} in the case; ${pct(efficiency(r.weakPump))} with the weak pump; ${pct(efficiency(r.weakTurbine))} with the weak turbine.`,
    },
    {
      id: "rk-e", q: `With an ideal turbine and an ideal pump, does the cycle reach the Carnot efficiency between the hottest and the coldest temperature of the fluid (${degC(Th)} °C and ${degC(Tc)} °C)?`,
      options: ["yes, it reaches it", "no, it stays below it"],
      observed: observedReachesCarnot(r.reversible),
      why: `Reversible cycle ${pct(efficiency(r.reversible))}; Carnot between the extremes ${pct(carnotExtreme(r.reversible))}; Carnot at the mean temperature of heat addition ${pct(carnotMean(r.reversible))}.`,
    },
  ];
}

// ---- the problems ----------------------------------------------------------------

const wPerKg = (r: RunResult | null): number | null => perKg(cycleBalance(r).Wturbine === null ? null : -cycleBalance(r).Wturbine!, r);

/** The worked solutions, as lines of text from the runs of each problem.  Exported so a test holds the numbers. */
export function problemSolutions(runs: RankineRuns): Record<number, { lines: string[]; error: string }> {
  const base = runs.base ?? runs.cycle;
  const wLo = wPerKg(runs.lowCondenser), wHi = wPerKg(runs.highCondenser);
  const etaBase = efficiency(base);
  const gainTurbine = efficiency(runs.betterTurbine) !== null && etaBase !== null ? efficiency(runs.betterTurbine)! - etaBase : null;
  const gainPump = efficiency(runs.betterPump) !== null && etaBase !== null ? efficiency(runs.betterPump)! - etaBase : null;
  const pp = (v: number | null): string => (v === null ? "—" : `${(100 * v).toFixed(2)} percentage points`);
  const rev = runs.reversible;
  return {
    1: {
      lines: [
        `Turbine work per kg at ${PQ.summer.before} bar: ${g4(wLo)} kJ/kg; at ${PQ.summer.after} bar: ${g4(wHi)} kJ/kg.  Work lost = ${g4(wLo !== null && wHi !== null ? wLo - wHi : null)} kJ/kg.`,
        `Thermal efficiency at ${PQ.summer.before} bar: ${pct(efficiency(runs.lowCondenser))}; at ${PQ.summer.after} bar: ${pct(efficiency(runs.highCondenser))}.`,
        "Hand route: s_3 from the steam table at the boiler state; at each condenser pressure the isentropic exhaust has x_s = (s_3 − s_f) / s_fg and h_4s = h_f + x_s h_fg; the real drop is η_s (h_3 − h_4s); the heat is h_3 − h_2, with h_2 = h_1 + v ΔP / η_p.",
      ],
      error: "Keeping the condenser temperature fixed while the pressure changes: for a saturated condensate the "
        + "temperature follows the pressure, and the lower pressure is what lengthens the isentropic drop.",
    },
    2: {
      lines: [
        `Turbine to ${PQ.upgrade.turbine.toFixed(2)}: efficiency ${pct(efficiency(runs.betterTurbine))}, a gain of ${pp(gainTurbine)}.`,
        `Pump to ${PQ.upgrade.pump.toFixed(2)}: efficiency ${pct(efficiency(runs.betterPump))}, a gain of ${pp(gainPump)}.`,
        `The base case's back-work ratio is ${pct(backWorkRatio(base))}: the pump handles that small a fraction of the turbine's work, so even a perfect pump can change the efficiency by about that fraction of itself.`,
      ],
      error: "Comparing the two upgrades by the size of the efficiency step alone: the gain is the step "
        + "times the share of the cycle's work the device handles, which is almost all for the turbine and very little for the pump.",
    },
    3: {
      lines: [
        `Reversible cycle (both efficiencies 1): η = ${pct(efficiency(rev))}.`,
        `Mean temperature of heat addition T_m = ${g5(meanHeatTemperature(rev))} K and condenser temperature ${g5(condenserTemperature(rev))} K: 1 − T_c / T_m = ${pct(carnotMean(rev))}.  The two numbers are one.`,
        `Carnot between the extreme temperatures: ${pct(carnotExtreme(rev))}.  The distance to it is lost in the boiler: the heat that warms the liquid is received at temperatures below the steam temperature, so T_m lies below it.`,
      ],
      error: "Taking the efficiency of the extreme temperatures as the limit of this cycle: the limit of a cycle "
        + "that receives heat over a range of temperatures is the Carnot efficiency of its mean temperature of heat addition.",
    },
    4: {
      lines: [
        `At the case's conditions the exhaust vapour fraction is ${g4(quality(base))}; a higher boiler pressure at the same steam temperature moves state 3 to the left on the T-s diagram and the expansion ends in a wetter state.`,
        "The designer raises the steam temperature as far as the tube metal allows, or expands in two stages with the steam reheated between them, so that the exhaust stays dry enough for the last blade rows.",
        "The engine runs the simple cycle of this chapter; reheat is reached by chaining a second boiler and two turbines by hand, the bleed-steam cycle is a later case, and the moisture of the exhaust leaves the turbine efficiency as declared.",
      ],
      error: "Reading the efficiency gain of the higher pressure as free: the wetter exhaust is the cost, and the engine "
        + "advises about it and leaves the declared turbine efficiency as it is.",
    },
  };
}

// ---- other heat sources ----------------------------------------------------------

const ORC_ROW = {
  label: "low-temperature heat, organic Rankine cycle",
  what: "another working fluid whose saturation curve suits the source and whose exhaust stays dry",
  here: "text only: the engine was not run on an organic fluid for this chapter, so nothing is claimed either way",
} as const;

const SOURCE_TEXT: Readonly<Record<HeatSource["id"], { what: string; note: string }>> = {
  solar: {
    what: "a heat-transfer fluid heated by mirrors raises steam; the cycle is the same and the source is intermittent",
    note: "steam hotter and at a higher pressure than the base case",
  },
  nuclear: {
    what: "saturated steam, dry at the inlet and not superheated; real plants separate the liquid and reheat between turbine sections, which lie outside the case",
    note: "very wet exhaust; the engine's advisory is raised",
  },
  geothermal: {
    what: "low-pressure saturated steam from a well",
    note: "low efficiency and a wet exhaust",
  },
};

function SourcesTable({ runs, busy, onApply }: {
  runs: RankineRuns; busy: boolean; onApply: (v: Record<KnobSpec["id"], number>) => void;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="sources-table">
      <Title order={5}>Steam of other heat sources</Title>
      <OriginMark of="engine" run={liveRun(RANKINE_WITNESS, busy, `sources:${HEAT_SOURCES.map((s) => efficiency(runs.sources?.[s.id]) ?? "-").join(",")}`)}
        note="every row is a run of the cycle case with the knob values of the source; the temperature, the pressure, the vapour fraction and the work are rows of that run" />
      <OriginMark of="assumption"
        assumed={<>the steam conditions of each source: illustrative values of the page, not the data of any plant</>}
        note="the engine follows them; no source is cited for the numbers" />
      <OriginMark of="page" arithmetic="η = (−W_turbine − W_pump) / Q_boiler;  moisture = 1 − x"
        note="the efficiency and the moisture are the one function of the page applied to the run of the row" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-sources-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>source</Table.Th><Table.Th>what changes</Table.Th><Table.Th>steam at the turbine inlet</Table.Th>
            <Table.Th>η</Table.Th><Table.Th>exhaust moisture</Table.Th><Table.Th>in this chapter</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr data-source="base">
              <Table.Td>fossil or biomass boiler</Table.Td><Table.Td>the base case</Table.Td><Table.Td>the case's own</Table.Td>
              <Table.Td>{pct(efficiency(runs.base))}</Table.Td><Table.Td>{pct(exhaustMoisture(runs.base))}</Table.Td>
              <Table.Td>the starting values of the knobs</Table.Td>
            </Table.Tr>
            {HEAT_SOURCES.map((s) => {
              const run = runs.sources?.[s.id] ?? null, err = runs.sourceErrs?.[s.id] ?? null;
              const row = sourceRow(run);
              return (
                <Table.Tr key={s.id} data-source={s.id}>
                  <Table.Td>{s.label}</Table.Td>
                  <Table.Td>{SOURCE_TEXT[s.id].what}</Table.Td>
                  <Table.Td data-source-state="">
                    {err ? <Text size="xs" c="red" ff="monospace" data-source-sentence="">{err}</Text>
                      : row.T3 === null ? "—"
                        : `${g4(row.P3 === null ? null : row.P3 / 1e5)} bar, ${g4(row.T3 - C_OFFSET)} °C, x = ${g3(row.vf3)}`}
                  </Table.Td>
                  <Table.Td>{err ? "—" : pct(row.efficiency)}</Table.Td>
                  <Table.Td>{err ? "—" : pct(row.moisture)}</Table.Td>
                  <Table.Td>
                    <Button size="compact-xs" variant="default" disabled={err !== null} data-source-apply={s.id}
                      onClick={() => onApply(sourceKnobValues(s))}>Set the knobs to this source</Button>
                    <Text size="xs" c="dimmed">{err ? "the engine stopped at this state; its sentence is shown" : SOURCE_TEXT[s.id].note}</Text>
                  </Table.Td>
                </Table.Tr>
              );
            })}
            <Table.Tr data-source="orc">
              <Table.Td>{ORC_ROW.label}</Table.Td><Table.Td>{ORC_ROW.what}</Table.Td><Table.Td>—</Table.Td><Table.Td>—</Table.Td><Table.Td>—</Table.Td>
              <Table.Td>{ORC_ROW.here}</Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function Problems({ runs, busy, err }: { runs: RankineRuns; busy: boolean; err: string | null }): JSX.Element {
  const sol = problemSolutions(runs);
  const key = Object.values(runs).map((r) => (r ? 1 : 0)).join("");
  return (
    <Stack gap="sm" data-problems="">
      <Busy busy={busy} err={err} what="running the cycle for the problems" />
      <OriginMark of="engine" run={liveRun(RANKINE_WITNESS, busy, `problems:${key}`)}
        note="every efficiency, work and temperature of the worked solutions is a row of a run of the cycle case with the knob values the statement gives" />
      <OriginMark of="page"
        arithmetic="work per kg = −W_turbine / ṁ;  η = (−W_turbine − W_pump) / Q_boiler;  gain = η(upgrade) − η(case)"
        note="the differences and the efficiencies are the page's arithmetic on engine numbers" />
      {RANKINE_PROBLEMS.map((p) => (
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

// ---- the chapter -----------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function rankineBlocks(parts: {
  plant: React.ReactNode; devices: React.ReactNode; cycle: React.ReactNode; entropy: React.ReactNode;
  carnot: React.ReactNode; ts: React.ReactNode; hs: React.ReactNode; problems: React.ReactNode;
  designer: React.ReactNode; moisture: React.ReactNode; sources: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: RANKINE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("plant", 1, bench(parts.plant)),
    section("devices", 2, bench(parts.devices)),
    section("cycle", 3, { kind: "predict", id: "rk-a", children: parts.cycle }),
    section("entropy", 4, bench(parts.entropy), { kind: "predict", id: "rk-e", children: parts.carnot }),
    section("ts-diagram", 5, bench(parts.ts)),
    section("hs-diagram", 6, bench(parts.hs)),
    section("designer", 7, bench(parts.designer)),
    section("moisture", 8, bench(parts.moisture)),
    section("sources", 9, bench(parts.sources)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export function RankineCycleTool({ runs }: { runs?: RankineRuns } = {}): JSX.Element {
  const [knobs, setKnobs] = useState<Record<KnobSpec["id"], number>>(declaredKnobs);
  const live = useRankineRuns(knobs);
  const given = runs !== undefined;
  const r = given ? runs : live.runs;
  const busy = !given && live.busy;
  const err = given ? null : live.err;
  //  a refused or running cycle leaves the last solved one on the page, greyed (never an empty page)
  const lastGood = useRef<RunResult | null>(null);
  if (r.cycle) lastGood.current = r.cycle;
  const cycle = r.cycle ?? lastGood.current;
  const stale = !given && (r.cycle === null || busy);
  const ck = `${efficiency(cycle) ?? "-"}`;
  const preds = rankinePredictions(r);
  const [pb, pc, pd] = [preds[1]!, preds[2]!, preds[3]!];
  const isobarBar = r.isobarBar ?? KNOBS[0]!.declared;
  const panel = (
    <Stack gap="xs">
      <KnobPanel knobs={knobs} last={cycle} busy={busy} err={err} log={given ? null : live.log}
        onCommit={(id, v) => setKnobs((k) => ({ ...k, [id]: v }))} onReset={() => setKnobs(declaredKnobs())} />
      <Text size="xs" c="dimmed" data-knob-scope="">
        The tables and figures of the chapter follow the knobs; the predictions and the problems always use the case's own values.
      </Text>
      <Box style={{ opacity: stale ? 0.5 : 1 }}><TsDiagram run={cycle} domeRun={r.dome} isobarBar={isobarBar} /></Box>
    </Stack>
  );

  const doc: LessonDoc = {
    form: "handbook",
    title: "Electricity from heat: the steam cycle",
    question: RANKINE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Of every 100 kJ of heat given to the water in the boiler, {g3(efficiency(cycle) === null ? null : 100 * efficiency(cycle)!)} kJ
          become net shaft work and the rest goes to the cooling water.
        </Text>
        <OriginMark of={["engine", "page"]} run={liveRun(RANKINE_WITNESS, busy, `open:${ck}`)}
          arithmetic="η = (−W_turbine − W_pump) / Q_boiler"
          note="the duties and works are kpis of the run; the quotient is the page's arithmetic, the one function every other efficiency of the page calls" />
      </Group>
    ),
    steps: RANKINE_STEPS,
    quiz: [],
    predictions: preds,
    limits: RANKINE_LIMITS,
    blocks: rankineBlocks({
      plant: <PlantSchematic run={cycle} />,
      devices: <><Busy busy={busy} err={err} what="solving the cycle" /><DeviceTable run={cycle} busy={busy} /></>,
      cycle: <Stack gap="xs">
        <CycleBalanceTable run={cycle} busy={busy} />
        <EnergyBar run={cycle} efficiencyLabel={pct(efficiency(cycle))} />
      </Stack>,
      entropy: <Stack gap="xs"><StateTable run={cycle} busy={busy} /><EntropyAccountFigure run={cycle} /></Stack>,
      carnot: <CarnotTable run={cycle} busy={busy} />,
      ts: <TsDiagram run={cycle} domeRun={r.dome} isobarBar={isobarBar} />,
      hs: <Stack gap="xs"><IsentropicTable run={cycle} busy={busy} /><HsDiagram run={cycle} domeRun={r.dome} isobarBar={isobarBar} /></Stack>,
      designer: (
        <LessonPredict prediction={pb}><LessonPredict prediction={pc}><LessonPredict prediction={pd}>{panel}</LessonPredict></LessonPredict></LessonPredict>
      ),
      moisture: <MoistureTable run={cycle} busy={busy} />,
      sources: <SourcesTable runs={r} busy={busy} onApply={(v) => setKnobs(v)} />,
      problems: <Problems runs={r} busy={busy} err={err} />,
    }),
  };
  return <LessonDocument tool="rankine-cycle" doc={doc} />;
}

// referenced so a test can assert the page's devices are those of the facts module
export const RANKINE_DEVICES = { PUMP, BOILER, TURBINE, CONDENSER };
export { carnot };
