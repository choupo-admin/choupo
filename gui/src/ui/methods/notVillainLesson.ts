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
  The chapter "Distillation is not the villain", as DATA (tool id
  `distillation-not-the-villain`; BACKLOG C759).

  THE TASK, in one sentence: show what the distillation itself destroys of the
  exergy it is given, where the rest of it goes, what a heat pump takes out of
  the step that destroys most, and what the engine cannot yet do for this case.

  THE CHAPTER DEFINES NOTHING; no result number is typed in the prose.  Every
  number is read from the generated table (notVillainTable.json, written from
  the goldens of column14 and column44 and from column44's README ledger) by
  notVillainFacts.ts and drawn in a card.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const NOT_VILLAIN_OPENING = "A distillation column is accused of wasting energy: it burns steam at the bottom and throws the heat "
  + "away at the top.  Is the column the culprit?  The chapter takes one measured industrial splitter and its twin with a "
  + "heat pump, reads the engine's second-law ledger of both, and asks where the exergy of the purchased steam is destroyed: "
  + "in the column, or earlier.  It then shows what the heat pump takes out, why this separation suits it, how the "
  + "coefficient of performance compares with the published ones, and names the three things the engine cannot yet do "
  + "for this case, so the numbers are read with their limits.";

export const NOT_VILLAIN_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What the column itself destroys",
    body: "The second-law ledger charges each unit with the exergy it destroys.  For the conventional column the card gives the "
      + "reboiler and condenser duties, the exergy the column destroys, that destruction as a share of the reboiler heat, the "
      + "ledger efficiency, and the least work the engine says the separation needs.  The column destroys about a tenth of "
      + "the heat it is given, counted as exergy: it is a small destroyer next to what the card shows in step 2.",
    leadsTo: { tool: "what-is-exergy", toolLabel: "Exergy", stepTitle: "Exergy destruction",
      body: "That chapter defines the exergy of a heat and of a stream, what an irreversibility destroys and the second-law efficiency used here." },
  },
  {
    n: 2,
    title: "The drop the ledger does not see",
    body: "The steam that heats the reboiler condenses at one temperature and the reboiler boils at a lower one.  Heat falling "
      + "across that gap destroys exergy, but the steam is a utility and not a unit, so the engine's per-unit ledger does not "
      + "charge it.  The card gives the loss by hand from the two temperatures, before and after the {@heat-pump|heat pump}: it is larger "
      + "than the whole column's.  This is where the purchase of grade is wasted.",
    leadsTo: { tool: "utilities-heat-quality", toolLabel: "Utilities", stepTitle: "Carnot factor of heat",
      body: "That chapter gives the exergy of a heat at each temperature, which is what the steam gives up in the drop." },
  },
  {
    n: 3,
    title: "The heat pump: what the loop moves",
    body: "In the twin, the overhead vapour is compressed until it condenses in the reboiler coil, hotter than the reboiler "
      + "boils; the condensate is let down and {@subcooling|subcooled} to the reflux temperature.  The card gives the duty "
      + "the coil delivers, the work of the compressor, the duty left to the subcooler, the steam trim that remains, and the "
      + "fraction of the reboiler the loop covers.  The loop's first law agrees with the column's own condenser: "
      + "{@balance-closure|the balance closes}.",
    leadsTo: { tool: "compressor-choice", toolLabel: "Compressor choice", stepTitle: "Duty: inlet volume flow, pressure ratio and head",
      body: "That chapter gives the volume flow, pressure ratio and head that fix the machine of the loop." },
  },
  {
    n: 4,
    title: "Why a close-boiling split suits a heat pump",
    body: "A heat pump lifts heat from the temperature of the overhead to that of the bottoms; its work grows with the lift.  A "
      + "separation of two {@relative-volatility|close-boiling} isomers has top and bottom only a few kelvin apart, so the "
      + "lift is small, the pressure ratio is modest and the heat moved per unit of work (the {@coefficient-of-performance|coefficient of performance}, "
      + "COP) is high.  The card gives the two temperatures, their difference, the lift the compressor makes, the ratio and the COP.",
    leadsTo: { tool: "heat-pump-cycle", toolLabel: "How a heat pump works", stepTitle: "The best a machine could do: the Carnot bound",
      body: "That chapter gives the work a heat pump needs for a given lift and the coefficient of performance it implies." },
    formula: String.raw`\mathrm{COP} = \frac{Q_\mathrm{coil}}{W_\mathrm{shaft}}`,
    where: [
      { sym: "\\mathrm{COP}", means: "Heat delivered in the reboiler coil per unit of compressor shaft work; the page's ratio of two engine numbers.", unit: "-" },
      { sym: "Q_\\mathrm{coil}", means: "Duty of the reboiler coil, the condensing overhead vapour.", unit: "kW" },
      { sym: "W_\\mathrm{shaft}", means: "Shaft work of the compressor at its declared isentropic efficiency.", unit: "kW" },
    ],
  },
  {
    n: 5,
    title: "The COP against the published ones",
    body: "A review of heat-pump distillation lists COPs for close-boiling splits, among them the butane pair.  The case's README "
      + "quotes them; the card sets the engine's COP beside the published range and the saving beside the published saving.  "
      + "The engine's COP is higher: it is the coil duty over the isentropic work at an assumed efficiency, with an assumed "
      + "approach and no driver or exchanger losses, while the published figures belong to designs with their own "
      + "definitions of lift.  The two agree in kind and not in number; the comparison is not an anchor, and the primary "
      + "energy of the paper's own cases differs among themselves more than ours differs from them.",
    leadsTo: { tool: "pinch-composite", toolLabel: "Pinch", stepTitle: "Minimum utility targets",
      body: "That chapter finds the heat a network must buy, against which a heat pump's saving is judged." },
  },
  {
    n: 6,
    title: "Before and after, in energy and in exergy",
    body: "Counting the steam at its boiler efficiency and the electricity at its conversion efficiency gives the primary "
      + "energy bought; counting the steam at its exergy and the work at face value gives the exergy bought.  The card gives "
      + "both before and after, and the second-law efficiency: the least work of separation over the exergy bought.  "
      + "The engine's own summary row of the twin divides by the shaft work only and ignores the steam trim; the page's "
      + "figure counts both.",
    leadsTo: { tool: "what-is-exergy", toolLabel: "Exergy", stepTitle: "Second-law efficiency",
      body: "That chapter defines the efficiency this step reports and says what it leaves out." },
  },
  {
    n: 7,
    title: "The ledger of the loop",
    body: "The heat pump adds units, and each destroys exergy: the compressor, the coil, the valve and the subcooler.  The card "
      + "gives each, as the engine's ledger prints them, and their sum against the column's.  One of them is negative.  "
      + "A negative destruction is impossible; the engine prints it and the chapter shows it, with its cause named in step 8.",
    leadsTo: { tool: "what-is-exergy", toolLabel: "Exergy", stepTitle: "Exergy destruction",
      body: "That chapter explains why a destruction can never be below zero." },
  },
  {
    n: 8,
    title: "What the engine cannot do yet: three defects",
    body: "The case is honest about three limits, quoted as the case states them in the card.  They change how the numbers "
      + "above are read, and the card says how.",
    leadsTo: { tool: "column-system", toolLabel: "The column as a system", stepTitle: "Products and the overall balances",
      body: "That chapter names what a column publishes, which is what the first defect is about." },
  },
  {
    n: 9,
    title: "Against a membrane or any other separation",
    body: "Any separation of this feed into these two products needs at least the least work of separation the engine "
      + "reports, whatever the device.  A membrane or an adsorption unit would be judged on the same two lines: the exergy it "
      + "buys (heat, work, or both) against that floor, and the exergy it destroys in its own {@driving-force|driving force}.  The "
      + "page does not compute them: no such case is run here, and a number typed for it would be invented.  What the "
      + "comparison needs is the same ledger on a flowsheet of the alternative with its purchases at their own exergy.",
    leadsTo: { tool: "what-is-exergy", toolLabel: "Exergy", stepTitle: "Second-law efficiency",
      body: "That chapter gives the efficiency a fair comparison between separations uses." },
  },
];

