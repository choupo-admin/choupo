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
  "Diagnosis of an underperforming dryer", the chapter, as DATA (C535,
  docs/design/c535-handbook-chapter.md): prose is the part of a page that rots
  with nothing failing, and a chapter held as data can be asserted section by
  section.

  THE FORM IS A HANDBOOK CHAPTER.  Each step is one SECTION, titled by its
  subject: the definition, the relation with its units, how the engine
  evaluates it, its validity, and the rule by which the page assigns the limit.
  The page (WhyDidItNotDryTool.tsx) draws the table of the four dryers first,
  then the sections in this order, the worked examples where their quantity is
  defined, the problems last.

  THE RELATIONS ARE THE ENGINE'S, read in the unit sources before this prose
  was written; WHY_CITES holds the fragments each section relies on
  (gui/tests/whyDidItNotDry.test.ts resolves every one).  Where the engine's
  relation is not the textbook's the section says which is which:
    * the solid dryer reads the sorption isotherm at the water activity of the
      INLET air, the spray dryer at that of its EXHAUST; the textbook
      co-current dryer discharges in contact with its exhaust;
    * the heat limit and the capacity limit of the gas are two limits in the
      engine because its enthalpy balance also heats the solid and its
      moisture; for pure adiabatic evaporation of water into air they coincide;
    * the evaporative dryer stops at a declared exhaust water activity
      (default 0.95), not at saturation;
    * the limit shown on the page is NOT an engine output: the page orders the
      engine's numbers against tolerances (dryingBalance.dryerVerdict), and
      section 1 states the rules in the order they are applied.
  The numbers on the page are engine runs (WhyDidItNotDryTool); this file
  types none of them.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** One citation of the engine: the symbol's definition must hold the fragment. */
export interface WhyCite { readonly file: string; readonly symbol: string; readonly contains: string }

const HT = "src/unitOperations/heatTransfer/";
const SOLID = { file: `${HT}SolidDryer.cpp`, symbol: "SolidDryer::solve" } as const;
const EVAP = { file: `${HT}EvaporativeDryer.cpp`, symbol: "EvaporativeDryer::solve" } as const;
const SPRAY = { file: `${HT}SprayDryer.cpp`, symbol: "SprayDryer::solve" } as const;

/** The engine statements the sections rely on (a symbol and a fragment, never a line number). */
export const WHY_CITES: Readonly<Record<string, WhyCite>> = {
  wetBasisKpi: { ...SOLID, contains: "100.0 * X_final / (1.0 + X_final);" },
  inletActivity: { ...SOLID, contains: "const scalar aw = std::min(0.99, std::max(0.0, (Psat_air > 0.0) ? p_w_air / Psat_air : 0.0));" },
  isothermTarget: { ...SOLID, contains: "const scalar X_target    = std::min(X_in, X_eq);" },
  wetBulbFloor: { ...SOLID, contains: "const scalar T_floor = psychrometry::gasWetBulb(thermo, yAir, iSolv," },
  heatBinds: { ...SOLID, contains: "const bool heatBinds = (H_out(T_floor, water_rem_target) - H_in > 0.0);" },
  exhaustNotSupersaturated: { ...SOLID, contains: "if (aw_exhaust(water_pay, T_cap) <= 1.0)" },
  evaporativeCap: { ...EVAP, contains: "if (aw_exhaust(m, Tout_for(m)) >= aw_max) hi = m; else lo = m;" },
  evaporativeFloor: { ...EVAP, contains: "const scalar T_floor = psychrometry::gasWetBulb(thermo, yAir, iSolv," },
  terminalVelocity: { ...SPRAY, contains: "v_t = (rho_L - rho_g) * G * d * d / (18.0 * mu_g);" },
  residenceTime: { ...SPRAY, contains: "residence = (v_particle > 0.0) ? Lch / v_particle : 0.0;" },
  exhaustActivity: { ...SPRAY, contains: "a_w = (Psat_out > 0.0) ? std::min(0.99, y_w_ex * P_air / Psat_out) : 0.0;" },
  gab: { file: `${HT}Psychrometry.H`, symbol: "gabMoisture", contains: "/ ((1.0 - Ka) * (1.0 - Ka + sol.sorpC() * Ka));" },
  airActivity: { file: `${HT}Psychrometry.H`, symbol: "airWaterActivity", contains: "const scalar pv   = P * Y / (Y + Mv / Mc);" },
  trayEquilibrium: { file: "src/unitOperations/batch/BatchDryer.cpp", symbol: "BatchDryer::initialise",
    contains: "X_eq_ = psychrometry::gabMoisture(sol, aw_, who);" },
};

