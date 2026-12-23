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
  The chapter "Every solvent in the catalogue", as DATA (tool id
  `solvent-screen`, BACKLOG C766, a child of "Choosing a solvent, or a solvent
  mixture").  The sibling chapter draws the Hansen distance along ONE blend line
  of declared solvents; this one asks the question the other way round: for one
  solute, which of ALL the catalogue's solvents, and which blends of two and of
  three, come nearest.  The answer is the engine's `solventScreen` operation
  (src/propertyOps/SolventScreen.cpp) run in the browser on the case
  props/solvents/solvent04_screen_polystyrene; the solute and the radius are the
  reader's knobs, written into that case's propsDict.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Every count, distance and
  fraction on the page is a row of the run's CSV, or the chapter's own
  arithmetic on those rows, marked as such.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The engine statements the sections rely on; the test finds each one. */
export const SOLVENT_SCREEN_CLAIMS: readonly { file: string; fragment: string; says: string }[] = [
  { file: "src/propertyOps/SolventScreen.cpp", fragment: "return std::sqrt(4.0 * a * a + b * b + c * c);",
    says: "the distance, with the factor 4 on the dispersion term" },
  { file: "src/propertyOps/SolventScreen.cpp", fragment: "c.Ra = ra(c.dD, c.dP, c.dH, target); c.RED = c.Ra / R0;",
    says: "RED is the distance over the radius, for every solvent of the pool" },
  { file: "src/propertyOps/SolventScreen.cpp", fragment: "if (nm == targetName) return false;",
    says: "the solute is left out of its own pool" },
  { file: "src/propertyOps/SolventScreen.cpp", fragment: "a cut-off nobody",
    says: "no radius, no RED: the engine stops with a named error and invents no cut-off" },
  { file: "src/propertyOps/SolventScreen.cpp", fragment: "dD += b.phi[k] * pool[b.id[k]].dD;",
    says: "the volume-fraction average of each parameter for a blend" },
  { file: "src/propertyOps/SolventScreen.cpp", fragment: 'std::string phase = "notChecked";',
    says: "a blend is not tested for one liquid unless every solvent is in the package" },
  { file: "src/propertyOps/SolventScreen.cpp", fragment: "K < 3 || K > 50",
    says: "the volume-fraction grid divides one into 3 to 50 steps" },
];

export const SOLVENT_SCREEN_OPENING = "A solute is given and the question is which liquid to try on it.  The catalogue holds "
  + "a measured Hansen triple for many substances, and the screen places the solute as a point with a radius in the "
  + "space of those triples, then ranks every solvent of the catalogue by its distance \\(R_a\\) to that point, in "
  + "the unit of the radius \\(R_0\\): \\(\\mathrm{RED} = R_a / R_0\\), below 1 inside the sphere.  It then tries "
  + "every pair and every triple of those solvents on a grid of volume fractions and keeps the blends nearest "
  + "the solute.  The solute and the radius are the reader's controls; the engine redoes the whole ranking at each "
  + "change.  The ranking is a shortlist for the bench: the distance is an affinity, never a solubility.";

export const SOLVENT_SCREEN_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What the screen asks, and of whom",
    body: "The operation takes one solute, named by a component record that carries a measured Hansen triple, "
      + "and an interaction radius \\(R_0\\).  The radius is read from the solute's record, or declared in the "
      + "operation, which then wins; with neither, the engine stops with a named error, because a cut-off nobody measured would be "
      + "an invented one.  The candidates are every catalogue record with a measured triple, the solute itself "
      + "excluded; estimated triples join only on request and are flagged on every row.  The triples are "
      + "held at the temperature of their record: the declared temperature decides the phase check only.  For a "
      + "solute without a measured radius, such as a solvent taken as the solute, the radius on this page is "
      + "the reader's own assumption and is marked as one.",
    note: "In the engine: SolventScreen.cpp reads the target's hansen block, takes R0 from the record or from "
      + "the operation, builds the pool from the standards components that carry a hansen block, and leaves out "
      + "the target.",
  },
  {
    n: 2,
    title: "Distance and relative energy difference",
    body: "Each candidate is placed against the solute by the {@hansen-distance|distance of Hansen} (1967): the dispersion axis "
      + "is drawn at twice the scale of the other two, which puts the factor 4 on the first term.  The relative "
      + "energy difference, the {@relative-energy-difference|RED} of the sibling chapter, is the distance over the radius; the sphere is the region where it is below 1.  "
      + "The page recomputes the distance of the best solvent from the engine's own triple and compares it with "
      + "the engine's printed distance.",
    formula: String.raw`R_a^2 = 4\,(\delta_d - \delta_{d0})^2 + (\delta_p - \delta_{p0})^2 + (\delta_h - \delta_{h0})^2, \qquad \mathrm{RED} = \frac{R_a}{R_0}`,
    where: [
      { sym: "R_a", means: "the Hansen distance from the candidate to the centre of the solute's sphere", unit: "MPa½" },
      { sym: "\\delta_d", means: "the dispersion parameter of the candidate", unit: "MPa½" },
      { sym: "\\delta_{d0}", means: "the dispersion parameter of the solute, the centre of its sphere", unit: "MPa½" },
      { sym: "\\delta_p", means: "the polar parameter of the candidate", unit: "MPa½" },
      { sym: "\\delta_{p0}", means: "the polar parameter of the solute", unit: "MPa½" },
      { sym: "\\delta_h", means: "the hydrogen-bonding parameter of the candidate", unit: "MPa½" },
      { sym: "\\delta_{h0}", means: "the hydrogen-bonding parameter of the solute", unit: "MPa½" },
      { sym: "\\mathrm{RED}", means: "the relative energy difference, below 1 inside the sphere", unit: "-" },
      { sym: "R_0", means: "the interaction radius of the solute", unit: "MPa½" },
    ],
    note: "In the engine: SolventScreen.cpp evaluates the distance in Pa½ and divides by the radius for every "
      + "solvent of the pool.",
  },
  {
    n: 3,
    title: "The ranked list of the catalogue",
    body: "The engine sorts the pool by RED, nearest first, and writes every solvent to its CSV.  The list is "
      + "the answer to the question of the page for pure solvents: the top rows are the first candidates for "
      + "the bench, the count inside the sphere says how forgiving the solute is, and the rows far outside "
      + "are the non-solvents that a precipitation step may use.  Changing the radius moves only the cut at "
      + "RED equal to 1; changing the solute moves every row.  A solvent taken as the solute leaves the list, "
      + "and its neighbours in the space of triples rise to the top.",
    note: "In the engine: SolventScreen.cpp sorts the pool by RED with a stable sort and counts the solvents "
      + "below 1.",
  },
  {
    n: 4,
    title: "Blends of two and three solvents",
    body: "A blend is placed by the {@hansen-blend-average|volume-fraction average} of each parameter, the rule of the sibling chapter, "
      + "and its distance is taken to the same solute.  The engine scans every pair and every triple of the "
      + "pool over a grid of volume fractions and keeps, for each set of solvents, the point of lowest RED, then "
      + "lists the best of each kind.  The best blends can be two or three solvents that lie outside the "
      + "sphere on different sides of it: the average falls inside.  A triple whose averaging triangle "
      + "contains the solute reaches a RED near zero on a fine grid, so the list is a shortlist of "
      + "recipes to try, and says nothing about whether the blend is one liquid.",
    formula: String.raw`\delta_{k,\mathrm{mix}} = \sum_i \phi_i\, \delta_{k,i}, \qquad k = d,\, p,\, h`,
    where: [
      { sym: "\\delta_{k,\\mathrm{mix}}", means: "the parameter of kind k of the blend", unit: "MPa½" },
      { sym: "k", means: "the kind of parameter: dispersion, polar or hydrogen bonding", unit: "-" },
      { sym: "d", means: "the dispersion kind, as an index", unit: "-" },
      { sym: "p", means: "the polar kind, as an index", unit: "-" },
      { sym: "h", means: "the hydrogen-bonding kind, as an index", unit: "-" },
      { sym: "\\phi_i", means: "the volume fraction of solvent i in the blend", unit: "-" },
      { sym: "\\delta_{k,i}", means: "the parameter of kind k of solvent i", unit: "MPa½" },
      { sym: "i", means: "a solvent of the blend", unit: "-" },
    ],
    note: "In the engine: SolventScreen.cpp averages each parameter by the volume fractions of the grid and "
      + "keeps the lowest RED of each set; the one-liquid word of a blend is not checked unless every solvent is "
      + "a component of the case's package.",
  },
  {
    n: 5,
    title: "What the list leaves open",
    body: "The distance is an affinity fitted to observations of dissolution and non-dissolution: it gives "
      + "compatibility and no saturation concentration, rate, viscosity, volatility, safety or cost.  A blend "
      + "listed here has not been tested for one liquid, so a pair that splits into two phases can sit at "
      + "the top.  The radius of a measured solute was drawn through observations that include the solvents "
      + "of its own test set; a radius typed for a solute that has none moves the cut and no other number.",
  },
];

