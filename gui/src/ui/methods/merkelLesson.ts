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
  The chapter "Cooling towers", as DATA (C535, docs/design/c535-handbook-
  chapter.md): prose is the part of a page that rots with nothing failing, and
  a chapter held as data can be asserted to still say what the engine does.

  A HANDBOOK CHAPTER: one section per quantity or method, titled by it (range
  and approach, the wet-bulb temperature of the inlet air, the enthalpy of
  humid air, the enthalpy driving force, the operating line and the
  liquid-to-gas ratio, Merkel's integral, the air outlet and the evaporation,
  the assumptions, the design wet bulb).  Each relation is stated AS THE
  ENGINE EVALUATES IT, read in src/unitOperations/heatTransfer/
  CoolingTower.{H,cpp} and Psychrometry.H; where the textbook relation
  differs, both are given and named:
    * the engine's wet bulb is the adiabatic-saturation temperature (no Lewis
      factor is computed), with the humid heat at the inlet humidity and heat
      capacities taken once at the mean of the two inlet temperatures;
    * the driving force at that temperature is small and positive, not zero;
    * the liquid heat capacity is taken at the mean of the hot-water inlet
      and a fixed 25 degC standing for the outlet;
    * the evaporation is left out of the integral (Merkel) and restored at
      the boundary, which leaves a published first-law residual;
    * the exit air is closed as saturated;
    * the tower characteristic is declared, never computed from a packing.

  The lesson types NO number of a run: the worked examples of MerkelTool.tsx
  read the page's own engine run, and the hot-day table is a recorded run.
  The numbers below are constants of the engine's source (200 Simpson
  intervals, the four Chebyshev abscissae, the brackets and tolerances) and
  the arithmetic of one percentage.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's first paragraph: its summary (the one number follows it on the page). */
export const MERKEL_OPENING = "A cooling tower cools water by evaporating a small part of it into a "
  + "counter-current stream of air.  Its duty is stated by two temperature differences: the range, "
  + "\\(T_\\mathrm{water,in} - T_\\mathrm{water,out}\\), and the approach, "
  + "\\(T_\\mathrm{water,out} - T_\\mathrm{wb,in}\\), the distance of the cold water from the wet-bulb "
  + "temperature of the entering air, below which the water cannot be cooled.  Sensible and latent heat "
  + "are transferred together, so the driving force is not a temperature difference: it is the "
  + "difference between the enthalpy \\(h^*\\) of air saturated at the local water temperature and the "
  + "enthalpy \\(h\\) of the bulk air, both per kilogram of dry air (Merkel's method).  The size of the "
  + "transfer duty is the tower characteristic "
  + "\\(KaV/L = \\int \\mathrm{cp}_L\\,\\mathrm{d}T/(h^* - h)\\), the Merkel number.  The diagram below "
  + "is the engine's solution of the tower set in the controls: water and humid nitrogen at "
  + "101 325 Pa, the Merkel number declared and the cold-water temperature computed.";

const UNIT = "src/unitOperations/heatTransfer/CoolingTower.cpp";

