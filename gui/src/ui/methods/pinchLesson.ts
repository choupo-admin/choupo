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
  The text of the chapter "Pinch analysis: composite curves and energy
  targets" (tool `pinch-composite`; C535, docs/design/c535-handbook-chapter.md),
  as DATA: the opening paragraph, one step per section, the limits and the
  problems.  A section is named by its quantity or method;
  PinchCompositeTool.tsx draws the figure and puts the worked examples where
  their quantity is defined.

  EVERY RELATION IS STATED AS THE ENGINE EVALUATES IT, in
  src/postProcessing/PinchPass.cpp (declared in PinchPass.H); PINCH_CITES
  names each statement by a fragment of that source (never a line number) and
  tests/pinchLesson.test.ts reads every fragment back out of the file.  Where
  the textbook construction differs, both are given and named:

    * the stream data are EXTRACTED from the converged flowsheet, one straight
      segment per duty-carrying unit, CP = |Q| / |T_out - T_in|; they are not a
      declared table of supply and target temperatures;
    * a near-isothermal duty is a slice of declared width (`latentWidth`);
    * the composites are not slid: the displacement of the cold curve is the
      Q_C,min of the problem table;
    * a surplus is POSITIVE in the engine's problem table;
    * the pinch is every interior zero of the corrected cascade, found with a
      stated tolerance, and the cascade classifies the problem in five classes;
    * one global dTmin, declared; no area, unit count or cost is computed;
    * the grand composite curve is the corrected cascade; no utility level is
      placed against it.

  THE WORDING DOCTRINE of the engine's pinch pass binds here too, and is
  gate-checked in the test: no superlative, ever.  A feasible match is a
  "thermodynamically admissible candidate"; a target says what is achievable
  and never that any particular network achieves it; the pass analyses and
  never rewrites a flowsheet.  See src/postProcessing/PinchPass.H and
  docs/design/pinch-programme-scope.md.

  No number of a run is typed here: the examples take theirs from the engine
  (PinchCompositeTool.tsx, pinchMoments.tsx).
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's title: the method and what it yields. */
export const PINCH_CHAPTER_TITLE = "Pinch analysis: composite curves and energy targets";

/** One citation of the engine: the file must hold the fragment. */
export interface PinchCite { readonly file: string; readonly contains: string }

const PASS = "src/postProcessing/PinchPass.cpp";

/** The engine statements the sections rely on (a fragment, never a line number). */
export const PINCH_CITES: Readonly<Record<string, PinchCite>> = {
  cp: { file: PASS, contains: "s.CP  = Qabs / std::abs(dT);" },
  kind: { file: PASS, contains: "s.hot = dT < 0.0;" },
  latentTest: { file: PASS, contains: "if (std::abs(dT) < latentWidth_)" },
  latentCp: { file: PASS, contains: "s.CP  = Qabs / latentWidth_;" },
  noise: { file: PASS, contains: "const scalar noiseW = std::max(1.0e-6, 1.0e-9 * maxDutyW);" },
  shift: { file: PASS, contains: "const scalar hs = -0.5 * dTmin_, cs = +0.5 * dTmin_;" },
  present: { file: PASS, contains: "if (s.Tlo + sh <= mid && mid <= s.Thi + sh)" },
  intervalHeat: { file: PASS, contains: "const scalar dH = (cpH - cpC) * (T[i] - T[i + 1]);" },
  hotTarget: { file: PASS, contains: "const scalar QHmin = -minCascade + 0.0;" },
  coldTarget: { file: PASS, contains: "const scalar QCmin = cascade + QHmin;" },
  zeroTol: { file: PASS, contains: "const scalar zeroTol = 1.0e-9 * throughput + 1.0e-6;" },
  hottestZero: { file: PASS, contains: "if (hasPinch) Tpinch = T[interiorZeros.front()];" },
  recovery: { file: PASS, contains: "const scalar QrecMax = sumHot - QCmin;" },
  compositeZero: { file: PASS, contains: "pts.emplace_back(T.front(), 0.0);" },
  coldOffset: { file: PASS, contains: "\"cold_curve_offset_kW,\" << QCmin / 1.0e3" },
  matchBound: { file: PASS, contains: "* (H.Thi - C.Tlo - dTmin_);" },
  cpRule: { file: PASS, contains: "const bool cpOk = above ? (H.CP <= C.CP + 1.0e-9)" },
  defaultWidth: { file: PASS, contains: "lookupTemperatureDifferenceOrDefault(\"latentWidth\", 1.0)" },
};

/** The opening paragraph: the chapter's summary. */
export const PINCH_OPENING = "Pinch analysis computes, from the heating and cooling duties of a process "
  + "and one declared minimum temperature approach \\(\\Delta T_\\mathrm{min}\\), the least hot utility "
  + "\\(Q_\\mathrm{H,min}\\) and the least cold utility \\(Q_\\mathrm{C,min}\\) that any heat-exchanger "
  + "network serving those duties can use, before a network exists.  The streams that are cooled are merged "
  + "into a hot composite curve and those that are heated into a cold composite curve on a diagram of "
  + "temperature against heat flow rate; the problem table of Linnhoff and Flower gives the same targets by "
  + "arithmetic as a heat cascade over temperature intervals.  The pinch is the temperature at which the "
  + "cascade carries no heat: above it the process is a net heat sink, below it a net heat source, and the "
  + "three pinch rules follow from that division.  The grand composite curve is the cascade drawn against "
  + "temperature, and shows at which temperatures the utilities are required.  Each relation is stated as "
  + "Choupo's pinch pass (src/postProcessing/PinchPass.cpp) evaluates it on a converged flowsheet; the "
  + "figure is the engine's run of a four-stream problem, recomputed when a control changes.";

