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
  compressorChoiceLesson -- the chapter "Compressor selection" (C510; a
  handbook chapter since C535), as DATA.  Pinned by
  tests/compressorChoice.test.ts.

  SOURCES.  The selection chart is Brown (2005), Compressors: Selection and
  Sizing, 3rd ed., Fig 1-2, p.3, as the ENGINE reads it (its table of region
  boxes, good to about 3 % of an edge, published in the design sheet): the page
  carries no corner of its own.  The head and power relations are Brown's
  Eq 2.71-2.78 (p.34-40), the ones compression.ts already holds.  The limits
  and efficiencies of TYPE_DEFAULTS are the constants of
  src/postProcessing/sizing/CompressorDesign.cpp, each with the page of Brown
  the engine cites for it; a test reads the C++ and holds every value here to
  it.  The service table (GRID) is AUTHORED: written for this chapter in its
  own words from general practice, no source read for any cell, and the page
  says so.  The surge flow and the shut-off head need a maker's map and are
  set by the reader, never read from a source.  The rod load and the specific
  speed are stated as definitions (a force balance; a similarity group): the
  engine evaluates neither, and no band of either was read from a source.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export type Favour = "favoured" | "neutral" | "against";

/** The seven service characteristics of the table, in the order they are drawn. */
export const GRID_QUESTIONS = [
  { id: "pulsation", ask: "Pulsation of the delivery" },
  { id: "oilFree", ask: "Lubricant in the gas path" },
  { id: "turndown", ask: "Turndown without a recycle" },
  { id: "ceiling", ask: "Pressure ratio of one machine" },
  { id: "molarMass", ask: "Sensitivity to the molar mass of the gas" },
  { id: "speed", ask: "Driver speed" },
  { id: "access", ask: "Maintenance interval" },
] as const;
export type GridQuestionId = (typeof GRID_QUESTIONS)[number]["id"];

export const GRID_MACHINES = ["centrifugal", "axial", "screw", "reciprocating"] as const;
export type GridMachine = (typeof GRID_MACHINES)[number];

export interface GridCell { favour: Favour; why: string; }

/** AUTHORED, not computed, no source read for any cell.  "favoured" means the
 *  type is the usual choice on that characteristic, "against" that it is the
 *  usual reason to select another; a plant can overrule every cell. */
export const GRID: Readonly<Record<GridQuestionId, Readonly<Record<GridMachine, GridCell>>>> = {
  pulsation: {
    centrifugal: { favour: "favoured", why: "The gas flows through continuously, so the delivery is steady." },
    axial: { favour: "favoured", why: "Continuous flow, as for the centrifugal machine." },
    screw: { favour: "neutral", why: "The lobes pass gas in small repeated packets, a mild ripple that a short line smooths." },
    reciprocating: { favour: "against", why: "Each stroke delivers a pulse; dampers and a check of the piping's natural frequencies come with the machine." },
  },
  oilFree: {
    centrifugal: { favour: "favoured", why: "No part touches the gas path while it works; the bearings and seals sit outside it." },
    axial: { favour: "favoured", why: "The same, no rubbing contact in the gas path." },
    screw: { favour: "neutral", why: "Dry versions keep the gas clean at a lower ratio per stage; oil-flooded ones put lubricant in the gas and take it out again." },
    reciprocating: { favour: "neutral", why: "Cylinders can run without lubricant, with faster wear of the rings; a lubricated cylinder puts oil into the gas." },
  },
  turndown: {
    centrifugal: { favour: "against", why: "Below a minimum flow it surges, so a recycle or a speed change stands behind it." },
    axial: { favour: "against", why: "Its stable range is usually narrower still." },
    screw: { favour: "neutral", why: "Speed and a slide valve vary the volume; the efficiency falls away from the design point." },
    reciprocating: { favour: "favoured", why: "Speed, cylinder unloading and clearance pockets step the flow down without a recycle." },
  },
  ceiling: {
    centrifugal: { favour: "neutral", why: "More impellers raise the ratio, until the casing, the shaft or the discharge temperature sets the limit." },
    axial: { favour: "against", why: "A modest ratio from a large flow; the usual choice for a large flow of air, not for a high pressure." },
    screw: { favour: "against", why: "A modest ratio per stage; a high one means stages in series." },
    reciprocating: { favour: "favoured", why: "The usual choice at the highest ratios and pressures; the chart reaches furthest here." },
  },
  molarMass: {
    centrifugal: { favour: "against", why: "The head an impeller gives is fixed by its tip speed, and the head a ratio needs rises as the molar mass falls: a light gas needs many more impellers for the same ratio." },
    axial: { favour: "against", why: "The same dependence on the molar mass as the centrifugal machine." },
    screw: { favour: "neutral", why: "A displaced volume, but with a clearance through which a light gas slips back." },
    reciprocating: { favour: "favoured", why: "It displaces a volume; the pressure follows from the gas, so a change of gas mostly moves the power." },
  },
  speed: {
    centrifugal: { favour: "against", why: "It needs a high rotor speed, which usually means a gearbox or a turbine drive." },
    axial: { favour: "against", why: "High rotor speeds again, the same gearbox or turbine drive." },
    screw: { favour: "neutral", why: "Moderate speeds; a gear is common." },
    reciprocating: { favour: "favoured", why: "Slow, so a motor can drive it directly or through a belt, at the price of a heavy foundation." },
  },
  access: {
    centrifugal: { favour: "favoured", why: "Few wearing parts and long runs between openings." },
    axial: { favour: "favoured", why: "As for the centrifugal machine." },
    screw: { favour: "neutral", why: "The rotors and bearings are not opened often; a failure means a factory repair." },
    reciprocating: { favour: "against", why: "Valves, rings and rods wear and are changed on a schedule, and the spare machine is part of the design." },
  },
};

