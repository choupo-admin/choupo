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
  Entropy, the chapter, as DATA (C747, design section 8; the handbook form of
  C535).  The sections, the paragraphs that state each quantity, the limits
  and the problems, moved word for word from WhatIsEntropyTool.tsx so that the
  concept index, the Find and the gates of the lesson modules read them.  The
  page draws each paragraph where the chapter has it (a body holds its
  paragraphs separated by PARAGRAPH); the worked examples, the engine's figure
  and the paragraphs that quote engine identifiers stay on the page.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's sections, as the problems point back to them (by title). */
/** The paragraph break inside a body: the page draws each paragraph where the chapter has it. */
export const PARAGRAPH = "\n\n";

export const WHAT_IS_ENTROPY_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Entropy balance",
    defines: [
      { id: "entropy-generation", name: "Entropy generation",
        terms: ["entropy generation", "entropy generated", "generation of entropy", "entropy production"] },
    ],
    body: "The entropy balance of a system has three terms.  The variation is the change of the system’s "
      + "entropy.  The transfer is the entropy that crosses the boundary, carried by heat or by matter "
      + "and never by work.  The generation, or entropy generation, is the entropy created inside by irreversibilities (mixing, "
      + "friction, heat crossing a finite temperature difference); it is zero only in the reversible "
      + "limit and never negative.  For a closed system whose boundary is at temperature \\(T_b\\) where "
      + "the heat \\(\\delta Q\\) crosses:\n\nwith \\(\\Delta S\\) the variation (J/K), the integral the "
      + "transfer and \\(S_{\\mathrm{gen}}\\) the generation.  Work appears nowhere in it.  The entropy of "
      + "a system therefore rises or falls with the transfer, and in an isolated system, where nothing "
      + "crosses the outer boundary, only the generation remains: in an isolated system the entropy "
      + "cannot decrease.  A gas cooled in an exchanger loses entropy, which leaves with the heat and "
      + "arrives in the coolant.\n\nFor a steady unit with streams in and out, with \\(\\dot n\\) the molar "
      + "flow (mol/s), \\(s\\) the molar entropy of a stream, \\(\\dot Q\\) the heat received at the boundary "
      + "temperature \\(T_b\\) and \\(\\dot S_{\\mathrm{gen}}\\) the generation (W/K):",
    formula: String.raw`\Delta S = \int \frac{\delta Q}{T_b} + S_{\mathrm{gen}}, \qquad S_{\mathrm{gen}} \ge 0`,
    where: [
      { sym: "\\Delta S", means: "the variation: the change of the entropy of the system", unit: "J/K" },
      { sym: "\\delta Q", means: "the heat that crosses the boundary", unit: "J" },
      { sym: "T_b", means: "the temperature of the boundary where the heat crosses", unit: "K" },
      { sym: "S_{\\mathrm{gen}}", means: "the generation: the entropy created inside by irreversibilities", unit: "J/K" },
    ],
  },
  {
    n: 2,
    title: "Definition and third-law datum",
    defines: [
      { id: "entropy", name: "Entropy",
        terms: ["entropy"] },
    ],
    body: "Entropy is a property of the state, so the change between two states is the same whatever "
      + "happened between them.  For an irreversible process the change is computed along any reversible "
      + "path between the same two end states.  The heat of the actual irreversible path divided by "
      + "\\(T\\) gives the transfer only and omits the generation.\n\nThe definition fixes differences.  An "
      + "absolute value follows from the third law: a perfect crystal with a unique ground state has \\(S "
      + "= 0\\) at 0 K, so the molar entropy at 298.15 K is determined calorimetrically, by integrating "
      + "\\(c_p/T\\) from near absolute zero and adding each phase transition crossed.  The result is the "
      + "\\(s^\\circ_{298}\\) of a component’s data file (1 bar, JANAF convention).  Some real crystals "
      + "(carbon monoxide, ice) freeze with molecules in more than one orientation and keep a residual "
      + "entropy at 0 K; the calorimetric integral then falls short of the true value by that residual.\n\n"
      + "The engine starts the integral at 298.15 K, from the stored datum:",
    formula: String.raw`\mathrm{d}S = \frac{\delta Q_{\mathrm{rev}}}{T}`,
    where: [
      { sym: "S", means: "the entropy of the closed system", unit: "J/K" },
      { sym: "\\delta Q_{\\mathrm{rev}}", means: "the heat received along a reversible path", unit: "J" },
      { sym: "T", means: "the temperature of the system, on such a path equal to that of the boundary", unit: "K" },
    ],
  },
  {
    n: 3,
    title: "Entropy of an ideal-gas mixture",
    body: "The molar entropy of an ideal-gas mixture at \\((T, P, y)\\) is the sum of the pure-component "
      + "lines at \\(T\\) and 1 bar, the ideal mixing line and the pressure line:\n\nwith \\(y_i\\) the mole "
      + "fractions, \\(R\\) the gas constant (8.314462618 J/(mol·K)) and \\(P^\\circ = 1\\ \\mathrm{bar}\\).  "
      + "The enthalpy of an ideal gas has no mixing line and no pressure line; that asymmetry between "
      + "\\(s\\) and \\(h\\) is what makes the entropy depend on composition and pressure at all.",
  },
  {
    n: 4,
    title: "Mixing and the work of separation",
    body: "The ideal entropy of mixing per mole of mixture is the mixing line, \\(\\Delta s_{\\mathrm{mix}} = "
      + "-R\\sum_i y_i\\ln y_i\\), positive and largest at equal mole fractions, \\(R\\ln 2\\) for two "
      + "components. Mixing ideal gases at constant \\(T\\) and \\(P\\) has \\(\\Delta h_{\\mathrm{mix}} = 0\\), "
      + "so the reversible work of the reverse process, a complete separation, is the magnitude of the "
      + "Gibbs energy of mixing:\n\nwith \\(w_{\\min}\\) in J per mole of feed.  Validity: an ideal-gas "
      + "mixture separated completely into its pure components, feed and products at the same \\(T\\) and "
      + "\\(P\\), heat exchanged reversibly with surroundings at that \\(T\\).  For a partial split, a "
      + "non-ideal liquid or products at another pressure it is not the floor.  It is a work and cannot "
      + "be set beside the reboiler duty of a distillation column, which is a heat; the comparison needs "
      + "the work-equivalent of that heat, the subject of the chapter on {@exergy|exergy}.",
  },
  {
    n: 5,
    title: "Residual entropy of a real gas",
    body: "The residual entropy of a real fluid is its entropy less that of the ideal gas at the same "
      + "temperature, pressure and composition: \\(s^{\\mathrm{R}}(T,P,y) = s - s^{\\mathrm{ig}}\\), in "
      + "J/(mol·K), so that",
  },
  {
    n: 6,
    title: "Entropy generation in machines",
    body: "For an adiabatic machine the generation per mole is the entropy rise of the stream (section on "
      + "the balance): \\(s_{\\mathrm{gen}} = s_{\\mathrm{out}} - s_{\\mathrm{in}} \\ge 0\\). The ideal "
      + "(isentropic) outlet satisfies \\(s(T_{\\mathrm{out}}, P_{\\mathrm{out}}, y) = s(T_{\\mathrm{in}}, "
      + "P_{\\mathrm{in}}, y)\\).",
  },
  {
    n: 7,
    title: "Reporting an entropy value",
    body: "A reported entropy states:",
  },
];

