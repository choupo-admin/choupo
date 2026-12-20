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
  ThermoExperimentsTool -- the chapter "Experiments in thermodynamics", the
  last chapter of the Thermodynamics family (tool id `thermo-experiments`;
  BACKLOG C679; design docs/design/c679-thermo-virtual-labs.md), in the
  handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: before computing anything, the student states
  what a simple apparatus will do (a number, typed), moves one variable,
  reads what the engine computes for that state, and finds the line of the
  balance that explains the difference.

  SLICE L1: the shared pieces (experiments/ExperimentFrame.tsx) and
  Experiment 1, the adiabatic piston (experiments/PistonBench.tsx,
  pistonModel.ts).  The two problems are open, on new states, each with its
  worked solution apart and folded; the states in them are live engine runs
  of the same witness, props/thermo/piston01_adiabatic_n2.  The chapter has
  no multiple-choice quiz.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { PistonBench, g4, g5 } from "./experiments/PistonBench.js";
import { TankBench, useTankData } from "./experiments/TankBench.js";
import {
  TANK_FULL_RHO, TANK_FULL_T, fillOfEqualLevel, joinOf, satAt, twoPhaseAt, type TankData,
} from "./experiments/tankModel.js";
import {
  PISTON_WITNESS, R_GAS, pistonCycle, pistonRun, stepPressures, type CycleResult, type PistonResult,
} from "./experiments/pistonModel.js";
import { usePistonTask } from "./experiments/usePistonRun.js";
import { ThrottleBench, useThrottleSource } from "./experiments/ThrottleBench.js";
import { BoilBench, useBoilSource } from "./experiments/BoilBench.js";
import {
  GAS_NAME, THROTTLE_BAR, T_UP as THROTTLE_T_UP, THROTTLE_WITNESS, inversionRows, inversionTemperature, valveRow, type OpSource as ThrottleSource,
} from "./experiments/throttleModel.js";
import {
  BOIL_WITNESS, boilStates, boilingRange, heatOfBoiling, relativeVolatility, stateAtVaporComposition, type OpSource as BoilSource,
} from "./experiments/boilModel.js";
import {
  BOIL_PROBLEM, BOIL_PROBLEMS, EXPERIMENTS_LIMITS, EXPERIMENTS_OPENING, EXPERIMENTS_STEPS, PISTON_PROBLEM, PISTON_PROBLEMS, TANK_PROBLEM,
  TANK_PROBLEMS, THROTTLE_PROBLEM, THROTTLE_PROBLEMS, type ExperimentProblem,
} from "./thermoExperimentsLesson.js";

export const EXPERIMENTS_THEORY_LABEL = "sec:thermo-experiments";

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const bar = (Pa: number): string => g4(Pa / 1e5);

// ---- the problems: statement, then the worked solution, apart and folded ----------

