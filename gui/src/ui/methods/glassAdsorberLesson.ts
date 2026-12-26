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
  The chapter "The glass adsorption column" as DATA (tool id `glass-adsorber`;
  BACKLOG C705, slices A2 to A5).  NO RESULT NUMBER IS TYPED HERE: every
  time, pressure and fraction on the page is read from the engine's run of
  batch/adsorber/batch31_glass_bed_packings by case/glassBed.ts, or from the
  recorded positions of the zone by glassZoneFigures.tsx.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import { ZONE_BEDS, meshExcess } from "./glassZoneFigures.js";

const mm = (m: number): string => `${(1000 * m).toFixed(0)} mm`;

export const GLASS_ADSORBER_OPENING = "A fixed bed of adsorbent in a glass tube is the laboratory form of the "
  + "breakthrough experiment: a gas of 15 % CO2 in nitrogen flows down through the bed, the adsorbent takes the CO2 up, "
  + "and the analyzer at the outlet stays near zero until the front reaches the end of the bed.  The packing is the "
  + "choice: the size and shape of the particles and the material.  The picture below is the engine's run of the "
  + "bed in time, drawn at true scale in a 50 mm glass column with 0.50 m of packed bed.  The packing changes the "
  + "pressure drop and the width of the front; the material changes how long the bed lasts.";

