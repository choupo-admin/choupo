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
  plantLayoutLesson -- the text of the plant-layout chapter (DEV.md 4c C75;
  C535, handbook form).

  THE OUTLINE IS VITOR'S, approved 2026-10-17 and recorded in DEV.md 4c C75:
  why layout matters; separation distances and why Choupo ships no table; a
  guided exercise on a declared plan; the trade-offs; the limits; with the
  prevailing wind and the hazardous-area zones added.  The handbook form
  gives each quantity its own section: the item extents, the separation and
  the word that says how it is measured, the table keyed on kinds, the draft,
  the wind sector, the zone envelope, the pipe length and the plot area.

  NO NUMBER HERE IS A STANDARD'S.  Every distance, zone extent and angle of
  the witness (plant/ammonia02_full_plant) is either the ENGINE'S (a size its
  sizer published, a distance it measured) or an AUTHOR-SET ASSUMPTION of the
  case, said so in its layoutDict.  The published spacing and
  area-classification documents were not consulted; the zone definitions are
  paraphrased from Directive 1999/92/EC, Annex I (EU law).  The worked
  examples (PlantLayoutTool.tsx) draw their numbers from the engine's own
  layout block; plantLayoutMath.ts is the chapter's arithmetic beside it.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's opening paragraph: its summary. */
export const PLANT_LAYOUT_OPENING =
  "A plot plan places every sized item of a flowsheet on the ground and fixes three things the "
  + "flowsheet cannot: the distance between neighbours that limits the spread of a fire or a "
  + "release, the length of pipe that joins connected items, and the clear space that operation "
  + "and maintenance need.  Choupo checks a plan that the case declares.  A separation is "
  + "\\(s \\ge s_\\mathrm{min}(k_a, k_b)\\) for each pair of equipment kinds, measured edge to edge "
  + "or centre to centre as the table states; an ignition source is announced inside a declared "
  + "downwind sector or a declared zone envelope; pipes are routed on a rack and their lengths "
  + "published.  The engine ships no spacing table: every distance is the case's own, with its "
  + "source and reason.  The figure is the declared plot plan of the ammonia synthesis loop, "
  + "checked by the engine at the controls below.";

/** Every source the chapter names, with what was taken from it. */
export interface LayoutSource { id: string; cite: string; used: string }

/** The one provenance sentence of the sources block. */
export const SOURCES_PROVENANCE =
  "Directive 1999/92/EC was consulted for the zone definitions; the other documents are named as "
  + "published sources of spacing and area-classification tables, and no distance, extent or "
  + "angle of this chapter comes from them.";

export const LAYOUT_SOURCES: readonly LayoutSource[] = [
  { id: "atex-1999-92",
    cite: "Directive 1999/92/EC of the European Parliament and of the Council of 16 December "
      + "1999 on minimum requirements for improving the safety and health protection of workers "
      + "potentially at risk from explosive atmospheres, Annex I (EUR-Lex, CELEX 31999L0092)",
    used: "the definitions of zones 0, 1 and 2 by how often and how long an explosive gas "
      + "atmosphere is present, paraphrased in the section on hazardous-area zones." },
  { id: "ccps",
    cite: "Center for Chemical Process Safety, Guidelines for Facility Siting and Layout (AIChE, "
      + "2003)",
    used: "a published source of spacing tables." },
  { id: "gap",
    cite: "Global Asset Protection Services, GAP.2.5.2, Oil and Chemical Plant Layout and "
      + "Spacing (an insurer's guideline)",
    used: "a published source of spacing tables." },
  { id: "mecklenburgh",
    cite: "J. C. Mecklenburgh (ed.), Process Plant Layout (George Godwin for the Institution of "
      + "Chemical Engineers, 1985)",
    used: "the classic textbook of the subject." },
  { id: "iec-60079-10-1",
    cite: "IEC 60079-10-1, Explosive atmospheres, Part 10-1: Classification of areas, Explosive "
      + "gas atmospheres",
    used: "the international standard that sizes a zone from a release." },
  { id: "ei-15",
    cite: "Energy Institute, Model Code of Safe Practice Part 15: Area classification for "
      + "installations handling flammable fluids (EI 15)",
    used: "a code by which many sites classify areas." },
  { id: "api-rp-505",
    cite: "API RP 505, Recommended Practice for Classification of Locations for Electrical "
      + "Installations at Petroleum Facilities Classified as Class I, Zone 0, Zone 1, and Zone 2",
    used: "the American practice that uses the same zone vocabulary." },
  { id: "record",
    cite: "Choupo design record, A plant layout is declared, checked and drafted "
      + "(docs/design/a-plant-layout-is-declared-and-checked.md)",
    used: "the grammar of system/layoutDict, the footprint rule, what the engine refuses and "
      + "what it announces, and the draft tool." },
];

