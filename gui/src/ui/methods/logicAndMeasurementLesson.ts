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
  The chapter "What a run proves and what it assumes", as DATA (tool id
  `logic-and-measurement`, last child of the node "How Choupo works"; BACKLOG
  C656, design docs/design/c656-logic-before-the-hammer.md).

  THE TASK, in one sentence: separate what a run guarantees for ANY input (the
  laws, the identities, a certificate) from what it takes as an input that only a
  measurement can supply (an efficiency, a correlation, a pair of parameters), and
  show on one decanter that the first kind never lends its certainty to the second.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  The facts module reads goldens and
  recorded runs; the page's own arithmetic is marked.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const LOGIC_LEAD = "Where logic reaches, the hammer need not.";

export const LOGIC_OPENING = "A run of the engine says two kinds of sentence.  The first kind is true for any input: the mass that "
  + "enters leaves, the atoms of every element are conserved, the entropy made in a unit is not negative.  Each of them is "
  + "checked on every run and written to a file, the \u201claws\u201d, as a verdict.  The second kind is only as good as the "
  + "numbers it was given: an efficiency, a correlation, a pair of interaction parameters, a split of a decanter.  A beginner "
  + "who reads a closed balance as a vote of confidence in the split has lent the first kind\u2019s certainty to the second.  "
  + "This chapter sorts the sentences of one run into the two kinds, shows how far an assumed number moves an answer, shows a "
  + "case in which every balance closes and the answer is wrong in kind, and ends with what only a measurement gives.  "
  + "Each exhibit carries a tag: proves, assumes, hand check or measures.";

