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
  The column-design chapter, as DATA (prose is the part of a tool that rots
  with nothing failing; an argument held as data can be asserted to still run).

  A HANDBOOK CHAPTER (C535): the design of a distillation column, one section
  per quantity or method, in the order a design fixes them:

     1. feasible products and the material balance (lever rule, azeotrope)
     2. reflux ratio and number of stages (the rigorous curve R(N))
     3. minimum reflux and minimum stages by the shortcut
     4. column pressure and the condenser coolant
     5. trays or packing
     6. column diameter from flooding
     7. tray efficiency and the number of trays
     8. column height
     9. equipment sizing and installed cost
    10. annual cost and the optimum reflux

  Each relation is stated AS THE ENGINE EVALUATES IT, with the file it is in
  (no line numbers: tests/columnDesign.test.ts holds each file to the text the
  chapter claims of it), and the textbook form is named beside it where the
  two differ.

  NO NUMBER OF THE RECORDED RUN IS QUOTED HERE.  The examples, plots and tables
  carry the recorded engine run's own values (gui/src/case/columnDesignRecorded.json,
  held by tests/columnDesign.test.ts); a number copied into prose is a second
  home for a derived fact, and it drifts.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's opening paragraph: its summary. */
export const COLUMN_DESIGN_OPENING = "A distillation column is designed in a fixed order.  The "
  + "material balance and the vapour-liquid equilibrium decide which two products a feed can "
  + "give.  At fixed product purities the reflux ratio \\(R\\) and the number of equilibrium "
  + "stages \\(N\\) are then tied by one curve \\(R(N)\\), bounded by the minimum reflux "
  + "\\(R_\\mathrm{min}\\) and the minimum number of stages \\(N_\\mathrm{min}\\).  The "
  + "condenser coolant sets the pressure; the vapour rate at a fraction of the flooding "
  + "velocity sets the diameter; the stages, a tray efficiency and a tray spacing set the "
  + "height; the two duties set the condenser and the reboiler.  The point of the curve that "
  + "is built is the one of least annual cost, the sum of a charge on the installed cost and "
  + "of the bill for heat and cooling.  Every curve, diameter, duty and cost below is a "
  + "recorded run of the engine's rigorous column on ethanol/water, with the ideal "
  + "benzene/toluene pair beside it; the sums over them are the chapter's own arithmetic.";

