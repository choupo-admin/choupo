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
  The text of the chapter "Limiting reactant and feed ratio in a recycle loop"
  (tool limiting-reactant; C535, docs/design/c535-handbook-chapter.md; DEV.md
  4c, C30): the opening paragraph, one step per quantity, the problems and
  the limits.

  The closed form of step 3 is derived in the chapter and evaluated in
  LimitingReactantTool.tsx (purgeLoop); it runs no engine.  The ammonia
  numbers of step 4 are read from tutorials/plant/ammoniaPEQ_baseCase
  (converged/ streams and expected) and are checked against the golden by
  gui/tests/limitingReactant.test.ts.  The two outside claims of step 5 were
  read online on 2026-10-02 in US 2,734,906 and EP 0 873 291 B1; Douglas's
  hierarchy is named as the framework and was not read back online.  The
  engine itself evaluates no closed form of the loop: the converged flowsheet
  of the ammonia case is the plant balance of step 2, solved by the tear
  iteration of src/solver (Wegstein), and the purge of the case is a
  splitter (src/unitOperations/mixer/Splitter.cpp; fraction 0.00085), which divides its feed with the
  composition of the feed unchanged (a non-selective loss).
\*---------------------------------------------------------------------------*/

import type { LessonStep, LessonLimit } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, LessonLimit };

/** The opening paragraph: the chapter's summary. */
export const LIMITING_OPENING = "A reactor fed with two reactants, A and B, in a plant with a recycle is described by "
  + "two molar ratios of B to A taken at two places: \\(r_\\mathrm{f}\\) on the fresh feed that crosses the plant "
  + "boundary, and \\(r_\\mathrm{in}\\) at the reactor inlet, where the fresh feed and the recycle have been "
  + "mixed.  At steady state the overall balance ties \\(r_\\mathrm{f}\\) to the stoichiometric ratio \\(\\nu\\), the "
  + "{@extent-of-reaction|extent of reaction} and the losses; the loop then fixes \\(r_\\mathrm{in}\\) from \\(r_\\mathrm{f}\\), the "
  + "per-pass conversion \\(X\\) and the purge fraction \\(p\\), and it divides a relative error \\(\\varepsilon\\) "
  + "of the fresh feed by \\(p\\).  A loss that takes the reactants in another proportion than the loop's own "
  + "(gas dissolved in a liquid product) shifts \\(r_\\mathrm{in}\\) even for \\(\\varepsilon = 0\\).  What is left "
  + "to choose is which reactant is limiting, decided by safety, selectivity, cost or equilibrium, and the size "
  + "of the excess at the inlet, an economic variable.  The figure evaluates the closed form of a loop with a "
  + "non-selective purge for the ammonia stoichiometry, \\(\\mathrm{N_2} + 3\\,\\mathrm{H_2} \\to 2\\,\\mathrm{NH_3}\\).";

