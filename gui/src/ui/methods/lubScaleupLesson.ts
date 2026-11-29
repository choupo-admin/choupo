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
  The LUB scale-up lesson, as DATA -- the design method that turns a measured
  breakthrough curve from a laboratory column into a full-scale bed.

  It is a DIFFERENT lesson from breakthroughLesson.ts and deliberately does
  not repeat it.  That page teaches what the S-curve IS (a mass-transfer zone
  going past the exit) and defines LUB in one step; this one starts from a
  curve a student already has and asks the plant question: how long a bed,
  at what diameter, for the service time the process needs.  The two share
  their symbols on purpose -- a reader who has done that page meets nothing
  renamed here.

  Everything asserted was checked against the code and the witness before it
  was written, never against memory:

    what the engine solves            src/unitOperations/batch/FixedBedAdsorber.H:41
    the declared lab column           system/flowsheetDict operation {L, area,
                                      eps, u, T, P} -- FixedBedAdsorber.cpp:209-214
    rho_b from the adsorbent record   Adsorbent.cpp:42 (`rho_bulk`),
                                      FixedBedAdsorber.cpp:262
    the pre-run t_st claim            FixedBedAdsorber.cpp:873-874, printed at
                                      1025-1031
    the engine's own trapezoid        FixedBedAdsorber.cpp:2040
    the engine's own 5 % crossing     FixedBedAdsorber.cpp:2041-2048
    the KPIs the tool reads           FixedBedAdsorber.cpp:3295-3303, 3341
    the witness's numbers             tutorials/batch/adsorber/
                                        batch13_breakthrough_co2/{system,expected}
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonLimit, LessonStep, SymbolGloss };

/** The ten-minute lead: the question, the one idea, one number the page
 *  itself produces (hand arithmetic below, at the engine's sampled curve:
 *  t_b 2913 s, t_st 3040.7 s, L_lab 0.5 m, t_req 10000 s). */
export const LUB_SCALEUP_LEAD: { question: string; idea: string; number: string } = {
  question: "A short laboratory column has given you a breakthrough curve.  "
    + "How long must the plant bed be to hold the outlet on specification "
    + "for a required service time?",
  idea: "Near the exit of the bed the solute sits in a travelling band (the "
    + "mass-transfer zone, the stretch where the solid goes from clean to "
    + "full; the Bed page draws it).  When you switch beds the band is "
    + "still inside the column, so the last stretch of bed is unused: the "
    + "length of unused bed, LUB.  If the band keeps its shape, LUB depends "
    + "on the conditions (velocity, particle size, temperature, feed) and "
    + "not on how long the bed is.  So the plant bed is the bed that would "
    + "do the job if the front were perfectly sharp (the equilibrium "
    + "section, from the stoichiometric time t_st) plus that same LUB, "
    + "added once.",
  number: "Classroom bed, 0.5 m, u = 0.05 m/s: t_b = 2913 s of t_st = 3041 s, "
    + "so LUB = 0.5 (1 − 2913/3041) = 2.1 cm.  For t_req = 10 000 s at the "
    + "same u: equilibrium section 0.5 × 10 000/3041 = 1.644 m, plus 2.1 cm, "
    + "L_full = 1.665 m, of which 98.7 % does equilibrium work.",
};

