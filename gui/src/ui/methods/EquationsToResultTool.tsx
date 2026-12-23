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

/*---------------------------------------------------------------------------*\
  EquationsToResultTool -- the chapter "From equations to a result", the entry
  chapter of the branch "Equations, measurements and numerical results" (tool id
  `equations-to-result`; BACKLOG C747, design docs/design/c747-entry-chapters.md
  P11), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: read the residual, the iteration, its order and its
  tolerance on the engine's own tables, and judge a result against a measurement.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Five live runs: the bubble-point
  routine (one unknown), the recycle loop of process03_recycle under Newton, under
  Wegstein and under direct substitution, and a copy of it with an iteration limit
  of one.  The rows, counts, verdict norms and the mass closure are the engine's,
  read from the logs and reports; every ratio, order and difference is the page's
  arithmetic, marked so.  The anchor row of step 7 is a recorded row of a case's
  expected file.  The three problems are arithmetic on their own statements.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, type DictOverride, type MethodRunState } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { tutorialByName } from "../../cases/tutorials.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { ChapterRefs } from "./ChapterRefs.js";
import { TexText } from "./lessonStep.js";
import { WEGSTEIN_OVERRIDES } from "./tearMath.js";
import {
  EQUATIONS_LIMITS, EQUATIONS_OPENING, EQUATIONS_PROBLEM, EQUATIONS_PROBLEMS, EQUATIONS_STEPS, EQUATIONS_VARIANTS,
} from "./equationsToResultLesson.js";
import {
  ANCHOR_CASE, BUBBLE_WITNESS, LOOP_WITNESS, MASS_REPORT, equationsFacts, impliedStep, solveCubic, solveFixed,
  solveMeasurement, type EquationsFacts, type LoopTable, type RunLogs,
} from "./equationsToResultFacts.js";

export const EQUATIONS_THEORY_LABEL = "sec:equations-to-result";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
export const g3 = sig(3), g4 = sig(4), g6 = sig(6);
const ex = (v: number | null | undefined, d = 3): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toExponential(d) : "—";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly DictOverride[] = [];
const SOLVER_DICT = "system/solverDict";
const DIRECT: DictOverride[] = [{ file: SOLVER_DICT, key: "recycleSolver", word: "directSubstitution" }];
const ONE_PASS: DictOverride[] = [{ file: SOLVER_DICT, key: "recycleMaxIter", value: 1 }];

function liveRun(busy: boolean, key: string, caseName: string, responds?: string[]): EngineRun {
  return { mode: "live", case: caseName, busy, runKey: key, ...(responds ? { responds } : {}) };
}

const logOf = (s: MethodRunState): string | null => s.result?.log ?? s.log ?? null;

// ---- the figure: residual against iteration, four traces on one log axis ---------------------

interface Trace { id: string; label: string; pts: { it: number; v: number }[]; dash: string; mark: "o" | "s" | "t" | "d" }

/** The traces the figure draws: the engine's residual of each table, by iteration. */
export function figureTraces(f: EquationsFacts): Trace[] {
  const t: Trace[] = [];
  if (f.scalar.rows.length) t.push({ id: "bubble", label: "bubble point, Newton, |f|", dash: "", mark: "o", pts: f.scalar.rows.map((r) => ({ it: r.it, v: Math.abs(r.f) })).filter((p) => p.v > 0) });
  const loop = (id: string, label: string, tb: LoopTable, dash: string, mark: Trace["mark"]): void => {
    if (tb.rows.length) t.push({ id, label, dash, mark, pts: tb.rows.map((r) => ({ it: r.it, v: r.norm })) });
  };
  loop("newton", "recycle, Newton, |r|", f.newton, "", "s");
  loop("wegstein", "recycle, Wegstein, |Δ tear|", f.wegstein, "6 3", "t");
  loop("direct", "recycle, direct substitution, |Δ tear|", f.direct, "2 3", "d");
  return t;
}