export const NOT_VILLAIN_QUIZ: readonly QuizQuestion[] = [
  { id: "villain", q: "In the engine's ledger of the conventional splitter, what share of the reboiler heat does the column destroy as exergy?", steps: [1],
    options: ["About a tenth: the column is a small destroyer", "Almost all of it", "About half of it", "None: a column is reversible"],
    correct: 0,
    feedback: "The ledger charges the column about a tenth of the heat it receives; the larger loss is the fall of the steam from its condensing temperature to the reboiler's." },
  { id: "unseen-loss", q: "Why does the engine's per-unit ledger not show the loss of the steam in the reboiler?", steps: [2, 8],
    options: ["The steam is a utility, not a unit, so no unit is charged with it", "The loss is zero", "The reboiler is reversible", "The steam is at the reboiler's temperature"],
    correct: 0,
    feedback: "The ledger sums over units; a utility is not a unit, so its temperature gap is computed by hand on the page." },
  { id: "small-lift", q: "Why does a close-boiling split give a high COP?", steps: [4],
    options: ["Top and bottom are close in temperature, so the lift and the work are small", "The compressor is more efficient", "The reflux is larger", "The feed is colder"],
    correct: 0,
    feedback: "The work of a heat pump grows with the temperature lift, and the lift here is set by the few kelvin between the ends of the column." },
  { id: "not-anchor", q: "The engine's COP is above the published range.  What does the chapter conclude?", steps: [5],
    options: ["The comparison is of kind, not of number: the definitions of lift and the losses differ", "The engine is wrong", "The published figures are wrong", "The compressor efficiency must be one"],
    correct: 0,
    feedback: "The engine's COP counts the coil duty over the isentropic work at an assumed efficiency, with no driver or exchanger losses; it is a comparison and not an anchor." },
  { id: "negative-destruction", q: "One unit of the heat-pump loop shows a negative destroyed exergy.  What is it?", steps: [7, 8],
    options: ["An engine defect, named and not hidden: the entropy of the condensing mixture is slightly too large for its enthalpy", "A real gain of exergy", "A rounding of the table", "The effect of the steam trim"],
    correct: 0,
    feedback: "Destruction cannot be negative; the case reports the value and states the cause the engine's package gives, a bound for the ledger and not a finding about the process." },
];