/** The chapter's first paragraph: its summary (one number of the engine follows it on the page, live). */
export const WHY_OPENING = "A convective dryer whose product leaves wetter than specified is limited by one of "
  + "three things: the capacity of the gas to take up water and to supply the heat of evaporation "
  + "(air-limited), the time the solid spends in the gas (time-limited), or the equilibrium between the "
  + "solid and the gas (equilibrium-limited), below which the moisture \\(X\\) cannot fall in that gas.  "
  + "The diagnosis identifies which, from the dryer's own numbers, before anything is changed: the outlet "
  + "moisture against the equilibrium moisture \\(X_\\mathrm{eq}\\), the water activity of the exhaust, the "
  + "approach of the outlet temperature to the wet-bulb temperature of the gas, and the residence time.  "
  + "Each limit has its own remedy, and a remedy aimed at another limit changes nothing.  The table below "
  + "is four dryers computed by the engine, each with the limit these numbers assign to it.";

export const WHY_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Four dryers and their limits",
    body: "Each row of the table is one steady-state run of the engine: a hygroscopic solid (sugar) in a "
      + "solid dryer with ample air; the same dryer with one eighth of the air; a non-hygroscopic crystal "
      + "carrying free water in an evaporative dryer short of gas; and a coarse spray in a short chamber.  "
      + "A fifth row is the first dryer at the air flow set in the control beside the table.  Columns: the "
      + "moisture of the feed and of the product on the dry basis, in kg of water per kg of dry solid; the "
      + "equilibrium moisture \\(X_\\mathrm{eq}\\) the unit reports; the water activity of the exhaust "
      + "\\(a_{w,\\mathrm{out}}\\) (its relative humidity as a fraction); the difference between the outlet "
      + "temperature and the wet-bulb temperature of the gas, in K; the residence time, in s.  A cell reads "
      + "\"no isotherm\", \"not published\" or \"none\" where the unit's model lacks the quantity.  "
      + "The last column, the limit, is not an output of the engine.  The page assigns it by comparing the "
      + "numbers of the row, in the order of the relations below, and the first that holds is taken: "
      + "(1) equilibrium-limited, the product is within the relative tolerance \\(\\epsilon_\\mathrm{iso}\\) "
      + "of \\(X_\\mathrm{eq}\\); (2) air-limited, the product is above \\(X_\\mathrm{eq}\\) (for a unit "
      + "without an isotherm, above a residual \\(X_\\mathrm{dry}\\)) and either the exhaust is saturated "
      + "within \\(\\epsilon_\\mathrm{sat}\\) or the outlet is within \\(\\delta_T\\) of the wet bulb; "
      + "(3) time-limited, the unit publishes a residence time and the product is above "
      + "\\(X_\\mathrm{eq}\\) by more than \\(\\epsilon_\\mathrm{iso}\\); otherwise the row is marked not "
      + "classified, with the reason.  The values of the four tolerances are printed under the table, "
      + "and under them the numbers each assignment used.",
    formula: String.raw`\begin{aligned}
&(1)\quad X_\mathrm{out} \le (1 + \epsilon_\mathrm{iso})\, X_\mathrm{eq}\\[4pt]
&(2)\quad a_{w,\mathrm{out}} \ge 1 - \epsilon_\mathrm{sat} \quad \text{or} \quad T_\mathrm{out} - T_\mathrm{wb} \le \delta_T\\[4pt]
&(3)\quad t_\mathrm{res} \quad \text{published and} \quad X_\mathrm{out} > (1 + \epsilon_\mathrm{iso})\, X_\mathrm{eq}
\end{aligned}`,
    where: [
      { sym: "X_\\mathrm{out}", means: "Moisture of the product on the dry basis (the engine's kpi X_final).",
        unit: "kg water / kg dry solid" },
      { sym: "X_\\mathrm{eq}", means: "Equilibrium moisture of the solid in the gas, from its sorption "
        + "isotherm (the engine's kpi X_equilibrium).", unit: "kg water / kg dry solid" },
      { sym: "a_{w,\\mathrm{out}}", means: "Water activity of the exhaust: the partial pressure of water "
        + "vapour over the saturation pressure at the outlet temperature (the engine's kpi "
        + "exhaust_humidity); 1 for saturated gas.", unit: "dimensionless" },
      { sym: "T_\\mathrm{out}", means: "Outlet temperature of the gas (and, in the solid and evaporative "
        + "dryers, of the solid).", unit: "K" },
      { sym: "T_\\mathrm{wb}", means: "Wet-bulb temperature of the inlet gas (the engine's kpi T_wetbulb).",
        unit: "K" },
      { sym: "t_\\mathrm{res}", means: "Residence time of the solid in the dryer (the engine's kpi "
        + "residenceTime; published by the spray dryer only).", unit: "s" },
      { sym: "\\epsilon_\\mathrm{iso}", means: "Relative tolerance on the equilibrium moisture.",
        unit: "dimensionless" },
      { sym: "\\epsilon_\\mathrm{sat}", means: "Tolerance on the saturation of the exhaust.",
        unit: "dimensionless" },
      { sym: "\\delta_T", means: "Tolerance on the approach to the wet bulb.", unit: "K" },
      { sym: "X_\\mathrm{dry}", means: "Residual moisture below which a solid without an isotherm counts "
        + "as dry.", unit: "kg water / kg dry solid" },
    ],
    note: "The solid dryer itself reports which of its three limits bound the answer (isotherm-reached, "
      + "heat-bound or saturation-bound) in the result block of its run, in "
      + "src/unitOperations/heatTransfer/SolidDryer.cpp (SolidDryer::solve); that word is not among its "
      + "published results, so the page reconstructs the limit from the numbers that are.  The "
      + "comparison is the function dryerVerdict of gui/src/ui/methods/dryingBalance.ts.",
  },
  {
    n: 2,
    title: "Moisture specifications and their basis",
    body: "A moisture content is stated on one of two bases.  On the wet basis, \\(w\\) is the mass of "
      + "water per unit mass of wet product; on the dry basis, \\(X\\) is the mass of water per unit mass "
      + "of bone-dry solid.  A specification of \"ten per cent moisture\" is incomplete until the basis is "
      + "named; plant practice usually means the wet basis, and drying calculations use the dry basis.  "
      + "The dry solid is conserved through the dryer, so the water removed is the flow of dry solid "
      + "times the difference of two values of \\(X\\), and the fraction of the water removed is "
      + "\\((X_\\mathrm{in} - X_\\mathrm{out})/X_\\mathrm{in}\\) whatever the flow.  The two bases agree "
      + "near zero and diverge as the moisture rises: \\(w = 0.5\\) is \\(X = 1\\), and \\(X\\) is unbounded "
      + "as \\(w\\) approaches 1.  Equal steps of \\(w\\) are therefore unequal quantities of water.  The "
      + "conversion is algebra on the two definitions, not a model.  Every dryer of the engine reports "
      + "the product moisture as \\(X\\) (kpi X_final) and as a wet-basis percentage (kpi "
      + "moisture_pct_wb), the second computed from the first by the relation below.",
    formula: String.raw`w = \frac{X}{1+X} \qquad X = \frac{w}{1-w} \qquad \dot m_w = \dot m_s\,(X_\mathrm{in} - X_\mathrm{out})`,
    where: [
      { sym: "w", means: "Moisture on the wet basis; between 0 and 1.", unit: "kg water / kg wet solid" },
      { sym: "X", means: "Moisture on the dry basis; it can exceed 1.", unit: "kg water / kg dry solid" },
      { sym: "\\dot m_w", means: "Water removed from the solid.", unit: "kg/s" },
      { sym: "\\dot m_s", means: "Flow of bone-dry solid, the same at the inlet and the outlet.",
        unit: "kg/s" },
      { sym: "X_\\mathrm{in}", means: "Moisture of the wet feed on the dry basis (the engine's kpi "
        + "X_initial).", unit: "kg water / kg dry solid" },
    ],
  },
  {
    n: 3,
    title: "Air-limited operation",
    body: "The gas of a convective dryer does two things: it carries the evaporated water away and it "
      + "supplies the heat of evaporation by cooling.  Each sets an upper bound on the water removed.  "
      + "Capacity: the humidity of the exhaust \\(Y_\\mathrm{out}\\) cannot exceed the saturation humidity "
      + "at the outlet temperature, that is \\(a_{w,\\mathrm{out}} \\le 1\\).  Heat: a wet solid in a gas "
      + "cools towards the wet-bulb temperature of the gas, so the outlet cannot lie below "
      + "\\(T_\\mathrm{wb}\\).  As the engine evaluates the solid dryer, the outlet temperature is the "
      + "root of the adiabatic enthalpy balance \\(H_\\mathrm{out} = H_\\mathrm{in}\\) between "
      + "\\(T_\\mathrm{wb}\\) and the inlet gas temperature, both streams priced on the enthalpy surface "
      + "of the property package, and the water evaporated is the least of three amounts: that which "
      + "brings the solid to \\(X_\\mathrm{eq}\\); that which the gas can pay for when cooled to "
      + "\\(T_\\mathrm{wb}\\) (heat-bound); and that which leaves the exhaust exactly saturated at its "
      + "own outlet temperature (saturation-bound).  \\(T_\\mathrm{wb}\\) is the root of the "
      + "adiabatic-saturation equation of the inlet gas at a Lewis number of 1, with the humid heat "
      + "taken at the gas temperature.  The evaporative dryer applies the same two bounds to a solid "
      + "carrying free water, with two differences: its exhaust is stopped at a declared water activity "
      + "(operation key maxExhaustHumidity, default 0.95) instead of at saturation, and its energy "
      + "balance uses a constant heat capacity of the gas, taken at the inlet temperature, and a Watson "
      + "latent heat.  In the textbook adiabatic dryer, where the gas gives up heat only to evaporate "
      + "water, the state of the gas follows its adiabatic-saturation line and reaches the wet-bulb "
      + "temperature as it reaches saturation, so the two bounds are one.  They separate in the engine "
      + "because its balance also takes the solid and its moisture from the feed temperature to the "
      + "outlet temperature: the exhaust can reach \\(T_\\mathrm{wb}\\) unsaturated, or saturate above "
      + "it.  The page assigns air-limited by relation (2) of the first section and names the bound: "
      + "\"exhaust saturated\" when \\(a_{w,\\mathrm{out}} \\ge 1 - \\epsilon_\\mathrm{sat}\\), \"gas at "
      + "its wet bulb\" when \\(T_\\mathrm{out} - T_\\mathrm{wb} \\le \\delta_T\\); the saturation test is "
      + "made first.  More gas raises both bounds; hotter gas raises the heat bound and, through a "
      + "warmer exhaust, the capacity.  Neither a longer residence time nor a larger contact area "
      + "changes an air-limited result.",
    formula: String.raw`\begin{aligned}
\dot m_s\,(X_\mathrm{in} - X_\mathrm{out}) &= G\,(Y_\mathrm{out} - Y_\mathrm{in})\\[4pt]
Y_\mathrm{out} &\le Y_\mathrm{sat}(T_\mathrm{out}) \qquad T_\mathrm{out} \ge T_\mathrm{wb}
\end{aligned}`,
    where: [
      { sym: "G", means: "Flow of dry gas through the dryer.", unit: "kg/s" },
      { sym: "Y_\\mathrm{in}", means: "Humidity of the gas entering: mass of water vapour per unit mass "
        + "of dry gas.", unit: "kg water / kg dry gas" },
      { sym: "Y_\\mathrm{out}", means: "Humidity of the exhaust.", unit: "kg water / kg dry gas" },
      { sym: "Y_\\mathrm{sat}", means: "Saturation humidity of the gas at the temperature in brackets and "
        + "the dryer pressure.", unit: "kg water / kg dry gas" },
    ],
    note: "The air control of the first section and of Example 2 is in kmol/h of humid air, the unit of "
      + "the case's stream file; the balance above is written per kilogram of dry gas.",
  },
  {
    n: 4,
    title: "Time-limited operation",
    body: "A dryer is time-limited when the gas still has capacity and heat to spare and the product "
      + "leaves above its equilibrium moisture because the solid left before the drying was complete.  "
      + "The balance of the previous section holds as an inequality only; the outlet moisture is set by "
      + "the drying rate integrated over the residence time.  Of the units on this page only the spray "
      + "dryer carries a residence time, and it is a result of the hardware, not an input: the height of "
      + "the chamber over the velocity of the particle.  In co-current flow the particle moves at the "
      + "superficial velocity of the gas plus its terminal velocity; the gas velocity is the volume "
      + "flow of the gas, at the mean of its inlet and exhaust temperatures, over the cross-section of "
      + "the chamber; the terminal velocity is Stokes's law for one diameter, the Sauter mean diameter "
      + "of the droplets.  (In counter-current flow the engine takes \\(v_t - v_g\\), with a lower bound "
      + "of \\(10^{-4}\\) m/s.)  The solid dryer and the evaporative dryer are steady balances that assume "
      + "contact sufficient to reach the bound that applies: their result is the long-time value, and "
      + "they publish neither a rate nor a residence time.  The page assigns time-limited by relation "
      + "(3) of the first section, after relations (1) and (2) have failed, and therefore only to a unit "
      + "that publishes \\(t_\\mathrm{res}\\).  The remedy is a longer residence time (a taller chamber, a "
      + "lower gas velocity) or a shorter drying time (a finer spray: the drying time of a droplet falls "
      + "steeply with its diameter, and so does its terminal velocity).  More gas at the same "
      + "temperature shortens the residence time.",
    formula: String.raw`t_\mathrm{res} = \frac{H}{v_p} \qquad v_p = v_g + v_t \qquad v_t = \frac{(\rho_L - \rho_g)\, g\, d^2}{18\, \mu_g}`,
    where: [
      { sym: "H", means: "Height of the drying chamber (operation key chamberHeight).", unit: "m" },
      { sym: "v_p", means: "Velocity of the particle along the chamber.", unit: "m/s" },
      { sym: "v_g", means: "Superficial velocity of the gas in the chamber.", unit: "m/s" },
      { sym: "v_t", means: "Terminal velocity of the particle in the gas (Stokes's law).", unit: "m/s" },
      { sym: "\\rho_L", means: "Density of the liquid feed.", unit: "kg/m3" },
      { sym: "\\rho_g", means: "Density of the gas.", unit: "kg/m3" },
      { sym: "g", means: "Acceleration of gravity.", unit: "m/s2" },
      { sym: "d", means: "Diameter of the droplet: the Sauter mean diameter of the spray.", unit: "m" },
      { sym: "\\mu_g", means: "Viscosity of the gas.", unit: "Pa s" },
    ],
    note: "Validity of Stokes's law: particle Reynolds number below about 1; the engine applies it without "
      + "a correction at higher values.  The spray dryer publishes its exhaust temperature and the "
      + "wet-bulb temperature of its inlet gas but not the water activity of its exhaust, so for it "
      + "relation (2) is tested on the temperature approach alone.",
  },
  {
    n: 5,
    title: "Equilibrium-limited operation",
    body: "A hygroscopic solid in contact with a gas of water activity \\(a_w\\) retains, at equilibrium, "
      + "the moisture given by its sorption isotherm.  That moisture, \\(X_\\mathrm{eq}\\), is a lower "
      + "bound on the product: neither more gas at the same state, nor more heat, nor more time takes "
      + "the solid below it.  The engine evaluates the Guggenheim-Anderson-de Boer (GAB) isotherm, the "
      + "first relation below, with the three parameters of the sorption record declared for the solid; "
      + "the record is a fit to measurements and is extrapolated below the lowest "
      + "water activity it was fitted over.  The water activity is the partial pressure of water vapour "
      + "over the saturation pressure of water at the gas temperature, the relative humidity as a "
      + "fraction; the engine limits it to 0.99 and stops with an error where \\(K a_w \\ge 1\\).  The gas "
      + "at which it is taken differs between units.  The solid dryer takes the inlet gas: its "
      + "\\(X_\\mathrm{eq}\\) is that of a solid finished by fresh gas (a batch dried to its end point, a "
      + "through-circulation bed).  The spray dryer takes its exhaust, with which the powder leaves.  "
      + "The batch tray dryer takes the declared air of the tray.  A continuous co-current dryer "
      + "discharges its solid in contact with the exhaust, which is the more humid and the cooler of the "
      + "two gases and so has the higher \\(X_\\mathrm{eq}\\): for such a dryer the value of the solid "
      + "dryer is optimistic.  The page assigns equilibrium-limited by relation (1) of the first "
      + "section, which is tested first.  Since \\(a_w\\) rises with the humidity \\(Y\\) of the gas and "
      + "falls as its temperature rises, a specification attainable in dry air can lie below "
      + "\\(X_\\mathrm{eq}\\) in humid air at the same temperature.  The remedies are a drier gas "
      + "(dehumidified intake) or a hotter one.",
    formula: String.raw`\begin{aligned}
X_\mathrm{eq} &= \frac{X_m\, C\, K\, a_w}{(1 - K a_w)\,(1 - K a_w + C K a_w)}\\[4pt]
a_w &= \frac{p_v}{P_\mathrm{sat}(T)} \qquad p_v = \frac{P\, Y}{Y + M_v/M_c}
\end{aligned}`,
    where: [
      { sym: "X_m", means: "Monolayer moisture of the GAB isotherm, from the solid's sorption record.",
        unit: "kg water / kg dry solid" },
      { sym: "C", means: "GAB energy constant of the monolayer, from the sorption record.",
        unit: "dimensionless" },
      { sym: "K", means: "GAB multilayer constant, from the sorption record.", unit: "dimensionless" },
      { sym: "a_w", means: "Water activity of the gas: its relative humidity as a fraction.",
        unit: "dimensionless" },
      { sym: "p_v", means: "Partial pressure of water vapour in the gas.", unit: "Pa" },
      { sym: "P_\\mathrm{sat}", means: "Saturation pressure of water at the temperature in brackets.",
        unit: "Pa" },
      { sym: "T", means: "Temperature of the gas at which the isotherm is read.", unit: "K" },
      { sym: "P", means: "Total pressure.", unit: "Pa" },
      { sym: "Y", means: "Humidity of the gas.", unit: "kg water / kg dry gas" },
      { sym: "M_v", means: "Molar mass of water.", unit: "g/mol" },
      { sym: "M_c", means: "Mean molar mass of the dry carrier gas.", unit: "g/mol" },
    ],
  },
  {
    n: 6,
    title: "Remedies, and what each one moves",
    body: "A remedy acts on one of the limits.  More gas at the same inlet state raises the capacity and "
      + "the heat available, lowers the humidity of the exhaust, and leaves the \\(X_\\mathrm{eq}\\) of "
      + "the inlet gas where it was.  Hotter gas raises the heat available and lowers the inlet water "
      + "activity, hence \\(X_\\mathrm{eq}\\); it is bounded by what the product tolerates.  A drier "
      + "intake lowers \\(X_\\mathrm{eq}\\) and raises the driving force by the same difference of "
      + "humidity everywhere.  More contact area or residence time acts only where a rate governs.  A "
      + "change of flow arrangement redistributes the driving force along the dryer at the same gas, "
      + "area and solid.  Where a rate governs, the effect of each remedy follows from the rate "
      + "equation.  The convective dryer of the engine, used in Example 5, integrates the moisture of "
      + "the solid along a declared gas-solid contact area: the local rate is the constant rate "
      + "\\(R_c\\), a gas-film coefficient times the difference between the saturation humidity at the "
      + "local wet bulb and the local humidity, multiplied by the characteristic drying curve "
      + "\\(f(\\Phi)\\) of the material, with \\(f = 1\\) above the critical moisture.  The gas cools "
      + "and humidifies along the area, so \\(T_\\mathrm{wb}\\), \\(Y\\) and \\(X_\\mathrm{eq}\\) are local.  "
      + "In co-current flow the driest solid meets the most used gas, and the falling-rate factor and "
      + "the humidity difference decline together; in counter-current flow the driest solid meets the "
      + "fresh gas.",
    formula: String.raw`\dot m_s\, \frac{\mathrm{d}X}{\mathrm{d}\xi} = -R\, A \qquad R = R_c\, f(\Phi) \qquad R_c = k_Y\,\bigl(Y_\mathrm{sat}(T_\mathrm{wb}) - Y\bigr) \qquad \Phi = \frac{X - X_\mathrm{eq}}{X_c - X_\mathrm{eq}}`,
    where: [
      { sym: "\\xi", means: "Fraction of the contact area passed by the solid.", unit: "dimensionless" },
      { sym: "R", means: "Local drying rate per unit contact area.", unit: "kg/(m2 s)" },
      { sym: "A", means: "Gas-solid contact area (operation key area).", unit: "m2" },
      { sym: "R_c", means: "Constant drying rate at the local gas state.", unit: "kg/(m2 s)" },
      { sym: "f", means: "Characteristic drying curve of the material: the ratio of the rate to the "
        + "constant rate, a function of the argument in brackets.", unit: "dimensionless" },
      { sym: "\\Phi", means: "Characteristic moisture: 1 at the critical moisture, 0 at equilibrium.",
        unit: "dimensionless" },
      { sym: "k_Y", means: "Gas-film mass-transfer coefficient on a humidity driving force (operation "
        + "key k_Y).", unit: "kg/(m2 s)" },
      { sym: "X_c", means: "Critical moisture of the material (operation key criticalMoisture).",
        unit: "kg water / kg dry solid" },
    ],
    note: "The rate equation is that of src/unitOperations/heatTransfer/ConvectiveDryer.H.  The critical "
      + "moisture, the coefficient and the curve of the case of Example 5 are declared by the case as "
      + "hypothetical teaching values, not measurements on the material.",
  },
];