export const LOGIC_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One run, five verdicts",
    defines: [
      { id: "law-verdict", name: "Law verdict", terms: ["law verdict", "verdict of the laws"] },
    ],
    body: "Every steady run closes with a file of law verdicts, one row for each law the engine judges: the mass "
      + "balance, the {@element-balance|element balance}, the energy balance, the second law and the {@exergy|exergy} balance.  A row carries the law, a "
      + "severity, the verdict, the value that was measured, the band the value had to stay in and the scope of the check.  "
      + "The table below is that file for a steam cycle, as the engine wrote it.  The verdict of a row is one of "
      + "HOLDS, VIOLATES, NOT_JUDGED or NOT_APPLICABLE, and the last two come with a reason.  One quantity is printed on two "
      + "scales: the mass row gives a closure, out over in, so the band is around one hundred per cent; the element row gives "
      + "the deviation of the worst element, so a value near zero is the good one under the same band.  The verdict column is "
      + "the one to read.  The page restates no verdict: every row is read from a file.",
    leadsTo: {
      tool: "run-log",
      toolLabel: "Run log",
      stepTitle: "Balances and the two end blocks",
      body: "The log prints the two lines that announce these verdicts; the run-log chapter reads the rest of the log.",
    },
  },
  {
    n: 2,
    title: "Mass and elements: what goes in comes out",
    body: "Draw a {@system-boundary|system boundary} around any set of units and the mass that crosses it inward equals the mass "
      + "that crosses it outward, at {@steady-state|steady state}.  The same holds for the atoms of each element, even when a "
      + "reaction turns one species into another.  The {@balance-closure|closure} is the ratio of the two and the engine gates it "
      + "on every run of every shipped case.  No parameter of any model appears in these two lines: change the activity model, "
      + "the correlation or the efficiency and the closures stay where they were.  The card shows them on the decanter that "
      + "step 7 breaks, and the process-formulation chapter shows the two damaged copies in which the closure fails.",
    leadsTo: {
      tool: "process-formulation",
      toolLabel: "Process formulation",
      stepTitle: "Closure of a solved problem",
      body: "That chapter owns the balances and says in one line that a closed balance is not a valid model; this chapter shows it on a case.",
    },
  },
  {
    n: 3,
    title: "Energy and the second law, unit by unit",
    body: "The first law gives a duty to each unit and the second law gives a sign: the {@entropy|entropy} made inside a unit cannot be "
      + "negative.  The engine counts the entropy made per unit and compares it with a tolerance.  The card lists it for the "
      + "four units of the steam cycle: the pump, the boiler, the turbine and the condenser.  A unit that makes entropy shows a "
      + "positive value; a unit that is reversible shows zero, and the condenser of this cycle sits at zero within the tolerance printed "
      + "beside it.  The sign is the law, so every row holds whatever the efficiencies are; the size is not the law, it follows from "
      + "the assumed efficiency of step 4.",
    formula: String.raw`\dot S_\mathrm{gen} \ge 0`,
    where: [
      { sym: "\\dot S_\\mathrm{gen}", means: "{@entropy-generation|Entropy generated} inside a unit per unit time; zero for a reversible unit.", unit: "W/K" },
    ],
    leadsTo: {
      tool: "thermodynamic-system",
      toolLabel: "Thermodynamic system",
      stepTitle: "Entropy balance of a steady flow device: entropy generation",
      body: "That chapter derives the entropy balance of a steady device and the generation term this card reads.",
    },
  },
  {
    n: 4,
    title: "An assumed efficiency",
    defines: [
      { id: "model-assumption", name: "Declared assumption", terms: ["declared assumption"] },
    ],
    body: "A real turbine delivers a fraction of the work of the reversible one.  That fraction, the isentropic efficiency, is "
      + "a declared assumption: no law fixes it, a test bench does.  Logic sets its bounds.  At the value one "
      + "the machine is reversible and gives the most work the inlet and the outlet pressure allow; a value above one would need "
      + "entropy to be destroyed, so the engine stops the run on it, at the input and with its own sentence, before any entropy is counted.  Between the "
      + "bounds every value passes every law.  The slider is the efficiency slider of the steam-cycle chapter, and the table "
      + "beside it holds the ladder.  A guess of seventy per cent where the machine has eighty-five leaves the work about a "
      + "fifth short: that is the one place this chapter quotes the {@design-heuristic|rule of thumb}, and it is the ratio of two runs.",
    formula: String.raw`\dot W = \eta_\mathrm{s}\,\dot W_\mathrm{rev}, \qquad 0 < \eta_\mathrm{s} \le 1`,
    where: [
      { sym: "\\dot W", means: "Shaft work delivered by the turbine.", unit: "kW" },
      { sym: "\\eta_\\mathrm{s}", means: "Isentropic efficiency of the turbine, the assumed number.", unit: "-" },
      { sym: "\\dot W_\\mathrm{rev}", means: "Work of the reversible expansion between the same inlet state and outlet pressure.", unit: "kW" },
    ],
    leadsTo: {
      tool: "rankine-cycle",
      toolLabel: "Electricity from heat: the steam cycle",
      stepTitle: "Three choices of the designer",
      body: "That chapter owns the knob and the cycle around it; this one reads what the knob does to the verdicts.",
    },
  },
  {
    n: 5,
    title: "A correlation",
    body: "A heat exchanger sized by rate needs a film coefficient, and the film coefficient comes from a correlation fitted to "
      + "measurements, two of which differ by some tens of per cent in the {@nusselt-number|Nusselt number}.  The same exchanger, with the same "
      + "geometry, is run twice with the tube side on each.  The change in the correlation is large, the change in the overall "
      + "coefficient is smaller and the change in the duty smaller still, for two reasons that logic gives.  The tube film is one "
      + "of several resistances in series, so the overall coefficient moves by its share of the total.  And the duty depends on the "
      + "coefficient through the {@overall-heat-transfer-coefficient|overall coefficient} and the number of transfer units, on a "
      + "curve whose slope at this operating point is below one.  The trick nobody tells: ask how much of the answer the uncertain "
      + "number controls before asking how uncertain it is.",
    formula: String.raw`\frac{1}{U} = R_\mathrm{i} + R_\mathrm{w} + R_\mathrm{o}, \qquad \alpha = \frac{\mathrm{d}\ln \dot Q}{\mathrm{d}\ln U}`,
    where: [
      { sym: "U", means: "Overall heat-transfer coefficient.", unit: "W/(m2 K)" },
      { sym: "R_\\mathrm{i}", means: "Resistance of the tube-side film, per unit of area.", unit: "m2 K/W" },
      { sym: "R_\\mathrm{w}", means: "Resistance of the tube wall.", unit: "m2 K/W" },
      { sym: "R_\\mathrm{o}", means: "Resistance of the shell-side film.", unit: "m2 K/W" },
      { sym: "\\alpha", means: "Attenuation: the relative change of the duty per relative change of the overall coefficient.", unit: "-" },
      { sym: "\\dot Q", means: "Duty of the exchanger.", unit: "kW" },
    ],
    leadsTo: {
      tool: "heat-between-two-streams",
      toolLabel: "Heat between two streams",
      stepTitle: "Overall coefficient: resistances in series",
      body: "That chapter derives the series of resistances and the effectiveness curve this step reads on two runs.",
    },
  },
  {
    n: 6,
    title: "A verdict has three values",
    body: "A green mark that means \u201cnot looked at\u201d is the failure this column of the file exists to prevent.  The engine "
      + "writes NOT_JUDGED when a law could not be judged on a run and gives the reason in the next column; it writes "
      + "NOT_APPLICABLE when the law means nothing for the case.  The card gathers the three words where each appeared in this "
      + "chapter: the energy row of the decanter, whose units declare no duty, the mass row of the closed steam cycle, whose "
      + "boundary takes in nothing, and the five rows of a run stopped at its input.  A row of NOT_JUDGED is an answer: it says "
      + "which question was not asked.",
    leadsTo: {
      tool: "run-log",
      toolLabel: "Run log",
      stepTitle: "Convergence verdict",
      body: "That chapter reads the verdict of a run, the other verdict a beginner meets beside the verdicts of the laws.",
    },
  },
  {
    n: 7,
    title: "Where the band breaks: the number of phases",
    body: "One decanter, one feed of water and butanol at one temperature, run with parameters of different strength.  The cited "
      + "pair of the case, a catalogue pair and a group-contribution model agree on the butanol-rich product within a few per cent, "
      + "which is the agreement of three independent sources and not yet an accuracy.  Then the same interaction pair is scaled "
      + "down on purpose, as a damaged record kept in cases named for it, and the product moves far more than the scale does, "
      + "until at half the strength the second liquid is gone.  Every one of those runs closes its mass balance at one hundred "
      + "per cent, and the single liquid of the last is certified stable \u201cfor the model and parameters as stored\u201d.  The "
      + "mathematics is proven, and the mixture has two liquids.  The band did not widen: the answer changed in kind.  "
      + "The {@phase-rule|phase rule}, counted by the page, says what the two answers are: two components in two liquid phases "
      + "leave the compositions fixed at a given temperature and pressure; in one phase they stay free.  The "
      + "{@tangent-plane-distance|tangent-plane distance} the engine prints is the proof's own number: its minimum crosses zero "
      + "between the last two rows, and the certificate's tolerance is read from each run.",
    leadsTo: {
      tool: "how-many-phases",
      toolLabel: "Phase stability and the tangent plane",
      stepTitle: "Stability test of the engine",
      body: "That chapter owns the certificate and its scope, as stored; this step supplies the damaged pair that shows the scope.",
    },
  },
  {
    n: 8,
    title: "Where the band breaks: near the critical point",
    body: "Far from the {@critical-point|critical point} the choice of an {@equation-of-state|equation of state} is a detail: "
      + "three of them give the volume of steam at low pressure within a small fraction of a per cent of one another.  Near the "
      + "critical point the choice is the answer.  At a state of water just above the critical temperature and near the critical "
      + "pressure the volumes of the three equations spread by a factor of about two, two of them return one root and the third "
      + "returns two, a liquid and a vapor, where the fluid has one phase and the reference equation finds one density.  "
      + "The molar mass the run prints turns each volume into a density, so the card also gives how far each equation is "
      + "from the reference, in per cent: a fraction of one per cent at low pressure, and tens of per cent near the "
      + "critical point, with the two roots of the third equation on opposite sides.  The page tags this exhibit "
      + "assumes: three models against a fourth equation, which was fitted to measurements, and no measurement here.",
    leadsTo: {
      tool: "pure-fluid-states",
      toolLabel: "States of a pure fluid",
      stepTitle: "Outside the dome, and which pair of variables names a state",
      body: "That chapter owns the critical point of a pure fluid; this step shows what the choice of an equation does near it.",
    },
  },
  {
    n: 9,
    title: "Where the band breaks: an electrolyte outside its range",
    body: "A simple law for the activity of ions, the Davies law, is built for dilute solutions.  Inside its range it follows the "
      + "{@pitzer-equations|Pitzer model}, which is itself held to the measurements of Hamer and Wu, to a few parts in a hundred; six units of {@molality|molality} "
      + "further, in a brine, it is a factor of several away, and the run still closes its charge and its mass.  The engine says "
      + "so in its own words, in an advisory printed when the case reads the simple law: the activity is indicative beyond the "
      + "range.  The advisory is the warning; the closure is not.  The table reads the same brines on both models; Pitzer-HMW is "
      + "a model, and the measured rows behind it are the last card of the table.  {@ionic-strength|Ionic strength} sets the range.",
    leadsTo: {
      tool: "electrolyte-models",
      toolLabel: "Activity models for aqueous electrolytes",
      stepTitle: "Comparison with measured tables",
      body: "That chapter puts the models side by side and says what each is held to.",
    },
  },
  {
    n: 10,
    title: "What only a measurement gives",
    defines: [
      { id: "validation-anchor", name: "Validation anchor", terms: ["anchor row"] },
    ],
    body: "Logic proves what it can, and one number per family of models is then taken from a laboratory or a plant.  In the "
      + "engine that number is an anchor row of a case\u2019s golden file.  The two kinds on this card must "
      + "not be read alike.  The steam cycle\u2019s anchor rows are a hand calculation with the steam tables: a check of the engine "
      + "against logic, tagged hand check.  The butane splitter\u2019s anchor rows are the plant\u2019s own {@purity|purities}, a measurement, "
      + "and the engine sits a fraction of a per cent from them.  A golden row without the word anchor pins what a run prints: "
      + "\u201cunchanged\u201d, not \u201cright\u201d.  The count of cases that carry an anchor row is generated from the tree, and "
      + "it is not a count of measured cases.",
  },
  {
    n: 11,
    title: "Reading a result, in order",
    body: "Four questions asked of any run, in order.  Which laws were judged, and which were not?  Which inputs are assumptions, "
      + "and what bound does logic put on each?  How much of the answer does each one control?  Which number was ever measured?  "
      + "The card hides each exhibit until the question is answered.  Three tricks nobody tells close the page: a closed balance "
      + "says nothing about a parameter; an error shrinks or explodes on its way to the answer, so two numbers from two runs "
      + "tell more than a guessed percentage; and \u201cnot judged\u201d is an answer.",
  },
];

