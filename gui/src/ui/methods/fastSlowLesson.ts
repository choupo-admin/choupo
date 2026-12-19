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
  fastSlowLesson -- the text of the `fast-and-slow` EduTool, a handbook
  chapter: "Separation of time scales: when a fast variable obeys a slow one".

  THE ARGUMENT.  A fast variable that has settled is replaced by the
  algebraic relation that makes its own rate zero.  What is left is a model
  with fewer variables and fewer constants, valid inside a window of the
  ratio of time scales.  Three linear case studies, each a full and a reduced
  engine run (gui/src/case/fastSlow.ts), measure the error of the reduction
  against the ratio; the closed form of the error is derived in the
  second section.  The last section puts the reduced laws beside the
  correlations of engineering practice.

  Every `file:line` below is held to its text by gui/tests/fastSlow.test.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const FAST_SLOW_OPENING = "A model with two parts that change at different speeds can be reduced.  If "
  + "the fast part has a time scale \\(\\tau_\\mathrm{fast}\\) short against the time scale "
  + "\\(\\tau_\\mathrm{slow}\\) of the quantity of interest, the ratio "
  + "\\(\\varepsilon = \\tau_\\mathrm{fast}/\\tau_\\mathrm{slow}\\) is small, the fast variable reaches within a "
  + "time of order \\(\\varepsilon\\tau_\\mathrm{slow}\\) the value its own equation allows for the current slow "
  + "variable, and the differential equation of the fast variable is replaced by the algebraic condition that its "
  + "rate is zero (Tikhonov; Fenichel; Segel and Slemrod).  The reduced model has fewer variables and fewer "
  + "constants, and its error falls with \\(\\varepsilon\\): for two linear first-order parts the largest error "
  + "is \\(\\varepsilon^{1/(1-\\varepsilon)}\\), close to \\(\\varepsilon\\).  The figure is the engine's own run "
  + "of the full and of the reduced model of two mixing tanks in series, with the ratio of their {@time-constant|time constants} "
  + "set by the slider.  Two reactor cases follow on the same arithmetic: a fast equilibrium feeding a slow step, "
  + "and a fast-consumed intermediate.  The reduced law that remains is what an engineering correlation is: an "
  + "algebraic relation that holds inside a window of \\(\\varepsilon\\).";

