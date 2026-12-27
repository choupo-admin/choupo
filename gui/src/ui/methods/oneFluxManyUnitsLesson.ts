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
  oneFluxManyUnitsLesson — the text of the `one-flux-many-units` EduTool as a
  handbook chapter (DEV.md 4c C401; form C535): the interfacial flux as a
  coefficient times a driving force, the forms of the film coefficients and
  of Henry's-law constants, the overall coefficient from two films, a
  reaction in the liquid film, and the flux laws of the engine's own units.

  EVERY EQUATION WAS READ IN A FILED SOURCE, and each says where: Treybal
  (1980), Seader et al. (2016), Sander (2015), Taylor and Kooijman (2014) and
  Missen et al. (1999), with the equation numbers and printed pages.  Every
  number the page shows is its own arithmetic (gui/src/case/
  oneFluxManyUnits.ts); the engine is cited by source file where it forms one
  of these relations, and gui/tests/oneFluxManyUnits.test.ts holds each cited
  file to the expression this lesson claims for it.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's opening paragraph: its summary (handbook form). */
export const OFMU_OPENING = "The flux of a solute across a gas-liquid interface is written as a coefficient times a driving force, \\(N_\\mathrm{A} = k\\,\\Delta\\), and the coefficient takes the units of the driving force chosen: a difference of mole fractions (\\(k_y\\), \\(k_x\\), in mol/(m² s)), of molar concentrations (\\(k_c\\), \\(k_L\\), in m/s) or of partial pressures (\\(k_p\\), in mol/(m² s Pa)). The forms are related by the molar density of the phase and the total pressure, \\(k_y = k_c\\,P/(R\\,T) = k_p\\,P\\) and \\(k_x = k_L\\,c\\). In the two-film model the gas film and the liquid film are resistances in series with equilibrium at the interface; with a straight equilibrium line \\(y = m\\,x\\) they add to an overall coefficient, \\(1/K_y = 1/k_y + m/k_x\\), and the slope \\(m\\) is a Henry's-law constant in one of its several forms. A reaction in the liquid film multiplies the liquid coefficient by an enhancement factor \\(E\\), a function of the Hatta number. The chapter gives each relation with its units and validity, the notation of five sources, six worked examples and the flux laws of the engine's unit operations. The figure below is the two-film construction on the x-y diagram for SO₂ absorbed into water (Seader et al., Example 3.18).";

