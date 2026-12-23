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
  electrolyteSideBySideLesson -- the text of the chapter
  `electrolyte-side-by-side` (C704; rewritten for C1047): the two tracks of the
  electrolyte architecture, Pitzer and eNRTL, on one solution at 25 C.  The
  text quotes no number of a run: the tables and figures take theirs from the
  live runs, through electrolyteSideBySideData.ts.

  Sources read for this chapter: AqueousIonActivity.H, ElectrolytePackageActivity.H,
  ElectrolyteFit.H, ENRTLSingleSalt.H, ElectrolyteTemperatureSpan.H,
  AqueousCaloric.cpp, the eNRTL and Pitzer records of the four salts, and the
  case electrolyteFit01_nacl with its `expected`.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

/** The source lines this lesson speaks about, each with a fragment it must
 *  contain (held by tests/electrolyteSideBySide.test.ts). */
export const SBS_CITATIONS: readonly { file: string; line: number; contains: string }[] = [
  { file: "src/propertyOps/ElectrolytePackageActivity.H", line: 24, contains: "selects a propertyPackage, the builder assembles a ThermoPackage" },
  { file: "src/propertyOps/ElectrolyteFit.H", line: 70, contains: "heldOut { every N; offset k; }" },
  { file: "src/thermo/electrolyte/ENRTLSingleSalt.H", line: 94, contains: "tau_m_ca * (298.15 / T)" },
  { file: "src/thermo/AqueousCaloric.cpp", line: 438, contains: "dilution in it (printed as omittedL, not added)" },
  { file: "src/thermo/AqueousCaloric.cpp", line: 753, contains: "ON (calorimetric fit)" },
];

export const SBS_TITLE = "Two tracks on one solution: Pitzer and eNRTL";

export const SBS_OPENING =
  "The engine follows two tracks for salts in water.  The Pitzer equations serve waters near 25 °C, with many ions at once.  The eNRTL model serves "
  + "everything broader: concentrated solutions, other solvents, heats.  A designer may meet the same salt on both.  Do the two then agree, and what does their "
  + "agreement prove?  This chapter runs four salts on both tracks at 25 °C, beside measured tables, follows the two beyond the last measured row, and fits both again "
  + "to the same data.  Two older correlations with one parameter per salt, those of Bromley and of Meissner, were withdrawn from the engine, and old links to their "
  + "chapter open this page.";

