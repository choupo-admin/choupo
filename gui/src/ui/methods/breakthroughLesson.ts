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
  The adsorption-breakthrough lesson, as DATA, for the same reason the McCabe,
  Kremser and Hunter-Nash ones are: prose is the part of a tool that rots with
  nothing failing, and an argument held as data can be asserted to still run
  end to end.

  THE FIRST GENUINELY UNSTEADY SEPARATION IN THE LIST, and that is the lesson.
  Every construction before this one settled: flash, McCabe, Kremser and
  Hunter-Nash each draw ONE operating point that a plant then sits on.  A fixed
  bed has no such point.  It has a life -- clean, loading, breaking through,
  spent -- and the number a designer acts on is a TIME.

  Everything asserted here was checked against the code and the witness case
  before it was written, never against memory:

    the two governing equations   src/unitOperations/batch/FixedBedAdsorber.H
    the isotherm (competitive
      extended Langmuir, van't
      Hoff affinity)              src/thermo/adsorbent/Adsorbent.{H,cpp},
                                  IsothermModel.cpp
    R_f / u_sh / t_st             FixedBedAdsorber.H (announced pre-run) and
                                  the case's own header
    the witness's numbers         tutorials/batch/adsorber/
                                    batch13_breakthrough_co2/{system,expected}
    the mesh's share of the
      spreading                   bin/curate/check_fixed_bed_scheme.py (both
                                  schemes on this bed, 50/100/200 cells) and
                                  tutorials/batch/adsorber/batch15_mesh_study
                                  (upwind)
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The ten-minute lead: the question, the one idea, one worked number.  Every
 *  number is the witness's own (batch13: expected file and run header). */
export const BREAKTHROUGH_LEAD: { question: string; idea: string; number: string } = {
  question: "A bed of adsorbent is cleaning a gas.  When must you stop the "
    + "feed, and how much of the bed have you actually used by then?",
  idea: "The solute does not spread through the bed: it loads the solid in a "
    + "band — the mass-transfer zone, the stretch of bed where the solid goes "
    + "from clean to full — that travels down the bed.  A mass balance fixes "
    + "when an infinitely sharp band (the stoichiometric front) would reach "
    + "the exit, the stoichiometric time t_st.  The real band has a width, so "
    + "the outlet starts to rise earlier, at the breakthrough time t_b (the "
    + "outlet first reaches 5 % of the feed here), and is essentially spent "
    + "at the exhaustion time (95 % here).  You switch at t_b, and the gap to "
    + "t_st is bed you paid for and did not load.",
  number: "On the classroom bed (0.5 m, u = 0.05 m/s, CO2 at 15 % on 13X, a zeolite): "
    + "the gas needs L/u = 10 s to cross the empty tube.  The solid holds "
    + "q* = 5 × 9 × 0.15 / (1 + 9 × 0.15) = 2.87 mol/kg of CO2 at that feed "
    + "(5 mol/kg is its capacity, 9 per bar its affinity for CO2, 0.15 bar "
    + "the CO2 pressure: the Langmuir isotherm, step 5), so the front needs "
    + "R_f = 304 gas-transit times to arrive (the retention factor, step 2).  Hence t_st = (L/u) R_f = 10 s × 304.05 = "
    + "3041 s.  The engine's curve reaches 5 % at t_b = 2934 s, so the unused "
    + "length is about 0.5 m × (1 − 2934/3041) = 1.75 cm, 3.5 % of the bed.",
};