export const OFMU_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Two-film model of the interfacial flux",
    body: "The two-film model places the whole resistance to transfer between a gas and a liquid in two "
      + "stagnant films, one on each side of the interface, and takes the two phases to be in equilibrium at "
      + "the interface. At {@steady-state|steady state} the {@flux|flux} of the solute A through the gas film equals its flux through "
      + "the liquid film, N_A = k_y (y_b − y_i) = k_x (x_i − x_b) (Treybal, Eqs. 5.1-5.9, pp. 108-110). On "
      + "the x-y diagram the bulk compositions are one point, (x_b, y_b), and the interface is a point of the "
      + "equilibrium curve. Dividing the two expressions of the flux gives (y_b − y_i)/(x_b − x_i) = "
      + "−k_x/k_y: the interface is the intersection of the equilibrium curve with the line of slope −k_x/k_y "
      + "through the bulk point. Two further points of the curve serve the overall coefficients: x*, the "
      + "liquid in equilibrium with the bulk gas, and y*, the gas in equilibrium with the bulk liquid; "
      + "neither composition exists in the equipment. The figure draws these points for the absorption of SO₂ "
      + "into water at 50 °C and 2 atm, with the equilibrium curve, the film coefficients and the bulk "
      + "compositions of Seader et al., Example 3.18 (pp. 79-80). Its control multiplies the gas film "
      + "coefficient k_y; the interface, the flux and the two chords of the curve are recomputed for each "
      + "value.",
    formula: String.raw`N_\mathrm{A} = k_y\,(y_b - y_i) = k_x\,(x_i - x_b), \qquad y_i = y^\mathrm{eq}(x_i), \qquad \frac{y_b - y_i}{x_b - x_i} = -\frac{k_x}{k_y}`,
    where: [
      { sym: "N_\\mathrm{A}", means: "molar flux of the solute A across the interface", unit: "mol/(m2 s)" },
      { sym: "k_y", means: "gas film coefficient per mole-fraction difference", unit: "mol/(m2 s)" },
      { sym: "y_b", means: "mole fraction of A in the bulk gas" },
      { sym: "y_i", means: "mole fraction of A in the gas at the interface" },
      { sym: "k_x", means: "liquid film coefficient per mole-fraction difference", unit: "mol/(m2 s)" },
      { sym: "x_i", means: "mole fraction of A in the liquid at the interface" },
      { sym: "x_b", means: "mole fraction of A in the bulk liquid" },
      { sym: "y^\\mathrm{eq}", means: "equilibrium gas mole fraction over a liquid of given composition: the equilibrium curve" },
    ],
    defines: [
      { id: "two-film-model", name: "Two-film model",
        terms: ["two-film model", "two film model"] },
    ],
    note: "The interface is found by bisection on the two film equations and the fitted curve. The figure uses "
      + "the low-flux coefficients, as parts (a) and (b) of Seader's example do.",
  },
  {
    n: 2,
    title: "Film coefficients and their driving forces",
    defines: [
      { id: "mass-transfer-coefficient", name: "Mass-transfer coefficient",
        terms: ["mass-transfer coefficient", "mass-transfer coefficients", "film coefficient", "film coefficients"] },
    ],
    body: "The flux N_A, in moles per unit interfacial area and per unit time, is one quantity. A film "
      + "coefficient is that flux divided by a {@driving-force|driving force}, and the driving force is written as a "
      + "difference of mole fractions, of molar concentrations or of {@partial-pressure|partial pressures}. In the gas, N_A = k_y "
      + "Δy = k_c Δc = k_p Δp; in the liquid, N_A = k_x Δx = k_L Δc (Seader et al., Eqs. 3-180, 3-181, 3-193 "
      + "and Table 3.12, pp. 76-78; Treybal, Eqs. 3.3-3.6, p. 48). The coefficients are related by the factor "
      + "that converts one driving force into another: the gas molar density c_G for a concentration, the "
      + "total pressure P for a partial pressure, the total molar concentration of the liquid c for a liquid "
      + "concentration. The volumetric coefficient k a, per unit volume of contactor, is the coefficient "
      + "times the interfacial area per volume a; packed-bed correlations give k a, or k and a separately. "
      + "The coefficients of this section are the low-flux (equimolar) ones, the form a correlation measured "
      + "at small transfer rates gives (Taylor and Kooijman, Eq. 3.44 and its discussion, p. 111, where k has "
      + "the units of a velocity). The converter takes a coefficient in any form and unit, with the state "
      + "that fixes the factors, and returns every other form.",
    derivation: [
      { step: "The gas is ideal, so its molar density is c_G = P/(R T); a mole-fraction difference is a "
          + "concentration difference over c_G and, by Dalton's law, a partial-pressure difference over P:",
        eq: String.raw`\Delta y = \frac{\Delta c}{c_G} = \frac{\Delta p}{P}, \qquad c_G = \frac{P}{R\,T}` },
      { step: "The same N_A divided by the three driving forces gives Seader's Eq. 3-201 (Treybal's Table 3.1, p. 49, "
          + "writes the same chain for its equimolar coefficients):",
        eq: String.raw`k_y = k_c\,c_G = k_c\,\frac{P}{R\,T} = k_p\,P` },
      { step: "In the liquid a mole-fraction difference is a concentration difference over the total molar "
          + "concentration c = ρ_L/M_L (Seader Eq. 3-200):",
        eq: String.raw`k_x = k_L\,c = k_L\,\frac{\rho_L}{M_L}` },
      { step: "Per unit volume of contactor, every coefficient is multiplied by the interfacial area per volume:",
        eq: String.raw`N_\mathrm{A}\,a = (k_y\,a)\,\Delta y = (k_L\,a)\,\Delta c` },
    ],
    formula: String.raw`\begin{aligned} N_\mathrm{A} &= k_y\,\Delta y = k_c\,\Delta c = k_p\,\Delta p && \text{gas} \\ N_\mathrm{A} &= k_x\,\Delta x = k_L\,\Delta c && \text{liquid} \end{aligned}`,
    where: [
      { sym: "N_\\mathrm{A}", means: "molar flux of the solute A across the interface", unit: "mol/(m2 s)" },
      { sym: "k_y", means: "gas film coefficient per mole-fraction difference", unit: "mol/(m2 s)" },
      { sym: "k_c", means: "gas film coefficient per molar-concentration difference (a velocity)", unit: "m/s" },
      { sym: "k_p", means: "gas film coefficient per partial-pressure difference", unit: "mol/(m2 s Pa)" },
      { sym: "k_x", means: "liquid film coefficient per mole-fraction difference", unit: "mol/(m2 s)" },
      { sym: "k_L", means: "liquid film coefficient per molar-concentration difference (a velocity)", unit: "m/s" },
      { sym: "\\Delta y", means: "difference of the gas mole fraction of A across the gas film" },
      { sym: "\\Delta c", means: "difference of the molar concentration of A across the film", unit: "mol/m3" },
      { sym: "\\Delta p", means: "difference of the partial pressure of A across the gas film", unit: "Pa" },
      { sym: "\\Delta x", means: "difference of the liquid mole fraction of A across the liquid film" },
      { sym: "c_G", means: "molar density of the gas, P/(R T)", unit: "mol/m3" },
      { sym: "P", means: "total pressure", unit: "Pa" },
      { sym: "R", means: "molar gas constant, 8.314462618", unit: "J/(mol K)" },
      { sym: "T", means: "temperature", unit: "K" },
      { sym: "c", means: "total molar concentration of the liquid", unit: "mol/m3" },
      { sym: "\\rho_L", means: "liquid density", unit: "kg/m3" },
      { sym: "M_L", means: "molar mass of the liquid", unit: "kg/mol" },
      { sym: "a", means: "interfacial area per unit volume of contactor", unit: "m2/m3" },
    ],
    note: "Notation differs between sources and within one source. Seader writes k_c for the liquid coefficient "
      + "per concentration (Eq. 3-181) and k_c again for the gas one (Eq. 3-201); Treybal calls the liquid "
      + "one k_L; Missen calls the two films k_Ag (per pressure) and k_Al (per concentration). The table "
      + "after the converter lists the names by source. The driving force of a coefficient is read from the "
      + "equation that defines it, since the letter alone does not identify it.",
  },
  {
    n: 3,
    title: "Diffusion through a stagnant component",
    body: "In distillation the two components cross the interface in nearly equal and opposite amounts, and the "
      + "low-flux coefficient applies as it stands. In absorption the carrier gas B does not dissolve: only A "
      + "crosses, the total flux N_t equals N_A, and the flux of A is its diffusion flux plus the convective "
      + "term y_A N_t (Taylor and Kooijman, Eq. 3.8). The film model with B stagnant gives a logarithm (their "
      + "Eq. 3.82, p. 117). Written over the ordinary driving force, the logarithm is the low-flux "
      + "coefficient divided by the log mean of the mole fraction of B across the film, (y_B)_LM, the drift "
      + "factor. The coefficient for A through stagnant B is therefore k/(y_B)_LM. Seader writes it k′ (Eqs. "
      + "3-202, 3-203, p. 78); Treybal writes it k_y, and the F of his Table 3.1 is the coefficient without "
      + "the factor. The two books put the prime on opposite coefficients: in Treybal k′ is the equimolar one "
      + "(Eqs. 3.5, 3.6, p. 48); in Seader k′ is the one corrected for the stagnant film. This chapter writes "
      + "k^s for the stagnant film and no mark for the low-flux coefficient. For a dilute gas (y_B)_LM is "
      + "close to 1; at 8.5 % SO₂ the correction is 1/0.915 = 1.09 (Seader, Example 3.18 (c), p. 80).",
    derivation: [
      { step: "The flux of A is its diffusion flux plus its share of the total flux N_t (Taylor and Kooijman Eq. 3.8); "
          + "the low-flux coefficient k, a velocity, sets the diffusion flux (their Eq. 3.44):",
        eq: String.raw`N_\mathrm{A} = J_\mathrm{A} + y_\mathrm{A}\,N_t, \qquad J_\mathrm{A} = c_t\,k\,\Delta y` },
      { step: "If B does not cross (N_B = 0, so N_t = N_A), the film model gives Taylor and Kooijman's Eq. 3.82, here "
          + "with the bulk b and the interface i at the two faces of the gas film:",
        eq: String.raw`N_\mathrm{A} = c_t\,k\,\ln\frac{1 - y_{\mathrm{A},i}}{1 - y_{\mathrm{A},b}}` },
      { step: "Multiply and divide by y_A,b − y_A,i.  What multiplies the driving force is c k over the log mean of "
          + "1 − y_A, the mole fraction of B:",
        eq: String.raw`N_\mathrm{A} = \frac{c_t\,k}{y_\mathrm{B,LM}}\,(y_{\mathrm{A},b} - y_{\mathrm{A},i}), \qquad y_\mathrm{B,LM} = \frac{(1 - y_{\mathrm{A},i}) - (1 - y_{\mathrm{A},b})}{\ln\left[(1 - y_{\mathrm{A},i})/(1 - y_{\mathrm{A},b})\right]}` },
    ],
    formula: String.raw`k_y^\mathrm{s} = \frac{k_y}{y_\mathrm{B,LM}}, \qquad k_x^\mathrm{s} = \frac{k_x}{x_\mathrm{B,LM}}`,
    where: [
      { sym: "J_\\mathrm{A}", means: "diffusion flux of A, relative to the molar-average velocity", unit: "mol/(m2 s)" },
      { sym: "y_\\mathrm{A}", means: "mole fraction of A in the gas" },
      { sym: "N_t", means: "total molar flux, the sum over the components", unit: "mol/(m2 s)" },
      { sym: "c_t", means: "total molar density of the phase the film is in (c_G in the gas film)", unit: "mol/m3" },
      { sym: "k", means: "low-flux film coefficient as a velocity (Taylor and Kooijman's k)", unit: "m/s" },
      { sym: "y_{\\mathrm{A},b}", means: "mole fraction of A in the bulk gas" },
      { sym: "y_{\\mathrm{A},i}", means: "mole fraction of A in the gas at the interface" },
      { sym: "y_\\mathrm{B,LM}", means: "log mean of the mole fraction of B, 1 − y_A, across the gas film: the drift factor" },
      { sym: "k_y^\\mathrm{s}", means: "gas coefficient for A through stagnant B (Seader's k′_y; Treybal's k_y)", unit: "mol/(m2 s)" },
      { sym: "k_x^\\mathrm{s}", means: "liquid coefficient for A through stagnant B", unit: "mol/(m2 s)" },
      { sym: "x_\\mathrm{B,LM}", means: "log mean of the mole fraction of B across the liquid film" },
    ],
    note: "The engine differs from the textbook form here. Its rate-based segment "
      + "(src/unitOperations/distillation/RateBasedKernel.cpp) uses the low-flux coefficient and writes the "
      + "convective term explicitly, with the arithmetic mean of the compositions at the two faces of the "
      + "film, in the vapor film and in the liquid film: the split of the first line of the derivation. With "
      + "B stagnant that expression is the low-flux coefficient divided by the arithmetic mean of y_B, where "
      + "the film model gives the log mean; the two means differ by a term of second order in the composition "
      + "difference across the film. That segment applies no further high-flux correction.",
  },
  {
    n: 4,
    title: "Henry's law constants",
    defines: [
      { id: "henry-law", name: "Henry's law",
        terms: ["Henry's law", "Henry constant", "Henry's constant"] },
    ],
    body: "A Henry's-law constant relates the amounts of a dissolved gas in the gas phase and in the aqueous "
      + "phase at equilibrium, at infinite dilution. Sander's compilation sorts the variants into two types: "
      + "a solubility, aqueous over gas (H), and a volatility, gas over aqueous (K_H), its inverse; "
      + "\"statements like 'a large Henry's law constant' are meaningless unless the type is specified\" "
      + "(Sander, Sect. 2.1, p. 4401). Each type is written with a choice of composition variables, named by "
      + "the two superscripts of Sander's notation, numerator first: H^cp is a concentration over a pressure, "
      + "K_H^px a pressure over a mole fraction. The type of a dimensionless form cannot be read from its "
      + "unit (p. 4401). The books use their own letters: Seader's H_A is a solubility c/p in chapter 3 (Eq. "
      + "3-182, p. 76, with a footnote listing three other forms) and his H′ is a volatility p/c in chapter 6 "
      + "(Eq. 6-128, p. 181); Missen's H_A is a volatility p/c (Eq. 9.2-8, p. 241). The engine's Henry "
      + "records store p/x in Pa under the name H_xp (data/standards/parameters/Henry/README.md); in Sander's "
      + "notation that quantity is K_H^px, and Sander's own H^xp is its inverse, x/p. The engine reads the "
      + "stored value as a pressure and carries it in temperature with {@vant-hoff-equation|van 't Hoff}'s form "
      + "(src/thermo/henrysLaw/HenrysLaw.cpp), and divides it by the total pressure to obtain the {@k-value|K-value} of "
      + "the solute (src/thermo/ThermoPackage.cpp). The converter is preset to Sander's value for oxygen and "
      + "sets it beside the engine's oxygen record.",
    derivation: [
      { step: "Sander's definitions (Eqs. 1, 2, 4, 14, 15, 16, pp. 4401-4403); the volatilities are the inverses of "
          + "the solubilities:",
        eq: String.raw`H^{cp} = \frac{c_a}{p}, \quad H^{cc} = \frac{c_a}{c_g}, \quad H^{xp} = \frac{x}{p}, \quad K_\mathrm{H}^{pc} = \frac{1}{H^{cp}}, \quad K_\mathrm{H}^{px} = \frac{1}{H^{xp}}, \quad K_\mathrm{H}^{cc} = \frac{1}{H^{cc}}` },
      { step: "For an ideal gas c_g = p/(R T), which gives Sander's Eq. 3:",
        eq: String.raw`H^{cc} = H^{cp}\,R\,T` },
      { step: "For a dilute aqueous solution c_a ≈ x ρ_w/M_w (Eq. 5), which gives Eq. 6; the {@molality|molality} form follows "
          + "the same way, Eq. 11:",
        eq: String.raw`H^{xp} \approx \frac{M_w}{\rho_w}\,H^{cp}, \qquad H^{bp} \approx \frac{H^{cp}}{\rho_w}` },
      { step: "With Dalton's law y = p/P, the volatility per mole fraction is the slope of the equilibrium line in "
          + "y = m x; it is Seader's K-value K_A = y/x (Eq. 3-194, p. 78):",
        eq: String.raw`y = \frac{p}{P} = \frac{K_\mathrm{H}^{px}}{P}\,x = m\,x` },
      { step: "The temperature dependence the engine applies to the stored volatility, van 't Hoff's form with the "
          + "enthalpy of dissolution (src/thermo/henrysLaw/HenrysLaw.cpp; Sander Eq. 19 writes the same for a solubility, with the "
          + "opposite sign in the exponent):",
        eq: String.raw`K_\mathrm{H}^{px}(T) = K_\mathrm{ref}\,\exp\left[\frac{\Delta H_\mathrm{sol}}{R}\left(\frac{1}{T} - \frac{1}{T_\mathrm{ref}}\right)\right]` },
    ],
    formula: String.raw`m = \frac{K_\mathrm{H}^{px}}{P} = \frac{\rho_w}{M_w\,H^{cp}\,P}`,
    where: [
      { sym: "H^{cp}", means: "Henry solubility, aqueous concentration over partial pressure (Sander's H^cp)", unit: "mol/(m3 Pa)" },
      { sym: "H^{cc}", means: "dimensionless Henry solubility, aqueous over gas concentration" },
      { sym: "H^{xp}", means: "Henry solubility, aqueous mole fraction over partial pressure", unit: "1/Pa" },
      { sym: "H^{bp}", means: "Henry solubility, molality over partial pressure", unit: "mol/(kg Pa)" },
      { sym: "K_\\mathrm{H}^{pc}", means: "Henry volatility, partial pressure over aqueous concentration", unit: "Pa m3/mol" },
      { sym: "K_\\mathrm{H}^{px}", means: "Henry volatility, partial pressure over aqueous mole fraction (what the engine's records store)", unit: "Pa" },
      { sym: "K_\\mathrm{H}^{cc}", means: "dimensionless Henry volatility, gas over aqueous concentration" },
      { sym: "c_a", means: "concentration of the gas in the aqueous phase", unit: "mol/m3" },
      { sym: "c_g", means: "concentration of the gas in the gas phase", unit: "mol/m3" },
      { sym: "p", means: "partial pressure of the gas", unit: "Pa" },
      { sym: "x", means: "mole fraction of the gas in the liquid" },
      { sym: "y", means: "mole fraction of the gas in the gas phase" },
      { sym: "M_w", means: "molar mass of water", unit: "kg/mol" },
      { sym: "\\rho_w", means: "density of water", unit: "kg/m3" },
      { sym: "m", means: "slope of the equilibrium line y = m x (the K-value)" },
      { sym: "K_\\mathrm{ref}", means: "the stored volatility at the reference temperature (the record's H_ref)", unit: "Pa" },
      { sym: "\\Delta H_\\mathrm{sol}", means: "molar enthalpy of dissolution (negative when dissolving releases heat)", unit: "J/mol" },
      { sym: "T_\\mathrm{ref}", means: "reference temperature of the record, 298.15", unit: "K" },
    ],
    note: "The slope m of a sparingly soluble gas is large (oxygen at 1 atm: about 4×10⁴). Sander's conversion "
      + "factors (Tables 1-3, p. 4400) are printed for 298.15 K and ρ_w = 997 kg/m³, which are the "
      + "converter's defaults.",
  },
  {
    n: 5,
    title: "Overall coefficients",
    defines: [
      { id: "overall-mass-transfer-coefficient", name: "Overall mass-transfer coefficient",
        terms: ["overall mass-transfer coefficient", "overall mass-transfer coefficients",
          "overall mass transfer coefficient"] },
    ],
    body: "The interface compositions are not measurable, so a measured or designed flux is written on the bulk "
      + "compositions with an overall mass-transfer coefficient. The overall driving force uses a fictitious composition: "
      + "y*, the gas in equilibrium with the bulk liquid, or x*, the liquid in equilibrium with the bulk gas. "
      + "Treybal writes y_b − y* as the drop across the gas film plus the drop across the liquid film mapped "
      + "onto gas mole fractions by the slope of the equilibrium line; dividing by the flux gives resistances "
      + "that add (Eqs. 5.1-5.9, pp. 108-110). The shares of the total resistance (Eqs. 5.10, 5.11) identify "
      + "the controlling film: for a very soluble gas (small m) the resistance lies in the gas film; for a "
      + "sparingly soluble one (large m) it lies in the liquid film, and the overall coefficient is nearly "
      + "the liquid's (Treybal, Eqs. 5.12-5.15, pp. 110-111; Seader, Eqs. 3-188, 3-192). The same sum is "
      + "written with concentrations and a Henry solubility (Seader, Eqs. 3-187, 3-191), with partial "
      + "pressures and a volatility (Missen, Eqs. 9.2-13, 9.2-14, p. 241), and with velocity coefficients and "
      + "the ratio of the two molar densities (Taylor and Kooijman, Eq. 3.68, p. 115). The engine differs "
      + "from this textbook practice: its rate-based segment "
      + "(src/unitOperations/distillation/RateBasedKernel.cpp) forms no overall coefficient in its solution; "
      + "it solves both films with the interface compositions as unknowns and the interface in equilibrium. "
      + "The sum of resistances appears in that file as the first guess of the profile, 1/(1/β_V + m/β_L) on "
      + "the segment's own coefficients; in the limit mode kept for comparison with the {@transfer-unit|transfer-unit} bed, "
      + "where the interface equation is linearized about the bulk liquid with one slope m; and in the height "
      + "form H_OG = H_G + (m V/L) H_L, evaluated on every segment and published as the profile column HOG. "
      + "That column is a diagnostic: the liquid-film share (m V/L) H_L/H_OG is the share defined in this "
      + "section, and the solution does not use it.",
    derivation: [
      { step: "Steady state: the flux through the gas film equals the flux through the liquid film (Treybal Eq. 5.1):",
        eq: String.raw`N_\mathrm{A} = k_y\,(y_b - y_i) = k_x\,(x_i - x_b)` },
      { step: "Define the overall coefficient on the gas side with y*, the gas in equilibrium with the bulk liquid "
          + "(Eq. 5.4):",
        eq: String.raw`N_\mathrm{A} = K_y\,(y_b - y^{*})` },
      { step: "Split the overall difference at the interface; on a straight equilibrium line both pieces of the "
          + "liquid side scale with the one slope m (Eq. 5.5 with m′ = m):",
        eq: String.raw`y_b - y^{*} = (y_b - y_i) + (y_i - y^{*}) = (y_b - y_i) + m\,(x_i - x_b)` },
      { step: "Replace each difference by the flux over its coefficient and divide by N_A (Eqs. 5.7 and, on the "
          + "liquid side, 5.9):",
        eq: String.raw`\frac{1}{K_y} = \frac{1}{k_y} + \frac{m}{k_x}, \qquad \frac{1}{K_x} = \frac{1}{m\,k_y} + \frac{1}{k_x}, \qquad K_x = m\,K_y` },
      { step: "The same in concentrations, with a Henry solubility H^cp = c/p (Seader Eqs. 3-187 and 3-191):",
        eq: String.raw`\frac{1}{K_G} = \frac{1}{k_p} + \frac{1}{H^{cp}\,k_L}, \qquad \frac{1}{K_L} = \frac{H^{cp}}{k_p} + \frac{1}{k_L}` },
      { step: "And in velocity units, a binary at low flux (Taylor and Kooijman Eq. 3.68):",
        eq: String.raw`\frac{1}{K_\mathrm{OV}} = \frac{1}{k_V} + \frac{c_t^{V}}{c_t^{L}}\,\frac{m}{k_L}` },
    ],
    formula: String.raw`\frac{1/k_y}{1/K_y} + \frac{m/k_x}{1/K_y} = 1`,
    where: [
      { sym: "K_y", means: "overall coefficient on the gas side, per mole fraction", unit: "mol/(m2 s)" },
      { sym: "y^{*}", means: "gas mole fraction in equilibrium with the bulk liquid (fictitious)" },
      { sym: "K_x", means: "overall coefficient on the liquid side, per mole fraction", unit: "mol/(m2 s)" },
      { sym: "K_G", means: "overall coefficient per partial pressure (Seader's K_G)", unit: "mol/(m2 s Pa)" },
      { sym: "K_L", means: "overall coefficient per liquid concentration (Seader's K_L)", unit: "m/s" },
      { sym: "K_\\mathrm{OV}", means: "overall vapor-side coefficient in velocity units (Taylor and Kooijman)", unit: "m/s" },
      { sym: "k_V", means: "vapor film coefficient in velocity units (Taylor and Kooijman's k_V; this chapter's k_c)", unit: "m/s" },
      { sym: "c_t^{V}", means: "total molar density of the vapor (c_t^V; the superscript names the phase)", unit: "mol/m3" },
      { sym: "c_t^{L}", means: "total molar density of the liquid", unit: "mol/m3" },
    ],
    note: "\"Controlling\" in this chapter means a film with 90 % or more of the resistance; the threshold is the "
      + "chapter's own, and the sources state none. Treybal's caution on the films themselves (p. 113): the "
      + "individual coefficients come from correlations measured in other conditions, and interfacial "
      + "turbulence or surfactants can make the rates differ from what the sum predicts.",
  },
  {
    n: 6,
    title: "Overall coefficient on a curved equilibrium line",
    body: "The sum of resistances uses one slope for two different chords of the equilibrium curve: the chord "
      + "from the bulk-liquid point to the interface (Treybal's m′) and the chord from the interface to the "
      + "point in equilibrium with the bulk gas (his m″). On a straight line the two are equal. On a curved "
      + "line they are not, and an average overall coefficient \"will have meaning only when m′ = m″ = const, "
      + "in other words, for cases of straight-line equilibrium-distribution curves\" (Treybal, p. 114). "
      + "Seader's Example 3.18 (pp. 79-80) is worked on a measured curve: SO₂ into water at 50 °C and 2 atm, "
      + "fitted by y = 29.74 x + 6733 x² (his Eq. (1)). The table sets the exact flux, from the interface "
      + "solved on the curve at the gas coefficient chosen in the figure of the two-film model, beside three "
      + "overall coefficients built on three slopes: the average chord of Seader's part (a), the local slope "
      + "at x* of his part (b), and a straight Henry line through the origin at the dilute slope 29.74. At "
      + "Seader's coefficients the first two are within a percent of the exact flux: the liquid film holds "
      + "almost all the resistance, so the interface lies close to equilibrium with the bulk gas (x_i is "
      + "within 2 % of x*) and the slope at x* is nearly m″. The straight line is wrong by more than 80 %, "
      + "because it misplaces x*, one end of the driving force. With a weaker gas film the interface moves "
      + "along the curve and the three estimates separate.",
    derivation: [
      { step: "With the two chords kept apart, the gas-side and liquid-side overall coefficients are exact (Treybal "
          + "Eqs. 5.7, 5.9 and 5.18; Seader Eqs. 3-213 to 3-216 write m_x and m_y):",
        eq: String.raw`m' = \frac{y_i - y^{*}}{x_i - x_b}, \qquad m'' = \frac{y_b - y_i}{x^{*} - x_i}, \qquad \frac{1}{K_x} = \frac{1}{m''\,k_y} + \frac{1}{k_x}` },
      { step: "Seader's curve and its slope (Example 3.18, Eqs. (1) and (2)):",
        eq: String.raw`y = 29.74\,x + 6733\,x^2, \qquad \frac{\mathrm{d}y}{\mathrm{d}x} = 29.74 + 13466\,x` },
    ],
    formula: String.raw`N_\mathrm{A} = K_x\,(x^{*} - x_b), \qquad x^{*}: \; y_b = 29.74\,x^{*} + 6733\,(x^{*})^2`,
    where: [
      { sym: "m'", means: "slope of the chord from the bulk-liquid point to the interface (Treybal's m′)" },
      { sym: "m''", means: "slope of the chord from the interface to the point in equilibrium with the bulk gas (Treybal's m″)" },
      { sym: "x^{*}", means: "liquid mole fraction in equilibrium with the bulk gas (fictitious)" },
    ],
    note: "The table ignores the bulk-flow correction of the stagnant film, as Seader's parts (a) and (b) do; "
      + "his part (c) adds it and moves K_x from 9.69 to 9.71 kmol/(h m²).",
  },
  {
    n: 7,
    title: "Reaction in the liquid film",
    body: "If A reacts with a reagent B dissolved in the liquid, the reaction consumes A within the liquid "
      + "film, steepens the concentration gradient at the interface, and raises the flux above the physical "
      + "one. Missen et al. treat it on the {@two-film-model|two-film model} (Sect. 9.2.3, pp. 242-255). The enhancement factor "
      + "E is the flux with reaction over the flux the liquid film would carry without it at the same "
      + "interface concentration (Eq. 9.2-26). The Hatta number Ha is defined by Eq. 9.2-40 for a first-order "
      + "reaction and by Eq. 9.2-54 for a second-order one; its square is the ratio of the largest rate of "
      + "reaction in the film to the largest rate of transport through it (Eq. 9.2-55). Missen's criterion "
      + "(p. 253): with Ha above about 3 the reaction takes place in the liquid film only; below about 0.1 it "
      + "takes place in the bulk liquid, and the film carries A as if there were no reaction. For a "
      + "first-order or pseudo-first-order reaction (B in excess, at the same concentration everywhere) the "
      + "film equation has the exact solution E = Ha/tanh Ha (Eq. 9.2-49): E → 1 as Ha → 0 and E → Ha when Ha "
      + "is large. When the reaction is fast enough to exhaust B near the interface, the rate is set by the "
      + "diffusion of B toward A: the instantaneous limit E_i (Eq. 9.2-53). Between the two, for a "
      + "second-order reaction, van Krevelen and Hoftijzer's approximation is an implicit equation for E "
      + "(Eqs. 9.2-51 and 9.2-52), drawn by Missen as his Figure 9.8 and by Seader as his Figure 6.45 (p. "
      + "182); the page solves it by bisection and plots it. Seader adds the reaction to the resistances in "
      + "series by dividing the resistance of the liquid film by E (Eq. 6-130, p. 181). The chapter on {@reactive-absorption|reactive "
      + "absorption} follows this film through a whole packed tower.",
    derivation: [
      { step: "A balance on a slice of the liquid film, first-order reaction, in Missen's dimensionless form (Eq. "
          + "9.2-39), with λ the concentration of A over its interface value and z the distance from the interface "
          + "over the {@film-thickness|film thickness}:",
        eq: String.raw`\frac{\mathrm{d}^2\lambda}{\mathrm{d}z^2} = \mathrm{Ha}^2\,\lambda, \qquad \mathrm{Ha} = \delta_L\,\sqrt{\frac{k_1}{D_\mathrm{A}}} = \frac{\sqrt{D_\mathrm{A}\,k_1}}{k_L}, \qquad k_L = \frac{D_\mathrm{A}}{\delta_L}` },
      { step: "A consumed within the film (λ = 1 at the interface, 0 at the film's far side), Missen's Eq. 9.2-46:",
        eq: String.raw`\lambda = \frac{\sinh\left[\mathrm{Ha}\,(1 - z)\right]}{\sinh \mathrm{Ha}}` },
      { step: "The flux is the diffusion flux at the interface; over the physical flux k_L c_Ai it is E "
          + "(Eqs. 9.2-47 and 9.2-49):",
        eq: String.raw`N_\mathrm{A} = \frac{\mathrm{Ha}}{\tanh \mathrm{Ha}}\,k_L\,c_{\mathrm{A}i} = E\,k_L\,c_{\mathrm{A}i}` },
      { step: "With a gas film in series and a volatility H_A (Missen Eq. 9.2-48; Seader Eq. 6-130 without its "
          + "bulk-liquid term):",
        eq: String.raw`N_\mathrm{A} = \frac{p_\mathrm{A}}{\dfrac{1}{k_{\mathrm{A}g}} + \dfrac{H_\mathrm{A}}{E\,k_L}}` },
      { step: "A second-order reaction A + b B, first order in each: the Hatta number takes the bulk c_B (Eq. "
          + "9.2-54; Seader Eq. 6-131), the instantaneous limit is set by the diffusion of B (Eq. 9.2-53; Seader "
          + "Eq. 6-132), and van Krevelen and Hoftijzer's E lies between (Eqs. 9.2-51, 9.2-52):",
        eq: String.raw`\mathrm{Ha} = \frac{\sqrt{k_2\,D_\mathrm{A}\,c_\mathrm{B}}}{k_L}, \qquad E_i = 1 + \frac{D_\mathrm{B}\,c_\mathrm{B}}{D_\mathrm{A}\,b\,c_{\mathrm{A}i}}, \qquad E = \frac{\psi}{\tanh\psi}, \quad \psi = \mathrm{Ha}\left(\frac{E_i - E}{E_i - 1}\right)^{1/2}` },
    ],
    formula: String.raw`E = \frac{N_\mathrm{A}}{k_L\,c_{\mathrm{A}i}}, \qquad 1 \le E \le E_i`,
    where: [
      { sym: "\\lambda", means: "concentration of A in the liquid film over its interface value" },
      { sym: "z", means: "distance from the interface over the film thickness" },
      { sym: "\\mathrm{Ha}", means: "Hatta number" },
      { sym: "\\delta_L", means: "thickness of the liquid film (a model length, never measured)", unit: "m" },
      { sym: "k_1", means: "first-order (or pseudo-first-order, k_2 c_B) rate constant", unit: "1/s" },
      { sym: "D_\\mathrm{A}", means: "diffusivity of A in the liquid", unit: "m2/s" },
      { sym: "c_{\\mathrm{A}i}", means: "concentration of A in the liquid at the interface", unit: "mol/m3" },
      { sym: "E", means: "enhancement factor: the flux with reaction over the physical flux k_L c_Ai" },
      { sym: "p_\\mathrm{A}", means: "partial pressure of A in the bulk gas", unit: "Pa" },
      { sym: "k_{\\mathrm{A}g}", means: "gas film coefficient per partial pressure (Missen's k_Ag; this chapter's k_p)", unit: "mol/(m2 s Pa)" },
      { sym: "H_\\mathrm{A}", means: "Henry volatility p/c (Missen's H_A; Sander's K_H^pc)", unit: "Pa m3/mol" },
      { sym: "k_2", means: "second-order rate constant", unit: "m3/(mol s)" },
      { sym: "c_\\mathrm{B}", means: "concentration of the reagent B in the bulk liquid", unit: "mol/m3" },
      { sym: "E_i", means: "enhancement factor of an instantaneous reaction" },
      { sym: "D_\\mathrm{B}", means: "diffusivity of B in the liquid", unit: "m2/s" },
      { sym: "b", means: "moles of B consumed per mole of A" },
      { sym: "\\psi", means: "van Krevelen and Hoftijzer's modified Hatta number" },
    ],
    defines: [
      { id: "hatta-number", name: "Hatta number", terms: ["Hatta number", "Hatta"] },
      { id: "enhancement-factor", name: "Enhancement factor", terms: ["enhancement factor"] },
    ],
    note: "The film thickness δ_L is a model length and is not measured; k_L = D_A/δ_L is. The penetration and "
      + "surface-renewal models give other E(Ha) curves; the sources this chapter was written from do not "
      + "print them for a reacting film, so they are not drawn. Examples 5 and 6 are Missen's Example 9-6 "
      + "(pp. 253-255).",
  },
  {
    n: 8,
    title: "The reacting film with a finite bulk concentration",
    body: "The enhancement factor of the previous section holds for a liquid whose bulk carries none of the solute. "
      + "When the bulk holds the solute at a concentration c_b, the same film, with a first-order reaction at rate k′c, "
      + "has a general solution with two numbers, a = Ha coth Ha and b = Ha/sinh Ha, both functions of the "
      + "{@hatta-number|Hatta number} alone. The film of thickness δ = D_A/k_L, on the {@two-film-model|two-film model}, is "
      + "bounded by the interface concentration c_I on one side and by c_b on the other; the flux J_0 enters at the "
      + "interface and the flux J_δ leaves at the bulk edge, both counted positive toward the bulk. With a gas film in "
      + "series, c_I is itself an unknown, fixed by the equality of J_0 and the gas-film flux. The engine solves this "
      + "closed form in src/unitOperations/separation/packed/LinearReactiveFilm.cpp and prints it through the properties "
      + "operation reactiveFilm (src/propertyOps/ReactiveFilmBench.cpp); the Theory Guide section \"The linear reactive "
      + "liquid film\" writes it as implemented. With c_b = 0 the flux J_0 is k_L a c_I, which is the "
      + "E = Ha/tanh Ha of the previous section. With c_b > 0 the two fluxes differ: J_0 − J_δ = k_L (a − b)(c_I + c_b) "
      + "is the solute consumed in the film, and it grows with both concentrations. J_δ changes sign where b c_I = a c_b, "
      + "that is where c_b = c_I/cosh Ha, because b/a = 1/cosh Ha. Beyond that point the film consumes solute entering "
      + "from the bulk as well as from the interface, and J_δ is negative. At large Ha the ratio 1/cosh Ha is "
      + "small, so a bulk concentration that is a small fraction of c_I is enough to reverse it. The bench below runs the "
      + "engine's own case, reactiveFilm01_testB, in the browser: its table is the operation's output, its figures are "
      + "the sweep file the case writes, and the single control is the rate constant k′. At the case as shipped the "
      + "table is the case's test B, whose values are stored results of the case. The engine prints the two end "
      + "fluxes and not the concentration profile, so the page draws no profile; the profile follows from the "
      + "equation of the derivation, whose end gradients are those fluxes.",
    derivation: [
      { step: "The balance on a slice of the film, with ζ = z/δ and the two boundary values (Missen's Eq. 9.2-39 with a "
          + "nonzero far edge; the Theory Guide section gives it with the engine's names):",
        eq: String.raw`D_\mathrm{A}\,\frac{\mathrm{d}^2 c}{\mathrm{d}z^2} = k'\,c \;\Rightarrow\; \frac{\mathrm{d}^2 c}{\mathrm{d}\zeta^2} = \mathrm{Ha}^2\,c, \qquad c(0)=c_I,\; c(1)=c_b, \qquad \mathrm{Ha}=\frac{\sqrt{k'\,D_\mathrm{A}}}{k_L}` },
      { step: "Its solution; for c_b = 0 it is the profile of the previous section:",
        eq: String.raw`c(\zeta) = \frac{c_I\,\sinh\left[\mathrm{Ha}\,(1-\zeta)\right] + c_b\,\sinh\left(\mathrm{Ha}\,\zeta\right)}{\sinh \mathrm{Ha}}` },
      { step: "The fluxes are the gradients at the two edges, J = −D_A dC/dz, positive toward the bulk (the engine's lines "
          + "J0 = kL (a CI − b Cb) and Jdelta = kL (b CI − a Cb)):",
        eq: String.raw`J_0 = k_L\,(a\,c_I - b\,c_b), \qquad J_\delta = k_L\,(b\,c_I - a\,c_b), \qquad a=\frac{\mathrm{Ha}}{\tanh\mathrm{Ha}}, \quad b=\frac{\mathrm{Ha}}{\sinh\mathrm{Ha}}` },
      { step: "The gas film in series fixes the interface: k_G (c_G,b − m_c c_I) = J_0, with m_c = c_G^I/c_I:",
        eq: String.raw`c_I = \frac{k_G\,c_{G,b} + k_L\,b\,c_b}{k_G\,m_c + k_L\,a}` },
      { step: "The flux at the bulk edge vanishes where the film neither gives nor takes solute there; since b/a = 1/cosh Ha:",
        eq: String.raw`J_\delta = 0 \;\Leftrightarrow\; c_b = \frac{b}{a}\,c_I = \frac{c_I}{\cosh \mathrm{Ha}}, \qquad J_\delta < 0 \;\Leftrightarrow\; c_b > \frac{c_I}{\cosh \mathrm{Ha}}` },
    ],
    formula: String.raw`J_0 - J_\delta = k_L\,(a-b)\,(c_I + c_b), \qquad a - b = \mathrm{Ha}\,\tanh\frac{\mathrm{Ha}}{2}`,
    where: [
      { sym: "c", means: "concentration of the solute in the film", unit: "mol/m3" },
      { sym: "\\zeta", means: "distance from the interface over the film thickness" },
      { sym: "c_I", means: "concentration in the liquid at the interface, solved with the gas film", unit: "mol/m3" },
      { sym: "c_b", means: "concentration in the bulk liquid, at the far edge of the film", unit: "mol/m3" },
      { sym: "k'", means: "pseudo-first-order rate constant", unit: "1/s" },
      { sym: "a", means: "Ha coth Ha, the film number of the interface gradient" },
      { sym: "b", means: "Ha/sinh Ha, the film number that carries the far edge to the interface" },
      { sym: "J_0", means: "flux into the film at the interface, positive toward the bulk", unit: "mol/(m2 s)" },
      { sym: "J_\\delta", means: "flux out of the film at its bulk edge, positive toward the bulk", unit: "mol/(m2 s)" },
      { sym: "k_G", means: "gas film coefficient", unit: "m/s" },
      { sym: "m_c", means: "distribution ratio c_G/c_L at the interface" },
      { sym: "c_{G,b}", means: "concentration in the bulk gas", unit: "mol/m3" },
    ],
    note: "The film has a constant thickness, one reacting solute, a uniform pseudo-first-order rate constant, steady "
      + "state and an irreversible reaction, as in the previous section. The first sweep value at which J_δ is negative "
      + "is a grid point of 41 values of Ha for each c_b, not the exact crossing; the crossing satisfies "
      + "c_b = c_I/cosh Ha, in which c_I itself depends on Ha through the gas film. The knobs of the case are declared "
      + "bench values and not the properties of any liquid.",
  },
  {
    n: 9,
    title: "Flux laws of the engine's unit operations",
    body: "The engine computes none of the numbers of this chapter apart from those of the section on the reacting film "
      + "with a finite bulk concentration: each of the others is the page's arithmetic on the "
      + "relation printed beside it. Several of the engine's unit operations form a transfer rate as a "
      + "coefficient times a driving force, each with its own driving force and basis; the table lists them "
      + "with the source file of each. The rate-based packed segment (model rateBased) is one that "
      + "carries the two film coefficients of this chapter. It takes k_G and k_L from the packing correlation "
      + "as velocities in m/s and the effective area a_e in m²/m³ "
      + "(src/unitOperations/distillation/PackingRBF.cpp), multiplies each coefficient by the molar density "
      + "of its phase, c = ρ/M, which is the conversion to the mole-fraction form k_y = c_G k_c, then by a_e "
      + "and by the volume of the segment A_T Δz, and divides by a reference boil-up V_ref: β_V = c_G k_G a_e "
      + "A_T Δz/V_ref is k_y a times the volume of the segment, made dimensionless by V_ref, and β_L likewise "
      + "for the liquid (src/unitOperations/distillation/RateBasedSegment.cpp). The segment solves the two "
      + "films with the interface as an unknown, in equilibrium at the K-values of the interface, so its "
      + "solution needs no overall coefficient and is not restricted to a straight equilibrium line; only its "
      + "limit mode linearizes the interface about the bulk liquid with one slope. It has no reaction in the "
      + "film: the rate-based segment is a binary, at total reflux or with one feed, and the units absorber and stripper are {@equilibrium-stage|equilibrium "
      + "stages}. The unit packedAbsorber solves the two films along the bed, with a reaction in the liquid when the case declares one. The other units of the table keep the structure and change the driving "
      + "force: numbers of transfer units on a tray, an enthalpy difference in the cooling tower, a pressure "
      + "difference less the osmotic pressure difference across a membrane, a difference of loading in an "
      + "adsorbent particle. The Theory Guide section on the rate-based segment writes its film equations in "
      + "full.",
    derivation: [
      { step: "Rate-based packed segment (src/unitOperations/distillation/RateBasedSegment.cpp and src/unitOperations/distillation/RateBasedKernel.cpp): the coefficient of "
          + "the vapor film, and the two film equations of the light key, each a diffusive term plus the total "
          + "transfer rate times the arithmetic mean of the film's two face compositions; the rates are in units "
          + "of V_ref:",
        eq: String.raw`\beta_V = \frac{c_G\,k_G\,a_e\,A_T\,\Delta z}{V_\mathrm{ref}}, \qquad w = \beta_V\,(y_i - y_b) + \tfrac{1}{2}(y_i + y_b)\,w_t = \beta_L\,(x_b - x_i) + \tfrac{1}{2}(x_i + x_b)\,w_t` },
      { step: "Tray point efficiency (src/unitOperations/distillation/TrayEfficiency.cpp): the two films as numbers "
          + "of transfer units, summed with the ratio m G/L; this is the sum of resistances written in transfer units:",
        eq: String.raw`\frac{1}{N_\mathrm{OG}} = \frac{1}{N_G} + \frac{m\,G/L}{N_L}, \qquad E_\mathrm{OG} = 1 - \exp(-N_\mathrm{OG})` },
      { step: "Cooling tower (src/unitOperations/heatTransfer/CoolingTower.cpp): Merkel's enthalpy driving force, "
          + "with a {@lewis-number|Lewis number} of 1 and the water flow held constant, integrated by Simpson's rule on 200 "
          + "intervals along the {@operating-line|operating line} of the air:",
        eq: String.raw`\mathrm{Me} = \frac{K_h\,a\,V_p}{L_w} = c_{pL}\int_{T_\mathrm{out}}^{T_\mathrm{in}} \frac{\mathrm{d}T_w}{h^{*}(T_w) - h(T_w)}` },
      { step: "Spiral-wound membrane, solution-diffusion "
          + "(src/unitOperations/membrane/transport/SolutionDiffusion.cpp): water on a pressure driving force, "
          + "with the osmotic pressure difference taken between the membrane wall and the permeate, and each "
          + "solute on the concentration difference between the same two points. The feed-side film enters "
          + "through the wall concentration, which the film model with its convective term places above the bulk "
          + "by the factor exp(J_w/k) before the solute passage is counted; it is not added as a resistance in "
          + "series:",
        eq: String.raw`J_w = A_w\,(\Delta P - \Delta\pi), \qquad J_s = B_s\,(c_m - c_p)` },
      { step: "Fixed-bed adsorber (src/unitOperations/batch/FixedBedAdsorber.cpp, basis solidFilm): a linear "
          + "driving force on the loading. Its constant is declared, or built as three resistances in series, "
          + "external film, macropore and micropore (src/unitOperations/batch/BedTransportCorrelations.cpp; the "
          + "factor 15 is Glueckauf's, as that file cites it):",
        eq: String.raw`\frac{\mathrm{d}q}{\mathrm{d}t} = k_\mathrm{LDF}\,(q^{*} - q), \qquad \frac{1}{k_\mathrm{LDF}} = \frac{K_p\,R_p}{3\,k_f} + \frac{K_p\,R_p^2}{15\,\varepsilon_p\,D_p} + \frac{r_c^2}{15\,D_c}` },
    ],
    formula: String.raw`\text{transfer rate} = \text{coefficient} \times \text{driving force}`,
    where: [
      { sym: "\\beta_V", means: "vapor-film coefficient of a segment, k_y a times the segment's volume over V_ref" },
      { sym: "k_G", means: "gas film coefficient of the packing correlation, a velocity (this chapter's k_c)", unit: "m/s" },
      { sym: "a_e", means: "{@effective-interfacial-area|effective interfacial area} per volume of packing", unit: "m2/m3" },
      { sym: "A_T", means: "cross-section of the column", unit: "m2" },
      { sym: "\\Delta z", means: "height of a segment", unit: "m" },
      { sym: "V_\\mathrm{ref}", means: "reference boil-up that makes the segment's rates dimensionless", unit: "kmol/s" },
      { sym: "w", means: "transfer rate of the light key from the liquid to the vapor in a segment, over V_ref" },
      { sym: "\\beta_L", means: "liquid-film coefficient of a segment, k_x a times the segment's volume over V_ref" },
      { sym: "w_t", means: "total transfer rate in a segment, over V_ref" },
      { sym: "N_\\mathrm{OG}", means: "overall number of gas-phase transfer units of a tray" },
      { sym: "N_G", means: "number of gas-film transfer units" },
      { sym: "G", means: "molar flow of the gas", unit: "mol/s" },
      { sym: "L", means: "molar flow of the liquid", unit: "mol/s" },
      { sym: "N_L", means: "number of liquid-film transfer units" },
      { sym: "E_\\mathrm{OG}", means: "point efficiency of a tray" },
      { sym: "\\mathrm{Me}", means: "Merkel number of a cooling tower" },
      { sym: "K_h", means: "mass-transfer coefficient of the tower on the humidity difference (the K of the engine's KaV/L)", unit: "kg/(m2 s)" },
      { sym: "V_p", means: "volume of the tower packing", unit: "m3" },
      { sym: "L_w", means: "mass flow of water through the tower", unit: "kg/s" },
      { sym: "c_{pL}", means: "specific heat capacity of liquid water", unit: "J/(kg K)" },
      { sym: "T_\\mathrm{out}", means: "temperature of the water leaving the tower", unit: "K" },
      { sym: "T_\\mathrm{in}", means: "temperature of the water entering the tower", unit: "K" },
      { sym: "T_w", means: "water temperature along the tower", unit: "K" },
      { sym: "h^{*}", means: "specific enthalpy of saturated air at the water temperature, per kilogram of dry air", unit: "J/kg dry air" },
      { sym: "h", means: "specific enthalpy of the bulk air on the operating line, per kilogram of dry air", unit: "J/kg dry air" },
      { sym: "J_w", means: "volumetric water flux through the membrane", unit: "m/s" },
      { sym: "A_w", means: "water permeability of the membrane", unit: "m/(s Pa)" },
      { sym: "\\Delta P", means: "pressure difference across the membrane", unit: "Pa" },
      { sym: "\\Delta\\pi", means: "osmotic pressure difference between the membrane wall and the permeate", unit: "Pa" },
      { sym: "J_s", means: "molar flux of a solute through the membrane", unit: "mol/(m2 s)" },
      { sym: "B_s", means: "solute permeability of the membrane", unit: "m/s" },
      { sym: "c_m", means: "solute concentration at the membrane wall, feed side", unit: "mol/m3" },
      { sym: "c_p", means: "solute concentration in the permeate", unit: "mol/m3" },
      { sym: "q", means: "loading of the adsorbent" },
      { sym: "t", means: "time", unit: "s" },
      { sym: "k_\\mathrm{LDF}", means: "{@linear-driving-force|linear-driving-force} constant", unit: "1/s" },
      { sym: "q^{*}", means: "loading in equilibrium with the local fluid" },
      { sym: "K_p", means: "dimensionless equilibrium slope of the particle (the engine's K)" },
      { sym: "R_p", means: "particle radius", unit: "m" },
      { sym: "k_f", means: "external film coefficient of the particle", unit: "m/s" },
      { sym: "\\varepsilon_p", means: "particle (macropore) porosity" },
      { sym: "D_p", means: "pore diffusivity (the engine's Dp)", unit: "m2/s" },
      { sym: "r_c", means: "crystal (micropore) radius", unit: "m" },
      { sym: "D_c", means: "micropore diffusivity; the engine takes the group D_c/r_c² in 1/s", unit: "m2/s" },
    ],
    leadsTo: {
      tool: "equilibrium-or-rate-based", toolLabel: "Equilibrium-stage and rate-based column models",
      stepTitle: "Murphree vapor efficiency",
      body: "The two films summed over a column: the conditions under which one efficiency per tray is sufficient, "
        + "and those under which the film coefficients enter the column model itself.",
    },
  },
];