/** What the ENGINE takes for each type when the case declares nothing: the
 *  constants of src/postProcessing/sizing/CompressorDesign.cpp, each with the
 *  page of Brown (2005) the engine cites for it.  tests/compressorChoice.test.ts
 *  reads the C++ and holds every number here to it.  `null` = the source gives
 *  none and the engine asks the case to declare it. */
export interface TypeDefaults {
  machine: GridMachine;
  principle: string;
  /** which efficiency the source states, and its value (null: read from a curve) */
  etaKind: "polytropic" | "adiabatic";
  eta: number | null;
  etaSource: string;
  /** mechanical loss as a fraction of the gas power */
  mech: number;
  mechSource: string;
  /** discharge-temperature limit [K] */
  Tmax: number | null;
  TmaxSource: string;
  /** largest pressure ratio of one stage */
  rStageMax: number | null;
  rStageSource: string;
}

export const TYPE_DEFAULTS: readonly TypeDefaults[] = [
  { machine: "centrifugal",
    principle: "Dynamic, radial flow. An impeller gives the gas velocity and a diffuser turns it into pressure; several impellers on one shaft form a section, and sections are separated by intercoolers.",
    etaKind: "polytropic", eta: 0.75, etaSource: "the estimate a sizing starts from, p.196; the flow-coefficient chart of Fig 5-27 is not used",
    mech: 0.01, mechSource: "p.199, taken as a fraction of the gas power",
    Tmax: 519.261, TmaxSource: "475 °F, p.196-197; the book calls it arbitrary",
    rStageMax: null, rStageSource: "none; the discharge temperature sets the sections" },
  { machine: "axial",
    principle: "Dynamic, axial flow. Rows of rotating and stationary blades each add a small head; many rows in one casing, a large flow area.",
    etaKind: "adiabatic", eta: 0.85, etaSource: "the value the axial procedure recommends, p.278 and p.285",
    mech: 0.01, mechSource: "the centrifugal estimate of p.199, borrowed; the frame-size chart of Fig 6-11 is not used",
    Tmax: null, TmaxSource: "none in the source: the case declares maxDischargeT, or the engine stops and asks for it",
    rStageMax: null, rStageSource: "none" },
  { machine: "screw",
    principle: "Positive displacement, rotary. Two meshing helical rotors trap a volume, reduce it by a ratio built into the casing, and deliver it; no valves.",
    etaKind: "adiabatic", eta: 0.75, etaSource: "the peak of the helical-lobe curves, Fig 4-7, p.135",
    mech: 0, mechSource: "none added: the source's efficiency is a shaft value",
    Tmax: null, TmaxSource: "none in the source: the case declares maxDischargeT, or the engine stops and asks for it",
    rStageMax: 4.06, rStageSource: "a dry stage at atmospheric suction is limited to 45 psi gauge discharge, p.8: (14.7 + 45)/14.7" },
  { machine: "reciprocating",
    principle: "Positive displacement, piston in cylinder. Each stroke draws a volume through a suction valve and pushes it out through a discharge valve; cylinders in series form the stages.",
    etaKind: "adiabatic", eta: null, etaSource: "read from the curve of Fig 3-6, p.66, against the stage ratio (1.5 to 6.5); the curve includes a 95 % mechanical efficiency",
    mech: 0, mechSource: "none added: the curve already carries it",
    Tmax: 422.039, TmaxSource: "300 °F, the limit of API 618 as Brown cites it, p.71",
    rStageMax: null, rStageSource: "none; the discharge temperature sets the stages" },
];

/** The engine's constants common to every type (same file, same test). */
export const ENGINE_COMMON = {
  driverMargin: 1.10,          // p.307
  coolerDropFraction: 0.02,    // p.200
  coolerDropMinPa: 13789.5,    // 2 psi, p.200
  maxStages: 12,
  impellersPerCasing: 8,       // p.197
  headPerImpellerFtLbf: 10000, // p.196, at molar mass 28 to 30
  headDropAbove: 100, headRiseBelow: 200, headRefMW: 29,
  axialPsi: 0.29, axialTipFtS: 720,   // p.278
  chartRmin: 1.4, chartQmaxCfm: 1.0e6,
} as const;

