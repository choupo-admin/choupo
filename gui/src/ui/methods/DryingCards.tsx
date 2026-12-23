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
  DryingCards -- the worked examples of the chapter "Batch drying: the drying
  curve" that run the engine themselves (C508, page B; C535: each is headed
  "Example n" and stands in the section where its quantity is defined):

    C4  "Loading": the tray loading L = m_s/A against the time of the curve;
        three engine runs at three loadings, X drawn against t/L;
    C5  "The last percent": the time at which the engine's own X(t) reaches a
        specification, read off its column, with the asymptote at X_eq;
    C6  "Where is the product hot?": the solid's temperature of the tray with
        `solidTemperature integrated`, read off the engine's own column;
  C7  "The spray chamber": sprayDryer01 under a grid of chamber heights and
        wheel speeds, the residence, the constant-rate time and the
        falling-rate constant side by side.
  C8  "The day of a tray dryer": the engine's drying time to a specification
        (dryer01_sucrose_tray) inside a cycle of load, dry, unload and clean;
        the three handling times are the STUDENT'S (assumptions), the arithmetic
        is the page's, and the point is that halving the drying time does not
        double the output.

  ZERO PHYSICS IN TYPESCRIPT.  Each number is a KPI or a column of an engine
  run; the TypeScript divides by the loading (a ratio of the case's own
  numbers), reads a time off an emitted series, and orders.  ONE HAND CHECK is
  written out beside the engine's reading, marked as the page's arithmetic:
  `handDryingTime`, the closed form of the section "Drying time" for the
  power-law curve the case declares, on the engine's own KPIs.  The spray dryer's
  axial particle temperature (SprayDryer.cpp:926) is a display interpolation of
  the engine and is NEVER shown here.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Badge, Box, Group, Loader, Table, Text, Title } from "@mantine/core";

import type { TrajectoryData } from "../../adapters/SolverAdapter.js";
import {
  useMethodRunSweep, type DictOverride, type ScalarOverride,
} from "../../case/methodRun.js";
import { DryChart, type ChartGuide, type ChartSeries } from "./DryChart.js";
import { W_SPRAY_BASE, dryerVerdict, timeToReach } from "./dryingBalance.js";
import { KnobSlider } from "./knobPanel.js";
import { OriginMark } from "./origin.js";
import { TexText } from "./lessonStep.js";
import { VERDICT_COLOR, factsOf } from "./WhyDidItNotDryTool.js";

const g4 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "—";
const BOX = {
  border: "1px solid var(--mantine-color-default-border)", borderRadius: 4,
} as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

/** The heading of a worked example: "Example n. <what it computes>". */
function ExampleTitle({ n, title }: { n: number; title: string }): JSX.Element {
  return <Title order={5}>Example {n}. {title}</Title>;
}

/** What the titles of the five examples say after "Example n. ". */
export const CARD_TITLES = {
  loading: "Drying time at three loadings",
  lastPercent: "Time to a specified moisture content",
  trayDay: "Daily output of a tray dryer",
  hotProduct: "Temperature of the solid through the two periods",
  sprayChamber: "Chamber height and droplet size against the residence time",
} as const;

/** The closed form of the section "Drying time", for the power-law curve
 *  f = Phi^n: the hand check printed beside the time read off the engine's
 *  curve.  All inputs are engine KPIs except the loading L (set by the reader)
 *  and the exponent n (set by the reader).  `t` is null where the closed form
 *  has no finite value (a target at or below X_eq with n >= 1). */
export function handDryingTime(a: {
  L: number; Rc: number; X0: number; Xc: number; Xeq: number; n: number; X: number;
}): { tc: number; tau: number; t: number | null; atConstantRate: number } {
  const tc = a.X0 > a.Xc ? (a.L / a.Rc) * (a.X0 - a.Xc) : 0;
  const tau = (a.L / a.Rc) * (a.Xc - a.Xeq);
  const atConstantRate = (a.L / a.Rc) * (a.X0 - a.X);
  if (a.X >= a.Xc) return { tc, tau, t: a.X0 > a.X ? atConstantRate : 0, atConstantRate };
  //  A charge that starts below X_c starts on the curve at its own Phi.
  const phi0 = a.X0 >= a.Xc ? 1 : (a.X0 - a.Xeq) / (a.Xc - a.Xeq);
  const phi = (a.X - a.Xeq) / (a.Xc - a.Xeq);
  const integral = (p: number): number | null => {
    if (Math.abs(a.n - 1) < 1e-12) return p > 0 ? -Math.log(p) : null;
    if (p <= 0) return a.n < 1 ? 1 / (1 - a.n) : null;
    return (1 - Math.pow(p, 1 - a.n)) / (1 - a.n);
  };
  const to = integral(phi), from = integral(phi0);
  return { tc, tau, t: to === null || from === null ? null : tc + tau * (to - from), atConstantRate };
}
const COLORS = ["#1c7ed6", "#f59f00", "#c92a2a", "#37b24d"];

/** The free-moisture fractions the last-percent table walks:
 *  phi = (X - X_eq)/(X_c - X_eq), 1 at the corner, 0 on the floor. */
export const PHI_STEPS: readonly number[] = [0.5, 0.25, 0.1, 0.05, 0.02];

/** The moisture at which the free moisture has fallen to the fraction `phi`
 *  of what it was at the corner: X_eq + phi (X_c - X_eq).  A definition. */
