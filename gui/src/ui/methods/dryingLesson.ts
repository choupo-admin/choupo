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
  The text of the chapter "Batch drying: the drying curve" (tool `drying`;
  C535, docs/design/c535-handbook-chapter.md), as DATA: the opening paragraph,
  one step per section, the limits and the problems.  A section is named by
  its quantity; DryingCurveTool.tsx draws the figure and puts the worked
  examples where their quantity is defined.

  EVERY RELATION IS STATED AS THE ENGINE EVALUATES IT, in
  src/unitOperations/batch/BatchDryer.cpp, its psychrometry in
  src/unitOperations/heatTransfer/Psychrometry.H and the falling-rate curve in
  src/unitOperations/heatTransfer/DryingCurve.cpp; DRYING_CITES names each
  statement by its symbol and a fragment (never a line number), and
  tests/dryingLesson.test.ts reads every fragment back out of the source.
  Where the textbook relation differs, both are given and named:

    * the wet-bulb temperature is the adiabatic-saturation temperature at
      Le = 1, the humid heat taken at the gas temperature;
    * the constant-rate flux is formed on the mass-transfer side, with a
      DECLARED gas-film coefficient k_Y: no transfer correlation is evaluated;
    * X_c is a DECLARED INPUT (`operation.criticalMoisture`), echoed as a KPI;
    * the falling-rate period is a declared characteristic curve f(Phi), not a
      transport mechanism;
    * the solid's temperature is NOT integrated in the tray of this chapter;
    * the time of the break is OBSERVED on the integrated curve, and the
      closed forms are the hand check the engine prints.

  No number of a run is typed here: the examples take theirs from the engine
  (DryingCurveTool.tsx, DryingCards.tsx).  The one literal of a run, the wet
  bulb the witness was charged at, is held to its golden by
  bin/curate/check_lesson_typed_numbers.py.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** One citation of the engine: the symbol's definition must hold the fragment. */
export interface DryingCite { readonly file: string; readonly symbol: string; readonly contains: string }

const UNIT = "src/unitOperations/batch/BatchDryer.cpp";
const PSY = "src/unitOperations/heatTransfer/Psychrometry.H";
const CURVE = "src/unitOperations/heatTransfer/DryingCurve.cpp";

/** The engine statements the sections rely on (a symbol and a fragment, never a line number). */
export const DRYING_CITES: Readonly<Record<string, DryingCite>> = {
  drySolid: { file: UNIT, symbol: "BatchDryer::initialise", contains: "m_solid_ = state_.n[iSolid_] * sol.MW();" },
  moisture: { file: UNIT, symbol: "BatchDryer::moistureOf_",
    contains: "return y[iWater_] * thermo_->comp(iWater_).MW() / m_solid_;" },
  constantBranch: { file: UNIT, symbol: "BatchDryer::flux_", contains: "if (X > X_c_) return R_c_;" },
  fallingBranch: { file: UNIT, symbol: "BatchDryer::flux_",
    contains: "return R_c_ * curve_.f((X - X_eq_) / (X_c_ - X_eq_));" },
  constantFlux: { file: UNIT, symbol: "BatchDryer::initialise", contains: "R_c_ = kY_ * dY;" },
  humidHeatAtGasT: { file: UNIT, symbol: "BatchDryer::initialise",
    contains: "const scalar cpc = carr.cpIdealGas().Cp(T_air_) / Mc * 1000.0;" },
  latentAtWetBulb: { file: UNIT, symbol: "BatchDryer::initialise",
    contains: "lambda_wb_ = lambdaOf_(T_wb_);" },
  wetBulbBalance: { file: PSY, symbol: "psychrometry::wetBulb", contains: "- (cpc + Y * cpv) * (T - Twb) / lam;" },
  wetBulbBracket: { file: PSY, symbol: "psychrometry::wetBulb", contains: "scalar lo = 273.65, hi = T;" },
  saturationHumidity: { file: PSY, symbol: "psychrometry::Ysat", contains: "return (Mv / Mc) * pv / (P - pv);" },
  waterActivity: { file: PSY, symbol: "psychrometry::airWaterActivity",
    contains: "const scalar pv = P * Y / (Y + Mv / Mc);" },
  activityCeiling: { file: UNIT, symbol: "BatchDryer::initialise",
    contains: "aw_ = std::min(0.99, std::max(0.0, awRaw));" },
  gab: { file: PSY, symbol: "psychrometry::gabMoisture",
    contains: "/ ((1.0 - Ka) * (1.0 - Ka + sol.sorpC() * Ka));" },
  balance: { file: UNIT, symbol: "BatchDryer::odeDerivative",
    contains: "dydt[iWater_] = -R * area_ / thermo_->comp(iWater_).MW();" },
  breakObserved: { file: UNIT, symbol: "BatchDryer::noteTimeAdvanced",
    contains: "? tPrev_ + (t - tPrev_) * (XPrev_ - X_c_) / span" },
  handBreak: { file: UNIT, symbol: "BatchDryer::initialise", contains: "m_solid_ * (X_0_ - X_c_) / (R_c_ * area_)" },
  handTau: { file: UNIT, symbol: "BatchDryer::initialise", contains: "m_solid_ * (X_c_ - X_eq_) / (R_c_ * area_)" },
  powerCurve: { file: CURVE, symbol: "DryingCurve::f", contains: "case Shape::power: return std::pow(phi, n_);" },
  filmCoefficient: { file: UNIT, symbol: "BatchDryer::initialise", contains: "hConv_ = kY_ * (cpc + Y_air_ * cpv);" },
  solidEnergy: { file: UNIT, symbol: "BatchDryer::odeDerivative",
    contains: "dydt[N] = (X > X_c_) ? 0.0 : (qIn - qEv) / heatCap_(X);" },
  latentEnergy: { file: UNIT, symbol: "BatchDryer::kpis",
    contains: "k[\"latentEnergy_kJ\"] = (X_0_ - X) * m_solid_ * lambda_wb_ / 1000.0;" },
};

