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
  The chapter "Shortcut design of a distillation column", as DATA (C535,
  docs/design/c535-handbook-chapter.md): the opening paragraph, one step per
  quantity or method, the problems and the limits.  Held as data so a test can
  assert that the chapter still says what the engine does.

  THE RELATIONS ARE THE ENGINE'S.  Each step states its relation as
  src/unitOperations/distillation/ShortcutColumn.cpp evaluates it, and beside
  it the form a distillation handbook prints where the two differ: one
  relative volatility at the feed bubble point against a mean over the column;
  Fenske written in the two key recoveries against the mole-fraction form; one
  Underwood root between the keys against one root per pair of adjacent
  distributing volatilities; Molokanov's closed form against Gilliland's
  chart; a Kirkbride feed stage kept as a real number.

  NO NUMBER OF THE SEPARATION IS TYPED HERE.  The worked examples are drawn by
  FugShortcutTool.tsx from the engine's runs; the only numerals in this file
  are the constants of the correlations and of the engine's root search, read
  in ShortcutColumn.cpp.

  FUG_FORMER_TITLES keeps the titles this page's steps carried before the
  chapter took the handbook form, each with the section it became: other pages
  link here by step title, and the table is where the alias rows of
  chapters.ts for this tool are read from.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's opening paragraph: its summary. */
export const FUG_OPENING = "The shortcut method sizes a column that splits a multicomponent "
  + "feed between two key components before any stage-by-stage calculation.  The separation "
  + "is specified by the recoveries of the light key and of the heavy key in the distillate.  "
  + "With the relative volatilities \\(\\alpha_i\\) taken as constant, the Fenske equation "
  + "gives the minimum number of equilibrium stages \\(N_\\mathrm{min}\\), reached at total "
  + "reflux, and the distribution of the other components between the products; the Underwood "
  + "equations give the minimum reflux ratio \\(R_\\mathrm{min}\\), at which the number of "
  + "stages is infinite; the Gilliland correlation gives the number of stages \\(N\\) at an "
  + "operating reflux ratio \\(R\\) between the two limits; and the Kirkbride equation places "
  + "the feed.  The engine's shortcut column evaluates every \\(\\alpha_i\\) once, at the "
  + "bubble point of the feed at the column pressure.  The figure is \\(N\\) against \\(R\\) "
  + "for the chapter case, an equimolar benzene and toluene feed of 100 kmol/h at 101325 Pa: "
  + "each point is one solution of the engine's shortcut column, and the two dashed lines are "
  + "the Fenske and Underwood limits of the same runs.";

