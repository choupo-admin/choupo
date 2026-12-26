/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/


/*---------------------------------------------------------------------------*\
  equilibriumOrRateBasedLesson -- the text of the EduTool
  `equilibrium-or-rate-based`, the handbook chapter "Equilibrium-stage and
  rate-based models of a column" (C535, docs/design/c535-handbook-chapter.md).

  THE SOURCE RULE (the commission, 2026-11-13).  Every recommendation of the
  chapter is one of: (E) something the engine computes on the page; (R) a
  statement read in a source listed in lessonReferences.json; (A) an
  assumption of the page, used only for the page's own arithmetic choices.
  The candidates dropped for having neither an (E) nor an (R) are listed in
  docs/design/equilibrium-or-rate-based.md.

  EVERY RELATION IS WRITTEN AS THE ENGINE EVALUATES IT, and the file it is
  read in is named (DistillationColumn.cpp, TrayEfficiency.H,
  RateBasedSegment.H, PackingDelft.cpp); gui/tests/equilibriumOrRateBased.test.ts
  holds each named file to the text the chapter attributes to it.  No engine
  result is typed here: the numbers of the examples are read from runs on the
  page (EquilibriumOrRateBasedTool.tsx), and those of section 7 (BACKLOG C677)
  from recorded runs (feedColumnFacts.ts).
\*---------------------------------------------------------------------------*/

import { HIGHEST, f } from "./feedColumnFacts.js";
import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's opening paragraph: its summary. */
export const EQ_RB_OPENING = "A column model either takes the vapor and the liquid leaving "
  + "a stage to be in equilibrium and corrects the stage by an efficiency, or computes the "
  + "rate at which each component crosses the vapor-liquid interface from film "
  + "mass-transfer coefficients and an interfacial area (a rate-based, or nonequilibrium, "
  + "model). The Murphree vapor efficiency of a tray is "
  + "\\(E_{\\mathrm{MV}} = (y_j - y_{j+1})/(y^{*}_j - y_{j+1})\\), the fraction of the way "
  + "from the entering vapor to the vapor in equilibrium with the liquid leaving the tray. "
  + "The overall efficiency \\(E_{\\mathrm{O}}\\) is the number of equilibrium stages a "
  + "separation needs divided by the number of real trays that deliver it. For packing the "
  + "corresponding quantity is the height equivalent to a theoretical plate, "
  + "\\(\\mathrm{HETP} = H_{OG}\\,\\ln\\lambda/(\\lambda - 1)\\), with \\(H_{OG} = H_G + "
  + "\\lambda H_L\\) the height of an overall gas-phase transfer unit and "
  + "\\(\\lambda = mV/L\\) the stripping factor: the slope of the equilibrium line times the "
  + "molar vapor flow over the molar liquid flow. One efficiency or one HETP describes a "
  + "binary section of nearly constant \\(\\lambda\\); it fails for a trace specification "
  + "when its value is uncertain, for mixtures whose components transfer at different "
  + "rates, and along a bed in which \\(\\lambda\\) crosses 1. The engine's tray columns "
  + "take a declared \\(E_{\\mathrm{MV}}\\); a binary tray column at total reflux computes "
  + "it from the tray geometry; the engine's rate-based column is a binary packed bed, at "
  + "total reflux or with a feed and two products. The figure is the engine's benzene and toluene column run at seven "
  + "declared efficiencies, on a per-cent and on a ppm specification.";

