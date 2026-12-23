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
  Temperature, the chapter, as DATA (C535, docs/design/c535-handbook-chapter.md).

  THE FORM IS A HANDBOOK CHAPTER of the subject: the definition, the relation
  with its units and validity, the physics as each quantity appears, a worked
  example where the quantity is defined, the problems last.  The page
  (WhatIsTemperatureTool.tsx) draws the thermal-contact figure first, then the
  sections in this order.

  THE ENGINE IS NOT A THERMOMETER.  No unit operation or property operation
  evaluates a temperature measurement, a Pt100 or a radiation thermometer, so
  every worked example here is the chapter's own closed-form arithmetic, drawn
  with its constants and marked as the page's.  What the engine does with a
  temperature is stated in the section "Temperature in the engine", read in
  src/core/Units.H and src/unitOperations/flash/StreamEquilibrium.H, and
  TEMPERATURE_CITES holds the fragments (tests/whatIsTemperatureTool.test.ts
  resolves every one).  Where the engine's treatment is not the textbook's the
  section says which is which:
    * the engine holds ONE temperature, thermodynamic, in kelvin, and applies
      no correction between T and the practical scale T90;
    * a pure stream declared wet at 373.15 K and 101 325 Pa is refused
      against the package's own saturation curve, whose message states that
      100 C is not the boiling point of water at 1 atm on ITS-90 (99.97 C).
\*---------------------------------------------------------------------------*/

/*---------------------------------------------------------------------------*\
  Exergy, the chapter, as DATA (C747, design section 8; the handbook form of
  C535).  The sections, the paragraphs that state each quantity, the limits
  and the problems, moved word for word from WhatIsExergyTool.tsx so that the
  concept index, the Find and the gates of the lesson modules read them.  The
  page draws each paragraph where the chapter has it (a body holds its
  paragraphs separated by PARAGRAPH); the worked examples, the engine's table
  and the paragraphs that quote engine identifiers stay on the page.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's sections, as the problems point back to them (by title). */
/** The paragraph break inside a body: the page draws each paragraph where the chapter has it. */
export const PARAGRAPH = "\n\n";

