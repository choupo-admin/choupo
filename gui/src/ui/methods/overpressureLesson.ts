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
  Designing for overpressure, as LESSON TEXT (commission C61, 2026-10-11).
  Vitor: "E depois outro sobre design de sistemas para lidar com a sobre
  pressão".

  WHAT WAS READ AND WHAT WAS NOT, said once here and again on the page.
  The controlling texts -- API STD 520 Part I (10th ed., 2020), API STD 521
  (7th ed., 2020) and ASME BPVC Section VIII Div. 1 -- are copyrighted and
  were NOT read for this page.  Every number taken from them reached it
  through an open secondary source, named beside the number in
  OVERPRESSURE_SOURCES:

    * the gas and liquid sizing equations, their constants and the
      preliminary discharge coefficients: the open-source `fluids` library's
      implementation of API 520 Part I (C. Bell, MIT licence), whose tests
      reproduce the standard's own Examples 1, 2 and 5 -- and the page
      DERIVES the three constants from first principles as a second check;
    * the fire heat input: the DIERS Users Group project document on fire
      exposure of low-volatility liquids (Rev. 9, 2018), which quotes API 521
      6th ed. (2014) section 4.4.13.2.4.2 in US customary units;
    * the accumulation and set-pressure rules: a secondary summary of ASME
      VIII-1 UG-125 and UG-134 (Tata Consulting Engineers);
    * DIERS and Leung's omega method: named bibliographically.  Neither the
      DIERS Project Manual nor Leung's papers nor API 520's two-phase annex
      was read, so the omega method's EQUATIONS are not on this page; the
      page says so where it would have used them.

  NOTHING IS QUOTED.  No sentence of any source is reproduced in quotation
  marks, and the test refuses a quotation mark in the steps.  The equations
  are stated as facts with their citation, never transcribed as tables.

  ENGINE CLAIMS carry the file and line they were read at.

  REVISED 2026-10-20 on an external review (DEV.md 4c C112, points 1-4, 10,
  11): the governing scenario is the largest required AREA, each cause sized
  at its own relieving state (step 1); operating, design, MAWP and set are
  four quantities, the rule of thumb gives a preliminary design pressure and
  every MAWP here is an assumption (step 6); a liquid chokes when its vena
  contracta vaporises, coherent with the letdown page (step 10); an
  accumulated energy is not a released power, and W = Q_r/(x lambda) is an
  energy approximation, not DIERS sizing (steps 13-14); the disposal
  inequality is necessary, not sufficient (step 12); the blocked-outlet
  compressor's nominal flow is a declared hypothesis (step 2).

  REVISED AGAIN 2026-10-25 on a second external review (DEV.md 4c C150,
  R01-R05): the 150/50 bar comparison is the sizing arithmetic under one
  hypothesis, not two real relief systems (step 2); a rupture disc is a
  non-reclosing barrier, not immune to deposits, corrosion, cycling,
  temperature, back pressure or installation (step 7); Q_r/(x lambda) is a
  restricted estimate of latent-heat removal, its hypotheses listed beside
  it (fixed power, no gas made, the liquid carrying neither enthalpy nor
  reacting mass), no universal conclusion about the area, and no basis for
  calling a system vapour, gassy or hybrid (step 13).
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** Every source the page leans on, with what was taken from it and how it
 *  was reached.  Drawn at the foot of the page. */
export interface OverpressureSource { id: string; cite: string; used: string }

export const OVERPRESSURE_SOURCES: readonly OverpressureSource[] = [
  { id: "api520",
    cite: "API STD 520, Sizing, Selection, and Installation of Pressure-"
      + "relieving Devices, Part I -- Sizing and Selection, 10th ed. "
      + "(American Petroleum Institute, 2020)",
    used: "the gas (critical and subcritical) and liquid sizing equations "
      + "and the preliminary discharge coefficients.  NOT READ: reached "
      + "through the fluids implementation below." },
  { id: "fluids",
    cite: "C. Bell and contributors, fluids -- Fluid dynamics component of "
      + "the Chemical Engineering Design Library (ChEDL), module "
      + "fluids.safety_valve (MIT license)",
    used: "read in full: the API 520 equations as implemented, the "
      + "standard's Examples 1, 2 and 5 that the implementation reproduces "
      + "(3699 mm2, 4248 mm2, 3066 mm2), "
      + "and the API STD 526 orifice letters, of which this chapter names only "
      + "the largest." },
  { id: "api521",
    cite: "API STD 521, Pressure-relieving and Depressuring Systems, "
      + "6th ed. (2014), section 4.4.13.2.4.2; current edition 7th (2020)",
    used: "the fire heat input Q = C F A^0.82 with C = 21 000 or 34 500 "
      + "(Btu/h, ft2).  NOT READ: reached through the DIERS document below." },
  { id: "diers-fire",
    cite: "DIERS Users Group, Technology Project: Fire Exposure of Low "
      + "Volatility Liquids, Rev. 9 (16 October 2018)",
    used: "read in full: the API 521 fire equation and its constants as "
      + "quoted, and the relief load as absorbed heat over latent heat." },
  { id: "asme-viii",
    cite: "ASME Boiler and Pressure Vessel Code, Section VIII Division 1, "
      + "UG-125(c) and UG-134 (the numbering before the 2021 edition, which "
      + "moved these rules to UG-150 onward)",
    used: "the allowed accumulation (10 % or 3 psi, 16 % or 4 psi, 21 % for "
      + "fire) and the set-pressure limits.  NOT READ: reached through "
      + "Tata Consulting Engineers, Pressure Relief Valve -- ASME Section "
      + "VIII Unfired Pressure Vessel Code Requirements (web article)." },
  { id: "diers-manual",
    cite: "H. G. Fisher et al., Emergency Relief System Design Using DIERS "
      + "Technology: The Design Institute for Emergency Relief Systems "
      + "(DIERS) Project Manual (AIChE, 1992: the copyright year of the AIChE "
      + "print, which is the year this chapter uses; the Wiley/AIChE online "
      + "monograph is dated 1993 in Crossref)",
    used: "named as where two-phase venting of runaway reactions was "
      + "worked out.  NOT READ." },
  { id: "leung-1986",
    cite: "J. C. Leung, A generalized correlation for one-component "
      + "homogeneous equilibrium flashing choked flow, AIChE J. 32 (1986) "
      + "1743-1746, doi:10.1002/aic.690321019",
    used: "named as the origin of the omega method.  NOT READ: no open copy "
      + "was found, so its equations are not in this chapter." },
  { id: "design-guide",
    cite: "Choupo Design Guide, chapter Pressure relief, flare & safety "
      + "basics (docs/designGuide.tex)",
    used: "the rule of thumb for a preliminary design pressure, max(1.1 x "
      + "operating, operating + 1.7 bar), on which the loop's MAWP is then "
      + "assumed, never derived (the section on pressure levels)." },
];

