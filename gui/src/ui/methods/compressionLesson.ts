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
  The chapter "Gas compression" as DATA (C535, the handbook form; the page
  was "Compressing a gas", DEV.md 4c C442).  One section per quantity or
  method, titled by it; the worked examples are drawn by CompressionTool.tsx
  from the engine's runs, so no number of a run is typed here except the five
  literals check_lesson_typed_numbers holds to the two cases' goldens (the
  molar mass, the exponent, the section ratio and the cooler drop of the
  reference service; the mean compressibility of the make-up compressor).

  TWO ENGINE CALCULATIONS, and the chapter keeps them apart:
    * the flowsheet unit (src/unitOperations/rotating/Compressor.cpp): ONE
      adiabatic pass at a declared ISENTROPIC efficiency, on the package's
      entropy and enthalpy;
    * the staged design (src/postProcessing/sizing/CompressorDesign.cpp, DEV.md
      4c C440): polytropic sections with intercooling, after Brown, R. N.
      (2005), Compressors: Selection and Sizing, 3rd ed., Gulf Professional.
      Every relation is cited at its page there; the library PDF's page is the
      printed page plus 21.
  Each statement about the engine is in COMPRESSION_CITES: a file and a
  fragment of it, never a line number, held to the source by
  tests/compression.test.ts.  Every arithmetic claim typed here is recomputed
  in that test from compression.ts.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** One citation of the engine: the file must hold the fragment. */
export interface CompressionCite { readonly file: string; readonly contains: string }

const UNIT = "src/unitOperations/rotating/Compressor.cpp";
const DESIGN = "src/postProcessing/sizing/CompressorDesign.cpp";

export const COMPRESSION_CITES: Readonly<Record<string, CompressionCite>> = {
  // ---- the flowsheet unit: one adiabatic pass --------------------------------
  vapourRoot: { file: UNIT, contains: "const scalar s_in    = thermo.S_real(T_in, P_in, y, DensityPhase::Vapour);" },
  oneOfTwoSpecs: { file: UNIT, contains: "if (hasW == hasP)" },
  seed: { file: UNIT, contains: "const scalar T_seed = T_in * std::pow(P_out / P_in, 0.3 / 1.3);" },
  isentropicT: { file: UNIT, contains: "T_out_isen = rotating::solveT_for_S(thermo, s_in, P_out, y, T_seed);" },
  isentropicWork: { file: UNIT, contains: "const scalar w_isen_per_mol = h_isen - h_in;" },
  actualWork: { file: UNIT, contains: "const scalar w_real_per_mol = w_isen_per_mol / eta;" },
  dischargeByEnthalpy: { file: UNIT, contains: "T_out   = rotating::solveT_for_H(thermo, h_in + w_real_per_mol, P_out," },
  entropyGenerated: { file: UNIT, contains: "const scalar dS_gen     = s_out_real - s_in;" },
  liquidSuction: { file: UNIT, contains: "a.phases.liquid = false;" },
  // ---- the staged design: polytropic sections ---------------------------------
  gasConstant: { file: DESIGN, contains: "constexpr scalar R_kmol   = 8314.462618;" },
  exponent: { file: DESIGN, contains: "s.a = std::log(T2s / T1) / std::log(s.r);" },
  convertEfficiency: { file: DESIGN, contains: "else              { s.etaP = polytropicFromAdiabatic(etaDecl, s.r, s.a); }" },
  isentropicEfficiency: { file: DESIGN, contains: "s.etaA = (std::pow(s.r, s.a) - 1.0) / (std::pow(s.r, s.a / s.etaP) - 1.0);" },
  polytropicExponent: { file: DESIGN, contains: "s.n    = 1.0 / (1.0 - s.a / s.etaP);" },
  dischargeByExponent: { file: DESIGN, contains: "s.T2   = T1 * std::pow(s.r, s.a / s.etaP);" },
  compressibility: { file: DESIGN, contains: "return P * MW / (rho * R_kmol * T);" },
  meanCompressibility: { file: DESIGN, contains: "const scalar Zavg = 0.5 * (s.Z1 + s.Z2);" },
  head: { file: DESIGN, contains: "s.head   = Zavg * Rs * T1 * (s.etaP / s.a) * (std::pow(s.r, s.a / s.etaP) - 1.0);" },
  gasPower: { file: DESIGN, contains: "s.Wgas   = c.mdot * s.head / s.etaP;" },
  shaftPower: { file: DESIGN, contains: "s.Wshaft = s.Wgas * (1.0 + mech);" },
  closure: { file: DESIGN, contains: "s.dhCheck = (s.Wgas - dh) / dh;" },
  closureWarning: { file: DESIGN, contains: "if (std::abs(best.stages.front().dhCheck) > 0.05)" },
  coolerDrop: { file: DESIGN, contains: "if (i + 1 < n) P -= std::max(dropFrac * P, dropMin);" },
  lastSection: { file: DESIGN, contains: "const scalar Pe = (i + 1 == n) ? P_out : P * ch.rStage;" },
  coolToSuction: { file: DESIGN, contains: "scalar T_cool = T_in;" },
  coolerDuty: { file: DESIGN, contains: "ic.duty = (c.tp->H_real(ic.Tin, ic.Pin, c.y, c.ph)" },
  fewestSections: { file: DESIGN, contains: "if (ch.Tmax <= Tmax && ch.rStage <= rMaxStage)" },
  mostSections: { file: DESIGN, contains: "constexpr int    maxStages = 12;" },
};

