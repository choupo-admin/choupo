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
  `heat-pump-cycle`; BACKLOG C776, slices A1-A3), in the handbook form
  (lessonDocument.tsx).  LIVE: five knobs chain two engine runs (the properties
  case gives the two saturation pressures of the two temperatures, the cycle case
  takes them), the predictions and the problems re-run the cycle at the values
  their statements give.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Rows marked "engine" are rows of the
  live run of steady/power/heatPump01_ammonia_cycle or of the properties case
  props/thermo/refEoS03_ammonia_dome; rows marked "page" are the page's arithmetic on
  engine numbers (a division by a mass flow, a sum, a ratio of two powers), every one
  computed by heatPumpCycleFacts.ts and copArithmetic.ts.
\*---------------------------------------------------------------------------*/

import { useRef, useState } from "react";
import { Alert, Box, Button, Group, Loader, Slider, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import type { Prediction } from "./lessonPredict.js";
import {
  HEATPUMP_FLUID_PROBLEMS, HEATPUMP_LAW_PROBLEMS, HEATPUMP_LIMITS, HEATPUMP_OPENING, HEATPUMP_PREDICT, HEATPUMP_PROBLEMS, HEATPUMP_QUIZ, HEATPUMP_STEPS,
} from "./heatPumpCycleLesson.js";
import { GwpCard, LawStamp, MarketFinder, MovingCard, QuotaCard, SafetyCard } from "./RefrigerantLawCards.js";
import {
  COMPRESSOR, COND_ROW, DOME_WITNESS, EVAP_ROW, HEATPUMP_WITNESS, KNOBS, NAMED, NAMED_IDS, NH3_RECORD_FRACTION, STATES, VALVE,
  bar, g3, g4, g5, boundaryResidual, carnot, carnotFraction, cops, cycleOverrides, declaredKnobs, energy, exergyFraction, exergyLedger, exergyResidual,
  kpi, ledgerSurroundings, leverRule, loopSum, namedKnobs, propsOverrides, runRow,
  saturationPressures, saturationRow, saturationTemperatures, specificEnergies, state, type KnobSpec, type KnobValues,
} from "./heatPumpCycleFacts.js";
import { CarbonDioxideCard, DischargeCard, FluidsCard, SizeCard, TradeoffCard, ValveCard } from "./RefrigerantCycleCards.js";
import { carnotCooling, copValue } from "./copArithmetic.js";
import { UTILITY_LEVELS } from "./utilitiesHeatMath.js";
import { coilKW, liftK, workKW } from "./notVillainFacts.js";
import { HeatPumpGlass } from "./HeatPumpGlass.js";
import { ExergyBar, HeatPumpSchematic, PhDiagram, TsDiagram } from "./heatPumpFigures.js";

export const HEATPUMP_THEORY_LABEL = "sec:heat-pump-cycle";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly never[] = [];

const live = (c: string, busy: boolean, key: string): EngineRun => ({ mode: "live", case: c, busy, runKey: key });

/** Who computed a row, in the reader's words. */
const BY_WORDS: Readonly<Record<string, string>> = { engine: "Choupo", page: "this page", record: "data record" };
function Row({ what, value, unit, by }: { what: string; value: string; unit: string; by: string }): JSX.Element {
  return (
    <Table.Tr data-number-of={by}>
      <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{value}</Table.Td>
      <Table.Td>{unit === "-" ? "" : unit}</Table.Td><Table.Td>{BY_WORDS[by] ?? by}</Table.Td>
    </Table.Tr>
  );
}
const HEAD = (
  <Table.Thead><Table.Tr>
    <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>computed by</Table.Th>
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
const pageMark = (arithmetic: string): JSX.Element => <OriginMark of="page" arithmetic={arithmetic} note="worked out on this page from the computed values" />;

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
      <Row what="does the run stay below the bound" value={c.cooling !== null && b.cooling !== null ? (c.cooling < b.cooling ? "yes" : "no") : "—"} unit="" by="page" />
    </Frame>
  );
}

// ---- the runs: the properties case, then the cycle with its two pressures --------------------

export interface ChainRuns { cycle: RunResult | null; props: RunResult | null }
export interface HeatPumpRuns { panel: ChainRuns; named: Readonly<Record<string, ChainRuns>> }

interface ChainState extends ChainRuns { busy: boolean; err: string | null; log: string | null }