export const SBS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What each track is for",
    body: "A desalination plant and a crystallizer ask different things of a model.\n\nNatural waters hold many ions at low or moderate concentration, close to 25 °C.  The question is which solid deposits first and how "
      + "much pressure a membrane needs.  The {@pitzer-equations|Pitzer equations} suit this work.  They hold a few numbers for each pair of ions and further numbers for the mixtures, and decades of solubility data stand behind the set.  In the most dilute "
      + "waters the Davies equation is enough.  This set is complete for its purpose and is kept as it is.\n\nA process liquor may be nearly saturated, hot, or mixed with alcohol.  For this the engine grows a second track, eNRTL.  It adds to the "
      + "long-range forces between ions a {@nrtl|local-composition} term, with two numbers for each salt in each solvent.  It is one expression for the excess {@gibbs-energy|Gibbs energy}, from which the activities, the solids, the heat capacity and the "
      + "heat of mixing all follow.  New measurements enter the catalogue on this track.\n\nA few very concentrated mixtures, such as lithium bromide in absorption chillers and caustic soda in evaporators, deserve an exact formulation of their own.  "
      + "The plan is that the engine will find it from the list of components.  Until then a case names its formulation by hand.",
  },
  {
    n: 2,
    title: "One salt on both tracks",
    body: "Four salts have a record on both tracks.  For each, one run asks the two models for the {@mean-ionic-activity-coefficient|mean ionic activity coefficient} and for the {@osmotic-coefficient|osmotic coefficient} at the {@molality|molalities} of an evaluated table.  "
      + "The first coefficient belongs to the salt and decides whether it crystallizes.  The second belongs to the water and decides how it boils or crosses a membrane.\n\nThe deviation of a model is its distance from the measured value, in per cent.  "
      + "The {@average-absolute-deviation|mean of the absolute deviations} over the table gives one number for each model and each salt.\n\nThe table of the four salts shows no winner.  Pitzer is closer for the three chlorides.  For sodium sulfate eNRTL is closer, because its record was fitted to this very table, while the "
      + "Pitzer record comes from another selection of data.  Calcium chloride shows the price of having only two parameters: the curve of eNRTL crosses the measured one instead of following it.",
    formula: String.raw`\begin{gathered}\delta = 100\left(\frac{\gamma_\pm}{\gamma_\pm^{\mathrm{meas}}}-1\right) \\ \mathrm{AAD} = \frac{1}{N}\sum_{k=1}^{N}\lvert \delta_k \rvert\end{gathered}`,
    where: [
      { sym: "\\delta", means: "Deviation of a model from the measured value.  For the osmotic coefficient it is formed in the same way.", unit: "%" },
      { sym: "\\gamma_\\pm", means: "Mean ionic activity coefficient calculated by the model." },
      { sym: "\\gamma_\\pm^{\\mathrm{meas}}", means: "Value of the evaluated table at the same molality." },
      { sym: "\\mathrm{AAD}", means: "Average absolute deviation over the rows of the table.", unit: "%" },
      { sym: "N", means: "Number of rows of the table." },
      { sym: "k", means: "Index of a row." },
      { sym: "\\delta_k", means: "Deviation at row k.", unit: "%" },
    ],
    note: "In the engine: `ionActivity` with the model pitzerHMW, and `electrolyteActivity` on a package that declares eNRTL (src/propertyOps/ElectrolytePackageActivity.H).  Both stand in one case.  "
      + "The evaporators evaporator06_nacl_pitzer and evaporator07_nacl_enrtl show the same choice in a unit.  They boil far above 25 °C, outside the span of the eNRTL record, so their results are left out here.",
  },
  {
    n: 3,
    title: "Where the two part",
    body: "Up to the last measured row the tracks stay a few per cent apart.  Beyond it they separate, and for calcium chloride they end far apart.\n\nThe reason lies in the equations.  Pitzer adds terms that grow with the molality and with its square, and nothing "
      + "holds them back.  The local-composition term of eNRTL levels off, because an ion can only have so many neighbors.  Inside the data both shapes are bent to the same points.  Outside, each goes its own way.\n\nWhich one is right?  The difference cannot say.  "
      + "A measurement can.  For calcium chloride the {@isopiestic-equilibrium|isopiestic} weighings of Stokes continue beyond the last row used for the eNRTL record.  They follow Pitzer.  The eNRTL record states the range of its data, and beyond that range it should be fitted again before it is used.\n\n"
      + "Nor does agreement prove accuracy.  Both models were fitted to tables of the same kind, and they can miss a measured value on the same side.  In some rows each model misses by more than the two differ.  For sodium sulfate the difference passes through zero "
      + "beyond the last measured row.  There the two curves simply cross, and nothing measured stands behind the crossing.",
    formula: String.raw`\Delta = 100\left(\frac{\gamma_\pm^{\mathrm{eNRTL}}}{\gamma_\pm^{\mathrm{Pitzer}}}-1\right)`,
    where: [
      { sym: "\\Delta", means: "Difference of eNRTL from Pitzer at one molality.", unit: "%" },
      { sym: "\\gamma_\\pm^{\\mathrm{eNRTL}}", means: "Mean ionic activity coefficient from eNRTL." },
      { sym: "\\gamma_\\pm^{\\mathrm{Pitzer}}", means: "Mean ionic activity coefficient from Pitzer." },
    ],
  },
  {
    n: 4,
    title: "Refit to one's own data",
    body: "The records of the catalogue aim at breadth.  They are reasonable starting values for many salts.  A design that depends on one salt deserves parameters fitted to the best data for that salt, in the range of the design, inside the case.\n\n"
      + "The operation electrolyteFit does this for either model.  It reads a table of molality, activity coefficient and osmotic coefficient, and moves the parameters until both coefficients come as close as they can.  Every fourth row is kept aside.  The fit never sees those rows, "
      + "and its error on them shows whether the curve holds between the points.\n\nTwo lessons follow from the table below.  A refit removes the part of the error that came from other data: the Pitzer records of KCl, CaCl₂ and Na₂SO₄, which have another source, come much closer to the table.  A refit cannot remove the part that belongs "
      + "to the equation.  With two parameters eNRTL keeps most of its deviation for sodium chloride and calcium chloride.  Where that is too much, the range must be narrowed or the other track used.\n\nThe rows kept aside come from the same table as the others.  They test interpolation, and a "
      + "second source is still needed to test the data.",
    note: "In the engine: `electrolyteFit`, with the rows set aside by `heldOut { every 4; offset 3; }` (src/propertyOps/ElectrolyteFit.H).  For NaCl the two fits are those of the case electrolyteFit01_nacl.",
    leadsTo: { tool: "isopiestic-method", toolLabel: "The isopiestic method", stepTitle: "From the tables to the parameters of a model",
      body: "That section shows the same fit from the side of the experiment: what the table rests on, and what a parameter inherits from it." },
  },
  {
    n: 5,
    title: "What the enthalpy still omits",
    body: "Mixing salt and water gives or takes heat even after the ions are fully dissolved.  This heat of dilution is tied to the activity coefficient: it is the slope of its logarithm with temperature.  The equation below writes it with the {@partial-molar-property|partial molar} enthalpy of the salt.\n\nThe engine treats it in two ways today.  A package with one salt and a calorimetric fit, "
      + "such as Pitzer for sodium chloride, includes the heat of dilution in the enthalpy.  A speciated package, with many ions and a solved {@ph|pH}, leaves it out.  The run then prints the omitted amount beside the result and does not add it.  Its enthalpy holds the ions at infinite dilution and the heat of the "
      + "reactions among them.\n\nWith eNRTL the enthalpy will follow from the same Gibbs energy as the activities, once the parameters carry a measured dependence on temperature.  The records of today hold one temperature, 298.15 K.  Away from it the engine scales the two parameters by a simple rule, and the run "
      + "announces that the pair is outside its span.  For this reason the whole chapter stays at 25 °C.",
    formula: String.raw`\left(\frac{\partial \ln\gamma_\pm}{\partial T}\right)_{P,m} = -\frac{\bar L_2}{\nu R T^2}`,
    where: [
      { sym: "\\gamma_\\pm", means: "Mean ionic activity coefficient." },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "P", means: "Pressure, held constant.", unit: "Pa" },
      { sym: "m", means: "Molality of the salt, held constant.", unit: "mol/kg" },
      { sym: "\\bar L_2", means: "Relative partial molar enthalpy of the salt: its enthalpy in the solution less that at infinite dilution.", unit: "J/mol" },
      { sym: "\\nu", means: "Number of ions that one formula of the salt gives." },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
    ],
    note: "In the engine: the sentence of a speciated package is at src/thermo/AqueousCaloric.cpp, line 438, and that of a single-salt package at line 753.",
  },
];