export const WHY_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "classification-not-diagnosis",
    title: "The limit is an ordering of one run's numbers against stated tolerances.",
    body: "A real dryer can be near two limits at once, and a number just inside a tolerance would be "
      + "assigned differently with the tolerance moved; the numbers used are printed under the table "
      + "so that the margin can be judged.  The relations are applied in a fixed order, so a product "
      + "within tolerance of its equilibrium moisture is assigned equilibrium-limited even when its "
      + "exhaust is also saturated.  The page solves nothing: every number compared is a result of an "
      + "engine run.",
  },
  {
    id: "heat-and-room-one-line",
    title: "The heat bound and the capacity bound coincide for pure adiabatic evaporation.",
    body: "For evaporation alone in an adiabatic dryer the gas reaches its wet-bulb temperature as it "
      + "reaches saturation; the equality is approximate, the psychrometric ratio being near 1 for air "
      + "and water (Treybal 1980).  The two bounds separate in the engine because the enthalpy balance "
      + "of the solid dryer also brings the solid and its moisture from the feed temperature to the "
      + "outlet temperature, which it solves between the wet-bulb temperature and the inlet gas "
      + "temperature (SolidDryer::solve).  The page tells the two apart by the water activity of the "
      + "exhaust and the temperature approach; it does not report how the heat was divided.  A real "
      + "dryer also loses heat through its walls, which neither unit includes.",
  },
  {
    id: "no-kinetics-in-two-units",
    title: "The solid dryer and the evaporative dryer are steady balances without a residence time.",
    body: "Both are a mass and an energy balance (the first with an isotherm, the second with free "
      + "water) that assume contact sufficient to reach the bound that applies.  They publish neither a "
      + "rate nor a residence time, so relation (3) cannot hold for them, and a product they leave wet "
      + "is assigned to the air or left unclassified.  Only the spray dryer carries a residence time, "
      + "for one droplet diameter.",
  },
  {
    id: "evaporative-no-isotherm",
    title: "The evaporative dryer is without an isotherm and stops below saturation.",
    body: "It models free surface water, so it reports no equilibrium moisture and can never be assigned "
      + "equilibrium-limited.  Its exhaust is stopped at the declared maxExhaustHumidity (default "
      + "0.95), below the saturation tolerance of relation (2): a run stopped there with its outlet "
      + "above the wet bulb is marked not classified by the page, although the unit itself reports it "
      + "as saturation-limited.  The run of the table is stopped by the heat bound.",
  },
  {
    id: "declared-isotherm",
    title: "The equilibrium moisture is a declared sorption record, read at a gas that differs by unit.",
    body: "X_eq is the GAB isotherm with the parameters of the record the case declares for the solid.  "
      + "The solid dryer evaluates it at the water activity of the inlet gas, the spray dryer at that "
      + "of the exhaust, the tray at that of its declared air; in each the water activity is limited to "
      + "0.99.  It is not derived from the chemistry of the solid, and below the lowest water "
      + "activity the record was fitted over it is an extrapolation.",
  },
  {
    id: "fixed-air",
    title: "The air of the tray in Example 4 is a declared constant.",
    body: "The tray sits in air of fixed temperature and humidity that is not humidified by the water it "
      + "takes up; in a real tray dryer the air is more humid at its outlet end, and the equilibrium "
      + "moisture there is higher.",
  },
  {
    id: "spray-no-exhaust-activity",
    title: "The spray dryer's row is tested on the temperature approach alone.",
    body: "The spray dryer publishes the exhaust temperature and the wet-bulb temperature of the gas but "
      + "not the water activity of its exhaust, so the page cannot test its exhaust for saturation.  "
      + "Its time-limited assignment therefore rests on an outlet well above the wet bulb, not on a "
      + "measured margin of humidity.",
  },
];

