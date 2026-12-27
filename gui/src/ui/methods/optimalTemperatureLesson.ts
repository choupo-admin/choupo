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
  optimalTemperatureLesson -- the text of the chapter `optimal-temperature`
  (BACKLOG C523): the temperature program of A -> B -> C in a tube cut into n
  pieces, and how to read an optimizer's verdict.  The steps quote the
  specification of the case; every result comes from optimalTemperatureFacts.ts.
  tests/optimalTemperature.test.ts holds the words (which way a program falls,
  which rule convicts which answer) to the recorded runs.
\*---------------------------------------------------------------------------*/

import {
  EQUAL, GAINS, GAIN_LIMIT, LIMIT, LOOSE, ORDERS, SHIFT, SHIFT_PIECES, SHORT_BEST, STUCK, answer, best, f, family, g, pct, singleAt,
} from "./optimalTemperatureFacts.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const PROGRAM_TITLE = "Temperature program: hot first, then cool";

export const PROGRAM_OPENING = "A cook sears the meat on a hot pan and then lets it finish on a low flame.  One setting for the whole job would do worse.  Some reactors ask for the same treatment.  In a tube, A turns into B, which is the product, and "
  + `B goes on to C, which is waste.  Which temperatures along the tube give the most B?  The prize is small: about ${g(GAIN_LIMIT, 1)} % more B than the best single temperature.  This chapter is therefore about two other things.  Why does the best program have the shape it has?  `
  + "And when an optimizer prints that it has converged, how can its answer be tested?";