export const FAST_SLOW_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Reduction of a fast variable",
    body: "A model with a slow variable x and a fast variable y can be written with the fast equation "
      + "multiplied by a small number \\(\\varepsilon\\), the ratio of the fast time scale to the slow one.  "
      + "On the time scale of x the variable y relaxes in a layer of duration of order \\(\\varepsilon\\) "
      + "towards a root of g, \\(y = h(x)\\), provided that root is stable, \\(\\partial g/\\partial y < 0\\).  "
      + "Beyond the layer y follows x, so y is eliminated and x is integrated alone with \\(h(x)\\) in place of "
      + "y.  The reduced model neglects the layer, which is the source of its error; the error of the slow variable "
      + "is of order \\(\\varepsilon\\) (Tikhonov's theorem; Segel and Slemrod, the quasi-steady-state "
      + "assumption as a singular perturbation).  The reduction is exact only in the limit.  "
      + "Two forms occur in reaction engineering: a fast reversible step at equilibrium (the partial-equilibrium "
      + "assumption) and a fast-consumed intermediate at a steady state (the Bodenstein quasi-steady-state "
      + "assumption, treated in the texts on reaction mechanisms).",
    formula: String.raw`\begin{aligned} \frac{\mathrm{d}x}{\mathrm{d}t} &= f(x, y) \\ \varepsilon\,\frac{\mathrm{d}y}{\mathrm{d}t} &= g(x, y) \;\xrightarrow{\;\varepsilon \to 0\;}\; g(x, y) = 0, \quad y = h(x) \end{aligned}`,
    where: [
      { sym: "x", means: "slow variable" },
      { sym: "y", means: "fast variable, eliminated by the reduction" },
      { sym: "t", means: "time, on the slow clock", unit: "s" },
      { sym: "\\mathrm{d}x", means: "a small change of x" },
      { sym: "\\mathrm{d}y", means: "a small change of y" },
      { sym: "\\mathrm{d}t", means: "a small interval of time", unit: "s" },
      { sym: "f", means: "right-hand side of the slow equation" },
      { sym: "g", means: "right-hand side of the fast equation" },
      { sym: "h", means: "the stable root of g(x, y) = 0, y as a function of x" },
      { sym: "\\varepsilon", means: "ratio of the fast time scale to the slow one" },
    ],
    note: "In the engine: each case study is a pair of tutorial cases, a full model with every variable "
      + "integrated and a reduced model in which the fast part is a quasi-steady unit (`quasiSteady`) or "
      + "a rate law written as an `expression` (src/dynamicDriver/DynamicDriver.cpp, src/unitOperations/reactor/).  "
      + "The error is the difference of the two engine runs.",
  },
  {
    n: 2,
    title: "Two tanks in series: size of the error",
    body: "A feed of 1 mol/s runs through a mixing tank holding 1000 mol and then through one holding 50 mol, "
      + "both of constant holdup and well mixed.  Both start full of A; from t = 0 the feed is the tracer B.  "
      + "The {@time-constant|time constant} of a tank is its holdup over the flow through it: \\(\\tau_s\\) = 1000 s and "
      + "\\(\\tau_f\\) = 50 s, so \\(\\varepsilon\\) = 0.05.  The reduction replaces the small tank by its "
      + "quasi-steady relation, outlet equal to inlet.  Because both parts are linear and first order, the error "
      + "can be derived in closed form.  With the time made dimensionless on the slow clock, "
      + "\\(s = t/\\tau_s\\), the big tank gives \\(x_s = 1 - \\mathrm{e}^{-s}\\), the small tank "
      + "\\(x_f = 1 - (\\mathrm{e}^{-s} - \\varepsilon\\,\\mathrm{e}^{-s/\\varepsilon})/(1-\\varepsilon)\\), and the "
      + "gap is the difference of the two.  It starts at zero, rises while the small tank lags, and falls as the "
      + "lag decays; its maximum depends on \\(\\varepsilon\\) alone.",
    derivation: [
      { step: "A tracer balance on each tank of constant holdup:",
        eq: String.raw`\begin{aligned} \tau_s\,\frac{\mathrm{d}x_s}{\mathrm{d}t} &= x_\mathrm{in} - x_s \\ \tau_f\,\frac{\mathrm{d}x_f}{\mathrm{d}t} &= x_s - x_f \end{aligned}` },
      { step: "Division of the second by τ_s gives the fast equation of the previous section, with "
          + "ε = τ_f/τ_s.  The limit leaves an algebraic relation:",
        eq: String.raw`\begin{aligned} \varepsilon\,\tau_s\,\frac{\mathrm{d}x_f}{\mathrm{d}t} &= x_s - x_f \\ &\xrightarrow{\;\varepsilon \to 0\;}\; x_f = x_s \end{aligned}` },
      { step: "For a unit step in the feed, with s = t/τ_s, the gap between the reduced and the full outlet is:",
        eq: String.raw`d(s) = x_s - x_f = \frac{\varepsilon\,\bigl(\mathrm{e}^{-s} - \mathrm{e}^{-s/\varepsilon}\bigr)}{1 - \varepsilon}` },
      { step: "Setting the derivative of d with respect to s to zero gives exp(−s/ε) = ε exp(−s), "
          + "hence the time of the largest gap, and substitution in d(s) gives its value:",
        eq: String.raw`\begin{aligned} s^* &= \frac{\varepsilon\,\ln(1/\varepsilon)}{1 - \varepsilon} \\ d_\mathrm{max} &= \varepsilon\,\mathrm{e}^{-s^*} = \varepsilon^{1/(1-\varepsilon)} \approx \varepsilon \end{aligned}` },
    ],
    formula: String.raw`\varepsilon = \frac{\tau_f}{\tau_s}, \qquad \tau = \frac{n}{F}, \qquad d_\mathrm{max} = \varepsilon^{1/(1-\varepsilon)}`,
    where: [
      { sym: "\\tau_s", means: "time constant of the big (slow) tank", unit: "s" },
      { sym: "\\tau_f", means: "time constant of the small (fast) tank", unit: "s" },
      { sym: "\\tau", means: "time constant of a tank", unit: "s" },
      { sym: "n", means: "holdup of the tank", unit: "mol" },
      { sym: "F", means: "flow through the tank", unit: "mol/s" },
      { sym: "x_s", means: "tracer mole fraction in the big tank, and leaving it" },
      { sym: "x_f", means: "tracer mole fraction in the small tank, and leaving the plant" },
      { sym: "x_\\mathrm{in}", means: "tracer mole fraction of the feed (1 after t = 0)" },
      { sym: "\\mathrm{d}x_s", means: "a small change of the big tank's fraction" },
      { sym: "\\mathrm{d}x_f", means: "a small change of the small tank's fraction" },
      { sym: "s", means: "time on the slow clock, t over τ_s" },
      { sym: "s^*", means: "time of the largest gap on the slow clock" },
      { sym: "d", means: "gap between the reduced and the full outlet, in mole fraction" },
      { sym: "d_\\mathrm{max}", means: "largest value of the gap over all times" },
      { sym: "\\mathrm{d}d", means: "a small change of the gap" },
      { sym: "\\mathrm{d}s", means: "a small interval of dimensionless time" },
      { sym: "\\mathrm{e}", means: "base of the natural logarithm" },
      { sym: "\\ln", means: "natural logarithm" },
    ],
    note: "In the engine: unsteady07_fast_tank_full holds two `dynamicCSTR` vessels; unsteady08_fast_tank_reduced "
      + "holds the small tank as a `storageTank` (outlet equal to inlet) wrapped as `quasiSteady`.  The driver "
      + "passes each unit's outlet to the next once per driver step (0.25 s), a staggered coupling the closed "
      + "form lacks; the engine's gap exceeds the closed form slightly.",
  },
  {
    n: 3,
    title: "Fast equilibrium feeding a slow step",
    body: "In a closed vessel A turns into B and B back into A, both fast, while B turns slowly into C.  The "
      + "full model integrates the three rates; the case is batch30_fast_equilibrium_full with "
      + "\\(k_f\\) = 0.1 1/s, \\(k_r\\) = 0.025 1/s and \\(k\\) = 0.001 1/s, so K = 4 and "
      + "\\(\\varepsilon = k/k_f\\) = 0.01.  After a short first moment A and B satisfy "
      + "\\(n_B = K n_A\\) and only their sum moves, as one pool that drains into C at the rate of the B it "
      + "contains.  The reduced model, batch31_fast_equilibrium_reduced, integrates that pool with one lumped "
      + "constant; the fast rate constants do not appear in it.  The error is the C the full model fails to make "
      + "while B forms.  During the layer the shortfall of B against its equilibrium value decays at the rate "
      + "\\(k_f + k_r\\), so to first order the C not made is the slow rate times the equilibrium amount of B "
      + "over that rate.",
    derivation: [
      { step: "The three first-order rates:",
        eq: String.raw`\begin{aligned} \frac{\mathrm{d}n_A}{\mathrm{d}t} &= -k_f n_A + k_r n_B \\ \frac{\mathrm{d}n_B}{\mathrm{d}t} &= k_f n_A - k_r n_B - k\,n_B \end{aligned}` },
      { step: "The fast pair sets its own ratio when k_f and k_r are large against k:",
        eq: String.raw`\begin{aligned} k_f n_A &= k_r n_B \\ \Rightarrow\; n_B &= K n_A, \quad K = \frac{k_f}{k_r} \end{aligned}` },
      { step: "Addition of the two balances cancels the fast terms; the pool decays with one lumped constant:",
        eq: String.raw`\begin{aligned} \frac{\mathrm{d}P}{\mathrm{d}t} &= -k\,n_B = -\frac{k\,K}{1 + K}\,P \\ P &= n_A + n_B \end{aligned}` },
      { step: "The layer: B starts at zero and approaches its equilibrium amount K P/(1+K) at the rate "
          + "λ = k_f + k_r = k_f(1+K)/K.  The C not made over the layer, as a fraction of the charge "
          + "P_0, is:",
        eq: String.raw`\frac{k\,n_B^\mathrm{eq}}{\lambda\,P_0} = \Bigl(\frac{K}{1+K}\Bigr)^{2}\frac{k}{k_f} = \Bigl(\frac{K}{1+K}\Bigr)^{2}\varepsilon` },
    ],
    formula: String.raw`\varepsilon = \frac{k}{k_f}, \qquad r = \frac{k\,K}{1+K}\,c_P, \qquad d_\mathrm{max} \approx \Bigl(\frac{K}{1+K}\Bigr)^{2}\varepsilon`,
    where: [
      { sym: "n_A", means: "amount of A in the vessel", unit: "kmol" },
      { sym: "n_B", means: "amount of B", unit: "kmol" },
      { sym: "n_B^\\mathrm{eq}", means: "amount of B at equilibrium with A", unit: "kmol" },
      { sym: "\\mathrm{d}n_A", means: "a small change of the amount of A", unit: "kmol" },
      { sym: "\\mathrm{d}n_B", means: "a small change of the amount of B", unit: "kmol" },
      { sym: "k_f", means: "rate constant of A to B (fast)", unit: "1/s" },
      { sym: "k_r", means: "rate constant of B to A (fast)", unit: "1/s" },
      { sym: "k", means: "rate constant of B to C (slow)", unit: "1/s" },
      { sym: "K", means: "{@equilibrium-constant|equilibrium constant} of the fast pair, the forward over the reverse rate constant" },
      { sym: "P", means: "the pool, A and B together", unit: "kmol" },
      { sym: "P_0", means: "the pool at t = 0, the charge", unit: "kmol" },
      { sym: "\\mathrm{d}P", means: "a small change of the pool", unit: "kmol" },
      { sym: "\\lambda", means: "rate at which the fast pair approaches equilibrium", unit: "1/s" },
      { sym: "r", means: "reduced rate of making C per reactor volume", unit: "kmol/(m³ s)" },
      { sym: "c_P", means: "concentration of the pool, P over the vessel volume, in kmol/m³ as the engine prints it", unit: "kmol/m³" },
      { sym: "d_\\mathrm{max}", means: "largest gap, in fraction of the charge" },
    ],
    note: "In the engine: the reduced case writes the pool law as an `expression` rate law with the parameters k and K "
      + "(batch31_fast_equilibrium_reduced, constant/reactions).  The slider moves \\(k_f\\) and \\(k_r\\) together at "
      + "K = 4, so the reduced answer is the same at every stop.",
  },
  {
    n: 4,
    title: "Quasi-steady intermediate",
    body: "A turns into an intermediate I and I into the product P, both first order, with \\(k_1\\) = 0.001 1/s "
      + "and \\(k_2\\) = 0.1 1/s (batch32_fast_intermediate_full), so \\(\\varepsilon = k_1/k_2\\) = 0.01.  "
      + "If I is used up much faster than it is made, its two rates balance after a short first moment, its amount "
      + "is \\(n_I = (k_1/k_2)\\,n_A\\) and P is made as fast as A is consumed.  The reduced model "
      + "(batch33_fast_intermediate_reduced) runs A to P at \\(k_1 c_A\\) and carries no \\(k_2\\).  In a closed "
      + "vessel the P by which the reduced model is ahead is exactly the I in transit, so the gap equals the "
      + "largest amount of I.  That amount is the same function as the gap of the two tanks: with "
      + "\\(s = k_1 t\\) the intermediate follows the expression of the previous derivation.",
    derivation: [
      { step: "The two first-order steps:",
        eq: String.raw`\begin{aligned} \frac{\mathrm{d}n_A}{\mathrm{d}t} &= -k_1 n_A \\ \frac{\mathrm{d}n_I}{\mathrm{d}t} &= k_1 n_A - k_2 n_I \\ \frac{\mathrm{d}n_P}{\mathrm{d}t} &= k_2 n_I \end{aligned}` },
      { step: "Setting the intermediate's rate to zero:",
        eq: String.raw`\begin{aligned} n_I &= \frac{k_1}{k_2}\,n_A \\ \Rightarrow\; \frac{\mathrm{d}n_P}{\mathrm{d}t} &= k_1 n_A \end{aligned}` },
      { step: "The exact amount of I, from n_A = n_A0 exp(−k_1 t), with ε = k_1/k_2 "
          + "and s = k_1 t, is the gap d(s) of the two tanks, whose maximum is ε^(1/(1−ε)):",
        eq: String.raw`\frac{n_I}{n_{A0}} = \frac{k_1\,\bigl(\mathrm{e}^{-k_1 t} - \mathrm{e}^{-k_2 t}\bigr)}{k_2 - k_1} = \frac{\varepsilon\,\bigl(\mathrm{e}^{-s} - \mathrm{e}^{-s/\varepsilon}\bigr)}{1 - \varepsilon}` },
    ],
    formula: String.raw`\varepsilon = \frac{k_1}{k_2}, \qquad r = k_1\,c_A, \qquad d_\mathrm{max} = \varepsilon^{1/(1-\varepsilon)}`,
    where: [
      { sym: "n_A", means: "amount of A", unit: "kmol" },
      { sym: "n_{A0}", means: "amount of A at t = 0", unit: "kmol" },
      { sym: "n_I", means: "amount of the intermediate", unit: "kmol" },
      { sym: "n_P", means: "amount of the product", unit: "kmol" },
      { sym: "\\mathrm{d}n_A", means: "a small change of the amount of A", unit: "kmol" },
      { sym: "\\mathrm{d}n_I", means: "a small change of the amount of I", unit: "kmol" },
      { sym: "\\mathrm{d}n_P", means: "a small change of the amount of P", unit: "kmol" },
      { sym: "k_1", means: "rate constant of A to I (slow)", unit: "1/s" },
      { sym: "k_2", means: "rate constant of I to P (fast)", unit: "1/s" },
      { sym: "r", means: "reduced rate of making P per reactor volume", unit: "kmol/(m³ s)" },
      { sym: "c_A", means: "concentration of A, in kmol/m³ as the engine prints it", unit: "kmol/m³" },
      { sym: "s", means: "dimensionless time, k_1 t" },
      { sym: "d_\\mathrm{max}", means: "largest gap, in fraction of the charge" },
    ],
    note: "In the engine: the reduced case writes A to P at \\(k_1 c_A\\) as an `expression` rate law "
      + "(batch33_fast_intermediate_reduced).  The two tanks and the intermediate are the same pair of "
      + "equations, with \\(k_1\\) in place of \\(1/\\tau_s\\) and \\(k_2\\) in place of \\(1/\\tau_f\\), so "
      + "the engine's two cases give the same gap at the same \\(\\varepsilon\\).",
  },
  {
    n: 5,
    title: "Validity window at a stated tolerance",
    body: "A reduced law is used inside the range of \\(\\varepsilon\\) where its error stays under the "
      + "{@convergence-criterion|tolerance} of the calculation.  For the linear cases the largest error is known as a function of "
      + "\\(\\varepsilon\\), so the relation can be inverted: the window is \\(\\varepsilon \\le "
      + "\\varepsilon_\\mathrm{max}(\\mathrm{tol})\\).  Because \\(\\varepsilon^{1/(1-\\varepsilon)}\\) is "
      + "slightly smaller than \\(\\varepsilon\\), \\(\\varepsilon_\\mathrm{max}\\) is slightly larger than "
      + "the tolerance; for the fast equilibrium the first-order estimate gives "
      + "\\(\\varepsilon_\\mathrm{max} = \\mathrm{tol}\\,((1+K)/K)^2\\).  A window of \\(\\varepsilon\\) is a "
      + "condition on two rate constants (or two time constants): it states how much faster the fast part has to "
      + "be, and a design that uses the reduced law outside it has lost the assumption that made the law simple.  "
      + "The engine measures the same window directly: the full model is run at each slider stop and the stops "
      + "whose gap is within the tolerance form the window.",
    formula: String.raw`\varepsilon_\mathrm{max}^{1/(1-\varepsilon_\mathrm{max})} = \mathrm{tol} \quad\Rightarrow\quad \varepsilon_\mathrm{max} \ge \mathrm{tol}`,
    where: [
      { sym: "\\varepsilon_\\mathrm{max}", means: "largest ratio of time scales for which the reduced law stays within the tolerance" },
      { sym: "\\mathrm{tol}", means: "tolerance on the largest gap, as a fraction of the step or of the charge" },
    ],
    note: "In the engine: the window sweep runs the full case once per slider stop and reads the largest gap against "
      + "the one reduced run; the edge of the window is a slider stop, so it is coarser than the closed form.",
  },
  {
    n: 6,
    title: "Cost of the full model and the explicit step bound",
    body: "The fast constants also set the cost of the full model.  A fixed-step explicit Runge-Kutta method of "
      + "order four applied to a decaying mode \\(\\mathrm{d}y/\\mathrm{d}t = -\\lambda y\\) multiplies y at each "
      + "step by the stability polynomial \\(R(z)\\), \\(z = -\\lambda\\,\\Delta t\\), and the product stays "
      + "bounded only while \\(\\lvert R(z)\\rvert \\le 1\\), which on the real axis holds for "
      + "\\(\\lambda\\,\\Delta t \\le 2.785\\) (Hairer and Wanner, Solving Ordinary Differential Equations II, "
      + "chapter IV.2).  Over a run of length \\(t_\\mathrm{end}\\) the step count has the lower bound below, "
      + "which grows in proportion to the fastest rate.  An implicit adaptive integrator spends a few steps on the "
      + "first moment and then strides on the slow clock, so its count changes little with the fast rate; the "
      + "gain of the reduction is then the fast constants that no longer need to be known, more than speed.",
    formula: String.raw`R(z) = 1 + z + \frac{z^2}{2} + \frac{z^3}{6} + \frac{z^4}{24}, \qquad N \ge \frac{\lambda_\mathrm{fast}\,t_\mathrm{end}}{2.785}`,
    where: [
      { sym: "R", means: "stability polynomial of the classical fourth-order Runge-Kutta method" },
      { sym: "z", means: "the product of the mode's rate and the step, with the sign of the decay" },
      { sym: "\\lambda", means: "decay rate of a mode", unit: "1/s" },
      { sym: "\\lambda_\\mathrm{fast}", means: "decay rate of the fastest mode", unit: "1/s" },
      { sym: "\\Delta t", means: "integration step", unit: "s" },
      { sym: "t_\\mathrm{end}", means: "length of the run", unit: "s" },
      { sym: "N", means: "number of fixed explicit steps" },
      { sym: "y", means: "a decaying mode" },
      { sym: "\\mathrm{d}y", means: "a small change of the mode" },
      { sym: "\\mathrm{d}t", means: "a small interval of time", unit: "s" },
    ],
    note: "In the engine: the reactor cases run `timeStepping adaptive` (Rosenbrock23, rtol 1e-6, atol 1e-12 kmol, "
      + "deltaTmax 20 s in the case's controlDict) and print one history line per accepted step at verbosity 3; "
      + "the tank cases run a fixed RK4 step of 0.25 s declared in the case.",
  },
  {
    n: 7,
    title: "Reduced laws in engineering practice",
    body: "Each reduction above left a law with fewer variables, an algebraic relation in place of a "
      + "differential equation, and a window of \\(\\varepsilon\\).  Correlations of engineering practice have "
      + "the same structure: something fast is assumed to have settled on something slow, and the correlation "
      + "fails where that stops being true.  The table lists the three reduced laws of the chapter beside "
      + "correlations of other models, with what was assumed settled, where the engine holds it, and the limit.",
    formula: String.raw`\begin{aligned} \varepsilon\,\frac{\mathrm{d}y}{\mathrm{d}t} &= g(x, y) \\ &\longrightarrow\; g(x, y) = 0 \\ &\longrightarrow\; \text{a law in } x \text{ alone, valid for } \varepsilon \le \varepsilon_\mathrm{max} \end{aligned}`,
    where: [
      { sym: "x", means: "slow variable" },
      { sym: "y", means: "fast variable" },
      { sym: "g", means: "right-hand side of the fast equation" },
      { sym: "\\mathrm{d}y", means: "a small change of y" },
      { sym: "\\mathrm{d}t", means: "a small interval of time", unit: "s" },
      { sym: "\\varepsilon", means: "ratio of the fast time scale to the slow one" },
      { sym: "\\varepsilon_\\mathrm{max}", means: "largest ratio for which the law stays within the tolerance" },
      { sym: "t", means: "time", unit: "s" },
    ],
  },
];

