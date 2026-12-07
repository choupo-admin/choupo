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
  gmpLayoutLesson -- the text of the chapter "The GMP interior of a tablet
  plant: rooms, air and the ways through them" (DEV.md 4c C101; C535,
  handbook form).

  THE OUTLINE IS VITOR'S, approved 2026-10-19 (DEV.md 4c C101): the
  cleanliness grades, the pressure cascade, the airlocks, gowning,
  containment, the unidirectional flows, solvents and ATEX, escape, and a
  closing section on a real building of the corpus.

  The engine half is src/postProcessing/layout/BuildingLayout.cpp (the reader
  and every rule) and src/core/AdvisorySummary.H (the caveat block's
  heading).  tests/gmpLayoutLesson.test.ts holds each rule a note names to
  the finding of that name in the source, and each move's finding ids to a
  native run.

  NO NUMBER HERE IS A STANDARD'S, with one exception that is named: the
  10 Pa guidance value of EU GMP Annex 1 para 4.14, which the teaching
  building declares as its step with that source.  Every other pressure,
  grade, distance and room is an author-set assumption of the teaching
  building.  The two texts read are PARAPHRASED, nothing is quoted: the test
  refuses a quotation mark in the steps.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const GMP_LAYOUT_TITLE =
  "The GMP interior of a tablet plant: rooms, air and the ways through them";

/** The chapter's summary, drawn in normal ink under the title. */
export const GMP_LAYOUT_OPENING =
  "A pharmaceutical plant is laid out inside a building: an item is placed by the room it stands in, "
  + "the grade of that room, the pressure that sets which way air leaks through its doors, and the "
  + "routes that people, material and waste take through it.  A room carries a grade of cleanliness "
  + "\\(r\\) (A to D, or CNC for a room with none), a pressure \\(p\\) above outside, and openings to "
  + "its neighbours.  The cascade holds when the cleaner of two connected rooms is above the other by "
  + "at least a step \\(\\Delta p_\\mathrm{min}\\), \\(p_\\mathrm{clean} - p_\\mathrm{less} \\ge "
  + "\\Delta p_\\mathrm{min}\\); an airlock is classed by its pressure against the spaces it opens on; "
  + "a contained room is held below its neighbours; and a hazardous-area room stands at least "
  + "\\(s_\\mathrm{ATEX}\\) from an ignition room.  Choupo reads such a building from the case, stops "
  + "on one that cannot exist and announces each rule that a building breaks.  The figure is the "
  + "teaching building of the examples, a small oral-solid-dose block, as the engine checked it.";

/** One source the chapter names, with what was taken from it. */
export interface GmpSource { id: string; cite: string; used: string }

/** One sentence on how the sources were reached. */
export const GMP_SOURCES_PROVENANCE =
  "European Commission Annex 1 and Directive 1999/92/EC were consulted and are paraphrased; the "
  + "guides from ISPE and WHO and Chapters 3 and 5 of EudraLex Part I are named as the basis of a "
  + "non-sterile plant, and no number or rule of this chapter comes from them.";

