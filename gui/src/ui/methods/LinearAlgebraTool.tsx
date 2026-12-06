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

import { Box, Stack, Text, Title } from "@mantine/core";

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
  A_ALL_POSITIVE, A_NEGATIVE_ENTRIES, EX_A, EX_B, NEWTON_F, eigSym, fanMatrix, luFactor, luSolve, newtonStep,
  norm, pivotTruth, rise, sdBound, symPivots, wobble, type Mat, type Vec,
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
  n: number; title: string; children: React.ReactNode; arithmetic: string;
}): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={{ border: `1px solid ${BORDER}`, borderRadius: 6 }}>
      <Title order={5}>Example {n}. {title}</Title>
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
      <Tex mode="display" src={`A_1 = ${bmat(A_ALL_POSITIVE)},\; x'A_1x = ${rise(A_ALL_POSITIVE, [1, -1])}; \\qquad A_2 = ${bmat(A_NEGATIVE_ENTRIES)},\; x'A_2x = ${rise(A_NEGATIVE_ENTRIES, [1, -1])}`} />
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
      figure("Figure 1. Tangent lines of two curves and the Newton step",
        "this chapter's arithmetic on a circle and a hyperbola", <NewtonFigure />),
      { kind: "step", n: 1 }, sketches(1, true), bench(<Example1 />)] },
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
      { kind: "step", n: 5 }, sketches(5), bench(<Example5 />)] },
    { id: "definiteness", title: titleOf(6), pieces: [
      figure("Figure 6. Sign of x'Ax over the direction of x for two tables",
        "this chapter's quadratic form of two 2x2 tables, over the direction of x", <PositiveMeansFigure />),
      figure("Figure 7. Bowl, dome, saddle and ridge as the table varies",
        "this chapter's arithmetic on a symmetric 2x2 table", <BowlFigure />),
      { kind: "step", n: 6 }, sketches(6), bench(<Example6 />)] },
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