export const NOT_VILLAIN_LIMITS: readonly { id: string; title: string; body: string }[] = [
  { id: "runs", title: "Runs of the chapter",
    body: "Every number is read from a table written from the tracked files of two cases, the measured splitter and its twin with a "
      + "heat pump.  The twin runs the 13-second column, so the page does not run it.  The golden rows are held by the suite; the second-law ledger "
      + "and the before-and-after table are the numbers of the engine's own exergy report as the twin's README transcribes them, "
      + "and are not golden rows." },
  { id: "arithmetic", title: "Arithmetic of the page",
    body: "The page forms the steam trim as the reboiler duty less the coil duty, the COP, the coverage, the primary energy with the cited "
      + "efficiencies, the exergy bought with the steam's exergy factor, and the second-law efficiency.  Each is held equal to the README's figure by the test." },
  { id: "assumed", title: "What the case assumes",
    body: "The compressor's isentropic efficiency (0.75) and the approach between coil and reboiler (5 K) are assumptions of the case, not in the "
      + "cited review.  The boiler efficiency and the electricity conversion are cited from it." },
  { id: "lower-bound", title: "The ledger is a lower bound",
    body: "The engine takes each heat at the stream temperature that favours the unit, so every destruction it prints is a lower bound." },
  { id: "no-alternative", title: "No membrane case is run",
    body: "The comparison with a membrane or another separation is a statement of what it needs, not a computed number." },
];
