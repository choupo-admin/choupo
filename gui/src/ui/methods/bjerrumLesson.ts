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
  The text of the chapter "Carbonate speciation against pH: the Bjerrum
  diagram" (tool bjerrum; C535, docs/design/c535-handbook-chapter.md): the
  opening paragraph, one section per quantity, the problems and the limits.

  Each relation is written as the engine evaluates it, read in
  src/propertyOps/Speciate.cpp (the `speciate` operation: totals, pH given or
  solved, diagnostics) and src/thermo/electrolyte/SpeciationSolver.cpp (mass
  action in activities, K(T), Davies).  The case is
  the bundled witness of the tool (props/electrolyte, carbonate pH).  The figure and the
  worked examples are in BjerrumTool.tsx; their arithmetic is in
  bjerrumBench.ts.

  Quoted numbers (recomputed from the case's golden by
  bin/curate/check_bjerrum_prose.py): the two crossings 6.341 and 10.262,
  the activity coefficient of carbonate there, 0.90 and 0.81, and the depth of
  the sum-to-one shortfall, 0.9997.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, LessonLimit };

/** The opening paragraph: the chapter's summary. */
export const BJERRUM_OPENING = "Dissolved carbon dioxide in water is a family of three forms, the molecule CO2(aq), the "
  + "bicarbonate ion HCO3- and the carbonate ion CO3--, which differ by one proton each.  The total carbon of a "
  + "solution is fixed by what was dissolved; the pH decides which form carries it.  A distribution (Bjerrum) "
  + "diagram plots the fraction of each form against pH.  In this chapter the diagram is built from 44 separate "
  + "equilibrium calculations of the engine, each a solution of the same total carbonate with a different amount "
  + "of strong acid or strong base, and the pH of each is a result of its own charge balance, not a value "
  + "set.  The two crossings of the curves fall near the two dissociation exponents of the record, and the "
  + "distance between each crossing and its exponent is fixed by the activity coefficients of the ions.  The "
  + "figure is the diagram of the engine's run at the temperature and total carbonate set.";

/** The numbers of the stored result of the witness at its own controls (298.15 K,
 *  1 mmol/kg), quoted by the text and by the recorded paragraph of Example 4:
 *  one home, recomputed from the golden by bin/curate/check_bjerrum_prose.py. */
export const BJERRUM_RECORDED = { crossing1: "6.341", crossing2: "10.262", gamma1: "0.90", gamma2: "0.81" } as const;

