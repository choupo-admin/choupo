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
  Psychrometrics, the chapter, as DATA (C535, docs/design/c535-handbook-chapter.md):
  prose is the part of a page that rots with nothing failing, and a chapter
  held as data can be asserted section by section.

  THE FORM IS A HANDBOOK CHAPTER.  Each step is one SECTION, titled by the
  quantity it defines: the definition, the relation with its units, how the
  engine evaluates it, its validity.  The page (PsychroTool.tsx) draws the
  chart first, then the sections in this order, worked examples where their
  quantity is defined, the problems last.

  THE RELATIONS ARE THE ENGINE'S, read in src/propertyOps/PsychrometricChart.cpp
  (PsychrometricChart::run) before this prose was written, and PSYCHRO_CITES
  holds the fragments each section relies on (gui/tests/psychroLesson.test.ts
  resolves every one).  Where the engine's relation is not the textbook's the
  section says which is which:
    * the state point's adiabatic-saturation balance takes the humid heat at
      the SATURATED end, Y_sat(T_as), not at the entering gas's Y;
    * the wet bulb is that same balance with the humid-heat term multiplied
      by Le^(2/3), Le evaluated once in the dry carrier;
    * the enthalpy multiplies the heat capacities AT the dry-bulb temperature
      by the temperature in degrees Celsius, not their mean from the datum;
    * the dew point is a bisection on the package's one saturation-pressure
      function (no frost-point branch in the operation), down to -60 degC.
  The engine draws four curve families and no others (`saturation`,
  `rh:<phi>`, `adiabatic:<Tas>`, `wetbulb:<Tas>`): no enthalpy lines and no
  process paths, and the chapter says so.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** One citation of the engine: the symbol's definition must hold the fragment. */
export interface PsychroCite { readonly file: string; readonly symbol: string; readonly contains: string }

const OP = "src/propertyOps/PsychrometricChart.cpp";
const RUN = "PsychrometricChart::run";

/** The engine statements the sections rely on (a symbol and a fragment, never a line number). */
export const PSYCHRO_CITES: Readonly<Record<string, PsychroCite>> = {
  humidityRatio: { file: OP, symbol: RUN, contains: "const double Yst = ratio * pv / (P - pv);" },
  fromY: { file: OP, symbol: RUN, contains: "pv = P * Yg / (ratio + Yg);" },
  curveCut: { file: OP, symbol: RUN, contains: "const double PV_CAP = 0.65 * P;" },
  dewPoint: { file: OP, symbol: RUN, contains: "double lo = -60.0, hi = Tst;" },
  balance: { file: OP, symbol: RUN, contains: "const double F = Ym - kScale * cs * (Tst - m) / lm - Yst;" },
  humidHeatAtSaturation: { file: OP, symbol: RUN, contains: "const double cs = cpMass(*carrier, Tm) + Ym * cpMass(*cond, Tm);" },
  lineHumidHeat: { file: OP, symbol: RUN, contains: "cs = cpc + (Y > 0 ? Y : 0.0) * cpv;" },
  wetBulb: { file: OP, symbol: RUN, contains: "Twb = solveWb(std::pow(Le_st, 2.0 / 3.0));" },
  lewis: { file: OP, symbol: RUN, contains: "const double alpha = kg / (rho * cpMass(*carrier, Tst_K));" },
  enthalpy: { file: OP, symbol: RUN, contains: "+ Yst * (lamAt(273.15) + cpMass(*cond, Tst_K) * Tst)) / 1000.0;" },
  latentHeat: { file: "src/thermo/Component.cpp", symbol: "Component::Hvap_latent",
    contains: "closures::watsonLatent(Hvap_Tb_, Tb_, T, Tc_)" },
};

/** The chapter's first paragraph: its summary (the one number follows it on the page, live). */
export const PSYCHRO_OPENING = "Psychrometry is the determination of the properties of a mixture of a "
  + "gas and a condensable vapour.  At a fixed total pressure \\(P\\) the state of such a mixture is "
  + "fixed by two independent properties.  The psychrometric chart plots the humidity ratio \\(Y\\), "
  + "the mass of vapour per unit mass of dry gas, against the dry-bulb temperature \\(T\\) at one "
  + "total pressure; every other property is read at the point \\((T, Y)\\).  The governing relation is "
  + "Dalton's law for a mixture of ideal gases, \\(Y = (M_v/M_c)\\,p_v/(P - p_v)\\), with \\(p_v\\) the "
  + "partial pressure of the vapour and \\(M_v\\), \\(M_c\\) the molar masses of vapour and carrier "
  + "gas.  The chart below is computed by the engine; the default is air and water at 101 325 Pa.";

