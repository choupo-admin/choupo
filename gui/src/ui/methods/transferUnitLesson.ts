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
  transferUnitLesson -- the chapter "Height of a packed column: transfer
  units" (tool `transfer-unit`; DEV.md 4c C222, handbook form C535), as DATA
  so that tests/transferUnit.test.ts can recompute what it states.

  THE CHAPTER.  The differential balance on a slice of packing; the overall
  gas-phase number of transfer units N_OG and height of a transfer unit
  H_OG, Z = H_OG N_OG; the film coefficients and their addition into the
  overall one (H_OG = H_G + lambda H_L); the log-mean driving force and
  Colburn's closed form for straight lines; the minimum liquid rate (the
  pole at A = R); HETP and its relation to H_OG; and where the engine's
  packed column takes its coefficients.  Each relation is stated as the
  engine evaluates it, read in:
    src/unitOperations/distillation/PackingRBF.cpp, PackingDelft.cpp
      (H_G = u_Gs/(k_G a_e), H_L = u_Ls/(k_L a_e), H_OG = H_G + lambda H_L,
      the point HETP = H_OG ln(lambda)/(lambda - 1));
    src/unitOperations/distillation/RateBasedSegment.{H,cpp}
      (`model rateBased;`: the films solved with the interface as unknowns;
      lambda = m v/l with m the slope of y*(x) by a central difference at the
      segment's bulk liquid; the columns HOG, HG, HL, m, V, L published after
      convergence; the KPI HETP = bed height / Fenske stages);
    src/unitOperations/distillation/DistillationColumn.cpp
      (`model totalReflux;` with `packing {}`: dy/dz = (y*(x = y) - y)/H_OG,
      KPI HETP and HETP_local_mean);
    src/unitOperations/separation/Absorber.H (stages by the Kremser method).

  SOURCES, each read in the filed text before it was written here:
    * Chilton, T. H. and Colburn, A. P. (1935), Ind. Eng. Chem. 27(3),
      255-260, doi 10.1021/ie50303a004 (record read on Crossref; the paper
      itself is not in the literature folder, so no equation of it is quoted).
    * Treybal, Mass-Transfer Operations, 3rd ed. (1980), read in
      ~/Choupo-Literature/Books/treybal-mass-transfer-operations-3ed.pdf:
      Eq. (8.24) the height of a gas transfer unit and the sentence after
      Eq. (8.25) ("the ratio G/F_G a = H_tG is very much more constant than
      either G or F_G a"), Eq. (8.37) H_tOG = G/(F_OG a), Eq. (8.50)
      the number of transfer units for a dilute absorber with Henry's law.
  The HETP relation and the log-mean form are DERIVED on the page from the
  definition, Eq. (8.50) and the Kremser stage count, not quoted from a book.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** The chapter's opening paragraph: its summary. */
export const TRANSFER_UNIT_OPENING =
  "The height \\(Z\\) of a packed column in countercurrent gas-liquid contact is the "
  + "product of the height of an overall gas-phase transfer unit, "
  + "\\(H_{OG} = G/(K_y a)\\) in m, and the number of overall gas-phase transfer units, "
  + "\\(N_{OG} = \\int \\mathrm{d}y/(y - y^*)\\), dimensionless: \\(Z = H_{OG} N_{OG}\\). "
  + "\\(N_{OG}\\) depends on the equilibrium and operating lines only; for straight lines "
  + "it is Colburn's function of the recovery \\(R\\) and the absorption factor "
  + "\\(A = L/(mG)\\), drawn below, which diverges at \\(A = R\\). \\(H_{OG}\\) adds the "
  + "two film resistances, \\(H_{OG} = H_G + \\lambda H_L\\), and gives the height "
  + "equivalent to a theoretical plate, \\(\\mathrm{HETP} = H_{OG}\\ln\\lambda/(\\lambda - 1)\\). "
  + "The engine's packed column takes the film coefficients and the interfacial area from "
  + "a packing correlation, segment by segment.";

export const TRANSFER_UNIT_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Differential balance and the transfer unit",
    defines: [
      { id: "transfer-unit", name: "Transfer unit",
        terms: ["transfer unit", "transfer units", "H_OG", "N_OG"] },
    ],
    body: "In a slice \\(\\mathrm{d}z\\) of packing the gas loses solute to the liquid at "
      + "the overall rate \\(K_y a\\,(y - y^*)\\) per unit volume of bed, with the driving "
      + "force written in gas-phase mole fractions.  Separating the variables of that "
      + "balance and integrating over the bed gives the packed height as the product of "
      + "a length and a dimensionless integral.  The integral, the number of overall "
      + "gas-phase transfer units \\(N_{OG}\\), is the change of gas composition divided "
      + "by the mean {@driving-force|driving force}; it is fixed by the equilibrium line and the {@operating-line|operating "
      + "line}.  The length, the height of an overall gas-phase transfer unit "
      + "\\(H_{OG} = G/(K_y a)\\), is the packed height over which the gas composition "
      + "changes by one mean driving force; it is fixed by the packing, the flows and the "
      + "physical properties.  Validity: dilute solute (the factor \\((1 - y)_M\\) of the "
      + "concentrated form is taken as 1), constant molar {@flux|fluxes} \\(G\\) and \\(L\\), plug "
      + "flow of both phases, and \\(H_{OG}\\) constant over the bed; where \\(H_{OG}\\) "
      + "varies the height is the integral of \\(H_{OG}\\,\\mathrm{d}y/(y - y^*)\\).  The "
      + "figure above evaluates the product for a dilute absorber with straight lines; "
      + "its three controls are the {@recovery|recovery}, the {@absorption-factor|absorption factor} and \\(H_{OG}\\).",
    derivation: [
      { step: "Solute balance on the gas in a slice dz: what the gas loses is what "
          + "crosses the interface, at the overall rate K_y a (y - y*) per unit volume.",
        eq: String.raw`-G\,\mathrm{d}y = K_y a\,(y - y^*)\,\mathrm{d}z` },
      { step: "The group that multiplies the driving force defines the height of an "
          + "overall gas-phase transfer unit (Treybal Eq. 8.37).",
        eq: String.raw`H_{OG} = \frac{G}{K_y a}` },
      { step: "Separate the variables and integrate over the bed.  The integral holds "
          + "the two lines only and is the number of transfer units.",
        eq: String.raw`Z = H_{OG}\int_{y_\mathrm{out}}^{y_\mathrm{in}} \frac{\mathrm{d}y}{y - y^*} = H_{OG}\,N_{OG}` },
    ],
    formula: String.raw`Z = H_{OG}\, N_{OG},\qquad
H_{OG} = \frac{G}{K_y a},\qquad
N_{OG} = \int_{y_\mathrm{out}}^{y_\mathrm{in}} \frac{\mathrm{d}y}{y - y^*}`,
    where: [
      { sym: "Z", means: "packed height", unit: "m" },
      { sym: "H_{OG}", means: "height of an overall gas-phase transfer unit",
        unit: "m" },
      { sym: "N_{OG}", means: "number of overall gas-phase transfer units",
        unit: "dimensionless" },
      { sym: "z", means: "height along the packing", unit: "m" },
      { sym: "G", means: "molar flux of the gas, per unit column cross-section",
        unit: "kmol/(m^2 s)" },
      { sym: "K_y a", means: "overall gas-phase {@mass-transfer-coefficient|mass-transfer coefficient} "
        + "times the interfacial area per unit volume of bed",
        unit: "kmol/(m^3 s)" },
      { sym: "y, y^*", means: "solute mole fraction in the gas, and in the "
        + "gas that would be in equilibrium with the liquid at the same "
        + "height", unit: "mol/mol" },
      { sym: "y_\\mathrm{in}, y_\\mathrm{out}", means: "solute mole fraction "
        + "in the gas entering and leaving the bed", unit: "mol/mol" },
    ],
    note: "Treybal Eq. (8.37) defines H_tOG; his Eq. (8.36) writes the integral "
      + "form of N_tOG in mole ratios.",
  },
  {
    n: 2,
    title: "Film coefficients and the overall coefficient",
    body: "The {@two-film-model|two-film model} places the whole resistance in a gas film and a liquid "
      + "film in series, with equilibrium at the interface.  The "
      + "{@overall-mass-transfer-coefficient|overall coefficient} adds the two resistances, the liquid "
      + "one multiplied by the local slope \\(m\\) of the equilibrium line.  Dividing by the gas "
      + "flux turns the sum of resistances into a sum of heights, "
      + "\\(H_{OG} = H_G + \\lambda H_L\\), with \\(\\lambda = mG/L\\) the {@stripping-factor|stripping factor}, the ratio of the slope "
      + "of the equilibrium line to that of the operating line.  The liquid film's share "
      + "of the overall resistance is \\(\\lambda H_L/H_{OG}\\).  As the engine evaluates it "
      + "(PackingRBF.cpp, PackingDelft.cpp): the packing correlation returns the film "
      + "coefficients \\(k_G\\) and \\(k_L\\) as velocities, in m/s, and an effective "
      + "interfacial area \\(a_e\\), usually smaller than the packing's geometric area and able to exceed it at high liquid loads; the heights "
      + "are \\(H_G = u_{Gs}/(k_G a_e)\\) and \\(H_L = u_{Ls}/(k_L a_e)\\) on the superficial "
      + "velocities.  With \\(k_y = c_G k_G\\) and \\(G = c_G u_{Gs}\\) these are the "
      + "textbook's \\(G/(k_y a)\\) and \\(L/(k_x a)\\).  The slope \\(m\\) is not a {@henry-law|Henry "
      + "constant}: RateBasedSegment.cpp takes it at each segment as the derivative of "
      + "\\(y^*(x)\\) at the segment's bulk liquid, by a central difference along the "
      + "{@bubble-point|bubble-point} curve, so \\(\\lambda\\) changes along the bed.",
    derivation: [
      { step: "The bracket of the sum of resistances is the overall resistance 1/K_y (derived in the "
          + "overall coefficients of the film-model chapter).  Multiply by G/a.",
        eq: String.raw`\frac{G}{K_y a} = \frac{G}{k_y a} + \frac{mG}{L}\,\frac{L}{k_x a}` },
    ],
    formula: String.raw`\frac{1}{K_y} = \frac{1}{k_y} + \frac{m}{k_x},\qquad
H_{OG} = H_G + \lambda H_L,\qquad
H_G = \frac{u_{Gs}}{k_G a_e},\quad H_L = \frac{u_{Ls}}{k_L a_e},\quad \lambda = \frac{mG}{L}`,
    where: [
      { sym: "N_A", means: "molar flux of the solute across the interface",
        unit: "kmol/(m^2 s)" },
      { sym: "k_y, k_x", means: "gas-film and liquid-film coefficients on "
        + "mole-fraction driving forces", unit: "kmol/(m^2 s)" },
      { sym: "y_i, x_i", means: "gas and liquid mole fractions at the interface, "
        + "in equilibrium with each other", unit: "mol/mol" },
      { sym: "x", means: "solute mole fraction in the bulk liquid", unit: "mol/mol" },
      { sym: "m", means: "local slope of the equilibrium line, dy*/dx",
        unit: "dimensionless" },
      { sym: "K_y", means: "overall gas-phase coefficient", unit: "kmol/(m^2 s)" },
      { sym: "a", means: "interfacial area per unit volume of bed", unit: "m^2/m^3" },
      { sym: "L", means: "molar flux of the liquid, per unit column cross-section",
        unit: "kmol/(m^2 s)" },
      { sym: "H_G, H_L", means: "heights of a gas-film and of a liquid-film "
        + "transfer unit", unit: "m" },
      { sym: "\\lambda", means: "stripping factor mG/L: slope of the equilibrium "
        + "line over slope of the operating line", unit: "dimensionless" },
      { sym: "u_{Gs}, u_{Ls}", means: "superficial velocities of the gas and of "
        + "the liquid", unit: "m/s" },
      { sym: "k_G, k_L", means: "film coefficients on concentration driving "
        + "forces, as the packing correlation returns them", unit: "m/s" },
      { sym: "a_e", means: "{@effective-interfacial-area|effective interfacial area} per unit volume of bed",
        unit: "m^2/m^3" },
    ],
    note: "In the rate-based column the two film equations are solved with the "
      + "interface compositions as unknowns; H_G, H_L and H_OG are computed after "
      + "convergence from the same coefficients and published per segment.  Their "
      + "addition is then a report of the solution, not an assumption of it.",
  },
  {
    n: 3,
    title: "Number of transfer units for straight lines",
    body: "Where both the equilibrium line \\(y^* = mx\\) and the operating line are "
      + "straight, the driving force \\(y - y^*\\) is linear in \\(y\\) and the integral is "
      + "the change of gas composition over the logarithmic mean of the driving forces "
      + "at the two ends of the bed.  With solute-free liquid entering, eliminating the "
      + "outlet liquid composition by the overall balance gives Colburn's equation: "
      + "\\(N_{OG}\\) as a function of the recovery \\(R\\) and the absorption factor "
      + "\\(A = L/(mG) = 1/\\lambda\\) alone.  At \\(A = 1\\) the two lines are parallel, the "
      + "driving force is uniform and \\(N_{OG} = y_\\mathrm{in}/y_\\mathrm{out} - 1 = R/(1 - R)\\): "
      + "99 at 99 % recovery, finite.  Validity: straight equilibrium line through the "
      + "origin, dilute solute, constant \\(G\\) and \\(L\\), \\(x_\\mathrm{in} = 0\\).  For "
      + "curved lines \\(N_{OG}\\) remains the integral of the definition and is "
      + "evaluated numerically.",
    derivation: [
      { step: "For a driving force linear in y, the integral of dy/(y - y*) is the "
          + "change of y over the log-mean driving force.",
        eq: String.raw`N_{OG} = \frac{y_\mathrm{in} - y_\mathrm{out}}{\Delta y_\mathrm{lm}},\qquad \Delta y_\mathrm{lm} = \frac{\Delta y_1 - \Delta y_2}{\ln(\Delta y_1/\Delta y_2)}` },
      { step: "The end driving forces: at the gas inlet the liquid leaves, at the "
          + "gas outlet it enters.",
        eq: String.raw`\Delta y_1 = y_\mathrm{in} - m\,x_\mathrm{out},\qquad \Delta y_2 = y_\mathrm{out} - m\,x_\mathrm{in}` },
      { step: "Overall balance with solute-free liquid in: the outlet liquid carries "
          + "what the gas lost.",
        eq: String.raw`x_\mathrm{in} = 0,\qquad m\,x_\mathrm{out} = \frac{mG}{L}\,(y_\mathrm{in} - y_\mathrm{out}) = \frac{y_\mathrm{in} - y_\mathrm{out}}{A}` },
    ],
    formula: String.raw`N_{OG} = \frac{\ln\!\left[\left(1-\tfrac{1}{A}\right)\dfrac{y_\mathrm{in}}{y_\mathrm{out}} + \tfrac{1}{A}\right]}{1-\tfrac{1}{A}},\qquad
A = \frac{L}{mG},\qquad R = 1 - \frac{y_\mathrm{out}}{y_\mathrm{in}}`,
    where: [
      { sym: "\\Delta y_\\mathrm{lm}", means: "logarithmic mean of the driving "
        + "forces at the two ends of the bed", unit: "mol/mol" },
      { sym: "\\Delta y_1, \\Delta y_2", means: "driving force y - y* at the gas "
        + "inlet and at the gas outlet", unit: "mol/mol" },
      { sym: "x_\\mathrm{in}, x_\\mathrm{out}", means: "solute mole fraction in "
        + "the liquid entering and leaving the bed", unit: "mol/mol" },
      { sym: "A", means: "absorption factor: slope of the operating line over "
        + "slope of the equilibrium line", unit: "dimensionless" },
      { sym: "R", means: "recovery: fraction of the entering solute that is "
        + "absorbed", unit: "dimensionless" },
    ],
    note: "Treybal Eq. (8.50), written for x_in = 0.  A test "
      + "(tests/transferUnit.test.ts) holds the closed form and the log-mean form to "
      + "a numerical integral of dy/(y - y*).",
  },
  {
    n: 4,
    title: "Minimum liquid rate",
    body: "The liquid leaving the bed cannot be richer than the liquid in equilibrium "
      + "with the entering gas, \\(x_\\mathrm{out} \\le y_\\mathrm{in}/m\\).  With the overall "
      + "balance of the preceding section this is \\(A \\ge R\\): the minimum liquid rate "
      + "for a recovery \\(R\\) is \\(L_\\mathrm{min} = R\\,mG\\).  At \\(A = R\\) the driving "
      + "force at the gas inlet is zero, the argument of the logarithm in Colburn's "
      + "equation is zero and \\(N_{OG}\\) is infinite; for \\(A < R\\) the recovery is "
      + "unattainable at any height.  The divergence is at \\(A = R\\), not at \\(A = 1\\): "
      + "between \\(R\\) and 1 the bed is finite, and \\(N_{OG}\\) rises steeply as \\(A\\) "
      + "approaches \\(R\\).  Equivalently, with \\(A < 1\\) the recovery of an infinitely "
      + "tall bed is \\(A\\).",
    formula: String.raw`A_\mathrm{min} = R,\qquad L_\mathrm{min} = R\,m\,G,\qquad
\left.N_{OG}\right|_{A=1} = \frac{R}{1-R}`,
    where: [
      { sym: "A_\\mathrm{min}", means: "absorption factor at which the leaving "
        + "liquid is in equilibrium with the entering gas", unit: "dimensionless" },
      { sym: "L_\\mathrm{min}", means: "minimum molar flux of the liquid for the "
        + "recovery R", unit: "kmol/(m^2 s)" },
    ],
  },
  {
    n: 5,
    title: "Dependence of the height of a transfer unit on the flows",
    body: "Chilton and Colburn (1935) introduced the transfer unit so that the "
      + "performance of a packing could be carried from a test to a design.  A "
      + "volumetric coefficient such as \\(K_y a\\) rises with the gas rate, because the "
      + "film coefficient and the interfacial area both do.  The height "
      + "\\(H_{OG} = G/(K_y a)\\) varies much less, because \\(G\\) appears in the "
      + "numerator and in the group with which \\(K_y a\\) rises.  Treybal states it "
      + "after his Eq. (8.25): the ratio G/(F_G a) is 'very much more constant than "
      + "either G or F_G a', and in many cases may be taken constant within the "
      + "accuracy of the data.  In the engine's Rocha-Bravo-Fair model (PackingRBF.cpp) "
      + "\\(k_G\\) varies as the 0.8 power of the sum of the effective gas and liquid "
      + "velocities, so \\(H_G = u_{Gs}/(k_G a_e)\\) carries only a weak power of the gas "
      + "rate.  \\(H_{OG}\\) is not a constant of the packing: it changes with the flows, "
      + "with the physical properties and, through \\(\\lambda H_L\\), with the slope of "
      + "the equilibrium line.  The chapter draws no curve of \\(H_{OG}\\) against flow; "
      + "the engine's values along one bed are in the last section.",
    note: "Chilton, T. H. and Colburn, A. P. (1935), Ind. Eng. Chem. 27, "
      + "255-260.  The paper is cited as its record reads on Crossref; "
      + "the statement about constancy is Treybal's, after his Eq. (8.25).",
  },
  {
    n: 6,
    title: "HETP and its relation to the height of a transfer unit",
    body: "The {@hetp|HETP}, defined in the chapter of the same name of the lesson on equilibrium or "
      + "rate-based models, is the packed height divided by the number of {@equilibrium-stage|equilibrium stages}.  "
      + "Here it is derived from the transfer unit.  "
      + "For two straight lines the Kremser stage count and Colburn's \\(N_{OG}\\) carry "
      + "the same logarithm, so their ratio depends on \\(\\lambda\\) alone and "
      + "\\(\\mathrm{HETP} = H_{OG}\\ln\\lambda/(\\lambda - 1)\\).  At \\(\\lambda = 1\\) the two "
      + "heights are equal; for \\(\\lambda > 1\\) the HETP is smaller than \\(H_{OG}\\), for "
      + "\\(\\lambda < 1\\) larger.  The engine evaluates two different quantities under "
      + "this name.  The packing models (PackingRBF.cpp, PackingDelft.cpp) return the "
      + "point value \\(H_{OG}\\ln\\lambda/(\\lambda - 1)\\) at the local \\(\\lambda\\); the "
      + "transfer-unit bed averages it along the bed as the KPI HETP_local_mean.  The "
      + "KPI named HETP, of both packed-bed models, is the definition of a "
      + "total-reflux test report: the bed height divided by the {@fenske-equation|Fenske} number of "
      + "stages between the liquid at the top of the bed and the liquid leaving it, "
      + "with \\(\\alpha\\) the geometric mean of the relative volatilities at the two "
      + "ends.  The two coincide for straight lines and differ where the equilibrium "
      + "line is curved.",
    derivation: [
      { step: "Kremser's stage count for the same two straight lines carries the "
          + "same logarithm as N_OG, divided by ln A instead of 1 - 1/A.",
        eq: String.raw`N_t = \frac{\ln[\,\cdot\,]}{\ln A},\qquad N_{OG} = \frac{\ln[\,\cdot\,]}{1-1/A}` },
      { step: "The ratio of the two counts depends on A only.",
        eq: String.raw`\frac{N_{OG}}{N_t} = \frac{\ln A}{1-1/A}` },
      { step: "The same height Z is N_OG H_OG and N_t HETP.  With lambda = 1/A:",
        eq: String.raw`\mathrm{HETP} = \frac{Z}{N_t} = H_{OG}\,\frac{\ln A}{1-1/A} = H_{OG}\,\frac{\ln\lambda}{\lambda-1}` },
    ],
    formula: String.raw`\mathrm{HETP} = H_{OG}\,\frac{\ln\lambda}{\lambda-1}\quad\text{(straight lines)};\qquad
\mathrm{HETP} = \frac{Z}{N_t},\quad
N_t = \frac{\ln\!\left[\dfrac{x_T/(1-x_T)}{x_B/(1-x_B)}\right]}{\ln\alpha}\quad\text{(the engine's KPI)}`,
    where: [
      { sym: "\\mathrm{HETP}", means: "height of packing equivalent to one "
        + "theoretical plate", unit: "m" },
      { sym: "N_{t}", means: "number of equilibrium stages for the same "
        + "separation: Kremser's for two straight lines, Fenske's at total reflux",
        unit: "dimensionless" },
      { sym: "x_T, x_B", means: "mole fraction of the light key in the liquid at "
        + "the top of the bed (the reflux) and in the liquid leaving the bed",
        unit: "mol/mol" },
      { sym: "\\alpha", means: "{@relative-volatility|relative volatility}, geometric mean of its values "
        + "at the two ends of the bed", unit: "dimensionless" },
    ],
    note: "The relation for straight lines is derived here from Treybal Eq. (8.50) "
      + "and the Kremser count; the Theory Guide writes it in Eq. (packed-bed).  The "
      + "Fenske form is read in RateBasedSegment.cpp and DistillationColumn.cpp.",
  },
  {
    n: 7,
    title: "Packed column of the engine",
    body: "The engine computes a packed height in the distillation column, for a "
      + "binary bed at total reflux; its absorber unit counts theoretical stages by "
      + "the Kremser method (Absorber.H); the packed absorber (PackedAbsorber.H) integrates "
      + "a plug-flow packed bed of a given height and diameter, cell by cell.  The film "
      + "coefficients, the effective area, the holdup and the pressure drop come from "
      + "the correlation named in the case's packing block: Rocha, Bravo and Fair "
      + "(the default for a structured packing), the Delft model, or Billet and "
      + "Schultes.  Their inputs are the packing geometry, the superficial velocities "
      + "and the densities, viscosities, surface tension and diffusivities that the "
      + "thermodynamic package gives at each segment.  Two column models use them.  "
      + "The transfer-unit bed (model totalReflux with a packing block) integrates "
      + "\\(\\mathrm{d}y/\\mathrm{d}z = (y^* - y)/H_{OG}(z)\\) up the bed with \\(y = x\\) "
      + "on every cross-section, the operating line of total reflux.  The rate-based "
      + "bed (model rateBased) does not integrate that equation: in each segment it "
      + "solves the {@component-balance|component balances} of the two bulk phases, the two film "
      + "equations, the interface equilibrium and the energy balances, with plug flow "
      + "in both phases.  Equimolar counter-diffusion is not imposed and the vapour "
      + "flow changes along the bed.  After convergence it publishes, per segment, "
      + "\\(H_G\\), \\(H_L\\), \\(H_{OG}\\), the slope \\(m\\) and the flows, from which "
      + "\\(N_{OG} = \\sum \\Delta z/H_{OG}\\) follows.  The bed of Example 7 is a "
      + "distillation of two xylene isomers; its lines are curved, Colburn's closed "
      + "form does not apply to it, and the sum does.",
    formula: String.raw`\frac{\mathrm{d}y}{\mathrm{d}z} = \frac{y^* - y}{H_{OG}(z)},\qquad
N_{OG} = \sum_k \frac{\Delta z}{H_{OG,k}}`,
    where: [
      { sym: "\\Delta z", means: "height of one segment of the bed", unit: "m" },
      { sym: "k", means: "index of a segment, counted from the top of the bed",
        unit: "dimensionless" },
      { sym: "H_{OG,k}", means: "height of an overall gas-phase transfer unit "
        + "at segment k", unit: "m" },
    ],
    note: "Code: RateBasedSegment.H and RateBasedSegment.cpp (the rate-based "
      + "segment), DistillationColumn.cpp (the transfer-unit bed), PackingRBF.cpp, "
      + "PackingDelft.cpp, PackingBS.cpp (the correlations).  The case is "
      + "steady/distillation/ratebased01_schulz_0p10bar.",
  },
];