export const WHY_QUIZ: readonly QuizQuestion[] = [
  {
    id: "which-percent", steps: [2],
    hint: "Convert the two moistures to the dry basis, then take the fraction of the water that has left.",
    hintStep: 2,
    q: "A feed is dried from 50 per cent to 10 per cent moisture on the wet basis.  What fraction of its water has been removed?",
    options: [
      "40 per cent, the difference of the two figures",
      "Almost 90 per cent: on the dry basis X falls from 1 to about 0.11",
      "50 per cent",
      "It cannot be stated without the mass of solid",
    ],
    correct: 1,
    feedback: "The dry solid is conserved, so the fraction removed is the fall in X over its initial "
      + "value: from X = 1 to X = 0.11 that is almost nine tenths, and the mass of solid cancels.",
  },
  {
    id: "starved-dryer", steps: [3],
    hint: "Compare the water activity of the exhaust with 1 in the row of the table.",
    hintStep: 3,
    q: "A solid dryer leaves its product above the equilibrium moisture with its exhaust saturated.  Which change lowers the product moisture?",
    options: [
      "A longer residence time",
      "More dry gas through the dryer",
      "A finer product",
      "A hotter product",
    ],
    correct: 1,
    feedback: "A saturated exhaust carries no more water whatever the contact time.  The water that "
      + "can leave is the capacity of the gas, which grows with the gas flow.",
  },
  {
    id: "wet-bulb-floor", steps: [3],
    hint: "Compare the outlet temperature with the wet-bulb temperature, and the water activity of the exhaust with 1, in the same row.",
    hintStep: 3,
    q: "The exhaust is unsaturated, yet the gas leaves at its wet-bulb temperature with water still on the solid.  What does this indicate?",
    options: [
      "The dryer is time-limited",
      "The gas has given up its available heat before reaching its capacity, part of the heat having gone to warm the solid and its moisture; more gas or hotter gas is required",
      "The solid is at its equilibrium moisture",
      "The wet-bulb temperature was measured wrongly",
    ],
    correct: 1,
    feedback: "For evaporation alone the gas reaches its wet-bulb temperature as it reaches saturation, "
      + "so an unsaturated exhaust at the wet bulb means that heat went elsewhere: to the solid and its "
      + "moisture.  The heat bound is reached before the capacity bound, and the remedy is more gas or "
      + "hotter gas.",
  },
  {
    id: "clock", steps: [4],
    hint: "Read the outlet temperature against the wet bulb, and the residence time, in the row of the spray dryer.",
    hintStep: 4,
    q: "The outlet of a spray dryer is well above the wet-bulb temperature of the gas, its exhaust is far from saturation, and the powder is above its equilibrium moisture.  What limits the dryer?",
    options: [
      "The gas, as in every dryer",
      "The residence time: the droplet required longer than the chamber provides",
      "The equilibrium with the gas",
      "Nothing: the product is dry",
    ],
    correct: 1,
    feedback: "With capacity and heat to spare and the product above equilibrium, the residence time "
      + "governs: a taller chamber or a finer spray, not more gas.",
  },
  {
    id: "humid-day", steps: [5],
    hint: "Follow the dotted line of each curve of Example 4 as the humidity of the air rises.",
    hintStep: 5,
    q: "A tray is dried for an unlimited time in air more humid than on the previous day, at the same temperature.  How does the lowest attainable moisture change?",
    options: [
      "It is unchanged: time reaches any moisture",
      "It rises: it is the equilibrium moisture at the higher water activity of the air",
      "It falls",
      "It becomes zero",
    ],
    correct: 1,
    feedback: "The lower bound is the equilibrium moisture at the water activity of the air, and more "
      + "humid air at the same temperature has the higher water activity.  A longer time only "
      + "approaches the bound.",
  },
];
