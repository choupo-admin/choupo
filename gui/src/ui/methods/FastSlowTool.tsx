/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE

/*---------------------------------------------------------------------------*\
  FastSlowTool -- the EduTool `fast-and-slow`, a handbook chapter:
  "Separation of time scales: when a fast variable obeys a slow one".

  Every case runs the engine on opening (the full model at the slider's
  stop and its reduced twin); nothing waits for an answer.  The sections
  follow the quantities: the reduction and the size of its error (two tanks),
  a fast equilibrium, a quasi-steady intermediate, the validity window at a
  tolerance, and the cost of the full model.  The window sweep runs on its
  own button, because it is ten runs.

  WHERE EVERY NUMBER COMES FROM.  The curves are the engine's
  (case/fastSlow.ts lists the six witnesses and the one number each slider
  rewrites).  The chapter subtracts one curve from the other, divides mole
  numbers by their total, counts the step-history lines the engine prints,
  and evaluates three closed forms as checks: the gap of a first-order pair,
  the first-order estimate of the fast equilibrium, and the explicit RK4
  step bound.  The plot, the card and the table wrapper are the isotherm
  chapter's, imported.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Alert, Badge, Box, Button, Group, Loader, NumberInput, SegmentedControl, Slider, Stack,
  Table, Text, Title,
} from "@mantine/core";

import { useMethodRun, useMethodRunSweep } from "../../case/methodRun.js";
import { tutorialByName } from "../../cases/tutorials.js";
import {
  CASE_ORDER, CASE_STUDIES, KINETICS, TANKS, acceptedSteps, declared, explicitStepsAtLeast,
  fastestRate, gapOf, linearGapMax, windowAt, type CaseStudy, type CaseStudyId, type Curve,
} from "../../case/fastSlow.js";
import { ink } from "../../theme/inks.js";
import { Wide, XYPlot, fmt } from "./AdsorptionIsothermsTool.js";
import { Tex, TexText } from "./lessonStep.js";
import { chapterSlug } from "./chapters.js";
import { openMethodToolAt } from "./registry.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import {
  FAST_SLOW_LIMITS, FAST_SLOW_OPENING, FAST_SLOW_QUIZ, FAST_SLOW_STEPS, SIMPLE_LAWS, WINDOW_SENTENCE,
} from "./fastSlowLesson.js";

type XY = readonly [number, number];

/** The sister chapter's section this chapter continues (its title, as a chapter key). */
export const SISTER_STEP = "Two time scales: the slaving principle";

/** The reduced law each case leaves, in LaTeX. */
const REDUCED_LAW: Readonly<Record<CaseStudyId, string>> = {
  tanks: String.raw`\begin{aligned} \tau_s\,\frac{\mathrm{d}x_s}{\mathrm{d}t} &= x_\mathrm{in} - x_s \\ x_f &= x_s \end{aligned}`,
  equilibrium: String.raw`\frac{\mathrm{d}P}{\mathrm{d}t} = -\frac{k\,K}{1+K}\,P`,
  intermediate: String.raw`\frac{\mathrm{d}n_P}{\mathrm{d}t} = k_1\,n_A`,
};
const CASE_LABEL: Readonly<Record<CaseStudyId, string>> = {
  tanks: "two tanks", equilibrium: "fast equilibrium", intermediate: "intermediate",
};

/** A fraction as a percentage. */
const pct = (v: number, d = 3): string => `${fmt(100 * v, d)} %`;
const valueLabel = (c: CaseStudy, v: number): string =>
  (c.id === "tanks" ? `ε = ${v}` : `${v}  (ε = ${fmt(c.epsOf(v), 3)})`);

function toLine(c: Curve | null): XY[] {
  return c ? c.t.map((t, i): XY => [t, c.y[i]!]) : [];
}

/** The tank case's fixed-step count, from the case's own declarations. */
function declaredFixedSteps(witness: string): number | null {
  const cd = tutorialByName(witness)?.files.rawFiles?.["system/controlDict"];
  if (!cd) return null;
  const tEnd = declared(cd, "endTime"), dt = declared(cd, "deltaT");
  return tEnd !== null && dt !== null && dt > 0 ? Math.round(tEnd / dt) : null;
}
function declaredEndTime(witness: string): number | null {
  const cd = tutorialByName(witness)?.files.rawFiles?.["system/controlDict"];
  return cd ? declared(cd, "endTime") : null;
}

