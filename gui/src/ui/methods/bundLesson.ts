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
  Secondary containment -- designing a bund -- as LESSON TEXT (commission
  C136, Vitor 2026-10-21, for Saturday: "Regista isto para fazer no Sabado
  porque e muito importante").  His message is the specification; DEV.md 4c
  C136 is its index, items (1)-(11), and the steps below follow it.

  WHAT WAS READ AND WHAT WAS NOT, said once here and again in the chapter, in
  BUND_SOURCES.  Two documents were READ for this page: the Control of
  Pollution (Oil Storage) (England) Regulations 2001 as made (regulations 2
  and 3, on legislation.gov.uk) and HSE's HSG176, Storage of flammable
  liquids in tanks, second edition 2015 (paragraphs 87, 154-169 and 222, and
  its reference 15).  CIRIA C736, the EU major-accident directive, the EU
  reference document on emissions from storage and the Portuguese decree are
  cited by TITLE, each saying it was not read and that no number on the page
  comes from it.  No compatibility table, no rainfall, no fire-water volume
  and no code clause is invented: every such number on the page is the
  page's own assumption and says so.

  NOTHING IS QUOTED.  No sentence of any source is reproduced in quotation
  marks; the regulation and the guidance are paraphrased with their
  paragraph numbers, and the test refuses a quotation mark in a step, a
  limit or a source.  The one verbatim sentence is Vitor's closing
  reflection (bund.ts, CLOSING_REFLECTION), drawn apart from the steps.

  EVERY ENGINE CLAIM carries the file and line it was READ at
  (BundArithmetic.H, PlantLayout.cpp), and every page computation the line
  of bund.ts it is COMPUTED at; the test holds each citation to the line it
  names.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** A source, with what kind of authority it is -- a LEGAL requirement, a
 *  GUIDANCE document, or an EXAMPLE of practice -- what was taken from it,
 *  and how it was reached.  Item (9) of the commission: the three are told
 *  apart. */
export interface BundSource {
  id: string;
  kind: "legal requirement" | "guidance" | "example";
  cite: string;
  used: string;
}

export const BUND_SOURCES: readonly BundSource[] = [
  { id: "uk-oil-2001", kind: "legal requirement",
    cite: "The Control of Pollution (Oil Storage) (England) Regulations 2001, "
      + "SI 2001/2954",
    used: "READ (UK legislation, the text as made, on legislation.gov.uk; the "
      + "revised text was not compared): regulation 3(2)(a), secondary "
      + "containment of at least 110 % of a single container's capacity, or, "
      + "for several, the greater of 110 % of the largest and 25 % of the "
      + "aggregate; 3(2)(c), a base and walls impermeable to water and oil; "
      + "3(2)(d), no valve, pipe or opening for draining through them; "
      + "3(2)(e), a fill or draw-off pipe through them adequately sealed; "
      + "3(5), drip trays for drums; and regulation 2, its scope -- England, "
      + "oil, and not containers of 200 litres or less, containers in a "
      + "building or wholly underground, small domestic stores, premises "
      + "refining oil or distributing it onward, or oil used on a farm." },
  { id: "hse-hsg176", kind: "guidance",
    cite: "Health and Safety Executive, Storage of flammable liquids in tanks, "
      + "HSG176, second edition (HSE Books, 2015)",
    used: "READ (Crown copyright; paraphrased, nothing quoted): paragraph 155 "
      + "(bunds for flammable liquids with a flashpoint of 60 °C or below), 156 "
      + "(the purposes of a bund), 157 (110 % of the largest vessel or 25 % of "
      + "the total, the greater normally the minimum, the space the other "
      + "tanks occupy taken into account), 158 (a smaller bund where the "
      + "liquid is led to a separate impounding basin), 159 (individual "
      + "bunds preferred; intermediate walls), 160 (wall strength; a 225 mm "
      + "brick or block wall over 600 mm high likely to collapse; a means of "
      + "escape), 161 (1 m between tank and wall up to 100 m3, 2 m above), "
      + "162 (the compromise between pool area and wall height), 163-164 "
      + "(liquid tight; penetrations; concrete or other fire-resistant "
      + "material impervious to the liquid stored), 165-167 (surface water; "
      + "a floor sloped away from the tank; a drain left open destroys the "
      + "bund's integrity; the valve closed and preferably locked), 168-169 "
      + "(nothing stored in a bund; vehicles), 87 (flotation) and 222 "
      + "(regular inspection).  Its own back page says following it is not "
      + "compulsory unless specifically stated.  Its reference 15 gives "
      + "CIRIA C736's title." },
  { id: "ciria-c736", kind: "guidance",
    cite: "CIRIA C736, Containment systems for the prevention of pollution: "
      + "secondary, tertiary and other measures for industrial and commercial "
      + "premises (CIRIA, London)",
    used: "NOT READ.  Cited by title, as HSG176 cites it (its reference 15); "
      + "its year, 2014, and its classification of containment are given by "
      + "summaries found while preparing the chapter, not by a copy read.  No "
      + "number, method or class in this chapter comes from it." },
  { id: "eu-seveso-iii", kind: "legal requirement",
    cite: "Directive 2012/18/EU of the European Parliament and of the Council "
      + "of 4 July 2012 on the control of major-accident hazards involving "
      + "dangerous substances",
    used: "NOT READ for this chapter.  Cited for the frame it sets -- the "
      + "prevention of major accidents and the limitation of their "
      + "consequences -- and nothing else: no capacity, height or distance on "
      + "this chapter is attributed to it." },
  { id: "eu-bref-storage", kind: "guidance",
    cite: "European Commission, European IPPC Bureau, Reference Document on "
      + "Best Available Techniques on Emissions from Storage (July 2006)",
    used: "NOT READ.  Cited by title as the EU's reference on storage "
      + "techniques; nothing in this chapter comes from it." },
  { id: "pt-dl-150-2015", kind: "legal requirement",
    cite: "Decreto-Lei n.º 150/2015, de 5 de agosto, Diário da República "
      + "n.º 151, Série I (Portugal)",
    used: "NOT READ.  Identified, through secondary sources, as the Portuguese "
      + "transposition of Directive 2012/18/EU; cited for that and nothing "
      + "else.  No Portuguese rule on the capacity of a "
      + "bund could be verified, and none is stated." },
  { id: "choupo-witnesses", kind: "example",
    cite: "Choupo tutorials: plant/ammoniaPEQ_baseCase and "
      + "plant/ammonia02_full_plant, system/layoutDict",
    used: "A bund round two refrigerated tanks (a 1.1 margin over the "
      + "largest, plus 100 mm of rain) and two impounding areas leading to "
      + "remote pits, each rule declared in the case's own words as an "
      + "author-set assumption, not a transcription of any code.  The "
      + "green-ammonia bund's published volumes are reproduced by this "
      + "chapter's arithmetic in the test that holds the two together." },
];

/** The chapter's one-line statement of what the 110 % / 25 % rule is here. */
export const RULE_IS_AN_EXAMPLE = "The 110 % / 25 % rule is a teaching example: "
  + "a figure from guidance on flammable liquids in tanks and from a "
  + "regulation on oil stores in England, each with its own scope.  It is "
  + "not a universal obligation; the rule that binds a real bund is the one "
  + "its country, its product and its permit set.";

const ENGINE = "src/postProcessing/layout/BundArithmetic.H";

/** The chapter's first paragraph: its summary. */
export const BUND_OPENING = "A bund is the secondary containment of a tank: an impermeable floor and a wall "
  + "that hold the liquid where it falls when the primary containment fails.  Its capacity is more than one "
  + "number.  The geometric capacity \\(V_\\mathrm{geo}\\) is the volume of the empty box; the net volume "
  + "\\(V_\\mathrm{net}\\) deducts the volume the tanks displace below the wall top; the useful capacity "
  + "\\(V_\\mathrm{use}\\) deducts only the tanks that stay intact, stops at the wall top less a freeboard "
  + "\\(f\\) and leaves out the rain already standing in the bund.  A "
  + "capacity rule (the 110 % / 25 % rule is the example here) fixes the volume \\(V_\\mathrm{req}\\) the "
  + "bund must hold.  The level a spill reaches and the volume that overtops follow from the free volume of "
  + "the floor, and four failure scenarios (rupture, leak, rain first, drain open) are integrated against a "
  + "volume balance that closes to rounding.  Choupo's layout check computes the gross, displaced, net and "
  + "required volumes on a flat floor (BundArithmetic.H); the sloped floor, the freeboard, the useful "
  + "capacity, the level and the scenarios are arithmetic of this chapter, evaluated in the browser, and "
  + "none of them is a compliance check.";

export const BUND_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Primary, secondary and tertiary containment",
    defines: [
      { id: "secondary-containment", name: "Secondary containment",
        terms: ["secondary containment"] },
    ],
    body: "A chemical plant must be designed not only to work correctly but "
      + "also to limit the consequences when something goes wrong.  The tank "
      + "and its pipes are the primary containment: they hold the liquid as "
      + "long as nothing fails.  A bund is the secondary containment: an "
      + "impermeable floor and a wall round the tank, which hold the liquid "
      + "where it falls when the primary fails.  A further measure beyond it "
      + "-- a sealed site drainage system, a lagoon -- is sometimes called "
      + "tertiary.  A bund is passive: it needs no power, no instrument and "
      + "no operator to act at the moment of the spill, which is exactly the "
      + "moment the power, the instruments and the operators may be "
      + "occupied or gone.  HSG176 (paragraph 156) lists what it is for: to "
      + "keep a flammable liquid or its vapour from ignition sources and out "
      + "of the drains, to let the spill be recovered under control, to "
      + "limit the surface of the liquid and so the size of a fire, to stop "
      + "a burning liquid spreading to other plant and people, to hold the "
      + "water used to fight a fire or cool a tank, and to keep land and "
      + "water courses clean.",
  },
  {
    n: 2,
    title: "The bund among the layers of protection",
    body: "Five kinds of measure stand between a hazard and its consequence. "
      + "Prevention stops the initiating event (a sound tank, overfill "
      + "protection, a maintained valve).  Detection sees it (a level alarm, "
      + "a leak detector, a round).  Isolation stops it growing (a shut-off "
      + "valve, a pump trip).  Secondary containment holds what has already "
      + "escaped.  Mitigation limits what follows (fire-fighting, emergency "
      + "response).  A bund does not prevent the initiating event: the tank "
      + "has already failed when the bund begins to work.  What it does is "
      + "stop, or limit, the propagation -- the spill reaching a drain, a "
      + "river, an ignition source or the next tank.  That is why a bund is "
      + "never a reason to neglect the layers before it, and why the layers "
      + "after it assume it holds.",
    leadsTo: {
      tool: "process-safety",
      toolLabel: "Process safety",
      stepTitle: "Bhopal, 1984: the layers that existed on paper",
      body: "A layer that exists on the drawing and not in the plant protects "
        + "nobody: a bund with its drain left open is exactly that.  The "
        + "Process safety chapter works through the case in which every layer was on paper.",
    },
  },
  {
    n: 3,
    title: "Volume balance of a spill",
    body: "When a tank fails, its liquid does not disappear: at every instant "
      + "it is still in the tank, standing in the bund, gone over the wall, "
      + "or gone through the drain.  Rain that fell into the bund before the "
      + "spill is in the same pool.  The four scenarios below integrate "
      + "this balance as their bookkeeping (bund.ts, function simulate: every "
      + "transfer is taken from one store and added to another in the same "
      + "line) and report the largest imbalance found, which is rounding "
      + "only.  The design question is then how large the last two terms may "
      + "grow; the value a bund is built to give is zero.",
    formula: String.raw`V_\mathrm{tank}(t) + V_\mathrm{bund}(t) + V_\mathrm{over}(t) + V_\mathrm{drain}(t) = V_0 + V_\mathrm{rain}`,
    where: [
      { sym: "V_\\mathrm{tank}", means: "the liquid still inside the tank that failed", unit: "m3" },
      { sym: "V_\\mathrm{bund}", means: "the liquid standing in the bund, the spill and the rain", unit: "m3" },
      { sym: "V_\\mathrm{over}", means: "the liquid that has left over the wall", unit: "m3" },
      { sym: "V_\\mathrm{drain}", means: "the liquid that has left through the drain", unit: "m3" },
      { sym: "V_0", means: "the liquid the tank held when it failed", unit: "m3" },
      { sym: "V_\\mathrm{rain}", means: "the rain standing in the bund when the spill began", unit: "m3" },
      { sym: "t", means: "the time since the failure", unit: "h" },
    ],
  },
  {
    n: 4,
    title: "Geometric capacity",
    body: "The geometric capacity is the volume of the empty box: the floor "
      + "area times the wall height.  It is the number most easily written "
      + "down; it takes no account of the tanks standing in the box.  A floor is rarely "
      + "flat: it falls towards a low collection point (a sump) so that a "
      + "small spill or the rain runs to one place and not round the tanks "
      + "(HSG176 paragraphs 164-165).  If the wall height is measured at the sump "
      + "and the floor rises away from it, the box holds less than A h by "
      + "half the fall times the area -- the chapter's arithmetic computes it "
      + "(bund.ts, function floorVolume).  Choupo's layout check takes the floor "
      + "flat and at grade (" + ENGINE + ", function grossVolume), so a sloped "
      + "floor is an extension in this chapter's arithmetic, marked "
      + "beside every number it moves.",
    formula: String.raw`V_\mathrm{geo} = A\,h_\mathrm{w}, \qquad V_\mathrm{geo} = A\left(h_\mathrm{w} - \frac{\Delta}{2}\right) \;\text{with a floor that rises }\Delta = s\,L\text{ from the sump}`,
    where: [
      { sym: "V_\\mathrm{geo}", means: "the geometric capacity, the empty box up to the wall top", unit: "m3" },
      { sym: "A", means: "the floor area inside the wall, L times W", unit: "m2" },
      { sym: "h_\\mathrm{w}", means: "the wall height, above the floor at its lowest point", unit: "m" },
      { sym: "\\Delta", means: "the fall of the floor across the bund", unit: "m" },
      { sym: "s", means: "the slope of the floor towards the sump", unit: "m/m" },
      { sym: "L", means: "the length of the bund, along the fall", unit: "m" },
      { sym: "W", means: "the width of the bund, across the fall", unit: "m" },
      { sym: "x", means: "the distance from the sump, along L", unit: "m" },
    ],
    derivation: [
      { step: "With the floor at elevation s x above the sump (x measured from it), the liquid depth over a strip of width W at x, once the far end is wet, is the wall's elevation less the floor's.",
        eq: String.raw`V_\mathrm{geo} = W\int_0^{L}\left(h_\mathrm{w} - s\,x\right)\mathrm{d}x = W L\,h_\mathrm{w} - \frac{W s L^2}{2}` },
      { step: "Writing A for W L and Delta for s L gives the second form; with s = 0 it is the first.",
        eq: String.raw`V_\mathrm{geo} = A\left(h_\mathrm{w} - \frac{\Delta}{2}\right)` },
    ],
  },
  {
    n: 5,
    title: "Displaced volume",
    body: "Every tank in the bund occupies part of the box below the wall "
      + "top, and a spill cannot be where a tank is.  For a standing "
      + "cylinder the volume is its footprint times the part of its height "
      + "that lies below the level -- all of the wall height if the tank is "
      + "taller than the wall, only its own height if it is shorter (then it "
      + "is submerged, and the liquid above its roof is in the bund).  A tank "
      + "raised on legs or saddles leaves the space beneath it free; one on a "
      + "solid plinth does not, and the plinth displaces too.  This is "
      + "exactly the engine's rule, " + ENGINE + ", function displacedStanding, "
      + "which also carries a lying cylinder's circular segment ("
      + ENGINE + ", function displacedLying) and a box (" + ENGINE
      + ", function displacedBox); its twin is bund.ts, function displacedStanding, "
      + "and a test holds the two to the same "
      + "numbers.  In a Choupo layout a solid plinth must be declared into "
      + "the item's footprint height, because the check counts an item's "
      + "envelope from its declared base up.",
    formula: String.raw`V_{\mathrm{d},i}(h) = \frac{\pi D_i^2}{4}\left[\min\left(h,\ z_i + H_i\right) - \max\left(0,\ z_i\right)\right]`,
    where: [
      { sym: "V_{\\mathrm{d},i}", means: "the volume tank i occupies between the floor and the level h", unit: "m3" },
      { sym: "h", means: "the level, above the floor", unit: "m" },
      { sym: "\\pi", means: "the ratio of a circle's circumference to its diameter" },
      { sym: "D_i", means: "the diameter of tank i", unit: "m" },
      { sym: "z_i", means: "the elevation of the bottom of tank i's body above the floor (zero on the floor or on a solid plinth counted in its body)", unit: "m" },
      { sym: "H_i", means: "the height of tank i's body", unit: "m" },
      { sym: "i", means: "an index over the tanks in the bund" },
    ],
  },
  {
    n: 6,
    title: "Net volume and useful capacity",
    defines: [
      { id: "bund-net-volume", name: "Net volume of a bund",
        terms: ["net volume"] },
    ],
    body: "The net volume is the geometric capacity less every tank's displaced "
      + "volume at the wall top -- what Choupo's "
      + "layout check publishes (src/postProcessing/layout/PlantLayout.cpp, the line b.netVolume = b.grossVolume - b.displacedVolume) "
      + "and holds against the case's rule.  The tank that "
      + "fails is a special case.  If its shell is torn away, its footprint is free; if it "
      + "leaks through a hole, the liquid inside falls until it stands at the "
      + "level outside, and the two are one pool.  Either way the failing "
      + "tank's own footprint is not displacing anything: only the other "
      + "tanks are.  HSG176 paragraph 157 says the same thing in a design "
      + "rule's words -- take account of the space the other tanks occupy -- "
      + "and the derivation below says why.  The useful capacity is therefore "
      + "the free volume with the other tanks deducted, up to the level the "
      + "design allows (the wall top less a freeboard), less whatever already "
      + "stands in the bund.  The engine's net volume deducts the failing "
      + "tank too: on a flat floor with no freeboard it is on the safe side by "
      + "that tank's footprint times the wall height.  A floor slope and a "
      + "freeboard take volume the engine does not deduct and can reverse the "
      + "sign: the bund of the opening figure passes the engine's check (net "
      + "above the required volume) and fails on its useful capacity.  The "
      + "design table prints both numbers and their difference (bund.ts, "
      + "function designCheck).  Geometric, net and useful are "
      + "three different numbers, and only the last answers the question a "
      + "spill asks.",
    formula: String.raw`V_\mathrm{net} = A\,h_\mathrm{w} - \sum_i V_{\mathrm{d},i}\left(h_\mathrm{w}\right), \qquad V_\mathrm{use} = V_\mathrm{free}^{(k)}\left(h_\mathrm{w} - f\right) - V_\mathrm{rain}`,
    where: [
      { sym: "V_\\mathrm{net}", means: "the net volume: the geometric capacity less every tank's displaced volume at the wall top (the engine's)", unit: "m3" },
      { sym: "V_\\mathrm{use}", means: "the useful capacity for the failure of tank k", unit: "m3" },
      { sym: "V_\\mathrm{free}", means: "the free volume of the bund below a level, the superscript (k) meaning tank k's own footprint left free", unit: "m3" },
      { sym: "k", means: "the tank that fails -- for a design check, the largest" },
      { sym: "D_k", means: "the diameter of the tank that fails", unit: "m" },
      { sym: "f", means: "the freeboard: the height under the wall top the design keeps empty", unit: "m" },
    ],
    derivation: [
      { step: "Tank k holds V_0 and fails; its inside and the bund come to one level h. The liquid is in two places: inside k's shell (its footprint times h, the shell standing or not) and outside every tank.",
        eq: String.raw`V_0 = \frac{\pi D_k^2}{4}\,h + \left(A - \sum_i \frac{\pi D_i^2}{4}\right)h` },
      { step: "The first term cancels tank k out of the sum: only the other tanks take room.",
        eq: String.raw`h = \frac{V_0}{A - \sum_{i \ne k} \frac{\pi D_i^2}{4}}` },
    ],
  },
  {
    n: 7,
    title: "Freeboard, rain and fire water",
    defines: [
      { id: "freeboard", name: "Freeboard",
        terms: ["freeboard"] },
    ],
    body: "A bund in the open collects rain, and rain does not leave by "
      + "itself: until it is pumped out or drained under control, it takes "
      + "capacity the spill will need.  Choupo's layout check counts a "
      + "declared rainfall as a depth over the catch area ("
      + ENGINE + ", function depthAllowance), and the chapter's arithmetic does the same.  "
      + "The depth is the case's: the worked example uses 50 mm as a round "
      + "author-set number, never as a design rainfall -- that comes from "
      + "the site's own records and the applicable guidance.  A freeboard "
      + "keeps the top of the wall empty, for the things a static volume "
      + "cannot see: the wave a sudden failure throws at the wall, foam, "
      + "wind.  And a bund round a burning tank receives the water used to "
      + "fight the fire and to cool its neighbours (HSG176 paragraph 156 "
      + "counts holding it among a bund's purposes): the chapter computes no "
      + "fire-water volume, because that depends on the fire-fighting the "
      + "site plans, which nothing here knows.",
    formula: String.raw`V_\mathrm{rain} = d\,A`,
    where: [
      { sym: "d", means: "the depth of rain the bund must be able to hold", unit: "m" },
    ],
  },
  {
    n: 8,
    title: "The 110 % / 25 % capacity rule",
    body: "A rule often met in teaching is to hold the larger of 110 % of the "
      + "largest tank and 25 % of all the tanks together.  Its origin, as far "
      + "as traced in the documents read for this chapter: HSE's guidance on "
      + "storing flammable liquids in tanks, HSG176 paragraph 157, gives it "
      + "as what is normally regarded as the minimum, with the space of the "
      + "other tanks taken into account -- and that guidance is not "
      + "compulsory unless it says so; and England's Control of Pollution "
      + "(Oil Storage) Regulations 2001, regulation 3(2)(a), make the same "
      + "two figures law for the oil stores they cover, which excludes, among "
      + "others, containers of 200 litres or less, containers in a building, "
      + "and premises that refine oil or distribute it onward (regulation 2). "
      + "Read as arithmetic, the 110 % is a margin over the largest tank, one "
      + "tank being expected to fail rather than all, and the 25 % governs "
      + "only when the total exceeds 4.4 times the largest -- many tanks of "
      + "similar size in one bund.  Neither document is a rule for every country, "
      + "every product or every permit, and this chapter treats the figures as "
      + "an example.  Choupo ships no rule at all: a layoutDict declares its "
      + "own terms, each a fraction of the largest or of the total, with its "
      + "source (" + ENGINE + ", function termVolume, " + ENGINE + ", function requiredVolume), and the largest term governs.",
    formula: String.raw`V_\mathrm{req} = \max\left(1.10\,V_\mathrm{max},\ 0.25\sum_i V_i\right) + V_\mathrm{rain}`,
    where: [
      { sym: "V_\\mathrm{req}", means: "the volume the rule requires the bund to hold", unit: "m3" },
      { sym: "V_\\mathrm{max}", means: "the volume of the largest tank in the bund", unit: "m3" },
      { sym: "V_i", means: "the volume of tank i (its capacity, or what it holds -- the case says which)", unit: "m3" },
    ],
  },
  {
    n: 9,
    title: "Level of a spill and overtopping",
    body: "A capacity is one number; a spill has a level, and the level is "
      + "what decides whether the wall holds.  The level of a volume in the bund is "
      + "the elevation at which the free volume equals it "
      + "(bund.ts, function levelOf, a bisection: the free volume only grows "
      + "with the level).  If the volume is more than the free volume at the "
      + "wall top, the level is the wall top and the rest has gone over it: "
      + "overtopping.  What overtops is no longer contained -- it is on the "
      + "road, in the drain, at the next tank -- and the balance of step 3 "
      + "keeps it, because it is still somewhere.",
    formula: String.raw`V_\mathrm{free}(e) = V_\mathrm{bund}\ \ (e \le h_\mathrm{w}), \qquad V_\mathrm{over} = V_\mathrm{bund} - V_\mathrm{free}\left(h_\mathrm{w}\right)\ \text{when positive}`,
    where: [
      { sym: "e", means: "the elevation of the pool above the sump", unit: "m" },
    ],
  },
  {
    n: 10,
    title: "Failure scenarios",
    body: "A -- a catastrophic rupture: the shell fails and its contents are "
      + "in the bund at once; the question is only whether they fit.  The "
      + "static balance cannot see the wave a sudden failure throws at the "
      + "wall, which can carry liquid over a wall the volume says is high "
      + "enough; that is one reason a freeboard exists.  B -- a progressive "
      + "leak: a hole at the base lets the liquid out at a flow, constant or "
      + "falling; the leak stops when an operator isolates it or when the "
      + "level inside has fallen to the level outside.  The leak's flow is "
      + "a declared input, not a model of the hole.  C -- rain "
      + "first: water already standing in the bund when the tank fails, so "
      + "a design adequate on a dry day may not be on a wet one.  D -- the "
      + "drain left open: the bund is still there and is no longer a barrier; "
      + "the spill leaves by the drain at the rate an opening passes under "
      + "the head of the pool, taken here as an orifice (bund.ts:445 "
      + "(drainFlow)).  HSG176 paragraph 166 says a drain left open destroys "
      + "the bund's integrity and asks for a valve kept closed, preferably "
      + "locked; England's oil regulation 3(2)(d) forbids, for the stores it "
      + "covers, any drainage opening through the base or walls at all -- "
      + "the rain is then pumped over the wall.",
    formula: String.raw`Q_\mathrm{d} = C_\mathrm{d}\,\frac{\pi d_\mathrm{o}^2}{4}\sqrt{2\,g\,e}`,
    where: [
      { sym: "Q_\\mathrm{d}", means: "the flow out of the open drain", unit: "m3/s" },
      { sym: "C_\\mathrm{d}", means: "the opening's discharge coefficient, an assumed value (0.61, a sharp-edged orifice's round number)" },
      { sym: "d_\\mathrm{o}", means: "the diameter of the drain's opening", unit: "m" },
      { sym: "g", means: "the acceleration of gravity", unit: "m/s2" },
    ],
  },
  {
    n: 11,
    title: "Wall height, floor area and wall load",
    body: "The same volume can be held by a low wall round a large floor or "
      + "a high wall round a small one, and the choice is not neutral "
      + "(HSG176 paragraph 162 calls it a compromise).  A low wall spreads the "
      + "spill thin over a large surface -- more evaporation, a larger pool "
      + "to burn -- but leaves the tanks ventilated, reachable for "
      + "fire-fighting and easy to walk out of.  A high wall keeps the pool "
      + "small but loads the wall more (the thrust of the liquid grows as "
      + "the square of its depth, the overturning moment as the cube; "
      + "bund.ts, function wallLoad), turns the bund into a pit that can hold "
      + "vapour heavier than air and is harder to escape from (HSG176 "
      + "paragraph 160 says a fixed means of escape may be necessary, and "
      + "warns that a 225 mm "
      + "brick or block wall over 600 mm high is likely to collapse under a "
      + "major spill), and keeps fire-fighters further away.  A badly "
      + "conceived bund raises some risks: tanks standing in the pool that "
      + "would burn beneath them; a common bund where one spill wets every "
      + "tank (HSG176 paragraph 159 prefers individual bunds, or "
      + "intermediate lower walls); an empty tank in a flooded bund lifted "
      + "by the water (paragraph 87 names flotation); a wall too close to a "
      + "tank (paragraph 161 recommends at least 1 m for tanks up to 100 m3 "
      + "and 2 m above), or a low wall far from a tall one, which a jet from "
      + "a hole high in the shell can clear; a drain "
      + "trusted to be closed.  The example below holds one volume "
      + "with four walls.",
    formula: String.raw`F = \frac{\rho\,g\,h_\mathrm{w}^2}{2}, \qquad M = \frac{\rho\,g\,h_\mathrm{w}^3}{6}`,
    where: [
      { sym: "F", means: "the thrust of the liquid on one metre of wall, the bund full", unit: "N/m" },
      { sym: "M", means: "its overturning moment about the wall's foot", unit: "N m/m" },
      { sym: "\\rho", means: "the density of the stored liquid", unit: "kg/m3" },
    ],
  },
  {
    n: 12,
    title: "Flammable liquids and the pool",
    body: "For a flammable liquid the bund does two things at once, and they "
      + "pull in opposite directions.  It stops the liquid spreading -- to "
      + "the drains, under other plant, to an ignition source.  And by "
      + "holding it, it makes a pool whose surface is the bund's free floor: "
      + "the area the liquid evaporates from (the flammable vapour), and the "
      + "area a pool fire would burn over.  Both grow with the surface, so a "
      + "low, wide bund makes a larger cloud and a larger fire than a high, "
      + "narrow one for the same spill, and a fire in a bund heats the tanks "
      + "standing in it.  This chapter states that qualitatively and computes "
      + "only the surface (bund.ts, function poolArea).  It is not a fire or "
      + "dispersion model, and not a certified risk analysis: the "
      + "evaporation rate, the size of the cloud and the radiation of the "
      + "fire are questions of their own.",
    leadsTo: {
      tool: "pool-fire",
      toolLabel: "Pool-fire radiation and the distance it sets",
      stepTitle: "Burning rate: the Burgess correlation and one measurement",
      body: "A pool burns at a rate per square metre of its surface, so the "
        + "pool the bund makes sets the fire.  The pool-fire chapter builds that "
        + "rate from the fuel up and carries it to a radiation distance.",
    },
  },
  {
    n: 13,
    title: "Local containment and remote impounding",
    body: "A bund holds the spill where it falls, round the tanks.  The other "
      + "answer is to lead it away: a kerbed, sloped catch area under the "
      + "vessels drains to an impounding basin at a distance, so the pool "
      + "(and any fire on it) forms clear of the vessels, and a deep pit "
      + "holds the volume over a small surface.  HSG176 paragraph 158 "
      + "accepts a smaller bund where the liquid is directed to a separate "
      + "basin.  It suits a liquefied gas stored under pressure, whose cold "
      + "pool must not lie under the vessels that feed it -- which is why "
      + "the ammonia witnesses in Choupo's tutorials use impounding areas, "
      + "and the green-ammonia case's refrigerated tanks a bund.  Choupo's "
      + "layout check sizes an impounding area by its pit "
      + "(src/postProcessing/layout/PlantLayout.cpp, the line b.grossVolume = b.pitLength * b.pitWidth * b.pitDepth) and announces a pit "
      + "inside its own catch area; the chapter's arithmetic sizes a bund and leaves the pit to the engine.",
  },
  {
    n: 14,
    title: "Construction, compatibility and inspection",
    body: "A bund is a structure that must stay liquid tight for decades and "
      + "be strong enough on the one day it is full.  It is usually "
      + "reinforced concrete, sometimes masonry for low walls, with the floor "
      + "and walls impervious to the liquid stored -- concrete or another "
      + "fire-resistant material (HSG176 paragraph 164; England's oil "
      + "regulation 3(2)(c) asks for impermeability to water and oil).  Its "
      + "weak points are its joints (between floor and wall, between pours, "
      + "at expansion joints, sealed with a jointing material) and its "
      + "penetrations: every pipe through a wall is a path out, so pipes go "
      + "over the wall where they can, and where one must pass through, the "
      + "junction is sealed (regulation 3(2)(e)) and its effect on the wall "
      + "assessed (HSG176 paragraph 163).  Why a bund fit for water or some "
      + "hydrocarbons may not be for an acid, a base or a solvent: concrete "
      + "is alkaline and is attacked by acids, a sealant or a lining resists "
      + "some chemicals and swells or dissolves in others, and a crack that "
      + "water seeps through slowly may pass a solvent quickly.  So the "
      + "lining and the joint sealant are chosen for the liquid in this "
      + "bund, from the manufacturer's data and the applicable guidance; "
      + "no compatibility table is given here, and no value is assumed for one.  And a "
      + "barrier nobody looks at is not a barrier: cracks, failed joints, "
      + "debris and standing water are found by regular inspection (HSG176 "
      + "paragraph 222), nothing combustible is kept in a bund (168), and "
      + "vehicles are kept away from its walls (169).",
    leadsTo: {
      tool: "materials",
      toolLabel: "Materials of construction",
      stepTitle: "Non-metallics, linings and refractories",
      body: "Linings and non-metallic materials, and why a material is chosen "
        + "for the chemical it meets, are the subject of the materials chapter.",
    },
  },
  {
    n: 15,
    title: "Three tanks in one bund",
    body: "Three tanks of 20, 15 and 10 m3 (diameters 2.6, 2.4 and 2.0 m) stand "
      + "in one bund, full, in one row.  The capacity rule requires the larger "
      + "of 110 % of the largest tank and a quarter of the total, 22 m3 "
      + "against 11.25 m3, or 100 % of the largest, 20 m3.  The wall height at "
      + "which Choupo's layout check, with every footprint deducted, is just "
      + "met follows from the floor area: the volume the rule requires is "
      + "independent of the area and the height, which fix only what the bund "
      + "can hold.  For any chosen length, width, wall height and freeboard "
      + "the example below gives the geometric, net and useful capacities, "
      + "ruptures the largest tank, and reports where the level stops and "
      + "how much margin remains, in cubic metres and in centimetres of wall.",
  },
  {
    n: 16,
    title: "The same bund after rain",
    body: "With 50 mm of rain standing in the bund (an author-set depth for "
      + "this example) before the largest tank fails, the rain has taken the "
      + "floor area times its depth.  A design adequate on a dry day may then "
      + "be short by the engine's reading, by the useful reading, or by both.  "
      + "Three changes restore it: a higher wall, a larger floor, or pumping "
      + "the rain out.  The last is an operator's act, and a design cannot "
      + "assume it has been done.",
  },
];