/** WHERE THE ENGINE FORMS A FLUX: one row per unit operation, each read in the
 *  source file it names (gui/tests/oneFluxManyUnits.test.ts holds the expressions). */
export interface FluxHome {
  unit: string;
  drivingForce: string;
  coefficient: string;
  relation: string;
  file: string;
}

export const FLUX_HOMES: readonly FluxHome[] = [
  {
    unit: "packed segment, model rateBased",
    drivingForce: "mole-fraction difference across each film: y_i − y_b in the vapor, x_b − x_i in the liquid",
    coefficient: "β_V, β_L, dimensionless: c k a_e A_T Δz/V_ref, from k_G and k_L in m/s and a_e in m²/m³",
    relation: "w = β Δ + (arithmetic mean composition) w_t in each film; interface in equilibrium, y_i = K x_i",
    file: "src/unitOperations/distillation/PackingRBF.cpp; src/unitOperations/distillation/RateBasedSegment.cpp; src/unitOperations/distillation/RateBasedKernel.cpp",
  },
  {
    unit: "tray, point efficiency",
    drivingForce: "gas mole fraction, counted in transfer units",
    coefficient: "N_G, N_L, dimensionless numbers of transfer units",
    relation: "1/N_OG = 1/N_G + (m G/L)/N_L; E_OG = 1 − exp(−N_OG)",
    file: "src/unitOperations/distillation/TrayEfficiency.cpp",
  },
  {
    unit: "cooling tower, Merkel",
    drivingForce: "enthalpy of saturated air at the water temperature less the enthalpy of the bulk air",
    coefficient: "Me = K a V/L, dimensionless",
    relation: "Me = c_pL ∫ dT/(h* − h), Simpson's rule on 200 intervals; Lewis number 1, water flow constant",
    file: "src/unitOperations/heatTransfer/CoolingTower.cpp",
  },
  {
    unit: "spiral-wound membrane, solution-diffusion",
    drivingForce: "water: ΔP − Δπ, in Pa, wall to permeate; solute: c_m − c_p",
    coefficient: "A_w in m/(s Pa); B_s in m/s; the feed-side film coefficient k in m/s inside exp(J_w/k)",
    relation: "J_w = A_w (ΔP − Δπ); J_s = B_s (c_m − c_p); c_p = B_s c_m/(J_w + B_s)",
    file: "src/unitOperations/membrane/transport/SolutionDiffusion.cpp",
  },
  {
    unit: "fixed-bed adsorber, basis solidFilm",
    drivingForce: "loading: q* − q",
    coefficient: "k_LDF in 1/s",
    relation: "dq/dt = k_LDF (q* − q); 1/k_LDF = K R_p/(3 k_f) + K R_p²/(15 ε_p D_p) + r_c²/(15 D_c)",
    file: "src/unitOperations/batch/FixedBedAdsorber.cpp; src/unitOperations/batch/BedTransportCorrelations.cpp",
  },
];

