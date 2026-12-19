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
  The text of the chapter "Reactor sizing: the Levenspiel plot" (tool
  levenspiel; C535, docs/design/c535-handbook-chapter.md): the opening
  paragraph, one step per quantity or method, the problems and the limits.

  Each relation is written as the engine evaluates it, read in
  src/unitOperations/reactor/PFR.cpp (the single-reaction path: the RK4 march
  in reactor volume, the profile columns X and minus_r_<limiting>) and
  src/unitOperations/reactor/CSTR.cpp (the extent equation, the KPIs
  X_limiting, minus_r_<limiting> and V_R, and the concentration basis).  The
  figure and the worked examples are in LevenspielTool.tsx; the arithmetic of
  the examples that the engine does not do is in levenspielBench.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonLimit, LessonStep };

/** The opening paragraph: the chapter's summary. */
export const LEVENSPIEL_OPENING = "The volume \\(V\\) of a continuous reactor that converts a fraction \\(X\\) of the limiting "
  + "reactant A of a feed \\(F_{A0}\\) follows from the mole balance of A.  Plotted against \\(X\\), the reciprocal "
  + "rate \\(1/(-r_A)\\) turns the two ideal designs into areas of one chart (Levenspiel): the plug-flow reactor "
  + "(PFR) needs \\(V = F_{A0}\\int_0^X \\mathrm{d}X/(-r_A)\\), the area under the curve, and the perfectly mixed "
  + "tank (CSTR) needs \\(V = F_{A0}\\,X/(-r_A)_\\mathrm{exit}\\), the rectangle of width \\(X\\) and height "
  + "\\(1/(-r_A)\\) at the outlet.  The construction applies when \\(-r_A\\) is a function of \\(X\\) alone, as for "
  + "one reaction, one liquid phase and one temperature.  Where \\(1/(-r_A)\\) rises with \\(X\\), as for a rate "
  + "law of positive order, the rectangle contains the area and the tank is the larger reactor; where the curve "
  + "falls, the order reverses.  The figure is the engine's evaluation of one PFR and one CSTR of the same feed, "
  + "kinetics and volume.";

