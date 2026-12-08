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
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  LinearAlgebraTool -- the chapter "Linear algebra of the Newton step"
  (DEV.md 4c C463; handbook form, C535).

  Eight sections, each titled by its quantity or method: the Newton step and
  the Jacobian system, LU factorisation, pivoting, the condition number,
  block-tridiagonal structure, quadratic forms and definiteness, eigenvalues
  and pivots in n variables, steepest descent and conjugate gradient.  Each
  opens with its figure (LinearAlgebraFigures), then the relation with its
  derivation, the sketches (LinearAlgebraDiagrams) and one worked example.

  EVERYTHING DRAWN IS THE CHAPTER'S OWN ARITHMETIC (linearAlgebraMath) on
  tables the chapter declares; the engine appears as the file and line cited
  in each section's note, each held by tests/linearAlgebraLesson.test.ts.
\*---------------------------------------------------------------------------*/

import { Box, Paper, Stack, Text, Title } from "@mantine/core";

import { Tex, TexText } from "./lessonStep.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import {
  CG3_STEPS, CG_STEPS, LA_GLOSSARY, LA_INTRO_DIAGRAMS, LA_LIMITS, LA_OPENING, LA_QUIZ, LA_STEPS,
  LA_STEP_DIAGRAMS, PIVOT_BAD, PIVOT_DIGITS, PIVOT_EPS, PIVOT_GOOD, SD_KAPPA, SD_START, SD_STEPS,
  STRUCT_BLOCK, STRUCT_DENSE, STRUCT_N, STRUCT_NV, W1000, WOBBLE_COND, WOBBLE_T,
} from "./linearAlgebraLesson.js";
import { LA_DIAGRAM_VIEWS } from "./LinearAlgebraDiagrams.js";
import {
  BowlFigure, CgFigure, EliminationFigure, FanFigure, PositiveMeansFigure, NewtonFigure, PivotFigure, StructureFigure,
  WobbleFigure,
} from "./LinearAlgebraFigures.js";
import {
  BfgsLearnsBowl, BowlSaddleRidgeContours, FogHillside, HessianBridge, HorseSaddle, JacobianGridBand,
  JacobianGridMurphree, LookAround, MountainPassWalker, NarrowWideValley, NewtonTangent1D, PretendBowlOverSaddle,
} from "./LinearAlgebraPlainFigures.js";
import {
  A_ALL_POSITIVE, A_NEGATIVE_ENTRIES, EX_A, EX_B, NEWTON_F, eigSym, fanMatrix, luFactor, luSolve, minStep1D,
  newton1D, newtonStep, norm, pivotTruth, rise, sdBound, symPivots, wobble, type Mat, type Vec,
} from "./linearAlgebraMath.js";

const BORDER = "var(--mantine-color-default-border)";

/** Four significant digits, no trailing zeros. */
const g4 = (v: number): string => (Math.abs(v) < 1e-12 ? "0" : String(Number(v.toPrecision(4))));
const e1 = (x: number): string => x.toExponential(1).replace("e+", "e");
const bmat = (M: Mat): string =>
  String.raw`\begin{bmatrix}` + M.map((r) => r.map(g4).join(" & ")).join(String.raw` \\ `) + String.raw`\end{bmatrix}`;
const bvec = (v: Vec): string => bmat(v.map((x) => [x]));

const FigureFrame = ({ title, note, children }: {
  title: string; note: string; children: JSX.Element;
}): JSX.Element => (
  <Stack gap={6} style={{ borderLeft: `3px solid ${BORDER}`, paddingLeft: 12 }}>
    <OriginMark of={["page", "assumption"]} note={`${note}; the controls set the entries of the tables and the digits kept`} />
    <Title order={5}>{title}</Title>
    {children}
  </Stack>
);

const diagrams = (ids: readonly string[]): JSX.Element => (
  <Box style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
    <OriginMark of="page" note="a sketch drawn from SVG primitives; its numbers are this chapter's arithmetic" />
    {ids.map((id) => { const V = LA_DIAGRAM_VIEWS[id]!; return <V key={id} />; })}
  </Box>);

/** A worked example: headed "Example n", standing in the section where its quantity is defined. */
function Example({ n, title, children, arithmetic }: {
  n?: number; title: string; children: React.ReactNode; arithmetic: string;
}): JSX.Element {
  return (
    <Box p="xs" data-example={n ?? "by-hand"} style={{ border: `1px solid ${BORDER}`, borderRadius: 6 }}>
      <Title order={5}>{n === undefined ? "Worked by hand." : `Example ${n}.`} {title}</Title>
      <Stack gap="xs" mt={4}>{children}</Stack>
      <OriginMark of="page" arithmetic={arithmetic} note="evaluated by this chapter's arithmetic (linearAlgebraMath), not by an engine run" />
    </Box>
  );
}

// ---- the examples: each evaluates the chapter's arithmetic -----------------------

const NEWTON_GUESS: Vec = [2.4, 0.5];

function Example1(): JSX.Element {
  const s = newtonStep(NEWTON_GUESS);
  return (
    <Example n={1} title="One Newton step on a circle and a hyperbola"
      arithmetic="F = (x² + y² − 4, xy − 1); J = [[2x, 2y], [y, x]]; J Δx = −F solved by LU with row interchanges">
      <Text size="sm">
        At the guess (2.4, 0.5), F = ({g4(s.F[0]!)}, {g4(s.F[1]!)}), so the system J Δx = −F is
      </Text>
      <Tex mode="display" src={`${bmat(s.J)}\\,\\Delta x = ${bvec(s.F.map((v) => -v))}`} />
      <Text size="sm">
        Its solution is Δx = ({g4(s.dx[0]!)}, {g4(s.dx[1]!)}), the next iterate ({g4(s.next[0]!)}, {g4(s.next[1]!)}),
        and the residual norm falls from {g4(norm(NEWTON_F(NEWTON_GUESS)))} to {g4(norm(NEWTON_F(s.next)))}.
      </Text>
    </Example>
  );
}