export const MERKEL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The Merkel diagram",
    body: "Abscissa: the water temperature \\(T\\), in °C (the engine's kelvin less 273.15), from the "
      + "cold-water outlet to the hot-water inlet.  Ordinate: the enthalpy of humid air, in kJ per kg "
      + "of dry air, from a datum of dry gas and liquid water at 0 °C.  Upper curve: the saturation "
      + "curve \\(h^*(T)\\), the enthalpy of air saturated at the water temperature.  Lower line: the "
      + "{@operating-line|operating line} \\(h(T)\\), the enthalpy of the bulk air at the section of the packing where "
      + "the water is at \\(T\\).  The shaded band between them is the {@driving-force|driving force} \\(h^* - h\\) "
      + "whose reciprocal Merkel's integral sums over the range.  The two vertical markers are the "
      + "water outlet and the water inlet as the engine publishes them.  The dashed line at the left "
      + "is the {@wet-bulb-temperature|wet-bulb temperature} of the inlet air; the distance from it to the water-outlet "
      + "marker is the approach.  Both curves are the 41 points of the profile the coolingTower unit "
      + "publishes with every solution, and the line under the figure lists the results of the same "
      + "solution.  The controls write six declared values of the case (the temperature and flow of "
      + "the hot water; the dry-bulb temperature, the moisture and the dry-gas flow of the air; the "
      + "Merkel number) and the engine solves the tower again.  The case is in {@design-and-rating|rating mode}: the "
      + "Merkel number is declared and the cold-water temperature is the result.  Its dry gas is "
      + "nitrogen, so the molar mass and the heat capacity of the carrier are nitrogen's.",
    note: "Every relation of this chapter is stated as the engine evaluates it, in " + UNIT
      + " (CoolingTower::solve) and src/unitOperations/heatTransfer/Psychrometry.H; where the "
      + "textbook relation differs, both are given and named.",
  },
  {
    n: 2,
    title: "Range and approach",
    body: "The range is the cooling of the water between the inlet and the outlet of the tower.  It "
      + "is fixed by the process, not by the tower: a duty \\(Q\\) rejected into a water flow "
      + "\\(L\\) gives the range by a sensible-heat balance on the water, the third relation below.  "
      + "The engine reports \\(Q\\) from that relation, with the water flow entering the tower and "
      + "one constant heat capacity \\(\\mathrm{cp}_L\\).  The approach is the difference between the "
      + "cold-water temperature and the wet-bulb temperature of the entering air.  It is the result "
      + "of the tower and of the weather together: a larger tower characteristic or a larger air "
      + "flow reduces it, and no tower brings it to zero.  Range and approach are independent "
      + "quantities: the same tower at the same wet bulb delivers a different approach for each "
      + "range and each water flow.  The engine has two specification modes, and exactly one may be "
      + "declared.  In rating, the Merkel number is declared (key merkelNumber) and the cold-water "
      + "temperature, hence the range and the approach, are results.  In design, the cold-water "
      + "temperature is declared (key T_water_out), which fixes the range and the approach, and the "
      + "Merkel number the duty requires is the result.  A case that declares both keys, or neither, "
      + "is stopped with a message that names the two.",
    formula: String.raw`\begin{aligned}
\text{range} &= T_\mathrm{water,in} - T_\mathrm{water,out}\\
\text{approach} &= T_\mathrm{water,out} - T_\mathrm{wb,in}\\
Q &= L\, \mathrm{cp}_L\, \text{range}
\end{aligned}`,
    where: [
      { sym: "T_\\mathrm{water,in}", means: "Temperature of the hot water entering the top of the tower.",
        unit: "K" },
      { sym: "T_\\mathrm{water,out}", means: "Temperature of the cold water leaving the bottom of the "
        + "tower: the result in rating mode, the specification in design mode.", unit: "K" },
      { sym: "T_\\mathrm{wb,in}", means: "Wet-bulb temperature of the air entering the tower, as the "
        + "engine computes it (the section on the wet-bulb temperature).", unit: "K" },
      { sym: "Q", means: "Heat duty of the tower, computed on the water side.", unit: "kW as published" },
      { sym: "L", means: "Mass flow of water entering the tower: the mass flow of the condensable "
        + "component of the hot-water stream; any other component of that stream is not counted.  "
        + "(The distillation chapters use the same letter for a molar liquid flow.)", unit: "kg/s" },
      { sym: "\\mathrm{cp}_L", means: "Specific heat capacity of liquid water, evaluated once and held "
        + "constant (the section on the operating line states where).", unit: "kJ/(kg K)" },
    ],
    note: "Example 1 gives the range, the approach and the duty of the tower in the controls.",
  },
  {
    n: 3,
    title: "Wet-bulb temperature of the inlet air",
    body: "Two temperatures are defined for a humid gas and they are not the same quantity.  The "
      + "{@wet-bulb-temperature|wet-bulb temperature} depends on the ratio of the heat-transfer to the "
      + "{@mass-transfer-coefficient|mass-transfer coefficient}.  "
      + "The adiabatic-saturation temperature is the temperature the gas reaches when it is brought "
      + "to saturation adiabatically by liquid supplied at that temperature; it is a thermodynamic "
      + "property of the state.  For air and water the two nearly coincide, because the Lewis factor "
      + "of the pair is near one; for another gas and liquid they do not (the chapter on "
      + "psychrometrics draws both families of lines).  The engine computes no Lewis factor here: "
      + "its \\(T_\\mathrm{wb,in}\\) is the adiabatic-saturation temperature of the inlet air, the "
      + "root of the relation below, found by bisection between 273.65 K and the dry-bulb "
      + "temperature to a width of 1e-7 K.  The humid heat is taken at the inlet humidity "
      + "\\(Y_\\mathrm{in}\\), with the heat capacities of the dry gas and of the vapour evaluated "
      + "once, at the mean of the two inlet temperatures of the tower (air and hot water); the "
      + "{@latent-heat|latent heat} is evaluated at \\(T_\\mathrm{wb,in}\\), as the enthalpy of the vapour in gas "
      + "saturated there less that of the pure liquid, both from the thermodynamic package.  Air at or below 273.65 K is outside "
      + "the relation and stops the run.  \\(T_\\mathrm{wb,in}\\) is a property of the entering air "
      + "alone: it depends on its dry-bulb temperature, its humidity and the total pressure, and not "
      + "on the tower.  It is the lower limit of the cold-water temperature.  A design specification "
      + "at or below it is stopped with a message that names it the thermodynamic floor of an "
      + "evaporative tower; in rating the search for the cold-water temperature starts 1e-4 K above it.",
    formula: String.raw`Y_\mathrm{sat}(T_\mathrm{wb,in}) - Y_\mathrm{in} = \frac{(c_\mathrm{pc} + Y_\mathrm{in}\, c_\mathrm{pv})\,(T_\mathrm{air,in} - T_\mathrm{wb,in})}{\lambda(T_\mathrm{wb,in})}`,
    where: [
      { sym: "Y_\\mathrm{sat}", means: "Saturation humidity: the humidity ratio of gas saturated at the "
        + "given temperature and the total pressure (defined in the section on the enthalpy of humid "
        + "air).", unit: "kg vapour / kg dry gas" },
      { sym: "Y_\\mathrm{in}", means: "Humidity ratio of the entering air: the mass flow of the "
        + "condensable in the air stream over the mass flow of its dry gas.",
        unit: "kg vapour / kg dry gas" },
      { sym: "c_\\mathrm{pc}", means: "Specific heat capacity of the dry gas (ideal gas), the "
        + "mole-fraction mean over every component of the air stream but the condensable, at the mean "
        + "of the two inlet temperatures.", unit: "kJ/(kg K)" },
      { sym: "c_\\mathrm{pv}", means: "Specific heat capacity of the vapour (ideal gas), at the same "
        + "mean temperature.", unit: "kJ/(kg K)" },
      { sym: "T_\\mathrm{air,in}", means: "Dry-bulb temperature of the entering air.", unit: "K" },
      { sym: "\\lambda", means: "Latent heat of vaporisation of the condensable at the temperature "
        + "given: its {@partial-molar-property|partial molar enthalpy} in the saturated gas less the enthalpy of the pure liquid, the two "
        + "enthalpies the package prices the streams with, per unit mass.", unit: "kJ/kg" },
    ],
    note: "The dry-bulb temperature is not the limit.  Air that is not saturated has a wet bulb below "
      + "its dry bulb, and the water of a tower can leave colder than the air that enters it.  "
      + "Example 2 gives both temperatures for the air in the controls.",
  },
  {
    n: 4,
    title: "Enthalpy of humid air and the saturation curve",
    body: "The enthalpy of humid air \\(h\\) is referred to one kilogram of dry gas, because the flow "
      + "of dry gas is the same at every section of the tower while the vapour it carries is not.  "
      + "The datum is dry gas and liquid water at \\(T_0\\) = 0 °C.  The engine evaluates the first "
      + "relation below: the sensible heat of the dry gas, the latent heat of the vapour at the "
      + "datum temperature and the sensible heat of the vapour above it.  The two heat capacities "
      + "are ideal-gas values evaluated once, at the mean of the two inlet temperatures, and held "
      + "constant over the tower.  The dry gas is the mixture of every component of the air stream "
      + "other than the condensable, with the mole-fraction mean of the molar masses and of the "
      + "molar heat capacities.  The saturation humidity \\(Y_\\mathrm{sat}(T)\\) is Dalton's law "
      + "for a mixture of ideal gases with the saturation pressure of the thermodynamic package, "
      + "the second relation; no enhancement factor is applied.  Where the saturation pressure "
      + "reaches 0.95 of the total pressure the saturation humidity is not evaluated and the run "
      + "stops, saying that the water inlet is too hot for an evaporative tower at that pressure.  "
      + "The saturation curve of the diagram, \\(h^*(T)\\), is \\(h\\) at the water temperature and "
      + "at the saturation humidity: the enthalpy of air in equilibrium with water at \\(T\\).",
    formula: String.raw`\begin{aligned}
h(T, Y) &= c_\mathrm{pc}\,(T - T_0) + Y\,\bigl[\lambda_0 + c_\mathrm{pv}\,(T - T_0)\bigr] \qquad [\text{kJ per kg dry air}]\\[4pt]
Y_\mathrm{sat}(T) &= \frac{M_v}{M_c} \cdot \frac{P_\mathrm{sat}(T)}{P - P_\mathrm{sat}(T)}\\[4pt]
h^*(T) &= h\bigl(T,\, Y_\mathrm{sat}(T)\bigr)
\end{aligned}`,
    where: [
      { sym: "h", means: "Specific enthalpy of humid air, per kilogram of dry air.", unit: "kJ/kg dry air" },
      { sym: "T", means: "Temperature: of the gas in the first relation, of the water where the "
        + "saturation curve is read.", unit: "K" },
      { sym: "Y", means: "Humidity ratio: mass of vapour per unit mass of dry gas.",
        unit: "kg vapour / kg dry gas" },
      { sym: "T_0", means: "Datum temperature of the enthalpy, 273.15 K.", unit: "K" },
      { sym: "\\lambda_0", means: "Latent heat of vaporisation of the condensable at the datum "
        + "temperature: the same package difference, taken at \\(T_0\\).", unit: "kJ/kg" },
      { sym: "M_v", means: "Molar mass of the condensable, from its component record.", unit: "kg/kmol" },
      { sym: "M_c", means: "Molar mass of the dry gas: the mole-fraction mean over its components.",
        unit: "kg/kmol" },
      { sym: "P_\\mathrm{sat}", means: "Saturation pressure of the condensable at T, from the "
        + "thermodynamic package of the case.", unit: "Pa" },
      { sym: "P", means: "Total pressure: that of the hot-water stream.", unit: "Pa" },
      { sym: "h^*", means: "Specific enthalpy of air saturated at the water temperature, per kilogram of dry air: the saturation "
        + "curve of the diagram.", unit: "kJ/kg dry air" },
    ],
    note: "The relation is the handbook's \\(h = c_s (T - T_0) + Y \\lambda_0\\) with the humid heat "
      + "\\(c_s = c_\\mathrm{pc} + Y c_\\mathrm{pv}\\).  The engine's psychrometric-chart operation "
      + "evaluates the heat capacities at each dry-bulb temperature; the tower holds them constant, "
      + "so the enthalpy of one state differs slightly between the two.",
  },
  {
    n: 5,
    title: "Enthalpy driving force",
    body: "At a section of the packing the water gives heat to the air in two ways: sensible heat, "
      + "at a rate proportional to a temperature difference, and the latent heat of the water that "
      + "evaporates, at a rate proportional to a humidity difference.  Merkel's method replaces the "
      + "heat-transfer coefficient by the mass-transfer coefficient multiplied by the humid heat, "
      + "that is, it takes a Lewis factor of one.  The two rates then add to a single term "
      + "proportional to an enthalpy difference: the enthalpy of air saturated at the water "
      + "temperature less the enthalpy of the bulk air.  With that term, the energy balance over a "
      + "volume \\(\\mathrm{d}V\\) of packing is the relation below: the heat lost by the water, the "
      + "enthalpy gained by the air and the heat transferred are equal.  The saturation enthalpy is "
      + "read at the bulk water temperature, so \\(K\\) is an overall coefficient: the resistance of "
      + "the water side is included in it and no interface temperature is computed.  The water flow "
      + "\\(L\\) is held constant in the balance, although part of the water evaporates (the section "
      + "on the air outlet states what that leaves).  The lumping is an assumption and not a "
      + "derivation: the unit's own header gives the Lewis factor of air and water as about 0.87 to "
      + "1, and the engine neither computes one nor accepts one.",
    formula: String.raw`L\, \mathrm{cp}_L\, \mathrm{d}T = G\, \mathrm{d}h = K a\, \bigl(h^*(T) - h\bigr)\, \mathrm{d}V`,
    where: [
      { sym: "G", means: "Mass flow of dry gas: every component of the air stream but the "
        + "condensable.  It is the same at every section of the tower.", unit: "kg/s dry air" },
      { sym: "K", means: "{@overall-mass-transfer-coefficient|Overall mass-transfer coefficient} on the enthalpy driving force.  It never "
        + "appears alone in the engine.", unit: "kg/(m2 s)" },
      { sym: "a", means: "Interfacial area per unit volume of packing.", unit: "m2/m3" },
      { sym: "V", means: "Volume of packing.", unit: "m3" },
    ],
    note: "At the wet-bulb temperature the driving force is small and not exactly zero.  From the "
      + "relation of the wet-bulb section and the definition of \\(h\\), "
      + "\\(h^*(T_\\mathrm{wb,in}) - h_\\mathrm{in} = (Y_\\mathrm{sat}(T_\\mathrm{wb,in}) - Y_\\mathrm{in})\\,"
      + "[\\lambda_0 + c_\\mathrm{pv}(T_\\mathrm{wb,in} - T_0) - \\lambda(T_\\mathrm{wb,in})]\\), with "
      + "\\(h_\\mathrm{in}\\) the enthalpy of the entering air.  The bracket is close to the enthalpy "
      + "of liquid water at the wet-bulb temperature above the datum, and is positive for water, "
      + "whose latent heat falls as the temperature rises.  The driving force is exactly zero at "
      + "the slightly lower temperature where \\(h^*(T) = h_\\mathrm{in}\\).  The engine keeps the "
      + "cold water above \\(T_\\mathrm{wb,in}\\) in both modes.",
  },
  {
    n: 6,
    title: "Operating line and liquid-to-gas ratio",
    body: "Integrating the first equality of the driving-force relation from the bottom of the "
      + "tower, where the air enters and the water leaves, to the section where the water is at "
      + "\\(T\\) gives the operating line.  It is straight because \\(L\\), \\(G\\) and "
      + "\\(\\mathrm{cp}_L\\) are constants.  Its slope is \\((L/G)\\,\\mathrm{cp}_L\\), in kJ/(kg·K): "
      + "the liquid-to-gas ratio \\(L/G\\), in kg of water per kg of dry air, sets the slope and is "
      + "not itself the slope.  The line starts at the enthalpy of the entering air, "
      + "\\(h_\\mathrm{in} = h(T_\\mathrm{air,in}, Y_\\mathrm{in})\\), at the cold-water temperature.  "
      + "The engine evaluates \\(\\mathrm{cp}_L\\) once, at the mean of the hot-water inlet "
      + "temperature and a fixed 25 °C that stands for the water outlet: in rating the outlet is the "
      + "unknown, and a constant formed from it would make the integrand depend on the answer.  For "
      + "a tower whose cold water is far from 25 °C the value is an approximation.  Raising \\(L/G\\) "
      + "steepens the line towards the saturation curve and reduces the driving force at every "
      + "section.  The line cannot cross the curve: where the two touch the driving force is zero "
      + "and the tower is pinched.  For a given range the liquid-to-gas ratio of the touching line "
      + "is the largest water loading, or the smallest air rate, that can do the duty; towers are "
      + "designed with more air than that.  The engine computes no minimum air rate.  In design, a "
      + "line that touches or crosses the curve stops the run with a message that gives the "
      + "liquid-to-gas ratio and the remedy (more air, less water, or a higher cold-water "
      + "temperature).  In rating, the integral is infinite on the pinched side, so the bisection "
      + "returns a cold-water temperature on the feasible side; where the slope of the line exceeds "
      + "that of the saturation curve at the cold end, the limit of a large tower is a pinch just "
      + "above the cold end, at a cold-water temperature above the wet bulb.  Where the entering "
      + "air already has an enthalpy at or above that of air saturated at the hot-water "
      + "temperature there is no driving force at any range, and the rating run stops (its message "
      + "attributes this to a liquid-to-gas ratio far too high).",
    formula: String.raw`h(T) = h_\mathrm{in} + \frac{L\, \mathrm{cp}_L}{G}\,(T - T_\mathrm{water,out})`,
    where: [
      { sym: "h_\\mathrm{in}", means: "Specific enthalpy of the air entering the bottom of the tower, per kilogram of dry air, at its "
        + "dry-bulb temperature and humidity.", unit: "kJ/kg dry air" },
    ],
    note: "The same letters are used on other bases elsewhere: here \\(L\\) and \\(G\\) are mass "
      + "flows of water and of dry gas, and \\(L/G\\) is a mass ratio.  Example 4 reads the slope of "
      + "the line from the engine's profile and divides it by \\(L/G\\) to give the engine's "
      + "\\(\\mathrm{cp}_L\\).",
  },
  {
    n: 7,
    title: "Merkel's integral and the tower characteristic KaV/L",
    body: "Separating the variables of the driving-force relation and integrating over the packing "
      + "gives the tower characteristic \\(KaV/L\\), a dimensionless number of transfer units also "
      + "called the Merkel number \\(\\mathrm{Me}\\): the first relation below.  It reads two ways.  "
      + "As a requirement, it is the number a duty demands: it is fixed by the hot- and cold-water "
      + "temperatures, the state of the entering air and \\(L/G\\), and it grows steeply as the "
      + "approach is reduced, since the integrand is the reciprocal of a driving force that "
      + "becomes small at the cold end.  As a capability, it is the number an installed packing "
      + "offers at given flows.  In design the engine evaluates the integral for the declared "
      + "cold-water temperature.  In rating it solves \\(\\mathrm{Me}(T_\\mathrm{water,out})\\) equal "
      + "to the declared number by bisection on the cold-water temperature, to a width of 1e-8 K; "
      + "the integral decreases monotonically as the cold-water temperature rises and tends to zero "
      + "as it reaches the hot-water temperature.  The integral is evaluated by the composite "
      + "Simpson rule on 200 equal intervals of water temperature; a driving force that is zero or "
      + "negative at any node makes it infinite.  Beside it the engine publishes the four-point "
      + "Chebyshev evaluation, which its source names as the hand method of the Cooling Technology "
      + "Institute: the second relation, with the driving force read at 0.1, 0.4, 0.6 and 0.9 of "
      + "the range.  The engine holds no \\(K\\), no \\(a\\) and no \\(V\\): the group is declared "
      + "or computed only as a whole, and turning a Merkel number into a fill height or a plan "
      + "area needs a packing model this engine does not have.",
    formula: String.raw`\begin{aligned}
\mathrm{Me} = \frac{KaV}{L} &= \int_{T_\mathrm{out}}^{T_\mathrm{in}} \frac{\mathrm{cp}_L\, \mathrm{d}T}{h^*(T) - h(T)}\\[4pt]
\mathrm{Me} &\approx \frac{\mathrm{cp}_L\,(T_\mathrm{in} - T_\mathrm{out})}{4} \sum_{i=1}^{4} \frac{1}{h^*(T_i) - h(T_i)}, \qquad T_i = T_\mathrm{out} + f_i\,(T_\mathrm{in} - T_\mathrm{out})
\end{aligned}`,
    where: [
      { sym: "\\mathrm{Me}", means: "Merkel number: the tower characteristic, the integral of the "
        + "reciprocal driving force over the range.", unit: "-" },
      { sym: "T_\\mathrm{out}", means: "Lower limit of the integral: the cold-water temperature, "
        + "written T_water,out in the sections above.", unit: "K" },
      { sym: "T_\\mathrm{in}", means: "Upper limit: the hot-water temperature, T_water,in above.  Both "
        + "limits are water temperatures; the air enters only through the driving force.", unit: "K" },
      { sym: "T_i", means: "The four water temperatures of the Chebyshev rule.", unit: "K" },
      { sym: "f_i", means: "The four fractions of the range at which the rule reads the driving "
        + "force: 0.1, 0.4, 0.6 and 0.9.", unit: "-" },
      { sym: "i", means: "Index of the four points, 1 to 4.", unit: "-" },
    ],
    note: "A packing is characterised by its supplier as a curve of \\(KaV/L\\) against \\(L/G\\), "
      + "which falls as \\(L/G\\) rises; the operating point of a tower is where that curve meets "
      + "the requirement of the duty.  The engine carries no such curve: in rating the declared "
      + "number is held while the water and air flows are changed, which a real packing does not do.",
  },
  {
    n: 8,
    title: "Air outlet, evaporation and make-up",
    body: "The operating line read at the hot-water temperature gives the enthalpy of the air "
      + "leaving the tower, the first relation below.  Merkel's method follows the enthalpy of the "
      + "air and not its humidity, so one enthalpy does not fix the temperature and the humidity of "
      + "the exit air separately.  The engine closes the state with the classical assumption that "
      + "the exit air is saturated: its temperature is the root of the second relation, found by "
      + "bisection between the inlet wet bulb and 20 K above the hot-water temperature, and its "
      + "humidity is the saturation humidity there.  The evaporation \\(E\\) is the humidity gained "
      + "by the dry gas, the fourth relation.  The engine publishes it, sets the make-up equal to "
      + "it, and writes the outlet streams with it: the cold water leaves with \\(L - E\\) and the "
      + "humid air with the vapour added, so the mass balance over the four streams closes "
      + "exactly although the integral used one \\(L\\) throughout.  Drift and blowdown are not "
      + "part of the make-up reported.  An evaporation larger than the water fed stops the run.  "
      + "The energy balance is a separate matter.  The product \\(G\\,(h_\\mathrm{out} - "
      + "h_\\mathrm{in})\\) equals \\(L\\,\\mathrm{cp}_L\\) times the range by construction, since "
      + "the exit enthalpy is defined by the constant-\\(L\\) operating line: the agreement of the "
      + "two sides is an identity and not a check.  The balance of the four streams as published, "
      + "the cold water at \\(L - E\\), leaves the {@residual|residual} of the last relation: the enthalpy the "
      + "evaporated water would carry as liquid at the cold-water temperature.  The engine "
      + "publishes it as H_closure_gap_kW, announces it with every run, and does not correct it.",
    formula: String.raw`\begin{aligned}
h_\mathrm{out} &= h_\mathrm{in} + \frac{L\, \mathrm{cp}_L}{G}\,(T_\mathrm{water,in} - T_\mathrm{water,out})\\
h^*(T_\mathrm{air,out}) &= h_\mathrm{out}\\
Y_\mathrm{out} &= Y_\mathrm{sat}(T_\mathrm{air,out})\\
E &= G\,(Y_\mathrm{out} - Y_\mathrm{in})\\
\Delta H &= -E\, \mathrm{cp}_L\,(T_\mathrm{water,out} - T_0)
\end{aligned}`,
    where: [
      { sym: "h_\\mathrm{out}", means: "Specific enthalpy of the air leaving the top of the tower, per kilogram of dry air.",
        unit: "kJ/kg dry air" },
      { sym: "T_\\mathrm{air,out}", means: "Temperature of the exit air, assumed saturated.", unit: "K" },
      { sym: "Y_\\mathrm{out}", means: "Humidity ratio of the exit air.", unit: "kg vapour / kg dry gas" },
      { sym: "E", means: "Evaporation: the water transferred to the air.", unit: "kg/s" },
      { sym: "\\Delta H", means: "Enthalpy of the two outlet streams less that of the two inlet "
        + "streams, on the humid-air construction of this chapter: the first-law residual of the "
        + "model.", unit: "kW" },
    ],
    note: "The residual is Merkel's approximation and not a numerical error.  Removing it needs an "
      + "integration with a variable water flow and an explicit humidity balance (Poppe's "
      + "formulation carries both, and the Lewis factor); the engine implements Merkel's method "
      + "only, and the comparison is not available here.  The plant's energy report prices the "
      + "same four streams on the enthalpy of the thermodynamic package and reads this residual "
      + "plus the difference between the two enthalpy surfaces.  The two share one latent heat at \\(T_0\\), "
      + "so that difference comes from the heat capacities held constant here.",
  },
  {
    n: 9,
    title: "Assumptions of Merkel's method as implemented",
    body: "The engine announces the hypotheses of the method with every solution.  (1) The Lewis "
      + "factor is one, which is what allows one coefficient and one enthalpy potential; the unit's "
      + "header gives about 0.87 to 1 for air and water, so the assumption belongs to this pair of "
      + "substances.  (2) The water flow is constant inside the integral: the evaporation is left "
      + "out of the energy balance of the packing and restored in the outlet streams.  (3) The exit "
      + "air is saturated.  (4) The specific heats are evaluated once and held constant: those of "
      + "the dry gas and of the vapour at the mean of the two inlet temperatures, that of the "
      + "liquid at the mean of the hot-water inlet temperature and a fixed 25 °C.  To these the "
      + "formulation adds: one-dimensional counter-current flow at {@steady-state|steady state}, an overall "
      + "coefficient with the saturation enthalpy read at the bulk water temperature, ideal-gas "
      + "humid air, and a tower characteristic that is declared and not computed from a packing.",
    note: "Of the four, the second is the one with a published measure: the evaporation as a "
      + "percentage of the water fed and the first-law residual in kW, both in Example 6.",
  },
  {
    n: 10,
    title: "Design wet-bulb temperature and off-design operation",
    body: "A tower is not sized for the highest wet bulb of the year.  The design wet bulb is read "
      + "from a climate record as a percentile: a value the weather of the site exceeds for a "
      + "small, stated fraction of the hours of a year.  The climatic design tables of the ASHRAE "
      + "Handbook (Fundamentals, chapter \"Climatic Design Information\"; see the reference, the "
      + "percentages differ between editions) list annual values at stated exceedance percentages, "
      + "0.4 % among them.  0.4 % of the 8760 hours of a year is about 35 hours: a tower designed "
      + "at that value is, by the arithmetic of the choice, outside its design for a few tens of "
      + "hours a year.  A lower exceedance percentage requires a larger tower, for hours that rarely "
      + "occur.  At a wet bulb above the design value the tower operates off its design point.  Example 7 "
      + "holds the tower of this chapter fixed (rating, with the Merkel number, the water flow and "
      + "the hot-water temperature of the case) and raises the dry-bulb temperature of the entering "
      + "air at constant relative humidity, so that the engine's wet bulb rises.  Three results "
      + "follow.  The cold-water temperature rises with the wet bulb, by less than one kelvin per "
      + "kelvin.  The approach narrows, which is not a better tower: the same packing works against "
      + "a smaller enthalpy difference.  The duty taken from the same water at the same hot "
      + "temperature falls.",
    note: "The table holds the hot-water temperature fixed to isolate the tower, so it gives what "
      + "the tower can take and not the state a plant settles at.  A process that must still reject "
      + "its duty returns warmer water until the tower takes it, and every user of cooling water "
      + "receives warmer water: a condenser has a smaller temperature difference to its cold side, "
      + "so a column's pressure rises or its duty falls, and a refrigeration machine condenses at a "
      + "higher temperature and takes more work (the cold card of the `utilities-heat-quality` "
      + "chapter takes the condensing temperature as an input).  In the controls of the diagram, "
      + "\"air in T\" and \"air moisture\" move the engine's wet bulb and the cold water with it.  "
      + "The table is the recorded engine run of bin/curate/c570_merkel_hotday_table.py and does "
      + "not change with the controls.",
  },
];