export const LEVENSPIEL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Reactor volume as an area",
    body: "Both continuous-reactor design equations are built from one quantity, \\(\\mathrm{d}X\\) divided by "
      + "the rate at which A is consumed.  For a plug-flow reactor the composition changes along the flow and "
      + "each slice of volume converts the feed by its local rate; the mole balance of A over a slice is "
      + "\\(F_{A0}\\,\\mathrm{d}X = (-r_A)\\,\\mathrm{d}V\\), and its integral from the inlet (\\(X = 0\\)) to "
      + "the outlet is the area under \\(1/(-r_A)\\) against \\(X\\), multiplied by \\(F_{A0}\\).  The "
      + "conversion is \\(X = (F_{A0} - F_A)/F_{A0}\\) and \\(F_{A0}\\) is the molar flow of the limiting "
      + "reactant at the inlet.  The relation is exact for steady flow without axial dispersion.  The engine "
      + "does not march in \\(X\\): the PFR unit integrates the mole balances of every species in reactor "
      + "volume by a fourth-order Runge-Kutta scheme with a fixed number of steps (nSteps, "
      + "PFR.cpp), and publishes, at the inlet and after each step, the molar flows, \\(X\\) and "
      + "\\(-r_A\\) in the columns F_<component>, X and minus_r_<limiting>.  The area of this chapter is the "
      + "trapezoid sum over those published points, so it differs from the engine's volume by the "
      + "truncation of that sum and of the scheme.",
    formula: String.raw`V = F_{A0} \int_0^X \frac{\mathrm{d}X}{-r_A}`,
    where: [
      { sym: "V", means: "volume of the plug-flow reactor", unit: "m³" },
      { sym: "F_{A0}", means: "molar flow of the {@limiting-reactant|limiting reactant} A at the reactor inlet", unit: "mol/s" },
      { sym: "X", means: "{@conversion|conversion of the limiting reactant}, the fraction of the inlet flow consumed", unit: "mol/mol" },
      { sym: "\\mathrm{d}X", means: "differential of the conversion", unit: "mol/mol" },
      { sym: "r_A", means: "rate of reaction of A per unit volume; negative for a reactant, so that -r_A is the rate of consumption", unit: "mol/(m³ s)" },
    ],
    note: "The axis of the figure is 1/(-r_A) in (m³ s)/mol.  A slow reaction is a tall ordinate and an "
      + "expensive reactor.",
  },
  {
    n: 2,
    title: "Perfectly mixed tank",
    body: "In a perfectly mixed tank at {@steady-state|steady state} the composition is uniform and equal to that of the "
      + "outlet, so every mole fed reacts at the single rate \\((-r_A)_\\mathrm{exit}\\).  The mole balance of "
      + "A over the tank is \\(F_{A0}\\,X_\\mathrm{exit} = (-r_A)_\\mathrm{exit}\\,V_\\mathrm{CSTR}\\), exact "
      + "for the ideal tank and not an approximation: on the Levenspiel plot it is the rectangle of width "
      + "\\(X_\\mathrm{exit}\\) and height \\(1/(-r_A)_\\mathrm{exit}\\).  The engine's CSTR unit solves the "
      + "same balance for the {@extent-of-reaction|extent of reaction} \\(\\xi\\) (mol/s) of the declared volume, \\(\\xi = r(\\xi)\\,V\\), "
      + "by a bracketed one-dimensional {@newton-method|Newton iteration} (CSTR.cpp), and publishes \\(X\\) as the KPI "
      + "X_limiting, the rate \\(-r_A = |\\nu_A|\\,\\xi/V\\) as minus_r_<limiting>, and the volume as V_R.  "
      + "The volume is therefore an input of the engine and the conversion a result; the chart reads the "
      + "same equation in the other direction, as the volume that a conversion requires.",
    formula: String.raw`V_\mathrm{CSTR} = \frac{F_{A0}\, X_\mathrm{exit}}{(-r_A)_\mathrm{exit}}`,
    where: [
      { sym: "V_\\mathrm{CSTR}", means: "volume of the perfectly mixed tank", unit: "m³" },
      { sym: "X_\\mathrm{exit}", means: "conversion at the outlet, equal to the conversion everywhere in the tank", unit: "mol/mol" },
      { sym: "(-r_A)_\\mathrm{exit}", means: "rate of consumption of A at the outlet composition", unit: "mol/(m³ s)" },
    ],
  },
  {
    n: 3,
    title: "Rate law and concentration basis",
    body: "The rate that the two units evaluate is the single-reaction mass-action law of the reaction "
      + "dictionary: \\(r = k\\prod_j C_j^{n_j}\\), with the orders \\(n_j\\) declared in the stoichiometry "
      + "list (a species of order 0 does not enter) and the rate constant of the {@arrhenius-law|Arrhenius} form "
      + "\\(k = A\\exp[-E_a/(RT)]\\) at the feed temperature, which both units hold for the whole reactor "
      + "(isothermal).  The rate of consumption of the limiting reactant is \\(-r_A = -\\nu_A\\,r\\) and "
      + "\\(\\mathrm{d}F_j/\\mathrm{d}V = \\nu_j\\,r\\) in the PFR.  The concentration is a molar flow divided by "
      + "a volumetric flow, \\(C_j = F_j/Q\\).  For a liquid feed the engine takes \\(Q\\) at the feed state "
      + "and holds it through the reactor, \\(Q = F\\,\\bar M/\\rho_L\\), with \\(\\rho_L\\) from the property "
      + "kernel's liquid density (a feed with a small vapour fraction keeps the liquid basis and is announced; "
      + "the textbook liquid-phase reactor also holds \\(Q\\) constant).  A vapour feed is priced from the "
      + "{@equation-of-state|equation of state}; the CSTR holds the feed value, and the PFR re-evaluates \\(Q\\) at the local molar "
      + "flow (PFR.cpp, localVolumetricFlow), which differs from the constant-flow reading of the textbook for a gas that changes its "
      + "number of moles.  The two cases of this chapter are liquid.  When the case declares a catalyst loading "
      + "\\(\\rho_\\mathrm{cat}\\) (kg/m³), a rate constant per mass of catalyst is multiplied by "
      + "\\(1000\\,\\rho_\\mathrm{cat}\\) and the effectiveness factor of the pellet is taken as 1 and "
      + "announced.  For the pseudo-first-order case of the chapter, \\(r = k\\,C_A\\), the two designs have "
      + "closed forms in the {@damkohler-number|Damköhler number} \\(\\mathrm{Da} = k\\tau\\), with \\(\\tau = V/Q\\) the space "
      + "time: \\(X_\\mathrm{PFR} = 1 - e^{-\\mathrm{Da}}\\) and \\(X_\\mathrm{CSTR} = \\mathrm{Da}/(1 + \\mathrm{Da})\\).",
    formula: String.raw`r = k \prod_j C_j^{n_j} \qquad k = A \exp\!\left(-\frac{E_a}{R\,T}\right) \qquad C_j = \frac{F_j}{Q} \qquad -r_A = -\nu_A\, r`,
    where: [
      { sym: "r", means: "rate of the reaction as written, per unit volume of reactor", unit: "mol/(m³ s)" },
      { sym: "k", means: "rate constant; its unit follows from the orders", unit: "depends on the orders" },
      { sym: "C_j", means: "molar concentration of species j", unit: "mol/m³" },
      { sym: "n_j", means: "order of the rate law in species j, as declared in the stoichiometry list" },
      { sym: "A", means: "pre-exponential factor of the Arrhenius law", unit: "1/s for a first-order law" },
      { sym: "E_a", means: "activation energy", unit: "J/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "reactor temperature, equal to the feed temperature", unit: "K" },
      { sym: "F_j", means: "molar flow of species j", unit: "mol/s" },
      { sym: "Q", means: "volumetric flow through the reactor", unit: "m³/s" },
      { sym: "\\nu_A", means: "{@stoichiometric-coefficient|stoichiometric coefficient} of A in the reaction as written; negative for a reactant" },
    ],
    note: "The effect of the bulk-rate assumption is stated under the limits.",
  },
  {
    n: 4,
    title: "Comparison of the two reactors at equal conversion",
    body: "For a rate that falls with conversion, as for any positive order in the reactant at constant "
      + "temperature, \\(1/(-r_A)\\) rises with \\(X\\).  The outlet ordinate is then the largest of the "
      + "interval and the rectangle at that height contains the whole area, so the plug-flow reactor is the "
      + "smaller for the same feed and conversion.  The ratio \\(V_\\mathrm{CSTR}/V_\\mathrm{PFR}\\) is the "
      + "rectangle over the area and depends on the shape of the curve alone; for the first-order law it is "
      + "\\(X/[(1 - X)(-\\ln(1 - X))]\\), which tends to 1 as \\(X \\to 0\\) and grows without bound as "
      + "\\(X \\to 1\\).  An adiabatic exothermic reactor heats as it converts and its rate may rise instead, "
      + "which the isothermal construction does not cover.  A series of \\(N\\) tanks of equal conversion step "
      + "is a staircase of rectangles, each standing on the conversion of the previous tank at the height of its "
      + "own outlet; on a rising curve its area lies between the area under the curve and the single "
      + "rectangle, and it tends to the area as \\(N\\) grows, so that an infinite chain of tanks is a "
      + "plug-flow reactor.",
    formula: String.raw`\frac{1}{-r_A} \text{ increasing on } [0, X] \;\Rightarrow\; \int_0^X \frac{\mathrm{d}X}{-r_A} \le \frac{X}{(-r_A)_\mathrm{exit}} \;\Rightarrow\; V_\mathrm{PFR} \le V_\mathrm{CSTR}`,
    where: [
      { sym: "V_\\mathrm{PFR}", means: "volume of the plug-flow reactor for the same feed and conversion", unit: "m³" },
    ],
  },
  {
    n: 5,
    title: "Rate that rises with conversion: autocatalysis",
    body: "The inequality of the previous section follows from the curve rising, not from the method.  A rate "
      + "that increases with conversion reverses it.  In an autocatalytic reaction a product P accelerates the "
      + "consumption of A: at \\(X = 0\\) there is little P, so \\(1/(-r_A)\\) starts high, falls as P "
      + "accumulates and rises again only when A runs short.  On the falling branch the outlet ordinate is the "
      + "lowest of the interval, the rectangle lies under the curve and the tank is the smaller reactor.  If "
      + "the law lacks an uncatalysed path, \\(-r_A = 0\\) at \\(X = 0\\) with no P in the feed, the ordinate is "
      + "unbounded there and a plug-flow reactor fed no product cannot start; it needs a seed of product in the "
      + "feed or a recycle.  A stirred tank does not create product either.  With no product in the feed or in "
      + "the initial charge, the product balance \\(\\mathrm{d}C_P/\\mathrm{d}t = -C_P/\\tau + k\\,C_A\\,C_P\\) is "
      + "zero at \\(C_P = 0\\), so the washout state (no product, reactant leaving as it arrived) is always a "
      + "steady state of the tank.  A reacting steady state exists beside it only when \\(k\\,C_{A0}\\,\\tau > 1\\) "
      + "(\\(C_{A0}\\) the inlet concentration of A, \\(\\tau\\) the residence time), and the tank reaches it only "
      + "if product is present at some moment: an initial charge, an inoculum, an initiation step.  What the tank "
      + "does is sustain a seed, by back-mixing: product already inside is carried straight into the fresh feed, "
      + "which a plug-flow reactor does not do without a recycle.  Whether a steady state exists and whether a "
      + "start-up can reach it are two different questions.  In the engine a product enters the forward rate of "
      + "the PFR when its stoichiometry entry declares an order, and the unit integrates it.  The "
      + "single-reaction CSTR grammar stops with a message naming the multi-reaction grammar "
      + "(reactions ( ... )), because its extent iteration assumes that the {@residual|residual} is monotone in the "
      + "extent (CSTR.cpp), which a forward order on a product violates.  The two cases of this chapter are "
      + "pseudo-first-order in ethanol and their curves rise, so the falling branch is computed in Example 5 "
      + "from a declared rate law and not from a case.",
    formula: String.raw`-r_A = k\, C_A\, C_P \qquad C_P = 0 \text{ at } X = 0 \;\Rightarrow\; -r_A = 0 \;\Rightarrow\; \frac{1}{-r_A} \text{ unbounded there}`,
    where: [
      { sym: "C_A", means: "molar concentration of A", unit: "mol/m³" },
      { sym: "C_P", means: "molar concentration of the product P that catalyses the reaction", unit: "mol/m³" },
    ],
  },
  {
    n: 6,
    title: "Tank and tube in series",
    body: "When \\(1/(-r_A)\\) falls and then rises, neither single reactor is the smallest arrangement.  A "
      + "tank carried to the minimum of \\(1/(-r_A)\\), where its rectangle is shallowest, followed by a tube "
      + "that takes the conversion from there to \\(X_f\\), has the least total volume: each reactor works where its "
      + "geometry is favourable.  Differentiating the total volume with respect to the switching conversion "
      + "\\(X^*\\) gives the condition: the tank's rectangle grows by \\(1/(-r_A) + X^*\\,\\mathrm{d}[1/(-r_A)]/\\mathrm{d}X\\) "
      + "per unit of \\(X^*\\) and the tube's area falls by \\(1/(-r_A)\\), so the optimum is where the "
      + "curve is flat, \\(\\mathrm{d}[1/(-r_A)]/\\mathrm{d}X = 0\\), which is the minimum of the ordinate and "
      + "not the conversion at which the two volumes are equal.  For a curve that rises from \\(X = 0\\) the "
      + "minimum is at \\(X = 0\\), the tank vanishes and the tube alone is the optimum.  The combination of "
      + "this section is a construction: no unit of the engine computes it and no bundled flowsheet places a "
      + "tank and a tube in series, so its volume is the sum of the two volumes of the chart.",
    formula: String.raw`\frac{V_\mathrm{total}}{F_{A0}} = \frac{X^*}{(-r_A)_{X^*}} + \int_{X^*}^{X_f} \frac{\mathrm{d}X}{-r_A} \qquad \frac{\mathrm{d}}{\mathrm{d}X^*}\!\left(\frac{V_\mathrm{total}}{F_{A0}}\right) = X^* \frac{\mathrm{d}}{\mathrm{d}X}\!\left[\frac{1}{-r_A}\right] = 0`,
    where: [
      { sym: "V_\\mathrm{total}", means: "total volume of the tank followed by the tube", unit: "m³" },
      { sym: "X^*", means: "conversion at the outlet of the tank, where the tube begins", unit: "mol/mol" },
      { sym: "(-r_A)_{X^*}", means: "rate of consumption of A at the conversion X*", unit: "mol/(m³ s)" },
      { sym: "X_f", means: "final conversion required of the train", unit: "mol/mol" },
    ],
  },
];