function Example2(): JSX.Element {
  const f = luFactor(EX_A, false);
  const x = luSolve(f, EX_B);
  return (
    <Example n={2} title="Factorisation of a 3 × 3 table and a solve with the stored factors"
      arithmetic="Gaussian elimination without interchanges on the table below; operation counts from the loops of the chapter">
      <Tex mode="display" src={`A = ${bmat(EX_A)} = ${bmat(f.L)}\\,${bmat(f.U)}`} />
      <Text size="sm">
        The multipliers 2, 4 and 3 are the sub-diagonal entries of L. For b = ({EX_B.join(", ")}) the passes
        L y = b and U x = y give x = ({x.map(g4).join(", ")}) without a second elimination. For n = 1000 the
        factorisation costs {e1(W1000.factor)} operations and each further solve {e1(W1000.solve)}.
      </Text>
    </Example>
  );
}

function Example3(): JSX.Element {
  const truth = pivotTruth(PIVOT_EPS);
  return (
    <Example n={3} title="Elimination with and without the interchange on six significant digits"
      arithmetic="each operation rounded to six significant digits; ε = 1e-7">
      <Text size="sm">
        The pair ε x₁ + x₂ = 1, x₁ + x₂ = 2 with ε = {PIVOT_EPS.toExponential(0)} has the exact solution
        x₁ = {g4(truth[0]!)}, x₂ = {g4(truth[1]!)}. With {PIVOT_DIGITS} significant digits:
      </Text>
      <Box component="ul" style={{ margin: 0, paddingLeft: 18 }}>
        <li><Text size="sm">As written: multiplier {g4(PIVOT_BAD.mult)}, u₂₂ = {g4(PIVOT_BAD.u22)}, x₂ = {g4(PIVOT_BAD.x2)}, x₁ = {g4(PIVOT_BAD.x1)}.</Text></li>
        <li><Text size="sm">Rows interchanged: multiplier {g4(PIVOT_GOOD.mult)}, u₂₂ = {g4(PIVOT_GOOD.u22)}, x₂ = {g4(PIVOT_GOOD.x2)}, x₁ = {g4(PIVOT_GOOD.x1)}.</Text></li>
      </Box>
    </Example>
  );
}

function Example4(): JSX.Element {
  const w = wobble(WOBBLE_T, 0.001);
  return (
    <Example n={4} title="Amplification of a perturbation of the right-hand side"
      arithmetic="two-norm condition number of [[1, 1], [1, 1 + t]] from A'A; the system solved by LU for b = A(1, 1) + (0, e)">
      <Text size="sm">
        For t = {WOBBLE_T} the condition number is κ = {g4(WOBBLE_COND)}. A perturbation e = 0.001 of b₂ moves
        the solution from (1, 1) to ({g4(w.x[0]!)}, {g4(w.x[1]!)}). The relative change of b is {e1(w.relB)}, that
        of x is {g4(w.relX)}, an amplification of {g4(w.amp)} against the bound κ = {g4(WOBBLE_COND)}; about
        {" "}{g4(Math.log10(WOBBLE_COND))} digits of the right-hand side are lost.
      </Text>
    </Example>
  );
}

function Example5(): JSX.Element {
  return (
    <Example n={5} title={`Work of the block and the dense solve for ${STRUCT_N} trays of ${STRUCT_NV} unknowns`}
      arithmetic="operation counts of the block-Thomas and dense loops of this chapter, for the same synthetic block-tridiagonal system">
      <Text size="sm">
        With n = N n_v = {STRUCT_N * STRUCT_NV} unknowns the dense solve counts {e1(STRUCT_DENSE)} operations
        and the block solve {e1(STRUCT_BLOCK)}, a ratio of {g4(STRUCT_DENSE / STRUCT_BLOCK)}. Doubling N doubles the block work and multiplies the dense work by about eight.
      </Text>
    </Example>
  );
}

function Example6(): JSX.Element {
  const e1v = eigSym(A_ALL_POSITIVE).values, e2v = eigSym(A_NEGATIVE_ENTRIES).values;
  return (
    <Example n={6} title="Two tables: the signs of the entries and the sign of x'Ax"
      arithmetic="x'Ax at x = (1, −1); eigenvalues by Jacobi rotations">
      <Tex mode="display" src={`A_1 = ${bmat(A_ALL_POSITIVE)},\\; x'A_1x = ${rise(A_ALL_POSITIVE, [1, -1])}; \\qquad A_2 = ${bmat(A_NEGATIVE_ENTRIES)},\\; x'A_2x = ${rise(A_NEGATIVE_ENTRIES, [1, -1])}`} />
      <Text size="sm">
        The eigenvalues of A₁ are {e1v.map(g4).join(" and ")} (indefinite: a saddle); those of A₂ are
        {" "}{e2v.map(g4).join(" and ")} (positive definite: a bowl). The entries of A₁ are all positive and
        those of A₂ are not.
      </Text>
    </Example>
  );
}