/** The chapter's first paragraph: its summary (the one number follows it on the page, live). */
export const DRYING_OPENING = "A drying curve is the {@moisture-content|moisture content} \\(X\\) of a solid, in kg of "
  + "moisture per kg of dry solid, plotted against time \\(t\\) for a batch exposed to a gas of fixed "
  + "temperature and humidity (constant drying conditions).  Its slope gives the drying flux \\(R\\), "
  + "the mass of moisture evaporated per unit exposed area and time.  A solid whose surface starts "
  + "wet shows two periods.  In the constant-rate period, \\(X > X_c\\), the flux has the value "
  + "\\(R_c\\) set by transfer through the gas film from a surface at the wet-bulb temperature of "
  + "the gas.  In the falling-rate period, between the critical moisture content \\(X_c\\) and the "
  + "equilibrium moisture content \\(X_\\mathrm{eq}\\), the flux falls to zero and the transport of "
  + "moisture inside the solid governs.  The drying time is the integral of \\(m_s\\,\\mathrm{d}X/(R A)\\) "
  + "over both periods, with \\(m_s\\) the mass of dry solid and \\(A\\) the exposed area.  The curve "
  + "below is integrated by the engine's batch dryer for a tray of wet sucrose in a gas of declared "
  + "state.";

export const DRYING_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The drying curve",
    body: "The figure has two views of one engine run, chosen with the control \"plot\".  "
      + "\\(X(t)\\): abscissa, time in s; ordinate, {@moisture-content|moisture content} \\(X\\) in kg of moisture per kg of "
      + "dry solid.  \\(R(X)\\): abscissa, moisture content; ordinate, drying {@flux|flux} \\(R\\) in kg/(m² s); "
      + "the run proceeds from right to left.  Both curves are columns of the engine's trajectory; "
      + "the two colours separate the samples with \\(X > X_c\\) (constant rate) from those with "
      + "\\(X \\le X_c\\) (falling rate), by the comparison the engine's flux uses.  The dashed lines "
      + "are the critical moisture content \\(X_c\\), a declared input, and the equilibrium moisture "
      + "content \\(X_\\mathrm{eq}\\), a result; on \\(X(t)\\) the vertical line is the time at which the "
      + "engine observed \\(X\\) cross \\(X_c\\).  The engine integrates the moisture balance of the "
      + "charge, first relation below, with the flux of the second: \\(R_c\\) above \\(X_c\\) and "
      + "\\(R_c f(\\Phi)\\) at and below it.  The dry solid, the exposed area and the state of the gas "
      + "are constant through the run.  Not every material has a constant-rate period: a solid charged "
      + "at or below its critical moisture content, or one whose moisture is bound from the start (many "
      + "hygroscopic and biological materials), dries in the falling-rate period throughout.  The "
      + "controls set the gas temperature and humidity, the tray loading, \\(X_c\\), the exponent of the "
      + "falling-rate curve and the length of the run.",
    formula: String.raw`\begin{aligned}
\frac{\mathrm{d}X}{\mathrm{d}t} &= -\frac{R\,A}{m_s}\\[4pt]
R &= \begin{cases} R_c, & X > X_c\\ R_c\, f(\Phi), & X \le X_c \end{cases}
\qquad \Phi = \frac{X - X_\mathrm{eq}}{X_c - X_\mathrm{eq}}
\end{aligned}`,
    where: [
      { sym: "\\mathrm{d}X/\\mathrm{d}t", means: "Rate of change of the moisture content of the charge.",
        unit: "kg/(kg s)" },
      { sym: "\\mathrm{d}X", means: "Change of the moisture content.", unit: "kg/kg dry solid" },
      { sym: "\\mathrm{d}t", means: "Interval of time.", unit: "s" },
      { sym: "X", means: "Moisture content on the {@dry-basis|dry basis}.  (Other chapters use the letter for a "
        + "conversion or a mole ratio.)", unit: "kg moisture / kg dry solid" },
      { sym: "t", means: "Time from the start of the run.", unit: "s" },
      { sym: "R", means: "Drying flux: mass of moisture evaporated per unit exposed area and time.  "
        + "(Not a reflux ratio and not the gas constant.)", unit: "kg/(m2 s)" },
      { sym: "A", means: "Exposed area of the charge, constant.", unit: "m2" },
      { sym: "m_s", means: "Mass of dry solid in the charge, constant.", unit: "kg" },
      { sym: "R_c", means: "Flux of the constant-rate period.", unit: "kg/(m2 s)" },
      { sym: "X_c", means: "Critical moisture content, a declared input.", unit: "kg/kg dry solid" },
      { sym: "f", means: "Characteristic drying curve: the flux relative to the constant-rate flux, "
        + "f = R/R_c, as a function of Φ; f(1) = 1 and f(0) = 0.", unit: "-" },
      { sym: "\\Phi", means: "Normalised free moisture content: 1 at the critical moisture content, 0 at "
        + "equilibrium.", unit: "-" },
      { sym: "X_\\mathrm{eq}", means: "Equilibrium moisture content of the solid in the gas.",
        unit: "kg/kg dry solid" },
    ],
    note: "Every relation of this chapter is stated as the engine evaluates it, in "
      + "src/unitOperations/batch/BatchDryer.cpp, Psychrometry.H and DryingCurve.cpp; where the "
      + "textbook relation differs, both are given and named.",
  },
  {
    n: 2,
    title: "Moisture content",
    body: "The {@moisture-content|moisture content} on the {@dry-basis|dry basis}, \\(X\\), is the mass of moisture per unit mass of dry "
      + "solid.  The dry solid is conserved through the dryer, so the moisture removed between two "
      + "states is \\(m_s\\) times the difference of two values of \\(X\\); \\(X\\) is unbounded above and "
      + "exceeds 1 for a solid holding more than its own dry mass of moisture.  The moisture content "
      + "on the wet basis, \\(w\\), is the mass of moisture per unit mass of wet solid, the number a "
      + "moisture specification usually quotes; the two are related by the second line below, and a "
      + "difference of two values of \\(w\\) is not a mass of moisture per unit of anything conserved.  "
      + "The free moisture content is \\(X - X_\\mathrm{eq}\\): the part the gas can remove.  The engine "
      + "forms the dry-solid mass once, from the amount of the component that carries the sorption "
      + "record in the initial charge, and evaluates \\(X\\) from the amount of moisture left; it "
      + "reports the dry basis only.  One solid and one moisture are integrated: a charge with two "
      + "components carrying a sorption record is rejected, and so is a charge without dry solid.",
    formula: String.raw`\begin{aligned}
X &= \frac{n_w\, M_w}{m_s} \qquad [\text{kg moisture / kg dry solid}]\\[4pt]
w &= \frac{X}{1 + X} \qquad X = \frac{w}{1 - w}
\end{aligned}`,
    where: [
      { sym: "n_w", means: "Amount of moisture in the charge: the one state the engine integrates.",
        unit: "kmol" },
      { sym: "M_w", means: "Molar mass of the moisture, from its component record.", unit: "kg/kmol" },
      { sym: "w", means: "Moisture content on the wet basis: mass of moisture per unit mass of wet solid.",
        unit: "kg moisture / kg wet solid" },
    ],
  },
  {
    n: 3,
    title: "Constant-rate period",
    body: "While liquid moisture covers the surface, the flux is that of evaporation from a free "
      + "liquid surface and does not depend on the solid.  The surface takes the temperature at which "
      + "the heat arriving from the gas equals the {@latent-heat|latent heat} leaving with the vapour, the {@wet-bulb-temperature|wet-bulb "
      + "temperature} \\(T_\\mathrm{wb}\\), below the gas temperature \\(T\\); a heat-sensitive material "
      + "therefore stays cool through this period, whatever the gas temperature.  The engine finds "
      + "\\(T_\\mathrm{wb}\\) from the first relation below by bisection between 273.65 K and \\(T\\), to "
      + "1e-7 K.  That relation is the adiabatic-saturation balance, which is the wet-bulb balance when "
      + "the {@lewis-number|Lewis number} of the pair is 1; the humid heat is evaluated at the gas temperature and the "
      + "latent heat at \\(T_\\mathrm{wb}\\).  The psychrometric wet bulb of the Psychrometrics chapter "
      + "multiplies the right-hand side by \\(\\mathrm{Le}^{2/3}\\); the two coincide closely for water "
      + "in air and differ for other pairs.  The saturation humidity is Dalton's relation on the "
      + "{@saturation|saturation pressure} of the thermodynamic package, third line.  The flux is then formed on the "
      + "mass-transfer side alone, second line, with a gas-{@mass-transfer-coefficient|film coefficient} \\(k_Y\\) that is declared "
      + "sample and equipment data: no correlation in gas velocity or geometry is evaluated, so the "
      + "controls move \\(T_\\mathrm{wb}\\) and the {@driving-force|driving force} and leave \\(k_Y\\) as the case declares "
      + "it.  The textbook form on the heat-transfer side, \\(R_c = h\\,(T - T_\\mathrm{wb})/\\lambda\\), "
      + "is the same statement when \\(h = k_Y (c_c + Y c_v)\\).  \\(R_c\\) depends on the gas "
      + "(temperature, humidity, and velocity through \\(k_Y\\)) and on neither the solid nor the "
      + "loading.  A real tray also receives heat by conduction from the shelf and by radiation from "
      + "the walls, which raise the surface above \\(T_\\mathrm{wb}\\) and the flux above this \\(R_c\\); "
      + "neither is in the model.",
    formula: String.raw`\begin{aligned}
Y_\mathrm{sat}(T_\mathrm{wb}) - Y &= \frac{(c_c + Y\,c_v)\,(T - T_\mathrm{wb})}{\lambda(T_\mathrm{wb})}\\[4pt]
R_c &= k_Y \left( Y_\mathrm{sat}(T_\mathrm{wb}) - Y \right) \qquad [\text{kg/(m}^2\,\text{s)}]\\[4pt]
Y_\mathrm{sat}(T) &= \frac{M_w}{M_c} \cdot \frac{P_\mathrm{sat}(T)}{P - P_\mathrm{sat}(T)}
\end{aligned}`,
    where: [
      { sym: "Y", means: "Humidity ratio of the gas, a declared constant of the run: the gas does not "
        + "humidify as it takes up moisture.", unit: "kg moisture / kg dry gas" },
      { sym: "Y_\\mathrm{sat}", means: "Saturation humidity ratio at a temperature and the total pressure.",
        unit: "kg moisture / kg dry gas" },
      { sym: "T_\\mathrm{wb}", means: "Wet-bulb temperature of the gas, here its adiabatic-saturation "
        + "temperature at Le = 1.  The surface is held at it while X > X_c.", unit: "K" },
      { sym: "T", means: "Dry-bulb temperature of the gas, constant through the run.  The temperature of "
        + "the charge is not a state of this tray: it is carried at the value the case charged, "
        + "close to the wet bulb of the gas the case declares; the engine did not compute it.", unit: "K" },
      { sym: "c_c", means: "Specific heat capacity of the dry carrier gas at T.", unit: "J/(kg K)" },
      { sym: "c_v", means: "Specific heat capacity of the moisture vapour at T; c_c + Y c_v is the humid heat.",
        unit: "J/(kg K)" },
      { sym: "\\lambda", means: "Latent heat of vaporisation of the moisture per unit mass.", unit: "J/kg" },
      { sym: "k_Y", means: "Gas-film mass-transfer coefficient: flux per unit difference of humidity ratio.  "
        + "Declared data, with no default.", unit: "kg/(m2 s)" },
      { sym: "M_c", means: "Molar mass of the carrier gas, from its component record.", unit: "kg/kmol" },
      { sym: "P_\\mathrm{sat}", means: "Saturation pressure of the moisture, from the thermodynamic package.",
        unit: "Pa" },
      { sym: "P", means: "Total pressure, that of the charge.", unit: "Pa" },
    ],
  },
  {
    n: 4,
    title: "Critical moisture content",
    body: "The critical moisture content \\(X_c\\) is the moisture content at which the solid can no "
      + "longer bring moisture to its surface as fast as the gas removes it, so that the flux starts "
      + "to fall.  It is not a property of the material alone: it rises with the drying flux and "
      + "with the thickness of the layer, because a surface dried faster, or fed from further away, "
      + "reaches its critical state at a higher mean moisture content.  It is therefore measured, in a drying test at "
      + "the thickness and gas conditions of the dryer.  In this engine \\(X_c\\) is a declared input "
      + "of the case (operation.criticalMoisture), echoed as the KPI X_critical: nothing in the engine "
      + "predicts it, and it stays where it was declared when the gas or the loading is changed.  The "
      + "corner of \\(R(X)\\) is at \\(X_c\\) by construction, so reading it off the figure recovers the "
      + "input.  A critical moisture content at or below \\(X_\\mathrm{eq}\\) is rejected.  What the run "
      + "determines is the time at which the curve reaches \\(X_c\\).  With a constant flux it is the "
      + "relation below, which the engine prints as a hand check; the KPI t_critical is the crossing "
      + "observed on the integrated curve, interpolated linearly between the two accepted states that "
      + "bracket it, and it is published only when the run saw the crossing.",
    formula: String.raw`t_c = \frac{m_s\,(X_0 - X_c)}{R_c\, A}`,
    where: [
      { sym: "t_c", means: "Duration of the constant-rate period.", unit: "s" },
      { sym: "X_0", means: "Initial moisture content of the charge.", unit: "kg/kg dry solid" },
    ],
  },
  {
    n: 5,
    title: "Falling-rate period",
    defines: [
      { id: "characteristic-drying-curve", name: "Characteristic drying curve", terms: ["characteristic drying curve"] },
    ],
    body: "Below \\(X_c\\) the moisture must travel from inside the solid to a surface that is partly "
      + "dry or receding, and that transport, not the gas film, limits the flux, which falls to zero "
      + "at \\(X_\\mathrm{eq}\\).  The engine represents the period by a characteristic drying curve "
      + "(van Meel, 1958): the flux relative to the constant-rate flux is a function \\(f\\) of the "
      + "normalised free moisture content \\(\\Phi\\) alone.  This is a modelling choice and not a "
      + "transport mechanism.  Three shapes are accepted: linear, \\(f = \\Phi\\), used when the case "
      + "declares none; a power law, \\(f = \\Phi^{n}\\); and a measured table, interpolated linearly, "
      + "which can carry two falling-rate periods.  A power law or a table must state its source.  The "
      + "case of this chapter declares the power law with \\(n = 1\\), a hypothetical teaching curve, "
      + "so that the control \"drying-curve exponent\" has a number to move.  The curve is a property "
      + "of the material's internal transport, so it does not change with the gas.  With \\(n = 1\\) the "
      + "free moisture content decays exponentially with the {@time-constant|time constant} \\(\\tau\\) and never "
      + "reaches \\(X_\\mathrm{eq}\\); with \\(n < 1\\) it reaches \\(X_\\mathrm{eq}\\) at the finite time "
      + "\\(\\tau/(1 - n)\\) after the break, a property of the curve chosen; with \\(n > 1\\) the tail "
      + "is algebraic and slower than the exponential.  The linear law is the textbook's "
      + "\"rate proportional to the free moisture content\".  The textbook's other limit, a falling "
      + "rate controlled by diffusion of liquid in the solid, gives a time proportional to the "
      + "square of the thickness of the layer; no diffusion coefficient or internal profile exists "
      + "in this engine.  As evaporation weakens, the surface leaves the wet-bulb temperature "
      + "and approaches the gas temperature: this is the period in which a heat-sensitive product is "
      + "at risk.  The tray of this chapter carries its temperature at the charged value; Example 5 "
      + "runs the case that integrates one temperature for the whole charge.",
    formula: String.raw`\begin{aligned}
R &= R_c\, f(\Phi), \qquad f(\Phi) = \Phi^{n}, \qquad \tau = \frac{m_s\,(X_c - X_\mathrm{eq})}{R_c\, A}\\[4pt]
n = 1:\quad \Phi &= \exp\!\left(-\frac{t - t_c}{\tau}\right)\\[4pt]
n \ne 1:\quad \Phi &= \left[\,1 - (1 - n)\,\frac{t - t_c}{\tau}\right]^{1/(1 - n)}
\end{aligned}`,
    where: [
      { sym: "n", means: "Exponent of the power-law curve; n = 1 is the linear law.", unit: "-" },
      { sym: "\\tau", means: "Time scale of the falling-rate period, formed from the same R_c and A as "
        + "the constant-rate period: for n = 1, the time in which the free moisture content falls by a "
        + "factor e.", unit: "s" },
    ],
  },
  {
    n: 6,
    title: "Equilibrium moisture content",
    body: "A hygroscopic solid in contact with a gas of fixed humidity approaches a moisture content "
      + "\\(X_\\mathrm{eq}\\) at which the activity of the moisture in the solid equals that of the gas; "
      + "the relation between the two at one temperature is the sorption isotherm of the material.  "
      + "\\(X_\\mathrm{eq}\\) is the lower bound of drying in that gas: the flux is zero there, and a "
      + "longer run does not pass it.  A drier product requires a gas of lower water activity, that "
      + "is, drier or hotter.  The engine computes \\(X_\\mathrm{eq}\\); it is not declared.  The "
      + "{@partial-pressure|partial pressure} of the moisture follows from the declared humidity ratio, the water activity "
      + "\\(a_w\\) is its ratio to the saturation pressure at the gas temperature, and the isotherm is "
      + "the Guggenheim-Anderson-de Boer (GAB) equation with the three constants of the solid's "
      + "sorption record.  Those constants are sample data, carried by the case and not by the "
      + "catalogue.  The isotherm is read at \\(a_w\\) of at most 0.99 (the capillary region is outside "
      + "it), and a gas with \\(K a_w \\ge 1\\) is rejected.  The constants of the isotherm are independent of temperature "
      + "here: the gas temperature acts through \\(a_w\\) only.  A charge that starts below "
      + "\\(X_\\mathrm{eq}\\) would be wetted by the gas and is rejected, since the unit models drying "
      + "only.  The textbook reads the equilibrium moisture content off a measured isotherm at the "
      + "relative humidity of the gas, which is \\(a_w\\) expressed in per cent.  The chapter "
      + "Equilibrium moisture content dries two trays in two gases to their two values of \\(X_\\mathrm{eq}\\).",
    formula: String.raw`\begin{aligned}
p_v &= \frac{P\,Y}{Y + M_w/M_c} \qquad a_w = \frac{p_v}{P_\mathrm{sat}(T)}\\[4pt]
X_\mathrm{eq} &= \frac{X_m\, C\, K\, a_w}{(1 - K a_w)\,(1 - K a_w + C K a_w)}
\end{aligned}`,
    where: [
      { sym: "p_v", means: "Partial pressure of the moisture in the gas.", unit: "Pa" },
      { sym: "a_w", means: "Water activity of the gas: its relative humidity as a fraction.", unit: "-" },
      { sym: "X_m", means: "GAB monolayer moisture content of the solid.", unit: "kg/kg dry solid" },
      { sym: "C", means: "GAB constant of the first sorbed layer.", unit: "-" },
      { sym: "K", means: "GAB constant of the multilayer.", unit: "-" },
    ],
  },
  {
    n: 7,
    title: "Drying time",
    body: "The time to dry a charge from \\(X_0\\) to \\(X\\) is the integral of the moisture balance, "
      + "first line below: the constant-rate period contributes \\(t_c\\) and the falling-rate period "
      + "the integral of \\(1/f\\).  With the loading \\(L = m_s/A\\), the mass of dry solid per unit "
      + "exposed area, both terms are \\(L/R_c\\) times a function of moisture contents alone, so in "
      + "this model every time on the curve is proportional to the loading.  For the power-law curve "
      + "the integral is closed, second and third lines; for \\(n \\ge 1\\) it diverges as \\(X\\) "
      + "approaches \\(X_\\mathrm{eq}\\), and each halving of the free moisture content at \\(n = 1\\) "
      + "takes the same time, \\(\\tau \\ln 2\\).  The engine does not use the closed forms: it "
      + "integrates the balance with a fourth-order Runge-Kutta step of fixed size, and the times of "
      + "the examples are read off the emitted curve by linear interpolation between samples.  Dividing "
      + "the moisture to be removed by the constant-rate flux, \\(L (X_0 - X)/R_c\\), underestimates the "
      + "time for every target below \\(X_c\\), because the flux is nowhere above \\(R_c\\).  Which "
      + "period takes the larger share depends on the position of \\(X_c\\) between \\(X_0\\) and the "
      + "target and on how close the target is to \\(X_\\mathrm{eq}\\).  The proportionality to \\(L\\) "
      + "is a property of this model; where diffusion in the solid controls the falling rate the time "
      + "grows faster than the loading, and a drying test at the real loading decides.",
    formula: String.raw`\begin{aligned}
t &= \frac{m_s}{A} \int_{X}^{X_0} \frac{\mathrm{d}X}{R} = t_c + \tau \int_{\Phi}^{1} \frac{\mathrm{d}\Phi}{f(\Phi)} \qquad (X \le X_c)\\[4pt]
n = 1:\quad t &= t_c + \tau \ln\!\left(\frac{X_c - X_\mathrm{eq}}{X - X_\mathrm{eq}}\right)\\[4pt]
n \ne 1:\quad t &= t_c + \tau\, \frac{1 - \Phi^{\,1 - n}}{1 - n}\\[4pt]
L &= \frac{m_s}{A} \qquad t_c = \frac{L}{R_c}\,(X_0 - X_c) \qquad \tau = \frac{L}{R_c}\,(X_c - X_\mathrm{eq})
\end{aligned}`,
    where: [
      { sym: "\\mathrm{d}\\Phi", means: "Change of the normalised free moisture content.", unit: "-" },
      { sym: "L", means: "Tray loading: mass of dry solid per unit exposed area.", unit: "kg/m2" },
    ],
  },
  {
    n: 8,
    title: "Sizing a batch dryer from the drying time",
    body: "A batch dryer is sized from the cycle and not from the drying time alone.  One cycle is "
      + "loading, drying, unloading and cleaning; the dry solid produced per day is the dry solid of "
      + "one batch times the number of cycles in the day.  For a required production the exposed "
      + "area follows from the batch and the loading, \\(A = m_s/L\\), and the loading is chosen "
      + "together with the drying time it implies.  Because the handling times do not depend on the "
      + "drying conditions, shortening the drying time raises the output less than in proportion, and "
      + "the handling sets an upper bound on it.  Perry notes that a compartment dryer is rarely "
      + "economical except for a long cycle, for several products that need strict batch identity, or "
      + "for a quantity too small for a continuous dryer, because of the labour of loading and "
      + "unloading (Perry, 9th ed., p. 12-39).  The heat duty of the gas heater is largest in the "
      + "constant-rate period, where the latent load is \\(R_c A \\lambda(T_\\mathrm{wb})\\); the engine "
      + "publishes it as the KPI latentDuty_kW.  The gas flow that carries that heat, its humidification "
      + "along the trays and its recycle are outside the model, in which the gas is a constant "
      + "environment.",
    formula: String.raw`t_\mathrm{cycle} = t_\mathrm{load} + t_\mathrm{dry} + t_\mathrm{unload} + t_\mathrm{clean} \qquad G_s = \frac{m_s}{t_\mathrm{cycle}}`,
    where: [
      { sym: "t_\\mathrm{cycle}", means: "Duration of one batch cycle.", unit: "s" },
      { sym: "t_\\mathrm{load}", means: "Time to load the dryer, an assumption of the designer.", unit: "s" },
      { sym: "t_\\mathrm{dry}", means: "Drying time to the specification, from the drying curve.", unit: "s" },
      { sym: "t_\\mathrm{unload}", means: "Time to unload, an assumption of the designer.", unit: "s" },
      { sym: "t_\\mathrm{clean}", means: "Time to clean, an assumption of the designer.", unit: "s" },
      { sym: "G_s", means: "Dry solid produced per unit time, averaged over the cycle.", unit: "kg/s" },
    ],
  },
  {
    n: 9,
    title: "Residence time in a spray chamber",
    defines: [
      { id: "spray-residence-time", name: "Residence time of a spray droplet", terms: ["residence time of the droplet"] },
    ],
    body: "In a spray dryer the same two periods act on a falling droplet, and the time available is "
      + "the residence time of the droplet in the chamber.  The engine's spray dryer gives the spray "
      + "a single droplet size and a residence time fixed by the chamber height and the speed at "
      + "which the droplet falls.  It reports three times: the residence time; the duration of the "
      + "droplet's constant-rate period; and the heat-limited time to evaporate all of the droplet's "
      + "water at the constant (wet-bulb) rate, which ignores the falling-rate period and is therefore "
      + "a lower bound on the drying time.  Two things change the time the droplet needs.  A coarser "
      + "spray dries more slowly, and the time grows faster than the size: as the diameter squared "
      + "for a drop in still gas, with a lower power once the motion of the particle raises the "
      + "transfer coefficients.  A hotter or faster gas raises the transfer to the drop.  The model "
      + "has one drop size; a real chamber must also serve the coarse tail of the spray and the "
      + "trajectories near the wall, which a single-size run does not show.",
    formula: String.raw`t_\mathrm{res} = \frac{H}{v_p} \qquad \text{dry at the outlet only if } t_\mathrm{res} \ge \tau_\mathrm{const}`,
    where: [
      { sym: "t_\\mathrm{res}", means: "Residence time of a droplet in the chamber.", unit: "s" },
      { sym: "H", means: "Chamber height.", unit: "m" },
      { sym: "v_p", means: "Speed at which the droplet falls, from the gas speed and the terminal speed.",
        unit: "m/s" },
      { sym: "\\tau_\\mathrm{const}", means: "The engine's tau_dry_constant: the heat-limited time to "
        + "evaporate all of the droplet's water at the constant (wet-bulb) rate.", unit: "s" },
    ],
  },
];