/** The table of reduced laws: a law, what was assumed settled, where the engine holds it, its limit. */
export interface SimpleLaw {
  law: string;
  slaved: string;
  where: string;
  price: string;
  tool?: "thiele" | "correlation-simplicity";
}
export const SIMPLE_LAWS: readonly SimpleLaw[] = [
  {
    law: "Two tanks reduced to one tank and one time constant",
    slaved: "The small tank's content, settled on what leaves the big one.",
    where: "The two-tank case pair, unsteady07 and unsteady08.",
    price: "The lag of the small tank is lost; the window is the \\(\\varepsilon\\) the tolerance allows.",
  },
  {
    law: "A fast equilibrium reduced to one pool and the lumped rate constant \\(kK/(1+K)\\)",
    slaved: "The ratio of A to B, settled at its equilibrium.",
    where: "The case pair batch30 and batch31.",
    price: "The first moment, while B forms, is lost; the speed of the fast pair cannot be recovered from the reduced law.",
  },
  {
    law: "An intermediate reduced to a rate law in the stable species alone, \\(k_1 c_A\\)",
    slaved: "The intermediate, settled where its two rates balance.",
    where: "The case pair batch32 and batch33.",
    price: "The intermediate in transit is lost; \\(k_2\\) cannot be fitted from the product curve.",
  },
  {
    law: "The effectiveness factor of a catalyst pellet",
    slaved: "The concentration profile inside the pellet, settled at every instant on the "
      + "concentration outside it: diffusion and reaction inside are fast against the "
      + "changes of the bulk.",
    where: "The pellet chapter solves that steady profile and reads the effectiveness factor off it.",
    price: "It holds while the pellet's own time to settle is short against the bed's; a "
      + "pellet that has not settled is not described by one number.",
    tool: "thiele",
  },
  {
    law: "A film coefficient or a friction factor",
    slaved: "The thin layer next to a wall, settled point by point on the main flow "
      + "outside it.",
    where: "The sister chapter derives the laminar flat-plate law from that idea and shows "
      + "where turbulence lacks a clean gap.",
    price: "It holds in the regime it was derived or fitted for; across the laminar to "
      + "turbulent transition the layer no longer obeys one outer number.",
    tool: "correlation-simplicity",
  },
  {
    law: "A membrane module solved as steady inside a tank's start-up",
    slaved: "The module, which holds almost no liquid, settled at every instant on the "
      + "tank it is fed from.",
    where: "tutorials/unsteady/unsteady03_nf_feed_and_bleed_startup wraps the module as "
      + "quasiSteady; the engine announces such a unit as solved at the SAME INSTANT as "
      + "its inlet (DynamicDriver.cpp:838).",
    price: "Nothing accumulates in the module, so the transient has the tank's time "
      + "constant alone; a module with real holdup would need its own.",
  },
  {
    law: "A loop with a vessel on none of its units",
    slaved: "Everything: every unit on the loop has been made quasi-steady.",
    where: "The engine refuses to integrate it (DynamicDriver.cpp:880-883): \"form a "
      + "loop in which NO unit holds an inventory (all quasiSteady) -- such a loop has "
      + "no time constant and is a steady recycle.  Put a vessel (e.g. dynamicCSTR) on "
      + "the loop, or solve it with choupoSolve's tear machinery.\"",
    price: "With every fast part settled, no slow part remains to integrate: the "
      + "reduction has consumed the whole model, and what remains is a steady problem.",
  },
];