export const BJERRUM_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Dissociation equilibria of dissolved carbon dioxide",
    body: "Each form of the family differs from the next by one proton.  The two steps are written on dissolved CO2, "
      + "first loss of a proton to bicarbonate and second loss to carbonate, and each is governed by a mass-action "
      + "law in activities.  In the convention of the PHREEQC database from which the records are curated, CO2(aq) "
      + "stands for all dissolved CO2, the small amount of true carbonic acid H2CO3 included; the constant of the "
      + "H2CO3 molecule alone is a different, much larger number.  The records are written in the formation "
      + "direction (CO2aq-formation, logK25 = 6.352; CO3-formation, logK25 = -10.329, in data/standards/chemistry), "
      + "so the exponents of the dissociation are pK_1 = 6.352 and pK_2 = 10.329 at 298.15 K, one sign convention "
      + "apart from the files.  The entry of CO2(aq) also declares one water molecule (nuWater), so the engine's law "
      + "carries a factor of the activity of water, a_w, which stays above 0.9997 in every solution of the "
      + "witness at its default controls; the exponents of this chapter leave that factor out and the worked "
      + "example reports its size.  The activity of a species is the product of its activity coefficient and its "
      + "{@molality|molality} (molality basis, Davies model of the case's thermoPhysPropDict); CO2(aq) is neutral and has an "
      + "activity coefficient of 1.",
    formula: String.raw`\begin{aligned}
K_1 &= \frac{a_{\mathrm{H}}\,a_{\mathrm{HCO_3}}}{a_{\mathrm{CO_2}}} & K_2 &= \frac{a_{\mathrm{H}}\,a_{\mathrm{CO_3}}}{a_{\mathrm{HCO_3}}}\\
a_i &= \gamma_i\,m_i & \mathrm{p}K &= -\log_{10} K
\end{aligned}`,
    where: [
      { sym: "K_1", means: "first dissociation constant, CO2(aq) + H2O to HCO3- + H+ (the water-activity factor is left out here)", unit: "dimensionless" },
      { sym: "K_2", means: "second dissociation constant, HCO3- to CO3-- + H+", unit: "dimensionless" },
      { sym: "a_{\\mathrm{H}}", means: "activity of the hydrogen ion, whose negative decimal logarithm is the pH of the engine" },
      { sym: "a_{\\mathrm{HCO_3}}", means: "activity of the bicarbonate ion" },
      { sym: "a_{\\mathrm{CO_2}}", means: "activity of the dissolved molecule CO2(aq)" },
      { sym: "a_{\\mathrm{CO_3}}", means: "activity of the carbonate ion" },
      { sym: "a_i", means: "activity of species i on the molality basis" },
      { sym: "\\gamma_i", means: "activity coefficient of species i, from the Davies model of the case" },
      { sym: "m_i", means: "molality of species i", unit: "mol/kg" },
      { sym: "\\mathrm{p}K", means: "negative decimal logarithm of a dissociation constant", unit: "dimensionless" },
    ],
    note: "The {@ph|pH} of the engine is -log10 of the activity of the free hydrogen ion, on the Davies convention: it is "
      + "neither the total proton concentration nor the operational scale of a meter calibrated with buffers.",
  },
  {
    n: 2,
    title: "Electroneutrality and the pH",
    body: "A {@speciation|speciation} operation takes the totals of the master species and either a given pH or the request to "
      + "solve it (Speciate.cpp: \"pH 7.8;\" or \"pH solve;\").  With a given pH the activity of the hydrogen ion is "
      + "fixed and its mole balance is dropped, so the solution is neutral only through a strong acid or base that "
      + "no total declares, and the run reports the net charge the composition carries instead of forcing it to zero "
      + "(diagnostics chargeResidual, with chargeImposed = 0).  An imposed-pH diagram is a valid specification; it "
      + "describes a real solution once the amount of acid or base that holds the pH is named.  The witness of this "
      + "chapter declares \"pH solve;\" on every operation: the hydrogen-ion molality joins the unknowns of the {@newton-method|Newton "
      + "iteration} and the {@electroneutrality|electroneutrality} condition closes the system.  The totals are then those of a real "
      + "solution, the pH is the result, and the reported {@residual|residual} is the convergence residual of the charge balance "
      + "(chargeImposed = 1: the electroneutrality condition is imposed).",
    formula: String.raw`\sum_i z_i\,m_i = 0 \quad\longrightarrow\quad a_{\mathrm{H}} = 10^{-\mathrm{pH}}`,
    where: [
      { sym: "z_i", means: "signed charge number of species i: +1 for Na+, -2 for CO3--, 0 for CO2(aq)", unit: "dimensionless" },
      { sym: "m_i", means: "molality of species i; the sum runs over every aqueous species of the converged table, H+, OH- and every complex included", unit: "mol/kg" },
      { sym: "a_{\\mathrm{H}}", means: "activity of the hydrogen ion that results from the solved molality" },
      { sym: "\\mathrm{pH}", means: "negative decimal logarithm of the hydrogen-ion activity", unit: "dimensionless" },
    ],
    note: "The case declares \"totalsBasis stoichiometric;\" on every operation.  The default basis reads the totals as "
      + "a laboratory analysis, in which a charge imbalance is a measurement error and the run warns that the solved "
      + "pH absorbs it; here the imbalance is the titrant.  The declaration changes no number, only what the engine "
      + "says about it.",
  },
  {
    n: 3,
    title: "Titration coordinate and the composition of each solution",
    body: "The 44 operations share one total carbonate C_T (one case variable, read by every operation) and differ "
      + "in the amount of strong base (sodium, as NaOH) or strong acid (chloride, as HCl) added to it.  Each is a "
      + "neutral mixture that could be weighed out.  The ratio of added sodium to total carbonate is the titration "
      + "coordinate: 0 is dissolved CO2, 1 is sodium bicarbonate, 2 is sodium carbonate, and above 2 the excess is "
      + "caustic soda; the acid side is dissolved CO2 with hydrochloric acid.  The titrant amounts of the case are "
      + "fixed in mol/kg, so a change of C_T moves every solution along the coordinate.  The product of the two constants "
      + "gives an exact identity of the mass-action laws: the pH of any solution equals the mean of the two "
      + "exponents plus half the logarithm of the ratio of the activities of carbonate and dissolved CO2.  For "
      + "the solution of sodium bicarbonate the textbook estimate is the mean alone.",
    formula: String.raw`\mathrm{pH} = \tfrac{1}{2}\left(\mathrm{p}K_1 + \mathrm{p}K_2\right) + \tfrac{1}{2}\log_{10}\frac{a_{\mathrm{CO_3}}}{a_{\mathrm{CO_2}}}`,
    where: [
      { sym: "\\mathrm{pH}", means: "negative decimal logarithm of the hydrogen-ion activity of the solution", unit: "dimensionless" },
      { sym: "\\mathrm{p}K_1", means: "apparent first dissociation exponent, pH - log10(a_HCO3/a_CO2)", unit: "dimensionless" },
      { sym: "\\mathrm{p}K_2", means: "apparent second dissociation exponent, pH - log10(a_CO3/a_HCO3)", unit: "dimensionless" },
      { sym: "a_{\\mathrm{CO_3}}", means: "activity of the carbonate ion" },
      { sym: "a_{\\mathrm{CO_2}}", means: "activity of the dissolved molecule CO2(aq)" },
    ],
    note: "The textbook mean 1/2 (pK_1 + pK_2) is the pH of sodium bicarbonate when the carbonate and the dissolved "
      + "CO2 are present in equal activity, which the proton balance of the pure salt approaches but does not reach.",
  },
  {
    n: 4,
    title: "Distribution fractions and the crossings",
    body: "The fraction of a form is its molality over the molality of the three drawn forms.  Two forms are present "
      + "in equal amounts where their curves cross.  With every activity coefficient equal to 1 that happens at the "
      + "pH equal to the exponent of the step that separates them; in activities the first crossing satisfies "
      + "pH = pK_1 + log10(gamma_HCO3 / gamma_CO2), and the second pH = pK_2 + log10(gamma_CO3 / gamma_HCO3).  The "
      + "exponents are inputs, the records of step 1; no crossing is.  At 298.15 K and 1 mmol/kg of total carbonate "
      + "the crossings of the engine's run lie at pH 6.341 and 10.262, below the exponents 6.352 and 10.329 of the "
      + "records.  The first shift is the activity coefficient of bicarbonate alone (CO2(aq) being neutral); the "
      + "carbonate, with an activity coefficient of 0.90 at that pH, is a trace there and moves nothing.  The second "
      + "is the ratio of the carbonate coefficient, 0.81 at that crossing, to the bicarbonate coefficient.  The "
      + "crossings are interpolated between the two solutions that bracket them: the axis holds 44 sampled points "
      + "and none falls exactly on a crossing.",
    formula: String.raw`f_j = \frac{m_j}{m_{\mathrm{CO_2}} + m_{\mathrm{HCO_3}} + m_{\mathrm{CO_3}}} \qquad \mathrm{pH}_{\times,1} = \mathrm{p}K_1 + \log_{10}\frac{\gamma_{\mathrm{HCO_3}}}{\gamma_{\mathrm{CO_2}}}\qquad \mathrm{pH}_{\times,2} = \mathrm{p}K_2 + \log_{10}\frac{\gamma_{\mathrm{CO_3}}}{\gamma_{\mathrm{HCO_3}}}`,
    where: [
      { sym: "f_j", means: "fraction of form j among the three drawn forms", unit: "dimensionless" },
      { sym: "m_j", means: "molality of form j", unit: "mol/kg" },
      { sym: "m_{\\mathrm{CO_2}}", means: "molality of CO2(aq)", unit: "mol/kg" },
      { sym: "m_{\\mathrm{HCO_3}}", means: "molality of the bicarbonate ion", unit: "mol/kg" },
      { sym: "m_{\\mathrm{CO_3}}", means: "molality of the carbonate ion", unit: "mol/kg" },
      { sym: "\\mathrm{pH}_{\\times,1}", means: "pH at which the fractions of CO2(aq) and bicarbonate are equal", unit: "dimensionless" },
      { sym: "\\mathrm{pH}_{\\times,2}", means: "pH at which the fractions of bicarbonate and carbonate are equal", unit: "dimensionless" },
      { sym: "\\mathrm{p}K_1", means: "first dissociation exponent", unit: "dimensionless" },
      { sym: "\\mathrm{p}K_2", means: "second dissociation exponent", unit: "dimensionless" },
      { sym: "\\gamma_{\\mathrm{HCO_3}}", means: "activity coefficient of the bicarbonate ion at the crossing" },
      { sym: "\\gamma_{\\mathrm{CO_2}}", means: "activity coefficient of CO2(aq), equal to 1" },
      { sym: "\\gamma_{\\mathrm{CO_3}}", means: "activity coefficient of the carbonate ion at the crossing" },
    ],
    note: "A textbook diagram works in concentrations and takes every activity coefficient as 1; the engine works in "
      + "activities, so its crossings sit below the exponents by the logarithms above.",
  },
  {
    n: 5,
    title: "Ion pairing and the closure of the three forms",
    body: "The three drawn forms do not account for all the carbon of a sodium-bearing solution.  The curated chemistry "
      + "carries the ion pair NaHCO3(aq), so the sodium added as titrant associates weakly with bicarbonate and "
      + "removes a little carbon from the three-form drawing: through the middle of the range the three molalities "
      + "sum to 0.9997 of the total carbon, not 1.  The shortfall is the pair and not round-off.  The curves of the "
      + "figure are renormalised onto the three drawn forms, so they sum to exactly 1; the shortfall is reported "
      + "separately.  The pair is reported only where the species exists in the engine's table: in the solutions "
      + "that contain no sodium (the acid side and the first base solution) the diagnostic is absent, which differs "
      + "from a reported zero.",
    formula: String.raw`\varphi = \frac{m_{\mathrm{CO_2}} + m_{\mathrm{HCO_3}} + m_{\mathrm{CO_3}}}{m_{\mathrm{CO_2}} + m_{\mathrm{HCO_3}} + m_{\mathrm{CO_3}} + m_{\mathrm{NaHCO_3}}}`,
    where: [
      { sym: "\\varphi", means: "closure of the three drawn forms: the fraction of the carbon of the three forms and the pair that the three forms hold", unit: "dimensionless" },
      { sym: "m_{\\mathrm{CO_2}}", means: "molality of CO2(aq)", unit: "mol/kg" },
      { sym: "m_{\\mathrm{HCO_3}}", means: "molality of the bicarbonate ion", unit: "mol/kg" },
      { sym: "m_{\\mathrm{CO_3}}", means: "molality of the carbonate ion", unit: "mol/kg" },
      { sym: "m_{\\mathrm{NaHCO_3}}", means: "molality of the ion pair NaHCO3(aq); taken as zero in the quotient where the engine reports none", unit: "mol/kg" },
    ],
    note: "A background electrolyte is rarely inert in this respect: the case's variables block records that 0.5 mol/kg "
      + "of potassium nitrate puts 5.4 % of all the carbon into KHCO3(aq).",
  },
  {
    n: 6,
    title: "Temperature and ionic strength",
    body: "The diagram moves in two ways of different origin.  A change of temperature moves the constants: the records "
      + "of both steps carry the PHREEQC analytic expression, and the engine takes log K(T) as the value at 298.15 K "
      + "plus the change of that expression between 298.15 K and T, with the constant-enthalpy {@vant-hoff-equation|van't Hoff} relation as "
      + "the fallback for a record without an analytic form (SpeciationSolver.cpp, K(T) priority).  The textbook "
      + "relation with a constant enthalpy is therefore not the one evaluated for these two records, and the two "
      + "crossings move by different amounts.  A change of {@ionic-strength|ionic strength} leaves the constants unchanged and lowers "
      + "the activity coefficients, most for the divalent carbonate (Davies), which moves the crossings by the "
      + "logarithms of step 4.  Davies' relation, with A = 0.51 at 298.15 K and scaled in T by the solvent "
      + "factor of the engine, is the model of the case; it is quoted in the literature as useful to about "
      + "0.5 mol/kg of ionic strength.",
    formula: String.raw`\log_{10}\gamma_z = -A\,z^{2}\left(\frac{\sqrt{I}}{1+\sqrt{I}} - 0.3\,I\right)`,
    where: [
      { sym: "\\gamma_z", means: "activity coefficient of an ion of charge number z" },
      { sym: "A", means: "Debye-Hückel slope of the Davies model; 0.51 at 298.15 K", unit: "dimensionless" },
      { sym: "z", means: "charge number of the ion", unit: "dimensionless" },
      { sym: "I", means: "ionic strength on the molality basis", unit: "mol/kg" },
    ],
    note: "The case holds no background-electrolyte control: a second control for the ionic strength at fixed "
      + "exponents would separate the two mechanisms, and the curated chemistry has no ion-pair record for a "
      + "background cation that would leave the three-form closure unchanged.  The background-electrolyte knob is "
      + "not built; the ionic-strength effect is evaluated from Davies' relation in Example 7.",
  },
];

