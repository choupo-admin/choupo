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
  The effectiveness-NTU chapter, as DATA (C535, the handbook form:
  docs/design/c535-handbook-chapter.md), so its statements can be asserted --
  prose is the part of a page that rots with nothing failing.

  One step per quantity or method, titled by it: the chart, the heat capacity
  rates, the maximum duty and the effectiveness, the number of transfer units,
  the effectiveness relations by flow arrangement, the outlet temperatures,
  the log-mean temperature difference, its correction factor, area against
  effectiveness, the temperature profile.  Each relation is stated as the
  engine's exchanger evaluates it (src/unitOperations/heatTransfer/
  HeatExchanger.cpp and htc/ShellTubeDesign.cpp); where the textbook relation
  differs, both are given and named.  The engine statements the text relies on
  are ENTU_CITES: a file and a fragment of it, never a line number, held to
  the source by tests/epsilonNtuLesson.test.ts.

  Every arithmetic claim is recomputed from the page's own `epsilonNtu` in the
  tests; the worked examples are drawn by EpsilonNtuTool.tsx from the engine's
  run, so no number of a run is typed here.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** One citation of the engine: the file must hold the fragment. */
export interface EntuCite { readonly file: string; readonly contains: string }

const HX = "src/unitOperations/heatTransfer/HeatExchanger.cpp";
const STD = "src/unitOperations/heatTransfer/htc/ShellTubeDesign.cpp";

/** The engine statements the sections rely on (a fragment, never a line number). */
export const ENTU_CITES: Readonly<Record<string, EntuCite>> = {
  phaseOfCp: { file: HX, contains: "const bool liquid = (s.vf < 0.5);" },
  capacityRate: { file: HX, contains: "const scalar C0 = s0.F * 1000.0 * Cp0;" },
  twoPasses: { file: HX, contains: "for (int pass = 0; pass < 2; ++pass)" },
  meanTemperature: { file: HX, contains: "Tm0 = 0.5 * (s0.T + (zeroHot ? Th_out : Tc_out));" },
  hotByTemperature: { file: HX, contains: "const bool   zeroHot = (s0.T >= s1.T);" },
  ratio: { file: HX, contains: "Cr  = Cmin / Cmax;" },
  ntu: { file: HX, contains: "NTU = U * A / Cmin;" },
  duty: { file: HX, contains: "Q      = eps * Cmin * (Th_in - Tc_in);" },
  relationCall: { file: HX, contains: "eps = shellTubeDesign::effectiveness(NTU, Cr, tubePasses, counter);" },
  passesSelect: { file: STD, contains: "if (passes >= 2)" },
  oneTwo: { file: STD, contains: "return 2.0 / ((1.0 + Cr) + root * (1.0 + E) / (1.0 - E));" },
  unitySwitch: { file: STD, contains: "if (std::abs(1.0 - Cr) < 1.0e-9) return NTU / (1.0 + NTU);" },
  counter: { file: STD, contains: "return (1.0 - e) / (1.0 - Cr * e);" },
  cocurrent: { file: STD, contains: "return (1.0 - std::exp(-NTU * (1.0 + Cr))) / (1.0 + Cr);" },
  arrangementRefused: { file: HX, contains: "is not an arrangement this unit implements." },
  outletInverted: { file: HX, contains: "Th_out = invert(sHot,  -Q / (sHot.F  * 1000.0), Th_out, vfHotOut,  pinHotOut);" },
  secondLaw: { file: HX, contains: "answer violates the second law" },
  lmtdApproaches: { file: HX, contains: "const scalar dT1 = counter ? (Th_in - Tc_out) : (Th_in - Tc_in);" },
  lmtd: { file: HX, contains: "else if (dT1 > 0.0 && dT2 > 0.0)  LMTD = (dT1 - dT2) / std::log(dT1 / dT2);" },
  lmtdZero: { file: HX, contains: "else                              LMTD = 0.0;" },
  phaseChangeAnnounced: { file: HX, contains: "a side changed phase: " },
  notACheck: { file: HX, contains: "U.A.LMTD is NOT a check here" },
  impliedF: { file: HX, contains: "implied F = Q /" },
  correctionRS: { file: STD, contains: "c.S = dCold / (T1 - t1);" },
  correctionF: { file: STD, contains: "c.F = root * std::log(a) / ((R - 1.0) * lg);" },
  correctionUnity: { file: STD, contains: "c.F = (S * s2 / (1.0 - S)) / std::log(num / den);" },
  correctionIsothermal: { file: STD, contains: "if (std::abs(dHot) <= 1.0e-9 * scale || std::abs(dCold) <= 1.0e-9 * scale)" },
  correctionCaller: { file: "src/postProcessing/sizing/ShellTubeHX.cpp",
    contains: "Fc = shellTubeDesign::oneTwoCorrection(Thi, Tho, tci, tco);" },
  designOnDuty: { file: HX, contains: "return epsv * Cmin * dTin;" },
  profileEqualDuty: { file: HX, contains: "const scalar qk = Q * k / (Ms - 1);" },
  profileFlag: { file: HX, contains: 'kpis_["profile_segmentwise"] = segmentProfile ? 1.0 : 0.0;' },
  profileFallback: { file: HX, contains: "return expShape ? (1.0 - std::pow(r, x)) / (1.0 - r) : x;" },
};