function Example7(): JSX.Element {
  const rows = [1, 2, 2.5].map((c) => {
    const A = fanMatrix(3, c);
    return { c, ev: eigSym(A).values, piv: symPivots(A) };
  });
  return (
    <Example n={7} title="Eigenvalues and pivots of the 3 × 3 table as the coupling grows"
      arithmetic="eigenvalues by Jacobi rotations; pivots of the elimination without interchanges">
      <Box style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr>{["c", "eigenvalues", "pivots", "verdict"].map((h) => (
            <th key={h} style={{ textAlign: "left", padding: "2px 12px 2px 0", borderBottom: `1px solid ${BORDER}` }}>{h}</th>))}</tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.c}>
              <td style={{ padding: "2px 12px 2px 0" }}>{r.c}</td>
              <td style={{ padding: "2px 12px 2px 0" }}>{r.ev.map(g4).join(", ")}</td>
              <td style={{ padding: "2px 12px 2px 0" }}>{r.piv.map((d) => g4(d)).join(", ")}</td>
              <td style={{ padding: "2px 0" }}>{r.ev[0]! > 1e-9 ? "positive definite" : Math.abs(r.ev[0]!) <= 1e-9 ? "semi-definite" : "indefinite"}</td>
            </tr>))}</tbody>
        </table>
      </Box>
      <Text size="sm">
        The determinant 24 − 6c² is the product of the eigenvalues and of the pivots: it is 18 at c = 1, zero
        at c = 2 and −13.5 at c = 2.5.
      </Text>
    </Example>
  );
}

function Example8(): JSX.Element {
  return (
    <Example n={8} title="Steps of steepest descent and of conjugate gradient on a 2 × 2 bowl"
      arithmetic="exact line search; conjugate gradient with the Fletcher-Reeves weight; residual tolerance 1e-8">
      <Text size="sm">
        For κ = {SD_KAPPA} and the start ({SD_START.join(", ")}), steepest descent takes {SD_STEPS} steps and
        conjugate gradient {CG_STEPS}. On the 3 × 3 table [[4, 1, 0.5], [1, 3, 0.25], [0.5, 0.25, 2]] conjugate
        gradient takes {CG3_STEPS}. The worst-case contraction (κ − 1)/(κ + 1) of the energy-norm error is
        {" "}{g4(sdBound(SD_KAPPA))} per step of steepest descent at κ = {SD_KAPPA}.
      </Text>
    </Example>
  );
}


// ---- the plain-words parts (C652) ---------------------------------------------------

/** One paragraph of plain prose; its picture follows it. */
const P = ({ children }: { children: React.ReactNode }): JSX.Element => <Text size="sm">{children}</Text>;

/** The four sentences that can be repeated in an exam: Jacobian and Hessian. */
export const BOX_JACOBIAN_HESSIAN: readonly string[] = [
  "The Jacobian is the slope when there are many equations: it says how each equation reacts to each unknown.",
  "The Hessian is the curvature: it says how far to step, not which way.",
  "The Hessian is the Jacobian of the gradient.",
  "Positive definite means the bowl has a bottom: Newton goes down, not over a saddle.",
];
/** The four sentences of the question "is forcing positive definite cheating?". */
export const BOX_CHEATING: readonly string[] = [
  "The gradient says where to go; the Hessian says how far.",
  "On the way the ground is pretended to be a bowl so that the walk never climbs: this is not cheating.",
  "At the end the real ground is examined, to check that the point is really the bottom.",
  "Choupo does not do the last check yet: item C653.",
];

function FourSentences({ id, title, lines }: { id: string; title: string; lines: readonly string[] }): JSX.Element {
  return (
    <Paper withBorder p="sm" data-four-sentences={id}>
      <Text size="xs" fw={700} c="dimmed" tt="uppercase">{title}</Text>
      <Box component="ul" mt={4} style={{ margin: 0, paddingLeft: 18 }}>
        {lines.map((l) => <li key={l}><Text size="sm">{l}</Text></li>)}
      </Box>
    </Paper>
  );
}

/** A symbol list under a formula of the plain-words part: every symbol named. */
function Where({ items }: { items: readonly { sym: string; means: string }[] }): JSX.Element {
  return (
    <Box component="dl" style={{ display: "grid", gridTemplateColumns: "minmax(60px, 120px) 1fr", gap: "2px 12px", margin: 0 }}>
      <Text size="xs" c="dimmed" style={{ gridColumn: "1 / -1" }}>where</Text>
      {items.map((w) => (
        <Box key={w.sym} style={{ display: "contents" }}>
          <Box component="dt"><Tex mode="inline" src={w.sym} /></Box>
          <Box component="dd" style={{ margin: 0 }}><Text size="sm">{w.means}</Text></Box>
        </Box>))}
    </Box>
  );
}

const NEWTON_1D = newton1D((x) => x * x - 2, (x) => 2 * x, 2, 3);
const f5 = (v: number): string => String(Number(v.toPrecision(5)));

function Newton1DExample(): JSX.Element {
  return (
    <Example title="Newton on f(x) = x² − 2 from x = 2, by hand"
      arithmetic="x_new = x − f/f' with f = x² − 2 and f' = 2x, three iterations">
      <Box style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", fontSize: 13 }}>
          <thead><tr>{["x", "f(x)", "f'(x)", "x − f/f'"].map((h) => (
            <th key={h} style={{ textAlign: "left", padding: "2px 12px 2px 0", borderBottom: `1px solid ${BORDER}` }}>{h}</th>))}</tr></thead>
          <tbody>{NEWTON_1D.map((r, i) => (
            <tr key={i}>{[r.x, r.f, r.df, r.next].map((v, j) => (
              <td key={j} style={{ padding: "2px 12px 2px 0" }}>{f5(v)}</td>))}</tr>))}</tbody>
        </table>
      </Box>
      <Text size="sm">
        The root is √2 = 1.41421. The error is 0.586 at x = 2, then 0.0858, 0.00245 and 0.0000021: the number
        of correct digits roughly doubles at each step, which is the quadratic convergence of the section below.
      </Text>
    </Example>
  );
}