export const SOLVENT_SCREEN_LIMITS: readonly LessonLimit[] = [
  {
    id: "one-liquid-not-checked",
    title: "Blends are not tested for one liquid",
    body: "The catalogue is not in the package of the case and its liquid model is ideal, so no tangent-plane test "
      + "can decide; every blend carries the word not checked.  The sibling chapter shows what the test does to "
      + "a pair that is two-phase.  Listing the solvents as components of the case under a non-ideal model "
      + "would answer it for those solvents.",
  },
  {
    id: "mixture-rule",
    title: "Volume-fraction rule and the grid",
    body: "The average is exact only within regular-solution theory and the grid has a fixed step, so the minimum "
      + "reported is the best grid point, not the continuous optimum.",
  },
  {
    id: "radius-assumed",
    title: "A radius that nobody measured",
    body: "Only the radius of the solute of the shipped case comes from a measurement.  For any other solute the "
      + "radius is the reader's input, and the count inside the sphere is then the consequence of that input.  "
      + "The ordering of the solvents does not depend on it.",
  },
  {
    id: "no-temperature-correction",
    title: "Reference temperature of the parameters",
    body: "Every triple is held at the temperature of its record; the engine announces a run at another "
      + "temperature and corrects nothing.",
  },
];

export const SOLVENT_SCREEN_QUIZ: readonly QuizQuestion[] = [
  {
    id: "ra-by-hand", steps: [2],
    q: "A candidate has the parameters (16, 4, 8) MPa½, the solute is at (18, 8, 10) MPa½ with the radius "
      + "8 MPa½.  What are Ra and RED?",
    options: [
      "Ra = 6.00 MPa½, RED = 0.75, inside the sphere",
      "Ra = 4.90 MPa½, RED = 0.61, inside the sphere",
      "Ra = 36 MPa½, RED = 4.5, outside the sphere",
      "Ra = 8.00 MPa½, RED = 1.00, on the sphere",
    ],
    correct: 0,
    feedback: "Ra² = 4 (16 − 18)² + (4 − 8)² + (8 − 10)² = 16 + 16 + 4 = 36, so Ra = 6.00 and "
      + "RED = 6.00 / 8 = 0.75.  Dropping the factor 4 gives 4.90; leaving the square root untaken gives 36; "
      + "adding the absolute differences gives 8.",
  },
  {
    id: "two-nonsolvents", steps: [4],
    q: "Two solvents both have RED above 1 for a solute, and their 50:50 blend has RED below 1.  What makes that "
      + "possible?",
    options: [
      "The two lie outside the sphere on opposite sides of it, and the volume-fraction average falls inside",
      "The blend always has the smaller RED of the two parents",
      "The engine lowers the radius for blends",
      "Both solvents are secretly inside the sphere",
    ],
    correct: 0,
    feedback: "The blend sits on the straight line between the two points of the parameter space, so the "
      + "line crosses the sphere when the segment passes within \\(R_0\\) of its centre, as for two points on opposite sides.  The average of the two distances is not "
      + "the distance of the average.",
  },
  {
    id: "not-checked", steps: [4, 5],
    q: "A blend at the head of the list carries the word not checked.  What does it state?",
    options: [
      "The blend is two liquids and is excluded from the list",
      "No test decided whether the blend is one liquid, so it may be two",
      "The blend carries a distance of zero",
      "The blend was checked and is one liquid",
    ],
    correct: 1,
    feedback: "The engine runs the tangent-plane test only for solvents that are components of the case under a "
      + "non-ideal model.  Otherwise the word is not checked and the blend is a candidate to be tested, not a recipe.",
  },
  {
    id: "affinity", steps: [3, 5],
    q: "A solvent heads the ranked list.  What does the ranking leave undetermined?",
    options: [
      "Whether its distance to the solute is smaller than the others",
      "Which of the solvents lies inside the sphere",
      "How much of the solute dissolves, how fast, and at what cost",
      "Whether the solvent carries a measured triple",
    ],
    correct: 2,
    feedback: "The distance is a compatibility indicator fitted to observations of dissolution; a saturation "
      + "concentration, a rate, a viscosity and a price do not follow from it.",
  },
];
