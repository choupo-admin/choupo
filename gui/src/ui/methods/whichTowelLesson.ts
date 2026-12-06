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
  Equilibrium moisture content, the chapter, as DATA (tool id
  `which-towel-dries-first`, Drying family; C535,
  docs/design/c535-handbook-chapter.md).

  THE FORM IS A HANDBOOK CHAPTER.  Each step is one SECTION, titled by the
  quantity it defines: the definition, the relation with its units, how the
  engine evaluates it, its validity.  The page (WhichTowelTool.tsx) draws the
  figure first (two trays of one wet solid dried in two gases), then the
  sections in this order, the worked examples where their quantity is used,
  the problems last.

  THE WORDS are this project's own.  No result number is typed here: every
  number on the page is an engine run of the bundled witness
  (batch/drying/dryer01_sucrose_tray, the interim of dryer04_two_rooms) or a
  value read from that case's files, and the prose quotes none.

  THE RELATIONS ARE THE ENGINE'S, read in src/unitOperations/batch/BatchDryer.cpp
  and src/unitOperations/heatTransfer/Psychrometry.H before this prose was
  written; TOWEL_CITES holds the fragments each section relies on
  (gui/tests/whichTowel.test.ts resolves every one).  Where the engine's
  relation is not the general one the section says which is which:
    * the isotherm is the GAB equation with three CONSTANT parameters of the
      solid's record: no temperature dependence and no hysteresis;
    * the water activity of the gas is limited to 0.99 before the isotherm
      is read (announced by the run when it binds), and K a_w >= 1 stops it;
    * X_eq is evaluated at the GAS temperature; the solid's own temperature
      is not integrated in the witness (`solidTemperature held`, the default);
    * the wet bulb is the adiabatic-saturation balance at Lewis = 1, the
      humid heat taken at the gas temperature and at the ENTERING humidity
      (the chart operation of the Psychrometrics chapter takes it at the
      saturated end), not the rate balance with h_c/k_Y;
    * k_Y, the critical moisture and the falling-rate curve f = Phi^n are
      declared by the case, none is computed;
    * the unit stops for X_c <= X_eq and for a charge below X_eq (it models
      drying only), and the gas is a declared constant state.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** One citation of the engine: the symbol's definition must hold the fragment. */
export interface TowelCite { readonly file: string; readonly symbol: string; readonly contains: string }

const UNIT = "src/unitOperations/batch/BatchDryer.cpp";
const PSY = "src/unitOperations/heatTransfer/Psychrometry.H";

/** The engine statements the sections rely on (a symbol and a fragment, never a line number). */
export const TOWEL_CITES: Readonly<Record<string, TowelCite>> = {
  partialPressure: { file: PSY, symbol: "airWaterActivity", contains: "const scalar pv   = P * Y / (Y + Mv / Mc);" },
  waterActivity: { file: PSY, symbol: "airWaterActivity", contains: "return pv / Psat;" },
  gab: { file: PSY, symbol: "gabMoisture", contains: "/ ((1.0 - Ka) * (1.0 - Ka + sol.sorpC() * Ka));" },
  gabDomain: { file: PSY, symbol: "gabMoisture", contains: "if (Ka >= 1.0)" },
  activityLimit: { file: UNIT, symbol: "BatchDryer::initialise", contains: "aw_ = std::min(0.99, std::max(0.0, awRaw));" },
  equilibrium: { file: UNIT, symbol: "BatchDryer::initialise", contains: "X_eq_ = psychrometry::gabMoisture(sol, aw_, who);" },
  criticalAboveEquilibrium: { file: UNIT, symbol: "BatchDryer::initialise", contains: "if (X_c_ <= X_eq_)" },
  dryingOnly: { file: UNIT, symbol: "BatchDryer::initialise", contains: "if (X_0_ < X_eq_)" },
  constantRate: { file: UNIT, symbol: "BatchDryer::initialise", contains: "R_c_       = kY_ * dY;" },
  drivingForce: { file: UNIT, symbol: "BatchDryer::initialise",
    contains: "const scalar dY = psychrometry::Ysat(thermo, iWater_, Mv, Mc, P, T_wb_, who) - Y_air_;" },
  wetBulbBalance: { file: PSY, symbol: "wetBulb", contains: "- (cpc + Y * cpv) * (T - Twb) / lam;" },
  fallingRate: { file: UNIT, symbol: "BatchDryer::flux_", contains: "return R_c_ * curve_.f((X - X_eq_) / (X_c_ - X_eq_));" },
  constantPeriod: { file: UNIT, symbol: "BatchDryer::flux_", contains: "if (X > X_c_) return R_c_;" },
};