export const EQ_RB_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Murphree vapor efficiency",
    body: "Definition. On tray j (trays numbered from the top) the vapor enters from tray "
      + "j+1 with mole fraction \\(y_{i,j+1}\\) of component i and leaves with \\(y_{i,j}\\); "
      + "\\(y^{*}_{i,j} = K_{i,j}x_{i,j}\\) is the vapor in equilibrium with the liquid "
      + "leaving the tray. The Murphree vapor efficiency is the ratio of the change achieved "
      + "to the change an {@equilibrium-stage|equilibrium stage} would give. It is defined per component and per "
      + "tray. In a binary the two components have the same value, because \\(y\\) and "
      + "\\(y^{*}\\) both sum to one; with three or more components the values differ and "
      + "may lie outside 0 to 1. Because \\(y^{*}\\) refers to the outlet liquid, a "
      + "cross-flow tray whose liquid is unmixed along its path can show "
      + "\\(E_{\\mathrm{MV}} > 1\\): the vapor meets liquid richer than the liquid leaving. "
      + "As the engine evaluates it (DistillationColumn.cpp). The key `murphreeEfficiency` "
      + "is one declared number applied to every component on every tray; the default is 1. "
      + "The reboiler and a {@partial-condenser|partial condenser} are equilibrium stages. With an efficiency "
      + "declared, `nStages` counts the real trays plus the reboiler. A value of zero or "
      + "less stops the run with an error; a value above 1 is accepted and announced in the "
      + "run log. The Wang-Henke method (`model WangHenke;`, {@bubble-point|bubble-point}, constant molar "
      + "overflow) folds the relation into an effective {@k-value|K-value}, the second relation below, "
      + "with the vapor from the tray below taken from the previous outer pass, so that "
      + "the relation holds exactly at convergence and the tridiagonal material balances "
      + "are unchanged; a component with \\(x_{i,j} \\le 10^{-12}\\) keeps its K. The "
      + "simultaneous methods (`model simultaneous;`, `model fullMESH;`) eliminate the "
      + "vapor by the first relation as a recursion from the reboiler upwards; the "
      + "summation \\(\\sum_i y_{i,j} = 1\\) still places the liquid at its bubble point, "
      + "and the {@jacobian|Jacobian} is then dense and taken by finite differences. Difference from "
      + "the textbook definition: the textbook efficiency is a result, one per component "
      + "and tray; the engine's is an input, one for the column.",
    formula: String.raw`\begin{aligned} y_{i,j} &= y_{i,j+1} + E_{\mathrm{MV}}\left(y^{*}_{i,j} - y_{i,j+1}\right), \qquad y^{*}_{i,j} = K_{i,j}\,x_{i,j} \\ K^{\mathrm{eff}}_{i,j} &= \max\!\left(0,\; E_{\mathrm{MV}}\,K_{i,j} + \left(1 - E_{\mathrm{MV}}\right)\frac{y_{i,j+1}}{x_{i,j}}\right) \end{aligned}`,
    where: [
      { sym: "y_{i,j}", means: "mole fraction of component i in the vapor leaving tray j" },
      { sym: "y_{i,j+1}", means: "mole fraction of i in the vapor entering tray j from the tray below" },
      { sym: "E_{\\mathrm{MV}}", means: "Murphree vapor efficiency; in the engine one declared number for the column" },
      { sym: "y^{*}_{i,j}", means: "mole fraction of i in the vapor in equilibrium with the liquid leaving tray j" },
      { sym: "K_{i,j}", means: "equilibrium ratio y/x of component i at the temperature, pressure and composition of tray j" },
      { sym: "x_{i,j}", means: "mole fraction of i in the liquid leaving tray j" },
      { sym: "K^{\\mathrm{eff}}_{i,j}", means: "effective K-value of the Wang-Henke method, such that the vapor leaving tray j is the effective K times the liquid" },
    ],
    note: "Validity of a single value: a binary, or a mixture whose components transfer at "
      + "nearly equal rates; trays between weeping and flooding. The engine's column "
      + "with a feed takes the value as declared and computes it from the tray only in the "
      + "total-reflux column described under Point efficiency.",
  },
  {
    n: 2,
    title: "Overall column efficiency",
    body: "Definition. The overall efficiency is the number of equilibrium stages that "
      + "give a separation divided by the number of real trays that give the same "
      + "separation at the same reflux. It is a property of a column section and of the "
      + "separation, where the Murphree efficiency belongs to one tray. For a straight "
      + "equilibrium line and a straight {@operating-line|operating line} and a constant "
      + "\\(E_{\\mathrm{MV}}\\) the two are related by the second relation below (the "
      + "relation of Lewis; it can be checked by marching the Murphree "
      + "relation over real trays and counting the equilibrium stages of the same "
      + "separation). At \\(\\lambda = 1\\) the two efficiencies are equal; for "
      + "\\(\\lambda > 1\\), \\(E_{\\mathrm{O}} > E_{\\mathrm{MV}}\\), and for \\(\\lambda < 1\\), "
      + "\\(E_{\\mathrm{O}} < E_{\\mathrm{MV}}\\). Each real tray multiplies the remaining "
      + "impurity by a factor, so at a fixed number of trays the impurity depends "
      + "exponentially on the efficiency, while the number of trays for a fixed impurity "
      + "varies roughly as its reciprocal. As the engine evaluates it "
      + "(DistillationColumn.cpp). A column with a feed reports no overall efficiency: it "
      + "is obtained by comparing runs, as in Example 2. The binary tray column at total "
      + "reflux (`model totalReflux;` with an `efficiency` block) reports the KPI "
      + "`overallTrayEfficiency` by the third relation: the {@fenske-equation|Fenske} number of stages "
      + "between the liquid on the top tray and the liquid on the bottom tray, with the "
      + "geometric mean of the relative volatilities at those two trays, divided by the "
      + "number of trays less one. Difference from the textbook definition: the engine's "
      + "count is taken between the liquids of the two end trays, over the trays that "
      + "separate them; the reboiler is outside it.",
    formula: String.raw`\begin{aligned} E_{\mathrm{O}} &= \frac{N_{\mathrm{eq}}}{N_{\mathrm{real}}} \\ E_{\mathrm{O}} &= \frac{\ln\left[1 + E_{\mathrm{MV}}\left(\lambda - 1\right)\right]}{\ln\lambda}, \qquad \lambda = \frac{m\,V}{L} \\ E_{\mathrm{O}} &= \frac{N_t}{N_T - 1}, \qquad N_t = \frac{\ln\left[\dfrac{x_1/(1 - x_1)}{x_{N_T}/(1 - x_{N_T})}\right]}{\ln\bar{\alpha}}, \qquad \bar{\alpha} = \sqrt{\alpha_1\,\alpha_{N_T}} \end{aligned}`,
    where: [
      { sym: "E_{\\mathrm{O}}", means: "overall efficiency of a column or of a section" },
      { sym: "N_{\\mathrm{eq}}", means: "equilibrium stages that give the separation" },
      { sym: "N_{\\mathrm{real}}", means: "real trays that give the same separation" },
      { sym: "\\lambda", means: "{@stripping-factor|stripping factor}, the slope of the equilibrium line over the slope of the operating line" },
      { sym: "m", means: "slope dy*/dx of the equilibrium line" },
      { sym: "V", means: "molar vapor flow", unit: "kmol/s" },
      { sym: "L", means: "molar liquid flow", unit: "kmol/s" },
      { sym: "N_t", means: "Fenske number of equilibrium stages between two compositions at total reflux" },
      { sym: "N_T", means: "number of trays of the total-reflux column (the reboiler excluded)" },
      { sym: "x_1", means: "light-component mole fraction in the liquid on the top tray" },
      { sym: "x_{N_T}", means: "light-component mole fraction in the liquid on the bottom tray" },
      { sym: "\\bar{\\alpha}", means: "geometric mean of the relative volatilities at the top and bottom trays" },
      { sym: "\\alpha_1", means: "{@relative-volatility|relative volatility}, light over heavy, at the top tray" },
      { sym: "\\alpha_{N_T}", means: "relative volatility at the bottom tray" },
    ],
    note: "Validity of the second relation: straight equilibrium and operating lines and "
      + "one Murphree efficiency for the section. In a column with a feed the stripping "
      + "factor differs between the two sections, so one overall efficiency for the "
      + "column is an average of the two.",
  },
  {
    n: 3,
    title: "Point efficiency of a tray from the two film resistances",
    body: "{@two-film-model|Two-film model} on a tray. The vapor passing through the liquid on a tray meets "
      + "a gas-film and a liquid-film resistance in series. Each is written as a number of "
      + "{@transfer-unit|transfer units}, \\(N_G\\) and \\(N_L\\); the liquid-film term is weighted by the "
      + "{@stripping-factor|stripping factor}, the first relation below, and the point efficiency "
      + "\\(E_{OG}\\), the Murphree efficiency of the vapor rising through one point of "
      + "the tray, follows for vapor in plug flow through liquid of uniform composition "
      + "in the vertical. Liquid flowing across the tray changes composition along its "
      + "path; the Murphree efficiency of the tray follows from the point efficiency and "
      + "the {@peclet-number|Peclet number} of the liquid, the third and fourth relations, and equals the "
      + "point efficiency for fully mixed liquid. Entrained liquid carried to the tray "
      + "above lowers the result, the fifth relation. As the engine evaluates it "
      + "(TrayEfficiency.H, which gives the source and page of each equation). The chain "
      + "is computed only by the binary tray column at total reflux, selected by "
      + "`efficiency { model AIChE | ChanFair | SyedaChuang; }`; at total reflux "
      + "\\(\\lambda = m\\). `AIChE` takes \\(N_G\\), \\(N_L\\) and the eddy diffusivity "
      + "from the sieve-tray correlations of the Bubble-Tray Manual; `ChanFair` takes the "
      + "volumetric {@mass-transfer-coefficient|film coefficients} and the residence times of the two phases from "
      + "Chan and Fair, as functions of the approach to flood; `SyedaChuang` computes the "
      + "point efficiency of a bubbling zone and of a jetting zone and weights them. All "
      + "three use one slope \\(m\\) per tray, the local slope of the equilibrium curve "
      + "at the tray liquid, and the same conversion from point to tray efficiency; the "
      + "fractional entrainment \\(\\psi\\) is a function of the approach to flood. "
      + "Differences from the textbook treatment: the chord-average slope of the "
      + "equilibrium curve is replaced by the local slope; the AIChE liquid-rate term is "
      + "read per unit weir length, as Perry prints it, where Treybal prints it per length of "
      + "liquid travel, a choice TrayEfficiency.H records with its sources; "
      + "weeping is outside all three models; the hole area enters the AIChE result only "
      + "through the hydraulics.",
    formula: String.raw`\begin{aligned} \frac{1}{N_{OG}} &= \frac{1}{N_G} + \frac{\lambda}{N_L} \\ E_{OG} &= 1 - \exp\left(-N_{OG}\right) \\ \mathrm{Pe} &= \frac{Z^2}{D_E\,t_L}, \qquad \eta = \frac{\mathrm{Pe}}{2}\left[\left(1 + \frac{4\,\lambda\,E_{OG}}{\mathrm{Pe}}\right)^{1/2} - 1\right] \\ \frac{E_{\mathrm{MV}}}{E_{OG}} &= \frac{1 - \exp\left[-(\eta + \mathrm{Pe})\right]}{(\eta + \mathrm{Pe})\left[1 + (\eta + \mathrm{Pe})/\eta\right]} + \frac{\exp\eta - 1}{\eta\left[1 + \eta/(\eta + \mathrm{Pe})\right]} \\ E_a &= \frac{E_{\mathrm{MV}}}{1 + E_{\mathrm{MV}}\,\psi/(1 - \psi)} \\ F_s &= u_V\,\sqrt{\rho_V} \end{aligned}`,
    where: [
      { sym: "N_{OG}", means: "overall gas-phase transfer units of the vapor's passage through the tray" },
      { sym: "N_G", means: "gas-film transfer units on the tray" },
      { sym: "N_L", means: "liquid-film transfer units on the tray" },
      { sym: "E_{OG}", means: "point efficiency" },
      { sym: "\\mathrm{Pe}", means: "Peclet number of the liquid crossing the tray" },
      { sym: "Z", means: "length of liquid travel between the weirs", unit: "m" },
      { sym: "D_E", means: "eddy diffusivity of the liquid on the tray", unit: "m2/s" },
      { sym: "t_L", means: "residence time of the liquid on the tray", unit: "s" },
      { sym: "\\eta", means: "auxiliary group of the eddy-diffusion solution" },
      { sym: "E_a", means: "Murphree efficiency corrected for entrainment" },
      { sym: "\\psi", means: "fractional entrainment" },
      { sym: "F_s", means: "F-factor, the vapor load of the tray", unit: "m/s kg0.5/m1.5" },
      { sym: "u_V", means: "vapor velocity on the tower's cross-sectional area", unit: "m/s" },
      { sym: "\\rho_V", means: "vapor density", unit: "kg/m3" },
    ],
    note: "Validity: a binary. With three or more components the film resistances are "
      + "coupled through a matrix of diffusivities, and the engine stops a run that asks "
      + "for a computed efficiency with more than two components. Two of the three "
      + "correlations were fitted on data that include the tray of Example 3; the figure "
      + "marks them.",
  },
  {
    n: 4,
    title: "HETP of a packed bed",
    defines: [
      { id: "hetp", name: "HETP (height equivalent to a theoretical plate)",
        terms: ["HETP", "height equivalent to a theoretical plate"] },
    ],
    body: "Definition. The HETP, the height equivalent to a theoretical plate, is the packed height "
      + "divided by the number of equilibrium stages that give the same separation. It "
      + "is the packed-bed counterpart of the overall efficiency, and like it a property "
      + "of the packing, the system and the flows together. For a straight equilibrium "
      + "line and a straight operating line it is the height of an overall gas-phase "
      + "transfer unit times a function of the stripping factor alone (Seader, Henley and "
      + "Roper 2016, Eq. 7-87), and \\(H_{OG}\\) is the sum of the gas-film height and "
      + "\\(\\lambda\\) times the liquid-film height (Eq. 7-86). The factor "
      + "\\(\\ln\\lambda/(\\lambda - 1)\\) is 1 at \\(\\lambda = 1\\), greater than 1 below it "
      + "and less than 1 above it. The same packing at the same \\(H_{OG}\\) therefore has "
      + "a different HETP in a section where the flows differ or for a mixture whose "
      + "equilibrium line is steeper. As the engine evaluates it. The HETP a packed bed at total reflux "
      + "reports (the KPI `HETP`, DistillationColumn.cpp and RateBasedSegment.cpp) is the "
      + "third relation: the bed height over the Fenske number of stages between the "
      + "reflux and the liquid leaving the bed, with the geometric mean of the relative "
      + "volatilities at the two ends. The packing model of the transfer-unit bed "
      + "(PackingDelft.cpp, by the relations of TransferUnits.H) also evaluates the first relation at each point of the bed "
      + "from its own film heights, taking the factor as exactly 1 where "
      + "\\(|\\lambda - 1| < 10^{-9}\\).  "
      + "When the packed height is N_t times the HETP. The product holds for one section of the "
      + "column at a time, with one \\(\\lambda\\): the rectifying and the stripping section each "
      + "need their own HETP, because \\(\\lambda = mV/L\\) differs between them. The HETP equals "
      + "\\(H_{OG}\\) only at \\(\\lambda = 1\\), and it is not a constant of the packing: it moves "
      + "with \\(\\lambda\\), with the load and with the system. A catalogue value is measured for a "
      + "test system, usually at total reflux, so using it for another system is an assumption. "
      + "Distributors, redistributors, the bottom sump and the disengagement space add height "
      + "that N_t times the HETP does not contain. Where the equilibrium line is curved, or the "
      + "liquid reacts ({@reactive-absorption|reactive absorption}), a theoretical stage loses a clean meaning, and the "
      + "rate-based model of the next section (RateBasedSegment.cpp), with its transfer units, is the route.",
    formula: String.raw`\begin{aligned} \mathrm{HETP} &= H_{OG}\,\frac{\ln\lambda}{\lambda - 1} \\ H_{OG} &= H_G + \lambda\,H_L \\ \mathrm{HETP} &= \frac{Z_b}{N_t}, \qquad N_t = \frac{\ln\left[\dfrac{x_T/(1 - x_T)}{x_B/(1 - x_B)}\right]}{\ln\bar{\alpha}} \end{aligned}`,
    where: [
      { sym: "\\mathrm{HETP}", means: "height equivalent to a theoretical plate", unit: "m" },
      { sym: "H_{OG}", means: "height of an overall gas-phase transfer unit", unit: "m" },
      { sym: "H_G", means: "height of a gas-film transfer unit", unit: "m" },
      { sym: "H_L", means: "height of a liquid-film transfer unit", unit: "m" },
      { sym: "Z_b", means: "packed height of the bed", unit: "m" },
      { sym: "x_T", means: "light-component mole fraction of the reflux" },
      { sym: "x_B", means: "light-component mole fraction of the liquid leaving the bed" },
    ],
    note: "Validity of the first relation: straight lines, that is, constant "
      + "\\(\\lambda\\) over the height considered. Example 4 evaluates the factor; "
      + "Seader, Henley and Roper's Example 7.7 (\\(\\lambda = 0.76\\), \\(H_{OG}\\) = 1.52 ft, "
      + "HETP = 1.74 ft) is reproduced there.",
  },
  {
    n: 5,
    title: "Rate-based model of a packed segment",
    body: "{@two-film-model|Two-film model} of a segment. The vapor and the liquid of a segment of packing "
      + "are separate control volumes that meet at an interface. Each component crosses a "
      + "vapor film and a liquid film in series; the interface itself is at equilibrium; "
      + "the phases leaving the segment are in general away from equilibrium with each "
      + "other. The textbook form for dilute or equimolar transfer is "
      + "\\(N = k_y (y^I - y) = k_x (x - x^I)\\), from which, on a straight equilibrium "
      + "line, the resistances add: \\(1/K_y = 1/k_y + m/k_x\\) and "
      + "\\(H_{OG} = H_G + \\lambda H_L\\). As the engine evaluates it (RateBasedSegment.H, "
      + "RateBasedKernel.cpp and RateBasedSegment.cpp; `model rateBased;`). The bed is binary, at total "
      + "reflux or with one feed and two products, cut into segments numbered from the top. Per segment the unknowns are "
      + "the two bulk compositions, the two interface compositions, the transfer rate of "
      + "each component, the temperatures of the bulk vapor, the bulk liquid and the "
      + "interface, and the two flows: 5n + 5 for n components, 15 for a binary. The "
      + "equations are the {@component-balance|component balances} of each phase, the summations, the "
      + "interface equilibrium with the K-values of the property package, one film "
      + "relation per phase (the first two relations below, each with a convective term "
      + "proportional to the total transfer rate), the energy balances of the two bulk "
      + "phases and the continuity of energy at the interface. Both phases are in plug "
      + "flow, discretized by the box scheme: the film {@driving-force|driving forces} use the averages of "
      + "a segment's inlet and outlet. The film conductances come from the packing "
      + "model's coefficients and effective area; the film heat-transfer coefficients "
      + "come from the same coefficients by the analogy of heat and mass transfer. The "
      + "set is solved by {@newton-method|Newton's method} on a block-tridiagonal Jacobian. The reboiler "
      + "below the bed is an equilibrium stage and the condenser is total. After the "
      + "solution the engine publishes per segment the film heights of the last three "
      + "relations, the slope \\(m\\) and the liquid-film share of the resistance, "
      + "\\(\\lambda H_L/H_{OG}\\). Differences from the textbook two-film model: the "
      + "interface compositions are solved, so the addition of resistances is a reported "
      + "quantity and plays no part in the solution; the split of the two {@flux|fluxes} is "
      + "fixed by the interface energy balance, so equimolar counter-diffusion is a "
      + "result to be compared (the KPIs `fluxRatio_min` and `fluxRatio_max`) where the "
      + "textbook assumes it; the interface has its own temperature.",
    formula: String.raw`\begin{aligned} w_1 &= \beta_V\left(y^{I}_1 - \bar{y}_1\right) + \tfrac{1}{2}\left(y^{I}_1 + \bar{y}_1\right) w_t \\ w_1 &= \beta_L\left(\bar{x}_1 - x^{I}_1\right) + \tfrac{1}{2}\left(x^{I}_1 + \bar{x}_1\right) w_t \\ y^{I}_i &= K_i\!\left(T_I, P, x^{I}, y^{I}\right) x^{I}_i, \qquad e_V = e_L \\ \beta &= \frac{c\,k\,a_e\,A\,\Delta z}{V_{\mathrm{ref}}} \\ H_G &= \frac{\Delta z\,v}{\beta_V}, \qquad H_L = \frac{\Delta z\,l}{\beta_L}, \qquad H_{OG} = H_G + m\,\frac{v}{l}\,H_L \end{aligned}`,
    where: [
      { sym: "w_1", means: "transfer rate of component 1 from liquid to vapor over the segment, divided by the reference boil-up" },
      { sym: "\\beta_V", means: "dimensionless conductance of the vapor film of the segment" },
      { sym: "y^{I}_1", means: "mole fraction of component 1 in the vapor at the interface" },
      { sym: "\\bar{y}_1", means: "mean of the segment's inlet and outlet bulk vapor mole fractions" },
      { sym: "w_t", means: "total transfer rate, the sum over the components" },
      { sym: "\\beta_L", means: "dimensionless conductance of the liquid film of the segment" },
      { sym: "\\bar{x}_1", means: "mean of the segment's inlet and outlet bulk liquid mole fractions" },
      { sym: "x^{I}_1", means: "mole fraction of component 1 in the liquid at the interface" },
      { sym: "y^{I}_i", means: "interface vapor mole fraction of component i" },
      { sym: "K_i", means: "equilibrium ratio of component i from the property package, at the interface state" },
      { sym: "T_I", means: "{@interface-temperature|interface temperature}", unit: "K" },
      { sym: "P", means: "pressure of the segment", unit: "Pa" },
      { sym: "x^{I}", means: "interface liquid composition" },
      { sym: "y^{I}", means: "interface vapor composition" },
      { sym: "x^{I}_i", means: "interface liquid mole fraction of component i" },
      { sym: "e_V", means: "energy arriving at the interface from the vapor side: conduction through the film plus the enthalpy carried by the transfer rates" },
      { sym: "e_L", means: "energy leaving the interface on the liquid side, the same two terms" },
      { sym: "\\beta", means: "film conductance of either phase" },
      { sym: "c", means: "molar density of the phase, in kmol/m³ as the engine prints it", unit: "kmol/m3" },
      { sym: "k", means: "film mass-transfer coefficient of the phase, from the packing model", unit: "m/s" },
      { sym: "a_e", means: "{@effective-interfacial-area|effective interfacial area} per volume of bed, from the packing model", unit: "m2/m3" },
      { sym: "A", means: "cross-sectional area of the tower", unit: "m2" },
      { sym: "\\Delta z", means: "height of a segment", unit: "m" },
      { sym: "V_{\\mathrm{ref}}", means: "reference boil-up that scales the flows and rates", unit: "kmol/s" },
      { sym: "v", means: "vapor flow of the segment divided by the reference boil-up" },
      { sym: "l", means: "liquid flow of the segment divided by the reference boil-up" },
    ],
    note: "Validity and guards: a binary, at total reflux or with one feed. Fewer than 10 segments stop the "
      + "run, and so does a relative discretization error of the HETP, estimated by "
      + "solving the bed on half the segments, above 0.01. With `limit transferUnits;` the model "
      + "reduces to the transfer-unit bed \\(dy/dz = (y^{*} - y)/H_{OG}\\), which is how it "
      + "is held to that model.",
  },
  {
    n: 6,
    title: "Stripping factor along a bed and the local HETP",
    body: "Where one HETP fails. The stripping factor is a local quantity: the slope "
      + "\\(m\\) of the equilibrium curve changes with composition and temperature along a "
      + "bed, and the ratio of the flows changes between sections. For a binary of "
      + "constant relative volatility \\(\\alpha\\), \\(m = \\alpha/[1 + (\\alpha - 1)x]^2\\), "
      + "which runs from \\(\\alpha\\) at \\(x = 0\\) to \\(1/\\alpha\\) at \\(x = 1\\): at total "
      + "reflux, where \\(V = L\\), \\(\\lambda = m\\) crosses 1 inside any bed that spans the "
      + "composition \\(x = 1/(1 + \\sqrt{\\alpha})\\). Where \\(\\lambda\\) varies, the "
      + "relation of the HETP to \\(H_{OG}\\) can be applied only locally, the relation "
      + "below, and \\(H_{OG}\\) and the local HETP move in opposite senses: toward the "
      + "bottom of a binary bed at total reflux \\(\\lambda\\) rises, the liquid-film term of \\(H_{OG}\\) grows, "
      + "and the factor \\(\\ln\\lambda/(\\lambda - 1)\\) falls. One HETP for the bed is then "
      + "an average over a bed whose two ends work differently, and a value measured in "
      + "one service transfers to another only at the same \\(\\lambda\\). In a mixture of "
      + "three or more components each component has its own slope \\(m_i\\), hence its "
      + "own \\(\\lambda_i\\) and its own HETP; this last statement is the binary relation "
      + "read one component at a time, an assumption of the chapter that the binary "
      + "engine model leaves unchecked. As the engine evaluates it. The rate-based bed "
      + "publishes \\(m\\), \\(V\\), \\(L\\) and \\(H_{OG}\\) per segment "
      + "(RateBasedSegment.cpp); the local stripping factor and the local HETP of "
      + "Example 6 are the page's arithmetic on those columns. At total reflux "
      + "the rate-based bed reports one HETP, the Fenske value of the whole bed. With a feed it reports "
      + "one for each section, and the next section compares the two.",
    formula: String.raw`\mathrm{HETP}_k = H_{OG,k}\,\frac{\ln\lambda_k}{\lambda_k - 1}, \qquad \lambda_k = \frac{m_k\,V_k}{L_k}`,
    where: [
      { sym: "\\mathrm{HETP}_k", means: "local HETP of segment k", unit: "m" },
      { sym: "H_{OG,k}", means: "height of an overall gas-phase transfer unit in segment k, published by the engine", unit: "m" },
      { sym: "\\lambda_k", means: "stripping factor of segment k" },
      { sym: "m_k", means: "local slope dy*/dx of the equilibrium curve in segment k, published by the engine" },
      { sym: "V_k", means: "molar vapor flow in segment k, published by the engine", unit: "kmol/s" },
      { sym: "L_k", means: "molar liquid flow in segment k, published by the engine", unit: "kmol/s" },
    ],
    note: "Validity: the relation is exact for straight lines and is applied to segments "
      + "short enough for the lines to be straight within each.",
  },
  {
    n: 7,
    title: "A packed column with a feed and two products",
    body: "One climb, counted twice. A staircase and a ramp lead to the same floor. The staircase is "
      + "counted in steps and the ramp in meters. A packed bed is a ramp: the vapor grows richer little "
      + "by little on its way up. Its height can still be counted, and there are two units for it. One is "
      + "the {@equilibrium-stage|equilibrium stage}, a step taken all the way to equilibrium. The other is the "
      + "{@transfer-unit|transfer unit}, the piece of bed in which the vapor changes by as much as the "
      + "mean {@driving-force|driving force} that moves it.\n\n"
      + "The first figure shows one separation with both. Benzene and toluene enter halfway down a "
      + "bed of rings, and two products leave. The lines come from the rate-based bed. The dots come from a "
      + "column of equilibrium stages with the same feed and the same reflux. The dots follow the "
      + "lines. They lag a little in the middle of the column, because the stages are drawn equally high "
      + "within a section, and in the bed they are not. The dots are fewer above the feed than below it, although both halves are equally high and hold "
      + "the same rings.\n\n"
      + "Why the halves differ. The slope of the {@operating-line|operating line} is \\(L/V\\), and the slope "
      + "of the equilibrium line is \\(m\\). Their ratio is \\(\\lambda = mV/L\\). When the two lines "
      + "run side by side, \\(\\lambda = 1\\), the driving force is the same everywhere, and a stage takes "
      + "exactly one transfer unit. When the lines close toward the top, \\(\\lambda < 1\\), a stage takes more than one. When "
      + "they open toward the top, \\(\\lambda > 1\\), it takes less. Above the feed the liquid is rich in benzene, "
      + "and there the equilibrium line is flat. Below the feed it is steep.\n\n"
      + "What the reflux does. More reflux brings \\(L/V\\) closer to 1 in both sections: from below in "
      + "the upper one and from above in the lower one. So \\(\\lambda\\) falls above the feed and rises "
      + "below it. The control moves the reflux ratio through five recorded runs. In the second figure the heights of a "
      + "transfer unit cross as the reflux grows, because the liquid film weighs with \\(\\lambda\\). The "
      + "heights of a stage stay apart in all five runs. The packing is the same, and "
      + "each section has its own {@hetp|HETP}.\n\n"
      + "What the agreement proves. The two calculations share the vapor-liquid equilibrium and the "
      + "enthalpies, and the number of stages was rounded from the count of the bed. Their agreement "
      + "says that the counting is right. Whether the rings do this work in a real tower is a question for the "
      + "law of the packing, and no measured column stands behind this example.",
    formula: String.raw`\begin{aligned} N_{OG} &= \int_{y_{\mathrm{in}}}^{y_{\mathrm{out}}} \frac{\mathrm{d}y}{y^{*} - y} \\ Z_s &= N_{OG}\,H_{OG} = N_t\,\mathrm{HETP} \\ \mathrm{HETP} &\approx H_{OG}\,\frac{\ln\lambda}{\lambda - 1}, \qquad \lambda = \frac{m\,V}{L} \end{aligned}`,
    where: [
      { sym: "N_{OG}", means: "number of overall gas-phase transfer units of a section" },
      { sym: "y", means: "mole fraction of benzene in the vapor" },
      { sym: "y_{\\mathrm{in}}", means: "mole fraction in the vapor that enters the section at its foot" },
      { sym: "y_{\\mathrm{out}}", means: "mole fraction in the vapor that leaves the section at its top" },
      { sym: "y^{*}", means: "mole fraction in a vapor in equilibrium with the liquid at the same height" },
      { sym: "Z_s", means: "packed height of the section", unit: "m" },
      { sym: "H_{OG}", means: "height of an overall gas-phase transfer unit, a mean over the section", unit: "m" },
      { sym: "N_t", means: "number of equilibrium stages the section is worth" },
      { sym: "\\mathrm{HETP}", means: "height of the section divided by the number of stages it is worth", unit: "m" },
      { sym: "\\lambda", means: "stripping factor, a mean over the section" },
      { sym: "m", means: "slope of the equilibrium line" },
      { sym: "V", means: "molar vapor flow in the section", unit: "kmol/s" },
      { sym: "L", means: "molar liquid flow in the section", unit: "kmol/s" },
    ],
    note: "In the engine: the packed height is declared, and the {@purity|purities}, the transfer units and the HETP are "
      + "results. The stages of a section are stepped on the curved equilibrium line, so the last relation above is "
      + "a check by hand; Example 7 shows how far the two lie apart. The reboiler is one equilibrium "
      + "stage more, below the bed, and the condenser is total.",
    leadsTo: { tool: "transfer-unit", toolLabel: "Transfer units", stepTitle: "HETP and its relation to the height of a transfer unit",
      body: "That section compares the two heights for one bed." },
  },
  {
    n: 8,
    title: "Published comparisons of the two models",
    body: "The engine applies one efficiency to all components and its rate-based column "
      + "is a binary packed bed, at total reflux or with one feed. The cases in which one efficiency is "
      + "insufficient (tray columns with a feed, three or more components, reaction in "
      + "the liquid film) are therefore taken from published comparisons. Each entry "
      + "states what was compared, what the equilibrium-stage model gave and the source. "
      + "Which papers were opened for this chapter is stated under Limits and sources.",
  },
  {
    n: 9,
    title: "Choice of model",
    body: "The table collects the conditions under which each model is adequate. Every "
      + "row names its origin: an example of this chapter, computed by the engine, or a "
      + "published comparison. An {@azeotrope|azeotrope} is a mixture that boils at constant "
      + "composition; a distillation boundary divides the composition space into regions "
      + "that equilibrium-stage distillation keeps separate. The requirements and the "
      + "cost of each model follow the table.",
  },
];

