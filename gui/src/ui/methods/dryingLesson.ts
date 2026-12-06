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
  The batch-drying lesson, as DATA -- the kremserLesson / hunterNashLesson
  shape, for the same reason: prose is the part of a tool that rots with
  nothing failing, and an argument held as data can be asserted to still say
  what it claims.

  THE LESSON: drying is not one operation, it is TWO, and they are controlled
  by different things.  While the surface stays wet the solid is barely in the
  problem at all -- the rate is set by the air film and the surface sits at the
  air's WET BULB.  Below the critical moisture the solid takes over, the rate
  falls, and the surface warms.  Students size the first period and pay for the
  second.

  EVERY CLAIM HERE WAS CHECKED AGAINST src/unitOperations/batch/BatchDryer.{H,cpp}
  AND AGAINST THE WITNESS tutorials/batch/drying/dryer01_sucrose_tray BEFORE IT
  WAS WRITTEN, and the ones the model does NOT support are labelled instead of
  dropped.  The two that matter most:

    * X_c is a DECLARED INPUT (`operation.criticalMoisture`), echoed back as a
      KPI.  Nothing here predicts it.
    * the solid's own temperature is NOT integrated.  The warm-up toward the
      dry bulb is real physics and is a named gap in this model, so the page
      says both halves rather than the flattering one.

  There is also no transfer CORRELATION anywhere in this unit: k_Y is declared
  sample/equipment data.  A step that spoke of Nusselt or Sherwood numbers
  would be describing a model this engine does not run.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const DRYING_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One curve, two completely different operations",
    body: "A drying test measures the moisture X left in the solid "
      + "as the minutes pass.  You might expect it to fall along one "
      + "straight line to dry; plot it against time and, for many "
      + "materials — this witness's among them — you get a straight stretch "
      + "that bends into a long tail.  The straight stretch is the "
      + "constant-rate period, where the drying flux (kg of water leaving "
      + "per square metre per second) does not change; the tail is the "
      + "falling-rate period, where the flux drops as the solid dries.  The "
      + "bend sits at the critical moisture X_c, and the tail ends at the "
      + "equilibrium moisture X_eq, the lowest moisture the air in contact "
      + "can bring the solid to.  Not for every material: a solid that "
      + "starts below its critical moisture, or whose water is bound rather "
      + "than free (many hygroscopic and biological materials), shows no "
      + "straight stretch at all and dries in the falling regime from the "
      + "start.  The curve below models the class that has one: there the bend is where the "
      + "operation changes hands: before it the rate is set by the air, "
      + "after it the rate is set by the solid.  Moisture is "
      + "counted on the dry basis — kg of water per kg of bone-dry solid — "
      + "because the dry solid is the one quantity in the tray that does not "
      + "change while it dries (so X can exceed 1: twice its dry weight in "
      + "water is X = 2).  First, why the straight stretch is straight.",
    formula: String.raw`X = \frac{m_\mathrm{moisture}}{m_\mathrm{drySolid}} \qquad [\text{kg/kg dry solid}]`,
    where: [
      { sym: "X", means: "The moisture content on the dry basis: kg of "
        + "moisture per kg of bone-dry solid.  The dry solid is the one thing "
        + "drying does not change, which is what turns a moisture balance "
        + "into a subtraction — and it is also why X has no ceiling and can "
        + "happily exceed 1.  Beware: the letter X means other "
        + "things on other pages (a conversion, a mole ratio).",
        unit: "kg moisture / kg dry solid" },
      { sym: "m_\\mathrm{moisture}",
        means: "The mass of moisture in the charge — the "
        + "only part of the state that moves.", unit: "kg" },
      { sym: "m_\\mathrm{drySolid}",
        means: "The bone-dry solid mass, fixed once at the "
        + "start and constant thereafter.  Written m_s below.", unit: "kg" },
    ],
    note: "The witness is an amorphous, syrup-like sucrose solid (X_0 = 0.30).",
  },
  {
    n: 2,
    title: "Constant rate: the surface is free liquid, and it stays cool",
    body: "While the surface is kept wet, the solid is barely in the problem.  The water evaporating there behaves like a free liquid pool: the "
      + "rate is set by transfer through the air film, and the solid supplies "
      + "moisture as fast as the air can take it away.  The consequence "
      + "is thermal.  Evaporation cools the surface until "
      + "the heat arriving from the air exactly matches the latent heat "
      + "leaving with the vapour, and that balance point is the air's wet-bulb "
      + "temperature (T_wb: what a thermometer reads when its bulb is wrapped in "
      + "a wet sock and held in that air; the Chart chapter draws it) — well "
      + "below the air's dry bulb, the temperature a plain thermometer in that "
      + "air reads.  In "
      + "a real tray dryer, conduction from the shelf and radiation from the "
      + "walls lift the surface somewhat above T_wb; this model has none of "
      + "either.  So the material sits cool "
      + "while it dries, which is why the constant-rate period is the safe one "
      + "for a heat-sensitive product, and why hot air is not automatically a "
      + "danger to it.  The constant rate R_c is a transfer coefficient k_Y "
      + "times the humidity driving force Y_sat(T_wb) − Y: how much more "
      + "vapour the air at the wet surface could hold than the air carries "
      + "(Y, kg of vapour per kg of dry air).  This holds only while the "
      + "surface is wet, and the next step asks for how long.",
    formula: String.raw`\begin{aligned}
Y_\mathrm{sat}(T_\mathrm{wb}) - Y &= \frac{(\mathrm{cp}_c + Y\,\mathrm{cp}_v)(T_\mathrm{air} - T_\mathrm{wb})}{\lambda(T_\mathrm{wb})}\\[4pt]
R_c &= k_Y \left( Y_\mathrm{sat}(T_\mathrm{wb}) - Y \right) \qquad [\text{kg/(m}^2\,\text{s)}]
\end{aligned}`,
    where: [
      { sym: "Y", means: "The humidity ratio of the drying air: kg of "
        + "moisture carried per kg of dry gas.  Here it is a declared "
        + "constant of the run — this model's air does not humidify as it "
        + "picks moisture up.  (Kremser's Y is a gas-phase solute mole ratio "
        + "and the shortcut column's is a reduced stage count; neither is "
        + "this.)", unit: "kg moisture / kg dry gas" },
      { sym: "Y_\\mathrm{sat}",
        means: "The saturation humidity ratio at a given "
        + "temperature — what that gas would carry if it were saturated, "
        + "built from the moisture's own vapour pressure at the declared "
        + "pressure.  Evaluated at T_wb it is one half of the driving force.",
        unit: "kg moisture / kg dry gas" },
      { sym: "T_\\mathrm{wb}",
        means: "The wet-bulb temperature: where the heat "
        + "arriving from the air exactly matches the latent heat leaving with "
        + "the vapour, so an evaporating free surface parks there.  The "
        + "engine finds it by bisection and holds the surface at it by "
        + "hypothesis for as long as the surface stays wet.", unit: "K" },
      { sym: "T_\\mathrm{air}",
        means: "The dry-bulb temperature of the air — constant "
        + "for the whole run.  In this case (dryer01) the solid is never integrated toward it, and "
        + "note what that means precisely: the surface is held at T_wb by "
        + "hypothesis while it stays wet, but the vessel's own temperature "
        + "is not a state this model solves — it is carried at whatever the "
        + "case charged.  On this witness the two agree because the tray was "
        + "authored at the wet bulb (300.53 K against T_wb 300.5343), not "
        + "because the engine computed the agreement.", unit: "K" },
      { sym: "\\mathrm{cp}_c",
        means: "The specific heat of the dry carrier gas — the "
        + "dry-gas term of the humid heat.", unit: "J/(kg·K)" },
      { sym: "\\mathrm{cp}_v",
        means: "The specific heat of the moisture vapour — the "
        + "second term of the humid heat cp_c + Y·cp_v.", unit: "J/(kg·K)" },
      { sym: "\\lambda",
        means: "The latent heat of vaporisation of the moisture per "
        + "unit mass, taken at the wet-bulb temperature.  It is what the air "
        + "supplies — heat crossing in from outside the batch boundary.",
        unit: "J/kg" },
      { sym: "R_c", means: "The constant-rate drying flux: the evaporation "
        + "rate per unit exposed area while the surface is still wet.  It is "
        + "formed on the mass-transfer side alone.", unit: "kg/(m²·s)" },
      { sym: "k_Y", means: "The gas-film mass-transfer coefficient — flux per "
        + "unit humidity-ratio driving force.  Read this before you defend a "
        + "result: it is declared sample-and-equipment data (air velocity, "
        + "tray geometry) with no default, and nothing in this unit predicts "
        + "it — there is no Sherwood, Reynolds or Schmidt correlation "
        + "anywhere in it.  Raising the air temperature moves T_wb and the "
        + "driving force and leaves k_Y exactly where you typed it.",
        unit: "kg/(m²·s) per (kg/kg)" },
    ],
  },
  {
    n: 3,
    title: "The critical moisture — and in this model you declare it",
    body: "The wet surface cannot last for ever: the solid must bring water from "
      + "its inside to the surface, and sooner or later it can no longer do "
      + "so fast enough to keep the surface wet.  The moisture content at which that "
      + "happens is the critical moisture X_c, and it is the corner in the "
      + "rate curve.  It is not a pure "
      + "material property.  The same powder dried harder — faster air, hotter "
      + "air — reaches the limit at a higher moisture, because the surface is "
      + "being stripped faster than the interior can resupply.  X_c belongs to "
      + "the material and the conditions together, which is why it is "
      + "measured (here you declare it).  With X_c fixed, the constant stretch "
      + "lasts for the water between the starting moisture X_0 and X_c, "
      + "taken away at R_c.",
    formula: String.raw`t_c = \frac{m_s (X_0 - X_c)}{R_c\, A} \qquad \text{(the constant-rate leg)}`,
    where: [
      { sym: "t_c", means: "The break time — the instant the moisture crosses "
        + "X_c and the falling-rate law takes over.  In the engine it is "
        + "observed, not predicted: interpolated between the two accepted "
        + "states that bracket the crossing, and published only when the run "
        + "actually saw it.  The formula here is the hand-check to compare "
        + "against.", unit: "s" },
      { sym: "m_s", means: "The dry-solid charge: the mass of bone-dry solid "
        + "in the tray, computed once and constant.  It is the denominator "
        + "of X, and a zero dry charge is refused because X would mean "
        + "nothing.", unit: "kg" },
      { sym: "X_0", means: "The initial moisture content — where the run "
        + "starts on the dry basis.", unit: "kg/kg dry solid" },
      { sym: "X_c", means: "The critical moisture content: where the surface "
        + "stops being able to keep itself wet and the rate begins to fall.  "
        + "It is declared material data, not something this model derives.",
        unit: "kg/kg dry solid" },
      { sym: "A", means: "The exposed drying area of the tray — the surface "
        + "the flux acts over.", unit: "m²" },
    ],
  },
  {
    n: 4,
    title: "Falling rate: now the solid controls, and the surface warms",
    body: "Below X_c the wet surface is gone: moisture now has to travel from "
      + "inside the solid to a receding or partly dry surface, and that "
      + "journey — not the air film — sets the pace.  The rate falls, and "
      + "keeps falling, all the way to the equilibrium moisture X_eq where it "
      + "reaches zero.  The thermal picture inverts with it: with less "
      + "evaporation to cool it, the surface leaves the wet bulb and climbs "
      + "toward the air's dry-bulb temperature.  That is where a "
      + "heat-sensitive product is actually at risk, though this witness "
      + "(dryer01) does not compute the warm-up: the solid's temperature "
      + "is not integrated, so the run cannot tell you how hot it gets (the "
      + "card below, \"Where is the product hot?\", runs a case that does).  "
      + "The tail needs a law, and the simplest, a modelling choice and not a "
      + "mechanism, takes the rate proportional to the "
      + "moisture above X_eq (n = 1 in the formula): the free moisture then decays "
      + "exponentially, with a time constant τ, the time it takes to fall by "
      + "a factor e.",
    formula: String.raw`\begin{aligned}
R &= R_c\, f(\Phi), \qquad \Phi = \frac{X - X_\mathrm{eq}}{X_c - X_\mathrm{eq}},
\qquad f(\Phi) = \Phi^{n}\\[4pt]
n = 1:\quad X(t) - X_\mathrm{eq} &= (X_c - X_\mathrm{eq}) \exp\!\left(-\frac{t - t_c}{\tau}\right),
\qquad \tau = \frac{m_s (X_c - X_\mathrm{eq})}{R_c\, A}
\end{aligned}`,
    where: [
      { sym: "R", means: "The drying flux at moisture content X — falling "
        + "from R_c at the critical point to zero at equilibrium, along the "
        + "curve f (linearly when n = 1).  Note it is not the R of any other page: not a reflux "
        + "ratio, not the gas constant.", unit: "kg/(m²·s)" },
      { sym: "X_\\mathrm{eq}",
        means: "The equilibrium moisture content — where the "
        + "solid is in equilibrium with the air and drying stops.  It is a "
        + "result of the air's condition, not a property of the solid alone: "
        + "drier air means a lower X_eq.", unit: "kg/kg dry solid" },
      { sym: "\\tau",
        means: "The time constant of the falling-rate period — the "
        + "e-folding time of the approach to equilibrium.  Read its "
        + "definition: it is built from the same R_c and A as the constant "
        + "rate, so the two periods are not independently parameterised.",
        unit: "s" },
      { sym: "t", means: "Elapsed time from the start of the run.", unit: "s" },
      { sym: "\\Phi", means: "The normalised free moisture: 1 at the critical "
        + "point, 0 at equilibrium.  On this coordinate every material's "
        + "falling period starts and ends at the same two points.",
        unit: "—" },
      { sym: "f", means: "The characteristic drying curve (van Meel, 1958): "
        + "the rate relative to the constant rate, f = R/R_c, as a function "
        + "of Φ.  It is a property of the material's internal transport.",
        unit: "—" },
      { sym: "n", means: "The exponent of the power-law curve — the knob.  "
        + "n = 1 is the linear law and its exponential tail (the second "
        + "line); n < 1 keeps the rate high and reaches X_eq in finite time; "
        + "n > 1 drops it early and leaves a slower, algebraic tail.",
        unit: "—" },
    ],
  },
  {
    n: 5,
    title: "Sizing: the time is not the water over the constant rate",
    body: "With both periods described, we can add up the time and see where "
      + "it goes.  Write L = m_s/A, the kilograms of dry solid on each square "
      + "metre of exposed surface (the loading).  The constant-rate "
      + "stretch removes X_0 − X_c of moisture in t_c = L (X_0 − X_c)/R_c, "
      + "and the falling-rate tail from X_c down to a target X takes "
      + "τ ln[(X_c − X_eq)/(X − X_eq)] (n = 1).  Which period holds the "
      + "larger share is not fixed: it depends on where X_c sits between the "
      + "start and the target, and on how close the target is to X_eq.  The "
      + "tail takes the longer time for a tight specification or a high "
      + "critical moisture.  On this page's tray "
      + "the constant stretch is 1.03 ks and the tail down to "
      + "X = 0.05 is 0.66 ks, so the constant stretch is the longer; the "
      + "tail overtakes it only for targets below about X = 0.034 "
      + "(to X = 0.03 the tail is 1.19 ks).  What is true at every "
      + "specification is the sizing error: the rate is never above R_c, so "
      + "dividing the water to be removed by the constant rate always "
      + "underestimates the drying time, because it prices the whole job at "
      + "the fastest rate it ever achieves (1.54 ks against 2.21 ks to "
      + "X = 0.03).  That answers the question: "
      + "the time is the two periods added, never the water over the constant "
      + "rate.  The steps that follow add what shortens it (6), the time to a "
      + "moisture specification (7), and how a spray chamber differs (8).",
    formula: String.raw`t(X) = t_c + \tau \ln\!\left(\frac{X_c - X_\mathrm{eq}}{X - X_\mathrm{eq}}\right) \;\longrightarrow\; \infty \quad \text{as } X \to X_\mathrm{eq}\ (n \ge 1)`,
  },
  {
    n: 6,
    title: "To dry faster, load less: what the time is proportional to",
    body: "Three handles shorten the time, two on the air and one on the tray.  "
      + "The flat stretch of the curve is set by the air film, through R_c = "
      + "k_Y (Y_sat(T_wb) − Y).  Heating the air does "
      + "raise it, but less than the air's own rise, because the wet bulb "
      + "climbs too: going from 60 to 80 °C at Y = 0.010 lifts T_wb by about "
      + "4 K and the driving force by about half, so every time on the curve "
      + "shortens by about a third (k_Y held where you typed it).  The second "
      + "handle on R_c, the air velocity, acts through k_Y, which is declared "
      + "data here.  The third, the one "
      + "the tray itself gives you, is the loading L of step 5.  The time to reach the corner "
      + "and the time constant of the tail both carry L as a factor, and "
      + "nothing else in them depends on the tray, so in this model halving "
      + "the loading halves every time on the curve and draws the same curve "
      + "against t/L.  That is this model's law: a real bed whose falling rate is governed by diffusion "
      + "inside the material takes longer than the loading says, and only a "
      + "drying test on the real loading settles by how much.",
    formula: String.raw`L = \frac{m_s}{A} \qquad t_c = \frac{L}{R_c}\,(X_0 - X_c) \qquad \tau = \frac{L}{R_c}\,(X_c - X_\mathrm{eq})`,
    where: [
      { sym: "L", means: "The tray loading: kilograms of dry solid per square "
        + "metre of exposed surface.", unit: "kg/m²" },
      { sym: "m_s", means: "The dry-solid charge of the tray.", unit: "kg" },
      { sym: "A", means: "The exposed drying area.", unit: "m²" },
      { sym: "t_c", means: "The time at which the moisture reaches the "
        + "critical value: the end of the constant-rate stretch.", unit: "s" },
      { sym: "R_c", means: "The constant-rate flux, set by the air.",
        unit: "kg/(m²·s)" },
      { sym: "X_0", means: "The starting moisture on the dry basis.",
        unit: "kg/kg dry solid" },
      { sym: "X_c", means: "The critical moisture, a declared input.",
        unit: "kg/kg dry solid" },
      { sym: "X_\\mathrm{eq}", means: "The floor the air allows.",
        unit: "kg/kg dry solid" },
      { sym: "\\tau", means: "The time constant of the falling-rate tail "
        + "when its curve is linear.", unit: "s" },
    ],
    note: "The page does not apply these formulas: it runs the engine at three "
      + "loadings and draws the engine's moisture against t/L.  That the "
      + "curves coincide is the engine's own result, and the table beside it "
      + "shows the break time over L for each.",
  },
  {
    n: 7,
    title: "The last percent: the time to a specification, read off the curve",
    body: "A customer's specification is a moisture, not a time, so we turn the curve on its side and ask how long each moisture takes.  "
      + "For the linear falling-rate curve, every halving of the free "
      + "moisture takes the same time, so the last few percent cost as much "
      + "as the many before them, and the time to a target grows without "
      + "bound as the target approaches the floor.  The page reads the time off the "
      + "engine's own curve and says when the run did not get there.  "
      + "X_eq is a floor, and it stands apart from the sizing error: the rate "
      + "vanishes there by construction, so no amount of extra time gets "
      + "you below it; drier product needs drier or hotter air, not a longer "
      + "run.  X_eq here is a result, not a declaration: the solid's GAB "
      + "isotherm evaluated at the declared air, so it moves with the air's "
      + "humidity.  All of this is for a tray; a spray chamber is sized "
      + "differently.",
    formula: String.raw`t(\Phi_2) - t(\Phi_1) = \tau\,\ln\frac{\Phi_1}{\Phi_2} \qquad (n = 1,\ \Phi_2 < \Phi_1 \le 1)`,
    where: [
      { sym: "t", means: "The time at which the free moisture has fallen to "
        + "the share in brackets.", unit: "s" },
      { sym: "\\Phi", means: "The free moisture as a share of its value at the "
        + "corner: 1 there, 0 on the floor.", unit: "-" },
      { sym: "\\tau", means: "The time constant of the tail.", unit: "s" },
    ],
  },
  {
    n: 8,
    title: "The spray chamber: a droplet's clock against the chamber's",
    body: "In a spray dryer the same two periods act on one falling droplet, "
      + "yet the chamber is not sized by the time one droplet needs.  "
      + "The engine gives the droplet a single size and lets it fall for a "
      + "time fixed by the chamber's height and its speed.  It reports three "
      + "times: the residence time in the chamber, how long the droplet's "
      + "constant-rate period lasts, and the all-water constant-rate time, "
      + "the heat-limited time to evaporate all the droplet's water at the "
      + "constant rate.  The runs below show a tall chamber whose residence "
      + "is several times the third, and a short one that leaves the powder "
      + "above its floor.  Two things move the time the droplet needs.  "
      + "The first is a coarser spray (a slower wheel), whose drying time "
      + "grows faster than its size: as the diameter squared for a drop in "
      + "still gas, and with a lower power once the particle's own motion "
      + "helps (the card prints the exponent it read from two runs).  The second is the gas around the drop: "
      + "hotter or faster gas raises the transfer to it.  The engine's model has one drop size; a real "
      + "chamber also has to serve the coarse tail and the trajectories near "
      + "the wall, which no single-size run shows.",
    formula: String.raw`t_\mathrm{res} = \frac{H}{v_p} \qquad \text{dried only if } t_\mathrm{res} \ge \tau_\mathrm{const}`,
    where: [
      { sym: "t_\\mathrm{res}", means: "The residence time of a droplet in the "
        + "chamber.", unit: "s" },
      { sym: "H", means: "The chamber height.", unit: "m" },
      { sym: "v_p", means: "The speed at which the droplet falls, from the gas "
        + "speed and the terminal speed.", unit: "m/s" },
      { sym: "t_{cr}", means: "The time the droplet spends in its "
        + "constant-rate period, a result of the engine.", unit: "s" },
      { sym: "\\tau_\\mathrm{const}", means: "tau_dry_constant: the heat-limited "
        + "time to evaporate ALL of the droplet's water at the constant "
        + "(wet-bulb) rate; it ignores the falling-rate tail, so it is a floor "
        + "on the drying time, a result of the engine.", unit: "s" },
    ],
  },
];

