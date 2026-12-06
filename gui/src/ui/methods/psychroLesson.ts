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
  The psychrometric-chart lesson, as DATA, for the same reason the McCabe and
  Kremser ones are: prose is the part of a tool that rots with nothing
  failing, and an argument held as data can be asserted to still run end to
  end.

  The tool that renders it is defined inline in MethodsWorkspace.tsx (it takes
  the catalogue and the case-local component files as props, and shares
  HandOffFooter with its neighbours there).

  THE ORDER IS THE POINT, and it is different from the staircase tools.  A
  McCabe diagram is a CONSTRUCTION: you draw lines and the answer falls out.
  A psychrometric chart is a MAP: nothing is constructed, every point is a
  state of moist gas, and the lesson is learning to read a process as a
  DIRECTION on it.  So the page defines the coordinates first (what a point
  IS), then the two curve families that bound and grade them, then the one
  temperature that is a balance rather than a reading -- and only after the
  chart itself does it draw the four moves the common humid-gas processes
  are built from (C112 point 20: not EVERY process -- a steam injection or a
  desiccant wheel draws a different line), plus the pressure the whole page
  was drawn at.

  WHAT THE ENGINE ACTUALLY EMITS, checked against
  src/propertyOps/PsychrometricChart.cpp before this prose was written:
  four curve families and no others -- `saturation`, `rh:<phi>`,
  `adiabatic:<Tas>` (the adiabatic-saturation locus) and `wetbulb:<Tas>`
  (the TRUE wet bulb, slope scaled by Le^(2/3), emitted only when the
  package can give a gas diffusivity and a thermal conductivity).  There
  are NO enthalpy lines and NO process paths, and the lesson says so
  rather than describing a chart the reader does not have.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const PSYCHRO_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Every point is a state of moist gas",
    body: "This is a map, not a graph.  Across the bottom is the dry-bulb "
      + "temperature — an ordinary thermometer held in the stream (\"dry\" "
      + "only to tell it from the wet-bulb one of step 3).  Up the "
      + "side is the humidity ratio Y, the mass of vapour carried per unit "
      + "mass of dry carrier gas: for air and water, the kilograms of water "
      + "vapour riding with each kilogram of dry air.  Fix those two and the state of the moist "
      + "gas is fixed; everything else the chart shows you is a property "
      + "read off at that point, not a third coordinate you get to set: the "
      + "relative humidity (how full the gas is, step 2), the dew point (the "
      + "temperature at which cooling would first make it drop liquid, "
      + "step 2), the wet-bulb temperature (what a wet wick reads, step 3) "
      + "and the adiabatic-saturation temperature (where the gas would land "
      + "if it evaporated liquid into itself until full, step 3).  The "
      + "curves are computed for the pair you name, so the carrier's molar "
      + "mass is part of the answer and not a decoration.  Two numbers fix a "
      + "state, but not yet how much vapour the gas can carry at all; that "
      + "ceiling is step 2.",
    formula: String.raw`Y = \frac{M_v}{M_c} \cdot \frac{p_v}{P - p_v} \qquad [\text{kg vapour / kg dry gas}]`,
    where: [
      { sym: "Y", means: "The humidity ratio: kg of condensable vapour carried "
        + "by one kg of dry carrier gas.  The dry-carrier denominator is not "
        + "a convention, it is the reason the chart works — a heater, a dryer "
        + "or a cooling coil leaves the dry carrier untouched, so per kg of "
        + "it every balance on this page is a subtraction between two points. "
        + " (Kremser's Y is a solute mole ratio and the shortcut column's is "
        + "a reduced stage coordinate: three quantities, one letter, all "
        + "reachable from the same menu.)", unit: "kg vapour / kg dry gas" },
      { sym: "M_v", means: "The molar mass of the condensable, from its own "
        + "component record.", unit: "g/mol" },
      { sym: "M_c", means: "The molar mass of the carrier.  This ratio is why "
        + "the chart is computed rather than copied out of a book: swap "
        + "nitrogen for air and every humidity ratio on the page moves.",
        unit: "g/mol" },
      { sym: "p_v", means: "The partial pressure of the vapour in the moist "
        + "gas — what fixes Y at a given total pressure.", unit: "Pa" },
      { sym: "P", means: "The total pressure the whole chart is drawn at.  It "
        + "appears in the definition of Y and on neither axis, which is "
        + "exactly why a psychrometric chart is not portable between "
        + "pressures — step 5 is about that.", unit: "Pa" },
    ],
    note: "The dry basis is the whole trick.  The dry carrier is the one "
      + "thing that passes through a heater, a dryer or a cooling coil "
      + "unchanged — nothing condenses it and nothing evaporates it — so per "
      + "kilogram of it every balance on this chart is a subtraction between "
      + "two points.",
  },
  {
    n: 2,
    title: "The saturation curve is the ceiling; relative humidity is the family under it",
    body: "At each temperature the gas can hold only so much vapour: the "
      + "vapour's partial pressure cannot exceed the condensable's saturation "
      + "pressure P_sat(T), which climbs steeply with temperature.  Converted "
      + "to Y, that bound is the saturation curve, and it is the top edge of "
      + "the habitable chart — a point above it is not a state of unsaturated "
      + "gas at all, it is gas plus a mist.  Relative humidity is how far up "
      + "you are: φ = p_v/P_sat(T), a ratio of pressures and not of "
      + "humidities, so each φ curve is the saturation curve scaled at every "
      + "temperature.  That says how full a gas is, but not what a wet "
      + "surface in it will do; for that we need a temperature that comes "
      + "from a balance, in step 3.",
    formula: String.raw`\begin{aligned}
\varphi &= \frac{p_v}{P_\mathrm{sat}(T)}\\[4pt]
Y(\varphi, T) &= \frac{M_v}{M_c} \cdot \frac{\varphi\, P_\mathrm{sat}(T)}{P - \varphi\, P_\mathrm{sat}(T)}\\[4pt]
\text{saturation:}\quad \varphi &= 1
\end{aligned}`,
    where: [
      { sym: "\\varphi",
        means: "The relative humidity: the vapour's actual partial "
        + "pressure over the saturation pressure at the same temperature.  A "
        + "ratio of pressures, not of humidity ratios — the two are close but "
        + "not equal, and saturation is φ = 1.  Charts and dialogs usually "
        + "enter it as a percentage.", unit: "dimensionless" },
      { sym: "P_\\mathrm{sat}",
        means: "The saturation vapour pressure of the pure "
        + "condensable at T, from that component's own vapour-pressure model. "
        + " It is the ceiling the whole chart hangs from, a property of the "
        + "condensable alone, and it does not move when the total pressure "
        + "does.", unit: "Pa" },
      { sym: "T", means: "The dry-bulb temperature — what an ordinary "
        + "thermometer in the stream reads, and the chart's abscissa.",
        unit: "°C on the axis (K internally)" },
    ],
    note: "Because P_sat(T) sits in the denominator, relative humidity moves "
      + "when nothing is added or removed: heat the gas at constant Y and φ "
      + "falls, purely because the ceiling rose.  That is why Y is the "
      + "variable you can do a mass balance in and φ is not.  It is also why "
      + "the dew point — where cooling at constant Y and constant P first "
      + "meets the saturation curve — is a horizontal walk to the left, and "
      + "is a property of Y at the given P (the curves stop before the boiling "
      + "point; see the limits).",
  },
  {
    n: 3,
    title: "Wet bulb is a balance, not another thermometer reading",
    body: "Wrap a bulb in a wet wick and hold it in the stream.  Liquid "
      + "evaporates and takes latent heat out of the bulb; the gas, now the "
      + "warmer of the two, feeds sensible heat back in.  The reading settles "
      + "where the two rates cancel, and that steady value is the wet-bulb "
      + "temperature.  It is not the temperature of the gas — it is the "
      + "temperature a free liquid surface reaches while sitting in that gas "
      + "— and it is not, in general, the floor of adiabatic humidification: "
      + "that floor is the adiabatic-saturation temperature of the next "
      + "step, and the two coincide only when the Lewis number is close to "
      + "one (it is heat diffusivity over vapour diffusivity, defined below), "
      + "as it nearly is for air and water.  Counted "
      + "per kilogram of the same "
      + "dry carrier, moist-gas enthalpy is sensible plus latent, and along "
      + "an adiabatic-saturation line the sensible heat given up is very "
      + "nearly the latent heat taken in — so the constant-enthalpy lines and "
      + "the adiabatic-saturation lines almost coincide, and an adiabatic "
      + "humidification reads as a nearly straight line at all (neither family is exactly straight, since the humid heat depends on Y).  With the coordinates, the ceiling and these two "
      + "balance temperatures in hand, step 4 draws what is done to the gas.",
    formula: String.raw`\begin{aligned}
\text{adiabatic saturation:}\quad & c_s (T - T_\mathrm{as}) = \left( Y_\mathrm{sat}(T_\mathrm{as}) - Y \right) \lambda(T_\mathrm{as})\\
\text{humid heat:}\quad & c_s = c_\mathrm{p,carrier} + Y\, c_\mathrm{p,vapour}\\
\text{moist-gas enthalpy:}\quad & h = c_s (T - T_0) + Y\, \lambda(T_0) \qquad [\text{per kg dry gas}]\\
\text{true wet bulb:}\quad & \text{same anchor, slope} \times \mathrm{Le}^{2/3}, \quad \mathrm{Le} = \alpha / D_\mathrm{AB}
\end{aligned}`,
    where: [
      { sym: "T_\\mathrm{as}",
        means: "The adiabatic-saturation temperature: what the "
        + "gas would reach if it saturated itself by evaporating the "
        + "condensable into it with no heat crossing the boundary.  It comes "
        + "from an energy balance on the gas, and it labels a whole family — "
        + "every state on that line has this adiabatic-saturation "
        + "temperature.", unit: "°C" },
      { sym: "T_\\mathrm{wb}",
        means: "The true wet-bulb temperature: what a wet wick "
        + "in the stream settles at, where latent heat leaving the surface "
        + "and sensible heat arriving from the gas cancel.  It comes from the "
        + "ratio of heat transfer to mass transfer, so it carries the Lewis "
        + "number.  It is a different quantity from T_as and equals it only "
        + "when Le = 1.  Air and water have Le of about 0.85 to 0.9, near "
        + "enough that the two temperatures differ by well under a kelvin, "
        + "which is why a printed air-water chart can use one family for both.", unit: "°C" },
      { sym: "Y_\\mathrm{sat}",
        means: "The humidity ratio on the saturation curve: the "
        + "most vapour the gas can carry at that temperature and pressure.  "
        + "It is the top edge of the habitable chart and the anchor point of "
        + "every adiabatic and wet-bulb line.",
        unit: "kg vapour / kg dry gas" },
      { sym: "c_s", means: "The humid heat: the heat needed to raise one kg "
        + "of dry carrier gas and the vapour riding with it by one kelvin.  "
        + "It is named on the same dry basis as Y, which is what makes it the "
        + "slope-setter of the adiabatic line.",
        unit: "J/(kg dry gas·K)" },
      { sym: "c_\\mathrm{p,carrier}",
        means: "The specific heat of the dry carrier gas, "
        + "per kg of it.", unit: "J/(kg·K)" },
      { sym: "c_\\mathrm{p,vapour}",
        means: "The specific heat of the vapour, per kg of "
        + "vapour — which is why it is multiplied by Y in the humid heat.",
        unit: "J/(kg·K)" },
      { sym: "\\lambda",
        means: "The latent heat of vaporisation per kg, at the "
        + "anchor temperature.  It is the price of evaporation, and being in "
        + "the denominator it is what makes the adiabatic line shallow.",
        unit: "J/kg" },
      { sym: "h", means: "The moist-gas enthalpy, per kg of dry gas — the "
        + "same basis again.  Its two terms are the sensible heat of the "
        + "mixture and the latent heat the vapour brought with it.",
        unit: "J/kg dry gas" },
      { sym: "T_0", means: "The enthalpy datum temperature.  Its value is a "
        + "convention: only enthalpy differences between two states on the "
        + "chart mean anything.", unit: "°C" },
      { sym: "\\mathrm{Le}",
        means: "The Lewis number: thermal diffusivity over mass "
        + "diffusivity — how fast heat spreads compared with how fast the "
        + "vapour does.  It is the single number that separates the two "
        + "temperatures above, and Le of about 0.85 to 0.9 for air-water is why they are so "
        + "often treated as one.", unit: "dimensionless" },
      { sym: "\\alpha", means: "Thermal diffusivity of the gas.",
        unit: "m²/s" },
      { sym: "D_\\mathrm{AB}",
        means: "Diffusivity of the vapour in the carrier gas.",
        unit: "m²/s" },
    ],
    note: "The two temperatures are not the same quantity.  The "
      + "adiabatic-saturation temperature comes from an energy balance on gas "
      + "saturated to the end; the wet-bulb temperature comes from the ratio "
      + "of heat transfer to mass transfer at a wet surface, and that ratio "
      + "brings in the Lewis number Le = α/D_AB.  They coincide when Le ≈ 1, "
      + "and air-water, at 0.85 to 0.9, is close enough — a "
      + "near-coincidence of two transport properties, not a law.  This chart draws "
      + "them as separate families, dashed for adiabatic saturation and dotted "
      + "for the true wet bulb, so a pair with Le ≠ 1 shows the gap instead "
      + "of hiding it.",
  },
  {
    n: 4,
    title: "Four moves, and the common humid-gas processes are built from them",
    body: "Heating is horizontal to the right: nothing is added, Y is "
      + "unchanged, and relative humidity falls because the ceiling rose.  "
      + "Cooling is horizontal to the left until the saturation curve — that "
      + "meeting point is the dew point — and further cooling can only run "
      + "down the curve, the gas staying saturated at the surface "
      + "temperature while the difference in Y drops out as liquid.  That is "
      + "dehumidification, and for an ideal coil (all the gas touches the "
      + "cold surface) the chart gives the condensate directly: the "
      + "vertical drop, in kg per kg of dry gas.  Adiabatic humidification "
      + "runs up an adiabatic-saturation line towards saturation (for air "
      + "and water, practically a wet-bulb line) — liquid evaporates, Y "
      + "rises, and the gas pays the latent heat out of its own temperature.  "
      + "Mixing two streams puts the mixed state on the straight segment "
      + "joining them, dividing it in the inverse ratio of the two dry-gas "
      + "flows.  These four cover heating, cooling coils, evaporative "
      + "coolers, dryers and mixing boxes; they are not every process -- "
      + "steam injected into the gas or a desiccant that adsorbs its vapour "
      + "draws a line of its own, set by its own balance.",
    formula: String.raw`\begin{aligned}
\text{heating / cooling:}\quad & Y \text{ constant, move along } T\\
\text{dehumidification:}\quad & \text{condensate} = Y_\mathrm{in} - Y_\mathrm{sat}(T_\mathrm{surface})\\
\text{adiabatic humidification:}\quad & \text{up an adiabatic-saturation line, bounded below by } T_\mathrm{as}\\
\text{mixing:}\quad & Y_m = \frac{G_1 Y_1 + G_2 Y_2}{G_1 + G_2}, \quad G = \text{dry-gas mass flow}
\end{aligned}`,
    where: [
      { sym: "Y_\\mathrm{in}",
        means: "The humidity ratio of the gas entering the "
        + "operation.", unit: "kg vapour / kg dry gas" },
      { sym: "T_\\mathrm{surface}",
        means: "The temperature of the coil surface the gas "
        + "touches — not the gas temperature.  The formula is the ideal-coil "
        + "limit; a real coil lets part of the stream bypass, as the note "
        + "below says.  Condensation is set by how "
        + "cold the metal is, which is why a coil can dehumidify air that is "
        + "nowhere near saturated in the bulk.", unit: "°C" },
      { sym: "Y_m", means: "The humidity ratio of the mixed stream: the "
        + "dry-gas-weighted average of the two feeds, which is why the mixed "
        + "state lands on the straight segment joining them.  It is exact "
        + "precisely because the weighting basis — dry gas — is conserved "
        + "through the mixing.", unit: "kg vapour / kg dry gas" },
      { sym: "G", means: "The dry-gas mass flow of a stream: the weight each "
        + "feed carries in the lever rule.", unit: "kg dry gas/s" },
    ],
    note: "The mixing rule is the lever rule again — the same geometry as the "
      + "flash's tie line and the extraction triangle, and for the same "
      + "reason: Y and h are both averages weighted by the dry-gas flow.  Two "
      + "moves compose into a "
      + "dryer: heat the gas (right), then pass it over the wet solid, where "
      + "it picks up moisture along an adiabatic-saturation line (up and "
      + "left).  Two more compose into a cooling coil: not all of the stream "
      + "reaches the cold surface, so the outlet sits on the mixing line "
      + "between saturated gas at the surface and feed that went through "
      + "untouched.",
  },
  {
    n: 5,
    title: "One chart, one pressure",
    body: "Steps 1 to 4 answer the question: a state is a point fixed by "
      + "two coordinates, the curves grade how full it is, and a process is "
      + "one of four directions.  One caution remains, the commonest error "
      + "in using the chart.  The total pressure is in the definition of Y and is nowhere on the "
      + "axes.  Every curve on this page was drawn at the pressure in the "
      + "setup, and at any other pressure the whole family moves: hold T and "
      + "φ and the vapour's partial pressure does not change — it depends "
      + "only on those two — while the dry gas is thinner, so Y rises as P "
      + "falls.  This is the classic altitude trap.  A chart printed for sea "
      + "level and read in a city a kilometre up understates the humidity "
      + "ratio of every state on it, and a dryer or a coil sized from it is "
      + "sized for a gas that is not there.",
    formula: String.raw`Y = \frac{M_v}{M_c} \cdot \frac{p_v}{P - p_v} \quad \longrightarrow \quad Y \text{ rises as } P \text{ falls, at fixed } T \text{ and } \varphi`,
    note: "The remedy is not a correction factor: P is a knob here, so redraw "
      + "the chart at the pressure you actually have.  The same applies, far "
      + "more strongly, to a pressurised or a vacuum dryer.  What does not "
      + "move with total pressure is P_sat(T) itself, a property of the "
      + "condensable alone.",
  },
];