export const DRYING_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "declared-critical-moisture",
    title: "Declared critical moisture content",
    body: "operation.criticalMoisture is an input echoed back as the X_critical KPI.  The engine "
      + "predicts neither where the constant-rate period ends nor the rise of X_c that a real "
      + "material shows when it is dried harder.  Reading X_c off the plot recovers what was "
      + "declared in the case, since the corner sits there by construction of the two-period law.  "
      + "What the run decides is when the curve arrives there: the t_critical KPI, which the engine "
      + "publishes only when it observed the crossing, interpolated between the two accepted states "
      + "that bracket it.",
  },
  {
    id: "falling-rate-law",
    title: "Declared falling-rate curve",
    body: "Undeclared, the engine runs R = R_c (X − X_eq)/(X_c − X_eq) and announces it as a "
      + "modelling choice, not physics; a case may instead declare a characteristic drying curve "
      + "(van Meel 1958: a power law, as the case of this chapter does, or a measured table that can "
      + "carry two falling-rate periods), and the engine then quotes the declaration.  This case "
      + "declares f = Φⁿ with n = 1, a hypothetical teaching curve whose source line says so; "
      + "dryer02_characteristic_curves runs four curves.  For n < 1 the curve reaches X_eq in finite "
      + "time, for n > 1 it leaves an algebraic tail.  Either way the curve is a fit to the falling "
      + "period: the model contains no internal diffusion coefficient, no moisture profile inside the "
      + "solid, no receding evaporation front and no case hardening, and the power curve of this "
      + "chapter has one falling-rate period.  A material whose tail is governed by liquid capillary "
      + "flow and one governed by vapour diffusion are drawn identically by the same curve.  Sources "
      + "of the formulas: the two-period times t_c and τ, and the corner at X_c, are Treybal 1980, "
      + "chapter 12 (printed pp. 655–670); the split of time between the periods is derived here from "
      + "those formulas, not quoted, and the compartment-dryer remark of the section on sizing is "
      + "Perry 9th ed., p. 12-39.",
  },
  {
    id: "solid-temperature",
    title: "Temperature of the solid",
    body: "In dryer01 the surface is held at the wet bulb by hypothesis while X > X_c, and the "
      + "warming toward the gas temperature in the falling-rate period is a gap the engine names on "
      + "every run, so the run gives no product temperature after the break.  The case "
      + "dryer03_solid_temperature integrates one temperature for the whole charge (Example 5 runs "
      + "it), but its flux is still the declared curve and is independent of that temperature, so "
      + "neither run supports a statement on thermal degradation or product quality.",
  },
  {
    id: "constant-air",
    title: "Constant gas state",
    body: "T, Y and the carrier are fixed for the whole run: the gas does not humidify as it picks "
      + "up moisture, and the model contains no gas flow rate, no outlet-gas state and no recycle.  "
      + "The gas of a real tray dryer is drier at the inlet end than at the outlet end, which is one "
      + "reason a real batch does not dry uniformly.",
  },
  {
    id: "no-spatial-resolution",
    title: "Uniform moisture content of the charge",
    body: "The tray is a single well-mixed inventory: no bed depth, no position along the tray, no "
      + "non-uniform loading, and no distinction between the top and the bottom of the layer.  The "
      + "exposed area is a declared constant, so shrinkage of the drying surface as the solid "
      + "contracts is outside the model as well.",
  },
  {
    id: "declared-transfer-coefficient",
    title: "Declared gas-film coefficient k_Y",
    body: "The gas-film coefficient is sample and equipment data (gas velocity, tray geometry), and "
      + "the engine rejects a case that omits it.  It is not computed from a Reynolds or "
      + "{@sherwood-number|Sherwood number}, so the gas-temperature control changes the wet bulb and the driving force but never "
      + "k_Y itself.  The wet-bulb equation also assumes Lewis = 1.",
  },
  {
    id: "wet-bulb-solver",
    title: "Wet-bulb temperature at Lewis factor one",
    body: "The engine solves the balance Y_sat(T_wb) − Y = (c_c + Y c_v)(T − T_wb)/λ for T_wb by "
      + "bisection at Lewis = 1 and publishes it as the T_wb KPI; the flux is then formed on the "
      + "mass-transfer side alone.  The heat and mass statements are the same one only because "
      + "Lewis = 1 is assumed (for air and water the {@lewis-number|Lewis number} is about 0.85 to 0.9, "
      + "a close assumption, not an exact one).  The bracket of the bisection starts at 273.65 K: a gas whose wet bulb would lie at or "
      + "below freezing is outside this psychrometry.  And k_Y is declared sample and equipment data, "
      + "not a correlation: this model does not predict a transfer coefficient from the state of the "
      + "gas.",
  },
  {
    id: "time-to-target-and-floor",
    title: "Times to a target moisture content",
    body: "The examples do not take a time from the closed formula: for the curve set in the "
      + "controls, including exponents other than one, the page reads the time off the engine's "
      + "emitted curve, interpolating between the two samples that bracket the target, and states "
      + "when the run did not get there; the closed form is printed beside it as a hand check.  On "
      + "X(t) the tail flattens onto X_eq and, for n of 1 or more, never touches it; on R(X) the "
      + "sloping segment aims at R = 0 exactly at X_eq.  X_eq is a result, not a declaration: the "
      + "GAB isotherm of the solid evaluated at the water activity of the declared gas.  For an "
      + "exponent below one the engine's curve reaches X_eq in finite time and the logarithmic "
      + "formula does not apply: a property of the curve chosen, not of the material.",
  },
  {
    id: "spray-numbers",
    title: "Spray chamber: size exponent and reading rule",
    body: "The {@mean-crystal-size|mean size} of a powder decides how fast it dries.  The transfer coefficients of a small particle go as one over its diameter while its mass "
      + "goes as the diameter cubed, so the time grows as the diameter squared for a drop in still "
      + "gas, and with a lower power once the particle's own motion raises the Nusselt and Sherwood "
      + "numbers, the dimensionless heat and mass transfer coefficients.  The condition "
      + "t_res >= tau_dry_constant is a reading rule for the table, not a formula the engine applies: "
      + "the engine integrates the drying curve over the residence time.  The particle temperature "
      + "along the chamber is not shown, because the engine does not solve it.",
  },
  {
    id: "energy-from-outside",
    title: "Latent load and the energy ledger",
    body: "The drying heat comes from the declared gas environment, which lies outside the campaign "
      + "boundary, so the engine publishes latentDuty_kW and latentEnergy_kJ as KPIs and reports the "
      + "campaign energy balance as UNAVAILABLE rather than closing it with a term it cannot price.  "
      + "latentEnergy_kJ is the moisture evaporated times the latent heat at the wet bulb, for both "
      + "periods.  The evaporated moisture is booked as an outlet stream of the campaign, and the "
      + "mass and {@element-balance|element balances} close with it.",
  },
];