/** The chapter's first paragraph: its summary (the one number follows it on the page, live). */
export const ENTU_OPENING = "The effectiveness-NTU method rates a two-stream heat exchanger: given the "
  + "two inlet states, the overall heat-transfer coefficient \\(U\\) and the area \\(A\\), it gives the "
  + "duty \\(Q\\) and the two outlet temperatures without iteration.  The duty is written as a fraction "
  + "\\(\\varepsilon\\), the effectiveness, of the largest duty the two inlets allow: "
  + "\\(Q = \\varepsilon\\,C_\\mathrm{min}(T_{h,\\mathrm{in}} - T_{c,\\mathrm{in}})\\), with "
  + "\\(C_\\mathrm{min}\\) the smaller of the two heat capacity rates.  For a given flow arrangement "
  + "\\(\\varepsilon\\) is a function of two dimensionless groups only, the number of transfer units "
  + "\\(\\mathrm{NTU} = UA/C_\\mathrm{min}\\) and the capacity-rate ratio "
  + "\\(C_r = C_\\mathrm{min}/C_\\mathrm{max}\\).  The log-mean temperature difference (LMTD) method "
  + "states the same balances with the four terminal temperatures as data and is the form used for "
  + "sizing.  The chart below plots \\(\\varepsilon\\) against NTU for three arrangements; the point is "
  + "the engine's solution of a counter-current water-water exchanger, set by the controls beside it.";