export const SBS_LIMITS: readonly LessonLimit[] = [
  { id: "one-salt", title: "One salt at a time",
    body: "Every run here holds one salt.  A brine with several salts also needs mixing parameters on the Pitzer track and the mixture form of eNRTL, and the agreement for each salt alone says little about the mixture." },
  { id: "one-temperature", title: "One temperature",
    body: "All runs are at 25 °C.  The eNRTL records are valid at 298.15 K only, and the figures say nothing about either track at another temperature." },
  { id: "molality-range", title: "Molality beyond the record",
    body: "The curves run to 6 mol/kg to show how each equation extrapolates.  The run announces a temperature outside the span of a record.  A molality outside it passes in silence, so the range on the record must be read by the user." },
  { id: "evaluated-tables", title: "Evaluated tables",
    body: "The measured values are smooth tables drawn by their authors through many series.  Their last digit is about 0.1 to 0.2 % of the coefficient for the two 1-1 salts.  A mean deviation of that size is as good as the table can show." },
  { id: "in-sample", title: "Fitted and compared on the same rows",
    body: "The eNRTL records of KCl, CaCl₂ and Na₂SO₄ were fitted to the tables used here.  Their deviations measure how well the equation bends, and they predict nothing about new data." },
];

/** The problems: `m` lies on no table of the page. */
export type SbsProblem =
  | { n: 1; title: string; salt: "NaCl"; m: number }
  | { n: 2; title: string; salt: "CaCl2"; m: number }
  | { n: 3; title: string; salt: "KCl" }
  | { n: 4; title: string };
export const SBS_PROBLEMS: readonly SbsProblem[] = [
  { n: 1, title: "From the activity coefficient to the crystallizer", salt: "NaCl", m: 3.5 },
  { n: 2, title: "One weighing against two models", salt: "CaCl2", m: 2.14 },
  { n: 3, title: "Choosing a fit for a tolerance", salt: "KCl" },
  { n: 4, title: "Three tasks, two tracks" },
];