export const GMP_SOURCES: readonly GmpSource[] = [
  { id: "annex1",
    cite: "European Commission, EudraLex Volume 4, EU Guidelines for Good "
      + "Manufacturing Practice, Annex 1: Manufacture of Sterile Medicinal "
      + "Products, C(2022) 5938 final, 22 August 2022",
    used: "section 1 (scope), paras 4.4 (the four grades), 4.12 "
      + "(airlocks, personnel and material, changing in stages), 4.13 (doors "
      + "not opened together), 4.14 (the 10 Pa guidance value and the "
      + "positively or negatively pressurised airlocks of containment) and "
      + "the glossary entry for an airlock.  Reused under the Commission's "
      + "document-reuse policy (Decision 2011/833/EU), the source acknowledged here." },
  { id: "atex-1999-92",
    cite: "Directive 1999/92/EC of the European Parliament and of the Council "
      + "of 16 December 1999 on minimum requirements for improving the safety "
      + "and health protection of workers potentially at risk from explosive "
      + "atmospheres, Annex I (EUR-Lex, CELEX 31999L0092)",
    used: "the definitions of the gas zones 0, 1 and 2 and the dust "
      + "zones 20, 21 and 22 by how often and how long an explosive "
      + "atmosphere is present, and the note that a layer of dust counts as "
      + "a source." },
  { id: "eudralex-ch3-ch5",
    cite: "European Commission, EudraLex Volume 4, EU Guidelines for Good "
      + "Manufacturing Practice, Part I, Chapter 3 (Premises and Equipment) "
      + "and Chapter 5 (Production)",
    used: "the GMP basis of a non-sterile plant: premises, and the "
      + "prevention of cross-contamination by a risk assessment of product "
      + "and containment." },
  { id: "ispe-osd",
    cite: "ISPE Baseline Guide, Volume 2: Oral Solid Dosage Forms",
    used: "the industry's design guide for a tablet plant." },
  { id: "ispe-risk",
    cite: "ISPE Baseline Guide, Volume 7: Risk-Based Manufacture of "
      + "Pharmaceutical Products",
    used: "the guide to containment by exposure band." },
  { id: "who-hvac",
    cite: "World Health Organization, Good manufacturing practices: "
      + "guidelines on heating, ventilation and air-conditioning systems for "
      + "non-sterile pharmaceutical products",
    used: "the guide to the air systems behind the grades of a "
      + "non-sterile plant." },
  { id: "bernoulli",
    cite: "Bird, R. B., Stewart, W. E. and Lightfoot, E. N., Transport "
      + "Phenomena, 2nd ed., Wiley, 2002, Chapter 7 (Equations of change for "
      + "isothermal systems), the Bernoulli equation for an inviscid, "
      + "incompressible stream",
    used: "the velocity of air through a crack at a pressure difference, "
      + "as the sharp-edged-orifice limit." },
  { id: "record",
    cite: "Choupo design record, A GMP interior is declared and checked "
      + "(docs/design/a-gmp-interior-is-declared-and-checked.md)",
    used: "the grammar of the building block, the decisions "
      + "taken on stated defaults, what is stopped and what is announced, "
      + "and what is outside the check." },
];