const SLOPE_1D = 2;
const NARROW_CURV = 10;
const WIDE_CURV = 1;

function Minimum1DExample(): JSX.Element {
  const dn = minStep1D(SLOPE_1D, NARROW_CURV), dw = minStep1D(SLOPE_1D, WIDE_CURV);
  return (
    <Example title="The same slope in a narrow and in a wide valley"
      arithmetic="g'(2) = 2 in both; g'' = 10 (narrow) and 1 (wide); step = −g'/g''">
      <Text size="sm">
        At x = 2 both valleys have the slope g′ = {SLOPE_1D}: down is to the left in both. The narrow valley
        has the curvature g″ = {NARROW_CURV}, so its step is {SLOPE_1D}/{NARROW_CURV} = {g4(-dn)} to the left and
        its bottom is at x = {g4(2 + dn)}. The wide valley has g″ = {WIDE_CURV}, so its step is
        {" "}{SLOPE_1D}/{WIDE_CURV} = {g4(-dw)} to the left and its bottom is at x = {g4(2 + dw)}. The slope gives
        the direction; the curvature gives the length.
      </Text>
    </Example>
  );
}

/** "The tricks nobody tells you": one row per device. */
interface Trick { name: string; what: string; why: string; hides: string; log: string }

function TricksTable({ rows, id }: { rows: readonly Trick[]; id: string }): JSX.Element {
  const th = { textAlign: "left" as const, padding: "2px 10px 2px 0", borderBottom: `1px solid ${BORDER}`, verticalAlign: "top" as const };
  const td = { padding: "6px 10px 6px 0", verticalAlign: "top" as const, borderBottom: `1px solid ${BORDER}` };
  return (
    <Box style={{ overflowX: "auto" }} data-tricks={id}>
      <table style={{ borderCollapse: "collapse", fontSize: 13, minWidth: 720 }}>
        <thead><tr>{["Device", "In one sentence", "Why it is needed", "What it can hide", "The log line that announces it"].map((h) => (
          <th key={h} style={th}>{h}</th>))}</tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.name}>
            <td style={{ ...td, fontWeight: 700 }}>{r.name}</td><td style={td}>{r.what}</td>
            <td style={td}>{r.why}</td><td style={td}>{r.hides}</td><td style={td}>{r.log}</td>
          </tr>))}</tbody>
      </table>
    </Box>
  );
}

const TRICKS_NEWTON: readonly Trick[] = [
  { name: "Line search (Armijo)",
    what: "The full Newton step is shortened by a factor α until the residual norm falls by a set fraction of what the linear model predicted (c1 = 1e-4).",
    why: "Far from a root the linear model is wrong and the full step can overshoot and increase the residual.",
    hides: "A very small α means the model was poor there: the solve may be crawling toward a root it will not reach.",
    log: "Announced in no log line today: α is a column of every iteration's record (NewtonND.cpp:1146); the constant c1 is at NewtonND.cpp:961." },
  { name: "Levenberg-Marquardt fallback",
    what: "When the line search fails, the step is recomputed from (JᵀJ + μI) d = −JᵀF with μ raised tenfold until the residual falls.",
    why: "Adding μI makes the matrix positive definite and the step a descent step, even where J is nearly singular.",
    hides: "A step that is partly steepest descent is slow, and it can reach a point that is not a root (JᵀF = 0 with F ≠ 0).",
    log: "\"the Armijo line search exhausted and a Levenberg-Marquardt step on the same Jacobian was taken in its place (NDOptions::globalisation = armijo; counted in NDResult::lmSteps)\" (NewtonND.cpp:1057-1060)." },
  { name: "Step damped to the floor",
    what: "When no trial step reduces the residual, the step is taken anyway at the smallest α allowed (minAlpha = 1e-4) and counted.",
    why: "A lone bad step can be followed by good ones, so the iteration is not stopped at the first failure.",
    hides: "Many such steps in a row is a stall; the solve stops not converged after its allowance of 25 (NewtonND.H:246).",
    log: "\"the line search EXHAUSTED without a step that reduces the residual: the step is taken damped to the floor (alpha ~ minAlpha) and COUNTED; ...\" (NewtonND.cpp:1125); the floor is NewtonND.H:234." },
  { name: "Bounds and step cap",
    what: "A declared lower and upper bound on each unknown, and a cap on the step, cut the Newton step so that an iterate stays inside the box.",
    why: "A flow, a mole fraction or an absolute temperature is meaningless outside its range, and the models fail there.",
    hides: "A step pinned to a bound is no longer the Newton step: the answer can sit on a bound that the equations alone would not choose.",
    log: "Announced in no log line today: the cut steps are counted in the result as boundedSteps (NewtonND.cpp:739); the cutting is NewtonND.cpp:528." },
  { name: "Scaling the unknowns (typX)",
    what: "A declared typical size of each unknown replaces the absolute floor of 1 in the finite-difference step of that unknown.",
    why: "An unknown of order 1e-6 and one of order 1e6 need different probe sizes to give a derivative worth using.",
    hides: "With nothing declared the floor is 1, which is a wrong scale for an unknown that is always small.",
    log: "Announced in no log line today; the rule is described at NewtonND.cpp:153-171 and the declaration at NewtonND.H:300-304." },
  { name: "Finite-difference step",
    what: "Each column of J is measured by moving one unknown by h = fdStep × max(|x|, 1), with fdStep = 1e-7, and reading both sides (central difference).",
    why: "The residuals are computed by models with no formula for their derivatives.",
    hides: "Noise in a residual is divided by h and enters J as error; a step too small or too large degrades J without any message.",
    log: "Announced in no log line today; the default fdStep is NewtonND.H:232 and the rule NewtonND.cpp:153-171." },
  { name: "Starting point",
    what: "Newton's method converges to a root near the point it starts from; the start is whatever the case or the caller supplies.",
    why: "Finding a root of many nonlinear equations from nothing is impossible: a method needs a point to start from.",
    hides: "A different start can end at another root, or at none; a converged answer does not say that it is the only one.",
    log: "No log line announcing the start was found; we do this and it is not yet explained simply here." },
  { name: "What \"converged\" means",
    what: "The solve is converged when the two-norm of the residual vector F is below the tolerance 1e-8 (NewtonND.H:230); the size of the last step is not tested.",
    why: "The residual is the quantity the equations ask to be zero.",
    hides: "The norm adds numbers of different units; an equation in large units can hide one in small units, and a small residual with a large J still allows a large error in x.",
    log: "The test is NewtonND.cpp:748 and the result carries converged = true (NewtonND.cpp:1157). Failure: \"the Newton solve STOPPED NOT converged: <cause>.  The caller received the last good iterate.\" (NewtonND.cpp:497) and, for a stall, \"STALLED: the best |F| fell only from ...\" (NewtonND.cpp:758)." },
];

