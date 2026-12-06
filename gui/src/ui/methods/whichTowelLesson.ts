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
  The lesson of "Which towel dries first?" (C535 pilot, slice S5): the first
  chapter of the Drying family, "Start".  The student predicts, the engine
  dries two trays, and the page names the humidity ratio Y for a purpose: it
  is the number that says how much more water the air could take.

  THE WORDS are this project's own.  No result number is typed here: every
  number on the page is an engine run of the bundled witness
  (batch/drying/dryer01_sucrose_tray, the interim of dryer04_two_rooms), and
  prose quotes none.  A formula appears only after the runs have been seen
  (the page draws steps 2 and 3 inside the gated blocks).

  CHECKED against the unit source (src/unitOperations/batch/BatchDryer.cpp)
  before writing:
    * R_c = k_Y (Y_sat(T_wb) - Y), the constant flux while the surface is wet
      (line 298), with the wet bulb found by adiabatic saturation at
      Lewis = 1 (the header of dryer01);
    * below X_c the flux is R_c f(Phi), Phi = (X - X_eq)/(X_c - X_eq)
      (lines 456-457);
    * X_eq is the sorption record's GAB moisture at the air's water activity
      a_w = p_v / Psat(T), clamped to 0.99 (lines 250-257), and the unit
      refuses a run whose X_eq reaches X_c;
    * the air is a DECLARED constant, not integrated; Lewis = 1; the solid's
      temperature is not integrated.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const TOWEL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Two towels, one question",
    body: "Two equally wet towels hang at the same temperature with the same air "
      + "moving past them, one in a dry room and one in a steamy bathroom.  "
      + "Which dries first, and, left all day, does the one in the bathroom get "
      + "as dry as the other?  You may already feel the answer; the chapter asks "
      + "you to commit to it before the engine shows anything, because a guess "
      + "you have made is a guess you can be surprised by.  Towels lie outside "
      + "the engine's catalogue, so the page dries two trays of wet sugar "
      + "instead, in two warm air streams that differ in one thing only: how "
      + "much water each kilogram of dry air already carries.  That quantity, "
      + "kilograms of water per kilogram of dry air, is the humidity ratio Y, "
      + "and the chapter earns its name by the end.",
  },
  {
    n: 2,
    title: "The air takes the water it has room for",
    body: "While the tray's surface is wet, the water leaves it as vapour into "
      + "the air film next to it.  The air at the wet surface is as full as it "
      + "can be at the surface's temperature, which is the wet-bulb "
      + "temperature of the arriving air (the Chart chapter draws it), so it "
      + "carries Y_s kilograms of water per kilogram of dry air.  The air "
      + "arriving carries only Y.  The gap Y_s - Y is the room the air has "
      + "left, and the rate at which the tray loses water per square metre is "
      + "that gap times a transfer coefficient k_Y, which depends on the air's "
      + "speed and the tray's shape and which the case declares.  The rate is "
      + "constant for as long as the surface stays wet.  A more humid arriving "
      + "air has the same capacity at the surface but less gap, so the same "
      + "tray in the same speed of air loses water more slowly.  Below a "
      + "critical moisture the surface is no longer wet all over and the rate "
      + "falls away from that constant value.",
    formula: String.raw`R_c = k_Y\,(Y_s - Y)`,
    where: [
      { sym: "R_c", means: "The constant drying rate while the surface is "
        + "wet: water leaving each square metre of tray each second.",
        unit: "kg/(m2 s)" },
      { sym: "k_Y", means: "The gas-film mass-transfer coefficient, set by "
        + "the air's speed and the tray's shape; the case declares it.",
        unit: "kg/(m2 s) per unit Y" },
      { sym: "Y_s", means: "The humidity of the air at the wet surface: "
        + "kilograms of water per kilogram of dry air, the air saturated at "
        + "the wet-bulb temperature.", unit: "kg/kg dry air" },
      { sym: "Y", means: "The humidity of the air arriving, in the same "
        + "units: how much water each kilogram of dry air already carries.",
        unit: "kg/kg dry air" },
    ],
    note: "The engine reports R_c as the kpi R_constant.  The page divides it "
      + "by the declared k_Y to show the gap Y_s - Y; that division is the "
      + "page's arithmetic, not a second engine number.",
  },
  {
    n: 3,
    title: "A floor that time cannot pass",
    body: "A wet solid does not dry to nothing in air that carries water.  Every "
      + "solid holds some water in balance with the air around it, and how "
      + "much depends on how humid that air is, not on how long you wait.  "
      + "The humidity of the air, as a share of what it could hold at its own "
      + "temperature, is its water activity a_w: the partial pressure of the "
      + "water vapour in the air over the vapour pressure of water at the "
      + "air's temperature.  The solid's sorption isotherm turns that water "
      + "activity into the moisture the solid holds at balance, X_eq.  The "
      + "tail of a drying curve approaches X_eq and, in this model, does not "
      + "cross it.  Humid air has a higher a_w, so its floor is higher: a "
      + "tray in the bathroom stops at a moisture that a tray in the dry room "
      + "passes on its way down.",
    formula: String.raw`a_w = \frac{p_v}{p^\mathrm{sat}(T)} \qquad X_\mathrm{eq} = X_\mathrm{eq}(a_w)`,
    where: [
      { sym: "a_w", means: "The water activity of the air: its relative "
        + "humidity as a fraction.", unit: "-" },
      { sym: "p_v", means: "The partial pressure of the water vapour in the "
        + "arriving air.", unit: "Pa" },
      { sym: "p^\\mathrm{sat}", means: "The vapour pressure of water at the "
        + "temperature in brackets.", unit: "Pa" },
      { sym: "T", means: "The temperature of the arriving air.", unit: "K" },
      { sym: "X_\\mathrm{eq}", means: "The moisture the solid holds in "
        + "balance with that air, read from the solid's declared sorption "
        + "isotherm at the water activity in brackets.",
        unit: "kg/kg dry solid" },
    ],
    note: "The engine evaluates this for the tray and reports the floor as the "
      + "kpi X_equilibrium.  The unit raises an error for a run whose floor reaches "
      + "the critical moisture, because the falling-rate law is undefined there.",
  },
  {
    n: 4,
    title: "What the Chart chapter adds",
    body: "This chapter took Y as a number the case declares.  The Chart chapter "
      + "shows where Y comes from for any air: the psychrometric chart puts "
      + "temperature, humidity ratio, relative humidity and wet bulb on one "
      + "picture, so the room the air has left, and the floor it sets, can "
      + "be read off for any air without a run.  Open Chart next.",
  },
];

