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
  Where the temperature dependence of an electrolyte model comes from, as a
  handbook chapter (C704, chapter 4 of "Electrolyte activity models"): the
  Gibbs-Helmholtz route for an activity coefficient and for a solubility
  constant, what the catalogue carries, one measured anchor (KCl at 40, 60 and
  80 C against Snipes, Manly and Ensor), a pair outside its window, and the
  solid whose standard state carries the rest.  The activity model is Pitzer
  throughout (C1047).  Every number is an engine run
  of the page or a count of the files of the tree; none is written here.

  Sources read for this chapter: the Theory Guide sections
  sec:pitzer-temperature-forms and sec:ksp-two-layer, the record headers of
  data/standards/parameters/Pitzer/pairs, the rows of the tree's Snipes tables
  and the engine files named in each "In the engine" note.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import { HEAT, HEAT_CP, SPAN, celsius, deviation, exchangeC, topC } from "./electrolyteSolubilityFacts.js";

const GYP = SPAN.gypsum.hot, HAL = SPAN.halite.hot;
const n0 = (v: number): string => Math.abs(v).toFixed(0), n1 = (v: number): string => Math.abs(v).toFixed(1);

/** The source lines this lesson cites, each with a fragment it must contain
 *  (held by tests/electrolyteTemperature.test.ts). */
export const ET_CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/thermo/electrolyte/PitzerSingleSalt.H", line: 72, contains: "tCorrelationForm linearSlopes" },
  { file: "src/thermo/PairAudit.H", line: 362, contains: '(above ? "ABOVE" : "BELOW")' },
  { file: "src/thermo/electrolyte/ElectrolyteTemperatureSpan.H", line: 118, contains: '"TvalidHi", 573.15' },
  { file: "src/thermo/electrolyte/SpeciationSolver.cpp", line: 1668, contains: "log10 K(T) = log10 K(25C) + dH/(R ln10)" },
  { file: "src/thermo/electrolyte/SpeciationSolver.cpp", line: 1690, contains: "logK25 + (analyticLogK(kt.a, T) - analyticLogK(kt.a, 298.15))" },
  { file: "src/propertyOps/AqueousIonActivity.H", line: 48, contains: "validation { dataset" },
];

export const ET_OPENING =
  "A model of an electrolyte solution is fitted at one temperature, almost always 25 °C, and "
  + "its reach in temperature is whatever someone measured besides. The activity coefficient reaches "
  + "a temperature through an integral of an {@excess-enthalpy|excess enthalpy}; a solubility constant through an "
  + "integral of a heat of solution. This chapter follows both routes in the engine: what the "
  + "catalogue of Pitzer records carries, how far the Pitzer record of KCl stands from measured activity coefficients "
  + "at 40, 60 and 80 °C, what the engine says when a pair of ions is used outside the window "
  + "of its record, and how gypsum and anhydrite change places while the Ca-SO4 coefficients "
  + "stay at their 25 °C values. The last section puts gypsum and halite beside their measured solubilities up to 100 °C.";