export const PSYCHRO_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The psychrometric chart",
    body: "The chart is drawn for one carrier gas, one condensable vapour and one total pressure "
      + "\\(P\\), all three set in the controls.  Abscissa: the dry-bulb temperature \\(T\\), the "
      + "temperature of the gas itself, in °C.  Ordinate: the humidity ratio \\(Y\\), in kg of vapour "
      + "per kg of dry carrier gas.  The engine draws four families of lines.  (1) The saturation "
      + "curve \\(Y_\\mathrm{sat}(T)\\), heavy solid line: the upper bound of the single-phase region.  "
      + "(2) Lines of constant relative humidity \\(\\varphi\\), thin solid lines, at the values set in "
      + "the controls.  (3) Adiabatic-saturation lines, dashed: one from each anchor temperature on "
      + "the saturation curve.  (4) Wet-bulb lines, dotted: from the same anchors, with the slope "
      + "multiplied by \\(\\mathrm{Le}^{2/3}\\); they are drawn only where the gas diffusivity and the "
      + "thermal conductivity of the pair can be estimated.  The marker is the state point set in "
      + "the controls by its dry-bulb temperature and relative humidity; the table beside the "
      + "chart lists what the engine reports for it.  Every curve ends where the {@partial-pressure|partial pressure} "
      + "of the vapour would reach 0.65 P.",
    note: "Every relation of this chapter is stated as the engine evaluates it, in "
      + "src/propertyOps/PsychrometricChart.cpp (PsychrometricChart::run); where the textbook "
      + "relation differs, both are given and named.",
  },
  {
    n: 2,
    title: "Humidity ratio",
    body: "The humidity ratio \\(Y\\) is the mass of vapour carried by unit mass of dry carrier gas.  "
      + "The basis is the dry gas because the carrier is conserved through a heater, a cooler, a "
      + "dryer or a humidifier: per kilogram of it, the vapour balance between two states is the "
      + "difference of two values of \\(Y\\).  In a mixture of ideal gases the mole ratio of vapour to "
      + "carrier equals the ratio of their partial pressures (Dalton's law), which gives the first "
      + "relation below; the second is its inverse, used by the engine when a state is given by "
      + "\\(Y\\).  The molar masses are those of the two component records, so the chart of water in "
      + "nitrogen is not the chart of water in air.  Validity: both species ideal gases.  No "
      + "enhancement factor, {@fugacity|fugacity} coefficient or {@poynting-factor|Poynting correction} is applied; the error is "
      + "small at ambient pressure and grows with \\(P\\).",
    formula: String.raw`\begin{aligned}
Y &= \frac{M_v}{M_c} \cdot \frac{p_v}{P - p_v} \qquad [\text{kg vapour / kg dry gas}]\\[4pt]
p_v &= \frac{Y\, P}{M_v / M_c + Y}
\end{aligned}`,
    where: [
      { sym: "Y", means: "Humidity ratio: mass of condensable vapour per unit mass of dry carrier "
        + "gas.  (The absorption chapters use the same letter for a solute mole ratio.)",
        unit: "kg vapour / kg dry gas" },
      { sym: "M_v", means: "Molar mass of the condensable, from its component record.", unit: "g/mol" },
      { sym: "M_c", means: "Molar mass of the carrier gas, from its component record.", unit: "g/mol" },
      { sym: "p_v", means: "Partial pressure of the vapour in the mixture.", unit: "Pa" },
      { sym: "P", means: "Total pressure.  It enters the definition of Y and is on neither axis of "
        + "the chart.", unit: "Pa" },
    ],
  },
  {
    n: 3,
    title: "Saturation and relative humidity",
    body: "The partial pressure of the vapour cannot exceed the saturation pressure "
      + "\\(P_\\mathrm{sat}(T)\\) of the condensable at the gas temperature.  The humidity ratio at "
      + "\\(p_v = P_\\mathrm{sat}(T)\\) is the saturation humidity \\(Y_\\mathrm{sat}(T)\\), the "
      + "saturation curve of the chart; a point above it is a saturated gas carrying liquid.  The "
      + "relative humidity \\(\\varphi\\) is the ratio of the partial pressure of the vapour to the "
      + "saturation pressure at the same temperature.  It is a ratio of pressures, not of humidity "
      + "ratios: \\(Y/Y_\\mathrm{sat} = \\varphi\\,(P - P_\\mathrm{sat})/(P - \\varphi P_\\mathrm{sat})\\), "
      + "which is smaller than \\(\\varphi\\).  The engine takes \\(P_\\mathrm{sat}(T)\\) from the "
      + "{@vapour-pressure|vapour-pressure} model of the condensable's component record, the function a flash of that "
      + "component uses, and draws each line of constant \\(\\varphi\\) as \\(Y(\\varphi, T)\\).  "
      + "Validity: the liquid is the pure condensable; a solution, or moisture bound in a solid, "
      + "is in equilibrium with a lower vapour pressure (see Limits).",
    formula: String.raw`\begin{aligned}
\varphi &= \frac{p_v}{P_\mathrm{sat}(T)}\\[4pt]
Y(\varphi, T) &= \frac{M_v}{M_c} \cdot \frac{\varphi\, P_\mathrm{sat}(T)}{P - \varphi\, P_\mathrm{sat}(T)}\\[4pt]
Y_\mathrm{sat}(T) &= Y(1, T)
\end{aligned}`,
    where: [
      { sym: "\\varphi", means: "Relative humidity, a fraction; the controls and the engine's "
        + "report give it in per cent.", unit: "dimensionless" },
      { sym: "P_\\mathrm{sat}", means: "Saturation (vapour) pressure of the pure condensable at T.  "
        + "A property of the condensable alone: it does not depend on the total pressure.",
        unit: "Pa" },
      { sym: "T", means: "Dry-bulb temperature: the temperature of the gas.",
        unit: "°C on the chart, K in the relations" },
      { sym: "Y_\\mathrm{sat}", means: "Saturation humidity: the humidity ratio of gas saturated at T "
        + "and P.", unit: "kg vapour / kg dry gas" },
    ],
    note: "Because \\(P_\\mathrm{sat}\\) rises steeply with temperature, heating at constant \\(Y\\) "
      + "lowers \\(\\varphi\\) although no vapour is removed.  A mass balance is written in \\(Y\\), "
      + "never in \\(\\varphi\\).  As \\(P_\\mathrm{sat}\\) approaches \\(P\\) the saturation humidity "
      + "grows without bound, which is why the engine ends every curve at \\(p_v = 0.65\\,P\\).",
  },
  {
    n: 4,
    title: "Dew point of humid air",
    body: "The dew point \\(T_\\mathrm{dp}\\) is the temperature at which the gas becomes saturated "
      + "when it is cooled at constant total pressure and constant \\(Y\\), that is at constant "
      + "\\(p_v\\).  On the chart it is the abscissa of the point where the horizontal line through "
      + "the state meets the saturation curve.  It depends on \\(p_v\\) alone: at a given \\(P\\), on "
      + "\\(Y\\) alone and not on the dry-bulb temperature.  The engine solves the relation below "
      + "for \\(T_\\mathrm{dp}\\) by bisection between −60 °C and the dry-bulb temperature (80 "
      + "halvings).  Validity: the chart operation applies one saturation-pressure function, that "
      + "of the liquid, over the whole interval, without a frost-point branch, so below the "
      + "freezing point of the condensable the value reported is a dew point over the subcooled "
      + "liquid and not a frost point.  A dew point below −60 °C is reported as −60 °C.",
    formula: String.raw`P_\mathrm{sat}(T_\mathrm{dp}) = p_v = \frac{Y\, P}{M_v / M_c + Y}`,
    where: [
      { sym: "T_\\mathrm{dp}", means: "Dew point: the saturation temperature of the vapour at its "
        + "partial pressure in the gas.", unit: "°C" },
    ],
  },
  {
    n: 5,
    title: "Adiabatic saturation temperature",
    body: "The adiabatic-saturation temperature \\(T_\\mathrm{as}\\) is the temperature a gas reaches "
      + "when it is brought to saturation by evaporating the condensable into it with no heat "
      + "exchanged with the surroundings, the liquid being supplied at \\(T_\\mathrm{as}\\).  It is a "
      + "thermodynamic property of the state.  The energy balance, per kilogram of dry gas, "
      + "between the state \\((T, Y)\\) and the saturated outlet equates the sensible heat given "
      + "up by the humid gas to the {@latent-heat|latent heat} of the vapour added: the first relation below.  As "
      + "the engine evaluates it for the state point, \\(T_\\mathrm{as}\\) is the root of that "
      + "relation found by bisection between the dew point and the dry-bulb temperature, with the "
      + "latent heat \\(\\lambda\\) and both heat capacities evaluated at \\(T_\\mathrm{as}\\), and with "
      + "the humid heat \\(c_s\\) taken at the saturated end, \\(Y_\\mathrm{sat}(T_\\mathrm{as})\\).  The "
      + "textbook form, with the humid heat of the entering gas, at \\(Y\\), is the energy balance itself (the gas cooled at "
      + "constant \\(Y\\) to \\(T_\\mathrm{as}\\), then the vapour added at \\(T_\\mathrm{as}\\)); the engine's "
      + "\\(c_s\\) is larger by \\((Y_\\mathrm{sat}(T_\\mathrm{as}) - Y)\\,c_\\mathrm{p,vapour}\\), "
      + "so its \\(T_\\mathrm{as}\\) is biased high, by an amount that vanishes as the state approaches "
      + "saturation.  The dashed lines of the chart are the same balance drawn from each anchor "
      + "\\(T_\\mathrm{as}\\) toward higher \\(T\\), there with \\(c_s\\) re-evaluated once at the line's "
      + "own \\(Y\\); a state whose reported \\(T_\\mathrm{as}\\) equals an anchor temperature therefore "
      + "lies close to that dashed line, not exactly on it.",
    formula: String.raw`\begin{aligned}
\text{balance:}\quad & c_s (T - T_\mathrm{as}) = \left( Y_\mathrm{sat}(T_\mathrm{as}) - Y \right) \lambda(T_\mathrm{as})\\[4pt]
\text{engine, state point:}\quad & c_s = c_\mathrm{p,carrier}(T_\mathrm{as}) + Y_\mathrm{sat}(T_\mathrm{as})\, c_\mathrm{p,vapour}(T_\mathrm{as})\\[4pt]
\text{textbook:}\quad & c_s = c_\mathrm{p,carrier} + Y\, c_\mathrm{p,vapour}
\end{aligned}`,
    where: [
      { sym: "T_\\mathrm{as}", means: "Adiabatic-saturation temperature of the state; also the "
        + "anchor temperature that labels each dashed line.", unit: "°C" },
      { sym: "c_s", means: "Humid heat: the heat capacity of one kg of dry carrier gas and the "
        + "vapour it carries.", unit: "J/(kg dry gas·K)" },
      { sym: "c_\\mathrm{p,carrier}", means: "Ideal-gas heat capacity of the dry carrier, from its "
        + "component record, at the temperature named (a point value, not a mean).",
        unit: "J/(kg·K)" },
      { sym: "c_\\mathrm{p,vapour}", means: "Ideal-gas heat capacity of the vapour, from the "
        + "condensable's component record, at the temperature named.", unit: "J/(kg·K)" },
      { sym: "\\lambda", means: "Latent heat of vaporisation of the condensable at the temperature "
        + "named, from Watson's relation anchored at the heat of vaporisation at the normal "
        + "boiling point of the component record.", unit: "J/kg" },
    ],
  },
  {
    n: 6,
    title: "Wet-bulb temperature",
    defines: [
      { id: "wet-bulb-temperature", name: "Wet-bulb temperature",
        terms: ["wet-bulb temperature", "wet-bulb temperatures", "wet-bulb"] },
    ],
    body: "The wet-bulb temperature \\(T_\\mathrm{wb}\\) is the steady temperature of a small wetted "
      + "surface, the wick of a wet-bulb thermometer, in a stream of the gas.  It is fixed by a "
      + "balance of rates, not by an equilibrium: the heat transferred from the gas to the surface "
      + "equals the latent heat of the vapour that diffuses away from it.  The ratio of the two "
      + "transfer coefficients, \\(h_c/k_Y\\), is the psychrometric ratio; by the {@chilton-colburn-analogy|Chilton-Colburn} "
      + "analogy between heat and mass transfer it is \\(c_s\\,\\mathrm{Le}^{2/3}\\), with "
      + "\\(\\mathrm{Le}\\) the {@lewis-number|Lewis number}.  \\(T_\\mathrm{wb}\\) therefore equals \\(T_\\mathrm{as}\\) only "
      + "for \\(\\mathrm{Le} = 1\\): it is the higher for \\(\\mathrm{Le} > 1\\) and the lower for "
      + "\\(\\mathrm{Le} < 1\\).  As the engine evaluates it, \\(T_\\mathrm{wb}\\) of the state point is "
      + "the root of the adiabatic-saturation relation with the humid-heat term multiplied by "
      + "\\(\\mathrm{Le}^{2/3}\\), the humid heat again taken at the saturated end.  \\(\\mathrm{Le}\\) is "
      + "evaluated once, at the dry-bulb temperature and in the dry carrier: \\(\\alpha\\) from the "
      + "thermal conductivity, the ideal-gas density at \\(P\\) and the heat capacity of the carrier, "
      + "\\(D_\\mathrm{AB}\\) for the vapour in the carrier at \\(P\\).  The dotted lines use "
      + "\\(\\mathrm{Le}\\) at each line's anchor temperature.  On this page the diffusivity is "
      + "Fuller's estimate and the thermal conductivity Eucken's.  Where either cannot be "
      + "formed for the pair the engine reports \\(T_\\mathrm{wb} = T_\\mathrm{as}\\), draws no dotted "
      + "line and gives the reason in an advisory.  Validity: radiation to the wick and the "
      + "dependence of the analogy on the flow around it are left out.",
    formula: String.raw`\begin{aligned}
\text{rate balance (textbook):}\quad & h_c (T - T_\mathrm{wb}) = k_Y \left( Y_\mathrm{sat}(T_\mathrm{wb}) - Y \right) \lambda(T_\mathrm{wb})\\[4pt]
\text{Chilton-Colburn:}\quad & \frac{h_c}{k_Y} = c_s\, \mathrm{Le}^{2/3}, \qquad \mathrm{Le} = \frac{\alpha}{D_\mathrm{AB}}, \qquad \alpha = \frac{k}{\rho\, c_\mathrm{p,carrier}}\\[4pt]
\text{engine, state point:}\quad & \mathrm{Le}^{2/3}\, c_s (T - T_\mathrm{wb}) = \left( Y_\mathrm{sat}(T_\mathrm{wb}) - Y \right) \lambda(T_\mathrm{wb})
\end{aligned}`,
    where: [
      { sym: "h_c", means: "Heat-transfer coefficient from the gas to the wetted surface.",
        unit: "W/(m²·K)" },
      { sym: "T_\\mathrm{wb}", means: "Wet-bulb temperature.", unit: "°C" },
      { sym: "k_Y", means: "{@mass-transfer-coefficient|Mass-transfer coefficient} on a humidity-ratio {@driving-force|driving force}.",
        unit: "kg dry gas/(m²·s)" },
      { sym: "\\mathrm{Le}", means: "Lewis number: {@thermal-diffusivity|thermal diffusivity} of the gas over the "
        + "diffusivity of the vapour in it.", unit: "dimensionless" },
      { sym: "\\alpha", means: "Thermal diffusivity of the dry carrier gas.", unit: "m²/s" },
      { sym: "D_\\mathrm{AB}", means: "Diffusivity of the vapour in the carrier gas.", unit: "m²/s" },
      { sym: "k", means: "Thermal conductivity of the dry carrier gas.", unit: "W/(m·K)" },
      { sym: "\\rho", means: "Density of the dry carrier as an ideal gas at P and the temperature "
        + "of the evaluation.", unit: "kg/m³" },
    ],
    note: "For air and water \\(\\mathrm{Le}\\) is below one and near enough to it that printed "
      + "air-water charts carry a single family for both temperatures.  That is a property of "
      + "that pair, not a general result: this chart draws the two families separately for every "
      + "pair.",
  },
  {
    n: 7,
    title: "Enthalpy of humid gas",
    body: "The enthalpy \\(h\\) of the humid gas is counted per kilogram of dry carrier gas: the "
      + "sensible enthalpy of the carrier and, for the \\(Y\\) kilograms of vapour it carries, the "
      + "latent heat of vaporisation at the datum and the sensible enthalpy of the vapour.  The "
      + "engine's datum is the carrier gas and the liquid condensable, both at 0 °C.  It "
      + "evaluates the two ideal-gas heat capacities at the dry-bulb temperature of the state and "
      + "multiplies each by the temperature in °C; the textbook relation uses their mean values "
      + "between the datum and \\(T\\).  The two agree to the extent that the heat capacities vary "
      + "little over that interval.  Only differences of \\(h\\) between two states carry meaning.  "
      + "The engine reports \\(h\\) for the state point; the chart itself carries neither an "
      + "enthalpy scale nor lines of constant \\(h\\).  Along an adiabatic-saturation line \\(h\\) is nearly constant, "
      + "not exactly: it rises by the sensible enthalpy of the liquid evaporated, counted from "
      + "the datum.",
    formula: String.raw`h = c_\mathrm{p,carrier}(T)\, t + Y \left[ \lambda_0 + c_\mathrm{p,vapour}(T)\, t \right] \qquad [\text{J / kg dry gas; reported in kJ / kg dry gas}]`,
    where: [
      { sym: "h", means: "Specific enthalpy of the humid gas, per kilogram of dry carrier gas.",
        unit: "J/kg dry gas" },
      { sym: "t", means: "Dry-bulb temperature in °C, t = T − 273.15 K; the latent heat with "
        + "subscript 0 is the latent heat at t = 0.", unit: "°C" },
    ],
  },
  {
    n: 8,
    title: "Processes on the chart",
    body: "A process that changes the state of a humid gas is a path on the chart.  The engine's "
      + "chart operation evaluates states; the relations of this section are balances written "
      + "between such states.  Four elementary paths cover heaters, cooling coils, evaporative "
      + "coolers, adiabatic dryers and mixing boxes; steam injection and sorption on a desiccant "
      + "follow other paths, each set by its own balances.  Sensible heating and cooling: no "
      + "vapour is added or removed, \\(Y\\) is constant and the path is horizontal, to the right on "
      + "heating and to the left on cooling; \\(\\varphi\\) falls on heating.  Cooling below the dew "
      + "point: the horizontal path meets the saturation curve at the dew point, further cooling "
      + "follows the saturation curve, and the condensate per kilogram of dry gas is the decrease "
      + "of \\(Y\\).  A coil whose whole surface is at \\(T_\\mathrm{surface}\\) and which all the gas "
      + "contacts delivers gas saturated at that temperature; part of the stream bypasses a real "
      + "coil, whose outlet lies on the mixing line between that point and the inlet state.  "
      + "Adiabatic humidification: liquid evaporates into the gas with no external heat and the "
      + "state moves up an adiabatic-saturation line toward its anchor, which it cannot pass; the "
      + "gas of an adiabatic dryer follows the same path.  Mixing of two streams: dry gas, vapour "
      + "and enthalpy are conserved, so \\(Y_m\\) and \\(h_m\\) are averages weighted by the dry-gas "
      + "flows.  On the chart the mixed state lies on the straight segment joining the two states "
      + "to the approximation that the two humid heats are equal; the exact temperature follows "
      + "from \\(h_m\\).  The saturation curve is convex, so the mixture of two nearly saturated "
      + "streams at different temperatures can lie above it: a mist forms.",
    formula: String.raw`\begin{aligned}
\text{heating, cooling:}\quad & Y \text{ constant}\\
\text{cooling below the dew point:}\quad & \text{condensate} = Y_\mathrm{in} - Y_\mathrm{sat}(T_\mathrm{surface})\\
\text{adiabatic humidification:}\quad & \text{along an adiabatic-saturation line, to } T_\mathrm{as} \text{ at most}\\
\text{mixing:}\quad & Y_m = \frac{G_1 Y_1 + G_2 Y_2}{G_1 + G_2}, \qquad h_m = \frac{G_1 h_1 + G_2 h_2}{G_1 + G_2}
\end{aligned}`,
    where: [
      { sym: "Y_\\mathrm{in}", means: "Humidity ratio of the gas entering the coil.",
        unit: "kg vapour / kg dry gas" },
      { sym: "T_\\mathrm{surface}", means: "Temperature of the coil surface, which is not the "
        + "temperature of the bulk gas: a coil condenses vapour from gas that is far from "
        + "saturation in the bulk.", unit: "°C" },
      { sym: "Y_m", means: "Humidity ratio of the mixed stream; exact, because dry gas and vapour "
        + "are both conserved.", unit: "kg vapour / kg dry gas" },
      { sym: "h_m", means: "Specific enthalpy of the mixed stream, per kilogram of dry gas.",
        unit: "J/kg dry gas" },
      { sym: "G", means: "Mass flow of dry carrier gas in a stream.", unit: "kg dry gas/s" },
    ],
    note: "The mixing relation is the {@lever-rule|lever rule}: the mixed state divides the segment in the "
      + "inverse ratio of the two dry-gas flows.  A convective dryer is two of these paths in "
      + "series: sensible heating of the intake, then adiabatic humidification over the wet solid.",
  },
  {
    n: 9,
    title: "Effect of total pressure",
    body: "The total pressure enters the definition of \\(Y\\) and appears on neither axis: a chart "
      + "is valid at the pressure it was drawn for and at no other.  \\(P_\\mathrm{sat}(T)\\) is a "
      + "property of the condensable and does not depend on \\(P\\).  At fixed \\(T\\) and "
      + "\\(\\varphi\\) the partial pressure of the vapour is therefore unchanged, while that of the "
      + "carrier, \\(P - p_v\\), falls with \\(P\\): \\(Y\\) rises as \\(P\\) falls.  A chart drawn for "
      + "101 325 Pa and read at a site of lower barometric pressure understates the humidity "
      + "ratio of every state at given \\(T\\) and \\(\\varphi\\); the error is larger in a vacuum "
      + "dryer and of the opposite sign in a pressurised system.  The dew point at given \\(Y\\) "
      + "moves as well, since \\(p_v\\) at given \\(Y\\) is proportional to \\(P\\).  The total pressure "
      + "is a control of this chart: the engine recomputes every curve and the state point at the "
      + "value set.  The ideal-gas relation for \\(Y\\) loses accuracy as \\(P\\) rises (see Limits).",
    formula: String.raw`Y = \frac{M_v}{M_c} \cdot \frac{p_v}{P - p_v} \quad \longrightarrow \quad Y \text{ rises as } P \text{ falls, at fixed } T \text{ and } \varphi`,
  },
  {
    n: 10,
    title: "Other gas-vapour systems",
    body: "Nothing in the relations above is particular to air and water.  The carrier may be any "
      + "component whose record declares it non-condensable, and the vapour any component with a "
      + "vapour-pressure model.  Three things change with the system.  The ratio \\(M_v/M_c\\) "
      + "scales every humidity ratio: with nitrogen as the carrier in place of air, \\(Y\\) is "
      + "higher by the ratio of the two molar masses, about 3.4 %.  The latent heat and the heat "
      + "capacities set the slope of the adiabatic-saturation lines.  The Lewis number sets the "
      + "distance between the wet-bulb and the adiabatic-saturation lines, and its side: a "
      + "printed air-water chart, with its single family, is not to be used for a pair whose "
      + "\\(\\mathrm{Le}\\) is far from one.  For the dashed and dotted families the engine needs the "
      + "ideal-gas heat capacity of both species and, for the condensable, the heat of "
      + "vaporisation at the normal boiling point and the critical temperature; for the dotted "
      + "family, the two transport estimates as well.  A family that cannot be computed is "
      + "omitted and an advisory names the reason.",
  },
];