export const FUG_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Key components and specification of the separation",
    body: "The components are ordered by volatility.  The light key (LK) is the component "
      + "whose loss to the bottoms is specified, the heavy key (HK) the component whose loss "
      + "to the distillate is specified; components lighter than the light key leave almost "
      + "wholly in the distillate and components heavier than the heavy key almost wholly in "
      + "the bottoms.  The engine's shortcut column takes the two keys by name and two "
      + "{@recovery|recoveries}, each the fraction of that key's feed that leaves in the distillate, each "
      + "strictly between 0 and 1: a sharp separation is a light-key recovery near 1 and a "
      + "heavy-key recovery near 0.  The product flows and compositions are results, the sums "
      + "of the component flows that the Fenske distribution assigns to each product.  A "
      + "stage-by-stage column is specified the other way, by a product flow and a reflux "
      + "ratio, and returns the compositions.  The count \\(N\\) is in equilibrium (ideal) "
      + "stages, each of which leaves its vapour and its liquid at equilibrium; it is a real "
      + "number in every relation of this chapter.",
    formula: String.raw`\begin{aligned}
r_\mathrm{LK} &= \frac{d_\mathrm{LK}}{F z_\mathrm{LK}} &\qquad r_\mathrm{HK} &= \frac{d_\mathrm{HK}}{F z_\mathrm{HK}}\\[6pt]
D &= \sum_i d_i &\qquad B &= \sum_i b_i &\qquad d_i + b_i &= F z_i\\[6pt]
x_{D,i} &= \frac{d_i}{D} &\qquad x_{B,i} &= \frac{b_i}{B}
\end{aligned}`,
    where: [
      { sym: "r_\\mathrm{LK}", means: "recovery of the light key in the distillate "
        + "(recoveryLK in the case)", unit: "dimensionless" },
      { sym: "r_\\mathrm{HK}", means: "recovery of the heavy key in the distillate "
        + "(recoveryHK in the case); the fraction lost to the bottoms is its complement",
        unit: "dimensionless" },
      { sym: "d_i", means: "molar flow of component i in the distillate", unit: "kmol/s" },
      { sym: "b_i", means: "molar flow of component i in the bottoms", unit: "kmol/s" },
      { sym: "d_\\mathrm{LK}", means: "molar flow of the light key in the distillate", unit: "kmol/s" },
      { sym: "d_\\mathrm{HK}", means: "molar flow of the heavy key in the distillate", unit: "kmol/s" },
      { sym: "F", means: "molar flow of the feed", unit: "kmol/s" },
      { sym: "z_i", means: "mole fraction of component i in the feed, normalised by the "
        + "engine to a sum of 1", unit: "dimensionless" },
      { sym: "z_\\mathrm{LK}", means: "mole fraction of the light key in the feed", unit: "dimensionless" },
      { sym: "z_\\mathrm{HK}", means: "mole fraction of the heavy key in the feed", unit: "dimensionless" },
      { sym: "D", means: "molar flow of the distillate; as a subscript, the distillate", unit: "kmol/s" },
      { sym: "B", means: "molar flow of the bottoms; as a subscript, the bottoms", unit: "kmol/s" },
      { sym: "x_{D,i}", means: "mole fraction of component i in the distillate", unit: "dimensionless" },
      { sym: "x_{B,i}", means: "mole fraction of component i in the bottoms", unit: "dimensionless" },
      { sym: "\\sum_i", means: "sum over every component of the case", unit: "none" },
    ],
    note: "In the chapter case the heavy-key recovery is tied to the light-key recovery, "
      + "\\(r_\\mathrm{HK} = 1 - r_\\mathrm{LK}\\).  On an equimolar binary feed the tie fixes "
      + "the distillate at half the feed for any recovery and makes the light-key mole "
      + "fraction of the distillate equal to the recovery, so the stage-by-stage column of "
      + "the last section, which declares that distillate flow, is given the same separation.",
  },
  {
    n: 2,
    title: "Relative volatility",
    defines: [
      { id: "relative-volatility", name: "Relative volatility",
        terms: ["relative volatility"] },
    ],
    body: "The relative volatility of component i is the ratio of its equilibrium ratio "
      + "\\(K_i = y_i/x_i\\) to that of the heavy key, so the heavy key has "
      + "\\(\\alpha = 1\\) and every lighter component a larger value.  The engine computes "
      + "the {@bubble-point|bubble point} of the feed composition at the column pressure, with the "
      + "thermodynamic models the case declares, takes the {@k-value|K-values} of every component at "
      + "that temperature and composition, and holds the resulting \\(\\alpha_i\\) constant "
      + "in Fenske, Underwood and Kirkbride.  The run publishes \\(\\alpha_\\mathrm{LK}\\) "
      + "and the temperature at which it was evaluated.  The feed temperature the case "
      + "declares is the {@initial-estimate|initial guess} of the bubble-point solution; if that solution fails "
      + "to converge the run stops with an error, and the declared temperature is never used "
      + "in its place.  A heavy key with \\(K = 0\\) and a light key with "
      + "\\(\\alpha_\\mathrm{LK} \\le 1\\) each stop the run with an error.  A distillation "
      + "handbook uses instead a mean over the column, commonly the geometric mean of the "
      + "values at the distillate and bottoms temperatures, which requires those temperatures "
      + "and hence an iteration on the product compositions; the engine's single evaluation "
      + "requires none.  The two agree where \\(\\alpha\\) changes little between the top and "
      + "the bottom of the column.",
    formula: String.raw`\begin{aligned}
\alpha_i &= \frac{K_i}{K_\mathrm{HK}} \quad \text{at the feed bubble point (engine)}\\[6pt]
\alpha_\mathrm{m} &= \sqrt{\alpha_\mathrm{top}\,\alpha_\mathrm{bot}} \quad \text{(handbook: geometric mean of the top and bottom values)}
\end{aligned}`,
    where: [
      { sym: "\\alpha_i", means: "relative volatility of component i referred to the heavy key",
        unit: "dimensionless" },
      { sym: "K_i", means: "equilibrium ratio y_i/x_i of component i, from the case's "
        + "thermodynamic models", unit: "dimensionless" },
      { sym: "K_\\mathrm{HK}", means: "equilibrium ratio of the heavy key at the same state",
        unit: "dimensionless" },
      { sym: "\\alpha_\\mathrm{m}", means: "mean relative volatility of the light key over the column",
        unit: "dimensionless" },
      { sym: "\\alpha_\\mathrm{top}", means: "relative volatility of the light key at the top "
        + "(distillate) temperature", unit: "dimensionless" },
      { sym: "\\alpha_\\mathrm{bot}", means: "relative volatility of the light key at the "
        + "bottom (bottoms) temperature", unit: "dimensionless" },
    ],
    note: "A constant \\(\\alpha_\\mathrm{LK}\\) stays on one side of 1 at every composition.  "
      + "At an {@azeotrope|azeotrope} the relative volatility equals 1, so an azeotropic pair of keys lies "
      + "outside the method: the engine returns a stage count for the constant value it "
      + "evaluated at the feed, and records every shortcut run as a declared approximation.",
  },
  {
    n: 3,
    title: "Minimum number of stages: the Fenske equation",
    defines: [
      { id: "fenske-equation", name: "Fenske equation",
        terms: ["Fenske"] },
    ],
    body: "At total reflux the operating lines coincide with the diagonal, the composition of "
      + "the vapour rising from a stage equals that of the liquid descending to it, and each "
      + "{@equilibrium-stage|equilibrium stage} multiplies the ratio of the two key mole fractions by "
      + "\\(\\alpha_\\mathrm{LK}\\).  In the Fenske equation the product of the two key ratios between distillate "
      + "and bottoms is the {@separation-factor|separation factor} \\(S\\), and the number of stages that gives it "
      + "is \\(N_\\mathrm{min}\\).  The engine evaluates \\(S\\) from the two recoveries, "
      + "which is the same quantity as the mole-fraction form a handbook prints, because the "
      + "ratio of two mole fractions in one stream is the ratio of the two component flows.  "
      + "\\(N_\\mathrm{min}\\) counts every equilibrium stage between the distillate and "
      + "bottoms compositions: with a {@total-condenser|total condenser} it includes the partial reboiler.  It "
      + "is a lower bound on the stage count of any column for the separation, and a column "
      + "at total reflux yields no product.  The result is independent of the feed "
      + "composition and of the feed's thermal condition, except through the temperature at "
      + "which \\(\\alpha_\\mathrm{LK}\\) is evaluated.",
    formula: String.raw`\begin{aligned}
S &= \frac{r_\mathrm{LK}}{1 - r_\mathrm{LK}} \cdot \frac{1 - r_\mathrm{HK}}{r_\mathrm{HK}}
  = \left(\frac{x_\mathrm{LK}}{x_\mathrm{HK}}\right)_{\!D} \left(\frac{x_\mathrm{HK}}{x_\mathrm{LK}}\right)_{\!B}\\[6pt]
N_\mathrm{min} &= \frac{\ln S}{\ln \alpha_\mathrm{LK}}
\end{aligned}`,
    where: [
      { sym: "S", means: "separation factor of the two keys between distillate and bottoms",
        unit: "dimensionless" },
      { sym: "x_\\mathrm{LK}", means: "mole fraction of the light key in the product named by "
        + "the subscript outside the bracket", unit: "dimensionless" },
      { sym: "x_\\mathrm{HK}", means: "mole fraction of the heavy key in the same product",
        unit: "dimensionless" },
      { sym: "N_\\mathrm{min}", means: "minimum number of equilibrium stages, at total reflux; "
        + "a real number", unit: "equilibrium stages" },
      { sym: "\\alpha_\\mathrm{LK}", means: "relative volatility of the light key referred to "
        + "the heavy key, at the feed bubble point in the engine", unit: "dimensionless" },
    ],
  },
  {
    n: 4,
    title: "Distribution of the non-key components",
    body: "The Fenske equation holds for any pair of components.  Written for component i "
      + "and the heavy key over \\(N_\\mathrm{min}\\) stages, it gives the ratio of the "
      + "component's flow in the distillate to its flow in the bottoms; with the {@component-balance|component "
      + "balance} this fixes both flows.  The engine applies the relation to every component "
      + "of the feed, the keys included (for the light key it returns the specified "
      + "recovery), and sums the results to obtain \\(D\\), \\(B\\) and the product "
      + "compositions.  A component much lighter than the light key has "
      + "\\(\\alpha_i^{N_\\mathrm{min}}\\) large and leaves in the distillate; one much "
      + "heavier than the heavy key has it small and leaves in the bottoms.  This is the "
      + "distribution at total reflux.  The engine uses the same product compositions in the "
      + "Underwood sum at minimum reflux and in the Kirkbride equation at the operating "
      + "reflux; a handbook notes that the distribution of a non-key at a finite reflux "
      + "ratio lies between its total-reflux and minimum-reflux values, and that the "
      + "difference matters only for components whose volatility is close to that of a key.",
    formula: String.raw`\begin{aligned}
\frac{d_i}{b_i} &= \frac{r_\mathrm{HK}}{1 - r_\mathrm{HK}}\,\alpha_i^{N_\mathrm{min}}\\[6pt]
d_i &= F z_i\,\frac{d_i/b_i}{1 + d_i/b_i} &\qquad b_i &= F z_i - d_i
\end{aligned}`,
    where: [],
  },
  {
    n: 5,
    title: "Minimum reflux ratio: the Underwood equations",
    defines: [
      { id: "composition-pinch", name: "Composition pinch",
        terms: ["pinch"] },
    ],
    body: "As the reflux ratio is reduced a pinch forms, a zone of the column in which "
      + "successive stages have the same composition, and the number of stages required "
      + "grows without bound; the reflux ratio at which this occurs is \\(R_\\mathrm{min}\\).  "
      + "For constant relative volatilities and constant molar overflow Underwood obtained it "
      + "in two steps.  The first equation, written on the feed, is solved for the root "
      + "\\(\\theta\\); the second, written on the distillate, gives \\(R_\\mathrm{min}\\).  "
      + "The feed condition enters through \\(q\\), the moles of liquid that one mole of "
      + "feed adds to the stripping section.  The first equation has a pole at every "
      + "\\(\\alpha_i\\) and one root between each pair of adjacent volatilities.  The engine "
      + "searches the interval between the keys only, from \\(1 + 10^{-6}\\) to "
      + "\\(\\alpha_\\mathrm{LK} - 10^{-6}\\), by bisection, up to 200 halvings, until the "
      + "{@residual|residual} of the first equation is below \\(10^{-10}\\).  It takes \\(q = 1 - "
      + "v_\\mathrm{f}\\), with the vapour fraction of the feed resolved by a flash at the "
      + "feed's declared temperature and pressure unless the feed stream carries one; \\(q\\) "
      + "therefore lies between 0 and 1, and a {@subcooling|subcooled} feed is treated as \\(q = 1\\), a "
      + "{@superheat|superheated} one as \\(q = 0\\).  The distillate composition in the second equation is "
      + "that of the Fenske distribution.  A negative sum is published as "
      + "\\(R_\\mathrm{min} = 0\\).",
    formula: String.raw`\begin{aligned}
\sum_i \frac{\alpha_i z_i}{\alpha_i - \theta} &= 1 - q \qquad 1 < \theta < \alpha_\mathrm{LK}\\[6pt]
R_\mathrm{min} + 1 &= \sum_i \frac{\alpha_i\,x_{D,i}}{\alpha_i - \theta}\\[6pt]
q &= 1 - v_\mathrm{f}
\end{aligned}`,
    where: [
      { sym: "\\theta", means: "root of the first Underwood equation between the volatilities "
        + "of the two keys", unit: "dimensionless" },
      { sym: "q", means: "liquid fraction of the feed as the engine takes it; in a handbook, "
        + "the heat to vaporise one mole of feed divided by the molar {@latent-heat|heat of vaporisation}, "
        + "which exceeds 1 for a subcooled feed and is negative for a superheated one",
        unit: "dimensionless" },
      { sym: "v_\\mathrm{f}", means: "molar vapour fraction of the feed", unit: "dimensionless" },
      { sym: "R_\\mathrm{min}", means: "minimum reflux ratio, the reflux-to-distillate molar "
        + "ratio at which the number of stages is infinite", unit: "dimensionless" },
    ],
    note: "A non-key component whose volatility lies between those of the keys distributes "
      + "between the products and places a pole inside the interval searched.  The handbook "
      + "procedure is then to find one root between each pair of adjacent distributing "
      + "volatilities and to solve the second equation, written once per root, for "
      + "\\(R_\\mathrm{min}\\) and the unknown distillate flows of the distributing "
      + "components together.  The engine implements the single-root form.  When a component "
      + "present in the feed has \\(1 < \\alpha_i < \\alpha_\\mathrm{LK}\\) the run stops with "
      + "an error that names the component and its \\(\\alpha_i\\); the same happens when the "
      + "first equation keeps one sign across the interval, or when the bisection ends above "
      + "its residual limit.  No value of \\(\\theta\\) is published in those cases.  The "
      + "remedies are keys adjacent in volatility or a stage-by-stage column.",
  },
  {
    n: 6,
    title: "Number of stages at an operating reflux ratio: the Gilliland correlation",
    body: "Gilliland correlated the number of stages of stage-by-stage calculations for a "
      + "range of mixtures and conditions in two reduced variables, \\(X\\) for the reflux "
      + "ratio and \\(Y\\) for the stage count, chosen so that minimum reflux is "
      + "\\(X = 0\\), \\(Y = 1\\) and total reflux is \\(X = 1\\), \\(Y = 0\\).  The "
      + "correlation is empirical: the two ends follow from the Fenske and Underwood limits, "
      + "and the curve between them is a fit that carries the scatter of the calculations it "
      + "was drawn through.  Gilliland published it as a chart; the engine evaluates the "
      + "closed form of Molokanov and co-workers and solves the definition of \\(Y\\) for "
      + "\\(N\\).  The operating reflux ratio is a design decision and the case must declare "
      + "it, either as the ratio itself (refluxRatio) or as a multiple of the minimum "
      + "(refluxFactor, \\(R = f R_\\mathrm{min}\\)); a run without either, or with "
      + "\\(R \\le R_\\mathrm{min}\\), stops with an error.  Multiples of 1.1 to 1.5 are the "
      + "range the engine's own message cites as the usual economic choice.",
    formula: String.raw`\begin{aligned}
X &= \frac{R - R_\mathrm{min}}{R + 1} &\qquad Y &= \frac{N - N_\mathrm{min}}{N + 1}\\[6pt]
Y &= 1 - \exp\!\left[ \frac{1 + 54.4\,X}{11 + 117.2\,X} \cdot \frac{X - 1}{\sqrt{X}} \right]\\[6pt]
N &= \frac{N_\mathrm{min} + Y}{1 - Y}
\end{aligned}`,
    where: [
      { sym: "R", means: "operating reflux ratio, the molar flow of liquid returned to the "
        + "top of the column per mole of distillate", unit: "dimensionless" },
      { sym: "X", means: "reduced reflux variable of the Gilliland correlation",
        unit: "dimensionless" },
      { sym: "Y", means: "reduced stage variable of the Gilliland correlation",
        unit: "dimensionless" },
      { sym: "N", means: "number of equilibrium stages at the operating reflux ratio, on the "
        + "same count as the minimum; a real number", unit: "equilibrium stages" },
    ],
    note: "Near total reflux \\(Y\\) tends to 0 and \\(N\\) to \\(N_\\mathrm{min}\\), so the "
      + "result there rests on the Fenske equation alone; near minimum reflux \\(Y\\) tends "
      + "to 1 and \\(N\\) grows without bound, and a small error in \\(R_\\mathrm{min}\\) "
      + "moves \\(N\\) strongly.",
  },
  {
    n: 7,
    title: "Feed stage: the Kirkbride equation",
    body: "Kirkbride's empirical equation gives the ratio of the number of stages above the "
      + "feed to the number below it from the feed and product compositions of the keys and "
      + "the product flows.  The engine evaluates it with the compositions and flows of the "
      + "Fenske distribution, splits the Gilliland stage count in that ratio and publishes "
      + "the feed stage as the number of stages above the feed, counted from the top, as a "
      + "real number.  The equation requires a heavy key present in the distillate and a "
      + "light key present in the feed; otherwise the engine publishes no feed stage and "
      + "says so in the run's report.  The result is a starting value for the feed stage of "
      + "a stage-by-stage column, in which the feed stage is then varied.",
    formula: String.raw`\begin{aligned}
\frac{N_\mathrm{R}}{N_\mathrm{S}} &= \left[ \frac{z_\mathrm{HK}}{z_\mathrm{LK}} \left( \frac{x_{B,\mathrm{LK}}}{x_{D,\mathrm{HK}}} \right)^{\!2} \frac{B}{D} \right]^{0.206}\\[6pt]
N_\mathrm{S} &= \frac{N}{1 + N_\mathrm{R}/N_\mathrm{S}} &\qquad N_\mathrm{R} &= N - N_\mathrm{S}
\end{aligned}`,
    where: [
      { sym: "N_\\mathrm{R}", means: "number of stages above the feed (rectifying section); "
        + "the feed stage the engine publishes", unit: "equilibrium stages" },
      { sym: "N_\\mathrm{S}", means: "number of stages below the feed (stripping section)",
        unit: "equilibrium stages" },
      { sym: "x_{B,\\mathrm{LK}}", means: "mole fraction of the light key in the bottoms",
        unit: "dimensionless" },
      { sym: "x_{D,\\mathrm{HK}}", means: "mole fraction of the heavy key in the distillate",
        unit: "dimensionless" },
    ],
  },
  {
    n: 8,
    title: "Product temperatures and duties",
    body: "The shortcut relations give flows and compositions only.  To close the energy "
      + "balance the engine places each product at its own bubble point at the column "
      + "pressure, as {@saturation|saturated liquid}: a total condenser and a partial reboiler.  The "
      + "condenser duty is the heat of condensation of the overhead vapour, \\((R + 1) D\\), "
      + "at the distillate composition and bubble point; the reboiler duty is the remainder "
      + "of the enthalpy balance over the column, with the feed at its declared state.  The vapour is priced at the bubble "
      + "temperature, not at its dew temperature: the sensible heat of the overhead between the two is left out of the "
      + "condenser and falls on the reboiler, which closes the balance; the two coincide for a pure distillate.  "
      + "Where the distillate contains a component whose critical temperature is below the "
      + "distillate's bubble point, a liquid distillate is unphysical; the engine then "
      + "reports a {@partial-condenser|partial condenser}, the distillate leaving as saturated vapour at its {@dew-point|dew "
      + "point} and the condenser duty being that of the reflux \\(R D\\) alone, and "
      + "announces the change in the run's report.",
    formula: String.raw`\begin{aligned}
Q_\mathrm{C} &= -(R + 1)\,D\,\lambda_D\\[6pt]
Q_\mathrm{R} &= D\,h_D + B\,h_B - F\,h_F - Q_\mathrm{C}
\end{aligned}`,
    where: [
      { sym: "Q_\\mathrm{C}", means: "condenser duty, negative for heat removed", unit: "kW" },
      { sym: "Q_\\mathrm{R}", means: "reboiler duty", unit: "kW" },
      { sym: "\\lambda_D", means: "molar enthalpy of vaporisation of the distillate at its "
        + "bubble point: saturated vapour less saturated liquid at that temperature and "
        + "composition", unit: "J/mol" },
      { sym: "h_D", means: "molar enthalpy of the distillate at its published state", unit: "J/mol" },
      { sym: "h_B", means: "molar enthalpy of the bottoms, saturated liquid", unit: "J/mol" },
      { sym: "h_F", means: "molar enthalpy of the feed at its declared temperature, pressure "
        + "and resolved vapour fraction", unit: "J/mol" },
    ],
  },
  {
    n: 9,
    title: "Comparison with a stage-by-stage column",
    body: "A stage-by-stage column solves the material balances and the equilibrium relation "
      + "on every stage, with K-values at each stage's own temperature and composition.  "
      + "For the chapter case the engine's simultaneous column is run on the same feed and "
      + "thermodynamic models, at the reflux ratio the shortcut column returned and with the "
      + "feed at the shortcut's Kirkbride fraction of the column, once per whole number of "
      + "stages around the shortcut's result.  The smallest number of stages whose "
      + "distillate reaches the light-key mole fraction of the shortcut's distillate is the "
      + "stage-by-stage answer to the same specification.  Both counts include the partial "
      + "reboiler and exclude the total condenser.  The difference between the two answers "
      + "combines the scatter of the Gilliland correlation, the constant relative "
      + "volatility and the rounding to a whole stage; the comparison leaves the three "
      + "unseparated.  The shortcut result is the first estimate of the stage count, reflux "
      + "ratio and feed stage of a stage-by-stage column, which then gives the temperature "
      + "and composition profiles the shortcut lacks.",
  },
];