export const ENTU_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Effectiveness chart",
    body: "Abscissa: the number of transfer units, NTU = UA/C_min, dimensionless, from 0 to 6.  "
      + "Ordinate: the effectiveness ε, dimensionless, from 0 to 1.  Three families of curves are "
      + "drawn, one per flow arrangement (counter-current, co-current, one shell pass with two tube "
      + "passes), each at capacity-rate ratios C_r = 0, 0.25, 0.5, 0.75 and 1; the value of C_r is "
      + "written at the right end of each counter-current curve.  The curves are the closed forms "
      + "of the section on effectiveness relations, evaluated on this page.  The point is the "
      + "engine's result for one exchanger: its NTU, its ε and its C_r are read from the run, and the "
      + "badge beside them names the arrangement whose closed form reproduces the engine's ε to "
      + "1e-9.  The run is the tutorial case steady/heat/heatExchanger01_water_water, a "
      + "counter-current exchanger with liquid water on both sides at 2 bar, solved in the browser "
      + "with the six values of the controls: area, overall coefficient, and the molar flow and "
      + "inlet temperature of each stream.  Area and U move the point along the NTU axis; the two "
      + "flows change C_min and C_r; the inlet temperatures change the duty and leave the point "
      + "where it is, except through the temperature dependence of the heat capacities.  Under the "
      + "chart, the hot and cold temperatures along the exchanger, as the engine publishes them.",
    note: "Every relation of this chapter is stated as the engine evaluates it, in "
      + "src/unitOperations/heatTransfer/HeatExchanger.cpp and "
      + "src/unitOperations/heatTransfer/htc/ShellTubeDesign.cpp; where the textbook relation "
      + "differs, both are given and named.",
  },
  {
    n: 2,
    title: "Heat capacity rates",
    body: "The heat capacity rate \\(C\\) of a stream is the heat it takes up or gives up per unit "
      + "change of its temperature, in W/K.  A single-phase stream of constant heat capacity "
      + "changes temperature by \\(Q/C\\) when it exchanges the duty \\(Q\\), so of two streams "
      + "exchanging the same duty the one with the smaller \\(C\\) changes temperature more.  The "
      + "smaller of the two is \\(C_\\mathrm{min}\\), the larger \\(C_\\mathrm{max}\\), and their "
      + "ratio \\(C_r\\) lies between 0 and 1: \\(C_r = 1\\) is a balanced exchanger, in which both "
      + "streams change temperature equally; \\(C_r \\to 0\\) is a stream whose temperature does "
      + "not change, either because its flow is very large or because it condenses or boils at "
      + "constant temperature.  The engine forms \\(C\\) on a molar basis: the molar flow of the "
      + "stream times the mole-fraction average of the component heat capacities, read from the "
      + "liquid heat-capacity records when the inlet vapour fraction is below 0.5 and from the "
      + "ideal-gas records otherwise.  Each heat capacity is evaluated at the arithmetic mean of "
      + "the stream's inlet and outlet temperatures: a first pass at the inlet temperature gives "
      + "provisional outlets, and a second pass at the resulting mean temperatures gives the values "
      + "used.  The hot stream is the one with the higher inlet temperature, whatever the order "
      + "in which the two inputs are declared.",
    formula: String.raw`\begin{aligned}
C &= \dot n\, c_p \qquad [\text{W/K}]\\[2pt]
C_\mathrm{min} &= \min(C_\mathrm{hot},\, C_\mathrm{cold}) \qquad C_\mathrm{max} = \max(C_\mathrm{hot},\, C_\mathrm{cold})\\[2pt]
C_r &= \frac{C_\mathrm{min}}{C_\mathrm{max}} \qquad 0 < C_r \le 1
\end{aligned}`,
    where: [
      { sym: "C", means: "Heat capacity rate of a stream.", unit: "W/K" },
      { sym: "\\dot n", means: "Molar flow of the stream.", unit: "mol/s" },
      { sym: "c_p", means: "Molar heat capacity of the stream in its inlet phase, at its mean "
        + "temperature.", unit: "J/(mol K)" },
      { sym: "C_\\mathrm{hot} \\,/\\, C_\\mathrm{cold}",
        means: "Heat capacity rates of the hot and of the cold stream; the engine reports them "
        + "as C_hot and C_cold.", unit: "W/K" },
      { sym: "C_\\mathrm{min} \\,/\\, C_\\mathrm{max}",
        means: "The smaller and the larger of the two heat capacity rates.", unit: "W/K" },
      { sym: "C_r", means: "Capacity-rate ratio; the engine reports it as C_r." },
    ],
    note: "Textbook form: \\(C = \\dot m\\,c_p\\) with the mass flow and the specific heat "
      + "capacity; the product is the same.  Two differences are particular to the engine.  "
      + "(1) The heat capacity is that of the inlet phase and carries no latent term and, for a "
      + "vapour, no pressure dependence (the ideal-gas value), so \\(C\\) describes a sensible "
      + "duty only.  (2) A component that is present in a stream without a heat-capacity record "
      + "for that phase stops the run with a message naming it; it is not counted as zero.",
  },
  {
    n: 3,
    title: "Maximum duty and effectiveness",
    body: "The second law bounds the outlet temperatures: the hot stream cannot leave below the "
      + "cold inlet temperature and the cold stream cannot leave above the hot inlet temperature.  "
      + "The largest temperature change open to either stream is therefore "
      + "\\(T_{h,\\mathrm{in}} - T_{c,\\mathrm{in}}\\).  Only the stream with the smaller heat "
      + "capacity rate can undergo it: if the stream with the larger rate did, the energy balance "
      + "would take the other stream past its partner's inlet temperature.  The maximum duty is "
      + "thus \\(C_\\mathrm{min}\\) times the difference of the inlet temperatures; it is the duty "
      + "of a counter-current exchanger of infinite area.  The effectiveness \\(\\varepsilon\\) is "
      + "the duty as a fraction of that maximum, so the duty follows from the two inlet "
      + "temperatures once \\(\\varepsilon\\) is known.  The engine evaluates the third relation "
      + "below as written.",
    formula: String.raw`\begin{aligned}
Q_\mathrm{max} &= C_\mathrm{min} (T_{h,\mathrm{in}} - T_{c,\mathrm{in}}) \qquad [\text{W}]\\[2pt]
\varepsilon &= \frac{Q}{Q_\mathrm{max}} \qquad 0 \le \varepsilon \le 1\\[2pt]
Q &= \varepsilon\, C_\mathrm{min} (T_{h,\mathrm{in}} - T_{c,\mathrm{in}})
\end{aligned}`,
    where: [
      { sym: "Q_\\mathrm{max}", means: "Largest duty the two inlet states allow.", unit: "W" },
      { sym: "T_{h,\\mathrm{in}} \\,/\\, T_{c,\\mathrm{in}}",
        means: "Inlet temperatures of the hot and of the cold stream.", unit: "K" },
      { sym: "\\varepsilon", means: "Effectiveness; the engine reports it as effectiveness." },
      { sym: "Q", means: "Duty: heat transferred from the hot stream to the cold stream.",
        unit: "W" },
    ],
    note: "The effectiveness is not a thermodynamic efficiency.  It is a fraction of the "
      + "largest duty the second law allows and says nothing about the {@exergy-destruction|exergy destroyed}: heat "
      + "crosses a finite temperature difference at every \\(\\varepsilon\\) below 1.  Only a "
      + "balanced counter-current exchanger closes the temperature difference everywhere as "
      + "\\(\\varepsilon \\to 1\\); any other arrangement at its limiting effectiveness still "
      + "transfers heat across a finite difference.",
  },
  {
    n: 4,
    title: "Number of transfer units",
    defines: [
      { id: "number-of-transfer-units", name: "Number of transfer units (NTU) of an exchanger", terms: ["NTU"] },
    ],
    body: "The number of transfer units, NTU, is the thermal conductance of the exchanger, \\(UA\\) in "
      + "W/K, divided by the smaller heat capacity rate.  It is the dimensionless size of the "
      + "exchanger: the area is measured against the stream that limits the exchange, so the same "
      + "exchanger has a large NTU on a small flow and a small NTU on a large one.  Doubling the "
      + "area or the overall coefficient doubles NTU.  In the mode this page runs, \\(U\\) and "
      + "\\(A\\) are declared in the unit's `operation` block (`U`, `area`); both must be positive "
      + "or the run stops.  \\(U\\) is one number for the whole area.",
    formula: String.raw`\mathrm{NTU} = \frac{U A}{C_\mathrm{min}}`,
    where: [
      { sym: "\\mathrm{NTU}", means: "Number of transfer units; the engine reports it as NTU." },
      { sym: "U", means: "{@overall-heat-transfer-coefficient|Overall heat-transfer coefficient}, from the hot fluid to the cold "
        + "fluid through the wall.", unit: "W/(m2 K)" },
      { sym: "A", means: "Heat-transfer area, on the basis to which U is referred.", unit: "m2" },
    ],
    note: "The unit has two further modes that produce \\(U\\) instead of reading it: "
      + "`model geometry` computes one \\(U\\) from a declared tube bundle, the film coefficients "
      + "of both sides and the wall; `model BellDelaware` rates the shell side by that method.  "
      + "In all modes the duty then follows from the same effectiveness relation.",
  },
  {
    n: 5,
    title: "Effectiveness relations by flow arrangement",
    body: "For streams of constant heat capacity rate and a constant \\(U\\), integration of the "
      + "two stream balances over the area gives \\(\\varepsilon\\) as a function of NTU and "
      + "\\(C_r\\) for each flow arrangement.  The engine holds three relations, in one function "
      + "(shellTubeDesign::effectiveness).  Counter-current flow is the default "
      + "(`flow counter`); co-current flow is declared `flow co`; a declared `passes` of 2 or more "
      + "selects the relation for one shell pass and an even number of tube passes, whatever the "
      + "`flow` word.  The counter-current relation is indeterminate at \\(C_r = 1\\) and is "
      + "replaced by its limit when \\(|1 - C_r| < 10^{-9}\\).  At \\(C_r = 0\\) the three relations "
      + "reduce to the same expression: with one stream at constant temperature the arrangement "
      + "is immaterial.  As NTU increases, the counter-current effectiveness tends to 1 at every "
      + "\\(C_r\\); the co-current effectiveness tends to \\(1/(1 + C_r)\\), the state in which both "
      + "streams leave at the same temperature; the 1-2 effectiveness tends to "
      + "\\(2/(1 + C_r + \\sqrt{1 + C_r^2})\\).  At equal NTU and \\(C_r > 0\\) the order is "
      + "counter-current, then 1-2, then co-current.",
    formula: String.raw`\begin{array}{ll}
\text{counter-current} & \varepsilon = \dfrac{1 - \exp[-\mathrm{NTU}(1 - C_r)]}{1 - C_r \exp[-\mathrm{NTU}(1 - C_r)]}, \qquad \varepsilon = \dfrac{\mathrm{NTU}}{1 + \mathrm{NTU}} \ \text{ at } C_r = 1\\[10pt]
\text{co-current} & \varepsilon = \dfrac{1 - \exp[-\mathrm{NTU}(1 + C_r)]}{1 + C_r}\\[10pt]
\text{1 shell pass, 2, 4, ... tube passes} & \varepsilon = \dfrac{2}{1 + C_r + \sqrt{1 + C_r^2}\ \dfrac{1 + E}{1 - E}}, \qquad E = \exp\!\left(-\mathrm{NTU} \sqrt{1 + C_r^2}\right)\\[10pt]
C_r = 0 \text{, any arrangement} & \varepsilon = 1 - \exp(-\mathrm{NTU})
\end{array}`,
    where: [
      { sym: "E", means: "Abbreviation defined on the same line: the exponential term of the "
        + "1-2 relation." },
    ],
    note: "Differences from the textbook.  (1) The 1-2 relation is applied to any declared "
      + "number of tube passes from 2 upwards, odd numbers included; the textbook relation is "
      + "derived for two passes and is accepted for 4, 6, ... passes.  (2) Cross-flow and "
      + "exchangers with more than one shell pass have relations in the handbooks and none in "
      + "this unit: a `flow` word outside the accepted set stops the run with a message that "
      + "lists the accepted words.  (3) The capacity-rate ratio of a run is never exactly zero, "
      + "because both streams have a finite sensible heat capacity rate; the \\(C_r = 0\\) curve "
      + "of the chart is the limit of the relations, not a state the unit computes for a "
      + "condensing or boiling stream.",
  },
  {
    n: 6,
    title: "Outlet temperatures",
    body: "With the duty known, the outlet state of each stream follows from its energy "
      + "balance.  At constant heat capacity rate the outlet temperatures are the first line "
      + "below.  The engine uses that line only to obtain the mean temperatures at which the heat "
      + "capacities are evaluated.  The outlet states it publishes satisfy the second line: the "
      + "molar enthalpy of each outlet, evaluated with the thermodynamic package of the case at "
      + "the stream's pressure and composition, equals the inlet enthalpy less (hot) or plus "
      + "(cold) the duty per mole.  The temperature is found by bisection, with a phase "
      + "equilibrium calculation at each trial temperature, so the outlet vapour fraction is a "
      + "result.  The enthalpy balance of the unit therefore closes with the same enthalpy "
      + "function as every other balance of the flowsheet.  Flow, composition and pressure pass "
      + "through unchanged.  The outlets are then tested against the second law at the "
      + "terminals: a hot outlet below the temperature of the cold stream at the same end (the "
      + "cold inlet in counter-current flow, the cold outlet in co-current flow), or a cold "
      + "outlet above the hot inlet, stops the run.",
    formula: String.raw`\begin{array}{ll}
\text{constant } C & T_{h,\mathrm{out}} = T_{h,\mathrm{in}} - \dfrac{Q}{C_\mathrm{hot}}, \qquad T_{c,\mathrm{out}} = T_{c,\mathrm{in}} + \dfrac{Q}{C_\mathrm{cold}}\\[10pt]
\text{engine} & h(T_{h,\mathrm{out}}) = h(T_{h,\mathrm{in}}) - \dfrac{Q}{\dot n_h}, \qquad h(T_{c,\mathrm{out}}) = h(T_{c,\mathrm{in}}) + \dfrac{Q}{\dot n_c}
\end{array}`,
    where: [
      { sym: "T_{h,\\mathrm{out}} \\,/\\, T_{c,\\mathrm{out}}",
        means: "Outlet temperatures of the hot and of the cold stream; the engine reports "
        + "them as T_hot_out and T_cold_out.", unit: "K" },
      { sym: "h", means: "Molar enthalpy of a stream at its pressure and composition, from "
        + "the thermodynamic package of the case.", unit: "J/mol" },
      { sym: "\\dot n_h \\,/\\, \\dot n_c",
        means: "Molar flows of the hot and of the cold stream.", unit: "mol/s" },
    ],
    note: "The two lines give the same temperatures when the enthalpy of the package is the "
      + "integral of the heat capacity used to form \\(C\\).  They differ when the heat capacity "
      + "varies between inlet and outlet, when the package applies a pressure correction to a "
      + "vapour, and when a stream crosses its {@saturation|saturation line}.  In the last case the duty is "
      + "still the sensible one of the inlet phase: it is not the duty of a condenser or of an "
      + "evaporator, and the run announces it, naming the side and the two phases.",
  },
  {
    n: 7,
    title: "Log-mean temperature difference",
    defines: [
      { id: "log-mean-difference", name: "Log-mean temperature difference",
        terms: ["log-mean temperature difference", "LMTD", "log-mean difference"] },
    ],
    body: "For a counter-current or a co-current exchanger with constant \\(U\\) and constant "
      + "heat capacity rates, the local temperature difference between the streams varies "
      + "exponentially with the area traversed, and the duty equals \\(UA\\) times the log-mean "
      + "of the differences at the two ends.  This is the same integration that gives the "
      + "effectiveness relation of the arrangement: the two statements are algebraically "
      + "equivalent.  They differ in the data they take.  The log-mean difference needs the four "
      + "terminal temperatures, so the LMTD form is direct for sizing (temperatures specified, "
      + "area sought) and iterative for rating (area specified, outlets sought); the "
      + "effectiveness form is direct for rating.  The engine rates: it obtains the duty from "
      + "the effectiveness, then the outlets from the enthalpy, and computes the log-mean "
      + "difference last, on those outlets.  It reports LMTD, and prints the product "
      + "\\(UA\\,\\Delta T_\\mathrm{lm}\\) beside the duty with their relative difference.  When "
      + "the two end differences are equal within \\(10^{-9}\\) K the log-mean is their common "
      + "value; when either is zero or negative the reported LMTD is 0.",
    formula: String.raw`\begin{aligned}
\Delta T_\mathrm{lm} &= \frac{\Delta T_1 - \Delta T_2}{\ln(\Delta T_1 / \Delta T_2)} \qquad [\text{K}]\\[4pt]
\text{counter-current:}\quad \Delta T_1 &= T_{h,\mathrm{in}} - T_{c,\mathrm{out}}, \qquad \Delta T_2 = T_{h,\mathrm{out}} - T_{c,\mathrm{in}}\\[2pt]
\text{co-current:}\quad \Delta T_1 &= T_{h,\mathrm{in}} - T_{c,\mathrm{in}}, \qquad \Delta T_2 = T_{h,\mathrm{out}} - T_{c,\mathrm{out}}\\[4pt]
Q &= U A\, \Delta T_\mathrm{lm}
\end{aligned}`,
    where: [
      { sym: "\\Delta T_\\mathrm{lm}",
        means: "Log-mean temperature difference; the engine reports it as LMTD.", unit: "K" },
      { sym: "\\Delta T_1 \\,/\\, \\Delta T_2",
        means: "Temperature differences between the hot and the cold stream at the two ends "
        + "of the exchanger.", unit: "K" },
    ],
    note: "Validity of \\(Q = UA\\,\\Delta T_\\mathrm{lm}\\): one pass, purely counter-current or "
      + "co-current, constant \\(U\\), and each stream either of constant heat capacity rate or "
      + "at constant temperature.  A pure fluid condensing or boiling at constant temperature "
      + "against a single-phase stream satisfies it exactly (\\(C_r = 0\\), "
      + "\\(\\varepsilon = 1 - \\exp(-\\mathrm{NTU})\\)).  It does not hold where the temperature "
      + "of a stream is not linear in the heat exchanged: a desuperheating or {@subcooling|subcooling} zone "
      + "beside a condensing one, a condensation temperature that glides, strongly varying "
      + "properties; such an exchanger is divided into zones and each is treated alone.  In the "
      + "engine the product \\(UA\\,\\Delta T_\\mathrm{lm}\\) and the duty agree only as far as the "
      + "heat capacity rates are constant, because the duty is formed on mean heat capacities "
      + "and the outlets on the enthalpy.  When a side changes phase the run states that the "
      + "product is no check of the duty.",
  },
  {
    n: 8,
    title: "LMTD correction factor",
    body: "In an exchanger with one shell pass and two tube passes, one tube pass runs "
      + "counter-current to the shell fluid and the other co-current.  The duty is written with "
      + "the counter-current log-mean difference of the terminal temperatures multiplied by a "
      + "correction factor \\(F \\le 1\\), a function of two temperature ratios \\(R\\) and "
      + "\\(S\\).  \\(R\\) is the ratio of the temperature changes of the two streams, equal to "
      + "\\(C_\\mathrm{cold}/C_\\mathrm{hot}\\); \\(S\\) is the temperature change of the cold stream "
      + "as a fraction of the difference of the inlet temperatures.  \\(F\\) is the ratio of the "
      + "area a counter-current exchanger needs for the same terminal temperatures to the area "
      + "of the 1-2 exchanger; in terms of the effectiveness relations it is the counter-current "
      + "NTU that gives the effectiveness of the 1-2 exchanger, divided by the NTU of the 1-2 "
      + "exchanger (last line below).  The engine uses the correction factor in two places.  The "
      + "exchanger unit does not evaluate \\(F(R, S)\\): with `passes` of 2 or more it takes the "
      + "duty from the 1-2 effectiveness relation and prints the factor implied by its result, "
      + "\\(Q/(UA\\,\\Delta T_\\mathrm{lm})\\).  The shell-and-tube sizing pass of the "
      + "post-processor evaluates \\(F(R, S)\\) by the closed form below "
      + "(shellTubeDesign::oneTwoCorrection): it returns \\(F = 1\\) when either stream is "
      + "isothermal, and reports the terminal temperatures as infeasible for a 1-2 exchanger "
      + "when an argument of a logarithm is not positive or \\(F\\) falls outside \\((0, 1]\\).",
    formula: String.raw`\begin{aligned}
Q &= U A\, F\, \Delta T_\mathrm{lm} \qquad (\Delta T_\mathrm{lm} \text{ counter-current})\\[4pt]
R &= \frac{T_{h,\mathrm{in}} - T_{h,\mathrm{out}}}{T_{c,\mathrm{out}} - T_{c,\mathrm{in}}} \qquad S = \frac{T_{c,\mathrm{out}} - T_{c,\mathrm{in}}}{T_{h,\mathrm{in}} - T_{c,\mathrm{in}}}\\[4pt]
F &= \frac{\sqrt{R^2 + 1}}{R - 1}\ \frac{\ln\dfrac{1 - S}{1 - R S}}{\ln\dfrac{2 - S\,(R + 1 - \sqrt{R^2 + 1})}{2 - S\,(R + 1 + \sqrt{R^2 + 1})}} \qquad (R \ne 1)\\[4pt]
F &= \frac{S \sqrt{2}}{1 - S}\ \frac{1}{\ln\dfrac{2 - S\,(2 - \sqrt{2})}{2 - S\,(2 + \sqrt{2})}} \qquad (R = 1)\\[4pt]
F &= \frac{\mathrm{NTU}_\mathrm{cc}(\varepsilon, C_r)}{\mathrm{NTU}}, \qquad \mathrm{NTU}_\mathrm{cc} = \frac{1}{1 - C_r} \ln\frac{1 - \varepsilon\, C_r}{1 - \varepsilon}
\end{aligned}`,
    where: [
      { sym: "F", means: "LMTD correction factor of the arrangement." },
      { sym: "R", means: "Ratio of the temperature change of the hot stream to that of the "
        + "cold stream." },
      { sym: "S", means: "Temperature change of the cold stream divided by the difference of "
        + "the two inlet temperatures." },
      { sym: "\\mathrm{NTU}_\\mathrm{cc}",
        means: "Number of transfer units a counter-current exchanger needs to reach the "
        + "effectiveness ε at the ratio C_r; ε/(1 − ε) at C_r = 1." },
    ],
    note: "The engine applies \\(R = 1\\) within \\(10^{-6}\\).  The handbooks define the two "
      + "ratios on the shell-side and tube-side temperatures; for one shell pass and an even "
      + "number of tube passes the factor is the same whichever fluid is in the shell, and the "
      + "engine writes them on the hot and cold streams.  The implied factor the unit prints "
      + "equals \\(F(R, S)\\) only for constant heat capacity rates and with `flow counter`: its "
      + "log-mean difference is formed on the end differences of the declared `flow` word.",
  },
  {
    n: 9,
    title: "Area and effectiveness",
    body: "At fixed \\(C_r\\) the effectiveness rises with NTU at a decreasing rate: each "
      + "addition of area acts on a smaller remaining temperature difference.  For "
      + "counter-current flow at \\(C_r = 0.5\\), the first three transfer units give an "
      + "effectiveness of 0.87 and the next three add 0.10.  The inverse relations give the size "
      + "for a required effectiveness.  The counter-current one, \\(\\mathrm{NTU}_\\mathrm{cc}\\) of "
      + "the previous section, is finite for every \\(\\varepsilon < 1\\).  The co-current one "
      + "(below) exists only for \\(\\varepsilon < 1/(1 + C_r)\\): at \\(C_r = 0.5\\) a co-current "
      + "exchanger cannot reach \\(\\varepsilon = 0.7\\) at any area, because its ceiling is "
      + "1/(1 + C_r) = 0.667.  The required area is then \\(A = \\mathrm{NTU}\\,C_\\mathrm{min}/U\\).  "
      + "In the engine a required outlet temperature is met either by a design specification on "
      + "`area`, or by `model design`, which sizes a tube bundle so that the duty delivered by "
      + "the effectiveness relation, the 1-2 relation included, reaches the required one.",
    formula: String.raw`\text{co-current:}\quad \mathrm{NTU} = -\frac{\ln[1 - \varepsilon\,(1 + C_r)]}{1 + C_r} \qquad \varepsilon < \frac{1}{1 + C_r}`,
    note: "The economic size is not on this chart.  Area is capital, recovered duty is an "
      + "operating saving, and the pressure drop of a larger exchanger is pumping power; the "
      + "optimum depends on prices and on the pressure drop, neither of which enters the "
      + "effectiveness relations.",
  },
  {
    n: 10,
    title: "Temperature profile along the area",
    body: "The engine publishes the temperatures of the two streams at 21 nodes.  The exchanger "
      + "is divided into 20 segments of equal duty; at each node the state of each stream is "
      + "obtained by the same enthalpy inversion as the outlets, at the inlet enthalpy less or "
      + "plus the duty exchanged up to that node, so the energy balance closes segment by "
      + "segment and the end nodes are the published inlets and outlets.  The position "
      + "coordinate is the cumulative conductance: each segment takes \\(U\\,\\mathrm{d}A\\) equal to "
      + "its duty divided by its own log-mean difference, and the sum is normalised to 1.  The "
      + "run reports the sum as UA_segments, to compare with the declared \\(UA\\), and the "
      + "smallest difference between the streams over the nodes as dT_min_segments; the latter "
      + "can be smaller than both end differences, for instance when a stream changes phase "
      + "inside the exchanger.  Position 0 is the hot inlet; in counter-current flow the cold stream leaves "
      + "there.",
    note: "For a stream without an enthalpy datum the engine publishes instead the constant-\\(C\\) "
      + "exponential profile fixed by the four end temperatures, reports profile_segmentwise = 0 "
      + "and states in the run's output that the profile is illustrative.",
  },
];

