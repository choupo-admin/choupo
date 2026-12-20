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
  The text of the chapter "Reactor models by the data available" (tool
  reactor-ladder; C535, docs/design/c535-handbook-chapter.md; first written as
  commission C23, 2026-09-28): the opening paragraph, one step per reactor
  model, the problems and the limits.

  Each relation is written as the engine evaluates it, read in
  src/unitOperations/reactor/ConversionReactor.cpp (solve), EquilibriumReactor.cpp
  (solve), GibbsReactor.cpp and gibbsMethod/ (the element-potential solve),
  TemperatureApproach.H (the sign rule), PFR.cpp (the single-reaction path: rate,
  local volumetric flow, RK4 march) and thermo/reaction/Reaction.cpp
  (equilibrium, equilibriumKc).  Citations name the file and the function,
  never a line.  The figure and the worked examples are in ReactorLadderTool.tsx;
  their numbers are the engine's, from one run of one bundled case.

  MEASURED on the native build before this file was written, witness
  tutorials/steady/reactors/ladder01_wgs_three_rungs, equimolar CO + H2O at
  10 bar, one fifth of the feed to each reactor:

      600 K   stoich (declared)     0.900
              limit                 0.841432775225   Kp 28.1586609387
              approach 25 K         0.8195501646     Kp at 625 K 20.6270966354
              gibbs  y_CO2          0.420716387613   (= limit, X/2)
              pfr    X at V_R       0.841432775225
      550 K   limit 0.883502911646, pfr 0.883502788958   (the bed reaches the limit;
              re-measured 2026-11-19 on the gas basis, DEV.md 4c C421)
      650 K   limit 0.797474319208, pfr 0.797474319208
      700 K   limit 0.753662089481, pfr 0.753662089481
      600 K with a 50 K approach = 0.797474319208 = the 650 K limit, exactly.
  Hand check of the shift at 600 K: K 28.1587, X_eq 0.8414.
\*---------------------------------------------------------------------------*/

import type { LessonStep, LessonLimit } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, LessonLimit };

/** The opening paragraph: the chapter's summary. */
export const LADDER_OPENING = "A reaction of known stoichiometry can be represented in a flowsheet by five reactor "
  + "models, ordered by the data each requires.  The conversion reactor takes the stoichiometry and a declared "
  + "conversion \\(X\\) of the {@limiting-reactant|limiting reactant}.  The equilibrium reactor takes the stoichiometry and computes the "
  + "equilibrium constant \\(K(T)\\) from the standard Gibbs energies of formation held in the catalogue.  The Gibbs "
  + "reactor takes only the elements and a list of species and minimises the Gibbs energy of the outlet.  The "
  + "temperature approach \\(\\Delta T\\) places the equilibrium reactor short of equilibrium by one calibrated "
  + "number.  The plug-flow reactor takes the stoichiometry and a measured rate law and integrates it along the "
  + "bed.  Each model requires more data than the one before it, and the last requires data that has to be "
  + "measured on the catalyst.  The figure is the engine's evaluation of the water-gas shift, "
  + "CO + H\\(_2\\)O \\(\\rightleftharpoons\\) CO\\(_2\\) + H\\(_2\\), for one equimolar feed at 10 bar divided into "
  + "five equal parts, one for each model: the conversion of CO that each model returns, and the profile of the "
  + "plug-flow bed against the equilibrium conversion.";

