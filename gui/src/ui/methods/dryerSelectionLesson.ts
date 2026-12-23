/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/


/*---------------------------------------------------------------------------*\
  Selection of dryers, the chapter, as DATA (C460; the handbook form of C535,
  docs/design/c535-handbook-chapter.md).  A SELECTION aid in the registry's
  own sense: it constructs no answer and the engine computes none of the
  selection.

  THE FORM IS A HANDBOOK CHAPTER.  Each step is the text of one SECTION or
  sub-section and is titled by its subject; the page (DryerSelectionTool.tsx)
  draws the selection tree first, then the sections.  `n` is a step's STABLE
  ID, not its position: the handbook form prints no step number, the quiz
  points back by title, and the tests name a step by its `n`.  Reading order
  on the page: 13 (the tree), 4, 9 (classification), 1 (feed), 2 (heat),
  3 (scale and mode), 5 to 8 (contact between gas and solid; 7 is Example 2),
  10 (energy), 11 (the handbooks' tables), 12 (tests before purchase).

  EVERY CLAIM OF THE SELECTION IS A BOOK'S, AT A PAGE.  The numbers and rules
  the steps state are held by tests/dryerSelection.test.ts against the data
  and the rules of dryerSelection.ts, where each carries its source id; a step
  that prints a number the data does not hold fails.  The books are Mujumdar
  (ed.), Handbook of Industrial Drying, 3rd ed. (2006), Chapter 1 (and, for
  the drawings, Chapters 7 to 11 and 17); Perry's Chemical Engineers'
  Handbook, 9th ed. (2019), Section 12; van 't Land, Drying in the Process
  Industry (2012); and Towler and Sinnott, Chemical Engineering Design (2008),
  Chapter 10, the page numbers being the printed ones.  The tables of step 11
  are transcribed in dryerTables.ts and pinned cell by cell by the test.

  ONE PART IS THE ENGINE'S (C465, steps 5 to 8): the three flow arrangements
  of the continuous convective dryer.  The relations of step 6 are those of
  src/unitOperations/heatTransfer/ConvectiveDryer.H, read before the prose
  was written, cited by file:line; every such citation is a CLAIMS key of
  tests/dryerArrangements.test.ts, which repoint_lesson_citations keeps
  current and check_lesson_prose_citations requires.  Where the engine is not
  the textbook the step says which is which: the engine holds the solid at
  the local wet bulb in both drying periods (the books warm it toward the gas
  temperature in the falling-rate period).  The other steps cite no engine
  source line.
\*---------------------------------------------------------------------------*/

import type { QuizQuestion } from "./lessonQuiz.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";

export type { LessonStep };

/** The opening paragraph: the chapter's summary (LessonDoc.question, handbook form). */
export const DRYER_SELECTION_OPENING =
  "A dryer is selected on five variables: the form of the feed (solution, paste, cake, "
  + "granular solid or sheet), the temperature the product tolerates and for how long, the "
  + "throughput, batch or continuous operation, and the mode of heat supply (direct, from a "
  + "hot gas, or indirect, through a heated wall).  The selection is a screening: it narrows "
  + "the field to one or two types before any size or cost is computed, and drying tests on "
  + "the real feed and the vendors' quotations make the final choice (Perry p.12-37).  The "
  + "selection tree below applies the rules of four handbooks to the answers set in its "
  + "controls; every rule is a book's, read at the page shown, and none is computed by the "
  + "engine.  The engine computes one part of the chapter: the profiles of a continuous "
  + "convective dryer run co-current, counter-current and in cross-flow.";