export const PROGRAM_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One temperature for the whole tube",
    body: "Liquid A enters a tube of 5 L at 1 kmol/h.  Two reactions follow each other: A turns into B, and B turns into C.  The tube is a {@plug-flow-reactor|plug-flow reactor}.  Each slice of liquid travels through it in about three minutes and mixes with no other slice.\n\n"
      + "How much B leaves per mole of A fed?  That number is the {@yield|yield}.  If the tube is too cold, most of the A comes out as it went in.  If it is too hot, almost all the B has gone on to C.  Somewhere between the two there is a best temperature.\n\nThe figure shows it.  Follow the curves from left to right: A falls, C rises, and B has a peak between them.  "
      + "The peak also shows what one temperature cannot do.  Even there, some A leaves unreacted and some B has already become C.  Could a second temperature make both losses smaller?\n\nThe three species are synthetic: invented isomers with equal molar masses and no heat of reaction, so that temperature acts on the two rates and on little else.",
    formula: String.raw`\begin{gathered}\frac{\mathrm{d}F_\mathrm{A}}{\mathrm{d}V} = -k_1 c_\mathrm{A} \qquad \frac{\mathrm{d}F_\mathrm{B}}{\mathrm{d}V} = k_1 c_\mathrm{A} - k_2 c_\mathrm{B} \\ J = \frac{F_\mathrm{B}(V_\mathrm{R})}{F_\mathrm{A}(0)}\end{gathered}`,
    where: [
      { sym: "F_\\mathrm{A}, F_\\mathrm{B}", means: "Molar flows of A and of B along the tube.", unit: "mol/s" },
      { sym: "V", means: "Volume of tube between the entrance and the slice.", unit: "m3" },
      { sym: "k_1", means: "Rate constant of A → B.", unit: "1/s" },
      { sym: "k_2", means: "Rate constant of B → C.", unit: "1/s" },
      { sym: "c_\\mathrm{A}, c_\\mathrm{B}", means: "Concentrations of A and of B in the slice.", unit: "mol/m3" },
      { sym: "J", means: "Yield: B that leaves per mole of A that enters.  The chapter prints it per 100 mol of A.", unit: "mol/mol" },
      { sym: "V_\\mathrm{R}", means: "Volume of the whole tube.", unit: "m3" },
    ],
    leadsTo: { tool: "reactor-balances", toolLabel: "Mole and energy balances", stepTitle: "Plug-flow reactor",
      body: "That section derives the balance of a slice of tube." },
  },
  {
    n: 2,
    title: "Fast or clean",
    body: "Heat speeds up both reactions, but not equally.  In the {@arrhenius-law|Arrhenius} law the reaction with the larger activation energy gains more, and here that is the second one, which destroys B.  A hot tube is fast and wasteful.  A cold tube is clean and slow.\n\n"
      + "How wasteful?  Take one slice of liquid.  While one mole of A reacts in it, some B is lost to C.  The loss is larger when much B is already there.  The symbol φ is the part of that mole that is kept as B.\n\nThe entrance holds only A, and no B can be lost.  There φ is one at every temperature, only speed counts, and the slice should be hot.  "
      + "Near the exit much B is present and little A is left.  A hot slice there burns more B than it makes, so it should be cool.\n\nThe figure draws φ against temperature for three mixtures.  Compare where the curves start to fall, and look for the point where the lowest one crosses zero.  Beyond it the slice destroys B.  "
      + "This is the whole reason for a temperature that falls along the tube, and it needed no optimizer.",
    derivation: [
      { step: "In a slice the net gain of B is what the first reaction makes minus what the second destroys.", eq: String.raw`\mathrm{d}F_\mathrm{B} = (k_1 c_\mathrm{A} - k_2 c_\mathrm{B})\,\mathrm{d}V` },
      { step: "The A that disappears in the same slice.", eq: String.raw`-\mathrm{d}F_\mathrm{A} = k_1 c_\mathrm{A}\,\mathrm{d}V` },
      { step: "One divided by the other.", eq: String.raw`\frac{\mathrm{d}F_\mathrm{B}}{-\mathrm{d}F_\mathrm{A}} = 1 - \frac{k_2}{k_1}\,\frac{c_\mathrm{B}}{c_\mathrm{A}}` },
    ],
    formula: String.raw`\begin{gathered}\varphi = 1 - \frac{k_2}{k_1}\,\frac{c_\mathrm{B}}{c_\mathrm{A}} \\ k_i(T) = k_{i,0} \exp\!\left[-\frac{E_{a,i}}{R}\left(\frac{1}{T} - \frac{1}{T_0}\right)\right]\end{gathered}`,
    where: [
      { sym: "\\varphi", means: "Part of the A reacting now that is kept as B.  Negative when the slice loses B.", unit: "mol/mol" },
      { sym: "k_i", means: "Rate constant of reaction i, 1 for A → B and 2 for B → C.", unit: "1/s" },
      { sym: "k_{i,0}", means: "The same constant at the reference temperature.", unit: "1/s" },
      { sym: "E_{a,i}", means: "Activation energy of reaction i, written E₁ and E₂ in the figures.", unit: "J/mol" },
      { sym: "R", means: "Gas constant, 8.314.", unit: "J/(mol K)" },
      { sym: "T", means: "Temperature of the slice.", unit: "K" },
      { sym: "T_0", means: "Reference temperature, 350 K.", unit: "K" },
    ],
    leadsTo: { tool: "how-do-we-know-k", toolLabel: "Measurement of rate constants", stepTitle: "Temperature dependence: the modified Arrhenius law",
      body: "That section shows where an activation energy comes from." },
  },
  {
    n: 3,
    title: "One temperature per piece",
    defines: [{ id: "temperature-program", name: "Temperature program", terms: ["temperature program", "temperature programs"] }],
    body: "How does a tube get a temperature that changes along it?  Here it is cut into pieces of equal volume.  An exchanger before each piece brings the liquid to the temperature chosen for it, and the piece keeps that temperature.  The list of the piece temperatures, from entrance to exit, is the temperature program of the tube.\n\n"
      + "The first figure draws the train with three pieces.  The engine runs it as a flowsheet and returns the yield.  An optimizer then moves the temperatures, between 300 and 400 K, until the yield stops growing.\n\nThe second figure shows the best programs found.  Choose the number of pieces and compare the staircases.  All of them fall.  With more pieces the first step climbs, because the first piece becomes shorter and "
      + "holds less B.  The last step hardly moves.  Section 2 said why: hot where the liquid is still A, cool where it holds much B.\n\nThe third figure follows one slice through the tube.  Compare the two lines for B: the program is ahead almost from the start.",
    formula: String.raw`\begin{gathered}\max_{T_1, \ldots, T_n} J(T_1, \ldots, T_n) \\ T_\mathrm{min} \le T_i \le T_\mathrm{max}\end{gathered}`,
    where: [
      { sym: "n", means: "Number of pieces.", unit: "-" },
      { sym: "T_1, T_i, T_n", means: "Temperatures of the first piece, of piece i and of the last piece, counted from the entrance.", unit: "K" },
      { sym: "J", means: "Yield of B, returned by one run of the train.", unit: "mol/mol" },
      { sym: "T_\\mathrm{min}, T_\\mathrm{max}", means: "Lowest and highest temperature allowed, 300 and 400 K.", unit: "K" },
    ],
    leadsTo: { tool: "optimizers", toolLabel: "Optimization of a flowsheet", stepTitle: "Nelder-Mead simplex method",
      body: "That section shows how the search used here chooses its next trial." },
  },
  {
    n: 4,
    title: "More pieces help, if the old program fits in the new one",
    body: "A program of two pieces can be written as a program of four: each temperature is used twice.  The best program of four pieces therefore cannot give less than the best of two.  In the same way ten pieces cannot do worse than five, or than one.\n\n"
      + "Three and ten are different.  Ten equal pieces cannot copy three equal pieces, because the cuts fall in other places.  The nesting rule holds when the smaller number divides the larger one.  It looks like a small remark.  In section 6 it becomes a judge.\n\n"
      + "The figure joins the numbers that divide one another in two chains.  Read it from the left.  Two pieces already take almost half of the prize.  After that each doubling closes about half of the gap that is left.  The dashed line is the yield of a program with very many pieces, extrapolated on this page from the points for ten and twenty.",
    formula: String.raw`J^*_n \ge J^*_d \qquad \text{when } d \text{ divides } n`,
    where: [
      { sym: "J^*_n", means: "Yield of the best program with n pieces.", unit: "mol/mol" },
      { sym: "J^*_d", means: "Yield of the best program with d pieces.", unit: "mol/mol" },
      { sym: "d", means: "A number of pieces that divides n, such as 5 for n = 10.", unit: "-" },
      { sym: "n", means: "Number of pieces of the finer program.", unit: "-" },
    ],
  },
  {
    n: 5,
    title: "What the search costs",
    body: "The optimizer knows nothing of rate constants.  It proposes a list of temperatures, the simulator runs the train, and one number comes back.  The cost of the search is the number of runs.\n\n"
      + "Three methods solved the same problems from the same start, all pieces at 350 K.  Nelder-Mead keeps n + 1 programs and moves away from the worst.  Sequential quadratic programming (SQP) needs the slope of the yield along every temperature, and it measures each slope with two runs.  The interior-point method also uses slopes and stays inside the bounds.\n\n"
      + "All three find the same yields.  The vertical axis of the figure goes in powers of ten, so a straight climb is a fast one.  Nelder-Mead, which uses no slopes, climbs fastest of all.  When the interior-point method converges, it needs the fewest runs of the three.  The open marks are runs in which the interior-point method had the right program and still did not certify it.  The next section asks what such words are worth.",
    leadsTo: { tool: "interior-point", toolLabel: "Interior-point method", stepTitle: "Barrier problem and central path",
      body: "That section shows how the third method stays away from the bounds." },
  },
  {
    n: 6,
    title: "Can the answer be trusted?",
    body: "An optimizer ends with a word, such as converged.  The word describes the search.  It says that the search met its own {@convergence-criterion|tolerance}: its last trials had become almost equal.  Trials can become almost equal in the wrong place.\n\n"
      + "In a real problem the right answer is unknown.  How can a wrong one be caught?  Three tests use nothing but the answers themselves.\n\n"
      + "The first is the nesting rule of section 4.  If the same optimizer reports less for twenty pieces than for ten, the search with twenty stopped too early.\n\n"
      + "The second is the cheapest case.  Ten pieces at one temperature are one piece.  A program that gives less than the best single temperature is wrong, whatever word stands beside it.\n\n"
      + "The third is the reason of section 2.  Each piece should be cooler than the one before it.  Nothing in that reason asks for a cold piece between two warm ones.  One more run, with that piece a little warmer, settles the question.\n\n"
      + "The tests convict and never acquit.  An answer that passes all three may still be short of the best one.  The remedy has two parts.  Start again from the best program with fewer pieces, each temperature written twice: the search then begins at the yield of the coarser program and cannot end below it.  And ask for a tighter tolerance, so that it does not stop too early.",
    formula: String.raw`\begin{gathered}J_n < J_d \;\text{ with } d \text{ dividing } n \\ \Rightarrow\quad J_n < J^*_n\end{gathered}`,
    where: [
      { sym: "J_n, J_d", means: "Yields that the optimizer reported for n and for d pieces.", unit: "mol/mol" },
      { sym: "J^*_n", means: "Yield of the truly best program with n pieces.", unit: "mol/mol" },
      { sym: "d", means: "A number of pieces that divides n.", unit: "-" },
      { sym: "n", means: "Number of pieces of the finer program.", unit: "-" },
    ],
    note: "In the engine: Nelder-Mead moves a trial that leaves the allowed range back to the nearest bound, and it stops when its trials are close together or when their yields are.  Several trials pushed onto the same bound become equal in that temperature, and the search can no longer move it.  Since 26 December 2026 the engine then tries one temperature at a time from its answer, and starts again where a step pays.",
    leadsTo: { tool: "global-optimisation", toolLabel: "Local optima and a bound", stepTitle: "Two starts, two certified answers",
      body: "That section treats the harder case, where two different answers are both true {@local-optimum|local optima}." },
  },
  {
    n: 7,
    title: "When the activation energies change places",
    body: "So far the second reaction had the larger activation energy.  What if the two are equal?  Heat then speeds up both by the same factor, and a hotter piece does exactly what a longer piece would do.  Many programs give the same yield, and the start of the search decides which of them the optimizer returns.\n\n"
      + "What if the first reaction has the larger one?  Now a hot tube is both fast and clean, and the highest temperature everywhere looks like the answer.  In a short tube it is.  The tube of this chapter is too long for that: hot liquid would have time to burn its B.  The optimizer then finds a strange program.  "
      + "Most of the tube stays at the lowest temperature allowed, where almost nothing happens, and only the last piece is hot.\n\nWhy is the hot piece the last one?  Before it the liquid is still A, and waiting does no harm, because only B can be lost.  After it the liquid holds B, and waiting costs.\n\n"
      + "Such an answer is a message about the design.  A program that keeps most of the reactor idle says that the reactor is too large, or the flow too small.  The control goes through five ratios of the activation energies.  Compare each staircase with the thin gray one, the program of the earlier sections, and watch it turn over.",
    formula: String.raw`J_\mathrm{max} = \left(\frac{k_1}{k_2}\right)^{\frac{k_2}{k_2 - k_1}}`,
    where: [
      { sym: "J_\\mathrm{max}", means: "Highest yield that one temperature can give, reached when the liquid leaves at the best moment.", unit: "mol/mol" },
      { sym: "k_1", means: "Rate constant of A → B at that temperature.", unit: "1/s" },
      { sym: "k_2", means: "Rate constant of B → C at that temperature.", unit: "1/s" },
    ],
  },
  {
    n: 8,
    title: "The same shape for another reason",
    body: "Take one reaction only, carbon monoxide with steam to carbon dioxide and hydrogen.  Nothing destroys the product, and still the best program falls.\n\nThe reaction is reversible and gives off heat.  Its {@equilibrium-constant|equilibrium constant} falls on heating, by the {@vant-hoff-equation|van 't Hoff} equation.  A hot tube is fast, but equilibrium stops it early.  A cold tube could go further and is too slow to get there.\n\n"
      + "The first plot shows both limits.  The dashed line belongs to a very long tube, which reaches equilibrium.  To the right of the peak the short tube lies on that line, and to the left of it the rate is too low.  The second plot gives the best ten pieces: hot while equilibrium is far away, cooler as it comes near.\n\n"
      + "A converter with adiabatic beds and cooling between them follows the same idea with fewer steps.  The gas heats itself in each bed, and the exchangers bring it back to the falling program.",
    formula: String.raw`r = k_\mathrm{f} \left(c_\mathrm{CO}\, c_\mathrm{H_2O} - \frac{c_\mathrm{CO_2}\, c_\mathrm{H_2}}{K(T)}\right)`,
    where: [
      { sym: "r", means: "Net rate of the reaction.", unit: "mol/(m3 s)" },
      { sym: "k_\\mathrm{f}", means: "Rate constant of the forward reaction.", unit: "m3/(mol s)" },
      { sym: "c_\\mathrm{CO}, c_\\mathrm{H_2O}, c_\\mathrm{CO_2}, c_\\mathrm{H_2}", means: "Concentrations of the four gases.", unit: "mol/m3" },
      { sym: "K", means: "Equilibrium constant, a function of temperature.", unit: "-" },
      { sym: "T", means: "Temperature of the piece.", unit: "K" },
    ],
    leadsTo: { tool: "approach-to-equilibrium", toolLabel: "Gibbs reactor and approach to equilibrium", stepTitle: "Gibbs beds in series",
      body: "That section runs beds in series with cooling between them, each bed at equilibrium." },
  },
  {
    n: 9,
    title: "From length to time",
    body: "Ride with one slice of liquid.  It meets one temperature after another and stays at each for some time.  A batch reactor does the same to its whole charge.  A program along a tube is therefore also a recipe for a batch: each temperature is held for the time the liquid spends in that piece.  The example replays the program of three pieces in a stirred vessel.\n\n"
      + "The same method serves a plant that runs for days.  Its feed rate and its temperature are cut into intervals, one simulation covers the whole campaign, and the optimizer moves the values.  This is called single shooting.  The example quotes such a run.  Its best temperatures do not fall step after step.  "
      + "Several reactions and a feed that also changes act together, and no pair of activation energies explains the result.  The tests of section 6 still apply.",
    formula: String.raw`\mathrm{d}t = \frac{\mathrm{d}V}{Q}`,
    where: [
      { sym: "t", means: "Time since the liquid entered the tube, or since the batch began.", unit: "s" },
      { sym: "V", means: "Volume of tube passed.", unit: "m3" },
      { sym: "Q", means: "Volumetric flow of the liquid at the temperature of the piece.", unit: "m3/s" },
    ],
    leadsTo: { tool: "uf-virtual-lab", toolLabel: "Ultrafiltration bench", stepTitle: "The concentration that minimizes the total time",
      body: "That section asks the same kind of question about another control, when to start washing in a membrane batch." },
  },
];