export const GMP_LAYOUT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Cleanliness grades",
    body: "The cleanliness of a room is its grade.  The European GMP guideline for "
      + "sterile products, Annex 1, names four: grade A, the critical zone where the "
      + "product is open to the air during the riskiest operations; grade B, the room "
      + "around a grade A zone; and grades C and D, cleanrooms for the less critical "
      + "stages.  Annex 1 is written for sterile products, and its scope states that some "
      + "of its principles, among them the design of premises, the classification of "
      + "cleanrooms and gowning, may be used for products that are not sterile.  An "
      + "oral-solid-dose plant may therefore borrow the vocabulary by declaration.  In "
      + "the teaching building the rooms where the product is open are declared grade D "
      + "by analogy, and the others CNC (controlled, not classified), the industry's word "
      + "for a room with no grade.  This is the building's choice, justified in its "
      + "case.  For a product that is not sterile the GMP basis is the general guide: "
      + "its Chapter 3 on premises and Chapter 5 on production, with the prevention of "
      + "cross-contamination and a quality risk assessment of the product and its "
      + "containment, and the grade of a room, if any, is the answer of that assessment.  "
      + "The engine orders the grades by a rank \\(r\\) and compares ranks, never "
      + "particle counts.",
    formula: String.raw`r(\text{A}) = 4,\; r(\text{B}) = 3,\; r(\text{C}) = 2,\; r(\text{D}) = 1,\; r(\text{CNC}) = 0,\; r(\text{outside}) = -1`,
    where: [
      { sym: "r", means: "the cleanliness rank the engine gives a grade: the "
        + "higher, the cleaner" },
    ],
    note: "In the engine: rankOf and the grade word read in "
      + "src/postProcessing/layout/BuildingLayout.cpp; any word other than the five "
      + "grades stops the run.  Grades paraphrased from Annex 1 para 4.4, scope from "
      + "section 1.",
  },
  {
    n: 2,
    title: "What the case declares: a building that cannot exist and one that breaks a rule",
    body: "A case declares its building in system/layoutDict as a building block: the "
      + "floors; each room as a box on a floor with its grade and its pressure; every "
      + "opening between two spaces (a door on one floor, a stair or a lift between two); "
      + "and the three flows, personnel, material and waste, each as the list of rooms it "
      + "passes through.  An airlock is a room with a role (personnel airlock, material "
      + "airlock or gowning room) and a regime, because it has a floor, a grade and a "
      + "pressure of its own.  The engine distinguishes two outcomes.  A building that "
      + "cannot exist, two rooms sharing a volume, a door between rooms with no common "
      + "wall, a door between two floors, is stopped: the run ends and names the defect.  "
      + "A building that exists and breaks a rule is announced: the run finishes and each "
      + "finding is printed on the error stream, repeated in the caveat block under PLANT "
      + "LAYOUT and published in the result block that the figures draw.  The teaching "
      + "building, seventeen rooms on two floors, raises no finding as designed; each "
      + "example below changes one declaration and sets the engine's answer beside it.",
    note: "In the engine: the airlock role and regime words, two rooms sharing a volume "
      + "and a door between floors stop the run in BuildingLayout.cpp; every "
      + "announcement goes to the error stream and the advisory log in one call, and the "
      + "caveat block's heading is in src/core/AdvisorySummary.H.",
  },
  {
    n: 3,
    title: "Pressure and the cascade",
    body: "A door is not tight and is opened many times a shift, so the design aims for "
      + "the air through it to move out of the cleaner room into the less clean one.  "
      + "Holding the cleaner room at the higher pressure sets the direction of leakage "
      + "through a closed door.  It does not stop crossings: an open door, the wake of a "
      + "person or a trolley, turbulence and a failed extract fan carry air and "
      + "particles both ways, and a static pressure difference is one control among "
      + "several, with interlocked doors and monitored, alarmed flows.  Annex 1 gives a "
      + "guidance value of at least 10 Pa between adjacent rooms of different grades.  "
      + "The teaching building declares that value as its step, with that source, and "
      + "the engine checks every pressure against the step the case declared; a case "
      + "that declares none is stopped, because no step is built in.  Pressures are "
      + "declared as a commissioning sheet writes them, each room against another room or "
      + "against outside, and the engine adds them along that chain to one pressure per "
      + "room.  For every opening between two rooms of different grade, neither an "
      + "airlock, the cleaner room must be above the other by the step.  An opening "
      + "between a CNC room and outside is not asked: nothing graded is at stake, and "
      + "neither is a pair of which one room is contained and the other not (see "
      + "containment).",
    derivation: [
      { step: "Let room i be declared a difference \\(\\Delta p_i\\) above the room "
        + "\\(\\mathrm{ref}(i)\\); outside is the datum with \\(p = 0\\).  Adding the "
        + "differences down the chain to outside gives the pressure of room i above "
        + "outside.",
        eq: String.raw`p_i = \Delta p_i + p_{\mathrm{ref}(i)}` },
      { step: "Air leaks through a crack of a closed door from the higher pressure to the "
        + "lower.  For a sharp-edged opening and an incompressible stream, Bernoulli's "
        + "equation between the two rooms, with the velocity head of the room air "
        + "neglected, gives the velocity in the crack for a difference \\(\\Delta p\\) "
        + "(Bird, Stewart and Lightfoot, Chapter 7).",
        eq: String.raw`\Delta p = \tfrac{1}{2}\,\rho\, v^2 \;\Rightarrow\; v = \sqrt{\frac{2\,\Delta p}{\rho}}` },
      { step: "The direction of that velocity is the sign of the pressure difference, so "
        + "the leak runs from clean to less clean exactly when the clean room is the "
        + "higher; the step \\(\\Delta p_\\mathrm{min}\\) is the margin kept over zero.",
        eq: String.raw`p_\mathrm{clean} - p_\mathrm{less} \ge \Delta p_\mathrm{min}` },
    ],
    formula: String.raw`p_i = p_{\mathrm{ref}(i)} + \Delta p_i, \qquad p_\mathrm{clean} - p_\mathrm{less} \ge \Delta p_\mathrm{min}, \qquad v = \sqrt{\frac{2\,\Delta p}{\rho}}`,
    where: [
      { sym: "p_i", means: "room i's pressure above outside, as the engine "
        + "resolves it", unit: "Pa" },
      { sym: "p_{\\mathrm{ref}(i)}", means: "the pressure of the room that room i is "
        + "declared against (relativeTo); zero for outside", unit: "Pa" },
      { sym: "\\Delta p_i", means: "the difference room i declares against it "
        + "(pressure)", unit: "Pa" },
      { sym: "p_\\mathrm{clean}", means: "the pressure of the cleaner of two "
        + "connected rooms", unit: "Pa" },
      { sym: "p_\\mathrm{less}", means: "the pressure of the less clean one",
        unit: "Pa" },
      { sym: "\\Delta p_\\mathrm{min}", means: "the step the case declares "
        + "(cascade minimumStep)", unit: "Pa" },
      { sym: "\\Delta p", means: "the pressure difference across a closed door",
        unit: "Pa" },
      { sym: "\\rho", means: "the density of the air", unit: "kg/m3" },
      { sym: "v", means: "the velocity of the air in the crack", unit: "m/s" },
    ],
    note: "In the engine: the chain is added in BuildingLayout.cpp where the pressure of "
      + "each room is resolved, and the rule is cascadeCheck, finding cascade.  The "
      + "10 Pa guidance value is Annex 1 para 4.14.  The velocity is the chapter's "
      + "arithmetic; the engine publishes pressures and findings only.",
  },
  {
    n: 4,
    title: "Airlocks: cascade, bubble and sink",
    body: "Annex 1 asks for an airlock wherever people or material move between grades, "
      + "separate ones for personnel and material where possible, with doors that are not "
      + "opened together; its glossary describes an airlock as an enclosed space with "
      + "interlocked doors that keeps the pressure difference between its neighbours.  "
      + "What an airlock does is set by its pressure, and the case declares which of "
      + "three it is.  A cascade airlock lies between its two sides, one more step down "
      + "the cascade.  A bubble airlock is above both sides by the step, so air leaves "
      + "through both doors and air from either side is pushed back.  A sink airlock is "
      + "below both by the step, so air enters through both doors and is exhausted, and "
      + "what is in the air on one side is drawn away from the other.  Both reduce what "
      + "crosses with the doors closed and neither proves that nothing does.  The "
      + "engine does not take the word on trust: it checks the declared regime against "
      + "the declared pressures.  A cascade airlock must also separate its two sides "
      + "by the cascade step, and a door to an airlock is left out of the direct "
      + "cascade check, because the airlock rule speaks for it.",
    derivation: [
      { step: "Air crosses each door from the higher pressure to the lower.  At the "
        + "airlock the two doors lead to spaces j of pressures \\(p_j\\), and the flow "
        + "through door j leaves the airlock when \\(p_\\mathrm{AL} - p_j > 0\\).",
        eq: String.raw`\operatorname{sgn}\,(p_\mathrm{AL} - p_j)` },
      { step: "Bubble: both signs positive, with margin at least the step over the "
        + "highest neighbour.  Sink: both negative, with margin at least the step under "
        + "the lowest neighbour.  Cascade: one positive and one negative, the airlock "
        + "strictly between its neighbours.",
        eq: String.raw`\text{bubble: } p_\mathrm{AL} - \max_j p_j \ge \Delta p_\mathrm{min}, \qquad \text{sink: } \min_j p_j - p_\mathrm{AL} \ge \Delta p_\mathrm{min}, \qquad \text{cascade: } \min_j p_j < p_\mathrm{AL} < \max_j p_j` },
    ],
    formula: String.raw`\text{bubble: } p_\mathrm{AL} - \max_j p_j \ge \Delta p_\mathrm{min}, \qquad \text{sink: } \min_j p_j - p_\mathrm{AL} \ge \Delta p_\mathrm{min}, \qquad \text{cascade: } \min_j p_j < p_\mathrm{AL} < \max_j p_j`,
    where: [
      { sym: "p_\\mathrm{AL}", means: "the airlock's pressure above outside",
        unit: "Pa" },
      { sym: "j", means: "one of the spaces the room or airlock opens on, "
        + "through a door, a stair or a lift" },
      { sym: "p_j", means: "the pressure of space j above outside (outside "
        + "itself counts as zero)", unit: "Pa" },
      { sym: "\\Delta p_\\mathrm{min}", means: "the cascade step the case declares",
        unit: "Pa" },
    ],
    note: "In the engine: the airlock rule of BuildingLayout.cpp, finding airlockRegime, "
      + "with the cascade asked of the two sides across a cascade airlock.  Paraphrased "
      + "from Annex 1 paras 4.12 and 4.13 and the glossary.",
  },
  {
    n: 5,
    title: "Gowning",
    body: "People are the largest source of particles in a clean room, so they change "
      + "their clothes on the way in, in a gowning room: a personnel airlock where "
      + "garments change.  Annex 1 describes personnel airlocks as stages of increasing "
      + "cleanliness and asks that the last stage be, at rest, of the grade of the room "
      + "it leads to.  The engine walks every personnel flow room by room and keeps one "
      + "number, the rank for which the person is gowned: the rank of the last gowning "
      + "room passed.  Outside, or a CNC room, drops the gown.  Entering a graded room "
      + "cleaner than the gown is announced.",
    formula: String.raw`r_\mathrm{room} \le g`,
    where: [
      { sym: "r_\\mathrm{room}", means: "the rank of a graded room the person "
        + "enters (section 1's r)" },
      { sym: "g", means: "the rank of the last gowning room passed since the "
        + "flow last left outside or a CNC room; minus one when none" },
    ],
    note: "In the engine: the walk over each personnel flow in BuildingLayout.cpp, "
      + "finding ungownedEntry.  Paraphrased from Annex 1 para 4.12.",
  },
  {
    n: 6,
    title: "Containment of a potent ingredient",
    body: "Some active ingredients are potent enough that the dust of a few milligrams "
      + "is a hazard to the people who breathe it.  How potent a substance is for this "
      + "purpose is a band set from its toxicology, the occupational exposure band, which "
      + "the supplier's safety data sheet and the company's industrial hygienists "
      + "provide.  The engine takes no exposure band.  The case says a room is "
      + "contained, with its reason, and the engine asks two things of that room.  It is "
      + "below its neighbours by the step, so the air moves in and the dust stays in: "
      + "the cascade turned round, which Annex 1 para 4.14 allows by letting the "
      + "pressures be modified for hazardous materials.  And it opens only on another "
      + "contained room or through a bubble or sink airlock, never directly onto a "
      + "corridor.  The corridor is held clean and high and the suite low, and the "
      + "airlock reconciles them.  The spray-drying suite of the teaching building is "
      + "contained.  Its airlocks are sinks, at 5 Pa, and the suite itself is at 15 Pa, "
      + "above its airlocks.  Air leaves the suite into each sink and is exhausted there, "
      + "while air from the dispensary, or on the far side the blending room, enters the "
      + "same sink from its other door, so the design intent is that the suite's air "
      + "does not reach the dispensary.  The pressures support that intent with the "
      + "doors closed; they do not demonstrate it.  A sink is lower than the contained "
      + "room by design, and the engine exempts a sink from the rule that a contained "
      + "room be below its neighbours.  A bubble loses the exemption: the suite must "
      + "then be below it by the step.  A cascade airlock passes the room's air to the "
      + "next room, which a contained room must not do, and the engine says so.",
    formula: String.raw`p_j - p_\mathrm{c} \ge \Delta p_\mathrm{min} \quad \text{for every neighbour } j \text{ that is not a sink airlock}`,
    where: [
      { sym: "p_j", means: "the pressure of the space the contained room opens on",
        unit: "Pa" },
      { sym: "p_\\mathrm{c}", means: "the contained room's pressure above "
        + "outside", unit: "Pa" },
      { sym: "\\Delta p_\\mathrm{min}", means: "the cascade step the case declares",
        unit: "Pa" },
    ],
    note: "In the engine: the containment word is read with the room; the rules are the "
      + "access test and the pressure test of BuildingLayout.cpp, findings "
      + "containmentAccess and containmentNotNegative; the cascade is not asked between a "
      + "contained room and one that is not, because the two rules would contradict each "
      + "other.  Annex 1 para 4.14.",
  },
  {
    n: 7,
    title: "Flows of people, material and waste",
    body: "Three things move through a tablet plant.  People come in from the street, "
      + "gown and go to work.  Material comes in raw and leaves packed, one way, without "
      + "returning through a room it has left; a room it returned to would hold clean "
      + "and less clean product together.  Waste leaves by its own route.  The engine "
      + "reads each flow as the list of spaces it passes through and checks it against "
      + "the rules the building declares.  The one-way material rule is a way of "
      + "organising this plant and a GMP requirement of none: campaigns, closed systems "
      + "and separation in time can justify another arrangement, and each needs its own "
      + "analysis.  Every step of a flow crosses a declared door, stair or lift; people "
      + "use personnel airlocks and material and waste use material airlocks; a material "
      + "flow enters no room twice; and a room that a personnel flow and the material "
      + "flow both pass through is a crossing, as is a room the waste and the material "
      + "both pass through.  The first and last rooms of a flow are where it starts and "
      + "ends, the room an operator works in, so meeting there is the work and not a "
      + "crossing.  Where two flows must share a room, one corridor in a small plant, the "
      + "case declares the room shared with its reason, closed containers or separation "
      + "in time by procedure, and the engine requires the reason.  A route may use only "
      + "doors that exist and still be a poor one: a single central corridor carrying "
      + "operators, rejects and product is the textbook objection to the layout of a "
      + "small plant, and the answer is a separate material route or a shared "
      + "declaration with a reason that someone defends.",
    note: "In the engine: the flow walk of BuildingLayout.cpp; findings flowBreak (a step "
      + "through a wall), wrongAirlock, materialRevisit, flowCrossing and "
      + "wasteMeetsMaterial; the reason of a shared room is read with the block.",
  },
  {
    n: 8,
    title: "Solvents and hazardous areas",
    body: "An amorphous solid dispersion, the drug dissolved in a polymer so that it "
      + "stays amorphous and dissolves well, is often made by spray drying a solution in "
      + "an organic solvent.  The suite where the solvent evaporates is a hazardous area.  "
      + "The European workplace directive on explosive atmospheres classifies a place by "
      + "how often and how long an explosive atmosphere is present: for a gas or vapour, "
      + "zone 0 where it is present continuously, for long periods or frequently; zone 1 "
      + "where it is likely occasionally in normal operation; zone 2 where it is unlikely "
      + "in normal operation and short-lived if it occurs; and zones 20, 21 and 22 the "
      + "same for a cloud of combustible dust, which a dryer's powder can be, the "
      + "directive counting a layer of dust as a source too.  The suite is a room of its "
      + "own, zoned, and kept away from ignition sources such as switchgear and motors "
      + "that are not rated for the zone.  A room is a zone because of its sources of "
      + "release, their grade, the ventilation and its availability, and a "
      + "classification study sets the zone and its extent; this chapter makes no such "
      + "study, so the zone of each room is an input the case declares.  The case "
      + "declares the zone of each room with its source, which rooms are ignition "
      + "sources with the reason, and the separation between them.  The engine "
      + "announces a hazardous-area room that is itself an ignition room, one that opens "
      + "on such a room through a door, or one closer to it than the separation, the "
      + "distance being the clear distance between the two room volumes.  It also "
      + "announces a building with both kinds of room and no declared separation, rather "
      + "than pass it.  The check is geometric.  Explosion venting or suppression, the "
      + "certification of the electrical equipment, an exterior wall to vent through and "
      + "the extent of each zone come from a classification study and a design "
      + "that the check does not reach.",
    derivation: [
      { step: "Along one axis the clear distance of two intervals is zero when they "
        + "overlap and the gap between the nearer ends otherwise.",
        eq: String.raw`g_x = \max\left(0,\; x_{1,\min} - x_{2,\max},\; x_{2,\min} - x_{1,\max}\right)` },
      { step: "The distance between two boxes is the minimum of the distance between a "
        + "point of one and a point of the other.  The squared distance is a sum over the "
        + "axes of independent terms, so its minimum is the sum of the per-axis minima, "
        + "which are the gaps.",
        eq: String.raw`s = \sqrt{g_x^2 + g_y^2 + g_z^2}` },
    ],
    formula: String.raw`s = \sqrt{g_x^2 + g_y^2 + g_z^2} \ge s_\mathrm{ATEX}`,
    where: [
      { sym: "s", means: "the clear distance between the two room volumes "
        + "(zero when they touch)", unit: "m" },
      { sym: "g_x", means: "the gap between the two rooms along x (zero if "
        + "their x ranges overlap)", unit: "m" },
      { sym: "g_y", means: "the same along y", unit: "m" },
      { sym: "g_z", means: "the same in height", unit: "m" },
      { sym: "x_{1,\\min}", means: "the lower x bound of room 1", unit: "m" },
      { sym: "x_{1,\\max}", means: "the upper x bound of room 1", unit: "m" },
      { sym: "x_{2,\\min}", means: "the lower x bound of room 2", unit: "m" },
      { sym: "x_{2,\\max}", means: "the upper x bound of room 2", unit: "m" },
      { sym: "s_\\mathrm{ATEX}", means: "the separation the case declares "
        + "(atexSeparation distance)", unit: "m" },
    ],
    note: "In the engine: boxGap and the ATEX test of BuildingLayout.cpp, finding "
      + "atexIgnition, and atexSeparationUndeclared where no separation is declared.  "
      + "Zone definitions paraphrased from Directive 1999/92/EC, Annex I.",
  },
  {
    n: 9,
    title: "Escape",
    body: "Every room has a way out to the open air through doors and stairs.  A lift "
      + "is not one: in a fire it is the one way down that nobody may use.  The engine "
      + "walks the openings from outside inwards, leaving lifts out, and announces every "
      + "room it cannot reach.  The check is a reachability test of the declared "
      + "openings and certifies no evacuation: travel distance, exit width and the "
      + "number of exits are outside it.  In the teaching building the electrical "
      + "room upstairs is reached by a stair; as a lift it is left without a way out, and as a door "
      + "it is a building that cannot exist, because a door joins two rooms of one "
      + "floor.",
    note: "In the engine: the walk over the openings in BuildingLayout.cpp, finding "
      + "noEscape, with lifts left out; a door between two floors stops the run.",
  },
  {
    n: 10,
    title: "A tablet plant of the corpus",
    body: "The teaching building is small on purpose: every rule holds, and each example "
      + "breaks one.  The corpus carries a whole oral-solid-dose plant with its building "
      + "declared, the apalutamide tablet case written for a student project group: "
      + "dozens of rooms on two floors, contained suites, flows of all three kinds and a "
      + "shared room with its reason.  Its building block reads with the same questions "
      + "as the sections above: the grade of each room, the pressure it is declared "
      + "against, the airlock it is reached through, who walks through it and where its "
      + "air goes.  The findings the engine raises on it and the values that the case "
      + "marks as author-set assumptions are the group's to review.",
  },
];