export function levelAtPhi(Xeq: number, Xc: number, phi: number): number {
  return Xeq + phi * (Xc - Xeq);
}

export interface TrayRun { traj: TrajectoryData | undefined; kpis: { [k: string]: number } | undefined }

const colX = (tr: TrajectoryData | undefined): readonly number[] | undefined =>
  tr?.vars["dryer.X_kg_kg"];

// ---- C4: loading -------------------------------------------------------------

/** The loadings the collapse card runs, kg dry solid per m2. */
export const COLLAPSE_LOADINGS: readonly number[] = [2, 4, 8];

export function LoadingCollapseCard({ n, loading, endTime, overridesAt, baseKey }: {
  /** The number of the example in the chapter. */
  n: number;
  /** The page's own loading knob, kg/m2. */
  loading: number;
  /** The page's run horizon at that loading, s. */
  endTime: number;
  /** Overrides of the page's other knobs with the loading and the horizon
   *  written for loading L and horizon T. */
  overridesAt: (L: number, T: number) => ScalarOverride[];
  /** Changes whenever a knob other than the loading and the horizon does. */
  baseKey: string;
}): JSX.Element {
  // The horizon scales with the loading, so each curve spans the same t/L.
  const sets = useMemo(
    () => COLLAPSE_LOADINGS.map((L) => overridesAt(L, endTime * (L / loading))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [baseKey, endTime, loading]);
  const sweep = useMethodRunSweep(
    "batch/drying/dryer01_sucrose_tray", sets, `${baseKey}|${endTime}|${loading}`, "choupoBatch");
  const rows = COLLAPSE_LOADINGS.map((L, i) => {
    const r = sweep.results[i];
    const b = r?.kpis?.["dryer"];
    const t = r?.trajectory?.t, X = colX(r?.trajectory);
    const Xc = b?.["X_critical"], Xe = b?.["X_equilibrium"];
    const lvl = Xc !== undefined && Xe !== undefined ? levelAtPhi(Xe, Xc, 0.25) : null;
    const tq = t && X && lvl !== null ? timeToReach(t, X, lvl) : null;
    return { L, t, X, tc: b?.["t_critical"] ?? null, tq };
  });
  const series: ChartSeries[] = rows.filter((r) => r.t && r.X).map((r, k) => ({
    id: `L${r.L}`, label: `L = ${r.L} kg/m²`, color: COLORS[k]!, dash: k === 1 ? "6 3" : k === 2 ? "2 3" : "",
    pts: r.t!.map((t, j) => [t / r.L, r.X![j]!] as const),
  }));
  const spread = (xs: (number | null)[]): string => {
    const v = xs.filter((x): x is number => x !== null);
    if (v.length < 2) return "—";
    const mean = v.reduce((a, b) => a + b, 0) / v.length;
    const pct = 100 * (Math.max(...v) - Math.min(...v)) / mean;
    return pct < 0.001 ? "below 0.001 %" : `${g4(pct)} %`;
  };
  const problems = sweep.errs.filter((e): e is string => !!e);
  return (
    <Box px="sm" py={8} style={BOX} data-card="loading" data-example={n}>
      <ExampleTitle n={n} title={CARD_TITLES.loading} />
      <OriginMark of={["engine", "assumption"]}
        run={{ mode: "live", case: "batch/drying/dryer01_sucrose_tray", busy: sweep.busy,
          responds: ["the loading, run length and gas controls of the figure"], runKey: `${baseKey}|${endTime}|${loading}` }}
        set={["the controls of the figure"]}
        note="three runs of dryer01_sucrose_tray at 2, 4 and 8 kg of dry solid per m2, every other control as set in the figure; the division by L is the page's" />
      <OriginMark of="page" arithmetic="t/L for each run; spread = (largest − smallest)/mean of the three ratios"
        note="the division of each time by its loading, and the spread of the three ratios" />
      <Text size="sm" mt={4}>
        The tray is run at {COLLAPSE_LOADINGS.join(", ")} kg of dry solid per m², every other control as set in
        the figure, and the length of each run is scaled with its loading.  The moisture content is plotted
        against the time divided by the loading, t/L.  The table gives, for each run, the time of the break and
        the time at which a quarter of the free moisture content at X_c is left, each divided by L, and the
        spread of each ratio over the three runs: in this model both ratios are independent of the loading.
      </Text>
      <Box mt={4} data-sweep="collapse">
        <DryChart series={series} xLabel="time over loading, t/L (s m²/kg)" yLabel="X, kg/kg dry solid"
          aria="Moisture against time over loading for three tray loadings, lying on one curve" xZero yZero />
        {sweep.busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">integrating three trays</Text></Group>}
      </Box>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-collapse-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>L, kg/m²</Table.Th><Table.Th>t_critical (engine), s</Table.Th>
            <Table.Th>t_critical / L</Table.Th>
            <Table.Th>time to a quarter of the free moisture left, s</Table.Th>
            <Table.Th>that time / L</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={r.L} data-collapse-row={r.L}>
                <Table.Td>{r.L}</Table.Td>
                <Table.Td>{r.tc === null ? "absent: the run ended first" : g4(r.tc)}</Table.Td>
                <Table.Td>{r.tc === null ? "—" : g4(r.tc / r.L)}</Table.Td>
                <Table.Td>{r.tq === null ? "not reached" : g4(r.tq)}</Table.Td>
                <Table.Td>{r.tq === null ? "—" : g4(r.tq / r.L)}</Table.Td>
              </Table.Tr>
            ))}
            <Table.Tr><Table.Td colSpan={2}><Text size="xs" c="dimmed">spread of the ratio</Text></Table.Td>
              <Table.Td>{spread(rows.map((r) => (r.tc === null ? null : r.tc / r.L)))}</Table.Td>
              <Table.Td />
              <Table.Td>{spread(rows.map((r) => (r.tq === null ? null : r.tq / r.L)))}</Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Alert color="gray" variant="light" mt={8} p="xs" data-loading-limit="">
        <Text size="xs">
          Validity: the proportionality to the loading is a property of this model.  Where diffusion inside
          the material governs the falling rate the time grows faster than the loading (with its square, for a
          slab drying from one face).  The falling-rate curve of the engine is a declared curve, not a
          mechanism; a drying test at the real loading decides.
        </Text>
      </Alert>
      {problems.map((e, i) => <Text key={`${i}:${e}`} size="xs" c="red" ff="monospace">{e}</Text>)}
    </Box>
  );
}