export const COLUMN_DESIGN_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Feasible products and the material balance",
    body: "A simple column takes one feed and makes two products, the distillate from the "
      + "top and the bottoms from the base. The split is specified on two key components: "
      + "the light key, the more volatile of the pair whose separation is wanted, and the "
      + "heavy key, the other. The overall and the light-key balances fix the amount of "
      + "each product: feed, distillate and bottoms lie on one straight line in composition, "
      + "and the amounts follow the {@lever-rule|lever rule}. Whether the two products are reachable is a "
      + "property of the mixture. For two components the only barrier is an {@azeotrope|azeotrope}, a "
      + "composition at which the equilibrium vapour has the composition of the liquid "
      + "({@relative-volatility|relative volatility} of one), so a further stage changes nothing: at fixed pressure "
      + "the distillate of a minimum-boiling azeotropic pair is bounded by the azeotrope for "
      + "any number of stages and any reflux. A zeotropic pair is free of that bound, and "
      + "every {@purity|purity} is reachable at a price in stages and reflux. The figure draws the "
      + "engine's bubble curve (the temperature at which a liquid of composition x starts "
      + "to boil) and dew curve (the temperature at which a vapour of composition y starts "
      + "to condense) at one atmosphere; the azeotrope is where the two curves touch, and "
      + "it is read on the engine's own scan.",
    formula: String.raw`\begin{aligned}
F &= D + B\\
F\,z &= D\,x_D + B\,x_B\\
\frac{D}{F} &= \frac{z - x_B}{x_D - x_B}
\end{aligned}`,
    where: [
      { sym: "F", means: "Molar flow of the feed.", unit: "kmol/h" },
      { sym: "D", means: "Molar flow of the distillate, the top product.", unit: "kmol/h" },
      { sym: "B", means: "Molar flow of the bottoms, the bottom product.", unit: "kmol/h" },
      { sym: "z", means: "Mole fraction of the light key (the first-listed, more volatile "
          + "component) in the feed.", unit: "dimensionless" },
      { sym: "x_D", means: "Mole fraction of the light key in the distillate.",
        unit: "dimensionless" },
      { sym: "x_B", means: "Mole fraction of the light key in the bottoms.",
        unit: "dimensionless" },
    ],
    note: "Validity: {@steady-state|steady state}, one feed, two products, two components. For three "
      + "components the same balance is drawn on a triangle and the regions are bounded by "
      + "distillation boundaries found from residue curves.",
    leadsTo: {
      tool: "residue-curves",
      toolLabel: "Residue curve maps",
      stepTitle: "Lever rule and limiting splits",
      body: "With three components the boundaries are curves across a triangle "
        + "and the products a simple column can reach are read from the "
        + "region that contains the feed. The chapter on residue curve maps computes the map with the engine.",
    },
  },
  {
    n: 2,
    title: "Reflux ratio and number of stages",
    body: "An {@equilibrium-stage|equilibrium stage} is a tray from which vapour and liquid leave in equilibrium; "
      + "the reflux ratio is the liquid returned to the top divided by the distillate drawn "
      + "off. With both key purities fixed, each integer stage count N has one reflux ratio "
      + "R at which the column meets them. Two quantities are unknown (R and the distillate "
      + "rate D) and two are specified (the light key in the distillate, the heavy key in "
      + "the bottoms), so the engine's designSpec, the outer driver that adjusts declared "
      + "variables until named results reach their targets, solves two equations in two "
      + "unknowns by a {@newton-method|Newton iteration} around the whole column, once per N "
      + "(DesignSpec.cpp). The purities it matches are the column's own published x_D_LK "
      + "and x_B_HK (DistillationColumn.cpp). Every point of the curve is therefore on "
      + "specification, and moving along it trades stages against reflux and nothing else. "
      + "The curve has two asymptotes. With very many stages the reflux falls to the "
      + "minimum reflux R_min, at which a {@composition-pinch|pinch} forms: a zone where the composition stops "
      + "changing from stage to stage, so added stages give nothing. With a very large "
      + "reflux the stage count falls to the minimum number of stages N_min, the column at "
      + "total reflux, which makes a vanishing product. The column of the record is the "
      + "engine's simultaneous solution of the stage equations, with the activity model in "
      + "the liquid, an ideal-gas vapour and constant molar overflow; the textbook "
      + "McCabe-Thiele construction makes the same assumptions for a binary pair and steps "
      + "the stages on a diagram instead.",
    formula: String.raw`\begin{aligned}
g(R, D;\, N) &= \begin{pmatrix} x_D(R, D;\, N) - x_D^{*} \\ x_B(R, D;\, N) - x_B^{*} \end{pmatrix} = 0\\[8pt]
R(N) &\longrightarrow R_\mathrm{min} \quad (N \to \infty), \qquad R(N) \longrightarrow \infty \quad (N \to N_\mathrm{min})
\end{aligned}`,
    where: [
      { sym: "g", means: "The pair of specification {@residual|residuals} (a vector of two numbers); the "
          + "designSpec drives both to zero.", unit: "dimensionless" },
      { sym: "R", means: "Reflux ratio: liquid returned to the top divided by distillate "
          + "taken off, L/D.", unit: "dimensionless" },
      { sym: "N", means: "The number of equilibrium stages of the rigorous column "
          + "(the reboiler is the last stage; the {@total-condenser|total condenser} is outside the count).",
        unit: "stages" },
      { sym: "x_D^{*}", means: "The specified light-key mole fraction of the distillate.",
        unit: "dimensionless" },
      { sym: "x_B^{*}", means: "The specified light-key mole fraction of the bottoms "
          + "(fixed here through the heavy key's purity there).",
        unit: "dimensionless" },
      { sym: "R_\\mathrm{min}", means: "Minimum reflux ratio, the limit of R(N) as N grows "
          + "without bound. The record gives the engine's R at its largest N, "
          + "which is an upper bound of it.", unit: "dimensionless" },
      { sym: "N_\\mathrm{min}", means: "Minimum number of stages, reached as R grows without "
          + "bound. The record gives the smallest N for which the designSpec found a "
          + "reflux below its ceiling.", unit: "stages" },
    ],
    note: "The feed stage is placed at a fixed fraction of the column, chosen once per "
      + "mixture; each point is the reflux for that placement, a little above the reflux of "
      + "the best placement at the same N.",
  },
  {
    n: 3,
    title: "Minimum reflux and minimum stages by the shortcut",
    body: "Three classical relations give the two limits and the curve between them in "
      + "closed form. {@fenske-equation|Fenske}'s equation gives N_min at total reflux from the split of the "
      + "two keys; Underwood's two equations give R_min, the first solved for a root "
      + "between the volatilities of the keys and the second evaluated at that root; "
      + "Gilliland's correlation, in Molokanov's algebraic form, gives N at a reflux above "
      + "the minimum. The engine's shortcut column evaluates all three with one set of "
      + "relative volatilities, the ratios of the {@k-value|K-values} to the heavy key's, computed "
      + "once at the {@bubble-point|bubble point} of the feed (ShortcutColumn.cpp). Textbooks commonly take "
      + "the geometric mean of the volatilities at the top and at the bottom in Fenske's "
      + "equation; the engine uses the feed value throughout and says so in its run. On the "
      + "ideal benzene/toluene pair, whose volatility changes little down the column, the "
      + "shortcut reproduces the limits of the rigorous curve. On ethanol/water the "
      + "volatility at the feed is large while the volatility near the distillate falls "
      + "towards one at the azeotrope, so the shortcut describes a far easier column than "
      + "the rigorous one. The two ratios defined below, rigorous over shortcut, measure "
      + "the error: close to one for the ideal pair, far from one for the azeotropic pair, "
      + "and growing as the distillate specification approaches the azeotrope.",
    formula: String.raw`\begin{aligned}
N_\mathrm{min}^{\mathrm{FUG}} &= \frac{\ln\!\left[\dfrac{r_\mathrm{LK}}{1 - r_\mathrm{LK}}\,\dfrac{1 - r_\mathrm{HK}}{r_\mathrm{HK}}\right]}{\ln \alpha}\\[6pt]
\sum_i \frac{\alpha_i\, z_i}{\alpha_i - \theta} &= 1 - q, \qquad
R_\mathrm{min}^{\mathrm{FUG}} + 1 = \sum_i \frac{\alpha_i\, x_{D,i}}{\alpha_i - \theta}\\[6pt]
X &= \frac{R - R_\mathrm{min}^{\mathrm{FUG}}}{R + 1}, \qquad
Y = \frac{N - N_\mathrm{min}^{\mathrm{FUG}}}{N + 1} = 1 - \exp\!\left[\frac{1 + 54.4\,X}{11 + 117.2\,X}\,\frac{X - 1}{\sqrt{X}}\right]\\[6pt]
\rho_R &= \frac{R^{\mathrm{rig}}(N_\mathrm{big})}{R_\mathrm{min}^{\mathrm{FUG}}}, \qquad
\rho_N = \frac{N_\mathrm{min}^{\mathrm{rig}}}{N_\mathrm{min}^{\mathrm{FUG}}}
\end{aligned}`,
    where: [
      { sym: "\\alpha", means: "Relative volatility of the light key to the heavy key, the "
          + "ratio of their K-values at the bubble point of the feed.", unit: "dimensionless" },
      { sym: "\\alpha_i", means: "Relative volatility of component i to the heavy key, at the "
          + "same temperature.", unit: "dimensionless" },
      { sym: "r_\\mathrm{LK}", means: "Fraction of the light key in the feed that is recovered "
          + "in the distillate.", unit: "dimensionless" },
      { sym: "r_\\mathrm{HK}", means: "Fraction of the heavy key in the feed that goes to the "
          + "distillate.", unit: "dimensionless" },
      { sym: "z_i", means: "Mole fraction of component i in the feed.", unit: "dimensionless" },
      { sym: "x_{D,i}", means: "Mole fraction of component i in the distillate.",
        unit: "dimensionless" },
      { sym: "\\theta", means: "Underwood's root, between one and the light key's volatility.",
        unit: "dimensionless" },
      { sym: "q", means: "Liquid fraction of the feed (one for a {@saturation|saturated liquid}).",
        unit: "dimensionless" },
      { sym: "X", means: "Gilliland's abscissa, the excess of reflux over the minimum.",
        unit: "dimensionless" },
      { sym: "Y", means: "Gilliland's ordinate, the excess of stages over the minimum.",
        unit: "dimensionless" },
      { sym: "\\rho_R", means: "The rigorous reflux at the largest recorded stage count divided "
          + "by the shortcut's minimum reflux; close to one where the shortcut holds.",
        unit: "dimensionless" },
      { sym: "\\rho_N", means: "The rigorous minimum stage count divided by Fenske's.",
        unit: "dimensionless" },
      { sym: "R^{\\mathrm{rig}}", means: "Reflux ratio of the rigorous column at the stage "
          + "count named in the bracket, from the recorded designSpec.",
        unit: "dimensionless" },
      { sym: "N_\\mathrm{big}", means: "The largest stage count recorded, where the rigorous "
          + "column is close to its minimum reflux.", unit: "stages" },
      { sym: "R_\\mathrm{min}^{\\mathrm{FUG}}", means: "Underwood's minimum reflux from the "
          + "shortcut column the engine ran on the same mixture and the same products.",
        unit: "dimensionless" },
      { sym: "N_\\mathrm{min}^{\\mathrm{rig}}", means: "The smallest stage count for which "
          + "the rigorous designSpec found a reflux.", unit: "stages" },
      { sym: "N_\\mathrm{min}^{\\mathrm{FUG}}", means: "Fenske's minimum stages from the "
          + "shortcut column on the same mixture and products.", unit: "stages" },
    ],
    note: "Validity of the shortcut: constant relative volatility and constant molar "
      + "overflow. The ideal pair is the control: a shortcut that disagreed with the "
      + "rigorous column there too would show an error of arithmetic, and the disagreement "
      + "on ethanol/water could then be attributed to nothing.",
  },
  {
    n: 4,
    title: "Column pressure and the condenser coolant",
    body: "The pressure of a column is chosen at the condenser. The overhead vapour must "
      + "condense against the coolant, so the bubble temperature of the distillate at the "
      + "column pressure has to exceed the coolant's outlet temperature by the approach the "
      + "exchanger is given; the lowest pressure that satisfies this with the cheapest "
      + "coolant (cooling water, then refrigeration) is the usual choice, because relative "
      + "volatility falls and the wall thickens as the pressure rises. The base sets the "
      + "upper bound: the bubble temperature of the bottoms must stay below the available "
      + "heating medium by the reboiler's approach, and below the temperature at which the "
      + "bottoms degrade; where it cannot, the column is operated under vacuum. In the engine the "
      + "pressure is a declared input of the column, one value for all stages in the case of "
      + "the record, and the stage solution takes it as given. The link to the coolant is "
      + "made at sizing: the area of "
      + "each exchanger is its duty divided by a declared overall coefficient and a "
      + "declared mean temperature difference (ColumnSize.cpp); the coefficient of a reboiler rests on its boiling film, the "
      + "{@nucleate-boiling|nucleate boiling} of a kettle's pool or the flow of a {@thermosiphon-circulation|thermosiphon}, and that of a condenser on its "
      + "{@film-condensation|condensate film}.  The utility that "
      + "serves each duty is priced from its record. The designer therefore verifies the "
      + "declared temperature difference against the top and bottom temperatures the run "
      + "prints.",
    formula: String.raw`\begin{aligned}
T_\mathrm{bub}(x_D, P) &\ge T_\mathrm{c,out} + \Delta T_\mathrm{min}\\[4pt]
A_\mathrm{c} &= \frac{Q_\mathrm{c}}{U_\mathrm{c}\,\Delta T_\mathrm{lm,c}}, \qquad
A_\mathrm{r} = \frac{Q_\mathrm{r}}{U_\mathrm{r}\,\Delta T_\mathrm{lm,r}}
\end{aligned}`,
    where: [
      { sym: "T_\\mathrm{bub}", means: "Bubble temperature of a liquid at the pressure named.",
        unit: "K" },
      { sym: "P", means: "Column pressure, declared.", unit: "Pa" },
      { sym: "T_\\mathrm{c,out}", means: "Outlet temperature of the condenser coolant.", unit: "K" },
      { sym: "\\Delta T_\\mathrm{min}", means: "Smallest temperature approach accepted in the "
          + "condenser.", unit: "K" },
      { sym: "A_\\mathrm{c}", means: "Heat-transfer area of the condenser.", unit: "m2" },
      { sym: "A_\\mathrm{r}", means: "Heat-transfer area of the reboiler.", unit: "m2" },
      { sym: "Q_\\mathrm{c}", means: "Condenser duty the column publishes.", unit: "W" },
      { sym: "Q_\\mathrm{r}", means: "Reboiler duty the column publishes.", unit: "W" },
      { sym: "U_\\mathrm{c}", means: "{@overall-heat-transfer-coefficient|Overall heat-transfer coefficient} of the condenser, "
          + "declared in the case.", unit: "W/(m2 K)" },
      { sym: "U_\\mathrm{r}", means: "Overall heat-transfer coefficient of the reboiler, "
          + "declared in the case.", unit: "W/(m2 K)" },
      { sym: "\\Delta T_\\mathrm{lm,c}", means: "Logarithmic mean temperature difference of the "
          + "condenser, declared in the case.", unit: "K" },
      { sym: "\\Delta T_\\mathrm{lm,r}", means: "Logarithmic mean temperature difference of the "
          + "reboiler, declared in the case.", unit: "K" },
    ],
    note: "Validity: the pressure drop over the trays is computed by the hydraulics after "
      + "convergence and is kept out of the stage equations (TrayHydraulics.H), so the stage "
      + "temperatures are those of one pressure.",
  },
  {
    n: 5,
    title: "Trays or packing",
    body: "The contacting device is chosen before the diameter, because each has its own "
      + "capacity relation. Trays hold the liquid on a plate and pass the vapour through it; "
      + "a stage is then a tray corrected by an efficiency. Packing spreads the liquid over "
      + "a surface; a stage is then a height of packing, the height equivalent to a "
      + "theoretical plate ({@hetp|HETP}). Handbooks give trays to large diameters, high liquid "
      + "rates, fouling services and columns with side draws, and packing to small "
      + "diameters, vacuum service (its pressure drop per stage is lower) and corrosive "
      + "or foaming systems. The engine's rating and design of hydraulics covers sieve "
      + "trays (TrayHydraulics.H), and the column sizer prices a tower with sieve trays "
      + "(ColumnSize.cpp, Turton.cpp). Packings exist in the engine as asset records "
      + "(PackingRecord.H), read by the packed absorber (PackedAbsorber.H) and the rate-based "
      + "column; the column sizer sizes and prices trays only, so the comparison "
      + "of a packed tower against a trayed one is outside the record.",
    note: "Every diameter, height and cost of this chapter is that of a sieve-tray tower "
      + "whose geometry (tray spacing, weir height, hole area, downcomer area) the case "
      + "declares.",
  },
  {
    n: 6,
    title: "Column diameter from flooding",
    body: "A tray floods when the vapour carries so much liquid upwards that the liquid can "
      + "no longer descend; the flooding velocity bounds the vapour rate a given cross-section "
      + "can pass. The engine uses the Souders and Brown form with Fair's capacity "
      + "parameter, which Fair published as a chart against the flow parameter and the tray "
      + "spacing; the engine evaluates the algebraic fit of that chart by Lygeros and "
      + "Magoulas (TrayHydraulics.H). The velocity is referred to the net area, the tower "
      + "cross-section less one downcomer. In design mode (the case declares no diameter) "
      + "each tray is given the net area that puts it at the declared fraction of its "
      + "flooding velocity, and the widest tray sets the tower, which is built straight. "
      + "The hydraulics are a rating of the converged profile: the stage equations are "
      + "solved first and never see the tray. Since the vapour rate above the feed is "
      + "(R + 1) D, the cross-section grows nearly in proportion to R + 1 along the design "
      + "curve at fixed products, and the diameter with its square root. Textbook practice "
      + "reads Fair's chart directly and adds corrections for hole area and foaming; the "
      + "engine applies the surface-tension correction shown and states in its run where "
      + "the fit is used outside its trusted range of flow parameter.",
    formula: String.raw`\begin{aligned}
u_\mathrm{f} &= C_\mathrm{SB}\left(\frac{\sigma}{20}\right)^{0.2}\sqrt{\frac{\rho_L - \rho_V}{\rho_V}}, \qquad
F_{LV} = \frac{L_m}{V_m}\sqrt{\frac{\rho_V}{\rho_L}}\\[4pt]
C_\mathrm{SB} &= 0.0105 + 8.127\times10^{-4}\; s_\mathrm{mm}^{0.755}\,\exp\!\left(-1.463\,F_{LV}^{0.842}\right)\\[4pt]
A_\mathrm{n} &= \frac{Q_V}{f\,u_\mathrm{f}}, \qquad
A_\mathrm{t} = \frac{A_\mathrm{n}}{1 - \varphi_\mathrm{d}}, \qquad
D_\mathrm{c} = \sqrt{\frac{4\,A_\mathrm{t}}{\pi}}
\end{aligned}`,
    where: [
      { sym: "u_\\mathrm{f}", means: "Flooding velocity of the vapour on the net area.",
        unit: "m/s" },
      { sym: "C_\\mathrm{SB}", means: "Souders-Brown capacity parameter (Fair), from the fit "
          + "of Lygeros and Magoulas.", unit: "m/s" },
      { sym: "\\sigma", means: "Surface tension of the tray liquid.", unit: "dyn/cm (mN/m)" },
      { sym: "\\rho_L", means: "Mass density of the tray liquid.", unit: "kg/m3" },
      { sym: "\\rho_V", means: "Mass density of the tray vapour.", unit: "kg/m3" },
      { sym: "F_{LV}", means: "Flow parameter of the tray.", unit: "dimensionless" },
      { sym: "L_m", means: "Mass flow of liquid leaving the tray.", unit: "kg/s" },
      { sym: "V_m", means: "Mass flow of vapour leaving the tray.", unit: "kg/s" },
      { sym: "s_\\mathrm{mm}", means: "Tray spacing, in millimetres in this fit.", unit: "mm" },
      { sym: "A_\\mathrm{n}", means: "Net area: tower cross-section less one downcomer.",
        unit: "m2" },
      { sym: "Q_V", means: "Volumetric flow of vapour through the tray.", unit: "m3/s" },
      { sym: "f", means: "Design fraction of flooding, declared in the case.",
        unit: "dimensionless" },
      { sym: "A_\\mathrm{t}", means: "Tower cross-section.", unit: "m2" },
      { sym: "\\varphi_\\mathrm{d}", means: "Downcomer area as a fraction of the tower "
          + "cross-section, declared.", unit: "dimensionless" },
      { sym: "D_\\mathrm{c}", means: "Tower diameter; the largest over the trays.", unit: "m" },
      { sym: "\\pi", means: "The ratio of a circle's circumference to its diameter.",
        unit: "dimensionless" },
    ],
    note: "Validity: sieve trays; the capacity fit is a representation of a chart for "
      + "non-foaming systems. The same pass computes tray pressure drop, downcomer backup "
      + "and, when its chart constant is declared, the weep point.",
  },
  {
    n: 7,
    title: "Tray efficiency and the number of trays",
    body: "A real tray separates less than an equilibrium stage. The Murphree vapour "
      + "efficiency is the change of vapour composition across a tray divided by the "
      + "change an equilibrium stage would give. In the engine it enters the stage "
      + "equations themselves: the vapour leaving each tray is the vapour from below moved "
      + "by the fraction E_MV towards the equilibrium vapour, the reboiler stays an "
      + "equilibrium stage (DistillationColumn.cpp), and the stage count of the case is "
      + "then a count of real trays. The efficiency is either declared, with a default of "
      + "one, or computed tray by tray from geometry, traffic and transport properties by "
      + "one of three models (TrayEfficiency.H). The textbook route is different: the "
      + "equilibrium stages are counted first and divided by an overall column efficiency "
      + "to give the trays. The two agree only when the efficiency is one or when the "
      + "equilibrium and operating lines are parallel. The case of the record declares no "
      + "efficiency, so its trays are equilibrium stages: the number of trays is the number "
      + "of stages less the reboiler. A tower built from that count is shorter and cheaper "
      + "than the real one by the factor of the overall efficiency, which bears directly on "
      + "the cost optimum.",
    formula: String.raw`\begin{aligned}
E_\mathrm{MV} &= \frac{y_n - y_{n+1}}{y_n^{*} - y_{n+1}}
\quad\Rightarrow\quad y_n = y_{n+1} + E_\mathrm{MV}\,\bigl(y_n^{*} - y_{n+1}\bigr)\\[4pt]
N_\mathrm{t} &= N - 1 \quad (E_\mathrm{MV} = 1,\ \text{the record}), \qquad
N_\mathrm{t} \approx \frac{N - 1}{E_\mathrm{o}} \quad (\text{textbook})
\end{aligned}`,
    where: [
      { sym: "E_\\mathrm{MV}", means: "Murphree vapour efficiency of a tray.",
        unit: "dimensionless" },
      { sym: "y_n", means: "Vapour mole fraction leaving tray n (trays numbered from the top).",
        unit: "dimensionless" },
      { sym: "y_{n+1}", means: "Vapour mole fraction entering tray n from the tray below.",
        unit: "dimensionless" },
      { sym: "y_n^{*}", means: "Vapour mole fraction in equilibrium with the liquid leaving "
          + "tray n.", unit: "dimensionless" },
      { sym: "N_\\mathrm{t}", means: "Number of trays in the tower.", unit: "trays" },
      { sym: "E_\\mathrm{o}", means: "Overall column efficiency: equilibrium stages divided by "
          + "real trays.", unit: "dimensionless" },
    ],
    note: "Validity of the record: equilibrium trays. A declared efficiency below one makes "
      + "every stage of the case a real tray, and the curve R(N) is then a curve in real "
      + "trays.",
  },
  {
    n: 8,
    title: "Column height",
    body: "The tangent-to-tangent height of a trayed tower is the tray stack plus two end "
      + "spaces. A stack of N_t trays has N_t less one gaps of one tray spacing; above the "
      + "top tray a disengagement space lets entrained drops fall back, and below the "
      + "bottom tray a sump holds the liquid that feeds the reboiler and the bottoms pump. "
      + "The engine's sizer evaluates exactly this sum (ColumnSize.cpp). The tray spacing "
      + "is the case's declaration; the two end spaces are design choices, and where the "
      + "case leaves them out the engine uses its own defaults and announces each as an "
      + "assumption in the run and on the equipment sheet. Textbook estimates commonly add "
      + "a percentage of the stack for the ends, or a fixed allowance for a manhole every "
      + "ten trays or so and for the feed tray; the engine adds only the two end spaces.",
    formula: String.raw`H = (N_\mathrm{t} - 1)\,s + h_\mathrm{d} + h_\mathrm{s}`,
    where: [
      { sym: "H", means: "Tangent-to-tangent height of the tower.", unit: "m" },
      { sym: "s", means: "Tray spacing, declared.", unit: "m" },
      { sym: "h_\\mathrm{d}", means: "Disengagement space above the top tray.", unit: "m" },
      { sym: "h_\\mathrm{s}", means: "Sump below the bottom tray.", unit: "m" },
    ],
    note: "The height enters the cost through the volume of the shell and through the wall "
      + "thickness computed for its design pressure.",
  },
  {
    n: 9,
    title: "Equipment sizing and installed cost",
    body: "The column is one calculation and five pieces of equipment: the shell, the tray "
      + "stack, the condenser, the reboiler and the reflux drum. The engine sizes each from "
      + "the converged column (ColumnSize.cpp). The shell is a vertical vessel of the "
      + "diameter and height above, with a wall from the thin-wall pressure-vessel formula "
      + "at the declared design pressure, corrosion allowance and joint efficiency. The "
      + "trays are counted and have the tower's cross-section. Each exchanger has the area "
      + "that its duty, declared coefficient and declared temperature difference give. The "
      + "drum holds the condensate for a declared residence time. The costs follow Turton's "
      + "bare-module method (Turton.cpp): a purchased cost in base-year dollars from a "
      + "quadratic in the logarithm of the size parameter (volume for a vessel, area for an "
      + "exchanger, cross-section for one tray), multiplied by a bare-module factor that "
      + "carries material and pressure, escalated by the ratio of cost indices and "
      + "converted at the case's exchange rate. Trays are priced by the tray, with a "
      + "quantity factor above one for stacks of fewer than twenty. The total module cost, "
      + "which the record carries, adds contingency and fee as a fixed factor on the bare "
      + "module (CostingModel.H). Site development, auxiliary buildings and off-sites, "
      + "which a grass-roots estimate adds, lie outside this figure, and so do the pumps "
      + "and the piping beyond what the module factors contain.",
    formula: String.raw`\begin{aligned}
\log_{10} C_p^{0} &= K_1 + K_2 \log_{10} S + K_3\,(\log_{10} S)^2\\[2pt]
C_\mathrm{BM} &= C_p^{0}\,\bigl(B_1 + B_2\,F_M\,F_P\bigr)\,\frac{I}{I_0}
\quad\text{(vessel, exchanger)}\\[2pt]
C_\mathrm{BM} &= N_\mathrm{t}\,C_p^{0}\,F_\mathrm{BM}\,F_q\,\frac{I}{I_0}
\quad\text{(tray stack)}\\[2pt]
C_\mathrm{TM} &= 1.18\,C_\mathrm{BM}, \qquad
C_\mathrm{inst} = \sum_{\text{five items}} C_\mathrm{TM}
\end{aligned}`,
    where: [
      { sym: "C_p^{0}", means: "Purchased cost of one item at base conditions (carbon steel, "
          + "ambient pressure), in base-year dollars.", unit: "USD" },
      { sym: "S", means: "Size parameter of the correlation: volume of a vessel, area of an "
          + "exchanger, cross-section of one tray.", unit: "m3 or m2" },
      { sym: "K_1", means: "First coefficient of the purchased-cost correlation of the "
          + "equipment type.", unit: "dimensionless" },
      { sym: "K_2", means: "Second coefficient of the same correlation.", unit: "dimensionless" },
      { sym: "K_3", means: "Third coefficient of the same correlation.", unit: "dimensionless" },
      { sym: "C_\\mathrm{BM}", means: "Bare-module cost: the item installed, with its direct "
          + "and indirect costs.", unit: "currency of the case" },
      { sym: "B_1", means: "First bare-module coefficient of the equipment type.",
        unit: "dimensionless" },
      { sym: "B_2", means: "Second bare-module coefficient of the equipment type.",
        unit: "dimensionless" },
      { sym: "F_M", means: "Material factor of the construction material's record.",
        unit: "dimensionless" },
      { sym: "F_P", means: "Pressure factor; for a vessel it follows from the wall thickness "
          + "the design pressure needs.", unit: "dimensionless" },
      { sym: "I", means: "Cost index of the target year, declared in the case.",
        unit: "dimensionless" },
      { sym: "I_0", means: "Cost index of the correlation's base year.", unit: "dimensionless" },
      { sym: "F_\\mathrm{BM}", means: "Bare-module factor of a tray, by its material class.",
        unit: "dimensionless" },
      { sym: "F_q", means: "Quantity factor of a tray stack; one for twenty trays or more.",
        unit: "dimensionless" },
      { sym: "C_\\mathrm{TM}", means: "Total module cost: bare module with contingency and "
          + "fee.", unit: "currency of the case" },
      { sym: "C_\\mathrm{inst}", means: "Installed cost of the column as the record carries "
          + "it: the sum of the five total module costs.", unit: "EUR" },
    ],
    note: "Validity: each correlation has a size window, and the engine prints a warning "
      + "where an item falls outside it. A cost of this kind is a study estimate; its use "
      + "here is to compare the points of one curve, for which the errors common to all "
      + "points cancel.",
  },
  {
    n: 10,
    title: "Annual cost and the optimum reflux",
    body: "Every point of the design curve meets the specification, so the choice between "
      + "them is economic. Towards more stages the shell and the tray stack grow, while the "
      + "reflux, the vapour rate, the two duties, the diameter and the two exchangers all "
      + "shrink. The annual cost is a charge on the installed cost plus the bill for the "
      + "reboiler's heat and the condenser's cooling water. Its minimum is where one more "
      + "stage adds as much capital charge as it saves in utilities. The installed cost and "
      + "the duties are the engine's; the capital charge, the price of heat and the hours "
      + "are the chapter's, and the first two are controls. The minimum is searched over "
      + "the recorded stage counts, a grid. In this record the optimum lies within a few "
      + "percent of the lowest recorded reflux; for the ideal pair, whose curve has reached "
      + "its limit, that is below the range of the textbook rule, and for ethanol/water, "
      + "whose curve is still falling at the largest N, the ratio to the true minimum is "
      + "somewhat larger than the one printed. Three properties of the cost model set it. First, heat "
      + "dominates: at the default prices the utilities are several times the capital "
      + "charge at every point, so a small reduction of duty justifies a large increase in installed cost. Second, the "
      + "installed cost itself has a minimum along the curve, at a reflux moderately above "
      + "the lowest, because the exchangers and the diameter shrink faster than the shell "
      + "grows; between that point and the optimum only the shell and the trays rise, "
      + "nearly linearly in N, while R(N) approaches its limit ever more slowly. Third, a "
      + "stage is cheap in this model: the trays are equilibrium trays (efficiency of one), "
      + "the tower is carbon steel at atmospheric pressure, the module cost stops at "
      + "contingency and fee, and the capital charge is a capital-recovery factor alone. "
      + "Each of these moves the optimum towards more stages. A tray efficiency below one, "
      + "an alloy, a charge that includes maintenance and a short {@payback-time|payback}, or cheaper heat "
      + "move it back towards the textbook range; the two controls show the last two. The "
      + "textbook range also carries a margin for the uncertainty of the equilibrium data "
      + "and for control, which a cost minimum on exact stages leaves out.",
    formula: String.raw`\begin{aligned}
C_A(N) &= f_c\, C_\mathrm{inst}(N) \;+\; h\, p_E\, Q_\mathrm{reb}(N) \;+\; C_\mathrm{cool}(N)\\[4pt]
\text{optimum:}\quad f_c\,\frac{\Delta C_\mathrm{inst}}{\Delta N} &= -\,\frac{h\,p_E\,\Delta Q_\mathrm{reb} + \Delta C_\mathrm{cool}}{\Delta N}
\end{aligned}`,
    where: [
      { sym: "C_A", means: "Annualised cost of the column at N stages.", unit: "EUR/yr" },
      { sym: "f_c", means: "Capital charge: the fraction of the installed cost charged "
          + "each year (here a capital-recovery factor for an interest rate and a life).",
        unit: "1/yr" },
      { sym: "h", means: "Operating hours per year, fixed.", unit: "h/yr" },
      { sym: "p_E", means: "Price of the heat the reboiler takes, per kWh of duty; a control, "
          + "started at the price of the engine's low-pressure steam record.",
        unit: "EUR/kWh" },
      { sym: "Q_\\mathrm{reb}", means: "Reboiler duty the engine computed at that point.",
        unit: "kW" },
      { sym: "C_\\mathrm{cool}", means: "Yearly cost of the condenser's cooling water at the "
          + "engine's utility record.", unit: "EUR/yr" },
      { sym: "\\Delta N", means: "Difference between two neighbouring recorded stage counts.",
        unit: "stages" },
      { sym: "\\Delta C_\\mathrm{inst}", means: "Change of the installed cost over that interval.",
        unit: "EUR" },
      { sym: "\\Delta Q_\\mathrm{reb}", means: "Change of the reboiler duty over that interval.",
        unit: "kW" },
      { sym: "\\Delta C_\\mathrm{cool}", means: "Change of the yearly cooling-water cost over "
          + "that interval.", unit: "EUR/yr" },
    ],
    note: "Validity: a grid of recorded stage counts, one feed placement rule, one set of "
      + "declared coefficients. The position of the optimum is the result; the cost in "
      + "euros depends on prices and factors the case declares.",
  },
];