/** Residual norm against iteration, the engine's printed values, on a log axis. */
export function ConvergenceFigure({ f }: { f: EquationsFacts | null }): JSX.Element {
  const traces = f ? figureTraces(f) : [];
  const all = traces.flatMap((t) => t.pts.map((p) => p.v));
  const lo = all.length ? Math.floor(Math.log10(Math.min(...all))) : -12, hi = all.length ? Math.ceil(Math.log10(Math.max(...all))) : 1;
  const maxIt = Math.max(4, ...traces.flatMap((t) => t.pts.map((p) => p.it)));
  const W = 750, H = 300, L = 56, R = 240, T = 14, B = 40;
  const X = (it: number): number => L + (it / maxIt) * (W - L - R);
  const Y = (v: number): number => T + ((hi - Math.log10(v)) / Math.max(1, hi - lo)) * (H - T - B);
  const ticks: number[] = [];
  for (let e = lo; e <= hi; e += Math.max(1, Math.ceil((hi - lo) / 7))) ticks.push(e);
  const mk = (m: Trace["mark"], x: number, y: number): JSX.Element =>
    m === "o" ? <circle cx={x} cy={y} r={3.4} fill="none" stroke="currentColor" strokeWidth={1.4} />
      : m === "s" ? <rect x={x - 3.2} y={y - 3.2} width={6.4} height={6.4} fill="none" stroke="currentColor" strokeWidth={1.4} />
        : m === "t" ? <path d={`M${x},${y - 4} L${x + 4},${y + 3} L${x - 4},${y + 3} Z`} fill="none" stroke="currentColor" strokeWidth={1.4} />
          : <path d={`M${x},${y - 4} L${x + 4},${y} L${x},${y + 4} L${x - 4},${y} Z`} fill="none" stroke="currentColor" strokeWidth={1.4} />;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W, display: "block" }} role="img"
      aria-label="Residual norm against iteration number on a logarithmic axis for the bubble-point Newton iteration and for three solvers of the recycle loop">
      {ticks.map((e) => (
        <g key={e}>
          <line x1={L} x2={W - R} y1={Y(10 ** e)} y2={Y(10 ** e)} stroke="currentColor" strokeOpacity={0.15} />
          <text x={L - 6} y={Y(10 ** e) + 3.5} textAnchor="end" fontSize={10.5} fill="currentColor">1e{e}</text>
        </g>
      ))}
      {Array.from({ length: maxIt + 1 }, (_, i) => i).filter((i) => i % Math.max(1, Math.ceil(maxIt / 12)) === 0).map((i) => (
        <text key={i} x={X(i)} y={H - B + 16} textAnchor="middle" fontSize={10.5} fill="currentColor">{i}</text>
      ))}
      <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" fontSize={11} fill="currentColor">iteration</text>
      <text x={12} y={(T + H - B) / 2} fontSize={11} fill="currentColor" transform={`rotate(-90 12 ${(T + H - B) / 2})`} textAnchor="middle">residual norm</text>
      {traces.map((t, i) => (
        <g key={t.id} data-trace={t.id}>
          <polyline fill="none" stroke="currentColor" strokeWidth={1.4} strokeDasharray={t.dash || undefined}
            points={t.pts.map((p) => `${X(p.it)},${Y(p.v)}`).join(" ")} />
          {t.pts.map((p) => <g key={p.it}>{mk(t.mark, X(p.it), Y(p.v))}</g>)}
          <g transform={`translate(${W - R + 14},${T + 18 + i * 22})`}>
            <line x1={0} x2={22} y1={0} y2={0} stroke="currentColor" strokeWidth={1.4} strokeDasharray={t.dash || undefined} />
            {mk(t.mark, 11, 0)}
            <text x={28} y={4} fontSize={10.5} fill="currentColor">{t.label}</text>
          </g>
        </g>
      ))}
    </svg>
  );
}

// ---- tables ----------------------------------------------------------------------------------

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
    <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th>
  </Table.Tr></Table.Thead>
);