export const CC_OPENING =
  "A compressor type (reciprocating, screw, centrifugal or axial) is selected from two numbers of the duty: the actual volume flow at the suction, \\(Q\\), "
  + "and the overall pressure ratio, \\(r=P_2/P_1\\). The mass flow and the power do not select it: for a given \\(Q\\), \\(r\\) and suction state the gas power is "
  + "\\(W=P_1Q\\,(r^{m}-1)/(m\\,\\eta_p)\\), from which the molar mass cancels, while the head per kilogram is inversely proportional to the molar mass. "
  + "The chart below is the one the engine selects from (Brown, 2005, Fig 1-2, as the engine reads it and publishes it in its design sheet). "
  + "The sections that follow give the duty, the four types and what the engine takes for each, the impellers per section and the specific speed, the number of "
  + "sections set by the discharge temperature, the limits of each type, the highest pressure against a closed outlet, the anti-surge recycle of a centrifugal "
  + "machine, and the datasheet the engine writes. Every number is the engine's run, the page's arithmetic on it, a constant of the engine with its page in the "
  + "source, or a value set by the reader, and is marked as such.";

export const CC_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Selection chart: actual inlet flow and pressure ratio",
    body: "The chart has the actual inlet flow on the abscissa (cubic feet per minute at suction conditions, the unit of the source; 1 m³/s = 2118.88 cfm) and the overall "
      + "pressure ratio on the ordinate, both logarithmic. Each type has a region in which it is the usual selection. The engine holds the regions as four boxes "
      + "measured on the figure, with a sloping upper edge where the figure slopes, and publishes them in the design sheet of every sized compressor; the page draws "
      + "them from the sheet and holds no corner of its own. A duty inside a region is assigned that type. The source gives no rule where two regions overlap: the "
      + "engine takes the first region of its list (centrifugal, axial, screw, reciprocating), a convention of the engine. Below a ratio of 1.4 the figure draws "
      + "nothing, and the engine takes the first type whose flow range holds the duty (a circulator or booster). Outside every region it takes the reciprocating "
      + "type, in parallel cylinders where the flow needs them. Above 10⁶ cfm it stops and asks for the type and the parallel trains to be declared. A case may "
      + "declare the type; the sheet then records both the declaration and what the chart would have given.",
    formula: String.raw`Q_{\min}\le Q\le Q_{\max},\qquad r_{\min}\le r\le r_{\max}(Q)=r_L\left(\frac{r_R}{r_L}\right)^{\ln(Q/Q_{\min})/\ln(Q_{\max}/Q_{\min})}`,
    where: [
      { sym: "Q", means: "the actual inlet volume flow of the duty", unit: "cfm" },
      { sym: "Q_{\\min}, Q_{\\max}", means: "the two flow edges of a region", unit: "cfm" },
      { sym: "r", means: "the overall pressure ratio of the duty, discharge over suction, absolute pressures", unit: "-" },
      { sym: "r_{\\min}", means: "the lower ratio edge of a region", unit: "-" },
      { sym: "r_L, r_R", means: "the upper ratio edge at the region's left and right flow edge, from the sheet", unit: "-" },
      { sym: "r_{\\max}", means: "the upper ratio edge at the flow Q: a straight line on the log-log axes between the two corners", unit: "-" },
    ],
    note: "Validity. The edges were measured on a figure and are good to about 3 % of an edge; a duty near an edge is not decided by the chart. The chart is a "
      + "convention of one book, not a law: a maker's envelope for a frame will not follow these boxes. Implemented in src/postProcessing/sizing/CompressorDesign.cpp "
      + "(the table `regions` and the block \"1. THE MACHINE\"); the page repeats the rule to follow the controls.",
  },
  {
    n: 2,
    title: "Duty: inlet volume flow, pressure ratio and head",
    body: "The duty of a compressor is the actual volume flow at the suction pressure and temperature and the pressure ratio. The head \\(H\\) is the work per unit mass "
      + "of gas along the compression path; the gas power is the mass flow times the head divided by the polytropic efficiency. Writing the mass flow as density "
      + "times volume flow shows that the specific gas constant, and with it the molar mass, cancels from the power: two gases at the same \\(Q\\), \\(r\\) and suction "
      + "state need nearly the same power, the mass flow being proportional to the molar mass and the head inversely proportional to it. The head is the quantity a "
      + "dynamic machine is limited by (an impeller gives a head fixed by its tip speed), and the volume flow the quantity every type is sized by. "
      + "As the engine evaluates it: the {@isentropic-temperature-exponent|isentropic temperature exponent} of a stage is not taken from a ratio of heat capacities but from the thermodynamic package, "
      + "\\(a=\\ln(T_{2s}/T_1)/\\ln r\\) with \\(T_{2s}\\) the temperature at the discharge pressure and the suction {@entropy|entropy}; the path exponent is \\(m=a/\\eta_p\\) "
      + "(so that \\(n=1/(1-m)\\)); \\(Z\\) is the arithmetic mean of the compressibility at the suction and at the discharge of the stage, each from the package's "
      + "density. The textbook form for an ideal gas of constant heat capacities, \\(a=(k-1)/k\\) with \\(k=c_p/c_v\\) and \\(Z=1\\), is the limit of these.",
    derivation: [
      { step: "The engine's exponents for one stage, from the package's entropy (Brown Eq 2.76 and 2.71).",
        eq: String.raw`a=\frac{\ln(T_{2s}/T_1)}{\ln r},\qquad m=\frac{a}{\eta_p}=\frac{n-1}{n}` },
      { step: "The gas power of one section is the mass flow times the head, divided by the polytropic efficiency (Brown Eq 2.73 and 2.78).",
        eq: String.raw`W = \frac{\dot m\,H}{\eta_p},\qquad H = \frac{Z R_s T_1}{m}\left(r^{m}-1\right)` },
      { step: "The mass flow is the density times the actual volume flow, and the density of a real gas is its pressure over Z R_s T_1.",
        eq: String.raw`\dot m = \rho\,Q = \frac{P_1\,Q}{Z R_s T_1}` },
      { step: "Substituting the second into the first, the specific gas constant cancels.",
        eq: String.raw`W = \frac{P_1\,Q}{m\,\eta_p}\left(r^{m}-1\right)` },
    ],
    formula: String.raw`H = \frac{Z R_s T_1}{m}\left(r^{m}-1\right),\qquad W = \frac{\dot m\,H}{\eta_p} = \frac{P_1\,Q}{m\,\eta_p}\left(r^{m}-1\right)`,
    where: [
      { sym: "H", means: "the polytropic head of one section: the work per kilogram along the path from suction to discharge pressure", unit: "J/kg" },
      { sym: "W", means: "the gas power of one compression section", unit: "W" },
      { sym: "\\dot m", means: "the mass flow through the section", unit: "kg/s" },
      { sym: "Z", means: "the mean {@compressibility-factor|compressibility factor}, suction and discharge averaged", unit: "-" },
      { sym: "R_s", means: "the specific gas constant: the gas constant over the molar mass", unit: "J/(kg K)" },
      { sym: "T_1", means: "the suction temperature", unit: "K" },
      { sym: "T_{2s}", means: "the temperature at the discharge pressure and the suction entropy, from the package", unit: "K" },
      { sym: "\\rho", means: "the gas density at the suction", unit: "kg/m3" },
      { sym: "P_1", means: "the suction pressure", unit: "Pa" },
      { sym: "Q", means: "the actual volume flow at the suction", unit: "m3/s" },
      { sym: "a", means: "the isentropic temperature exponent of the stage", unit: "-" },
      { sym: "m", means: "the path exponent of the compression, (n−1)/n", unit: "-" },
      { sym: "n", means: "the polytropic exponent, printed per stage in the sheet", unit: "-" },
      { sym: "\\eta_p", means: "the polytropic efficiency of the section", unit: "-" },
      { sym: "r", means: "the pressure ratio of the section", unit: "-" },
    ],
    note: "The shaft power adds the mechanical loss as a fraction of the gas power, \\(W_s=(1+\\mu)W\\); Brown's Eq 2.78 adds a loss without giving its basis, and the engine "
      + "takes the 1 % of p.199 as that fraction. An adiabatic efficiency declared or defaulted for a type is converted to the polytropic one that gives the same "
      + "discharge, by bisection on \\(\\eta_a=(r^{a}-1)/(r^{a/\\eta_p}-1)\\). The sheet prints, per stage, the gas power against the package's own enthalpy rise "
      + "(`dhCheck`): a closure of the averaged-Z arithmetic, with a warning in the log when the first stage is beyond 5 %.",
  },
  {
    n: 3,
    title: "Types of compressor",
    body: "Four types cover the chart. Two are positive-displacement machines, which trap a volume and reduce it (reciprocating, screw): their flow is fixed by "
      + "the swept volume and the speed, and the discharge pressure is whatever the system downstream imposes. Two are dynamic machines, which give the gas velocity "
      + "and recover it as pressure (centrifugal, axial): their head is fixed by the blade speed, and the flow follows from where the head-flow characteristic meets "
      + "the system. The first table gives, for each type, what the engine takes when the case declares nothing, each value with the page of the source the engine "
      + "cites for it. The second table is AUTHORED: seven service characteristics on which the types differ, written for this chapter from general practice, with "
      + "no source read for any cell and nothing computed; it records tendencies, and a maker's quotation overrules every cell.",
    note: "The engine's efficiencies are starting estimates for a sizing, not ratings: the centrifugal figure ignores the flow coefficient, the screw figure the "
      + "built-in volume ratio, and the reciprocating curve is applied without the gas-gravity and low-pressure multipliers of the source's Tables 3-1 and 3-2. "
      + "A case replaces any of them by declaring it (`etaPolytropic` or `etaAdiabatic`, `mechLossFraction`, `maxDischargeT`, `maxRatioPerStage`), and the sheet "
      + "lists what was declared and what was defaulted.",
  },
  {
    n: 4,
    title: "Impellers per section and specific speed",
    body: "A dynamic machine divides the head of a section among elements in series. For a centrifugal machine the engine takes a head per impeller of "
      + "10 000 ft·lbf/lb at a molar mass of 28 to 30 kg/kmol, reduced by 100 ft·lbf/lb for each unit of molar mass above 29 and raised by 200 for each unit below "
      + "(Brown, 2005, p.196; 1 ft·lbf/lb = 2.989 J/kg), and counts the impellers of a section as the section's head over that value, rounded up, a fraction under 0.2 being "
      + "dropped; at most eight impellers go in one casing (p.197). For an axial machine the blade rows of a section are its head over \\(\\psi u^2\\), with a pressure "
      + "coefficient of 0.29 and a mean blade speed of 720 ft/s (Brown Eq 6.15, p.278). The head per kilogram for a given ratio is inversely proportional to the molar "
      + "mass, so a light gas needs many more impellers for the same ratio, which the chart, drawn on flow and ratio alone, does not show. "
      + "The specific speed is the similarity group that relates the shaft speed, the volume flow and the head of ONE element; in its dimensionless form it is "
      + "\\(N_s=\\omega Q^{1/2}/H_i^{3/4}\\). A low specific speed (small flow, large head per element) is served by narrow radial impellers and, lower still, by "
      + "positive displacement; a high one (large flow, small head per element) by mixed-flow and axial blading. It is therefore the continuous variable behind "
      + "the chart's regions. The engine holds no shaft speed and evaluates no specific speed; the example computes it for the engine's duty at stated speeds.",
    formula: String.raw`z=\frac{H}{H_i},\qquad N_s=\frac{\omega\,Q^{1/2}}{H_i^{3/4}}`,
    where: [
      { sym: "z", means: "the number of impellers (or blade rows) of a section, before rounding", unit: "-" },
      { sym: "H", means: "the polytropic head of the section", unit: "J/kg" },
      { sym: "H_i", means: "the head of one element: per impeller from the molar-mass rule; per axial row, ψu²", unit: "J/kg" },
      { sym: "N_s", means: "the specific speed of one element, dimensionless form", unit: "-" },
      { sym: "\\omega", means: "the angular speed of the shaft, 2π/60 times the speed in revolutions per minute", unit: "rad/s" },
      { sym: "Q", means: "the actual volume flow entering the element", unit: "m3/s" },
    ],
    note: "Validity. The head-per-impeller rule is an estimate for molar masses of about 2 to 70; the engine stops where it gives a non-positive head. Specific "
      + "speed is quoted in several unit systems whose numbers differ by constant factors; the form above is the one free of units. No band of specific speed per "
      + "type is given here, because none was read from a source. The axial frame, the hub-to-tip check and the speed of Brown p.279-281 are not evaluated by the engine.",
  },
  {
    n: 5,
    title: "Number of sections and discharge temperature",
    body: "Compression heats the gas: along the path, \\(T_2=T_1 r_i^{m}\\). A limit on the discharge temperature (lubricant and valves in a reciprocating machine, "
      + "seals and materials in a centrifugal one, the process gas itself in either) therefore limits the ratio of one section, and a higher overall ratio is "
      + "divided among sections with an {@intercooling|intercooler} between each pair. The engine takes equal section ratios, the balanced division of Brown's Eq 3.17, corrected "
      + "for the pressure drop of each intercooler: 2 % of the absolute pressure at its entrance, and not less than 2 psi (p.200). It then selects the FEWEST "
      + "sections, from 1 to 12, for which the hottest discharge is within the type's limit and the section ratio within the type's limit where it has one; the "
      + "intercoolers return the gas to the machine's inlet temperature unless the case declares `intercoolTemperature`. The textbook division for minimum work, "
      + "\\(r_i=r^{1/N}\\) with no cooler drop, is the limit of the engine's for a cooler without pressure drop. The first sections added beyond the fewest lower the power "
      + "further, until the pressure lost in the added intercoolers outweighs the gain; the engine does not trade that against the cost of the coolers.",
    formula: String.raw`T_2=T_1\,r_i^{m}\le T_{\max},\qquad r_i\le\left(\frac{T_{\max}}{T_1}\right)^{1/m}`,
    where: [
      { sym: "T_2", means: "the discharge temperature of a section", unit: "K" },
      { sym: "T_1", means: "the temperature at which the section takes the gas in", unit: "K" },
      { sym: "r_i", means: "the pressure ratio of one section", unit: "-" },
      { sym: "m", means: "the path exponent of the section, a/η_p", unit: "-" },
      { sym: "T_{\\max}", means: "the discharge-temperature limit of the type, or the declared one", unit: "K" },
    ],
    note: "Validity. The gas is treated as a vapour at every section and intercooler outlet: condensation between sections is not tested. The flowsheet's own "
      + "compressor unit remains ONE adiabatic pass at the isentropic efficiency the case declares; the staged, intercooled machine exists in the design sheet "
      + "only, so the unit's power (`powerUnitSinglePass`, which the costing reads) and the staged shaft power (`powerShaft`) are different numbers by construction.",
  },
  {
    n: 6,
    title: "Operating limits of each type",
    body: "Centrifugal and axial: surge and stonewall. The head-flow characteristic of a dynamic machine at constant speed has a maximum. At flows below it the "
      + "characteristic rises with flow, the operating point is unstable against the volume downstream, and the flow reverses and recovers periodically: surge, "
      + "which is destructive and is prevented by keeping the flow above a surge line with a margin. At the other end the flow is limited where the gas reaches "
      + "sonic velocity in a passage: stonewall (choke), beyond which the head falls steeply and no more flow passes. The stable range lies between the two; an "
      + "axial machine's is the narrower. Both lines belong to a maker's characteristic map. The engine holds no characteristic map: it computes neither line, and "
      + "the surge flow used later in this chapter is set by the reader. "
      + "Centrifugal: discharge temperature (the engine's limit and its source are in the table of types), impellers per casing, and the head per impeller for a light gas. "
      + "Reciprocating: discharge temperature, which the engine applies, and rod load, which it does not evaluate. The rod load is the net gas force the "
      + "piston rod and its crosshead pin carry. For a double-acting cylinder, with the discharge pressure on one face and the suction pressure on the other, "
      + "the rod is in compression when the head end discharges and in tension when the crank end does; each must stay within the frame's rating, and the load "
      + "must reverse over a revolution for the pin to be lubricated. The rod load, not the power, is what limits the pressure difference of a stage on a given "
      + "frame. The engine sizes no cylinder bore or rod, so its sheet carries no rod load. "
      + "Screw: the ratio of one dry stage (the engine's limit is in the table of types) and the built-in volume ratio, away from which the efficiency falls. "
      + "Every positive-displacement machine: the discharge pressure is not limited by the machine itself (see the maximum discharge pressure).",
    formula: String.raw`F_c=P_d\,A_h-P_s\,(A_h-A_r),\qquad F_t=P_d\,(A_h-A_r)-P_s\,A_h`,
    where: [
      { sym: "F_c", means: "the gas load on the rod in compression (head end at discharge pressure)", unit: "N" },
      { sym: "F_t", means: "the gas load on the rod in tension (crank end at discharge pressure)", unit: "N" },
      { sym: "P_d", means: "the discharge pressure of the cylinder", unit: "Pa" },
      { sym: "P_s", means: "the suction pressure of the cylinder", unit: "Pa" },
      { sym: "A_h", means: "the piston area on the head end", unit: "m2" },
      { sym: "A_r", means: "the cross-section of the piston rod", unit: "m2" },
    ],
    note: "The two rod-load expressions are a static force balance on the piston (gas forces only; the inertia of the reciprocating masses, which a maker adds, "
      + "is left out). They are stated as a definition; no rating and no bore was read from a source, so the page computes no rod load.",
  },
  {
    n: 7,
    title: "Maximum discharge pressure against a closed outlet",
    body: "The discharge pressure of the flow diagram is the pressure the plant asks for, not the highest the machine can reach. Against a closed outlet a "
      + "positive-displacement machine continues to displace its volume, and the pressure rises until the driver stalls, the casing or the rod fails, or a "
      + "relief valve opens; such a machine is therefore always protected by a relief valve able to pass its whole flow. A centrifugal machine rises only to "
      + "the head at zero flow, the shut-off head, and its flow falls to zero as it does. The example prices both limits for the engine's air machine: for "
      + "positive displacement, the overall ratio at which the staged shaft power equals the driver rating of the sheet; for a centrifugal machine, the "
      + "ratio at a shut-off head that is a multiple \\(k\\) of the design head of each section, \\(k\\) being set by the reader because a maker's map gives it "
      + "and the engine holds none. The pressure is compared with the design pressure of the vessel downstream, also set by the reader.",
    formula: String.raw`W_d=\frac{(1+\mu)\,\dot m\,Z\,R_s\,T_1}{m\,\eta_p}\sum_{i=1}^{N}\left(r_i^{m}-1\right),\qquad r_s=r\left[\frac{\left(1+k\left(r_1^{m}-1\right)\right)^{1/m}}{r_1}\right]^{N}`,
    where: [
      { sym: "W_d", means: "the driver rating, from the engine's sheet; the ratio at which the sum equals it is the highest the driver can push", unit: "W" },
      { sym: "\\mu", means: "the mechanical loss as a fraction of the gas power, from the sheet", unit: "-" },
      { sym: "\\dot m", means: "the mass flow, from the engine's sheet", unit: "kg/s" },
      { sym: "Z", means: "the mean compressibility of stage 1, from the sheet", unit: "-" },
      { sym: "R_s", means: "the specific gas constant of the gas: the gas constant over the molar mass", unit: "J/(kg K)" },
      { sym: "T_1", means: "the temperature at which each section takes the gas in (the intercoolers return it to the inlet's)", unit: "K" },
      { sym: "m", means: "the path exponent of the compression, from the engine's stage 1", unit: "-" },
      { sym: "\\eta_p", means: "the polytropic efficiency, held at the design value", unit: "-" },
      { sym: "N", means: "the number of sections, from the engine's design", unit: "-" },
      { sym: "r_i", means: "the pressure ratio of section i, the engine's equal division", unit: "-" },
      { sym: "r_s", means: "the overall ratio at the shut-off head of a centrifugal machine", unit: "-" },
      { sym: "r", means: "the design overall pressure ratio", unit: "-" },
      { sym: "r_1", means: "the design ratio of one section", unit: "-" },
      { sym: "k", means: "the shut-off head over the design head, set by the reader; a maker's map gives it", unit: "-" },
    ],
    note: "Validity. The sum is solved by bisection with the engine's own staging. The efficiency is held at its design value, the casing and rod-load limits "
      + "that stop a real machine earlier are left out, and a centrifugal machine's suction conditions are held fixed at shut-off: the printed pressure is an "
      + "estimate of the driver limit, not a rating.",
    leadsTo: {
      tool: "overpressure", toolLabel: "Overpressure",
      stepTitle: "Blocked outlet: the source keeps delivering",
      body: "The sizing of the relief valve for a flow that cannot leave, and the other causes of overpressure of a vessel, are treated in the chapter on overpressure.",
    },
  },
  {
    n: 8,
    title: "Surge margin and the anti-surge recycle",
    body: "When the demand of the plant falls below the minimum stable flow of a centrifugal machine, a recycle valve returns part of the discharge to the "
      + "suction, so that the machine passes the minimum while the plant takes less. The machine compresses the total flow, so the power does not follow the "
      + "demand and the energy per kilogram delivered rises. The example asks the engine to compress the total flow the machine passes and prints the power, "
      + "the share recycled and the energy per kilogram delivered against the design. The surge flow is a fraction \\(f_s\\) of the design flow and the "
      + "margin above it \\(\\mu_s\\), both set by the reader: the engine holds no characteristic map. The recycle returns hot unless it passes a cooler; a second "
      + "run of the engine takes the suction temperature to the mixed value, and the discharge temperature follows it.",
    formula: String.raw`Q_t=\max\left(Q_d,\; f_s\,(1+\mu_s)\,Q_{\mathrm{des}}\right),\qquad \varphi=\frac{Q_t-Q_d}{Q_t},\qquad T_{\mathrm{mix}}=(1-\varphi)\,T_f+\varphi\,T_{\mathrm{out}}`,
    where: [
      { sym: "Q_t", means: "the flow the machine passes, the total", unit: "m3/h" },
      { sym: "Q_d", means: "the flow the plant takes, the demand", unit: "m3/h" },
      { sym: "f_s", means: "the surge flow as a fraction of the design flow, set by the reader", unit: "-" },
      { sym: "\\mu_s", means: "the margin kept above the surge flow, set by the reader", unit: "-" },
      { sym: "Q_{\\mathrm{des}}", means: "the design flow", unit: "m3/h" },
      { sym: "\\varphi", means: "the share of the machine's flow that passes the recycle valve", unit: "-" },
      { sym: "T_{\\mathrm{mix}}", means: "the suction temperature when the recycle returns uncooled", unit: "K" },
      { sym: "T_f", means: "the temperature of the fresh gas", unit: "K" },
      { sym: "T_{\\mathrm{out}}", means: "the discharge temperature of the machine, from the engine's cooled-recycle run", unit: "K" },
    ],
    note: "Validity. The engine's run is its single adiabatic pass at the isentropic efficiency the case declares, at the flow it is given: the fall of "
      + "efficiency away from the design point is outside it. The mixing uses a constant heat capacity and one step of the iteration; the example prints the "
      + "discharge temperature the hot run itself gave, so the distance from a converged value is on screen. Speed control and suction {@throttling|throttling} need the "
      + "characteristic map; the unloading of a reciprocating machine needs a source that was not read. None of the three is evaluated.",
  },
  {
    n: 9,
    title: "Datasheet",
    body: "The result of a selection is a datasheet: the service (gas, flow, suction and discharge states), the type and the reason for it, the sections with "
      + "the state and the head of each, the intercoolers, the powers and the driver, and the origin of every figure that was not computed. The engine writes "
      + "one for each compressor whose design rules carry a `design {}` block (the file `design/<unit>/compressor` of the run). The driver rating is the staged "
      + "shaft power times a margin, 110 % by the API recommendation as Brown cites it (p.307); no standard motor size is selected. The electrical input is "
      + "computed only when the case declares a motor efficiency. The example prints the sheet of the air machine as the run wrote it, with the list of "
      + "defaulted inputs and the page of the source the engine gives for each.",
    formula: String.raw`W_d=f_d\sum_{i=1}^{N}W_{s,i},\qquad W_{s,i}=(1+\mu)\,\frac{\dot m\,H_i}{\eta_p}`,
    where: [
      { sym: "W_d", means: "the driver rating (`driverRating`)", unit: "W" },
      { sym: "f_d", means: "the driver margin (`driverMargin`)", unit: "-" },
      { sym: "N", means: "the number of sections (`nStages`)", unit: "-" },
      { sym: "W_{s,i}", means: "the shaft power of section i (`stageN_power`); their sum is `powerShaft`", unit: "W" },
      { sym: "\\mu", means: "the mechanical loss as a fraction of the gas power", unit: "-" },
      { sym: "\\dot m", means: "the mass flow", unit: "kg/s" },
      { sym: "H_i", means: "here, the polytropic head of section i (`stageN_head`)", unit: "J/kg" },
      { sym: "\\eta_p", means: "the polytropic efficiency of the section (`stageN_etaPoly`)", unit: "-" },
    ],
    note: "The intercoolers are listed in the sheet with their duties; they are not placed as exchangers of the flowsheet. The sheet is an estimate to "
      + "open an enquiry with, in the manner of the source; the maker's datasheet replaces it.",
  },
];