export interface ProblemRuns { lots: PistonResult | null; once: PistonResult | null; cycle: CycleResult | null }

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(runs: ProblemRuns): Readonly<Record<number, { lines: string[]; error: string }>> {
  const L = PISTON_PROBLEM.lots, C = PISTON_PROBLEM.cycle;
  const ratio = Math.pow(L.P2 / L.P1, 1 / L.N);
  const Tstep1 = L.T1 * (1 + (R_GAS / L.cp) * (ratio - 1));
  const Tstep2 = Tstep1 * (1 + (R_GAS / L.cp) * (ratio - 1));
  const lots = runs.lots, once = runs.once, cyc = runs.cycle;
  const lines1: string[] = [
    `Equal pressure ratio: each lot multiplies the pressure by (${L.P2} / ${L.P1})^(1/${L.N}) = ${g4(ratio)}, so the pressures are ${stepPressures(L.P1 * 1e5, L.P2 * 1e5, L.N).map((p) => bar(p)).join(" and ")} bar.`,
    `Paper, constant c_p = ${L.cp} J/(mol K): T after a lot = T before × [1 + (R / c_p)(P_k / P_{k-1} − 1)], so ${g5(Tstep1)} K after the first lot and ${g5(Tstep2)} K after the second.`,
    `Paper, work received = c_v (T_final − T_1) with c_v = c_p − R: ${g5((L.cp - R_GAS) * (Tstep2 - L.T1))} J/mol; entropy generated = c_p ln (T_final / T_1) − R ln (P_2 / P_1) = ${g5(L.cp * Math.log(Tstep2 / L.T1) - R_GAS * Math.log(L.P2 / L.P1))} J/(mol K).`,
  ];
  if (lots && once) {
    lines1.push(
      `Engine, two lots: ${lots.path.slice(1).map((s) => g5(s.T)).join(" K and ")} K; work received ${g5(lots.work)} J/mol; entropy generated ${g5(lots.Sgen)} J/(mol K).`,
      `Engine, one lot: ${g5(once.path[1]!.T)} K; work received ${g5(once.work)} J/mol; entropy generated ${g5(once.Sgen)} J/(mol K).  Reversible: ${g5(lots.reversible?.T)} K, work received ${g5(lots.workReversible)} J/mol.`,
      "Two lots end cooler than one, take less work and generate less entropy; both stay above the reversible values.",
    );
  }
  const lines2: string[] = [
    `Stroke up, against ${C.Phigh} bar, from ${C.T1} K and ${C.P1} bar: h_2 = h_1 + (P_2 − P_1) v_1, then the engine's state at (P_2, h_2).`,
    `Stroke down, against ${C.P1} bar, from the state just reached: h_3 = h_2 + (P_3 − P_2) v_2.`,
  ];
  if (cyc) {
    lines2.push(
      `Engine: after the stroke up ${g5(cyc.up.path[1]!.T)} K; after the stroke down ${g5(cyc.Tafter)} K at ${C.P1} bar, hotter than the start because the work received on the way up exceeded the work given back.`,
      `Net work received = ${g5(cyc.up.work)} + (${g5(cyc.down.work)}) = ${g5(cyc.netWork)} J/mol; entropy generated in the two strokes = ${g5(cyc.up.Sgen)} + ${g5(cyc.down.Sgen)} = ${g5(cyc.SgenStrokes)} J/(mol K).`,
      `Cooling at ${C.P1} bar from ${g5(cyc.Tafter)} K to ${C.T1} K: heat removed = h(${g5(cyc.Tafter)} K) − h(${C.T1} K) = ${g5(cyc.heatRemoved)} J/mol.  It exceeds the net work by the work the surroundings do on the gas as it contracts at constant pressure.`,
      `Entropy leaving with that heat to surroundings at ${C.T1} K = Q / T = ${g5(cyc.entropyWithHeat)} J/(mol K).  The gas is back at its start state, so this equals the entropy generated in the strokes plus the entropy generated in the cooling across the temperature difference to the surroundings, ${g5(cyc.SgenStrokes)} + ${g5(cyc.SgenCooling)} J/(mol K).`,
    );
  }
  return {
    1: {
      lines: lines1,
      error: "Using the isentropic relation T P^(−R/c_p) = constant for the lots: it holds for the reversible limit "
        + "only, and gives the same end temperature for every number of lots.  A second slip: taking the volume of "
        + "the end of the lot, not of the start, in the work against the constant pressure.",
    },
    2: {
      lines: lines2,
      error: "Taking the way down as the reverse of the way up: sudden down from the sudden-up state does not return "
        + "to the start state, because each stroke generates entropy.  The gas returns to its pressure with more "
        + "energy than it began with, and the difference is the heat to be removed.",
    },
  };
}