export const DRYING_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "declared-critical-moisture",
    title: "X_c is declared, so the corner is not a prediction.",
    body: "operation.criticalMoisture is an input echoed back as the "
      + "X_critical KPI. Nothing in this engine predicts where the "
      + "constant-rate period ends, and nothing here makes X_c move when you "
      + "change the air — which real materials do, since drying harder pushes "
      + "the critical moisture up. Reading X_c off the plot recovers what was "
      + "typed into the case, since the corner sits there by construction of "
      + "the two-period law. What the run decides is when the curve arrives "
      + "there: the t_critical KPI, which the engine publishes only when it "
      + "observed the crossing, interpolated between the two accepted states "
      + "that bracket it.",
  },
  {
    id: "falling-rate-law",
    title: "The falling-rate curve is a declared choice, not a mechanism.",
    body: "Undeclared, the engine runs R = R_c (X − X_eq)/(X_c − X_eq) and "
      + "announces it as a modelling choice, not physics; a case may instead "
      + "declare a characteristic drying curve (van Meel 1958: a power law, "
      + "as this witness does, or a measured table that can carry two "
      + "falling-rate periods), and the engine then quotes the declaration. "
      + "This witness declares f = Φⁿ with n = 1, a hypothetical teaching curve "
      + "whose source line says so, so the n knob has a number to move; "
      + "dryer02_characteristic_curves runs four curves. For n < 1 the curve "
      + "reaches X_eq in finite time, for n > 1 it leaves an algebraic tail. "
      + "Either way the curve is a fit to the falling period: there is no internal diffusion "
      + "coefficient, no moisture profile inside the solid, no receding "
      + "evaporation front and no case hardening, and this page's power "
      + "curve has one falling-rate period.  A material whose tail is governed by "
      + "liquid capillary flow and one governed by vapour diffusion are drawn "
      + "identically by the same curve.  Sources for the page's formulas: the "
      + "two-period times t_c and τ, and the corner at X_c, are Treybal 1980, "
      + "chapter 12 (printed pp. 655–670); the split of time between the "
      + "periods is derived here from those formulas, not quoted, and the "
      + "compartment-dryer remark on the tray-day card is Perry 9th ed., "
      + "p. 12-39.",
  },
  {
    id: "solid-temperature",
    title: "The solid's temperature is not integrated.",
    body: "In this witness (dryer01) the surface is held at the wet bulb by "
      + "hypothesis while X > X_c, and the falling-rate warm-up toward the "
      + "air's dry bulb is a gap the engine names on every run.  So this run "
      + "cannot tell you the product temperature after the break.  The "
      + "case dryer03_solid_temperature integrates one temperature for the "
      + "whole charge (the card on the page runs it), but its flux still "
      + "does not feel that temperature, so no thermal-degradation or "
      + "product-quality claim can be read off either.",
  },
  {
    id: "constant-air",
    title: "The air is a declared, constant environment.",
    body: "T, Y and the carrier are fixed for the whole run: the air does not "
      + "humidify as it picks up moisture, there is no air flow rate, no "
      + "outlet-air state and no recycle. A real tray dryer's air is drier at "
      + "the inlet end than at the outlet end, which is one reason a real "
      + "batch does not dry uniformly. None of that is here.",
  },
  {
    id: "no-spatial-resolution",
    title: "One moisture for the whole charge.",
    body: "The tray is a single well-mixed inventory: no bed depth, no "
      + "position along the tray, no non-uniform loading, and no distinction "
      + "between the top and the bottom of the layer. The exposed area is a "
      + "declared constant, so shrinkage of the drying surface as the solid "
      + "contracts is not modelled either.",
  },
  {
    id: "declared-transfer-coefficient",
    title: "k_Y is declared data, not a correlation.",
    body: "The gas-film coefficient is sample and equipment data — air "
      + "velocity, tray geometry — and the engine refuses to default it. "
      + "Nothing here computes it from a Reynolds or Sherwood number, so the "
      + "air-temperature knob changes the wet bulb and the driving force but "
      + "never k_Y itself. The wet-bulb equation also assumes Lewis = 1.",
  },
  {
    id: "wet-bulb-solver",
    title: "How the engine finds T_wb, and what Lewis = 1 means.",
    body: "The engine solves the wet-bulb balance Y_sat(T_wb) − Y = "
      + "(cp_c + Y cp_v)(T_air − T_wb)/λ for T_wb by bisection at Lewis = 1 "
      + "and publishes it as the T_wb KPI; the flux is then formed on the "
      + "mass-transfer side alone. The heat and mass statements are the same "
      + "one only because Lewis = 1 is assumed (the Lewis number is the "
      + "ratio of the air's thermal to its mass diffusivity; for air and "
      + "water it is about 0.85 to 0.9, a close assumption, not an exact "
      + "one). And k_Y is declared sample and equipment data, not a "
      + "correlation: this model does not predict a transfer coefficient "
      + "from the air's condition.",
  },
  {
    id: "time-to-target-and-floor",
    title: "How the page reads a time to a target, and what the floor is.",
    body: "The page does not use the closed formula: for the curve you set, "
      + "including exponents other than one, it reads the time off the "
      + "engine's emitted curve, interpolating between the two samples that "
      + "bracket the target, and says when the run did not get there. Both "
      + "the floor and the sizing error are visible in the diagrams: on X(t) "
      + "the tail flattens onto X_eq and, for n of 1 or more, never touches "
      + "it; on R(X) the sloping segment aims at R = 0 exactly at X_eq. X_eq "
      + "is a result, not a declaration: the GAB isotherm of the solid (its "
      + "equilibrium moisture as a function of water activity a_w, the vapour "
      + "pressure of the air's moisture over its saturation pressure) "
      + "evaluated at the water activity of the declared air. For an "
      + "exponent below one the engine's curve reaches the floor in finite "
      + "time and the logarithmic formula is not it: an artefact of the "
      + "curve chosen, which is why the page reads the engine's curve.",
  },
  {
    id: "spray-numbers",
    title: "Spray chamber: the exponent and the reading rule.",
    body: "The transfer coefficients of a small particle go as one over its "
      + "diameter while its mass goes as the diameter cubed, so the time "
      + "grows as the diameter squared for a drop in still gas, and with a "
      + "lower power once the particle's own motion raises the Nusselt and "
      + "Sherwood numbers, the dimensionless heat and mass transfer "
      + "coefficients. The right-hand condition t_res >= tau_dry_constant is "
      + "a reading rule for the table, not a formula the engine applies: the "
      + "engine integrates the drying curve over the residence time. The "
      + "particle temperature along the chamber is not shown, because the "
      + "engine does not solve it.",
  },
  {
    id: "energy-from-outside",
    title: "The latent load is published, and deliberately not ledgered.",
    body: "The drying heat comes from the declared air environment, which "
      + "lies outside the campaign boundary, so the engine publishes "
      + "latentDuty_kW and latentEnergy_kJ as KPIs and reports the campaign "
      + "energy balance as UNAVAILABLE rather than closing it with a term it "
      + "cannot price. The evaporated water is reported the same way — as "
      + "matter the declared closure destroys, never as a silent leak.",
  },
];

