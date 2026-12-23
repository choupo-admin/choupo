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
  The "Linear algebra" chapter, as DATA (DEV.md 4c C463; handbook form,
  C535), so that every number it prints is recomputed by
  tests/linearAlgebraLesson.test.ts against linearAlgebraMath: a chapter must
  not state against its own code.

  THE CHAPTER.  Eight sections, each titled by its quantity or method: the
  Newton step as a linear system, LU factorisation, pivoting, the condition
  number, block-tridiagonal structure, quadratic forms and definiteness, the
  eigenvalue and pivot tests of definiteness in n variables, and the
  conjugate-gradient method.  Each states its relation with units and
  validity, derives the central relation in a few lines, cites a text by
  chapter, and closes with one "In the engine" note carrying the file and
  line of each engine statement (held by the claims table of the test).

  THE MATRICES are two-by-two and three-by-three tables, or a small
  block-tridiagonal one, declared in linearAlgebraMath; every figure and
  example evaluates that arithmetic and is marked as the chapter's own.  What
  is the engine's is the cited file and line.  The engine lacks a
  conjugate-gradient solver, and its LU selects the pivot by raw magnitude
  (equilibration enters only the singularity test); both are stated in the
  Limits.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  A_ALL_POSITIVE, A_NEGATIVE_ENTRIES, BOWL3, BOWL3_G, EX_A, EX_B, bowlOf, blockThomas, cond2, conjugateGradient,
  denseWork, pivotDemo, rise, sampleBands, steepestDescent, wobbleMatrix, workCounts,
} from "./linearAlgebraMath.js";

// ---- The numbers the prose prints, computed once from the one home. --------

export const W1000 = workCounts(1000);
export const PIVOT_EPS = 1e-7;
export const PIVOT_DIGITS = 6;
export const PIVOT_BAD = pivotDemo(PIVOT_EPS, PIVOT_DIGITS, false);
export const PIVOT_GOOD = pivotDemo(PIVOT_EPS, PIVOT_DIGITS, true);
export const WOBBLE_T = 0.001;
export const WOBBLE_COND = cond2(wobbleMatrix(WOBBLE_T));
export const STRUCT_N = 50;
export const STRUCT_NV = 4;
export const STRUCT_BLOCK = blockThomas(
  sampleBands(STRUCT_N, STRUCT_NV), new Array(STRUCT_N * STRUCT_NV).fill(1)).work;
export const STRUCT_DENSE = denseWork(STRUCT_N * STRUCT_NV);
export const SD_KAPPA = 10;
export const SD_THETA = 0.5;
export const SD_START = [4, 1];
export const SD_STEPS = steepestDescent(
  bowlOf(SD_KAPPA, SD_THETA), [0, 0], SD_START, 5000, 1e-8).length - 1;
export const CG_STEPS = conjugateGradient(
  bowlOf(SD_KAPPA, SD_THETA), [0, 0], SD_START, 10, 1e-8).path.length - 1;
export const CG3_STEPS = conjugateGradient(BOWL3, BOWL3_G, [0, 0, 0], 10, 1e-10).path.length - 1;
export const EX_SIZE = EX_A.length;
export const EX_RHS = EX_B.join(", ");

const e1 = (x: number): string => x.toExponential(1).replace("e+", "e");

/** Which static diagrams each step shows, BEFORE its figure and symbols
 *  (LinearAlgebraDiagrams.tsx draws them; the test holds the two together).
 *  "map" belongs to the introduction, not to a step. */
export const LA_STEP_DIAGRAMS: Readonly<Record<number, readonly string[]>> = {
  1: ["ruler"],
  2: ["elimination", "costBlocks"],
  3: ["digits"],
  4: ["nearParallel"],
  5: ["band"],
  6: ["positiveMeans", "shapes"],
  7: ["fan", "vocabulary"],
  8: ["zigzag"],
};
export const LA_INTRO_DIAGRAMS: readonly string[] = ["map"];


/** The chapter's opening paragraph: its summary. */
export const LA_OPENING = "A process simulator reduces each nonlinear problem to a sequence of linear systems "
  + "A x = b: every Newton iteration solves J Δx = −F, and every implicit step of a stiff integrator solves a "
  + "system of the same form. This chapter treats the linear algebra that follows: LU factorisation and its "
  + "reuse, partial pivoting, the condition number that limits the accuracy of any solution, the "
  + "block-tridiagonal structure of a column's Jacobian, the quadratic form and its definiteness, and the "
  + "conjugate-gradient method for a positive definite table. Two words open the chapter: the Jacobian is "
  + "the slope when there are many equations (it says how each equation reacts to each unknown), and the "
  + "Hessian is the curvature of a function to be minimised (it says how far to step, and it is the Jacobian "
  + "of the gradient). Each section states its relation with its "
  + "validity and gives a worked example. The tables of the figures are two or three equations declared by the "
  + "chapter; the engine appears as the source file in which each relation is evaluated.";