export const TOWEL_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "trays-not-towels",
    title: "Trays of wet sugar stand in for the towels.",
    body: "The catalogue lists sugar and other solids, and a towel's isotherm "
      + "would be a measurement a case must carry, so the page dries two trays of wet sucrose in two warm air streams.  The "
      + "ordering the engine shows (which tray dries first, which floor is "
      + "higher) is the physics of a wet surface in air of a given humidity, "
      + "and a towel follows it in kind; the numbers are the sugar's and are "
      + "not a towel's.  The cases of this page are hypothetical teaching "
      + "cases.",
  },
  {
    id: "declared-air",
    title: "The air is a declared constant.",
    body: "Each tray sits in air of fixed temperature and humidity that does "
      + "not humidify as it picks up water; a real room or a real dryer has "
      + "air that grows wetter as the towel dries.  The Lewis number is taken "
      + "as 1 in the wet bulb, and the tray's own temperature is not "
      + "integrated.",
  },
  {
    id: "declared-isotherm",
    title: "The floor is a declared record.",
    body: "X_eq comes from the sorption record the case declares for the "
      + "sample, evaluated at the air's water activity.  That record is a "
      + "teaching isotherm, not a measurement of this sample, and a fit used "
      + "below the lowest water activity it was fitted over is "
      + "extrapolating.",
  },
  {
    id: "declared-film",
    title: "The coefficient k_Y and the critical moisture are declared.",
    body: "Both belong to the sample and the equipment (the air's speed, the "
      + "tray's shape); the case states them and the page does not predict "
      + "them.  The falling-rate curve below the critical moisture is the "
      + "linear one, a modelling choice and not a measured material.",
  },
  {
    id: "stored-decision",
    title: "The decision is a stored run.",
    body: "The rooms of the last question are declared, and the fan is "
      + "assumed to raise k_Y; its answer is a recorded engine run and does "
      + "not change with the slider above it.",
  },
];