export const TRANSFER_UNIT_LIMITS: readonly LessonLimit[] = [
  { id: "straight", title: "Straight lines, dilute solute, constant flows",
    body: "Colburn's closed form needs a straight equilibrium line, a "
      + "straight operating line, a solute-free liquid and constant G and L.  "
      + "A concentrated absorber, or a distillation, has curved lines; there "
      + "N_OG is still the integral of dy/(y - y*) but it is evaluated "
      + "numerically, "
      + "and the (1 - y)_M factors of Treybal's Eq. (8.37) matter." },
  { id: "hog-constant", title: "Constancy of the height of a transfer unit",
    body: "The page states the claim in Treybal's words and does not plot it.  "
      + "H_OG still changes with the flows, with the packing, and with the "
      + "system, and the liquid-side film adds a term that grows with "
      + "lambda (the engine's H_OG = H_G + lambda H_L)." },
  { id: "bed", title: "One bed, a distillation at total reflux",
    body: "The engine panel runs one case.  It does not show an absorber "
      + "at the A of the sliders, because the packed absorber is not a "
      + "Choupo unit; the sliders are the page's own arithmetic, held by a "
      + "test to a numerical integral of the definition." },
  { id: "axial", title: "Plug flow of both phases",
    body: "Both numbers assume plug flow of each phase.  A real bed with "
      + "axial mixing or liquid maldistribution needs more packing than "
      + "Z = H_OG N_OG." },
];