/** The largest ratio of time scales for which the closed-form gap of a first-order
 *  pair stays within a tolerance: the root of eps^(1/(1-eps)) = tol, by bisection
 *  (the gap increases with eps on (0, 1)). */
export function epsMaxFor(tol: number): number | null {
  if (!(tol > 0) || !(tol < Math.exp(-1))) return null;
  let lo = 1e-12, hi = 1 - 1e-9;
  for (let i = 0; i < 200; i++) {
    const mid = 0.5 * (lo + hi);
    if (linearGapMax(mid) > tol) hi = mid; else lo = mid;
  }
  return 0.5 * (lo + hi);
}

/** The first-order estimate of the fast equilibrium's largest gap, (K/(1+K))^2 eps. */
export const equilibriumGapEstimate = (eps: number): number =>
  Math.pow(KINETICS.K / (1 + KINETICS.K), 2) * eps;

/** The largest amount of the intermediate over the charge, from the engine's own columns. */
function maxIntermediate(traj: { vars: { [k: string]: number[] } }): number | null {
  const a = traj.vars["reactor.n_compA"], i = traj.vars["reactor.n_compB"];
  if (!a || !i || a.length === 0 || !(a[0]! > 0)) return null;
  return Math.max(...i) / a[0]!;
}

// ---- one case's two runs, started on opening ----------------------------------

interface CaseRun {
  id: CaseStudyId; c: CaseStudy;
  vi: number; setVi: (i: number) => void; v: number; eps: number;
  full: ReturnType<typeof useMethodRun>; red: ReturnType<typeof useMethodRun>;
  fCurve: Curve | null; rCurve: Curve | null;
  gap: ReturnType<typeof gapOf>;
  live: EngineRun;
}

function useCase(id: CaseStudyId): CaseRun {
  const c = CASE_STUDIES[id];
  const [vi, setVi] = useState(c.stops.indexOf(c.defaultStop));
  const v = c.stops[vi]!;
  const overrides = useMemo(() => c.fullOverrides(v), [c, v]);
  const key = JSON.stringify(overrides);
  const full = useMethodRun(c.full, overrides, key, c.binary);
  const red = useMethodRun(c.reduced, [], "base", c.binary);
  const fCurve = full.result?.trajectory ? c.curveOf(full.result.trajectory, "full") : null;
  const rCurve = red.result?.trajectory ? c.curveOf(red.result.trajectory, "reduced") : null;
  const gap = fCurve && rCurve ? gapOf(fCurve, rCurve) : null;
  const live: EngineRun = { mode: "live", case: `${c.full} and ${c.reduced}`, busy: full.busy || red.busy, runKey: key };
  return { id, c, vi, setVi, v, eps: c.epsOf(v), full, red, fCurve, rCurve, gap, live };
}

const WAIT = (
  <Text size="sm" c="dimmed">The example is evaluated once the engine's two runs are in hand.</Text>
);

const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;

