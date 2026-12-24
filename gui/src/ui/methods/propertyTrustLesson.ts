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
  The text of the chapter "Consistency of property data" (tool property-trust;
  C535, docs/design/c535-handbook-chapter.md): the opening paragraph, one step
  per quantity or method, the problems and the limits.

  Each relation is written as the engine evaluates it, read in
  src/propertyOps/VleConsistency.cpp (the activity coefficients, the
  Gibbs-Duhem residual, the Herington statistic), src/propertyOps/PropertyPoint.cpp
  (the vapour pressure at a declared temperature) and
  src/thermo/vaporPressure/AmbroseWalton.H.  Where the textbook form differs
  the step gives both and names them.  The figures and the worked examples are
  in PropertyTrustTool.tsx; their arithmetic in propertyTrustBench.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion, QuizStepRef } from "./lessonQuiz.js";

/** The opening paragraph: the chapter's summary. */
export const TRUST_OPENING = "A property record is internally consistent when the quantities it states separately "
  + "satisfy the thermodynamic relations that connect them, and a record can be tested for that without any "
  + "outside measurement.  Two tests are treated.  For a pure component whose record declares both a normal "
  + "boiling point \\(T_{\\mathrm{b}}\\) and a vapor-pressure correlation, the correlation evaluated at "
  + "\\(T_{\\mathrm{b}}\\) must return one standard atmosphere, \\(P_{\\mathrm{sat}}(T_{\\mathrm{b}}) = "
  + "101\\,325\\ \\mathrm{Pa}\\), because that is the definition of \\(T_{\\mathrm{b}}\\).  For a "
  + "binary set of measured vapor-liquid equilibrium data, the activity coefficients recovered from the "
  + "measurements must satisfy the Gibbs-Duhem equation, which the Herington area test summarizes in one "
  + "statistic.  A correlation also carries a declared validity window and an origin (fitted to measurements, or "
  + "predicted from critical constants), and a value taken outside the window or from a prediction is a "
  + "different kind of number from a fitted one.  The table is the engine's evaluation of the first test on "
  + "thirteen records, from hydrogen to glycerol.";