/** The opening paragraph: the chapter's summary. */
export const TOWEL_OPENING = "A wet solid held in a gas of fixed temperature, pressure and humidity dries "
  + "toward the moisture content at which the vapour pressure of its moisture equals the partial pressure of "
  + "the vapour in the gas.  That value is the equilibrium moisture content \\(X_\\mathrm{eq}\\), in kg of "
  + "moisture per kg of dry solid: \\(X_\\mathrm{eq} = f(a_w)\\), the sorption isotherm of the solid read at the "
  + "water activity of the gas, \\(a_w = p_v/P_\\mathrm{sat}(T)\\).  It is a property of the solid and of the "
  + "state of the gas.  The transfer coefficient, the exposed area and the drying time fix how fast the solid "
  + "approaches \\(X_\\mathrm{eq}\\); none of them changes it, and no drying time takes the solid below it.  "
  + "The figure shows two trays of the same wet sucrose, dried by the engine in two gases that differ only in "
  + "humidity ratio.";

export const TOWEL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Moisture content against time in two gas states",
    body: "The figure holds two runs of the engine's batch dryer on the same charge: a tray of wet sucrose "
      + "exposed to a gas of declared, constant state.  Abscissa: time \\(t\\), in s.  Ordinate: "
      + "the moisture content of the solid on the dry basis, \\(X\\), in kg of water per kg of dry solid.  "
      + "Solid lines: \\(X(t)\\) of each tray, a column of the engine's trajectory.  Dotted horizontal lines, "
      + "in the colour of each tray: its equilibrium moisture content \\(X_\\mathrm{eq}\\), reported by the "
      + "engine.  Dashed grey line: the critical moisture \\(X_c\\) declared by the case, above which the "
      + "surface of the solid is wet.  The two gases have the same temperature and pressure and the same "
      + "gas-film coefficient; they differ in humidity ratio \\(Y\\), in kg of water vapour per kg of dry "
      + "carrier gas.  The humidity ratio of gas A is fixed; that of gas B is the control of the figure, and "
      + "both runs are repeated when it is moved.  Each curve has a straight part, down to \\(X_c\\), and a "
      + "tail that approaches its own dotted line.",
    note: "Every relation of this chapter is stated as the engine evaluates it, in "
      + "src/unitOperations/batch/BatchDryer.cpp and src/unitOperations/heatTransfer/Psychrometry.H; "
      + "where the general relation differs, both are given and named.",
  },
  {
    n: 2,
    title: "Equilibrium moisture content and the sorption isotherm",
    body: "A hygroscopic solid holds moisture whose vapour pressure is lower than that of the pure liquid "
      + "at the same temperature; the ratio of the two is the water activity of the moisture in the solid, "
      + "and it rises with the moisture content.  In a gas in which the vapour has the partial pressure "
      + "\\(p_v\\), the solid loses moisture while its vapour pressure exceeds \\(p_v\\) and takes moisture "
      + "up while it is lower.  At equilibrium the water activity in the solid equals that of the gas, "
      + "\\(a_w = p_v/P_\\mathrm{sat}(T)\\), which is the relative humidity of the gas as a fraction.  The "
      + "moisture content of the solid at equilibrium, as a function of \\(a_w\\) at constant temperature, "
      + "is the sorption isotherm of the solid.  The engine obtains \\(p_v\\) from the declared humidity "
      + "ratio by the inverse of the definition of \\(Y\\) (chapter Psychrometrics, Humidity ratio), takes "
      + "\\(P_\\mathrm{sat}\\) of the moisture from the property package at the gas temperature, and "
      + "evaluates the isotherm by the Guggenheim-Anderson-de Boer (GAB) equation with the three "
      + "parameters \\(X_m\\), \\(C\\) and \\(K\\) of the `sorption` block of the solid's component record.  "
      + "Validity, as the engine applies it.  (1) The three parameters are constants: the isotherm is the "
      + "same at every temperature and carries no hysteresis, whereas measured isotherms shift with "
      + "temperature and differ between desorption and adsorption.  (2) \\(a_w\\) is limited "
      + "to the interval from 0 to 0.99 before the isotherm is read, and a run in which the limit binds "
      + "announces it.  (3) The equation diverges at \\(K a_w = 1\\); a run with \\(K a_w \\ge 1\\) stops "
      + "with an error.  (4) \\(X_\\mathrm{eq}\\) is evaluated at the temperature of the gas, which is the "
      + "temperature of the solid once equilibrium is reached.",
    formula: String.raw`\begin{aligned}
a_w &= \frac{p_v}{P_\mathrm{sat}(T)} \qquad p_v = \frac{Y\, P}{M_v / M_c + Y}\\[4pt]
X_\mathrm{eq} &= \frac{X_m\, C\, K\, a_w}{(1 - K a_w)(1 - K a_w + C\, K a_w)} \qquad [\text{kg moisture / kg dry solid}]
\end{aligned}`,
    where: [
      { sym: "a_w", means: "Water activity of the gas: its relative humidity as a fraction.",
        unit: "dimensionless" },
      { sym: "p_v", means: "Partial pressure of the vapour in the gas.", unit: "Pa" },
      { sym: "P_\\mathrm{sat}", means: "Saturation pressure of the pure moisture at the temperature "
        + "in brackets, from the property package.", unit: "Pa" },
      { sym: "T", means: "Temperature of the gas (dry bulb).", unit: "K" },
      { sym: "Y", means: "Humidity ratio of the gas: mass of vapour per unit mass of dry carrier gas.",
        unit: "kg vapour / kg dry gas" },
      { sym: "P", means: "Total pressure.", unit: "Pa" },
      { sym: "M_v", means: "Molar mass of the moisture, from its component record.", unit: "g/mol" },
      { sym: "M_c", means: "Molar mass of the carrier gas, from its component record.", unit: "g/mol" },
      { sym: "X_\\mathrm{eq}", means: "Equilibrium moisture content of the solid in the gas, on the dry "
        + "basis.", unit: "kg moisture / kg dry solid" },
      { sym: "X_m", means: "GAB monolayer moisture content.", unit: "kg moisture / kg dry solid" },
      { sym: "C", means: "GAB energy constant.", unit: "dimensionless" },
      { sym: "K", means: "GAB multilayer factor.", unit: "dimensionless" },
    ],
    note: "At constant \\(Y\\) and \\(P\\) a higher gas temperature raises \\(P_\\mathrm{sat}\\), lowers "
      + "\\(a_w\\) and so lowers \\(X_\\mathrm{eq}\\): heating the gas extends the range of drying without "
      + "removing any vapour from it.  At constant temperature a higher \\(Y\\) raises \\(a_w\\) and "
      + "\\(X_\\mathrm{eq}\\).",
  },
  {
    n: 3,
    title: "Free moisture",
    body: "The free moisture of a solid in a given gas is the moisture it holds above equilibrium with "
      + "that gas, \\(X - X_\\mathrm{eq}\\).  It is the only moisture that drying in that gas removes, and "
      + "it belongs to the pair of solid and gas: the same solid at the same \\(X\\) has less free moisture "
      + "in a more humid gas.  The moisture below \\(X_\\mathrm{eq}\\) is removed only by changing the state "
      + "of the gas.  The engine writes the rate of drying below the critical moisture in terms of the "
      + "free moisture: the flux is the constant-rate flux \\(R_c\\) multiplied by the characteristic "
      + "drying curve \\(f\\) of the reduced free moisture \\(\\Phi\\), the free moisture as a fraction of "
      + "its value at the critical point.  The case declares \\(f = \\Phi^n\\) and, in the witness of this "
      + "chapter, \\(n = 1\\), the linear falling rate.  The flux vanishes as \\(\\Phi\\) tends to zero, so "
      + "\\(X\\) does not pass below \\(X_\\mathrm{eq}\\).  For \\(n = 1\\) the balance on the tray, "
      + "\\(m_s\\,\\mathrm{d}X/\\mathrm{d}t = -R A\\), integrates to the exponential below: the free "
      + "moisture falls by the factor e in each time \\(\\tau\\), and \\(X_\\mathrm{eq}\\) is approached "
      + "without being reached in a finite time.  Validity: the unit stops with an error when "
      + "\\(X_c \\le X_\\mathrm{eq}\\), where \\(\\Phi\\) is undefined, and when the charge starts below "
      + "\\(X_\\mathrm{eq}\\), where the gas would wet the solid; it models drying only.",
    formula: String.raw`\begin{aligned}
\Phi &= \frac{X - X_\mathrm{eq}}{X_c - X_\mathrm{eq}} \qquad R = R_c\, f(\Phi) \qquad f = \Phi^{n} \qquad (X \le X_c)\\[4pt]
n = 1:\quad X(t) &= X_\mathrm{eq} + (X_c - X_\mathrm{eq}) \exp\left( -\frac{t - t_c}{\tau} \right) \qquad \tau = \frac{m_s (X_c - X_\mathrm{eq})}{R_c\, A}
\end{aligned}`,
    where: [
      { sym: "\\Phi", means: "Reduced free moisture: the free moisture divided by its value at the "
        + "critical moisture.", unit: "dimensionless" },
      { sym: "X", means: "Moisture content of the solid, dry basis.", unit: "kg moisture / kg dry solid" },
      { sym: "X_c", means: "Critical moisture content, declared by the case: above it the surface is "
        + "wet and the rate is constant.", unit: "kg moisture / kg dry solid" },
      { sym: "R", means: "Drying flux: moisture leaving unit exposed area in unit time.",
        unit: "kg/(m2 s)" },
      { sym: "R_c", means: "Drying flux of the constant-rate period.", unit: "kg/(m2 s)" },
      { sym: "f", means: "Characteristic drying curve, declared by the case: the flux relative to "
        + "the constant-rate flux, as a function of the reduced free moisture.", unit: "dimensionless" },
      { sym: "n", means: "Exponent of the declared characteristic curve; 1 in the witness.",
        unit: "dimensionless" },
      { sym: "t", means: "Time.", unit: "s" },
      { sym: "t_c", means: "Time at which the solid reaches the critical moisture.", unit: "s" },
      { sym: "\\tau", means: "Time constant of the falling-rate period for n = 1.", unit: "s" },
      { sym: "m_s", means: "Mass of dry solid on the tray.", unit: "kg" },
      { sym: "A", means: "Exposed area of the tray.", unit: "m2" },
    ],
  },
  {
    n: 4,
    title: "Gas humidity and the constant drying rate",
    body: "While \\(X > X_c\\) the surface of the solid is covered by liquid moisture and behaves as a "
      + "free liquid surface.  The gas in contact with it is saturated at the surface temperature, and "
      + "the flux is the gas-film coefficient \\(k_Y\\) multiplied by the difference between that "
      + "saturation humidity and the humidity ratio of the bulk gas.  The engine takes the surface "
      + "temperature as the wet-bulb temperature \\(T_\\mathrm{wb}\\) of the declared gas and finds it by "
      + "bisection on the adiabatic-saturation balance below, with the Lewis number taken as 1, the "
      + "humid heat evaluated at the gas temperature and at the humidity ratio of the entering gas, and "
      + "the latent heat at \\(T_\\mathrm{wb}\\).  The general wet-bulb relation is a balance of rates in "
      + "which the ratio \\(h_c/k_Y\\) of the heat- and mass-transfer coefficients stands in the place of "
      + "the humid heat; the two coincide for a Lewis number of 1 (chapter Psychrometrics, Wet-bulb "
      + "temperature).  \\(k_Y\\) is declared by the case: it belongs to the equipment and to the gas "
      + "velocity, and the unit computes it from no correlation.  The humidity of the gas enters "
      + "\\(R_c\\) twice, directly and through \\(T_\\mathrm{wb}\\); the run stops with an error when the "
      + "difference in brackets is not positive.  The constant-rate period ends at \\(X_c\\), at the time "
      + "\\(t_c\\).  A change of \\(k_Y\\) or of the area changes \\(R_c A\\) and \\(t_c\\) and leaves "
      + "\\(X_\\mathrm{eq}\\) where it was: the relation for \\(X_\\mathrm{eq}\\) contains neither.",
    formula: String.raw`\begin{aligned}
R_c &= k_Y \left( Y_\mathrm{sat}(T_\mathrm{wb}) - Y \right) \qquad [\text{kg m}^{-2}\,\text{s}^{-1}]\\[4pt]
\text{engine, Le} = 1:\quad & Y_\mathrm{sat}(T_\mathrm{wb}) - Y = \frac{\left( c_\mathrm{p,c} + Y c_\mathrm{p,v} \right) (T - T_\mathrm{wb})}{\lambda(T_\mathrm{wb})}\\[4pt]
t_c &= \frac{m_s (X_0 - X_c)}{R_c\, A}
\end{aligned}`,
    where: [
      { sym: "k_Y", means: "Gas-film mass-transfer coefficient on a humidity-ratio driving force, "
        + "declared by the case.", unit: "kg/(m2 s) per unit Y" },
      { sym: "Y_\\mathrm{sat}", means: "Saturation humidity ratio of the gas at the temperature in "
        + "brackets and the total pressure.", unit: "kg vapour / kg dry gas" },
      { sym: "T_\\mathrm{wb}", means: "Wet-bulb temperature of the declared gas, as the engine "
        + "evaluates it (adiabatic saturation, Lewis number 1).", unit: "K" },
      { sym: "c_\\mathrm{p,c}", means: "Mass heat capacity of the dry carrier gas at the gas "
        + "temperature.", unit: "J/(kg K)" },
      { sym: "c_\\mathrm{p,v}", means: "Mass heat capacity of the vapour at the gas temperature.",
        unit: "J/(kg K)" },
      { sym: "\\lambda", means: "Latent heat of vaporisation of the moisture at the temperature in "
        + "brackets.", unit: "J/kg" },
      { sym: "X_0", means: "Initial moisture content of the charge.", unit: "kg moisture / kg dry solid" },
    ],
    note: "The engine reports \\(R_c\\) as the kpi R_constant, \\(T_\\mathrm{wb}\\) as T_wb and the "
      + "observed \\(t_c\\) as t_critical.  The humidity difference shown in Example 1 is R_constant "
      + "divided by the declared \\(k_Y\\): the page's arithmetic, not a second engine number.",
  },
  {
    n: 5,
    title: "The limit set by the gas state",
    body: "A drying run in a given gas is described by two numbers that answer two questions.  The "
      + "constant-rate flux \\(R_c\\), with the exposed area and the mass of dry solid, fixes the time "
      + "\\(t_c\\) to the critical moisture and, through \\(\\tau\\), the pace of the falling-rate period.  "
      + "The equilibrium moisture content \\(X_\\mathrm{eq}\\) fixes the moisture content the run "
      + "approaches and does not pass.  Both depend on the humidity of the gas, and at constant gas "
      + "temperature in the same sense: the more humid gas dries the solid more slowly and leaves it "
      + "wetter.  They are separate quantities.  \\(R_c\\) contains the transfer coefficient; "
      + "\\(X_\\mathrm{eq}\\) contains the isotherm of the solid and the water activity of the gas and "
      + "nothing else.  A specification of final moisture at or below the \\(X_\\mathrm{eq}\\) of the "
      + "available gas is infeasible at any drying time, gas velocity or area; it is met by changing the "
      + "state of the gas, by a lower humidity ratio or a higher temperature.  Example 1 reads both "
      + "numbers for the two trays of the figure.",
  },
  {
    n: 6,
    title: "The witness case",
    body: "The two trays are two runs of one tutorial case, batch/drying/dryer01_sucrose_tray, a "
      + "hypothetical case: dry sucrose wetted with water on a tray, exposed to nitrogen of "
      + "declared temperature and humidity ratio.  For each run the page changes two entries of the "
      + "case and nothing else: the humidity ratio of the gas (`operation.air.Y`) and the end time of the "
      + "run.  The case is an interim witness.  A case with two trays in two rooms in one run, "
      + "dryer04_two_rooms, has been requested for this chapter; until it is in the tree and recorded, "
      + "the figure and Example 1 are these two runs, and Example 2 is stated as unrecorded.",
  },
];