export const LEVENSPIEL_LIMITS: readonly LessonLimit[] = [
  {
    id: "single-reaction",
    title: "Single reaction",
    body: "The curve is drawn for one limiting reactant consumed by one reaction, which both cases declare. "
      + "Where reactions run in parallel or in series, the reactor of smaller volume is often not the one of "
      + "better {@yield|yield of the desired product}: the uniform, low reactant concentration of a tank and the "
      + "gradient of a tube give different product distributions.  That comparison needs the whole product "
      + "distribution, not a single rate.",
  },
  {
    id: "isothermal",
    title: "Isothermal operation",
    body: "Both reactors run isothermal at the feed temperature; the engine's PFR also offers adiabatic and "
      + "jacketed modes, and this construction is drawn for none of them.  The ordinate is a function of the "
      + "conversion only if a given conversion implies a given rate in both reactors.  An adiabatic pair nearly "
      + "satisfies that, because the energy balance ties the temperature to the conversion in the same way; a "
      + "cooled reactor or an imposed temperature profile along a tube does not.  The temperature control stops "
      + "at 351 K, near the normal boiling point of ethanol: above the {@bubble-point|bubble point} of the feed the reactors "
      + "switch to vapour concentrations and the conversion changes by phase change as well as by kinetics.",
  },
  {
    id: "constant-volumetric-flow",
    title: "Volumetric flow at the feed value",
    body: "Both units compute the concentrations of a liquid feed from the volumetric flow at the feed state, "
      + "held constant through the reactor.  A gas-phase reaction that changes the number of moles, or a "
      + "pressure drop along a tube, changes the concentration for reasons that the conversion axis does not "
      + "carry; the PFR re-evaluates the flow along a vapour feed and the CSTR holds the feed value, so the "
      + "two constructions are comparable in the simple way drawn here only for a liquid.",
  },
  {
    id: "bulk-rate",
    title: "Bulk rate and catalyst decay",
    body: "Where a case declares a catalyst loading, the reactors convert a per-mass rate constant to a "
      + "volumetric one and evaluate the rate at the bulk composition and temperature: the effectiveness "
      + "factor is taken as one, which the engine announces.  A pellet with internal diffusion resistance has "
      + "an effectiveness factor below one, so an area drawn from bulk rates understates the volume.  Catalyst "
      + "decay with time on stream is outside the model of a steady unit.",
  },
  {
    id: "area-and-volume",
    title: "Agreement of area and volume",
    body: "The comparison of the trapezoid area with the declared volume tests the drawing.  Agreement means "
      + "that the graphical construction reproduces the engine's own integration over the engine's own "
      + "points, the residual being trapezoid-versus-RK4 truncation on one grid; it is not evidence that the "
      + "kinetics are right.  The reaction file of the two cases states that its Arrhenius parameters are "
      + "illustrative, a mass-conserving test reaction and not a fitted esterification rate.",
  },
  {
    id: "autocatalytic-example",
    title: "Autocatalytic law of Example 5",
    body: "Example 5 evaluates a declared rate law of the form of step 5 with a stated product fraction in "
      + "the feed.  It is arithmetic on that assumption and not a run of the engine; every bundled case of the chapter is "
      + "first order and its curve rises.",
  },
];