/** The opening paragraph: the chapter's summary. */
export const COMPRESSION_OPENING =
  "A compressor raises a gas from the suction pressure \\(P_1\\) to the discharge pressure \\(P_2\\); the "
  + "work it needs per unit mass is the head, and the pressure ratio \\(r = P_2/P_1\\) is its main variable.  "
  + "The reversible adiabatic (isentropic) path gives the least work of an uncooled machine, "
  + "\\(w_s = h(T_{2s}, P_2) - h_1\\); a real machine is graded against it by the isentropic efficiency "
  + "\\(\\eta_s = w_s/w\\), or along its own path by the polytropic efficiency \\(\\eta_p\\), with the "
  + "polytropic head \\(H_\\mathrm{p} = Z R_s T_1\\,\\frac{n}{n-1}\\,(r^{(n-1)/n} - 1)\\) and the discharge "
  + "temperature \\(T_2 = T_1\\,r^{(n-1)/n}\\).  Because the work is proportional to the absolute suction "
  + "temperature, a large ratio is divided into \\(N\\) sections with intercooling; for equal suction "
  + "temperatures the least work is at equal ratios, \\(R^{1/N}\\) each.  The engine evaluates compression "
  + "in two places, and this chapter states each relation as that code evaluates it: the flowsheet unit, "
  + "one adiabatic pass at a declared isentropic efficiency on the entropy and enthalpy of the property "
  + "package, and the staged design, polytropic sections with intercoolers after Brown (2005).";