export const PSYCHRO_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "one-pressure",
    title: "Total pressure",
    body: "The pressure set in the controls enters every humidity ratio on the page and appears "
      + "on neither axis, so a chart is not portable between pressures.  A state read from a "
      + "chart drawn at another pressure is wrong with nothing on the chart to show it; the "
      + "engine redraws at the pressure given.",
  },
  {
    id: "curve-cut",
    title: "Upper end of the curves",
    body: "As P_sat approaches P the gas becomes pure vapour and Y grows without bound, so the "
      + "engine ends every curve, and declines a state point, where the partial pressure of the "
      + "vapour would reach 0.65 P.",
  },
  {
    id: "mixing-chord",
    title: "Mixing chord",
    body: "Enthalpy, not temperature, mixes linearly, and the humid heat carries a Y·c_p,vapour "
      + "term, so the mixed state lies slightly off the straight segment when the two streams "
      + "differ in both temperature and humidity.",
  },
  {
    id: "dry-basis-elsewhere",
    title: "Dry basis in other chapters",
    body: "Absorption works in mole ratios per mole of solute-free carrier for the same reason; "
      + "Kremser's Y is such a mole ratio and the shortcut column's is a reduced stage "
      + "coordinate: three quantities under one letter.",
  },
  {
    id: "ideal-gas",
    title: "Ideal-gas mixture",
    body: "The relation (M_v/M_c)·p_v/(P − p_v) takes carrier and vapour as ideal gases that mix "
      + "without interaction.  At ambient conditions the error is small; at elevated pressure it "
      + "is not, and no fugacity coefficient and no Poynting correction is applied anywhere on "
      + "this chart.",
  },
  {
    id: "pure-condensable",
    title: "Saturation curve of the pure condensable",
    body: "The saturation curve is P_sat(T) of the condensable on its own.  A liquid that is not "
      + "pure (a brine, a sugar solution, moisture bound in a porous solid) has a lower vapour "
      + "pressure and comes to equilibrium with gas below saturation.  No water activity and no "
      + "sorption isotherm enters this chart, so the saturation curve is the upper bound of what "
      + "a drying medium can reach, usually not the value it does reach.",
  },
  {
    id: "wetbulb-needs-transport",
    title: "Wet-bulb lines and transport estimates",
    body: "It needs a gas diffusivity (Fuller) and a thermal conductivity (Eucken) to form the "
      + "Lewis number; a component whose record carries no diffusion volume yields no wet-bulb "
      + "lines.  Their absence means the data were missing, never that Le = 1 and the two "
      + "families coincide, and the run names the reason no line was drawn.  Le is evaluated "
      + "once per line, at its saturation anchor and in the dry carrier, not along the line.",
  },
  {
    id: "no-enthalpy-lines",
    title: "Enthalpy scale",
    body: "The engine draws four families (saturation, relative humidity, adiabatic saturation, "
      + "wet bulb) and reports the enthalpy of the state point only.  An energy balance on a "
      + "dryer or a coil is written out between states; it cannot be traced on this chart.",
  },
  {
    id: "no-process-paths",
    title: "States and processes",
    body: "The paths of the section on processes are constructions between states.  The chart "
      + "operation integrates no dryer and sizes no coil; Choupo's unit operations do the "
      + "material and energy balances of a process.",
  },
  {
    id: "carrier-is-not-air",
    title: "Carrier gas",
    body: "Y is proportional to M_v/M_c, so the carrier's molar mass scales the whole chart: "
      + "nitrogen at 28.013 against air at 28.96 puts every humidity ratio about 3.4 % above "
      + "that of an air chart.  The page opens on air, the lumped pseudo-component of the "
      + "catalogue's air record, which also declares the ideal-gas heat capacity the adiabatic "
      + "and wet-bulb families need.  The carrier list offers every component whose record "
      + "declares “noncondensable true;”.",
  },
];

