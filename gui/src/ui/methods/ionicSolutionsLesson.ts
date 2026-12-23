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


/*---------------------------------------------------------------------------*\
  The chapter "Ionic solutions", as DATA (tool id `ionic-solutions`, the entry
  chapter of the sub-branch "Electrolyte solutions" of Thermodynamics;
  BACKLOG C747, design docs/design/c747-entry-chapters.md P6).

  THE TASK, in one sentence: say what changes in a balance and in a scale of
  composition when the species of a solution are ions: one more balance
  (charge), the molality, the ionic strength, the mean activity coefficient
  and the pH, read on one dilute salt.

  The chapter FOUNDS five concepts: electroneutrality, molality, ionic strength,
  the mean ionic activity coefficient and pH.  It HOMES `speciation` (moved here from the sour-water chapter by C747 M6) and
  links the chemical potential, the activity coefficient and the element
  balance.  The MODELS of the activity coefficient are the chapter on the
  electrolyte models: this chapter states the need and links.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  One live run stands under it,
  read by ionicSolutionsFacts.ts: props/electrolyte/composition02_nacl_dilute,
  a dilute NaCl solution inside the range of the engine's default activity
  model.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const IONIC_OPENING = "Dissolve a salt in water and the solution holds more than the salt: the ions it splits into, "
  + "the ions of the water itself, and sometimes a neutral pair.  What the analysis reports are totals; what the "
  + "equilibrium works on are species.  Three things change against a solution of molecules.  The balance of each "
  + "total is written over species, one more balance appears, the balance of electric charge, and composition is "
  + "measured per kilogram of solvent instead of per mole of solution.  The chapter reads them on one dilute solution of "
  + "sodium chloride whose pH is not given but found, and reaches the three quantities that every later chapter of the "
  + "branch uses: the ionic strength, the activity coefficient of an ion pair and the pH.";

export const IONIC_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The species inside the solution",
    defines: [
      { id: "speciation", name: "Speciation",
        terms: ["speciation"] },
    ],
    body: "The system is one kilogram of water with salt dissolved in it, held at one temperature.  What crosses its "
      + "boundary is nothing: the analysis states how much of each element-like total the kilogram holds, and the "
      + "equilibrium decides how the total is shared among the species.  A solution of sodium chloride is the simplest "
      + "case that still has the structure.  The analysis lists two totals, sodium and chloride.  The species are more "
      + "than two: the sodium ion, the chloride ion, the hydrogen ion and the hydroxide ion that water supplies, and "
      + "a neutral hydrochloric acid pair that the data of the case allow.  The engine prints this structure in its own "
      + "words, in the line below the table.  Finding the amount of every species from the totals is "
      + "speciation.  The hydrogen ion is the one extra unknown: the analysis does not give it, and the "
      + "solution has to supply the equation that fixes it: the balance of electric charge.",
    note: "The species of a case are those its records and its chemistry network declare; a species that is "
      + "not declared is not looked for.  The five of this case are read from the engine's run, not chosen by the page.",
  },
  {
    n: 2,
    title: "One balance for each total",
    body: "Each total of the analysis is conserved, and it is shared by the species that contain it.  The sodium total "
      + "is carried by the sodium ion alone.  The chloride total is carried by the chloride ion and by the neutral "
      + "pair, which holds one chloride each.  The statement is the {@element-balance|element balance} of a flowsheet, "
      + "written for one kilogram of solvent and for the species of an aqueous phase, with a stoichiometric count of how "
      + "many atoms of the total each species holds.  The balances are linear in the amounts of the species.  The totals "
      + "of the water, hydrogen and oxygen, are not among the unknowns: the solvent is in excess, and the hydrogen ion "
      + "and the hydroxide ion are fixed by the water equilibrium and by the balance of charge.",
    formula: String.raw`M_k = \sum_j a_{kj}\, m_j \qquad (k = 1, \dots, K)`,
    where: [
      { sym: "M_k", means: "Total of the master species k given by the analysis.", unit: "mol/kg" },
      { sym: "a_{kj}", means: "Number of units of the master species k that species j holds.", unit: "-" },
      { sym: "m_j", means: "Molality of species j.", unit: "mol/kg" },
      { sym: "k", means: "Index of a master total.", unit: "-" },
      { sym: "K", means: "Number of master totals of the analysis.", unit: "-" },
    ],
    note: "The page forms the two totals from the molalities of the engine's run and shows that they return the "
      + "totals the case declares.  The engine solves these balances together with the equilibria; the page does not.",
  },
  {
    n: 3,
    title: "Electroneutrality",
    defines: [
      { id: "electroneutrality", name: "Electroneutrality",
        terms: ["electroneutrality", "electroneutral"] },
    ],
    body: "Electroneutrality is the statement that a solution carries no net electric charge: the charge of the "
      + "cations equals the charge of the anions.  A charge imbalance of a macroscopic solution would be an electric "
      + "field of enormous energy, so the condition holds to the accuracy of the molalities, whatever else is uncertain.  "
      + "Written over the species, it is one more equation, with the charge number of each species as the "
      + "coefficient.  The material balances of the totals fix the totals but say nothing about the hydrogen ion; "
      + "electroneutrality is the equation that does, and the engine uses it that way: the pH is not given, it is "
      + "solved.  The page forms the positive and the negative charge from the five molalities and shows that the "
      + "two agree to the digits the engine prints.  The same equation is what is lost when the pH is imposed "
      + "instead of solved, which is the subject of the next chapter of the branch.",
    formula: String.raw`\sum_i z_i\, m_i = 0`,
    where: [
      { sym: "z_i", means: "Charge number of species i, positive for a cation, negative for an anion, zero for a neutral species.", unit: "-" },
      { sym: "m_i", means: "Molality of species i.", unit: "mol/kg" },
      { sym: "i", means: "Index of a species.", unit: "-" },
    ],
    leadsTo: {
      tool: "bjerrum",
      toolLabel: "Speciation",
      stepTitle: "Electroneutrality and the pH",
      body: "That chapter shows what happens to a speciation diagram when the pH is fixed from outside: the charge equation is dropped, and the diagram describes a solution only if something unwritten carries the charge.",
    },
    note: "The charge numbers are those of the species records of the case; "
      + "the engine's own {@residual|residual} of the charge balance is in the table beside the page's sums.",
  },
  {
    n: 4,
    title: "The molality scale and the chemical potential of an ion",
    defines: [
      { id: "molality", name: "Molality",
        terms: ["molality", "molalities", "molal"] },
    ],
    body: "The molality of a species is its amount per kilogram of solvent.  The scale is the natural one for a "
      + "solution whose composition changes by adding solute: the denominator, the mass of water, does not change when "
      + "the salt is added, and it does not depend on the temperature, while the volume of the solution does both.  "
      + "The {@chemical-potential|chemical potential} of an ion on this scale is written from its standard value at a molality of one "
      + "mole per kilogram and from its activity, the molality multiplied by the {@activity-coefficient|activity coefficient} "
      + "and divided by the standard molality.  For a solute at infinite dilution the coefficient is one and the "
      + "activity is the molality; the departure from one is the whole of the non-ideality, and it is large for ions "
      + "because they interact at long range.  The page forms the activity of the sodium ion and of the chloride ion "
      + "from the engine's coefficients and molalities: the activity is smaller than the molality by the "
      + "coefficient, and both are shown.",
    formula: String.raw`\mu_i = \mu_i^{\circ} + R\,T\,\ln a_i \qquad a_i = \frac{\gamma_i\, m_i}{m^{\circ}}`,
    where: [
      { sym: "\\mu_i", means: "Chemical potential of species i on the molality scale.", unit: "J/mol" },
      { sym: "\\mu_i^{\\circ}", means: "Chemical potential of species i in its standard state.", unit: "J/mol" },
      { sym: "R", means: "Gas constant.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "a_i", means: "Activity of species i on the molality scale.", unit: "-" },
      { sym: "\\gamma_i", means: "Activity coefficient of species i on the molality scale.", unit: "-" },
      { sym: "m_i", means: "Molality of species i.", unit: "mol/kg" },
      { sym: "m^{\\circ}", means: "Standard molality, one mole per kilogram.", unit: "mol/kg" },
    ],
    note: "The activity of a species is the product of two numbers of the engine, marked page.  The scale of the "
      + "standard state, and how the engine anchors it for an ion, belong to the chapters on the models.",
  },
  {
    n: 5,
    title: "Ionic strength and the mean activity coefficient",
    defines: [
      { id: "ionic-strength", name: "Ionic strength",
        terms: ["ionic strength"] },
      { id: "mean-ionic-activity-coefficient", name: "Mean ionic activity coefficient",
        terms: ["mean ionic activity coefficient", "mean activity coefficient", "mean ionic activity coefficients", "mean activity coefficients"] },
    ],
    body: "The ionic strength is half the sum of the molality of each ion multiplied by the square of its charge "
      + "number.  It measures how strongly the ions of a solution act on one another, and it is the single "
      + "variable on which the activity coefficient of an ion depends in the simplest theories: an ion of charge two "
      + "weighs four times one of charge one.  Neutral species do not enter.  The page forms it from the five molalities "
      + "of the engine and shows that it agrees with the value the engine prints.  The activity coefficient of a "
      + "single ion cannot be measured, because a solution cannot be made with one kind of ion.  What is measured is "
      + "the mean ionic activity coefficient of a salt, the geometric mean of the coefficients of its ions, weighted "
      + "by how many of each the formula holds.  For sodium chloride it is the square root of the product of the "
      + "two.  A model is needed that gives the coefficient as a function of the ionic strength; which model, and "
      + "where each is accurate, is the subject of the chapter on the electrolyte models, and this chapter does "
      + "not derive any of them.  The engine used here applies one of them, announced in its log, inside the range it states.",
    formula: String.raw`I = \tfrac{1}{2}\sum_i z_i^{2}\, m_i \qquad \gamma_\pm = \left(\gamma_+^{\,\nu_+}\,\gamma_-^{\,\nu_-}\right)^{1/(\nu_+ + \nu_-)}`,
    where: [
      { sym: "I", means: "Ionic strength.", unit: "mol/kg" },
      { sym: "z_i", means: "Charge number of species i.", unit: "-" },
      { sym: "m_i", means: "Molality of species i.", unit: "mol/kg" },
      { sym: "\\gamma_\\pm", means: "Mean ionic activity coefficient of the salt.", unit: "-" },
      { sym: "\\gamma_+", means: "Activity coefficient of the cation.", unit: "-" },
      { sym: "\\gamma_-", means: "Activity coefficient of the anion.", unit: "-" },
      { sym: "\\nu_+", means: "Number of cations in the formula of the salt.", unit: "-" },
      { sym: "\\nu_-", means: "Number of anions in the formula of the salt.", unit: "-" },
    ],
    leadsTo: {
      tool: "electrolyte-models",
      toolLabel: "Electrolyte models",
      stepTitle: "Davies equation",
      body: "That chapter writes the coefficient as a function of the ionic strength, the one the engine applies here, and sets it against measured mean coefficients to show where it fails.",
    },
    note: "The mean coefficient is the page's geometric mean of the two coefficients of the engine; for a symmetric salt "
      + "with the engine's convention the two ions carry the same one, so the mean equals each.",
  },
  {
    n: 6,
    title: "pH as an activity",
    defines: [
      { id: "ph", name: "pH",
        terms: ["pH"], not: ["named PH"] },
    ],
    body: "The pH is the negative decimal logarithm of the activity of the hydrogen ion.  It is an activity, not a "
      + "concentration: a solution that is moved to a higher ionic strength changes its pH without changing the "
      + "amount of hydrogen ion, because the coefficient moves.  The engine's scale is the free hydrogen ion with the "
      + "convention it prints in its log.  The page forms the activity from the molality and the coefficient of the "
      + "run and shows that the pH it gives is the engine's.  A solution of sodium chloride in water is neutral in the "
      + "sense that the salt supplies no acid and no base, and the pH is nearly that of pure water.  It is not "
      + "exactly that: the neutral hydrochloric acid pair takes a little chloride out of the charge balance, so that "
      + "the hydroxide ion exceeds the hydrogen ion by the amount of the pair, and the activity of the hydrogen ion is a "
      + "little below that of the hydroxide ion.  The page forms the difference of the two molalities and shows that it "
      + "is the molality of the pair, which follows from the balance of the chloride total and the balance of charge.",
    formula: String.raw`\mathrm{pH} = -\log_{10} a_{\mathrm{H^+}} = -\log_{10}\!\left(\gamma_{\mathrm{H^+}}\, m_{\mathrm{H^+}} / m^{\circ}\right)`,
    where: [
      { sym: "\\mathrm{pH}", means: "Negative decimal logarithm of the hydrogen ion activity.", unit: "-" },
      { sym: "a_{\\mathrm{H^+}}", means: "Activity of the hydrogen ion.", unit: "-" },
      { sym: "\\gamma_{\\mathrm{H^+}}", means: "Activity coefficient of the hydrogen ion.", unit: "-" },
      { sym: "m_{\\mathrm{H^+}}", means: "Molality of the hydrogen ion.", unit: "mol/kg" },
      { sym: "m^{\\circ}", means: "Standard molality, one mole per kilogram.", unit: "mol/kg" },
    ],
    note: "A pH meter reads a quantity close to this one, defined by calibration against buffers; the page does not "
      + "equate the two.",
  },
  {
    n: 7,
    title: "Where the subject divides",
    body: "A solution of ions has one balance for each total, the balance of charge, a composition "
      + "scale and an activity for each ion.  The next questions are about the coefficient of an ion, the pH when "
      + "other acids and bases are present, the solid that forms and the gases that leave.  The table names where "
      + "each is treated.",
  },
];

export interface IonicVariant { id: string; question: string; answer: string; chapters: readonly import("./registry.js").MethodToolId[]; where: string }

export const IONIC_VARIANTS: readonly IonicVariant[] = [
  { id: "models", question: "A solution above the dilute range",
    answer: "The coefficient of an ion is then given by another model than the one the dilute case uses. A water near 25 °C takes Pitzer, whose dilute end is the simple law used here; another solvent, one concentrated salt or a heat effect takes eNRTL. The chapter on the models sets each against measured mean coefficients.",
    chapters: ["electrolyte-models"], where: "" },
  { id: "weak-acid", question: "A weak acid or base, and the pH as the variable",
    answer: "Each equilibrium adds a species and a law; the pH is imposed or solved, and the distribution of the species against it is drawn.",
    chapters: ["bjerrum"], where: "" },
  { id: "mixed-salts", question: "Two salts in one solution",
    answer: "The mixed solution has interactions between unlike ions that a single-salt coefficient does not hold; they are fitted from solubility.",
    chapters: ["salt-mixing"], where: "" },
  { id: "volatile", question: "Dissolved gases that can leave",
    answer: "The weak electrolytes of a sour-water stripper are in equilibrium with a vapor as well as with their ions.",
    chapters: ["sour-water"], where: "" },
  { id: "solid", question: "A solid that can form",
    answer: "A solubility constant joins the activities of the ions; ion pairs and coefficients are one set of parameters.",
    chapters: ["electrolyte-parameter-sets"], where: "" },
  { id: "temperature", question: "Another temperature",
    answer: "The equilibrium constants and the coefficients both move; the chapter on the temperature reads them against measurement.",
    chapters: ["electrolyte-temperature"], where: "" },
];

export const IONIC_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "dilute-only",
    title: "The case is dilute on purpose",
    body: "The solution is inside the range for which the engine's activity model is stated to be trustworthy, and the "
      + "run raises nothing on the advisory log.  The coefficients of the chapter are what that model gives; no "
      + "measured coefficient of sodium chloride is set beside them here, and the chapter on the models does that.",
  },
  {
    id: "one-salt",
    title: "One salt, one temperature",
    body: "The run is a single salt at one temperature, with the analysis given as totals and the pH solved.  A "
      + "solution with an acid or a base, or with two salts, has more totals and a different shape of the charge "
      + "equation, and is read in the chapters named in the last section.",
  },
  {
    id: "single-ion",
    title: "Single-ion coefficients are a convention",
    body: "The engine reports a coefficient for each ion, and for this symmetric salt the two are equal by the "
      + "convention it prints.  Only the mean of the two is a measurable quantity; the page forms the mean and does not "
      + "read the single values as measurements.",
  },
  {
    id: "no-screen",
    title: "The molalities of the minor species are printed, not independently measured",
    body: "The hydrogen ion, the hydroxide ion and the neutral pair are below three parts in a million of the total, and "
      + "the page reads them from the engine; no measurement of them is set beside the numbers.",
  },
  {
    id: "page-arithmetic",
    title: "Sums, products and logarithms on the page",
    body: "The totals, the charge sums, the ionic strength, the activities, the mean coefficient and the pH formed from "
      + "the activity are the page's arithmetic on the engine's numbers, marked so; they test the engine's numbers "
      + "against the definitions, and nothing more.",
  },
];

export const IONIC_PROBLEM_DATA = {
  strength: { salts: [{ name: "CaCl2", m: 0.020, zc: 2, nc: 1, za: 1, na: 2 }, { name: "NaCl", m: 0.010, zc: 1, nc: 1, za: 1, na: 1 }] },
  neutral: { cations: [{ ion: "Na+", z: 1, m: 0.030 }, { ion: "Ca2+", z: 2, m: 0.010 }], anions: [{ ion: "SO4 2-", z: 2, m: 0.010 }], gapIon: { ion: "Cl-", z: 1 } },
  acid: { m_H: 2.0e-4, gamma_H: 0.85, gamma_Na: 0.80, gamma_Cl: 0.72, grams: 25.0, water_g: 500.0, M: 58.44 },
} as const;

export interface IonicProblem { n: number; title: string; statement: string }
const R = IONIC_PROBLEM_DATA;
export const IONIC_PROBLEMS: readonly IonicProblem[] = [
  {
    n: 1, title: "The ionic strength of a mixture",
    statement: `A solution holds ${R.strength.salts[0]!.m} mol/kg of calcium chloride and ${R.strength.salts[1]!.m} mol/kg of sodium chloride, both fully dissociated.  `
      + "Calculate the molality of each ion and the ionic strength.  Say what the ionic strength would be if the calcium chloride were replaced by the same molality of sodium chloride, and why the two differ.",
  },
  {
    n: 2, title: "The anion that closes the charge",
    statement: `An analysis reports ${R.neutral.cations[0]!.m} mol/kg of sodium ion, ${R.neutral.cations[1]!.m} mol/kg of calcium ion and ${R.neutral.anions[0]!.m} mol/kg of sulfate ion, and states that chloride is the only other anion.  `
      + "Calculate the molality of chloride that makes the solution electroneutral, and say what the answer would mean if it came out negative.",
  },
  {
    n: 3, title: "A molality, a pH and a mean coefficient",
    statement: `${R.acid.grams} g of sodium chloride (${R.acid.M} g/mol) are dissolved in ${R.acid.water_g} g of water; calculate the molality.  `
      + `In another solution the hydrogen ion is at ${R.acid.m_H} mol/kg with an activity coefficient of ${R.acid.gamma_H}: calculate its pH, and the pH that the molality alone would give, and say which one the activity coefficient moves and in which direction.  `
      + `A salt of two univalent ions has single-ion coefficients ${R.acid.gamma_Na} and ${R.acid.gamma_Cl}: calculate its mean ionic activity coefficient.`,
  },
];
