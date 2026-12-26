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
  The chapter "The glass column: a distillation column seen from inside", as
  DATA (tool id `glass-column`; BACKLOG C672 G6).  Short by design: the view
  carries the chapter, the text says what it shows, how to read a plate, and
  which of its parts the engine computed and which are drawn for the eye.

  NO RESULT NUMBER IS TYPED HERE.  Every temperature, composition and flow on
  the page is read from the engine's run of steady/distillation/column36_glass_pilot
  (or column35_glass_column, or totalReflux03_glass_pilot), by case/glassColumn.ts.  The sound mappings are
  those of ui/glassLab/soundMap.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";

export const GLASS_OPENING = "A distillation column is described as a stack of stages.  On each plate a vapor rising "
  + "from the plate below bubbles through a liquid that flows across the plate and down a downcomer to the plate "
  + "beneath.  On an ideal plate the liquid and the vapor that leave are in equilibrium at the plate's "
  + "temperature and pressure; a real plate stops short of it, by its efficiency.  The view below draws a laboratory glass column from the engine's solution of such a column "
  + "(a full MESH model, rated for tray hydraulics): the color, the temperature and the flows of each plate are "
  + "the engine's, the froth, the bubbles and the motion are drawn for the eye.  The pilot column is the case "
  + "shown first; the same pilot at total reflux, the experiment that measures the efficiency of its plates, and the "
  + "industrial column of the same mixture are selectable.";