const TRICKS_HESSIAN: readonly Trick[] = [
  { name: "Powell damping",
    what: "When the measured curvature s′y along the last step is less than a fifth of what the table B says (s′Bs), y is replaced by a mixture of y and Bs, with θ = 0.8 s′Bs/(s′Bs − s′y).",
    why: "The update keeps B positive definite only if the measured curvature is positive; the mixture makes it so.",
    hides: "B no longer equals the measured curvature: a direction in which the true ground curves downward is smoothed away.",
    log: "The column theta of the optimiser's iteration table: 1.0000 when the update is undamped, below 1 when it is damped (header OptimizationDriver.cpp:1731, value OptimizationDriver.cpp:1776; the rule SQP.cpp:1666-1669)." },
  { name: "Skipped update",
    what: "When even the damped pair is unusable (the products s′r or s′Bs are not above 1e-14), B is left unchanged for that step.",
    why: "An update with a non-positive s′r would destroy the positive definiteness of B.",
    hides: "A run of skips means B has stopped learning, and the steps are those of an old table.",
    log: "\"BFGS skipped -- curvature condition violated, likely gradient noise\" (DFP in place of BFGS when the DFP update is chosen), written to the note of the iteration (SQP.cpp:1724-1726)." },
  { name: "Identity start",
    what: "The first curvature table is the identity matrix B₀ = I, so the first step is a steepest-descent step.",
    why: "Nothing has been measured yet, and the identity is positive definite.",
    hides: "The first step is of arbitrary length, as the identity ignores the scale of every unknown.",
    log: "Announced in no log line today (SQP.cpp:896)." },
  { name: "Levenberg-Marquardt term",
    what: "In the Newton solver the matrix JᵀJ + μI replaces J when the line search fails; μI is what makes it positive definite.",
    why: "It gives a descent step where the Jacobian is singular or the model is poor.",
    hides: "A large μ turns the step into a short steepest-descent step.",
    log: "The same line as in the table of the first section (NewtonND.cpp:1057-1060)." },
  { name: "Powell relaxation of the constraints",
    what: "When the linearised constraints cannot all hold inside the box, the QP is asked to remove only a fraction θ of the violation.",
    why: "A QP with no solution gives no step at all.",
    hides: "The step does not restore feasibility in one move; several relaxed steps in a row mean the constraints are in conflict with the bounds.",
    log: "\"Powell relaxation: the linearised constraints cannot all hold inside the box; the QP removes theta = ... of the violation\" (SQP.cpp:1101-1102)." },
  { name: "Merit line search",
    what: "A step is shortened until a merit function, the objective plus the constraint violation, decreases (header SQP.cpp:30).",
    why: "The objective and the constraints pull in different directions, and one number is needed to judge a step.",
    hides: "A step that improves feasibility but is rejected by the merit function is the Maratos effect; progress stalls.",
    log: "The column alpha of the optimiser's iteration table: 1 for the full step, less when the step was shortened (header OptimizationDriver.cpp:1731, value OptimizationDriver.cpp:1775); the Maratos case writes a note to the iteration (SQP.cpp:1727)." },
  { name: "Convex QP",
    what: "Every SQP step solves a quadratic programme whose matrix B must be symmetric positive definite.",
    why: "A positive definite B makes the QP a bowl in a box: it has one solution that the active-set method finds.",
    hides: "The convexity belongs to the model B, not to the real problem, which may have a saddle.",
    log: "Stated as a requirement of the solver (ActiveSetQP.H:39); no log line, because B is positive definite by construction." },
  { name: "Finite-difference step and scale",
    what: "Gradients are measured by probes of h = fdStep × max(|x|, typX), with typX = 1 when none is declared.",
    why: "The responses come from models without formulas for their derivatives.",
    hides: "The gradient carries rounding noise divided by h; the certificate below declines a gradient whose error bar is too large.",
    log: "The rule is SQP.cpp:248-258 (default typX at SQP.cpp:315-316); the report of the estimate is written to the iteration record when the adaptive rule is on (SQP.cpp:1721)." },
  { name: "Starting point and bounds",
    what: "The SQP starts from the point the case supplies and keeps every iterate in the declared box.",
    why: "The model is defined only inside its range.",
    hides: "The answer can be a local minimum, not the global one, and the bounds can be what stops the walk.",
    log: "No log line announcing the start was found; we do this and it is not yet explained simply here." },
  { name: "What \"converged\" means",
    what: "The SQP is converged when the first-order conditions (stationarity, feasibility, complementarity) hold within tolerances and the gradient's error bar is small enough.",
    why: "These conditions are the necessary ones for a minimum with constraints.",
    hides: "They hold at a saddle too: no test of the curvature at the final point is made (item C653).",
    log: "\"KKT conditions satisfied\" (SQP.cpp:1495); a failed certificate names the cause, for example \"the gradient's error bar (3 sd) ... exceeds the stationarity tolerance ...\" (SQP.cpp:1448-1450)." },
];

