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
  The text of the chapter "Sour-water stripping: speciation and the reactive
  column" (tool sour-water; C535, docs/design/c535-handbook-chapter.md): the
  opening paragraph, one section per quantity or method, the problems and the
  limits.

  Each relation is written as the engine evaluates it, read in
  src/thermo/electrolyte/SpeciationSolver.cpp (mass action, master balances,
  van't Hoff in T), src/thermo/ThermoPackage.cpp (stageK) and
  src/unitOperations/distillation/DistillationColumn.cpp (the per-stage
  chemistry columns of the profile).  The case is
  tutorials/steady/distillation/stripper02_sour_water_h2s.  The worked
  examples and the figure are in SourWaterTool.tsx; their arithmetic is in
  sourWaterBench.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const SOURWATER_OPENING = "A sour-water stripper removes dissolved ammonia, carbon dioxide and hydrogen sulfide from "
  + "process water by steam stripping.  Each of the three is a weak electrolyte: in the liquid it exists as the "
  + "molecule and as ions in proportions fixed by the pH, and the pH is itself fixed by every other solute, so the "
  + "volatility of a species cannot be read from its own record alone.  The engine carries two descriptions of every "
  + "stage liquid, the apparent components that close the flowsheet balances and the speciation (molecules and ions) "
  + "in which the equilibrium is solved, and each tray of a rigorous column solves its own chemical equilibrium to "
  + "return an effective K-value for every apparent component.  The figure is the pH profile of the engine's "
  + "solution of the case stripper02_sour_water_h2s, a column of eight reactive stages, at the reflux ratio set.";

export const SOURWATER_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Weak-electrolyte equilibria of dissolved gases",
    body: "Hydrogen sulfide dissolved in water is present as the molecule \\(\\mathrm{H_2S(aq)}\\) and as the "
      + "bisulfide ion \\(\\mathrm{HS^-}\\), related by a dissociation equilibrium whose constant "
      + "\\(K_1\\) depends on temperature.  The split between the two is fixed by the activity of the hydrogen "
      + "ion, that is by the {@ph|pH}, and the pH is the result of the charge balance of every ionic species of the "
      + "liquid: the stripper's ammonium, bicarbonate, carbonate and bisulfide together.  The H2S record alone "
      + "therefore does not state which form predominates.  The case declares the sulfide equilibrium in "
      + "the formation direction, \\(\\mathrm{HS^-} + \\mathrm{H^+} \\rightleftharpoons \\mathrm{H_2S(aq)}\\), with "
      + "the logarithm of the constant at 25 degrees C and the enthalpy of reaction taken from the PHREEQC "
      + "database; the profile of the case carries \\(\\mathrm{H_2S(aq)}\\) and \\(\\mathrm{HS^-}\\) and no "
      + "\\(\\mathrm{S^{2-}}\\) column.  The constant at the stage temperature follows from the record by "
      + "{@vant-hoff-equation|van't Hoff}'s relation with a constant enthalpy of reaction (SpeciationSolver.cpp).  Every stream of "
      + "a package that declares {@speciation|speciation} carries both descriptions: the apparent components (state of the "
      + "flowsheet) and a speciation block, tied by the declared bridge of each component, the master-species "
      + "totals being \\(m = A\\,n\\).  The engine stops on a component without a declared bridge and names "
      + "it; it assigns no bridge by name.",
    formula: String.raw`K_1(T) = \frac{a_{\mathrm{H}}\,\gamma_{\mathrm{HS}}\,m_{\mathrm{HS}}}{\gamma_{\mathrm{H2S}}\,m_{\mathrm{H2S}}} \qquad \log_{10} K_{f}(T) = \log_{10} K_{f}(T_0) + \frac{\Delta H}{R\ln 10}\left(\frac{1}{T_0} - \frac{1}{T}\right)`,
    where: [
      { sym: "K_1", means: "dissociation constant of H2S(aq) into H+ and HS-, the reciprocal of the formation constant K_f of the record" },
      { sym: "a_{\\mathrm{H}}", means: "activity of the hydrogen ion, whose negative decimal logarithm is the pH" },
      { sym: "\\gamma_{\\mathrm{HS}}", means: "activity coefficient of the bisulfide ion" },
      { sym: "m_{\\mathrm{HS}}", means: "molality of the bisulfide ion", unit: "mol/kg" },
      { sym: "\\gamma_{\\mathrm{H2S}}", means: "activity coefficient of the molecule H2S(aq)" },
      { sym: "m_{\\mathrm{H2S}}", means: "molality of the molecule H2S(aq)", unit: "mol/kg" },
      { sym: "K_{f}", means: "formation constant of H2S(aq) from HS- and H+ as the record states it" },
      { sym: "T_0", means: "reference temperature of the record, 298.15 K", unit: "K" },
      { sym: "T", means: "temperature of the stage", unit: "K" },
      { sym: "\\Delta H", means: "enthalpy of the formation reaction, constant in T, from the record", unit: "J/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
    ],
    note: "The {@molality|molality} ratio of the printed profile and the constant of the record differ by the ratio of "
      + "activity coefficients, which the engine evaluates with the Davies model for the {@ionic-strength|ionic strength} of the stage "
      + "(constant/thermoPhysPropDict of the case).",
  },
  {
    n: 2,
    title: "Speciation equations and electroneutrality",
    body: "At every point where the engine needs a liquid composition (a flash, a stage, a report) the "
      + "speciation is the solution of a small nonlinear system: one mass-action law per curated reaction, one "
      + "mole balance per master species, and, where the pH is solved and not given, the {@electroneutrality|electroneutrality} "
      + "condition as one more equation.  The engine (SpeciationSolver.cpp) solves the system by {@newton-method|Newton's method}.  "
      + "The {@equilibrium-constant|equilibrium constants} are evaluated at the temperature of the point, by van't Hoff's relation on "
      + "the enthalpy of reaction of each record, or by the analytic form of the PHREEQC database where a "
      + "record carries one, and the run announces which.  The activity coefficients are those of the "
      + "model declared by the case, Davies in this case.  A reaction whose master species are absent from the "
      + "feed is reported as not activated together with the absent master species.  The profile "
      + "published by the column lists the molality of every species of every stage; at convergence the charge "
      + "of the cations equals the charge of the anions within the printed digits.",
    formula: String.raw`\gamma_i\,m_i = K(T)\prod_j \left(\gamma_j\,m_j\right)^{\nu_{ji}} \qquad \sum_i \nu_{ji}\,m_i = n_j \qquad \sum_i z_i\,m_i = 0`,
    where: [
      { sym: "\\gamma_i", means: "activity coefficient of the species formed in one reaction" },
      { sym: "m_i", means: "molality of species i", unit: "mol/kg" },
      { sym: "K(T)", means: "equilibrium constant of that reaction at the temperature of the point" },
      { sym: "\\gamma_j", means: "activity coefficient of master species j" },
      { sym: "m_j", means: "molality of master species j", unit: "mol/kg" },
      { sym: "\\nu_{ji}", means: "{@stoichiometric-coefficient|stoichiometric coefficient} of master species j in species i" },
      { sym: "n_j", means: "total of master species j supplied by the apparent components, per kilogram of water", unit: "mol/kg" },
      { sym: "z_i", means: "charge number of species i" },
    ],
  },
  {
    n: 3,
    title: "K-values of a reactive stage",
    body: "The MESH equations of a column need one thermodynamic quantity per stage and component, the {@k-value|K-value}, "
      + "and the engine obtains it through a single entry point (ThermoPackage.cpp, stageK).  For a molecular "
      + "package the call returns the ordinary K.  For a package with reactive equilibrium it solves the "
      + "equilibrium of the stage at its own temperature, pressure and overall composition, and returns an "
      + "effective K of every apparent component: the ratio of apparent vapour to apparent liquid mole fraction "
      + "where the trial state is two-phase, and the equilibrium {@partial-pressure|partial pressure} over the speciated liquid "
      + "divided by the pressure and by the liquid mole fraction where the trial liquid is below its {@bubble-point|bubble "
      + "point}.  The two expressions agree at a state on the bubble line.  The ions remain internal to each "
      + "stage, the unknowns of the column are the apparent components alone, and the dimension of the {@jacobian|Jacobian} "
      + "does not depend on the chemistry declared; the cost is one reactive flash per stage per {@residual|residual} "
      + "evaluation, for which the case selects the simultaneous model (the legacy Newton, declared in the case "
      + "dictionary).  The vapour of the case is an ideal gas and its volatile components are the list "
      + "NH3, CO2 and water; H2S is listed as a component and not as a volatile, and its vapour mole fraction is zero on "
      + "every stage of the recorded run, so the sulfur leaves with the bottoms.",
    formula: String.raw`K_i = \frac{y_i}{x_i} \qquad\text{or}\qquad K_i = \frac{p_i^{\mathrm{eq}}}{P\,x_i}`,
    where: [
      { sym: "K_i", means: "effective distribution ratio of apparent component i on the stage" },
      { sym: "y_i", means: "apparent vapour mole fraction of component i on the stage", unit: "mol/mol" },
      { sym: "x_i", means: "apparent liquid mole fraction of component i on the stage", unit: "mol/mol" },
      { sym: "p_i^{\\mathrm{eq}}", means: "equilibrium partial pressure of component i over the speciated liquid", unit: "Pa" },
      { sym: "P", means: "pressure of the stage", unit: "Pa" },
    ],
    note: "A trial composition with a negative entry, proposed by the Newton iteration of the column, is projected "
      + "onto the simplex and the engine announces the projection once.  The converged stages are unaffected.",
  },
  {
    n: 4,
    title: "pH profile of a three-family stripper",
    body: "The pH of a stage is the negative decimal logarithm of the hydrogen-ion activity of the speciated "
      + "liquid; the molality printed beside it is that activity divided by the activity coefficient.  Down the "
      + "recorded column the pH falls between the top stage and the reboiler, with a small rise just below the feed, although carbon dioxide, the more "
      + "volatile acid gas, leaves the liquid first and removal of an acid raises the pH when it is the only "
      + "change.  Two further changes accompany it: ammonia, the base, also leaves the liquid, and the "
      + "sulfide stays, because the case lists H2S as a component and not as a volatile (K-values of a reactive stage), so the "
      + "bisulfide molality stays nearly level from the feed stage to the reboiler while the bicarbonate molality falls by several {@order-of-magnitude|orders of "
      + "magnitude}.  The departing ammonia and the bisulfide that stays acidify the liquid faster than the "
      + "departing carbonate alkalinises it.  The direction is a property of this feed and of the declared "
      + "volatile list, and a column of the same machinery fed without sulfide (stripper01_sour_water) rises "
      + "in pH from the second stage down.  The top stage is excluded from comparisons of pH across stages: it "
      + "is colder than the second stage by several kelvin, and the dissociation of water, and with it the "
      + "pH of neutrality, is a function of temperature.",
    formula: String.raw`\mathrm{pH} = -\log_{10} a_{\mathrm{H}} = -\log_{10}\left(\gamma_{\mathrm{H}}\,m_{\mathrm{H}}\right)`,
    where: [
      { sym: "\\mathrm{pH}", means: "negative decimal logarithm of the hydrogen-ion activity, solved by the engine and not declared" },
      { sym: "a_{\\mathrm{H}}", means: "activity of the hydrogen ion" },
      { sym: "\\gamma_{\\mathrm{H}}", means: "activity coefficient of the hydrogen ion" },
      { sym: "m_{\\mathrm{H}}", means: "molality of the hydrogen ion", unit: "mol/kg" },
    ],
    note: "Three networks are active at once, ammonia, carbonate and sulfide, each from its own curated record; the "
      + "answer changes when any one of the three is removed from the case.",
  },
  {
    n: 5,
    title: "Anchors and status of the numbers",
    body: "The chemistry under the column is held by two property cases that reproduce Edwards, Maurer, Newman "
      + "and Prausnitz, AIChE Journal 24(6):966-976 (1978), Table 7 for the system NH3-CO2-water and Table 8 "
      + "for NH3-H2S-water (tutorials/props/electrolyte/edwards02_table7_vle and edwards03_table8_vle), with the "
      + "paper's truncated {@pitzer-equations|Pitzer} expansion and its own parameters, compared with the values the paper's model "
      + "predicts; the measurements of the paper are quoted there as context.  The bands are sized to the "
      + "residual measured between the two and not chosen to pass.  That is a verification of a transcription "
      + "of a published model against that model's own predictions, and not a validation against measured "
      + "data.  The column is a teaching configuration, with stage count, feed stage and reflux chosen by the "
      + "case, and its recorded result shows that the answer has not moved and not that it is correct.  "
      + "An anchored property model under a column without an anchor leaves the column without one.",
  },
];