export const COMPRESSION_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Compression path",
    body: "The figure plots the gas temperature against the pressure ({@logarithmic-scale|logarithmic axis}) for one service, "
      + "computed twice by the engine in the same run.  The dashed line joins the suction state to the "
      + "discharge of the flowsheet unit: one adiabatic pass over the whole ratio at an isentropic "
      + "efficiency of 0.75; only its two end states are computed, and the line between them is drawn "
      + "straight.  The solid line is the staged design: each rising branch is a polytropic section "
      + "between the two states the design sheet prints, drawn as \\(T = T_1 (P/P_1)^{(n-1)/n}\\) with that "
      + "section's exponent; each falling branch is an {@intercooling|intercooler}, which returns the gas to the suction "
      + "temperature and loses a little pressure.  The horizontal line is the limit on the discharge "
      + "temperature of a section.  The three controls set the suction temperature, the discharge pressure "
      + "and that limit; each change is written into the case and the engine solves it again.  The gas is "
      + "air, 455 kmol/h of molar mass 28.845 kg/kmol, taken at 1 bar.  The reference service, at which "
      + "the controls start, is 298.15 K, 12 bar and a limit of 450 K.",
    note: "Source files.  The single pass: src/unitOperations/rotating/Compressor.cpp, a flowsheet unit "
      + "that takes the efficiency and exactly one of the discharge pressure and the shaft power.  The "
      + "staged design: src/postProcessing/sizing/CompressorDesign.cpp, a sizing pass that reads the "
      + "unit's suction stream and discharge pressure after the flowsheet has converged and writes the "
      + "sheet design/compressor1/compressor.  The two use different efficiencies (isentropic for the "
      + "unit, polytropic for a centrifugal section), so their powers are separate results; the sheet "
      + "prints both.  The discharge-pressure control stops at 14 bar: above a ratio between 14.6 and "
      + "14.9, depending on the suction temperature through the inlet volume flow, the service leaves "
      + "the centrifugal region of the machine chart the design reads (Brown 2005, Fig 1-2, p.3) and the "
      + "design changes machine and efficiency basis.",
  },
  {
    n: 2,
    title: "Isentropic work and head",
    defines: [
      { id: "isentropic-temperature-exponent", name: "Isentropic temperature exponent", terms: ["isentropic temperature exponent"] },
    ],
    body: "The reference path of an uncooled compressor is adiabatic and reversible: the {@entropy|entropy} of the "
      + "gas is constant from the suction state to the discharge pressure.  Its end temperature "
      + "\\(T_{2s}\\) is defined by the first relation below and its work by the second.  The flowsheet "
      + "unit evaluates both on the property package: the entropy \\(s_1\\) and enthalpy \\(h_1\\) of the "
      + "suction are those of the vapour root at the overall composition, \\(T_{2s}\\) is found by a "
      + "one-dimensional solve of \\(s(T, P_2) = s_1\\), and \\(w_s\\) is an enthalpy difference.  "
      + "The unit works per mole, in J/mol; divided by the molar mass the same quantity is the isentropic "
      + "head in J/kg.  The third relation defines the isentropic temperature exponent \\(a\\).  No heat-capacity ratio enters: the exponent of an ideal-gas isentrope with "
      + "\\(k\\) = 1.3 is used only as the starting guess of the solve.",
    formula: String.raw`s(T_{2s}, P_2) = s(T_1, P_1) = s_1,\qquad
w_s = h(T_{2s}, P_2) - h_1,\qquad
a = \frac{\ln(T_{2s}/T_1)}{\ln r},\qquad r = \frac{P_2}{P_1}`,
    where: [
      { sym: "s", means: "The molar entropy of the gas as the property package evaluates it "
        + "(ideal-gas part plus the departure of the vapour model).", unit: "J/(mol K)" },
      { sym: "T_{2s}", means: "The isentropic discharge temperature: the temperature at the discharge "
        + "pressure of a gas that kept the entropy of the suction state.  KPI T_out_isen of the unit.",
        unit: "K" },
      { sym: "P_2", means: "The absolute pressure at the discharge.", unit: "Pa" },
      { sym: "T_1", means: "The absolute temperature at the suction.", unit: "K" },
      { sym: "P_1", means: "The absolute pressure at the suction.", unit: "Pa" },
      { sym: "s_1", means: "The molar entropy of the suction state.", unit: "J/(mol K)" },
      { sym: "w_s", means: "The isentropic work per mole of gas; over the molar mass, the isentropic "
        + "head.  KPI W_isen of the unit is this work times the molar flow.", unit: "J/mol" },
      { sym: "h", means: "The molar enthalpy of the gas as the property package evaluates it.",
        unit: "J/mol" },
      { sym: "h_1", means: "The molar enthalpy of the suction state.", unit: "J/mol" },
      { sym: "a", means: "The temperature exponent of the isentropic path between the two pressures, "
        + "defined by its end temperatures (Brown 2005, Eq 2.76, p.38).  For an ideal gas of constant "
        + "heat-capacity ratio it equals (k - 1)/k." },
      { sym: "r", means: "The pressure ratio, discharge over suction absolute pressure." },
      { sym: "k", means: "Textbook form only: the ratio of the heat capacities of the gas at constant "
        + "pressure and at constant volume, taken as constant." },
      { sym: "H_\\mathrm{a}", means: "The isentropic (adiabatic) head: the work per kilogram of the "
        + "reversible adiabatic path between the two pressures.", unit: "J/kg" },
      { sym: "R_s", means: "The specific gas constant: the gas constant over the molar mass of the gas.", unit: "J/(kg K)" },
      { sym: "k_\\mathrm{eff}", means: "The constant heat-capacity ratio that would give the exponent "
        + "a; a comparison with tabulated values, used in no relation of the engine." },
    ],
    derivation: [
      { step: "Textbook form, for an ideal gas of constant heat-capacity ratio k: the isentrope is "
          + "T proportional to P to the power (k - 1)/k, and the enthalpy difference is the heat "
          + "capacity times the temperature difference (Brown 2005, Eq 2.70, p.36, with Z = 1).",
        eq: String.raw`T_{2s} = T_1\,r^{(k-1)/k},\qquad
H_\mathrm{a} = R_s T_1\,\frac{k}{k-1}\left(r^{(k-1)/k} - 1\right)` },
      { step: "The engine's form keeps the first relation as a definition of the exponent: a is "
          + "computed from the package's own isentropic end temperature, so the textbook expression "
          + "evaluated with a in place of (k - 1)/k has the engine's end temperature and differs from "
          + "the engine's enthalpy difference only by the variation of the heat capacity along the path "
          + "and, for a real gas, of the compressibility.",
        eq: String.raw`H_\mathrm{a} = R_s T_1\,\frac{1}{a}\left(r^{a} - 1\right),\qquad k_\mathrm{eff} = \frac{1}{1-a}` },
    ],
    note: "Validity of the engine's form: a vapour at the suction (a liquid or two-phase suction stops the run with the "
      + "remedy named) and a property package whose entropy and enthalpy describe the gas over the path.",
  },
  {
    n: 3,
    title: "Isentropic efficiency and the discharge of an adiabatic pass",
    body: "The isentropic efficiency of a compressor is the isentropic work over the work actually "
      + "delivered to the gas between the same two pressures.  The flowsheet unit takes it as the "
      + "declared `eta`.  With the discharge pressure declared, the work is the isentropic work divided "
      + "by the efficiency; the machine is adiabatic, so all of that work is the enthalpy rise of the "
      + "gas, and the discharge temperature is the temperature at which the package's enthalpy at "
      + "\\(P_2\\) equals \\(h_2\\).  With the shaft power declared instead, the same three relations "
      + "are solved for the discharge pressure.  The unit also reports the {@entropy-generation|entropy generated}, "
      + "\\(s(T_2, P_2) - s_1\\), which is zero only at \\(\\eta_s = 1\\).",
    formula: String.raw`\eta_s = \frac{w_s}{w},\qquad
h_2 = h_1 + \frac{w_s}{\eta_s},\qquad
h(T_2, P_2) = h_2,\qquad
W = \dot n\,(h_2 - h_1)`,
    where: [
      { sym: "\\eta_s", means: "The isentropic (adiabatic) efficiency: the isentropic work over the "
        + "actual work between the same pressures.  The unit's declared eta; between 0 and 1." },
      { sym: "w", means: "The work actually delivered to the gas, per mole.", unit: "J/mol" },
      { sym: "h_2", means: "The molar enthalpy of the gas at the discharge.", unit: "J/mol" },
      { sym: "T_2", means: "The discharge temperature, before any cooling.", unit: "K" },
      { sym: "W", means: "The shaft power of the unit (KPI W_shaft).  The unit adds no mechanical "
        + "loss: the declared efficiency is the only loss it carries.", unit: "W" },
      { sym: "\\dot n", means: "The molar flow of gas through the machine.", unit: "mol/s" },
    ],
    derivation: [
      { step: "Textbook form, for an ideal gas of constant heat capacity: the enthalpy rise is "
          + "proportional to the temperature rise, so the actual temperature rise is the isentropic "
          + "one over the efficiency.",
        eq: String.raw`T_2 = T_1\left[1 + \frac{r^{(k-1)/k} - 1}{\eta_s}\right]` },
    ],
    note: "Difference from the textbook: the engine inverts the enthalpy of the package, whose heat "
      + "capacity rises with temperature, so its discharge is cooler than the constant-heat-capacity "
      + "formula evaluated with the exponent of the isentropic path; Example 2 gives both.  The discharge "
      + "state is then resolved for its phase: a discharge that crosses its {@dew-point|dew point} is reported with "
      + "its vapour fraction and announced.",
  },
  {
    n: 4,
    title: "Polytropic head and polytropic efficiency",
    body: "A polytropic path is one along which \\(P v^n\\) is constant.  Its use for compressors rests "
      + "on one property: a path of constant small-stage efficiency \\(\\eta_p\\) through an ideal gas is "
      + "polytropic, with the exponent given by the second relation below (Brown 2005, Eq 2.71, p.36).  "
      + "The polytropic efficiency therefore grades the machine independently of the pressure ratio, "
      + "which the isentropic efficiency does not.  The polytropic head is the integral of \\(v\\,dP\\) "
      + "along that path (Eq 2.73, p.37); the gas power is the mass flow times the head over the "
      + "efficiency, and the shaft power adds the mechanical loss of bearings and seals (Eq 2.78, p.40).  "
      + "The staged design evaluates exactly these relations for each section, with \\(a\\) taken from "
      + "the package's isentropic path of that section (the section on isentropic work) and the mean "
      + "compressibility \\(Z\\) defined in the section on real-gas effects.  A centrifugal section starts from "
      + "\\(\\eta_p\\) = 0.75 (Brown p.196) and a mechanical loss of 1 % (p.199) unless the case declares "
      + "its own; an efficiency declared as isentropic is converted to the polytropic one of each section "
      + "by solving the relation between the two efficiencies.",
    formula: String.raw`H_\mathrm{p} = Z\,R_s\,T_1\,\frac{n}{n-1}\left(r^{(n-1)/n}-1\right),\qquad
\frac{n-1}{n} = \frac{a}{\eta_p},\qquad
W_\mathrm{gas} = \frac{\dot m\,H_\mathrm{p}}{\eta_p},\qquad
W_\mathrm{shaft} = W_\mathrm{gas}\,(1+f_\mathrm{m})`,
    where: [
      { sym: "H_\\mathrm{p}", means: "The polytropic head: the integral of v dP per kilogram "
        + "along a path of constant polytropic efficiency; the work the gas receives is this head over the "
        + "efficiency.  The sheet prints it as stageN_head.",
        unit: "J/kg" },
      { sym: "Z", means: "The {@compressibility-factor|compressibility factor} of the gas, P v = Z R_s T; in the head, its mean "
        + "over the section (the section on real-gas effects).  Sheet key stageN_Zavg." },
      { sym: "n", means: "The polytropic exponent of the path.  Sheet key stageN_n; 1.6090244 for "
        + "each section of the reference service." },
      { sym: "\\eta_p", means: "The polytropic efficiency of the section: the fraction of the gas "
        + "power that is polytropic head.  Sheet key stageN_etaPoly." },
      { sym: "W_\\mathrm{gas}", means: "The power delivered to the gas by the section.", unit: "W" },
      { sym: "\\dot m", means: "The mass flow of gas through the machine.", unit: "kg/s" },
      { sym: "W_\\mathrm{shaft}", means: "The power at the shaft of the section; stageN_power on the "
        + "sheet, and powerShaft for the sum over the sections.", unit: "W" },
      { sym: "f_\\mathrm{m}", means: "The mechanical loss as a fraction of the gas power.  Brown gives "
        + "1 % without stating its basis; the engine takes it on the gas power." },
    ],
    note: "The head belongs to the gas and the path: for a given suction state, ratio and exponent it "
      + "is the same for any machine.  The machine sets the efficiency and the number of impellers "
      + "needed to deliver the head, which the sheet counts from a head per impeller (Brown p.196).  "
      + "Difference from the single adiabatic pass: the polytropic gas power is a closed "
      + "form in \\(T_1\\), \\(r\\), \\(a\\) and \\(Z\\), not an enthalpy difference; the two are compared "
      + "in the section on real-gas effects.",
  },
  {
    n: 5,
    title: "Relation between the isentropic and polytropic efficiencies",
    body: "For the same section the two efficiencies are related through the pressure ratio.  The "
      + "isentropic head is the textbook expression with the exponent \\(a\\); the work actually spent "
      + "is the polytropic head over \\(\\eta_p\\); their quotient is the isentropic efficiency, and the "
      + "compressibility, the gas constant and the suction temperature cancel.  The staged design "
      + "evaluates this expression for each section, and inverts it by bisection when the case declares "
      + "an isentropic efficiency.  For \\(r\\) close to 1 the two efficiencies coincide; as the ratio "
      + "grows the isentropic efficiency falls below the polytropic one, because the losses of the "
      + "early part of the path heat the gas and the later part is compressed hotter.  A polytropic "
      + "0.75 is an isentropic 0.719 at the section ratio 2.3568 of the reference service and 0.656 "
      + "at its overall ratio of 12, both with that service's exponent.",
    derivation: [
      { step: "The isentropic head between the two pressures (Brown 2005, Eq 2.70, p.36).",
        eq: String.raw`H_\mathrm{a} = Z\,R_s\,T_1\,\frac{1}{a}\left(r^{a}-1\right)` },
      { step: "The polytropic head with (n - 1)/n replaced by a over the polytropic efficiency "
          + "(Eq 2.71 in Eq 2.73).",
        eq: String.raw`H_\mathrm{p} = Z\,R_s\,T_1\,\frac{\eta_p}{a}\left(r^{a/\eta_p}-1\right)` },
      { step: "The work spent per kilogram is the polytropic head over the polytropic efficiency; "
          + "the isentropic efficiency is the isentropic head over it.",
        eq: String.raw`\eta_s = \frac{H_\mathrm{a}}{H_\mathrm{p}/\eta_p}` },
    ],
    formula: String.raw`\eta_s = \frac{r^{a}-1}{r^{a/\eta_p}-1}`,
    note: "An efficiency quoted without its basis does not define the power: at a ratio of 12 the two "
      + "bases differ by about nine points for the same machine.  The flowsheet unit of the reference "
      + "service is declared at an isentropic 0.75 over the whole ratio and the staged design at a "
      + "polytropic 0.75 per section, so one section of the design over the whole ratio takes more power "
      + "than the unit, and at low ratios the staged machine can take more than the single pass; "
      + "Example 4 gives the numbers of the current service.",
  },
  {
    n: 6,
    title: "Discharge temperature and the ratio limit of a section",
    body: "Along a polytropic path of an ideal gas the temperature follows the pressure with the "
      + "exponent \\((n-1)/n\\) (Brown 2005, Eq 5.16, p.196), and the staged design takes the discharge "
      + "temperature of every section from this relation, with \\((n-1)/n = a/\\eta_p\\).  It is not an "
      + "enthalpy balance; the section on real-gas effects compares the two.  A limit on the discharge "
      + "temperature is a limit on the ratio of one section.  Brown gives 475 degF, about 519 K, as the "
      + "temperature a centrifugal estimate should not exceed when nothing else limits it, and calls the "
      + "value arbitrary (p.196-197): the limit is a design decision (seals, lubricant, materials, a gas "
      + "that polymerises or cracks), and the case declares its own as `maxDischargeT`.  Inverting the "
      + "relation gives the largest ratio of a section and, for equal ratios and equal suction "
      + "temperatures, the least number of sections.  The engine does not use the closed form: it tries "
      + "1, 2, ... up to 12 sections, each with its cooler pressure drops and its own exponent, and "
      + "takes the first whose hottest discharge is within the limit; when none is, the run stops and "
      + "names the two remedies.",
    formula: String.raw`T_2 = T_1\,r^{(n-1)/n}
\;\Rightarrow\;
r_\mathrm{max}=\left(\frac{T_\mathrm{lim}}{T_1}\right)^{n/(n-1)},
\qquad N_\mathrm{min}=\left\lceil\frac{\ln R}{\ln r_\mathrm{max}}\right\rceil`,
    where: [
      { sym: "r_\\mathrm{max}", means: "The largest pressure ratio one section may have before its "
        + "discharge passes the limit." },
      { sym: "T_\\mathrm{lim}", means: "The limit on the gas temperature at the discharge of a section: "
        + "declared by the case, or 519.26 K (475 degF) for a centrifugal machine.  Sheet key "
        + "T_dischargeLimit.", unit: "K" },
      { sym: "R", means: "The overall pressure ratio of the machine, final discharge over first "
        + "suction pressure." },
      { sym: "N_\\mathrm{min}", means: "The least number of sections that keeps every discharge within "
        + "the limit; the brackets round up to the next whole number." },
    ],
    note: "The closed form ignores the pressure lost in the intercoolers, which raises the ratio each "
      + "section must supply; near a boundary the engine's count can exceed it by one.  The count is set "
      + "by the temperature limit alone: neither the power nor the cost of a further section enters it.",
  },
  {
    n: 7,
    title: "Real-gas effects",
    body: "The property package enters the staged design at three points.  First, the exponent "
      + "\\(a\\) of each section is computed from the package's isentropic end temperature for that "
      + "section's suction state and pressures (Brown 2005, Eq 2.76, p.38), as in the section on "
      + "isentropic work; it is not a "
      + "tabulated heat-capacity ratio and it differs from section to section.  Second, the "
      + "compressibility is computed from the package's vapour density at the suction state and at the "
      + "polytropic discharge state, and the head uses their arithmetic mean (Brown 2005, Eq 2.68).  "
      + "The head is linear in \\(Z\\): a gas with a mean compressibility of 1.0231, the first section of "
      + "the make-up compressor of Example 6, needs 2.3 % more head than the same relation with "
      + "\\(Z = 1\\).  Third, the sheet prints for every section the relative difference between the "
      + "polytropic gas power and the package's enthalpy rise between the section's two states, "
      + "stageN_dhCheck.  The two are equal for an ideal gas of constant heat capacity; their difference "
      + "measures what the closed form loses to the variation of the heat capacity and of \\(Z\\) along "
      + "the path.  When it exceeds 5 % in the first section the run prints a warning.",
    formula: String.raw`Z = \frac{P\,M}{\rho\,R_\mathrm{g}\,T},\qquad
Z = \frac{Z_1 + Z_2}{2}\ \text{in}\ H_\mathrm{p},\qquad
\delta_h = \frac{W_\mathrm{gas} - \dot n\,\left[h(T_2,P_2) - h_1\right]}{\dot n\,\left[h(T_2,P_2) - h_1\right]}`,
    where: [
      { sym: "P", means: "The absolute pressure of the state at which the compressibility is "
        + "evaluated.", unit: "Pa" },
      { sym: "M", means: "The molar mass of the gas mixture.", unit: "kg/kmol" },
      { sym: "\\rho", means: "The mass density of the vapour from the property package at that "
        + "state.", unit: "kg/m3" },
      { sym: "R_\\mathrm{g}", means: "The gas constant, 8.314462618 J/(mol K); with the molar mass in kg/kmol the engine uses it as 8314.462618 J/(kmol K).",
        unit: "J/(mol K)" },
      { sym: "T", means: "The absolute temperature of that state.", unit: "K" },
      { sym: "Z_1", means: "The compressibility at the suction state of the section." },
      { sym: "Z_2", means: "The compressibility at the discharge pressure and the polytropic "
        + "discharge temperature of the section." },
      { sym: "\\delta_h", means: "The closure of the polytropic gas power against the enthalpy rise "
        + "of the package; sheet key stageN_dhCheck, a fraction." },
    ],
    note: "Limits of this treatment: the mean of \\(Z\\) is over the two end states only, and the "
      + "exponent is that of the isentropic path between the same pressures; neither is corrected for "
      + "the curvature of the real path.  Both are as good as the {@equation-of-state|equation of state} of the case, and "
      + "degrade near the {@critical-point|critical point}.  The intercoolers are single-phase coolers in this design: a "
      + "gas that condenses between sections needs a separator at each cooler, which the sheet states "
      + "it has not tested.",
    leadsTo: {
      tool: "thermo-experiments",
      toolLabel: "Experiments in thermodynamics",
      stepTitle: "The piston and its two balances",
      body: "The experiment compresses one mole of gas under a piston suddenly, in lots or reversibly, and reads the "
        + "temperature, the work and the entropy generated of each path on the engine.",
    },
  },
  {
    n: 8,
    title: "Staging with intercooling and the optimum ratio per section",
    body: "The head of a section is proportional to its absolute suction temperature, so cooling the "
      + "gas between sections reduces the work of every section after the first.  For \\(N\\) sections "
      + "that all start at the same temperature with the same exponent, efficiency and compressibility, "
      + "the total work depends on the ratios only through \\(\\sum_i (r_i^{\\,m} - 1)\\), and the "
      + "ratios must multiply to the overall ratio.  The minimum is at equal ratios, \\(R^{1/N}\\) each "
      + "(Brown 2005, Eq 3.17, p.65; for two sections Eq 3.14, \\(P_i=\\sqrt{P_1P_2}\\), p.64); the "
      + "derivation below holds for any \\(N\\) and any exponent.  The staged design uses equal ratios "
      + "and adds what the ideal result leaves out: each intercooler loses 2 % of the absolute pressure "
      + "at its entrance and never less than 2 psi, 0.1379 bar (Brown p.200).  The common ratio "
      + "\\(r_s\\) is found by bisection so that \\(N\\) sections and \\(N-1\\) cooler drops end at the "
      + "discharge pressure; the last section is closed on that pressure exactly.  The result is a "
      + "little above the ideal value: 2.3568 at the reference service, where \\(12^{1/3}\\) is 2.2894.  "
      + "The intercoolers return the gas to the temperature of the first suction unless the case "
      + "declares `intercoolTemperature`; the duty of each is the package's enthalpy difference between "
      + "its inlet and outlet states.",
    derivation: [
      { step: "Each section starts at the same temperature, so its work is a common factor c times "
          + "the ratio to the power m, minus one.",
        eq: String.raw`W = c\sum_{i=1}^{N}\left(r_i^{\,m}-1\right),\qquad m=\frac{n-1}{n}` },
      { step: "The ratios multiply to the overall ratio.  Minimise the sum with a {@lagrange-multiplier|Lagrange "
          + "multiplier} on the logarithm of that constraint.",
        eq: String.raw`J=\sum_i r_i^{\,m}-\lambda\left(\sum_i\ln r_i-\ln R\right)` },
      { step: "The derivative with respect to each ratio is zero.  Every section satisfies the "
          + "same equation, so the ratios are equal.",
        eq: String.raw`\frac{\partial J}{\partial r_i}=m\,r_i^{\,m-1}-\frac{\lambda}{r_i}=0
\;\Rightarrow\; r_i^{\,m}=\frac{\lambda}{m}\ \text{for every }i
\;\Rightarrow\; r_i=R^{1/N}` },
      { step: "The stationary point is the minimum: in the variables u_i = ln r_i the sum is a sum "
          + "of exponentials, convex, over the plane on which the u_i add to ln R.  With equal ratios:",
        eq: String.raw`W_N = c\,N\left(R^{m/N}-1\right)` },
    ],
    formula: String.raw`r_i=R^{1/N}\ \text{for every section},\qquad W_N=c\,N\left(R^{m/N}-1\right),\qquad
c=\frac{\dot m\,Z\,R_s\,T_1\,(1+f_\mathrm{m})}{m\,\eta_p}`,
    where: [
      { sym: "r_i", means: "The pressure ratio of section i." },
      { sym: "i", means: "The index of a section, counted from the first suction: 1 to N." },
      { sym: "N", means: "The number of sections (groups of impellers between two coolers).  Sheet "
        + "key nStages." },
      { sym: "m", means: "The exponent (n - 1)/n of the path, which turns a pressure ratio into a "
        + "temperature ratio and a head." },
      { sym: "W", means: "The total shaft power of the sections.", unit: "W" },
      { sym: "c", means: "The factor common to all sections: mass flow, compressibility, gas "
        + "constant, suction temperature and mechanical loss over the exponent m and the polytropic "
        + "efficiency.  It does not depend on how the ratio is divided.", unit: "W" },
      { sym: "\\lambda", means: "The Lagrange multiplier of the constraint that the ratios multiply "
        + "to R; it is eliminated and never needed as a number." },
      { sym: "J", means: "The function minimised: the sum of the ratios to the power m, less the "
        + "constraint weighted by the multiplier." },
      { sym: "W_N", means: "The total shaft power of N equal sections.", unit: "W" },
    ],
    note: "Validity of the equal-ratio optimum: the same suction temperature, exponent, efficiency "
      + "and compressibility in every section, and no pressure lost between them.  Real trains depart "
      + "from it for a discharge limit on one section, fixed frame sizes, a gas that condenses in a "
      + "cooler, or cooling water that returns the gas warmer than the first suction.  Of these the "
      + "engine models the cooler pressure drops and a declared return temperature, and keeps the "
      + "ratios equal.",
  },
  {
    n: 9,
    title: "Power saved by staging",
    body: "With equal ratios and no cooler drops the total work of \\(N\\) sections relative to one "
      + "section over the whole ratio is the first relation below.  It falls with every added section "
      + "and tends to a limit, the work of a compression cooled continuously to the suction "
      + "temperature.  For \\(R\\) = 12 and the exponent of the reference service (\\(m\\) = 0.3785) "
      + "the ratio is 0.769 for two sections, 0.708 for three and 0.679 for four, and its limit is "
      + "0.602: the first intercooler saves 23 % of the work, the second a further 8 % of what "
      + "remains, the third 4 %.  The engine's design lies a few percent above these values because "
      + "each section must also recover the pressure lost in the cooler before it.  The work saved is "
      + "removed as heat in the intercoolers: the sheet lists the duty and pressure drop of each, and "
      + "their sum as Q_intercoolers.",
    formula: String.raw`\frac{W_N}{W_1}=\frac{N\left(R^{m/N}-1\right)}{R^{m}-1},\qquad
\lim_{N\to\infty}\frac{W_N}{W_1}=\frac{m\ln R}{R^{m}-1}`,
    where: [
      { sym: "W_1", means: "The shaft power of one section over the whole ratio, c times "
        + "(R^m - 1).", unit: "W" },
    ],
    note: "Example 8 evaluates the power for one to six sections of the current service with the "
      + "cooler drops, on this page, holding the exponent of the engine's first section; that is exact "
      + "at the engine's own number of sections and a constant-exponent estimate elsewhere, since the "
      + "engine computes the exponent of each section from the package again.  With the drops the power "
      + "does not fall indefinitely: every cooler loses at least 2 psi, which the next section must "
      + "recompress, so the power passes through a minimum, and at a low overall ratio it rises from the "
      + "first added section.  The saving is in shaft "
      + "power only: the coolers, the further casings and the piping between them are listed on the "
      + "sheet without area, cooling-water flow or cost.",
  },
];