/** The titles this page's steps carried before the handbook form, each with the
 *  title of the section that now holds its subject.  Other pages' links name a
 *  step of this page by its title. */
export const FUG_FORMER_TITLES: Readonly<Record<string, string>> = {
  "The same question as McCabe-Thiele, answered without drawing":
    "Key components and specification of the separation",
  "Fenske: the fewest stages the separation can ever take":
    "Minimum number of stages: the Fenske equation",
  "Underwood: the reflux below which no column is tall enough":
    "Minimum reflux ratio: the Underwood equations",
  "Gilliland: a correlation fitted to data, not a derivation":
    "Number of stages at an operating reflux ratio: the Gilliland correlation",
  "What the shortcut buys, and what it cannot tell you":
    "Comparison with a stage-by-stage column",
};

export const FUG_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "constant-alpha",
    title: "Constant relative volatility",
    body: "One \\(\\alpha_i\\) per component for the whole column, evaluated at the feed "
      + "bubble point.  A column is colder at the top than at the bottom and its relative "
      + "volatilities vary over that span; that variation is outside these relations.  A "
      + "constant \\(\\alpha\\) stays on one side of 1, so an azeotrope between the keys is "
      + "outside the method.",
  },
  {
    id: "one-near-ideal-witness",
    title: "One near-ideal chapter case and one stage count convention",
    body: "The comparison with the stage-by-stage column is made on benzene and toluene "
      + "with ideal liquid and ideal-gas vapour, a pair whose \\(\\alpha\\) changes little "
      + "over the column.  The agreement it shows is a property of that pair and says "
      + "nothing of a strongly non-ideal mixture.  The Fenske count includes every "
      + "equilibrium stage between the two product compositions, so with a total condenser "
      + "the partial reboiler is one of them; the stage-by-stage column counts its partial "
      + "reboiler as its last stage and leaves a total condenser out of the count "
      + "(DistillationColumn.H).",
  },
  {
    id: "constant-molar-overflow",
    title: "Constant molar overflow",
    body: "Underwood's derivation assumes equal molar heats of vaporisation, so the internal "
      + "vapour and liquid flows are constant within each section.  The engine's Wang-Henke "
      + "and simultaneous column models make the same assumption; the full MESH model, with "
      + "an enthalpy balance on every stage, is free of it.",
  },
  {
    id: "gilliland-is-a-fit",
    title: "Empirical basis of the Gilliland correlation",
    body: "The Fenske and Underwood limits follow from the assumptions above.  The Gilliland "
      + "curve between them was drawn through stage-by-stage calculations, by the method of "
      + "Lewis and Matheson, and carries their scatter (Gilliland 1940, p. 1221); the closed "
      + "form the engine evaluates is the fit of that curve by Molokanov and co-workers "
      + "(1971).",
  },
  {
    id: "kirkbride-feed-stage",
    title: "Empirical basis of the Kirkbride feed stage",
    body: "Kirkbride's equation is a power-law correlation with an exponent of 0.206.  It "
      + "places the feed to a fraction of the column; the feed stage of a stage-by-stage "
      + "column is then found by varying it.",
  },
  {
    id: "stage-count-not-a-design",
    title: "Equipment sizing",
    body: "The result is a stage count, not a design: column diameter, tray spacing, "
      + "downcomers, flooding margin, pressure drop and {@capital-cost|capital cost} are computed by a "
      + "sizing calculation on a solved stage-by-stage column.",
  },
  {
    id: "equilibrium-stages",
    title: "Stages assumed at equilibrium",
    body: "Every stage is taken to leave its two streams at equilibrium.  The number of real "
      + "trays follows from N and a tray (Murphree) or overall efficiency, which is outside "
      + "the shortcut.",
  },
  {
    id: "no-profiles",
    title: "Stage profiles",
    body: "The shortcut returns counts, flows and product compositions.  The composition "
      + "and temperature on each stage, the position of a pinch and the effect of a side "
      + "draw are results of a stage-by-stage column.",
  },
];