export const WHAT_IS_ENTROPY_QUIZ: readonly QuizQuestion[] = [
  {
    id: "cooled-gas", steps: [1],
    q: "A gas is cooled in a heat exchanger and its entropy falls.  Does "
      + "that contradict the second law?",
    options: [
      "Yes, because entropy can never decrease",
      "Yes, unless the exchanger is perfectly insulated",
      "No: entropy left with the heat and entered the coolant, and the "
        + "second law concerns generation and isolated wholes",
      "No, but only because the process is reversible",
    ],
    correct: 2,
    hint: "Identify which of the three terms of the balance can be negative.",
    hintStep: 1,
    feedback: "The entropy of a system rises or falls because entropy "
      + "crosses its boundary with heat or matter.  Only the generation "
      + "cannot be negative, and only in an isolated whole does the total "
      + "entropy not decrease.",
  },
  {
    id: "work-no-entropy", steps: [1, 6],
    q: "An adiabatic turbine delivers shaft work.  How can the entropy of "
      + "the stream change from inlet to outlet?",
    options: [
      "It falls, because the work carries entropy away",
      "It is carried away by the heat that the work replaces",
      "It cannot change, because the process is adiabatic",
      "It cannot fall: it rises by generation, or stays equal in the reversible limit, because work carries no entropy",
    ],
    correct: 3,
    hint: "Write the steady balance with no heat term and no entropy carried by work.",
    hintStep: 1,
    feedback: "Work carries no entropy, and with no heat term the balance "
      + "reduces to s_out - s_in = S_gen per mole, which is never negative (zero for a "
      + "reversible turbine, which still delivers work).  The entropy rise of the stream is the generation.",
  },
  {
    id: "two-blocks", steps: [1],
    q: "Two blocks at 400 K and 300 K are put in contact and insulated.  "
      + "Where is the entropy generated?",
    options: [
      "In the hot block, which loses entropy",
      "At the contact, where heat crosses a finite temperature difference "
        + "(blocks taken internally isothermal, the thermal resistance concentrated at the interface); "
        + "the generation shrinks as the difference shrinks",
      "In the cold block, which gains entropy",
      "Nowhere: the total is conserved because energy is",
    ],
    correct: 1,
    hint: "Compare the entropy lost by the hot block with the entropy gained by the cold one.",
    hintStep: 1,
    feedback: "The cold block gains more entropy than the hot one loses "
      + "because the same heat arrives at a lower temperature.  The excess "
      + "is generation, and it vanishes only in the reversible limit.  (With temperature gradients inside "
      + "the blocks, generation is also spread through them, k|grad T|^2 / T^2 per unit volume.)",
  },
  {
    id: "irreversible-path", steps: [2],
    q: "How is the entropy change of an irreversible process between two "
      + "end states computed?",
    options: [
      "Divide the heat of the actual path by the temperature",
      "Integrate the heat of a reversible path divided by the temperature, delta Q_rev / T with T in kelvin, between "
        + "the same two equilibrium states, because entropy is a property of the state",
      "It cannot be computed without knowing the entropy generated",
      "Use the entropy of the final state only",
    ],
    correct: 1,
    hint: "Decide what the integral of the heat over T along the actual path represents.",
    hintStep: 2,
    feedback: "The change is the same whatever happened between the end "
      + "states.  The heat of the actual path divided by T gives only the "
      + "transfer and omits the generation (for 1 kJ received reversibly and isothermally at 300 K the change is 3.33 J/K, not 1000 J).",
  },
];