/** Two runs chained: the properties case at the two temperatures gives the pressures, the cycle case takes them.  The cycle starts
 *  only when the properties run has returned (a half-moved knob never pairs a new pressure with an old one). */
function useChain(v: KnobValues): ChainState {
  const tKey = `${v.evapT}|${v.condT}`;
  const props = useMethodRun(DOME_WITNESS, propsOverrides(v), tKey, "choupoProps");
  const p = props.busy ? null : saturationPressures(props.result);
  const cycle = useMethodRun(p ? HEATPUMP_WITNESS : null, p ? cycleOverrides(v, p) : NO_OVERRIDES, `${JSON.stringify(v)}|${p?.low}|${p?.high}`, "choupoSolve");
  return {
    cycle: cycle.result, props: props.result, busy: props.busy || cycle.busy,
    err: props.err ?? cycle.err, log: cycle.err ? cycle.log : props.err ? props.log : null,
  };
}

function useHeatPumpRuns(knobs: KnobValues): { runs: HeatPumpRuns; busy: boolean; err: string | null; log: string | null } {
  const panel = useChain(knobs);
  const named: Record<string, ChainState> = {};
  for (const id of NAMED_IDS) {
    // eslint-disable-next-line react-hooks/rules-of-hooks -- a fixed number of calls per render
    named[id] = useChain(namedKnobs(id));
  }
  return {
    runs: { panel, named },
    busy: panel.busy || Object.values(named).some((n) => n.busy),
    err: panel.err ?? Object.values(named).find((n) => n.err)?.err ?? null, log: panel.log,
  };
}

const pct = (v: number | null | undefined): string => (typeof v === "number" && Number.isFinite(v) ? `${(100 * v).toFixed(1)} %` : "—");

// ---- the knob panel -----------------------------------------------------------------------------