/** The quantities and assumptions this chapter's checks stop at. */
export const GMP_LAYOUT_LIMITS: readonly LessonLimit[] = [
  { id: "hvac", title: "Air systems",
    body: "A grade is a word the case declares.  The air changes, the supply and extract "
      + "flows that hold each pressure, the filter classes, the air-handling units "
      + "behind them and the particle or microbial limits of a grade are outside the "
      + "check." },
  { id: "doors", title: "Door positions and widths",
    body: "A door is an opening between two rooms that share a wall.  Where on the wall "
      + "it is, how wide it is, which way it swings, whether it is interlocked and the "
      + "width of the corridors are outside the grammar." },
  { id: "travel", title: "Travel distances",
    body: "Escape is reachability through doors and stairs.  The length of the route to "
      + "an exit and the number of exits a room needs are outside the check." },
  { id: "recovery", title: "Pressure dynamics",
    body: "Every pressure is a declared steady value.  What happens while a door is "
      + "open, how fast a room recovers its grade after a disturbance and the alarms on "
      + "a pressure difference are outside the model; the crack velocity of section 3 "
      + "is the chapter's own arithmetic at a steady difference." },
  { id: "penetrations", title: "Pipes and ducts through walls",
    body: "A pipe or a duct that crosses the wall of a room, and how it is sealed, is "
      + "outside the check." },
  { id: "judgement", title: "The declared grades, pressures, zones and distances",
    body: "The engine checks the building against what the case declared.  Whether a "
      + "room should be grade D, whether 10 Pa is enough, whether a powder needs "
      + "containment and whether a zone is the right one belong to the project's risk "
      + "assessment, defended with a source.  A building that raises no finding obeys "
      + "the rules of this example; it is not shown to be GMP-compliant, contained or "
      + "safe from ignition." },
  { id: "host", title: "The host case",
    body: "The building is checked inside a copy of the tutorial sprayDryer07_design, "
      + "which dries an aqueous sucrose solution with hot air; the suite is declared a "
      + "gas zone 1 solvent suite for the examples.  Every room, grade, pressure and "
      + "distance of the teaching building is an author-set assumption except the 10 Pa "
      + "step." },
];