export const MERKEL_LIMITS: readonly LessonLimit[] = [
  {
    id: "lewis-one",
    title: "Lewis factor",
    defines: [
      { id: "lewis-factor", name: "Lewis factor",
        terms: ["Lewis factor"] },
    ],
    body: "Heat and mass transfer are lumped into a single coefficient acting on a single enthalpy "
      + "potential, which is exact only at a Lewis factor of one. The unit's own header puts it near "
      + "0.87–1 for air–water, which is why the method serves this pair and should not be assumed to "
      + "hold for another one. The engine computes no Lewis factor and accepts none.",
  },
  {
    id: "constant-water-flow",
    title: "Constant water flow in the integral",
    body: "L is held constant along the packing, the classical Merkel form. The loss is restored "
      + "elsewhere: the engine gets it from the air's humidity gain, publishes it (evaporation_kg_s, "
      + "evaporation_pct_of_L) and subtracts it from the cold-water outlet, so the boundary mass "
      + "balance is exact while the integrand's L is not. That flow correction does not close the "
      + "energy balance: the four boundary streams leave −E·cp_L·(T_water,out − 0 °C), published as "
      + "H_closure_gap_kW and announced with every run. The specific heats are likewise taken "
      + "once, at mean temperatures, and not re-evaluated along the packing.",
  },
  {
    id: "saturated-exit-air",
    title: "Saturated exit air",
    body: "The method carries an enthalpy profile, not a humidity profile, so the leaving air needs "
      + "one closing assumption and this is the classical one: the engine finds T_air_out from "
      + "h*(T) = h_air,out. Its source states it to be good near design loading. The evaporation, "
      + "hence the make-up, is computed from it, so the water consumption reported for a lightly "
      + "loaded tower inherits the assumption. Real exit air can leave unsaturated, or "
      + "supersaturated and carrying mist.",
  },
  {
    id: "no-packing-model",
    title: "Declared tower characteristic KaV/L",
    body: "K, a and V never appear apart, so a Merkel number cannot be turned into a packing "
      + "height, a plan area or a fill selection here. Choupo ships no packing-characteristic "
      + "correlation of the supplier's Me = c (L/G)^(−n) kind, so a rating run is as good as the "
      + "number declared for it. Air-side pressure drop, fan power, draught (mechanical or natural) "
      + "and pump work are absent as well: a closer approach is bought with fan and pump energy "
      + "that this model does not price.",
  },
  {
    id: "water-losses",
    title: "Make-up by evaporation only",
    body: "The engine sets makeup_kg_s equal to the evaporation and says so in its console line. A "
      + "real circuit also loses water as drift (droplets carried out with the air) and is bled "
      + "continuously as blowdown, because evaporation leaves the dissolved salts behind and "
      + "concentrates them. Cycles of concentration, treatment chemistry, scaling, fouling and "
      + "biological control are outside this model, so the make-up shown is a lower bound on what a "
      + "tower consumes.",
  },
  {
    id: "one-dimensional-counterflow",
    title: "One-dimensional steady counterflow",
    body: "Both streams are treated as plug flow at a single state across any section of a "
      + "counter-current contact: no crossflow tower, no maldistribution of air or water, no "
      + "bypassing, no end effects at the spray and the basin, and no transients. Plume formation, "
      + "and recirculation of the tower's own humid exit air into its intake, which raises the wet "
      + "bulb the tower receives and so the approach it can reach, are outside the model.",
  },
];