function KnobPanel({ knobs, onCommit, onReset, busy, err, log, heading = true }: {
  knobs: KnobValues; onCommit: (id: KnobSpec["id"], v: number) => void; onReset: () => void;
  busy: boolean; err: string | null; log: string | null;
  /** false for the second copy under the glass scene: one heading per page (chapterOrder R2). */
  heading?: boolean;
}): JSX.Element {
  const [draft, setDraft] = useState<Partial<KnobValues>>({});
  return (
    <Box p="xs" style={CARD} data-card="knob-panel">
      {heading ? <Title order={5}>The five knobs of the cycle</Title> : <Text fw={600} size="sm">The five knobs of the cycle</Text>}
      <OriginMark of="engine" run={live(HEATPUMP_WITNESS, busy, `knobs:${JSON.stringify(knobs)}`)}
        note="every release of an orange part of the plant, or of a slider, writes the two temperatures into the properties case, takes its two saturation pressures into the cycle case and solves the cycle again" />
      <OriginMark of="assumption" assumed={<>the range of each knob: the largest box whose thirty-two corners all solve inside the validity of the ammonia equation</>}
        note="found by running the thirty-two corners" />
      <Stack gap="xs" mt="xs">
        {KNOBS.map((k) => {
          const v = draft[k.id] ?? knobs[k.id];
          const show = (x: number): string => `${Number(x.toFixed(2))}`;
          return (
            <Box key={k.id} data-knob={k.id}>
              <Group justify="space-between" gap={6}>
                <Text size="xs">{k.label}</Text>
                <Text size="xs" ff="monospace" data-knob-value={k.id}>{show(v)} {k.unit}</Text>
              </Group>
              <Slider min={k.min} max={k.max} step={k.step} value={v} label={null} aria-label={k.label} size="sm"
                onChange={(x) => setDraft((d) => ({ ...d, [k.id]: x }))}
                onChangeEnd={(x) => { setDraft((d) => { const n = { ...d }; delete n[k.id]; return n; }); onCommit(k.id, x); }} />
              <Text size="xs" c="dimmed">from {show(k.min)} to {show(k.max)} {k.unit}; the case declares {show(k.declared)}</Text>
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

// ---- the tables of the later steps ------------------------------------------------------------

function EnergiesCard({ r, busy }: { r: Runs; busy: boolean }): JSX.Element {
  const q = specificEnergies(r.cycle);
  return (
    <Frame id="specific-energies" title="Example 6. The three lengths of the log P-h diagram"
      marks={<><OriginMark of="engine" run={live(HEATPUMP_WITNESS, busy, "cycle")} note="the duties and the mass flow of the run" />{pageMark("a duty divided by the circulating mass flow")}</>}>
      <Row what="heat picked up per kilogram, qe" value={g5(q.qe)} unit="kJ/kg" by="page" />
      <Row what="compressor work per kilogram, w" value={g5(q.w)} unit="kJ/kg" by="page" />
      <Row what="heat delivered per kilogram, qc" value={g5(q.qc)} unit="kJ/kg" by="page" />
      <Row what="qe + w − qc" value={g3(q.check)} unit="kJ/kg" by="page" />
    </Frame>
  );
}

function ExergyCard({ r, busy }: { r: Runs; busy: boolean }): JSX.Element {
  const l = exergyLedger(r.cycle), T0 = ledgerSurroundings(r.cycle);
  return (
    <Frame id="exergy" title="Example 7. Where the work goes"
      marks={<><OriginMark of="engine" run={live(HEATPUMP_WITNESS, busy, "cycle")} note="the rows of the engine's exergy ledger, per unit" />
        {pageMark("the exergy of the cold and of the rejected heat are the ledger's heat rows with the sign changed; fractions are ratios to the work")}</>}>
      <Row what="exergy destroyed in the expansion valve" value={g4(l.valve)} unit="kW" by="engine" />
      <Row what="exergy destroyed in the evaporator" value={g3(l.evaporator)} unit="kW" by="engine" />
      <Row what="exergy destroyed in the compressor" value={g4(l.compressor)} unit="kW" by="engine" />
      <Row what="exergy destroyed in the condenser" value={g4(l.condenser)} unit="kW" by="engine" />
      <Row what="sum destroyed" value={g4(l.destroyed)} unit="kW" by="page" />
      <Row what="exergy of the cold delivered" value={g4(l.cold)} unit="kW" by="page" />
      <Row what="exergy of the heat rejected" value={g4(l.rejected)} unit="kW" by="page" />
      <Row what="work less the three above" value={g3(exergyResidual(l))} unit="kW" by="page" />
      <Row what="exergy of the cold over the work (a refrigerator's product)" value={pct(exergyFraction(l, "refrigerator"))} unit="-" by="page" />
      <Row what="exergy of the rejected heat over the work (a heat pump's product)" value={pct(exergyFraction(l, "heatPump"))} unit="-" by="page" />
      <Row what="surroundings temperature of the ledger" value={g5(T0)} unit="K" by="page" />
    </Frame>
  );
}

function UtilityCard({ u, props, busy }: { u: ChainRuns; props: RunResult | null; busy: boolean }): JSX.Element {
  const rec = UTILITY_LEVELS.find((x) => x.name === "refrigerationNH3")!, water = UTILITY_LEVELS.find((x) => x.name === "coolingWater")!;
  const carn = carnotCooling(rec.tIn, water.tOut), row = runRow(u.cycle, u.props ?? props);
  return (
    <Frame id="cold-utility" title="Example 8. The record's declared fraction against the run's"
      marks={<><OriginMark of="engine" run={live(HEATPUMP_WITNESS, busy, "utility")} note="the cycle at the lowest evaporating temperature of the knobs and the condensing temperature of the base case" />
        <OriginMark of="assumption" assumed={<>the second-law fraction {NH3_RECORD_FRACTION} is the record's own declared assumption</>} note="the record declares the number as its own assumption, with no source behind it" />
        {pageMark("a Carnot ratio and a ratio of two coefficients")}</>}>
      <Row what="record: evaporating temperature" value={g5(rec.tIn)} unit="K" by="record" />
      <Row what="record: heat sink temperature (cooling-water return)" value={g5(water.tOut)} unit="K" by="record" />
      <Row what="record: Carnot coefficient between them" value={g4(carn)} unit="-" by="page" />
      <Row what="record: declared fraction of Carnot" value={g3(NH3_RECORD_FRACTION)} unit="-" by="record" />
      <Row what="run: evaporating / condensing temperature" value={`${g5(row.Te)} / ${g5(row.Tc)}`} unit="K" by="engine" />
      <Row what="run: coefficient of performance of cooling" value={g4(row.copC)} unit="-" by="page" />
      <Row what="run: Carnot coefficient between its two temperatures" value={g4(row.carnotC)} unit="-" by="page" />
      <Row what="run: fraction of Carnot" value={g3(row.fraction)} unit="-" by="page" />
      <Row what="run: compressor outlet temperature" value={g5(row.Tout)} unit="K" by="engine" />
    </Frame>
  );
}

function FluidCard({ runs, busy }: { runs: HeatPumpRuns; busy: boolean }): JSX.Element {
  const ids = ["base", "utility", "hotter", "domestic", "freezer"];
  return (
    <Box p="xs" style={CARD} data-card="working-fluid">
      <Title order={5}>Example 9. Ammonia at five operating points</Title>
      <OriginMark of="engine" run={live(HEATPUMP_WITNESS, busy, "fluid")} note="the saturation row of the properties run and the compressor outlet of the cycle run at each point" />
      {pageMark("the volumetric capacity is the vapour density times the heat picked up per kilogram")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="working-fluid">
          <Table.Thead><Table.Tr>
            <Table.Th>point</Table.Th><Table.Th>T<sub>e</sub> / K</Table.Th><Table.Th>P<sub>e</sub> / bar</Table.Th><Table.Th>vapour density / (kg/m3)</Table.Th>
            <Table.Th>capacity / (kJ/m3)</Table.Th><Table.Th>outlet T / K</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {ids.map((id) => {
              const c = runs.named[id], row = runRow(c?.cycle, c?.props);
              return (
                <Table.Tr key={id} data-fluid-row={id}>
                  <Table.Td>{id}</Table.Td><Table.Td>{g5(row.Te)}</Table.Td><Table.Td>{g4(bar(row.Pe))}</Table.Td>
                  <Table.Td>{g4(row.rhoV)}</Table.Td><Table.Td>{g4(row.capacity)}</Table.Td><Table.Td>{g4(row.Tout)}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function LiftCard({ runs, busy }: { runs: HeatPumpRuns; busy: boolean }): JSX.Element {
  const ids = ["perfect", "base", "hotter", "domestic", "utility", "freezer"];
  return (
    <Box p="xs" style={CARD} data-card="lift-table">
      <Title order={5}>Example 10. The coefficient against the temperature lift</Title>
      <OriginMark of="engine" run={live(HEATPUMP_WITNESS, busy, "lift")} note="each row is a run of the cycle case; the temperatures are the units' printed saturation temperatures" />
      {pageMark("the lift, the two coefficients and the fraction of the Carnot value, each by the one function of the page")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="lift">
          <Table.Thead><Table.Tr>
            <Table.Th>run</Table.Th><Table.Th>T<sub>e</sub> / K</Table.Th><Table.Th>T<sub>c</sub> / K</Table.Th><Table.Th>lift / K</Table.Th><Table.Th>COP cooling</Table.Th>
            <Table.Th>Carnot cooling</Table.Th><Table.Th>fraction</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {ids.map((id) => {
              const c = runs.named[id], row = runRow(c?.cycle, c?.props);
              return (
                <Table.Tr key={id} data-lift-row={id}>
                  <Table.Td>{id}</Table.Td><Table.Td>{g5(row.Te)}</Table.Td><Table.Td>{g5(row.Tc)}</Table.Td><Table.Td>{g4(row.lift)}</Table.Td>
                  <Table.Td>{g4(row.copC)}</Table.Td><Table.Td>{g4(row.carnotC)}</Table.Td><Table.Td>{g3(row.fraction)}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function SplitterCard(): JSX.Element {
  const c44 = "steady/distillation/column44_klemola_mvr";
  const g = (what: string, value: number, unit: string, by: "engine" | "page"): JSX.Element =>
    <Row what={what} value={by === "page" ? g4(value) : g5(value)} unit={unit} by={by} />;
  return (
    <Frame id="splitter" title="Example 17. The butane splitter's loop"
      marks={<><OriginMark of="engine" run={{ mode: "recorded", case: c44, commit: "the goldens of column44" }} note="stored results of the case: the coil duty, the compressor work and its temperature lift" />
        {pageMark("the coefficient of performance, by the same function as the cycle above")}</>}>
      {g("reboiler coil duty", coilKW(), "kW", "engine")}
      {g("compressor shaft work", workKW(), "kW", "engine")}
      {g("temperature lift of the compressor", liftK(), "K", "engine")}
      {g("coefficient of performance, coil duty over work", copValue(coilKW(), workKW()), "-", "page")}
    </Frame>
  );
}

// ---- the predictions and the problems --------------------------------------------------------------

const copC = (c: ChainRuns | undefined): number | null => cops(energy(c?.cycle)).cooling;
const index = (v: boolean | null): number | null => (v === null ? null : v ? 0 : 1);

export function heatPumpPredictions(runs: HeatPumpRuns): Prediction[] {
  const base = runs.named["base"], hot = runs.named["hotter"], perf = runs.named["perfect"];
  const rise = NAMED["hotter"]!.condT! - declaredKnobs().condT;
  const a = copC(base), b = copC(hot), p = copC(perf), pb = carnot(perf?.cycle).cooling;
  return [
    {
      id: "hp-a", q: `The condensing temperature is raised by ${rise} K and nothing else changes.  What happens to the coefficient of performance of cooling?`,
      options: ["it rises", "it falls", "it stays the same"],
      observed: a === null || b === null ? null : b > a ? 0 : b < a ? 1 : 2,
      why: `The coefficient of cooling goes from ${g4(a)} to ${g4(b)}: the lift grows and the compressor works over a larger pressure ratio.`,
    },
    {
      id: "hp-b", q: "With a perfect compressor (isentropic efficiency one), does the coefficient of performance of cooling reach the Carnot value between the same two temperatures?",
      options: ["yes, it reaches it", "no, it stays below it"],
      observed: index(p === null || pb === null ? null : p >= pb),
      why: `With the compressor perfect the coefficient is ${g4(p)} against the Carnot value ${g4(pb)}: the valve's throttling and the cooling of the hot vapour remain.`,
    },
  ];
}

export function problemSolutions(runs: HeatPumpRuns): Record<number, { lines: string[]; error: string }> {
  const n = (id: string): ChainRuns | undefined => runs.named[id];
  const dom = n("domestic"), fr = n("freezer"), sub = n("subcooled"), base = n("base");
  const eDom = energy(dom?.cycle), cDom = cops(eDom), fDom = carnotFraction(dom?.cycle);
  const eFr = energy(fr?.cycle), eSub = energy(sub?.cycle), eB = energy(base?.cycle), cB = cops(eB);
  const wDom = cDom.heating === null ? null : 10 / cDom.heating;
  const wMW = cB.cooling === null ? null : 1000 / cB.cooling;
  return {
    1: {
      lines: [
        `Coefficient of performance of heating: ${g4(cDom.heating)} (the heat delivered ${g4(eDom.Qc === null ? null : -eDom.Qc)} kW over the work ${g4(eDom.W)} kW, for the 1 kg/s the case circulates).`,
        `Carnot value of cooling between the two temperatures the run printed: ${g4(carnot(dom?.cycle).cooling)}; the run reaches ${pct(fDom)} of it.`,
        `Shaft power of the compressor for 10 kW of heat: 10 kW divided by ${g4(cDom.heating)} = ${g4(wDom)} kW.`,
      ],
      error: "Using the coefficient of cooling for a heating duty: the heat delivered is the work plus the heat picked up, so the coefficient of heating is the larger by one.",
    },
    2: {
      lines: [
        `Coefficient of performance of cooling: ${g4(cops(eFr).cooling)} (the heat picked up ${g4(eFr.Qe)} kW over the work ${g4(eFr.W)} kW).`,
        `The compressor outlet reaches ${g5(kpi(fr?.cycle, COMPRESSOR.unit, "T_out"))} K: a single stage over this pressure ratio delivers the vapour much hotter than the condensing temperature.`,
        "A colder service raises the pressure ratio further; the hot vapour then threatens the oil and the materials of the compressor, and the designer compresses in two stages with the vapour cooled between them.",
      ],
      error: "Reading the low coefficient as a bad compressor: most of the loss is the large lift, which the Carnot value already charges.",
    },
    3: {
      lines: [
        `Heat picked up: ${g4(eB.Qe)} kW in the base case, ${g4(eSub.Qe)} kW with 5 K of subcooling; the work: ${g4(eB.W)} kW and ${g4(eSub.W)} kW.`,
        `Coefficient of performance of cooling: ${g4(cB.cooling)} to ${g4(cops(eSub).cooling)}.`,
        "The liquid leaves the condenser colder, so less of it flashes in the valve and more of the circulating fluid is liquid ready to evaporate; the compressor sees the same vapour and the same work.",
      ],
      error: "Counting subcooling as a free gain without a heat sink: the extra cooling of the liquid needs a sink colder than the condensing temperature.",
    },
    4: {
      lines: [
        `Coefficient of performance of cooling of the base case: ${g4(cB.cooling)}.`,
        `Shaft power of the compressor: 1000 kW divided by ${g4(cB.cooling)} = ${g4(wMW)} kW.`,
        `Heat rejected to the cooling water: 1000 kW + ${g4(wMW)} kW = ${g4(wMW === null ? null : 1000 + wMW)} kW.`,
      ],
      error: "Rejecting only the cold that was removed: the cooling water also receives the work of the compressor, because the heat delivered is the sum of the two.",
    },
  };
}

function Problems({ runs, busy, err }: { runs: HeatPumpRuns; busy: boolean; err: string | null }): JSX.Element {
  const sol = problemSolutions(runs);
  return (
    <Stack gap="sm" data-problems="">
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the cycle for the problems</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={live(HEATPUMP_WITNESS, busy, `problems:${NAMED_IDS.map((i) => (runs.named[i]?.cycle ? 1 : 0)).join("")}`)}
        note="every coefficient, power and temperature of the worked solutions is a row of a run of the cycle case with the knob values the statement gives" />
      {pageMark("coefficient = heat / work; shaft power = heat / coefficient")}
      {HEATPUMP_PROBLEMS.map((p) => (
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

// ---- the chapter ---------------------------------------------------------------------------

export type HeatPumpParts = Record<"mechanism" | "devices" | "energy" | "cop" | "carnot" | "ts" | "ph" | "exergy" | "utility" | "fluid" | "splitter" | "lawIntro" | "lawGwp" | "lawMarket" | "lawSafety" | "lawMoving" | "fluidCycles" | "fluidSize" | "fluidValve" | "fluidDischarge" | "fluidCo2" | "fluidTradeoff" | "problems", React.ReactNode>;

/** The law problems of the chapter (worked solutions read from the dated reading, see heatPumpCycleLesson). */
function LawProblems(): JSX.Element {
  return (
    <Stack gap="sm" data-law-problems="">
      <OriginMark of={["reference", "page"]} note="the rows of Annex IV are quoted; the date is the page's arithmetic on a row's date" />
      {[...HEATPUMP_LAW_PROBLEMS, ...HEATPUMP_FLUID_PROBLEMS].map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {p.solution().map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Frequent error. {p.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

export function heatPumpBlocks(parts: HeatPumpParts, predict?: { a: Prediction; b: Prediction }): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: HEATPUMP_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const carnotPiece: Piece = predict
    ? { kind: "predict", id: predict.b.id, children: parts.carnot }
    : bench(parts.carnot);
  const copPiece: Piece = predict
    ? { kind: "predict", id: predict.a.id, children: parts.cop }
    : bench(parts.cop);
  return [
    section("mechanism", 1, bench(parts.mechanism)), section("devices", 2, bench(parts.devices)), section("energy", 3, bench(parts.energy)),
    section("cop", 4, copPiece), section("carnot", 5, carnotPiece),
    section("ts-diagram", 6, bench(parts.ts)), section("ph-diagram", 7, bench(parts.ph)), section("exergy", 8, bench(parts.exergy)),
    section("utility", 9, bench(parts.utility)), section("fluid", 10, bench(parts.fluid)),
    section("law-intro", 11, bench(parts.lawIntro)),
    section("fluid-cycles", 12, bench(parts.fluidCycles)), section("fluid-size", 13, bench(parts.fluidSize)), section("fluid-valve", 14, bench(parts.fluidValve)),
    section("fluid-discharge", 15, bench(parts.fluidDischarge)), section("fluid-co2", 16, bench(parts.fluidCo2)),
    section("law-gwp", 17, bench(parts.lawGwp)), section("law-market", 18, bench(parts.lawMarket)), section("law-safety", 19, bench(parts.lawSafety)),
    section("fluid-tradeoff", 20, bench(parts.fluidTradeoff)), section("law-moving", 21, bench(parts.lawMoving)),
    section("splitter", 22, bench(parts.splitter)),
    { id: "problems", title: "Open problems", pieces: [bench(parts.problems)] },
  ];
}

export function HeatPumpCycleTool({ runs }: { runs?: HeatPumpRuns } = {}): JSX.Element {
  const [knobs, setKnobs] = useState<KnobValues>(declaredKnobs);
  const commit = (id: KnobSpec["id"], v: number): void => setKnobs((k) => ({ ...k, [id]: v }));
  const liveRuns = useHeatPumpRuns(knobs);
  const given = runs !== undefined;
  const r = given ? runs : liveRuns.runs;
  const busy = !given && liveRuns.busy;
  const err = given ? null : liveRuns.err;
  //  a refused or running cycle leaves the last solved one on the page, greyed (never an empty page)
  const lastGood = useRef<ChainRuns | null>(null);
  if (r.panel.cycle && r.panel.props) lastGood.current = { cycle: r.panel.cycle, props: r.panel.props };
  const shown: ChainRuns = r.panel.cycle && r.panel.props ? r.panel : lastGood.current ?? r.panel;
  const stale = !given && (r.panel.cycle === null || busy);
  const run: Runs = { cycle: shown.cycle, dome: shown.props, busy };
  const c = cops(energy(run.cycle)), b = carnot(run.cycle);
  const preds = heatPumpPredictions(r);

  const knobPanel = (heading: boolean): JSX.Element => (
    <KnobPanel knobs={knobs} busy={busy} err={err} log={given ? null : liveRuns.log} heading={heading}
      onCommit={commit} onReset={() => setKnobs(declaredKnobs())} />
  );
  const panel = knobPanel(true);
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
    quiz: HEATPUMP_QUIZ,
    predictions: preds,
    limits: HEATPUMP_LIMITS,
    blocks: heatPumpBlocks({
      mechanism: <Stack gap="xs">{panel}
        <Text size="xs" c="dimmed" data-knob-scope="">The tables and figures of the chapter follow the knobs; the predictions, the utility, the fluid and the problems use fixed runs.</Text>
        <Box style={{ opacity: stale ? 0.5 : 1 }}><MechanismCard r={run} busy={busy} /></Box></Stack>,
      devices: <Stack gap="xs"><HeatPumpGlass cycle={run.cycle} dome={run.dome} knobs={knobPanel(false)} values={knobs} onCommit={commit} err={err} busy={busy} schematic={<HeatPumpSchematic run={run.cycle} />} /><HeatPumpSchematic run={run.cycle} /><DevicesCard r={run} busy={busy} /></Stack>,
      energy: <EnergyCard r={run} busy={busy} />,
      cop: <CopCard r={run} busy={busy} />,
      carnot: <Stack gap="xs"><CarnotCard r={run} busy={busy} /><LiftCard runs={r} busy={busy} /></Stack>,
      ts: <Box style={{ opacity: stale ? 0.5 : 1 }}><TsDiagram run={run.cycle} dome={run.dome} /></Box>,
      ph: <Stack gap="xs"><EnergiesCard r={run} busy={busy} /><PhDiagram run={run.cycle} dome={run.dome} /></Stack>,
      exergy: <Stack gap="xs"><ExergyCard r={run} busy={busy} /><ExergyBar run={run.cycle} /></Stack>,
      utility: <UtilityCard u={r.named["utility"] ?? { cycle: null, props: null }} props={run.dome} busy={busy} />,
      fluid: <FluidCard runs={r} busy={busy} />,
      splitter: <SplitterCard />,
      fluidCycles: <FluidsCard />, fluidSize: <SizeCard />, fluidValve: <ValveCard />, fluidDischarge: <DischargeCard />,
      fluidCo2: <CarbonDioxideCard />, fluidTradeoff: <TradeoffCard />,
      lawIntro: <LawStamp />,
      lawGwp: <Stack gap="xs"><GwpCard /><QuotaCard /></Stack>,
      lawMarket: <MarketFinder />,
      lawSafety: <SafetyCard />,
      lawMoving: <MovingCard />,
      problems: <Stack gap="sm"><Problems runs={r} busy={busy} err={err} /><LawProblems /></Stack>,
    }, { a: preds[0]!, b: preds[1]! }),
  };
  return <LessonDocument tool="heat-pump-cycle" doc={doc} />;
}

export { HEATPUMP_PREDICT };
export default HeatPumpCycleTool;