function Frame({ id, title, busy, runKey, caseName, arithmetic, children }: {
  id: string; title: string; busy: boolean; runKey: string; caseName: string; arithmetic: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving</Text></Group>}
      <OriginMark of="engine" run={liveRun(busy, `${id}:${runKey}`, caseName)}
        note="rows, counts, verdict norms and reports are the lines and files of the run" />
      <OriginMark of="page" arithmetic={arithmetic}
        note="every ratio, order and difference below is the page's arithmetic on the engine's numbers" />
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}

function ScalarCard({ f, busy }: { f: EquationsFacts | null; busy: boolean }): JSX.Element {
  const rows = f?.scalar.rows ?? [];
  return (
    <Frame id="scalar" title="Example 1. The residual of the bubble temperature, row by row (engine run)" busy={busy}
      runKey={`${rows.length}`} caseName={BUBBLE_WITNESS} arithmetic="none: the rows are printed by the engine">
      {rows.flatMap((r) => [
        <Row key={`T${r.it}`} what={`iteration ${r.it}: temperature`} value={g6(r.T)} unit="K" by="engine" />,
        <Row key={`f${r.it}`} what={`iteration ${r.it}: residual f(T)`} value={ex(r.f, 5)} unit="-" by="engine" />,
      ])}
      <Row what="iterations, as the engine states them" value={f?.scalar.iterations === null || !f ? "—" : String(f.scalar.iterations)} unit="-" by="engine" />
      <Row what="final residual, as the engine states it" value={ex(f?.scalar.finalAbs, 3)} unit="-" by="engine" />
    </Frame>
  );
}

function ImpliedCard({ f, busy }: { f: EquationsFacts | null; busy: boolean }): JSX.Element {
  const rows = f?.scalar.rows ?? [];
  return (
    <Frame id="implied" title="Example 2. The correction as the tangent's zero (engine run)" busy={busy}
      runKey={`${rows.length}`} caseName={BUBBLE_WITNESS} arithmetic="the correction −f / (df/dT) from the printed residual and slope, against the printed correction">
      <Row what="initial estimate of the temperature (iteration 0)" value={g6(rows[0]?.T)} unit="K" by="engine" />
      {rows.slice(0, -1).flatMap((r) => {
        const s = impliedStep(r);
        return [
          <Row key={`p${r.it}`} what={`iteration ${r.it}: correction printed`} value={ex(s.printed, 5)} unit="K" by="engine" />,
          <Row key={`i${r.it}`} what={`iteration ${r.it}: −f / (df/dT)`} value={ex(s.implied, 5)} unit="K" by="page" />,
        ];
      })}
      <Row what="answer: temperature of the last row" value={g6(rows.at(-1)?.T)} unit="K" by="engine" />
    </Frame>
  );
}

function LoopCard({ f, busy }: { f: EquationsFacts | null; busy: boolean }): JSX.Element {
  const one = (name: string, t: LoopTable | undefined, n: number | null | undefined): JSX.Element[] => [
    <Row key={`${name}n`} what={`${name}: iterations the verdict states`} value={n === null || n === undefined ? "—" : String(n)} unit="-" by="engine" />,
    <Row key={`${name}v`} what={`${name}: norm the verdict states`} value={ex(t?.converged?.norm, 3)} unit="-" by="engine" />,
    <Row key={`${name}h`} what={`${name}: header of the table`} value={t?.header ?? "—"} unit="" by="engine" />,
  ];
  return (
    <Frame id="loop" title="Example 3. One recycle loop under three solvers (engine runs)" busy={busy}
      runKey={`${f?.iterations.newton ?? "-"}`} caseName={LOOP_WITNESS} arithmetic="none: the counts and norms are the verdict lines">
      {one("Newton", f?.newton, f?.iterations.newton)}
      {one("Wegstein", f?.wegstein, f?.iterations.wegstein)}
      {one("direct substitution", f?.direct, f?.iterations.direct)}
    </Frame>
  );
}