export const PSYCHRO_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "one-pressure",
    title: "Every curve is drawn at one total pressure.",
    body: "The pressure you set enters every humidity ratio on the page and "
      + "appears on neither axis, so a chart is not portable between "
      + "pressures. Nothing here warns you when you read a state off a chart "
      + "drawn at another P — the tool can only redraw at the pressure you "
      + "give it.",
  },
  {
    id: "curve-cut",
    title: "The curves stop before the vapour dominates.",
    body: "As P_sat approaches P the gas becomes pure vapour and Y runs to "
      + "infinity, so the engine cuts every curve where the vapour would "
      + "exceed 65 % of the total pressure: an asymptote carries no "
      + "information and would flatten the rest of the chart onto the axis.",
  },
  {
    id: "mixing-chord",
    title: "The mixing chord is exact in Y and nearly right in T.",
    body: "What mixes linearly is enthalpy, and the humid heat carries a "
      + "Y·c_p,vapour term, so the true mixed state sits a little off the "
      + "straight segment when the two streams differ in both temperature "
      + "and humidity.",
  },
  {
    id: "dry-basis-elsewhere",
    title: "Other chapters use the dry basis under other letters.",
    body: "Absorption makes the same move for the same reason when it works "
      + "in mole ratios per mole of solute-free carrier; Kremser's Y is such "
      + "a mole ratio and the shortcut column's is a reduced stage "
      + "coordinate: three quantities, one letter.",
  },
  {
    id: "ideal-gas",
    title: "Y comes from Dalton's law and the ideal gas.",
    body: "The humidity ratio (M_v/M_c)·p_v/(P − p_v) assumes carrier and "
      + "vapour both behave ideally and mix without interacting. At ambient "
      + "conditions the error is small; at elevated pressure it is not, and "
      + "no fugacity coefficient and no Poynting correction is applied "
      + "anywhere on this chart.",
  },
  {
    id: "pure-condensable",
    title: "The ceiling is the pure condensable's vapour pressure.",
    body: "The saturation curve is P_sat(T) of the condensable on its own. A "
      + "liquid that is not pure — a brine, a sugar solution, moisture bound "
      + "in a porous solid — has a lower vapour pressure and comes to "
      + "equilibrium with gas below saturation. No water activity and no "
      + "sorption isotherm appears on this chart, so the ceiling it draws is "
      + "the highest a real drying medium could reach and usually not the one "
      + "it does.",
  },
  {
    id: "wetbulb-needs-transport",
    title: "The true wet-bulb family is drawn only if the transport data exist.",
    body: "It needs a gas diffusivity (Fuller) and a thermal conductivity "
      + "(Eucken) to form the Lewis number; a component whose record carries "
      + "no diffusion volume simply yields no wet-bulb lines. Their absence "
      + "means the data was missing, never that Le = 1 and the two families "
      + "coincide — and the run says which of those it is, "
      + "naming the reason no line was drawn. Le is also evaluated once per line, at its saturation "
      + "anchor and in a carrier-dominated gas, rather than along it.  The "
      + "wet-bulb slope is scaled by Le^(2/3), so for air-water the gap "
      + "between the two families is a few per cent of the slope.",
  },
  {
    id: "no-enthalpy-lines",
    title: "There is no enthalpy scale on this chart.",
    body: "The engine emits four families — saturation, relative humidity, "
      + "adiabatic saturation, wet bulb — and nothing else. The enthalpy "
      + "expression above explains why the adiabatic lines are straight; it "
      + "is not a set of lines you can read kJ/kg off, and an energy balance "
      + "on a dryer or a coil has to be written out rather than traced.",
  },
  {
    id: "no-process-paths",
    title: "It is a state map; it does not run your process.",
    body: "The four moves are constructions you draw on it. Nothing here "
      + "integrates a dryer, sizes a coil, or checks that the condensate you "
      + "read off actually leaves. Choupo's own unit operations do the "
      + "material and energy balances — this page is what you read to know "
      + "what those balances mean.",
  },
  {
    id: "carrier-is-not-air",
    title: "Air is the default carrier; nitrogen reads 3.4 % high as a stand-in.",
    body: "Y is proportional to M_v/M_c, so the carrier's molar mass scales "
      + "the whole chart: nitrogen at 28.013 against air at 28.96 puts every "
      + "humidity ratio about 3.4 % above a printed air chart.  The page "
      + "opens on air, the lumped pseudo-component the catalogue's air "
      + "record declares (together with the ideal-gas Cp the adiabatic and "
      + "wet-bulb families need).  The carrier list offers every component "
      + "whose record declares “noncondensable true;”, so nitrogen "
      + "stays one pick away, and a chart drawn for it moves up by that "
      + "factor against the printed one.",
  },
];