export const LUB_SCALEUP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "What a laboratory run gives you, and what the plant asks for",
    body: "A breakthrough experiment is cheap: pack a short column, feed it "
      + "at a fixed superficial velocity, and log the outlet concentration "
      + "against time until the column is spent.  What you hold afterwards "
      + "is one curve, c_out/c_in against t, measured at a known column "
      + "length, velocity, feed concentration, packing density, void "
      + "fraction and temperature.  The plant question is different in kind: "
      + "not what this column did, but how long a bed and what diameter will "
      + "hold a required feed flow for a required service time before the "
      + "outlet goes off specification.  The whole method rests on one "
      + "premise, and it is stated here rather than discovered later: on a "
      + "favourable isotherm (one that bends over, so the solid takes up "
      + "the solute eagerly at low concentration and the front sharpens as "
      + "it travels) the mass-transfer zone, the stretch of bed over which "
      + "the solid goes from clean to full, once formed, travels down the "
      + "bed without changing shape: a constant pattern.  Its length is then a property "
      + "of the adsorbent, the feed, the velocity, the temperature and the "
      + "particle size -- and not of the bed length.  That is what lets a "
      + "half-metre column say anything about a three-metre bed.",
    formula: String.raw`\begin{aligned}
\text{given}\quad & c_\mathrm{out}/c_\mathrm{in} \text{ against } t, \text{ at } L_\mathrm{lab},\ u,\ c_\mathrm{in},\ \rho_b,\ \varepsilon,\ T\\
\text{wanted}\quad & L_\mathrm{full} \text{ and } D \text{ for a service time } t_\mathrm{req} \text{ at the same } u
\end{aligned}`,
    where: [
      { sym: "c_\\mathrm{out}",
        means: "concentration leaving the column -- the "
        + "logged signal", unit: "mol/m³" },
      { sym: "c_\\mathrm{in}",
        means: "the feed concentration, which the outlet "
        + "climbs toward", unit: "mol/m³" },
      { sym: "t", means: "time since the feed was switched onto the clean "
        + "column", unit: "s" },
      { sym: "L_\\mathrm{lab}",
        means: "the laboratory column's packed length -- the "
        + "one number the method is going to change", unit: "m" },
      { sym: "u", means: "the superficial velocity, volumetric flow over "
        + "the empty tube's cross-section.  Held constant across the "
        + "scale-up, for a reason step 5 states", unit: "m/s" },
      { sym: "\\rho_b", means: "the bulk density of the packing, kilograms of "
        + "adsorbent per cubic metre of bed, voids included", unit: "kg/m³" },
      { sym: "\\varepsilon",
        means: "the interparticle void fraction of the bed" },
      { sym: "T", means: "the bed temperature -- isothermal in the "
        + "laboratory, and assumed the same at full scale", unit: "K" },
      { sym: "L_\\mathrm{full}", means: "the full-scale bed length the method "
        + "delivers", unit: "m" },
      { sym: "D", means: "the full-scale bed diameter, set by the design "
        + "feed flow at the same u", unit: "m" },
      { sym: "t_\\mathrm{req}",
        means: "the required service time: how long the plant "
        + "needs the outlet on specification before the bed is switched",
        unit: "s" },
    ],
    note: "When the premise fails, so does everything below.  On an "
      + "unfavourable or linear isotherm the zone never settles: it spreads "
      + "as it travels -- proportionally to √t on a linear isotherm, where "
      + "only dispersion and mass-transfer resistance spread it, and to t on "
      + "an unfavourable one, where the equilibrium itself pulls it apart -- "
      + "so a length measured in a short column "
      + "underestimates it in a long one.  A laboratory column shorter than "
      + "the zone never lets it form, so the curve you measured is not the "
      + "constant pattern at all.  And a plant bed run at a different "
      + "velocity, temperature or particle size has a different zone: the "
      + "number carried across is only valid at the conditions it was "
      + "measured under.  The classroom witness is a Langmuir (favourable: loading q* = q_max b y/(1 + b y), which bends over) "
      + "isotherm on a 0.5 m bed with a zone about 0.04 m long (the 5-95 % front, 231 s wide at u/R_f, is 0.038 m), so the "
      + "premise holds there.  A real data set has to be checked against "
      + "the premise by other means: step 3's equilibrium check catches a "
      + "cut tail, not a spreading front (see the limits below).",
  },
  {
    n: 2,
    title: "Two times read off the curve: breakthrough, and the stoichiometric "
      + "front",
    body: "The curve yields two times.  The breakthrough time t_b is where "
      + "the outlet first reaches the fraction of the feed you have declared "
      + "unacceptable -- 5 % by default here, and a knob, because it is a "
      + "specification and not a property of the bed.  The stoichiometric "
      + "time t_st is where the front would have arrived if it were "
      + "infinitely sharp, and the curve gives it as an area: the solute that "
      + "leaked out before t_st and the capacity still filling after it are "
      + "equal, so the area above the curve, out to where it reaches the "
      + "feed value, is t_st itself.  On data that area is a trapezoid sum "
      + "over the samples.",
    formula: String.raw`\begin{aligned}
t_b :\quad & c_\mathrm{out}/c_\mathrm{in} = f_b \qquad (f_b = 0.05 \text{ unless you choose otherwise})\\[4pt]
t_\mathrm{st} &= \int_0^\infty \left( 1 - \frac{c_\mathrm{out}}{c_\mathrm{in}} \right) \mathrm{d}t\\[4pt]
&\approx \sum_k \tfrac{1}{2} (t_{k+1} - t_k) \left[ (1 - f_k) + (1 - f_{k+1}) \right]
\end{aligned}`,
    where: [
      { sym: "t_b", means: "the breakthrough time -- the first instant the "
        + "outlet reaches the declared fraction f_b, found by linear "
        + "interpolation between the two samples that bracket it, which is "
        + "the engine's own rule for its 5 % crossing", unit: "s" },
      { sym: "f_b", means: "the breakthrough criterion, c_out/c_in at which "
        + "you switch beds -- a specification you declare (the knob), never "
        + "a datum the curve carries" },
      { sym: "t_\\mathrm{st}",
        means: "the stoichiometric time: the area above the "
        + "curve, and the arrival time of an ideal square front carrying the "
        + "same total", unit: "s" },
      { sym: "\\sum_k",
        means: "a sum over every pair of consecutive samples k, "
        + "k+1 of the logged curve" },
      { sym: "t_k,\\ t_{k+1}", means: "the times of two consecutive samples",
        unit: "s" },
      { sym: "f_k,\\ f_{k+1}", means: "c_out/c_in at those two samples -- the "
        + "trapezoid rule applied to the data, which is exactly the "
        + "quadrature the engine runs on its own outlet" },
    ],
    note: "The tail is handled honestly rather than extrapolated.  The sum "
      + "runs to the last sample; whatever the curve would still have "
      + "contributed after it is dropped, and the tool says what the outlet "
      + "had reached there.  If the last sample has not reached "
      + "c_out/c_in = 0.95 the data are incomplete and t_st is a lower bound.  "
      + "That does not make every number below a lower bound: q*_curve and "
      + "LUB inherit the underestimate, but L_es divides by t_st and so "
      + "comes out too long, and so does L_full whenever the service time "
      + "sought is longer than the laboratory breakthrough time (the usual "
      + "case: L_full = L_lab [1 + (t_req − t_b)/t_st]) — a truncated curve "
      + "makes the bed look worse than it is.  Do not size from it; extend the curve first.  "
      + "The engine publishes its own t_st for the same "
      + "curve -- the analytic (L/u)·R_f it announced before integrating "
      + "(the t_stoichiometric_<i> KPI) -- and the "
      + "tool prints it beside the trapezoid: two readings of one quantity, "
      + "and the gap between them is the mesh plus the dropped tail, nothing "
      + "else.  On the witness they agree to about four digits (3040.7 s against 3040.5 s): the tool integrates the samples the trajectory is written at, 100 s apart, and the engine its own steps.",
  },
  {
    n: 3,
    title: "The capacity the curve implies, checked against the isotherm",
    body: "Before scaling anything, check that the curve is the curve of a "
      + "bed that reached equilibrium.  A solute balance over the column up "
      + "to t_st says so: everything fed until then either sits on the solid "
      + "at the equilibrium loading or fills the voids at the feed "
      + "concentration.  Solve that for the loading and you have a capacity "
      + "read purely from the curve.  The engine holds an independent "
      + "reading of the same number -- its retention factor KPI folds the "
      + "isotherm's q*(c_in) in, by its own definition, and solving that "
      + "definition for q* gives the isotherm's answer.  The two must agree.",
    formula: String.raw`\begin{aligned}
\rho_b\, q^*\, L_\mathrm{lab} &= u\, c_\mathrm{in}\, t_\mathrm{st} - \varepsilon\, c_\mathrm{in}\, L_\mathrm{lab}\\[4pt]
q^*_\mathrm{curve} &= \frac{c_\mathrm{in} \left( u\, t_\mathrm{st} - \varepsilon\, L_\mathrm{lab} \right)}{\rho_b\, L_\mathrm{lab}}\\[4pt]
q^*_\mathrm{isotherm} &= \frac{(R_f - \varepsilon)\, c_\mathrm{in}}{\rho_b}
 &\qquad R_f &= \varepsilon + \rho_b \frac{q^*(c_\mathrm{in})}{c_\mathrm{in}}
\end{aligned}`,
    where: [
      { sym: "q^*", means: "the equilibrium loading of the solid at the feed "
        + "concentration -- moles held per kilogram of adsorbent when the "
        + "solid has stopped taking anything up", unit: "mol/kg" },
      { sym: "q^*_\\mathrm{curve}",
        means: "that loading as the curve implies it: the "
        + "solute fed to t_st, less what the voids hold, per kilogram of "
        + "packing", unit: "mol/kg" },
      { sym: "q^*_\\mathrm{isotherm}",
        means: "the same loading as the isotherm gives "
        + "it, recovered from the engine's own retention factor "
        + "(the retention_factor_<i> KPI) by "
        + "inverting the definition the engine prints", unit: "mol/kg" },
      { sym: "R_f", means: "the retention factor, how many empty-tube "
        + "transit times the front lags the gas -- defined by the "
        + "engine exactly as written here" },
    ],
    note: "A disagreement is the diagnostic, and it points at the data, not "
      + "at the isotherm.  If q*_curve falls short, the curve's tail was cut "
      + "before the outlet reached the feed value, or the run was stopped "
      + "before the bed was in equilibrium with its feed -- either way the "
      + "area is too small: q*_curve and LUB come out low and the design "
      + "lengths, which divide by t_st, come out long.  If it "
      + "overshoots, the feed concentration or the packing density you "
      + "recorded is not the one the column saw.  Neither is something to "
      + "tune away; both are reasons to go back to the column.  The tool "
      + "also prints the bed-average loading the run actually reached at "
      + "its end (the qbar_<i>_final KPI), which equals "
      + "q* only on a saturated bed.",
  },
  {
    n: 4,
    title: "The unused bed",
    body: "At the moment you switch, the zone is still inside the column.  "
      + "Everything upstream of it is at equilibrium, everything downstream "
      + "is clean, and the zone itself is half-loaded.  The fraction of the "
      + "column's capacity you used is the ratio of the two times; the rest "
      + "is a length of bed that did no work, and under the constant-pattern "
      + "premise that length is the same in every bed run at these "
      + "conditions, however long the bed.  That is the quantity carried to "
      + "full scale.",
    formula: String.raw`\begin{aligned}
f_\mathrm{used} &= \frac{t_b}{t_\mathrm{st}}\\[4pt]
\mathrm{LUB} &= L_\mathrm{lab} \left( 1 - \frac{t_b}{t_\mathrm{st}} \right)\\[4pt]
L_\mathrm{MTZ} &\approx 2\, \mathrm{LUB} \qquad \text{(a symmetric front only)}
\end{aligned}`,
    where: [
      { sym: "f_\\mathrm{used}", means: "the fraction of the laboratory bed's "
        + "capacity used at breakthrough" },
      { sym: "\\mathrm{LUB}",
        means: "the length of unused bed -- the capacity left unused "
        + "when the column was switched, as an equivalent length (it sits "
        + "mostly inside the partly loaded zone, not in a clean slice at the "
        + "outlet), which the constant pattern makes a property of the "
        + "conditions rather than of the column", unit: "m" },
      { sym: "L_\\mathrm{MTZ}", means: "the length of the mass-transfer zone, "
        + "estimated as twice the unused length, the span between the 5 % and "
        + "95 % points.  That equality holds only for a front symmetric "
        + "about t_st (on the witness the engine's own 107 s from t_b to "
        + "t_st is close to half of the 231 s width, not exactly); the "
        + "sizing below uses LUB directly, which needs no symmetry", unit: "m" },
    ],
    note: "The plot marks both areas: above the curve up to t_b is the "
      + "capacity you used, between t_b and t_st is the capacity you paid "
      + "for and switched away.  The two vertical lines are the two times "
      + "of step 2.  On the engine's own KPIs (its fine internal steps), t_b(5 %) = 2934 s "
      + "against t_st = 3041 s, so about 3.5 % of the half-metre column -- some "
      + "1.75 cm -- is unused.  The tool works from the samples the trajectory "
      + "is written at, 100 s apart across a front 231 s wide, and "
      + "interpolates linearly between them: its t_b is about 2913 s and its "
      + "LUB about 2.1 cm (measured natively on the witness's own trajectory), "
      + "so the plotted numbers differ from the KPIs by the sampling, not by "
      + "the physics; a finer writeInterval closes the gap.  Move the criterion knob and watch LUB move "
      + "with it: a stricter specification switches earlier and wastes more "
      + "bed, which is the trade the specification buys.",
  },
  {
    n: 5,
    title: "Scale-up at the same velocity: length from the service time, "
      + "diameter from the flow",
    body: "The rule is to keep u.  LUB is a property of the velocity -- "
      + "faster gas means a solid that cannot keep up and a wider zone -- so "
      + "the only length you may carry across unchanged is one measured at "
      + "the velocity the plant will run.  The bed then divides in two: an "
      + "equilibrium section long enough that its stoichiometric front takes "
      + "exactly the required service time to arrive, and the unused length "
      + "added on top so that the zone is still inside the bed when that "
      + "time comes.  Because the stoichiometric time is proportional to "
      + "length at fixed u, the equilibrium section is the laboratory column "
      + "scaled by the ratio of the two times.  The diameter is set by "
      + "nothing but the design flow and the velocity you are keeping.",
    formula: String.raw`\begin{aligned}
L_\mathrm{es} &= \frac{u\, c_\mathrm{in}\, t_\mathrm{req}}{\rho_b\, q^* + \varepsilon\, c_\mathrm{in}}
 \;=\; L_\mathrm{lab} \frac{t_\mathrm{req}}{t_\mathrm{st}}\\[4pt]
L_\mathrm{full} &= L_\mathrm{es} + \mathrm{LUB}\\[4pt]
\eta_\mathrm{bed} &= \frac{L_\mathrm{es}}{L_\mathrm{full}}\\[4pt]
D &= \sqrt{\frac{4Q}{\pi u}}\\[4pt]
m_\mathrm{ads} &= \rho_b \frac{\pi D^2}{4} L_\mathrm{full}
\end{aligned}`,
    where: [
      { sym: "L_\\mathrm{es}",
        means: "the equilibrium-section length -- the bed that "
        + "would suffice if the front were a square wave arriving at t_req",
        unit: "m" },
      { sym: "\\eta_\\mathrm{bed}",
        means: "the bed utilisation at full scale: the share "
        + "of the bed that is doing equilibrium work at switch" },
      { sym: "Q", means: "the design feed volumetric flow the plant bed "
        + "must take -- the second design requirement, beside t_req",
        unit: "m³/s" },
      { sym: "\\pi", means: "the circle constant, because the bed is a "
        + "cylinder" },
      { sym: "m_\\mathrm{ads}",
        means: "the mass of adsorbent the full-scale bed "
        + "holds, ρ_b times its volume", unit: "kg" },
    ],
    note: "The point of the lesson is in η_bed.  LUB is fixed by the conditions, "
      + "so a longer bed wastes a smaller fraction: a half-metre laboratory "
      + "column that throws away 3.5 % of itself looks poor, and a three-metre "
      + "plant bed with the same 1.75 cm unused wastes under 1 %.  That is "
      + "why laboratory columns look terrible and plant beds do not, and why "
      + "a plant bed of length L_full holds the outlet on specification for "
      + "longer than t_b L_full/L_lab: the unused length is added once, "
      + "not scaled (the difference is (1 − t_b/t_st)(t_req − t_b) when "
      + "t_req exceeds t_b).  Which knob re-runs the "
      + "engine and which does not: the velocity, length, temperature, "
      + "pressure and horizon knobs write the witness's dict and re-run the "
      + "bed in your browser; the criterion, the service time and the "
      + "design flow are post-processing and re-draw only, because none of "
      + "them changes the curve the column produced.",
  },
  {
    n: 6,
    title: "Beds work in pairs, and the service time bounds the regeneration",
    body: "A single bed is a batch device, so a continuous plant runs two: "
      + "one loads while the other is regenerated, and they swap at or "
      + "before t_req.  The service time you just sized for is therefore an "
      + "upper bound on the time the other bed has for its regeneration -- a "
      + "hot purge, a pressure swing, a displacement -- which has to finish "
      + "inside it, or a third bed is needed (each bed's full cycle, loading "
      + "plus regeneration, is twice that step when the swap is "
      + "symmetric).  Regeneration is its own subject, with its own "
      + "cases in the corpus: batch21_tsa_hot_purge runs one "
      + "temperature-swing half-cycle, batch23_tsa_cycles runs three cycles "
      + "in one campaign, and batch24_blowdown_inert is the pressure-swing "
      + "blowdown witness.  This page sizes the loading step of a clean bed "
      + "and teaches none of that.",
  },
];