/** The chapter's first paragraph: its summary. */
export const OVERPRESSURE_OPENING = "A relief device is sized for the credible cause of overpressure that needs the largest "
  + "discharge area at that cause's own relieving state, not for the cause with the largest mass flow.  "
  + "The relieving pressure \\(P_1\\) is the set pressure, taken at the maximum allowable working pressure "
  + "(MAWP), plus the accumulation the pressure-vessel code allows: 10 % or 3 psi for one device, 16 % or "
  + "4 psi for several, 21 % for fire.  The area follows from the critical or subcritical gas equation, the "
  + "liquid equation, or, for fire, from the heat input \\(\\dot Q = C F A_\\mathrm{wet}^{0.82}\\) divided by the "
  + "latent heat.  The fluid properties at the relieving state (compressibility factor, ratio of specific "
  + "heats, boiling temperature, latent heat) are the engine's; the sizing arithmetic is this chapter's, "
  + "held to the worked examples of API 520 through the open implementation that reproduces them.  "
  + "The standards themselves were not read.";

export const OVERPRESSURE_STEPS: readonly LessonStep[] = [
  // ---- Part 1: the cause decides the rate --------------------------------
  {
    n: 1,
    title: "Governing scenario",
    body: "A vessel that can be shut in and over-pressured needs a device "
      + "that opens on its own, with nobody acting and no instrument power: "
      + "a spring-loaded relief valve, a pilot-operated one, or a rupture "
      + "disc.  It is the last layer of the kind the process-safety chapter warns about -- a system that must work on the day everything else "
      + "has failed, and that can itself be blocked, corroded or set wrong.  "
      + "Sizing it asks two questions.  At what pressure does it open, and "
      + "how high may the pressure go while it passes its flow?  That is the subject of the section on pressure levels.  And how much must it pass?  That has no "
      + "single answer, because the flow depends on why the pressure is "
      + "rising.  The designer lists every credible cause and sizes each one "
      + "under its own relieving conditions -- its own relieving pressure "
      + "(the fire allowance of the section on pressure levels is not the blocked outlet's), its own "
      + "temperature, its own phase and its own flow regime (critical or "
      + "subcritical vapor, liquid) -- which gives each cause a flow W_s "
      + "and the area A_s that flow needs.  The device is sized for the "
      + "cause that needs the largest area, and that is not always the cause "
      + "with the largest flow: a kilogram of liquid passes a square "
      + "millimeter many times faster than a kilogram of vapor, so a "
      + "vapor load several times smaller than a liquid one can need the "
      + "larger valve.  API 520's own worked examples show the size of the "
      + "effect: the liquid of API 520's Example 5 is about fifteen times the mass "
      + "flow of the gas of API 520's Example 1, and needs the smaller area (two "
      + "different services, set side by side only for that).  In the acetone drum of Examples 3 and 4 a fire and a pump blocked into the drum are two causes, and Example 5 shows which one governs.  The engine's reliefValve sizer "
      + "takes the governing scenario the same way, by the largest area "
      + "(the test rs.A_mm2 > Agov in src/postProcessing/sizing/ReliefValveSize.cpp).  A cause whose "
      + "discharge is two-phase -- a runaway that froths, a liquid that "
      + "flashes in the valve (the section on the liquid valve and the section on two-phase venting) -- cannot be sized by the "
      + "single-phase equations of the sizing sections.  It is marked as needing a "
      + "two-phase method and is not compared until one has sized it, "
      + "because a device sized without it is not sized for it.  Where "
      + "several devices discharge into one header, the causes that can act "
      + "together -- a power or cooling-water failure that opens many valves "
      + "at once -- are a further question, taken up for the disposal system in the section on disposal.  The causes below are the ones every list "
      + "starts with.",
    formula: String.raw`A_\mathrm{relief} = \max_s A_s\left(W_s;\ P_{1,s},\ T_{1,s},\ \text{phase and regime of } s\right)`,
    where: [
      { sym: "A_\\mathrm{relief}", means: "the required discharge area the "
        + "device is sized for: that of the governing scenario", unit: "mm2" },
      { sym: "A_s", means: "the area cause s needs to pass its own flow at "
        + "its own relieving state", unit: "mm2" },
      { sym: "s", means: "one credible cause (a scenario)", unit: "-" },
      { sym: "W_s", means: "the rate that one credible cause s would push "
        + "through the device", unit: "kg/h" },
      { sym: "P_{1,s}", means: "the relieving pressure of cause s, absolute "
        + "(the section on pressure levels)", unit: "Pa" },
      { sym: "T_{1,s}", means: "the relieving temperature of cause s",
        unit: "K" },
    ],
  },
  {
    n: 2,
    title: "Blocked outlet: the source keeps delivering",
    body: "A valve downstream is shut, a line plugs, a control valve fails "
      + "closed -- and whatever feeds the vessel keeps feeding it.  A pump "
      + "delivers until its curve meets the rising pressure; a compressor "
      + "delivers until it surges or trips; a higher-pressure source "
      + "delivers through whatever lets it in.  The relieving rate is that "
      + "inflow at relieving conditions.  Example 2 takes the simplest version on the green-ammonia synthesis loop: the "
      + "converter's outlet is blocked while the recycle compressor goes on "
      + "delivering the whole converter feed, so the device on the feed side "
      + "must pass that feed.  That is a declared hypothesis, stated beside the number in Example 2: it takes the compressor's nominal flow, "
      + "the plant's converged feed, whatever the pressure it pushes "
      + "against.  What a real compressor delivers into a closed outlet is "
      + "set by its own curve (a centrifugal machine delivers less as its "
      + "discharge pressure rises, until it surges), by the antisurge "
      + "recycle that opens to protect it, by the trips that stop it, and "
      + "by the topology of the loop -- what else feeds the blocked section, "
      + "and what the blocked section can still send elsewhere.  None of "
      + "those is modeled here, so the rate of Example 2 is that one hypothesis evaluated, not the loop's relief load; a real one is worked at the "
      + "relieving pressure from the machine's curve, the feed paths, the "
      + "recycle configuration and the boundary the device protects.  For "
      + "the same reason, the comparison Example 2 draws between the 150 bar "
      + "and the 50 bar loop is a comparison of the sizing arithmetic under "
      + "one hypothesis, not of the two loops' real relief systems.",
    formula: String.raw`W = W_\mathrm{in,max}`,
    where: [
      { sym: "W", means: "the relieving rate of this cause", unit: "kg/h" },
      { sym: "W_\\mathrm{in,max}", means: "the largest flow the source can "
        + "deliver against the relieving pressure", unit: "kg/h" },
    ],
  },
  {
    n: 3,
    title: "External fire",
    body: "A pool of burning liquid under a vessel heats the wall wherever "
      + "liquid wets it from inside, and the liquid boils.  Once the device "
      + "is open the pressure holds near the relieving pressure, so the "
      + "liquid boils at its boiling temperature there, and every joule the "
      + "fire puts in leaves as vapor.  API STD 521 gives the heat absorbed "
      + "as an empirical function of the wetted area: with prompt "
      + "fire-fighting and drainage that carries burning liquid away from "
      + "the vessel the coefficient is 21 000, without them 34 500, both in "
      + "Btu/h with the area in ft2 (API 521 6th ed., section 4.4.13.2.4.2, as "
      + "the DIERS fire-exposure project document quotes it; the standard "
      + "itself was not read).  They are converted to SI exactly: "
      + "43.19 kW and 70.96 kW for A in m2 -- the first is the 43.2 the "
      + "Design Guide uses.  F is an environment factor, 1 for a bare "
      + "vessel and lower when insulation that survives a fire protects "
      + "it; its values are in the standard and are not reproduced here.  "
      + "The standard counts only wetted surface within the height a pool fire reaches above "
      + "grade and says how high that is; the engine fire case of Example 3 takes the whole "
      + "wetted area of the vessel, which is the larger and so the conservative figure.  The "
      + "exponent below 1 is the empirical admission that a big vessel is "
      + "not engulfed as evenly as a small one.",
    formula: String.raw`\dot Q = C\, F\, A_\mathrm{wet}^{0.82}, \qquad W = \frac{\dot Q}{\lambda}`,
    where: [
      { sym: "\\dot Q", means: "the heat the fire puts into the liquid, positive into the liquid", unit: "W" },
      { sym: "C", means: "the API 521 coefficient: 21 000 or 34 500 in "
        + "Btu/h with A in ft2 (43 190 or 70 960 in W with A in m2)",
        unit: "W/m to the power 1.64" },
      { sym: "F", means: "the environment factor: 1 for a bare vessel",
        unit: "-" },
      { sym: "A_\\mathrm{wet}", means: "the wetted surface the fire can "
        + "reach", unit: "m2" },
      { sym: "\\lambda", means: "the {@latent-heat|latent heat} of the liquid at the "
        + "relieving temperature", unit: "J/kg" },
    ],
    note: "The latent heat of Example 3 is the engine's: the acetone "
      + "case's propertyPoint asks for Hvap_acetone at the boiling "
      + "temperature it finds at the relieving pressure.  That key is "
      + "Component::Hvap_latent (src/thermo/Component.cpp), the "
      + "record's HvapTb carried to T by the Watson correlation, to the real "
      + "{@saturation|saturated} vapor -- exposed to choupoProps as the Hvap key (src/propertyOps/PropertyEvaluator.cpp).  "
      + "The engine's reliefValve sizer reads the same correlation where the package's vapor is an ideal gas, and "
      + "says so; where the vapor carries a departure (an {@equation-of-state|equation of state}, an association, a declared pure-fluid "
      + "method) it takes ThermoPackage::latentHeat (src/thermo/ThermoPackage.H), the vapor's {@partial-molar-property|partial molar enthalpy} "
      + "less the pure liquid's, the difference the streams themselves carry.",
  },
  {
    n: 4,
    title: "Cooling or reflux failure",
    body: "A distillation column, or a reactor refluxed through a condenser, "
      + "makes vapor all the time; the condenser turns it back into liquid. "
      + "Lose the cooling water, the fan, or the reflux pump and the vapor "
      + "keeps coming with nowhere to go but the relief device.  The "
      + "relieving rate is the vapor the lost duty would have condensed, "
      + "which is why the condenser duty every Choupo column case publishes "
      + "is a relief number as well as a utility number.  The vapor relieved is the "
      + "column's overhead: it has the composition of the distillate and is at its "
      + "{@dew-point|dew point} at the relieving pressure.  Its latent heat is smaller there than at "
      + "the operating pressure, so the same heat makes more vapor than the "
      + "condenser receives in normal operation.",
    formula: String.raw`W = \frac{\dot Q_\mathrm{c}}{\lambda(p_1)}`,
    where: [
      { sym: "\\dot Q_\\mathrm{c}", means: "the condenser duty that is lost",
        unit: "W" },
      { sym: "\\lambda(p_1)", means: "the latent heat of the overhead vapor at its dew point at the relieving "
        + "pressure", unit: "J/kg" },
    ],
    note: "This flow is an upper bound.  As the pressure rises the bottoms boil hotter, so the reboiler "
      + "sends in less heat and may stop boiling altogether; and a feed that arrived partly as vapor may arrive as liquid.  "
      + "The engine's reliefValve sizer computes the cause (scenario coolingFailure) and prints those facts "
      + "beside the load without taking credit for them.  On a benzene and toluene column designed for 2 bar "
      + "gauge (the case column17b_relief_scenarios) it relieves 13 198 kg/h where the overhead in normal operation is "
      + "11 820 kg/h, and needs 3840 mm2, against 105 mm2 for the larger of the two blocked liquid "
      + "outlets.  Its steam arrives at 400.3 K and the bottoms would boil at 427.8 K, so the real load is smaller.",
  },
  {
    n: 5,
    title: "Runaway reaction, tube rupture and thermal expansion",
    body: "Three more causes, each a different kind of rate.  A runaway "
      + "reaction is the cooling-failure scenario of the process-safety chapter "
      + "carried past the point where the methodology stops: the mass "
      + "reaches its boiling point at the relieving pressure, and the vent "
      + "must remove the reaction's heat -- often as a two-phase mixture, "
      + "which the section on two-phase venting treats, and for a gassy or hybrid system also as "
      + "the {@non-condensable-gas|non-condensable gas} the reaction makes.  An exchanger tube "
      + "rupture lets the high-pressure side flow into the low-pressure "
      + "side through the two open ends of one broken tube; the rate is two "
      + "orifice flows, and the standard gives a criterion for when the "
      + "low-pressure side need not be protected against it (not reproduced "
      + "here).  Thermal expansion is the smallest "
      + "and the easiest to forget: liquid trapped between two closed "
      + "valves and warmed by the sun or by a tracing line expands, and a "
      + "liquid is nearly incompressible, so the pressure rises very fast "
      + "for very little heat.  The device only has to let out the volume "
      + "the liquid gains, and that rate follows from two definitions.",
    formula: String.raw`\frac{\mathrm{d}V}{\mathrm{d}t} = \frac{\beta\, \Phi}{\rho\, c_p}`,
    derivation: [
      { step: "The volumetric expansion coefficient says how fast the "
        + "volume of a fixed mass grows with temperature.",
        eq: String.raw`\mathrm{d}V = \beta\, V\, \mathrm{d}T` },
      { step: "The heat entering the trapped mass warms it.",
        eq: String.raw`\Phi = \rho\, V\, c_p \frac{\mathrm{d}T}{\mathrm{d}t}` },
      { step: "Eliminate the temperature: the trapped volume V cancels, so "
        + "the size of the trapped section does not set the rate -- the "
        + "heat input does." },
    ],
    where: [
      { sym: "V", means: "the volume of the trapped liquid", unit: "m3" },
      { sym: "t", means: "time", unit: "s" },
      { sym: "\\beta", means: "the liquid's volumetric expansion coefficient",
        unit: "1/K" },
      { sym: "\\Phi", means: "the heat entering the trapped liquid",
        unit: "W" },
      { sym: "\\rho", means: "the liquid density", unit: "kg/m3" },
      { sym: "c_p", means: "the liquid's specific heat capacity",
        unit: "J/(kg K)" },
      { sym: "T", means: "the liquid temperature", unit: "K" },
    ],
  },
  // ---- Part 2: devices and the pressure ladder ---------------------------
  {
    n: 6,
    title: "Operating, design, set and relieving pressure",
    defines: [
      { id: "set-pressure", name: "Set pressure",
        terms: ["set pressure"] },
    ],
    body: "Four pressures, and they are four different quantities.  The "
      + "operating pressure is where the process runs.  The design pressure "
      + "is what the designer chooses to design the vessel for, above the "
      + "operating pressure with a margin so that normal swings do not lift "
      + "the device; the Design Guide's {@design-heuristic|rule of thumb}, the larger of 10 % "
      + "and 1.7 bar above the operating pressure, gives a preliminary "
      + "design pressure and nothing more.  The maximum allowable working "
      + "pressure (MAWP) is a property of the built vessel: what its actual "
      + "wall, in its actual material, carries under the pressure code it "
      + "is built and stamped to.  It is at least the design pressure, "
      + "because the wall was chosen to carry that, and a thicker plate "
      + "than the calculation needs raises it.  No rule of thumb gives a "
      + "MAWP, and nothing in this chapter certifies one: the engine's "
      + "vessel sizer goes the other way, from a design pressure to a wall "
      + "thickness (src/postProcessing/sizing/VesselMechanics.H), and stamps "
      + "nothing.  The examples therefore assume a MAWP and say so: equal to "
      + "the preliminary design pressure, the lowest it can be, which is "
      + "the conservative choice for a gas valve (a lower relieving "
      + "pressure needs a larger area), or a declared round number for the "
      + "acetone drum.  The set pressure is where the device starts to "
      + "open; with one device it may not exceed the MAWP, and here it is "
      + "taken at the MAWP.  Above the set pressure the device "
      + "needs some overpressure to open fully and pass its rated flow, so "
      + "the vessel is allowed a short accumulation above its MAWP while it "
      + "relieves: 10 % (or 3 psi, whichever is larger) with one device; "
      + "16 % (or 4 psi) with several, because their set pressures are "
      + "staggered -- the first at the MAWP, the others up to 105 % of it; "
      + "and 21 % for the fire case, where a device added for fire alone "
      + "may be set up to 110 %.  These are the rules of ASME VIII-1 "
      + "UG-125(c) and UG-134 as a secondary source quotes them; the Code "
      + "was not read.  With the device set at the MAWP, the overpressure "
      + "and the accumulation are the same number, and the relieving "
      + "pressure P1 every sizing equation takes is the top of the ladder, "
      + "in absolute terms.",
    formula: String.raw`P_1 = \max\left[(1 + a)\,\mathrm{MAWP},\ \mathrm{MAWP} + \Delta p_\mathrm{min}\right] + P_\mathrm{atm}`,
    where: [
      { sym: "P_1", means: "the relieving pressure, absolute", unit: "Pa" },
      { sym: "a", means: "the allowed accumulation: 0.10 one device, 0.16 "
        + "several, 0.21 fire", unit: "-" },
      { sym: "\\mathrm{MAWP}", means: "the maximum allowable working "
        + "pressure of the built vessel, gauge -- assumed in this chapter, "
        + "never derived from the rule of thumb", unit: "Pa g" },
      { sym: "\\Delta p_\\mathrm{min}", means: "the floor on the "
        + "accumulation: 3 psi one device, 4 psi several, none quoted for "
        + "fire", unit: "Pa" },
      { sym: "P_\\mathrm{atm}", means: "the atmosphere, 101 325 Pa",
        unit: "Pa" },
    ],
  },
  {
    n: 7,
    title: "Relief devices and back pressure",
    defines: [
      { id: "back-pressure", name: "Back pressure",
        terms: ["back pressure"] },
    ],
    body: "A conventional spring-loaded valve holds its disc shut with a "
      + "spring; whatever pressure sits on the outlet side pushes on the "
      + "disc too, so back pressure changes when it opens and how far it "
      + "lifts.  Back pressure comes in two kinds: superimposed, already in "
      + "the discharge header before the valve opens (other valves "
      + "relieving into the same flare header), and built-up, made by this "
      + "valve's own flow through its outlet piping.  Secondary summaries of "
      + "API 520 put the built-up back pressure a conventional valve "
      + "tolerates at 10 % of its set pressure.  A balanced-bellows valve "
      + "shields the disc from the outlet with a bellows and so tolerates "
      + "more, at a capacity reduced by a back-pressure factor read from the "
      + "manufacturer or the standard's figure (not reproduced here; the examples take it as 1 and carry it as an input).  A "
      + "pilot-operated valve uses the process pressure itself to hold the "
      + "main valve shut, through a small pilot, and opens fully at the set "
      + "pressure.  A rupture disc is a membrane that bursts: it provides a "
      + "non-reclosing barrier, so once it has burst the whole inventory can "
      + "leave, and it can protect a relief valve from the process fluid.  "
      + "It is not immune to the process: deposits, corrosion, pressure "
      + "cycling, temperature, back pressure and the way it is installed "
      + "all change when it bursts or whether it opens fully, and its "
      + "suitability depends on them.  A disc upstream of a valve shields "
      + "the valve from a corrosive or fouling fluid and keeps the "
      + "reclosing; the pair "
      + "passes less than the valve alone, which a combination factor "
      + "carries -- 0.9 when the combination has not been certified "
      + "together.",
    formula: String.raw`K_\mathrm{c} = 0.9 \;\; \text{(disc + valve, not certified together)}`,
    where: [
      { sym: "K_\\mathrm{c}", means: "the combination factor: 1 for a valve "
        + "alone", unit: "-" },
    ],
  },
  // ---- Part 3: sizing ----------------------------------------------------
  {
    n: 8,
    title: "Gas or vapor valve: critical flow",
    body: "A gas leaving a vessel through a nozzle speeds up as its pressure "
      + "falls, until at the narrowest section it reaches the speed of "
      + "sound.  From then on, lowering the downstream pressure further "
      + "does not increase the flow: it is choked, and the flow depends "
      + "only on the upstream state.  For a relief valve discharging to "
      + "atmosphere or a flare this is almost always the case.  The "
      + "equation is the isentropic ideal-gas nozzle, with Z carried as a "
      + "correction and a discharge coefficient for the real valve.  The "
      + "constant 0.03948 is not data: it is the unit bookkeeping of kg/h, "
      + "kPa, mm2 and kg/kmol, as the last derivation step "
      + "shows.  The fluid properties come from the engine: "
      + "Z from the SRK vapor root and k as Cp_ig/(Cp_ig - R), the "
      + "ideal-gas ratio the equation is derived with "
      + "(the ratio of specific heats in src/propertyOps/PropertyPoint.cpp).",
    formula: String.raw`A = \frac{W}{C\, K_\mathrm{d}\, P_1\, K_\mathrm{b}\, K_\mathrm{c}} \sqrt{\frac{T\, Z}{M}}, \qquad C = 0.03948 \sqrt{k \left(\frac{2}{k+1}\right)^{\frac{k+1}{k-1}}}`,
    derivation: [
      { step: "An ideal gas expanding isentropically from rest at P1 and T1 "
        + "chokes when the throat pressure falls to the critical ratio.",
        eq: String.raw`\frac{P_\mathrm{cf}}{P_1} = \left(\frac{2}{k+1}\right)^{\frac{k}{k-1}}` },
      { step: "The mass {@flux|flux} at the throat then depends only on the "
        + "upstream state.",
        eq: String.raw`\dot{m}_\mathrm{t} = P_1 \sqrt{\frac{k\, M}{Z\, R\, T} \left(\frac{2}{k+1}\right)^{\frac{k+1}{k-1}}}` },
      { step: "The valve passes a fraction of the ideal nozzle's flow.",
        eq: String.raw`W = K_\mathrm{d}\, K_\mathrm{b}\, K_\mathrm{c}\, A\, \dot{m}_\mathrm{t}` },
      { step: "In the units the standard uses (W in kg/h, P1 in kPa, A in "
        + "mm2, M in kg/kmol, R in J/(mol K)), the conversion collects into "
        + "one number, 3.6 over the square root of 1000 R, which is "
        + "0.039481 -- the 0.03948 of the equation.",
        eq: String.raw`C = \frac{3.6}{\sqrt{1000\, R}} \sqrt{k \left(\frac{2}{k+1}\right)^{\frac{k+1}{k-1}}}` },
    ],
    where: [
      { sym: "A", means: "the effective discharge area the valve needs",
        unit: "mm2" },
      { sym: "C", means: "the critical-flow coefficient, a function of k",
        unit: "-" },
      { sym: "K_\\mathrm{d}", means: "the effective discharge coefficient: "
        + "0.975 for preliminary sizing of a gas valve, 0.62 for a rupture "
        + "disc alone", unit: "-" },
      { sym: "K_\\mathrm{b}", means: "the back-pressure correction "
        + "(1 for a conventional valve within its limit)", unit: "-" },
      { sym: "T", means: "the relieving temperature", unit: "K" },
      { sym: "Z", means: "the {@compressibility-factor|compressibility factor} at relieving "
        + "conditions", unit: "-" },
      { sym: "M", means: "the molar mass of the gas", unit: "kg/kmol" },
      { sym: "k", means: "the ratio of specific heats Cp/Cv (ideal gas)",
        unit: "-" },
      { sym: "P_\\mathrm{cf}", means: "the critical flow pressure at the "
        + "throat", unit: "kPa" },
      { sym: "\\dot{m}_\\mathrm{t}", means: "the choked mass flux at the throat of the ideal nozzle",
        unit: "kg/(s m2)" },
      { sym: "R", means: "the molar gas constant, 8.314 J/(mol K)",
        unit: "J/(mol K)" },
    ],
    //  C64, 2026-10-11: the same choke, met from the other side -- a valve
    //  meant to TAKE a large pressure drop, not to relieve one.
    leadsTo: {
      tool: "letdown",
      toolLabel: "Large pressure letdown",
      stepTitle: "Choked flow of a gas in a nozzle",
      body: "The same choked flow is what a letdown valve meets when it "
        + "takes a large pressure drop: the letdown chapter draws the flow flattening against the pressure-drop ratio, then follows a "
        + "liquid into cavitation and flashing, and the staged trims, "
        + "installation and power-recovery turbines industry uses instead.",
    },
  },
  {
    n: 9,
    title: "Gas or vapor valve: subcritical flow",
    body: "If the pressure downstream is above the critical flow pressure "
      + "the flow does not choke, and it then depends on the pressure "
      + "difference as well.  A valve discharging into a header that is "
      + "itself at a few bar -- a closed system, a long flare line at full "
      + "load -- can end here; the ratio P2/P1 decides which of the two equations applies.  The constant 17.9 is again bookkeeping (it is 1e6/3600 "
      + "times the square root of R/2000, which is 17.910).  This form "
      + "carries no back-pressure factor: the back pressure enters through "
      + "P2 itself.",
    formula: String.raw`A = \frac{17.9\, W}{F_2\, K_\mathrm{d}\, K_\mathrm{c}} \sqrt{\frac{T\, Z}{M\, P_1 (P_1 - P_2)}}, \qquad F_2 = \sqrt{\frac{k}{k-1}\, r^{2/k} \frac{1 - r^{(k-1)/k}}{1 - r}}`,
    where: [
      { sym: "P_2", means: "the back pressure, absolute", unit: "kPa" },
      { sym: "F_2", means: "the subcritical flow coefficient", unit: "-" },
      { sym: "r", means: "the ratio P2/P1", unit: "-" },
    ],
  },
  {
    n: 10,
    title: "Liquid valve",
    body: "A liquid that stays liquid all the way through the valve is an "
      + "orifice: the flow goes as the square root of the pressure "
      + "difference over the density.  The standard writes it with a "
      + "volumetric flow in L/min, pressures in kPa gauge and the specific "
      + "gravity, and its constant 11.78 is, once more, the units: "
      + "1e6/60 000 times the square root of the water density over 2000.  "
      + "The preliminary discharge coefficient for a liquid valve is 0.65, "
      + "much lower than a gas valve's, and there are two more corrections: "
      + "Kw for back pressure on a balanced valve and Kv for a viscous "
      + "liquid (both 1 here, and named rather than computed).  The "
      + "equation is not universal.  It carries a hypothesis none of its "
      + "symbols shows: the liquid does not vaporize anywhere in the valve.  "
      + "The lowest pressure in a liquid valve is not at its outlet but at "
      + "the vena contracta, the narrowest section of the jet, below the "
      + "outlet pressure (the letdown chapter, Pressure recovery and the vena contracta), so a liquid can reach "
      + "its {@vapour-pressure|vapor pressure} there while the outlet is above it.  Four "
      + "cases follow, the same four the letdown chapter draws for a control valve.  Single-phase liquid: the vena contracta stays above the "
      + "vapor pressure, and the equation applies.  Cavitation with "
      + "recovery: the vena contracta falls below the vapor pressure and "
      + "the outlet stays above it; vapor forms in the jet and collapses as "
      + "the pressure recovers.  It has stages: at its incipient onset the "
      + "first bubbles form and the flow still follows the equation; as it "
      + "develops the flow rises less than the equation says (the values of "
      + "the cavitation index at which a given valve begins to cavitate and "
      + "to choke are the maker's, as the letdown chapter's section Cavitation says).  "
      + "Flashing: the outlet is at or below the vapor "
      + "pressure; the vapor stays, and the valve passes a two-phase "
      + "mixture.  Choked liquid flow, which either of the last two can "
      + "reach and which is not the same thing as either: once the "
      + "vaporizing vena contracta limits the flow, a lower outlet pressure "
      + "no longer raises it, even with the outlet still above the vapor "
      + "pressure (the letdown chapter's ammonia throttle chokes at an outlet "
      + "pressure well above the vapor pressure of its liquid).  An area "
      + "sized on the whole difference p1 - p2 is then too small, because "
      + "the flow it was sized for never arrives.  A liquid drawn from a "
      + "drum is saturated at the drum's pressure, so relieved to a lower "
      + "one it flashes: that is a two-phase discharge (the section on two-phase venting), and this "
      + "equation is then the wrong equation, not a rough one.",
    formula: String.raw`A = \frac{11.78\, Q_\mathrm{L}}{K_\mathrm{d}\, K_\mathrm{w}\, K_\mathrm{c}\, K_\mathrm{v}} \sqrt{\frac{G}{p_1 - p_2}} \qquad \text{only while } P_\mathrm{vc} > P_v`,
    where: [
      { sym: "P_\\mathrm{vc}", means: "the pressure at the vena contracta, "
        + "the narrowest section of the jet, below the outlet pressure",
        unit: "Pa" },
      { sym: "P_v", means: "the vapor pressure of the liquid at its "
        + "relieving temperature (its bubble pressure, for a mixture)",
        unit: "Pa" },
      { sym: "Q_\\mathrm{L}", means: "the liquid flow to relieve",
        unit: "L/min" },
      { sym: "K_\\mathrm{w}", means: "the back-pressure correction of a "
        + "balanced valve in liquid service", unit: "-" },
      { sym: "K_\\mathrm{v}", means: "the viscosity correction", unit: "-" },
      { sym: "G", means: "the specific gravity: liquid density over that of "
        + "water", unit: "-" },
      { sym: "p_1", means: "the relieving pressure, gauge", unit: "kPa g" },
      { sym: "p_2", means: "the back pressure, gauge", unit: "kPa g" },
    ],
    note: "Where the vena contracta sits needs the valve's own pressure "
      + "recovery, a maker's number, and this chapter states none for a relief valve; Example 4 therefore declares its hypothesis (a pump "
      + "delivering cold acetone, far below its boiling point) instead of "
      + "checking it.  The engine's reliefValve sizer applies the same "
      + "equation to a blocked liquid outlet "
      + "(reliefMath::liquidArea in src/postProcessing/sizing/ReliefScenarios.cpp).  It compares the liquid's "
      + "{@bubble-point|bubble pressure} with the back pressure, not with the vena contracta: where it is above, the liquid flashes, "
      + "and the row says that its area is a lower bound (flashingOf in the same file).  A stream that is already "
      + "two-phase in the vessel is refused.  In the green-ammonia basic design the "
      + "three liquid scenarios are drum liquids, saturated at their drums' "
      + "pressures, and the sizer relieves them to its default atmospheric "
      + "back pressure: the Separator's (140 bar) and LetdownHP's liquids "
      + "flash, and are marked; StorageFlash's, saturated at 1 atm itself, leaves at its "
      + "own vapor pressure with the vena contracta below it, which the comparison does not see.  The "
      + "governing area of the LetdownHP valve is therefore a lower bound, and that of the StorageFlash valve "
      + "rests on the hypothesis this section names.",
  },
  {
    n: 11,
    title: "From required area to a standard orifice",
    body: "The equations give the smallest effective area that passes the "
      + "flow.  A real valve is bought in standard orifice sizes, lettered "
      + "D to T in API STD 526 (its table is not reproduced here), and the designer takes the next size up.  Where the largest "
      + "is not enough, several valves share the load -- which is exactly "
      + "the multiple-device case of the section on pressure levels, with its larger accumulation "
      + "and its staggered set pressures.  And the area is only the start: "
      + "the inlet line must not starve the valve (a valve whose inlet loss "
      + "is too large opens and closes violently, which destroys it), the "
      + "outlet line sets the built-up back pressure of the section on devices and back pressure, and the "
      + "discharge pushes back on the piping with a reaction force someone "
      + "must support.  None of that is treated in this chapter.",
    formula: String.raw`A_\mathrm{valve} \ge A`,
    where: [
      { sym: "A_\\mathrm{valve}", means: "the effective area of the "
        + "standard orifice chosen", unit: "mm2" },
    ],
  },
  // ---- Part 4: disposal --------------------------------------------------
  {
    n: 12,
    title: "Disposal",
    body: "A valve that opens has moved the hazard, not removed it.  A "
      + "steam or air relief may go to atmosphere; a flammable or toxic "
      + "one goes into a closed header and then through equipment that "
      + "makes it harmless.  A knock-out drum first: a relief stream "
      + "carries liquid (entrained, condensed, or two-phase from the start) "
      + "and a flare cannot burn liquid -- it rains burning droplets -- so "
      + "the drum separates it.  Then a flare, which burns what is "
      + "flammable, sized so that its flame is stable and the heat it "
      + "radiates at grade is tolerable for people (API STD 521 and 537 "
      + "carry the rules); or a scrubber, which absorbs what is toxic into a "
      + "liquid that neutralizes it; or a quench or catch tank that receives "
      + "a two-phase runaway vent whole.  Each of these is a system with a "
      + "capacity, and each must be in service on the day.  The Bhopal account in the process-safety chapter is this paragraph's whole "
      + "argument: the relief valve on the methyl isocyanate tank opened, "
      + "and the scrubber and the flare behind it were not in service, so "
      + "the relief went into the city.  The inequality below is an "
      + "illustrative capacity condition: necessary, and nowhere near "
      + "sufficient.  The rate it compares is the sum over every device one "
      + "cause opens at once -- a power failure or a cooling-water failure "
      + "lifts many valves into one header together -- which is why a "
      + "disposal system is sized on its own worst cause, not on one valve's "
      + "governing scenario.  And meeting the mass rate designs none of the "
      + "equipment.  A knock-out drum is sized on the droplets it must "
      + "settle and the liquid it must hold; a flare on the stability of "
      + "its flame, the heat it radiates at grade, and the back pressure "
      + "its header puts on every valve discharging into it (the sections on devices and back pressure and on subcritical flow); a scrubber on how much of the toxic component its liquid "
      + "absorbs, how much liquid it holds and circulates, and what happens "
      + "when that liquid is spent.  None of that is treated in this chapter, and the standards that carry it were not read.",
    formula: String.raw`W_\mathrm{disposal} \ge \sum_{v} W_v \quad \text{(necessary, not sufficient)}`,
    where: [
      { sym: "W_\\mathrm{disposal}", means: "the rate the knock-out drum, "
        + "flare or scrubber can take", unit: "kg/h" },
      { sym: "v", means: "each relief device that one cause opens at the "
        + "same time into the same disposal system", unit: "-" },
      { sym: "W_v", means: "the rate device v passes in that cause", unit: "kg/h" },
    ],
  },
  // ---- Part 5: two-phase venting -----------------------------------------
  {
    n: 13,
    title: "Two-phase venting of a runaway",
    body: "When a reactor full of boiling liquid is vented, the vapor "
      + "forms throughout the liquid, not only at its surface.  The bubbles "
      + "take up room, the level swells, and if it reaches the vent the "
      + "device passes a frothy mixture of liquid and vapor.  For a "
      + "runaway that is a common case, and it is what the Design "
      + "Institute for Emergency Relief Systems (DIERS, an AIChE "
      + "consortium) set out to quantify; its project manual (Fisher et "
      + "al., 1992) is the reference, and it was not read for this chapter.  A "
      + "restricted estimate of the latent heat the vent must remove follows "
      + "from an energy balance, under hypotheses that are restrictive and "
      + "are stated: the vent holds the "
      + "pressure, so the mass sits at its boiling temperature and stores "
      + "no more sensible heat; all the power the reaction releases at that "
      + "instant leaves through the vent; that power stays the same while "
      + "the vent runs; the reaction makes no non-condensable gas; the "
      + "liquid leaving carries no latent heat; and the latent heat and the "
      + "vapor fraction are constants.  The vent then removes the reaction's power because the "
      + "vapor leaving carries latent heat.  If only a mass fraction x of "
      + "what leaves is vapor, the vent must pass 1/x times as much mass "
      + "to remove the same power -- ten times as much at x = 0.1.  Every "
      + "one of those hypotheses can fail in a real vent.  A transient "
      + "balance carries the energy still accumulating in the mass, the "
      + "enthalpy of everything discharged (the liquid that leaves takes "
      + "enthalpy out of the vessel with it), any feed, the reaction, the "
      + "expansion, and any gas the reaction makes; the liquid that leaves "
      + "also takes reacting mass with it, so the power the reaction "
      + "releases does not stay fixed; and as its pressure falls through "
      + "the vent the liquid flashes, so x is not a fixed number but "
      + "changes along the flow.  The line is therefore a restricted "
      + "energy estimate, not DIERS sizing, and it is no basis for "
      + "classifying a system as vapor, gassy or hybrid: DIERS methods size a vent "
      + "from the rates of temperature and pressure rise measured in "
      + "adiabatic calorimetry, from whether the mass froths, and from a "
      + "two-phase flow model at the vent.  A two-phase mixture is denser than vapor and passes "
      + "more mass through each square millimeter, so the area does not "
      + "follow the factor 1/x: whether it grows, and by how much, is the "
      + "two-phase flow model's answer, not this line's.  How much more mass per unit area a flashing "
      + "two-phase flow passes is the question "
      + "Leung's omega method answers (AIChE J. 32 (1986) 1743), and the "
      + "method API 520 Part I builds its two-phase sizing on.  Its "
      + "equations are not in this chapter: neither Leung's papers nor the "
      + "standard's annex could be read for it, and a correlation copied "
      + "from memory is not a source.",
    formula: String.raw`W = \frac{\dot Q_\mathrm{r}}{x\, \lambda}`,
    where: [
      { sym: "\\dot Q_\\mathrm{r}", means: "the power the runaway releases at the "
        + "relieving temperature while the vent holds the pressure -- a "
        + "rate, set by the kinetics there", unit: "W" },
      { sym: "x", means: "the mass fraction of vapor in what the vent "
        + "passes, taken constant", unit: "-" },
    ],
    note: "The formula is a restricted estimate of latent-heat removal, "
      + "not a sizing method: under its hypotheses (constant power, no "
      + "gas made, no enthalpy carried by the liquid, no flashing in the "
      + "vent) it says how much mass must leave, and nothing about the area "
      + "that mass needs.  Example 6 puts the heat input of Example 3 through it only to show the factor 1/x; a fire "
      + "on a drum of solvent is not a runaway.",
  },
  {
    n: 14,
    title: "Accumulation, energy and the vent",
    body: "The process-safety chapter computed the {@mtsr|MTSR} of a batch whose "
      + "cooling fails, and stopped at the boiling point: the engine's "
      + "batch reactor has no vapor phase, and in Stoessel's classes 3 and "
      + "4 the boiling can be the barrier, provided the condenser or vent "
      + "it relies on is designed for that duty.  This section states what that proviso costs.  The barrier is a vent, sized for the reaction's "
      + "power at the relieving temperature, very likely two-phase, "
      + "discharging into a disposal system that must take the liquid too.  "
      + "Two different quantities meet here and must not be confused.  The "
      + "accumulation fixes an energy, in joules: what the unreacted "
      + "reactant would release if all of it reacted.  That energy is what "
      + "the MTSR is computed from.  A vent is sized on a power, in watts: "
      + "the rate at which that energy is released once the mass is at the "
      + "relieving temperature, and that rate is set by the kinetics there "
      + "-- the rate constant at that temperature and the concentrations "
      + "left.  The same energy released slowly needs a small vent and "
      + "released fast a large one, so the peak power cannot be read off the "
      + "accumulation.  The integral below holds only if the main reaction "
      + "runs to completion and nothing else reacts (no secondary "
      + "decomposition, no further dosing).  Dosing the reactant so that "
      + "little of it is ever there to run away -- the {@inherently-safer-design|inherently safer} "
      + "answer of that chapter -- still helps the vent: less energy may never "
      + "bring the mass to the relieving pressure at all, and with less "
      + "reactant present a reaction of positive order is slower at any "
      + "given temperature.  How much smaller the vent becomes is a kinetic "
      + "question, which a rate measured by adiabatic calorimetry answers "
      + "and the accumulation alone does not.",
    formula: String.raw`E_\mathrm{ac} = X_\mathrm{ac}\, n_\mathrm{A}\, (-\Delta H_\mathrm{r}) = \int \dot Q_\mathrm{r}\, \mathrm{d}t`,
    where: [
      { sym: "E_\\mathrm{ac}", means: "the energy the accumulation holds: "
        + "what the unreacted reactant would release reacting completely",
        unit: "J" },
      { sym: "X_\\mathrm{ac}", means: "the accumulation: the fraction of all "
        + "the {@limiting-reactant|limiting reactant} the batch will receive that is in the "
        + "vessel, unreacted, when the cooling fails (the process-safety chapter's accumulation)", unit: "-" },
      { sym: "n_\\mathrm{A}", means: "the moles of the limiting reactant the "
        + "whole batch receives", unit: "mol" },
      { sym: "\\Delta H_\\mathrm{r}", means: "the heat of reaction per mole "
        + "of the limiting reactant (negative: exothermic)", unit: "J/mol" },
    ],
    note: "The integral runs over the runaway, from the failure to the end "
      + "of the reaction; the vent must handle the largest value \\(\\dot Q_\\mathrm{r}\\) takes "
      + "while it is open, which the integral does not fix.",
  },
  {
    n: 15,
    title: "Every cause of three items",
    body: "The causes above are now worked on equipment taken from converged flowsheets: a benzene and "
      + "toluene column with a failed condenser and two blocked outlets; a gas cooler with a relief valve on each "
      + "side, one for a broken tube and one for water shut in and heated; and a small fuel drum behind a regulator "
      + "that holds back a gas at 140 bar.  The engine computes each load at its own relieving state and compares the areas.  Before reading Example 7: "
      + "a liquid row that carries six times the mass of a gas row on the same exchanger, does it need the larger valve?  "
      + "A leak that asks for a third of a square millimeter, may it be left without one?  The formula is the load of the drum: "
      + "a control valve that fails open passes its full capacity, and the outlets still take the normal flow.",
    formula: String.raw`W = W_\mathrm{open} - W_\mathrm{normal}`,
    where: [
      { sym: "W", means: "the relieving rate of the failed control valve", unit: "kg/h" },
      { sym: "W_\\mathrm{open}", means: "what the valve passes fully open, from its upstream pressure to the relieving "
        + "pressure of the vessel; it follows from the size of the valve that was bought", unit: "kg/h" },
      { sym: "W_\\mathrm{normal}", means: "what the valve passes in normal operation, which still leaves by the "
        + "outlets", unit: "kg/h" },
    ],
    note: "The engine lists every cause of the family for each valve, declared or not.  A cause ruled out carries its "
      + "reason, and a cause nobody has judged is written as not declared, because the cause left off the list is the one "
      + "that fails.",
  },
];