export const GLASS_ADSORBER_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What the glass shows",
    body: "The column is drawn at its true size: a bore of 50 mm, a wall of 3.5 mm, 0.50 m of packed bed on a "
      + "sintered support, the gas entering at the top and leaving at the foot.  Only the layer of particles against "
      + "the glass is drawn, each at its true size; where there are too many to draw one by one, or the grains are "
      + "below the resolution of the picture (the powder), that layer is a surface of discs at the true pitch.  "
      + "Beside the column are the instruments of the experiment: the rotameter on the feed, the differential "
      + "pressure across the bed, the pressures at the two ends, the CO2 analyzer on the outlet and a chart "
      + "recorder drawing the {@breakthrough-curve|breakthrough curve}.  This adsorbent does not change color as it loads; what moves is "
      + "the instruments.  That is the mode Real glass.  Two other modes stand above the picture: Augmented paints on "
      + "the same column what the eye cannot see, and Schematic draws it as a section with its curves; the section "
      + "Where the front is reads them.",
  },
  {
    n: 2,
    title: "The instruments and where each number comes from",
    body: "The differential pressure is the engine's {@ergun-equation|Ergun} pressure drop of the bed, read from its KPI "
      + "(deltaP_first_to_out_Pa); it is measured from the center of the first cell of the mesh to the outlet, "
      + "half a cell short of the inlet face, and the display says so.  The two pressure displays and the "
      + "analyzer are the engine's pressures and outlet CO2 fraction at the instant shown.  The rotameter shows the "
      + "superficial velocity of the case; the height of its float is drawn for the eye.  The chart marks the "
      + "times at which the outlet reaches 5, 50 and 95 % of the feed and the {@stoichiometric-time|stoichiometric time}, all read "
      + "from the engine.  A gas bed does not bubble and 100 Pa does not move a dial, so none is drawn.",
  },
  {
    n: 3,
    title: "Capacity used and the unused bed",
    body: "The page divides two engine times.  The fraction of the bed's capacity used when the outlet first "
      + "reaches 5 % of the feed is \\(t_{5}/t_{st}\\), and the length of the bed that has not yet worked, the "
      + "length of unused bed, is the rest of the length.  A sharper front gives a smaller unused length.",
    formula: String.raw`L_{UB} = L\left(1 - \frac{t_5}{t_{st}}\right)`,
    where: [
      { sym: "L_{UB}", means: "length of unused bed", unit: "m" },
      { sym: "L", means: "length of the packed bed", unit: "m" },
      { sym: "t_5", means: "breakthrough time, outlet at 5 % of the feed (engine)", unit: "s" },
      { sym: "t_{st}", means: "stoichiometric time of the bed (engine)", unit: "s" },
    ],
  },
  {
    n: 4,
    title: "What the engine computed and what is assumed or drawn",
    body: "Computed by the engine: the breakthrough and stoichiometric times, the pressure drop of the Ergun "
      + "equation, the outlet fraction against time, the loading of the bed.  Also the engine's: the gas, the solid and the pressure "
      + "in each cell along the bed.  Computed by the page: the two "
      + "ratios of the section Capacity used and the unused bed, and the edges, the length and the velocity of the zone.  Assumed, as the case states them: the particle diameters, the porosity and tortuosity "
      + "of the particle, the crystal diffusion, the voidage of the extrudates and the three isotherms, which are "
      + "teaching data of a sample, not measurements of a real sample.  The extrudate is drawn as a cylinder of 1.6 by "
      + "3.2 mm; the engine knows a particle only as the sphere of equal volume and a sphericity, and integrates "
      + "that.  Drawn for the eye (illustrative): the color and surface of the adsorbent, the arrangement of the particles, "
      + "the height of the float in the rotameter, the tubing, the room, and the choice of downflow (the engine has "
      + "no gravity, so the direction changes nothing in its numbers).",
  },
  {
    n: 5,
    title: "Time: the cursor and the clock",
    body: "The engine integrated the bed in time and the picture replays its instants.  The cursor runs from the "
      + "start of the run to its end; Play moves it at the rate printed beside the button (model seconds per "
      + "second of the clock), Pause holds it, and the slider puts it anywhere.  Between two engine instants the "
      + "instruments show the straight line between the two, never a number the engine did not compute.  The "
      + "analyzer and the chart recorder follow the cursor: the curve is drawn up to it.  With reduced motion "
      + "requested the picture holds still at the cursor and Play is off; the slider still works.  Sound is off until its button is pressed: the level of the hiss is the "
      + "feed velocity of the case over the full scale of the rotameter, and one blip sounds when the cursor passes the engine's "
      + "breakthrough time (a higher pitch for the second bed); the loudness follows the case, the timbre is "
      + "synthesized and illustrative.",
  },
  {
    n: 6,
    title: "Where the front is: the zone inside the bed",
    body: "The analyzer says when the CO2 leaves the bed.  It says nothing of where the CO2 was before.  The engine "
      + "knows: at each instant it gives, for each of the 30 slices (cells) of the bed, the concentration \\(c\\) of CO2 in the gas "
      + "and the loading \\(q\\), the CO2 held by one kilogram of adsorbent.  Both are easier to read as fractions.  "
      + "\\(c/c_\\mathrm{in}\\) compares the gas with the feed.  \\(q/q^*\\) compares the solid with the most it "
      + "could hold in contact with the feed, the loading \\(q^*\\) of equilibrium.  A fraction of 1 means that the "
      + "place has finished its work, and 0 that it has not begun.\n\n"
      + "In the mode Augmented each particle takes the color of its \\(q/q^*\\): blue is clean, amber is loaded.  The strip "
      + "beside the glass shows \\(c/c_\\mathrm{in}\\) in the same colors.  The mode Schematic draws both fractions against "
      + "the distance from the inlet, which is at the top.  A click on the bed, or the slider under the picture, reads the "
      + "values at one height.\n\n"
      + "Three things are worth watching while the clock runs.  First, the bed does not fill evenly.  It is loaded at the top "
      + "and clean at the foot, and the change takes place in a band between the two, the mass-transfer zone.  Only there does "
      + "the solid still take up CO2.  The white rings mark its edges, where \\(c/c_\\mathrm{in}\\) is 0.95 (the trailing "
      + "edge) and 0.05 (the leading edge).  Second, the zone travels, and far more slowly than the gas, because each slice of the bed must be "
      + "loaded before the next one receives CO2.  The pink line is the stoichiometric front: the place that a front without any width would have "
      + "reached.  It crosses the bed in the {@stoichiometric-time|stoichiometric time}, so its velocity is \\(L/t_{st}\\), and the zone "
      + "keeps pace with it.  Third, the zone opens quickly at the start and then more and more slowly.  Slow uptake widens it.  The curved "
      + "isotherm narrows it: gas of high concentration travels faster than gas of low concentration, so the back of the zone catches up with its front.  "
      + "When the two effects balance, the length stays the same to the end of the bed.\n\n"
      + "The length can be checked from outside.  A zone that no longer changes takes the time from \\(t_5\\) to \\(t_{95}\\) "
      + "to leave the bed, so its length is that time multiplied by its velocity.",
    formula: String.raw`u_\mathrm{sh} = \frac{L}{t_{st}}, \qquad L_\mathrm{MTZ} \approx u_\mathrm{sh}\,(t_{95} - t_5)`,
    where: [
      { sym: "u_\\mathrm{sh}", means: "velocity of the stoichiometric front", unit: "m/s" },
      { sym: "L", means: "length of the packed bed", unit: "m" },
      { sym: "t_{st}", means: "stoichiometric time of the bed (engine)", unit: "s" },
      { sym: "L_\\mathrm{MTZ}", means: "length of the mass-transfer zone, between the two edges", unit: "m" },
      { sym: "t_{95}", means: "time at which the outlet reaches 95 % of the feed (engine)", unit: "s" },
      { sym: "t_5", means: "breakthrough time, outlet at 5 % of the feed (engine)", unit: "s" },
    ],
    leadsTo: {
      tool: "breakthrough",
      toolLabel: "Bed",
      stepTitle: "Mass-transfer zone",
      body: "The chapter Bed gives the width of a settled zone in closed form, from the uptake coefficient and the "
        + "curvature of the isotherm.",
    },
  },
  {
    n: 7,
    title: "Two beds on one clock",
    body: "Choose two packings and answer first: which bed breaks through first, and which costs more pressure?  "
      + "Then run both.  The engine integrates each bed on its own; the page draws the two columns in one scene "
      + "under one clock, tabulates the numbers of the two beds with the ratio of the second to the first (a "
      + "division of the page), and draws both curves on one chart.  The default pair is the same 13X in beads of "
      + "4 mm and of 1 mm: the particle alone.  The other pair is the 13X against the activated carbon at the "
      + "same size: the material alone.  The three modes work on the pair too: the Augmented mode shows the longer zone of the "
      + "larger beads, and one height is read in both beds.",
  },
];

