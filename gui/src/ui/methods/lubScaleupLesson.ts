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
  The chapter "Scale-up of a fixed-bed adsorber by the length of unused bed",
  as DATA: the opening paragraph, one step per quantity or method, the limits
  and the problems.  LubScaleupTool.tsx draws it as a handbook chapter
  (lessonDocument.tsx, form "handbook") and places the worked examples, which
  read the engine's run, inside the sections.

  The relations are written as the engine and the page evaluate them, read in
  the code and not from memory:

    the fixed-bed model, its mesh and scheme   src/unitOperations/batch/
                                               FixedBedAdsorber.H (head)
    the declared column L, area, eps, u, T, P  FixedBedAdsorber.cpp, the
                                               operation block
    rho_b                                      the adsorbent record's rho_bulk
                                               (Adsorbent.cpp)
    t_stoichiometric_<i> = (L/u) R_f           FixedBedAdsorber.cpp, where the
                                               campaign's initial state is set;
                                               no term for an initial loading
    integral_anchor_<i>, the 5/50/95 % times   FixedBedAdsorber.cpp, the outlet
                                               sampler (trapezoid and linear
                                               interpolation over every
                                               accepted step)
    retention_factor_<i>, qbar_<i>_final       FixedBedAdsorber.cpp, kpis()
    the page's own arithmetic                  lubScaleupMath.ts
    the witness                                tutorials/batch/adsorber/
                                               batch13_breakthrough_co2

  The numbers of the witness are not typed here: the examples print them from
  the run.  The symbols are those of breakthroughLesson.ts.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonLimit, LessonStep, SymbolGloss };

/** The chapter's opening paragraph: its summary. */
export const LUB_SCALEUP_OPENING =
  "A fixed-bed adsorber is taken off stream at the breakthrough time \\(t_b\\), when "
  + "the outlet concentration reaches a set fraction \\(f_b\\) of the feed. At that "
  + "instant the mass-transfer zone is still inside the bed, so part of the capacity "
  + "is not used. The {@stoichiometric-time|stoichiometric time} \\(t_\\mathrm{st}\\), the area above the "
  + "breakthrough curve \\(c_\\mathrm{out}/c_\\mathrm{in}\\) against \\(t\\), is the "
  + "time at which a front with no width would leave the bed, and the length of "
  + "unused bed is \\(\\mathrm{LUB} = L_\\mathrm{lab}(1 - t_b/t_\\mathrm{st})\\), in m. "
  + "On a favourable isotherm the zone reaches a constant pattern, and LUB then "
  + "depends on the adsorbent, the particle size, the feed, the temperature and the "
  + "superficial velocity \\(u\\), and not on the bed length. A bed for a service time "
  + "\\(t_\\mathrm{req}\\) at the same \\(u\\) is therefore the equilibrium section "
  + "\\(L_\\mathrm{es} = L_\\mathrm{lab}\\,t_\\mathrm{req}/t_\\mathrm{st}\\) plus the same "
  + "LUB, \\(L_\\mathrm{full} = L_\\mathrm{es} + \\mathrm{LUB}\\), and its diameter "
  + "follows from the design flow, \\(D = \\sqrt{4Q/(\\pi u)}\\). The figure is the "
  + "engine's integration of a laboratory column; the page reads the two times off "
  + "it, with the engine's own values beside each step.";

