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
  FilterPressTool -- the chapter "Cake filtration: the filter-press cycle"
  (C511; C535 handbook form: docs/design/c535-handbook-chapter.md).

  THE TASK, in one sentence: a plate-and-frame press has a dead time for
  discharge and cleaning; at what cake size should it be opened to pass the
  most filtrate per hour, and how much is lost by opening early or late?

  Every number is read from the engine's own run of the bundled case
  filter02_caco3_pressWashing (choupoSolve, in the browser): K_p, B, the
  cycle, the wash.  The curve is the algebra of filterCycle.ts on those
  numbers; the dots are further engine runs of the same case, at other
  volumes per cycle and at the control's dead time, and one more engine run is
  made at the closed form's best volume.  The optimum itself is the chapter's
  algebra, and says so.

  The chapter: the opening paragraph and one engine number; the figure and its
  controls, drawn at once; one section per quantity (./filterPressCycleLesson.ts,
  PRESS_STEPS) with its worked examples where the quantity is defined (live
  engine numbers, and the book's printed answers beside them); the problems
  last; the limits and sources.  Nothing waits for an answer.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Box, Group, Loader, Stack, Switch, Table, Text } from "@mantine/core";

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { useMethodRun, useMethodRunSweep, type DictOverride } from "../../case/methodRun.js";
import { tutorialByName } from "../../cases/tutorials.js";
import { DryChart, type ChartGuide, type ChartSeries } from "./DryChart.js";
import {
  BOOK, averageRate, band, cycleTime, declaredWashPath, factsFromKpis, filtrationTime, optimum,
  pressesFor, rateRatio, washPathFactor, washTime, type PressFacts,
} from "./filterCycle.js";
import { PRESS_LIMITS, FILTER_OPENING, PRESS_QUIZ, PRESS_STEPS } from "./filterPressCycleLesson.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";

const g4 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "—";
const pct = (v: number, digits = 3): string =>
  (v >= 0 ? "+" : "−") + String(Number(Math.abs(v).toPrecision(digits))) + " %";
const near = (percent: number): string =>
  Math.abs(percent) < 1e-3 ? "less than 0.001 %" : pct(percent, 2);
const BOX = {
  border: "1px solid var(--mantine-color-default-border)", borderRadius: 4,
} as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

/** The chapter's title. */
export const CHAPTER_TITLE = "Cake filtration: the filter-press cycle";

/** The bundled case, relative to tutorials/. */
export const PRESS_WITNESS = "steady/solids/filter02_caco3_pressWashing";
const UNIT = "press";

/** The case's own cycle, as authored in its flowsheetDict (the test holds
 *  these two to the bundled text). */
export const AUTHORED_V_M3 = 3.37;
export const AUTHORED_TCLEAN_MIN = 20;

/** The dead-time control, in minutes. */
export const DEAD_KNOB = {
  id: "cleaning", label: "dead time t_d: discharge and cleaning", unit: "min",
  min: 5, max: 90, step: 1, def: AUTHORED_TCLEAN_MIN,
  why: "the case's `cleaningTime`: the time the press is shut down and delivers nothing; "
    + "the engine takes it as one number, whatever the cake",
} as const;

/** The volumes per cycle at which the engine is run again, m3: the case's own
 *  first, then a spread that brackets the optimum for every dead time of the box. */
export const SWEEP_V: readonly number[] = [AUTHORED_V_M3, 1.5, 5, 6, 8, 10];

const FLOWSHEET = "system/flowsheetDict";

export function sweepOverrides(tCleanMin: number): DictOverride[][] {
  return SWEEP_V.map((V): DictOverride[] => [
    { file: FLOWSHEET, key: "filtratePerCycle", value: V, unit: "m3" },
    { file: FLOWSHEET, key: "cleaningTime", value: tCleanMin, unit: "min" },
  ]);
}

const kpisOf = (r: RunResult | null | undefined): { [k: string]: number } | undefined =>
  r?.kpis?.[UNIT];

const H = 3600;
const ENGINE_COLOR = "var(--mantine-color-orange-7)";
const CURVE_COLOR = "var(--mantine-color-blue-6)";
const OPT_COLOR = "var(--mantine-color-green-7)";
const NOW_COLOR = "var(--mantine-color-text)";
const LINE_COLOR = "var(--mantine-color-gray-6)";