export const GLASS_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What the view shows",
    body: "A feed enters at the feed stage of a vertical column of sieve plates.  The vapor rises from the "
      + "reboiler, a heated flask at the foot, through the holes of each plate; the liquid falls from plate to "
      + "plate through the downcomers.  At the top a {@total-condenser|total condenser} turns the vapor to liquid; part of it leaves "
      + "as distillate and the rest, the reflux, returns to the top plate.  The liquid at the foot leaves as "
      + "bottoms.  Each plate is colored by the mole fraction of the more volatile component in its liquid, on "
      + "the ramp of the legend.  In the schematic mode, arrow widths are proportional to the molar flows of the stages.  The "
      + "wheel scrolls the page, Ctrl and the wheel zoom the view, a drag turns it (two fingers on a phone), and a "
      + "click on a plate opens its card.",
  },
  {
    n: 2,
    title: "Reading a plate",
    body: "The card of a plate gives the temperature \\(T\\) of the stage, the mole fractions \\(x\\) of its liquid "
      + "and \\(y\\) of its vapor for each component, and the ratio \\(K = y/x\\) the page computes from them.  "
      + "\\(T\\), \\(x\\) and \\(y\\) are the engine's profile.  The molar flows of liquid \\(L\\) and "
      + "vapor \\(V\\) leaving the plate are the engine's where its profile publishes them; elsewhere the card "
      + "of the 3D view and the arrow widths of the schematic take them from the page's balance on the engine's "
      + "compositions and product flows, and every row of the card names its origin, engine or page.  Down the column \\(T\\) rises and "
      + "\\(x\\) of the more volatile component falls, since the liquid grows richer in the less volatile "
      + "component as it descends.  Where the case declares a hydraulic rating, the card also lists the flood "
      + "approach, the pressure drop and the downcomer backup of the plate; the flood approach sets how high the "
      + "illustrative froth is drawn and the backup sets the level of the liquid in the downcomer.  The last stage is the reboiler: it carries no tray and no rating, "
      + "and the figure numbers it on the reboiler.  Where the page derives the flows, it cuts the "
      + "column between plate \\(j\\) and plate \\(j+1\\) above the feed and balances the more volatile "
      + "component over the part above the cut, which gives the liquid leaving plate \\(j\\); the vapor "
      + "from plate \\(j+1\\) is that liquid plus the distillate.",
    formula: String.raw`L_j = D\,\frac{x_D - y_{j+1}}{y_{j+1} - x_j}`,
    where: [
      { sym: "L_j", means: "molar flow of liquid leaving plate j", unit: "kmol/h" },
      { sym: "D", means: "molar flow of distillate", unit: "kmol/h" },
      { sym: "x_D", means: "mole fraction of the more volatile component in the distillate", unit: "mol/mol" },
      { sym: "y_{j+1}", means: "mole fraction of the more volatile component in the vapor leaving plate j+1", unit: "mol/mol" },
      { sym: "x_j", means: "mole fraction of the more volatile component in the liquid leaving plate j", unit: "mol/mol" },
    ],
  },
  {
    n: 3,
    title: "The three modes",
    body: "Real glass draws the column as laboratory glassware, with the bubbling and the film of liquid in the "
      + "downcomers.  Augmented keeps the glass and adds the color of each plate, the engine's composition "
      + "on the ramp of the legend.  Schematic draws the same column as a process diagram, in flat "
      + "shapes, with the arrows of the flows and the labels of the stages, duties and products.  The three show one set of numbers; only the drawing changes.  Whole column shows every plate at once, "
      + "numbered from the top, and Close view goes to one plate.  Seen whole, the two columns differ in shape: the plates of the pilot stand 0.30 m apart in a bore of 0.18 m, those of the industrial "
      + "column 0.50 m apart in a bore of 1.35 m, so the wide column needs less height for each meter of its width.  A button on the toolbar "
      + "turns the sound on; it is off until pressed.",
  },
  {
    n: 4,
    title: "What the engine computed and what is illustrative",
    body: "Computed by the engine: the temperature, liquid and vapor composition of every stage, the product and "
      + "reflux flows, the condenser and reboiler duties, the flood approach, the pressure drop and the downcomer "
      + "backup of the rated plates.  Declared by the case: the weir height, at which the liquid of a plate is drawn, the plate "
      + "spacing and the bore.  Computed by the page from engine numbers, and marked so on the card: the "
      + "stage flows \\(L\\) and \\(V\\) where the profile carries none (the card says page).  Illustrative, drawn for the eye "
      + "and carrying no measurement: the froth and its height (a drawing law on the flood approach: the froth takes that share of the "
      + "free height, touches the plate above at 1, and above 1 drops are carried through that plate), the size and rise of the bubbles, the film and the motion "
      + "of the liquid, the {@film-condensation|condensate film} on the condenser coil (its thickness and the speed of its drops grow with the condenser duty, on a drawing scale), "
      + "the thickness of the reflux and distillate streams, the liquid level in the flask, the condenser coil, "
      + "the picture of a flooded plate, the size of the head and the flask beside the industrial column, and the timbre of the sound.  The sound follows engine numbers in its rate and loudness: "
      + "bubbling follows the vapor flow of each plate, relative to the largest; a flooded plate sounds lower "
      + "and at full level; boiling follows the reboiler duty; dripping follows the reflux flow.  Which sound is "
      + "made, its pitch and its envelope, are choices of the page.",
  },
  {
    n: 5,
    title: "A steady state, animated",
    body: "The engine solves the column at {@steady-state|steady state}: every flow and temperature is constant in time.  The "
      + "motion in the view animates that state; it shows where the flows go and how large they are relative "
      + "to one another.  It is not a start-up, a disturbance or a response in time, and no time scale of the "
      + "animation is a time scale of the column.  A dynamic column is a different model, not drawn here.",
  },
  {
    n: 6,
    title: "Total reflux: the efficiency of the plates",
    body: "In the laboratory the efficiency of the plates is measured at total reflux.  The column is charged, the "
      + "distillate valve stays shut and the flask is heated: nothing enters and nothing leaves, and all the "
      + "condensate returns to the top plate.  Between any two plates the liquid falling then has the flow and the composition of "
      + "the vapor rising, \\(y_{j+1} = x_j\\), so the {@operating-line|operating line} is the diagonal and the column gives the "
      + "largest separation its plates can make.  Samples of the liquid leaving the top and the bottom plate give "
      + "the number of {@equilibrium-stage|equilibrium stages} between them by the {@fenske-equation|Fenske equation}, "
      + "with the mean {@relative-volatility|relative volatility} of the two plates; that number over the plates that stand between the samples is "
      + "the overall efficiency.  Choose the pilot at total reflux above and turn the heater: each run adds a row to "
      + "the table.  As the boil-up rises the efficiency falls: slowly at first, because the vapor spends less "
      + "time in the liquid, and steeply when the plates come near flood, because the vapor carries drops of liquid to the plate above and undoes part of its work.  The "
      + "overall efficiency is not the {@stage-efficiency|Murphree efficiency} of a plate: one counts stages over the column, the other "
      + "compares the vapor leaving one plate with equilibrium, and the two differ where the slope of the "
      + "equilibrium curve differs from one.  In these runs the engine computes the Murphree efficiency of each plate "
      + "from its dimensions and the properties of the mixture; no measurement of this column stands behind it.  At the "
      + "low end of the heater the plates weep, which the engine flags and does not subtract from the efficiency.",
    formula: String.raw`E_o = \frac{1}{N_p - 1}\,\frac{\ln\!\left[\dfrac{x_T}{1 - x_T}\,\dfrac{1 - x_B}{x_B}\right]}{\ln \bar\alpha}`,
    where: [
      { sym: "E_o", means: "overall efficiency of the plates", unit: "1" },
      { sym: "N_p", means: "number of plates in the column; one fewer stand between the two samples", unit: "1" },
      { sym: "x_T", means: "mole fraction of benzene in the liquid leaving the top plate", unit: "mol/mol" },
      { sym: "x_B", means: "mole fraction of benzene in the liquid leaving the bottom plate", unit: "mol/mol" },
      { sym: "\\bar\\alpha", means: "relative volatility, geometric mean of the top and the bottom plate", unit: "1" },
    ],
  },
];

export const GLASS_LIMITS: readonly LessonLimit[] = [
  {
    id: "steady-state-only",
    title: "Steady state only",
    body: "The motion is an animation of a steady solution.  Hold-up, start-up and the response to a change of "
      + "reflux or feed are not computed by this page.",
  },
  {
    id: "drawn-for-the-eye",
    title: "Drawn for the eye",
    body: "Froth height, bubble size and the motion of the liquid are drawn from the flood approach and the vapor "
      + "flow in a way that looks right; they are not predictions of the froth of a real plate.  The condensate film on the coil "
      + "is drawn from the condenser duty in the same way.  The weir height, "
      + "plate spacing and diameter are those the case declares in its hydraulics block, drawn at one scale: 1 to 1 for "
      + "the pilot and 1 to 7.5 for the industrial column.  The head and the flask follow no scale.",
  },
  {
    id: "one-mixture",
    title: "One mixture and a rating",
    body: "The cases are benzene and toluene: the columns with a feed on the full MESH model, the column at total reflux "
      + "marched plate by plate from the flask, whose composition is given because a steady model keeps no hold-up.  The tray rating runs after the solution "
      + "and its pressure drop is not fed back; its range of validity is in the Theory Guide.",
  },
];
