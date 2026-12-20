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

/*---------------------------------------------------------------------------*\
  The chapter "States of a pure fluid", as DATA (tool id `pure-fluid-states`,
  the entry chapter of the sub-branch "Pure substances and cycles" of
  Thermodynamics; BACKLOG C747, design docs/design/c747-entry-chapters.md P3).

  THE TASK, in one sentence: say how one substance divides the pressure-
  temperature plane into liquid, vapour and solid, what lies on and inside
  the boundary between liquid and vapour, and which pair of variables names a
  state, before any cycle or any mixture is written.

  The chapter founds eight concepts the later chapters presuppose: saturation,
  the triple point, the critical point, the vapour quality, the lever rule, the
  latent heat, the Clapeyron equation, superheat and subcooling, and, since the
  move M3, the vapour pressure (the chapter on the origin of property values
  links it).  It MARKS the criterion of equilibrium (home: the chapter on the
  Gibbs energy).  It does not redo the steam cycle: that is the chapter
  "rankine-cycle", which reads the same dome, and which this one links.

  NO RESULT NUMBER OF THE ENGINE IS TYPED HERE.  Five live runs stand under it,
  read by pureFluidStatesFacts.ts: water at 450 K (the runs of the Gibbs
  chapter), the steam dome (the runs of the steam-cycle chapter), the dome at
  the exhaust's temperature, four states fixed by a pair of variables and the
  pressure-temperature diagram.  The problems are arithmetic on their own
  statements.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
export type { LessonStep, SymbolGloss };

export const PURE_OPENING = "The state of a given mass of a pure substance is fixed by two independent variables, whatever its phase.  Pressure and "
  + "temperature name its state wherever one phase is present, and the specific volume, enthalpy and entropy follow.  "
  + "Where two phases are present together the two variables are no longer independent, and a third quantity is needed "
  + "to say how much of each phase there is.  Water is the substance of the chapter because its tables are the most "
  + "familiar and because the steam cycle that follows is written on it.  The chapter reads five runs of the engine: "
  + "the boundary between liquid and vapour from the triple point to the critical point, the states inside it, the "
  + "heat taken to cross it, the states outside it, and four states each fixed by a different pair of variables.  The "
  + "cycles that use these states are the next chapter; the mixtures are another branch.";

export const PURE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The surface of one substance and its views",
    body: "At equilibrium the pressure of a pure substance is a function of its temperature and its specific volume, "
      + "\\(P = P(T,v)\\), a surface over the \\(T\\)-\\(v\\) plane.  The surface has three kinds of region: one phase "
      + "(solid, liquid or vapour), where the surface is smooth and the substance is compressible to a degree that "
      + "differs by {@order-of-magnitude|orders of magnitude} between a vapour and a liquid; two phases, where the surface is a ruled "
      + "strip over which the pressure does not change with the volume at constant temperature; and the boundary "
      + "between them.  Three projections of the surface are in common use.  On the \\(P\\)-\\(T\\) plane the "
      + "regions of one phase are areas and the regions of two phases collapse to lines.  On the \\(P\\)-\\(v\\) plane "
      + "an isotherm drops through the liquid, runs flat across the strip and falls again through the vapour.  On the "
      + "\\(T\\)-\\(v\\) plane the strip is a dome whose two sides are the liquid and the vapour that can coexist.  "
      + "The figure below is the first of these for water, drawn from the engine's run: the lines of the plane, the "
      + "point where three of them meet and the point where one of them ends.  Each is named in the sections that "
      + "follow.",
    formula: String.raw`P = P(T, v)`,
    where: [
      { sym: "P", means: "Pressure of the substance at equilibrium.", unit: "Pa" },
      { sym: "T", means: "Temperature.", unit: "K" },
      { sym: "v", means: "Specific volume, the volume of one kilogram.", unit: "m3/kg" },
    ],
    note: "One substance with two phases present has one free variable, not two; with three phases present it has "
      + "none.  The rule that counts these for any mixture is the subject of the chapter on phases in contact.",
  },
  {
    n: 2,
    title: "The saturation line: vapour pressure against temperature",
    defines: [
      { id: "vapour-pressure", name: "Vapour pressure",
        terms: ["vapour pressure", "vapor pressure"] },
      { id: "saturation", name: "Saturation",
        terms: ["saturation line", "saturation curve", "saturation pressure", "saturation temperature", "saturated liquid",
          "saturated vapour", "saturated vapor", "saturated steam"],
        not: ["adiabatic saturation temperature", "adiabatic saturation"] },
      { id: "triple-point", name: "Triple point", terms: ["triple point"] },
      { id: "critical-point", name: "Critical point", terms: ["critical point"],
        not: ["critical point of the transition", "critical point of the ternary mixture"] },
    ],
    body: "The line of the \\(P\\)-\\(T\\) plane on which liquid and vapour coexist is the saturation line: at each "
      + "temperature there is one pressure, the saturation pressure, at which the liquid and the vapour of the "
      + "substance are in equilibrium, and the liquid and the vapour at that state are called saturated.  The "
      + "pressure of the vapour above its own liquid is the vapour pressure, and the saturation "
      + "line is its graph against temperature; it rises steeply and is close to a straight line on a plot of "
      + "\\(\\ln P\\) against \\(1/T\\).  The line has two ends.  At its low end it meets the lines of fusion and of "
      + "sublimation at the triple point, the one state at which solid, liquid and vapour coexist, which for water "
      + "is also the reference state of the steam tables (internal energy and {@entropy|entropy} of the saturated liquid set to "
      + "zero there) and, until 2019, the defining fixed point of the kelvin.  At its high end it stops at the critical "
      + "point, where the liquid and the vapour become the same phase: the difference of their densities, and "
      + "with it the {@latent-heat|latent heat} of Section 4, falls to zero.  Above the critical temperature no pressure "
      + "separates a liquid from a vapour, and the substance is a single fluid.  The table reads the line from the "
      + "run of the steam dome, one row near each of six temperatures, with the row's own temperature; the diagram "
      + "marks the triple and the critical point of its own run.  Where the two runs describe the same point the "
      + "numbers agree, and where they differ the limits below say why.",
    formula: String.raw`P = P^{\mathrm{sat}}(T)`,
    where: [
      { sym: "P^{\\mathrm{sat}}", means: "Saturation pressure, the pressure at which liquid and vapour coexist at the temperature \\(T\\).", unit: "Pa" },
    ],
    note: "The engine evaluates the saturation pressure of water from the IAPWS-IF97 formulation in this chapter's "
      + "tables; its component record for water carries a second correlation, and the chapter on the origin of "
      + "property values says where each one is used.",
  },
  {
    n: 3,
    title: "Inside the dome: quality and the lever rule",
    defines: [
      { id: "vapour-quality", name: "Vapour quality",
        terms: ["vapour quality", "vapor quality", "steam quality", "dryness fraction"] },
      { id: "lever-rule", name: "Lever rule", terms: ["lever rule"] },
    ],
    body: "At a state on the saturation line the pressure and the temperature are one condition, so they do not say "
      + "how much of the substance is liquid.  The vapour quality, \\(x\\), is the mass fraction of the substance that "
      + "is vapour, zero for a saturated liquid and one for a saturated vapour.  Every specific (per unit "
      + "mass) property of the "
      + "mixture of the two phases is the mass-weighted mean of the two saturated values, which is the lever rule: "
      + "the property of the mixture divides the segment between the two saturated values in the ratio of the two "
      + "masses.  Read the other way, a measured property of the mixture, the specific volume, enthalpy or entropy, "
      + "gives the quality.  The example is the exhaust of an expansion of steam from 80 bar and 773.15 K down to "
      + "0.1 bar: the engine fixes the state by the pressure and the entropy and publishes its vapour fraction.  "
      + "The page takes the two saturated values at the temperature the engine found, from a second run of the "
      + "dome, and computes the quality twice, from the entropy and from the enthalpy.  The three numbers "
      + "agree to the digits shown.",
    formula: String.raw`x = \frac{m_\mathrm{V}}{m_\mathrm{L} + m_\mathrm{V}}, \qquad y = (1 - x)\,y_\mathrm{f} + x\,y_\mathrm{g}, \qquad x = \frac{y - y_\mathrm{f}}{y_\mathrm{g} - y_\mathrm{f}}`,
    derivation: [
      { step: "The mass of the mixture is the sum of the masses of the two phases, and an extensive property \\(Y = m\\,y\\) is the sum of the properties of the phases.",
        eq: String.raw`m\,y = m_\mathrm{L}\,y_\mathrm{f} + m_\mathrm{V}\,y_\mathrm{g}` },
      { step: "Divide by the total mass and write the quality for \\(m_\\mathrm{V}/m\\).",
        eq: String.raw`y = (1 - x)\,y_\mathrm{f} + x\,y_\mathrm{g}` },
      { step: "Solve for the quality: a measured value of \\(y\\) between the two saturated values gives the fraction.",
        eq: String.raw`x = \frac{y - y_\mathrm{f}}{y_\mathrm{g} - y_\mathrm{f}}` },
    ],
    where: [
      { sym: "x", means: "Vapour quality, the mass fraction of vapour in the two-phase state.", unit: "-" },
      { sym: "m_\\mathrm{L}", means: "Mass of the saturated liquid in the state.", unit: "kg" },
      { sym: "m_\\mathrm{V}", means: "Mass of the saturated vapour in the state.", unit: "kg" },
      { sym: "y", means: "A specific property of the mixture: the volume, the enthalpy or the entropy.", unit: "per kg" },
      { sym: "y_\\mathrm{f}", means: "The same property of the saturated liquid at the temperature of the state.", unit: "per kg" },
      { sym: "y_\\mathrm{g}", means: "The same property of the saturated vapour at the temperature of the state.", unit: "per kg" },
      { sym: "m", means: "Total mass of the substance.", unit: "kg" },
      { sym: "Y", means: "The extensive property whose specific value is \\(y\\).", unit: "per state" },
    ],
    note: "The quality is a mass fraction and is not the mole fraction of the vapour in a mixture; for a pure "
      + "substance the two are the same number.  The lever rule for the two liquids of a binary, written "
      + "on the mole fractions, is read in the chapter on the number of phases.",
    leadsTo: {
      tool: "how-many-phases",
      toolLabel: "How many phases?",
      stepTitle: "Common tangent and the lever rule",
      body: "The same rule divides the segment between the compositions of two liquids that coexist; that chapter "
        + "writes it on the Gibbs energy of mixing of a binary and does not repeat the pure-fluid form.",
    },
  },
  {
    n: 4,
    title: "Latent heat and the slope of the saturation line",
    defines: [
      { id: "latent-heat", name: "Latent heat",
        terms: ["latent heat", "heat of vaporisation", "heat of vaporization", "enthalpy of vaporisation", "enthalpy of vaporization"] },
      { id: "clapeyron-equation", name: "Clapeyron equation",
        terms: ["Clapeyron equation", "Clapeyron relation", "Clausius-Clapeyron"] },
    ],
    body: "The heat that turns a unit mass of saturated liquid into saturated vapour at constant temperature and "
      + "pressure is the latent heat of vaporisation, the difference of the two saturated enthalpies.  It is not a "
      + "separate property: along the saturation line the two phases have equal Gibbs energies (the {@equilibrium-criterion|criterion of "
      + "equilibrium} of the chapter on the {@gibbs-energy|Gibbs energy}), so the enthalpy difference is the temperature times the "
      + "entropy difference.  Moving along the line changes the Gibbs energy of the two phases by the same amount, "
      + "and that fixes the slope of the line, the Clapeyron equation: the slope is the latent heat over the product of "
      + "the temperature and the volume difference.  Two engine runs read the two equalities.  At 450 K the two "
      + "states of IAPWS-95 give the enthalpy difference and the temperature times the entropy difference, which are "
      + "the same number.  On the dome run the page differences the engine's saturation pressure over the "
      + "two neighbouring rows of the table and compares the slope with the right side, computed from the same row; "
      + "they agree to the accuracy of the central difference on a grid of about three kelvin.  The latent heat "
      + "falls as the critical point is approached and is zero at it; the table of Section 2 and the last row of "
      + "the plateau show it.",
    formula: String.raw`h_\mathrm{fg} = h_\mathrm{g} - h_\mathrm{f} = T\,(s_\mathrm{g} - s_\mathrm{f}), \qquad \frac{\mathrm{d}P^{\mathrm{sat}}}{\mathrm{d}T} = \frac{h_\mathrm{fg}}{T\,(v_\mathrm{g} - v_\mathrm{f})}`,
    derivation: [
      { step: "On the saturation line the two phases have the same Gibbs energy per unit mass, \\(g = h - T s\\); equal \\(g\\) at the same \\(T\\) gives the latent heat from the entropy.",
        eq: String.raw`g_\mathrm{f} = g_\mathrm{g} \;\Rightarrow\; h_\mathrm{g} - h_\mathrm{f} = T\,(s_\mathrm{g} - s_\mathrm{f})` },
      { step: "A step along the line keeps the two Gibbs energies equal; for each phase \\(\\mathrm{d}g = -s\\,\\mathrm{d}T + v\\,\\mathrm{d}P\\).",
        eq: String.raw`-s_\mathrm{f}\,\mathrm{d}T + v_\mathrm{f}\,\mathrm{d}P = -s_\mathrm{g}\,\mathrm{d}T + v_\mathrm{g}\,\mathrm{d}P` },
      { step: "Solve for the slope and replace the entropy difference by the latent heat over the temperature.",
        eq: String.raw`\frac{\mathrm{d}P^{\mathrm{sat}}}{\mathrm{d}T} = \frac{s_\mathrm{g} - s_\mathrm{f}}{v_\mathrm{g} - v_\mathrm{f}} = \frac{h_\mathrm{fg}}{T\,(v_\mathrm{g} - v_\mathrm{f})}` },
    ],
    where: [
      { sym: "h_\\mathrm{fg}", means: "Specific latent heat of vaporisation, the enthalpy of the saturated vapour less that of the saturated liquid.", unit: "J/kg" },
      { sym: "h_\\mathrm{g}", means: "Specific enthalpy of the saturated vapour.", unit: "J/kg" },
      { sym: "h_\\mathrm{f}", means: "Specific enthalpy of the saturated liquid.", unit: "J/kg" },
      { sym: "s_\\mathrm{g}", means: "Specific entropy of the saturated vapour.", unit: "J/(kg K)" },
      { sym: "s_\\mathrm{f}", means: "Specific entropy of the saturated liquid.", unit: "J/(kg K)" },
      { sym: "g_\\mathrm{f}", means: "Specific Gibbs energy of the saturated liquid.", unit: "J/kg" },
      { sym: "g_\\mathrm{g}", means: "Specific Gibbs energy of the saturated vapour.", unit: "J/kg" },
      { sym: "g", means: "Specific Gibbs energy of a phase.", unit: "J/kg" },
      { sym: "h", means: "Specific enthalpy of a phase.", unit: "J/kg" },
      { sym: "s", means: "Specific entropy of a phase.", unit: "J/(kg K)" },
      { sym: "v_\\mathrm{g}", means: "Specific volume of the saturated vapour.", unit: "m3/kg" },
      { sym: "v_\\mathrm{f}", means: "Specific volume of the saturated liquid.", unit: "m3/kg" },
    ],
    note: "A form of the same equation that treats the vapour as an ideal gas and neglects the liquid volume, "
      + "integrated with a constant latent heat, is the straight line of \\(\\ln P\\) against \\(1/T\\) of Step 2; "
      + "the engine does not use it for water.",
    leadsTo: {
      tool: "gibbs-chemical-potential",
      toolLabel: "Gibbs energy and chemical potential",
      stepTitle: "Equilibrium as the minimum of the Gibbs energy",
      body: "The equality of the two Gibbs energies on the saturation line is read there on the same two states "
        + "of water at 450 K; this chapter uses the equality to write the latent heat and the slope.",
    },
  },
  {
    n: 5,
    title: "Outside the dome, and which pair of variables names a state",
    defines: [
      { id: "superheat", name: "Superheat", terms: ["superheat", "superheated"] },
      { id: "subcooling", name: "Subcooling", terms: ["subcooling", "subcooled"] },
    ],
    body: "Outside the two-phase region the pressure and the temperature name the state again, and the distance from "
      + "the saturation line is a number of kelvin.  A vapour at a temperature above the saturation temperature of its "
      + "pressure is superheated, and the excess is the superheat; a liquid below that temperature is subcooled, "
      + "and the deficit is the subcooling.  At the 80 bar of the boiler of the steam cycle the engine's saturation "
      + "temperature is the one printed below; the turbine inlet of the example lies above it and the feed water "
      + "below it.  On the saturation line itself the pair of pressure and temperature does not name the state, "
      + "because every quality has the same two: a second pair has to be used, and the engine's flash accepts four.  "
      + "The table shows the four states of one properties case, each fixed by a different pair, with the pressure, the "
      + "temperature and the vapour fraction the engine found.  Three of the four lie on the plateau, where the "
      + "temperature is a consequence of the pressure and the fraction.  The fourth, a saturated vapour fixed "
      + "by its temperature and a fraction of one, is the only one of them that sits at the end of the plateau, and the "
      + "pressure it returns is the saturation pressure of that temperature.",
    formula: String.raw`\Delta T_\mathrm{sh} = T - T^{\mathrm{sat}}(P) > 0, \qquad \Delta T_\mathrm{sc} = T^{\mathrm{sat}}(P) - T > 0`,
    where: [
      { sym: "\\Delta T_\\mathrm{sh}", means: "Superheat of a vapour at the pressure \\(P\\).", unit: "K" },
      { sym: "\\Delta T_\\mathrm{sc}", means: "Subcooling of a liquid at the pressure \\(P\\).", unit: "K" },
      { sym: "T^{\\mathrm{sat}}", means: "Saturation temperature of the pressure \\(P\\), the inverse of the saturation line.", unit: "K" },
    ],
    note: "Superheat and subcooling are defined at constant pressure.  A liquid at a temperature below its saturation "
      + "temperature that is throttled to a lower pressure can leave the valve inside the dome: that is the "
      + "second state of the table.",
  },
  {
    n: 6,
    title: "Where the subject divides",
    body: "The states of one substance are read here at rest.  The table names where each next question is treated; "
      + "a case that no chapter treats yet is named as such.",
  },
];

export interface PureVariant { id: string; question: string; answer: string; chapters: readonly import("./registry.js").MethodToolId[]; where: string }

export const PURE_VARIANTS: readonly PureVariant[] = [
  { id: "cycle", question: "Taking the states round a loop of devices",
    answer: "The boiler, the turbine, the condenser and the pump are four steps on the \\(T\\)-\\(s\\) plane across the dome.",
    chapters: ["rankine-cycle"], where: "" },
  { id: "state", question: "Writing the surface as an equation",
    answer: "A cubic equation of state draws the isotherm of the \\(P\\)-\\(v\\) plane with its three roots and its "
      + "spinodals; the saturation pressure is where the two areas of the loop are equal.",
    chapters: ["two-roots"], where: "" },
  { id: "property", question: "Where a vapour pressure of a record comes from",
    answer: "A correlation fitted to measurements, with its range of validity.",
    chapters: ["property-origins"], where: "" },
  { id: "mixture", question: "A second component",
    answer: "The saturation line becomes a bubble point and a dew point and the two-phase region has a width.",
    chapters: ["phases-in-contact"], where: "" },
];

export const PURE_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "two-critical-temperatures",
    title: "The engine carries two critical temperatures of water",
    body: "The pressure-temperature diagram of Step 2 marks the critical point of the engine's component record of "
      + "water.  The steam dome of the same step ends just below the critical temperature of the IAPWS-IF97 "
      + "window of the engine's steam tables, which is a different number by a few hundredths of a kelvin.  The "
      + "page prints both, each from its own run, and does not reconcile them.",
  },
  {
    id: "solid-lines",
    title: "The lines of the solid in the diagram are the case's own declarations",
    body: "The fusion and sublimation lines of the diagram are computed from the triple-point temperature, the "
      + "heats of fusion and of sublimation and the volume change on melting that the case declares.  The "
      + "page does not compare them with a measured ice line.",
  },
  {
    id: "one-substance",
    title: "One substance and one formulation",
    body: "The numbers are those of water: IAPWS-IF97 for the dome and the flash, IAPWS-95 for the pair of states at 450 K. "
      + "No other fluid is read here, and the two formulations differ by a tiny amount where they overlap, so a "
      + "number from one is not set against a number from the other except where the table says which run it is.",
  },
  {
    id: "central-difference",
    title: "The slope of the saturation line is a difference over a grid",
    body: "The agreement of the slope with the Clapeyron equation is the agreement of a central difference of the "
      + "engine's table, over two neighbouring rows about three kelvin apart, with the right side of the equation.  "
      + "It tests the table against the equation to that accuracy and no further.",
  },
  {
    id: "no-measurement",
    title: "No measurement of any state",
    body: "The examples are the engine's equations and the engine's numbers; no steam state was measured for this "
      + "chapter.  The agreement of the engine's steam tables with the printed ones is held by their own case.",
  },
];

export const PURE_PROBLEM_DATA = {
  quality: { v_f: 0.0011, v_g: 0.1, v: 0.05 },
  clapeyron: { h_fg: 2.0e6, T: 400, v_f: 0.001, v_g: 0.3 },
  offsets: { Tsat: 453, Tsteam: 500, Tliquid: 400 },
} as const;

export interface PureProblem { n: number; title: string; statement: string }
const Q = PURE_PROBLEM_DATA;
export const PURE_PROBLEMS: readonly PureProblem[] = [
  {
    n: 1, title: "The quality of a state from its volume",
    statement: `A rigid vessel holds a saturated mixture of a substance whose saturated liquid has a specific volume of ${Q.quality.v_f} m3/kg and `
      + `whose saturated vapour has ${Q.quality.v_g} m3/kg at the temperature of the vessel.  The mixture has a specific volume of ${Q.quality.v} m3/kg.  `
      + "Calculate the vapour quality and the mass of liquid and of vapour in one kilogram.",
  },
  {
    n: 2, title: "The slope of a saturation line",
    statement: `At ${Q.clapeyron.T} K the latent heat of a substance is ${Q.clapeyron.h_fg} J/kg and the saturated liquid and vapour have specific volumes of `
      + `${Q.clapeyron.v_f} and ${Q.clapeyron.v_g} m3/kg.  Calculate the slope of the saturation line at that temperature, and the change of the saturation pressure over one kelvin.`,
  },
  {
    n: 3, title: "Superheat and subcooling at one pressure",
    statement: `At a pressure whose saturation temperature is ${Q.offsets.Tsat} K, a vapour is at ${Q.offsets.Tsteam} K and a liquid at ${Q.offsets.Tliquid} K.  `
      + "State which is superheated and which subcooled and calculate each excess.",
  },
];