export const LA_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Newton step and the Jacobian system",
    defines: [
      { id: "jacobian", name: "Jacobian",
        terms: ["Jacobian", "Jacobians"] },
    ],
    body: "For n equations F(x) = 0 in n unknowns, {@newton-method|Newton's method} replaces F by its first-order expansion "
      + "at the current iterate x. The expansion vanishes at the step Δx that solves one linear system, "
      + "whose coefficient matrix is the Jacobian J (entry J_ij = ∂F_i/∂x_j) and whose right-hand side is "
      + "−F. The linear model is exact only to first order, so the step is repeated; near a root at which J "
      + "is nonsingular the iteration converges quadratically. Where J is singular the tangent approximations "
      + "are dependent (parallel lines in two unknowns), the system lacks a unique solution and the step is "
      + "undefined. In Figure 1 the curves x² + y² = 4 and xy = 1 give J = [[2x, 2y], [y, x]] with "
      + "det J = 2(x² − y²), which vanishes on the lines y = ±x. Every Newton solve of the "
      + "engine reduces to this system, so the remaining sections concern how it is solved, what limits the "
      + "accuracy of the solution and what structure lowers its cost. Source: Biegler, Grossmann and "
      + "Westerberg (1997), Section 8.3.1, Eqs. 8.19 to 8.21.",
    derivation: [
      { step: "Each equation is replaced by the first two terms of its Taylor series at the current iterate.",
        eq: String.raw`F(x + \Delta x) \approx F(x) + J\,\Delta x` },
      { step: "The step that makes the approximation vanish solves one linear system.",
        eq: String.raw`J\,\Delta x = -F` },
    ],
    formula: String.raw`J\,\Delta x = -F \qquad x_{\mathrm{new}} = x + \Delta x`,
    where: [
      { sym: "x", means: "the unknowns of the problem, one number per unknown (stream flows, temperatures, extents)" },
      { sym: "F", means: "the {@residual|residuals}: one number per equation, the amount by which that equation fails at x" },
      { sym: "J", means: "the Jacobian: entry in row i, column j is the derivative of equation i with respect to unknown j" },
      { sym: "\\Delta x", means: "the Newton step: the move at which the linear model vanishes" },
      { sym: "x_{\\mathrm{new}}", means: "the next iterate" },
    ],
    note: "In the engine: the right-hand side −F is formed at src/solver/NewtonND.cpp:771 and the "
      + "step is returned by the dense solver at src/solver/NewtonND.cpp:918.",
  },
  {
    n: 2,
    title: "LU factorisation and its reuse",
    body: "Gaussian elimination reduces A to an upper-triangular U by subtracting from row i the multiple "
      + "m = a_ik / a_kk of the pivot row k, for k = 1, ..., n − 1 and every i > k. Storing the multipliers "
      + "in a unit lower-triangular L gives A = L U (with row interchanges, P A = L U; see the section on "
      + "pivoting). The factorisation depends on A alone; a solve for any right-hand side b is a forward "
      + "substitution L y = b followed by a back substitution U x = y. Counting one division or one "
      + "multiply-add as one operation, the factorisation costs (n³ − n)/3 operations and each "
      + "solve n² (counted in the loops of this chapter; the leading terms are n³/3 and n²). For n = "
      + "1000 these are " + e1(W1000.factor) + " against " + e1(W1000.solve) + ", a factor of "
      + Math.round(W1000.factor / W1000.solve) + ". A sequence of right-hand sides on one matrix therefore "
      + "costs one factorisation, as in the three back-solves of one step of a Rosenbrock integrator. The "
      + "inverse of A is never formed: it costs about n³ operations and adds nothing to the solution. "
      + "Source: Trefethen and Bau (1997), Lectures 20 and 21; Golub and Van Loan (2013), Section 3.2.",
    derivation: [
      { step: "One row operation: the multiple m of the pivot row is subtracted from a row below it, with m "
          + "chosen to zero the entry under the pivot. The multiplier is kept.",
        eq: String.raw`m = \frac{a_{ik}}{a_{kk}}, \qquad \text{row}_i \leftarrow \text{row}_i - m\,\text{row}_k` },
      { step: "Each multiplier sits where its zero appeared: the multipliers form L (unit diagonal) and the "
          + "eliminated matrix is U.",
        eq: String.raw`A = L\,U` },
      { step: "At stage k there are n − k rows below the pivot; each costs one division and n − k multiply-adds. "
          + "Summing over the stages gives the cost of the factorisation.",
        eq: String.raw`W_{\mathrm{LU}} = \sum_{k=1}^{n-1} (n-k)(n-k+1) = \frac{n^3 - n}{3}` },
      { step: "A solve for any right-hand side is two triangular passes, n(n − 1)/2 operations each, plus n "
          + "divisions in the back substitution.",
        eq: String.raw`L\,y = b, \quad U\,x = y, \qquad W_{\mathrm{solve}} = n^2` },
    ],
    formula: String.raw`A = L\,U, \qquad L\,y = b, \qquad U\,x = y`,
    where: [
      { sym: "A", means: "the coefficient matrix (here the Jacobian J of the previous section)" },
      { sym: "L", means: "the unit lower-triangular matrix of the multipliers" },
      { sym: "U", means: "the upper-triangular matrix left by the elimination" },
      { sym: "b", means: "the right-hand side (here −F)" },
      { sym: "y", means: "the intermediate vector: the right-hand side after the elimination has been applied to it" },
      { sym: "x", means: "the unknowns being solved for" },
      { sym: "m", means: "a multiplier: the multiple of the pivot row subtracted from the row below" },
      { sym: "a_{ik}", means: "the entry of A in row i, column k" },
      { sym: "a_{kk}", means: "the pivot: the diagonal entry by which the row operation divides" },
      { sym: "W_{\\mathrm{LU}}", means: "the operation count of the factorisation", unit: "operations" },
      { sym: "W_{\\mathrm{solve}}", means: "the operation count of one solve with the stored factors", unit: "operations" },
      { sym: "n", means: "the number of equations" },
      { sym: "k", means: "the index of the elimination stage" },
    ],
    note: "In the engine: gaussSolve factors once and solves once (src/solver/NewtonND.cpp:474); the stiff "
      + "integrator factors its iteration matrix once per step (src/solver/ODE/Rosenbrock23.cpp:838) and "
      + "back-solves it for several right-hand sides (src/solver/ODE/Rosenbrock23.cpp:988). The multipliers "
      + "are stored in the lower triangle where the zeros appear (src/solver/LU.cpp:110-111). The example's "
      + "table is " + JSON.stringify(EX_A) + " with right-hand side " + EX_RHS + ".",
  },
  {
    n: 3,
    title: "Pivoting and rounding error",
    body: "In floating-point arithmetic every operation rounds, and an elimination step multiplies the errors "
      + "already present in a row by the multiplier. With partial pivoting the pivot at stage k is the entry "
      + "of largest magnitude in column k at or below the diagonal, so every multiplier satisfies |m| ≤ 1 "
      + "and no step magnifies earlier errors. The pair ε x₁ + x₂ = 1 and x₁ + x₂ = 2 with "
      + "ε = " + PIVOT_EPS.toExponential(0) + ", evaluated on a machine that keeps " + PIVOT_DIGITS
      + " significant digits, shows the effect. Eliminated in the written order the multiplier is 1/ε = ten "
      + "million, the entries 1 and 2 are lost against 10⁷ in six digits, and the result is x₁ = "
      + PIVOT_BAD.x1 + " where the exact value is 1/(1 − ε), very nearly 1. With the rows interchanged "
      + "the multiplier is ε, every number stays of order one, and the result is x₁ = " + PIVOT_GOOD.x1
      + ". Double precision (unit roundoff about 1.1e-16) shows the same failure for ε of that order. The "
      + "bound on the growth of the entries of U under partial pivoting is 2^(n−1), which is attained "
      + "only by contrived matrices. Pivoting limits the multipliers; it does not repair a matrix that is "
      + "itself nearly singular (next section). Source: Trefethen and Bau (1997), Lectures 21 and 22.",
    derivation: [
      { step: "Without the interchange the multiplier is the reciprocal of the small pivot and the second "
          + "row becomes large.",
        eq: String.raw`m = \frac{1}{\varepsilon}, \qquad u_{22} = 1 - \frac{1}{\varepsilon}` },
      { step: "With the interchange the multiplier is small and the second row stays of order one.",
        eq: String.raw`m = \varepsilon, \qquad u_{22} = 1 - \varepsilon` },
    ],
    formula: String.raw`\varepsilon\,x_1 + x_2 = 1, \qquad x_1 + x_2 = 2`,
    where: [
      { sym: "\\varepsilon", means: "the small entry on the diagonal: the pivot of the equation as written" },
      { sym: "x_1", means: "the first unknown (exact value 1/(1 − ε), very nearly 1)" },
      { sym: "x_2", means: "the second unknown (exact value (1 − 2ε)/(1 − ε), very nearly 1)" },
      { sym: "m", means: "the multiplier of the elimination" },
      { sym: "u_{22}", means: "the second pivot: the entry of U in row 2, column 2" },
    ],
    note: "In the engine: the pivot of column k is the entry of largest magnitude at or below the diagonal "
      + "(src/solver/LU.cpp:71) and is swapped into place (src/solver/LU.cpp:103). A pivot that is zero to "
      + "working precision, measured on the equilibrated matrix, stops the factorisation by name "
      + "(src/solver/LU.cpp:99).",
  },
  {
    n: 4,
    title: "Condition number",
    body: "The solution of A x = b changes with b by δx = A⁻¹ δb. The largest ratio of the relative "
      + "change of the solution to the relative change of the right-hand side is the condition number κ = "
      + "‖A‖ ‖A⁻¹‖, taken here in the two-norm; κ = 1 holds for orthogonal rows of equal length and κ grows without "
      + "bound as the rows approach linear dependence. It belongs to the problem: a solution computed with "
      + "unit roundoff u carries a relative error of order κ u, that is, it loses about log₁₀ κ digits. For the two lines x₁ + x₂ = b₁ and x₁ + (1 + t) x₂ = b₂ with t = "
      + WOBBLE_T + ", the condition number is about " + Math.round(WOBBLE_COND) + ": a perturbation e of b₂ "
      + "changes the solution by (−e/t, e/t), so e = 0.001 moves each unknown by 1. A process model whose "
      + "equations nearly repeat one another (two almost identical balances) is ill conditioned in this "
      + "sense, which is why a Newton iteration on it converges slowly or not at all. Source: Trefethen and "
      + "Bau (1997), Lecture 12; Golub and Van Loan (2013), Section 2.6.",
    derivation: [
      { step: "A change of the right-hand side moves the solution by the inverse matrix applied to it.",
        eq: String.raw`A\,(x + \delta x) = b + \delta b \;\Rightarrow\; \delta x = A^{-1}\,\delta b` },
      { step: "Taking norms, ‖δx‖ ≤ ‖A⁻¹‖ ‖δb‖ and ‖b‖ ≤ ‖A‖ ‖x‖; dividing the first by ‖x‖ "
          + "and using the second gives the bound, with the condition number as the product of the two "
          + "norms.",
        eq: String.raw`\frac{\lVert \delta x \rVert}{\lVert x \rVert} \le \kappa\,\frac{\lVert \delta b \rVert}{\lVert b \rVert}, \qquad \kappa = \lVert A \rVert\,\lVert A^{-1} \rVert` },
    ],
    formula: String.raw`\frac{\lVert \delta x \rVert}{\lVert x \rVert} \le \kappa\,\frac{\lVert \delta b \rVert}{\lVert b \rVert}`,
    where: [
      { sym: "\\delta x", means: "a change in the solution" },
      { sym: "\\delta b", means: "a change in the right-hand side (a measurement error, a rounding)" },
      { sym: "\\lVert \\cdot \\rVert", means: "the Euclidean length of a vector, and the matrix norm it induces" },
      { sym: "\\kappa", means: "the condition number of A: 1 at best, unbounded as A approaches singularity" },
      { sym: "A^{-1}", means: "the inverse of A (a statement about the solve; it is never formed)" },
    ],
    note: "In the engine: a pivot that is zero to working precision on the equilibrated matrix stops the "
      + "factorisation with a named error instead of dividing by it (src/solver/LU.cpp:99). For the lines "
      + "above, δx = (−e/t, e/t) exactly; "
      + "the amplification of this perturbation is close to 2√2/t, about 0.7 of the bound κ, which is close to 4/t.",
  },
  {
    n: 5,
    title: "Block-tridiagonal structure",
    body: "The equations of tray j of a column contain the unknowns of trays j − 1, j and j + 1 only. With "
      + "the unknowns of each tray grouped, the Jacobian has non-zero blocks on the diagonal and the two "
      + "adjacent block diagonals: it is block-tridiagonal. Block elimination (the Thomas algorithm with "
      + "matrices in place of numbers) factors one small block per tray, so the work grows as N n_v³ for N "
      + "trays of n_v unknowns, against about (N n_v)³/3 for the dense table. For " + STRUCT_N + " trays of "
      + STRUCT_NV + " unknowns the counted work is " + e1(STRUCT_BLOCK) + " operations against "
      + e1(STRUCT_DENSE) + ", about " + Math.round(STRUCT_DENSE / STRUCT_BLOCK) + " times fewer. The saving "
      + "holds only when the declared structure is true: a recycle, a side stream or a pump-around adds "
      + "entries outside the three block diagonals. Source: Golub and Van Loan (2013), Section 4.5 "
      + "(block tridiagonal systems).",
    derivation: [
      { step: "Dense elimination touches every entry below every pivot: the work is the cube of the number "
          + "of unknowns.",
        eq: String.raw`W_{\mathrm{dense}} \approx \tfrac{1}{3}\,(N\,n_v)^3` },
      { step: "Block elimination eliminates the sub-diagonal block of tray k against the updated diagonal "
          + "block of tray k − 1, so each of the N stages costs a fixed number of dense operations on "
          + "n_v × n_v blocks.",
        eq: String.raw`\tilde B_1 = B_1, \qquad \tilde B_k = B_k - A_k\,\tilde B_{k-1}^{-1}\,C_{k-1}, \qquad W_{\mathrm{block}} \propto N\,n_v^3` },
    ],
    formula: String.raw`W_{\mathrm{dense}} \approx \tfrac{1}{3}\,(N\,n_v)^3 \qquad W_{\mathrm{block}} \propto N\,n_v^3`,
    where: [
      { sym: "W_{\\mathrm{dense}}", means: "the work of a dense solve of the whole table", unit: "operations" },
      { sym: "W_{\\mathrm{block}}", means: "the work of the block-tridiagonal solve of the same table", unit: "operations" },
      { sym: "N", means: "the number of blocks: trays of a column, cells of a finite-volume grid" },
      { sym: "n_v", means: "the number of unknowns per block: the size of each small table" },
      { sym: "A_k", means: "the sub-diagonal block of block row k (coupling to tray k − 1)" },
      { sym: "B_k", means: "the diagonal block of block row k" },
      { sym: "C_k", means: "the super-diagonal block of block row k (coupling to tray k + 1)" },
      { sym: "\\tilde B_k", means: "the diagonal block of block row k after elimination" },
      { sym: "B_1", means: "the diagonal block of the first block row" },
      { sym: "\\tilde B_1", means: "the diagonal block of the first block row after elimination (equal to B_1)" },
      { sym: "\\tilde B_{k-1}", means: "the eliminated diagonal block of the previous block row" },
      { sym: "C_{k-1}", means: "the super-diagonal block of the previous block row" },
    ],
    note: "In the engine: the header states the cost as O(N nv³) against O((N nv)³) "
      + "(src/solver/BlockTridiagonal.H:46). Pivoting is applied inside each pivot block and not across "
      + "blocks, which is the method's stated limit (src/solver/BlockTridiagonal.H:49-51). The Newton step "
      + "of a column takes this route when the case declares the structure, and the solver checks the "
      + "declaration before use (src/solver/NewtonND.cpp:874).",
  },
  {
    n: 6,
    title: "Quadratic form and definiteness",
    body: "A symmetric table A defines the quadratic form x'Ax. The table is positive definite when x'Ax > 0 "
      + "for every x ≠ 0. Definiteness is a statement about the number x'Ax over all directions, not about "
      + "the signs of the entries of A. The table [[1, 2], [2, 1]] has every entry positive and gives x'Ax = "
      + rise(A_ALL_POSITIVE, [1, -1]) + " at x = (1, −1); the table [[2, −1], [−1, 2]] has negative "
      + "off-diagonal entries and gives x'Ax = x² + y² + (x − y)², which is positive in every "
      + "direction and equals " + rise(A_NEGATIVE_ENTRIES, [1, -1]) + " at (1, −1). For a quadratic "
      + "function f(x) = ½ x'Ax − g'x the stationary point solves A x = g. When A is positive definite "
      + "it is the unique minimum (a bowl); when A is singular with x'Ax ≥ 0 there is a line of "
      + "stationary points or none (a ridge); when x'Ax changes sign it is a saddle; when x'Ax < 0 in every "
      + "direction it is a maximum. Newton's method on the gradient A x − g reaches the stationary point in "
      + "one step whatever its type, so a quadratic model used to find a minimum must be a bowl. Three tests "
      + "agree on a positive definite table: every eigenvalue is positive; every pivot of the elimination "
      + "without interchanges is positive; a Cholesky factor A = R'R exists. Source: Trefethen and Bau "
      + "(1997), Lecture 23; Nocedal and Wright (2006), Chapter 16. "
      + "Terminology. 'Form' is old usage: Gauss, in the Disquisitiones Arithmeticae (1801), Section V, "
      + "Art. 153, calls functions of two unknowns of this kind 'forms of the second degree or simply "
      + "forms'; a dictionary of first uses of mathematical words says Euler perhaps used 'form' in this "
      + "sense in a paper read in 1775, and gives Salmon (1859) for the English 'quadratic form'. "
      + "'Definite' describes the sign of x'Ax, not the shape of the bowl. Positive definite: the sign is "
      + "positive for every x ≠ 0. Indefinite: the sign is undecided, it depends on the direction. "
      + "Semi-definite: the sign never changes but can be zero. The first use of 'definite' in this sense "
      + "is not documented in that dictionary; Sylvester's law of inertia (1852) is the nineteenth-century "
      + "result that counts the directions that go up and those that go down.",
    derivation: [
      { step: "A quadratic function of one symmetric table and one linear term.",
        eq: String.raw`f(x) = \tfrac{1}{2}\,x'A\,x - g'x` },
      { step: "Its gradient vanishes where one linear system holds; the point is the minimum if A is positive definite.",
        eq: String.raw`\nabla f = A\,x - g = 0 \;\Rightarrow\; A\,x^{*} = g` },
      { step: "Positive definiteness: every direction goes up.",
        eq: String.raw`v'A\,v > 0 \quad \text{for every } v \ne 0` },
    ],
    formula: String.raw`f(x) = \tfrac{1}{2}\,x'A\,x - g'x \qquad A\,x^{*} = g`,
    where: [
      { sym: "f", means: "the quadratic function: its value at the point x" },
      { sym: "g", means: "the linear term; it moves the stationary point and does not change the shape" },
      { sym: "x^{*}", means: "the stationary point, where the gradient is zero: the bottom of a bowl, the top of a dome, the pass of a saddle" },
      { sym: "\\nabla f", means: "the gradient of f" },
      { sym: "v", means: "any direction from the stationary point" },
      { sym: "x'", means: "the transpose: the row version of the column x (a prime marks it throughout)" },
    ],
    leadsTo: {
      tool: "active-set-qp",
      toolLabel: "Quadratic programming with constraints (active set)",
      stepTitle: "Convex quadratic programme and its optimality conditions",
      body: "The bowl in a box: the same quadratic with constraints, and the inner problem of an SQP step.",
    },
    note: "In the engine: the active-set QP solver states the requirement that B is symmetric positive "
      + "definite (src/solver/ActiveSetQP.H:39). The SQP driver guarantees it by construction: the "
      + "approximation starts from the identity (src/solver/SQP.cpp:898) and a damped BFGS update skips "
      + "the update rather than lose the property (src/solver/SQP.cpp:1726).",
  },
  {
    n: 7,
    title: "Eigenvalues and pivots in n variables",
    body: "A symmetric n × n table has n mutually orthogonal principal axes q_k, along each of which the "
      + "table only stretches by the eigenvalue λ_k. Writing a direction v as a combination of the axes "
      + "with weights u_k, the quadratic form is the sum of n parabolas, λ_k u_k². The table is positive "
      + "definite exactly when every λ_k is positive; one negative λ_k makes it a saddle, and a zero one "
      + "with the rest positive makes it semi-definite. The pivots d_k of the elimination of the section on "
      + "LU, run on the symmetric table without interchanges, give a second decomposition A = L D L' and a "
      + "second sum, Σ d_k w_k², so all n pivots positive is also a test of positive definiteness "
      + "(Cholesky takes the square root of each pivot). For the 3 × 3 table of Figure 8 (diagonal 2, 3, 4, "
      + "coupling c between neighbours) the determinant is 24 - 6c², so the smallest eigenvalue vanishes "
      + "at c = 2 and is negative beyond. In floating point a pivot of order 1e-17 is zero for this "
      + "purpose, so the test carries a {@convergence-criterion|tolerance}. A mixture is locally stable when the matrix of second "
      + "derivatives of its {@gibbs-energy|Gibbs energy} with respect to composition is positive definite: a negative "
      + "eigenvalue marks a composition direction along which an infinitesimal split lowers the energy. "
      + "The global question, whether any other composition lies below the tangent plane drawn at the feed, "
      + "is the tangent-plane test of Michelsen (1982). Source: Strang (2016), Chapter 6; Trefethen and Bau "
      + "(1997), Lecture 23.",
    derivation: [
      { step: "The principal axes and their curvatures solve the eigenvalue problem of the symmetric table.",
        eq: String.raw`A\,q_k = \lambda_k\,q_k` },
      { step: "A direction written as a combination of the (orthonormal) axes has a form equal to the sum "
          + "of the parabolas.",
        eq: String.raw`v'A\,v = \sum_{k=1}^{n} \lambda_k\,u_k^{2}` },
      { step: "The elimination of the section on LU, on a symmetric table without interchanges, gives the "
          + "same kind of sum with the pivots in place of the curvatures.",
        eq: String.raw`A = L\,D\,L' \;\Rightarrow\; v'A\,v = \sum_{k=1}^{n} d_k\,w_k^{2}, \quad w = L'v` },
    ],
    formula: String.raw`v'A\,v = \sum_{k=1}^{n} \lambda_k\,u_k^{2} = \sum_{k=1}^{n} d_k\,w_k^{2}`,
    where: [
      { sym: "n", means: "the number of unknowns: the number of axes and of parabolas" },
      { sym: "k", means: "the index of an axis (or of a pivot), from 1 to n" },
      { sym: "q_k", means: "the k-th principal axis: one of n orthogonal directions along which the table only stretches" },
      { sym: "\\lambda_k", means: "the eigenvalue of axis k: the curvature of the parabola along it (positive opens up, negative down, zero is flat)" },
      { sym: "u_k", means: "the weight of axis k in the direction v" },
      { sym: "D", means: "the diagonal matrix of the pivots of the elimination" },
      { sym: "d_k", means: "the k-th pivot of the elimination run on a symmetric table without interchanges" },
      { sym: "w", means: "the direction after the elimination's change of variables, w = L'v" },
      { sym: "w_k", means: "the k-th entry of w: the weight of the k-th pivot" },
    ],
    note: "In the engine: the stability test states the tangent-plane question "
      + "(src/solver/StabilityTest.H:39-43) and evaluates the {@tangent-plane-distance|tangent-plane distance} tm "
      + "(src/solver/StabilityTest.cpp:134-138). The positive-definiteness of the Hessian of G rules out "
      + "only an infinitesimal split; the engine's test also asks the finite one.",
  },
  {
    n: 8,
    title: "Steepest descent and conjugate gradient",
    body: "For a positive definite A the solution of A x = g is the minimum of the quadratic of the previous "
      + "sections, and it can be approached without factoring A. Steepest descent steps along the residual "
      + "r = g − A x with the step length that minimises f on that line. Successive steps are orthogonal, "
      + "and in a long narrow valley they re-cross it: the energy-norm error contracts by at most "
      + "(κ − 1)/(κ + 1) per step. On the chapter's bowl (condition number " + SD_KAPPA + ", start at ("
      + SD_START.join(", ") + ")) steepest descent needs " + SD_STEPS + " steps to bring the residual below "
      + "1e-8. Conjugate gradient chooses each direction A-conjugate to all earlier ones, d_i'A d_j = 0, so "
      + "that the minimisation along a new direction does not undo the earlier ones; an n-unknown problem is "
      + "then solved in at most n steps in exact arithmetic. Here it takes " + CG_STEPS + " on the 2x2 and "
      + CG3_STEPS + " on a 3x3, and its error contracts by about (√κ − 1)/(√κ + 1) per step "
      + "when it is stopped early. Only products of A with a vector are required, which makes the method "
      + "the one for tables too large to factor. Source: Shewchuk (1994), Sections 6 and 8 to 9; Nocedal "
      + "and Wright (2006), Chapter 5; Hestenes and Stiefel (1952).",
    derivation: [
      { step: "The residual is the negative gradient: the downhill direction.",
        eq: String.raw`r = g - A\,x` },
      { step: "Along x + αr the function is a parabola in α; setting its derivative to zero gives the exact step "
          + "length of steepest descent.",
        eq: String.raw`\frac{\mathrm{d}}{\mathrm{d}\alpha} f(x + \alpha r) = 0 \;\Rightarrow\; \alpha = \frac{r'r}{r'A\,r}, \qquad x \leftarrow x + \alpha\,r` },
      { step: "Conjugate gradient mixes the previous direction into the new residual, with the weight that "
          + "makes the new direction A-conjugate to it.",
        eq: String.raw`d_{\mathrm{new}} = r_{\mathrm{new}} + \beta\,d, \quad \beta = \frac{r_{\mathrm{new}}'r_{\mathrm{new}}}{r'r}, \quad d_i'A\,d_j = 0 \;(i \ne j)` },
    ],
    formula: String.raw`r = g - A\,x \qquad d_i'A\,d_j = 0 \;(i \ne j)`,
    where: [
      { sym: "r", means: "the residual: the downhill direction, zero exactly at the minimum" },
      { sym: "\\alpha", means: "the step length along a direction: the value that minimises f on that line" },
      { sym: "d", means: "the search direction of conjugate gradient" },
      { sym: "\\beta", means: "the weight of the previous direction in the new one" },
      { sym: "d_{\\mathrm{new}}", means: "the next search direction" },
      { sym: "r_{\\mathrm{new}}", means: "the residual after the step" },
      { sym: "d_i", means: "the direction of step i" },
      { sym: "d_j", means: "the direction of an earlier step j" },
      { sym: "i", means: "the index of a later step" },
      { sym: "j", means: "the index of an earlier step, different from i" },
    ],
    note: "In the engine: the tables of Newton and of the stiff integrator are small or block-structured and "
      + "are factored (sections on LU and on block structure); no conjugate-gradient solver exists. The "
      + "contraction bounds quoted in the text are the textbook results cited there.",
  },
];