/** The questions at the foot of the page (DEV.md 4c C158): drafts for
 *  Vitor's review, each testing a step and naming it. */
export const DRYING_QUIZ: readonly QuizQuestion[] = [
  {
    id: "two-periods", steps: [1],
    q: "Does every solid show a straight constant-rate stretch on its drying curve?",
    options: [
      "Yes, it is a law of drying",
      "No: a solid starting below its critical moisture, or holding bound water, dries in the falling regime from the start",
      "Only metals do",
      "Only if the air is saturated",
    ],
    correct: 1,
    feedback: "The two-period curve is a model of one class of materials; "
      + "many hygroscopic and biological solids show no straight stretch "
      + "(step 1).",
    hint: "Step 1 names the two periods and the materials that show only one: read who sets the rate in each.",
    hintStep: 1,
  },
  {
    id: "break-time", steps: [3, 6],
    q: "A tray holds 2.0 kg of dry solid on 0.5 m², dries from X_0 = 0.30 with X_c = 0.12, and R_c is 7.0e-4 kg/(m² s). How long does its constant-rate stretch last?",
    options: [
      "About 0.26 ks",
      "About 0.51 ks",
      "About 1.03 ks",
      "About 1.7 ks",
    ],
    correct: 2,
    feedback: "t_c = L (X_0 − X_c)/R_c with L = 2.0/0.5 = 4 kg/m²: "
      + "4 × 0.18 / 7.0e-4 = 1.03 ks.  Using the charge instead of the "
      + "loading gives 0.51 ks, multiplying by the area 0.26 ks, and using "
      + "X_0 instead of X_0 − X_c 1.7 ks (steps 3 and 6).",
    hint: "Use the loading L = m_s/A of step 6 and the drop X_0 - X_c of step 3 in the rate formula; compare the four times with what each slip would give.",
    hintStep: 3,
  },
  {
    id: "critical-moisture", steps: [3],
    q: "Is the critical moisture X_c a pure material property?",
    options: [
      "Yes, it is tabulated for each solid",
      "No: it belongs to the material and the conditions together, since harder drying reaches the limit at a higher moisture",
      "Yes, but only for powders",
      "It is computed from the wet-bulb temperature",
    ],
    correct: 1,
    feedback: "The same powder dried with faster, hotter air strips the "
      + "surface faster than the interior can resupply it.  In this engine "
      + "X_c is declared by the case, not computed (step 3).",
    hint: "Read in step 3 who fixes X_c in this engine, and what the same powder does under harder drying.",
    hintStep: 3,
  },
  {
    id: "falling-rate", steps: [4],
    q: "What happens to the surface temperature in the falling-rate period?",
    options: [
      "It stays at the wet bulb",
      "It rises towards the air's dry bulb, where a heat-sensitive product is at risk",
      "It falls below the wet bulb",
      "It oscillates",
    ],
    correct: 1,
    feedback: "Less evaporation means less cooling, so the surface leaves the "
      + "wet bulb and climbs towards the dry bulb (step 4).",
    hint: "Ask what the surface does when less water evaporates from it (step 4).",
    hintStep: 4,
  },
  {
    id: "size-the-time", steps: [5],
    q: "Dividing the water to be removed by the constant rate gives 1.43 ks for this page's tray (X_0 0.30 to X = 0.05, X_c 0.12, X_eq 0.016, t_c = 1.03 ks, τ = 0.60 ks). How does that compare with the curve's own time?",
    options: [
      "Too short: the tail below X_c runs slower than R_c and adds about 0.66 ks, 1.69 ks in all",
      "Too long: the constant rate is the largest rate, so it overprices the job",
      "Exact, because most of the water leaves at the constant rate",
      "Too short, because the falling-rate period always takes most of the time",
    ],
    correct: 0,
    feedback: "The rate is never above R_c, so the estimate is always a "
      + "lower bound: here 1.43 ks against 1.69 ks (t_c 1.03 ks plus a tail "
      + "of τ ln(0.104/0.034) = 0.66 ks).  Which period takes most of the "
      + "time depends on X_c and the target: on this tray the constant "
      + "stretch is the longer, and the tail overtakes it only for targets "
      + "below about X = 0.034 (step 5).",
    hint: "Compare the rate in the R(X) plot below X_c with R_c, and what a lower rate does to the time (step 5).",
    hintStep: 5,
  },
  {
    id: "loading", steps: [6],
    q: "In this model a tray is reloaded with twice the dry solid per square metre. What happens to the times on its drying curve?",
    options: [
      "They are unchanged; the air sets them",
      "They double, because the break time and the tail's time constant both carry the loading as a factor",
      "They quadruple",
      "Only the tail doubles",
    ],
    correct: 1,
    feedback: "Both times are the loading over the constant flux times a "
      + "moisture difference, so the whole curve stretches by the factor, "
      + "and moisture against t/L is one curve.  A real bed whose tail is "
      + "diffusion-controlled can do worse (step 6).",
    hint: "Find L in the formulas for the break time and the tail's time constant (step 6).",
    hintStep: 6,
  },
  {
    id: "last-percent", steps: [7],
    q: "A specification lies below the equilibrium moisture of the air the dryer is given. How long must the batch run?",
    options: [
      "Long enough, the curve gets there eventually",
      "No time reaches it: the floor is the isotherm at the air's water activity",
      "Twice as long as the break time",
      "Until the constant-rate period ends",
    ],
    correct: 1,
    feedback: "The curve approaches the floor and never crosses it; drier "
      + "product needs drier or hotter air, not time (step 7).",
    hint: "Compare the dotted floor in the X(t) plot with the specification (step 7).",
    hintStep: 7,
  },
];

/** The prediction of the chapter, answered by the tray the engine integrates. */
export const DRYING_PREDICTIONS = [
  {
    id: "drying-pace",
    q: "A tray of wet sugar dries in warm air.  Does it lose water at one steady pace until it is dry?",
    options: [
      "Yes, one steady pace to the end",
      "No: steady at first, then slower",
      "No: slower from the very start",
    ],
    why: "Ordered from the engine's rate column R(X) against its kpi R_constant: "
      + "the rate at the first and at the last emitted sample.",
  },
] as const;
