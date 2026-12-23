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
  Batch distillation: the Rayleigh equation, as DATA (a handbook chapter, C535).

  The relations are stated as the engine evaluates them:
    simple still     src/unitOperations/batch/BatchStill.cpp (derivatives_: dn_i/dt =
                     -F_vap y_i*, T = T_bubble(x, P) by BubblePoint::compute at every
                     RK4 stage; model rayleigh, the default)
    rectifier        the same file, model rectifier: the quasi-steady cascade of
                     nStages equilibrium stages under a total condenser, the pot losing
                     the product D x_D only; refluxPolicy constantReflux or
                     constantComposition (a bracketed solve for R over [0, refluxMax])
  The numbers of the chapter are drawn by the page from the engine's runs of
    batch/still/still01_benzene_toluene             (the simple still)
    batch/still/still04_rectifier_benzene_toluene   (the rectifier)
  and a choupoProps sweep of the equilibrium curve.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The opening paragraph: the chapter's summary. */
export const RAYLEIGH_OPENING = "A simple batch still is a pot charged once and heated, from which the vapour is "
  + "removed as it forms; no feed enters and no liquid returns.  The liquid left in the pot changes "
  + "composition as it is consumed, so the result of the operation is a history and not a state.  For a "
  + "binary mixture, with \\(W\\) the moles of liquid in the pot (mol), \\(x\\) the mole fraction of the more "
  + "volatile component in it (mol/mol) and \\(y^{*}(x)\\) the mole fraction of that component in the vapour "
  + "in equilibrium with it, a material balance over an instant gives the Rayleigh equation, "
  + "\\(\\ln(W_0/W) = \\int_{x_W}^{x_0} \\mathrm{d}x/(y^{*}-x)\\), where the subscript 0 marks the charge and "
  + "\\(x_W\\) is the pot composition at the end.  The integral is the area under \\(1/(y^{*}-x)\\) between the "
  + "two compositions.  The diagram below draws that area on an equilibrium curve computed by the engine for "
  + "benzene and toluene, beside the logarithm of the holdup ratio taken from the engine's own time "
  + "integration of the same still; mole fractions are those of benzene, the more volatile component.";