export const SOURWATER_QUIZ: readonly QuizQuestion[] = [
  {
    id: "which-species", steps: [1],
    q: "Hydrogen sulfide is dissolved in water.  What decides whether it is mostly H2S(aq) or HS-?",
    options: [
      "The H2S record alone, which fixes one split for every water",
      "The temperature alone, through a single dissociation constant",
      "The pH, which is itself set by everything else dissolved in the water",
      "The reflux ratio of the column",
    ],
    correct: 2,
    feedback: "The split is fixed by the hydrogen-ion activity, and the pH results from the charge balance of every "
      + "ionic species present (Weak-electrolyte equilibria of dissolved gases).",
  },
  {
    id: "ions-in-jacobian", steps: [2, 3],
    q: "In the reactive MESH column, how do the ions enter the Jacobian?",
    options: [
      "Every ion is an extra column state, so the dimension grows with the chemistry",
      "They do not enter: each stage solves its own equilibrium and returns an effective K for the apparent components",
      "Each ion is given a fixed K of 1 so that it stays in the liquid",
      "Ions are removed before the column and added to the bottoms",
    ],
    correct: 1,
    feedback: "The equilibrium Newton is inside each stage and hands the column one effective K per apparent "
      + "component; the price is one reactive flash per stage per residual evaluation (K-values of a reactive stage).",
  },
  {
    id: "ph-trend", steps: [4],
    q: "Carbon dioxide leaves the stripper first.  What does the recorded run show for the pH between the top stage and the reboiler?",
    options: [
      "It rises, because an acid is being removed",
      "It stays constant, because the feed alkalinity is fixed",
      "It rises to the top and falls at the reboiler",
      "It falls, because ammonia also leaves and the sulfide stays in the liquid",
    ],
    correct: 3,
    feedback: "The ammonia is a base and leaves, and the bisulfide accumulates, so the pH falls toward the "
      + "reboiler (pH profile of a three-family stripper).",
  },
  {
    id: "what-anchored", steps: [5],
    q: "The chemistry under this column reproduces published predictions.  What does that establish about the column result?",
    options: [
      "That the column's duties and purities are validated against measurements",
      "That the chemistry is the paper's, and nothing about the column, whose stage count and reflux are a teaching configuration",
      "That the model has been validated against measured data for this feed",
      "That the stripper converges for any feed",
    ],
    correct: 1,
    feedback: "The property cases verify a transcription of a published model against its own predictions; the "
      + "column carries no anchor of its own (Anchors and status of the numbers).",
  },
];