/** The problems at the end of the chapter: optional. */
export const FUG_QUIZ: readonly QuizQuestion[] = [
  {
    id: "keys", steps: [1],
    q: "How does the shortcut method treat a feed of more than two components?",
    options: [
      "It applies to binary feeds only",
      "The separation is specified on two key components, and the other components are distributed by their relative volatilities",
      "Every component is specified as a key",
      "The volatilities are averaged into one pseudo-component",
    ],
    correct: 1,
    feedback: "The two key recoveries fix the separation; the Fenske distribution assigns "
      + "every other component to the products by its relative volatility.",
  },
  {
    id: "fenske", steps: [3],
    q: "What is the Fenske minimum number of stages?",
    options: [
      "The stage count of an economic design",
      "The stage count at total reflux: a lower bound for the separation, at which the column yields no product",
      "The stage count at minimum reflux",
      "The number of stages in the rectifying section",
    ],
    correct: 1,
    feedback: "At total reflux each stage multiplies the ratio of the key mole fractions by "
      + "the relative volatility; the count that reaches the separation factor is the "
      + "horizontal asymptote of N against R.",
  },
  {
    id: "underwood", steps: [5],
    q: "What is the Underwood minimum reflux ratio?",
    options: [
      "The reflux ratio at which a pinch forms and the number of stages becomes infinite",
      "The reflux ratio of minimum energy cost",
      "The reflux ratio at which the column floods",
      "The reflux ratio at which the feed is saturated",
    ],
    correct: 0,
    feedback: "Below it the separation is unreachable with any number of stages; it is the "
      + "vertical asymptote of N against R.  The root that gives it lies between the "
      + "volatilities of the two keys.",
  },
  {
    id: "gilliland", steps: [6],
    q: "What is the basis of the Gilliland correlation?",
    options: [
      "A derivation from the material balance and the equilibrium relation",
      "A curve drawn through stage-by-stage calculations, so the stage count between the two limits carries the scatter of that fit",
      "An exact solution for constant relative volatility",
      "A rule for the feed stage",
    ],
    correct: 1,
    feedback: "The two ends of N against R follow from the Fenske and Underwood limits; the "
      + "curve between them is empirical.",
  },
  {
    id: "design-verify", steps: [9],
    q: "What is the place of the shortcut result in the design of a column?",
    options: [
      "The final design, since it requires no iteration",
      "A first estimate of stages, reflux ratio and feed stage, which a stage-by-stage column then verifies",
      "A replacement for the thermodynamic model",
      "The source of the temperature profile",
    ],
    correct: 1,
    feedback: "The shortcut returns counts and product compositions; the stage-by-stage "
      + "column, started from them, gives the profiles and confirms or corrects the count.",
  },
];