export const OVERPRESSURE_LIMITS: readonly LessonLimit[] = [
  { id: "not-a-design",
    title: "Scope of the arithmetic",
    body: "Every MAWP, wetted area and flow in this chapter is declared for the "
      + "worked examples: each MAWP is an assumption, never a certified value, and "
      + "the loop's relieving rate rests on the nominal-flow hypothesis of "
      + "the section on blocked outlets.  A relief system is sized to the controlling standards, "
      + "with the manufacturer's certified coefficients, and independently "
      + "reviewed (see the Design Guide's disclaimer and its relief "
      + "chapter)." },
  { id: "standards-unread",
    title: "Sources reached second-hand",
    body: "API STD 520, API STD 521 and ASME VIII are copyrighted and were "
      + "unavailable.  Every equation and percentage here "
      + "came through the open secondary sources listed below, and the three "
      + "sizing constants are also derived from first principles.  The "
      + "standards govern any use of these relations." },
  { id: "no-engine-model",
    title: "Engine coverage",
    body: "The engine computes the fluid properties (Z, k, the relieving "
      + "temperature, the latent heat).  The sizing arithmetic of this chapter is its own, "
      + "and the engine's reliefValve sizer (a sizing-pass item, worked in "
      + "the green-ammonia basic design) carries the same equations, held to "
      + "the same published examples by an automated check.  No flowsheet case relieves, "
      + "and no balance sees a relief stream." },
  { id: "ideal-k",
    title: "Ratio of specific heats",
    body: "The gas equation is derived for an ideal gas with Z as a "
      + "correction, and the engine's k is Cp_ig/(Cp_ig - R).  Near the "
      + "{@critical-point|critical point} the real isentropic exponent departs from it and the "
      + "simple equation is no longer adequate; the chapter's arithmetic does not detect "
      + "that." },
  { id: "two-phase",
    title: "Two-phase discharge",
    body: "The omega method, the homogeneous direct integration and the "
      + "DIERS methods are named, not computed.  The chapter shows how much more "
      + "mass a two-phase vent passes under a restricted energy estimate, and gives "
      + "no area for it; a scenario that needs one is marked and left "
      + "out of the comparison that picks the governing area." },
  { id: "liquid-flash",
    title: "Liquid equation and flashing",
    body: "This chapter's arithmetic does not test "
      + "whether a relieved liquid reaches its vapor pressure in the valve "
      + "(the section on the liquid valve).  Example 4 declares the hypothesis on its one liquid "
      + "case.  The engine's reliefValve sizer compares the bubble pressure with the back pressure and marks the area of "
      + "a liquid that flashes as a lower bound; it has no two-phase equation, and it does not see a pressure "
      + "below the back pressure inside the nozzle." },
  { id: "fire-scope",
    title: "Fire case",
    body: "The wetted-vessel case is the only fire case treated.  A vessel full of gas in a fire, whose wall overheats because "
      + "nothing boils inside it, is a different calculation (and a "
      + "different danger: the wall fails before the valve helps), and lies "
      + "outside the chapter, as does a liquid that cracks or decomposes before it boils." },
  { id: "records",
    title: "Component records",
    body: "Acetone, N2, H2, NH3 and Ar carry no reviewStatus, and the engine "
      + "announces that on every run of the two cases; the loop gas runs SRK "
      + "with every kij = 0, also announced." },
];