// ---- the problems (the quiz of C158, optional, at the end of the chapter) ------

export const PSYCHRO_QUIZ: readonly QuizQuestion[] = [
  {
    id: "two-coordinates", steps: [1, 3],
    q: "The chart is drawn on dry-bulb temperature and humidity ratio at one total pressure.  "
      + "How is the relative humidity of a state obtained?",
    options: [
      "It is a third coordinate, set independently",
      "It is read at the point: at the chart's pressure the two coordinates fix the state",
      "It equals the humidity ratio divided by 100",
    ],
    correct: 1,
    feedback: "At a fixed total pressure two properties fix the state.  Relative humidity, dew "
      + "point, wet-bulb temperature and enthalpy are properties of the point (T, Y), not "
      + "further coordinates.",
    hint: "Count the properties that fix a state of a gas-vapour mixture at a given total pressure.",
    hintStep: 1,
  },
  {
    id: "heating-phi", steps: [3, 8],
    q: "Humid gas is heated with no vapour added or removed.  What happens to its humidity "
      + "ratio and to its relative humidity?",
    options: [
      "Both fall",
      "Both stay the same",
      "The humidity ratio is unchanged and the relative humidity falls, "
        + "because the saturation pressure rose",
      "The humidity ratio rises and the relative humidity is unchanged",
    ],
    correct: 2,
    feedback: "Sensible heating is a horizontal path at constant Y.  Relative humidity is the "
      + "ratio of the vapour's partial pressure, unchanged, to the saturation pressure at the "
      + "gas temperature, which rises steeply.",
    hint: "See the denominator in the definition of relative humidity, and which of the two "
      + "variables a vapour balance is written in.",
    hintStep: 3,
  },
  {
    id: "wet-bulb", steps: [6],
    q: "What does a wet-bulb thermometer read?",
    options: [
      "The temperature of the gas",
      "The temperature a wetted surface reaches in that gas, where "
        + "evaporative cooling and the heat arriving from the gas balance",
      "The dew point of the gas",
      "The temperature at which the gas has 100 % humidity ratio",
    ],
    correct: 1,
    feedback: "The wick settles where the latent heat leaving equals the sensible heat "
      + "arriving.  That temperature is not the gas temperature, and it equals the "
      + "adiabatic-saturation temperature only for a Lewis number of one.",
    hint: "The reading is set by a balance of two rates at the wick: name the two.",
    hintStep: 6,
  },
  {
    id: "pressure-trap", steps: [9],
    q: "A chart drawn for 101 325 Pa is used at a site where the barometric pressure is lower.  "
      + "At a given dry-bulb temperature and relative humidity, how does the humidity ratio read "
      + "from it compare with the true one?",
    options: [
      "They are equal: the saturation pressure does not depend on the total pressure",
      "The chart overstates the humidity ratio",
      "The chart understates the humidity ratio, because the partial pressure "
        + "of the dry gas is lower at the site",
    ],
    correct: 2,
    feedback: "At fixed T and relative humidity the partial pressure of the vapour is the same "
      + "at both pressures, while that of the carrier, P − p_v, is lower at the site: Y is "
      + "higher there than the chart shows.",
    hint: "Find where the total pressure enters the relation for Y.",
    hintStep: 9,
  },
];

/** The two states of Example 1 (dry bulb in °C, relative humidity in per cent). */
export const EXAMPLE_STATES = [
  { TC: 30, RHpct: 50 },
  { TC: 10, RHpct: 95 },
] as const;