export const RAYLEIGH_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Simple batch distillation",
    body: "In a continuous column every stream has a fixed rate and the result of a calculation is a state.  "
      + "A batch still has no feed: the pot is charged, boiled, and the vapour is taken away, so the "
      + "liquid left behind is richer in the less volatile component with every instant and the composition "
      + "being separated changes while the separation proceeds.  The engine's simple still (unit type "
      + "batchStill, model rayleigh, src/unitOperations/batch/BatchStill.cpp) is defined by four "
      + "statements.  The pot is vaporised at a constant molar rate \\(F_v\\) (the key F_vap, kmol/s in "
      + "the case).  The vapour leaving is in equilibrium with the boiling liquid, at the bubble "
      + "temperature of the pot liquid, and is removed at once.  The pressure is constant.  The "
      + "temperature is not integrated: it is the algebraic function of composition given by the {@bubble-point|bubble-point} "
      + "equation, evaluated by BubblePoint::compute at every stage of the fourth-order Runge-Kutta "
      + "step, which also returns \\(y_i^{*} = K_i x_i\\).  The vessel volume is carried for bookkeeping and "
      + "has no part in the balance.  Since the vapour mole fractions sum to one at the bubble point, the "
      + "total holdup falls linearly in time, \\(W = W_0 - F_v t\\), to the {@convergence-criterion|tolerance} of the bubble-point "
      + "solution; the rate sets when a composition is reached and leaves the path in \\((x, W)\\) unchanged.",
    formula: String.raw`\frac{\mathrm{d}n_i}{\mathrm{d}t} = -F_v\,y_i^{*}(T, x) \qquad T = T_b(x, P)`,
    where: [
      { sym: "n_i", means: "moles of component i in the pot", unit: "mol" },
      { sym: "t", means: "time", unit: "s" },
      { sym: "F_v", means: "molar vaporisation rate of the pot, the engine's key F_vap", unit: "mol/s" },
      { sym: "y_i^{*}", means: "mole fraction of component i in the vapour in equilibrium with the pot liquid", unit: "mol/mol" },
      { sym: "T", means: "temperature of the pot", unit: "K" },
      { sym: "x", means: "mole fractions of the pot liquid", unit: "mol/mol" },
      { sym: "T_b", means: "bubble temperature of the pot liquid at the pressure P", unit: "K" },
      { sym: "P", means: "pressure of the still, constant", unit: "Pa" },
    ],
    note: "The engine's record of a run (trajectory.csv) carries the mole numbers of every component of the "
      + "pot and its temperature at each write interval; the holdup W and the mole fraction x of this chapter "
      + "are sums and ratios of those columns.",
  },
  {
    n: 2,
    title: "Rayleigh equation",
    body: "Over an interval \\(\\mathrm{d}t\\) the pot loses \\(\\mathrm{d}D\\) moles of vapour, whose "
      + "composition is \\(y^{*}\\), in equilibrium with the liquid that stays.  The balance on the more "
      + "volatile component, with the total balance, contains no time; separating the variables gives "
      + "an integral over composition alone, evaluated on the equilibrium curve.  The relation holds for "
      + "any model of the equilibrium, since \\(y^{*}(x)\\) enters as a function; it is the engine's own "
      + "balance, \\(\\mathrm{d}n_i/\\mathrm{d}t = -F_v y_i^{*}\\), summed over the components and divided "
      + "out, so the integral and the engine's integration describe one still.  Where \\(y^{*} = x\\), at a "
      + "pure component or an {@azeotrope|azeotrope}, the integrand diverges and the pot cannot be carried past that "
      + "composition.",
    derivation: [
      { step: "Total balance over the interval; the vapour leaves the pot.", eq: String.raw`\mathrm{d}W = -\mathrm{d}D` },
      { step: "Balance on the more volatile component.", eq: String.raw`\mathrm{d}(W x) = y^{*}\,\mathrm{d}W` },
      { step: "Expanded.", eq: String.raw`W\,\mathrm{d}x + x\,\mathrm{d}W = y^{*}\,\mathrm{d}W` },
      { step: "Variables separated.", eq: String.raw`\frac{\mathrm{d}W}{W} = \frac{\mathrm{d}x}{y^{*} - x}` },
      { step: "Integrated from the charge to the end of the run.", eq: String.raw`\ln\frac{W}{W_0} = \int_{x_0}^{x_W} \frac{\mathrm{d}x}{y^{*} - x}` },
    ],
    formula: String.raw`\ln\!\left(\frac{W_0}{W}\right) = \int_{x_W}^{x_0} \frac{\mathrm{d}x}{y^{*}(x) - x}`,
    where: [
      { sym: "W", means: "moles of liquid in the pot", unit: "mol" },
      { sym: "W_0", means: "moles charged to the pot", unit: "mol" },
      { sym: "D", means: "moles of vapour removed from the pot", unit: "mol" },
      { sym: "x", means: "mole fraction of the more volatile component in the pot liquid", unit: "mol/mol" },
      { sym: "x_0", means: "pot composition at the start", unit: "mol/mol" },
      { sym: "x_W", means: "pot composition at the end", unit: "mol/mol" },
      { sym: "y^{*}", means: "mole fraction of the more volatile component in the vapour in equilibrium with the pot at x", unit: "mol/mol" },
    ],
    note: "The star marks an equilibrium value.  The integral runs from the final composition up to the "
      + "charge because the pot composition of the more volatile component falls as the run proceeds.",
  },
  {
    n: 3,
    title: "Graphical evaluation of the integral",
    body: "The integrand \\(1/(y^{*}-x)\\) is plotted against \\(x\\) and the area under it between "
      + "\\(x_W\\) and \\(x_0\\) is \\(\\ln(W_0/W)\\).  In this chapter the curve \\(y^{*}(x)\\) is a "
      + "121-point binary sweep by choupoProps of the same thermodynamic package the still declares "
      + "(ideal solution, ideal-gas vapour), at the pressure of the still.  The integrand is formed at each "
      + "point; points with \\(y^{*} - x \\le 10^{-9}\\), the two ends of the curve at \\(x = 0\\) and "
      + "\\(x = 1\\) where the integrand diverges, are dropped.  The area is the trapezoid sum between the "
      + "limits, with the end ordinates interpolated linearly; it is returned only when the points cover "
      + "the whole window.  Near a pure component the integrand rises steeply, so a pot taken close to "
      + "pure heavy component asks for a finer grid than one stopped at a moderate composition.  The "
      + "two sides of the comparison model the same still, so their difference measures numerical "
      + "resolution: the trapezoid grid on the graphical side and the Runge-Kutta step on the engine's.  "
      + "That attribution follows from what the two routes declare; no refinement study separates the parts.",
    formula: String.raw`A = \sum_k \tfrac{1}{2}\left(f_k + f_{k+1}\right)\left(x_{k+1} - x_k\right) \qquad f_k = \frac{1}{y_k^{*} - x_k}`,
    where: [
      { sym: "A", means: "trapezoid area under the integrand between x_W and x_0, the graphical value of ln(W_0/W)" },
      { sym: "k", means: "index of a point of the engine's equilibrium curve inside the window" },
      { sym: "f_k", means: "integrand at point k", unit: "-" },
      { sym: "x_k", means: "pot mole fraction at point k", unit: "mol/mol" },
      { sym: "f_{k+1}", means: "integrand at the next point, k + 1", unit: "-" },
      { sym: "x_{k+1}", means: "pot mole fraction at the next point, k + 1", unit: "mol/mol" },
      { sym: "y_k^{*}", means: "equilibrium vapour mole fraction at point k, from the engine", unit: "mol/mol" },
    ],
  },
  {
    n: 4,
    title: "Constant relative volatility",
    body: "The {@relative-volatility|relative volatility} of the more volatile component is "
      + "\\(\\alpha = (y/x)/((1-y)/(1-x))\\).  If it is constant over the composition range, "
      + "\\(y^{*} = \\alpha x/(1 + (\\alpha - 1)x)\\) and the integral has a closed form, the textbook "
      + "relation for an ideal binary.  The engine does not assume a constant \\(\\alpha\\): its {@k-value|K-values} "
      + "come from the declared model at the bubble temperature, and for an ideal solution "
      + "\\(\\alpha\\) is the ratio of the two vapour pressures, which varies with temperature as the pot "
      + "heats.  The closed form is therefore evaluated with a mean \\(\\alpha\\) over the window, and its "
      + "difference from the engine's value measures how far \\(\\alpha\\) varies, not an error of "
      + "either side.",
    formula: String.raw`\ln\!\left(\frac{W_0}{W}\right) = \frac{1}{\alpha - 1}\left[\ln\frac{x_0}{x_W} + \alpha\,\ln\frac{1 - x_W}{1 - x_0}\right]`,
    where: [
      { sym: "W_0", means: "moles charged to the pot", unit: "mol" },
      { sym: "W", means: "moles of liquid in the pot at the end", unit: "mol" },
      { sym: "\\alpha", means: "relative volatility of the more volatile component, taken as constant" },
      { sym: "x_0", means: "pot composition at the start", unit: "mol/mol" },
      { sym: "x_W", means: "pot composition at the end", unit: "mol/mol" },
    ],
  },
  {
    n: 5,
    title: "Batch rectification",
    body: "A rectifying column on the pot adds stages above the vapour; its {@rectifying-line|rectifying line} is the operating line of that section.  The construction is the "
      + "McCabe-Thiele walk of a continuous column with one {@operating-line|operating line} anchored on the diagonal at the "
      + "distillate composition \\(x_D\\); there is no stripping section, the pot being the reboiler.  The pot is an "
      + "{@equilibrium-stage|equilibrium stage}, so the walk from \\(x_D\\) down to the pot takes the number of trays plus one "
      + "steps.  The distillate composition is not fixed: as the pot depletes, the same column delivers a "
      + "leaner \\(x_D\\), and the staircase moves down the curve in the course of the run.  The "
      + "Rayleigh balance carries over with \\(x_D\\) in place of \\(y^{*}\\), because what leaves the "
      + "envelope of the pot is the product.  The engine's model (model rectifier) takes the column as "
      + "nStages ideal equilibrium stages with negligible holdup, quasi-steady at every instant, under a "
      + "{@total-condenser|total condenser}; \\(F_v\\) is then the boilup \\(V\\), the product is "
      + "\\(D = V/(R+1)\\), the reflux \\(L = RD\\), and the pot loses product only, "
      + "\\(\\mathrm{d}n_i/\\mathrm{d}t = -D\\,x_{D,i}\\).  At each instant \\(x_D\\) is the fixed point of "
      + "the cascade (section balances, a bubble temperature on every stage), declared converged "
      + "on the {@residual|residual} \\(\\max|y_N - x_D|\\) within 200 sweeps, and stops with that residual otherwise.  "
      + "With no stages or \\(R = 0\\) the model is the simple still.  The two assumptions of the integral "
      + "below, a column holding no liquid and a column following the pot quasi-steadily, are the engine's "
      + "own.",
    formula: String.raw`y = \frac{R}{R+1}\,x + \frac{x_D}{R+1} \qquad \ln\!\left(\frac{W_0}{W}\right) = \int_{x_W}^{x_0} \frac{\mathrm{d}x}{x_D - x}`,
    where: [
      { sym: "y", means: "vapour mole fraction rising between two stages", unit: "mol/mol" },
      { sym: "x", means: "liquid mole fraction on the stage below, and in the pot for the integral", unit: "mol/mol" },
      { sym: "R", means: "reflux ratio L/D at the top" },
      { sym: "x_D", means: "instantaneous distillate composition, a function of the pot composition", unit: "mol/mol" },
      { sym: "W_0", means: "moles charged to the pot", unit: "mol" },
      { sym: "W", means: "moles of liquid in the pot at the end", unit: "mol" },
      { sym: "x_0", means: "pot composition at the start", unit: "mol/mol" },
      { sym: "x_W", means: "pot composition at the end", unit: "mol/mol" },
    ],
  },
  {
    n: 6,
    title: "Reflux policies",
    body: "Two ways of running the column differ in what is held.  At constant reflux \\(R\\) is fixed "
      + "and \\(x_D\\) falls as the pot depletes; the product is the blend of everything that came over.  "
      + "At constant composition \\(x_D\\) is held at a target and \\(R\\) is raised as the pot gets leaner, "
      + "so the operating line, of slope \\(R/(R+1)\\), steepens toward the diagonal.  The batch ends when "
      + "the reflux required passes what the column can carry.  With \\(x_D\\) constant the integral "
      + "reduces to a logarithm.  The engine models both (refluxPolicy constantReflux or "
      + "constantComposition).  Under constantComposition it solves \\(R(t)\\) at each step by a bracketed "
      + "search over \\([0, R_{max}]\\), never an unbracketed {@newton-method|Newton iteration}, and when the ceiling "
      + "cannot reach the target it announces onRefluxLimit stopDistillation: the product rate becomes "
      + "zero, the run idles to its end time and the flag refluxLimitReached is set in the trajectory.  "
      + "Three conditions stop the run with a message: a target below the value at \\(R = 0\\), a target "
      + "unreachable from the charge because an azeotrope caps the cascade at any reflux, and an "
      + "\\(x_D(R)\\) that is not monotone.",
    formula: String.raw`\ln\!\left(\frac{W_0}{W}\right) = \ln\frac{x_D - x_W}{x_D - x_0} \qquad x_D \text{ constant}`,
    where: [
      { sym: "W_0", means: "moles charged to the pot", unit: "mol" },
      { sym: "W", means: "moles of liquid in the pot at the end", unit: "mol" },
      { sym: "x_D", means: "distillate composition, held constant", unit: "mol/mol" },
      { sym: "x_W", means: "pot composition at the end", unit: "mol/mol" },
      { sym: "x_0", means: "pot composition at the start", unit: "mol/mol" },
    ],
    note: "The case batch/still/still05_rectifier_constant_xD declares the constant-composition policy.",
  },
];