export const LIMITING_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Fresh-feed ratio and reactor-inlet ratio",
    body: "A reactor with two reactants, A and B, seems to need two numbers chosen at once: which reactant is "
      + "limiting, and the ratio between them.  In a plant with a recycle two different ratios are measured at two "
      + "different places.  The fresh-feed ratio \\(r_\\mathrm{f}\\) is measured on what enters the plant; the "
      + "reactor-inlet ratio \\(r_\\mathrm{in}\\) is measured after the fresh feed and the recycle have been mixed.  "
      + "The overall balance fixes the first (step 2), the loop fixes the second (step 3), and one variable is left "
      + "to choose (step 6).  The {@limiting-reactant|limiting reactant} A is the one whose conversion is quoted and which is consumed "
      + "first when the feed is stoichiometric or leaner in it.",
    formula: String.raw`r_\mathrm{f} = \frac{F_B^\mathrm{f}}{F_A^\mathrm{f}}
\qquad\qquad
r_\mathrm{in} = \frac{F_B^\mathrm{in}}{F_A^\mathrm{in}}`,
    where: [
      { sym: "A", means: "the limiting reactant: the one whose conversion is "
        + "quoted, and which runs out first", unit: "—" },
      { sym: "B", means: "the reactant fed in excess", unit: "—" },
      { sym: "r_\\mathrm{f}", means: "the molar ratio of B to A in the fresh "
        + "feed, the material that crosses the plant boundary", unit: "—" },
      { sym: "r_\\mathrm{in}", means: "the molar ratio of B to A at the "
        + "reactor inlet, after the recycle has been mixed in", unit: "—" },
      { sym: "F_B^\\mathrm{f}", means: "the fresh feed of B", unit: "mol/s" },
      { sym: "F_A^\\mathrm{f}", means: "the fresh feed of A", unit: "mol/s" },
      { sym: "F_B^\\mathrm{in}", means: "the flow of B entering the reactor",
        unit: "mol/s" },
      { sym: "F_A^\\mathrm{in}", means: "the flow of A entering the reactor",
        unit: "mol/s" },
    ],
  },
  {
    n: 2,
    title: "Plant balance and the fresh-feed ratio",
    body: "The balance is drawn around the whole plant, not around the reactor.  At {@steady-state|steady state} nothing "
      + "accumulates, so every mole of A that enters either reacts or leaves in a loss stream (a purge, a gas "
      + "dissolved in the product, a vent), and likewise for B.  The reaction consumes them in the stoichiometric "
      + "proportion.  The fresh ratio is therefore the stoichiometric ratio plus a correction for whatever leaves "
      + "unreacted, and it tends to the stoichiometric ratio as the losses become negligible.  The balance ties "
      + "the fresh ratio, the extent and the losses together; it leaves the design choice in place, because the "
      + "losses (a purge, what the separation lets through) can themselves depend on the ratio at which the plant "
      + "runs.  A fresh ratio that disagrees with the conversion and the losses already specified admits a steady "
      + "state only at different losses: the reactant in surplus accumulates in the loop until a loss stream grows "
      + "enough to carry it out.",
    formula: String.raw`\begin{aligned}
F_A^\mathrm{f} &= \xi + L_A, \qquad F_B^\mathrm{f} = \nu\,\xi + L_B\\
r_\mathrm{f} &= \frac{\nu\,\xi + L_B}{\xi + L_A}
\;\xrightarrow{\;L \to 0\;}\; \nu
\end{aligned}`,
    where: [
      { sym: "\\xi", means: "the {@extent-of-reaction|extent of reaction} of the whole plant, per "
        + "mole of A consumed: the moles of A that react per second", unit:
        "mol/s" },
      { sym: "\\nu", means: "the stoichiometric ratio, moles of B consumed per "
        + "mole of A (3 for N₂ + 3 H₂ → 2 NH₃, with A = N₂)", unit: "—" },
      { sym: "L_A", means: "the A that leaves the plant unreacted, summed "
        + "over every loss stream", unit: "mol/s" },
      { sym: "L_B", means: "the B that leaves the plant unreacted", unit:
        "mol/s" },
      { sym: "L", means: "the two losses together, in the limit where both "
        + "are small", unit: "mol/s" },
    ],
  },
  {
    n: 3,
    title: "Reactor-inlet ratio of a loop with a purge",
    body: "The simplest loop that shows the effect consists of a reactor converting a fraction \\(X\\) of the A "
      + "that enters it, a separator that removes the product completely, and a purge that discards a fraction "
      + "\\(p\\) of the unreacted gas, A and B alike, before the rest is recycled.  The fresh-feed ratio is written "
      + "as the stoichiometric one with a small relative excess \\(\\varepsilon\\).  The {@component-balance|component balances} around "
      + "the mixing point close in two lines, and the inlet ratio follows in closed form.  The error "
      + "\\(\\varepsilon\\) of the fresh ratio is divided by \\(p\\): a purge is kept small because it discards "
      + "reactant, so a fresh-feed error of one part in ten thousand becomes a large change in the reactor-inlet "
      + "ratio.  For negative \\(\\varepsilon\\) the inlet runs short of B, and below the bound shown the loop "
      + "admits a steady state at that conversion only with a larger purge, a lower conversion or a larger "
      + "\\(\\varepsilon\\).  The relation holds for one reaction, a separator that returns every unreacted mole "
      + "and a purge taken in the loop's own proportion.",
    formula: String.raw`\begin{aligned}
r_\mathrm{f} &= \nu\,(1 + \varepsilon)\\
r_\mathrm{in} &= \nu \left( 1 + \varepsilon\,\frac{D}{p} \right),
\qquad D = X + p\,(1 - X)\\
\text{steady state requires}\quad \varepsilon &\ge -\,\frac{p\,(1 - X)}{D}
\end{aligned}`,
    where: [
      { sym: "\\varepsilon", means: "the relative {@percent-excess|excess of B} in the fresh "
        + "feed over the stoichiometric ratio; 0 is a fresh feed exactly in "
        + "the proportion the reaction consumes", unit: "—" },
      { sym: "X", means: "the per-pass {@conversion|conversion of A} in the reactor", unit:
        "—" },
      { sym: "p", means: "the fraction of the unreacted gas discarded in "
        + "the purge, taken from A and B in the same proportion", unit: "—" },
      { sym: "D", means: "the fraction of the A entering the reactor "
        + "that leaves the loop per pass, reacted or purged; it is "
        + "also the fresh feed of A divided by the A entering the reactor", unit: "—" },
    ],
    derivation: [
      { step: "A balance at the mixing point: the inlet is the fresh feed plus "
          + "what survives one pass and the purge.",
        eq: String.raw`F_A^\mathrm{in} = F_A^\mathrm{f} + (1-p)(1-X)\,F_A^\mathrm{in}
\;\Rightarrow\; F_A^\mathrm{in} = \frac{F_A^\mathrm{f}}{D}` },
      { step: "B balance: the reactor consumes ν X of the A that enters, and "
          + "the purge removes a fraction p of the B left over.",
        eq: String.raw`F_B^\mathrm{in} = \nu\,(1+\varepsilon)\,F_A^\mathrm{f}
  + (1-p)\left(F_B^\mathrm{in} - \nu\,X\,F_A^\mathrm{in}\right)` },
      { step: "Solving for the B inlet and dividing by the A inlet: the terms "
          + "that carry no ε cancel to exactly ν, so a stoichiometric fresh "
          + "feed through a non-selective purge gives a stoichiometric inlet.",
        eq: String.raw`F_B^\mathrm{in} = \nu\,F_A^\mathrm{f}\left(\frac{\varepsilon}{p}
  + \frac{1}{D}\right)
\;\Rightarrow\; r_\mathrm{in} = \nu\left(1 + \varepsilon\,\frac{D}{p}\right)` },
      { step: "The B left over after the reactor is non-negative; that is "
          + "the bound on ε." },
    ],
  },
  {
    n: 4,
    title: "Selective loss: the ammonia synthesis loop",
    body: "Choupo's green ammonia case (tutorials/plant/ammoniaPEQ_baseCase) feeds hydrogen and nitrogen at "
      + "3 : 1 and its converter sees H₂/N₂ = 3.579.  Both effects of step 3 are in it, and they separate in two "
      + "runs.  The selective loss first: nitrogen dissolves in liquid ammonia more than hydrogen does, so the gas "
      + "released when the product is let down is nitrogen-rich, H₂/N₂ = 2.75 in the let-down gas and 1.69 in the "
      + "storage flash gas, against 3.87 in the purge.  A loop at 3 would lose more nitrogen than the fresh feed "
      + "brings, and hydrogen accumulates until the losses return to the fresh ratio.  With a fresh feed of "
      + "exactly 3 : 1 the converter inlet settles at 3.522.  Then the fresh-ratio error: the case's nitrogen "
      + "carries 100 ppm of argon in place of nitrogen, so its fresh H₂/N₂ is 3.0003, an ε of one part in ten "
      + "thousand.  That moves the inlet from 3.522 to 3.579.  The purge splitter of the case sends 0.085 % of "
      + "the unreacted nitrogen out; the let-down gas (0.10 %) and the storage flash gas (0.02 %) take more, so "
      + "the loop loses about 0.2 % of its unreacted nitrogen in all (0.21 %), and that total is the \\(p\\) of "
      + "step 3.  The closed form with p = 0.2 %, X = 0.336 and ε = 0.0001 gives a shift of 0.051; the case "
      + "gives 0.057.  The converter of the case is three kinetic beds, each publishing the conversions of its "
      + "own inlet; the loop's inlet ratio is 3 X_N2 / X_H2 of the first bed, the reaction consuming N₂ and H₂ "
      + "1 : 3, and X is the product of the three beds' survivals subtracted from 1.  Equivalently, the plant "
      + "controls this ratio: the converter-inlet ratio is measured and the make-up ratio is trimmed to hold it "
      + "where it is wanted, which by step 2 is a make-up ratio a small distance from stoichiometric, by the "
      + "selectivity of the losses.",
    note: "The numbers of this step were read from the converged/ streams of the case on 2026-10-02 and "
      + "re-measured on 2026-11-23, when the converter became three kinetic beds (C440): the exact-3 run changed "
      + "the H₂ feed from 4410 to 4409.559 kmol/h and nothing else.  The inlet ratio and the conversion are "
      + "those of the case's committed golden.",
  },
  {
    n: 5,
    title: "Choice of the limiting reactant",
    body: "Once the plant balance and the loop have taken their share, the remaining choice, which reactant is in "
      + "excess at the reactor inlet and by how much, rests on one of four reasons, listed here in order of "
      + "force.  Safety: in the air-based ethylene-oxide process, \"oxygen concentrations in inlet gases are kept "
      + "below 8% and preferably at 3-6% to minimize explosive hazards\" (US 2,734,906, Allied Chemical & Dye, "
      + "1956); the oxygen is limited because a flammable mixture is excluded whatever the kinetics prefer.  "
      + "Selectivity: in ethylbenzene manufacture \"the ethylbenzene formed is more reactive than benzene with "
      + "respect to ethylene\", so the prior art used \"a strong excess of benzene\" at the reactor entry, a "
      + "benzene/ethylene ratio \"generally between 2 and 2.5\" with aluminium chloride and up to \"between 8 and "
      + "16\" with zeolites in the gas phase (EP 0 873 291 B1, 2002); the excess starves the side reaction of the "
      + "reagent it needs.  Cost: the limiting reactant is the one that is expensive or hard to recover and "
      + "recycle, so that little of it travels round the loop.  Equilibrium: an excess of one reactant usually raises the "
      + "equilibrium conversion of the other; at fixed pressure a gas reaction that changes the number of moles can be pushed back by an added reactant (nitrogen above half of an ammonia mixture).  Treating the inlet excess as a design decision of the recycle "
      + "structure, taken after the structure is fixed and before the separations are designed, is J. M. Douglas's "
      + "hierarchy (Conceptual Design of Chemical Processes, McGraw-Hill, 1988); its text was not read back online "
      + "for this chapter, and nothing here is quoted from it.  The two quotations were read on 2026-10-02 from "
      + "the patents named.",
  },
  {
    n: 6,
    title: "Excess at the inlet and the recirculation ratio",
    body: "The fresh-feed ratio is tied by the plant balance to the extent and the losses (step 2).  The inlet "
      + "ratio is the loop's response to the fresh ratio and to the selectivity of the losses (steps 3 and 4), and "
      + "it is held where it is wanted by trimming the make-up.  The limiting reactant is decided by the first of "
      + "the four reasons of step 5 that applies.  What remains free is the size of the excess at the inlet, an "
      + "economic trade-off between what the excess buys (selectivity, conversion, safety margin) and what it "
      + "costs: every mole of excess travels round the loop through the compressor, the exchangers and the "
      + "separation on every pass.  The recirculation ratio of the {@percent-excess|excess reactant} measures that cost: the moles "
      + "of B that leave the reactor unreacted per mole of B consumed.  The excess is the variable to sweep, with "
      + "everything else held, against the {@operating-cost|operating cost}.",
    formula: String.raw`\rho_B = \frac{F_B^\mathrm{in} - \nu\,X\,F_A^\mathrm{in}}{\nu\,X\,F_A^\mathrm{in}}
= \frac{r_\mathrm{in}}{\nu X} - 1`,
    where: [
      { sym: "\\rho_B", means: "the moles of B recirculated per mole of B "
        + "consumed: the B that leaves the reactor unreacted, divided by the B "
        + "the reaction uses", unit: "—" },
    ],
  },
];