export const WHAT_IS_EXERGY_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Physical exergy of a stream",
    defines: [
      { id: "exergy", name: "Exergy",
        terms: ["exergy"] },
    ],
    body: "The physical (thermo-mechanical) flow exergy of a stream is the maximum useful work obtainable "
      + "as the flowing stream is brought reversibly to \\((T_0, P_0)\\), exchanging heat with the "
      + "environment at \\(T_0\\) only and with its composition held fixed:\n\nwith \\(b_{\\mathrm{ph}}\\), "
      + "\\(h\\) in J/mol and \\(s\\) in J/(mol·K) on one basis (molar here), and \\(h_0\\), \\(s_0\\) the "
      + "enthalpy and {@entropy|entropy} at \\((T_0, P_0)\\) with the stream’s own composition.  It follows from the "
      + "energy and entropy balances of a steady reversible device between the stream’s state and the "
      + "dead state: the work is \\(h - h_0\\) less the heat \\(T_0\\,(s - s_0)\\) exchanged with the "
      + "environment.\n\nFor an ideal gas of constant heat capacity \\(c_p\\),\n\nwith \\(R\\) the gas "
      + "constant.  The first bracket is zero at \\(T = T_0\\) and positive on both sides of it; the "
      + "second term has the sign of \\(P - P_0\\).  The engine does not use this form: its number differs "
      + "from it by the temperature dependence of \\(c_p\\) and by the residual of the {@equation-of-state|equation of state} "
      + "(Example 2).\n\n\\(T_0\\,(s - s_0)\\) is the heat the stream exchanges with the environment on its "
      + "reversible path to the dead state.  Positive, it is rejected to the environment and "
      + "\\(b_{\\mathrm{ph}}\\) is smaller than the enthalpy drop.  Negative, the stream absorbs heat from "
      + "the environment and the work exceeds the enthalpy drop.  It is not always a loss.\n\nUnlike the "
      + "exergy of a closed system, the flow exergy of a stream is negative where the pressure term "
      + "outweighs the thermal one below \\(P_0\\): work must be supplied to discharge a sub-atmospheric "
      + "stream into the environment.  The table shows it at 250 K and 0.5 bar.",
    formula: String.raw`b_{\mathrm{ph}} = (h - h_0) - T_0\,(s - s_0)`,
    where: [
      { sym: "b_{\\mathrm{ph}}", means: "the physical flow exergy of the stream", unit: "J/mol" },
      { sym: "h", means: "the molar enthalpy of the stream", unit: "J/mol" },
      { sym: "h_0", means: "the molar enthalpy at the temperature and pressure of the environment, with the composition of the stream", unit: "J/mol" },
      { sym: "T_0", means: "the temperature of the environment", unit: "K" },
      { sym: "s", means: "the molar entropy of the stream", unit: "J/(mol K)" },
      { sym: "s_0", means: "the molar entropy at the temperature and pressure of the environment, with the composition of the stream", unit: "J/(mol K)" },
    ],
  },
  {
    n: 2,
    title: "Dead state",
    body: "The dead state is the state of equilibrium with the environment.  The restricted dead state is "
      + "thermal and mechanical equilibrium only: the stream at \\((T_0, P_0)\\) with its composition held "
      + "fixed.  The complete dead state adds chemical equilibrium with an environment of declared "
      + "composition.  \\(T_0\\) and \\(P_0\\) are not constants of nature: they are the temperature and "
      + "pressure of the surroundings the process finally exchanges with, and the same state has a "
      + "different exergy at another site or season.",
  },
  {
    n: 3,
    title: "Exergy of heat",
    body: "Heat \\(Q\\) received reversibly at temperature \\(T\\) brings the entropy \\(Q/T\\) (the transfer "
      + "term of the entropy balance).  Work carries none, so a cyclic device that converts this heat to "
      + "work must pass that entropy on to the environment at \\(T_0\\), as heat \\(T_0\\,Q/T\\).  The "
      + "remainder is the most work obtainable:\n\nwith \\(Q\\) and \\(B_Q\\) in J (or W for rates) and both "
      + "temperatures in K.  The factor \\(1 - T_0/T\\) is the Carnot factor: the efficiency of a "
      + "reversible engine between \\(T\\) and \\(T_0\\).  Validity: heat from a reservoir at constant "
      + "temperature.  It is not the exergy of a stream, and not that of a finite body whose temperature "
      + "changes as it exchanges heat, for which the factor is integrated, \\(B_Q = \\int (1 - "
      + "T_0/T)\\,\\delta Q\\); the stream relation of the first section is that integral with the pressure "
      + "term.\n\nthe Carnot factor is negative: exergy flows opposite to the heat.  Removing heat \\(Q\\) "
      + "from a space at \\(T < T_0\\) requires at least the work \\(Q\\,(T_0/T - 1)\\), and a cold reservoir "
      + "is a source of work.\n\nIn the exergy balance of a steady run each heat item of a unit carries "
      + "\\(\\dot Q - T_0\\,\\dot Q/T\\), signed, with \\(T\\) the temperature the entropy balance used: the "
      + "hottest stream of the unit for a heat received, the coldest for a heat rejected, since a case "
      + "declares a duty and not the temperature of its source.  A utility that enters and leaves the "
      + "unit as streams is in the stream terms instead.",
  },
  {
    n: 4,
    title: "Exergy destruction",
    defines: [
      { id: "exergy-destruction", name: "Exergy destruction",
        terms: ["exergy destruction", "exergy destroyed", "exergy is destroyed", "destroyed exergy", "lost work"] },
    ],
    body: "The exergy balance of a steady unit is the energy balance less \\(T_0\\) times the entropy "
      + "balance:\n\nwith \\(\\dot n\\) the molar flows (mol/s), \\(\\dot Q_k\\) the heats received at \\(T_k\\), "
      + "\\(\\dot W\\) the work received (W) and \\(S_{\\mathrm{gen}}\\) the {@entropy-generation|entropy generated} (W/K).  The "
      + "second line is the Gouy–Stodola relation.  Energy is conserved in the real process; exergy is "
      + "destroyed, in energy units, relative to the declared environment.",
    formula: String.raw`B_{\mathrm{destroyed}} = T_0\,S_{\mathrm{gen}} \ge 0`,
    where: [
      { sym: "B_{\\mathrm{destroyed}}", means: "the exergy destroyed", unit: "J" },
      { sym: "T_0", means: "the temperature of the environment", unit: "K" },
      { sym: "S_{\\mathrm{gen}}", means: "the entropy generated", unit: "J/K" },
    ],
  },
  {
    n: 5,
    title: "Second-law efficiency",
    body: "The second-law (exergetic) efficiency of a unit is the exergy recovered in its product over the "
      + "exergy supplied to drive it,\n\ndimensionless, between 0 and 1; the second form holds where no "
      + "exergy leaves unused.  A first-law efficiency compares energies of different quality; this one "
      + "compares work equivalents.  What counts as supplied and as recovered is a choice that must be "
      + "stated with the value.",
  },
  {
    n: 6,
    title: "Chemical, kinetic and potential exergy",
    body: "The total exergy of a stream adds to the physical part the chemical exergy, the work obtainable "
      + "as the stream at the restricted dead state comes to chemical equilibrium with the environment "
      + "(by reaction to, and diffusion into, the environment’s reference substances), and the kinetic "
      + "and potential exergies, equal to the kinetic and potential energies themselves.",
  },
];