export const CC_LIMITS: readonly LessonLimit[] = [
  { id: "chart-convention",
    title: "The chart is a convention, measured on a figure",
    body: "The boxes are the engine's reading of one book's figure, good to about 3 % of an edge. A maker's envelope for a model will not follow them, "
      + "and a point near an edge is not decided by this chart. Where two regions overlap the engine takes the first in its list, a tie-break the source does not give." },
  { id: "no-map",
    title: "No characteristic map: no surge line, no stonewall, no speed control",
    body: "The engine's compressor is one adiabatic pass at the flow it is given. It holds no head-flow map, so neither a surge line nor a choke flow is computed: the minimum flow "
      + "of the anti-surge example is a fraction set by the reader, and the shut-off head is a multiple set by the reader. Surge itself is a dynamic instability set by the map and by the volume downstream; "
      + "the chapter gives only the steady cost of staying away from it. Speed control and suction throttling need the same map, and the unloading of a reciprocating machine "
      + "a source this chapter did not read; none is evaluated." },
  { id: "one-section",
    title: "The pressure limit uses one exponent and a constant efficiency",
    body: "The maximum discharge pressure is computed at the exponent of the engine's first stage for every section, with the efficiency held at its design value. "
      + "The casing, the rod load and the temperature limits that stop a real machine earlier are left out." },
  { id: "recycle-one-step",
    title: "The hot recycle is one step of an iteration",
    body: "The suction temperature of the hot-recycle run is the mixture of the fresh gas and the discharge of the cooled run, with a constant heat capacity. "
      + "The run's own discharge is higher, and the example prints by how much." },
  { id: "peq-recorded",
    title: "The plant's four compressors are a recorded run",
    body: "They were read from a run of the engine on the reference plant, which takes too long for a page to wait on. The numbers do not follow the controls; "
      + "they are as the engine printed them on the date shown." },
  { id: "authored",
    title: "The service table is authored",
    body: "The table of seven service characteristics is written for this chapter in its own words. Nothing in it is computed and no source was read for any cell." },
  { id: "no-speed-no-cylinder",
    title: "Specific speed and rod load are definitions here",
    body: "The engine holds no shaft speed and sizes no cylinder. The specific speed of the example is the page's arithmetic at stated speeds, with no band per type, "
      + "and the rod load is given as a force balance without a number: neither a band nor a frame rating was read from a source." },
];

