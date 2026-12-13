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
  BACKLOG C705, slice A2: real mode).  NO RESULT NUMBER IS TYPED HERE: every
  time, pressure and fraction on the page is read from the engine's run of
  batch/adsorber/batch31_glass_bed_packings by case/glassBed.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const GLASS_ADSORBER_OPENING = "A fixed bed of adsorbent in a glass tube is the laboratory form of the "
  + "breakthrough experiment: a gas of 15 % CO2 in nitrogen flows down through the bed, the adsorbent takes the CO2 up, "
  + "and the analyser at the outlet stays near zero until the front reaches the end of the bed.  The packing is what "
  + "you choose: the size and shape of the particles and the material.  The picture below is the engine's run of the "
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
      + "pressure across the bed, the pressures at the two ends, the CO2 analyser on the outlet and a chart "
      + "recorder drawing the breakthrough curve.  This adsorbent does not change colour as it loads; what moves is "
      + "the instruments.",
  },
  {
    n: 2,
    title: "The instruments and where each number comes from",
    body: "The differential pressure is the engine's Ergun pressure drop of the bed, read from its KPI "
      + "(deltaP_first_to_out_Pa); it is measured from the centre of the first cell of the mesh to the outlet, "
      + "half a cell short of the inlet face, and the display says so.  The two pressure displays and the "
      + "analyser are the engine's pressures and outlet CO2 fraction at the instant shown.  The rotameter shows the "
      + "superficial velocity of the case; the height of its float is drawn for the eye.  The chart marks the "
      + "times at which the outlet reaches 5, 50 and 95 % of the feed and the stoichiometric time, all read "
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
      + "equation, the outlet fraction against time, the loading of the bed.  Computed by the page: the two "
      + "ratios of step 3.  Assumed, as the case states them: the particle diameters, the porosity and tortuosity "
      + "of the particle, the crystal diffusion, the voidage of the extrudates and the three isotherms, which are "
      + "teaching data of a sample, not measurements of yours.  The extrudate is drawn as a cylinder of 1.6 by "
      + "3.2 mm; the engine knows a particle only as the sphere of equal volume and a sphericity, and integrates "
      + "that.  Drawn for the eye: the colour of the adsorbent, the arrangement of the particles, the float of the "
      + "rotameter, the room.",
  },
];

export const GLASS_ADSORBER_LIMITS: readonly LessonLimit[] = [
  {
    id: "gas-bed-one-dimension",
    title: "A gas bed in one dimension",
    body: "The engine's fixed bed is a gas bed along one axis.  Gravity, fluidisation, wall channelling (the bore "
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