/** A worked example: headed "Example n", standing where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

function Rows({ head, rows, tag }: { head: readonly string[]; rows: readonly (readonly string[])[]; tag: string }): JSX.Element {
  return (
    <Wide>
      <Table withTableBorder withColumnBorders fz="xs" style={{ width: "auto" }} data-example-table={tag}>
        <Table.Thead><Table.Tr>{head.map((h) => <Table.Th key={h}>{h}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((r, i) => (
            <Table.Tr key={i}>{r.map((cell, j) => <Table.Td key={j} ff={j === 0 ? undefined : "monospace"}>{cell}</Table.Td>)}</Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Wide>
  );
}

// ---- the figure of a case: controls, both runs, the gap -----------------------

function CaseFigure({ r }: { r: CaseRun }): JSX.Element {
  const { c, id, v } = r;
  const FULL = ink("model"), REDUCED = ink("heat"), CHECK = ink("info"), GAP = ink("success");
  const checkLine = useMemo((): XY[] | null => {
    if (!r.fCurve || id === "equilibrium") return null;
    const ts = r.fCurve.t;
    if (id === "tanks") {
      const ts_ = TANKS.nSlow / TANKS.feed, tf = ts_ * v;
      return ts.map((t): XY => [t, Math.abs(ts_ - tf) < 1e-9
        ? 1 - (1 + t / ts_) * Math.exp(-t / ts_)
        : 1 - (ts_ * Math.exp(-t / ts_) - tf * Math.exp(-t / tf)) / (ts_ - tf)]);
    }
    const k1 = KINETICS.k1, k2 = v * KINETICS.k1;
    return ts.map((t): XY => [t, Math.abs(k2 - k1) < 1e-15
      ? 1 - (1 + k1 * t) * Math.exp(-k1 * t)
      : 1 - (k2 * Math.exp(-k1 * t) - k1 * Math.exp(-k2 * t)) / (k2 - k1)]);
  }, [r.fCurve, id, v]);

  return (
    <Stack gap="xs" data-case-figure={id}>
      <Box>
        <Group justify="space-between" gap={6}>
          <Text size="xs" c="dimmed"><Tex src={c.ratioTex} mode="inline" />, {c.ratioLabel}</Text>
          <Text size="xs" ff="monospace">{valueLabel(c, v)}</Text>
        </Group>
        <Slider size="xs" mt={4} value={r.vi} min={0} max={c.stops.length - 1} step={1}
          label={null} onChange={r.setVi} aria-label={c.ratioLabel}
          marks={c.stops.map((_, i) => ({ value: i }))} />
        <Text size="xs" c="dimmed" mt={8}>
          {id === "tanks"
            ? "The slider sets the small tank's holdup; at ε = 1 the two tanks are equal and no variable is fast."
            : "The slider sets the rate constant of the fast step; at a ratio of 1 the two rates are equal and no variable is fast."}
        </Text>
      </Box>
      {(r.full.busy || r.red.busy) && <Group gap={6}><Loader size="xs" /><Text size="xs">The engine is running.</Text></Group>}
      {(r.full.err || r.red.err) && (
        <Alert color="red" variant="light" title="The engine did not finish">
          <Text size="sm">{r.full.err ?? r.red.err}</Text>
        </Alert>
      )}
      {((r.full.result && !r.fCurve) || (r.red.result && !r.rCurve)) && (
        <Alert color="gray" variant="light" title="Nothing to compare">
          <Text size="sm">
            A run finished with a trajectory that lacks the columns the comparison needs ({c.quantity}); nothing is drawn
            in place of a curve the engine did not publish.
          </Text>
        </Alert>
      )}
      {r.fCurve && r.rCurve && (
        <>
          <XYPlot ariaLabel={`${c.quantity} against time, full and reduced`} xLabel="t [s]" yLabel={c.quantity}
            series={[
              { name: "full model (engine)", color: FULL, line: toLine(r.fCurve) },
              { name: "reduced model (engine)", color: REDUCED, line: toLine(r.rCurve), dash: "7 4" },
              ...(checkLine ? [{ name: "closed form, full model (check)", color: CHECK, line: checkLine, dash: "2 3" }] : []),
            ]} />
          {r.gap && (
            <XYPlot ariaLabel="the gap between the two models against time" xLabel="t [s]" yLabel="full − reduced" yZero
              series={[{ name: "full − reduced (difference of the two engine curves)", color: GAP,
                line: r.gap.t.map((t, i): XY => [t, r.gap!.d[i]!]) }]} />
          )}
        </>
      )}
    </Stack>
  );
}

// ---- the window sweep (Example 4) ---------------------------------------------

function WindowExample({ runs, n }: { runs: Readonly<Record<CaseStudyId, CaseRun>>; n: number }): JSX.Element {
  const [id, setId] = useState<CaseStudyId>("intermediate");
  const [tolPct, setTolPct] = useState<number | string>(2);
  const [on, setOn] = useState<Record<CaseStudyId, boolean>>({ tanks: false, equilibrium: false, intermediate: false });
  const r = runs[id];
  const c = r.c;
  const sets = useMemo(() => c.stops.map((s) => c.fullOverrides(s)), [c]);
  const sweep = useMethodRunSweep(on[id] ? c.full : null, sets, `${c.id}-window`, c.binary);
  const sweepGaps = useMemo(() => sweep.results.map((res) => {
    if (!res?.trajectory || !r.rCurve) return null;
    const fc = c.curveOf(res.trajectory, "full");
    const g = fc ? gapOf(fc, r.rCurve) : null;
    return g ? g.max : null;
  }), [sweep.results, r.rCurve, c]);
  const tol = Number(tolPct) / 100;
  const win = windowAt(c.stops, sweepGaps, tol, c.epsOf);
  const closed = id === "equilibrium"
    ? (tol * Math.pow((1 + KINETICS.K) / KINETICS.K, 2))
    : epsMaxFor(tol);
  const live: EngineRun = { mode: "live", case: c.full, busy: sweep.busy, runKey: `${id}-window` };

  return (
    <Example n={n} title="Validity window of the reduced law at a tolerance">
      <OriginMark of="engine" run={live}
        note="the full case at every slider stop, against the one reduced run of the same case" />
      <OriginMark of="page"
        arithmetic="the largest gap of each stop; the closed-form window from the inversion of the largest-gap relation (bisection) or the first-order estimate" />
      <Group gap="sm" align="flex-end" wrap="wrap">
        <SegmentedControl size="xs" value={id} onChange={(x) => setId(x as CaseStudyId)}
          data={CASE_ORDER.map((k) => ({ value: k, label: CASE_LABEL[k] }))} />
        <NumberInput label="tolerance on the gap, %" value={tolPct} onChange={setTolPct}
          min={0.01} max={50} step={0.5} decimalScale={2} w={170} />
        <Button size="xs" variant="light" disabled={on[id]} onClick={() => setOn((s) => ({ ...s, [id]: true }))}>
          Run the full model at every stop ({c.stops.length} runs)
        </Button>
      </Group>
      {closed !== null && (
        <Text size="sm">
          Closed form at {fmt(Number(tolPct), 3)} %: the reduced law holds for ε up to {fmt(closed, 3)}
          {id === "equilibrium" ? " (first-order estimate)" : ""}, that is a ratio of rate constants of at least {fmt(1 / closed, 3)}.
        </Text>
      )}
      {on[id] && (
        <>
          {sweep.busy && <Group gap={6}><Loader size="xs" /><Text size="xs">{sweep.done} of {c.stops.length} runs done.</Text></Group>}
          <Wide>
            <Table withTableBorder fz="xs" style={{ width: "auto" }} data-example-table="window">
              <Table.Thead><Table.Tr><Table.Th>slider</Table.Th><Table.Th>ε</Table.Th>
                <Table.Th>largest gap</Table.Th><Table.Th>within tolerance</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {c.stops.map((s, i) => (
                  <Table.Tr key={s}>
                    <Table.Td ff="monospace">{s}</Table.Td>
                    <Table.Td ff="monospace">{fmt(c.epsOf(s), 3)}</Table.Td>
                    <Table.Td ff="monospace">{sweepGaps[i] !== null && sweepGaps[i] !== undefined
                      ? pct(sweepGaps[i]!) : (sweep.errs[i] ? "did not run" : "…")}</Table.Td>
                    <Table.Td>{sweepGaps[i] === null || sweepGaps[i] === undefined ? ""
                      : sweepGaps[i]! <= tol ? <Badge size="xs" color="teal" tt="none">yes</Badge>
                        : <Badge size="xs" color="red" tt="none">no</Badge>}</Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Wide>
          {!sweep.busy && (
            <Text size="sm">
              {win.edge === null
                ? `No stop keeps the gap within ${fmt(Number(tolPct), 3)} %: the reduced law lies outside its window on this range.`
                : `At ${fmt(Number(tolPct), 3)} % the reduced law holds up to ε = ${fmt(c.epsOf(win.edge), 3)} (slider stop ${win.edge}).  The edge is a slider stop, so it lies at or below the closed-form window.`}
            </Text>
          )}
        </>
      )}
    </Example>
  );
}

// ---- the chapter ---------------------------------------------------------------

export function FastSlowTool(): JSX.Element {
  const tanks = useCase("tanks");
  const equilibrium = useCase("equilibrium");
  const intermediate = useCase("intermediate");
  const runs: Readonly<Record<CaseStudyId, CaseRun>> = { tanks, equilibrium, intermediate };

  // ---- Example 1: the tanks ----
  const closed1 = linearGapMax(tanks.eps);
  const tauF = tanks.eps * TANKS.nSlow / TANKS.feed;
  const tauS = TANKS.nSlow / TANKS.feed;
  const tStar = tauS * tanks.eps * Math.log(1 / tanks.eps) / (1 - tanks.eps);
  const example1 = (
    <Example n={1} title="Largest gap of the two-tank reduction at the slider's ratio">
      <OriginMark of="engine" run={tanks.live}
        note="the tracer fraction leaving the plant in the full case and in the reduced case; the largest gap and its time" />
      <OriginMark of="assumption"
        note="holdups of 1000 mol and ε × 1000 mol, a feed of 1 mol/s: author-set in the case" />
      <OriginMark of="page"
        arithmetic="τ = n/F; ε^(1/(1−ε)); t* = τ_s ε ln(1/ε)/(1−ε); the gap read from the difference of the two engine curves" />
      {tanks.gap ? (
        <Rows tag="tanks" head={["quantity", "value", "source"]} rows={[
          ["ε = τ_f/τ_s", fmt(tanks.eps, 3), "slider"],
          ["τ_s, s", fmt(tauS, 4), "case"],
          ["τ_f = ε τ_s, s", fmt(tauF, 4), "chapter"],
          ["largest gap, full against reduced", fmt(tanks.gap.max, 4), "engine"],
          ["time of the largest gap, s (trajectory written every 10 s)", fmt(tanks.gap.tAtMax, 4), "engine"],
          ["closed form ε^(1/(1−ε))", fmt(closed1, 4), "chapter"],
          ["engine over closed form", fmt(tanks.gap.max / closed1, 4), "chapter"],
          ["closed-form time of the largest gap, s", fmt(tStar, 4), "chapter"],
        ]} />
      ) : WAIT}
      <Text size="sm">
        The engine's gap exceeds the closed form slightly: the driver hands the big tank's outlet to the small one
        once per step of 0.25 s, a staggered coupling that adds a delay of the order of one step to the lag, and the
        excess grows as ε falls because the step is then a larger fraction of τ_f.  Both gaps lie close to ε and
        grow with it.
      </Text>
    </Example>
  );

  // ---- Example 2: the fast equilibrium ----
  const est2 = equilibriumGapEstimate(equilibrium.eps);
  const lumped = KINETICS.k * KINETICS.K / (1 + KINETICS.K);
  const example2 = (
    <Example n={2} title="Shortfall of the pool law against the three-rate model">
      <OriginMark of="engine" run={equilibrium.live}
        note="the amount of C over the charge in the full case and in the reduced case" />
      <OriginMark of="assumption"
        note="k = 0.001 1/s and K = 4 declared in the case; the slider moves k_f and k_r together" />
      <OriginMark of="page"
        arithmetic="k K/(1+K); (K/(1+K))² ε; the gap read from the difference of the two engine curves" />
      {equilibrium.gap ? (
        <Rows tag="equilibrium" head={["quantity", "value", "source"]} rows={[
          ["ε = k/k_f", fmt(equilibrium.eps, 3), "slider"],
          ["lumped constant k K/(1+K), 1/s", fmt(lumped, 4), "chapter"],
          ["largest gap, full against reduced (fraction of the charge)", fmt(equilibrium.gap.max, 4), "engine"],
          ["first-order estimate (K/(1+K))² ε", fmt(est2, 4), "chapter"],
          ["engine over estimate", fmt(equilibrium.gap.max / est2, 4), "chapter"],
        ]} />
      ) : WAIT}
      <Text size="sm">
        The estimate neglects the decay of the pool during the layer, so it exceeds the engine's gap by a few percent
        at ε = 0.01 and approaches it as ε falls.  The reduced curve does not move with the slider: its lumped constant
        holds K, and K is held.
      </Text>
    </Example>
  );

  // ---- Example 3: the intermediate ----
  const closed3 = linearGapMax(intermediate.eps);
  const iMax = intermediate.full.result?.trajectory ? maxIntermediate(intermediate.full.result.trajectory) : null;
  const example3 = (
    <Example n={3} title="The gap against the amount of intermediate in transit">
      <OriginMark of="engine" run={intermediate.live}
        note="the amount of P over the charge in both cases, and the amount of I in the full case" />
      <OriginMark of="assumption" note="k_1 = 0.001 1/s declared in the case; the slider moves k_2" />
      <OriginMark of="page" arithmetic="ε^(1/(1−ε)); the largest n_I over the charge from the engine's column" />
      {intermediate.gap ? (
        <Rows tag="intermediate" head={["quantity", "value", "source"]} rows={[
          ["ε = k_1/k_2", fmt(intermediate.eps, 3), "slider"],
          ["largest gap in P, full against reduced (fraction of the charge)", fmt(intermediate.gap.max, 4), "engine"],
          ["largest amount of I over the charge, full case", iMax === null ? "…" : fmt(iMax, 4), "engine"],
          ["closed form ε^(1/(1−ε))", fmt(closed3, 4), "chapter"],
          ["gap over closed form", fmt(intermediate.gap.max / closed3, 4), "chapter"],
        ]} />
      ) : WAIT}
      <Text size="sm">
        In a closed vessel the P by which the reduced model leads is the I in transit, so the largest gap in P and the largest amount of I agree.
        The closed form is the one of the two tanks at the same ε: the two cases are one equation.
      </Text>
    </Example>
  );

  // ---- Example 5: the cost ----
  const costRow = (r: CaseRun): string[] => {
    const tEnd = declaredEndTime(r.c.full) ?? NaN;
    const explicit = Number.isFinite(tEnd) ? explicitStepsAtLeast(fastestRate(r.id, r.v), tEnd) : NaN;
    const sf = r.full.result ? acceptedSteps(r.full.result.log) : null;
    const sr = r.red.result ? acceptedSteps(r.red.result.log) : null;
    const fixed = r.id === "tanks" ? declaredFixedSteps(r.c.full) : null;
    return [
      `${CASE_LABEL[r.id]} (${valueLabel(r.c, r.v)})`,
      r.id === "tanks" ? `${fixed ?? "…"} fixed (both models)` : (sf === null ? "…" : String(sf)),
      r.id === "tanks" ? `${fixed ?? "…"} fixed` : (sr === null ? "…" : String(sr)),
      fmt(fastestRate(r.id, r.v), 4),
      Number.isFinite(explicit) ? String(explicit) : "…",
    ];
  };
  const example5 = (
    <Example n={5} title="Steps of the full and the reduced model, and the explicit bound">
      <OriginMark of="engine" run={intermediate.live}
        note="the accepted steps counted from the step history of each reactor run; the fixed step count of the tank cases is their declared endTime over deltaT" />
      <OriginMark of="page"
        arithmetic="N ≥ λ_fast t_end/2.785 with λ_fast the fastest decay rate of the full case at the slider's stop" />
      <Rows tag="cost"
        head={["case at its slider stop", "steps, full model", "steps, reduced model", "λ_fast, 1/s", "explicit RK4 steps, at least"]}
        rows={CASE_ORDER.map((k) => costRow(runs[k]))} />
      <Text size="sm">
        The adaptive integrator's count changes little with the fast constant while the explicit bound grows in
        proportion to it.  The tank cases hold a step of 0.25 s for both models, set by the staggered coupling rather
        than by the RK4 bound.
      </Text>
    </Example>
  );

  // ---- Section 7: the table of reduced laws ----
  const laws = (
    <Stack gap={8}>
      {SIMPLE_LAWS.map((l) => (
        <Box key={l.law} px="sm" py={6}
          style={{ borderLeft: "3px solid var(--mantine-color-default-border)", overflowWrap: "anywhere" }}>
          <Text size="sm" fw={600}><TexText text={l.law} /></Text>
          <Text size="sm"><Text span c="dimmed" size="xs">assumed settled · </Text><TexText text={l.slaved} /></Text>
          <Text size="sm"><Text span c="dimmed" size="xs">in the engine · </Text>
            <TexText text={l.where} />
            {l.tool && (
              <>{" "}<Text span component="a" href="#" c="accent" size="sm"
                onClick={(e) => { e.preventDefault(); openMethodToolAt(l.tool!, null); }}>
                Open the chapter.
              </Text></>
            )}
          </Text>
          <Text size="sm"><Text span c="dimmed" size="xs">limit · </Text><TexText text={l.price} /></Text>
        </Box>
      ))}
      <Text size="sm">{WINDOW_SENTENCE}</Text>
      <Text size="sm">
        <Text span component="a" href="#" c="accent" size="sm"
          onClick={(e) => { e.preventDefault(); openMethodToolAt("correlation-simplicity", chapterSlug(SISTER_STEP)); }}>
          The sister chapter on correlations
        </Text>{" "}
        argues that dimensional analysis alone does not explain the simplicity of engineering correlations and
        names the separation of scales as one mechanism; this chapter runs that mechanism on process models.
      </Text>
      <Text size="xs" c="dimmed">
        Not on this page: a cascade control loop (a fast inner loop slaved to a slow outer
        one).  Batch electrodialysis, where the film at the membrane races the emptying tank,
        is built in the engine: run tutorials/batch/electrodialysis/edbatch01_constant_current.
      </Text>
    </Stack>
  );

  const reducedLaw = (id: CaseStudyId): Piece => ({
    kind: "bench",
    node: (
      <Box data-reduced-law={id}>
        <Text size="xs" c="dimmed">Reduced law of this case</Text>
        <Tex src={REDUCED_LAW[id]} mode="display" />
      </Box>
    ),
  });

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const blocks: LessonBlock[] = [
    { id: "reduction", title: FAST_SLOW_STEPS[0]!.title,
      pieces: [bench(<CaseFigure r={tanks} />), { kind: "step", n: 1 }, { kind: "step", n: 2 },
        reducedLaw("tanks"), bench(example1)] },
    { id: "fast-equilibrium", title: FAST_SLOW_STEPS[2]!.title,
      pieces: [bench(<CaseFigure r={equilibrium} />), { kind: "step", n: 3 },
        reducedLaw("equilibrium"), bench(example2)] },
    { id: "intermediate", title: FAST_SLOW_STEPS[3]!.title,
      pieces: [bench(<CaseFigure r={intermediate} />), { kind: "step", n: 4 },
        reducedLaw("intermediate"), bench(example3)] },
    { id: "window", title: FAST_SLOW_STEPS[4]!.title,
      pieces: [{ kind: "step", n: 5 }, bench(<WindowExample runs={runs} n={4} />)] },
    { id: "cost", title: FAST_SLOW_STEPS[5]!.title,
      pieces: [{ kind: "step", n: 6 }, bench(example5)] },
    { id: "laws", title: FAST_SLOW_STEPS[6]!.title,
      pieces: [{ kind: "step", n: 7 }, bench(laws)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Separation of time scales: when a fast variable obeys a slow one",
    question: FAST_SLOW_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {tanks.gap
            ? `Two tanks at ε = ${fmt(tanks.eps, 3)}: largest gap between the full and the reduced outlet ${fmt(tanks.gap.max, 4)} of the step; closed form ${fmt(closed1, 4)}.`
            : "Two tanks: the engine is computing the full and the reduced model."}
        </Text>
        <OriginMark of="engine" run={tanks.live} />
      </Group>
    ),
    steps: FAST_SLOW_STEPS, quiz: FAST_SLOW_QUIZ, limits: FAST_SLOW_LIMITS,
    blocks,
  };
  return <LessonDocument tool="fast-and-slow" doc={doc} />;
}

export default FastSlowTool;