export const LUB_SCALEUP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Breakthrough curve and breakthrough time",
    body: "A breakthrough experiment feeds a packed column at constant superficial "
      + "velocity and composition and records the outlet concentration until it "
      + "equals the feed. The record is the {@breakthrough-curve|breakthrough curve}, "
      + "\\(f(t) = c_\\mathrm{out}/c_\\mathrm{in}\\), valid for the column length, "
      + "velocity, feed concentration, temperature, pressure, adsorbent and particle "
      + "size of the run. The curve drawn here is computed: the engine's fixed bed "
      + "(FixedBedAdsorber) integrates a solute balance with axial dispersion and a "
      + "linear-{@driving-force|driving-force} uptake, at constant declared \\(u\\), pressure and "
      + "temperature, by finite volumes on a declared uniform mesh. The breakthrough "
      + "time \\(t_b\\) is the first time the curve reaches the criterion \\(f_b\\). "
      + "The criterion is a specification of the process downstream, not a property "
      + "of the bed. The page finds \\(t_b\\) by linear interpolation between the two "
      + "samples of the written trajectory that bracket \\(f_b\\).",
    formula: String.raw`\begin{aligned}
\varepsilon \frac{\partial c}{\partial t} + \rho_b \frac{\partial q}{\partial t} &= -u \frac{\partial c}{\partial z} + D_\mathrm{ax} \frac{\partial^2 c}{\partial z^2}\\[4pt]
\frac{\partial q}{\partial t} &= k_\mathrm{LDF} \left( q^* - q \right)\\[4pt]
f(t) &= \frac{c_\mathrm{out}(t)}{c_\mathrm{in}} \qquad f(t_b) = f_b
\end{aligned}`,
    where: [
      { sym: "\\varepsilon", means: "interparticle void fraction of the bed" },
      { sym: "c", means: "gas-phase concentration of the adsorbing species at "
        + "axial position z", unit: "mol/m3" },
      { sym: "t", means: "time since the feed was admitted to the bed", unit: "s" },
      { sym: "\\rho_b", means: "bulk density of the packing, mass of adsorbent per "
        + "volume of bed, voids included; the adsorbent record's rho_bulk",
        unit: "kg/m3" },
      { sym: "q", means: "loading of the solid at position z", unit: "mol/kg" },
      { sym: "u", means: "superficial velocity, volumetric flow over the empty "
        + "cross-section; a declared constant of the engine's model", unit: "m/s" },
      { sym: "z", means: "axial position from the inlet", unit: "m" },
      { sym: "D_\\mathrm{ax}", means: "axial dispersion coefficient on the "
        + "superficial basis, declared in the case", unit: "m2/s" },
      { sym: "k_\\mathrm{LDF}", means: "{@linear-driving-force|linear-driving-force} coefficient, declared in the case "
        + "as sample data", unit: "1/s" },
      { sym: "q^*", means: "loading in equilibrium with the local gas, from the "
        + "adsorbent's isotherm record", unit: "mol/kg" },
      { sym: "f", means: "outlet concentration as a fraction of the feed" },
      { sym: "c_\\mathrm{out}", means: "concentration leaving the bed", unit: "mol/m3" },
      { sym: "c_\\mathrm{in}", means: "feed concentration", unit: "mol/m3" },
      { sym: "t_b", means: "breakthrough time", unit: "s" },
      { sym: "f_b", means: "breakthrough criterion, the value of f at which the "
        + "bed is taken off stream; a specification" },
    ],
    note: "Engine and textbook. The engine records its own crossing times at three "
      + "fixed levels, 0.05, 0.50 and 0.95 (the KPIs t_breakthrough_5pct, t_50 and "
      + "t_breakthrough_95pct), by the same linear interpolation applied to every "
      + "accepted integration step. The page applies it to the written samples, one "
      + "per writeInterval, at any criterion; the runs of this page write 420 samples. "
      + "When the front is only a few samples wide the two differ, and the difference "
      + "is sampling: Example 1 prints both. A measured curve has the same limitation at its own sampling "
      + "interval.",
  },
  {
    n: 2,
    title: "Stoichiometric time",
    body: "The {@stoichiometric-time|stoichiometric time} \\(t_\\mathrm{st}\\) is the time at which a front "
      + "of zero width, carrying the same amount of solute, would reach the outlet. "
      + "A solute balance on the bed between the start and saturation gives it as the "
      + "area above the breakthrough curve. On sampled data the page evaluates that "
      + "area by the trapezoidal rule, from the first sample to the last. For a bed "
      + "that starts clean the same balance gives \\(t_\\mathrm{st}\\) from the "
      + "isotherm alone, as the transit time of the empty tube multiplied by the "
      + "retention factor \\(R_f\\); the engine computes this before it integrates "
      + "and publishes it as the KPI t_stoichiometric.",
    formula: String.raw`\begin{aligned}
t_\mathrm{st} &= \int_0^\infty \left( 1 - \frac{c_\mathrm{out}}{c_\mathrm{in}} \right) \mathrm{d}t
 \;\approx\; \sum_k \tfrac{1}{2} (t_{k+1} - t_k) \left[ (1 - f_k) + (1 - f_{k+1}) \right]\\[4pt]
t_\mathrm{st} &= \frac{L_\mathrm{lab}}{u} R_f \qquad R_f = \varepsilon + \rho_b \frac{q^*(c_\mathrm{in})}{c_\mathrm{in}}
\end{aligned}`,
    where: [
      { sym: "t_\\mathrm{st}", means: "stoichiometric time", unit: "s" },
      { sym: "\\sum_k", means: "sum over the pairs of consecutive samples k, k+1" },
      { sym: "t_k,\\ t_{k+1}", means: "times of two consecutive samples", unit: "s" },
      { sym: "f_k,\\ f_{k+1}", means: "values of f at those samples" },
      { sym: "L_\\mathrm{lab}", means: "packed length of the laboratory column",
        unit: "m" },
      { sym: "R_f", means: "retention factor: the stoichiometric time in units of "
        + "the empty-tube transit time; the KPI retention_factor" },
    ],
    note: "Engine and textbook. (1) The engine's \\(t_\\mathrm{st} = (L_\\mathrm{lab}/u) R_f\\) "
      + "omits the initial loading and the initial gas concentration: it is "
      + "the value for a clean bed. On a bed that starts partly loaded the area "
      + "above the curve is smaller than this KPI, and the area is the one to use. "
      + "(2) Textbooks often drop the void term and write "
      + "\\(t_\\mathrm{st} \\approx L_\\mathrm{lab}\\rho_b q^*/(u\\,c_\\mathrm{in})\\); the "
      + "engine keeps \\(\\varepsilon\\), and Example 2 prints its share. (3) The engine "
      + "also integrates the area itself, on every accepted step (the KPI "
      + "integral_anchor); the page integrates the written samples. (4) The page's "
      + "sum stops at the last sample. If \\(f\\) there is below 0.95 the page marks the "
      + "data incomplete: \\(t_\\mathrm{st}\\) is then a lower bound, LUB and the "
      + "loading of the next section are low, and \\(L_\\mathrm{es}\\), which divides by "
      + "\\(t_\\mathrm{st}\\), is too long. (5) At 15 % solute the engine still holds "
      + "\\(u\\) constant and supplies the carrier the uptake would otherwise remove, "
      + "as a named stream of the run. In a real column the flow falls across the "
      + "zone, and the area must be taken on molar flows, "
      + "\\(1 - F_\\mathrm{out}y_\\mathrm{out}/(F_\\mathrm{in}y_\\mathrm{in})\\), not on "
      + "concentrations.",
  },
  {
    n: 3,
    title: "Equilibrium loading from the curve",
    body: "The same balance, solved for the loading, gives the capacity of the "
      + "adsorbent at the feed concentration from the curve alone: the solute fed up "
      + "to \\(t_\\mathrm{st}\\), less what the voids hold at the feed concentration, "
      + "per mass of packing. The isotherm gives the same quantity independently; the "
      + "page recovers it from the engine's retention factor by inverting its "
      + "definition. Agreement of the two shows that the curve was recorded to "
      + "saturation and that \\(c_\\mathrm{in}\\), \\(\\rho_b\\), \\(u\\) and "
      + "\\(L_\\mathrm{lab}\\) are those of the run. It does not show that the pattern "
      + "is constant.",
    formula: String.raw`\begin{aligned}
\rho_b\, q^*\, L_\mathrm{lab} &= u\, c_\mathrm{in}\, t_\mathrm{st} - \varepsilon\, c_\mathrm{in}\, L_\mathrm{lab}\\[4pt]
q^*_\mathrm{curve} &= \frac{c_\mathrm{in} \left( u\, t_\mathrm{st} - \varepsilon\, L_\mathrm{lab} \right)}{\rho_b\, L_\mathrm{lab}}\\[4pt]
q^*_\mathrm{isotherm} &= \frac{(R_f - \varepsilon)\, c_\mathrm{in}}{\rho_b}
\end{aligned}`,
    where: [
      { sym: "q^*_\\mathrm{curve}", means: "equilibrium loading at the feed "
        + "concentration, from the area above the curve", unit: "mol/kg" },
      { sym: "q^*_\\mathrm{isotherm}", means: "the same loading from the isotherm, "
        + "recovered from the engine's retention factor", unit: "mol/kg" },
    ],
    note: "A low \\(q^*_\\mathrm{curve}\\) indicates a curve stopped before saturation "
      + "or a bed that did not start clean; a high one indicates a feed concentration, "
      + "bulk density or flow different from those recorded. The engine also "
      + "publishes the bed-average loading at the end of the run (the KPI "
      + "qbar_final), which equals \\(q^*\\) only on a saturated bed. The feed "
      + "concentration is not read from the case: it is the late plateau of the "
      + "outlet divided by the engine's KPI c_out_over_cin_final.",
  },
  {
    n: 4,
    title: "Length of unused bed",
    body: "At \\(t_b\\) the bed upstream of the zone is in equilibrium with the feed, "
      + "the bed downstream is clean and the zone is partly loaded. The fraction of "
      + "the capacity used is \\(f_\\mathrm{used}\\), and the remainder, expressed as a "
      + "length of bed at full loading, is the length of unused bed. LUB is an "
      + "equivalent length: the unused capacity lies inside the partly loaded zone, "
      + "not in a clean slice at the outlet. For a front symmetric about "
      + "\\(t_\\mathrm{st}\\) the zone between the criterion and its complement "
      + "\\(1 - f_b\\) is twice the LUB.",
    formula: String.raw`\begin{aligned}
f_\mathrm{used} &= \frac{t_b}{t_\mathrm{st}} \qquad
f_{\mathrm{used},A} = \frac{1}{t_\mathrm{st}} \int_0^{t_b} (1 - f)\, \mathrm{d}t\\[4pt]
\mathrm{LUB} &= L_\mathrm{lab} \left( 1 - \frac{t_b}{t_\mathrm{st}} \right)\\[4pt]
L_\mathrm{MTZ} &\approx 2\, \mathrm{LUB} \qquad \text{(symmetric front)}
\end{aligned}`,
    where: [
      { sym: "f_\\mathrm{used}", means: "fraction of the bed's capacity used at "
        + "breakthrough, as the ratio of the two times; the form the page sizes with" },
      { sym: "f_{\\mathrm{used},A}", means: "the same fraction by the area above the "
        + "curve up to the breakthrough time; it is smaller by the solute that "
        + "left the bed before breakthrough" },
      { sym: "\\mathrm{LUB}", means: "length of unused bed", unit: "m" },
      { sym: "L_\\mathrm{MTZ}", means: "length of the mass-transfer zone", unit: "m" },
    ],
    note: "Engine and textbook. The two forms of the used fraction differ by "
      + "\\(\\int_0^{t_b} f\\,\\mathrm{d}t / t_\\mathrm{st}\\), which is small when "
      + "\\(f_b\\) is small; the time-ratio form is the usual one and is what the "
      + "page uses, and Example 4 prints both. The engine publishes no LUB. The page "
      + "computes it twice: from the two times read off the written samples, and "
      + "from the engine's KPIs t_breakthrough_5pct and t_stoichiometric, which "
      + "resolve the front on the integration steps and apply at \\(f_b = 0.05\\) "
      + "only. A stricter criterion gives an earlier \\(t_b\\) and a larger LUB.",
  },
  {
    n: 5,
    title: "Constant pattern",
    body: "On a favourable isotherm, one concave to the concentration axis, the "
      + "high-concentration part of the front travels faster than the "
      + "low-concentration part and the front sharpens, while dispersion and the "
      + "resistance to mass transfer spread it. The two effects balance after a "
      + "length of bed, and from there the zone travels at the velocity of the "
      + "stoichiometric front, \\(u_\\mathrm{sh}\\), without change of shape: the "
      + "constant pattern. LUB is then independent of the bed length, and the "
      + "breakthrough time is linear in the bed length with LUB as the intercept on "
      + "the length axis. This is the assumption on which the scale-up rests. One "
      + "curve cannot verify it; two columns of different length at the same "
      + "conditions can, and Example 5 runs the engine on a second bed of half the "
      + "length for that purpose.",
    formula: String.raw`\begin{aligned}
\frac{\mathrm{d}^2 q^*}{\mathrm{d}c^2} &< 0 \qquad \text{(favourable isotherm)}\\[4pt]
u_\mathrm{sh} &= \frac{u}{R_f} = \frac{L_\mathrm{lab}}{t_\mathrm{st}}\\[4pt]
t_b &= \frac{L_\mathrm{lab} - \mathrm{LUB}}{u_\mathrm{sh}}
\end{aligned}`,
    where: [
      { sym: "u_\\mathrm{sh}", means: "velocity of the stoichiometric front along "
        + "the bed", unit: "m/s" },
    ],
    note: "Engine and textbook. The engine's mesh is declared (nCells) and its "
      + "convection scheme adds a numerical spreading that grows with the cell size. "
      + "The bed-length control changes \\(L_\\mathrm{lab}\\) at the declared number "
      + "of cells, so the cells lengthen with the bed and the computed front "
      + "widens: the LUB read from a longer bed on this page rises with length for "
      + "a numerical reason, not a physical one. Example 5 removes the effect by "
      + "running the half-length bed with half the cells, at the same cell size. A "
      + "comparison of two real columns is free of that term, and requires only the "
      + "same packing and conditions.",
  },
  {
    n: 6,
    title: "Scale-up at constant superficial velocity",
    body: "The plant bed is run at the superficial velocity of the laboratory "
      + "column, because LUB was measured at that velocity: the {@mass-transfer-coefficient|film coefficient}, "
      + "the axial dispersion and therefore the zone width depend on it. At fixed "
      + "\\(u\\) the stoichiometric time is proportional to the bed length, so the "
      + "equilibrium section whose stoichiometric front arrives at the required "
      + "service time is the laboratory length multiplied by the ratio of the two "
      + "times. LUB is added once. The diameter follows from the design flow at the "
      + "same velocity, and the adsorbent mass from the bulk density.",
    formula: String.raw`\begin{aligned}
L_\mathrm{es} &= u_\mathrm{sh}\, t_\mathrm{req} = L_\mathrm{lab} \frac{t_\mathrm{req}}{t_\mathrm{st}}\\[4pt]
L_\mathrm{full} &= L_\mathrm{es} + \mathrm{LUB}\\[4pt]
\eta_\mathrm{bed} &= \frac{L_\mathrm{es}}{L_\mathrm{full}}\\[4pt]
D &= \sqrt{\frac{4Q}{\pi u}}\\[4pt]
m_\mathrm{ads} &= \rho_b \frac{\pi D^2}{4} L_\mathrm{full}
\end{aligned}`,
    where: [
      { sym: "L_\\mathrm{es}", means: "length of the equilibrium section: the bed "
        + "that would serve if the front had no width", unit: "m" },
      { sym: "t_\\mathrm{req}", means: "required service time before the bed is "
        + "taken off stream", unit: "s" },
      { sym: "L_\\mathrm{full}", means: "length of the plant bed", unit: "m" },
      { sym: "\\eta_\\mathrm{bed}", means: "bed utilisation: the fraction of the "
        + "plant bed's capacity used at the end of the service time" },
      { sym: "D", means: "diameter of the plant bed", unit: "m" },
      { sym: "Q", means: "design volumetric feed flow at the conditions of the "
        + "bed", unit: "m3/s" },
      { sym: "\\pi", means: "ratio of a circle's circumference to its diameter" },
      { sym: "m_\\mathrm{ads}", means: "mass of adsorbent in the plant bed",
        unit: "kg" },
    ],
    note: "Because LUB is added and not scaled, the unused fraction falls as the "
      + "bed lengthens: \\(1 - \\eta_\\mathrm{bed} = \\mathrm{LUB}/L_\\mathrm{full}\\). "
      + "Scaling the laboratory length by \\(t_\\mathrm{req}/t_b\\) instead "
      + "over-sizes the bed by \\(\\mathrm{LUB}\\,(t_\\mathrm{req}/t_b - 1)\\). The "
      + "criterion, the service time and the design flow are specifications: they "
      + "change the sizing and not the curve, so the engine is not run again when "
      + "they change. The velocity, length, temperature, pressure and horizon of the "
      + "laboratory column are written into the case and the engine re-runs it. The "
      + "method gives no pressure drop; it must be computed for the bed length, "
      + "particle size and velocity obtained, and can exclude the design.",
  },
  {
    n: 7,
    title: "Cycle time and paired beds",
    body: "A fixed bed is a batch device. Continuous service takes at least two "
      + "beds, one on stream while the other is regenerated, exchanged at or before "
      + "the service time. The service time sized above is therefore the upper "
      + "bound on the time available for the regeneration of the other bed (heating "
      + "and purge, depressurisation, displacement) and its return to service "
      + "conditions; if the regeneration takes longer, a third bed is required. "
      + "With a symmetric exchange the full cycle of each bed is twice the service "
      + "time. Regeneration is not sized here. The cases batch21_tsa_hot_purge (one "
      + "temperature-swing half-cycle), batch23_tsa_cycles (three cycles in one "
      + "campaign) and batch24_blowdown_inert (pressure-swing blowdown) compute it. "
      + "A regenerated bed is seldom clean: its residual loading shortens the "
      + "stoichiometric time of the next service step, which the clean-bed "
      + "expression of the engine omits.",
  },
  {
    n: 8,
    title: "Failure of the method",
    body: "The method fails where LUB is not a constant of the conditions. On a "
      + "linear isotherm nothing sharpens the front, its width grows with the square "
      + "root of the distance travelled, and a LUB from a short column "
      + "underestimates that of a long one. On an unfavourable isotherm the front "
      + "is a proportionate pattern whose width grows in proportion to the "
      + "distance, so LUB scales with the bed and adding it once is wrong; the same "
      + "holds for the desorption front of a favourable isotherm. A column shorter "
      + "than the length the pattern needs to form gives a curve that is not the "
      + "constant pattern. A change of velocity, particle size, temperature, "
      + "pressure, feed composition, adsorbent batch or initial loading changes the "
      + "zone, and the LUB must be measured again. A bed that is not isothermal "
      + "carries a thermal wave: the loaded zone is hotter, its capacity lower and "
      + "the front broader than in a small, nearly isothermal laboratory column. "
      + "With several adsorbing species each has its own zone and the weakly held "
      + "one is displaced ahead of the others; the bed is sized on the first to "
      + "reach its criterion.",
    formula: String.raw`\begin{aligned}
\mathrm{LUB} &\propto L_\mathrm{lab}^{1/2} \qquad \text{(linear isotherm)}\\[4pt]
\mathrm{LUB} &\propto L_\mathrm{lab} \qquad \text{(unfavourable isotherm)}
\end{aligned}`,
    note: "None of these is detected by the arithmetic: a curve from a spreading "
      + "front has two times and an area like any other, and the page sizes from "
      + "it without a warning. The capacity check of the loading section detects an "
      + "incomplete curve only. The chapter case has a {@langmuir-isotherm|Langmuir} isotherm, which is "
      + "favourable, at a declared constant temperature.",
  },
];