export const LUB_SCALEUP_LIMITS: readonly LessonLimit[] = [
  {
    id: "constant-pattern",
    title: "Constant pattern is assumed, not checked by the tool.",
    body: "Every length here rests on the zone travelling unchanged, which a "
      + "favourable isotherm and a column longer than the zone buy.  The tool "
      + "cannot tell from one curve whether the zone had settled; the "
      + "equilibrium check of step 3 catches a cut tail, not a spreading "
      + "front.  A linear or unfavourable isotherm, or a column shorter than "
      + "its zone, gives a curve this method sizes from wrongly with no "
      + "warning.",
  },
  {
    id: "isothermal-lab-data",
    title: "Isothermal laboratory data, carried to an isothermal plant bed.",
    body: "The witness holds T at 298 K by declaration and the arithmetic "
      + "assumes the plant bed does too.  Adsorption is exothermic; a large "
      + "bed with a concentrated feed heats where it loads, the affinity "
      + "falls, the zone broadens and arrives early.  A thermal run "
      + "(batch20, batch22) changes the curve the tool reads, but the "
      + "scale-up still treats LUB as a constant of the conditions.",
  },
  {
    id: "same-conditions",
    title: "Same velocity, temperature and particle size -- or the LUB is "
      + "someone else's.",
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
    title: "No pressure drop: the design is checked on length, not on ΔP.",
    body: "D is set by the flow and the velocity alone, and L_full by the "
      + "service time.  The pressure drop across a bed that long, packed "
      + "with that particle size, at that velocity, is not computed here, "
      + "and it can rule the design out — a shorter, wider bed at a lower "
      + "velocity is then the answer, with a LUB measured at that velocity.",
  },
  {
    id: "single-adsorbate",
    title: "One adsorbate.",
    body: "The witness feeds one adsorbing species in an inert carrier and "
      + "the arithmetic sizes for one front.  A multi-component feed carries "
      + "one zone per species, the weakly held one displaced ahead of the "
      + "strongly held one, and the bed is sized on whichever breaks through "
      + "first at its own criterion -- a decision this page does not make.",
  },
  {
    id: "tail-cut",
    title: "The tail is cut at the last sample.",
    body: "The trapezoid stops where the data stop.  On the witness the "
      + "outlet reaches 0.99999999 of the feed and the dropped tail is "
      + "negligible; on a run or a measurement stopped early the reported "
      + "t_st is a lower bound and the tool says so.  Extend the horizon "
      + "knob (or the experiment) until the outlet is at the feed value "
      + "before believing a length.",
  },
  {
    id: "engine-sources",
    title: "Where in the engine each number is read.",
    body: "The engine's declared laboratory column: the operation block "
      + "(L, area, eps, u, T, P), FixedBedAdsorber.cpp:209-214; rho_b is the "
      + "adsorbent record's rho_bulk, Adsorbent.cpp:42, used at "
      + "FixedBedAdsorber.cpp:262.  Its pre-run stoichiometric claim "
      + "t_stoichiometric_<i> = (L/u) R_f is computed at "
      + "FixedBedAdsorber.cpp:873-874 and printed at 1025-1031, where R_f "
      + "is defined exactly as step 3 writes it.  Its own trapezoid over "
      + "the outlet is FixedBedAdsorber.cpp:2040 and its 5 % crossing, by "
      + "linear interpolation, 2041-2048.  The KPIs the tool reads "
      + "(retention_factor_<i>, qbar_<i>_final) are published at "
      + "FixedBedAdsorber.cpp:3295-3303 and 3341.  The witness is "
      + "tutorials/batch/adsorber/batch13_breakthrough_co2, whose header "
      + "carries the numbers quoted here.",
  },
  {
    id: "model-not-measurement",
    title: "The engine's curve is a model, and the measured column is empty "
      + "until a case brings one.",
    body: "Everything on the plot by default is the engine's integration of "
      + "the witness -- the same 1-D model the breakthrough tool draws, with a "
      + "linear driving force (LDF: uptake rate proportional to the gap "
      + "between the equilibrium loading and the actual one), on the "
      + "engine's default second-order van Leer scheme, whose mesh adds "
      + "about 5 % to the front's width at 100 cells (the first-order "
      + "upwind scheme, if the case declares it, adds about 43 % and makes "
      + "the unused length 2.5 cm instead of 1.75 cm).  A measurement "
      + "enters through the open case: ship `constant/experimental/"
      + "breakthrough.csv` (a `t_s,c_over_c0` header, `#` comments allowed, "
      + "one row per sample, the same shape as the digitised figures under "
      + "membrane12's constant/experimental/) and the tool draws it as "
      + "markers beside the engine's curve and runs the same arithmetic on "
      + "it, labelled measured.  No tutorial ships one today, and the tool "
      + "says so rather than inventing a curve.",
  },
];