/** The problems at the foot of the chapter: optional, each testing a section and naming it. */
export const LEVENSPIEL_QUIZ: readonly QuizQuestion[] = [
  {
    id: "area-is-volume", steps: [1],
    q: "On a plot of 1/(-r_A) against conversion, what does an area represent once multiplied by F_A0?",
    options: [
      "A reactor volume",
      "A heat duty",
      "A residence time distribution",
      "A selectivity",
    ],
    correct: 0,
    feedback: "Both design equations are built from dX over the rate, so the integral becomes an area "
      + "and a tall ordinate means a large reactor (Reactor volume as an area).",
  },
  {
    id: "rectangle", steps: [2],
    q: "Why is the CSTR volume a rectangle on this plot?",
    options: [
      "The vessel is at its outlet composition everywhere, so all feed converts at the single exit rate: width X, height the exit ordinate",
      "It is approximated by a rectangle for convenience",
      "A CSTR cannot be sized",
      "The rate is constant",
    ],
    correct: 0,
    feedback: "The rectangle is the exact mole balance F_A0 X = (-r_A) V drawn instead of solved "
      + "(Perfectly mixed tank).",
  },
  {
    id: "ordinary-kinetics", steps: [4],
    q: "For ordinary kinetics, where the rate falls with conversion, which reactor is smaller?",
    options: [
      "The CSTR, since the rectangle is smaller",
      "The PFR, since the exit ordinate is the highest on the interval and the rectangle at that height contains the whole area",
      "They are always equal",
      "Neither has a volume",
    ],
    correct: 1,
    feedback: "1/(-r_A) rises with X, so the tank needs the larger volume, and tanks in series form a "
      + "staircase that approaches the PFR (Comparison of the two reactors at equal conversion).",
  },
  {
    id: "autocatalysis", steps: [5],
    q: "On a falling stretch of 1/(-r_A), as in autocatalysis, which reactor is smaller?",
    options: [
      "The PFR always",
      "The CSTR, since the rectangle at the exit height lies under the area",
      "Neither can be sized",
      "Both are equal",
    ],
    correct: 1,
    feedback: "The geometry is independent of the direction of the curve: the smaller of the rectangle at "
      + "the exit height and the area is the smaller reactor (Rate that rises with conversion: autocatalysis).",
  },
  {
    id: "two-reactors", steps: [6],
    q: "When 1/(-r_A) falls and then rises, what is the smallest arrangement?",
    options: [
      "A PFR first, then a CSTR",
      "A CSTR carried to the minimum of 1/(-r_A), followed by a PFR for the rest",
      "A single PFR",
      "Two CSTRs of equal size",
    ],
    correct: 1,
    feedback: "Each reactor works where its geometry is favourable; for a curve rising from X = 0 the "
      + "minimum is at X = 0 and the tank vanishes (Tank and tube in series).",
  },
];