export const LOGIC_LIMITS: readonly LessonLimit[] = [
  { id: "damaged", title: "The scaled pairs are damaged on purpose", body: "The four cases of reduced strength carry an interaction pair whose coefficients were multiplied by a scale; the origin word of the record is assumed and its method line says so.  They are the only shipped cases whose parameters are wrong by design, and their names say it." },
  { id: "agreement", title: "Agreement is not accuracy", body: "The three models that agree on the butanol-rich product are not held to a measured {@tie-line|tie line} in this case; the page claims agreement, not accuracy." },
  { id: "phase-rule", title: "The phase rule is a count made by the page", body: "The laws file judges five laws.  The phase rule is counted on the page for the two answers of step 7 and read from no verdict of the engine." },
  { id: "alarm", title: "Second law and energy are alarms", body: "A violation of the second law or of the energy balance is reported and the run continues; mass and elements are the gross checks.  An efficiency above one stops the run at the input, before any entropy is counted." },
  { id: "recorded", title: "Most runs are recorded", body: "The ladder, the damaged pairs and the other models are native runs written once into a table; the slider of step 4 and the laws it shows are a live run in the browser." },
  { id: "two-scales", title: "Two scales in one file", body: "The element row prints a deviation under a band written as a closure; the page explains it once, in step 1." },
  { id: "reference-density", title: "A reference equation is not a measurement", body: "Step 8 compares three equations with the reference equation of water at two states.  The percentages are the page's arithmetic on the volumes, the molar mass and the reference density of one run; they say nothing about other states or other substances." },
  { id: "model-held", title: "Pitzer-HMW is a model", body: "Step 9 compares a simple law with a model that is itself held to measured coefficients; the comparison is between two models, and the measurement is the third card." },
  { id: "decanter-scope", title: "One decanter at one temperature", body: "The scaled pair is one pair in one case; its numbers are not a general sensitivity of any decanter." },
];