export const PLANT_LAYOUT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The plot plan and what it settles",
    body: "A plot plan is the arrangement of the sized items on the ground.  It settles three "
      + "quantities that pull in different directions.  Safety: a fire or an explosion at one "
      + "item heats, overpressures or throws fragments at its neighbours, and a neighbour that "
      + "fails in turn releases more (the domino effect); distance is the protection that needs "
      + "neither instrument nor operator.  Cost: every metre between two connected items is a "
      + "metre of pipe with its supports, insulation and pressure drop.  Operation and "
      + "maintenance: every valve must be reachable, a crane must reach every heavy item, and a "
      + "removable tube bundle is pulled along its own axis through a clear space at least as "
      + "long as the bundle.  A layout is the compromise among the three, made explicit.  In "
      + "Choupo the plan is declared in system/layoutDict and the engine reports what it finds: "
      + "separations that fall short, ignition sources in a declared sector or zone, pipe "
      + "lengths and the plot area.  The figure above is that report for the ammonia synthesis "
      + "loop, recomputed at every change of the controls.",
    note: "In the engine: src/postProcessing/layout/PlantLayout.cpp reads system/layoutDict after "
      + "the sizing pass and publishes the layout block drawn here; every finding goes to the "
      + "error stream and to the advisory log under the heading PLANT LAYOUT "
      + "(src/core/AdvisorySummary.H).",
  },
  {
    n: 2,
    title: "Item extents",
    body: "The size of an item is never typed twice.  Where the sizing pass publishes a diameter "
      + "and a length for an item (a vessel's \\(D\\) and \\(H\\), a designed shell-and-tube "
      + "exchanger's shell diameter and tube length, a spray dryer's chamber), the item is a "
      + "cylinder of that size, standing or lying along the declared axis.  Where the sizer "
      + "publishes no such pair (a compressor publishes a power, a rated exchanger an area), the "
      + "case declares a box, footprint { length; width; height; }, and the engine refuses a box "
      + "declared on an item that already has a size of its own, because one item has one size.  "
      + "A tray stack, a catalyst charge and a relief valve stand inside or on another item and "
      + "are not placed on their own.  The extents of a standing cylinder follow.",
    formula: String.raw`d_x = d_y = D, \qquad d_z = H`,
    where: [
      { sym: "d_x", means: "extent of the item along the plan x axis (east)", unit: "m" },
      { sym: "d_y", means: "extent along the plan y axis (the plan's north)", unit: "m" },
      { sym: "d_z", means: "height above the item's base", unit: "m" },
      { sym: "D", means: "diameter published by the sizer", unit: "m" },
      { sym: "H", means: "length published by the sizer (the height of a standing vessel)",
        unit: "m" },
    ],
    note: "In the engine: PlantLayout.cpp sets the extents of a vertical cylinder from the sizer's "
      + "pair of published keys (D with H, shell diameter with tube length, chamber diameter) "
      + "and refuses a declared box on an item that has one.",
  },
  {
    n: 3,
    title: "Separation distance and the way it is measured",
    body: "A separation distance is the least clear distance a layout keeps between two items, "
      + "chosen so that a fire, an explosion or a release at one does not take the other with "
      + "it and so that people and machines can pass between them.  A distance means nothing "
      + "until the table says what it measures: the plan distance between the two centres "
      + "\\(s_\\mathrm{c}\\), or between the nearest edges \\(s_\\mathrm{e}\\).  For two "
      + "standing cylinders the two differ by the sum of the radii, which is metres for large "
      + "vessels, and the engine refuses a table that does not state the word, "
      + "edgeToEdge or centreToCentre.  For boxes, and for a box beside a cylinder, the engine "
      + "measures the plan gap between the two shapes in the same sense.  Two footprints that "
      + "overlap in plan and in height are not a layout: the run stops and names both items.  "
      + "A shortfall short of an overlap is announced with both distances and the run "
      + "finishes, so that the picture that shows the problem remains.  The same relation "
      + "fixes where an item may stand: on one line of \\(y\\), the least \\(x\\) east of a "
      + "reference item follows from the declared distance \\(s_\\mathrm{min}\\).",
    formula: String.raw`s_\mathrm{e} = s_\mathrm{c} - \frac{D_a + D_b}{2}, \qquad x \ge x_\mathrm{ref} + \frac{D_\mathrm{ref} + D}{2} + s_\mathrm{min}`,
    where: [
      { sym: "s_\\mathrm{e}", means: "clear distance between the two footprints, edge to edge; "
        + "negative when they overlap", unit: "m" },
      { sym: "s_\\mathrm{c}", means: "distance between the two plan centres", unit: "m" },
      { sym: "D_a", means: "diameter of item a", unit: "m" },
      { sym: "D_b", means: "diameter of item b", unit: "m" },
      { sym: "x", means: "plan x of the item placed east of the reference", unit: "m" },
      { sym: "x_\\mathrm{ref}", means: "plan x of the reference item (same y)", unit: "m" },
      { sym: "D_\\mathrm{ref}", means: "diameter of the reference item", unit: "m" },
      { sym: "D", means: "diameter of the item placed east", unit: "m" },
      { sym: "s_\\mathrm{min}", means: "the distance the table declares, measured edge to edge",
        unit: "m" },
    ],
    derivation: [
      { step: "Two standing cylinders of diameters \\(D_a\\) and \\(D_b\\), plan centres \\(s_\\mathrm{c}\\) apart.  The "
          + "nearest points of the two walls lie on the line of the centres, each one radius "
          + "from its own centre.",
        eq: String.raw`s_\mathrm{e} = s_\mathrm{c} - \frac{D_a}{2} - \frac{D_b}{2}` },
      { step: "On one line of y, \\(s_\\mathrm{c} = x - x_\\mathrm{ref}\\).  The edge-to-edge rule \\(s_\\mathrm{e} \\ge s_\\mathrm{min}\\) then "
          + "bounds x from below.",
        eq: String.raw`x - x_\mathrm{ref} - \frac{D_\mathrm{ref} + D}{2} \ge s_\mathrm{min}` },
    ],
    note: "In the engine: clearPlan in PlantLayout.cpp gives the edge-to-edge distance for each "
      + "pair of shapes; the table's measure word selects clearPlan or the centre distance; a "
      + "table without a measure word, and a pair of kinds declared twice, are refused.  A "
      + "footprint overlap (negative clear distance with overlapping heights) is refused with "
      + "exit status 2.",
  },
  {
    n: 4,
    title: "Separation by kind of equipment",
    body: "A fired heater is an open flame, a compressor is a machine whose seals leak a little "
      + "in normal running, a large store is an inventory that can burn for hours, and a control "
      + "room holds people.  The distance two items need depends on what each can do to the "
      + "other, so a table is keyed on pairs of kinds (vessel with vessel, compressor with "
      + "vessel, control room with compressor), not on items.  The kind of a sized item is its "
      + "design sheet's own equipment word (vessel, compressor, shellTubeHX, ...); a "
      + "non-process item (control room, flare, workshop) declares its own.  Every pair of "
      + "placed items whose kinds the table names is checked.  One pair of kinds has one "
      + "distance: a pair declared twice is refused, since the number that wins would depend "
      + "on the order of the file.  A rule naming a kind that no placed item carries is "
      + "announced, because it checks nothing.",
    formula: String.raw`s \ge s_\mathrm{min}(k_a, k_b)`,
    where: [
      { sym: "s", means: "distance between items a and b, measured the way the table declares",
        unit: "m" },
      { sym: "s_\\mathrm{min}", means: "distance the case declares between the two kinds",
        unit: "m" },
      { sym: "k_a", means: "kind of item a (its design sheet's equipment word, or the kind a "
        + "non-process item declares)" },
      { sym: "k_b", means: "kind of item b" },
    ],
    note: "In the engine: the kind is read from the design sheet's equipment type in "
      + "PlantLayout.cpp; a pair closer than its distance is added as a finding of kind "
      + "separation, which is announced and does not stop the run.",
  },
  {
    n: 5,
    title: "Sources of spacing distances",
    body: "Spacing tables are published by the process-safety and insurance communities; the "
      + "guideline of the Center for Chemical Process Safety on facility siting and layout, an "
      + "insurer's guideline on oil and chemical plant layout, and Mecklenburgh's Process Plant "
      + "Layout are the usual references, and a client often specifies its own.  None of them "
      + "grants the right to copy its tables into an open-source program, so Choupo ships no "
      + "spacing table and no default distance: every distance is the case's declaration, and "
      + "every table carries a source and a reason, without which the engine refuses to run.  "
      + "A tabulated distance is another plant's decision; its use here requires the table, "
      + "the edition, the measure word and the reason it applies.  The witness of this chapter "
      + "states in its own file that its distances are round numbers chosen for the exercise "
      + "and taken from no standard.  A distance can also be computed for one scenario, from "
      + "the radiation, the overpressure or the toxic dose at the receiver, and the pool-fire "
      + "chapter does so for a declared pool.",
    leadsTo: {
      tool: "pool-fire",
      toolLabel: "Pool-fire radiation and the distance it sets",
      stepTitle: "Separation declared by a layout case and the flux at it",
      body: "The pool-fire chapter computes how far a fire's radiation reaches before it falls "
        + "to published thresholds, and sets it beside the distances the acetic-acid plant "
        + "declares.",
    },
  },
  {
    n: 6,
    title: "The draft arrangement",
    body: "A first arrangement is written by bin/choupo-layout --draft, a command-line step "
      + "outside the browser.  It solves the case with its sizing pass and writes a draft "
      + "system/layoutDict: the placeable items in the order the flowsheet declares its units "
      + "(a valid flow order), on one line at grade.  Each item is placed at the smallest \\(x\\) "
      + "that keeps a clear gap to its predecessor equal to the larger plan extent of the two, a "
      + "drafting spacing for access and not a safety distance, and then moved east where a "
      + "declared separation to any earlier item requires more; the result is rounded up to the "
      + "centimetre that the file prints, so a printed position never sits closer than the rule "
      + "that placed it.  Items without a size of their own are listed, commented out, for the "
      + "author to place with a box that can be defended, and no separation table, wind or zone "
      + "is written.  An existing layoutDict is overwritten only with --force, which carries the "
      + "tables, wind, boxes and hazards into the new draft.  The draft is then checked, so that "
      + "the proposal is proved to parse and to hold.  A straight line of items is a starting "
      + "point and rarely a plant.  The witness of this chapter was started from a draft and "
      + "then moved by hand.",
    formula: String.raw`x_i = \max\!\left(x_{i-1} + \frac{w_{i-1}}{2} + g + \frac{w_i}{2},\; x_j + \frac{w_j}{2} + s_{ij} + \frac{w_i}{2}\right)`,
    where: [
      { sym: "x_i", means: "plan x given to item i", unit: "m" },
      { sym: "x_{i-1}", means: "plan x of the item placed before it", unit: "m" },
      { sym: "w_{i-1}", means: "extent of the earlier item along x", unit: "m" },
      { sym: "w_i", means: "extent of item i along x", unit: "m" },
      { sym: "g", means: "drafting gap: the largest plan extent of the two neighbours",
        unit: "m" },
      { sym: "x_j", means: "plan x of an earlier item j whose kind has a declared edge-to-edge "
        + "separation to item i", unit: "m" },
      { sym: "w_j", means: "extent of item j along x", unit: "m" },
      { sym: "s_{ij}", means: "declared separation between the kinds of items i and j",
        unit: "m" },
    ],
    note: "In the engine: the function draft in PlantLayout.cpp; the gap is the maximum of both "
      + "items' dx and dy, each declared separation can raise x, and the printed position is "
      + "rounded up with a ceiling at 0.01 m.  For a centre-to-centre table the second term is "
      + "\\(x_j\\) plus the larger of the declared distance and the sum of the half-extents.",
  },
  {
    n: 7,
    title: "Prevailing wind and ignition sources",
    body: "Gas that leaks drifts with the wind.  On most sites the wind blows from some "
      + "directions far more often than from others, and the classical rule follows: ignition "
      + "sources (fired heaters, flares, control rooms and workshops with ordinary electrical "
      + "equipment, roads with vehicles) stand upwind of release sources.  Choupo states the "
      + "rule in the simplest form that can be checked, every number of it the case's own.  The "
      + "wind blows from a declared true bearing \\(\\theta_\\mathrm{from}\\), the plan's north "
      + "points at a declared true bearing \\(\\theta_\\mathrm{N}\\), and an ignition source is "
      + "announced when the true bearing from a release source's centre to its centre lies "
      + "within a declared half-angle \\(\\alpha\\) of the downwind direction and the centres "
      + "are within a declared reach \\(R\\).  Release sources and ignition sources are "
      + "declared, each with its reason; the engine never infers that a building ignites.  An "
      + "angle carries its unit (225 deg), because a bare number would be read as radians.  The "
      + "test is a sector test and not a dispersion model: it knows nothing of gas density, "
      + "release rate or weather, and a real wind rose has more than one direction.  A layout "
      + "is right only for the wind of the site it stands on.",
    formula: String.raw`\beta = \beta_\mathrm{plan} + \theta_\mathrm{N}, \qquad \left| \beta - (\theta_\mathrm{from} + 180\,\text{deg}) \right| \le \alpha \quad\text{and}\quad s_\mathrm{c} \le R`,
    where: [
      { sym: "\\theta_\\mathrm{down}", means: "true bearing the wind blows towards, opposite to the one it blows from", unit: "deg" },
      { sym: "v_x", means: "east component of the plan vector from the release source to the ignition source", unit: "m" },
      { sym: "v_y", means: "north component of the same plan vector, along the plan's +y axis", unit: "m" },
      { sym: "\\beta", means: "true bearing from the release source's centre to the ignition "
        + "source's", unit: "deg" },
      { sym: "\\beta_\\mathrm{plan}", means: "the same bearing on the plan, clockwise from the "
        + "plan's +y", unit: "deg" },
      { sym: "\\theta_\\mathrm{N}", means: "true bearing of the plan's +y axis (planNorth)",
        unit: "deg" },
      { sym: "\\theta_\\mathrm{from}", means: "true bearing the wind blows from; the wind "
        + "blows toward this plus 180 deg", unit: "deg" },
      { sym: "\\alpha", means: "declared half-angle of the downwind sector (halfAngle)",
        unit: "deg" },
      { sym: "s_\\mathrm{c}", means: "distance between the two plan centres", unit: "m" },
      { sym: "R", means: "declared reach, beyond which the pair is not checked (reach)",
        unit: "m" },
    ],
    derivation: [
      { step: "The wind blows toward the bearing opposite to the one it comes from, so a "
          + "release drifts toward \\(\\theta_\\mathrm{from}\\) + 180 deg.",
        eq: String.raw`\theta_\mathrm{down} = \theta_\mathrm{from} + 180\,\text{deg}` },
      { step: "The plan vector \\((v_x, v_y)\\) from release to ignition has the bearing \\(\\beta_\\mathrm{plan}\\), clockwise "
          + "from +y, taken into [0, 360) deg; adding \\(\\theta_\\mathrm{N}\\) "
          + "turns it into a true bearing.",
        eq: String.raw`\beta_\mathrm{plan} = \operatorname{atan2}(v_x, v_y), \qquad \beta = \beta_\mathrm{plan} + \theta_\mathrm{N}` },
    ],
    note: "In the engine: planBearing and wrap180 in PlantLayout.cpp; the angle off the downwind "
      + "direction is wrapped onto [-180, 180] deg before it is compared with the half-angle.  "
      + "An item declares ignition with a reason; an angle without a unit is refused.",
  },
  {
    n: 8,
    title: "Hazardous-area zones",
    body: "Around a release point (a flange, a pump seal, a vent, a drain) area classification "
      + "divides the space by how likely an explosive gas atmosphere is to be present.  In the "
      + "vocabulary of IEC 60079-10-1, which the ATEX workplace directive 1999/92/EC uses too, "
      + "zone 0 is where it is present continuously, for long periods or frequently; zone 1 "
      + "where it is likely to occur occasionally in normal operation; zone 2 where it is not "
      + "likely in normal operation and, if it occurs, lasts only a short time.  Electrical "
      + "equipment in a zone is of a type certified for that zone, and open flames and "
      + "uncertified equipment stand outside every zone, which is why the witness treats its "
      + "control room as an ignition source.  The extent of a zone depends on the grade and "
      + "rate of the release, the ventilation and the gas, and is worked out by the methods of "
      + "IEC 60079-10-1, EI 15 or API RP 505; the case declares each release source's zones as "
      + "envelopes with their source.  The engine checks one thing, that no declared ignition "
      + "source lies inside a declared envelope.  An envelope is a vertical cylinder about the "
      + "release item's plan centre, of the declared radius, from the item's base up to the "
      + "declared height; an ignition source is inside when its footprint comes within the "
      + "radius of the axis and its height range meets the envelope's.",
    formula: String.raw`d_\mathrm{axis} < r_\mathrm{z} \quad\text{and}\quad \min(z_\mathrm{ig} + h_\mathrm{ig},\, z_\mathrm{rel} + h_\mathrm{z}) > \max(z_\mathrm{ig},\, z_\mathrm{rel})`,
    where: [
      { sym: "d_\\mathrm{axis}", means: "plan distance from the release item's centre to the "
        + "nearest point of the ignition source's footprint (zero if the centre is inside it)",
        unit: "m" },
      { sym: "r_\\mathrm{z}", means: "declared radius of the zone", unit: "m" },
      { sym: "z_\\mathrm{ig}", means: "base elevation of the ignition source", unit: "m" },
      { sym: "h_\\mathrm{ig}", means: "height of the ignition source", unit: "m" },
      { sym: "z_\\mathrm{rel}", means: "base elevation of the release item", unit: "m" },
      { sym: "h_\\mathrm{z}", means: "declared height of the zone above that base", unit: "m" },
    ],
    note: "In the engine: pointToFootprint and verticalOverlap in PlantLayout.cpp; a finding of "
      + "kind ignitionInZone carries the axis distance and the radius.  The engine classifies "
      + "nothing and does not ask whether the equipment inside a zone is certified: it checks "
      + "the items declared as ignition sources against the envelopes declared.  A zone number "
      + "other than 0, 1 or 2 is refused.",
  },
  {
    n: 9,
    title: "Pipe length, plot area and the cost of distance",
    body: "Packing the items shortens every pipe, cable and walk, shrinks the plot and lowers the "
      + "pressure drop that pumps and compressors pay for; it also breaks separation distances, "
      + "puts ignition sources inside zones and leaves no room to lift, pull or reach anything.  "
      + "Spreading the items does the opposite.  The designer looks for the place of each item "
      + "that holds every distance with the least pipe, and flow order is the first guide: items "
      + "that exchange large or hazardous flows stand as neighbours.  Access belongs to the same "
      + "trade, and the grammar can keep it: the space a tube bundle is pulled into is declared "
      + "as a non-process box (kind accessSpace) beside its exchanger, and the overlap rule then "
      + "refuses anything that stands in it.  The engine routes every stream it can reach "
      + "along orthogonal segments, up from the source to a lane of the pipe rack, along the "
      + "rack and down to the target, with a mixer or a splitter drawn as a junction on the "
      + "rack, and publishes each pipe's length and their total.  The length of a route is the "
      + "sum of its segments.  The land is published as an area: the envelope of every placed "
      + "footprint, routed pipe, declared road and declared sector area, grown by the margin the "
      + "case declares for its fence, with the share that the footprints themselves cover.  Where "
      + "the case declares a land price, the economic appraisal prices that area, so a move of an "
      + "item shows in metres of pipe, in square metres of plot and in money.  Pipe diameter, "
      + "pressure drop and pipe cost lie outside the layout block.",
    formula: String.raw`L = \sum_{k=1}^{n} \lVert \vec{p}_k - \vec{p}_{k-1} \rVert, \qquad f = \frac{A_\mathrm{fp}}{A_\mathrm{plot}}`,
    where: [
      { sym: "L", means: "length of one routed pipe", unit: "m" },
      { sym: "\\vec{p}_k", means: "the k-th point of the route, from the source nozzle "
        + "(k = 0) to the target nozzle (k = n)", unit: "m" },
      { sym: "n", means: "number of segments of the route" },
      { sym: "f", means: "share of the plot that the footprints cover" },
      { sym: "A_\\mathrm{fp}", means: "area of the placed footprints", unit: "m2" },
      { sym: "A_\\mathrm{plot}", means: "plot area: the envelope grown by the declared margin",
        unit: "m2" },
    ],
    note: "In the engine: the rack route and its length (segLength summed over the polyline) are "
      + "built in PlantLayout.cpp; the rack is the case's own or the engine's stated default, "
      + "which it announces; the plot area and the footprint area are published under the plot "
      + "block, and an undeclared margin is announced.",
  },
];