export const LADDER_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Five models of one reaction",
    body: "The water-gas shift is exothermic, reversible and has the same number of gas moles on both sides, "
      + "\\(\\Delta\\nu = 0\\).  The case of the figure divides one feed of CO and water into five equal parts and "
      + "sends each part to a different model of the same reactor at the same temperature and pressure.  What each "
      + "model is given is listed in the second column of the table: the conversion reactor the stoichiometry and "
      + "\\(X\\); the equilibrium reactor the stoichiometry alone; the equilibrium reactor with an approach the "
      + "same and a magnitude \\(\\Delta T\\); the Gibbs reactor the elements and four species and no reaction; the "
      + "{@plug-flow-reactor|plug-flow reactor} the stoichiometry, the orders, a rate constant and a bed volume.  The data are of "
      + "different cost.  A conversion is supplied by a plant, a patent or a vendor.  The formation data of the "
      + "equilibrium and Gibbs reactors are in the catalogue.  A rate law is measured on one catalyst over one "
      + "range of conditions, and is the costliest of the five.  A design proceeds as far along the list as the "
      + "decision in hand requires, and the sections below take the models in that order.",
  },
  {
    n: 2,
    title: "Conversion reactor",
    body: "The conversion reactor is given the stoichiometry, the {@limiting-reactant|limiting reactant} and a conversion \\(X\\), and "
      + "returns every outlet flow by arithmetic: the {@extent-of-reaction|extent of reaction} is the converted amount of the limiting "
      + "reactant divided by its coefficient, and each species changes by its coefficient times that extent "
      + "(ConversionReactor.cpp, solve).  No equation is solved and no thermodynamic constant is read in forming the "
      + "composition.  The unit checks that \\(0 \\le X \\le 1\\) and that no outlet amount is negative.  The duty is "
      + "the enthalpy difference of the outlet and inlet states on the package's own enthalpy, published with its "
      + "two parts, the reaction at the outlet temperature and the sensible heating of the feed to it.  The model "
      + "serves a first mass balance, and any case where \\(X\\) is known from a running plant.  A declared "
      + "\\(X\\) above the equilibrium conversion of the same feed, temperature and pressure is accepted and runs "
      + "to exit 0; the unit holds no {@equilibrium-constant|equilibrium constant} to compare it with.  Example 1 compares the declared "
      + "conversion with the equilibrium reactor's published conversion.",
    formula: String.raw`\xi = \frac{X\,n_{\mathrm{CO},0}}{-\nu_{\mathrm{CO}}}
\qquad n_i = n_{i,0} + \nu_i\,\xi`,
    where: [
      { sym: "\\xi", means: "extent of reaction", unit: "kmol/h" },
      { sym: "X", means: "declared {@conversion|conversion of the limiting reactant}, CO here: an input of the model", unit: "mol/mol" },
      { sym: "n_{\\mathrm{CO},0}", means: "CO fed to the unit", unit: "kmol/h" },
      { sym: "\\nu_{\\mathrm{CO}}", means: "{@stoichiometric-coefficient|stoichiometric coefficient} of CO, equal to −1", unit: "–" },
      { sym: "n_i", means: "outlet flow of species i", unit: "kmol/h" },
      { sym: "n_{i,0}", means: "inlet flow of species i", unit: "kmol/h" },
      { sym: "\\nu_i", means: "stoichiometric coefficient of species i, negative for a reactant", unit: "–" },
    ],
  },
  {
    n: 3,
    title: "Equilibrium reactor",
    body: "The equilibrium reactor is given the same reaction and no conversion.  It computes the equilibrium "
      + "constant from the standard Gibbs energies of the species as ideal gases at the reactor temperature "
      + "(Reaction::equilibrium, from the formation data of the catalogue), with the standard pressure "
      + "\\(P_0 = 1\\) bar, and solves for the extents at which the {@reaction-quotient|reaction quotient} equals \\(K\\).  The {@newton-method|Newton "
      + "iteration} is carried on the logarithm of the amounts, and its iteration count is published.  For an "
      + "ideal-gas package the quotient is \\(\\prod_i (y_i P/P_0)^{\\nu_i}\\); for a real-gas package the {@fugacity|fugacity} "
      + "coefficients of the outlet composition enter the quotient as well, which the textbook ideal-gas form "
      + "omits.  The conversion published by the unit is the extent divided by the extent at which the first "
      + "reactant is exhausted, \\(\\xi/\\xi_{\\max}\\).  For the shift \\(\\Delta\\nu = 0\\), so the pressure "
      + "factor of the quotient is 1 and \\(K\\) is the same on a pressure, a concentration and a mole-fraction "
      + "basis.  On an equimolar feed the whole solution reduces to one line, given in the derivation.  \\(K\\) "
      + "falls with temperature because the shift is exothermic, by the {@vant-hoff-equation|van 't Hoff} relation "
      + "\\(\\mathrm{d}\\ln K/\\mathrm{d}T = \\Delta H/(R T^2)\\).  The model contains no rate and no volume: "
      + "it states the conversion that no reactor can exceed at these conditions, however large.",
    formula: String.raw`K(T) = \exp\!\left(-\frac{\Delta G^\circ(T)}{R\,T}\right) = \prod_i \left(\frac{y_i\,P}{P_0}\right)^{\nu_i}
\qquad \Delta G^\circ = \sum_i \nu_i\,g^\circ_i(T)`,
    where: [
      { sym: "K", means: "equilibrium constant of the reaction at the reactor temperature", unit: "–" },
      { sym: "T", means: "reactor temperature", unit: "K" },
      { sym: "\\Delta G^\\circ", means: "standard {@reaction-gibbs-energy|Gibbs energy of reaction}", unit: "J/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "y_i", means: "outlet mole fraction of species i", unit: "mol/mol" },
      { sym: "P", means: "reactor pressure", unit: "Pa" },
      { sym: "P_0", means: "standard pressure, 1 bar", unit: "Pa" },
      { sym: "\\nu_i", means: "stoichiometric coefficient of species i", unit: "–" },
      { sym: "g^\\circ_i", means: "molar standard Gibbs energy of species i as an ideal gas, from the formation data", unit: "J/mol" },
      { sym: "y_{\\mathrm{CO_2}}", means: "outlet mole fraction of CO₂", unit: "mol/mol" },
      { sym: "y_{\\mathrm{H_2}}", means: "outlet mole fraction of H₂", unit: "mol/mol" },
      { sym: "y_{\\mathrm{CO}}", means: "outlet mole fraction of CO", unit: "mol/mol" },
      { sym: "y_{\\mathrm{H_2O}}", means: "outlet mole fraction of water", unit: "mol/mol" },
      { sym: "X", means: "conversion of CO on the equimolar feed", unit: "mol/mol" },
      { sym: "X_\\mathrm{eq}", means: "equilibrium conversion of CO, the value of X that satisfies the equation", unit: "mol/mol" },
    ],
    derivation: [
      { step: "With Δν = 0 the pressure factor of the quotient equals 1, and for the shift the quotient is written "
          + "with the four outlet mole fractions.",
        eq: String.raw`K = \frac{y_{\mathrm{CO_2}}\,y_{\mathrm{H_2}}}{y_{\mathrm{CO}}\,y_{\mathrm{H_2O}}}` },
      { step: "An equimolar feed of CO and water converted to the fraction X of CO gives, with no change in the "
          + "number of moles, the outlet mole fractions below.",
        eq: String.raw`y_{\mathrm{CO_2}} = y_{\mathrm{H_2}} = \frac{X}{2}
\qquad y_{\mathrm{CO}} = y_{\mathrm{H_2O}} = \frac{1-X}{2}` },
      { step: "The quotient becomes the square of one ratio, and its root gives the equilibrium conversion.",
        eq: String.raw`K = \frac{X_\mathrm{eq}^2}{(1-X_\mathrm{eq})^2}
\;\;\Rightarrow\;\; X_\mathrm{eq} = \frac{\sqrt{K}}{1+\sqrt{K}}` },
    ],
  },
  {
    n: 4,
    title: "Gibbs reactor over the same species",
    body: "The Gibbs reactor is given the elements, a list of species with their atom counts, and no reaction.  "
      + "Its outlet minimises the {@gibbs-energy|Gibbs energy} of the mixture subject to conservation of every element of the "
      + "feed, solved in the engine through one element potential per element (GibbsReactor.cpp, solve; "
      + "gibbsMethod/ElementPotential.cpp).  The reactions the model can express are those that the species list "
      + "allows: the number of independent reactions is the number of species minus the rank of the atom matrix, "
      + "which is 4 − 3 = 1 for CO, H\\(_2\\)O, CO\\(_2\\) and H\\(_2\\) over the elements C, H and O.  That one "
      + "reaction is the shift, so the Gibbs reactor and the equilibrium reactor evaluate the same condition from "
      + "the same standard Gibbs energies and agree to the precision of their two solvers.  A species added to the "
      + "list, methane for example, adds a reaction, and the two models then differ unless the equilibrium reactor "
      + "is given the added reaction as well; the chapter on declared pathways treats that case.  The Gibbs reactor "
      + "publishes the outlet mole fractions and the element potentials and no conversion.",
    formula: String.raw`\min_{n \ge 0}\; G(T,P,n) \quad \text{subject to} \quad A\,n = b
\qquad N_\mathrm{rxn} = N_\mathrm{sp} - \operatorname{rank} A`,
    where: [
      { sym: "G", means: "Gibbs energy of the outlet mixture, the quantity minimised", unit: "J" },
      { sym: "T", means: "reactor temperature", unit: "K" },
      { sym: "P", means: "reactor pressure", unit: "Pa" },
      { sym: "n", means: "vector of outlet molar flows of the listed species, the unknown", unit: "mol/s" },
      { sym: "A", means: "atom matrix: one row per element, one column per species", unit: "atoms per molecule" },
      { sym: "b", means: "atom inventory of the feed, equal to A applied to the feed flows", unit: "mol/s of atoms" },
      { sym: "N_\\mathrm{rxn}", means: "number of independent reactions the species list permits", unit: "–" },
      { sym: "N_\\mathrm{sp}", means: "number of listed species", unit: "–" },
    ],
  },
  {
    n: 5,
    title: "Temperature approach",
    body: "A converter in service leaves its catalyst short of equilibrium, and a design that is sized on the "
      + "equilibrium conversion states a flow that the plant does not deliver.  Before a rate law exists, the "
      + "temperature approach places the outlet short of equilibrium by one calibrated number.  In the engine the "
      + "equilibrium constant of each declared reaction is evaluated at \\(T + s\\,\\Delta T\\), where \\(s\\) is "
      + "+1 for a reaction that runs exothermically from the feed and −1 for one that runs endothermically "
      + "(TemperatureApproach.H, EquilibriumReactor.cpp, solve).  A case declares only the magnitude "
      + "\\(\\Delta T\\); the unit solves the equilibrium at the physical temperature once, reads the direction in "
      + "which each reaction runs and its enthalpy change, and takes the sign from them, printing the "
      + "direction in the run.  The outlet temperature, the enthalpy and the duty stay at the physical \\(T\\); "
      + "only \\(K\\) moves, and the temperature at which \\(K\\) was evaluated is published.  The textbook "
      + "definition of an approach, used on plant data, runs the other way: from the measured outlet composition "
      + "the temperature \\(T_\\mathrm{eq}\\) is found at which that composition would be the equilibrium one, and "
      + "the approach is \\(T_\\mathrm{eq} - T\\).  The engine's reading is temperature to composition and the "
      + "plant's is composition to temperature; both name the same horizontal distance on a plot of conversion "
      + "against temperature.  The value of \\(\\Delta T\\) is calibrated from plants and catalyst vendors and is "
      + "not predicted by the model.  The chapter on the Gibbs reactor and the approach to equilibrium treats the "
      + "sign rule and the restrictions of a single parameter.",
    formula: String.raw`K_\mathrm{design} = K\!\left(T + s\,\Delta T\right)
\qquad s = \begin{cases} +1 & \text{exothermic as it runs} \\ -1 & \text{endothermic as it runs} \end{cases}`,
    where: [
      { sym: "K_\\mathrm{design}", means: "equilibrium constant against which the outlet is solved", unit: "–" },
      { sym: "K", means: "equilibrium constant as a function of temperature, as in the previous section", unit: "–" },
      { sym: "T", means: "physical reactor temperature, which the outlet keeps", unit: "K" },
      { sym: "s", means: "sign assigned by the engine from the direction and the enthalpy change of the reaction", unit: "–" },
      { sym: "\\Delta T", means: "declared approach, a magnitude", unit: "K" },
      { sym: "T_\\mathrm{eq}", means: "temperature at which the measured outlet composition would be the equilibrium composition", unit: "K" },
      { sym: "\\Delta T_\\mathrm{plant}", means: "approach as defined on plant data, T_eq − T", unit: "K" },
    ],
    derivation: [
      { step: "The plant's definition of the approach, from the measured outlet composition y.",
        eq: String.raw`\prod_i y_i^{\nu_i} = K(T_\mathrm{eq}) \qquad \Delta T_\mathrm{plant} = T_\mathrm{eq} - T` },
    ],
  },
  {
    n: 6,
    title: "Plug-flow reactor with a reversible rate law",
    body: "The plug-flow reactor integrates the rate along the bed volume.  The single-reaction path of the engine "
      + "(PFR.cpp, solve) holds the temperature and the pressure of the feed along the bed, takes the forward rate "
      + "from the orders declared in the reaction and an {@arrhenius-law|Arrhenius} constant, and marches the molar flows of the "
      + "species with a fourth-order Runge-Kutta method in a fixed number of equal volume steps.  A concentration "
      + "is a molar flow divided by the local volumetric flow.  For a vapour feed the local volumetric flow is "
      + "recomputed at every stage from the outlet composition of that stage and the vapour density of the case's "
      + "{@equation-of-state|equation of state}, \\(Q = F_t \\bar{M}/\\rho_v\\); a liquid feed keeps its feed flow.  The textbook "
      + "ideal-gas form instead fixes the flow from the expansion factor of the reaction; for the shift, "
      + "\\(\\Delta\\nu = 0\\), the two agree.  The reverse term is built from the equilibrium constant of the "
      + "equilibrium reactor, \\(k_r = k_f/K_c\\), where \\(K_c = K_p\\,(P_0/R T)^{\\Delta\\nu}\\) is the ideal-gas "
      + "concentration constant; the reverse law is mass action on the products.  The net rate then vanishes "
      + "exactly where the equilibrium reactor places its outlet, so the conversion profile rises toward the "
      + "equilibrium conversion and cannot cross it, however long the bed.  That closure holds when the orders of "
      + "the forward law are the stoichiometric coefficients and \\(K_c\\) is on the basis of the rate law; for a "
      + "reaction that changes the number of moles the single-reaction path stops the run with the reaction "
      + "named, because the concentration basis of \\(K_c\\) would differ from the one it was written on.  The "
      + "published \\(k\\tau\\), with \\(\\tau = V_R/Q\\), is the product of the forward constant and the "
      + "residence time as numbers; it is dimensionless only for a first-order law, and for the second-order law "
      + "of this witness it is a number that carries the units of \\(k\\).  The rate constant of the witness is "
      + "illustrative, set so that the explicit march is stable, and fixes how fast the profile approaches its "
      + "ceiling, never where the ceiling is.",
    formula: String.raw`\frac{\mathrm{d}F_i}{\mathrm{d}V} = \nu_i\,r \qquad
r = k_f\left(C_{\mathrm{CO}}\,C_{\mathrm{H_2O}} - \frac{C_{\mathrm{CO_2}}\,C_{\mathrm{H_2}}}{K_c}\right)
\qquad k_f = A\,\exp\!\left(-\frac{E_a}{R\,T}\right) \qquad C_i = \frac{F_i}{Q}`,
    where: [
      { sym: "F_i", means: "molar flow of species i at a point of the bed", unit: "mol/s" },
      { sym: "V", means: "bed volume from the inlet to that point", unit: "m³" },
      { sym: "\\nu_i", means: "stoichiometric coefficient of species i", unit: "–" },
      { sym: "r", means: "net rate of the reaction per unit bed volume", unit: "mol/(m³ s)" },
      { sym: "k_f", means: "forward rate constant", unit: "m³/(mol s)" },
      { sym: "C_{\\mathrm{CO}}", means: "CO concentration", unit: "mol/m³" },
      { sym: "C_{\\mathrm{H_2O}}", means: "water concentration", unit: "mol/m³" },
      { sym: "C_{\\mathrm{CO_2}}", means: "CO₂ concentration", unit: "mol/m³" },
      { sym: "C_{\\mathrm{H_2}}", means: "H₂ concentration", unit: "mol/m³" },
      { sym: "K_c", means: "equilibrium constant on the concentration basis; equal to K of the equilibrium reactor when Δν = 0", unit: "–" },
      { sym: "A", means: "pre-exponential factor of the forward constant", unit: "m³/(mol s)" },
      { sym: "E_a", means: "activation energy", unit: "J/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "bed temperature, constant along the bed", unit: "K" },
      { sym: "C_i", means: "concentration of species i", unit: "mol/m³" },
      { sym: "Q", means: "local volumetric flow at that point of the bed", unit: "m³/s" },
    ],
  },
  {
    n: 7,
    title: "Choosing the model by the data available",
    body: "The model is chosen by the data at hand and by the decision that the number serves.  In a conceptual "
      + "design, where the route and the flowsheet are chosen, the conversion and equilibrium reactors carry the "
      + "work: they need no catalyst data, and the question is whether the route merits further study.  In basic "
      + "engineering an equilibrium reactor with an approach temperature sizes the recycle and the separation "
      + "around a realistic outlet.  The kinetic reactor is used when the decision is the reactor itself: its "
      + "volume, its temperature profile, the catalyst charge or a debottleneck.  A volume computed from a rate "
      + "law without the equilibrium conversion of the same feed carries no check that its target is reachable; "
      + "the equilibrium reactor supplies that check at no cost in data.  The hierarchy of design decisions that "
      + "this order follows is that of Douglas, Conceptual Design of Chemical Processes (listed under the "
      + "references).",
  },
];

export const LADDER_LIMITS: readonly LessonLimit[] = [
  {
    id: "volume-is-a-shape",
    title: "Rate constant and bed volume",
    body: "The kinetic reactor takes the feed as a gas and prices its concentrations on the gas, Q = F R T / P "
      + "from the case's equation of state (before DEV.md 4c C421 it priced a gas on the components' 25 C "
      + "liquid volumes).  The rate constant is the illustrative one of the pfr02 case, chosen so that the "
      + "explicit marching stays stable; it is not a measured catalyst's.  The profile shows the approach to "
      + "its ceiling; the bed volume at which it arrives is not a design number.  On the recorded measurements "
      + "of 2026-11-19 the end of the bed meets the equilibrium conversion to better than 1e-6 over the whole "
      + "temperature range of the control, so equilibrium is what limits the bed throughout; a shorter bed or a "
      + "less active catalyst would end below it first at the cool end.",
  },
  {
    id: "isothermal",
    title: "Isothermal operation",
    body: "Every reactor of the case is isothermal at the feed temperature.  A real high-temperature shift bed is "
      + "adiabatic: the exothermic reaction heats the gas, which lowers the equilibrium conversion as the bed "
      + "proceeds.  Industry runs the shift in two beds, a hot one where the rate is fast and a cooler one on a "
      + "more active catalyst where the equilibrium conversion is higher.  The coupled adiabatic bed is outside "
      + "this chapter.",
  },
  {
    id: "one-reaction",
    title: "One reaction, ideal gas",
    body: "With several reactions the conversion reactor needs an extent or conversion for each, and the "
      + "equilibrium reactor needs a decision about which reactions equilibrate: the chapter on declared "
      + "pathways.  At 10 bar the shift is close enough to an ideal gas that the case declares one.",
  },
  {
    id: "no-cross-check",
    title: "Declared conversion against the equilibrium conversion",
    body: "The conversion reactor applies two checks (ConversionReactor.cpp, solve): 0 ≤ X ≤ 1, and "
      + "non-negative outlet amounts.  A flowsheet case with an unreachable X runs to exit 0.  Example 1 compares "
      + "the declared X with the equilibrium reactor's conversion for the same feed, temperature and pressure, both "
      + "published by the same run.  The comparison is arithmetic of the chapter on two engine values; the "
      + "conversion reactor does not make it.",
  },
];

/** The problems at the foot of the chapter (DEV.md 4c C158); each points back to its sections. */
export const LADDER_QUIZ: readonly QuizQuestion[] = [
  {
    id: "climb-order", steps: [1, 7],
    q: "In what order are the reactor models selected in a design, and why?",
    options: [
      "The kinetic model first, since equilibrium is only the limit of a very long reactor",
      "Stoichiometry, then thermodynamics, then the rate: each requires more data, and more costly data, than the one before",
      "The kinetic model throughout, because only it gives a volume, and a volume is what a design needs",
    ],
    correct: 1,
    feedback: "A course often begins with the rate law, and a design proceeds the other way, as far as the "
      + "decision in hand requires.  The kinetic model requires a rate law measured on the catalyst, the costliest "
      + "of the data, and a volume computed without the equilibrium conversion carries no check that its target "
      + "is reachable.",
  },
  {
    id: "declared-above-limit", steps: [2, 3],
    q: "The conversion reactor is declared at a conversion above the equilibrium conversion of the same feed, "
      + "temperature and pressure.  How is the declared number to be read?",
    options: [
      "As a hypothesis that no reactor can reach at these conditions",
      "As the conversion of a sufficiently long plug-flow bed",
      "As a conversion that the conversion reactor has checked against equilibrium",
    ],
    correct: 0,
    feedback: "The conversion reactor balances atoms and holds no equilibrium constant, so it returns the outlet "
      + "of the declared conversion at exit 0.  Above the equilibrium conversion that outlet is a hypothesis, "
      + "and the comparison of Example 1 is made on the two published numbers.",
    origins: ["engine", "assumption"],
  },
  {
    id: "gibbs-agrees", steps: [3, 4],
    q: "The equilibrium reactor and the Gibbs reactor agree to the precision of their solvers on these four "
      + "species.  What would make them differ?",
    options: [
      "A higher pressure, because the shift's equilibrium depends on it",
      "A species list for the Gibbs reactor that permits another reaction, such as one that makes methane",
      "Nothing: they are the same solver under two names",
    ],
    correct: 1,
    feedback: "The number of reactions the Gibbs reactor can express is the number of species minus the rank of "
      + "the atom matrix; for these four species it is one, the shift.  Pressure moves neither: Δν = 0, so the "
      + "pressure factor of the quotient is 1 for an ideal-gas package, and under a real-gas package both models "
      + "read the same fugacity coefficients from the same package and move together.",
  },
  {
    id: "approach-moves-k", steps: [5],
    q: "An approach of 25 K is declared for the shift, run at 600 K.  What does the engine change?",
    options: [
      "The outlet temperature becomes 625 K",
      "The rate constant is evaluated at 625 K",
      "K is evaluated at 625 K, and the outlet stays at 600 K",
      "K is evaluated at 575 K, because an approach always lowers the temperature",
    ],
    correct: 2,
    feedback: "The approach is a magnitude and the engine takes the side from the direction and the enthalpy "
      + "change of the reaction as it runs; for an exothermic reaction K is taken at T + ΔT, where it is "
      + "smaller.  Only K moves, the outlet stays at the physical temperature, and ΔT is calibrated from plant "
      + "data, not predicted.",
    origins: ["assumption"],
  },
  {
    id: "bed-vs-limit", steps: [3, 6],
    q: "The plug-flow bed is cooled and the equilibrium conversion rises.  What may the bed's conversion never "
      + "do, and what decides how close it comes?",
    options: [
      "It may never fall below the equilibrium conversion, and its volume decides how close it comes",
      "It may never exceed the equilibrium conversion, and the rate against the bed volume decides how close it comes",
      "It may exceed the equilibrium conversion in a long bed, because a cooler bed holds the gas longer",
    ],
    correct: 1,
    feedback: "The reverse term is built from the same equilibrium constant, so the net rate vanishes at the "
      + "equilibrium conversion and volume buys approach to it, never passage beyond it.  Whether the rate or "
      + "the equilibrium limits the outlet depends on the bed volume and the activity of the catalyst.",
    origins: ["engine", "assumption"],
  },
];