// ---- C5: the last percent ---------------------------------------------------

export const SPEC_B_KNOB = {
  id: "targetX", label: "specification X_target (kg/kg dry solid)",
  min: 0.01, max: 0.3, step: 0.005, def: 0.05,
  why: "the moisture content the product must reach; the time is read off the engine's curve and grows without bound as the target approaches X_eq (for n of 1 or more)",
} as const;

export function LastPercentCard({ n, run, loading, exponent, engine }: {
  /** The number of the example in the chapter. */
  n: number;
  run: TrayRun;
  /** The loading set in the figure, kg/m2, and the exponent of the declared curve. */
  loading: number;
  exponent: number;
  /** Whether the figure's run is being recomputed, and its key. */
  engine: { busy: boolean; runKey: string };
}): JSX.Element {
  const [target, setTarget] = useState<number>(SPEC_B_KNOB.def);
  const k = run.kpis;
  const t = run.traj?.t, X = colX(run.traj);
  const Xc = k?.["X_critical"], Xe = k?.["X_equilibrium"];
  const have = t && X && Xc !== undefined && Xe !== undefined;
  const rows = have
    ? PHI_STEPS.map((phi) => {
      const lvl = levelAtPhi(Xe!, Xc!, phi);
      return { phi, lvl, time: timeToReach(t!, X!, lvl) };
    }) : [];
  const series: ChartSeries[] = have ? [{
    id: "tx", label: "time to reach X (engine curve, X against t turned over)", color: "#4263eb",
    pts: X!.map((x, j) => [x, t![j]!] as const),
  }] : [];
  const guides: ChartGuide[] = have ? [
    { dir: "v", at: Xe!, label: "X_eq", color: "#12b886" },
    { dir: "v", at: Xc!, label: "X_c", color: "#ef5350" },
    { dir: "v", at: target, label: "X_target", color: "#495057", dash: "" },
  ] : [];
  const tTarget = have ? timeToReach(t!, X!, target) : null;
  const unreachable = have && target <= Xe!;
  const a = rows.find((r) => r.phi === 0.25)?.time ?? null;
  const b = rows.find((r) => r.phi === 0.05)?.time ?? null;
  const tc = k?.["t_critical"] ?? null;
  const Rc = k?.["R_constant"], X0 = k?.["X_initial"];
  const hand = have && Rc !== undefined && X0 !== undefined && Rc > 0
    ? handDryingTime({ L: loading, Rc, X0, Xc: Xc!, Xeq: Xe!, n: exponent, X: target }) : null;
  const short = hand && tTarget !== null && tTarget > 0 ? 100 * (1 - hand.atConstantRate / tTarget) : null;
  return (
    <Box px="sm" py={8} style={BOX} data-card="last-percent" data-example={n}>
      <ExampleTitle n={n} title={CARD_TITLES.lastPercent} />
      <OriginMark of={["engine", "assumption"]}
        run={{ mode: "live", case: "batch/drying/dryer01_sucrose_tray", busy: engine.busy, runKey: engine.runKey,
          responds: ["the controls of the figure"] }}
        set={["the controls of the figure and the specification below"]}
        note="times read off the X(t) column of the run of the figure; the levels of free moisture content are the page's definition" />
      <OriginMark of="page"
        arithmetic="t_c = L (X_0 − X_c)/R_c;  τ = L (X_c − X_eq)/R_c;  t = t_c + τ ln(1/Φ) for n = 1, t_c + τ (1 − Φ^(1−n))/(1−n) otherwise;  estimate at the constant rate = L (X_0 − X)/R_c"
        note="the hand check: the closed form of the section Drying time on the engine's R_c, X_0, X_c and X_eq, with the loading and the exponent of the controls" />
      <Text size="sm" mt={4}>
        The figure&apos;s curve is read with its axes exchanged: the time at which the charge reaches each
        moisture content.  The specification is set below; the table lists the times at which given fractions
        of the free moisture content at X_c are left.
      </Text>
      <Box w={300} maw="100%" mt={6}>
        <KnobSlider knob={SPEC_B_KNOB} value={target} onChange={setTarget} />
      </Box>
      <Text size="sm" mt={4} data-target-read="">
        {!have ? "Waiting for the run."
          : unreachable ? `X_target is at or below X_eq = ${g4(Xe)}: it is not reached in this gas at any time.`
            : tTarget === null ? `X_target = ${g4(target)} is not reached within this run's horizon.`
              : `The engine's curve reaches X_target = ${g4(target)} at t = ${g4(tTarget)} s.`}
      </Text>
      {hand && (
        <Text size="sm" mt={4} data-hand-time="">
          Hand check with the engine&apos;s KPIs: <TexText text={String.raw`\(t_c\)`} /> = {g4(loading)} × ({g4(X0)} − {g4(Xc)}) / {g4(Rc)} = {g4(hand.tc)} s
          {tc !== null ? ` (engine, observed: ${g4(tc)} s)` : ""};{" "}
          <TexText text={String.raw`\(\tau\)`} /> = {g4(loading)} × ({g4(Xc)} − {g4(Xe)}) / {g4(Rc)} = {g4(hand.tau)} s;
          closed form for n = {g4(exponent)}:{" "}
          {hand.t === null ? "no finite time" : `t = ${g4(hand.t)} s`}
          {tTarget !== null ? `, against ${g4(tTarget)} s read off the engine's curve` : ""}.
          {" "}Dividing the moisture to be removed by the constant-rate flux gives {g4(hand.atConstantRate)} s
          {short !== null && target < Xc! ? `, ${g4(short)} % short of the engine's time` : ""}.
        </Text>
      )}
      <Box mt={4} data-sweep="last-percent">
        <DryChart series={series} guides={guides} xLabel="moisture X, kg/kg dry solid"
          yLabel="time to reach it, s" aria="Time to reach a moisture against the moisture, with X_eq as a vertical asymptote"
          yZero />
      </Box>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-last-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>free moisture content left, fraction of that at X_c (Φ)</Table.Th>
            <Table.Th>X at that level</Table.Th><Table.Th>time, s</Table.Th>
            <Table.Th>time since the previous row, s</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r, i) => {
              const prev = i === 0 ? tc : rows[i - 1]!.time;
              return (
                <Table.Tr key={r.phi} data-last-row={r.phi}>
                  <Table.Td>{r.phi}</Table.Td><Table.Td>{g4(r.lvl)}</Table.Td>
                  <Table.Td>{r.time === null ? "not within the run" : g4(r.time)}</Table.Td>
                  <Table.Td>{r.time === null || prev === null ? "—" : g4(r.time - prev)}</Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Box>
      {have && a !== null && b !== null && tc !== null && (
        <Text size="sm" mt={6} data-last-ratio="">
          From the break to Φ = 0.25 the engine&apos;s curve takes {g4(a - tc)} s; from there to Φ = 0.05,
          {" "}{g4(b - a)} s more, {g4((b - a) / (a - tc))} times the first interval, while a further 0.2 of
          the free moisture content at X_c is removed, against 0.75 in the first.
        </Text>
      )}
      <Text size="xs" c="dimmed" mt={4}>
        The first row&apos;s &quot;since the previous row&quot; is counted from the time of the break the
        engine published.  The shape of the tail is the declared falling-rate curve (the exponent control
        changes it): with an exponent below one the curve reaches X_eq in finite time, a property of the
        curve chosen and not of the material.
      </Text>
    </Box>
  );
}

// ---- C8: the day of a tray dryer ---------------------------------------------

/** The page's arithmetic on one engine number (the drying time) and three declared ones. */
export interface TrayDay {
  /** Hours of a whole batch: load + dry + unload + clean. */
  cycleH: number;
  /** Batches in 24 h, as a campaign average (not rounded to whole batches). */
  batchesPerDay: number;
  /** kg of dry solid dried in 24 h; null when the batch mass is unknown. */
  kgPerDay: number | null;
  /** The share of the cycle in which nothing is being dried. */
  notDryingShare: number;
}

/** Cycle arithmetic of a batch dryer working round the clock.  A definition, not a model:
 *  cycle = load + dry + unload + clean, output = batches per day times the batch. */
export function trayDay(
  dryH: number, loadH: number, unloadH: number, cleanH: number, batchKg: number | null,
): TrayDay {
  const handling = loadH + unloadH + cleanH;
  const cycleH = dryH + handling;
  const batchesPerDay = cycleH > 0 ? 24 / cycleH : NaN;
  return {
    cycleH, batchesPerDay,
    kgPerDay: batchKg === null ? null : batchesPerDay * batchKg,
    notDryingShare: cycleH > 0 ? handling / cycleH : NaN,
  };
}

/** The three handling times the student declares (hours) and the specification. */
export const DAY_KNOBS = {
  load: { id: "loadH", label: "loading the tray, h", min: 0.1, max: 4, step: 0.1, def: 0.5,
    why: "an assumption of the reader: filling and levelling the trays, trolleys in" },
  unload: { id: "unloadH", label: "unloading, h", min: 0.1, max: 4, step: 0.1, def: 0.5,
    why: "an assumption of the reader: trolleys out, product off the trays" },
  clean: { id: "cleanH", label: "cleaning, h", min: 0, max: 8, step: 0.25, def: 1,
    why: "an assumption of the reader: trays washed and dried, the cabinet checked; strict batch identity makes this long" },
  target: { id: "dayTargetX", label: "specification X_target (kg/kg dry solid)", min: 0.02, max: 0.25,
    step: 0.005, def: 0.05,
    why: "the moisture content the batch must reach: the engine's curve gives the drying time" },
} as const;

export function TrayDayCard({ n }: { n: number }): JSX.Element {
  const sets = useMemo(() => [[] as DictOverride[]], []);
  const sweep = useMethodRunSweep("batch/drying/dryer01_sucrose_tray", sets, "tray-day", "choupoBatch");
  const [loadH, setLoadH] = useState<number>(DAY_KNOBS.load.def);
  const [unloadH, setUnloadH] = useState<number>(DAY_KNOBS.unload.def);
  const [cleanH, setCleanH] = useState<number>(DAY_KNOBS.clean.def);
  const [target, setTarget] = useState<number>(DAY_KNOBS.target.def);
  const r = sweep.results[0];
  const t = r?.trajectory?.t, X = colX(r?.trajectory);
  const m0 = r?.kpis?.["campaign"]?.["mass_kg_initial"];
  const X0 = r?.kpis?.["dryer"]?.["X_initial"];
  const dryS = t && X ? timeToReach(t, X, target) : null;
  const dryH = dryS === null ? null : dryS / 3600;
  // the dry solid of one batch: the charge's mass over (1 + its moisture), both engine numbers
  const batchKg = m0 !== undefined && X0 !== undefined ? m0 / (1 + X0) : null;
  const asRun = dryH === null ? null : trayDay(dryH, loadH, unloadH, cleanH, batchKg);
  const half = dryH === null ? null : trayDay(dryH / 2, loadH, unloadH, cleanH, batchKg);
  const none = dryH === null ? null : trayDay(0, loadH, unloadH, cleanH, batchKg);
  const gain = asRun && half && asRun.batchesPerDay > 0 ? half.batchesPerDay / asRun.batchesPerDay : null;
  const series: ChartSeries[] = (() => {
    if (dryH === null) return [];
    const pts: (readonly [number, number])[] = [];
    for (let k = 0; k <= 40; ++k) {
      const h = (3 * Math.max(dryH, 0.1) * k) / 40;
      const d = trayDay(h, loadH, unloadH, cleanH, batchKg);
      pts.push([h, d.kgPerDay ?? d.batchesPerDay]);
    }
    return [{ id: "out", label: "output against drying time", color: "#1c7ed6", pts }];
  })();
  const guides: ChartGuide[] = dryH === null ? [] : [
    { dir: "v", at: dryH, label: "the engine's drying time", color: "#ef5350" },
    { dir: "v", at: dryH / 2, label: "half of it", color: "#495057", dash: "4 3" },
  ];
  const unit = batchKg === null ? "batches per day" : "kg of dry solid per day";
  const g = (v: number | null | undefined): string => g4(v ?? null);
  const problems = sweep.errs.filter((e): e is string => !!e);
  return (
    <Box px="sm" py={8} style={BOX} data-card="tray-day" data-example={n}>
      <ExampleTitle n={n} title={CARD_TITLES.trayDay} />
      <OriginMark of={["engine", "assumption"]}
        run={{ mode: "live", case: "batch/drying/dryer01_sucrose_tray", busy: sweep.busy, responds: ["the specification set below"] }}
        set={["the loading, unloading and cleaning times, and the specification"]}
        note="the drying time is read off the X(t) column of one run of dryer01_sucrose_tray as the case declares it; the loading, unloading and cleaning times are set by the reader" />
      <OriginMark of="page"
        arithmetic="cycle = load + dry + unload + clean;  batches per day = 24 h / cycle;  dry solid per day = batches per day × dry solid of one batch;  dry solid of one batch = initial mass / (1 + X_0)"
        note="the cycle, the batches per day, the output and the dry solid of one batch are the page's arithmetic" />
      <Text size="sm" mt={4}>
        The tray of the case as declared (not the controls of the figure) is dried to a specification, and the
        drying time is placed in a cycle of loading, drying, unloading and cleaning that runs round the clock.
        The three handling times are assumptions set below.  The table gives the cycle and the output for the
        engine&apos;s drying time, for half of it and for none.
      </Text>
      <Group gap="md" mt={6} align="flex-end">
        <Box w={230} maw="100%"><KnobSlider knob={DAY_KNOBS.load} value={loadH} onChange={setLoadH} /></Box>
        <Box w={230} maw="100%"><KnobSlider knob={DAY_KNOBS.unload} value={unloadH} onChange={setUnloadH} /></Box>
        <Box w={230} maw="100%"><KnobSlider knob={DAY_KNOBS.clean} value={cleanH} onChange={setCleanH} /></Box>
        <Box w={260} maw="100%"><KnobSlider knob={DAY_KNOBS.target} value={target} onChange={setTarget} /></Box>
      </Group>
      <Text size="sm" mt={6} data-day-read="">
        {!t ? "Waiting for the run."
          : dryH === null ? `The engine's curve does not reach X_target = ${g4(target)} in this run.`
            : `The engine's curve reaches X_target = ${g4(target)} after ${g4(dryS)} s, ${g4(dryH)} h; one batch holds ${batchKg === null ? "an unknown mass of" : `${g4(batchKg)} kg of`} dry solid.`}
      </Text>
      <Box style={SCROLL} mt={4}>
        <Table withTableBorder withColumnBorders fz="xs" data-day-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>case</Table.Th><Table.Th>drying, h</Table.Th><Table.Th>whole cycle, h</Table.Th>
            <Table.Th>batches per day</Table.Th><Table.Th>{unit}</Table.Th>
            <Table.Th>share of the cycle not drying</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {([["as the engine runs it", dryH, asRun], ["drying time halved", dryH === null ? null : dryH / 2, half],
              ["drying time cut to nothing", dryH === null ? null : 0, none]] as const).map(([label, dh, d]) => (
              <Table.Tr key={label} data-day-row={label}>
                <Table.Td>{label}</Table.Td><Table.Td>{g(dh)}</Table.Td>
                <Table.Td>{g(d?.cycleH)}</Table.Td><Table.Td>{g(d?.batchesPerDay)}</Table.Td>
                <Table.Td>{g(d?.kgPerDay ?? d?.batchesPerDay)}</Table.Td>
                <Table.Td>{d ? `${g4(100 * d.notDryingShare)} %` : "—"}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      {gain !== null && asRun && (
        <Text size="sm" mt={6} data-day-gain="">
          Halving the drying time multiplies the daily output by {g4(gain)}: {g4(100 * asRun.notDryingShare)} % of
          the cycle is handling, which the drying conditions do not change.  A drying time of zero would give
          {" "}{g4(none ? none.batchesPerDay / asRun.batchesPerDay : null)} times the output, the upper bound set by the
          handling.
        </Text>
      )}
      <Box mt={4} data-sweep="tray-day">
        <DryChart series={series} guides={guides} xLabel="drying time, h" yLabel={unit}
          aria="Output of a tray dryer against drying time, flattening as the handling times take over" xZero yZero />
        {sweep.busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">integrating the tray</Text></Group>}
      </Box>
      <Alert color="gray" variant="light" mt={8} p="xs" data-day-limits="">
        <Text size="xs">
          Validity: the three handling times are assumptions, not data of this tray, and the dryer is taken to
          run round the clock with no waiting between batches.  The drying time is the engine&apos;s for one
          tray of sucrose in a declared gas; a larger charge, a thicker bed or a cabinet with several trays
          changes it (the example on three loadings, section Drying time).
        </Text>
      </Alert>
      {problems.map((e, i) => <Text key={`${i}:${e}`} size="xs" c="red" ff="monospace">{e}</Text>)}
    </Box>
  );
}

// ---- C6: where is the product hot? ------------------------------------------

/** The tray of `dryer03_solid_temperature`: dryer01 with the solid's
 *  temperature integrated (`solidTemperature integrated;`). */
export const HOT_WITNESS = "batch/drying/dryer03_solid_temperature";

/** The first time the series rises above `level`, interpolated between the two
 *  samples that bracket it; null when it never does.  A reading, not a model. */
export function firstTimeAbove(
  t: readonly number[], y: readonly number[], level: number,
): number | null {
  for (let i = 1; i < y.length; ++i) {
    const y0 = y[i - 1]!, y1 = y[i]!;
    if (Number.isFinite(y0) && Number.isFinite(y1) && y0 <= level && y1 > level)
      return t[i - 1]! + ((level - y0) / (y1 - y0)) * (t[i]! - t[i - 1]!);
  }
  return null;
}

/** How far above the wet bulb the solid must be before the page calls it warm, K. */
export const WARM_ABOVE_WET_BULB = 1;

export function HotProductCard({ n }: { n: number }): JSX.Element {
  const sets = useMemo(() => [[] as DictOverride[]], []);
  const sweep = useMethodRunSweep(HOT_WITNESS, sets, "hot-product", "choupoBatch");
  const r = sweep.results[0];
  const k = r?.kpis?.["dryer"];
  const t = r?.trajectory?.t;
  const Ts = r?.trajectory?.vars["dryer.T_solid_K"];
  const X = colX(r?.trajectory);
  const Twb = k?.["T_wb"], tc = k?.["t_critical"] ?? null;
  const Tend = k?.["T_solid_final"];
  const closure = k?.["solidEnergy_closure_rel"];
  const Xeq = k?.["X_equilibrium"];
  const have = !!(t && Ts && Twb !== undefined);
  const stale = !!(r && k && !Ts);
  const warm = have ? firstTimeAbove(t!, Ts!, Twb! + WARM_ABOVE_WET_BULB) : null;
  const series: ChartSeries[] = have ? [{
    id: "Ts", label: "solid temperature (engine)", color: "#c92a2a",
    pts: t!.map((tt, j) => [tt, Ts![j]!] as const),
  }] : [];
  const guides: ChartGuide[] = have ? [
    { dir: "h", at: Twb!, label: "T_wb: the surface while it is wet", color: "#1c7ed6" },
    ...(tc !== null ? [{ dir: "v" as const, at: tc, label: "t_critical", color: "#ef5350" }] : []),
  ] : [];
  const problems = sweep.errs.filter((e): e is string => !!e);
  const read = stale
    ? "The solid-temperature column is absent from the engine build in this browser."
    : !have ? "Waiting for the run."
      : `The solid stays within ${WARM_ABOVE_WET_BULB} K of the wet bulb (${g4(Twb)} K) until t = `
        + `${warm === null ? "—" : g4(warm)} s`
        + `${tc !== null ? `; the engine's constant-rate period ends at ${g4(tc)} s` : ""}.  At the end of the run it is at `
        + `${g4(Tend)} K${X && X.length ? `, with X = ${g4(X[X.length - 1])} against X_eq = ${g4(Xeq)}` : ""}.`;
  return (
    <Box px="sm" py={8} style={BOX} data-card="hot-product" data-example={n}>
      <ExampleTitle n={n} title={CARD_TITLES.hotProduct} />
      <OriginMark of={["engine", "assumption"]}
        run={{ mode: "live", case: HOT_WITNESS, busy: sweep.busy }}
        note="one run of dryer03_solid_temperature (choupoBatch, solidTemperature integrated); the temperature, the wet bulb, the time of the break and the energy ledger are the engine's" />
      <OriginMark of="page" arithmetic="first time at which T_s exceeds T_wb + 1 K, interpolated between two samples"
        note="the threshold of 1 K above the wet bulb is the page's" />
      <Text size="sm" mt={4}>
        The case dryer03_solid_temperature is the tray of this chapter with <code>solidTemperature
        integrated</code>.  While X &gt; X_c the solid is held at the wet-bulb temperature; below X_c the
        engine integrates one temperature T_s for the solid and its moisture,
        C(X) dT_s/dt = h A (T − T_s) − R A λ(T_s), with the heat capacity C(X) = m_s (c_s + X c_w) of the
        dry solid and the liquid moisture and the film coefficient h = k_Y (c_c + Y c_v) (Chilton-Colburn
        at Le = 1, the relation of the wet-bulb balance).  As the flux falls, evaporation no longer takes
        all the heat received and the solid warms toward the gas temperature.
      </Text>
      <Box mt={4} data-sweep="hot-product">
        <DryChart series={series} guides={guides} xLabel="time, s" yLabel="solid temperature, K"
          aria="Solid temperature against time, flat at the wet bulb until the critical time and rising toward the air after it" xZero />
        {sweep.busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">integrating the tray</Text></Group>}
      </Box>
      <Text size="sm" mt={4} data-hot-read="">{read}</Text>
      <Text size="sm" mt={4} data-hot-ledger="">
        {closure === undefined ? "" : `The heat the air gave the tray, minus what left with the vapour, equals what the solid stored, to ${g4(Math.abs(closure))} of the heat in (the engine's own ledger).`}
      </Text>
      <Alert color="gray" variant="light" mt={8} p="xs" data-hot-limits="">
        <Text size="xs">
          Validity: one temperature for the whole charge (no gradient between the top and the bottom of a
          thick bed).  The flux is the declared drying curve and is independent of T_s, so a warmer surface
          does not dry faster here as it would in a dryer.  The charge starts at the wet-bulb temperature.
          The particle temperature the spray dryer reports along its chamber is a different quantity: the
          engine draws it by interpolation and names the column so.
        </Text>
      </Alert>
      {problems.map((e, i) => <Text key={`${i}:${e}`} size="xs" c="red" ff="monospace">{e}</Text>)}
    </Box>
  );
}

// ---- C7: the spray chamber --------------------------------------------------

/** The chamber heights (m) and wheel speeds (rpm) of the grid. */
export const CHAMBER_HEIGHTS: readonly number[] = [0.15, 0.6, 1.2, 5];
export const WHEEL_SPEEDS: readonly number[] = [5000, 20000];

const SPRAY_FILE = "system/flowsheetDict";

/** Overrides of one grid point: the chamber height (the dict declares it in
 *  metres) and the wheel speed (declared bare, in rpm). */
export function sprayOverrides(H: number, rpm: number): DictOverride[] {
  return [
    { file: SPRAY_FILE, key: "chamberHeight", value: H, unit: "m" },
    { file: SPRAY_FILE, key: "wheelSpeed", value: rpm, unit: "" },
  ];
}

export function SprayChamberCard({ n }: { n: number }): JSX.Element {
  const grid = useMemo(() => WHEEL_SPEEDS.flatMap((rpm) =>
    CHAMBER_HEIGHTS.map((H) => ({ rpm, H }))), []);
  const sets = useMemo(() => grid.map((p) => sprayOverrides(p.H, p.rpm)), [grid]);
  const sweep = useMethodRunSweep(W_SPRAY_BASE, sets, "spray-grid", "choupoSolve");
  const rows = grid.map((p, i) => {
    const b = sweep.results[i]?.kpis?.["dryer"];
    const f = factsOf(b);
    const tc = b?.["t_constant_rate"] ?? null, tau = b?.["tau_dry_constant"] ?? null;
    return { ...p, b, f, d: b?.["d_droplet_micron"] ?? null, tc, tau,
      v: sweep.results[i] ? dryerVerdict(f, true) : null };
  });
  const scale = Math.max(1e-9, ...rows.flatMap((r) =>
    [r.f.residence ?? 0, r.tc ?? 0, r.tau ?? 0]));
  const bar = (v: number | null, color: string): JSX.Element => (
    <Box style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <Box style={{ height: 8, width: `${Math.max(1, 100 * (v ?? 0) / scale)}%`, maxWidth: 90,
        background: color, borderRadius: 2 }} />
      <Text size="xs">{g4(v)}</Text>
    </Box>
  );
  const fine = rows.filter((r) => r.rpm === WHEEL_SPEEDS[1]);
  const coarse = rows.filter((r) => r.rpm === WHEEL_SPEEDS[0]);
  const tallF = fine.find((r) => r.H === CHAMBER_HEIGHTS[CHAMBER_HEIGHTS.length - 1]);
  const tallC = coarse.find((r) => r.H === CHAMBER_HEIGHTS[CHAMBER_HEIGHTS.length - 1]);
  const ratioD = tallC?.d != null && tallF?.d != null ? tallC.d / tallF.d : null;
  const ratioT = tallC?.tau != null && tallF?.tau != null && tallF.tau > 0 ? tallC.tau / tallF.tau : null;
  const expo = ratioD !== null && ratioT !== null && ratioD > 1 && ratioT > 0
    ? Math.log(ratioT) / Math.log(ratioD) : null;
  const problems = sweep.errs.filter((e): e is string => !!e);
  return (
    <Box px="sm" py={8} style={BOX} data-card="spray-chamber" data-example={n}>
      <ExampleTitle n={n} title={CARD_TITLES.sprayChamber} />
      <OriginMark of={["engine", "assumption"]}
        run={{ mode: "live", case: W_SPRAY_BASE, busy: sweep.busy, responds: ["the chamber height and wheel speed"] }}
        note="eight runs of sprayDryer01_sugar (choupoSolve), chamber height and wheel speed varied; the three times, the droplet size and the moisture contents are the engine's" />
      <OriginMark of="page" arithmetic="residence ÷ tau_dry_constant;  exponent = ln(ratio of the two times)/ln(ratio of the two droplet sizes)"
        note="the ratio of the residence time to tau_dry_constant, the bars and the exponent are the page's" />
      <Text size="sm" mt={4}>
        Eight runs of the spray dryer: four chamber heights at two wheel speeds.  For each run the table
        gives the residence time of the droplet and the two droplet times the engine publishes: the duration
        of the constant-rate period (until X reaches X_crit) and tau_dry_constant, the heat-limited time to
        evaporate all of the droplet&apos;s water at the constant (wet-bulb) rate, which ignores the
        falling-rate period and is therefore a lower bound on the drying time.  The moisture content of the
        powder at the outlet stands beside its equilibrium value.
      </Text>
      <Box mt={6} style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-spray-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>wheel, rpm</Table.Th><Table.Th>chamber, m</Table.Th>
            <Table.Th>droplet, µm</Table.Th>
            <Table.Th>residence, s</Table.Th><Table.Th>constant-rate time, s</Table.Th>
            <Table.Th>all-water constant-rate time (tau_dry_constant), s</Table.Th>
            <Table.Th>X_final</Table.Th><Table.Th>X_eq</Table.Th>
            <Table.Th>residence ÷ tau_dry_constant</Table.Th>
            <Table.Th>verdict</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {rows.map((r) => (
              <Table.Tr key={`${r.rpm}-${r.H}`} data-spray-row={`${r.rpm}-${r.H}`}>
                <Table.Td>{r.rpm}</Table.Td><Table.Td>{r.H}</Table.Td>
                <Table.Td>{g4(r.d)}</Table.Td>
                <Table.Td>{bar(r.f.residence, "#4263eb")}</Table.Td>
                <Table.Td>{bar(r.tc, "#f59f00")}</Table.Td>
                <Table.Td>{bar(r.tau, "#c92a2a")}</Table.Td>
                <Table.Td>{g4(r.f.Xfinal)}</Table.Td><Table.Td>{g4(r.f.Xeq)}</Table.Td>
                <Table.Td>{r.f.residence !== null && r.tau !== null && r.tau > 0
                  ? g4(r.f.residence / r.tau) : "—"}</Table.Td>
                <Table.Td>{r.v
                  ? <Badge variant="light" color={VERDICT_COLOR[r.v.verdict]} tt="none" style={{ minWidth: "max-content" }}>
                    {r.v.verdict === "not-classified" ? "not classified" : r.v.verdict}</Badge>
                  : sweep.busy ? <Loader size="xs" /> : "—"}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      {expo !== null && ratioD !== null && ratioT !== null && (
        <Text size="sm" mt={6} data-size-law="">
          Between the {WHEEL_SPEEDS[0]} and {WHEEL_SPEEDS[1]} rpm sprays in the tallest chamber the
          droplet is {g4(ratioD)} times larger and its all-water constant-rate time {g4(ratioT)} times
          longer: that time grows as the size to the power {g4(expo)} in the engine&apos;s runs.
          The exponent is read from two runs and is not a law; the engine&apos;s heat-transfer
          coefficient depends on the particle Reynolds number, so the time is not simply the square of
          the size.
        </Text>
      )}
      <Alert color="gray" variant="light" mt={8} p="xs" data-spray-limits="">
        <Text size="xs">
          The engine models one droplet size, the Sauter mean (SprayDryer.cpp:670), falling
          for a residence set by the chamber height and the particle&apos;s fall speed
          (SprayDryer.cpp:777), so the real chamber&apos;s extra height for the coarse tail, the wall and
          the cone is not in these numbers; wall deposition and stickiness are not computed either.
          The particle temperature along the chamber is not shown: the engine&apos;s own axial profile
          interpolates it for display (SprayDryer.cpp:926) rather than solving it.  Spray dryers are
          built with the gas co-current, counter-current or mixed with the spray; the engine
          offers co-current and counter-current (<code>flow</code>), this page runs the co-current
          witness, and the other flow gives another residence time.
        </Text>
      </Alert>
      {problems.map((e, i) => <Text key={`${i}:${e}`} size="xs" c="red" ff="monospace">{e}</Text>)}
    </Box>
  );
}
