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
  Steam distillation, the chapter, as DATA (tool id `steam-distillation`,
  Distillation family; BACKLOG C674, the family's gap "steam distillation").

  THE TASK, in one sentence: show that two liquids that stay apart boil when the
  SUM of their vapour pressures reaches the pressure, read the temperature and the
  vapour of that boiling from the engine's three-phase flash of water and benzene,
  and turn the vapour into the steam spent per kilogram of organic.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Every value the page shows is a
  golden row of props/thermo/steamDistillation01_benzene_water (read through the
  generated steamDistillationTable.json), a molar mass of the case's component
  records, or the measured boiling point the case's pair record quotes; sums,
  ratios, differences and one linear interpolation are page arithmetic in
  steamDistillationFacts.ts.
\*---------------------------------------------------------------------------*/

import type { LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep };

export const STEAMDIST_OPENING = "An organic liquid that decomposes before it reaches its boiling point still has to be "
  + "purified.  One answer is to boil it together with water.  Water and an organic liquid that stay apart as two liquids "
  + "each push their own vapour into the space above them, so the pair boils as soon as the two "
  + "vapour pressures ADDED reach the pressure of the still, at a temperature below the boiling point of either liquid alone.  "
  + "The column of the family separates by the difference of two volatilities; this still, like the batch still of the "
  + "chapter before, is one boiling pot, and what it adds is a second liquid.  The chapter reads the temperature and the "
  + "vapour of that boiling from the engine's three-phase flash of water and benzene, sets the hand rule beside it, and turns "
  + "the vapour into the steam spent per kilogram of organic.";

export const STEAMDIST_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Two liquids that stay apart each keep their own vapour pressure",
    defines: [
      { id: "immiscible-liquids", name: "Immiscible liquids",
        terms: ["immiscible liquids", "two immiscible liquids"] },
    ],
    body: "In a liquid mixture each component is diluted by the other, and {@raoult-law|Raoult's law} gives it a "
      + "{@partial-pressure|partial pressure} equal to its {@vapour-pressure|vapour pressure} times its mole fraction.  Two immiscible "
      + "liquids are the opposite limit: each liquid is nearly pure, so each exerts nearly its full vapour pressure, whatever "
      + "the amounts of the two in the pot.  The pressure above the two liquids is the sum of the two vapour pressures, and "
      + "the pair boils at the temperature at which that sum equals the pressure of the still.  Because each term of the sum is "
      + "below the pressure when the sum reaches it, that temperature is below the boiling point of each liquid alone at the "
      + "same pressure.  The table lists the two vapour pressures the engine evaluates from the component records, and their "
      + "sum, against temperature; the chart draws the three curves and the pressure of the still.",
    formula: String.raw`P = P^\mathrm{sat}_\mathrm{W}(T_3) + P^\mathrm{sat}_\mathrm{A}(T_3)`,
    where: [
      { sym: "P", means: "Pressure of the still.", unit: "Pa" },
      { sym: "P^\\mathrm{sat}_\\mathrm{W}", means: "Vapour pressure of pure water at the temperature of the pot.", unit: "Pa" },
      { sym: "P^\\mathrm{sat}_\\mathrm{A}", means: "Vapour pressure of the pure organic liquid (here benzene) at the temperature of the pot.", unit: "Pa" },
      { sym: "T_3", means: "Temperature at which the two liquids and the vapour coexist at the pressure of the still: the three-phase boiling temperature.", unit: "K" },
    ],
    note: "The sum is a hand rule: it treats each liquid as pure.  The engine's flash keeps the small amount of each liquid dissolved in the other.",
  },
  {
    n: 2,
    title: "The boiling temperature: the hand rule beside the engine",
    body: "The engine answers with its three-phase flash.  An equimolar charge of water and benzene is held at the pressure "
      + "of the still and the temperature is raised on a fine grid; at each grid value the flash finds the phases present.  "
      + "Up to one grid value the charge is two liquids; at the next the benzene-rich liquid is gone and a vapour stands over "
      + "the water-rich liquid.  For two components at a fixed pressure the {@phase-rule|phase rule} leaves the three phases "
      + "a single temperature, so the scan brackets it between those two grid values.  A second route of the engine, the "
      + "{@bubble-point|bubble point} evaluated along the composition, returns one temperature and one vapour at every "
      + "composition inside the gap, the flat line of the diagram of temperature against composition; it comes from a "
      + "bisection of its own and agrees with the bracket to a few hundredths of a kelvin.  The hand rule finds its own "
      + "temperature by interpolating the sum of the two vapour pressures to the pressure of the still.  The two answers "
      + "differ by a fraction of a kelvin, because the engine multiplies each vapour pressure by the activity of its liquid, "
      + "its mole fraction times its {@activity-coefficient|activity coefficient}, which is slightly below one when a little of the other liquid is dissolved in it.  The table sets both beside the "
      + "boiling temperatures of the two pure liquids at the same pressure, and beside the one measured boiling point the "
      + "pair record of the case quotes.",
    formula: String.raw`P = x_\mathrm{W}\gamma_\mathrm{W} P^\mathrm{sat}_\mathrm{W} + x_\mathrm{A}\gamma_\mathrm{A} P^\mathrm{sat}_\mathrm{A}, \qquad x_i\gamma_i \to 1`,
    where: [
      { sym: "x_\\mathrm{W}, x_\\mathrm{A}", means: "Mole fraction of water in the water-rich liquid and of the organic in the organic-rich liquid.", unit: "-" },
      { sym: "\\gamma_\\mathrm{W}, \\gamma_\\mathrm{A}", means: "Activity coefficient of water in the water-rich liquid and of the organic in the organic-rich liquid.", unit: "-" },
      { sym: "x_i\\gamma_i", means: "Activity of a liquid in its own phase; it tends to one as the two liquids become pure.", unit: "-" },
    ],
    note: "The engine's temperature is a bracket one grid step wide, as the scan publishes it, and the upper end of a bisection of about that width in the composition scan.",
  },
  {
    n: 3,
    title: "The vapour and the steam it costs",
    defines: [
      { id: "steam-distillation", name: "Steam distillation",
        terms: ["steam distillation", "steam-distilled"] },
    ],
    body: "Steam distillation is the boiling of an organic liquid together with water, the two as separate liquids.  The "
      + "vapour that leaves the pot holds the two components in the ratio of their partial pressures, and for an "
      + "ideal gas that is the ratio of the moles.  By the hand rule the mole fraction of the organic in the "
      + "vapour is its vapour pressure over the pressure of the still, a number that depends on the temperature alone and "
      + "is the same whatever the amounts of the two liquids in the pot.  Each mole weighs its molar mass, so the mass of "
      + "water that travels with each kilogram of organic is the ratio of the two partial pressures times the ratio of the "
      + "two molar masses.  Water has a small molar mass, which is why it is the carrier of choice: a mole of steam is a "
      + "light price for a mole of a heavy organic.  The condensed vapour separates again into two liquids in a decanter, "
      + "and the organic is drawn off.  The table reads the vapour from the first row of the engine's scan that holds "
      + "one, sets the hand rule and the measured composition beside it, and computes the steam per kilogram of benzene.",
    formula: String.raw`y_\mathrm{A} = \frac{P^\mathrm{sat}_\mathrm{A}}{P}, \qquad \frac{m_\mathrm{W}}{m_\mathrm{A}} = \frac{y_\mathrm{W}\,M_\mathrm{W}}{y_\mathrm{A}\,M_\mathrm{A}}`,
    where: [
      { sym: "y_\\mathrm{A}, y_\\mathrm{W}", means: "Mole fraction of the organic and of water in the vapour of the three-phase boiling.", unit: "-" },
      { sym: "m_\\mathrm{W}/m_\\mathrm{A}", means: "Mass of steam that leaves the pot with each unit mass of organic.", unit: "kg/kg" },
      { sym: "M_\\mathrm{W}, M_\\mathrm{A}", means: "Molar mass of water and of the organic, from the component records.", unit: "kg/kmol" },
    ],
    note: "The ratio counts only the steam that leaves with the organic as vapour.  Steam that condenses to heat the charge and to vaporise the organic comes on top of it.",
  },
  {
    n: 4,
    title: "The plateau, and what follows it",
    body: "While both liquids are present the pot boils at one temperature and gives one vapour, so heat added to the pot "
      + "changes the amounts and leaves the temperature where it is.  The plateau ends when one liquid is used up.  Which "
      + "one follows from a balance: the vapour is richer in benzene than the equimolar charge, so the benzene-rich liquid "
      + "goes first, and by the {@lever-rule|lever rule} the fraction of the charge that has left as vapour at that moment "
      + "is the benzene fraction of the charge over the benzene fraction of the vapour.  The engine's scan shows the same "
      + "event as a jump: across one grid step the vapour goes from none to most of the charge.  Above the plateau only "
      + "water is left as liquid; the temperature rises, the vapour grows leaner in benzene as water evaporates into it, "
      + "and at the {@dew-point|dew point} of the charge the last liquid is gone.",
    formula: String.raw`\frac{V}{F} = \frac{z_\mathrm{A}}{y_\mathrm{A}}`,
    where: [
      { sym: "V/F", means: "Fraction of the charge, in moles, that is vapour when the organic-rich liquid has just been used up.", unit: "-" },
      { sym: "z_\\mathrm{A}", means: "Mole fraction of the organic in the charge.", unit: "-" },
    ],
    note: "The lever rule as written treats the water-rich liquid as pure water; the engine's row carries the trace of benzene dissolved in it.",
  },
  {
    n: 5,
    title: "Under reduced pressure",
    body: "Lowering the pressure of the still lowers the temperature at which the sum of the two vapour pressures reaches "
      + "it.  The second scan of the case repeats the heating at half an atmosphere, roughly, and the hand rule is repeated "
      + "on the same two vapour-pressure laws.  The boiling temperature falls, and the vapour changes as well: the two "
      + "vapour pressures fall at different rates with temperature, so their ratio, and with it the steam spent per "
      + "kilogram of organic, moves.  Steam distillation under vacuum is the combination used for the most "
      + "heat-sensitive products.",
    note: "The table repeats, at the lower pressure, each row of the two examples before.",
  },
  {
    n: 6,
    title: "When steam distillation is the choice",
    body: "The method suits an organic that is nearly insoluble in water, has a high boiling point and suffers from heat: "
      + "essential oils, fatty acids, aromatic amines, high-boiling residues to be stripped of a solvent.  Its rivals are "
      + "distillation under vacuum alone, which needs a deeper vacuum to reach the same temperature, and stripping with an "
      + "inert gas, which leaves the product to be recovered from a large volume of gas, where steam simply condenses.  "
      + "The price of steam distillation is the steam, which rises as the vapour pressure of the organic falls: an organic "
      + "with a hundredth of the vapour pressure of water at the boiling temperature takes a hundred moles of steam per "
      + "mole.  Benzene, the organic of the case, is a low boiler and is chosen because the catalogue holds a pair for it "
      + "fitted to measured mutual solubilities; it shows the law, and the open problems apply the same law at other "
      + "states.  With open steam and little liquid water in the pot the vapour can leave below saturation in the organic; "
      + "practice covers this with an efficiency of vaporisation below one, which raises the steam per kilogram further.",
    note: "The steam ratio of the page is the equilibrium floor: a real still spends more.",
  },
];