export const TOWEL_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "trays-not-towels",
    title: "The solid is sucrose on a tray, in a hypothetical case.",
    body: "The numbers of the figure and of Example 1 are those of the witness case and of its sucrose "
      + "record.  The order they show (which tray reaches the critical moisture first, which equilibrium "
      + "moisture content is the higher) follows from the relations of the chapter for any hygroscopic "
      + "solid with a wet surface; the values belong to this case alone.",
  },
  {
    id: "declared-air",
    title: "The gas state is a declared constant.",
    body: "Each tray stands in a gas of fixed temperature and humidity ratio, which the water it takes "
      + "up does not change; in a dryer the gas grows more humid along its path.  The carrier of the "
      + "case is nitrogen, so its humidity ratios are per kg of dry nitrogen.  The Lewis number is taken "
      + "as 1 in the wet bulb, and the temperature of the solid is not integrated in this case.",
  },
  {
    id: "declared-isotherm",
    title: "The isotherm is a declared record with constant parameters.",
    body: "X_eq comes from the three GAB parameters of the sorption block of the case's sucrose "
      + "record, evaluated at the water activity of the gas.  The record states no measurement behind "
      + "them: it is a teaching isotherm, not a measurement of a sample.  The parameters do not change "
      + "with temperature, one curve serves desorption and adsorption, and a fit used outside the range "
      + "of water activity it was fitted over is an extrapolation.",
  },
  {
    id: "declared-film",
    title: "The coefficient k_Y, the critical moisture and the falling-rate curve are declared.",
    body: "The three belong to the sample and to the equipment (the gas velocity, the geometry of the "
      + "tray); the case states them and the unit computes none of them.  The falling-rate curve below "
      + "the critical moisture is the linear one, a modelling choice and not a measured material.",
  },
  {
    id: "stored-decision",
    title: "Example 2 is drawn from a recorded run.",
    body: "The two rooms of Example 2 are declared, with a larger k_Y assumed for the room that has a "
      + "fan.  The example is a recorded engine run of the case dryer04_two_rooms; it does not respond "
      + "to the control of the figure, and it is drawn only in a build that carries the recording.",
  },
];