/** The limits, in one home. */
export const RAYLEIGH_LIMITS: readonly LessonLimit[] = [
  {
    id: "binary",
    title: "Binary mixtures",
    body: "The Rayleigh integral and the staircase live in an x-y plane that exists for two components "
      + "only.  Multicomponent batch distillation is solved as equations by the engine; the one picture "
      + "that survives a third component is the path of the pot, drawn on a triangle in the chapter on "
      + "residue curve maps.",
  },
  {
    id: "holdup",
    title: "Column holdup",
    body: "A real column holds liquid on every tray and in the condenser, an inventory the pot has lost and "
      + "the receiver has yet to gain.  The engine's rectifier takes it as negligible, which is "
      + "accurate for large charges and least accurate for small ones, where the holdup is a real "
      + "fraction of the charge.",
  },
  {
    id: "equilibrium-stages",
    title: "Ideal stages and quasi-steady column",
    body: "Each step of the staircase assumes equilibrium, so a real column requires an efficiency.  The staircase is drawn "
      + "at each instant as though the column reached its {@steady-state|steady state} immediately; the trays track the "
      + "pot with no lag of their own.",
  },
  {
    id: "one-pressure",
    title: "Constant pressure",
    body: "The equilibrium curve is computed once at the declared pressure and the whole history is drawn "
      + "on it.  A still whose pressure drifts, or a column with a pressure drop, has a curve that "
      + "moves with it.  The rectifier diagram of this chapter is drawn at the pressure its case "
      + "declares, independent of the pressure control of the simple still.",
  },
];