/** Problems at the foot of the chapter (DEV.md 4c C158). */
export const OVERPRESSURE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "governing-cause", steps: [1],
    q: "Several credible causes can overpressure a vessel.  Which one sizes the relief device?",
    options: [
      "The cause with the largest mass flow",
      "The cause that needs the largest area, each taken under its own relieving conditions",
      "The cause judged most probable",
      "The first cause on the designer's list",
    ],
    correct: 1,
    feedback: "A kilogram of liquid passes a square millimeter of valve many times faster than a kilogram of vapor, so a smaller vapor load can need the larger valve.  The device is sized for the largest area, not the largest flow (governing scenario).",
  },
  {
    id: "blocked-hypothesis", steps: [2],
    q: "Example 2 sizes the device for the compressor's nominal feed flow.  What is that flow?",
    options: [
      "The relief load of the real loop",
      "A flow guaranteed to be conservative for every plant",
      "One declared hypothesis evaluated; a real load follows from the machine's curve, antisurge recycle, trips and the loop's topology",
      "The flow measured at the compressor discharge during a trip",
    ],
    correct: 2,
    feedback: "The example takes the converged feed whatever the pressure it pushes against, and says so.  What a real compressor delivers into a closed outlet is set by its own curve and protection, none of which is modeled there (blocked outlet).",
  },
  {
    id: "choked", steps: [8, 9],
    q: "A gas relief valve is already in critical (choked) flow.  What happens to the flow if the downstream pressure is lowered further?",
    options: [
      "Nothing: the flow depends only on the upstream state",
      "It keeps rising in proportion to the pressure drop",
      "It falls, because the gas expands more",
      "It doubles, because the jet reaches the speed of sound",
    ],
    correct: 0,
    feedback: "At the narrowest section the gas reaches the speed of sound and further lowering of the downstream pressure cannot increase the flow.  Only when the back pressure is above the critical flow pressure does the subcritical form apply (critical and subcritical flow).",
  },
  {
    id: "two-phase-vent", steps: [13],
    q: "A runaway vent passes a mixture in which only a fraction x of the mass leaving is vapor, and the vapor must carry away the reaction's power as latent heat.  How much mass must the vent pass, compared with all-vapor flow?",
    options: [
      "The same mass, because the power is the same",
      "Only the fraction x of it",
      "Twice as much, whatever x is",
      "1/x times as much, ten times as much at x = 0.1",
    ],
    correct: 3,
    feedback: "Only the vapor carries latent heat, so to remove the same power the vent must pass 1/x times the mass.  That is why a two-phase vent is sized by a different method from the single-phase equations (two-phase venting).",
  },
  {
    id: "stronger-shell", steps: [4, 15],
    q: "The shell of a column is rebuilt for a higher design pressure.  Its condenser fails.  What happens to the relief load and to the valve?",
    options: [
      "Both fall: a stronger shell needs less protection",
      "The load rises a little and the valve becomes much smaller",
      "Both rise, because the pressure is higher",
      "Neither changes: the condenser duty is the same",
    ],
    correct: 1,
    feedback: "The latent heat falls as the pressure rises, so the same heat makes more vapor; and a denser vapor behind a higher pressure passes a much smaller opening.  From 1 to 8 bar gauge the recorded column relieves about a fifth more mass through less than a third of the area (every cause of three items).",
  },
];