function Problems({ runs, busy, err }: { runs: ProblemRuns; busy: boolean; err: string | null }): JSX.Element {
  const sol = problemSolutions(runs);
  return (
    <Stack gap="sm" data-problems="">
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">computing the states of the problems</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={{ mode: "live", case: PISTON_WITNESS, busy, runKey: `p:${runs.lots ? 1 : 0}${runs.cycle ? 1 : 0}` }}
        note="every state of the worked solutions is the engine's: propertyPoint, flashSpec by pressure and enthalpy for each sudden step, by pressure and entropy for the reversible end" />
      <OriginMark of={["page", "assumption"]}
        assumed={<>a constant molar heat capacity of {PISTON_PROBLEM.lots.cp} J/(mol K) in the paper solution of problem 1; surroundings at {PISTON_PROBLEM.cycle.T1} K in problem 2</>}
        arithmetic="enthalpy target h_k = h_(k−1) + (P_k − P_(k−1)) v_(k−1); w = u2 − u1; s_gen = s2 − s1; Q = h(T_start) − h(T_after) for the isobaric cooling"
        note="the paper solution, the differences and the cooling are the page's arithmetic on engine numbers" />
      {PISTON_PROBLEMS.map((p) => (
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


// ---- the problems of Experiment 2, the sealed tank ----------------------------------

/** The worked solution of each tank problem, as lines; exported so a test reads the numbers. */
export function tankProblemSolutions(data: TankData | null): Readonly<Record<number, { lines: string[]; error: string }>> {
  const V = TANK_PROBLEM.vessel, E = TANK_PROBLEM.equalLevel;
  const rho = V.m_kg / (V.V_L / 1000);
  const lines1: string[] = [`Mean density ρ = m/V = ${V.m_kg} kg / ${V.V_L / 1000} m3 = ${g5(rho)} kg/m3, above the critical density, so the heating ends with the vessel full of liquid.`];
  const lines2: string[] = [];
  if (data) {
    const row = satAt(data.dome, V.T_C + 273.15);
    const j = joinOf(data.dome, rho);
    if (row) {
      const st = twoPhaseAt(row, rho);
      lines1.push(`At ${V.T_C} °C the saturation line gives v_f = ${g5(row.vf)} and v_g = ${g5(row.vg)} m3/kg, so x = ${g5(st.x)}, the liquid volume fraction (the level) is ${g5(st.level)} and the pressure is ${g5(row.psat / 1e6)} MPa.`);
    }
    const cont = (T: number) => data.continuation.find((c) => c.rho === TANK_FULL_RHO && c.T === T);
    if (j) {
      const at = satAt(data.dome, j.T);
      const hot = TANK_FULL_T.map((T) => ({ T, c: cont(T) })).find((x) => x.c !== undefined && x.T > j.T);
      lines1.push(`The liquid fills the vessel at ${g5(j.T)} K (${g5(j.T - 273.15)} °C), where v_f reaches ${g5(1 / rho)} m3/kg; the saturation pressure there is ${g5((at?.psat ?? NaN) / 1e6)} MPa.`);
      if (hot && hot.c) lines1.push(`The engine's IAPWS-95 state at ${hot.T} K, ${g5(hot.T - j.T)} K above that temperature and at the same density, is ${g5(hot.c.p / 1e6)} MPa: heating the full vessel raises the pressure by ${g5((hot.c.p - (at?.psat ?? NaN)) / 1e6)} MPa in ${g5(hot.T - j.T)} K, about ${g5((hot.c.p - (at?.psat ?? NaN)) / 1e6 / (hot.T - j.T))} MPa per kelvin, because liquid water is almost incompressible and has nowhere to expand.`);
    }
    const rho2 = fillOfEqualLevel(data.dome, E.T1_C + 273.15, E.T2_C + 273.15);
    if (rho2 !== null) {
      const eps = (T: number): number | null => { const r = satAt(data.dome, T); return r ? twoPhaseAt(r, rho2).level : null; };
      lines2.push(
        `At each temperature the level is ε = (ρ − ρ_g)/(ρ_f − ρ_g), with ρ_f = 1/v_f and ρ_g = 1/v_g of the saturation line; equating the two levels and solving for ρ gives ρ = ${g5(rho2)} kg/m3.`,
        `Check on the engine rows: ε(${E.T1_C} °C) = ${g5(eps(E.T1_C + 273.15))} and ε(${E.T2_C} °C) = ${g5(eps(E.T2_C + 273.15))}.`,
        `In between, at ${(E.T1_C + E.T2_C) / 2} °C, the level is ${g5(eps((E.T1_C + E.T2_C) / 2 + 273.15))}: the liquid first expands and the level rises, then the vapour space shrinks the other way as the liquid density falls.`,
      );
    }
  }
  return {
    1: { lines: lines1, error: "Taking the pressure of a liquid-full vessel from the saturation line: once the last bubble is gone the pressure is that of a compressed liquid at the fixed density, and it climbs steeply." },
    2: { lines: lines2, error: "Expecting the level to fall because the water boils: the level at constant volume depends on the mean density against the critical density, and the same fill can rise first and fall afterwards." },
  };
}

function TankProblems({ data, busy, err }: { data: TankData | null; busy: boolean; err: string | null }): JSX.Element {
  const sol = tankProblemSolutions(data);
  return (
    <Stack gap="sm" data-problems-tank="">
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">computing the states of the sealed-tank problems</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={{ mode: "live", case: "props/steam/steam05_rigid_tank_isochore", busy, runKey: data ? "done" : "wait" }}
        note="the saturation line and the single-phase states at 700 kg/m3 of the worked solutions are the engine's" />
      <OriginMark of="page" arithmetic="x = (v − v_f)/(v_g − v_f); level = (1 − x) v_f / v; the fill of equal level by solving two linear relations in ρ; pressure rise per kelvin = Δp / ΔT"
        note="the quality, the levels, the join and the fill of equal level are arithmetic of the page on engine numbers" />
      {TANK_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={`tank-${p.n}`}>
          <Title order={5}>Problem {p.n + PISTON_PROBLEMS.length}. {p.title}</Title>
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

// ---- the problems of Experiments 3 and 4, the valve and the boiling charge -----------

type Solution = { lines: string[]; error: string };

/** The worked solution of each valve problem, as lines; exported so a test reads the numbers. */
export function throttleProblemSolutions(src: ThrottleSource | null): Readonly<Record<number, Solution>> {
  const lines1: string[] = [], lines2: string[] = [];
  if (src) {
    for (const g of ["H2", "N2"] as const) {
      const rows = inversionRows(src, g), T = inversionTemperature(rows);
      lines1.push(`${GAS_NAME[g]} from ${THROTTLE_PROBLEM.inversionBar} bar: ${rows.map((r) => `${r.Tin} K gives ${g5(r.Tout)} K (change ${g4(r.dT)} K)`).join("; ")}.`);
      lines1.push(T === null ? `The change does not reverse inside these rows for ${GAS_NAME[g]}.` : `The change reverses sign between two rows, at about ${g5(T)} K by linear interpolation (page): above it the gas warms across the valve.`);
    }
    lines1.push("Hydrogen at room temperature is above its inversion temperature on this package and warms across a valve; the same valve cools nitrogen.");
    const rows = THROTTLE_BAR.CO2.map((b) => valveRow(src, "CO2", b)).filter((r) => r !== null);
    lines2.push(`Mean coefficient (T_out − T_in) / (P_out − P_in) at ${THROTTLE_T_UP} K: ${rows.map((r) => `${r!.bar} bar, ${g4(r!.mu)} K/bar`).join("; ")}.`);
    const first = rows[0], last = rows[rows.length - 1];
    if (first && last) lines2.push(`The cooling per bar is ${Math.abs(first.mu) > Math.abs(last.mu) ? "larger at the lowest" : "larger at the highest"} upstream pressure of the rows: ${g4(first.mu)} K/bar at ${first.bar} bar against ${g4(last.mu)} K/bar at ${last.bar} bar.  An ideal gas gives 0 K/bar.`);
  }
  return {
    1: { lines: lines1, error: "Taking expansion as the cause of cooling: the same pressure drop warms hydrogen at room temperature, because the sign belongs to the gas and to the temperature it starts at." },
    2: { lines: lines2, error: "Reading the coefficient as a constant: it is a finite difference over the whole drop, and the pressure dependence of the gas changes it from one upstream pressure to the next." },
  };
}

/** The worked solution of each boiling problem, as lines; exported so a test reads the numbers. */
export function boilProblemSolutions(src: BoilSource | null): Readonly<Record<number, Solution>> {
  const lines1: string[] = [], lines2: string[] = [];
  if (src) {
    const r1 = boilStates(src, BOIL_PROBLEM.z), b = r1.find((r) => r.state === "bub"), d = r1.find((r) => r.state === "dew");
    if (b && d) {
      lines1.push(`Engine: bubble point ${g5(b.T)} K with the first bubble at y = ${g4(b.y)}; dew point ${g5(d.T)} K with the last drop at x = ${g4(d.x)}.`);
      lines1.push(`Page: boiling range = ${g5(d.T)} − ${g5(b.T)} = ${g4(boilingRange(b, d))} K; heat from the first bubble to the last drop = ${g5(d.H / 1000)} − ${g5(b.H / 1000)} = ${g5(heatOfBoiling(b, d) / 1000)} kJ/mol.`);
      lines1.push(`Page: the relative volatility (y_B / x_B) / (y_T / x_T) is ${g4(relativeVolatility(b))} at the first bubble; at the last drop it is ${g4(d.x === null ? null : (d.z / d.x) / ((1 - d.z) / (1 - d.x)))}, so a nearly constant volatility is what makes Raoult's law a good description of this pair.`);
    }
    const r2 = boilStates(src, BOIL_PROBLEM.z2), st = stateAtVaporComposition(r2, BOIL_PROBLEM.y2), b2 = r2.find((r) => r.state === "bub");
    if (st && b2) {
      lines2.push(`The engine's rows at vapour fractions 0, 0.25, 0.5 and 0.75 give y = ${r2.filter((r) => r.y !== null && r.V < 1 && r.state !== "sub").map((r) => `${g4(r.y)} at ${g4(r.V)}`).join(", ")}.  Linear interpolation between the two rows around y = ${BOIL_PROBLEM.y2} (page) gives a vapour fraction of ${g4(st.V)}.`);
      lines2.push(`Heat from the first bubble: ${g5(st.H / 1000)} − ${g5(b2.H / 1000)} = ${g5((st.H - b2.H) / 1000)} kJ/mol; liquid left ${g4(st.liquidLeft)} mol, of benzene fraction x = ${g4(st.x)} by the lever rule on the benzene balance.`);
    }
  }
  return {
    1: { lines: lines1, error: "Taking the mole-average of the two boiling points as the bubble point, and the charge's own composition as that of the first bubble: the first bubble is richer in benzene than the liquid it leaves." },
    2: { lines: lines2, error: "Counting only the latent heat: the heat from the first bubble includes the sensible heat of the liquid and the vapour as the temperature climbs across the range." },
  };
}

function ProblemsOf({ attr, offset, problems, sol, busy, err, witness, runKey, arithmetic, note, ready }: {
  attr: string; offset: number; problems: readonly ExperimentProblem[]; sol: Readonly<Record<number, Solution>>;
  busy: boolean; err: string | null; witness: string; runKey: string; arithmetic: string; note: string; ready: boolean;
}): JSX.Element {
  return (
    <Stack gap="sm" data-problems-extra={attr}>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">computing the states of the problems</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={{ mode: "live", case: witness, busy, runKey: ready ? runKey : "wait" }}
        note="every temperature, enthalpy and composition of the worked solutions is the engine's" />
      <OriginMark of="page" arithmetic={arithmetic} note={note} />
      {problems.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={`${attr}-${p.n}`}>
          <Title order={5}>Problem {p.n + offset}. {p.title}</Title>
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

// ---- the chapter --------------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function experimentsBlocks(parts: { piston: React.ReactNode; tank: React.ReactNode; throttle: React.ReactNode; boil: React.ReactNode; problems: React.ReactNode }): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: EXPERIMENTS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("balances", 1),
    section("sudden-step", 2),
    { id: "experiment-piston", title: "Experiment 1. The adiabatic piston", pieces: [bench(parts.piston)] },
    section("lots", 3),
    section("free-expansion", 4),
    section("tank-balances", 5),
    section("lever-rule", 6),
    { id: "experiment-tank", title: "Experiment 2. The sealed tank of water", pieces: [bench(parts.tank)] },
    section("valve-balances", 7),
    { id: "experiment-valve", title: "Experiment 3. The valve beside the piston", pieces: [bench(parts.throttle)] },
    section("boiling-range", 8),
    { id: "experiment-boil", title: "Experiment 4. A mixture boiled under a piston", pieces: [bench(parts.boil)] },
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

/** The runs a test hands in place of the live ones. */
export interface ExperimentRuns extends ProblemRuns { piston: PistonResult | null; tank?: TankData | null; throttle?: ThrottleSource | null; boil?: BoilSource | null }

export function ThermoExperimentsTool({ runs }: { runs?: ExperimentRuns } = {}): JSX.Element {
  const live = runs === undefined;
  const L = PISTON_PROBLEM.lots, C = PISTON_PROBLEM.cycle;
  const lotsTask = usePistonTask("lots", live ? (e) => pistonRun(e, { T1: L.T1, P1: L.P1 * 1e5, Pext: L.P2 * 1e5, steps: L.N, volumeRatio: 1 }) : null);
  const onceTask = usePistonTask("once", live ? (e) => pistonRun(e, { T1: L.T1, P1: L.P1 * 1e5, Pext: L.P2 * 1e5, steps: 1, volumeRatio: 1 }) : null);
  const cycleTask = usePistonTask("cycle", live ? (e) => pistonCycle(e, C.T1, C.P1 * 1e5, C.Phigh * 1e5) : null);
  const problemRuns: ProblemRuns = live
    ? { lots: lotsTask.result, once: onceTask.result, cycle: cycleTask.result }
    : { lots: runs.lots, once: runs.once, cycle: runs.cycle };
  const tankLive = useTankData();
  const tankData = live ? tankLive.data : runs.tank ?? null;
  const throttleLive = useThrottleSource(), boilLive = useBoilSource();
  const throttleSrc = live ? throttleLive.src : runs.throttle ?? null;
  const boilSrc = live ? boilLive.src : runs.boil ?? null;
  const doc: LessonDoc = {
    form: "handbook",
    title: "Experiments in thermodynamics",
    question: EXPERIMENTS_OPENING,
    steps: EXPERIMENTS_STEPS,
    quiz: [],
    limits: EXPERIMENTS_LIMITS,
    blocks: experimentsBlocks({
      piston: <PistonBench {...(live ? {} : { preset: runs.piston ?? undefined })} />,
      tank: <TankBench {...(live ? {} : runs.tank ? { preset: runs.tank } : {})} />,
      throttle: <ThrottleBench {...(live ? {} : runs.throttle ? { preset: runs.throttle } : {})} />,
      boil: <BoilBench {...(live ? {} : runs.boil ? { preset: runs.boil } : {})} />,
      problems: (
        <Stack gap="md">
          <Problems runs={problemRuns}
            busy={live && (lotsTask.busy || onceTask.busy || cycleTask.busy)}
            err={live ? lotsTask.err ?? onceTask.err ?? cycleTask.err : null} />
          <TankProblems data={tankData} busy={live && tankLive.busy} err={live ? tankLive.err : null} />
          <ProblemsOf attr="throttle" offset={PISTON_PROBLEMS.length + TANK_PROBLEMS.length} problems={THROTTLE_PROBLEMS}
            sol={throttleProblemSolutions(throttleSrc)} busy={live && throttleLive.busy} err={live ? throttleLive.err : null}
            witness={THROTTLE_WITNESS} runKey="done" ready={throttleSrc !== null}
            arithmetic="ΔT = T_out − T_in; mean coefficient = ΔT / (P_out − P_in); the inversion by linear interpolation between two engine rows"
            note="the differences, the coefficients and the inversion are arithmetic of the page on engine numbers" />
          <ProblemsOf attr="boil" offset={PISTON_PROBLEMS.length + TANK_PROBLEMS.length + THROTTLE_PROBLEMS.length} problems={BOIL_PROBLEMS}
            sol={boilProblemSolutions(boilSrc)} busy={live && boilLive.busy} err={live ? boilLive.err : null}
            witness={BOIL_WITNESS} runKey="done" ready={boilSrc !== null}
            arithmetic="boiling range = T_dew − T_bub; heat = ΔH; the vapour fraction at a given vapour composition by linear interpolation between two engine rows; x from the lever rule"
            note="the range, the heats, the interpolation and the liquid composition are arithmetic of the page on engine numbers" />
        </Stack>
      ),
    }),
  };
  return <LessonDocument tool="thermo-experiments" doc={doc} />;
}