export const LIMITING_LIMITS: readonly LessonLimit[] = [
  {
    id: "one-reaction",
    title: "Single reaction",
    body: "The closed form of step 3 takes one reaction consuming A and B in a fixed proportion.  With parallel or "
      + "consecutive reactions the consumption ratio depends on the inlet ratio, which is the selectivity reason "
      + "of step 5, and the closed form is replaced by the balances of the whole network.",
  },
  {
    id: "non-selective-purge",
    title: "Non-selective purge",
    body: "Step 3 lets the purge take A and B in the loop's own proportion.  A loss that prefers one of them (gas "
      + "dissolved in a liquid product, a membrane, an absorber) shifts the inlet ratio even with a stoichiometric "
      + "fresh feed, and step 4 reads the size of that shift on one case.  The closed form of the figure carries "
      + "a non-selective purge only.",
  },
  {
    id: "no-kinetics",
    title: "Balances and rates",
    body: "The rate of a reaction depends on the inlet ratio, and for some catalysts the fastest ratio differs "
      + "from the stoichiometric one.  The chapter evaluates balances; the ratio that maximises the rate comes "
      + "from a kinetic reactor model.",
  },
  {
    id: "one-witness",
    title: "Ammonia numbers from one case",
    body: "The numbers of step 4 were measured on the green ammonia case as it stood on 2026-10-02 and "
      + "re-measured on 2026-11-23.  They show the mechanism and are not design values for another plant.",
  },
];