export const TRUST_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Normal boiling point and the vapor-pressure record",
    body: "The normal boiling point \\(T_{\\mathrm{b}}\\) of a pure liquid is the temperature at which its "
      + "{@vapour-pressure|vapor pressure} equals the standard atmosphere \\(P_{\\mathrm{atm}} = 101\\,325\\ \\mathrm{Pa}\\).  "
      + "A record that declares \\(T_{\\mathrm{b}}\\) and also a correlation \\(P_{\\mathrm{sat}}(T)\\) states "
      + "one fact twice, and the two statements agree when the {@residual|residual} \\(r\\) vanishes.  The identity is the "
      + "definition of \\(T_{\\mathrm{b}}\\), so no second database and no measurement enters; the record is "
      + "examined against itself.  A non-zero \\(r\\) shows that one of the two statements is wrong and does not "
      + "show which.  The table marks a row in bold when \\(|r|\\) exceeds 2 per cent, a convention of this "
      + "chapter: the uncertainty of a vapor-pressure correlation is a property of each record, and a residual "
      + "is to be judged against that uncertainty.",
    formula: String.raw`P_{\mathrm{sat}}(T_{\mathrm{b}}) = P_{\mathrm{atm}} \qquad r = \frac{P_{\mathrm{sat}}(T_{\mathrm{b}})}{P_{\mathrm{atm}}} - 1`,
    where: [
      { sym: "P_{\\mathrm{sat}}", means: "vapor pressure of the pure liquid, from the record's correlation", unit: "Pa" },
      { sym: "T_{\\mathrm{b}}", means: "normal boiling point declared by the record", unit: "K" },
      { sym: "P_{\\mathrm{atm}}", means: "standard atmosphere, 101 325 Pa by definition", unit: "Pa" },
      { sym: "r", means: "residual of the identity; zero for a record that closes", unit: "-" },
    ],
    note: "In the engine: each row is a propertyPoint operation at the record's T_b and 1 atm that asks for "
      + "Psat_<component>; the value comes from the vapor-pressure model the record names "
      + "(src/thermo/vaporPressure/VaporPressureModel.H).  The case is tutorials/props/thermo/temperature02_engineers_ladder.",
  },
  {
    n: 2,
    title: "Sensitivity of the vapor pressure to the boiling point",
    body: "A residual \\(r\\) corresponds to a temperature error, and the relation between them follows from the "
      + "{@clapeyron-equation|Clapeyron equation}.  For a vapor treated as an ideal gas and a liquid volume neglected beside the "
      + "vapor's, the slope of \\(\\ln P_{\\mathrm{sat}}\\) against \\(T\\) is \\(\\Delta H_{\\mathrm{vap}} / (R T^2)\\) "
      + "(Clapeyron 1834, in the form of Clausius 1850).  Near \\(T_{\\mathrm{b}}\\), a record whose declared "
      + "\\(T_{\\mathrm{b}}\\) differs by \\(\\delta T\\) from the temperature at which its own correlation gives one "
      + "atmosphere shows \\(r \\approx \\Delta H_{\\mathrm{vap}} \\delta T / (R T_{\\mathrm{b}}^2)\\).  For water the "
      + "factor is about 3.5 per cent per kelvin, so a vapor-pressure table that is exact to 0.1 per cent places "
      + "its boiling point to within 0.03 K, and a residual of 2.6 per cent is a boiling-point discrepancy of "
      + "0.7 K.",
    formula: String.raw`\frac{\mathrm{d}\ln P_{\mathrm{sat}}}{\mathrm{d}T} = \frac{\Delta H_{\mathrm{vap}}}{R\,T^{2}} \qquad r \approx \frac{\Delta H_{\mathrm{vap}}}{R\,T_{\mathrm{b}}^{2}}\,\delta T`,
    where: [
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "\\Delta H_{\\mathrm{vap}}", means: "molar {@latent-heat|enthalpy of vaporization}", unit: "J/mol" },
      { sym: "R", means: "gas constant, 8.314462618 in the engine", unit: "J/(mol K)" },
      { sym: "\\delta T", means: "declared T_b minus the temperature at which the correlation gives P_atm", unit: "K" },
      { sym: "\\Delta V", means: "molar volume of the {@saturation|saturated vapor} minus that of the saturated liquid", unit: "m3/mol" },
    ],
    derivation: [
      { step: "Clapeyron equation for the saturated pure liquid, with the molar volume change of vaporization",
        eq: String.raw`\frac{\mathrm{d}P_{\mathrm{sat}}}{\mathrm{d}T} = \frac{\Delta H_{\mathrm{vap}}}{T\,\Delta V}` },
      { step: "Ideal-gas vapor and negligible liquid volume: the change of volume is R T / P_sat",
        eq: String.raw`\Delta V \approx \frac{R\,T}{P_{\mathrm{sat}}}` },
      { step: "Substituting and dividing by P_sat gives the slope of ln P_sat",
        eq: String.raw`\frac{\mathrm{d}\ln P_{\mathrm{sat}}}{\mathrm{d}T} = \frac{\Delta H_{\mathrm{vap}}}{R\,T^{2}}` },
    ],
    note: "In the engine: the water record's HvapTb and Tb are read from data/standards/components/water.dat; "
      + "the engine does not evaluate this slope itself, and Example 2 sets the relation beside the engine's residual.",
  },
  {
    n: 3,
    title: "Declared validity and origin of a correlation",
    body: "A vapor-pressure record states the window of temperature in which its correlation was fitted and the "
      + "origin of its coefficients: literature, regression to measurements, or prediction.  A value taken "
      + "outside the window is returned and announced, because extrapolation is a legitimate engineering "
      + "choice; a value from a predictive origin carries its origin label.  The predictive law of the "
      + "engine is the Ambrose-Walton corresponding-states correlation, which needs only the critical "
      + "temperature \\(T_c\\), the critical pressure \\(P_c\\) and the acentric factor \\(\\omega\\).  Its "
      + "own documentation gives an accuracy of a few per cent for non-polar and slightly polar species, "
      + "degrading for strongly polar, hydrogen-bonding and associating compounds.  The engine's evaluation does "
      + "not read the record's \\(T_{\\mathrm{b}}\\): the record's declared boiling point and the correlation are "
      + "two independent statements, and the table is the test that compares them.",
    formula: String.raw`\ln\frac{P_{\mathrm{sat}}}{P_{c}} = \frac{f_0(\tau) + \omega\,f_1(\tau) + \omega^{2} f_2(\tau)}{T_{r}} \qquad T_{r} = \frac{T}{T_{c}} \qquad \tau = 1 - T_{r}`,
    where: [
      { sym: "P_{c}", means: "critical pressure", unit: "Pa" },
      { sym: "T_{c}", means: "critical temperature", unit: "K" },
      { sym: "\\omega", means: "acentric factor of the component", unit: "-" },
      { sym: "T_{r}", means: "reduced temperature", unit: "-" },
      { sym: "\\tau", means: "distance below the critical temperature, 1 - T_r", unit: "-" },
      { sym: "f_0", means: "polynomial in tau^(1/2) of the simple-fluid term, coefficients in AmbroseWalton.H" },
      { sym: "f_1", means: "polynomial in tau^(1/2) of the first acentric-factor term" },
      { sym: "f_2", means: "polynomial in tau^(1/2) of the second acentric-factor term" },
    ],
    note: "In the engine: src/thermo/vaporPressure/AmbroseWalton.H (Ambrose and Walton 1989; the file cites "
      + "Poling, Prausnitz and O'Connell, 5th ed., Eq. 7-2.7); the model announces itself once per run as an "
      + "estimate, and a record's field origin predictive is printed where the value is used.",
  },
  {
    n: 4,
    title: "Activity coefficients from measured equilibrium",
    defines: [
      { id: "activity-coefficient-from-data", name: "Activity coefficient from measured equilibrium", terms: ["activity coefficient from measured equilibrium", "activity coefficients from measured equilibrium"] },
    ],
    body: "For a binary at constant pressure \\(P\\), a measured set gives, at each point, the liquid mole fraction "
      + "\\(x_1\\), the vapor mole fraction \\(y_1\\) and the temperature \\(T\\).  With the vapor taken as an "
      + "ideal gas and the {@poynting-factor|Poynting factor} and the {@fugacity|fugacity} coefficients of the textbook equation of "
      + "equilibrium set to 1 (modified {@raoult-law|Raoult's law}), each {@activity-coefficient|activity coefficient} follows directly from the data "
      + "without a model of the liquid: an activity coefficient from measured equilibrium.  The textbook relation retains the fugacity coefficients of the "
      + "vapor and of the saturated liquid and a Poynting correction; the engine's leg omits them, and the "
      + "approximation is the better the lower the pressure.  The vapor pressure \\(P_i^{\\mathrm{sat}}(T)\\) is "
      + "the record's own correlation at the measured temperature of the point, so an error of the "
      + "vapor-pressure record enters every \\(\\gamma_i\\) of the set.  The pure ends \\(x_1 = 0\\) and "
      + "\\(x_1 = 1\\) give 0/0 and are left out.  The infinite-dilution values the engine reports are "
      + "the coefficients of the most dilute measured point, a proxy for the limit.",
    formula: String.raw`\gamma_i = \frac{y_i\,P}{x_i\,P_i^{\mathrm{sat}}(T)}`,
    where: [
      { sym: "\\gamma_i", means: "activity coefficient of component i in the liquid, pure-liquid standard state", unit: "-" },
      { sym: "y_i", means: "mole fraction of component i in the vapor", unit: "mol/mol" },
      { sym: "P", means: "total pressure of the isobaric set", unit: "Pa" },
      { sym: "x_i", means: "mole fraction of component i in the liquid", unit: "mol/mol" },
      { sym: "P_i^{\\mathrm{sat}}", means: "vapor pressure of pure i at the measured temperature of the point", unit: "Pa" },
    ],
    note: "In the engine: vleConsistency (src/propertyOps/VleConsistency.cpp) reads the self-describing dataset "
      + "with columns x[component], T and y[component] and evaluates thermo.Psat(i, T).  The case is "
      + "tutorials/props/compare/compare_vle_etoh_water; the data are Carey and Lewis (1932), 101.3 kPa.",
  },
  {
    n: 5,
    title: "Gibbs-Duhem constraint on measured activity coefficients",
    body: "The activity coefficients of the two components of a liquid are {@partial-molar-property|partial molar quantities} of one "
      + "function, \\(g^E\\), and cannot vary independently.  The relation between their changes is the "
      + "{@gibbs-duhem|Gibbs-Duhem} equation; at constant temperature and pressure it reduces to a single constraint on the "
      + "slopes of \\(\\ln\\gamma_1\\) and \\(\\ln\\gamma_2\\) with composition.  The terms in pressure and in temperature that drop out "
      + "carry the {@excess-volume|excess volume} and the {@excess-enthalpy|excess enthalpy}.  The engine evaluates the "
      + "residual \\(\\varepsilon\\) of that constraint at each interior point of the set by central differences "
      + "over the neighboring points, on their actual spacing.  The textbook equation for an isobaric set "
      + "carries the further term \\(-(H^E/RT^2)\\,\\mathrm{d}T\\); the engine's residual is the isothermal form "
      + "and omits it, so a non-zero \\(\\varepsilon\\) of an isobaric set is partly that omitted term and "
      + "partly the scatter and truncation of the finite differences.  A residual is therefore a "
      + "screening number, read beside the area test of the next section, and no exact zero is expected "
      + "of measured data.",
    formula: String.raw`\sum_i x_i\,\mathrm{d}\ln\gamma_i = \frac{V^{E}}{R\,T}\,\mathrm{d}P - \frac{H^{E}}{R\,T^{2}}\,\mathrm{d}T \qquad \varepsilon = x_1\frac{\mathrm{d}\ln\gamma_1}{\mathrm{d}x_1} + x_2\frac{\mathrm{d}\ln\gamma_2}{\mathrm{d}x_1}`,
    where: [
      { sym: "g^{E}", means: "molar excess Gibbs energy of the liquid", unit: "J/mol" },
      { sym: "\\gamma_1", means: "activity coefficient of component 1 in the liquid", unit: "-" },
      { sym: "\\gamma_2", means: "activity coefficient of component 2 in the liquid", unit: "-" },
      { sym: "V^{E}", means: "molar excess volume of the liquid", unit: "m3/mol" },
      { sym: "H^{E}", means: "molar excess enthalpy of the liquid", unit: "J/mol" },
      { sym: "\\varepsilon", means: "Gibbs-Duhem residual at constant T and P; zero for consistent data", unit: "-" },
      { sym: "x_1", means: "liquid mole fraction of component 1", unit: "mol/mol" },
      { sym: "x_2", means: "liquid mole fraction of component 2, 1 - x_1", unit: "mol/mol" },
    ],
    derivation: [
      { step: "The molar {@gibbs-energy|Gibbs energy} of the mixture at fixed T and P changes only through composition, and g^E/RT is a sum of the partial properties",
        eq: String.raw`\frac{g^{E}}{R\,T} = x_1 \ln\gamma_1 + x_2 \ln\gamma_2` },
      { step: "Differentiating with respect to x_1 at constant T and P (x_2 = 1 - x_1)",
        eq: String.raw`\frac{\mathrm{d}}{\mathrm{d}x_1}\frac{g^{E}}{R\,T} = \ln\gamma_1 - \ln\gamma_2 + x_1\frac{\mathrm{d}\ln\gamma_1}{\mathrm{d}x_1} + x_2\frac{\mathrm{d}\ln\gamma_2}{\mathrm{d}x_1}` },
      { step: "The last two terms are the residual, which the Gibbs-Duhem equation sets to zero",
        eq: String.raw`\varepsilon = 0` },
    ],
    note: "In the engine: VleConsistency.cpp computes the residual for the interior points and writes it to "
      + "the output file (column gdResidual); its maximum and mean absolute values are the diagnostics "
      + "gd_max_resid and gd_mean_resid.",
  },
  {
    n: 6,
    title: "Area test of Herington",
    defines: [
      { id: "herington-area-test", name: "Herington's area test", terms: ["Herington's area test", "area test of Herington", "area test"] },
    ],
    body: "Integrating the Gibbs-Duhem relation over the whole composition range, with \\(g^E = 0\\) at both "
      + "pure ends, gives the area test: \\(\\int_0^1 \\ln(\\gamma_1/\\gamma_2)\\,\\mathrm{d}x_1 = 0\\), so the "
      + "area of \\(\\ln(\\gamma_1/\\gamma_2)\\) above zero and below zero are equal for an isothermal set.  "
      + "Herington's statistic \\(D\\) is the net area as a percentage of the total area; for an isobaric set "
      + "the temperature changes along the curve and the criterion allows for it with the correction "
      + "\\(J\\), so that a set passes when \\(|D - J| < 10\\).  The engine integrates by the trapezoid rule "
      + "over the interior points it kept, from the lowest to the highest composition of the set; the "
      + "textbook integral runs from 0 to 1.  A set that stops short of one end, as the data of "
      + "Example 7 do on the ethanol-rich side, tests the area over the covered range only.  The criterion is "
      + "an empirical one that tests the overall balance of areas and does not test point by point.",
    formula: String.raw`D = 100\,\frac{\left|\int \ln(\gamma_1/\gamma_2)\,\mathrm{d}x_1\right|}{\int \left|\ln(\gamma_1/\gamma_2)\right|\,\mathrm{d}x_1} \qquad J = 150\,\frac{T_{\max} - T_{\min}}{T_{\min}} \qquad |D - J| < 10`,
    where: [
      { sym: "D", means: "net area of ln(gamma_1/gamma_2) as a percentage of the total area", unit: "%" },
      { sym: "J", means: "correction for the temperature range of an isobaric set", unit: "%" },
      { sym: "T_{\\max}", means: "highest temperature of the interior points", unit: "K" },
      { sym: "T_{\\min}", means: "lowest temperature of the interior points", unit: "K" },
    ],
    derivation: [
      { step: "The Gibbs-Duhem equation reduces the derivative of g^E/RT to the logarithm of the ratio",
        eq: String.raw`\frac{\mathrm{d}}{\mathrm{d}x_1}\frac{g^{E}}{R\,T} = \ln\frac{\gamma_1}{\gamma_2}` },
      { step: "g^E/RT is zero at x_1 = 0 and at x_1 = 1 (pure-liquid standard state), so the integral over the range vanishes",
        eq: String.raw`\int_0^1 \ln\frac{\gamma_1}{\gamma_2}\,\mathrm{d}x_1 = 0` },
    ],
    note: "In the engine: VleConsistency.cpp computes D, J and the verdict (diagnostics herington_D, herington_J, "
      + "herington_pass); J uses the temperature range of the interior points.",
  },
  {
    n: 7,
    title: "Checks applied to the engine's own records",
    body: "The engine applies the two ideas of this chapter to the records it ships.  A correlation declares "
      + "its validity window, and a value outside it is returned with an announcement.  An estimate is "
      + "labeled at the value (origin predictive, the estimate and unreviewed marks), so that provenance "
      + "travels with the number.  The test suite checks that an {@antoine-equation|Antoine} record that declares both a "
      + "boiling point and its coefficients closes the boiling-point identity within 3 per cent, and the "
      + "records that do not are pinned by name so that the list cannot grow unseen.  That check reads "
      + "Antoine records only, and it passes a record whose residual lies inside the 3 per cent band: the "
      + "retired water set of Example 3, at 2.6 per cent, was inside it.  The ladder of the table is the "
      + "wider test, since it evaluates every record's own law, whatever its form.  A record without a "
      + "vapor-pressure correlation, such as the hot-oil fluid of the case, cannot be asked the question "
      + "and is left out of the table, named in the case.",
    note: "In the engine: the record self-consistency gate of the test suite (Antoine records), the "
      + "AmbroseWalton announcement, and the property provenance printed with each run; the header comment of the "
      + "case file temperature02_engineers_ladder explains why the ladder stops at glycerol.",
  },
];