export const BUND_LIMITS: readonly LessonLimit[] = [
  { id: "static", title: "Static volume",
    body: "The arithmetic balances volumes.  The surge of a catastrophic failure, "
      + "which can carry liquid over a wall the volume says is high enough, "
      + "is not modelled; the freeboard stands for it, and no value is "
      + "suggested for it." },
  { id: "loss", title: "Losses from the pool",
    body: "Nothing leaves the pool except over the wall and through the "
      + "drain.  Evaporation, the foam a fire-fighting attack adds and the "
      + "fire-fighting water itself are not computed." },
  { id: "flows", title: "Leak flow and drain orifice",
    body: "Scenario B's flow is a declared input, not a model of a hole "
      + "under a falling head; scenario D's drain is a single opening with a "
      + "single discharge coefficient (0.61, an assumed value), not a "
      + "valve and its pipe." },
  { id: "geometry", title: "Bund geometry",
    body: "The bund is a rectangle; the tanks stand in one row along it, "
      + "evenly spaced, and the section is drawn through their centres.  The "
      + "floor falls in one direction to a sump at one end, whose own small "
      + "volume is not counted; a tank on the sloped floor is counted as if "
      + "level at its centre, which is exact once the liquid covers its "
      + "footprint." },
  { id: "engine", title: "Engine arithmetic and chapter arithmetic",
    body: "Choupo's layout check (BundArithmetic.H) computes the gross, "
      + "displaced and net volumes with a flat floor at grade, every enclosed "
      + "footprint deducted at the wall top, and the required volume as the "
      + "largest declared term plus the allowances -- the engine "
      + "reading is that, number for number.  The sloped floor, the "
      + "freeboard, the useful capacity, the level and the scenarios belong to "
      + "this chapter's arithmetic." },
  { id: "structure", title: "Wall structure",
    body: "The thrust and the moment of the liquid on a wall are printed; "
      + "the wall's design -- its reinforcement, its foundation, its joints, "
      + "its resistance to impact -- is not attempted." },
  { id: "flotation", title: "Flotation",
    body: "An empty tank in a flooded bund is lifted by the water it "
      + "displaces; whether its anchors hold is not checked." },
  { id: "compliance", title: "Compliance",
    body: "No law, code or permit is checked.  The rules in this chapter are "
      + "examples with their origin; the one that binds a real bund is its "
      + "own country's, product's and permit's." },
];