export const PINCH_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Hot and cold composite curves",
    body: "A composite curve is the temperature \\(T\\) of a set of streams against the cumulative heat "
      + "flow rate \\(H\\) the set exchanges between its lowest temperature and \\(T\\).  The hot composite "
      + "curve merges every stream that is cooled (the heat sources); the cold composite curve merges every "
      + "stream that is heated (the heat sinks).  Only differences of \\(H\\) are defined, so either curve "
      + "may be displaced along the \\(H\\) axis without changing a stream.  With the hot curve starting at "
      + "\\(H = 0\\) and the cold curve displaced by \\(Q_\\mathrm{C,min}\\), the curves are separated "
      + "vertically by \\(\\Delta T_\\mathrm{min}\\) at their closest point, the pinch.  The interval of "
      + "\\(H\\) covered by both curves is the heat that can pass from hot to cold process streams, "
      + "\\(Q_\\mathrm{rec,max}\\); the part of the cold curve beyond the hot end of the hot curve has no "
      + "process heat above it and is the minimum hot utility; the part of the hot curve before the start "
      + "of the cold curve has no process sink below it and is the minimum cold utility.",
    formula: String.raw`\begin{aligned}
H_\mathrm{hot}(T) &= \int_{T_\mathrm{hot,min}}^{T} \sum_{i\,\in\,\mathrm{hot}} \mathrm{CP}_i(T')\,\mathrm{d}T'
\qquad
H_\mathrm{cold}(T) = Q_\mathrm{C,min} + \int_{T_\mathrm{cold,min}}^{T} \sum_{j\,\in\,\mathrm{cold}} \mathrm{CP}_j(T')\,\mathrm{d}T'\\[4pt]
Q_\mathrm{rec,max} &= H_\mathrm{hot}(T_\mathrm{hot,max}) - Q_\mathrm{C,min}
\end{aligned}`,
    where: [
      { sym: "H", means: "Cumulative heat flow rate along a composite curve; the abscissa of the figure.  "
        + "It is a power, and its origin is arbitrary for each curve.", unit: "kW" },
      { sym: "H_\\mathrm{hot}, H_\\mathrm{cold}", means: "H along the hot and along the cold composite "
        + "curve, as drawn in the figure.", unit: "kW" },
      { sym: "T", means: "Temperature on the streams' own scale; the ordinate of the composite figure.",
        unit: "K" },
      { sym: "T_\\mathrm{hot,max}", means: "Highest temperature of the hot streams: the hot end of the "
        + "hot composite curve.", unit: "K" },
      { sym: "\\mathrm{CP}_i, \\mathrm{CP}_j", means: "Heat-capacity flow rate of hot stream i and of "
        + "cold stream j, zero outside the stream's temperature range (section Stream data).",
        unit: "kW/K" },
      { sym: "Q_\\mathrm{C,min}", means: "Minimum cold-utility target (section Minimum utility targets); "
        + "here the displacement of the cold curve.", unit: "kW" },
      { sym: "Q_\\mathrm{rec,max}", means: "Maximum heat recoverable between process streams at the "
        + "declared approach: the overlap of the two curves on the H axis.", unit: "kW" },
    ],
    note: "As drawn here: the engine writes each curve with H = 0 at its own cold end, on the actual "
      + "temperature scales (reports/pinch/compositeCurves.csv), and the page displaces the cold curve by "
      + "the engine's Q_C,min (cold_curve_offset_kW in reports/pinch/summary.csv).  The textbook "
      + "construction slides the cold curve by hand until the smallest vertical separation equals "
      + "ΔT_min; the engine performs no sliding, and takes the displacement from the problem table.  The "
      + "brackets under the curves are the engine's Q_C,min, Q_rec,max and Q_H,min; the vertical bar is "
      + "drawn between the engine's hot and cold pinch temperatures.  The view control replaces the "
      + "composites by the grand composite curve or by the table of candidate matches.",
  },
  {
    n: 2,
    title: "Stream data",
    body: "The data of the method are, for each stream, a supply temperature, a target temperature and a "
      + "heat-capacity flow rate \\(\\mathrm{CP}\\), the product of mass flow rate and specific heat "
      + "capacity, in kW/K.  A hot stream is one that must be cooled, a cold stream one that must be "
      + "heated; the terms say nothing about the level of temperature.  A textbook problem declares this "
      + "table.  The engine extracts it from a converged flowsheet: each unit that carries a heat duty "
      + "\\(Q\\) contributes one straight segment between its process-side inlet and outlet temperatures, "
      + "with \\(\\mathrm{CP} = |Q| / |T_\\mathrm{out} - T_\\mathrm{in}|\\) held constant over the segment, "
      + "hot if \\(T_\\mathrm{out} < T_\\mathrm{in}\\).  A duty with "
      + "\\(|T_\\mathrm{out} - T_\\mathrm{in}|\\) below the declared latentWidth (1 K by default) is "
      + "treated as a change of phase: a slice of that width centred on the mean of the two temperatures, "
      + "with \\(\\mathrm{CP} = |Q| / \\text{latentWidth}\\), hot or cold by the sign of the duty.  A duty "
      + "smaller than \\(\\max(10^{-6}\\,\\mathrm{W},\\ 10^{-9}\\,|Q|_\\mathrm{max})\\) is taken as "
      + "round-off and skipped.",
    formula: String.raw`\begin{array}{ll}
\text{hot stream (cooled):} & T_\mathrm{out} < T_\mathrm{in}\\
\text{cold stream (heated):} & T_\mathrm{out} > T_\mathrm{in}\\[6pt]
\mathrm{CP} = \dot m\,c_p = \dfrac{\lvert Q \rvert}{\lvert T_\mathrm{out} - T_\mathrm{in} \rvert} & [\text{kW/K}]
\end{array}`,
    where: [
      { sym: "T_\\mathrm{in}", means: "Supply temperature: the process-side inlet of the unit that carries "
        + "the duty.", unit: "K" },
      { sym: "T_\\mathrm{out}", means: "Target temperature: the process-side outlet of the same unit.",
        unit: "K" },
      { sym: "Q", means: "Heat duty of the unit in the converged run, positive: heat added (a removal is negative); its magnitude enters CP.",
        unit: "kW" },
      { sym: "\\mathrm{CP}", means: "Heat-capacity flow rate, a power per kelvin; it is not the specific "
        + "heat capacity, whose unit is kJ/(kg K).  The engine obtains it by division, so a specific heat "
        + "that varies with temperature is replaced by its mean over the unit.", unit: "kW/K" },
      { sym: "\\dot m\\,c_p", means: "Mass flow rate times mean specific heat capacity: the definition of "
        + "CP for a stream without change of phase.", unit: "kg/s kJ/(kg K)" },
    ],
    note: "The population is each unit's generic duty Q paired with its first inlet and outlet stream "
      + "that is not a utility: heaters, coolers, phase changers, flash drums and two-stream exchangers.  "
      + "Both sides of a two-stream exchanger enter as segments (role: heat already recovered); a side "
      + "that belongs to a declared utility circuit is left out and the other side counts as a duty "
      + "served by utility.  Every other boundary heat duty (the reboiler and condenser of a column, the "
      + "duty of a reactor) is listed as excluded, with its kW, in reports/pinch/population.csv, and the "
      + "targets are then those of the extracted segments.  In the four-stream problem of this chapter "
      + "each stream is a heater or cooler of fixed duty, so a change of supply temperature or flow moves "
      + "the target temperature through the unit's enthalpy balance.",
  },
  {
    n: 3,
    title: "Temperature-enthalpy diagram",
    body: "On a diagram of temperature against heat flow rate a stream of constant \\(\\mathrm{CP}\\) is a "
      + "straight line of slope \\(\\mathrm{d}T/\\mathrm{d}H = 1/\\mathrm{CP}\\), and the length of its "
      + "projection on the \\(H\\) axis is its duty.  A change of phase at constant temperature is "
      + "horizontal; the engine draws it as a slice of width latentWidth.  Within a temperature interval "
      + "in which the set of streams present does not change, several streams of one kind are equivalent "
      + "to a single stream whose \\(\\mathrm{CP}\\) is their sum.  A composite curve is therefore a "
      + "polyline with a vertex at every supply or target temperature of its kind.  The engine sorts those "
      + "temperatures, starts at \\(H = 0\\) at the lowest and adds "
      + "\\(\\Delta H = \\sum \\mathrm{CP}\\,\\Delta T\\) interval by interval; a stream is counted in an "
      + "interval when its range contains the interval's midpoint.",
    formula: String.raw`\begin{aligned}
\text{one stream:}\quad \Delta H &= \mathrm{CP}\,\Delta T\\
\text{interval } k:\quad \mathrm{CP}_{\mathrm{tot},k} &= \sum_{i\ \text{present in}\ k} \mathrm{CP}_i\\
H(T_{k+1}) &= H(T_k) + \mathrm{CP}_{\mathrm{tot},k}\,(T_{k+1} - T_k), \qquad H(T_1) = 0
\end{aligned}`,
    where: [
      { sym: "\\Delta H", means: "Heat flow rate exchanged over a temperature change ΔT.", unit: "kW" },
      { sym: "\\Delta T", means: "Temperature change of the stream, or width of the interval.", unit: "K" },
      { sym: "k", means: "Index of a temperature interval.", unit: "-" },
      { sym: "\\mathrm{CP}_{\\mathrm{tot},k}", means: "Sum of the CP of the streams of one kind present in "
        + "interval k, formed separately for the hot and the cold populations.", unit: "kW/K" },
      { sym: "T_k, T_{k+1}", means: "The k-th distinct supply or target temperature of the population and "
        + "the next, in ascending order; T_1 is the lowest.", unit: "K" },
    ],
    note: "The construction assumes that heat may pass between any hot and any cold stream within an "
      + "interval: a composite curve carries no information on which streams are matched.",
  },
  {
    n: 4,
    title: "Minimum approach temperature",
    body: "\\(\\Delta T_\\mathrm{min}\\) is the smallest temperature difference accepted between the hot "
      + "and the cold composite curves, and therefore between a hot and a cold stream exchanging heat in a "
      + "network that meets the targets.  It is a design choice, not a property of the fluids.  A smaller "
      + "value lets the curves overlap further: \\(Q_\\mathrm{rec,max}\\) rises and both utility targets "
      + "fall by the same amount, until one of them reaches zero.  The exchangers then work on smaller "
      + "temperature differences, and the area for a given duty grows as "
      + "\\(A = Q/(U\\,\\Delta T_\\mathrm{lm})\\).  The targets are computed on shifted temperatures "
      + "\\(T^*\\): hot streams are lowered by \\(\\tfrac12\\Delta T_\\mathrm{min}\\) and cold streams "
      + "raised by the same amount, so that a hot and a cold stream at the same \\(T^*\\) are exactly "
      + "\\(\\Delta T_\\mathrm{min}\\) apart.",
    formula: String.raw`\begin{aligned}
T^* &= T_\mathrm{hot} - \tfrac{1}{2}\Delta T_\mathrm{min} = T_\mathrm{cold} + \tfrac{1}{2}\Delta T_\mathrm{min}\\[4pt]
A &= \frac{Q}{U \cdot \Delta T_\mathrm{lm}}
\end{aligned}`,
    where: [
      { sym: "\\Delta T_\\mathrm{min}", means: "Minimum approach between process streams, declared as "
        + "dTmin in the pinchPass block of system/postDict (10 K when omitted).", unit: "K" },
      { sym: "T^*", means: "Shifted temperature, the scale of the problem table and of the grand "
        + "composite curve.", unit: "K" },
      { sym: "T_\\mathrm{hot}", means: "A temperature on the hot streams' own scale.", unit: "K" },
      { sym: "T_\\mathrm{cold}", means: "The temperature on the cold streams' scale at the same T*; "
        + "T_hot − T_cold = ΔT_min.", unit: "K" },
      { sym: "A", means: "Heat-transfer area of an exchanger.", unit: "m2" },
      { sym: "Q", means: "Duty of the exchanger, in W when U is in W/(m² K).", unit: "W" },
      { sym: "U", means: "{@overall-heat-transfer-coefficient|Overall heat-transfer coefficient}.  The pinch pass evaluates none.",
        unit: "W/(m2 K)" },
      { sym: "\\Delta T_\\mathrm{lm}", means: "Logarithmic-mean temperature difference of the exchanger.",
        unit: "K" },
    ],
    note: "The engine applies one value of ΔT_min to every stream; texts also assign an individual "
      + "contribution to each stream and shift it by that amount.  The dTmin of the pinch pass is the "
      + "approach between process streams; the utility-allocation report declares its own approach "
      + "between a duty and a utility, and the two are separate declarations.",
  },
  {
    n: 5,
    title: "Total annual cost and the choice of the approach",
    body: "The targets are thermodynamic: the least utility the streams admit at the declared approach.  "
      + "The approach of least total cost is the one at which the annual cost of utilities, which falls "
      + "as \\(\\Delta T_\\mathrm{min}\\) falls, and the annualised cost of exchanger area, which rises, "
      + "have the smallest sum.  Evaluating it requires an overall coefficient for every match (or film "
      + "coefficients per stream), a cost law of an exchanger against its area, the price of each utility "
      + "with the hours of operation per year, and the interest rate and plant life that annualise the "
      + "capital.  The engine's pinch pass reports the energy targets only: area targets, the number of "
      + "units and the cost against \\(\\Delta T_\\mathrm{min}\\) are outside it, so this chapter gives "
      + "the energy term of the relation and states the capital term without evaluating it.  Evaluating "
      + "the sum at several approaches and reading the lowest is the "
      + "supertargeting step this tool has not built.",
    formula: String.raw`\begin{aligned}
C_\mathrm{annual}(\Delta T_\mathrm{min}) &= c_H\,Q_\mathrm{H,min} + c_C\,Q_\mathrm{C,min} + f_A \sum_k C_A(A_k)\\[4pt]
A_k &= \frac{Q_k}{U_k\,\Delta T_{\mathrm{lm},k}}
\end{aligned}`,
    where: [
      { sym: "C_\\mathrm{annual}", means: "Total annual cost of utilities and annualised exchanger "
        + "capital, as a function of the approach.", unit: "currency/year" },
      { sym: "Q_\\mathrm{H,min}, Q_\\mathrm{C,min}", means: "The two utility targets at the approach "
        + "considered (section Minimum utility targets).", unit: "kW" },
      { sym: "c_H", means: "Price of hot utility per unit of duty and year (steam, fired heat).",
        unit: "currency/(kW year)" },
      { sym: "c_C", means: "Price of cold utility per unit of duty and year (cooling water, "
        + "refrigeration).", unit: "currency/(kW year)" },
      { sym: "f_A", means: "Annualisation factor of capital, from the interest rate and the plant life.",
        unit: "1/year" },
      { sym: "C_A", means: "Installed cost of one exchanger as a function of its area, commonly "
        + "a + b·A^c.", unit: "currency" },
      { sym: "k", means: "Index of an exchanger of the network; the sum runs over all of them, so the "
        + "number of units enters with the area.", unit: "-" },
      { sym: "A_k", means: "Heat-transfer area of exchanger k.", unit: "m2" },
      { sym: "Q_k", means: "Duty of exchanger k, in W when U_k is in W/(m² K).", unit: "W" },
      { sym: "U_k", means: "Overall heat-transfer coefficient of exchanger k.", unit: "W/(m2 K)" },
      { sym: "\\Delta T_{\\mathrm{lm},k}", means: "Logarithmic-mean temperature difference of exchanger k; "
        + "it falls with ΔT_min.", unit: "K" },
    ],
  },
  {
    n: 6,
    title: "Problem table and heat cascade",
    body: "The problem table of Linnhoff and Flower obtains the targets without a drawing.  (1) Every "
      + "supply and target temperature is shifted to \\(T^*\\).  (2) The distinct shifted temperatures, in "
      + "descending order, bound the temperature intervals.  (3) In interval \\(k\\) the net heat flow is "
      + "\\(\\Delta H_k = (\\sum \\mathrm{CP}_\\mathrm{hot} - \\sum \\mathrm{CP}_\\mathrm{cold})\\,"
      + "(T^*_k - T^*_{k+1})\\), a surplus when positive; a stream is counted in an interval when its "
      + "shifted range contains the interval's midpoint.  (4) The surpluses are cascaded downwards from "
      + "zero heat entering at the top: \\(R_k = \\sum_{j \\le k} \\Delta H_j\\).  A negative \\(R_k\\) "
      + "would be heat flowing from a lower to a higher temperature.  (5) The least heat that makes every "
      + "flow non-negative is fed in at the top: \\(Q_\\mathrm{H,min} = -\\min(0, \\min_k R_k)\\); the "
      + "corrected cascade is \\(R'_k = R_k + Q_\\mathrm{H,min}\\), and the heat leaving the last interval "
      + "is \\(Q_\\mathrm{C,min}\\).",
    formula: String.raw`\begin{aligned}
\Delta H_k &= \Bigl(\sum \mathrm{CP}_\mathrm{hot} - \sum \mathrm{CP}_\mathrm{cold}\Bigr)_k\,\bigl(T^*_k - T^*_{k+1}\bigr)\\
R_k &= \sum_{j \le k} \Delta H_j\\
Q_\mathrm{H,min} &= -\min\bigl(0,\ \min_k R_k\bigr)\\
R'_k &= R_k + Q_\mathrm{H,min} \ \ge 0, \qquad Q_\mathrm{C,min} = R'_N
\end{aligned}`,
    where: [
      { sym: "T^*_k, T^*_{k+1}", means: "The k-th interval boundary on the shifted scale and the next, in "
        + "descending order; interval k lies between them.", unit: "K" },
      { sym: "\\mathrm{CP}_\\mathrm{hot}, \\mathrm{CP}_\\mathrm{cold}", means: "Heat-capacity flow "
        + "rate of a hot and of a cold stream; the sums run over the streams present in the interval.",
        unit: "kW/K" },
      { sym: "\\Delta H_k, \\Delta H_j", means: "Net heat flow rate of interval k (or j): positive for "
        + "a surplus of heat, negative for a deficit.", unit: "kW" },
      { sym: "R_k", means: "Heat flow leaving interval k downwards when no utility is supplied (the "
        + "column cascade of the table).", unit: "kW" },
      { sym: "R'_k", means: "The same flow with Q_H,min supplied at the top (the column corrected); "
        + "never negative.", unit: "kW" },
      { sym: "N", means: "Number of intervals.", unit: "-" },
      { sym: "Q_\\mathrm{H,min}", means: "Minimum hot-utility target.", unit: "kW" },
      { sym: "Q_\\mathrm{C,min}", means: "Minimum cold-utility target.", unit: "kW" },
    ],
    note: "Sign convention: the engine tabulates the surplus (hot minus cold) as positive.  Texts that "
      + "tabulate the deficit (cold minus hot) carry the opposite sign in the ΔH column and subtract "
      + "along the cascade; the targets are the same.  The engine prints the table row by row in the run "
      + "log and writes it to reports/pinch/problemTable.csv, which the page reads without recomputing.",
  },
  {
    n: 7,
    title: "Minimum utility targets",
    body: "\\(Q_\\mathrm{H,min}\\) is the least external heating and \\(Q_\\mathrm{C,min}\\) the least "
      + "external cooling that the stream population admits at the declared \\(\\Delta T_\\mathrm{min}\\); "
      + "\\(Q_\\mathrm{rec,max}\\) is the corresponding heat exchanged between process streams.  The "
      + "three are linked by the enthalpy balances of the two populations, and the difference of the two "
      + "targets is fixed by the streams alone: it does not contain \\(\\Delta T_\\mathrm{min}\\), so a "
      + "change of approach moves both targets by the same amount.  A target states what is achievable; "
      + "it is not the duty of any existing equipment.  The engine reports beside the targets the "
      + "utility duties of the flowsheet as it stands: the sum of the heating duties and the sum of the "
      + "cooling duties of the extracted segments that are served by utility (the sides of a two-stream "
      + "exchanger are in neither sum).",
    formula: String.raw`\begin{aligned}
Q_\mathrm{rec,max} &= \sum \Delta H_\mathrm{hot} - Q_\mathrm{C,min} = \sum \Delta H_\mathrm{cold} - Q_\mathrm{H,min}\\
Q_\mathrm{H,min} - Q_\mathrm{C,min} &= \sum \Delta H_\mathrm{cold} - \sum \Delta H_\mathrm{hot}
\end{aligned}`,
    where: [
      { sym: "\\sum \\Delta H_\\mathrm{hot}", means: "Total duty of the hot streams, the span of the hot "
        + "composite curve (KPI Q_hot_total_kW).", unit: "kW" },
      { sym: "\\sum \\Delta H_\\mathrm{cold}", means: "Total duty of the cold streams, the span of the "
        + "cold composite curve (KPI Q_cold_total_kW).", unit: "kW" },
      { sym: "Q_\\mathrm{rec,max}", means: "Maximum heat recovery between process streams (KPI "
        + "Q_recovery_max_kW).", unit: "kW" },
      { sym: "Q_\\mathrm{H,min}", means: "Minimum hot-utility target (KPI Q_H_min_kW).", unit: "kW" },
      { sym: "Q_\\mathrm{C,min}", means: "Minimum cold-utility target (KPI Q_C_min_kW).", unit: "kW" },
    ],
    note: "The second line is a first-law identity.  When boundary heat duties were left out of the "
      + "population the page says so above the chapter, and the targets are those of the extracted "
      + "segments, not of the plant.",
  },
  {
    n: 8,
    title: "The pinch",
    defines: [
      { id: "heat-pinch", name: "Pinch (heat integration)",
        terms: ["pinch analysis", "pinch temperature", "heat pinch"] },
    ],
    body: "The heat pinch is a temperature at which the corrected cascade is zero: no heat passes it, and the "
      + "composite curves are \\(\\Delta T_\\mathrm{min}\\) apart there.  It divides the process in two "
      + "regions in separate enthalpy balance.  Above the pinch the process is a net heat sink: it takes "
      + "\\(Q_\\mathrm{H,min}\\) and rejects nothing.  Below the pinch it is a net heat source: it rejects "
      + "\\(Q_\\mathrm{C,min}\\) and takes nothing.  The engine classifies the problem from the whole "
      + "corrected cascade.  A boundary counts as a zero when "
      + "\\(|R'_k| \\le 10^{-9} \\sum_j |\\Delta H_j| + 10^{-6}\\,\\mathrm{W}\\).  One zero at an interior "
      + "boundary is a pinch; several interior zeros are several pinches, and the problem separates into "
      + "independent sub-problems; zeros only at the top or the bottom of the range are a threshold "
      + "problem, which requires no hot utility (zero at the top), no cold utility (zero at the bottom) or "
      + "neither, and has no interior pinch.",
    formula: String.raw`\begin{aligned}
R'(T^*_\mathrm{pinch}) &= 0\\
T_\mathrm{pinch,hot} &= T^*_\mathrm{pinch} + \tfrac12 \Delta T_\mathrm{min}, \qquad
T_\mathrm{pinch,cold} = T^*_\mathrm{pinch} - \tfrac12 \Delta T_\mathrm{min}
\end{aligned}`,
    where: [
      { sym: "T^*_\\mathrm{pinch}", means: "Pinch temperature on the shifted scale (KPI T_pinch_K); with "
        + "several pinches, the hottest.", unit: "K" },
      { sym: "T_\\mathrm{pinch,hot}", means: "Temperature of the hot streams at the pinch (KPI "
        + "T_pinch_hot_K).", unit: "K" },
      { sym: "T_\\mathrm{pinch,cold}", means: "Temperature of the cold streams at the pinch (KPI "
        + "T_pinch_cold_K).", unit: "K" },
      { sym: "R'", means: "Corrected cascade (section Problem table and heat cascade).", unit: "kW" },
    ],
    note: "A textbook reads the pinch at the minimum of the uncorrected cascade.  The engine searches "
      + "every interior boundary for a zero, so that a second pinch is found and a zero at an end of the "
      + "range is not reported as a pinch.  The class is published as a word in reports/pinch/summary.csv "
      + "(interiorPinch, severalPinches, thresholdNoHotUtility, thresholdNoColdUtility, "
      + "thresholdNoUtility) and as the KPIs n_pinches, problem_class and pinch_exists.  In a threshold "
      + "problem the KPI T_pinch_K holds an end of the range, and the diagnostics that follow are "
      + "measured from that end.  Lowering ΔT_min turns a pinched problem into a threshold problem when a "
      + "target reaches zero, which the stream data may or may not allow.",
  },
  {
    n: 9,
    title: "The three pinch rules",
    body: "A network uses exactly the target utilities only if (1) no heat is transferred across the "
      + "pinch, (2) no hot utility is used below the pinch and (3) no cold utility is used above the "
      + "pinch.  The three statements are one enthalpy balance.  Heat \\(Q\\) passed from the region above "
      + "the pinch to the region below is taken from a region in deficit and delivered to a region in "
      + "surplus: the hot utility must replace it above and the cold utility must remove it below.  A "
      + "heater below the pinch adds heat where there is a surplus, and the cold utility rejects it; a "
      + "cooler above the pinch removes heat where there is a deficit, and the hot utility replaces it.  "
      + "In each case both utility duties exceed their targets by the same amount; the targets "
      + "themselves do not move.",
    formula: String.raw`\begin{aligned}
Q_H - Q_\mathrm{H,min} \;=\; Q_C - Q_\mathrm{C,min}
\;=\; Q_\mathrm{cross} + Q_\mathrm{heat,below} + Q_\mathrm{cool,above}
\end{aligned}`,
    where: [
      { sym: "Q_H", means: "Hot-utility duty the network uses, positive: heat added to the process streams.", unit: "kW" },
      { sym: "Q_C", means: "Cold-utility duty the network uses, a magnitude: heat removed from the process streams (the engine prints a removal negative).", unit: "kW" },
      { sym: "Q_\\mathrm{cross}", means: "Heat transferred by process exchangers from above the pinch to "
        + "below it.", unit: "kW" },
      { sym: "Q_\\mathrm{heat,below}", means: "Hot-utility duty delivered to cold streams below the "
        + "pinch (KPI violation_heat_below_pinch_kW).", unit: "kW" },
      { sym: "Q_\\mathrm{cool,above}", means: "Cold-utility duty taken from hot streams above the pinch "
        + "(KPI violation_cool_above_pinch_kW).", unit: "kW" },
    ],
    note: "The engine evaluates the last two terms on the flowsheet as declared: each segment served by "
      + "utility is clipped at the pinch temperature of its kind, the part of a cooled segment above the "
      + "pinch is counted as cooling above and the part of a heated segment below it as heating below, "
      + "unit by unit.  The sides of a two-stream exchanger are not examined.  Without an interior pinch the same two "
      + "numbers are reported as excess utility of a threshold problem.  The pass reports; it does not "
      + "rewire the flowsheet.",
  },
  {
    n: 10,
    title: "Feasible matches and the CP rule",
    body: "After the targets, the engine assesses every pair of one hot and one cold segment in each "
      + "region, the segments clipped at the pinch.  The largest duty a pair can exchange in "
      + "counter-current flow at the declared approach is bounded by the duty of each stream in the region "
      + "and by the approach at the exchanger ends.  For a match at the pinch, where both streams end at "
      + "their pinch temperature, the temperature difference must not fall below "
      + "\\(\\Delta T_\\mathrm{min}\\) away from the pinch, which requires "
      + "\\(\\mathrm{CP}_\\mathrm{hot} \\le \\mathrm{CP}_\\mathrm{cold}\\) above the pinch and "
      + "\\(\\mathrm{CP}_\\mathrm{hot} \\ge \\mathrm{CP}_\\mathrm{cold}\\) below it.  The rule binds only "
      + "at the pinch: a pair that violates it is still admissible away from the pinch, and the engine "
      + "lists it with that restriction.",
    formula: String.raw`\begin{aligned}
Q_\mathrm{max} &= \max\Bigl(0,\ \min\bigl(Q_\mathrm{hot},\ Q_\mathrm{cold},\ \min(\mathrm{CP}_\mathrm{hot}, \mathrm{CP}_\mathrm{cold})\,(T_\mathrm{hot,hi} - T_\mathrm{cold,lo} - \Delta T_\mathrm{min})\bigr)\Bigr)\\[4pt]
\text{at the pinch:}\quad & \mathrm{CP}_\mathrm{hot} \le \mathrm{CP}_\mathrm{cold}\ \text{(above)},
\qquad \mathrm{CP}_\mathrm{hot} \ge \mathrm{CP}_\mathrm{cold}\ \text{(below)}
\end{aligned}`,
    where: [
      { sym: "Q_\\mathrm{max}", means: "Largest duty of the pair taken alone (column "
        + "maximumCandidateDuty_kW).  The column is not additive: a stream serves its duty once.",
        unit: "kW" },
      { sym: "Q_\\mathrm{hot}", means: "Duty of the hot segment within the region.", unit: "kW" },
      { sym: "Q_\\mathrm{cold}", means: "Duty of the cold segment within the region.", unit: "kW" },
      { sym: "T_\\mathrm{hot,hi}", means: "Upper temperature of the hot segment in the region.",
        unit: "K" },
      { sym: "T_\\mathrm{cold,lo}", means: "Lower temperature of the cold segment in the region.",
        unit: "K" },
    ],
    note: "The table (reports/pinch/candidateMatches.csv; view Candidates of the figure) is exhaustive "
      + "per region and unranked: a feasible row is a thermodynamically admissible candidate.  With "
      + "several pinches the region labels and the CP rule refer to the hottest pinch, and the engine "
      + "recomputes the targets after each match made in full; a match that raises them is listed with "
      + "the rise (targetPenalty_kW).  This is the analysis part of the pinch design method of Linnhoff "
      + "and Hindmarsh; the synthesis of a network is left to the designer.",
  },
  {
    n: 11,
    title: "Grand composite curve and the placement of utilities",
    body: "The grand composite curve is the corrected cascade \\(R'\\) against the shifted temperature "
      + "\\(T^*\\).  Its value at the top of the range is \\(Q_\\mathrm{H,min}\\), its value at the bottom "
      + "is \\(Q_\\mathrm{C,min}\\), and it touches \\(R' = 0\\) at a pinch.  Where the curve moves away "
      + "from the axis as \\(T^*\\) falls, the interval has a surplus; where it moves towards the axis, a "
      + "deficit.  A pocket, in which the curve folds back on itself, is a surplus at a higher "
      + "temperature that covers a deficit at a lower one within the process, and requires no utility.  "
      + "The curve is used to place utilities at several levels.  Replacing part of the hottest utility "
      + "by a hot utility at shifted level \\(T^*_u\\) above the pinch keeps the cascade non-negative "
      + "only while its load does not exceed the smallest value of \\(R'\\) at or above that level; the "
      + "mirror statement holds for a cold utility below the pinch.",
    formula: String.raw`\begin{aligned}
\text{hot utility at } T^*_u > T^*_\mathrm{pinch}:\quad & q_u \le \min_{T^* \ge T^*_u} R'(T^*)\\
\text{cold utility at } T^*_u < T^*_\mathrm{pinch}:\quad & q_u \le \min_{T^* \le T^*_u} R'(T^*)
\end{aligned}`,
    where: [
      { sym: "R'(T^*)", means: "Corrected cascade at shifted temperature T*: the abscissa of the grand "
        + "composite curve.", unit: "kW" },
      { sym: "T^*_u", means: "Level of the utility on the shifted scale: its temperature lowered (hot "
        + "utility) or raised (cold utility) by half the approach.", unit: "K" },
      { sym: "q_u", means: "Load placed on the utility at level T*_u; the remainder of the target stays "
        + "with the utility at the extreme level.", unit: "kW" },
    ],
    note: "The engine publishes the curve as the corrected column of the problem table; the page draws "
      + "it and shades the pockets, which are geometry computed by the page (gui/src/case/gccPockets.ts) "
      + "on the engine's points.  The placement bounds above are the textbook relation, obtained from "
      + "the condition R' ≥ 0; the pinch pass evaluates no utility level.  The separate "
      + "utility-allocation report assigns a catalogue service to each duty of the flowsheet as it "
      + "stands, with an approach of its own.",
  },
];