export const BREAKTHROUGH_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "A bed has no steady state — it has a life",
    body: "Most separations settle: a flash drum or a column sits on one "
      + "operating point.  A fixed bed never does.  Feed enters clean solid, "
      + "the solid fills up, and the outlet changes with the clock, so the "
      + "answer is a history and the number a designer acts on is a time.  The "
      + "engine integrates two lines along the bed: a balance (solute entering "
      + "either stays in the gas, moves on with it or sticks to the solid; D_ax"
      + " is axial dispersion, smearing along the flow) and a rate law, the "
      + "linear driving force (LDF), in which the solid chases its equilibrium "
      + "loading q* at a rate k that lumps pore, film and crystal resistances.",
    formula: String.raw`\begin{aligned}
\varepsilon \frac{\partial c_i}{\partial t} + \rho_b \frac{\partial q_i}{\partial t}
 &= -\frac{\partial (u\, c_i)}{\partial z} + D_\mathrm{ax} \frac{\partial^2 c_i}{\partial z^2}\\[4pt]
\frac{\partial q_i}{\partial t} &= k_i \left( q^*_i - q_i \right)
\end{aligned}`,
    where: [
      { sym: "t", means: "time since the feed was admitted to a clean bed",
        unit: "s" },
      { sym: "q",
        means: "the adsorbed loading, per mass of adsorbent; q_i is component i's "
        + "share of it",
        unit: "mol/kg" },
      { sym: "c_i", means: "concentration of species i in the gas moving "
        + "through the bed", unit: "mol/m³" },
      { sym: "q_i", means: "the loading — moles of i held on the solid per "
        + "kilogram of adsorbent.  Per kilogram of the thing that stays "
        + "behind, which is why the bed's inventory is a simple sum",
        unit: "mol/kg" },
      { sym: "q^*_i", means: "the loading the solid would hold if it were at "
        + "equilibrium with the gas beside it — the star is equilibrium, not "
        + "an operating value.  The isotherm is the rule giving q* from the "
        + "gas composition at one temperature (step 5 writes it down)",
        unit: "mol/kg" },
      { sym: "\\varepsilon",
        means: "the void fraction of the bed — the share of its "
        + "volume that is gas, between the particles.  The engine's own line "
        + "prints ρ_p = ρ_b/(1−ε), which is what fixes both meanings" },
      { sym: "\\rho_b", means: "the bulk density of the packing — kilograms of "
        + "adsorbent per cubic metre of bed, voids included (not per cubic "
        + "metre of solid, which is ρ_p)", unit: "kg/m³" },
      { sym: "u", means: "the superficial velocity — volumetric flow divided "
        + "by the empty tube's cross-section, as if the packing were not "
        + "there.  The gas between the particles actually moves faster, at "
        + "u/ε", unit: "m/s" },
      { sym: "z", means: "distance along the bed from the inlet", unit: "m" },
      { sym: "D_\\mathrm{ax}",
        means: "the axial dispersion coefficient — how much the "
        + "front smears by mixing along the flow", unit: "m²/s" },
      { sym: "k_i", means: "the linear driving force coefficient — one "
        + "declared rate constant standing for the pore, film and crystal "
        + "resistances together", unit: "1/s" },
    ],
    note: "Mesh and scheme: see Limits.",
  },
  {
    n: 2,
    title: "The mass-transfer zone: a band of half-loaded solid, travelling",
    body: "The solid nearest the inlet saturates first; far downstream it is "
      + "still clean.  Between them sits a band where the loading runs from "
      + "full to zero, the mass-transfer zone, the only part still changing.  "
      + "It forms at the inlet and travels far more slowly than the gas, "
      + "because nearly every mole entering sits on the solid.  The ratio of "
      + "the speeds is the retention factor R_f.  Filling the bed to the feed "
      + "concentration c_in takes the gas between the grains (void fraction ε ="
      + " 0.4) and the solid, ρ_b = 640 kg of adsorbent per cubic metre of bed,"
      + " each kg holding q* = 2.87 mol: R_f = ε + ρ_b q*/c_in.  Here c_in = "
      + "0.15 bar / (R T) = 6.05 mol/m³, so ρ_b q*/c_in = 640 × 2.87 / 6.05 = 303.6 and R_f = 0.4 + 303.6 = "
      + "304 (304.05 from the unrounded inputs).",
    formula: String.raw`\begin{aligned}
R_f &= \varepsilon + \rho_b \frac{q^*(c_\mathrm{in})}{c_\mathrm{in}}\\[4pt]
u_\mathrm{zone} &= \frac{u}{R_f}\\[4pt]
t_\mathrm{st} &= \frac{L}{u}\, R_f
\end{aligned}`,
    where: [
      { sym: "R_f", means: "the retention factor — the engine's own word, "
        + "and its KPI key (`retention_factor_<i>`) — how many times slower "
        + "the concentration front travels than the superficial gas velocity "
        + "u, because most of each molecule's time is spent on the solid" },
      { sym: "c_\\mathrm{in}", means: "the feed concentration entering the bed",
        unit: "mol/m³" },
      { sym: "u_\\mathrm{zone}",
        means: "the speed of the mass-transfer zone through "
        + "the bed — the front, not the gas", unit: "m/s" },
      { sym: "t_\\mathrm{st}",
        means: "the stoichiometric time — when the front would "
        + "reach the exit if it were infinitely sharp", unit: "s" },
      { sym: "L", means: "the length of the bed", unit: "m" },
    ],
    note: "So t_st = (L/u) R_f = 10 s × 304.05 = 3041 s, and the zone moves at "
      + "u_zone = u/R_f.  The engine prints these before "
      + "integrating, so the arrival is a prediction you can check.  A sharp "
      + "front would arrive at t_st; the next step shows what the outlet shows "
      + "instead.",
  },
  {
    n: 3,
    title: "Breakthrough is the zone reaching the exit; the S-curve is the "
      + "zone going past it",
    body: "While clean solid remains downstream of the zone the outlet is "
      + "clean — from outside, a bed half spent looks exactly like a fresh "
      + "one.  The outlet lifts when the zone's leading edge arrives and "
      + "reaches the feed value when its trailing edge has left.  So the "
      + "S-shaped curve is a picture of the zone itself, redrawn in time at "
      + "one fixed place: its steepness IS the zone's width, and a bed with a "
      + "zone of zero width would give the square wave the plot draws at t_st "
      + "instead.",
    formula: String.raw`\int_0^\infty \left( 1 - \frac{c_\mathrm{out}}{c_\mathrm{in}} \right) \mathrm{d}t = t_\mathrm{st}`,
    where: [
      { sym: "c_\\mathrm{out}",
        means: "concentration leaving the bed — the curve this "
        + "whole page is about", unit: "mol/m³" },
    ],
    note: "The solute that leaks out before t_st and the capacity still being "
      + "filled after it are equal in area: the real curve and the ideal step "
      + "carry the same total, only their timing differs, and timing is what we"
      + " must act on.",
  },
  {
    n: 4,
    title: "The consequence a designer acts on: the bed is only partly used",
    body: "You cannot run to t_st: the outlet leaves your purity limit as soon as"
      + " the zone's leading edge arrives, before t_st.  You switch at "
      + "breakthrough, t_b, when the outlet first reaches a small chosen "
      + "fraction of the feed (5 % here, a typical downstream purity limit; it "
      + "is a choice); the bed is spent at the exhaustion time, 95 % here (3166"
      + " s).  At t_b everything upstream of the zone is saturated, everything "
      + "downstream is still clean, and the zone is in between: the capacity "
      + "you bought and did not use is set entirely by how wide the zone is.  "
      + "That is a length of bed left unloaded at each "
      + "switch, the unused length, L(1 − t_b/t_st).  That answers the opening "
      + "question; step 5 goes further, to what makes the zone sharp or broad "
      + "and why beds work in pairs.",
    formula: String.raw`\mathrm{LUB} = L \left( 1 - \frac{t_b}{t_\mathrm{st}} \right) \qquad \text{(length of unused bed)}`,
    where: [
      { sym: "\\mathrm{LUB}",
        means: "Length of unused bed — the capacity left unused when "
        + "you switched, expressed as an equivalent length of bed.  It is "
        + "not a clean slice at the outlet: the unused capacity sits mostly "
        + "inside the partly loaded zone, and this lumps it into one length "
        + "— the price of a front with width",
        unit: "m" },
      { sym: "t_b", means: "the breakthrough time — when the outlet first "
        + "reaches the concentration you declared unacceptable.  In design "
        + "it is a choice and not a property of the bed; in this engine it "
        + "is not a knob at all — the unit publishes crossings at a fixed "
        + "5 %, 50 % and 95 % of the feed value, and the 5 % one is what "
        + "this page reads.  It is not the cycle time itself, but it sets "
        + "how often you switch", unit: "s" },
    ],
    note: "On the witness t_b(5 %) = 2934 s against t_st = 3041 s: about 3.5 % of"
      + " the 0.5 m bed, some 1.75 cm, is unused (\"about\" because the formula "
      + "is exact only for a zone that keeps its shape).  A sharp zone means a "
      + "bed you can use almost fully; a broad one means switching early and paying "
      + "for adsorbent never loaded.  If the zone settles into a shape that "
      + "stops changing (a constant pattern, step 5), its width is set by the "
      + "rates rather than L, so the design move is a bed comfortably longer "
      + "than the zone; the Scale-up chapter (tool lub-scaleup) sizes a plant "
      + "bed that way.",
  },
  {
    n: 5,
    title: "What makes the zone sharp or broad — and why beds work in pairs",
    body: "What sets the width of the zone?  The isotherm "
      + "decides whether the front sharpens itself.  On a favourable isotherm, "
      + "concave and saturating like the Langmuir shape here, the concentrated "
      + "part of the wave travels faster than the dilute part, so the front "
      + "steepens until dispersion balances it and, in a long enough bed, "
      + "settles into a constant pattern; the speed rule is in Limits.  On an "
      + "unfavourable isotherm the front spreads for the whole length of the bed.  Against "
      + "sharpening work the rate processes: a finite LDF coefficient means the"
      + " solid cannot keep up with the gas, and axial dispersion smears the "
      + "front directly; either widens the zone and grows the wasted length of "
      + "step 4.  The isotherm is the rule the lead already used, q* = q_sat b "
      + "p / (1 + b p) for one adsorbate (q_sat the capacity, 5 mol/kg; b the "
      + "affinity, 9 per bar; p the partial pressure, 0.15 bar).  The formula "
      + "below writes it for several adsorbates and adds b(T) through ΔH_ads, "
      + "the heat of adsorption.",
    formula: String.raw`\begin{aligned}
q^*_i &= \frac{q_\mathrm{sat,i}\, b_i(T)\, p_i}{1 + \sum_j b_j(T)\, p_j}\\[4pt]
b(T) &= b(T_\mathrm{ref}) \exp\!\left[ -\frac{\Delta H_\mathrm{ads}}{R} \left( \frac{1}{T} - \frac{1}{T_\mathrm{ref}} \right) \right]
\end{aligned}`,
    where: [
      { sym: "b",
        means: "the Langmuir affinity, the same quantity as b_i written without its "
        + "component index when the temperature law is the subject; its pressure "
        + "basis is the record's declared one (per bar for CO2 on 13X), as for b_i",
        unit: "1/bar (declared)" },
      { sym: "q_\\mathrm{sat,i}",
        means: "the saturation loading of i — the monolayer "
        + "the Langmuir picture allows", unit: "mol/kg" },
      { sym: "b_i", means: "the affinity of i for the surface, which falls as "
        + "the bed warms.  Its pressure basis is declared per record "
        + "(`pressureBasis`), not fixed by the engine: CO2 on 13X here is "
        + "per bar (b_298 = 9.0)", unit: "1/bar (declared)" },
      { sym: "p_i", means: "partial pressure of i in the gas, in whatever "
        + "unit that record's `pressureBasis` declares — bar for this one, "
        + "so the witness's own check reads 9 × 0.15",
        unit: "bar (declared)" },
      { sym: "b_j,\\ p_j", means: "the same two quantities for every other "
        + "adsorbing species — the subscript changes, the meaning does not" },
      { sym: "T", means: "the temperature of the bed at that point",
        unit: "K" },
      { sym: "\\sum_j", means: "a sum over every adsorbing species, including "
        + "i itself.  The shared denominator is the competition: what one "
        + "species takes, another cannot have" },
      { sym: "\\Delta H_\\mathrm{ads}",
        means: "the heat of adsorption, negative because "
        + "adsorption releases heat — which is why a warm bed holds less and "
        + "why a hot purge regenerates one", unit: "J/mol" },
      { sym: "T_\\mathrm{ref}",
        means: "the temperature at which the affinity was "
        + "measured, the anchor the van't Hoff term moves away from",
        unit: "K" },
      { sym: "R", means: "the gas constant — not the reflux ratio a "
        + "distillation page calls R, and not the retention factor R_f "
        + "above", unit: "J/(mol·K)" },
    ],
    note: "ΔH_ads is negative, adsorption being exothermic, so b falls as T rises"
      + " and a warm bed holds less: raise the temperature knob and the front "
      + "arrives sooner.  That is the lever temperature-swing regeneration "
      + "pulls, and why beds run in pairs: one loads while the other is purged,"
      + " heated or depressurised.  The breakthrough time bounds the loading "
      + "step: the bed must be switched by t_b (regenerated, not lost, but "
      + "switching early wastes capacity), and the "
      + "partner's regeneration must finish within that interval.  This tool "
      + "draws one loading step from a clean bed.",
  },
];