/** The sentence on validity windows, with its citation into the engine. */
export const WINDOW_SENTENCE = "A correlation in the engine is an object "
  + "with a validity window and a citation, not a bare formula: the friction factor "
  + "correlations each publish \"the window its OWN authors stated\" "
  + "(FrictionFactorCorrelation.H:128) and their primary citation "
  + "(FrictionFactorCorrelation.H:133).  The window is where the fast part that was "
  + "slaved has settled; outside it the simple law has lost the assumption that made "
  + "it simple.";

export const FAST_SLOW_LIMITS: readonly LessonLimit[] = [
  {
    id: "linear",
    title: "Linear first-order models",
    body: "The three case studies are linear and first order, which is why the closed form fits two of them "
      + "exactly and the third to first order.  In a nonlinear model the reduction can fail in other ways "
      + "(several roots of the fast relation, a root that loses stability, or a layer that is not "
      + "of order epsilon), which these cases cannot show.",
  },
  {
    id: "synthetic",
    title: "Author-set species and constants",
    body: "A, B and C are the corpus's synthetic stand-ins, and every rate constant and holdup is chosen for the "
      + "chapter; each number is an assumption of the case.  The reactors are isothermal, so no heat of "
      + "reaction enters.",
  },
  {
    id: "consistent-start",
    title: "Initial conditions and the slow path",
    body: "The two tanks start where the reduced model starts (both full of A), so the gap of the tank case is "
      + "the lag alone.  The reactors start with A only, off the relation the reduction assumes (no B, no I), "
      + "so their gap includes the first moment while the fast part settles; that is the layer of the "
      + "derivation.",
  },
  {
    id: "cost",
    title: "Step counts",
    body: "For the two reactors the cost is the number of steps the adaptive Rosenbrock23 integrator accepted, "
      + "counted from the step history the engine prints, which includes at least one step per written "
      + "instant.  The tank case runs a fixed RK4 step and the time-integrated driver publishes no count: both "
      + "of its runs take the same declared number of steps.  The explicit-step bound is arithmetic on the "
      + "fastest rate constant, not a run.",
  },
  {
    id: "hand-off",
    title: "Staggered coupling of the tank case",
    body: "The driver passes the big tank's outlet to the small one once per driver step, so a delay of order "
      + "one step is added to the lag of the small tank.  The step is held at 0.25 s for both models, against "
      + "a smallest small-tank time constant of 10 s; the excess of the engine's gap over the closed form "
      + "is a fraction of a percent at the default ratio and grows as the ratio falls.",
  },
  {
    id: "browser",
    title: "Execution in the browser",
    body: "Each curve is a run of the engine compiled to WebAssembly, on the six tutorial cases with one "
      + "declared number changed.",
  },
];