export const COLUMN_DESIGN_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "recorded-run",
    title: "Recorded run",
    body: "Each point of the design curve is a designSpec of about twenty rigorous "
      + "solves, so the chapter reads a table the engine wrote once "
      + "(bin/curate/c501_column_design_table.py). The specification of the record is "
      + "fixed; the case column21_design_curve_ethanol_water reproduces any point.",
  },
  {
    id: "two-mixtures",
    title: "Two binary mixtures",
    body: "Ethanol/water carries the azeotrope and the ideal benzene/toluene pair is the "
      + "control. A ternary mixture, an entrainer or a column with side draws "
      + "changes the geometry of feasibility; the residue curve chapter treats ternary "
      + "feasibility.",
  },
  {
    id: "constant-overflow",
    title: "Constant molar overflow and ideal vapour",
    body: "The simultaneous column the recorded points come from solves the material "
      + "and equilibrium rows with constant molar overflow and an ideal-gas vapour, "
      + "and closes the first law on the reboiler (DistillationColumn.cpp). "
      + "Its duties are those of that approximation.",
  },
  {
    id: "feed-placement",
    title: "Feed stage at a fixed fraction",
    body: "Each point places the feed at the same fraction of the column. The best "
      + "feed stage moves with N, so every point is a little above the minimum reflux "
      + "of its stage count. The chapter on the feed stage sweeps it and gives the "
      + "cost of a misplaced feed.",
  },
  {
    id: "cost-model",
    title: "Cost model",
    body: "Capital is the engine's Turton total-module cost of the equipment the "
      + "hydraulics sized, with the exchanger areas from declared U and {@log-mean-difference|LMTD}; the "
      + "capital charge, the heat price and the operating hours are assumptions "
      + "stated where they are used. The trays are equilibrium trays. The cost in euros "
      + "is a study estimate.",
  },
  {
    id: "pinch-minimum-reflux",
    title: "Rigorous minimum reflux",
    body: "The record brackets the rigorous minimum reflux with its own curve: the reflux "
      + "at the largest recorded stage count is an upper bound of it. The engine also "
      + "computes a minimum reflux by the boundary value method under constant molar "
      + "overflow, for binary and ternary homogeneous mixtures (MinimumReflux.H, the "
      + "minimumReflux property operation); the record of this chapter was written before "
      + "it and carries the bracket only.",
  },
  {
    id: "trays-not-packing",
    title: "Sieve trays",
    body: "The recorded tower is a sieve-tray column whose layout (tray spacing, hole "
      + "area, downcomer area, the flooding fraction) the case declares, so the "
      + "diameter and the five costs are those of trays. A packed column replaces "
      + "stages by a height of packing through the height equivalent to a "
      + "theoretical plate ({@hetp|HETP}); the engine holds packings for its rate-based column, "
      + "and the costs of this chapter are those of trays alone.",
  },
  {
    id: "optimum-reflux-rule",
    title: "Textbook range of the optimum reflux",
    body: "Seader, Henley and Roper (4th ed., 2016, section 7.3.7) give the accepted range of "
      + "the optimum reflux as 1.05 to 1.5 times the minimum, the low end for a "
      + "difficult separation and the high end for an easy one; Towler and Sinnott "
      + "(2008) give 1.2 to 1.5 in their design chapter and 1.05 to 1.25 as a "
      + "starting guess for a shortcut model. These are rules of thumb, and the "
      + "optimum is flat, so columns are often built above it. The optimum of this "
      + "chapter comes from the cost model of its last section, searched on a grid of "
      + "stage counts, and at the default prices lies at or below the low end of that "
      + "range; the section states which properties of the model put it there. The ratio "
      + "it prints is taken against the lowest recorded reflux, itself an upper bound of "
      + "R_min.",
  },
];