export const WHAT_IS_EXERGY_QUIZ: readonly QuizQuestion[] = [
  {
    id: "same-heat", steps: [3],
    q: "Two reservoirs each supply 100 kJ of heat; the environment is at "
      + "300 K.  One reservoir is at 600 K and the other at 350 K.  Which "
      + "heat has the larger exergy?",
    options: [
      "The heat at 350 K, since the reservoir is closer to the environment",
      "Both equally, because the energy supplied is the same",
      "The heat at 600 K: 50 kJ against about 14.3 kJ",
      "It depends on the design of the heat engine, not on the temperatures",
    ],
    correct: 2,
    hint: "Evaluate the Carnot factor 1 - T0/T at each reservoir temperature.",
    hintStep: 3,
    feedback: "Heat received at T brings the entropy Q/T, which must be "
      + "passed on to the environment at T0, so the work obtainable is at "
      + "most Q(1 - T0/T): 100(1 - 300/600) = 50 kJ and 100(1 - 300/350) = "
      + "14.3 kJ.  The energy is the same; its exergy is not.",
  },
  {
    id: "declared-environment", steps: [2],
    q: "Why does the exergy operation require the case to declare a dead "
      + "state, instead of assuming one?",
    options: [
      "Because the exergy of a stream is a property of the stream alone",
      "Because an exergy is a statement about a state and an environment, "
        + "and the environment is a fact of the site, not of the engine",
      "Because the dead state fixes the stream's composition",
      "Because the enthalpy datum needs it",
    ],
    correct: 1,
    hint: "The same heat is worth more work against a winter environment than against a summer one.",
    hintStep: 2,
    feedback: "T0 (and P0 for a stream) is a declaration, not a constant of "
      + "nature: the same state has a different exergy against a different "
      + "environment.  The property operation stops without the block; the "
      + "exergy balance of a steady run takes 298.15 K unless the case "
      + "declares another value, and prints the value it used.",
  },
  {
    id: "compressed-gas", steps: [1],
    q: "An ideal gas is at the environment temperature T0 and at twice "
      + "the environment pressure.  Which term carries its physical exergy?",
    options: [
      "The enthalpy term, which is above the dead-state value",
      "Its temperature, which is above the dead-state value",
      "The entropy term alone: h equals h0 and s is below s0, so "
        + "b = R T0 ln(P/P0)",
      "Neither: its exergy is zero because its temperature equals T0",
    ],
    correct: 2,
    hint: "The enthalpy of an ideal gas depends on temperature alone.",
    hintStep: 1,
    feedback: "The enthalpy of an ideal gas depends on temperature alone, "
      + "so h - h0 is zero, while T0(s - s0) = -R T0 ln(P/P0) is negative: "
      + "the stream absorbs heat from the environment on its reversible "
      + "path to the dead state, and that heat leaves as work.",
  },
  {
    id: "destroyed", steps: [4],
    q: "A real compressor generates entropy S_gen.  What does the "
      + "Gouy-Stodola relation state?",
    options: [
      "Energy is destroyed in proportion to S_gen",
      "Exergy equal to T0 times S_gen is destroyed, while energy is "
        + "conserved",
      "S_gen is recovered as heat in the next unit",
      "The exergy destroyed is independent of the environment temperature",
    ],
    correct: 1,
    hint: "Compare the energy balance and the exergy balance of the same machine.",
    hintStep: 4,
    feedback: "The exergy destroyed is T0 S_gen, in energy units, relative "
      + "to the declared environment.  The energy balance of the machine "
      + "is unchanged: the work that was not recovered leaves as a hotter "
      + "outlet stream.",
  },
  {
    id: "second-law-efficiency", steps: [5], origins: ["engine", "page"],
    q: "An adiabatic compressor is supplied 10 kW of shaft power; its "
      + "exergy balance shows 1.26 kW destroyed and its isentropic "
      + "efficiency is 0.75.  What is its second-law efficiency?",
    options: [
      "0.75, the isentropic efficiency under another name",
      "0.874: one minus the exergy destroyed over the work supplied",
      "0.126, the exergy destroyed over the work supplied",
      "1, because an adiabatic machine loses no heat",
    ],
    correct: 1,
    hint: "The work above the isentropic work heats the outlet stream, and a hotter stream carries exergy.",
    hintStep: 5,
    feedback: "The efficiency is 1 - 1.26/10 = 0.874.  It is above the "
      + "isentropic efficiency because the 2.5 kW in excess of the "
      + "isentropic work is not all destroyed: it raises the outlet "
      + "temperature, and part of it remains in the stream as exergy.",
  },
];