/** WHO CALLS WHAT: one row per quantity, one column per source, each cell read
 *  at the equation it names.  "—" means the source does not write that form. */
export interface NotationRow {
  quantity: string;
  page: string;
  treybal: string;
  seader: string;
  missen: string;
  taylorKooijman: string;
  choupo: string;
}

export const NOTATION_ROWS: readonly NotationRow[] = [
  {
    quantity: "gas film, per partial pressure",
    page: "k_p", treybal: "k_G (A through stagnant B), k′_G (equimolar); Eqs. 3.3, 3.5",
    seader: "k_p (Eq. 3-180, Table 3.12); k_G in Eq. 6-128",
    missen: "k_Ag (Eq. 9.2-3)", taylorKooijman: "—", choupo: "—",
  },
  {
    quantity: "gas film, per mole fraction",
    page: "k_y", treybal: "k_y (stagnant B), k′_y (equimolar) = F; Eqs. 3.3, 3.5, Table 3.1",
    seader: "k_y (equimolar), k′_y (stagnant B); Eqs. 3-193, 3-203",
    missen: "—", taylorKooijman: "c_t k (Eq. 3.44)",
    choupo: "c_G k_G, inside β_V (RateBasedSegment.cpp)",
  },
  {
    quantity: "gas film, per concentration (m/s)",
    page: "k_c", treybal: "k_c (stagnant B), k′_c (equimolar); Eqs. 3.3, 3.5",
    seader: "k_c, or (k_c)_g (Eq. 3-201); k_G in Table 3.12's last line",
    missen: "—", taylorKooijman: "k, k_V (Eqs. 3.44, 3.68)",
    choupo: "k_G (PackingRBF.cpp)",
  },
  {
    quantity: "liquid film, per concentration (m/s)",
    page: "k_L", treybal: "k_L (stagnant B), k′_L (equimolar); Eqs. 3.4, 3.6",
    seader: "k_c (Eq. 3-181); k_L in Table 3.12's last line",
    missen: "k_Al (Eq. 9.2-6)", taylorKooijman: "k, k_L (Eqs. 3.44, 3.68)",
    choupo: "k_L (PackingRBF.cpp)",
  },
  {
    quantity: "liquid film, per mole fraction",
    page: "k_x", treybal: "k_x (stagnant B), k′_x (equimolar) = F; Eqs. 3.4, 3.6, Table 3.1",
    seader: "k_x (equimolar), k′_x (stagnant B); Eqs. 3-193, 3-202",
    missen: "—", taylorKooijman: "c_t k (Eq. 3.44)",
    choupo: "c_L k_L, inside β_L (RateBasedSegment.cpp)",
  },
  {
    quantity: "Henry's-law constant",
    page: "Sander's seven names", treybal: "m, the equilibrium slope dy*/dx (chapter 8 notation, p. 334)",
    seader: "H_A = c/p (Eq. 3-182); H′ = p/c (Eq. 6-128); K_A = y/x (Eq. 3-194)",
    missen: "H_A = p/c (Eq. 9.2-8)", taylorKooijman: "K = y/x, M = dy*/dx (Eqs. 3.58, 3.59)",
    choupo: "H_ref = p/x in Pa, called H_xp (HenrysLaw.cpp); Sander's K_H^px",
  },
  {
    quantity: "what a prime means",
    page: "no prime; k^s for the stagnant film",
    treybal: "equimolar counter-diffusion (Eqs. 3.5, 3.6)",
    seader: "diffusion through stagnant B (Eqs. 3-202, 3-203)",
    missen: "—", taylorKooijman: "• marks a finite-flux coefficient (Eq. 3.45)", choupo: "—",
  },
];