/** What the chapter, and the engine under it, do not cover. */
export const PLANT_LAYOUT_LIMITS: readonly LessonLimit[] = [
  { id: "pipes", title: "Pipe cost and pressure drop",
    body: "The engine routes and measures the pipe between two items.  A case that also declares "
      + "velocity windows, pipe schedules and prices has each line sized, with its pressure drop "
      + "and its cost, in a separate line list; the case of this chapter declares none of them, so "
      + "its piping cost is not computed (the land the layout occupies is published as the plot area, and the "
      + "economic appraisal prices it when the case declares a land price).  A route that runs "
      + "through a placed item is announced (pipeClash) and kept; the piping inside a unit that "
      + "realises several items is not drawn." },
  { id: "structures", title: "Structures and floors",
    body: "Elevation is declared and checked for collisions.  A steel structure, the floor of a "
      + "multi-level unit and the support of an item lie outside the model; the pipe rack is a "
      + "routing line at a declared height." },
  { id: "drainage", title: "Bund drainage",
    body: "A bund or an impounding area is held to the capacity rule that the case states ({@bund-net-volume|net "
      + "volume}, with the enclosed footprints taken off, against the largest of its terms plus "
      + "the rain and fire-water allowances), and a liquid store that no containment encloses is "
      + "announced.  The scenarios behind those terms (which tank fails, which rain event, how "
      + "long the fire water runs) are the case's to define and defend.  The slope of open "
      + "ground to a drain or a pit, the tightness of the floor and the evaporation of a pool "
      + "are outside the model." },
  { id: "access", title: "Access and escape",
    body: "Roads are checked when the case declares them: a road through an item, or under a "
      + "rack lower than the declared headroom, is refused; an item farther than the declared "
      + "access distance from every road is announced; a declared truck route is walked "
      + "against a declared design vehicle's turning.  Road gradient is outside the model.  "
      + "Escape routes, crane positions and maintenance spaces are checked where the case "
      + "declares them, for example as a non-process box that the overlap rule keeps clear." },
  { id: "rotation", title: "Plan orientation",
    body: "An item stands vertical or lies along x or along y; a rotation by an arbitrary angle "
      + "lies outside the grammar." },
  { id: "numbers", title: "Declared numbers",
    body: "The engine checks the distances, wind and zones that the case declares and does not "
      + "judge whether they suit the plant.  That is the case's to defend, with a source.  A "
      + "plot plan that raises no finding meets the rules declared; it is not thereby shown "
      + "safe, which needs the consequence and the frequency of each scenario." },
  { id: "physics", title: "Consequence modelling",
    body: "The wind test is a sector and not a dispersion model, and a zone is an envelope "
      + "declared by the case, not one computed from a release.  Fire radiation, blast "
      + "overpressure and toxic exposure are outside this chapter; the pool-fire chapter "
      + "computes the radiation of a declared pool." },
];