/** A finding from a paper, drawn in a block marked as taken from a reference. */
export interface ReferenceFinding {
  /** Which entry of lessonReferences.json it rests on (its first author). */
  source: string;
  setting: string;
  found: string;
  /** At most one sentence quoted; null when the card paraphrases only. */
  quote: string | null;
}
export const REFERENCE_FINDINGS: readonly ReferenceFinding[] = [
  {
    source: "Taylor, Wilkinson and Kooijman (2010)",
    setting: "Two commercial H2S stripping columns with 20 real trays, 60 or more "
      + "components, modeled before with 10 equilibrium stages and one stage "
      + "efficiency of 50 % for every component.",
    found: "With equal efficiencies the equilibrium-stage model put 0.08 ppm of H2S in "
      + "the bottoms of one column where the plant measured 15 ppm; the rate-based "
      + "model gave 5 ppm with the trays modeled as valve trays and the AIChE "
      + "coefficients, and 12 ppm with sieve trays and the Chan and Fair coefficients.  The "
      + "component efficiencies it computed differed widely between components and "
      + "along the column: water's went from about 12 % near the top of the first "
      + "stripper to nearly 60 % near the bottom, while H2S's stayed just under 20 %; "
      + "in the second column some Murphree efficiencies lay outside zero to one.  "
      + "Changing only the thermodynamic model moved the predicted H2S by several "
      + "orders of magnitude.",
    quote: "for columns such as the two H2S stripping columns described in this "
      + "exercise the proper course of action is to use a rate-based model.",
  },
  {
    source: "Springer, van der Molen and Krishna (2002)",
    setting: "Water, ethanol, methanol and acetone at total reflux in a laboratory "
      + "bubble-cap column, started near the surface (the distillation boundary) that "
      + "divides the composition space into two regions that ordinary distillation "
      + "cannot cross between.",
    found: "The measured composition trajectories crossed the distillation boundary.  "
      + "A nonequilibrium model with Maxwell-Stefan diffusion (each component's "
      + "diffusion driven by the gradients of all the others) followed the experiments; "
      + "the equilibrium-stage model failed even qualitatively, because the components' "
      + "Murphree efficiencies differ.",
    quote: null,
  },
  {
    source: "Pelkonen, Górak, Ohligschläger and Kaesemann (2001)",
    setting: "Acetone, methanol, 2-propanol and water at total reflux and atmospheric "
      + "pressure on 3 m of structured packing in a 100 mm column, with the composition "
      + "at the distributor 2 m up held fixed.  Cited from "
      + "reading notes; the paper was not opened for this page.",
    found: "The models led to different reboiler products: the nonequilibrium-stage "
      + "model agreed with the experiment, in which the reboiler filled with water, "
      + "while the equilibrium-stage model and a model with equal diffusivities "
      + "predicted that it filled with 2-propanol.  The paper attributes the difference "
      + "to diffusional interactions near a distillation boundary, the one set by the "
      + "2-propanol and water azeotrope.",
    quote: null,
  },
  {
    source: "Thiele, Faber, Repke, Thielert and Wozny (2006)",
    setting: "Reactive absorption of H2S, CO2 and NH3 into a dilute potash solution in "
      + "a packed pilot column, sour gas treatment.",
    found: "The equilibrium model failed to predict the selective removal of H2S and "
      + "over-predicted the absorption of CO2, against both the pilot measurements and "
      + "a rate-based model with the reactions in the liquid film.  The paper adds "
      + "that models without the reactions, equilibrium or nonequilibrium, fail to "
      + "predict the concentrations: the reactions' own rate in the liquid film matters as "
      + "much as the mass transfer.",
    quote: null,
  },
  {
    source: "Jakobsson, Aittamaa, Keskinen and Ilme (2002)",
    setting: "An industrial dehexanizer of 3.7 m diameter with 40 valve trays, its "
      + "measurements reconciled and compared with an efficiency model.",
    found: "In multicomponent mixtures efficiencies have been measured to vary from "
      + "plate to plate and from component to component on the same plate.  Both an "
      + "efficiency-based and a rate-based model are only as good as their mass-transfer "
      + "correlations, which have often been developed from binary data on small "
      + "columns.",
    quote: null,
  },
];