export const WHAT_IS_ENTROPY_LIMITS: readonly LessonLimit[] = [
  {
    id: "ideal-ledger",
    title: "Gas routes of the ledger",
    body: "The ledger of this chapter is the assembly for a gas: datum, "
      + "temperature line, mixing line, pressure line and a residual from an "
      + "{@equation-of-state|equation of state}.  A pureFluids{} IF97 route evaluates a "
      + "fundamental equation instead, and explainProperty stops on such a "
      + "state by name.",
  },
  {
    id: "liquids-and-steam",
    title: "Liquids, wet steam and stream tables",
    body: "A liquid priced by an equation of state carries its residual "
      + "entropy; a liquid priced by an activity model carries the {@excess-entropy|excess "
      + "entropy} that its {@activity-coefficient|activity coefficients} and its {@excess-enthalpy|excess "
      + "enthalpy} imply, with that enthalpy counted as zero unless every "
      + "pair is flagged as fitted to calorimetry.  Wet-steam entropy and an entropy column on "
      + "streams lie outside the engine's tables: the entropy of a state is "
      + "read through the property operations and the unit KPI dS_gen.",
  },
  {
    id: "datum-availability",
    title: "Availability of the datum",
    body: "The datum s°298 is a field of the component's thermochemistry "
      + "block.  The salts, minerals and polymers priced on another route "
      + "carry no such block, and some records carry the block without the "
      + "datum; asking either kind for an entropy stops by name.",
  },
  {
    id: "model-dependence",
    title: "Dependence on the model",
    body: "The figure is the answer of the case's SRK package with the "
      + "catalogue's ideal-gas heat capacities.  The agreement of the "
      + "re-addition with the engine's total is arithmetic and compares "
      + "nothing with a measurement.",
  },
  {
    id: "recorded-machine",
    title: "Recorded compressor run",
    body: "Example 6 quotes compressor01_air from the stored results "
      + "of the case.  It does not "
      + "follow the controls of the figure, and the compressor case uses its "
      + "own property package.",
  },
];

export const ENTROPY_OPENING =
  "Entropy \\(S\\) is a property of the state whose change in a closed system is the heat received "
  + "along a reversible path divided by the temperature at which it is received, "
  + "\\(\\mathrm{d}S = \\delta Q_{\\mathrm{rev}}/T\\), and whose balance has three terms: the variation "
  + "of the system, the transfer across its boundary with heat and matter (never with work), and the "
  + "generation by irreversibilities, \\(S_{\\mathrm{gen}} \\ge 0\\).  The third law fixes an absolute "
  + "zero, so a tabulated molar entropy \\(s\\) in J/(mol K) is a value and not a difference.  The "
  + "engine assembles the entropy of a gas as a sum of named lines: the measured datum \\(s^\\circ_{298}\\), "
  + "the integral of \\(c_p/T\\), the mixing line \\(-R\\sum y_i \\ln y_i\\), the pressure line "
  + "\\(-R\\ln(P/P^\\circ)\\) and the residual of an equation of state.  The figure below is that assembly "
  + "for air, run in this browser.";