export const ENTU_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "sensible-only",
    title: "Sensible duty",
    body: "The exchanger's duty comes from sensible capacity rates: each "
      + "stream's c_p is read from the phase its vapour fraction declares "
      + "(liquid below 0.5, ideal gas above), and flow, composition and "
      + "pressure pass through unchanged. A condensing or boiling stream, "
      + "the physical C_r = 0, is not something this unit solves in its "
      + "ε-NTU. The outlet state is found afterwards from the enthalpy, so a "
      + "stream may leave partly boiled (a pure one at its saturation "
      + "temperature, its vapour fraction carried as a pin), but the duty "
      + "that boiled it came from a sensible c_p, so such a duty is not the "
      + "duty of a condenser or an evaporator, and the engine says so: when "
      + "either outlet leaves in a different phase from its inlet, the run "
      + "announces that the duty (not only the outlet) rests on a sensible "
      + "model and that U·A·LMTD is no check there. On this page's case "
      + "the controls keep both sides liquid (the hot inlet stops at 390 K, "
      + "below the 393 K saturation of water at the case's 2 bar). With the "
      + "controls, C_r = 0 is approached only by reducing one flow, which reaches "
      + "the same ratio but not the same physics: a stream of small flow changes "
      + "temperature through the whole difference while the other side "
      + "barely changes, whereas a boiling stream stays at its temperature because "
      + "its heat goes into latent change.",
  },
  {
    id: "constant-U",
    title: "Constant overall coefficient U",
    body: "U is a single declared number, used unchanged along the entire "
      + "area; the 21-node temperature profile under the chart is computed "
      + "with it. A real U varies along the exchanger with "
      + "velocity, viscosity and wall temperature. Each stream's c_p is "
      + "re-evaluated at its own mean temperature (two passes), so the "
      + "capacity rates are mean-temperature values; U gets no such "
      + "treatment. The unit's separate geometry mode computes one U from a "
      + "tube bundle and its correlations, but it is still one U. The chapter Heat transfer between two streams builds U from its film, fouling and wall resistances.",
  },
  {
    id: "no-fouling",
    title: "Fouling resistance",
    body: "The overall resistance carries a film on each side and, in "
      + "geometry mode, the tube wall. In the epsNTU mode this page runs "
      + "there is no fouling term and no cleanliness factor, so every number "
      + "here describes a clean exchanger. The geometry "
      + "mode accepts an optional fouling resistance per side, and the "
      + "sizing pass's detailed design requires one: the extra area a real "
      + "design carries is usually decided by that term.",
  },
  {
    id: "no-pressure-drop",
    title: "Pressure drop",
    body: "Outlet streams leave at their inlet pressure. In geometry mode the "
      + "unit computes Kern tube- and shell-side pressure drops and publishes "
      + "them as KPIs, but they are reported and not applied: nothing "
      + "downstream sees them. In the epsNTU mode this page runs, no pressure "
      + "drop is computed at all. Pumping power is the other half of the area "
      + "trade-off of the section on area and effectiveness, and it is not on this chart.",
  },
  {
    id: "arrangements",
    title: "Flow arrangements",
    body: "Counter-current, co-current, and 1 shell pass / 2N tube passes "
      + "(reached by declaring passes ≥ 2). Crossflow, either fluid mixed or "
      + "unmixed, is not implemented, and neither is any multi-shell "
      + "arrangement. The unit reads `flow` as a single word: co, cocurrent "
      + "and parallel are co-current, counter and countercurrent are "
      + "counter-current, and any other word (crossflow, a capital Co, a "
      + "typo) is refused by name, with the accepted set in the message. "
      + "An earlier version fell back to counter-current instead, which is the "
      + "optimistic arrangement, so a typo undersized the exchanger "
      + "at exit 0.",
  },
];