// ---- the chapter -----------------------------------------------------------------

export function LinearAlgebraTool(): JSX.Element {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const figure = (title: string, note: string, node: JSX.Element): Piece =>
    bench(<FigureFrame title={title} note={note}>{node}</FigureFrame>);
  const sketches = (n: number, intro = false): Piece =>
    bench(diagrams([...(intro ? LA_INTRO_DIAGRAMS : []), ...(LA_STEP_DIAGRAMS[n] ?? [])]));
  const titleOf = (n: number): string => LA_STEPS.find((s) => s.n === n)!.title;

  const blocks: LessonBlock[] = [
    { id: "newton-step", title: titleOf(1), pieces: [
      bench(<FourSentences id="jacobian-hessian-top" title="Four sentences" lines={BOX_JACOBIAN_HESSIAN} />),
      { kind: "heading", title: "In plain words: one equation, one unknown" },
      bench(<P>
        Solving f(x) = 0 for one unknown has a simple picture. Newton's method stands at a guess, draws the
        straight line that touches the curve there (the tangent) and walks to the point where that line crosses
        zero. That crossing is the next guess. The slope of the tangent decides where it lands: a steep tangent
        crosses zero close by, a shallow one far away.
      </P>),
      bench(<NewtonTangent1D />),
      { kind: "heading", title: "The same idea as a formula, with numbers" },
      bench(<Stack gap="xs">
        <P>In symbols, the tangent at x crosses zero at</P>
        <Tex mode="display" src={String.raw`x_{\mathrm{new}} = x - \frac{f(x)}{f'(x)}`} />
        <Where items={[
          { sym: "x", means: "the current guess of the unknown" },
          { sym: "f(x)", means: "the value of the equation at the guess: how far it is from zero" },
          { sym: "f'(x)", means: "the slope of the curve at the guess: the slope of the tangent" },
          { sym: "x_{\\mathrm{new}}", means: "the next guess: where the tangent crosses zero" },
        ]} />
      </Stack>),
      bench(<Newton1DExample />),
      { kind: "heading", title: "Many equations: the slope becomes a table" },
      bench(<P>
        A flowsheet has many equations and many unknowns at once, so one slope cannot describe them. Every equation
        has one slope for every unknown, and these slopes are written as a table: row i is equation i, column j is
        unknown j, and the entry says how much equation i moves when unknown j rises by one unit while the others
        stay still.
        The figure draws the table of a five-tray column.
      </P>),
      bench(<JacobianGridBand />),
      bench(<Stack gap="xs">
        <P>
          This table is the Jacobian: it is f′ for many equations at once, a map of how each equation reacts to each
          unknown. In a distillation column, if the temperature on tray 3 rises by 1 K, the energy balance of tray 3
          moves a great deal, those of trays 2 and 4 a little, and those of trays 1 and 5 not at all, because a tray is
          connected only to its neighbours and the entry is zero. The zeros leave a band along the diagonal, which
          is why the structure of the table decides the cost of the solve (section 5). The Newton step then
          reads
        </P>
        <Tex mode="display" src={String.raw`J\,\Delta x = -F \qquad x_{\mathrm{new}} = x + \Delta x`} />
        <Where items={[
          { sym: "J", means: "the Jacobian: row i is equation i, column j is unknown j, the entry is the slope of that equation along that unknown" },
          { sym: "\\Delta x", means: "the step: one move for every unknown" },
          { sym: "F", means: "the residuals: one number per equation, how far it is from zero" },
          { sym: "x", means: "the unknowns, one number each" },
          { sym: "x_{\\mathrm{new}}", means: "the next guess" },
        ]} />
        <P>
          With one equation the system J Δx = −F is Δx = −f/f′, the formula above. The example below solves the
          system for two equations by hand.
        </P>
      </Stack>),
      figure("Figure 1. Tangent lines of two curves and the Newton step",
        "this chapter's arithmetic on a circle and a hyperbola", <NewtonFigure />),
      { kind: "step", n: 1 }, sketches(1, true), bench(<Example1 />),
      { kind: "heading", title: "The bridge to the chapter on definiteness" },
      bench(<P>
        When the equations to be solved are the slopes of a function to be minimised (the gradient equals zero),
        the Jacobian of those equations is the table of second derivatives of the function: the Hessian. Optimising
        is Newton's method applied to the gradient. Section 6 takes up the Hessian.
      </P>),
      bench(<HessianBridge />),
      bench(<FourSentences id="jacobian-hessian-end" title="Four sentences" lines={BOX_JACOBIAN_HESSIAN} />),
      { kind: "heading", title: "The tricks nobody tells you: the Newton step" },
      bench(<P>
        Newton's method as written above is not what runs. The solver adds the devices of the table, each
        named with its reason, what it can hide and the log line that announces it, or the statement that none does.
      </P>),
      bench(<TricksTable id="newton" rows={TRICKS_NEWTON} />)] },
    { id: "lu", title: titleOf(2), pieces: [
      figure("Figure 2. Elimination, the stored multipliers and a second right-hand side",
        "this chapter's arithmetic on a 3x3 table; operation counts measured in its loops", <EliminationFigure />),
      { kind: "step", n: 2 }, sketches(2), bench(<Example2 />)] },
    { id: "pivoting", title: titleOf(3), pieces: [
      figure("Figure 3. The same two equations on a machine of few digits",
        "this chapter's arithmetic, rounding every operation to the digits set", <PivotFigure />),
      { kind: "step", n: 3 }, sketches(3), bench(<Example3 />)] },
    { id: "condition-number", title: titleOf(4), pieces: [
      figure("Figure 4. Two nearly parallel lines: the crossing under a perturbed right-hand side",
        "this chapter's arithmetic on two nearly parallel lines", <WobbleFigure />),
      { kind: "step", n: 4 }, sketches(4), bench(<Example4 />)] },
    { id: "block-structure", title: titleOf(5), pieces: [
      figure("Figure 5. Non-zero pattern of a column's Jacobian and the work of two solves",
        "this chapter's block-Thomas and dense solves of the same synthetic system, operations counted", <StructureFigure />),
      { kind: "step", n: 5 }, sketches(5),
      bench(<P>
        With a Murphree tray efficiency each tray's vapour sees the trays below it, so the upper part of the table
        fills in and the cost of the solve rises.
      </P>),
      bench(<JacobianGridMurphree />), bench(<Example5 />)] },
    { id: "definiteness", title: titleOf(6), pieces: [
      bench(<Stack gap="xs">
        <FourSentences id="jacobian-hessian-top6" title="Four sentences" lines={BOX_JACOBIAN_HESSIAN} />
        <FourSentences id="cheating-top" title="Four more, about forcing the bowl" lines={BOX_CHEATING} />
      </Stack>),
      { kind: "heading", title: "In plain words: walking in fog" },
      bench(<P>
        A walker on a hillside in thick fog wants the lowest point of the valley and sees only the ground at the
        feet. Two questions decide every step. Which way is down? The slope answers that: it is the gradient.
        How far should the step be? That depends on the shape of the ground: in a narrow valley a long step
        overshoots the bottom and climbs the far wall, in a wide valley a short step wastes the walk. The
        measure of the shape is the curvature, and the table of curvatures is the Hessian.
      </P>),
      bench(<FogHillside />),
      bench(<P>
        The same slope can call for very different steps. In the narrow valley the bottom is near, in the wide
        valley it is far: the slope says which way, the curvature says how far.
      </P>),
      bench(<NarrowWideValley />),
      { kind: "heading", title: "One unknown: the formula, with numbers" },
      bench(<Stack gap="xs">
        <P>
          For one unknown the walker minimises g(x) by looking for the point where the slope g′ is zero. Newton's
          method on g′ gives the step
        </P>
        <Tex mode="display" src={String.raw`x_{\mathrm{new}} = x - \frac{g'(x)}{g''(x)}`} />
        <Where items={[
          { sym: "x", means: "the current point" },
          { sym: "g'(x)", means: "the slope of g at x: it gives the direction of the step" },
          { sym: "g''(x)", means: "the curvature of g at x: the rate at which the slope itself changes, it gives the length of the step" },
          { sym: "x_{\\mathrm{new}}", means: "the next point" },
        ]} />
      </Stack>),
      bench(<Minimum1DExample />),
      { kind: "heading", title: "Many unknowns: the Hessian" },
      bench(<Stack gap="xs">
        <P>
          The Hessian is the table of these curvatures: entry (i, j) is how the slope along unknown i changes
          when unknown j moves. For the quadratic function f = ½ x′Ax − g′x of this section the slope is
          the gradient Ax − g, and the Jacobian of that gradient is A. The table A of the quadratic form is
          therefore the Hessian of f.
        </P>
        <Tex mode="display" src={String.raw`H_{ij} = \frac{\partial^{2} f}{\partial x_i\,\partial x_j} = \frac{\partial}{\partial x_j}\left(\frac{\partial f}{\partial x_i}\right)`} />
        <Where items={[
          { sym: "H_{ij}", means: "the Hessian: row i, column j, the change of the slope along unknown i when unknown j moves" },
          { sym: "f", means: "the function to be minimised" },
          { sym: "x_i", means: "unknown number i" },
          { sym: "x_j", means: "unknown number j" },
        ]} />
      </Stack>),
      bench(<HessianBridge />),
      bench(<P>
        The sign of the curvature in each direction gives the shape of the ground: positive in every direction is
        a bowl, negative in every direction a dome, positive in one and negative in another a saddle, zero in
        one direction a ridge. The contour lines below show the three shapes that matter, with their tables and their
        own directions drawn; the three tests that follow (eigenvalues, pivots, Cholesky) decide which one a
        given table is.
      </P>),
      bench(<BowlSaddleRidgeContours />),
      figure("Figure 6. Sign of x'Ax over the direction of x for two tables",
        "this chapter's quadratic form of two 2x2 tables, over the direction of x", <PositiveMeansFigure />),
      figure("Figure 7. Bowl, dome, saddle and ridge as the table varies",
        "this chapter's arithmetic on a symmetric 2x2 table", <BowlFigure />),
      { kind: "step", n: 6 }, sketches(6), bench(<Example6 />),
      { kind: "heading", title: "Is forcing the matrix positive definite cheating?" },
      bench(<P>
        Sometimes the ground at the feet is a horse saddle: down to the sides, up in front and behind. A step
        chosen with the curvature of that ground can send the walker uphill.
      </P>),
      bench(<HorseSaddle />),
      bench(<P>
        What is done is to pretend, while walking, that the ground is always a bowl. A bowl always has a bottom,
        so the step always points down. That is all "forcing the matrix positive definite" means. Positive definite
        is the name of the bowl.
      </P>),
      bench(<PretendBowlOverSaddle />),
      bench(<P>
        This is not cheating. The pretended bowl only chooses the next step: it is a walking stick. What says
        that the walk has arrived is the real ground, when it no longer goes down in any direction.
      </P>),
      bench(<P>
        The danger is real all the same. On top of a saddle the real ground is also flat, so a walk that stops
        there may take a mountain pass between two peaks for the bottom of the valley. Along the ridge the pass dips, across the pass it rises: the two panels together are the saddle.
      </P>),
      bench(<MountainPassWalker />),
      bench(<P>
        The defence is to look at the real ground around the point where the walk stops. If it goes up in every
        direction the point is truly the bottom, a minimum. If it goes down in some direction the point is a
        saddle and not the answer. In the language of this chapter: the true Hessian at the final point
        (reduced to the directions the constraints allow) must be positive definite. Choupo's SQP certifies the
        first-order conditions only; the second-order check at the final point is item C653.
      </P>),
      bench(<LookAround />),
      { kind: "heading", title: "How the table is learnt, and why it stays a bowl" },
      bench(<P>
        A simulator is not given formulas for second derivatives, so the SQP learns the Hessian: it starts from the
        identity (SQP.cpp:896) and after each step corrects the table so that it agrees with the slope change
        measured along that step (the BFGS update; the DFP update is the sibling option). The picture compares the
        true bowl, A = [[4, 1], [1, 3]], with the learnt one after the first steps of BFGS with an exact line
        search: the damping never acts on this bowl, because the measured curvature is positive at every step, and
        after two steps the learnt table equals A.
      </P>),
      bench(<BfgsLearnsBowl />),
      bench(<P>
        The update keeps the learnt table positive definite as long as the measured curvature along the step is
        positive. Powell's damping mixes the measured change with the table's own prediction when it is not, and the
        update is skipped when even that fails. The quadratic programme solved at every step is a bowl in a box
        only if the table is positive definite, which is why the requirement is stated at ActiveSetQP.H:39.
        The Theory Guide section sec:sqp-dfp-bfgs gives the equations of the updates.
      </P>),
      bench(<Stack gap="xs">
        <FourSentences id="jacobian-hessian-end6" title="Four sentences" lines={BOX_JACOBIAN_HESSIAN} />
        <FourSentences id="cheating-end" title="Four more, about forcing the bowl" lines={BOX_CHEATING} />
      </Stack>),
      { kind: "heading", title: "The tricks nobody tells you: the optimiser" },
      bench(<P>
        Newton's method on the gradient, as written above, is not what runs. The solver adds the devices of the
        table, each named with its reason, what it can hide and the log line that announces it, or the statement that
        none does.
      </P>),
      bench(<TricksTable id="hessian" rows={TRICKS_HESSIAN} />)] },
    { id: "eigenvalues-pivots", title: titleOf(7), pieces: [
      figure("Figure 8. Eigenvalue parabolas and elimination pivots of a perturbed symmetric table",
        "this chapter's eigenvalues and elimination pivots of a symmetric table with variable coupling", <FanFigure />),
      { kind: "step", n: 7 }, sketches(7), bench(<Example7 />)] },
    { id: "conjugate-gradient", title: titleOf(8), pieces: [
      figure("Figure 9. A long narrow bowl: steepest descent and conjugate gradient",
        "this chapter's steepest descent and conjugate gradient on a 2x2 bowl", <CgFigure />),
      { kind: "step", n: 8 }, sketches(8), bench(<Example8 />)] },
    { id: "notation", title: "Notation", pieces: [bench(
      <Box>
        <Text size="xs" c="dimmed">The definitions of every section, gathered in order of first use.</Text>
        <Box component="dl" mt={6}
          style={{ display: "grid", gridTemplateColumns: "minmax(80px, 140px) 1fr", gap: "4px 12px", margin: 0 }}
          data-testid="la-glossary">
          {LA_GLOSSARY.map((g) => (
            <Box key={g.sym} style={{ display: "contents" }}>
              <Box component="dt"><Tex mode="inline" src={g.sym} /></Box>
              <Box component="dd" style={{ margin: 0 }}>
                <Text size="sm"><TexText text={g.means} /> <Text span size="xs" c="dimmed">(section {g.step})</Text></Text>
              </Box>
            </Box>))}
        </Box>
      </Box>)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Linear algebra of the Newton step",
    question: LA_OPENING,
    steps: LA_STEPS,
    quiz: LA_QUIZ,
    limits: LA_LIMITS,
    blocks,
  };
  return <LessonDocument tool="linear-algebra-without-pain" doc={doc} />;
}