export const COMPRESSION_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "not-a-selection",
    title: "The design sizes a machine; it does not select one.",
    body: "The staged design reads the application chart of Brown Fig 1-2 for the machine type and "
      + "counts impellers from a head per impeller.  Frame, speed, casing, vendor curve, surge and "
      + "stonewall margins and standard motor sizes are outside it: the driver is rated at 110 % of the "
      + "greatest power (Brown p.307).",
  },
  {
    id: "constant-exponent-away-from-the-engine",
    title: "The page's power for other numbers of sections holds one exponent.",
    body: "Example 8 keeps the exponent of the engine's first section for every section and every "
      + "number of sections.  It reproduces the engine at the engine's own design and is a "
      + "constant-exponent estimate for any other: the engine would compute the isentropic path of "
      + "each section on the package, and the heat capacity of the gas rises with temperature.",
  },
  {
    id: "equal-ratios-are-ideal",
    title: "Equal ratios are the optimum for equal suction temperatures and exponents.",
    body: "The derivation assumes the same exponent in every section and a return to the same "
      + "suction temperature.  A real train departs from it for frame sizes, limits and cooling "
      + "water; the cooler pressure drops and a declared return temperature are the departures the "
      + "engine models.",
  },
  {
    id: "intercoolers-are-listed-not-sized",
    title: "The intercoolers are listed, not sized as exchangers.",
    body: "The sheet gives each cooler's duty and pressure drop.  The cooler is not an item of the "
      + "plant: area, cooling-water flow and cost are outside the design, so the power saved is not "
      + "the money saved.",
  },
  {
    id: "single-phase-vapour",
    title: "The gas is a vapour in every section.",
    body: "The staged design tests no condensation between sections.  A wet gas, a gas near its "
      + "critical point or a compression that crosses a phase boundary is outside what the design "
      + "claims; the flowsheet unit stops on a liquid or two-phase suction and reports a discharge that "
      + "condenses.",
  },
  {
    id: "efficiency-is-declared",
    title: "The efficiencies are inputs.",
    body: "The polytropic efficiency 0.75 is Brown's starting estimate for a centrifugal section "
      + "(p.196); the flow-coefficient chart that would refine it is not used.  The flowsheet unit's "
      + "efficiency is a separate, isentropic input.  Neither is computed from the machine.",
  },
  {
    id: "polytropic-closed-form",
    title: "The polytropic power is a closed form, checked against the enthalpy rise.",
    body: "The staged design computes head, discharge temperature and power from the polytropic "
      + "relations with a mean compressibility; it does not integrate the real path.  The difference "
      + "from the package's enthalpy rise is printed for every section (stageN_dhCheck) and is the "
      + "measure of the approximation for the gas and pressures of the case.",
  },
];