export const BJERRUM_LIMITS: readonly LessonLimit[] = [
  {
    id: "not-validated",
    title: "Structural witness",
    body: "No titration measurement is compared against anywhere in this case.  The crossings landing near the two "
      + "exponents is an internal consistency check that the network, the activity model and the charge balance "
      + "compose into the diagram the chemistry predicts, and not agreement with an experiment.",
  },
  {
    id: "davies-band",
    title: "Davies activity model",
    body: "Davies is a charge-only extension of Debye-Hückel: it returns the same coefficient for every ion of one "
      + "charge and exactly 1 for every neutral species, and it is quoted as useful to roughly 0.5 mol/kg of ionic "
      + "strength.  The ionic strength of the witness at its default settings stays below 0.01 mol/kg; the run "
      + "announces the band when a point leaves it.",
  },
  {
    id: "complete-only-to-the-reaction-list",
    title: "Reaction list",
    body: "NaHCO3(aq) appears because a record for it exists.  Lithium forms no carbonate pair in this list, a "
      + "statement about the list and not about nature: LiHCO3(aq) exists and is weak.  A species without a record "
      + "is invisible, and invisible is not the same as absent.",
  },
  {
    id: "no-gas-phase",
    title: "Closed solution",
    body: "The total carbonate is held fixed at every point.  A solution open to the air loses CO2 as it is "
      + "acidified and gains it as it is made alkaline, which changes the total and bends the whole diagram.  The "
      + "engine can pin a gas phase (\"atmosphere { pCO2 ...; }\", as pb82_calcite_open_co2 does); this case "
      + "declares none, the closed system being the one the textbook diagram assumes.",
  },
  {
    id: "no-precipitation",
    title: "Precipitation",
    body: "Every sodium-bearing point reports saturation indices for nahcolite, natron and trona; the acid side holds "
      + "no sodium and reports none.  At 1 mmol/kg they stay far below zero, so the diagram remains an acid-base "
      + "diagram.  A total carbonate a hundred times larger adds a ceiling that the drawing cannot show.",
  },
  {
    id: "one-family",
    title: "One acid-base family",
    body: "Carbonate is two steps and three forms, the smallest system with two crossings and a middle species that "
      + "rises and falls between them.  Boric acid, one step with pK 9.24, is carried by the catalogue "
      + "(tutorials/props/electrolyte/borate01_felmyWeare speciates it); the witness and the controls of this "
      + "chapter are the carbonate case.",
  },
  {
    id: "background-electrolyte",
    title: "Background electrolyte",
    body: "The ionic-strength control is outside the chapter's controls (the knob is not built).  A measured run "
      + "recorded in the case's variables block, 0.5 mol/kg of potassium nitrate, moved the first crossing from "
      + "pH 6.341 to 6.177 with the KHCO3(aq) pair in the chemistry; the chapter reports the effect of Davies' "
      + "relation alone in Example 7.",
  },
];