export const GLASS_ADSORBER_LIMITS: readonly LessonLimit[] = [
  {
    id: "zone-on-a-coarse-mesh",
    title: "The zone is read on 30 cells",
    body: "A cell is 17 mm of bed, and the edges of the zone are read on the straight line between two cell centers; nothing is read in the "
      + `half cell at each end.  The coarse mesh also widens the zone a little.  On ${ZONE_BEDS[0]!.mesh.nCells} cells the zone of the 4 mm beads is `
      + `${mm(meshExcess(ZONE_BEDS[0]!))} shorter and that of the 1 mm beads ${mm(meshExcess(ZONE_BEDS[1]!))} shorter, at the same instant.  The narrower the zone, the more the mesh counts.  `
      + "In time, the engine keeps a profile at every second instant, and the page draws the straight line between two.  With the fastest feed the "
      + "front travels far from one profile to the next, and the zone drawn between them is a few percent too long; at a kept instant it is exact to the mesh.",
  },
  {
    id: "one-loading-per-height",
    title: "One loading for each height",
    body: "The engine gives one loading for all the particles of a slice, the mean over each particle.  In a real bed the outside of a "
      + "particle loads before its center, and the gas runs faster along the wall, so the edges of a real zone are neither flat nor so clean.  "
      + "The colors belong to the drawing: nobody sees them in a real column, and the profile of this bed has not been compared with a measured one.",
  },
  {
    id: "gas-bed-one-dimension",
    title: "A gas bed in one dimension",
    body: "The engine's fixed bed is a gas bed along one axis.  Gravity, fluidization, wall channeling (the bore "
      + "is 12.5 particle diameters at 4 mm) and attrition lie outside the model; the bed is isothermal by "
      + "declaration, so the temperature wave of a real bed is left out of the picture.  A liquid-phase bed is "
      + "outside the engine.",
  },
  {
    id: "equivalent-sphere",
    title: "The particle is a sphere",
    body: "Only particles are offered: the engine tells rings, saddles, monoliths and structured packings "
      + "from a sphere by nothing, so they would be decoration.  An extrudate enters as its volume-equivalent sphere.",
  },
  {
    id: "assumed-sample-data",
    title: "Assumed sample data",
    body: "The isotherm records are teaching data (quality teachingOnly) and the particle numbers are the "
      + "case's declared values.  Measure them on the real sample before using a result for design.",
  },
];

// ---- the problems: open, the worked solution apart from the statement -----------

export interface GlassProblem { n: number; title: string; statement: string }

/** Statements carry case inputs only; the solutions are computed from the engine's runs
 *  (glassBedProblems.ts).  No multiple choice. */
export const GLASS_ADSORBER_PROBLEMS: readonly GlassProblem[] = [
  {
    n: 1, title: "Which bed breaks through first?",
    statement: "Two beds of the same 13X, 0.50 m long, take the same feed of 15 % CO2 in nitrogen at 0.05 m/s.  "
      + "They differ in the particle alone: beads of 4 mm and beads of 1 mm.  Before anything is run, the question is which "
      + "bed breaks through first and which costs more pressure.  Then read, in the comparison, the breakthrough "
      + "time and the pressure drop of each, the two ratios, and the stoichiometric time of each, and whether "
      + "the prediction held and what the stoichiometric times say about the capacity of the two beds.",
  },
  {
    n: 2, title: "Capacity used and the unused bed",
    statement: "From the breakthrough time t_5 and the stoichiometric time t_st of the 4 mm bed and of the 1 mm bed "
      + "of Problem 1, calculate for each the capacity used at breakthrough and the length of unused bed of the "
      + "0.50 m, and by how many millimeters the finer particle shortens the unused length.",
  },
  {
    n: 3, title: "Why the powder is not used in a bed",
    statement: "A powder of 0.2 mm gives the narrowest front of the packings of the page.  From its run, calculate "
      + "its capacity used at breakthrough and its unused length, read its pressure drop (first cell center to outlet), divide it "
      + "by the bed length, and express it as a fraction of the outlet pressure.  Compare it with the 4 mm bed and "
      + "say what the gain in unused length costs.",
  },
  {
    n: 4, title: "How long is the zone, and how fast does it travel?",
    statement: "The table of the section Where the front is gives the two edges of the mass-transfer zone of the 1 mm bed at "
      + "two instants, and its times at the outlet.  Calculate the length of the zone at both instants, the velocity of each edge "
      + "and the velocity L / t_st of the stoichiometric front, L being 0.50 m.  Then calculate the length again from the outlet alone, with "
      + "t_5 and t_95.  Say whether this zone has settled, and whether that of the 4 mm bed has.",
  },
];