/** One row of the selection table.  `origin` names the example or the paper. */
export interface DecisionRow {
  situation: string;
  use: string;
  why: string;
  origin: string;
}
export const DECISION_ROWS: readonly DecisionRow[] = [
  {
    situation: "A binary or near-ideal mixture, a per-cent specification, the trays "
      + "between weeping and flood.",
    use: "Equilibrium stages with one efficiency.",
    why: "A binary has one Murphree efficiency.  The measured efficiency of one tray "
      + "stayed between 63 and 74 % over its normal load range, and on a per-cent "
      + "specification the impurity changes by a modest factor for 0.1 of efficiency "
      + "(Example 1).",
    origin: "Examples 1 and 3 of this chapter",
  },
  {
    situation: "A trace specification, in ppm, reached over many trays.",
    use: "Equilibrium stages only if the efficiency is known to a few points; "
      + "otherwise a margin in trays, sized from the sensitivity of the impurity to "
      + "the efficiency.",
    why: "At a fixed number of trays the impurity changes by a multiple for 0.1 of "
      + "efficiency (Example 1), and the trays for a fixed impurity vary roughly as the "
      + "reciprocal of the efficiency (Example 2).  On a real stripper, one assumed "
      + "efficiency for all components put the bottoms impurity two orders of "
      + "magnitude below the plant.",
    origin: "Examples 1 and 2 of this chapter; Taylor, Wilkinson and Kooijman (2010)",
  },
  {
    situation: "A multicomponent mixture whose components transfer at very different "
      + "rates: light gases with heavy hydrocarbons, a solute stripped with steam.",
    use: "A rate-based model, or at least efficiencies that differ by component and "
      + "along the column.",
    why: "With three or more components the component efficiencies are almost always "
      + "unequal, and can exceed one or fall below zero: species transfer at different "
      + "rates, and the efficiencies are set equal only for lack of anything better.  "
      + "Computed component efficiencies differed widely: on one stripper, water's "
      + "went from about 12 % to nearly 60 % along the column while H2S's stayed near "
      + "20 %.",
    origin: "Taylor, Wilkinson and Kooijman (2010); Jakobsson et al. (2002); "
      + "Krishnamurthy and Taylor (1985), cited from reading notes; Taylor and Krishna (2000), cited from reading notes",
  },
  {
    situation: "Azeotropic distillation of three or more components near a distillation "
      + "boundary.",
    use: "A rate-based model with multicomponent diffusion.",
    why: "There the equilibrium-stage model predicted the wrong product: on a packed "
      + "column it filled the reboiler with 2-propanol where the experiment filled it "
      + "with water, and in a tray column the measured trajectories crossed a boundary "
      + "that an equilibrium-stage trajectory stays on one side of.  The nonequilibrium "
      + "model followed the experiments in both.",
    origin: "Springer, van der Molen and Krishna (2002); Pelkonen et al. (2001)",
  },
  {
    situation: "Reactive absorption or desorption, such as sour gas treatment.",
    use: "A rate-based model with the reactions in it.",
    why: "The equilibrium model got the selectivity of H2S over CO2 wrong against pilot "
      + "measurements; a nonequilibrium model that omitted the reactions failed too.",
    origin: "Thiele et al. (2006)",
  },
  {
    situation: "A reactive column: reaction and separation in the same column.",
    use: "Equilibrium stages for preliminary design; a rate-based model for final design "
      + "and control, and for the column's dynamics.",
    why: "A review of reactive distillation reports that nonequilibrium studies have shown "
      + "where equilibrium models fall short for final design and control, and its "
      + "authors hold the nonequilibrium model essential for describing the dynamics.",
    origin: "Taylor and Krishna (2000), cited from reading notes",
  },
  {
    situation: "Any column, before the choice between the two.",
    use: "Check the vapor-liquid equilibrium model first.",
    why: "A rate-based model inherits it: on the H2S stripper, changing the "
      + "thermodynamic model alone moved the prediction by orders of magnitude.",
    origin: "Taylor, Wilkinson and Kooijman (2010)",
  },
];