/** The chapter's problems (optional; the ids are those of the earlier page). */
export const MERKEL_QUIZ: readonly QuizQuestion[] = [
  {
    id: "driving-force", steps: [5],
    q: "In Merkel's method, what is the driving force for the transfer of heat from the water to the air?",
    options: [
      "The temperature difference between the water and the air",
      "The enthalpy of air saturated at the water temperature minus the enthalpy of the bulk air",
      "The difference between the water inlet and outlet temperatures",
      "The humidity difference between the bulk air and the air leaving the packing",
    ],
    correct: 1,
    feedback: "Sensible and latent transfer are lumped into one potential, h*(T) - h, in kJ per kg of dry air, at a Lewis factor of one.  A temperature difference alone leaves out the latent part, which carries most of the heat.",
  },
  {
    id: "floor", steps: [3],
    q: "What is the lower limit of the cold-water temperature of a cooling tower, whatever its packing?",
    options: [
      "The dry-bulb temperature of the entering air",
      "The inlet water temperature minus the range",
      "The wet-bulb temperature of the entering air",
      "There is none, if the packing is tall enough",
    ],
    correct: 2,
    feedback: "At the wet-bulb temperature of the entering air the enthalpy driving force at the cold end is nearly zero, and the tower characteristic required grows steeply as the approach is reduced.  The wet bulb is a property of the entering air, not of the tower.",
  },
  {
    id: "height-from-me", steps: [7],
    q: "The Merkel number KaV/L has been computed for a duty.  Can the packing height be obtained from it alone?",
    options: [
      "Yes: the height is the Merkel number times the water flow",
      "Yes: K, a and V are each reported separately, so the volume follows",
      "No: it depends only on the dry-bulb temperature of the air",
      "No: K, a and V appear only as one group, so a height needs the Ka of an actual packing, which the Merkel number does not contain",
    ],
    correct: 3,
    feedback: "The Merkel number is the requirement a duty places on a tower, the integral of cp_L dT/(h* - h).  K, a and V appear only as the group, so a fill height needs the Ka of the actual packing.",
  },
  {
    id: "range", steps: [2],
    q: "What fixes the range of a cooling tower, the difference between the hot- and cold-water temperatures?",
    options: [
      "The process duty and the water flow, through Q = L cp_L range",
      "The packing volume and the fill coefficient",
      "The wet-bulb temperature of the site",
      "The dry-air flow alone",
    ],
    correct: 0,
    feedback: "The range is set on the process side: a duty Q rejected into a water flow L gives the range by a sensible-heat balance.  The tower and the entering air decide the cold end, that is the approach.",
  },
];