// ---- the problems (C158; ids kept) ------------------------------------------

export const RAYLEIGH_QUIZ: readonly QuizQuestion[] = [
  {
    id: "history", steps: [1],
    q: "Why is the result of a simple batch distillation a history rather than a state?",
    options: [
      "The still is always at atmospheric pressure",
      "The liquid left in the pot is enriched in the less volatile component as the more volatile one "
        + "leaves, so the composition being separated changes during the run",
      "The vapour is always pure light component",
      "The feed rate drifts during the run",
    ],
    correct: 1,
    feedback: "A batch still takes no feed once it runs: the pot is consumed as it is used.  The result "
      + "is the path of the pot, not a fixed operating point.",
  },
  {
    id: "rayleigh-integral", steps: [2, 3],
    q: "What is the area under 1/(y* - x) between the final and the initial pot compositions?",
    options: [
      "The distillate composition at the end of the batch",
      "The number of trays required",
      "The logarithm of the charge over the moles left in the pot",
    ],
    correct: 2,
    feedback: "The balance over one instant, with the vapour leaving at y*(x), integrates to ln(W0/W).  "
      + "It is evaluated on the equilibrium curve, with no differential equation in time to solve.",
  },
  {
    id: "moving-staircase", steps: [5],
    q: "With a rectifying column on the pot at constant reflux, why does the McCabe-Thiele staircase "
      + "move down the curve as the run proceeds?",
    options: [
      "The reflux ratio falls without any change of setting",
      "The pot depletes, so the distillate the same column delivers becomes leaner",
      "The column loses trays",
      "The equilibrium curve approaches the diagonal",
    ],
    correct: 1,
    feedback: "In a continuous column the staircase is fixed.  Here the pot composition falls, and the "
      + "same operating line anchored at the distillate gives a lower x_D at each instant.",
  },
  {
    id: "two-policies", steps: [6],
    q: "x_D is held constant instead of R.  How must the reflux change as the pot gets leaner, and what "
      + "ends the batch?",
    options: [
      "R stays the same, and the batch ends when the pot is empty",
      "R falls, and the batch ends when the distillate is pure",
      "R rises, and the batch ends when the reflux required exceeds what the column can carry",
    ],
    correct: 2,
    feedback: "Constant composition steepens the operating line toward the diagonal, which is a rising "
      + "reflux, until the reflux required passes what the column can carry.  At constant reflux x_D "
      + "falls instead.",
  },
];