export const ET_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Temperature from an excess enthalpy",
    body: "The activity coefficient of a salt is a Gibbs energy of mixing, so its temperature "
      + "derivative at fixed {@molality|molality} is an enthalpy: the relative {@partial-molar-property|partial molar enthalpy} of the "
      + "salt, \\(\\bar L_2 = \\bar H_2 - \\bar H_2^\\infty\\), the enthalpy change when one mole of salt is added to an "
      + "infinite amount of solution of that molality, measured from its value at infinite dilution. Integrated from 25 °C, the relation "
      + "gives the coefficient at T when the enthalpy is known along the path. A {@pitzer-equations|Pitzer} record "
      + "carries that enthalpy in one of two forms: linear slopes of \\(\\beta^{(0)}\\), "
      + "\\(\\beta^{(1)}\\) and \\(C^{\\phi}\\) in T, fitted to calorimetric data around 25 °C, or "
      + "a series in T over a wide range. A record with neither keeps its 25 °C parameters at "
      + "every T; the {@debye-huckel-limiting-law|Debye-Hückel} slope of the solvent follows T for every record.",
    formula: String.raw`\left(\frac{\partial \ln\gamma_\pm}{\partial T}\right)_{P,m} = -\frac{\bar L_2}{\nu R T^{2}}, \qquad \ln\gamma_\pm(T) = \ln\gamma_\pm(T_0) - \int_{T_0}^{T}\frac{\bar L_2}{\nu R T'^{2}}\,\mathrm{d}T'`,
    where: [
      { sym: "\\gamma_\\pm", means: "{@mean-ionic-activity-coefficient|mean ionic activity coefficient} of the salt on the molality scale" },
      { sym: "\\bar L_2", means: "relative partial molar enthalpy of the dissolved salt (its enthalpy of dilution to infinite dilution)", unit: "J/mol" },
      { sym: "\\nu", means: "number of ions per formula unit of the salt (2 for KCl, 3 for CaCl2)" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "absolute temperature", unit: "K" },
      { sym: "T_0", means: "reference temperature of the fit, 298.15 K" },
    ],
    note: "In the engine: a Pitzer record says which form it carries in its tCorrelationForm line "
      + "(src/thermo/electrolyte/PitzerSingleSalt.H, line 72); a record with neither keeps beta0, "
      + "beta1 and Cphi at 25 °C. The Theory Guide section sec:pitzer-temperature-forms prints the "
      + "forms and the rule that converts a printed form into the slots of a record.",
  },
  {
    n: 2,
    title: "What the catalogue carries",
    body: "The records of the catalogue are the only source of temperature dependence a Pitzer run "
      + "has. The table counts them from the files themselves: how many records exist, how many "
      + "carry any temperature dependence, in which form, and how many declare the temperature span "
      + "of their data. A record with a declared span makes the engine say so on leaving it, "
      + "and so does a record with parameters at 25 °C only. A record with slopes and no declared span is given a default "
      + "window from 0 to 300 °C, and the engine stays silent inside it. The counts "
      + "change when the catalogue does; the page reads the directory and types none of them.\n\n"
      + "The Pitzer records are the set for waters near 25 °C: scaling, osmotic pressure, natural "
      + "waters. The eNRTL records of single salts in the standards hold at 25 °C, and a run at another "
      + "temperature announces that it has left their span.",
    note: "In the engine: the span is announced by the validity note the activity kernels share "
      + "(src/thermo/PairAudit.H, line 362), which names the pair, the temperature "
      + "of the run and the distance to the span. The span of a record, declared or default, is set in "
      + "src/thermo/electrolyte/ElectrolyteTemperatureSpan.H (lines 113 to 120).",
  },
  {
    n: 3,
    title: "KCl at 40, 60 and 80 °C against measurement",
    body: "Snipes, Manly and Ensor (1975) derived activity coefficients of KCl from their own measured "
      + "heats of dilution, at 40, 60 and 80 °C. These are the temperature anchor of the section: "
      + "three molalities at each temperature, in the tree as a transcribed table. The Pitzer record of KCl is run at the "
      + "molalities of the rows, and the engine scores each run by the mean "
      + "absolute deviation of the activity coefficient, gamma_AAD_pct.\n\n"
      + "The record is accurate at 25 °C. It carries linear slopes fitted to heats of dilution at 25 °C and no "
      + "declared span, and its deviation grows with every step in temperature. The direction of the "
      + "error is visible in the rows. Between 40 and 80 °C the measured coefficient falls at each molality; at 2 and 4 mol/kg the "
      + "calculated one rises, because slopes that stay constant in T keep the direction they had at 25 °C. "
      + "The engine prints no sentence about the pair: with no declared limit it takes the default window, and 80 °C lies inside. "
      + "A model is accurate where its data are, and its name says nothing on where that is.",
    note: "In the engine: each temperature is one ionActivity operation with a validation block "
      + "(src/propertyOps/AqueousIonActivity.H, line 48), scored on the rows of the measured table; "
      + "the table is the transcribed Table V of the paper.",
  },
  {
    n: 4,
    title: "A pair outside its window",
    body: "A Pitzer record that declares the span of its data makes the engine announce the "
      + "extrapolation, once per run, with the pair, the temperature and the distance to the span. "
      + "The figure draws the activity coefficient of one salt over temperature; the shaded part lies beyond the "
      + "span the engine states for the record of the pair. The curve crosses the edge of the span without a kink: "
      + "nothing in the number shows where the data end, and only the declaration does.\n\n"
      + "The window has a second side. Slopes are fitted to heats of dilution up to some molality, and a record can state it. "
      + "The slopes of calcium chloride come from dilute solutions, so at 1 mol/kg they are extrapolated in "
      + "molality at every temperature, inside the span as well as beyond it. Sodium chloride is the other case: its "
      + "record carries functions of T fitted over a wide range, every temperature of the figure lies "
      + "inside, and the curve turns.",
    note: "In the engine: the sentence is the same validity note (src/thermo/PairAudit.H, line 362); "
      + "it is printed the first time the pair is used outside its span in a run, so the page "
      + "starts a run of its own for the temperature chosen.",
  },
  {
    n: 5,
    title: "The solid carries the rest",
    body: "A solubility is an {@equilibrium-constant|equilibrium constant} divided by activity coefficients, and the "
      + "constant belongs to the solid, not to the activity model. The engine moves \\(K_{sp}\\) in "
      + "T from the heat of solution of the solid ({@vant-hoff-equation|van't Hoff}, constant enthalpy) or, where the "
      + "catalogue carries it, from an analytic expression anchored on the 25 °C value. Gypsum "
      + "and anhydrite are the case: the Ca-SO4 record carries no temperature dependence, so its "
      + "coefficients stay at 25 °C, and the whole change of solubility with temperature, "
      + "including the change of the stable solid between the hydrate and the anhydrous salt, "
      + "comes from the two constants K(T) and from the Debye-Hückel slope of the solvent, the only part of the "
      + "activity model that follows T here. The engine prints a sentence saying so for every run.",
    formula: String.raw`\frac{\mathrm{d}\ln K_{sp}}{\mathrm{d}T} = \frac{\Delta H^{\circ}}{R T^{2}}, \qquad \ln K_{sp}(T) = \ln K_{sp}(T_0) - \frac{\Delta H^{\circ}}{R}\left(\frac{1}{T}-\frac{1}{T_0}\right)`,
    where: [
      { sym: "K_{sp}", means: "solubility constant of the solid, on the activity scale" },
      { sym: "\\Delta H^{\\circ}", means: "standard enthalpy of dissolution of the solid, positive when dissolving absorbs heat", unit: "J/mol" },
      { sym: "R", means: "gas constant", unit: "J/(mol K)" },
      { sym: "T", means: "absolute temperature", unit: "K" },
      { sym: "T_0", means: "reference temperature of the constant, 298.15 K" },
    ],
    note: "In the engine: the constant-enthalpy form is SpeciationSolver.cpp line 1668; the analytic form "
      + "anchored on the 25 °C constant is line 1690. The Theory Guide section sec:ksp-two-layer "
      + "carries the Gibbs-Helmholtz argument, and the tutorial ksp_temperature runs the calcite, "
      + "gypsum and halite indices from 10 to 80 °C.",
    leadsTo: { tool: "electrolyte-property-ledger", toolLabel: "Properties for a unit", stepTitle: "Four equipments come to the ledger",
      body: "That section puts the constant of the solid beside the coefficient of the salt, and does the same for a heater, an evaporator and a membrane." },
  },
  {
    n: 6,
    title: "Two solids against measurement, from 0 to 100 °C",
    body: "Two measured curves test the route of the last section. Gypsum comes from a handbook, from 0 to 100 °C. Halite was measured by Farelo, von Brachel and Offermann (1993), "
      + `from 20 to 89 °C. Each solid is run in water on two models. One is the Pitzer set of this chapter. The other is the extended {@uniquac|UNIQUAC} set Leal2025, in which the pairs and the solids all follow T.\n\n`
      + `At 25 °C both models are within 1 % of the measurements. Then they part. At 100 °C the Pitzer answer for gypsum is ${n0(deviation(GYP, "pitzer"))} % low, and that of the set ${n0(deviation(GYP, "set"))} %. `
      + `For halite at ${n0(celsius(HAL.T))} °C the Pitzer answer is ${n0(deviation(HAL, "pitzer"))} % high, and that of the set ${n1(deviation(HAL, "set"))} %.\n\n`
      + "Where does the error sit? The solubility is the root of the constant divided by the activity coefficient, so the change from 25 °C to the hot end is a product of two factors, and the table shows both. "
      + "For gypsum both factors miss: the constant of the Pitzer set falls faster than that of the other, and its coefficient, with parameters kept at 25 °C, misses a gain of 5 %. "
      + "For halite nearly the whole difference is in the constant. The coefficient of NaCl was fitted over this range, but the constant beside it moves with one heat of dissolution, the value of 25 °C.\n\n"
      + `A heat of dissolution changes with temperature, because the ions and the solid have different heat capacities. In the set it starts at ${HEAT.gypsum.toFixed(1)} kJ/mol for gypsum and falls with every degree. `
      + `Where it passes through zero, the constant has its maximum, and beyond it the constant falls. The set puts the largest constant of gypsum near ${topC("gypsum", "set", "logK")} °C, and the largest solubility at ${topC("gypsum", "set", "s")} °C, as measured. `
      + "That is why a surface hotter than this collects gypsum: the water in contact with it holds less.",
    formula: String.raw`\frac{S(T)}{S(T_0)} = \sqrt{\frac{K_{sp}(T)}{K_{sp}(T_0)}}\;\frac{\gamma_\pm(T_0)}{\gamma_\pm(T)}, \qquad \Delta H^{\circ}(T) = \Delta H^{\circ}(T_0) + \Delta C_p^{\circ}\,(T-T_0)`,
    where: [
      { sym: "S", means: "solubility of the solid in water; for gypsum the activity of water, within 0.1 % of 1, is left out", unit: "mol/kg" },
      { sym: "K_{sp}", means: "solubility constant of the solid" },
      { sym: "\\gamma_\\pm", means: "mean ionic activity coefficient of the salt at saturation" },
      { sym: "\\Delta H^{\\circ}", means: "standard enthalpy of dissolution", unit: "J/mol" },
      { sym: "\\Delta C_p^{\\circ}", means: `heat capacity of the ions and water less that of the solid, ${HEAT_CP.gypsum.toFixed(0).replace("-", "−")} J/(mol K) for gypsum in the set at 25 °C`, unit: "J/(mol K)" },
      { sym: "T", means: "absolute temperature", unit: "K" },
      { sym: "T_0", means: "reference temperature, 298.15 K" },
    ],
    note: "In the engine: the record of halite carries a constant enthalpy of dissolution; the solids of the set carry a heat capacity as a function of T, and their constants come from its exact integral. "
      + "Theory Guide, 'The solids of a parameter set'.",
    leadsTo: { tool: "electrolyte-parameter-sets", toolLabel: "Parameter sets and solubility", stepTitle: "Measured solubility",
      body: "The better model of this section is the worse one there: with sodium chloride in the water, the set gives half as much gypsum again as was measured." },
  },
];