export const WHAT_IS_EXERGY_LIMITS: readonly LessonLimit[] = [
  {
    id: "physical-only",
    title: "Physical exergy only",
    body: "Chemical, kinetic and potential exergy are outside every number "
      + "of this chapter.  A stream at (T0, P0) with a composition different "
      + "from the environment's has zero physical exergy and a chemical "
      + "exergy this chapter does not evaluate.",
  },
  {
    id: "one-phase",
    title: "Single-phase evaluation",
    body: "The exergy operation evaluates the enthalpy and the entropy at "
      + "(T, P, z) and at (T0, P0, z) and performs no phase-equilibrium "
      + "calculation of its own.  The controls of the table stay where the "
      + "air stream is one gas phase.",
  },
  {
    id: "model",
    title: "Dependence on the thermodynamic model",
    body: "The table is the answer of the case's SRK package with the "
      + "catalogue's ideal-gas heat capacities.  Nothing in it is compared "
      + "with a measurement; the agreement of the re-addition with the "
      + "engine's total is arithmetic.",
  },
  {
    id: "recorded",
    title: "Recorded compressor run",
    body: "Examples 5 and 6 quote compressor01_air: its dS_gen from the "
      + "stored result of the case and its exergy-balance row from a run of the "
      + "engine at the commit named beside it.  They do not follow the "
      + "controls of the table, and the compressor case uses its own "
      + "property package.",
  },
  {
    id: "lower-bound",
    title: "Lower bound on the exergy destroyed with heat transfer",
    body: "The exergy balance of a steady run takes each heat at the stream "
      + "temperature of the unit that favours it (received at the hottest "
      + "stream, rejected at the coldest), because a case declares a duty "
      + "and not the temperature of its source.  A real source is hotter and "
      + "a real sink colder, so the real destruction is larger.",
  },
];

export const EXERGY_OPENING =
  "Exergy is the maximum useful work obtainable when a system, or a transfer of energy, is brought "
  + "reversibly to equilibrium with a specified environment, the dead state, at temperature \\(T_0\\) and "
  + "pressure \\(P_0\\).  Heat \\(Q\\) exchanged at temperature \\(T\\) carries the exergy "
  + "\\(Q\\,(1 - T_0/T)\\); a flowing stream carries the physical exergy "
  + "\\(b_{\\mathrm{ph}} = (h - h_0) - T_0\\,(s - s_0)\\), in J/mol, with \\(h_0\\) and \\(s_0\\) evaluated at "
  + "\\((T_0, P_0)\\) and the stream's own composition.  Energy is conserved and exergy is not: an "
  + "irreversible process destroys \\(T_0\\,S_{\\mathrm{gen}}\\) (the Gouy-Stodola relation), and the "
  + "second-law efficiency of a unit is the fraction of the exergy supplied to it that is not destroyed.  "
  + "The engine evaluates \\(b_{\\mathrm{ph}}\\) in the exergy property operation, against a dead state the "
  + "case declares, and writes an exergy balance of every unit of a steady run.  The table below is that "
  + "operation on a stream of air, run in this browser.";