/** The questions at the foot of the page (DEV.md 4c C158): drafts for
 *  Vitor's review, each testing a step and naming it. */
export const LUB_SCALEUP_QUIZ: readonly QuizQuestion[] = [
  {
    id: "lab-to-plant", steps: [1],
    q: "A laboratory breakthrough curve is cheap to measure.  What is the plant question that differs in kind?",
    options: [
      "Not what this column did, but how long a bed and what diameter hold the required feed flow for the required service time",
      "How cold the lab was",
      "Which detector to buy",
      "How fast the pump runs",
    ],
    correct: 0,
    feedback: "The curve is one history at one length and velocity; the plant "
      + "wants a bed sized for another flow and time, which only works under "
      + "the page's premise of a settled, constant-pattern zone (step 1).",
  },
  {
    id: "two-times", steps: [2],
    q: "What are the two times read off the curve, and which one is a specification?",
    options: [
      "Breakthrough time t_b, set by the fraction of the feed you declare unacceptable, a specification; and stoichiometric time t_st, the arrival of an infinitely sharp front",
      "Start-up time and shutdown time",
      "Residence time and mixing time",
      "t_b is a bed property and t_st is a specification",
    ],
    correct: 0,
    feedback: "t_b depends on the 5 % default, which is a knob because it is "
      + "a specification, not a property of the bed; t_st follows from an "
      + "area on the curve (step 2).",
  },
  {
    id: "unused-bed", steps: [4],
    q: "What is the length of unused bed (LUB), and what happens to it under the constant-pattern premise?",
    options: [
      "The length that did no work when you switch, the same in every bed at these conditions however long",
      "The length of the inlet distributor",
      "A fraction that grows with the bed length",
      "The length of bed already regenerated",
    ],
    correct: 0,
    feedback: "At the switch the zone is half-loaded inside the column; the "
      + "unused length is the quantity carried to full scale (step 4).",
  },
  {
    id: "same-velocity", steps: [5],
    q: "Why is the unused length carried across to the plant only at the same velocity?",
    options: [
      "LUB is a property of the velocity: a faster gas leaves a solid that cannot keep up and a wider zone",
      "The plant lacks a velocity",
      "The unit system changes",
      "Velocity cancels out",
    ],
    correct: 0,
    feedback: "The bed divides into an equilibrium section whose "
      + "stoichiometric front takes the service time to arrive, plus the "
      + "unused length on top; a longer bed wastes a smaller fraction "
      + "(step 5).",
  },
  {
    id: "plant-length", steps: [5],
    q: "A 0.5 m laboratory column has t_b = 2934 s and t_st = 3041 s.  The plant must hold the outlet for 10 000 s at the same velocity.  What bed length does the method give?",
    options: [
      "About 1.66 m: the equilibrium section 0.5 × 10 000/3041 plus the unused length 0.0175 m",
      "About 1.64 m: the equilibrium section alone",
      "About 1.70 m: the laboratory length scaled by t_req/t_b",
      "About 0.5 m: the laboratory length",
    ],
    correct: 0,
    feedback: "L_es = 0.5 × 10 000/3041 = 1.645 m; adding LUB = 0.5 (1 − 2934/3041) "
      + "= 0.0175 m gives 1.662 m.  Scaling by t_b instead gives 1.704 m and "
      + "ignores that the unused length is added once (step 5).",
  },
  {
    id: "pairs", steps: [6],
    q: "What does the service time you sized for bound in a two-bed plant?",
    options: [
      "The time the other bed has to be regenerated, which must fit inside it or a third bed is needed",
      "The pressure drop",
      "The adsorbent price",
      "The column diameter",
    ],
    correct: 0,
    feedback: "One bed loads while the other is regenerated, and they swap at "
      + "or before t_req (step 6).",
  },
];