export const DRYER_SELECTION_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Form of the feed",
    body: "A dryer must take the feed in the form in which it arrives, so the form of the wet "
      + "material is the first selection variable.  Mujumdar's Table 1.1 ticks, for each dryer, the feed forms "
      + "it handles, and it separates three kinds of wet material.  "
      + "A liquid is a solution, a slurry (solid suspended in liquid) or a paste (a thick wet "
      + "mass that flows, or can be made to).  A cake is the damp solid that comes off a "
      + "centrifuge or a filter: lumpy, not a liquid, not free-flowing.  A free-flowing solid "
      + "is a powder, a granule, a fragile crystal, a pellet or a fibre; the table's last "
      + "column is formed solids.  The spray dryer and the drum dryer take the liquids "
      + "(solution, slurry, paste) and nothing else; neither is ticked for a cake.  The rotary, "
      + "fluidised-bed and flash dryers and the tray dryers are ticked for both kinds of cake "
      + "(centrifuge and filter) and for powders and granules, but not for a paste; the "
      + "fluidised bed is also ticked for a solution and a slurry.  The belt dryer takes "
      + "granules, pellets, fragile crystals, fibres and formed solids, and no cake.  A paste "
      + "and a cake therefore go to different dryers, and the selection tree takes them as two "
      + "feed forms.  A sheet or web (paper, film, fabric) is none of the nine: it is "
      + "dried on cylinders or by impinging gas.  For liquid feeds the choice is normally "
      + "limited to a spray dryer, a drum dryer or an agitated batch vacuum dryer.  Perry's "
      + "Table 12-11 is more careful than the ticks, because it attaches a condition to "
      + "each (for example, a spray dryer takes a paste only if it can be pumped to the "
      + "atomiser); the conditions are in Limits and sources.",
    note: "A tick in Table 1.1 means the type is used for that form, not that it is the "
      + "best; Perry's Table 12-11 attaches the conditions of use.",
  },
  {
    n: 2,
    title: "Heat-sensitive materials",
    body: "Of the types that can take the feed, the product's tolerance of temperature and of "
      + "time excludes more.  A product is damaged by temperature and by time, and the types "
      + "differ greatly in both.  The residence time is how long the solid stays in the dryer.  "
      + "Mujumdar's Table 1.2 (p.21) gives the typical residence time: 10 to 30 s in a spray "
      + "dryer and in a drum dryer, 0 to 10 s in a flash dryer, 10 to 60 min in a fluidised bed, a "
      + "rotary dryer and a belt dryer, 1 to 6 h in a batch tray dryer, and Towler gives 3 to 12 h "
      + "for the cycle of a double-cone vacuum dryer (his Table 10.7 prints it '3.12 h'); van 't Land gives 10 to 20 h for a 1 cm layer of "
      + "a simple material in a freeze dryer (p.236).  While the surface is wet the solid sits "
      + "at the {@wet-bulb-temperature|wet-bulb temperature} of the gas, below the gas's dry-bulb temperature (defined in "
      + "the chapter on psychrometrics), and only in the falling-rate period "
      + "(defined in the chapter on the drying curve) "
      + "does it approach the gas's dry-bulb temperature (Mujumdar p.21-22), a fact the book asks "
      + "to be weighed in the drying of heat-sensitive solids.  The direction matters: in co-current flow (gas and solid moving the same way) the gas "
      + "cools as it dries the wet solid, so the solid leaves far below the inlet gas "
      + "temperature, and Perry calls co-current, vacuum and freeze dryers particularly suitable "
      + "for heat-sensitive materials; counter-current dryers meet the driest solid with the "
      + "hottest gas and are unsuitable for thermally sensitive solids (Perry p.12-36).  Vacuum "
      + "operation is expensive and is recommended only if the product must be dried at low "
      + "temperature or without oxygen (Mujumdar p.22).  The "
      + "page uses van 't Land's two temperature bands: at a maximum product temperature of "
      + "30 degC or less, or if the product oxidises in air or is toxic, his batch tree goes to "
      + "vacuum drying (Figure 3.1, p.23).  His continuous tree (Figure 3.2, p.25) is drawn "
      + "for a particulate solid, and the 75 degC question reaches the spray dryer only "
      + "together with a second one: if the maximum product temperature is 75 degC or more "
      + "and a particle-size increase is required, the answer is re-slurrying additives and a "
      + "spray dryer; otherwise the tree goes on to the drying time and the particle size.  "
      + "A liquid feed is outside that tree, and reaches the spray dryer by the feed-form "
      + "tables of the section Form of the feed.",
    note: "Freeze drying costs two to three times what spray drying does, for coffee, and "
      + "keeps the flavour better (Mujumdar p.22).  The higher cost of freeze drying comes from the "
      + "vacuum, the cold condenser and the long cycle, not from a lower heat of sublimation; the "
      + "book's sentence to the contrary is checked against its own Chapter 11 in Limits and "
      + "sources.  The condenser, and not the vacuum pump, takes the water away, because the "
      + "{@vapour-pressure|vapour pressure} of its ice is below that of the ice in the product.  The pump empties the "
      + "chamber at the start and then removes the air that leaks in.  Air left inside is swept to "
      + "the condenser by the vapour and gathers there as a layer the vapour has to diffuse through, "
      + "so a little of it slows the drying much.  With the air removed, the vapour can flow as fast "
      + "as the pressure difference drives it, up to the speed of sound in the duct, which is the ceiling "
      + "of the drying rate.  A {@isolation-valve|valve} in that duct separates the chamber from the condenser.",
  },
  {
    n: 3,
    title: "Scale and mode of operation",
    body: "The throughput decides whether the dryer is filled and emptied in lots (batch) or fed "
      + "without interruption (continuous).  Perry's {@design-heuristic|rule of thumb} is that batch dryers are almost invariably used below a mean "
      + "throughput of 50 kg/h and continuous dryers generally above 1 t/h, either being "
      + "suitable in between (p.12-36).  The other two books put the line elsewhere: Mujumdar "
      + "says a batch dryer may suit a feed rate below 100 kg/h (p.28), and van 't Land that "
      + "capacities above 100 kg/h often require a continuous dryer (p.21).  The page uses "
      + "Perry's two thresholds and says when a choice runs against them.  A batch tray dryer "
      + "is rarely economical except for a long heating cycle (over 12 to 24 h), several "
      + "products that need strict batch identity, or quantities that do not justify "
      + "continuous equipment (Perry p.12-38), which is why pharmaceutical plants use it; "
      + "pharmaceutical freeze drying is usually batchwise for the same reason, good "
      + "manufacturing practice (van 't Land p.232).  The mode also limits the choice of type: "
      + "among the nine, the spray, rotary, belt, drum and flash dryers are continuous, the tray "
      + "and agitated vacuum dryers are batch, the freeze dryer is batch for pharmaceuticals, "
      + "and the fluidised-bed dryer comes in both.",
  },
  {
    n: 4,
    title: "Classification of dryers",
    body: "Hundreds of dryers are sold, but a handful of types account for most of what a "
      + "chemical or food plant meets: the spray dryer, the direct-heat rotary dryer, the "
      + "fluidised-bed dryer, the tray dryer, the belt (band) dryer, the drum dryer, the "
      + "freeze dryer, the flash (pneumatic-conveying) dryer and the agitated vacuum dryer "
      + "(the conical, double-cone or pan dryer).  Mujumdar sorts dryers by three things: how heat is supplied "
      + "(convection, conduction or radiation), the temperature and pressure of operation, and "
      + "how the material is handled inside (Mujumdar 2006, section 1.5, p.21).  In a convective "
      + "(direct) dryer hot gas touches the product and carries the vapour away: spray, rotary, "
      + "fluidised bed, belt and flash, which carries the solid up a duct in the gas "
      + "(Perry p.12-67).  In a conduction (indirect) dryer a heated wall touches it: the "
      + "drum, the heated-shelf tray and the jacket of an agitated vacuum dryer, whose "
      + "contents are stirred or tumbled under vacuum (Perry p.12-46); the thermal efficiency of conduction dryers tends to be "
      + "higher because the hot gas of a convective dryer carries away a large enthalpy "
      + "(Mujumdar p.22).  The freeze dryer is a special case: the water leaves as ice sublimes "
      + "under vacuum, below the {@triple-point|triple point} (Mujumdar p.22).  "
      + "By mode of operation the same nine divide into continuous types (spray, rotary, belt, "
      + "drum and flash), batch types (tray and agitated vacuum, and the freeze dryer for "
      + "pharmaceuticals) and one built in both modes (the fluidised bed); the comparison table "
      + "gives the mode of each as its book states it.  The page draws each type as a "
      + "schematic made for it, with one colour code: wet feed and wet material in blue, hot "
      + "gas in red, dry product in amber, vapour in grey, a cold surface in teal.  Each "
      + "drawing was checked against the chapter of Mujumdar's Handbook that describes the "
      + "equipment (the rotary shell, for one, in Mujumdar p.151-152).",
    note: "The drawings carry no dimension: they show where the feed enters, where the gas "
      + "flows and where the product leaves, which is what a selection rule turns on.",
  },
  {
    n: 5,
    title: "Contact between gas and solid",
    body: "The convective types leave one more choice.  A continuous "
      + "convective dryer has two streams, the wet solid and the hot gas, and "
      + "the design choice is the direction in which they meet.  The gas "
      + "is hot and dry where it enters and cool and humid where it leaves, because it has "
      + "given its heat to evaporate water and has taken the water up.  The inlet position of the "
      + "gas therefore fixes the gas state met by each part of the solid; the exhaust is the "
      + "coolest and most humid gas.  With the gas flowing with the solid "
      + "(co-current, or parallel flow) the wettest solid meets the hottest, driest gas and "
      + "the driest solid meets the exhaust gas.  With the gas flowing against the "
      + "solid (counter-current) the driest solid meets the inlet gas, the hottest, and the "
      + "wettest solid meets the exhaust gas.  With the gas across the solid (cross-flow) "
      + "every length of the solid receives gas at the inlet state, the gas passes through it "
      + "once, and the exhaust is the mixture of the gas leaving each length (the three books that "
      + "describe them are named in Limits and sources).  The three drawings below use the "
      + "page's colour code and add one thing: the gas is red where it is hot and grey where "
      + "it is cool and humid, and the solid goes from the feed's blue to the product's amber, so "
      + "the end of the solid that meets the red gas can be read off the picture.",
    note: "The drawings carry no dimension; the arrows show which way each stream goes.",
  },
  {
    n: 6,
    title: "Balances along the dryer, as the engine solves them",
    body: "Three balances run along the length of the dryer (the {@driving-force|driving force}, the critical "
      + "moisture X_c and the {@characteristic-drying-curve|characteristic drying curve} are defined in the chapter on the "
      + "drying curve).  "
      + "The water balance equates the water lost by the solid "
      + "to the water gained by the gas.  In the heat balance the gas cools as it gives up the "
      + "heat of evaporation (the engine prices both streams on the package's own enthalpy "
      + "surface, so the unit's first law closes and is printed).  The rate equation gives the "
      + "local drying {@flux|flux} as proportional to the distance of the local gas from saturation, "
      + "the driving force, and to a function of the solid's moisture, the characteristic drying "
      + "curve.  Together they give the engine one differential equation "
      + "for the solid's moisture (kilograms of water per kilogram of dry solid, the {@dry-basis|dry basis}) "
      + "along the fraction of the contact area: the gas humidity follows from the water "
      + "balance, and the saturation humidity at the surface from the local gas temperature, "
      + "which the heat balance gives, so the three balances are solved together "
      + "(ConvectiveDryer.H:51).  In co-current flow "
      + "the gas humidity starts at the fed value and rises along the solid, and in "
      + "counter-current flow it starts, at the solid inlet, at the value of the exhaust "
      + "and falls to the fed value at the solid outlet (ConvectiveDryer.H:55).  The gas therefore "
      + "approaches saturation along a co-current dryer "
      + "and is furthest from it at the dry end of a counter-current one, "
      + "where the solid is driest and its equilibrium moisture lowest.  In "
      + "cross-flow the rate of every element depends on the solid's moisture alone, because "
      + "its gas is fresh (ConvectiveDryer.H:85), and the engine takes the gas through the "
      + "element as plug flow, which gives the log-mean form (ConvectiveDryer.H:86; "
      + "ConvectiveDryer.cpp:515).  How the counter-current march is solved, and the book "
      + "equation numbers, are in Limits and sources.",
    formula: String.raw`\begin{aligned}
S\,\frac{\mathrm{d}X}{\mathrm{d}\xi} &= -R\,A, \qquad R = k_Y\,(Y^{*}-Y)\,f(\Phi), \qquad \Phi = \frac{X-X_\mathrm{eq}}{X_c-X_\mathrm{eq}} \\
Y &= Y_\mathrm{in} + \frac{S\,(X_\mathrm{in}-X)}{G} \quad \text{(co-current)}, \qquad
Y = Y_\mathrm{ex} - \frac{S\,(X_\mathrm{in}-X)}{G} \quad \text{(counter-current)} \\
\dot W &= G\,(Y^{*}-Y_\mathrm{in})\left(1 - \exp\!\left(-k_Y A f/G\right)\right) \quad \text{(cross-flow, log-mean)}
\end{aligned}`,
    where: [
      { sym: "S", means: "The flow of dry solid through the dryer, counted without its moisture.",
        unit: "kg/s" },
      { sym: "G", means: "The flow of dry gas, counted without its water vapour.", unit: "kg/s" },
      { sym: "X", means: "The solid's moisture on a dry basis at the place considered.",
        unit: "kg/kg" },
      { sym: "X_\\mathrm{in}", means: "The moisture of the solid as it enters.", unit: "kg/kg" },
      { sym: "\\xi", means: "The fraction of the gas-solid contact area the solid has passed: "
        + "0 at the solid inlet, 1 at the solid outlet." },
      { sym: "A", means: "The whole gas-solid contact area of the dryer.", unit: "m2" },
      { sym: "R", means: "The drying flux: water leaving the solid per unit contact area.",
        unit: "kg/(m2 s)" },
      { sym: "k_Y", means: "The gas-film {@mass-transfer-coefficient|mass-transfer coefficient}: flux per unit of humidity "
        + "difference.", unit: "kg/(m2 s)" },
      { sym: "Y", means: "The humidity of the gas at the place considered, kg of water per kg "
        + "of dry gas.", unit: "kg/kg" },
      { sym: "Y^{*}", means: "The saturation humidity at the solid's surface, which sits at the "
        + "wet-bulb temperature of the local gas: the most the gas could carry there.",
        unit: "kg/kg" },
      { sym: "Y_\\mathrm{in}", means: "The humidity of the gas as it is fed.", unit: "kg/kg" },
      { sym: "Y_\\mathrm{ex}", means: "The humidity of the exhaust gas, the end the counter-current "
        + "march is started from by guessing and corrected until the fed gas is met.",
        unit: "kg/kg" },
      { sym: "f", means: "The drying-curve function: the share of the constant rate the solid "
        + "still dries at, a number from 0 to 1." },
      { sym: "\\Phi", means: "How far the solid is above its equilibrium moisture, scaled so that "
        + "it is 1 at the critical moisture and 0 at equilibrium." },
      { sym: "X_\\mathrm{eq}", means: "The moisture the solid would hold in equilibrium with the "
        + "local gas: the lower bound of X in that gas.", unit: "kg/kg" },
      { sym: "X_c", means: "The critical moisture, where the surface stops being wet.",
        unit: "kg/kg" },
      { sym: "\\dot W", means: "The water one cross-flow element removes from the solid, "
        + "which the same element's gas takes up.", unit: "kg/s" },
    ],
    note: "Engine and textbook differ in the temperature of the solid.  In the falling-rate period "
      + "a solid warms toward the dry-bulb temperature of the gas (Mujumdar p.21-22); the engine "
      + "holds it at the local wet-bulb temperature in both periods (the warm-up is not modelled, "
      + "and the unit announces it), so its solid "
      + "leaves at nearly the same temperature in all three arrangements, and the heat-sensitivity "
      + "argument of the paragraph Choice of arrangement is carried by the gas temperature along "
      + "the dryer, not by the solid's.  The unit's other hypotheses, each announced in the run: a "
      + "{@lewis-number|Lewis number} of 1 in the wet-bulb equation, one gas-film coefficient over the whole "
      + "area, no axial mixing, an adiabatic shell, no re-wetting (a solid below the local "
      + "equilibrium moisture stops drying and does not sorb back) and bound moisture priced as "
      + "liquid water, with no heat of sorption.",
  },
  {
    n: 7,
    title: "Example 2. One dryer run in the three arrangements",
    body: "The balances are solved for the three directions on three of the engine's tutorial "
      + "cases, run in the browser: the same sugar, the same hot air, the same 300 m2 of contact "
      + "area and the same drying curve; only the direction changes.  The figure plots, along the "
      + "fraction of the contact area the solid has passed, the solid's moisture, the humidity of "
      + "the gas and its temperature, read from the engine's profile of each unit, and the table "
      + "gives the outlet of each, read from the same run; no number of either is typed.  "
      + "Co-current ends where the exhaust gas meets the driest solid, so its outlet moisture is "
      + "the highest; counter-current meets the driest solid with the inlet gas and ends "
      + "lowest; cross-flow lies between.  The order of counter-current below co-current is the "
      + "books'; the place of cross-flow is what the cross-flow equations give for these "
      + "conditions, not a statement of the books.  In cross-flow the gas curves are not one "
      + "stream running down the length: each point is the gas that left the element at that "
      + "position.  The data are hypothetical teaching values, not a measured dryer.",
    note: "A curve or a row that is blank belongs to a run that did not finish; it is never "
      + "replaced by numbers typed into the page.",
  },
  {
    n: 8,
    title: "Choice of arrangement",
    body: "The choice is made by the product more than by the outlet moisture of Example 2.  "
      + "For a heat-sensitive product the books favour co-current flow: the gas cools as it "
      + "dries the wet solid, the final solids temperature is far below the inlet gas "
      + "temperature, and Perry calls co-current dryers very suitable for heat-sensitive "
      + "materials (p. 12-36), while van 't Land notes that parallel flow exposes the feed "
      + "to the highest temperature and that too rapid an evaporation may harden the case "
      + "(p. 42).  For the lowest final moisture, in a solid that stands heat, the books "
      + "favour counter-current flow, which Perry says gives a low final moisture by "
      + "minimising the local equilibrium moisture and which he calls obviously unsuitable "
      + "for thermally sensitive solids (p. 12-36); van 't Land says the same of it (p. 42).  "
      + "For a bed of particles that the gas can cross, as on a through-circulation belt or "
      + "in a plug-flow fluid bed, the arrangement is cross-flow: van 't Land lists fluid-bed "
      + "and band dryers as cross-flow (p. 42) and Mujumdar develops the plug-flow fluid bed "
      + "as its one-dimensional case (section 3.6.2.3.1, p. 65).  The arrangement "
      + "that dries furthest is the one in which the driest solid meets the "
      + "hottest gas.",
    note: "van 't Land also says the mode of flow does not strongly influence operational "
      + "efficiency, since the bulk of the drying takes place at the adiabatic saturation "
      + "temperature (p. 42); the choice is about the product and the final moisture, not "
      + "the energy bill.",
  },  {
    n: 9,
    title: "Engine models of the nine types",
    body: "The engine models some of the nine types, and each model has a tutorial case that the "
      + "card of its type opens in a new tab.  The flash dryer is limited as the engine's evaporativeDryer "
      + "is: free surface water on a non-sorbing solid, evaporated into a hot gas until it is "
      + "gone, the exhaust saturates or the gas runs out of heat; that unit carries no residence "
      + "time, so it cannot say whether a few seconds are enough, and the drying duct is the "
      + "pneumaticConveyor unit, which dries nothing.  No unit of the engine stands "
      + "near the agitated vacuum dryer (the batchDryer is a tray in a gas stream, not a jacketed vessel under vacuum).  The spray dryer is the engine's sprayDryer unit, and its "
      + "case dries a sugar solution.  The fluidised-bed type is nearest to the engine's "
      + "solidDryer, a powder dried toward the moisture set by the hot air and its sorption "
      + "isotherm (water activity and the isotherm are defined in the chapter on equilibrium {@moisture-content|moisture content}); it has no fluidisation or bed height.  The continuous convective dryers "
      + "(co-current or counter-current over a contact area, as in a rotary dryer) are "
      + "nearest to the convectiveDryer unit, which has no shell, flights or belt.  The "
      + "batch tray dryer is the engine's batchDryer, one tray of wet sucrose in declared "
      + "air.  The drum dryer, the belt dryer's geometry, the agitated vacuum dryer and the freeze "
      + "dryer have no model: their cards open no case.",
  },
  {
    n: 10,
    title: "Energy consumption",
    body: "Mujumdar's Table 1.4 (p.26) lists, for the dryers it prices, a typical energy "
      + "consumption in kJ per kg of water evaporated: 3,200 to 6,500 for a drum dryer, "
      + "4,000 to 6,000 for a fluidised bed and for a belt dryer, 4,500 to 9,000 for a flash "
      + "dryer, 4,600 to 9,200 for a rotary dryer and 4,500 to 11,500 for a spray dryer; the figures are approximate and are "
      + "current practice, not the limit of the art.  The book gives none for a batch tray "
      + "dryer, a freeze dryer or an agitated vacuum dryer, and the page leaves them blank.  Evaporating a kilogram of "
      + "water at 100 degC needs 2257 kJ (Perry's Example 12-19, p.12-71), so the ratio of "
      + "that heat to the table's energy is the share of the energy that does the evaporating: "
      + "at 4,500 kJ/kg a spray dryer sends about half of it into the vapour, at 11,500 about a "
      + "fifth.  The water to be removed follows from the dry-solid rate and the moisture "
      + "before and after, on a dry basis; the duty is that water times the energy per "
      + "kilogram.  For 1000 kg/h of water the spray dryer's range is 1,250 to 3,194 kW.  This "
      + "is the page's arithmetic on a cited table: it ranks the types by the energy they use, "
      + "and it is not a design.",
    formula: String.raw`\dot m_\mathrm{w} = \dot m_\mathrm{s}\,(X_0 - X_\mathrm{f}),\qquad
Q = \frac{\dot m_\mathrm{w}\,e}{3600},\qquad
\eta \approx \frac{\Delta h_\mathrm{vap}}{e}`,
    where: [
      { sym: "\\dot m_\\mathrm{w}", means: "The water the dryer must evaporate.", unit: "kg/h" },
      { sym: "\\dot m_\\mathrm{s}", means: "The flow of dry solid through the dryer: the product "
        + "rate, counted without its moisture.", unit: "kg/h" },
      { sym: "X_0", means: "The moisture of the feed on a dry basis: kilograms of water per "
        + "kilogram of dry solid.", unit: "kg/kg" },
      { sym: "X_\\mathrm{f}", means: "The moisture of the product on a dry basis, the same "
        + "units.", unit: "kg/kg" },
      { sym: "Q", means: "The heat duty of the dryer, at the energy per kilogram of "
        + "water of the chosen type: kilograms per hour times kilojoules per kilogram, over the "
        + "3600 seconds of an hour (the page's one conversion).",
        unit: "kW" },
      { sym: "e", means: "The typical energy consumption of the type, kilojoules per "
        + "kilogram of water evaporated (Mujumdar Table 1.4): a range, never one number.",
        unit: "kJ/kg" },
      { sym: "\\eta", means: "The share of the consumed energy that is the {@latent-heat|latent heat} of "
        + "evaporation itself: an upper bound on how well the dryer uses its heat, since heat "
        + "also warms the solid, the gas and the surroundings." },
      { sym: "\\Delta h_\\mathrm{vap}", means: "The heat of vaporisation of water, 2257 kJ/kg "
        + "at 100 degC in Perry's worked example.", unit: "kJ/kg" },
    ],
    note: "The shares above are a few percent low, because the 2257 kJ/kg is the heat at 100 degC "
      + "and a wet surface is cooler (Limits and sources).  "
      + "An energy figure is about the dryer and its duty, not the product: a drum dryer's "
      + "low figure holds for a paste that suits a drum, and says nothing for a feed it cannot take.",
  },
  {
    n: 11,
    title: "Selection tables of the handbooks",
    body: "The selection tables of the handbooks are reproduced below, each "
      + "transcribed at its page and printed as the book prints it.  Mujumdar's Table 1.1 "
      + "(p.21) ticks the dryers against eleven feed forms (solution, slurry, pastes; "
      + "centrifuge and filter cakes; powder, granule, fragile crystal, pellet, fibre; "
      + "formed solids), which is finer than the five feed forms of the tree.  His Table 1.5 "
      + "(p.27) gives, for a very rough sizing, the volumetric coefficient ha of the "
      + "convection dryers in kcal/(h degC m3), the {@log-mean-difference|log-mean temperature difference} and the "
      + "inlet gas temperature, co-current against counter-current for the rotary, spray and "
      + "tunnel dryers, and U and t_k - t_m for the drum and the agitated contact dryers.  "
      + "Towler's Table 10.7 (printed p.571) lists some twenty specific dryers with whether "
      + "they are jacketed, suit heat-sensitive materials or vacuum service, their retention "
      + "or cycle time, heat-transfer method, capacity and typical evaporation capacity; it "
      + "is where the tray (0.15 to 1.0 kg/(h m2) of heat-transfer area, cabinet type), "
      + "the belt (1.5 to 35 kg/(h m3), tunnel belt type) and the double-cone vacuum dryer (0.5 "
      + "to 12 kg/(h m2)) get a number the other books do not give.  Before choosing, "
      + "Mujumdar's Table 1.6 (p.28) is the checklist vendors use to "
      + "select and quote a dryer, to be read with van 't Land's list of the data to assess "
      + "(Table 3.1) and of the criteria for judging the dried product (Table 3.2), both on "
      + "p.22.  Two places where the books give different numbers are the tray's evaporation "
      + "per square metre and the drum dryer's: Perry's Table 12-46 (p.12-81) gives the drum a "
      + "typical specific evaporation of 7 to 11 g/(m2 s), which is 25 to 40 kg/(m2 h), and "
      + "Mujumdar's Table 1.4 gives 6 to 20 kg/(m2 h) for pastes.  Both are shown, none is "
      + "averaged; the comparison is worked in Limits and sources.",
    note: "Two prints are kept as they are, and a third disagreement is left to test rather "
      + "than average (Limits and sources).",
  },
  {
    n: 12,
    title: "Tests before purchase",
    body: "The selection tree returns one or two types and the reason for each, with its source.  "
      + "The result is a shortlist, which is how Perry uses his own Table 12-11: a preliminary "
      + "selection, then a rough comparison by cost and performance, then drying tests on the "
      + "remaining candidates, then a final choice from the tests and the quotations "
      + "(p.12-37).  Mujumdar adds that the tests should use the real feed, because a minor "
      + "change in composition can change the drying and handling and block the dryer, and that "
      + "the choice is a compromise between cost, quality, safety and convenience "
      + "(p.24 and p.27).  Where the books disagree the page says so: Perry marks the batch "
      + "tray dryer not applicable to a free-flowing powder, while van 't Land's batch tree "
      + "and Mujumdar's Table 1.1 admit it; for a fine powder in a continuous dryer Perry "
      + "admits a fluidised bed 'if not too dusty' (Table 12-11) while van 't Land's tree and "
      + "Mujumdar's remark on entrainment (p.152) point to an indirect rotary or a disk "
      + "dryer; and the drum's evaporation per square metre differs between Perry and "
      + "Mujumdar (Selection tables of the handbooks).  A book can also disagree with itself, as Mujumdar does on the heat "
      + "of sublimation (Heat-sensitive materials).  A disagreement between books is settled by "
      + "a test, not by an average.",
  },
  {
    n: 13,
    title: "Selection tree",
    body: "The tree asks, in this order, the form of the feed, the heat sensitivity of the "
      + "product, the throughput and the mode of operation; for a granular solid it also asks "
      + "the particle size, whether the particles are fragile and, for a continuous dryer, "
      + "whether a test shows the drying to be over in about 10 s.  The first rule whose "
      + "conditions hold gives one or two types, the reason for each and the page it was read "
      + "at.  The content of every rule is a book's: the feed forms are those of Mujumdar's "
      + "Table 1.1 (p.21) and Perry's Table 12-11 (pp.12-33 and 12-34); the two product "
      + "temperatures, 30 and 75 degC, are those of van 't Land's Figures 3.1 (p.23) and 3.2 "
      + "(p.25); the two throughputs, 50 kg/h and 1 t/h, are Perry's (p.12-36).  The order of "
      + "the questions and the pairing of a rule with its types are the page's.  A flammable "
      + "dust or solvent vapour and a sticky feed add warnings to the answer and, with one "
      + "exception, change no type: a fine, flammable granular solid dried in batches goes to "
      + "the agitated vacuum dryer.  The answer is a preliminary selection in the sense of "
      + "Perry's procedure (p.12-37): a rough comparison of size and cost, drying tests on the "
      + "remaining candidates and the vendors' quotations follow it.",
    note: "A rule whose answer is none of the nine types names the dryer the books give, as "
      + "'outside the nine'.",
  },
];