export const BREAKTHROUGH_LIMITS:
  readonly { id: string; title: string; body: string }[] = [
  {
    id: "numerics",
    title: "For the numerically minded: scheme, integral check, KPIs and "
      + "the speed rule.",
    body: "Advection runs on the second-order van Leer scheme, a limited "
      + "scheme that adds almost no numerical smearing and is the default; a "
      + "case may declare first-order upwind, which smears more (see the "
      + "mesh entry below). The identity of step 3, the integral of "
      + "1 - c_out/c_in equal to t_st, is exact for the conservative scheme, "
      + "and the engine publishes both sides, integral_anchor beside "
      + "t_stoichiometric; they agree here to a relative gap of 2.5e-8, the "
      + "trapezoid being truncated at the end time. The engine prints R_f, "
      + "u_zone and t_st before it integrates and publishes R_f and t_st as "
      + "KPIs (retention_factor_<i>). R_f is measured against the "
      + "superficial velocity: L/u = 10 s of empty-tube transit. The gas "
      + "actually moving between the particles is faster, u/ε = 0.125 m/s, "
      + "4 s across the bed, so against the real gas the lag is R_f/ε; that "
      + "is why R_f carries the + ε term. In step 5, a concentration c "
      + "travels at u/(ε + ρ_b dq*/dc), and on a favourable isotherm dq*/dc "
      + "falls with c, so the concentrated part outruns the dilute part. The "
      + "Péclet number Pe = uL/D_ax (advection over dispersion, 250 on the "
      + "witness) measures the smearing: a low Pe widens the zone.",
  },
  {
    id: "isothermal-witness",
    title: "The classroom bed is declared isothermal, and adsorption is "
      + "exothermic.",
    body: "The witness holds T at 298 K by declaration, so no temperature "
      + "field is computed and none is drawn. A real bed heats where it "
      + "loads: this pair releases 45 kJ per mole adsorbed, the affinity b "
      + "falls with the local temperature, the solid holds less there, and "
      + "the front both broadens and arrives earlier than an isothermal model "
      + "says. The engine does carry adiabatic and wall-cooled beds — the "
      + "thermal overlay draws T_out/T_max when a run has them — but they "
      + "require the Ergun flow model, which this witness does not declare "
      + "and no knob here reaches.",
  },
  {
    id: "constant-velocity",
    title: "u, P and T are held constant by declaration, and the price is "
      + "announced rather than hidden.",
    body: "The witness runs the constant-velocity closure: superficial "
      + "velocity, pressure and temperature are declared constants of the "
      + "run. The case says out loud what that costs — the real gas slows by "
      + "roughly 15 % across the uptake zone, and pinning u while the bed "
      + "removes adsorbate fabricates carrier moles at exactly the net uptake "
      + "rate (9.19 mol here, published as carrier_fabricated_mol, a fraction "
      + "carrier_makeup_rel ≈ 0.108 of the matter fed). The campaign books that "
      + "carrier as a named inlet stream, carrierMakeUp, so the balances close "
      + "and the stream is the explanation; the plotted CO2 "
      + "balance itself closes at machine level. What the assumption distorts "
      + "is the speed at which the front is carried. `flowModel ergun` needs "
      + "no such stream, and other cases in the corpus run it.",
  },
  {
    id: "single-adsorbate",
    title: "One adsorbate on this curve, though the engine's isotherm is "
      + "competitive.",
    body: "The witness feeds 15 % CO2 in helium; helium carries no isotherm "
      + "record on 13X, so it is transported and never adsorbs. The engine's "
      + "mixture loading IS the competitive extended Langmuir — a strong "
      + "adsorbate suppresses a weak one through the shared site denominator "
      + "— but no fixed-bed case in the corpus runs two adsorbing species, so "
      + "nothing on this plot exercises it. The roll-up and displacement a "
      + "real multi-component front shows, where a weakly held species is "
      + "pushed out ahead of a strongly held one and briefly leaves at more "
      + "than its feed concentration, is not here.",
  },
  {
    id: "one-dimension",
    title: "One dimension: no radial profile, no channelling.",
    body: "The model is axial only. A real packed bed is looser at the wall "
      + "than in the core, carries radial velocity and temperature profiles, "
      + "and — badly packed, or at low flow — channels gas past whole regions "
      + "of solid, which broadens or wrecks a breakthrough curve outright. "
      + "None of that can appear in a 1-D model: what you see is the "
      + "spreading that dispersion and finite uptake produce in a perfectly "
      + "uniform bed.",
  },
  {
    id: "mesh",
    title: "The mesh's share of the spreading is small here — and you can make "
      + "it large on purpose.",
    body: "First-order upwind advection on a declared mesh adds numerical "
      + "dispersion of order u·Δz/2. With the witness's own numbers — u = "
      + "0.05 m/s, L = 0.5 m, 100 cells — that is 1.25e-4 m²/s against the "
      + "declared physical D_ax = 1e-4 m²/s, at least as much spreading as the "
      + "physics. The witness therefore runs the engine's default second-order "
      + "van Leer scheme, which has no such term: its 5–95 % front is 231.5 s "
      + "wide against a mesh-converged 219.6 s, so the mesh's share of the "
      + "width is about 5 %, and t_b(5 %) = 2934 s sits 0.18 % below the "
      + "converged 2939 s. Declare `convectionScheme upwind;` in the case and "
      + "the same 100 cells give a front 313.5 s wide and t_b(5 %) = 2891 s: "
      + "the first-order grid leaves the front about 43 % wider than the "
      + "converged one, and the unused "
      + "length grows from 1.75 to 2.5 cm. The Pe = 250 in the caption is the "
      + "declared physical one. The cell count is not a knob on this page, and "
      + "the bed-length knob changes Δz without refining it; the upwind mesh "
      + "study is batch15_mesh_study.",
  },
  {
    id: "one-loading-step",
    title: "One loading step from a clean bed — not a cycle.",
    body: "The bed starts empty and is never regenerated here. A working bed "
      + "starts each cycle with whatever the last regeneration failed to "
      + "strip, so its usable swing is smaller than q* and its service "
      + "breakthrough time is shorter than the one drawn from a clean bed. "
      + "The corpus carries the regeneration steps — a concentration-swing "
      + "purge, a hot purge, cycling to a cyclic steady state — as separate "
      + "cases; none of them is this plot.",
  },
];