export const ET_LIMITS: readonly LessonLimit[] = [
  {
    id: "three-points",
    title: "One anchor, three molalities",
    body: "The measured KCl table has three molalities at each temperature. It anchors the "
      + "temperature behavior of one 1-1 salt. The other salts of the window figure stand there "
      + "without a measurement away from 25 °C, so the figure "
      + "shows how far each record is declared to reach, not how accurate it is.",
  },
  {
    id: "measured-solids",
    title: "How far the measured solubilities reach",
    body: "The handbook row of gypsum is a compilation, in pure water. "
      + `Above ${n0(exchangeC("set"))} °C on the set and ${n0(exchangeC("pitzer"))} °C on Pitzer anhydrite is the stable solid, and gypsum lasts there only because anhydrite forms slowly. Zen (1965) computed 46 °C for the exchange from thermal data, with an uncertainty of 25 °C, so the heats alone do not choose between the two. `
      + "The anhydrite of the section before it, and everything above 100 °C, is the engine's answer without a measurement beside it.",
  },
  {
    id: "above-range",
    title: "Above 100 °C",
    body: "The figures of the activity coefficient stop at 100 °C. Above that, at moderate molality, Helgeson's extended "
      + "Debye-Hückel equation with a standard state for ions at high temperature is the usual "
      + "choice. The page draws what the engine runs, and that model is named here without a curve.",
  },
  {
    id: "equilibrium-ceiling",
    title: "An equilibrium ceiling",
    body: "The gypsum and anhydrite runs allow both solids to precipitate from a solution that "
      + "holds only calcium and sulfate and report what is thermodynamically stable. The engine "
      + "labels the result an equilibrium ceiling and not a deposit prediction; kinetics is not "
      + "in the model.",
  },
];

/** Open problems: statement and worked solution apart; the states lie outside every table and
 *  selector of the page (a molality between the selector's choices; a temperature the gypsum
 *  figure does not draw). */
export type EtProblem =
  | { n: 1; title: string; salt: "CaCl2"; tc: number; m: number }
  | { n: 2; title: string; tc: number }
  | { n: 3; title: string };
export const ET_PROBLEMS: readonly EtProblem[] = [
  { n: 1, title: "A pair beyond its span", salt: "CaCl2", tc: 70, m: 2.5 },
  { n: 2, title: "Which solid, and how much dissolves", tc: 120 },
  { n: 3, title: "Where a constant has its maximum" },
];