/** The problems at the foot of the chapter, each naming the section it rests on. */
export const COLUMN_DESIGN_QUIZ: readonly QuizQuestion[] = [
  {
    id: "beyond-azeotrope", steps: [1],
    q: "A binary mixture forms a minimum-boiling azeotrope at 1 atm. Can a single column make a distillate richer in the light key than the azeotrope?",
    options: [
      "Yes, with enough stages",
      "Yes, with a high enough reflux",
      "No: the azeotrope bounds the distillate at that pressure for any number of stages and any reflux",
      "Only if the feed is a saturated vapour",
    ],
    correct: 2,
    feedback: "At the azeotrope the vapour has the liquid's composition, so a stage "
      + "changes nothing; a single column at one pressure stops there.",
  },
  {
    id: "on-spec", steps: [2],
    q: "Why are the points of the R(N) curve comparable designs?",
    options: [
      "Each uses the same number of trays",
      "Each is solved at the same reflux ratio",
      "Each meets the same fixed specification, so only the trade between stages and reflux differs",
      "Each has the same reboiler duty",
    ],
    correct: 2,
    feedback: "The designSpec holds both key purities and finds the reflux for each "
      + "stage count, so the points differ only in how stages are traded for reflux.",
  },
  {
    id: "asymptotes", steps: [2],
    q: "What do the two asymptotes of the R(N) curve mean?",
    options: [
      "A lower bound on the reflux however many stages, and a lower bound on the stages however large the reflux",
      "The maximum reflux and the maximum stages the column can carry",
      "The flooding limit and the weeping limit",
      "The two products' purities",
    ],
    correct: 0,
    feedback: "Minimum reflux is the limit of infinitely many stages and minimum "
      + "stages is the limit of total reflux; every column on specification lies above both.",
  },
  {
    id: "cost-shape", steps: [10],
    q: "Why does the annual cost have a minimum along the design curve?",
    options: [
      "Capital falls and energy rises as stages are added",
      "Towards more stages the shell and trays rise while the utilities fall, a compromise whose sum can have an interior minimum, which the enumerated candidates must show",
      "The engine adds a penalty at large N",
      "Cooling water becomes dearer at large N",
    ],
    correct: 1,
    feedback: "Stages cost shell and trays; reflux costs reboiler duty. The first "
      + "rises along the curve and the second falls: that is the compromise, but opposite trends alone do not guarantee an interior "
      + "minimum (2N + 1/N rises throughout for N >= 1). The minimum is shown by the costs of the neighbours: C(N) - C(N-1) < 0 "
      + "and C(N+1) - C(N) > 0 at the candidate, and the lowest cost of the feasible grid is checked not to sit on its boundary.",
  },
  {
    id: "dear-energy", steps: [10],
    q: "The price of heat rises. Where does the cost optimum move?",
    options: [
      "To fewer stages and more reflux",
      "To more stages and less reflux",
      "It stays where it was",
      "To the minimum stage count",
    ],
    correct: 1,
    feedback: "A higher heat price is offset by capital: more stages meet the "
      + "specification at a lower reflux, as the heat-price control shows.",
  },
  {
    id: "control", steps: [3],
    q: "Why is the ideal benzene/toluene column kept beside ethanol/water in the shortcut comparison?",
    options: [
      "Because it is cheaper to run",
      "As a control: if the shortcut also failed there, the failure would be the shortcut's arithmetic and not the azeotrope's",
      "Because it has the same relative volatility as ethanol/water",
      "Because the engine cannot solve ethanol/water without it",
    ],
    correct: 1,
    feedback: "The same method on the same kind of specification agrees where the "
      + "volatility is nearly constant, so the disagreement near the azeotrope "
      + "is attributable to it.",
  },
];