function OrderCard({ f, busy }: { f: EquationsFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="order" title="Example 4. The order of convergence, from the printed values (engine runs)" busy={busy}
      runKey={`${f?.scalar.rows.length ?? "-"}`} caseName={BUBBLE_WITNESS}
      arithmetic="p = ln(e_{k+1}/e_k) / ln(e_k/e_{k-1}) on three successive printed residuals; the ratio of successive norms">
      {(f?.scalarOrders ?? []).map((p, i) => (
        <Row key={`s${i}`} what={`bubble point, Newton: order from rows ${i}, ${i + 1}, ${i + 2}`} value={g3(p)} unit="-" by="page" />
      ))}
      <Row what="recycle, Newton: order from the two printed rows and the verdict norm" value={g3(f?.newtonOrders[0])} unit="-" by="page" />
      {(f?.directRatios ?? []).slice(-3).map((q, i, a) => (
        <Row key={`d${i}`} what={`recycle, direct substitution: ratio of successive norms, ${i + 1} of the last ${a.length}`} value={g3(q)} unit="-" by="page" />
      ))}
      <Row what="recycle, direct substitution: order from the last three norms" value={g3(f?.directOrders.at(-1))} unit="-" by="page" />
    </Frame>
  );
}

function ToleranceCard({ f, busy }: { f: EquationsFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="tolerance" title="Example 5. The tolerance, the norm that met it, and the closure (engine run)" busy={busy}
      runKey={`${f?.iterations.newton ?? "-"}`} caseName={LOOP_WITNESS}
      arithmetic="the tolerance divided into the norm of the verdict line; the outlet over the feeds is the report's, not the page's">
      <Row what="tolerance the case declares for the loop (recycleTol)" value={ex(f?.recycleTol, 1)} unit="-" by="engine" />
      <Row what="norm of the verdict line, Newton" value={ex(f?.newton.converged?.norm, 3)} unit="-" by="engine" />
      <Row what="norm of the verdict line over the tolerance" value={g3(f && f.recycleTol && f.newton.converged ? f.newton.converged.norm / f.recycleTol : null)} unit="-" by="page" />
      <Row what="mass closure of the same run, the engine's report" value={g6(f?.massClosurePct)} unit="%" by="engine" />
    </Frame>
  );
}

function FailCard({ f, state }: { f: EquationsFacts | null; state: MethodRunState }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="failed">
      <Title order={5}>Example 6. The same loop with an iteration limit of one (live damaged copy)</Title>
      <OriginMark of="engine" run={liveRun(state.busy, "failed", LOOP_WITNESS, ["damaged copy"])}
        note="the sentence below is what the engine printed on a copy of the case whose iteration limit is one" />
      <Text size="xs" ff="monospace" data-failed-text="" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
        {f?.failedSentence ?? (state.busy ? "running the damaged copy" : "the run printed no sentence of non-convergence")}
      </Text>
    </Box>
  );
}

function AnchorCard({ f }: { f: EquationsFacts | null }): JSX.Element {
  const a = f?.anchor ?? null;
  return (
    <Box p="xs" style={CARD} data-card="anchor">
      <Title order={5}>Example 7. A result against a published value (recorded rows of {ANCHOR_CASE.replace("tutorials/", "")})</Title>
      <OriginMark of="engine" run={{ mode: "recorded", case: ANCHOR_CASE.replace("tutorials/", ""), commit: "2d3445dcf6" } as EngineRun}
        note="the engine's value, the published value and the tolerance are the stored results of the case" />
      <OriginMark of="page" arithmetic="(engine − published) / published; its size in units of the declared tolerance" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="anchor">{HEAD}<Table.Tbody>
          <Row what="published value of the undissociated boric acid, seawater at pH 8.2" value={g6(a?.row.published)} unit="mol/kg" by="engine" />
          <Row what="value the engine printed" value={g6(a?.row.engine)} unit="mol/kg" by="engine" />
          <Row what="tolerance the case declares for the row (relative)" value={g3(a?.row.tolerance)} unit="-" by="engine" />
          <Row what="relative difference" value={g3(a?.judged.delta)} unit="-" by="page" />
          <Row what="difference over the tolerance" value={g3(a?.judged.inTolerances)} unit="-" by="page" />
        </Table.Tbody></Table>
      </Box>
    </Box>
  );
}