/** Problems closing the chapter (DEV.md 4c C158); each carries its worked answer in the feedback. */
export const PLANT_LAYOUT_QUIZ: readonly QuizQuestion[] = [
  {
    id: "measure-word", steps: [3],
    q: "A table gives 4 m between two vessels, measured centre to centre.  Two vessels of "
      + "diameters 3.0 m and 1.0 m stand with their centres 4 m apart.  What is the clear "
      + "distance between their walls?",
    options: ["4.0 m", "6.0 m", "3.0 m", "2.0 m"],
    correct: 3,
    feedback: "s_e = s_c - (D_a + D_b)/2 = 4 - (3.0 + 1.0)/2 = 2.0 m.  The same 4 m read edge to "
      + "edge would need the centres 6.0 m apart, so the word that states the measure is part "
      + "of the rule.",
  },
  {
    id: "no-shipped-table", steps: [5],
    q: "Why does Choupo ship no spacing table and no default distance?",
    options: [
      "Because distances do not matter in a teaching simulator",
      "Because the engine computes every distance from the fire radiation",
      "Because published tables may not be copied into an open-source program, and a tabulated "
        + "number is another plant's decision",
      "Because each item is placed at the same distance",
    ],
    correct: 2,
    feedback: "Every distance is the case's declaration and carries a source and a reason, and "
      + "the engine stops without them.  Using a tabulated distance requires the table, the "
      + "edition, the measure word and the reason it applies to this plant.",
  },
  {
    id: "wind", steps: [7],
    q: "The wind blows from 090 deg true, the plan's north is true north, the sector half-angle "
      + "is 30 deg and the reach is 60 m.  A release source stands at the plan origin.  Which "
      + "ignition source position (x east, y north, in m) is announced?",
    options: ["(-40, 10)", "(-40, -30)", "(40, 0)", "(-80, 0)"],
    correct: 0,
    feedback: "The downwind bearing is 090 + 180 = 270 deg.  For (-40, 10) the plan bearing is "
      + "atan2(-40, 10) = -75.96 deg, that is 284.04 deg, 14.04 deg off downwind and 41.2 m "
      + "away: inside the sector and the reach.  (-40, -30) lies at 233.13 deg, 36.87 deg off; "
      + "(40, 0) is upwind at 90 deg; (-80, 0) is on the downwind bearing but 80 m away, beyond "
      + "the reach.",
  },
  {
    id: "short-distance", steps: [3, 6],
    q: "A separator of diameter 2.6 m stands at x = 56 m and a drum of diameter 0.6 m is "
      + "to stand on the same y, east of it, with 4 m declared edge to edge.  What is the least "
      + "x of the drum?",
    options: ["63.20 m", "61.60 m", "60.00 m", "58.40 m"],
    correct: 1,
    feedback: "x = 56 + (2.6 + 0.6)/2 + 4 = 56 + 1.6 + 4 = 61.60 m.  60.00 m ignores the "
      + "radii, 58.40 m subtracts them, and 63.20 m adds the diameters in place of the radii.  "
      + "At 60.00 m the clear distance is 2.40 m and the engine announces the shortfall; "
      + "overlapping footprints stop the run.",
  },
  {
    id: "plot-share", steps: [9],
    q: "A plan has footprints of 3 000 m2 and a plot of 20 000 m2.  Spreading the items so that "
      + "the plot grows to 25 000 m2, with the same footprints, changes the footprint share "
      + "from 15 % to what?",
    options: ["10 %", "12 %", "13 %", "12.5 %"],
    correct: 1,
    feedback: "f = A_fp / A_plot = 3 000 / 25 000 = 0.12, that is 12 %.  At 20 000 m2 the share "
      + "is 15 %.  The land the plant occupies grows by 5 000 m2 while the equipment is the "
      + "same, which the economic appraisal prices where a land price is declared.",
  },
  {
    id: "zone-distance", steps: [8],
    q: "A release item has a zone 2 envelope of radius 4.5 m and height 5 m.  A control room "
      + "of 15 m by 10 m and 4 m high, at the same base elevation, has its centre 10 m east of "
      + "the item's axis on the same y.  What is the plan distance from the axis to the room, "
      + "and is it inside the envelope?",
    options: ["7.5 m, outside", "10.0 m, outside", "2.5 m, inside", "5.0 m, inside"],
    correct: 2,
    feedback: "The room's near wall is 10 - 15/2 = 2.5 m from the axis along x and the axis lies "
      + "within the room's y extent, so d_axis = 2.5 m, below the radius of 4.5 m.  The heights "
      + "overlap (min(4, 5) - 0 = 4 m), so the room is inside the envelope and the engine "
      + "announces it.",
  },
];