export const LUB_SCALEUP_LIMITS: readonly LessonLimit[] = [
  {
    id: "constant-pattern",
    title: "Constant pattern",
    body: "Every length here rests on the zone travelling unchanged, which a "
      + "favourable isotherm and a column longer than the formation length give.  "
      + "One curve does not show whether the zone had settled; the capacity check "
      + "detects a cut tail, not a spreading front.  A linear or unfavourable "
      + "isotherm, or a column shorter than its zone, gives a curve this method "
      + "sizes from wrongly with no warning.",
  },
  {
    id: "isothermal-lab-data",
    title: "Isothermal bed",
    body: "The chapter case holds T constant by declaration and the arithmetic "
      + "assumes the plant bed does too.  Adsorption is exothermic; a large "
      + "bed with a concentrated feed heats where it loads, the affinity "
      + "falls, the zone broadens and arrives early.  A thermal run "
      + "(batch20, batch22) changes the curve the page reads, but the "
      + "scale-up still treats LUB as a constant of the conditions.",
  },
  {
    id: "same-conditions",
    title: "Identical conditions in laboratory and plant",
    body: "The unused length is transferred, never scaled.  Change u and the "
      + "zone width changes with the rate of uptake; change the particle "
      + "size and both the LDF coefficient and the dispersion change; change "
      + "T and the isotherm changes.  The same holds for the adsorbent "
      + "material and batch, the feed composition, the pressure and the "
      + "loading the bed starts from (a regenerated bed is rarely clean).  "
      + "A plant bed at other conditions needs a curve measured at those "
      + "conditions.",
  },
  {
    id: "no-pressure-drop",
    title: "Pressure drop",
    body: "D is set by the flow and the velocity alone, and L_full by the "
      + "service time.  The pressure drop across a bed that long, packed "
      + "with that particle size, at that velocity, is not computed here, "
      + "and it can rule the design out; a shorter, wider bed at a lower "
      + "velocity is then the answer, with a LUB measured at that velocity.",
  },
  {
    id: "single-adsorbate",
    title: "Single adsorbate",
    body: "The chapter case feeds one adsorbing species in an inert carrier and "
      + "the arithmetic sizes for one front.  A multi-component feed carries "
      + "one zone per species, the weakly held one displaced ahead of the "
      + "strongly held one, and the bed is sized on whichever breaks through "
      + "first at its own criterion, a decision this page does not make.",
  },
  {
    id: "tail-cut",
    title: "Truncation of the curve at the last sample",
    body: "The trapezoid stops where the data stop.  On a run or a measurement "
      + "stopped before the outlet reaches 0.95 of the feed the reported t_st is "
      + "a lower bound and the page marks it.  The horizon of the run (or the "
      + "experiment) must reach the feed value before a length is taken from it.",
  },
  {
    id: "constant-velocity",
    title: "Constant superficial velocity in a concentrated feed",
    body: "The engine's model holds u, P and T constant along the bed.  At 15 % "
      + "solute the uptake removes a significant part of the flow, and the model "
      + "supplies the corresponding carrier as a named inlet stream of the run "
      + "(KPIs carrier_fabricated_mol, carrier_makeup_rel).  The balance of the "
      + "page is consistent with that model; a measured curve at this concentration "
      + "must be integrated on molar flows.  The engine's flowModel {@ergun-equation|ergun} removes "
      + "the assumption.",
  },
  {
    id: "engine-sources",
    title: "Engine sources of each number",
    body: "The declared laboratory column is the operation block of the unit "
      + "(L, area, eps, u, T, P) in system/flowsheetDict; rho_b is the adsorbent "
      + "record's rho_bulk.  The engine's t_stoichiometric_<i> = (L/u) R_f, with "
      + "R_f = eps + rho_b q*(c_in)/c_in, is computed in "
      + "src/unitOperations/batch/FixedBedAdsorber.cpp before the integration; its "
      + "trapezoid over the outlet (integral_anchor_<i>) and its crossings at 5, 50 "
      + "and 95 %, by linear interpolation, are accumulated in the same file on "
      + "every accepted step; retention_factor_<i> and qbar_<i>_final are published "
      + "by its kpis().  The chapter case is batch/adsorber/batch13_breakthrough_co2.",
  },
  {
    id: "model-not-measurement",
    title: "Computed curve and measured curve",
    body: "The curve drawn by default is the engine's integration of the chapter case: "
      + "a one-dimensional model with a linear driving force, on the engine's "
      + "default second-order van Leer scheme at the declared mesh.  The case's "
      + "own header records what the mesh does to the front (width, unused length, "
      + "and the first-order upwind scheme for comparison).  A measurement "
      + "enters through the open case: `constant/experimental/"
      + "breakthrough.csv` (a `t_s,c_over_c0` header, `#` comments allowed, "
      + "one row per sample) is drawn as markers beside the engine's curve and "
      + "put through the same arithmetic, labelled measured.  The chapter "
      + "case carries none.",
  },
];