/** The steps' numbers and titles, for a quiz that points back by title. */
export const TRUST_SECTIONS: readonly QuizStepRef[] = TRUST_STEPS.map((s) => ({ n: s.n, title: s.title }));

export const TRUST_QUIZ: readonly QuizQuestion[] = [
  {
    id: "self-check", steps: [1],
    q: "How can a defect in a record's vapor-pressure correlation be found without an outside measurement?",
    options: [
      "By comparing the record with a second database",
      "By refitting the correlation to new data",
      "By evaluating the record's own correlation at its own normal boiling point, which must give one atmosphere by definition",
      "By checking that the coefficients are rounded sensibly",
    ],
    correct: 2,
    feedback: "A normal boiling point is the temperature at which the vapor pressure is one atmosphere, so the "
      + "correlation evaluated at the record's own T_b returns that pressure when the record closes (Normal "
      + "boiling point and the vapor-pressure record).",
  },
  {
    id: "water", steps: [2],
    q: "The retired water record gave P_sat(373.15 K) = 1.026 atm, and the same record's correlation gave one "
      + "atmosphere at 372.45 K.  What does that establish?",
    options: [
      "That the declared T_b and the fitted correlation, two statements of one fact, differed by 0.70 K, so the record could not close",
      "That water does not boil at 373.15 K",
      "That the 0.15 K of extrapolation beyond the declared window caused the whole residual",
    ],
    correct: 0,
    feedback: "Inside the window, at 373.00 K, the old set already gave about 1.020 atm, so extrapolation "
      + "accounted for about 0.6 of the 2.6 per cent.  The test shows that the two statements cannot both be "
      + "right and does not show which is wrong; the record's law is now the IAPWS saturation equation, and "
      + "the two agree (Sensitivity of the vapor pressure to the boiling point).",
    origins: ["engine", "page"],
  },
  {
    id: "glycerol", steps: [3],
    q: "Glycerol's record declares its vapor pressure as predictive and asks to be validated against saturation "
      + "data, and the table shows a residual of about -95 per cent.  What is the correct reading?",
    options: [
      "The record is dishonest",
      "The record states its origin; the large residual is the validation the record asked for, applied to an "
        + "estimate used far from the conditions of its documented accuracy",
      "Predictive correlations are accurate for every substance",
      "The engine evaluates the correlation wrongly",
    ],
    correct: 1,
    feedback: "The correlation is a corresponding-states estimate with a documented loss of accuracy for "
      + "hydrogen-bonding compounds, and the record labels it as such (Declared validity and origin of a "
      + "correlation).  The residual measures the estimate against the record's own boiling point.",
  },
  {
    id: "habit", steps: [7],
    q: "A record cites no source and states no validity range.  What can be concluded about it?",
    options: [
      "That it is wrong",
      "That it is unexamined: it may be right, and nothing in it allows that to be shown",
      "That it is right, because it comes from a standard database",
    ],
    correct: 1,
    feedback: "A record that does not say where its numbers came from, over what range they hold and whether it "
      + "closes against itself cannot be judged either way; the engine's practice of announcing extrapolation "
      + "and labeling estimates exists for that reason (Checks applied to the engine's own records).",
  },
  {
    id: "tb-sensitivity", steps: [2],
    q: "A record's declared T_b lies 0.35 K above the temperature at which its own correlation gives one "
      + "atmosphere, and the correlation's slope d ln P_sat/dT is 0.0363 1/K near T_b.  What residual r does "
      + "the table show for the record?",
    options: ["0.35 %", "3.6 %", "12.7 %", "1.3 %"],
    correct: 3,
    feedback: "r = exp(0.0363 x 0.35) - 1 = exp(0.01271) - 1 = 0.0128, that is 1.3 per cent (Sensitivity of the "
      + "vapor pressure to the boiling point).",
  },
  {
    id: "herington", steps: [6],
    q: "An isobaric binary set spans 350 K to 370 K and gives D = 14.2.  Does it pass Herington's criterion?",
    options: [
      "Yes: J = 150 x 20/350 = 8.57 and |D - J| = 5.6 is below 10",
      "No: D itself exceeds 10",
      "Yes: J = 20 and |D - J| is below 10",
      "No: |D - J| = 14.2",
    ],
    correct: 0,
    feedback: "The criterion compares D with J, not with 10: J = 150 (370 - 350)/350 = 8.57, and |14.2 - 8.57| = "
      + "5.6 < 10 (Area test of Herington).",
  },
  {
    id: "gd-residual", steps: [5],
    q: "At x1 = 0.30 the central-difference slopes of ln gamma1 and ln gamma2 with respect to x1 are -1.8 and "
      + "+0.9.  What is the Gibbs-Duhem residual?",
    options: ["0.00", "-0.90", "0.09", "1.17"],
    correct: 2,
    feedback: "epsilon = 0.30 (-1.8) + 0.70 (0.9) = -0.54 + 0.63 = 0.09 (Gibbs-Duhem equation); consistent data "
      + "give zero, and a value of this size is read against the area test.",
  },
];