/** The problems: each tests a section and names it; the worked answer is the feedback. */
export const GMP_LAYOUT_QUIZ: readonly QuizQuestion[] = [
  {
    id: "two-rules", steps: [3, 4],
    q: "The coating room is lowered to 15 Pa, packaging is at 5 Pa and the cascade airlock between them is at 15 Pa.  The step is 10 Pa.  Which finding does the engine raise?",
    options: [
      "None: the room is exactly 10 Pa above packaging",
      "The cascade rule, because 15 Pa is below 25 Pa",
      "Both the cascade rule and the airlock rule",
      "The airlock rule only: the airlock is not strictly between 5 Pa and 15 Pa, although the room is 10 Pa above packaging",
    ],
    correct: 3,
    feedback: "The cascade is asked across the airlock, 15 - 5 = 10 Pa, which "
      + "meets the step.  The airlock rule asks for a pressure strictly between "
      + "its neighbours, and 15 Pa is not between 5 Pa and 15 Pa "
      + "(sections Pressure and the cascade, Airlocks).",
  },
  {
    id: "sink", steps: [4, 6],
    q: "Why can the airlock of a contained room be a sink, at a lower pressure than the suite it serves?",
    options: [
      "Because sinks are always cleaner",
      "A contained room needs no airlock",
      "A mistake that the engine overlooks",
      "Air leaves the suite into the sink and is exhausted there, so the suite's powder does not reach the neighbouring room",
    ],
    correct: 3,
    feedback: "For a contained room the powder stays in, so the cascade is "
      + "turned round; the sink is exempt from the usual rule for this "
      + "reason (sections Containment of a potent ingredient and Airlocks).",
  },
  {
    id: "lift", steps: [9],
    q: "Why does the escape check leave lifts out of the walk?",
    options: [
      "Lifts are too slow",
      "A lift is not an exit: in a fire it is the one way nobody may use",
      "Lifts lack doors",
      "Lifts are always on the ground floor",
    ],
    correct: 1,
    feedback: "The engine walks the openings from outside inwards without "
      + "lifts and announces every room it cannot reach; it is a geometric "
      + "check and certifies no evacuation (section Escape).",
  },
  {
    id: "crack-velocity", steps: [3],
    q: "Air of density 1.2 kg/m3 leaks through a sharp-edged crack of a closed door at a pressure difference of 10 Pa.  What is the velocity in the crack?",
    options: ["0.4 m/s", "2.9 m/s", "4.1 m/s", "16.7 m/s"],
    correct: 2,
    feedback: "v = sqrt(2 x 10 / 1.2) = sqrt(16.67) = 4.08 m/s, so 4.1 m/s.  "
      + "The velocity grows as the square root of the difference: 25 Pa gives "
      + "6.5 m/s (section Pressure and the cascade).",
  },
  {
    id: "chain-pressure", steps: [3],
    q: "A sink airlock is declared 20 Pa below a dispensary that is 25 Pa above outside.  What pressure above outside does the engine resolve for the airlock?",
    options: ["5 Pa", "-20 Pa", "45 Pa", "25 Pa"],
    correct: 0,
    feedback: "The chain adds the declared differences: -20 + 25 = 5 Pa above "
      + "outside (section Pressure and the cascade).",
  },
  {
    id: "airlock-class", steps: [4],
    q: "An airlock at 15 Pa opens on a room at 25 Pa and on a room at 5 Pa.  The step is 10 Pa.  Which regime can it be declared without a finding?",
    options: [
      "A sink: it is below the higher room",
      "A bubble: it is above the lower room by 10 Pa",
      "A cascade airlock: it lies strictly between 5 Pa and 25 Pa",
      "Any of the three",
    ],
    correct: 2,
    feedback: "Bubble needs p - 25 >= 10, which 15 Pa fails (-10).  Sink needs "
      + "5 - 15 >= 10, which fails (-10).  Cascade needs 5 < 15 < 25, which "
      + "holds (section Airlocks).",
  },
  {
    id: "atex-distance", steps: [8],
    q: "Two rooms have a gap of 6 m along x, 4 m along y and 1 m in height between their volumes.  What clear distance does the engine measure, and does a separation of 8 m hold?",
    options: [
      "7.3 m, and the separation fails",
      "11 m, and the separation holds",
      "7.3 m, and the separation holds",
      "6 m, and the separation fails",
    ],
    correct: 0,
    feedback: "s = sqrt(6^2 + 4^2 + 1^2) = sqrt(53) = 7.28 m, below 8 m, so an "
      + "atexIgnition finding is raised.  Adding the gaps (11 m) overstates the "
      + "distance (section Solvents and hazardous areas).",
  },
];