export const OFMU_LIMITS: readonly LessonLimit[] = [
  {
    id: "binary-film",
    title: "One transferring solute",
    body: "Every relation of the chapter is for one transferring solute through a film (a binary, or a solute and a "
      + "carrier).  Multicomponent films need matrices of coefficients (Taylor and Kooijman, Sect. 3.5.2), which "
      + "the chapter does not treat.",
  },
  {
    id: "low-flux",
    title: "Low-flux coefficients",
    body: "The coefficients are the low-flux ones, corrected only for the stagnant film.  The general finite-flux "
      + "correction of the film model (Taylor and Kooijman Eq. 3.78) is not applied anywhere.",
  },
  {
    id: "dilute-henry",
    title: "Dilute solutions and an ideal gas",
    body: "The conversions between Henry variants use Sander's dilute approximations (his Eqs. 5, 6, 10, 11) and an "
      + "ideal gas (Eq. 3).  A gas that dissociates or reacts in water (ammonia, SO₂, CO₂) has an effective solubility "
      + "that depends on the {@ph|pH}; the chapter uses the physical constant only.",
  },
  {
    id: "film-reaction",
    title: "Film model of a reacting liquid",
    body: "E(Ha) is the film-model result, irreversible reaction, isothermal film.  Reversible reactions, the heat "
      + "of reaction at the interface, the penetration and surface-renewal versions of E, and the reaction of a "
      + "dissolved gas in the bulk (Missen's Sect. 9.2.3.2) are named and not computed.",
  },
  {
    id: "not-engine",
    title: "Origin of the numbers",
    body: "The engine computes no number of this chapter apart from those of the section on the reacting film with a "
      + "finite bulk concentration, whose table and curves are a run of its case reactiveFilm01_testB; every other number "
      + "is the page's arithmetic.  The engine's "
      + "rate-based segment uses the forms of the film coefficients in the files cited; it has no reaction in a film "
      + "and forms no overall coefficient in its solution.  The relations of the other unit operations are quoted "
      + "from their source files and are not evaluated here.",
  },
];