export const TRANSFER_UNIT_QUIZ: readonly QuizQuestion[] = [
  {
    id: "which-number", steps: [1],
    q: "A packing is replaced by a more efficient one for the same absorption "
      + "duty. Which of the two factors of Z = H_OG N_OG changes?",
    options: [
      "N_OG: a better packing makes the separation easier",
      "H_OG: the packing sets the height of a unit; the duty fixes N_OG",
      "Both, by the same factor",
      "Neither: the height depends only on the recovery",
    ],
    correct: 1,
    feedback: "N_OG comes from the equilibrium and operating lines only, "
      + "so for the same duty (same recovery, same A) it is the same "
      + "whatever the packing.  H_OG = G/(K_y a) carries the packing and "
      + "the flows.  A more efficient packing lowers H_OG, and with it Z.",
  },
  {
    id: "pole", steps: [4],
    q: "At 99 % recovery, what happens to N_OG as the liquid rate is "
      + "lowered?",
    options: [
      "It is finite at A = 1 and grows without bound as A falls to the "
        + "recovery, 0.99",
      "It grows without bound as A falls to 1, and is undefined below",
      "It falls, because there is less liquid to equilibrate with",
      "It stays equal to y_in/y_out at every A",
    ],
    correct: 0,
    feedback: "At A = 1 the number is R/(1 - R) = 99, large but finite.  "
      + "The logarithm's argument reaches zero at A = R = 0.99, the minimum "
      + "liquid rate, and N_OG goes to infinity there.",
  },
  {
    id: "hetp-lambda", steps: [6],
    q: "For lambda = mG/L well above 1, how does the HETP compare with "
      + "H_OG?",
    options: [
      "HETP is larger than H_OG",
      "HETP equals H_OG at every lambda",
      "HETP is smaller than H_OG: HETP = H_OG ln(lambda)/(lambda - 1)",
      "HETP is unrelated to H_OG",
    ],
    correct: 2,
    feedback: "ln(lambda)/(lambda - 1) is exactly 1 at lambda = 1 and "
      + "falls steadily as lambda grows, so it is below 1 for lambda above 1 "
      + "(and above 1 for lambda below 1).  It is a property of two "
      + "straight lines: for lambda above 1 the stage count N_t is larger "
      + "than N_OG, so each stage is a shorter piece of packing than a "
      + "transfer unit.",
  },
  {
    id: "why-split", steps: [5],
    q: "Why does one measured H_OG carry from one design to another better "
      + "than one measured K_y a?",
    options: [
      "Because H_OG does not depend on the flows at all",
      "Because G sits in the numerator of H_OG = G/(K_y a), so it moves "
        + "with K_y a and the ratio varies much less than either",
      "Because K_y a is always measured badly",
      "Because N_OG is constant for every packing",
    ],
    correct: 1,
    feedback: "Both G and K_y a grow with the gas rate, and the ratio "
      + "G/(K_y a) is 'very much more constant than either' (Treybal, after "
      + "his Eq. 8.25).  It is steadier, not constant: H_OG still changes "
      + "with the packing, the fluids and the liquid rate.",
  },
];