export const STEAMDIST_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "bracket",
    title: "The engine's temperature is a bracket of one grid step",
    body: "The three-phase temperature is read as the pair of neighbouring grid values between which the vapour appears, "
      + "and the vapour as the first row that holds one, a grid step or less above the plateau; the composition scan "
      + "returns the upper end of its own bisection and a vapour evaluated a little above it, so the two routes agree to "
      + "the third decimal of the vapour and no closer.  The scans of the case "
      + "cover the windows in which the engine's three-phase search answers this charge at every grid value; the README of "
      + "the case says what the search publishes outside them, and the defect is filed for the engine session.",
  },
  {
    id: "pair",
    title: "One pair, fitted to mutual solubilities",
    body: "The liquid activities come from the catalogue pair of benzene and water, fitted to measured mutual solubilities "
      + "and {@tie-line|tie lines}.  The boiling point the pair record quotes from the literature was judged against the model and was "
      + "kept out of the fit, so the comparison of the second example is a test of the model at one pressure, and the "
      + "lower pressure of the fifth step stands uncompared.",
  },
  {
    id: "ideal-vapour",
    title: "The vapour is an ideal gas",
    body: "The case declares an ideal-gas vapour, a fair model at and below atmospheric pressure for these two "
      + "components.  The vapour pressure of benzene is evaluated inside the window of its record at the temperatures "
      + "of the two plateaus, and extrapolated, with an announcement of the engine, above it.",
  },
  {
    id: "equilibrium-floor",
    title: "Equilibrium, with no account of heat",
    body: "Every row is an equilibrium state.  The steam that heats the charge, the {@latent-heat|heat of vaporisation} of the organic "
      + "and the efficiency of vaporisation of a real still with open steam are outside the case; they add to the steam "
      + "ratio of the page and never subtract from it.",
  },
];