/** The problems at the foot of the chapter: optional, each with a hint and a
 *  second try.  The ids are those of the page before the handbook form. */
export const DRYING_QUIZ: readonly QuizQuestion[] = [
  {
    id: "two-periods", steps: [1],
    q: "Does every solid show a constant-rate period on its drying curve?",
    options: [
      "Yes, it is a law of drying",
      "No: a solid charged below its critical moisture content, or holding bound moisture only, dries in the falling-rate period from the start",
      "Only metals do",
      "Only if the gas is saturated",
    ],
    correct: 1,
    feedback: "The two-period curve describes one class of materials; many hygroscopic and "
      + "biological solids show no constant-rate period (section The drying curve).",
    hint: "The section The drying curve names the materials that show one period only.",
    hintStep: 1,
  },
  {
    id: "break-time", steps: [4, 7],
    q: "A tray holds 2.0 kg of dry solid on 0.5 m², dries from X_0 = 0.30 with X_c = 0.12, and R_c is 7.0e-4 kg/(m² s). How long is its constant-rate period?",
    options: [
      "About 0.26 ks",
      "About 0.51 ks",
      "About 1.03 ks",
      "About 1.7 ks",
    ],
    correct: 2,
    feedback: "t_c = L (X_0 − X_c)/R_c with L = 2.0/0.5 = 4 kg/m²: "
      + "4 × 0.18 / 7.0e-4 = 1.03 ks.  Using the charge instead of the "
      + "loading gives 0.51 ks, multiplying by the area 0.26 ks, and using "
      + "X_0 instead of X_0 − X_c 1.7 ks (sections Critical moisture content and Drying time).",
    hint: "Form the loading L = m_s/A, then the relation for t_c of the section Critical moisture content; each wrong option is one slip in that relation.",
    hintStep: 4,
  },
  {
    id: "critical-moisture", steps: [4],
    q: "Is the critical moisture content X_c a property of the material alone?",
    options: [
      "Yes, it is tabulated for each solid",
      "No: it depends on the material, the thickness and the drying flux, and a higher flux gives a higher X_c",
      "Yes, but only for powders",
      "It is computed from the wet-bulb temperature",
    ],
    correct: 1,
    feedback: "A surface dried faster reaches its critical state at a higher mean moisture content, so X_c is "
      + "measured at the conditions of the dryer.  In this engine X_c is declared by the case, "
      + "not computed (section Critical moisture content).",
    hint: "The section Critical moisture content states what X_c depends on and where this engine takes it from.",
    hintStep: 4,
  },
  {
    id: "falling-rate", steps: [5],
    q: "What happens to the surface temperature in the falling-rate period?",
    options: [
      "It stays at the wet bulb",
      "It rises towards the dry-bulb temperature of the gas, where a heat-sensitive product is at risk",
      "It falls below the wet bulb",
      "It oscillates",
    ],
    correct: 1,
    feedback: "Less evaporation means less cooling, so the surface leaves the "
      + "wet bulb and approaches the dry bulb (section Falling-rate period, Example 5).",
    hint: "Consider the heat balance of the surface when less moisture evaporates from it (section Falling-rate period).",
    hintStep: 5,
  },
  {
    id: "size-the-time", steps: [7],
    q: "Dividing the moisture to be removed by the constant-rate flux gives 1.43 ks for a tray with X_0 = 0.30, target X = 0.05, X_c = 0.12, X_eq = 0.016, t_c = 1.03 ks and τ = 0.60 ks (n = 1). How does that compare with the drying time of the two-period curve?",
    options: [
      "Too short: the period below X_c runs slower than R_c and takes about 0.66 ks, 1.69 ks in all",
      "Too long: the constant-rate flux is the largest flux, so it overprices the job",
      "Exact, because most of the moisture leaves at the constant rate",
      "Too short, because the falling-rate period always takes most of the time",
    ],
    correct: 0,
    feedback: "The flux is never above R_c, so the estimate is always a "
      + "lower bound: here 1.43 ks against 1.69 ks (t_c 1.03 ks plus "
      + "τ ln(0.104/0.034) = 0.66 ks).  Which period takes most of the "
      + "time depends on X_c and the target: for this tray the constant-rate "
      + "period is the longer, and the falling-rate period overtakes it only for targets "
      + "below about X = 0.034 (section Drying time).",
    hint: "Compare the flux below X_c on the R(X) plot with R_c, and evaluate the n = 1 relation of the section Drying time.",
    hintStep: 7,
  },
  {
    id: "loading", steps: [7],
    q: "In this model a tray is reloaded with twice the dry solid per square metre. What happens to the times on its drying curve?",
    options: [
      "They are unchanged; the gas sets them",
      "They double, because t_c and τ both carry the loading as a factor",
      "They quadruple",
      "Only the falling-rate period doubles",
    ],
    correct: 1,
    feedback: "Both times are the loading over the constant-rate flux times a "
      + "difference of moisture contents, so the whole curve stretches by the factor, "
      + "and X against t/L is one curve.  A real bed whose falling rate is "
      + "diffusion-controlled can do worse (section Drying time, Example 8).",
    hint: "Find L in the relations for t_c and τ (section Drying time).",
    hintStep: 7,
  },
  {
    id: "last-percent", steps: [6, 7],
    q: "A specification lies below the equilibrium moisture content of the gas the dryer is given. How long must the batch run?",
    options: [
      "Long enough, the curve gets there eventually",
      "No time reaches it: the lower bound is the isotherm at the water activity of the gas",
      "Twice as long as the constant-rate period",
      "Until the constant-rate period ends",
    ],
    correct: 1,
    feedback: "The curve approaches X_eq and does not cross it; a drier "
      + "product needs a drier or hotter gas, not time (section Equilibrium moisture content).",
    hint: "Compare the line X_eq on the X(t) plot with the specification (section Equilibrium moisture content).",
    hintStep: 6,
  },
];