function VariantsTable(): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="variants">
      <OriginMark of="page" note="the division and the remark on each variant are the page's, written from the chapter" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="variants" style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr><Table.Th>variant</Table.Th><Table.Th>what it adds</Table.Th><Table.Th>chapter</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {EQUATIONS_VARIANTS.map((v) => (
              <Table.Tr key={v.id} data-variant={v.id}>
                <Table.Td style={{ verticalAlign: "top" }}>{v.variant}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}><TexText text={v.changes} /></Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}><ChapterRefs refs={v.chapters.map((id) => ({ id }))} otherwise={v.where} /></Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the problems -----------------------------------------------------------------------------

const f1 = (v: number): string => v.toFixed(1);
const f4 = (v: number): string => v.toFixed(4);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const Q = EQUATIONS_PROBLEM;
  const c = solveCubic(), x = solveFixed(), m = solveMeasurement();
  return {
    1: {
      lines: [
        `F(x) = x³ − ${Q.cubic.a}x − ${Q.cubic.b}, F'(x) = 3x² − ${Q.cubic.a}; the correction is −F / F'.`,
        ...c.rows.map((r) => `k = ${r.k}: x = ${f4(r.x)}, F = ${ex(r.f, 3)}, correction ${ex(r.dx, 3)}.`),
        `The root, to many steps, is ${f4(c.root)}; the errors of x₀ to x₃ are ${c.errors.map((e) => ex(e, 2)).join(", ")}.`,
        `The orders from successive triples of errors are ${c.orders.map((p) => g3(p)).join(" and ")}: close to two, and the number of correct digits roughly doubles at each step.`,
      ],
      error: "Taking the first step as a measure of the order: the estimate needs three successive errors near the answer, and the first rows are not yet asymptotic.",
    },
    2: {
      lines: [
        `The map G(x) = cos x has slope −sin x; at the answer x* = ${f4(x.root)} its magnitude is ${f4(x.factor)}.`,
        `The error shrinks by about that factor per iteration; from an initial error of ${f4(Math.abs(Q.fixed.x0 - x.root))} to ${Q.fixed.tol} needs ln(${Q.fixed.tol} / e₀) / ln(${f4(x.factor)}) = ${x.predicted} iterations.`,
        `Running the iteration gives ${x.counted} iterations: the prediction agrees to within a few, because the factor holds near the answer and the first steps have a different one.`,
      ],
      error: "Expecting convergence in general from x = G(x): the slope of G at the answer must have magnitude below one, and here it does.",
    },
    3: {
      lines: [
        `Difference: ${f1(m.diff)} kPa, that is ${g3(m.z)} uncertainties: ${Math.abs(m.z) < 2 ? "inside" : "outside"} two uncertainties.`,
        `The uncertainty of the pressure corresponds to ${g3(m.uT)} K of temperature at the slope of ${EQUATIONS_PROBLEM.meas.slope} kPa/K.`,
        `The tolerance of ${EQUATIONS_PROBLEM.meas.tolT} K is about ${Math.round(m.ratio / 1000) * 1000} times smaller than that: iterations beyond a tolerance near a hundredth of a kelvin add digits that no measurement supports.`,
      ],
      error: "Reading a small residual as a small error against the data: the residual measures the equations, the uncertainty measures the data.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed={<>the statements are exercises on invented states; the residuals are the stated formulas</>}
        arithmetic="the iteration, the order and the comparison of the steps above, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {EQUATIONS_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement=""><TexText text={p.statement} /></Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {sol[p.n]!.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Where it goes wrong. {sol[p.n]!.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

// ---- the chapter ----------------------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function equationsBlocks(parts: {
  scalar: React.ReactNode; implied: React.ReactNode; loop: React.ReactNode; order: React.ReactNode;
  tolerance: React.ReactNode; failed: React.ReactNode; anchor: React.ReactNode; variants: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: EQUATIONS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("residual", 1, bench(parts.scalar)),
    section("iteration", 2, bench(parts.implied)),
    section("methods", 3, bench(parts.loop)),
    section("order", 4, bench(parts.order)),
    section("tolerance", 5, bench(parts.tolerance)),
    section("start", 6, bench(parts.failed)),
    section("measurement", 7, bench(parts.anchor)),
    section("variants", 8, bench(parts.variants)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export function EquationsToResultTool({ results }: { results?: Partial<Record<"bubble" | "newton" | "wegstein" | "direct" | "failed", RunResult | null>> } = {}): JSX.Element {
  const live = results === undefined;
  const bubble = useMethodRun(live ? BUBBLE_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const newton = useMethodRun(live ? LOOP_WITNESS : null, NO_OVERRIDES, "newton", "choupoSolve");
  const wegstein = useMethodRun(live ? LOOP_WITNESS : null, WEGSTEIN_OVERRIDES, "wegstein", "choupoSolve");
  const direct = useMethodRun(live ? LOOP_WITNESS : null, DIRECT, "direct", "choupoSolve");
  const failed = useMethodRun(live ? LOOP_WITNESS : null, ONE_PASS, "one-pass", "choupoSolve", { failure: "a copy whose iteration limit is one stops without a result" });
  const busy = live && (bubble.busy || newton.busy || wegstein.busy || direct.busy);
  const logs: RunLogs = {
    bubble: live ? logOf(bubble) : results?.bubble?.log, newton: live ? logOf(newton) : results?.newton?.log,
    wegstein: live ? logOf(wegstein) : results?.wegstein?.log, direct: live ? logOf(direct) : results?.direct?.log,
    failed: live ? logOf(failed) : results?.failed?.log,
    massReport: (live ? newton.result : results?.newton)?.reportFiles?.[MASS_REPORT],
    solverDict: tutorialByName(LOOP_WITNESS)?.files.rawFiles?.[SOLVER_DICT],
  };
  const f = equationsFacts(logs);
  const fOrNull = f.scalar.rows.length || f.newton.rows.length ? f : null;
  const state = live ? failed : ({ busy: false, result: null, err: null, log: null } as MethodRunState);

  const figure = (
    <Stack gap="xs" data-card="equations-figure" data-figure-bench="">
      <ConvergenceFigure f={fOrNull} />
      <Group gap={8} wrap="wrap">
        <Text size="xs" c="dimmed" data-figure-caption="">
          Residual norm against iteration number, on a logarithmic axis, for the bubble-point iteration and for the three
          solvers of the recycle loop.  Each point is a row the engine printed.
        </Text>
        <OriginMark of="engine" run={liveRun(busy, `figure:${f.scalar.rows.length}`, LOOP_WITNESS)} />
      </Group>
      {live && newton.err && <Text size="xs" c="red" ff="monospace">{newton.err}</Text>}
    </Stack>
  );

  const doc: LessonDoc = {
    form: "handbook",
    title: "From equations to a result",
    question: EQUATIONS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Bubble point reached in {f.scalar.iterations ?? "—"} iterations to a residual of {ex(f.scalar.finalAbs, 2)}; the
          recycle loop reached its tolerance in {f.iterations.newton ?? "—"} Newton iterations, {f.iterations.wegstein ?? "—"} of
          Wegstein and {f.iterations.direct ?? "—"} of direct substitution.
        </Text>
        <OriginMark of="engine" run={liveRun(busy, `open:${f.iterations.newton ?? "-"}`, LOOP_WITNESS)} />
      </Group>
    ),
    steps: EQUATIONS_STEPS,
    quiz: [],
    limits: EQUATIONS_LIMITS,
    blocks: equationsBlocks({
      scalar: <Stack gap="xs">{figure}<ScalarCard f={fOrNull} busy={busy} /></Stack>,
      implied: <ImpliedCard f={fOrNull} busy={busy} />,
      loop: <LoopCard f={fOrNull} busy={busy} />,
      order: <OrderCard f={fOrNull} busy={busy} />,
      tolerance: <ToleranceCard f={fOrNull} busy={busy} />,
      failed: <FailCard f={fOrNull} state={state} />,
      anchor: <AnchorCard f={f} />,
      variants: <VariantsTable />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="equations-to-result" doc={doc} />;
}

export default EquationsToResultTool;