/** The problems at the foot of the chapter.  Each is quantitative and carries its worked answer
 *  in the feedback; the position of the correct option varies. */
export const FAST_SLOW_QUIZ: readonly QuizQuestion[] = [
  {
    id: "small-tank", steps: [2],
    q: "A feed of 2 mol/s runs through a tank holding 2400 mol and then through one holding 60 mol, both well "
      + "mixed.  The small tank is replaced by outlet equal to inlet.  What is the largest difference in "
      + "tracer mole fraction between the full and the reduced outlet after a step in the feed?",
    options: ["0.025", "0.050", "0.0227", "0.0000"],
    correct: 2,
    feedback: "τ_s = 2400/2 = 1200 s, τ_f = 60/2 = 30 s, ε = 0.025.  The largest gap is ε^(1/(1−ε)) = "
      + "0.025^1.0256 = 0.0227, slightly under ε (Two tanks in series: size of the error).",
  },
  {
    id: "time-of-gap", steps: [2],
    q: "For the tanks of the previous problem, at what time after the step is the gap the largest?",
    options: ["30 s", "114 s", "1200 s", "2400 s"],
    correct: 1,
    feedback: "s* = ε ln(1/ε)/(1−ε) = 0.025 × 3.689/0.975 = 0.0946, so t* = 1200 s × 0.0946 = 114 s: later "
      + "than τ_f = 30 s, because the gap needs the small tank to lag a rising input (Two tanks in series: "
      + "size of the error).",
  },
  {
    id: "equilibrium-gap", steps: [3],
    q: "A and B interconvert with k_f = 0.3 1/s and k_r = 0.1 1/s, and B turns into C with k = 0.002 1/s.  "
      + "To first order in ε, what fraction of the charge is the largest difference in C between the full "
      + "model and the pool model?",
    options: ["0.0067", "0.0150", "0.0200", "0.00375"],
    correct: 3,
    feedback: "K = k_f/k_r = 3 and ε = k/k_f = 0.00667.  The shortfall is (K/(1+K))² ε = 0.5625 × 0.00667 = "
      + "0.00375, that is 0.375 % of the charge.  The lumped constant of the pool law is kK/(1+K) = "
      + "0.0015 1/s (Fast equilibrium feeding a slow step).",
  },
  {
    id: "window", steps: [4, 5],
    q: "An intermediate is made with k_1 = 2e-4 1/s.  The product's tolerance is 1 % of the charge.  What is "
      + "the smallest k_2 for which the intermediate may be dropped from the model?",
    options: ["0.0200 1/s", "0.0191 1/s", "0.0019 1/s", "0.200 1/s"],
    correct: 1,
    feedback: "The gap is ε^(1/(1−ε)) = 0.01; ε_max = 0.0105 (a little above the tolerance, because the gap is "
      + "slightly under ε), so k_2 = k_1/ε_max = 2e-4/0.0105 = 0.0191 1/s (Validity window at a stated "
      + "tolerance).",
  },
  {
    id: "explicit-steps", steps: [6],
    q: "A model has a fastest decay rate of 0.5 1/s and is integrated for 5000 s with a fixed-step explicit RK4.  "
      + "What is the least number of steps that keeps it stable?",
    options: ["90", "5000", "898", "1800"],
    correct: 2,
    feedback: "The step is limited by λ Δt ≤ 2.785, so Δt ≤ 2.785/0.5 = 5.57 s and N ≥ 5000/5.57 = 898.  "
      + "A reduced model without the fast mode is free of that limit (Cost of the full model and the "
      + "explicit step bound).",
  },
  {
    id: "unit-ratio", steps: [2, 4],
    q: "Two tanks in series have equal time constants (ε = 1).  What is the largest difference between the full "
      + "outlet and the outlet of a reduction that removes the second tank?",
    options: ["0.25", "0.50", "0.368", "0.050"],
    correct: 2,
    feedback: "The limit of ε^(1/(1−ε)) as ε tends to 1 is 1/e = 0.368: no variable is fast, and the reduction "
      + "loses more than a third of the step (Two tanks in series: size of the error).",
  },
];