export const TOWEL_QUIZ: readonly QuizQuestion[] = [
  {
    id: "room-for-water", steps: [4],
    q: "Two wet trays stand in gas streams of the same temperature, pressure and gas-film coefficient; one stream has the higher humidity ratio. Which tray has the higher drying flux while its surface is wet?",
    options: [
      "The tray in the more humid gas, because humid gas has the higher heat capacity",
      "The tray in the drier gas, because the humidity difference across the gas film is larger",
      "Both the same: the surface is saturated in both",
      "Neither: the flux depends only on the time elapsed",
    ],
    correct: 1,
    feedback: "The gas at the wet surface is saturated at the wet-bulb temperature and the bulk gas "
      + "carries Y.  The flux is the gas-film coefficient times that difference, and the drier gas "
      + "gives the larger difference (Gas humidity and the constant drying rate).",
    hint: "Compare, in the table of Example 1, the humidity ratio of each gas with the humidity "
      + "difference across the film.",
    hintStep: 4,
  },
  {
    id: "fan-doubles-k", steps: [4, 2],
    q: "The gas-film coefficient k_Y is doubled by a higher gas velocity while the state of the gas is unchanged. What happens to the constant-rate flux and to the equilibrium moisture content?",
    options: [
      "The flux doubles and the equilibrium moisture content is unchanged",
      "The flux doubles and the equilibrium moisture content halves",
      "The flux is unchanged, because only the humidity matters",
      "The equilibrium moisture content rises, because more gas arrives",
    ],
    correct: 0,
    feedback: "The flux is k_Y times the humidity difference, so doubling k_Y with the same gas doubles "
      + "it.  The equilibrium moisture content is the isotherm read at the water activity of the gas, "
      + "and the gas has not changed.",
    hint: "Find k_Y in the relation for the constant-rate flux, and list the symbols on the right-hand "
      + "side of the relation for the equilibrium moisture content.",
    hintStep: 2,
  },
  {
    id: "what-sets-floor", steps: [2],
    q: "What fixes the lowest moisture content a solid reaches in a gas of given state?",
    options: [
      "The time it is left in the gas",
      "The water activity of the gas, through the sorption isotherm of the solid",
      "The exposed area of the tray",
      "The gas-film coefficient k_Y",
    ],
    correct: 1,
    feedback: "The lowest moisture content is the equilibrium moisture content: the isotherm of the "
      + "solid read at the water activity of the gas.  Time only approaches it; the area and k_Y "
      + "change the pace, and none of the three moves the end point.",
    hint: "List the symbols on the right-hand side of the relation for the equilibrium moisture content.",
    hintStep: 2,
  },
  {
    id: "what-is-y", steps: [2],
    q: "Which quantity is the humidity ratio Y of a gas stream?",
    options: [
      "The mass of water vapour carried by unit mass of dry carrier gas",
      "The temperature at which the gas starts to condense",
      "The mass fraction of the carrier gas in the stream",
      "The partial pressure of the vapour divided by its saturation pressure",
    ],
    correct: 0,
    feedback: "Y is kg of vapour per kg of dry carrier gas.  The ratio of the partial pressure to the "
      + "saturation pressure is the water activity (the relative humidity), a different quantity: it "
      + "changes with temperature at constant Y.",
    hint: "Read the unit given for Y in the list of symbols under the relation for the water activity.",
    hintStep: 2,
  },
  {
    id: "free-moisture", steps: [3],
    q: "A solid at a given moisture content is moved from a gas into a more humid gas at the same temperature. What happens to its free moisture?",
    options: [
      "It decreases, because the equilibrium moisture content is higher in the more humid gas",
      "It is unchanged, because free moisture is a property of the solid alone",
      "It increases, because the gas carries more water",
      "It becomes equal to the critical moisture content",
    ],
    correct: 0,
    feedback: "Free moisture is the moisture content less the equilibrium moisture content in the gas "
      + "at hand.  A more humid gas at the same temperature has the higher water activity and the "
      + "higher equilibrium moisture content, so the same solid has less free moisture in it.",
    hint: "Write the free moisture as a difference and ask which of its two terms the gas changes.",
    hintStep: 3,
  },
];