/** What each choice costs, each sentence with its origin. */
export const EQ_RB_COSTS: readonly { text: string; origin: string }[] = [
  {
    text: "An equilibrium-stage model needs one efficiency, and that number is the "
      + "uncertain part: three correlations disagree on one tray by more than the "
      + "measurement varies.",
    origin: "Example 3 of this chapter",
  },
  {
    text: "A rate-based model needs mass-transfer coefficients and an interfacial area "
      + "for the trays or packing, from correlations often developed on binary data in "
      + "small columns; on one column the rate-based model gave 5 ppm with valve trays "
      + "and the AIChE coefficients and 12 ppm with sieve trays and the Chan and Fair "
      + "coefficients.",
    origin: "Jakobsson et al. (2002); Taylor, Wilkinson and Kooijman (2010)",
  },
  {
    text: "What a rate-based model needs is the scarce part: design data for the trays or "
      + "packing, from which the transfer coefficients, areas and hold-ups come; "
      + "hydrodynamic and mass-transfer parameters; and physical properties such as "
      + "diffusion coefficients, viscosity and surface tension.  For reactive columns the "
      + "authors report the hydrodynamic and mass-transfer parameters to be badly lacking.",
    origin: "Taylor and Krishna (2000), cited from reading notes",
  },
  {
    text: "On a tray, the flow pattern assumed for the liquid alone raises the overall "
      + "transfer rate by up to about 20 %, plug flow against fully mixed.",
    origin: "Taylor and Kooijman (2014), cited from reading notes",
  },
  {
    text: "In one study of a reactive tray column, as a review reports it, an "
      + "equilibrium model with an efficiency agreed closely with the rate-based model "
      + "only when the tray efficiency could be predicted correctly.",
    origin: "Taylor and Krishna (2000), cited from reading notes",
  },
  {
    text: "The size of the problem, as one paper counts it for its own formulation: a "
      + "ten-stage column with three components is 70 equations on equilibrium stages "
      + "against 160 on nonequilibrium stages, and fifty stages with five components "
      + "are 550 against no fewer than 1 300; per stage, 2c + 1 variables against "
      + "5c + 1, for c components.  The authors call the difference considerable, but "
      + "a minor drawback once the sparse equations are solved as such.",
    origin: "Krishnamurthy and Taylor (1985), cited from reading notes",
  },
  {
    text: "On the two strippers, with 60 or more components, the authors found no "
      + "significant penalty in calculation speed, convergence or the availability of "
      + "properties, though a plug-flow tray model took three to five times longer "
      + "than a mixed one (about 50 s a run for the mixed one, on a 2010 laptop).",
    origin: "Taylor, Wilkinson and Kooijman (2010)",
  },
];