/** The glossary: every symbol of every step, once, from the same `where`
 *  lists the steps draw (a symbol defined in two steps is shown at its first). */
export const LA_GLOSSARY: readonly { sym: string; means: string; step: number }[] = (() => {
  const seen = new Set<string>();
  const out: { sym: string; means: string; step: number }[] = [];
  for (const s of LA_STEPS)
    for (const w of s.where ?? [])
      if (!seen.has(w.sym)) { seen.add(w.sym); out.push({ sym: w.sym, means: w.means, step: s.n }); }
  return out;
})();

export const LA_LIMITS: readonly LessonLimit[] = [
  {
    id: "toy-not-engine",
    title: "Matrices of the figures",
    body: "The figures and examples evaluate this chapter's own arithmetic (linearAlgebraMath) on tables of "
      + "two or three equations, or on a small block-tridiagonal table. The engine appears as the source "
      + "file and line cited in each section's note; a test holds each citation to the text the section "
      + "says is there. The treatment of steepest descent and conjugate gradient follows Shewchuk, \"An Introduction to the "
      + "Conjugate Gradient Method Without the Agonizing Pain\" (1994); no number of this chapter is taken from it.",
  },
  {
    id: "lu-simplified",
    title: "Pivot selection and equilibration",
    body: "The engine selects the pivot of column k by the largest magnitude of the entries as given, as the "
      + "chapter's arithmetic does (src/solver/LU.cpp:71). A two-sided equilibration (row maxima, then "
      + "column maxima of the scaled rows) enters only the singularity test, so that the factorisation stops "
      + "when a pivot is below 1e-14 times the product of the two scales and the verdict does not depend on the "
      + "units of an equation or an unknown (src/solver/LU.cpp:99).",
  },
  {
    id: "no-cg-in-engine",
    title: "Conjugate gradient",
    body: "The engine contains no conjugate-gradient solver: its tables are small or block-structured and "
      + "are factored. The method belongs to tables too large to hold and to positive definite ones, and "
      + "is treated here as the counterpart of the factorisation on the quadratic of the section on "
      + "definiteness.",
  },
  {
    id: "exact-arithmetic",
    title: "Finite termination",
    body: "Conjugate gradient finishes in n steps only in exact arithmetic. With rounding the directions "
      + "lose their conjugacy, and a large problem takes more steps than unknowns; a preconditioner "
      + "restores the rate and lies outside this chapter.",
  },
  {
    id: "not-sparse-in-general",
    title: "Declared structure",
    body: "Block-Thomas elimination applies when each tray's equations couple only the neighbouring trays. "
      + "A recycle, a side stream or a pump-around adds entries outside the three block diagonals; the "
      + "engine checks the declaration and stops on a false one by name, and no answer is returned from "
      + "a wrong structure.",
  },
  {
    id: "no-eigen-svd",
    title: "Eigenvalues and norms",
    body: "Eigenvalues classify the quadratic form and a two-norm condition number measures the sensitivity "
      + "of the 2x2 examples; both have closed forms for two unknowns. For larger tables the chapter's "
      + "arithmetic uses a Jacobi iteration for the eigenvalues, and the engine uses neither.",
  },
];