/** The problems at the foot of the chapter (optional; ids kept). */
export const BJERRUM_QUIZ: readonly QuizQuestion[] = [
  {
    id: "which-form", steps: [1],
    q: "Along the carbonate family from CO2(aq) to HCO3- to CO3--, what does a speciation diagram show?",
    options: [
      "How much carbon there is in the solution",
      "Which form the fixed total carbon is in",
      "How much carbon dioxide is created at each pH",
      "How much strong acid has been consumed",
    ],
    correct: 1,
    feedback: "Nothing is created or destroyed between the forms; the total carbon is fixed, so the diagram gives the "
      + "form that carries it, not the amount (Dissociation equilibria of dissolved carbon dioxide).",
  },
  {
    id: "ph-not-a-knob", steps: [2, 3],
    q: "Why does the witness solve the pH of each solution instead of setting it and computing the fractions?",
    options: [
      "Fixing [H+] removes the electroneutrality equation, so the curve describes a solution only if something unwritten carries the missing charge",
      "The engine cannot accept a pH declaration",
      "The pH is a measured quantity that cannot be varied",
      "Mass action does not apply at fixed pH",
    ],
    correct: 0,
    feedback: "Declaring the pH is legal but drops the charge balance.  Here every point is a neutral mixture of "
      + "carbonate with strong acid or base, and its pH results from its own equilibrium (Electroneutrality and the "
      + "pH; Titration coordinate and the composition of each solution).",
  },
  {
    id: "crossovers", steps: [4],
    q: "The crossings of the curves lie close to the pK values, though no crossing was entered.  What does the agreement show?",
    options: [
      "The crossings are drawn by hand",
      "Two forms are present in equal amounts at the pK of the step separating them, shifted slightly by activity coefficients",
      "The activity coefficients are always exactly one",
      "The pK values depend on the total carbonate",
    ],
    correct: 1,
    feedback: "Equal amounts of two forms mean pH = pK when every coefficient is 1; the engine works in activities, so "
      + "the crossings sit slightly below the thermodynamic pK (Distribution fractions and the crossings).",
  },
  {
    id: "temperature-vs-ionic", steps: [6],
    q: "A rise of the ionic strength moves the crossings although the pK values do not change.  Why?",
    options: [
      "The temperature rises with ionic strength",
      "The activity coefficients fall, most for the divalent carbonate ion",
      "The total carbonate changes",
      "The pK values change but are not shown",
    ],
    correct: 1,
    feedback: "Temperature moves the constants, each by its own temperature function; the ionic strength leaves the "
      + "constants alone but lowers the activity coefficients, so the crossings move anyway (Temperature and ionic "
      + "strength).",
  },
];