export const PROGRAM_LIMITS: readonly LessonLimit[] = [
  { id: "small-prize", title: "A small prize",
    body: `In every problem of the chapter with the second activation energy the larger one, ten pieces gain between ${g(Math.min(...GAINS), 2)} and ${g(Math.max(...GAINS), 2)} % over the best single temperature.  Exchangers, control and maintenance are not free, and no cost enters the yield.  A plant would compare the two before it cuts a tube.` },
  { id: "equal-pieces", title: "Equal pieces, perfect exchangers",
    body: "All pieces have the same volume.  Shorter pieces where the program is steep are another choice.  Each exchanger reaches its temperature exactly, takes no volume and lets nothing react." },
  { id: "species", title: "Invented species and first-order rates",
    body: "A, B and C are isomers invented for the page, with two first-order reactions and no heat of reaction.  Real networks bring more reactions, heat to remove and rates of other orders.  The reason for the shape remains; the numbers belong to this case." },
  { id: "expansion", title: "A hot tube is a shorter tube",
    body: `The liquid expands on heating.  It spends ${f(singleAt(300).tau, 0)} s in the tube at 300 K and ${f(singleAt(400).tau, 0)} s at 400 K.  The runs contain this effect, and the hand formulas of sections 2 and 7 leave it out.` },
  { id: "limit", title: "The limit is an extrapolation",
    body: `The yield of ${pct(LIMIT)} for very many pieces assumes that the gap goes on closing by half with each doubling.  The points for five, ten and twenty pieces follow that rule.  No run on the page has more than twenty.` },
  { id: "shift-rate", title: "An illustrative rate in section 8",
    body: `The rate constant of the gas reaction is illustrative and the tube of ${g(SHIFT.volume)} L is chosen to make both limits visible.  The figure shows the shape of the answer and designs no converter.` },
];