export const LA_QUIZ: readonly QuizQuestion[] = [
  {
    id: "why-solve",
    q: "A Newton iteration has J = [[2, 1], [1, 3]] and F = (3, 4). What is the step Δx that solves J Δx = −F?",
    options: [
      "(1, 1)",
      "(−1, −1)",
      "(−1.5, −1.33)",
      "(−3, −4)",
    ],
    correct: 1,
    feedback: "The determinant is 2·3 − 1·1 = 5. By Cramer's rule Δx₁ = (−3·3 − 1·(−4))/5 = −1 and "
      + "Δx₂ = (2·(−4) − 1·(−3))/5 = −1. Dividing each component of −F by the diagonal "
      + "entry, which gives (−1.5, −1.33), ignores the coupling.",
    steps: [1],
  },
  {
    id: "lu-receipt",
    q: "A table of n = 200 equations is solved for 10 right-hand sides. Using (n³ − n)/3 operations to "
      + "factor and n² per solve, by what factor does one factorisation, reused, reduce the work "
      + "compared with a full elimination for every right-hand side?",
    options: [
      "About 1.2",
      "About 10",
      "About 8.8",
      "About 67",
    ],
    correct: 2,
    feedback: "Factorisation: (200³ − 200)/3 = 2.67e6 operations. Reused: 2.67e6 + 10·2e2² = 3.07e6. "
      + "Repeated: 10·(2.67e6 + 4e4) = 2.71e7. The ratio is 2.71e7/3.07e6 = 8.8; with more right-hand "
      + "sides it tends to (n³/3 + n²)/n², about 68.",
    steps: [2],
  },
  {
    id: "tiny-pivot",
    q: "The pair 1e-10 x₁ + x₂ = 1, x₁ + x₂ = 2 is eliminated. What is the multiplier without the row "
      + "interchange, and with it?",
    options: [
      "1e10 without, 1e-10 with",
      "1e-10 without, 1e10 with",
      "1 without, 1 with",
      "1e10 without, 1e10 with",
    ],
    correct: 0,
    feedback: "Without the interchange the multiplier is a21/a11 = 1/1e-10 = 1e10. With the interchange the "
      + "pivot is 1 and the multiplier is 1e-10/1 = 1e-10, so |m| ≤ 1 as partial pivoting guarantees.",
    steps: [3],
  },
  {
    id: "ill-conditioned",
    q: "A system has κ = 2e4 and its right-hand side is known to a relative error of 1e-12. What is the bound "
      + "on the relative error of the solution?",
    options: [
      "1e-12",
      "5e-17",
      "2e-4",
      "2e-8",
    ],
    correct: 3,
    feedback: "The bound is κ times the relative change of b: 2e4 · 1e-12 = 2e-8. About log₁₀(2e4) = 4.3 "
      + "digits are lost. The bound is attained only for the worst direction of δb.",
    steps: [4],
  },
  {
    id: "structure",
    q: "A column of N = 100 trays with n_v = 5 unknowns per tray has n = 500 unknowns. Using the counts "
      + "(n³ − n)/3 + n² for the dense solve and N((n_v³ − n_v)/3 + n_v²) + (N − 1)(3n_v³ + 2n_v²) for the "
      + "block solve, by what factor is the block solve cheaper?",
    options: [
      "About 8",
      "About 86",
      "About 5",
      "About 860",
    ],
    correct: 3,
    feedback: "Dense: (1.25e8 − 500)/3 + 2.5e5 = 4.19e7 operations. Block: 100·(40 + 25) + 99·(375 + 50) = "
      + "6500 + 42075 = 4.86e4. The ratio is 4.19e7/4.86e4 = 863.",
    steps: [5],
  },
  {
    id: "bowl",
    q: "The symmetric table A = [[1, 2], [2, 1]] has eigenvalues 3 and −1. What is the surface of f = ½ x'Ax, "
      + "and what do the pivots of the elimination show?",
    options: [
      "A bowl; the pivots are 1 and 3",
      "A saddle; the pivots are 1 and −3",
      "A dome; the pivots are −1 and −3",
      "A ridge; the pivots are 1 and 0",
    ],
    correct: 1,
    feedback: "One eigenvalue is negative, so x'Ax changes sign with the direction (it is −2 at (1, −1)): "
      + "the table is indefinite and the surface a saddle. The elimination subtracts 2 times row 1 from "
      + "row 2: the second pivot is 1 − 2·2 = −3, not positive. The product of the pivots, −3, equals "
      + "the determinant and the product of the eigenvalues.",
    steps: [6, 7],
  },
  {
    id: "cg",
    q: "For κ = 100, what is the worst-case factor by which steepest descent reduces the energy-norm "
      + "error per step, (κ − 1)/(κ + 1)?",
    options: [
      "0.980",
      "0.500",
      "0.818",
      "0.010",
    ],
    correct: 0,
    feedback: "(100 − 1)/(100 + 1) = 0.980: 2% of the error is removed per step, so reducing it by 1e-6 may "
      + "take about 690 steps. For κ = 10 the factor is 0.818. Conjugate gradient, at the same "
      + "κ, finishes an n-unknown problem in n steps in exact arithmetic.",
    steps: [8],
  },
  {
    id: "newton-1d-next",
    q: "Newton's method on f(x) = x² − 2 is at x = 1.5. What is the next x?",
    options: [
      "1.25",
      "1.4167",
      "1.3333",
      "1.5",
    ],
    correct: 1,
    feedback: "At x = 1.5 the value is f = 0.25 and the slope is f' = 2x = 3. The step is −f/f' = −0.0833, so the "
      + "next x is 1.4167. Subtracting f alone (1.25) forgets to divide by the slope.",
    steps: [1],
  },
  {
    id: "step-1d",
    q: "At x = 2 a function has slope 2. In one valley its curvature is 10 and in another it is 1. What are "
      + "the two Newton step lengths −g'/g''?",
    options: [
      "0.2 in the narrow valley and 2 in the wide one",
      "2 in the narrow valley and 0.2 in the wide one",
      "2 in both, because the slope is the same",
      "20 and 2",
    ],
    correct: 0,
    feedback: "The step is −g'/g'': −2/10 = −0.2 for curvature 10 and −2/1 = −2 for curvature 1. The slope says which "
      + "way is down; the curvature says how far: the bottom of a narrow valley is near, that of a wide one is far.",
    steps: [6],
  },
  {
    id: "grad-zero-hessian",
    q: "At a point the gradient is zero and the Hessian has the eigenvalues 3 and −1. Is the point a minimum?",
    options: [
      "Yes, the positive eigenvalue decides",
      "No, it is a maximum",
      "No, it is a saddle: along one direction the ground goes down",
      "Yes, because the gradient is zero",
    ],
    correct: 2,
    feedback: "A minimum needs every eigenvalue positive. One eigenvalue is negative, so along its direction the "
      + "ground falls away on both sides: a saddle, a pass between two peaks. A zero gradient alone does not "
      + "separate a minimum, a maximum and a saddle.",
    steps: [6],
  },
  {
    id: "pretend-bowl",
    q: "A solver forces its curvature table to be positive definite while it walks. Why is that not cheating?",
    options: [
      "The forced table only chooses the next step; the stopping test reads the true gradient",
      "The forced table equals the true Hessian at the answer",
      "A forced bowl cannot be wrong",
      "Saddles do not occur in process models",
    ],
    correct: 0,
    feedback: "The pretended bowl is a walking stick: it makes every step go down. Arrival is judged on the real "
      + "ground. The danger is that the true gradient is also zero on a saddle, so a final look at the true "
      + "curvature is needed; Choupo's SQP does not make that check.",
    steps: [6],
  },
];