/** The problems at the foot of the chapter.  Ids kept from the page's
 *  earlier form so that nothing that names them breaks. */
export const COMPRESSION_QUIZ: readonly QuizQuestion[] = [
  {
    id: "head-is-gas", steps: [4],
    q: "For a given suction state, pressure ratio and polytropic exponent, on what does the polytropic head depend?",
    options: [
      "On the number of impellers of the machine",
      "On the gas and the path only: suction temperature, molar mass, compressibility, ratio and exponent",
      "On the rating of the driver",
      "On the mechanical loss of the bearings and seals",
    ],
    correct: 1,
    feedback: "The head is the integral of v dP along the path and contains only properties of the "
      + "gas and of the path.  The machine sets the efficiency, which converts head into power, and the "
      + "number of impellers needed to deliver the head.",
  },
  {
    id: "which-efficiency", steps: [5],
    q: "A datasheet states an efficiency of 0.75 without its basis.  What follows for the power at a pressure ratio of 12?",
    options: [
      "The power is defined: the isentropic and polytropic efficiencies are the same number",
      "The power is not defined: at this ratio a polytropic 0.75 corresponds to an isentropic efficiency several points lower",
      "The power is defined once the machine is known to be centrifugal",
      "The power is defined once the gas is known to be ideal",
    ],
    correct: 1,
    feedback: "The isentropic efficiency compares with the reversible adiabatic path between the two "
      + "pressures; the polytropic efficiency holds along every element of the path.  They coincide "
      + "at a ratio close to 1 and separate as the ratio grows.",
    hint: "Evaluate the relation between the two efficiencies at a ratio near 1 and at a large ratio.",
    hintStep: 5,
  },
  {
    id: "temperature-limit", steps: [6],
    q: "What is the nature of the discharge-temperature limit that sets the number of sections?",
    options: [
      "A consequence of the second law",
      "A design decision, declared by the case, which machines are built above",
      "A constant, 519 K, for every centrifugal compressor",
      "A property of the gas alone",
    ],
    correct: 1,
    feedback: "The source that gives 475 degF calls the value arbitrary.  The limit reflects seals, "
      + "lubricant, materials and the stability of the gas; the case declares it, and through the "
      + "ratio limit of a section it fixes the number of sections.",
  },
  {
    id: "equal-ratios", steps: [8],
    q: "An ideal gas is cooled to the first suction temperature between sections of equal exponent and efficiency.  Which division of the overall ratio R among N sections needs the least work?",
    options: [
      "The largest ratio in the first section",
      "Equal ratios, each R^(1/N)",
      "The largest ratio in the last section",
      "Any division: the total work depends on R only",
    ],
    correct: 1,
    feedback: "The total work is a sum of identical convex functions of the logarithms of the "
      + "ratios, whose sum is fixed; its minimum is at equal ratios.  Designs depart from it for a "
      + "discharge limit, frame sizes or a warmer cooler return.",
  },
  {
    id: "diminishing", steps: [9],
    q: "For an overall ratio of 12 and (n - 1)/n = 0.3785, without cooler pressure drops, the first intercooler saves 23 % of the work of one section and the second a further 8 % of what remains.  What does the sequence tend to?",
    options: [
      "Each further section saves as much as the first",
      "The saving per section falls and the total tends to a limit, the work of continuously cooled compression",
      "Beyond two sections the work rises again",
      "The work tends to zero as the number of sections grows",
    ],
    correct: 1,
    feedback: "The ratio of the work of N sections to that of one tends to m ln R over R^m - 1, "
      + "0.602 here: no number of intercoolers saves more than 40 % of the work of one section at this "
      + "ratio and exponent.",
    origins: ["page"],
  },
];