/** The problems at the end of the chapter (optional; ids as before). */
export const LIMITING_QUIZ: readonly QuizQuestion[] = [
  {
    id: "two-ratios", steps: [1],
    q: "In a plant with a recycle, which of the two ratios is decided by the overall balance of the plant?",
    options: [
      "The reactor-inlet ratio",
      "The fresh-feed ratio, through the overall balance",
      "Both, independently",
      "Neither",
    ],
    correct: 1,
    feedback: "The fresh-feed ratio is measured on what enters the plant and "
      + "is fixed by the balance; the reactor-inlet ratio is set by the "
      + "loop (step 1).",
  },
  {
    id: "stoichiometric-plus-losses", steps: [2],
    q: "At steady state, what is the fresh feed?",
    options: [
      "Always in excess of the stoichiometric proportion",
      "Stoichiometric plus whatever leaves in loss streams such as a purge or dissolved gas",
      "Equal to the recycle",
      "Free to choose",
    ],
    correct: 1,
    feedback: "Every mole of A that enters reacts or leaves in a loss stream, "
      + "and likewise B, so the fresh ratio, the extent and the losses "
      + "satisfy one balance (step 2).",
  },
  {
    id: "amplification", steps: [3],
    q: "A small relative error epsilon in the fresh-feed ratio is made in a loop with a purge.  What happens to the reactor-inlet ratio?",
    options: [
      "It follows the error one to one",
      "The loop amplifies it, since the unreacted gas is recycled while the reactor consumes the right proportion",
      "It cancels the error",
      "It is unaffected by the error",
    ],
    correct: 1,
    feedback: "The inlet ratio comes out in closed form, with the error "
      + "divided by the purge fraction, so a small error moves the inlet "
      + "ratio considerably (step 3).",
  },
  {
    id: "ammonia-loop", steps: [4],
    q: "The ammonia plant feeds H2 and N2 at 3 : 1 yet the converter sees 3.579.  What part of the cause is selective loss?",
    options: [
      "Nitrogen dissolves in liquid ammonia more than hydrogen, so the gas released is nitrogen-rich and the loop is left richer in hydrogen",
      "Hydrogen is lost to the atmosphere",
      "The converter changes the feed",
      "The compressor adds hydrogen",
    ],
    correct: 0,
    feedback: "The let-down gas is nitrogen-rich (H2/N2 = 2.75) while the purge "
      + "is hydrogen-rich (3.87), so the loop settles at a different ratio "
      + "than the fresh feed (step 4).",
    origins: ["engine"],
  },
  {
    id: "which-limiting", steps: [5],
    q: "Which reason for choosing the limiting reactant comes first in the order of force of step 5?",
    options: [
      "Safety, such as keeping oxygen below the flammable range",
      "Price of the reactant",
      "Ease of separation",
      "Reactor size",
    ],
    correct: 0,
    feedback: "Of four reasons in order of force, safety is first: the "
      + "oxygen is limited because a flammable mixture is excluded "
      + "(step 5).",
  },
];