/** The problems at the end of the chapter (the quiz of C158; optional). */
export const ENTU_QUIZ: readonly QuizQuestion[] = [
  {
    id: "why-entu", steps: [7],
    q: "For a rating problem (inlets, U and A given; outlets sought), why is the effectiveness form direct and the LMTD form iterative?",
    options: [
      "The log-mean difference needs the four terminal temperatures, and in a rating problem the two outlets are the unknowns",
      "The LMTD form does not satisfy the energy balance",
      "The effectiveness form needs neither U nor A",
      "The log-mean difference is defined only for co-current flow",
    ],
    correct: 0,
    feedback: "The log-mean difference is built from the temperature differences at the two "
      + "ends, which contain the outlets; the effectiveness form is the same integration "
      + "solved for the duty in terms of the two inlets.",
    hint: "List the temperatures each form takes as data.",
    hintStep: 7,
  },
  {
    id: "cmin", steps: [3],
    q: "Which heat capacity rate sets the largest possible duty?",
    options: [
      "The larger one",
      "The smaller one, C_min",
      "Their sum",
      "Neither: only the temperatures matter",
    ],
    correct: 1,
    feedback: "No stream can leave beyond the other's inlet temperature; the stream with the "
      + "smaller heat capacity rate reaches that bound first, so Q_max is C_min times the "
      + "difference of the inlet temperatures.",
  },
  {
    id: "not-efficiency", steps: [3],
    q: "Is the effectiveness a thermodynamic efficiency?",
    options: [
      "Yes, it measures lost work",
      "No: it is a fraction of the largest duty the second law allows and says nothing about the exergy destroyed",
      "Yes, but only for counter-current flow",
      "It equals NTU",
    ],
    correct: 1,
    feedback: "The effectiveness is the ratio of the duty to the maximum duty; heat still "
      + "crosses a finite temperature difference at every effectiveness below 1.",
  },
  {
    id: "cr-zero", steps: [5],
    q: "At which capacity-rate ratio do the three arrangements give the same effectiveness at every NTU?",
    options: [
      "C_r = 0: one stream at constant temperature, as in condensation or boiling of a pure fluid",
      "C_r = 1",
      "At no value",
      "C_r = 0.5",
    ],
    correct: 0,
    feedback: "With one stream isothermal the direction of the other is immaterial, and the "
      + "three relations reduce to 1 − exp(−NTU).  At C_r = 1 they differ most.",
  },
  {
    id: "diminishing-area", steps: [9],
    q: "Counter-current flow at C_r = 0.5: what effectiveness do the first three transfer units give, and what do the next three add?",
    options: [
      "The same effectiveness each",
      "0.87 for the first three and 0.10 more for the next three",
      "Nothing for the first three",
      "The next three add more than the first three",
    ],
    correct: 1,
    feedback: "Each addition of area acts on a smaller remaining temperature difference, so "
      + "the effectiveness rises at a decreasing rate; the economic size lies on this bend "
      + "and is fixed by prices, not by the chart.",
    origins: ["page"],
  },
  {
    id: "outlet-enthalpy", steps: [6],
    q: "The engine's hot outlet temperature differs slightly from T_h,in − Q/C_hot.  Why?",
    options: [
      "The duty is corrected after the outlets are found",
      "The outlet is the temperature at which the package enthalpy equals the inlet enthalpy less the duty per mole, and that enthalpy is not exactly the integral of the mean heat capacity",
      "The engine uses the co-current relation for the outlet",
      "The pressure drop changes the outlet temperature",
    ],
    correct: 1,
    feedback: "The effectiveness fixes the duty; the outlet state is then inverted from the "
      + "enthalpy of the thermodynamic package, so the unit closes on the enthalpy every "
      + "other balance of the flowsheet uses.",
  },
  {
    id: "correction-factor", steps: [8],
    q: "A 1-2 exchanger and a counter-current exchanger have the same U, A and streams.  How do their duties compare, and what does F measure?",
    options: [
      "The duties are equal; F is always 1",
      "The 1-2 duty is the larger; F is its excess",
      "The 1-2 duty is the smaller (C_r > 0); F is the counter-current area for the same terminal temperatures divided by the 1-2 area",
      "The comparison depends on which fluid is in the shell",
    ],
    correct: 2,
    feedback: "One tube pass runs co-current, so the 1-2 effectiveness lies below the "
      + "counter-current one at the same NTU; written on the counter-current log-mean "
      + "difference, the duty carries a factor F below 1.",
  },
];