/** The chapter's problems, optional and last (DEV.md 4c C158; ids kept). */
export const OFMU_QUIZ: readonly QuizQuestion[] = [
  {
    id: "drift-factor", steps: [3],
    q: "In absorption only the solute crosses the gas film and the carrier gas stands still.  How does the coefficient for the solute change from the low-flux coefficient k?",
    options: [
      "It is multiplied by the log-mean mole fraction of the carrier",
      "It does not change: the low-flux coefficient already includes the bulk flow",
      "It is divided by the log-mean mole fraction of the carrier, a correction close to 1 for a dilute gas",
      "It is replaced by the Henry constant",
    ],
    correct: 2,
    feedback: "The flux of the solute includes the convective term of the total flux it sets up, so the coefficient becomes k divided by the log mean of y_B across the film.  For a dilute gas that factor is near 1 and the correction is small.",
  },
  {
    id: "henry-type", steps: [4],
    q: "A source quotes 'a large Henry's law constant' for a gas without saying more.  What must be stated for the statement to mean anything?",
    options: [
      "Only the temperature",
      "Whether it is a solubility (aqueous over gas) or a volatility (gas over aqueous), and in which composition variables",
      "Nothing: a larger constant always means a more soluble gas",
      "The molar mass of the gas",
    ],
    correct: 1,
    feedback: "Henry's constants come in two inverse types, a solubility and a volatility, each with its own choice of composition variables.  The same word 'large' means opposite things for the two, so the type must be stated.",
  },
  {
    id: "overall-straight", steps: [5, 6],
    q: "When does a single average overall coefficient stay meaningful along a whole absorber?",
    options: [
      "Whenever both film coefficients are known",
      "Whenever the gas is dilute, whatever the equilibrium curve",
      "Whenever the two films carry equal resistance",
      "Only when the equilibrium line is straight, so one slope serves both chords of the curve",
    ],
    correct: 3,
    feedback: "The sum of resistances uses one slope m for two different chords of the equilibrium curve.  On a straight line they are equal; on a curved line they are not, and the average coefficient loses its meaning.",
  },
  {
    id: "hatta", steps: [7],
    q: "A reaction consumes the solute inside the liquid film and the Hatta number is large.  Where does the reaction take place, and how does the flux compare with physical absorption?",
    options: [
      "The reaction occurs in the liquid film and the flux rises above the physical-absorption flux",
      "The reaction occurs only in the bulk liquid and the flux is unchanged",
      "The reaction slows transfer, so the enhancement factor is below 1",
      "The reaction no longer matters, because the gas film then controls",
    ],
    correct: 0,
    feedback: "The square of the Hatta number is the ratio of the largest rate of reaction in the film to the largest rate of transport through it.  When it is large the reaction is confined to the film, the gradient at the interface stays steep, and the enhancement factor exceeds 1.",
  },  {
    id: "bulk-flux-sign", steps: [8],
    q: "In a reacting liquid film with a finite bulk concentration, the flux at the bulk edge J_δ is negative.  What does that say?",
    options: [
      "The solute crosses the bulk edge into the film, which consumes it as well as the solute entering at the interface",
      "The solute is produced in the film",
      "The film is not reacting, since the flux has reversed",
      "The interface is at equilibrium with the bulk gas",
    ],
    correct: 0,
    feedback: "J_δ is counted positive toward the bulk. A negative value means the bulk concentration exceeds c_I/cosh Ha, so the film's own consumption draws solute from the bulk edge too; the solute consumed in the film is J_0 − J_δ, which is then larger than J_0 alone.",
  },

];
