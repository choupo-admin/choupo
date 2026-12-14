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

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  RANKINE_LIMITS, RANKINE_OPENING, RANKINE_PROBLEM, RANKINE_PROBLEMS, RANKINE_STEPS,
} from "./rankineCycleLesson.js";
import {
  ASSUMED_SINK_T, ASSUMED_SOURCE_T, BOILER, CONDENSER, DOME_WITNESS, PUMP, RANKINE_WITNESS, TURBINE,
  backWorkRatio, carnot, carnotAssumed, carnotExtreme, carnotMean, condenserTemperature, cycleBalance,
  cycleDevices, efficiency, isentropicExhaust, knobOverrides, meanHeatTemperature, netWork, perKg, quality,
  rejectedFraction, states, type KnobSpec,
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
}

type KnobValues = Partial<Record<KnobSpec["id"], number>>;
const PQ = RANKINE_PROBLEM;
export const PROBLEM_KNOBS: Readonly<Record<keyof Omit<RankineRuns, "cycle" | "dome">, KnobValues>> = {
  lowCondenser: { condenserPressure: PQ.summer.before },
  highCondenser: { condenserPressure: PQ.summer.after },
  betterTurbine: { turbineEta: PQ.upgrade.turbine },
  betterPump: { pumpEta: PQ.upgrade.pump },
  reversible: { turbineEta: 1, pumpEta: 1 },
};

function useRankineRuns(): { runs: RankineRuns; busy: boolean; err: string | null } {
  const run = (k: KnobValues): ReturnType<typeof useMethodRun> => {
    const ov = knobOverrides(k);
    // eslint-disable-next-line react-hooks/rules-of-hooks -- a fixed number of calls per render
    return useMethodRun(RANKINE_WITNESS, ov, JSON.stringify(k), "choupoSolve");
  };
  const cycle = run({});
  const dome = useMethodRun(DOME_WITNESS, [], "", "choupoProps");
  const lo = run(PROBLEM_KNOBS.lowCondenser), hi = run(PROBLEM_KNOBS.highCondenser);
  const bt = run(PROBLEM_KNOBS.betterTurbine), bp = run(PROBLEM_KNOBS.betterPump), rev = run(PROBLEM_KNOBS.reversible);
  const all = [cycle, dome, lo, hi, bt, bp, rev];
  return {
    runs: {
      cycle: cycle.result, dome: dome.result, lowCondenser: lo.result, highCondenser: hi.result,
      betterTurbine: bt.result, betterPump: bp.result, reversible: rev.result,
    },
    busy: all.some((r) => r.busy), err: cycle.err ?? dome.err ?? all.find((r) => r.err)?.err ?? null,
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

// ---- the problems ----------------------------------------------------------------

const wPerKg = (r: RunResult | null): number | null => perKg(cycleBalance(r).Wturbine === null ? null : -cycleBalance(r).Wturbine!, r);

/** The worked solutions, as lines of text from the runs of each problem.  Exported so a test holds the numbers. */
export function problemSolutions(runs: RankineRuns): Record<number, { lines: string[]; error: string }> {
  const base = runs.cycle;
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
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: RANKINE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("plant", 1, bench(parts.plant)),
    section("devices", 2, bench(parts.devices)),
    section("cycle", 3, bench(parts.cycle)),
    section("entropy", 4, bench(parts.entropy), bench(parts.carnot)),
    section("ts-diagram", 5, bench(parts.ts)),
    section("hs-diagram", 6, bench(parts.hs)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export function RankineCycleTool({ runs }: { runs?: RankineRuns } = {}): JSX.Element {
  const live = useRankineRuns();
  const given = runs !== undefined;
  const r = given ? runs : live.runs;
  const busy = !given && live.busy;
  const err = given ? null : live.err;
  const cycle = r.cycle;
  const ck = `${efficiency(cycle) ?? "-"}`;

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
      ts: <TsDiagram run={cycle} domeRun={r.dome} />,
      hs: <Stack gap="xs"><IsentropicTable run={cycle} busy={busy} /><HsDiagram run={cycle} domeRun={r.dome} /></Stack>,
      problems: <Problems runs={r} busy={busy} err={err} />,
    }),
  };
  return <LessonDocument tool="rankine-cycle" doc={doc} />;
}

// referenced so a test can assert the page's devices are those of the facts module
export const RANKINE_DEVICES = { PUMP, BOILER, TURBINE, CONDENSER };
export { carnot };