export const SOURWATER_LIMITS: readonly LessonLimit[] = [
  {
    id: "equilibrium-stages",
    title: "Stages assumed at equilibrium",
    body: "Every stage is an {@equilibrium-stage|equilibrium stage} and no tray efficiency is applied.  The case stripper02_sour_water_h2s "
      + "declares eight stages, a feed on the second, a reflux ratio of 0.5 and a distillate of 5 kmol/h of a feed of "
      + "100 kmol/h; these are a teaching configuration.",
  },
  {
    id: "volatile-list",
    title: "Declared volatile list",
    body: "The case lists NH3, CO2 and water as volatile and H2S as a component with a speciation record and no "
      + "gas-liquid record (constant/chemistry holds CO2-dissolution and NH3-dissolution).  The vapour mole fraction of H2S is "
      + "zero on every stage of the recorded run, the distillate carries no H2S, and the selectivity between carbon dioxide and hydrogen "
      + "sulfide of the recorded run follows from this declaration.  A case that declares a gas-liquid record for H2S "
      + "would price its volatility.",
  },
  {
    id: "feed-state",
    title: "Declared feed state",
    body: "The feed stream declares a {@saturation|saturated liquid} at 360 K and 1 atm.  The equilibrium of that composition at "
      + "those conditions is two-phase, as the case README records, so the declared state is the author's charge and "
      + "not the flash of the feed.  Deleting the declaration lets the engine resolve the feed and moves the answer.",
  },
  {
    id: "reflux-range",
    title: "Range of the reflux ratio",
    body: "The controls of the chapter span reflux ratios from 0.3 to 1.0, which converge with the legacy Newton "
      + "declared by the case.  A reflux ratio of 2.0 was run natively once and the engine stopped with the report "
      + "that the unit failed to converge; the chapter does not extend the range beyond the runs that converged.",
  },
  {
    id: "activity-model",
    title: "Davies activity coefficients",
    body: "The case uses the Davies model for the aqueous activity coefficients at an ionic strength of the order of "
      + "0.3 to 0.5 mol/kg, and an ideal gas for the vapour.  The apparent dissociation exponent of Example 1 differs "
      + "from the exponent of the record by the activity-coefficient ratio, which the chapter does not evaluate "
      + "separately.",
  },
  {
    id: "claus-feed",
    title: "Relation to sulfur recovery",
    body: "The same element appears in the Claus thermal stage, where it is an uncharged Gibbs minimisation near "
      + "1500 K.  The overhead of this stripper is a wet vapour carrying ammonia and is not the acid gas fed to a "
      + "Claus furnace; the two cases are configured independently and neither stream feeds the other.",
  },
];