export const EQ_RB_LIMITS: readonly LessonLimit[] = [
  {
    id: "engine-lines",
    title: "Engine files read for this chapter.",
    body: "DistillationColumn.cpp: the key `murphreeEfficiency`, read by the Wang-Henke "
      + "method and by the simultaneous methods; the effective K-value; the recursion "
      + "that carries the efficiency in the simultaneous methods; the binary restriction "
      + "of the computed tray efficiency; the Fenske stages and the overall efficiency "
      + "of the total-reflux column.  TrayEfficiency.H: the three tray models and the "
      + "source of each equation.  RateBasedSegment.H, RateBasedKernel.cpp and RateBasedSegment.cpp: the "
      + "unknowns and equations of a segment and the published columns V, L, HOG, HG, "
      + "HL and m.  PackingDelft.cpp: the film heights of the transfer-unit bed.  "
      + "TransferUnits.H: H_OG and the HETP from the two film heights, for every packed bed.",
  },
  {
    id: "papers-opened",
    title: "Papers opened for this chapter.",
    body: "Four were opened and read for this page: Taylor, Wilkinson and Kooijman "
      + "(2010), Springer, van der Molen and Krishna (2002), Thiele and co-workers "
      + "(2006), and Jakobsson and co-workers (2002).  Four were not opened for this page "
      + "and are cited from notes of a separate reading: Pelkonen and co-workers "
      + "(2001), Krishnamurthy and Taylor (1985), Taylor and Krishna (2000), and "
      + "Taylor and Kooijman (2014); every place the page uses one of them marks it.  "
      + "The efficiency figures taken from Taylor, Wilkinson and Kooijman were "
      + "re-read in the paper's text; its abstract quotes other ranges "
      + "(heavy components 40 to 60 %, light 20 to 60 %) than its discussion of the predicted profiles does, so "
      + "the page quotes the discussion.",
  },
  {
    id: "hetp-source",
    title: "Source of the HETP relation.",
    body: "Seader, Henley and Roper (2016), section 7.6: lambda = mV/L (Eq. 7-80), "
      + "H_OG = H_G + lambda H_L (Eq. 7-86) and HETP = H_OG ln(lambda)/(lambda-1) "
      + "(Eq. 7-87), with Example 7.7 (lambda = 0.76, H_OG = 1.52 ft, HETP = 1.74 ft).",
  },
  {
    id: "no-rate-based",
    title: "Scope of the engine's rate-based model.",
    body: "The engine's rate-based column is a binary packed bed, at total reflux or "
      + "with one feed and two products; its "
      + "packed absorber (PackedAbsorber.H) is rate-based too, for gas-liquid "
      + "absorption and stripping in a packed bed.  "
      + "Statements about rate-based models of tray columns, of "
      + "three or more components are taken from the papers cited; a reaction in "
      + "the liquid is computed only in the packed absorber (packedAbsorber05, CO2 into "
      + "NaOH, and packedAbsorber08, a slower one shared between the film and the bulk).  Component efficiencies that differ within one mixture are "
      + "outside what the engine computes.",
  },
  {
    id: "easy-column",
    title: "Column of Examples 1 and 2.",
    body: "Benzene and toluene are near-ideal and binary, and the Wang-Henke method "
      + "assumes constant molar overflow.  The trace column's four numbers (30 stages, "
      + "feed on stage 20, reflux ratio 3, distillate 45 kmol/h) and the impurity targets "
      + "are the chapter's own choices; they describe no plant.  The bottom of that "
      + "column lies slightly above the declared range of toluene's {@vapour-pressure|vapor-pressure} fit, "
      + "which the engine announces in the run log.",
  },
  {
    id: "measured",
    title: "Measured tray efficiencies.",
    body: "The seven measured efficiencies of Example 3 are a transcription of "
      + "Yanagi and Sakata (1982): two runs tabulated in the paper and five read off one "
      + "of its figures.  They "
      + "were not re-read for this chapter.",
  },
  {
    id: "incomplete",
    title: "Completeness of the selection table.",
    body: "The table holds only what could be traced to a source opened for this page.  A "
      + "review often cited for these recommendations, Taylor, Krishna and Kooijman, "
      + "Real-world modeling of distillation (Chem. Eng. Prog., July 2003), could not be "
      + "opened and is not used.",
  },
  {
    id: "hetp-local",
    title: "Local HETP and per-component HETP.",
    body: "The relation HETP = H_OG ln(lambda)/(lambda-1) is exact for straight lines; "
      + "the page applies it to each of the bed's 100 segments, and the local HETP is "
      + "the page's arithmetic on columns the engine publishes.  The bed is one binary, "
      + "p-xylene and o-xylene at total reflux and 0.10 bar; the range of lambda in a bed "
      + "of another system is outside the example.  The relation for the components of a "
      + "mixture is the binary relation read one component at a time, unchecked by any "
      + "engine run.",
  },
  {
    id: "overall-relation",
    title: "Relation between the overall and the Murphree efficiency.",
    body: "The relation E_O = ln[1 + E_MV(lambda-1)]/ln(lambda) is attributed to Lewis; "
      + "its source was not opened for this chapter.  It was verified "
      + "numerically for straight lines.  It is stated for orientation and enters no "
      + "number of the examples.",
  },
  {
    id: "feed-column",
    title: "The packed column of Example 7.",
    body: "It is a designed case: one binary, one column, one published law for the rings. A second "
      + "published law gives a clearly better packing, and the page shows both. The number of stages "
      + "is a whole number in each section, and every stage is drawn on an equal share of the packed "
      + "height, a choice of the page.",
  },
  {
    id: "browser",
    title: "Engine runs of the chapter.",
    body: "The numbers of Example 7 are recorded native runs of the engine, five reflux ratios on a packed "
      + "bed and five on stages. Every other engine number is computed in the browser by the engine compiled "
      + "to WebAssembly, on five tutorial cases, with declared numbers changed only "
      + "where the chapter says so.",
  },
];