export const TOWEL_QUIZ: readonly QuizQuestion[] = [
  {
    id: "room-for-water", steps: [2],
    q: "Two wet trays stand in warm air of the same temperature and speed; one stream arrives with more water in each kilogram of dry air. Which tray loses water faster while its surface is wet?",
    options: [
      "The tray in the more humid air, because humid air carries heat better",
      "The tray in the drier air, because the gap between the air at the wet surface and the air arriving is larger",
      "Both the same: the surface is wet in both",
      "Neither: the rate depends only on the time elapsed",
    ],
    correct: 1,
    feedback: "The air at the wet surface is saturated at the wet-bulb temperature "
      + "and the air arriving carries Y.  The rate is the transfer coefficient "
      + "times that gap, and the drier air leaves the larger gap (step 2).",
    hint: "Compare the humidity of the air arriving (each tray's Y) with the humidity "
      + "of the air at the wet surface, Y_s, in What the air carried away.",
    hintStep: 2,
  },
  {
    id: "fan-doubles-k", steps: [2, 3],
    q: "A fan doubles the transfer coefficient k_Y while the air arriving stays exactly as it was. What happens to the rate while the surface is wet, and to the floor?",
    options: [
      "The rate doubles and the floor does not move",
      "The rate doubles and the floor halves",
      "The rate is unchanged, because only the humidity matters",
      "The floor rises, because more air arrives",
    ],
    correct: 0,
    feedback: "The rate is k_Y times the gap, so doubling k_Y with the same air doubles it "
      + "(step 2).  The floor is set by the air's water activity through the isotherm, "
      + "and the air has not changed, so the floor stays where it was (step 3).",
    hint: "Find k_Y in the rate formula, and ask what the floor's formula contains instead.",
    hintStep: 3,
  },
  {
    id: "what-sets-floor", steps: [3],
    q: "What sets the lowest moisture a tray can reach in a given air?",
    options: [
      "How long it is left in the air",
      "The water activity of the air, read through the solid's sorption isotherm",
      "The size of the tray",
      "The transfer coefficient k_Y",
    ],
    correct: 1,
    feedback: "The floor is the moisture the solid holds in balance with the air, the "
      + "isotherm read at the air's water activity.  Time only approaches it, the tray's "
      + "size and k_Y change how fast, and none of them moves where it ends (step 3).",
    hint: "Read the formula of the floor and see which symbols it has on its right-hand side.",
    hintStep: 3,
  },
  {
    id: "what-is-y", steps: [2],
    q: "What does the humidity ratio Y of an air stream tell you?",
    options: [
      "How many kilograms of water each kilogram of dry air already carries",
      "The temperature at which the air would start to condense",
      "The share of the air's mass that is nitrogen",
      "How fast the air moves past the tray",
    ],
    correct: 0,
    feedback: "Y is kilograms of water per kilogram of dry air, so it says how much water "
      + "the air already carries, and the gap to the air at the wet surface says how much "
      + "more it could take (step 2).",
    hint: "Read the unit given for Y in the list under the rate formula.",
    hintStep: 2,
  },
];

/** The two predictions of the chapter, answered by the engine runs. */
export const TOWEL_PREDICTIONS = [
  {
    id: "towel-first",
    q: "Two equally wet trays stand in warm air of the same temperature and speed, one in dry air and one in humid air. Which tray's surface stops being wet first?",
    options: ["The tray in the dry air", "The tray in the humid air", "Both at the same time"],
    why: "Ordered from the engine's kpi t_critical of each run: the instant each "
      + "tray's surface stops being wet.",
  },
  {
    id: "towel-floor",
    q: "Left all day, does the tray in the humid air get as dry as the tray in the dry air?",
    options: ["Yes, given time", "No, it stops at a higher moisture"],
    why: "Ordered from the engine's kpi X_equilibrium of each run: the moisture "
      + "the solid holds in balance with its air.",
  },
] as const;