export const PINCH_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "targets-not-a-network",
    title: "Energy targets",
    body: "Q_H,min and Q_C,min are the least utility this stream population "
      + "admits at this ΔT_min. They are not a claim that the flowsheet "
      + "analysed reaches them, and reaching them is a separate design "
      + "problem with a cost of its own, typically more exchangers and more "
      + "surface than a network that settles for less. Choupo's pinch pass "
      + "analyses: it writes no match into the flowsheet, moves no stream "
      + "and changes no topology.",
  },
  {
    id: "no-ranking",
    title: "Unranked candidate table",
    body: "Every hot × cold pair in each region is listed with the duty the "
      + "physics admits at this ΔT_min and the bound that limits it. A "
      + "feasible row is a thermodynamically admissible candidate and "
      + "nothing more, unless making it in full would raise the utility "
      + "targets (it crosses a second pinch, or uses up a stream's pinch "
      + "end): then the row says so and gives the rise in kW. No row is ranked, preferred or recommended, because "
      + "which match to build turns on layout, controllability, safety and "
      + "cost that none of this reads. A pinch match whose CP rule the "
      + "engine marks violated keeps its away-from-pinch duty and is "
      + "listed.",
  },
  {
    id: "constant-cp",
    title: "Linear segment per duty-carrying unit",
    body: "The pass takes CP = |Q| / |T_out − T_in| for each unit and holds "
      + "it constant across that segment, so a strongly temperature-"
      + "dependent cp is linearised over the unit; splitting the unit in the "
      + "flowsheet refines it. A phase change (|ΔT| below the pass's "
      + "latentWidth, 1 K by default, with Q ≠ 0) enters as a "
      + "near-isothermal slice of that width at the unit's temperature, the "
      + "standard composite-curve treatment of latent duty, and a visible "
      + "approximation on the curve. The width is a {@model-assumption|declared assumption} "
      + "(latentWidth in the postDict): it moves the boundaries "
      + "of the problem table, and the pass runs no sensitivity on it, so a "
      + "target that sits on a latent slice is to be re-run at another "
      + "width.",
  },
  {
    id: "stream-population",
    title: "Stream population read from the units",
    body: "The population is each unit's generic Q KPI paired with its first "
      + "non-utility inlet/outlet stream, which only heaters, coolers, "
      + "phase changers, flash drums and two-stream exchangers publish. Every "
      + "other heat duty is not in it: a column's reboiler and condenser, a "
      + "reactor's duty, a crystalliser's cooling. The pass lists each duty "
      + "it leaves out, with its kW, beside the targets (and in "
      + "reports/pinch/population.csv), and says that the targets are then "
      + "those of the extracted segments, not of the plant. Separating a "
      + "column's two duties or placing a reactor's heat at a temperature is "
      + "a modelling choice the pass leaves open, so those duties are named "
      + "rather than guessed. A two-stream "
      + "exchanger is heat already recovered: it enters as both of its "
      + "sides, and its duty is counted in neither current-utility total, so "
      + "it is never offered back as a further saving.",
  },
  {
    id: "no-area-or-cost",
    title: "Area, exchanger count and capital cost",
    body: "The capital term of the ΔT_min trade-off is stated in this chapter "
      + "and computed nowhere in it: vertical-area targeting, the "
      + "minimum-units count and a cost target are a later phase of the "
      + "pinch programme that has not been authorised or built. The chapter "
      + "therefore shows that a smaller ΔT_min lowers the utility targets; "
      + "where the energy saving meets the cost of surface is outside it, "
      + "and no number here is such a balance.",
  },
  {
    id: "utility-levels",
    title: "Utility levels",
    body: "Q_H,min and Q_C,min are total duties at the two extremes. Which "
      + "services supply them (a lower-pressure steam placed against the "
      + "grand composite, cooling water before a {@refrigerant|refrigerant}) is a further "
      + "targeting step this pass does not take. The separate "
      + "utility-allocation report picks a catalogue service per duty under "
      + "an approach of its own; that is a different question with its own "
      + "declared dTmin, and the two are not the same number.",
  },
];