/** The multiples of V_* the table prints: x and 1/x in pairs. */
export const TABLE_X: readonly number[] = [1 / 3, 1 / 2, 2 / 3, 1, 1.5, 2, 3];
export const BAND_SHARE = 0.95;

/** The numbers of the worked examples, in the order the chapter meets them. */
export const EXAMPLES = {
  constants: 1, cycle: 2, optimum: 3, wash: 4, engineAtOptimum: 5, loss: 6, presses: 7,
} as const;

function Readout({ label, value, unit, dataKey }: {
  label: string; value: string; unit: string; dataKey: string;
}): JSX.Element {
  return (
    <Box px="sm" py={6} style={BOX} data-readout={dataKey} miw={150}>
      <Text size="xs" c="dimmed">{label}</Text>
      <Text size="lg" fw={600}>{value} <Text span size="xs" c="dimmed">{unit}</Text></Text>
    </Box>
  );
}

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box px="sm" py={8} data-example={n} style={BOX}>
      <Text fw={600} size="sm">Example {n}. {title}</Text>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const WAITING = <Text size="sm" c="dimmed">The numbers appear when the engine has run the press.</Text>;

export function FilterPressTool(): JSX.Element {
  const base = useMethodRun(PRESS_WITNESS, [], "", "choupoSolve");
  const [tMin, setTMin] = useState<number>(DEAD_KNOB.def);
  const [wash, setWash] = useState<boolean>(true);
  const sets = useMemo(() => sweepOverrides(tMin), [tMin]);
  const sweep = useMethodRunSweep(PRESS_WITNESS, sets, String(tMin), "choupoSolve");

  const eng = useMemo(() => factsFromKpis(kpisOf(base.result)), [base.result]);
  const kb = kpisOf(base.result);
  const tD = tMin * 60;
  const model: PressFacts | null = eng
    ? { ...eng.facts, washOverFactor: wash ? eng.facts.washOverFactor : 0 } : null;

  // One more engine run, at the closed form's best volume (4 significant
  // digits), while the wash is included: the engine always washes.
  const vStar = useMemo(
    () => (eng && wash ? Number(optimum(eng.facts, tD).V.toPrecision(4)) : null), [eng, wash, tD]);
  const vOverrides = useMemo((): DictOverride[] => (vStar === null ? [] : [
    { file: FLOWSHEET, key: "filtratePerCycle", value: vStar, unit: "m3" },
    { file: FLOWSHEET, key: "cleaningTime", value: tMin, unit: "min" },
  ]), [vStar, tMin]);
  const atBest = useMethodRun(vStar === null ? null : PRESS_WITNESS, vOverrides, `${vStar}:${tMin}`,
    "choupoSolve");
  const kv = vStar === null ? undefined : kpisOf(atBest.result);

  const washPath = useMemo(
    () => declaredWashPath(tutorialByName(PRESS_WITNESS)?.files.rawFiles?.[FLOWSHEET]), []);
  const fPath = washPathFactor(washPath);

  const view = useMemo(() => {
    if (!eng || !model) return null;
    const o = optimum(model, tD);
    const V0 = eng.V;
    const vmax = Math.max(3 * o.V, 1.15 * Math.max(...SWEEP_V));
    const pts: (readonly [number, number])[] = [];
    for (let i = 1; i <= 120; i++) {
      const V = (vmax * i) / 120;
      pts.push([V, H * averageRate(model, V, tD)]);
    }
    const dots = wash
      ? SWEEP_V.flatMap((V, i) => {
        const k = kpisOf(sweep.results[i]);
        const tc = k?.["cycleTime_s"];
        return typeof tc === "number" && tc > 0 ? [{ V, tc, r: H * V / tc }] : [];
      }) : [];
    let gap = 0;
    for (const d of dots) {
      const closed = H * averageRate(model, d.V, tD);
      gap = Math.max(gap, Math.abs(d.r - closed) / closed);
    }
    const bnd = band(model, tD, BAND_SHARE);
    const rate0 = averageRate(model, V0, tD);
    const rows = TABLE_X.map((x) => {
      const V = x * o.V;
      const tc = cycleTime(model, V, tD);
      return {
        x, V, tf: filtrationTime(model, V), tw: washTime(model, V), tc,
        rate: H * V / tc, share: rateRatio(o.beta, x),
        thick: kb?.["cakeThickness_mm"] !== undefined ? kb["cakeThickness_mm"]! * V / V0 : null,
        presses: pressesFor(eng.Qf, V, tc),
      };
    });
    return { o, V0, vmax, pts, dots, gap, bnd, rate0, rows };
  }, [eng, model, tD, wash, sweep.results, kb]);

  const engineRun: EngineRun = {
    mode: "live", case: PRESS_WITNESS, busy: base.busy || sweep.busy || atBest.busy,
    responds: ["the dead time of the figure"], runKey: `${tMin}:${wash}`,
  };
  const baseRun: EngineRun = { mode: "live", case: PRESS_WITNESS, busy: base.busy, runKey: "base" };

  const series: ChartSeries[] = view ? [
    { id: "closed", label: "average rate V / t_c, closed form on the engine's K_p and B",
      color: CURVE_COLOR, pts: view.pts },
    ...(view.dots.length ? [{
      id: "engine", label: "engine runs of the case at other volumes (same dead time)",
      color: ENGINE_COLOR, dots: true, noLine: true,
      pts: view.dots.map((d) => [d.V, d.r] as const),
    }] : []),
    { id: "now", label: "the case's own cycle", color: NOW_COLOR, dots: true, noLine: true,
      pts: [[view.V0, H * view.rate0] as const] },
  ] : [];
  const guides: ChartGuide[] = view ? [
    { dir: "v", at: view.o.V, label: "V*", color: OPT_COLOR },
    { dir: "h", at: H * view.o.rate * BAND_SHARE, label: "95 % of the maximum", color: LINE_COLOR, dash: "2 4" },
  ] : [];
  const problems = [base.err, atBest.err, ...sweep.errs].filter((e): e is string => !!e);

  // ---- the figure and its controls: drawn at once ----------------------------
  const figure = (
    <Box px="sm" py={8} style={BOX} data-card="cycle">
      <OriginMark of={["engine", "page", "assumption"]} run={engineRun} set={["the dead time of the figure"]}
        note="K_p, B, the wash and the cycle are the KPIs of an engine run of filter02_caco3_pressWashing; the curve and the optimum are algebra on them; the dots are six more engine runs" />
      <Group gap="md" mt={6} align="flex-start" wrap="wrap">
        <Box w={280} maw="100%">
          <KnobSlider knob={DEAD_KNOB} value={tMin} onChange={setTMin} showWhy />
          <Switch mt={10} size="sm" checked={wash} onChange={(e) => setWash(e.currentTarget.checked)}
            label="wash included in the cycle (the case washes)" data-wash-switch="" />
        </Box>
        <Box style={{ flex: 1, minWidth: 260 }}>
          {eng && model && view ? (
            <Group gap="sm" wrap="wrap" data-readouts="">
              <Readout dataKey="Vstar" label="best volume per cycle V*" value={g4(view.o.V)} unit="m3" />
              <Readout dataKey="Rstar" label="best average rate" value={g4(H * view.o.rate)} unit="m3/h" />
              <Readout dataKey="Rnow" label={`the case's cycle, V = ${g4(view.V0)} m3`}
                value={g4(H * view.rate0)} unit="m3/h" />
              <Readout dataKey="share" label="the case's cycle, share of the maximum"
                value={g4(100 * view.rate0 / view.o.rate)} unit="%" />
            </Group>
          ) : (base.busy ? <Loader size="xs" /> : null)}
        </Box>
      </Group>

      <Box mt={8} data-chart="rate">
        <DryChart series={series} guides={guides} xLabel="filtrate per cycle V, m3"
          yLabel="average rate over the whole cycle, m3/h" yZero xZero
          aria="Average filtrate rate over a whole press cycle against the volume per cycle, with its flat maximum, the case's own cycle and engine runs on the curve" />
        {(base.busy || sweep.busy) && (
          <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">the engine is running the press</Text></Group>
        )}
      </Box>

      {eng && model && view && (
        <>
          <Text size="sm" mt={6} data-summary="">
            {wash
              ? `At t_d = ${tMin} min the rate peaks at V* = ${g4(view.o.V)} m3 per cycle: filtering ${g4(view.o.tFilt / 60)} min and washing ${g4(view.o.tWash / 60)} min.  The time that grows as V² is ${g4(view.o.quadraticTime / 60)} min, equal to t_d = ${g4(tD / 60)} min, the condition of the best volume.`
              : `With no washing, at t_d = ${tMin} min the rate peaks at V* = ${g4(view.o.V)} m3 per cycle, where t_f = ${g4(view.o.tFilt / 60)} min and t_d + B V* = ${g4((tD + eng.facts.B * view.o.V) / 60)} min: the classical rule, the filtration time equal to the dead time plus the cloth's share.`}
            {` The rate is within 5 % of the maximum from ${g4(view.bnd.lo)} m3 to ${g4(view.bnd.hi)} m3 per cycle.`}
          </Text>
          {wash && view.dots.length > 0 && (
            <Text size="xs" c="dimmed" mt={2} data-gap="">
              The six engine runs lie on the closed-form curve to {100 * view.gap < 1e-6 ? "better than 1e-6" : `within ${g4(100 * view.gap)}`} % in the
              average rate.  The optimum itself is the closed form; Example 5 adds an engine run at its volume.
            </Text>
          )}
          <Text size="xs" c="dimmed" mt={4} data-engine-facts="">
            Engine numbers read: K_p = {g4(eng.facts.Kp)} s/m6, B = {g4(eng.facts.B)} s/m3,
            w/f = {g4(eng.facts.washOverFactor)}, case cycle {g4(eng.tc)} s with t_d = {g4(kb?.["cleaningTime_s"])} s
            (the engine run at the case's own {AUTHORED_TCLEAN_MIN} min).
          </Text>
        </>
      )}
      {problems.map((e, i) => <Text key={`${i}:${e}`} size="xs" c="red" ff="monospace">{e}</Text>)}
    </Box>
  );

  // ---- the worked examples ------------------------------------------------------
  const mu = kb?.["mu_liquid_Pa_s"], alpha = kb?.["alpha_m_kg"], cS = kb?.["cS_kg_m3"];
  const Rm = kb?.["mediumResistance_1_m"], A = kb?.["area_m2"], dp = kb?.["pressureDrop_Pa"];
  const have = (...v: (number | undefined)[]): boolean =>
    v.every((x) => typeof x === "number" && Number.isFinite(x));
  const relPct = (a: number, b: number): string => pct(100 * (a / b - 1));

  const exConstants = (
    <Example n={EXAMPLES.constants} title="Cake and cloth constants of the press">
      <OriginMark of={["engine", "page", "reference"]} run={baseRun}
        arithmetic="K_p = μ α c_S/(A² Δp);  B = μ R_m/(A Δp);  t_f = K_p V²/2 + B V"
        note="the properties, areas and the cycle are the engine's KPIs; the printed answers are those of Geankoplis, Hersel and Lepek, 5th ed., Example 24.2-1, as recorded in the reference rows of the case" />
      {!eng || !kb || !have(mu, alpha, cS, Rm, A, dp) ? WAITING : (() => {
        const Kp = mu! * alpha! * cS! / (A! * A! * dp!), B = mu! * Rm! / (A! * dp!);
        const V = eng.V, tf = 0.5 * eng.facts.Kp * V * V + eng.facts.B * V;
        return (
          <>
            <Text size="sm" data-example-constants="">
              The engine reports, for the press of the case, μ = {g4(mu)} Pa·s, α = {alpha!.toExponential(3)} m/kg,
              c_S = {g4(cS)} kg/m3, R_m = {Rm!.toExponential(3)} 1/m, Δp = {g4(dp! / 1000)} kPa and A = {g4(A)} m2.  Then
              K_p = μ α c_S/(A² Δp) = {g4(Kp)} s/m6 and B = μ R_m/(A Δp) = {g4(B)} s/m3; the engine's own
              values are K_p = {g4(eng.facts.Kp)} s/m6 and B = {g4(eng.facts.B)} s/m3.  For the case's
              V = {g4(V)} m3 per cycle, t_f = K_p V²/2 + B V = {g4(tf)} s, against the engine's
              filtration time of {g4(kb["filtrationTime_s"])} s.
            </Text>
            <Box style={SCROLL}>
              <Table withTableBorder withColumnBorders fz="xs" data-book-table="constants">
                <Table.Thead><Table.Tr>
                  <Table.Th>constant</Table.Th><Table.Th>book, Example 24.2-1</Table.Th>
                  <Table.Th>engine</Table.Th><Table.Th>engine against book</Table.Th>
                </Table.Tr></Table.Thead>
                <Table.Tbody>
                  <Table.Tr><Table.Td>K_p, s/m6</Table.Td><Table.Td>{BOOK.Kp_s_m6}</Table.Td>
                    <Table.Td>{g4(eng.facts.Kp)}</Table.Td>
                    <Table.Td>{relPct(eng.facts.Kp, BOOK.Kp_s_m6)}</Table.Td></Table.Tr>
                  <Table.Tr><Table.Td>B, s/m3</Table.Td><Table.Td>{BOOK.B_s_m3}</Table.Td>
                    <Table.Td>{g4(eng.facts.B)}</Table.Td>
                    <Table.Td>{relPct(eng.facts.B, BOOK.B_s_m3)}</Table.Td></Table.Tr>
                </Table.Tbody>
              </Table>
            </Box>
            <Text size="sm" data-example-viscosity="">
              Both constants are linear in the viscosity.  The engine's water viscosity is
              μ = {g4(mu)} Pa·s against the book's {BOOK.mu_Pa_s} Pa·s, a difference of {relPct(mu!, BOOK.mu_Pa_s)},
              which accounts for the difference in K_p and in B; no parameter is adjusted.
            </Text>
          </>
        );
      })()}
    </Example>
  );

  const wCase = kb && have(kb["wash_m3_s"], kb["filtrate_m3_s"]) ? kb["wash_m3_s"]! / kb["filtrate_m3_s"]! : null;
  const exCycle = (
    <Example n={EXAMPLES.cycle} title="Times of the cycle of the case">
      <OriginMark of={["engine", "page", "reference"]} run={baseRun}
        arithmetic="w = Q_w/Q_f;  t_w = (w/f) V (K_p V + B);  t_c = t_f + t_w + t_d"
        note="the flows, K_p, B and the dead time are the engine's KPIs; f is the case's washFlowPath; the printed answers are those of Geankoplis, Hersel and Lepek, 5th ed., Examples 24.2-2 and 24.2-3, as recorded in the reference rows of the case" />
      {!eng || !kb || wCase === null || fPath === null ? WAITING : (() => {
        const V = eng.V, { Kp, B } = eng.facts;
        const tf = 0.5 * Kp * V * V + B * V, tw = (wCase / fPath) * V * (Kp * V + B);
        const tc = tf + tw + eng.tDead;
        const row = (name: string, book: number, hand: number, engineV: number | undefined): JSX.Element => (
          <Table.Tr>
            <Table.Td>{name}</Table.Td><Table.Td>{book}</Table.Td><Table.Td>{g4(hand)}</Table.Td>
            <Table.Td>{g4(engineV)}</Table.Td><Table.Td>{relPct(engineV ?? NaN, book)}</Table.Td>
          </Table.Tr>
        );
        return (
          <>
            <Text size="sm" data-example-cycle="">
              The case declares washFlowPath {washPath}, so f = {g4(fPath)}.  The wash flow is
              {" "}{g4(kb["wash_m3_s"])} m3/s and the filtrate flow {g4(kb["filtrate_m3_s"])} m3/s, so
              w = {g4(wCase)} and w/f = {g4(wCase / fPath)}.  With K_p = {g4(Kp)} s/m6, B = {g4(B)} s/m3 and
              V = {g4(V)} m3: t_f = {g4(tf)} s; t_w = (w/f) V (K_p V + B) = {g4(wCase / fPath)} × {g4(V)} ×
              ({g4(Kp)} × {g4(V)} + {g4(B)}) = {g4(tw)} s; and with the dead time t_d = {g4(eng.tDead)} s
              the cycle is t_c = {g4(tf)} + {g4(tw)} + {g4(eng.tDead)} = {g4(tc)} s, that is {g4(tc / 60)} min.
              The engine reports t_c = {g4(eng.tc)} s.  Of the cycle, {g4(100 * eng.tDead / tc)} % is dead time.
            </Text>
            <Box style={SCROLL}>
              <Table withTableBorder withColumnBorders fz="xs" data-book-table="cycle">
                <Table.Thead><Table.Tr>
                  <Table.Th>time, s</Table.Th><Table.Th>book, Examples 24.2-2 and 24.2-3</Table.Th>
                  <Table.Th>by hand, from the engine's K_p and B</Table.Th><Table.Th>engine</Table.Th>
                  <Table.Th>engine against book</Table.Th>
                </Table.Tr></Table.Thead>
                <Table.Tbody>
                  {row("filtration t_f", BOOK.filtrationTime_s, tf, kb["filtrationTime_s"])}
                  {row("washing t_w", BOOK.washTime_s, tw, kb["washTime_s"])}
                  {row("cycle t_c", BOOK.cycleTime_s, tc, kb["cycleTime_s"])}
                </Table.Tbody>
              </Table>
            </Box>
            <Text size="sm">
              The differences follow the viscosity of Example 1; the dead time carries no viscosity, which
              dilutes the difference in the cycle.
            </Text>
          </>
        );
      })()}
    </Example>
  );

  const exOptimum = (
    <Example n={EXAMPLES.optimum} title="Best volume and best rate at the dead time of the figure">
      <OriginMark of={["engine", "page", "assumption"]} run={engineRun} set={["the dead time of the figure"]}
        arithmetic="a = (1/2 + w/f) K_p;  b = (1 + w/f) B;  V* = √(t_d/a);  R* = 1/(2 a V* + b)"
        note="K_p, B and w/f are the engine's; t_d is the control of the figure; the wash is included" />
      {!eng ? WAITING : (() => {
        const o = optimum(eng.facts, tD);
        const a = (0.5 + eng.facts.washOverFactor) * eng.facts.Kp, b = (1 + eng.facts.washOverFactor) * eng.facts.B;
        const r0 = averageRate(eng.facts, eng.V, tD);
        return (
          <Text size="sm" data-example-optimum="">
            With w/f = {g4(eng.facts.washOverFactor)}: a = (1/2 + {g4(eng.facts.washOverFactor)}) × {g4(eng.facts.Kp)} = {g4(a)} s/m6
            and b = (1 + {g4(eng.facts.washOverFactor)}) × {g4(eng.facts.B)} = {g4(b)} s/m3.  At t_d = {g4(tD)} s
            ({tMin} min), V* = √(t_d/a) = √({g4(tD)}/{g4(a)}) = {g4(o.V)} m3 per cycle, and the largest rate is
            R* = 1/(2 a V* + b) = {g4(o.rate * H)} m3/h.  At V* the filtration takes {g4(o.tFilt)} s and the wash
            {" "}{g4(o.tWash)} s, and a V*² = {g4(o.quadraticTime)} s equals t_d.  The case's own volume of
            {" "}{g4(eng.V)} m3 gives {g4(r0 * H)} m3/h, {g4(100 * r0 / o.rate)} % of the maximum; the best volume is
            {" "}{g4(100 * (o.V / eng.V - 1))} % larger than the case's.
          </Text>
        );
      })()}
    </Example>
  );

  const exWash = (
    <Example n={EXAMPLES.wash} title="Effect of the wash on the best volume">
      <OriginMark of={["engine", "page", "assumption"]} run={engineRun} set={["the dead time of the figure"]}
        arithmetic="V*(wash)/V*(no wash) = √((1/2)/(1/2 + w/f));  no wash: t_f(V*) = t_d + B V*"
        note="the two optima are the closed form on the engine's K_p and B, with and without the wash term" />
      {!eng ? WAITING : (() => {
        const w = optimum(eng.facts, tD), n = optimum({ ...eng.facts, washOverFactor: 0 }, tD);
        return (
          <Text size="sm" data-example-wash="">
            Without the wash term the best volume is V* = {g4(n.V)} m3 and the best rate {g4(n.rate * H)} m3/h; with
            the engine's wash it is {g4(w.V)} m3 and {g4(w.rate * H)} m3/h, a volume {g4(100 * (1 - w.V / n.V))} %
            smaller.  The ratio {g4(w.V / n.V)} equals √((1/2)/(1/2 + w/f)) = √(0.5/{g4(0.5 + eng.facts.washOverFactor)}) =
            {" "}{g4(Math.sqrt(0.5 / (0.5 + eng.facts.washOverFactor)))}, independent of K_p, B and t_d.  Without the
            wash the classical rule holds: at V* the filtration time is {g4(n.tFilt)} s and t_d + B V* =
            {" "}{g4(tD + eng.facts.B * n.V)} s; with a cloth of negligible resistance (B = 0) it would equal t_d.
          </Text>
        );
      })()}
    </Example>
  );

  const exEngineAtBest = (
    <Example n={EXAMPLES.engineAtOptimum} title="Engine run at the best volume">
      <OriginMark of={["engine", "page", "assumption"]} run={engineRun} set={["the dead time of the figure"]}
        arithmetic="R = V/t_c from the engine's cycle time;  R* = 1/(2 a V* + b)"
        note="one more run of the case at the closed form's V* (four significant digits) and the dead time of the figure" />
      {!wash ? (
        <Text size="sm" c="dimmed" data-example-needs-wash="">
          The engine always washes; this example is worked while the wash is included in the figure.
        </Text>
      ) : !eng || vStar === null || !kv || !have(kv["cycleTime_s"]) ? WAITING : (() => {
        const o = optimum(eng.facts, tD);
        const R = H * vStar / kv["cycleTime_s"]!;
        const best = Math.max(...(view?.dots.map((d) => d.r) ?? [0]));
        return (
          <Text size="sm" data-example-engine-best="">
            The engine run at V = {g4(vStar)} m3 and t_d = {tMin} min gives t_f = {g4(kv["filtrationTime_s"])} s,
            t_w = {g4(kv["washTime_s"])} s and t_c = {g4(kv["cycleTime_s"])} s, an average rate
            of V/t_c = {g4(R)} m3/h.  The closed form gives R* = {g4(o.rate * H)} m3/h, so the engine's rate
            differs from the closed-form maximum by {near(100 * (R / (o.rate * H) - 1))}.  The highest of the
            six engine runs of the figure is {g4(best)} m3/h, {near(100 * (best / (o.rate * H) - 1))} from it.  The cake at V* is
            {" "}{g4(kv["cakeThickness_mm"])} mm thick, against {g4(kb?.["cakeThickness_mm"])} mm at the case's own cycle.
          </Text>
        );
      })()}
    </Example>
  );

  const exLoss = (
    <Example n={EXAMPLES.loss} title="Rate lost by opening early or late">
      <OriginMark of={["engine", "page", "assumption"]} run={engineRun} set={["the dead time of the figure", "the wash switch"]}
        arithmetic="R/R* = (2 + β) x/(x² + 1 + β x);  β = b/(a V*);  n = Q_f t_c/V"
        note="the closed form on the engine's K_p, B and w/f; the cake thickness is the engine's value at the case's cycle scaled in proportion to V" />
      {!eng || !view ? WAITING : (
        <>
          <Text size="sm" data-example-loss="">
            At t_d = {tMin} min, {wash ? "with the wash" : "without the wash"}: β = {g4(view.o.beta)}.  The rate is
            within 5 % of the maximum from {g4(view.bnd.lo)} m3 to {g4(view.bnd.hi)} m3 per cycle.
          </Text>
          <Box style={SCROLL}>
            <Table withTableBorder withColumnBorders fz="xs" data-loss-table="">
              <Table.Thead><Table.Tr>
                <Table.Th>V / V*</Table.Th><Table.Th>V, m3</Table.Th>
                <Table.Th>filter, min</Table.Th><Table.Th>wash, min</Table.Th>
                <Table.Th>cycle, min</Table.Th><Table.Th>rate, m3/h</Table.Th>
                <Table.Th>share of maximum, %</Table.Th>
                <Table.Th>cake, mm</Table.Th><Table.Th>presses for the feed</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                {view.rows.map((r) => (
                  <Table.Tr key={r.x} data-loss-row={g4(r.x)} fw={r.x === 1 ? 700 : undefined}>
                    <Table.Td>{g4(r.x)}</Table.Td><Table.Td>{g4(r.V)}</Table.Td>
                    <Table.Td>{g4(r.tf / 60)}</Table.Td><Table.Td>{g4(r.tw / 60)}</Table.Td>
                    <Table.Td>{g4(r.tc / 60)}</Table.Td><Table.Td>{g4(r.rate)}</Table.Td>
                    <Table.Td data-col="share">{g4(100 * r.share)}</Table.Td>
                    <Table.Td>{g4(r.thick)}</Table.Td><Table.Td>{g4(r.presses)}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Box>
          <Text size="xs" c="dimmed" data-loss-note="">
            The rows at V/V* = 1/2 and 2 (and at 1/3 and 3) lose the same share, as the symmetry in x and 1/x of
            the ratio requires.  The cake thickness is the engine's value at the case's cycle
            ({g4(kb?.["cakeThickness_mm"])} mm at {g4(view.V0)} m3), scaled in proportion to V.  Presses for the
            feed is Q_f t_c/V; the case's own count is {g4(kb?.["pressesRequired"])}.
          </Text>
        </>
      )}
    </Example>
  );

  const exPresses = (
    <Example n={EXAMPLES.presses} title="Presses for the feed at the best volume">
      <OriginMark of={["engine", "page", "assumption"]} run={engineRun} set={["the dead time of the figure"]}
        arithmetic="n = Q_f t_c/V = Q_f/R;  rounded up to whole presses"
        note="the engine's pressesRequired at the case's cycle and at the run of Example 5" />
      {!eng || !kb || !have(kb["pressesRequired"]) ? WAITING : (
        <Text size="sm" data-example-presses="">
          The filtrate flow of the feed is Q_f = {g4(eng.Qf)} m3/s ({g4(eng.Qf * H)} m3/h).  At the case's cycle,
          V = {g4(eng.V)} m3 and t_c = {g4(eng.tc)} s, n = Q_f t_c/V = {g4(pressesFor(eng.Qf, eng.V, eng.tc))};
          the engine reports pressesRequired = {g4(kb["pressesRequired"])}, which rounds up to
          {" "}{Math.ceil(kb["pressesRequired"]! - 1e-9)} press.
          {wash && vStar !== null && kv && have(kv["pressesRequired"], kv["cycleTime_s"])
            ? ` At the best volume, V = ${g4(vStar)} m3 and t_c = ${g4(kv["cycleTime_s"])} s, the engine reports ${g4(kv["pressesRequired"])}, ${g4(100 * (1 - kv["pressesRequired"]! / kb["pressesRequired"]!))} % fewer than at the case's cycle, which rounds up to ${Math.ceil(kv["pressesRequired"]! - 1e-9)}.`
            : " The engine run at the best volume is drawn while the wash is included in the figure."}
        </Text>
      )}
    </Example>
  );

  // ---- the chapter: one section per quantity, titled by it -------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: PRESS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "cake-filtration", title: PRESS_STEPS[0]!.title,
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(exConstants)] },
    section("press-cycle", 2, bench(exCycle)),
    section("best-volume", 3, bench(exOptimum), bench(exWash), bench(exEngineAtBest)),
    section("sensitivity", 4, bench(exLoss)),
    section("presses", 5, bench(exPresses)),
  ];

  const alerts = problems.length > 0 ? (
    <Alert color="red" variant="light" title="The engine stopped on this run (message verbatim)">
      {problems.map((e, i) => <Text key={`${i}:${e}`} size="xs" ff="monospace">{e}</Text>)}
    </Alert>
  ) : null;

  const doc: LessonDoc = {
    form: "handbook",
    title: CHAPTER_TITLE,
    question: FILTER_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {!eng || !view
            ? "The press of the figure: the engine is running it."
            : `The press of the figure, at the case's own cycle: K_p = ${g4(eng.facts.Kp)} s/m6, B = ${g4(eng.facts.B)} s/m3, `
              + `V = ${g4(eng.V)} m3 in t_c = ${g4(eng.tc / 60)} min, an average rate of ${g4(H * view.rate0)} m3/h; `
              + `the closed form puts the maximum at V* = ${g4(view.o.V)} m3 per cycle and ${g4(H * view.o.rate)} m3/h `
              + `at t_d = ${tMin} min.`}
        </Text>
        <OriginMark of={["engine", "page", "assumption"]} run={engineRun} set={["the dead time of the figure"]} />
      </Group>
    ),
    steps: PRESS_STEPS,
    quiz: PRESS_QUIZ,
    limits: PRESS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="filter-press-cycle" doc={doc} alerts={alerts} />;
}