/** The questions at the foot of the page (DEV.md 4c C158): drafts for
 *  Vitor's review, each testing a step and naming it. */
export const BREAKTHROUGH_QUIZ: readonly QuizQuestion[] = [
  {
    id: "history", steps: [1],
    q: "Why is the answer for a fixed adsorption bed a history and not an operating point?",
    options: [
      "The solid fills up, so what leaves the outlet changes with the clock",
      "The feed concentration changes randomly",
      "The solver is not converged",
      "A bed has several steady states",
    ],
    correct: 0,
    feedback: "Feed enters clean solid, the solid loads and the outlet "
      + "changes in time, so the number a designer acts on is a time "
      + "(step 1).",
  },
  {
    id: "zone-speed", steps: [2],
    q: "The mass-transfer zone travels much more slowly than the gas.  Why?",
    options: [
      "The gas is held back by the packing",
      "Nearly every mole that enters leaves the gas and sits on the solid, so the zone advances at the speed set by the retention factor",
      "Diffusion in the solid is slow",
      "The zone is stationary by definition",
    ],
    correct: 1,
    feedback: "The ratio of the two speeds is the retention factor, set by "
      + "the feed concentration and the isotherm (step 2).",
  },
  {
    id: "s-curve", steps: [3],
    q: "What does the steepness of the S-shaped breakthrough curve reflect?",
    options: [
      "The width of the mass-transfer zone, seen at one fixed place in time",
      "The pressure drop of the bed",
      "The temperature of the feed only",
      "The total capacity of the solid",
    ],
    correct: 0,
    feedback: "The outlet stays clean until the zone's leading edge arrives "
      + "and reaches the feed value when its trailing edge has left, so the "
      + "curve is the zone itself redrawn in time (step 3).",
  },
  {
    id: "partly-used", steps: [4],
    q: "Why is the bed only partly used when it is switched at breakthrough?",
    options: [
      "The bed leaks",
      "At t_b everything upstream of the zone is saturated but the zone itself is partly loaded, so the capacity bought and not used is set by its width",
      "The feed is too dilute",
      "The switch is always made too late",
    ],
    correct: 1,
    feedback: "Product is off specification as soon as the leading edge "
      + "arrives, so the bed is switched at t_b, and the unused capacity is "
      + "set by how wide the zone is (step 4).",
  },
  {
    id: "unused-length", steps: [4],
    q: "On the classroom bed t_st = 3041 s and t_b(5 %) = 2934 s for L = 0.5 m.  What is the length of unused bed?",
    options: [
      "About 1.75 cm, 3.5 % of the bed",
      "About 17.5 cm, 35 % of the bed",
      "About 0.5 m, the whole bed",
      "Zero, because the bed saturates at t_st",
    ],
    correct: 0,
    feedback: "LUB = L (1 − t_b/t_st) = 0.5 × (1 − 2934/3041) = 0.0175 m "
      + "(step 4).",
  },
  {
    id: "sharpening", steps: [5],
    q: "On which isotherm does the front keep steepening along the bed?",
    options: [
      "A favourable, concave isotherm, where the concentrated part travels faster",
      "An unfavourable isotherm",
      "Any isotherm",
      "Only a linear isotherm",
    ],
    correct: 0,
    feedback: "On a favourable isotherm the concentrated part of the wave "
      + "outruns the dilute part, so the front sharpens until dispersion "
      + "balances it; on an unfavourable one it spreads along the whole bed "
      + "(step 5).",
  },
];