/** The problems at the foot of the chapter (DEV.md 4c C158); ids kept. */
export const EQ_RB_QUIZ: readonly QuizQuestion[] = [
  {
    id: "murphree", steps: [1],
    q: "What does the Murphree vapor efficiency of a tray measure?",
    options: [
      "The fraction of the feed that is vaporized",
      "The change of the vapor composition across the tray divided by the change that would bring it to equilibrium with the liquid leaving the tray",
      "The ratio of the reflux to the distillate",
      "The ratio of equilibrium stages to real trays of the column",
    ],
    correct: 1,
    hint: "The definition compares two differences of vapor mole fraction on one tray.",
    hintStep: 1,
    feedback: "E_MV = (y_j - y_j+1)/(y*_j - y_j+1), with y* in equilibrium with the "
      + "liquid leaving tray j.  The ratio of equilibrium stages to real trays is the "
      + "overall efficiency, a property of a section.",
  },
  {
    id: "trace-spec", steps: [2],
    q: "At a fixed number of trays, why does the same loss of efficiency change a ppm impurity by a larger factor than a per-cent impurity?",
    options: [
      "Each tray multiplies the remaining impurity by a factor, so the impurity depends exponentially on the number of effective stages, and a trace column has more of them",
      "The efficiency changes the feed composition",
      "Trace components depart from vapor-liquid equilibrium",
      "The efficiency acts only on the top tray",
    ],
    correct: 0,
    hint: "Compare the number of trays over which the efficiency acts in the two columns of Example 1.",
    hintStep: 2,
    feedback: "The impurity falls roughly geometrically from tray to tray.  A change of "
      + "the efficiency changes the exponent, and the effect grows with the number of "
      + "trays between the feed and the product.",
  },
  {
    id: "where-from", steps: [3],
    q: "From what does the engine compute the Murphree efficiency of a binary sieve tray at total reflux?",
    options: [
      "From the reflux ratio alone",
      "From the gas-film and liquid-film transfer units of the tray, combined with the stripping factor into a point efficiency, then corrected for liquid mixing and entrainment",
      "From the relative volatility alone",
      "From the measured overall efficiency of the column",
    ],
    correct: 1,
    hint: "The chain starts from two numbers of transfer units.",
    hintStep: 3,
    feedback: "1/N_OG = 1/N_G + lambda/N_L, E_OG = 1 - exp(-N_OG), then the Peclet "
      + "number of the liquid gives E_MV and the fractional entrainment lowers it.  "
      + "Three published correlations supply the film terms and give different values "
      + "for the same tray.",
  },
  {
    id: "limits-of-one-number", steps: [8],
    q: "Which result is outside an equilibrium-stage model with one efficiency?",
    options: [
      "A number of trays for a binary separation",
      "Different efficiencies for two components of the same mixture on the same tray",
      "The effect of the reflux ratio on the distillate purity",
      "The temperature profile of a binary column",
    ],
    correct: 1,
    hint: "The published comparisons report what the rate-based models computed per component.",
    hintStep: 8,
    feedback: "One efficiency is applied to every component.  In mixtures of three or "
      + "more components the component efficiencies differ and vary along the column; "
      + "the published rate-based studies compute them.",
  },
  {
    id: "hetp-times-stages", steps: [4],
    q: "A catalogue gives the HETP of a packing. Can one multiply it by the number of stages of the whole column to get the packed height?",
    options: [
      "Yes: the HETP is a property of the packing",
      "Only per section, with the HETP at the lambda of that section, and the heights of the distributors, the sump and the disengagement space are added",
      "Yes, if the column runs at total reflux",
      "No: the packed height comes only from the number of trays",
    ],
    correct: 1,
    hint: "Ask what changes between the rectifying and the stripping section, and which heights lie outside the packing.",
    hintStep: 4,
    feedback: "Z = N_t HETP holds for a section with one lambda. Lambda = mV/L differs between the "
      + "sections, so each has its own HETP, and the catalogue value was measured for a test "
      + "system. The internals that are not packing add their own height.",
  },
  {
    id: "hetp", steps: [4],
    q: "A packing has the same H_OG in two services, one with lambda = 0.5 and one with lambda = 2. How do the two HETP compare?",
    options: [
      "They are equal: the HETP is a property of the packing",
      "The HETP is larger at lambda = 0.5, since HETP = H_OG ln(lambda)/(lambda - 1) and the factor falls as lambda rises",
      "The HETP is larger at lambda = 2",
      "The HETP equals H_OG in both",
    ],
    correct: 1,
    hint: "Evaluate ln(lambda)/(lambda - 1) at the two values; Example 4 does it.",
    hintStep: 4,
    feedback: "The factor is ln(0.5)/(0.5 - 1) = 1.386 at lambda = 0.5 and "
      + "ln(2)/(2 - 1) = 0.693 at lambda = 2: the HETP differs by a factor of two at the "
      + "same H_OG.",
  },
  {
    id: "two-sections", steps: [7],
    q: "A packed column with a feed runs at a high reflux ratio. The height of a transfer unit is nearly the same above and below the feed. In which section does a stage take more height?",
    options: [
      "Below the feed, where the liquid flow is larger",
      "In both alike, since the packing is the same",
      "Above the feed, where lambda is below 1",
      "It depends only on the diameter of the column",
    ],
    correct: 2,
    hint: "Evaluate ln(lambda)/(lambda - 1) on both sides of lambda = 1.",
    hintStep: 7,
    feedback: "Above the feed the equilibrium line is flat, lambda is below 1 and a stage needs more than one "
      + "transfer unit. Below the feed lambda is above 1 and a stage needs less than one. In Example 7, at a reflux "
      + `ratio of ${HIGHEST.R}, a stage takes ${f(HIGHEST.packed.rectifying.HETP, 2)} m above and ${f(HIGHEST.packed.stripping.HETP, 2)} m below.`,
  },
];