// ---- the quiz (C158) ---------------------------------------------------------

export const PSYCHRO_QUIZ: readonly QuizQuestion[] = [
  {
    id: "two-coordinates", steps: [1],
    q: "The chart is drawn on dry-bulb temperature and humidity ratio.  "
      + "How is the relative humidity of a state obtained?",
    options: [
      "It is a third coordinate you set independently",
      "It is read off at the point, since the two coordinates already fix "
        + "the state of the moist gas",
      "It equals the humidity ratio divided by 100",
    ],
    correct: 1,
    feedback: "Fixing the dry-bulb temperature and the humidity ratio fixes "
      + "the state; relative humidity, dew point, wet bulb and enthalpy "
      + "are properties read off the point, not coordinates (step 1).",
    hint: "Read Y on the axis, not the relative-humidity curve, and ask how many numbers the two axes already fix (step 1).",
    hintStep: 1,
  },
  {
    id: "heating-phi", steps: [2, 4],
    q: "Moist gas is heated with no vapour added or removed.  What happens "
      + "to its humidity ratio and its relative humidity?",
    options: [
      "Both fall",
      "Both stay the same",
      "The humidity ratio is unchanged and the relative humidity falls, "
        + "because the saturation ceiling rose",
      "The humidity ratio rises and the relative humidity is unchanged",
    ],
    correct: 2,
    feedback: "Heating is a horizontal move to the right at constant Y "
      + "(step 4).  Relative humidity is a ratio to the saturation pressure "
      + "at the same temperature, which climbs steeply, so it falls "
      + "without anything leaving the gas (step 2).",
    hint: "Read Y on the axis before and after the move (step 4), and the denominator of the relative-humidity formula (step 2).",
    hintStep: 2,
  },
  {
    id: "wet-bulb", steps: [3],
    q: "What does a wet-bulb thermometer read?",
    options: [
      "The temperature of the gas",
      "The temperature a free liquid surface reaches in that gas, where "
        + "evaporative cooling and the heat arriving from the gas cancel",
      "The dew point of the gas",
      "The temperature at which the gas has 100 % humidity ratio",
    ],
    correct: 1,
    feedback: "The wick settles where latent heat leaving balances sensible "
      + "heat arriving (step 3).  It is not the gas temperature, and it "
      + "equals the adiabatic-saturation temperature only when the Lewis "
      + "number is close to one, as it is for air and water.",
    hint: "Ask what balances at the wick: what leaves it, and what arrives (step 3).",
    hintStep: 3,
  },
  {
    id: "pressure-trap", steps: [5],
    q: "A chart printed for sea level is read in a city a kilometre above "
      + "it.  What error does the lesson warn about?",
    options: [
      "None: the saturation curve is the same at every pressure",
      "The humidity ratio of every state is overstated",
      "The humidity ratio of every state is understated, because the dry "
        + "gas is thinner at the lower pressure",
    ],
    correct: 2,
    feedback: "Total pressure is in the definition of Y but on neither "
      + "axis.  At fixed T and relative humidity the vapour partial "
      + "pressure is unchanged while the dry gas is thinner, so Y is "
      + "higher at the lower pressure and the sea-level chart understates "
      + "it (step 5).",
    hint: "Find where the total pressure P sits in the formula for Y (step 5, and the formula of step 1).",
    hintStep: 5,
  },
];

/** The prediction of the chapter, answered by two states the engine reads. */
export const PSYCHRO_PREDICTIONS = [
  {
    id: "chart-more-water",
    q: "Which air carries more water in each kilogram of dry air: air at 30 °C and 50 % relative humidity, or misty air at 10 °C and 95 %?",
    options: ["The warm air (30 °C, 50 %)", "The misty air (10 °C, 95 %)", "The same"],
    why: "Ordered from the engine's humidity ratio Y at each of the two states: "
      + "the kilograms of water per kilogram of dry air, which the percentage does not say.",
  },
] as const;

/** The two states the prediction compares (their numbers are the question's own). */
export const PREDICTION_STATES = [
  { TC: 30, RHpct: 50 },
  { TC: 10, RHpct: 95 },
] as const;