export const DRYER_SELECTION_LIMITS: readonly LessonLimit[] = [
  {
    id: "seven",
    title: "Scope: nine dryer types",
    body: "The page does not cover paddle and other continuous agitated contact dryers, plate "
      + "and turbo-tray dryers, steam dryers, infrared or microwave dryers, or the dryers of "
      + "sheets and webs.  A rule whose answer is one of those names it as 'outside the nine' "
      + "and says where the book describes it.  The two types added last, the flash and the "
      + "agitated vacuum dryer, are picks only where a book's rule names them: the flash dryer "
      + "when the answers state that a test shows the drying over in about 10 s, or for a paste mixed back "
      + "with dry product; the agitated vacuum dryer for a batch of liquid or paste, or of a "
      + "granular solid at 30 degC or a fine, flammable one.",
  },
  {
    id: "rules",
    title: "Origin and order of the rules",
    body: "The tree asks feed form, heat sensitivity, scale and mode in the page's own order; "
      + "the content of every rule is a book's, at a page, but the books order their "
      + "own questions differently, and an engineer who starts from the product's moisture "
      + "or its value will meet other branches.  The two product temperatures (30 and 75 "
      + "degC) are van 't Land's; the throughput bands are Perry's.  A narrow band is a "
      + "convention, not a wall.",
  },
  {
    id: "table",
    title: "Approximation of the comparison table",
    body: "Mujumdar's Table 1.4 is excerpted from Toei's compilation of operating industrial dryers "
      + "(Mujumdar's reference 24) and says its figures are approximate and 'based on "
      + "current practice'; better results can often be "
      + "obtained.  The evaporation capacities are per cubic metre of shell or chamber for "
      + "some types and per square metre of surface for others, as the book prints them, and "
      + "cannot be compared across a row.  A cell the three books do not give is blank and "
      + "marked 'not cited': the batch tray dryer's energy, the freeze dryer's energy and "
      + "the evaporation capacity of the fluidised-bed dryer (Towler's Table 10.7 prints a "
      + "dash for it).  The tray's and the belt's capacity come from Towler's Table 10.7, per "
      + "square metre of heat-transfer area and per cubic metre of dryer volume respectively, "
      + "and are not comparable with each other or with Mujumdar's.",
  },
  {
    id: "transcribed",
    title: "Transcription of the selection tables",
    body: "Every cell of the handbooks' selection tables was read from the page of the book, "
      + "but a transcription is not a proof that the book is right: Mujumdar's Table "
      + "1.5 gives ha in kcal/(h degC m3) for a very rough sizing and warns that the volume "
      + "includes the voids and that the drop in air temperature must be assumed first; "
      + "Towler's Table 10.7 was adapted by him from an older selection guide and its "
      + "qualitative columns (high, medium, limited) have no definition in the book.  "
      + "The page draws no conclusion from them.",
  },
  {
    id: "engine-limits",
    title: "Engine models and the equipment",
    body: "The five cases that open are the engine's models of a spray dryer, a convective "
      + "dryer, a solid dryer, a tray and an evaporative dryer, each with the limits its page states; none models a "
      + "rotary shell, a fluidised bed's hydrodynamics or a belt, and there is no drum or "
      + "freeze dryer.  The page reads no number from them, except from the three "
      + "convective-dryer cases of Example 2 (co-current, counter-current, cross-flow), whose "
      + "profiles and outlets it draws from the engine's run, and the declared inputs of the tray and "
      + "spray-dryer cases listed in the section Tests before purchase; all carry hypothetical "
      + "teaching values for the rate coefficient, the critical moisture and the curve, "
      + "not a measured dryer.",
  },
  {
    id: "feed-conditions",
    title: "Perry's conditions on the feed form",
    body: "Perry's Table 12-11 is more careful than the ticks of Mujumdar's Table 1.1: it attaches "
      + "conditions.  A spray dryer takes a paste only if it can be pumped to the atomiser (a "
      + "cake is slurried first); a drum dryer takes a paste only if it can be made to flow; a "
      + "tray takes a paste only if it can be pre-formed; a flash dryer takes a paste only with "
      + "dry product mixed back and the lumps disintegrated, and a cake only with its lumps "
      + "dispersed in the gas; a fluidised bed takes a liquid only as a granulator with an inert "
      + "bed or with dry solid mixed back.",
  },
  {
    id: "sublimation",
    title: "Heat of sublimation",
    body: "Mujumdar's sentence on freeze drying (p.22) says the heat of sublimation is severalfold "
      + "lower than that of evaporation, which is wrong by the book's own Chapter 11: it gives "
      + "2840 kJ per kg of ice (p.259), against 2257 kJ per kg of water at 100 degC.  The two "
      + "figures are at different temperatures; at one temperature, 0 degC, the heats are about "
      + "2834 and 2501 kJ/kg, so sublimation is about 13 % larger, not 26 %; the conclusion "
      + "that it is not severalfold lower stands.",
  },
  {
    id: "convective-solution",
    title: "Solution of the convective dryer's balances",
    body: "Counter-current flow does not know the exhaust, so the engine guesses the outlet "
      + "moisture and bisects on it until the gas arriving at the far end is the gas fed "
      + "(ConvectiveDryer.cpp:608); co-current flow starts from known inlets.  The Theory Guide, "
      + "section on continuous convective dryers, carries the equations with their book "
      + "equation numbers (Mujumdar 2006, Eq. 3.12 to 3.15, p. 57; Eq. 3.66 to 3.78, pp. 65 "
      + "and 66).  Mujumdar develops the three arrangements as the cases of his "
      + "distributed-parameter model (Chapter 3, section 3.6.2, pp. 63 to 66), van 't Land "
      + "lists the modes of flow in section 4.1 (p. 42) and Perry describes them on p. 12-36.",
  },
  {
    id: "energy-share",
    title: "Latent heat in the energy shares",
    body: "The 2257 kJ/kg is the heat of vaporisation at 100 degC; a solid surface at the "
      + "wet-bulb temperature of 30 to 60 degC has a heat of vaporisation of about 2.36 to 2.43 "
      + "MJ/kg, so the shares of the section Energy consumption are a few percent low (about 4 to 8 % in relative terms).",
  },
  {
    id: "tables-compared",
    title: "Disagreements between the selection tables",
    body: "Tray: Perry's performance data (p.12-39) give an overall 0.0025 to 0.025 kg of water per "
      + "second per m2 of tray area, which is 9 to 90 kg/(h m2): sixty to ninety times Towler's "
      + "figure.  The lower ends agree if Towler's unit is read per minute (0.0025 kg/s is 0.15 "
      + "kg/min), but the upper ends do not (Perry's 0.025 kg/s is 1.5 kg/min, against Towler's "
      + "1.0), so the printed unit looks like the error only for the low end; that is a reading, "
      + "not a proof, and the page keeps both.  A drying flux of about 2.5 kg/(h m2), the order "
      + "the drying-curve page finds for a tray in warm nitrogen, lies between the two books.  Drum: "
      + "Mujumdar's Chapter 9 (p.206) gives 10 to 30 kg/(m2 h) for materials difficult to dry and "
      + "40 to 50 for easy ones; on the thermal efficiency the books agree, 0.4 to 0.7 against "
      + "the 0.35 to 0.71 that 2257 kJ/kg and Mujumdar's 3,200 to 6,500 kJ/kg imply.  Prints "
      + "kept as they are: Towler's retention times read '6.48 h' and '3.12 h' in the library "
      + "copy (a range whose dash is printed as a point), and Mujumdar's ha for a spray dryer "
      + "reads '20-80 (large five)'.  Towler marks the direct rotary dryer 'No' for "
      + "heat-sensitive materials as a type, where Mujumdar (p.151) and Perry (p.12-36) run it "
      + "co-current for them: another disagreement to test, not to average.",
  },
  {
    id: "drawings",
    title: "Verification of the drawings",
    body: "Each drawing was checked against the chapter of Mujumdar's Handbook that describes the "
      + "equipment: the rotary shell is inclined so that the feed enters the upper end and the "
      + "product leaves the lower end, with a burner at the feed end and a cyclone on the "
      + "exhaust (Mujumdar p.151-152).",
  },
  {
    id: "where-read",
    title: "Sources of the rules and differences between the books",
    body: "Feed forms: Mujumdar's Table 1.1 (p.21) and Perry's Table 12-11 (pp.12-33 and "
      + "12-34); Table 1.1 separates liquids (solution, slurry, paste), cakes (centrifuge, "
      + "filter) and free-flowing solids, and its paste column holds only the spray and the "
      + "drum dryer, while Perry attaches conditions to a paste for the tray and the flash "
      + "dryer.  Residence times: Mujumdar's Table 1.2 (p.21), Towler's Table 10.7 and van 't "
      + "Land (p.236).  Wet-bulb solid and the falling rate: Mujumdar pp.21 to 22.  Direction "
      + "of flow: Perry p.12-36, van 't Land p.42 and Mujumdar's Chapter 3 (pp.63 to 66).  "
      + "Scale: Perry p.12-36 (50 kg/h and 1 t/h), Mujumdar p.28 and van 't Land p.21 (100 "
      + "kg/h).  Energy: Mujumdar's Table 1.4 (p.26) against Perry's Example 12-19 (p.12-71).  "
      + "Drum dryer: Perry's Table 12-46 (p.12-81) against Mujumdar's Table 1.4 and Chapter "
      + "9 (p.206).  Co-current rotary for heat-sensitive solids: Mujumdar p.151 and Perry "
      + "p.12-36 against Towler's 'No' for the type.  Where books differ the page says so and "
      + "averages nothing.",
  },
  {
    id: "tests",
    title: "Drying tests",
    body: "Mujumdar and Perry both say that a dryer should be chosen after tests with the "
      + "real feed and, in some types, at full scale.  This page narrows the field before "
      + "the tests; it does not stand in for them.",
  },
];