/** The problems at the foot of the chapter; optional.  The ids are kept. */
export const LUB_SCALEUP_QUIZ: readonly QuizQuestion[] = [
  {
    id: "lab-to-plant", steps: [6],
    q: "A laboratory breakthrough curve is available at one bed length and one superficial velocity.  Which quantities does the scale-up deliver, and at what condition?",
    options: [
      "The plant bed length for a required service time and its diameter for the design flow, at the superficial velocity of the laboratory column",
      "The plant bed length at any velocity, since LUB is a property of the adsorbent only",
      "The isotherm of the adsorbent over the full concentration range",
      "The pressure drop of the plant bed",
    ],
    correct: 0,
    feedback: "The curve fixes t_b, t_st and LUB at its own conditions; the length "
      + "follows from the service time and the diameter from the flow, both at the "
      + "same u.  One curve gives one point of the isotherm, and no pressure drop.",
  },
  {
    id: "two-times", steps: [1, 2],
    q: "Of the two times read from a breakthrough curve, which depends on a specification and which on the capacity of the bed?",
    options: [
      "The breakthrough time depends on the criterion f_b, a specification; the stoichiometric time is the area above the curve and depends on the capacity",
      "The stoichiometric time depends on the criterion; the breakthrough time is fixed by the capacity",
      "Both depend only on the criterion",
      "Both are fixed by the capacity and are independent of the criterion",
    ],
    correct: 0,
    feedback: "t_b moves with f_b; t_st = (L/u) R_f for a clean bed and does not.",
  },
  {
    id: "unused-bed", steps: [4, 5],
    q: "Under a constant pattern, how does the length of unused bed vary with the bed length at fixed conditions?",
    options: [
      "It is independent of the bed length",
      "It is proportional to the bed length",
      "It is proportional to the square root of the bed length",
      "It is inversely proportional to the bed length",
    ],
    correct: 0,
    feedback: "The zone travels unchanged, so the unused capacity at breakthrough "
      + "is the same length in every bed.  Proportional to the square root is the "
      + "linear isotherm; proportional to the length is the unfavourable one.",
  },
  {
    id: "same-velocity", steps: [6],
    q: "Why is the superficial velocity held at the laboratory value in the scale-up?",
    options: [
      "The zone width, and so LUB, depends on the velocity through the film coefficient and the axial dispersion",
      "The equilibrium loading depends on the velocity",
      "The stoichiometric time is independent of the velocity",
      "The bulk density of the packing depends on the velocity",
    ],
    correct: 0,
    feedback: "LUB is a rate quantity measured at one velocity.  The loading is an "
      + "equilibrium quantity and does not depend on u; t_st is inversely "
      + "proportional to u.",
  },
  {
    id: "plant-length", steps: [6],
    q: "A 0.5 m laboratory column has t_b = 2934 s and t_st = 3041 s.  The plant bed must hold the outlet for 10 000 s at the same velocity.  What bed length does the method give?",
    options: [
      "About 1.66 m: the equilibrium section 0.5 × 10 000/3041 plus the unused length 0.0175 m",
      "About 1.64 m: the equilibrium section alone",
      "About 1.70 m: the laboratory length scaled by t_req/t_b",
      "About 0.5 m: the laboratory length",
    ],
    correct: 0,
    feedback: "L_es = 0.5 × 10 000/3041 = 1.645 m; adding LUB = 0.5 (1 − 2934/3041) "
      + "= 0.0175 m gives 1.662 m.  Scaling by t_b instead gives 1.704 m: it "
      + "scales the unused length, which is added once.",
  },
  {
    id: "pairs", steps: [7],
    q: "In a two-bed plant, what does the service time of one bed bound?",
    options: [
      "The time available to regenerate the other bed and return it to service conditions",
      "The pressure drop of the bed on stream",
      "The equilibrium loading of the adsorbent",
      "The diameter of the beds",
    ],
    correct: 0,
    feedback: "One bed is on stream while the other is regenerated; if the "
      + "regeneration does not fit in the service time a third bed is required.",
  },
];