/** The questions at the foot of the page (DEV.md 4c C158): drafts for
 *  Vitor's review, each testing a step and naming it.  Like the steps, they
 *  quote nothing. */
export const BUND_QUIZ: readonly QuizQuestion[] = [
  {
    id: "layer", steps: [1, 2],
    q: "Where does a bund stand among the layers of protection?",
    options: [
      "Prevention: it stops the tank from failing",
      "Detection: it shows that a tank has leaked",
      "Secondary containment: it limits the spread of a spill that has "
        + "already happened",
      "A layer that lets the overfill protection and the level alarms be relaxed",
    ],
    correct: 2,
    feedback: "The tank and its pipes are the primary containment; the bund "
      + "holds what has already escaped (step 1).  It does not prevent the "
      + "initiating event — the tank has failed when the bund begins to "
      + "work — so it is never a reason to neglect the layers before it, and "
      + "the layers after it assume it holds (step 2).",
  },
  {
    id: "whose-footprint", steps: [6],
    q: "A tank in a bund fails.  Whose footprints reduce the room left for "
      + "its contents?",
    options: [
      "Every tank's, the failing one included",
      "Only the other tanks': the failing tank's own footprint is part of the pool",
      "None: the geometric capacity, floor area times wall height, is what counts",
    ],
    correct: 1,
    feedback: "Whether the shell is torn away or leaks until the levels meet, "
      + "the liquid inside the failing tank and outside it are one pool, so "
      + "its own footprint displaces nothing; only the other tanks take room "
      + "(step 6).  The engine's net volume deducts the failing tank too; on a "
      + "flat floor with no freeboard that puts it on the safe side by the "
      + "tank's footprint times the wall height, while a floor slope and a "
      + "freeboard can reverse the sign.  "
      + "Geometric, net and useful are three different numbers.",
  },
  {
    id: "rule-origin", steps: [8],
    q: "What is the rule of 110 % of the largest tank or 25 % of all the "
      + "tanks, whichever is larger?",
    options: [
      "A law that binds every bund in every country",
      "The rule Choupo's layout check applies to every case",
      "A teaching example, from UK guidance on flammable liquids and an "
        + "English regulation on oil stores, each with its own scope",
    ],
    correct: 2,
    feedback: "HSG176 gives the figures as what is normally regarded as the "
      + "minimum, and that guidance is not compulsory unless it says so; the "
      + "Oil Storage Regulations 2001 make them law only for the stores they "
      + "cover.  Choupo ships no rule: a layoutDict declares its own terms, "
      + "each with its source, and the largest governs (step 8).",
    origins: ["reference"],
  },
  {
    id: "rain", steps: [7, 16],
    q: "A bund holds the rupture of its largest tank on a dry day.  Is it "
      + "still adequate after rain has stood in it?",
    options: [
      "Not necessarily: the rain has taken the floor area times its depth",
      "Yes: the extra 10 % of the rule is there for the rain",
      "Yes: the spill floats on the water, so the rain does not count",
    ],
    correct: 0,
    feedback: "Rain does not leave a bund by itself, and until it is pumped "
      + "out it takes capacity the spill will need (step 7).  Whatever design "
      + "margin was used, standing rain occupies real containment volume and "
      + "so reduces the capacity available at the instant of a spill; "
      + "pumping it out is what an operator does and what a design must not "
      + "assume has been done (step 16).",
    origins: ["reference"],
  },
  {
    id: "open-drain", steps: [10],
    q: "The bund's drain valve has been left open when a tank fails.  What "
      + "is the bund then?",
    options: [
      "Still a barrier, because the wall holds the volume",
      "A problem only if the spill overtops the wall",
      "Still there, and no longer a barrier: the spill leaves through the drain",
    ],
    correct: 2,
    feedback: "Scenario D: the wall is intact and the liquid leaves anyway, "
      + "at the rate the opening passes under the head of the pool.  That is "
      + "why the guidance asks for a drain valve kept closed, preferably "
      + "locked, and England's oil regulation forbids such an opening for the "
      + "stores it covers (step 10).  A layer that exists on the drawing and "
      + "not in the plant protects nobody.",
  },
  {
    id: "low-or-high", steps: [11, 12],
    q: "For a flammable liquid, compare a low wide bund with a high narrow "
      + "one of the same volume.  Which statement is right?",
    options: [
      "They are equivalent, since they hold the same volume",
      "The low wide one makes a larger pool — more vapour, a larger fire — "
        + "but leaves the tanks ventilated and reachable",
      "The low wide one is safer in every respect, because its wall is lower",
      "The high narrow one is safer in every respect, because its pool is smaller",
    ],
    correct: 1,
    feedback: "The pool's surface is the bund's free floor, and both the "
      + "vapour and a pool fire grow with it (step 12).  A high wall keeps "
      + "the pool small but loads the wall more, can hold heavy vapour like "
      + "a pit, is harder to escape from and keeps fire-fighters further "
      + "away (step 11).  The choice is a compromise, not neutral.",
  },
];