export const DRYER_SELECTION_QUIZ: readonly QuizQuestion[] = [
  {
    id: "feed-form", steps: [1],
    hint: "Find the row of each type in the feed-form table and read its entry for a cake.",
    hintStep: 1,
    q: "A damp filter cake of granular crystals, lumpy but not a liquid, comes off a "
      + "centrifuge.  By the feed-form table, which of these can take it?",
    options: [
      "A spray dryer",
      "A drum dryer",
      "A rotary or a fluidised-bed dryer",
      "None of the nine",
    ],
    correct: 2,
    feedback: "Mujumdar's Table 1.1 ticks the rotary and the fluidised-bed dryers for centrifuge "
      + "and filter cakes, powders and granules, and the spray and drum dryers only for "
      + "liquids (solution, slurry, paste), not for a cake; Perry's Table 12-11 says a spray "
      + "dryer is not applicable to a solid unless it is made pumpable.  A paste is a "
      + "different feed: it is the spray and the drum dryer, not the rotary or the fluid bed.",
  },
  {
    id: "which-end", steps: [5],
    hint: "Follow the arrows of the counter-current drawing: where the gas enters, and where the solid leaves.",
    hintStep: 5,
    q: "In a counter-current dryer, which solid meets the freshest, hottest gas?",
    options: [
      "The wettest solid, at the feed end",
      "The driest solid, at the product end",
      "The solid in the middle of the dryer",
      "None in particular: the gas has the same state all along",
    ],
    correct: 1,
    feedback: "The gas enters where the solid leaves, so the driest solid meets the freshest "
      + "gas, where the equilibrium moisture is lowest; that is why the run of Example 2 ends "
      + "driest, and why Perry calls the arrangement unsuitable for thermally sensitive "
      + "solids (p. 12-36).",
  },
  {
    id: "scale-mode", steps: [3],
    hint: "Compare 20 kg/h with the two thresholds of Scale and mode of operation; the several grades bear on the choice.",
    hintStep: 3,
    q: "A plant makes 20 kg/h of a solid in several grades.  Which does Perry's rule of "
      + "thumb point to?",
    options: [
      "A continuous dryer, because continuous is always cheaper",
      "A batch dryer: batch is almost invariably used below about 50 kg/h",
      "Either, because the range is 50 kg/h to 1 t/h",
      "A spray dryer, which scales down well",
    ],
    correct: 1,
    feedback: "Perry puts batch dryers below about 50 kg/h and continuous dryers generally "
      + "above 1 t/h; several grades needing strict batch identity is one of the three "
      + "situations in which a batch tray dryer is economical (p.12-36 and 12-38).",
  },
  {
    id: "energy", steps: [10],
    hint: "Divide the latent heat of the question by each end of the range; the remainder of the energy goes elsewhere.",
    hintStep: 10,
    q: "Mujumdar's table gives a spray dryer 4,500 to 11,500 kJ per kg of water, and "
      + "evaporating water takes 2257 kJ/kg.  What does the low end of the range say?",
    options: [
      "About half of the energy ends in the vapour as latent heat",
      "The dryer evaporates 4,500 kg of water per hour",
      "The dryer uses 4,500 kg of gas per kg of water",
      "The product must stay 4,500 s in the chamber",
    ],
    correct: 0,
    feedback: "2257 divided by 4500 is about 0.5; at 11,500 it is about 0.2.  The rest of the "
      + "energy warms the gas, the solid and the surroundings, and leaves in the exhaust "
      + "(Energy consumption).",
  },
  {
    id: "very-sensitive", steps: [2, 3],
    hint: "Set the heat limit and the scale of the question in the selection tree.",
    hintStep: 2,
    q: "A valuable product must not exceed 25 degC and is made at 20 kg/h.  Which type do the "
      + "books point to?",
    options: [
      "A rotary dryer, run counter-current",
      "A spray dryer with very hot gas",
      "A belt dryer in air at 80 degC",
      "A freeze or vacuum dryer, batchwise",
    ],
    correct: 3,
    feedback: "At 30 degC or less van 't Land's batch tree goes to vacuum drying, Perry names "
      + "vacuum and freeze dryers as particularly suitable for heat-sensitive materials and "
      + "freeze drying as the choice for high-value products, and the scale is a batch's.  "
      + "The price is stated too: freeze drying costs two to three times spray drying.  A "
      + "spray dryer with very hot gas fails for a plain reason: the droplet sits near the "
      + "wet-bulb temperature of the gas, and for hot air that is far above 25 degC.",
  },
  {
    id: "sublimation", steps: [2],
    hint: "Compare the two chapters' own numbers, given in Limits and sources, not the sentence of Chapter 1.",
    hintStep: 2,
    q: "Mujumdar's Chapter 1 says the heat for sublimation is severalfold lower than for "
      + "evaporation.  What do his Chapter 11 and Perry's worked example say?",
    options: [
      "Sublimating ice takes about 2840 kJ/kg, more than the 2257 kJ/kg of evaporating water "
        + "at 100 degC",
      "Sublimating ice takes about 450 kJ/kg, five times less than evaporation",
      "The two heats are the same, to the digit",
      "The heat of sublimation is not given by either book",
    ],
    correct: 0,
    feedback: "Chapter 11 (p.259) gives 2840 kJ per kg of ice and Perry's Example 12-19 gives "
      + "2257 kJ per kg of water at 100 degC, so the sentence of Chapter 1 (p.22) is wrong by "
      + "its own book; freeze drying is dear because of the vacuum, the cold condenser and the "
      + "10 to 20 h cycle, not because of the heat (Heat-sensitive materials).  (At one temperature, 0 degC, "
      + "the two heats are about 2834 and 2501 kJ/kg, about 13 % apart.)",
  },
  {
    id: "pick-arrangement", steps: [7, 8],
    hint: "Compare the outlet moisture and the outlet gas humidity of the three arrangements in the table of Example 2.",
    hintStep: 7,
    q: "A heat-sensitive product must be dried continuously in hot air.  Which arrangement do "
      + "the books favour, and what does the run on this page show it costs?",
    options: [
      "Counter-current, because it dries furthest; the cost is a bigger dryer",
      "Co-current, because the gas is cool where the dry solid leaves; the cost is the "
        + "highest final moisture of the three",
      "Cross-flow, because it has no cost: it dries as far as counter-current",
      "Any: the arrangement does not change the gas the solid meets",
    ],
    correct: 1,
    feedback: "Perry (p. 12-36) calls co-current dryers very suitable for heat-sensitive "
      + "materials because the gas cools along the dryer; the engine's runs of Example 2 show the "
      + "price, the highest outlet moisture of the three on the same area.  Counter-current "
      + "dries furthest and is the one Perry calls unsuitable for thermally sensitive solids.",
  },
];