export const CC_QUIZ: readonly QuizQuestion[] = [
  {
    id: "same-power", steps: [2],
    q: "The same actual inlet volume flow and the same pressure ratio are required of air and of a lighter gas at the same suction state. Which quantities change most?",
    options: [
      "The power, in proportion to the molar mass",
      "The mass flow and the head per kilogram, the power much less",
      "None: the machine does the same work on every gas",
      "The suction pressure",
    ],
    correct: 1,
    feedback: "The molar mass cancels from the power; it remains in the mass flow and in the head per kilogram.",
    origins: ["page"],
  },
  {
    id: "two-numbers", steps: [1],
    q: "Which two numbers locate a duty on the selection chart?",
    options: [
      "Power and discharge temperature",
      "Mass flow and molar mass",
      "Actual inlet flow and pressure ratio",
      "Suction pressure and driver speed",
    ],
    correct: 2,
    feedback: "The chart's axes are the actual inlet volume flow and the overall pressure ratio.",
    origins: ["page"],
  },
  {
    id: "overlap", steps: [1],
    q: "A duty lies inside two regions of the chart. What decides the type the engine selects?",
    options: [
      "The efficiency of each",
      "The order of the engine's list, a convention the source does not give",
      "The cheaper machine",
      "The one with the larger region",
    ],
    correct: 1,
    feedback: "The source gives no tie-break; the engine takes the first region in its list and records it in the sheet.",
    origins: ["page"],
  },
  {
    id: "closed-valve", steps: [7],
    q: "The valve after a positive-displacement compressor is closed. What limits the discharge pressure?",
    options: [
      "Nothing in the machine's principle: the driver, the casing or a relief valve",
      "The discharge pressure of the flow diagram",
      "The suction pressure",
      "The intercooler",
    ],
    correct: 0,
    feedback: "The machine continues to displace its volume until one of the three stops it, so the relief valve must pass its whole flow.",
    origins: ["page"],
  },
  {
    id: "recycle-cost", steps: [8],
    q: "The demand falls below the minimum flow of a centrifugal machine and the anti-surge valve opens. Which statement holds?",
    options: [
      "The machine passes the minimum flow, the power stays high, and the recycled gas returns warm unless it is cooled",
      "The power falls in proportion to the demand",
      "The recycled gas returns cold",
      "The energy per kilogram delivered is unchanged",
    ],
    correct: 0,
    feedback: "The machine still compresses the total flow, so the power does not follow the demand, and the energy per kilogram delivered rises.",
    origins: ["page"],
  },
  {
    id: "sections", steps: [5],
    q: "What sets the number of sections the engine gives a centrifugal compressor?",
    options: [
      "The minimum total power",
      "The fewest sections whose hottest discharge is within the temperature limit",
      "One section per impeller",
      "The pressure ratio divided by a fixed ratio per section",
    ],
    correct: 1,
    feedback: "The engine takes the fewest sections, with equal ratios and the cooler drops, for which the hottest discharge is within the limit; it does not minimise the power.",
    origins: ["page"],
  },
];