export function programQuiz(): QuizQuestion[] {
  const short = SHORT_BEST[0]!, idle = answer(family("0.5").rows, 3), l10 = answer(LOOSE["1e-3"], 10), l20 = answer(LOOSE["1e-3"], 20);
  return [
    { id: "program-entrance", steps: [2], origins: ["engine", "page"],
      q: "Why should the entrance of the tube be hot, when the second reaction gains more from heat than the first?",
      options: ["fresh A is more reactive than old A", "the liquid has to be preheated for the rest of the tube", "the liquid is still A, so heat brings speed and no loss", "the bounds of the optimizer push the first piece up"], correct: 2,
      feedback: "The part kept as B is one at every temperature while no B is present.  Speed is then the only thing that counts.",
      hint: "Set the concentration of B to zero in the expression for φ.", hintStep: 2 },
    { id: "program-drop", steps: [4, 6], origins: ["engine"],
      q: `One optimizer, with one setting, reports ${pct(l10.J)} for ten pieces and ${pct(l20.J)} for twenty.  What follows?`,
      options: ["the search with twenty pieces stopped before the best program", "twenty pieces describe the tube too finely", "more variables bring more rounding noise", "ten pieces are the best design"], correct: 0,
      feedback: `Every program of ten pieces is also one of twenty, with each temperature written twice.  The best of twenty cannot give less.  It gives ${pct(best(20).J)}.`,
      hint: "Ask whether the ten-piece program can be written with twenty pieces.", hintStep: 4 },
    { id: "program-prize", steps: [3, 4], origins: ["engine", "page"],
      q: "The best program covers a wide range of temperatures.  How much more B does it give than the best single temperature?",
      options: ["about 20 %", "about 10 %", "none", `about ${g(GAIN_LIMIT, 1)} %`], correct: 3,
      feedback: `The yield goes from ${pct(best(1).J)} to ${pct(LIMIT)} mol of B per 100 mol of A.  A wide change of temperature brings a small change of yield, because the peak of the first figure is already a good compromise.`,
      hint: "Compare the first point of the nesting figure with its dashed line.", hintStep: 4 },
    { id: "program-equal", steps: [7], origins: ["engine", "page"],
      q: "Both reactions have the same activation energy.  Which program is best?",
      options: ["the hottest one allowed", "one of many: hotter and shorter does the same as cooler and longer", "the coldest one allowed", "hot first, then cool"], correct: 1,
      feedback: `Four searches ended at four programs, all with ${pct(EQUAL[0]!.J)}.  Temperature acts like time here, and only the total counts.`,
      hint: "Look at what heat does to the ratio of the two rate constants.", hintStep: 7 },
    { id: "program-idle", steps: [7], origins: ["engine"],
      q: "The first reaction has the larger activation energy and the tube is too long.  What does the best program of three pieces look like?",
      options: ["400 K everywhere", "one hot piece at the entrance, then two cold ones", "two cold pieces, then a hot one at the exit", "the same middle temperature in all three"], correct: 2,
      feedback: `The best program gives ${pct(idle.J)}, and the same three temperatures with the hot one first give ${pct(ORDERS.hotFirst.J)}.  Waiting is harmless only before B exists.  A shorter tube at ${g(short.T[0]!)} K does better than both: ${pct(short.J)}.`,
      hint: "Ask when it is safe for the liquid to wait.", hintStep: 7 },
    { id: "program-word", steps: [6], origins: ["engine"],
      q: "What does the word converged prove, when an optimizer prints it?",
      options: ["the search met its own rule for stopping", "the program is the best one", "the program is the best one near its start", "the balances of the simulation close"], correct: 0,
      feedback: `The rule compares the last trials with one another.  In section 6 the word stands beside a yield of ${pct(STUCK.J)}, below that of a single temperature.`,
      hint: "Ask what the optimizer compares when it decides to stop.", hintStep: 6 },
    { id: "program-shift", steps: [8], origins: ["engine"],
      q: "In section 8 nothing destroys the product.  Why does the best program still fall?",
      options: ["the gas cools by itself along the tube", "carbon monoxide decomposes when hot", "the forward reaction slows down on heating", "equilibrium allows more product at a lower temperature, and it matters most near the exit"], correct: 3,
      feedback: `Far from equilibrium speed counts, so the entrance is hot.  Near the exit equilibrium is the limit, and a cooler piece moves it.  The conversion rises from ${f(100 * SHIFT_PIECES[0]!.X, 1)} to ${f(100 * SHIFT_PIECES[SHIFT_PIECES.length - 1]!.X, 1)} %.`,
      hint: "Follow the dashed line of the first plot from right to left.", hintStep: 8 },
  ];
}
export const PROGRAM_QUIZ: readonly QuizQuestion[] = programQuiz();