/** The problems that close the chapter (ids kept from the page's earlier quiz). */
export const PINCH_QUIZ: readonly QuizQuestion[] = [
  {
    id: "cp", steps: [2],
    q: "What is the quantity CP of a stream in pinch analysis?",
    options: [
      "The specific heat capacity of the stream, in kJ/(kg K)",
      "The heat-capacity flow rate, mass flow times cp (power per kelvin), so a constant-CP stream is a straight line of slope 1/CP",
      "The total heat duty of the stream",
      "The pressure drop of the stream across the exchanger",
    ],
    correct: 1,
    feedback: "CP is a heat-capacity flow rate in kW/K, not a specific heat capacity.  On a diagram of temperature against heat flow rate a constant-CP stream is a line of slope 1/CP.",
  },
  {
    id: "overhangs", steps: [1],
    q: "With the cold composite curve displaced so that the curves are nowhere closer than the minimum approach, what are the two parts of the curves that do not overlap?",
    options: [
      "Heat that must be lost to the environment in both cases",
      "The streams whose heat finds no partner stream to exchange with",
      "The part of the cold curve beyond the hot end is the minimum hot utility; the part of the hot curve before the cold start is the minimum cold utility",
      "The area still to be installed above and below the pinch",
    ],
    correct: 2,
    feedback: "The overlap is heat recovered between process streams.  Outside it there is no process partner at a suitable temperature, so the two parts are the minimum hot-utility and cold-utility targets.",
  },
  {
    id: "dtmin", steps: [4],
    q: "Is the minimum approach temperature a property of the fluids?",
    options: [
      "No: it is a design choice, trading a smaller utility duty against more exchanger area",
      "Yes: it follows from the heat capacities of the streams",
      "Yes: it is fixed by the pinch",
      "No: it is a thermodynamic constant, the same for every process",
    ],
    correct: 0,
    feedback: "The pinch lies where it does because of the approach declared.  A smaller value lets the curves overlap further, with less utility and more surface, since area goes as Q/(U ΔT_lm): an economic decision, not a thermodynamic one.",
  },
  {
    id: "cross-pinch", steps: [9],
    q: "A network transfers a duty Q across the pinch.  What is the consequence?",
    options: [
      "Only the hot utility rises, by Q",
      "The utility targets themselves move up by Q",
      "Nothing, as long as every match respects the minimum approach",
      "Both the hot and the cold utility duties exceed their targets by Q",
    ],
    correct: 3,
    feedback: "The region above the pinch loses heat it required and the hot utility replaces it; the region below gains heat in excess and the cold utility rejects it.  The targets do not move, but both duties used rise by Q.",
  },
];