export const STEAMDIST_PROBLEMS: readonly { n: number; title: string; statement: string }[] = [
  {
    n: 1, title: "A still at the lower pressure",
    statement: "Water and benzene boil together in a still held at the pressure of the second scan of the case.  From the "
      + "table of the two vapour pressures against temperature, find by linear interpolation the temperature at which "
      + "their sum equals that pressure, the mole fraction of benzene in the vapour by the hand rule, and the mass of steam "
      + "that leaves with each kilogram of benzene.  Compare the three with the engine's rows.",
  },
  {
    n: 2, title: "A charge of benzene to be carried over",
    statement: "A pot at atmospheric pressure holds one hundred kilograms of benzene and a large excess of water, and is "
      + "boiled until the benzene-rich liquid is gone.  Using the vapour the engine publishes for the three-phase boiling, "
      + "calculate the mass of steam that leaves the pot with the benzene and the mass fraction of water in the condensate.  "
      + "Then, for the equimolar charge of the case, calculate by the lever rule the fraction of the charge that is vapour "
      + "when the benzene-rich liquid has just gone, and compare it with the engine's row.",
  },
];

export const STEAMDIST_QUIZ: readonly QuizQuestion[] = [
  {
    id: "steamdist-sum",
    q: "At what temperature do two immiscible liquids boil together at a given pressure?",
    options: ["Where the sum of their two vapour pressures equals the pressure", "At the boiling point of the more volatile liquid", "At the mole-fraction average of the two boiling points", "Where the larger of the two vapour pressures equals the pressure"],
    correct: 0,
    feedback: "Each liquid, being nearly pure, exerts its own full vapour pressure; the pot boils when the two together reach the pressure of the still (step 1).",
    steps: [1],
  },
  {
    id: "steamdist-below-both",
    q: "How does the three-phase boiling temperature of water and benzene compare with the boiling points of the two pure liquids at the same pressure?",
    options: ["It is below both", "It lies between the two", "It is above both", "It equals the boiling point of benzene"],
    correct: 0,
    feedback: "When the sum reaches the pressure each of its two terms is still below it, so each liquid alone would need a higher temperature; the table of the second example shows the engine's bracket below both pure boiling points.",
    steps: [1, 2],
  },
  {
    id: "steamdist-amounts",
    q: "More water is added to a pot in which water and benzene are boiling as two liquids.  What happens to the composition of the vapour?",
    options: ["It stays the same while both liquids are present", "It becomes richer in water", "It becomes richer in benzene", "It follows the overall composition of the pot"],
    correct: 0,
    feedback: "The vapour of the three-phase boiling is fixed by the two vapour pressures at the plateau temperature; the amounts of the liquids change how long the plateau lasts, as the lever rule of step 4 counts.",
    steps: [3, 4],
  },
  {
    id: "steamdist-molar-mass",
    q: "Why is the mass of steam per kilogram of organic often modest even when the vapour is mostly water by moles?",
    options: ["The molar mass of water is small compared with that of the organic", "Steam is denser than the organic vapour", "The organic has the higher vapour pressure", "Water condenses before it leaves the pot"],
    correct: 0,
    feedback: "The mass ratio is the mole ratio times the ratio of the molar masses, water over organic (step 3), and water is among the lightest of molecules.",
    steps: [3],
  },
  {
    id: "steamdist-first-gone",
    q: "An equimolar charge of water and benzene is boiled at atmospheric pressure.  Which liquid is used up first?",
    options: ["The benzene-rich liquid, because the vapour is richer in benzene than the charge", "The water-rich liquid, because water is the lighter molecule", "Both at the same moment", "Whichever has the higher boiling point"],
    correct: 0,
    feedback: "The vapour of the plateau holds more benzene than the charge, so benzene leaves faster than its share; the engine's scan shows the benzene-rich liquid gone one grid step above the plateau (step 4).",
    steps: [4],
  },
];