export const TRUST_LIMITS: readonly LessonLimit[] = [
  {
    id: "records-reached",
    title: "Records reached by the boiling-point test",
    body: "The table holds the thirteen records that a boiling-point question reaches; it is not a ranking of the "
      + "catalogue, and other properties have other identities.  Above about 600 K an ordinary organic "
      + "compound cracks before it boils, so no normal boiling point exists to be tested there.",
  },
  {
    id: "internal-consistency",
    title: "Internal consistency",
    body: "A residual of zero shows that two statements of a record agree and does not show that either is "
      + "accurate against a measurement.  No number of the table is compared with laboratory data; the "
      + "failures it exposes are established by the record alone.",
  },
  {
    id: "modified-raoult",
    title: "Activity coefficients from modified Raoult's law",
    body: "The activity coefficients of the binary set are computed with an ideal-gas vapor and without a "
      + "Poynting factor, and the vapor pressures are the record's correlations at the measured "
      + "temperatures.  The size of the neglected corrections is not evaluated in this chapter.",
  },
  {
    id: "isothermal-residual",
    title: "Isothermal form of the Gibbs-Duhem residual",
    body: "The pointwise residual omits the term in the excess enthalpy that an isobaric set carries, and it "
      + "uses central differences over a handful of points.  The area test of Herington carries the "
      + "correction J for the temperature range; the residual does not.",
  },
  {
    id: "range-covered",
    title: "Composition range of the data",
    body: "The engine integrates over the interior points of the set, which for the ethanol-water data "
      + "stop at x1 = 0.894; the textbook area runs from 0 to 1.  The two coincide for a set that reaches "
      + "both ends.",
  },
  {
    id: "retired-record",
    title: "The retired water record",
    body: "The Antoine coefficients of Example 3 are those of the water record that was replaced on 2026-11-16 "
      + "by the IAPWS saturation equation; the record is no longer in the data tree, and the chapter's "
      + "arithmetic recomputes the consequence of the coefficients as they were.",
  },
  {
    id: "sources-read",
    title: "Sources",
    body: "Chapter and equation numbers of the cited texts on data consistency were not read for this chapter; "
      + "the relations are derived in the steps.  The vapor-pressure sources are those cited in the "
      + "engine's own files (the water record and AmbroseWalton.H).",
  },
];
