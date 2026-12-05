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
  The ignition / extinction lesson, as DATA, for the reason every lesson in
  this directory is: prose is the part of a tool that rots with nothing
  failing, and an argument held as data can be asserted to still run end to
  end.

  This is the most consequential diagram in the sequence, and the difference
  shows in what the steps are FOR.  The flash, McCabe, Kremser and Hunter-Nash
  all answer "how much separation do I get".  This one answers "which of the
  answers can the plant actually sit on, and what happens at the moment one
  of them stops existing" -- and the second half of that question is why a
  runaway is not the mirror image of a shutdown.

  Every quantity named below is one the ENGINE publishes or one the reader can
  read off the drawn curves.  Where the textbook idealisation and what Choupo
  actually computes differ -- the removal "line" is the case, and it is not
  exactly a line -- the step says so rather than repeating the idealisation.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const VAN_HEERDEN_QUIZ: readonly QuizQuestion[] = [
  {
    id: "two-curves", steps: [1, 2],
    q: "In the Van Heerden picture, what shape do the heat-generation and "
      + "heat-removal curves have for one irreversible exothermic reaction "
      + "in a cooled or adiabatic stirred tank?",
    options: [
      "Both are straight lines, so they can cross only once",
      "Generation is a sigmoid in temperature and removal is (nearly) a "
        + "straight line, so the line can cut the sigmoid one, two or "
        + "three times",
      "Generation is a straight line and removal is a sigmoid",
      "Both are sigmoids with the same plateau",
    ],
    correct: 1,
    feedback: "Step 2: generation rises with the Arrhenius factor and then "
      + "plateaus when the limiting reactant runs out; removal is "
      + "proportional to a temperature difference.  A line can cut a "
      + "sigmoid up to three times, which is the whole content of the diagram.",
  },
  {
    id: "which-crossing", steps: [3],
    q: "A steady-state solver converges on the middle of three crossings.  "
      + "What does the diagram say about running the plant there?",
    options: [
      "It is the best operating point, since it lies between the two extremes",
      "It is stable because the equations are satisfied",
      "Open loop it cannot hold: generation grows faster than removal "
        + "there, so any small excursion runs away",
      "It is stable only if the coolant temperature is lowered",
    ],
    correct: 2,
    feedback: "Step 3: a crossing satisfies the equations, but it can be "
      + "held only if removal is steeper than generation there.  The middle "
      + "root fails that test, so the solver converging does not mean "
      + "the plant can run there.",
  },
  {
    id: "hysteresis", steps: [4],
    q: "A reactor ignites when a parameter is raised past a critical value.  "
      + "You then lower the parameter back to that same value.  What "
      + "happens?",
    options: [
      "It returns to the cold state, because the process is reversible",
      "It stays hot: the extinction point lies at a different parameter "
        + "value, so a runaway is not the mirror image of a shutdown",
      "It oscillates around the cold state",
      "It extinguishes immediately because the tangency is symmetric",
    ],
    correct: 1,
    feedback: "Step 4: the cold pair and the hot pair of crossings vanish at "
      + "different parameter values, giving hysteresis.  Getting out of a "
      + "runaway means going well past the point that caused it.",
  },
  {
    id: "removal-line", steps: [5],
    q: "Which change slides the heat-removal line sideways without "
      + "changing its slope?",
    options: [
      "A larger heat-transfer area",
      "A higher throughput",
      "A better heat-transfer coefficient",
      "A different coolant temperature",
    ],
    correct: 3,
    feedback: "Step 5: coolant temperature enters the intercept only.  UA "
      + "and the flow enter the slope and tilt the line, and the count of "
      + "crossings cannot be read off the slope alone, so read it off "
      + "the intersections.",
  },
];
export type { LessonStep, SymbolGloss };

export const VAN_HEERDEN_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "One equation, split into two curves you can draw",
    body: "A stirred tank at steady state has to satisfy two things at once: "
      + "the material balance, which fixes how far the reaction goes, and the "
      + "energy balance, which fixes the temperature.  For this witness's "
      + "rate law — positive orders on reactants only, so the rate can only "
      + "fall as the extent grows — the material balance at a fixed "
      + "temperature is monotone in the extent and has one root.  That is "
      + "a property of the law, not of every chemistry: an autocatalytic or "
      + "substrate-inhibited rate can have several roots at one "
      + "temperature.  The extent solve this witness runs starts from the "
      + "feed and lands on the monotone law's one root; for a one-reaction "
      + "set the engine also scans the extent equation at the reported "
      + "temperature and announces every root it holds, with its stability "
      + "(the root audit, CSTR.cpp:1045), and the single-reaction path checks "
      + "the declared orders and refuses a law that breaks it "
      + "(CSTR.cpp:433–455).  Eliminate it, and what is left is one equation in "
      + "the temperature alone.  Choupo scans that equation and bisects every root it finds.  "
      + "The Van Heerden picture is the same equation split in two, by adding "
      + "and subtracting the outlet's enthalpy at the feed temperature: what "
      + "the chemistry released, drawn against what the reactor carried away.",
    formula: String.raw`\begin{aligned}
\varphi(T) &= H_\mathrm{out}(T) - H_\mathrm{in} - Q_\mathrm{ext}(T) = 0\\
\varphi(T) &= R(T) - G(T)\\[6pt]
G(T) &= H_\mathrm{in} - H(T_\mathrm{in}, x(T)) && \text{heat generated} \quad [\mathrm{W}]\\
R(T) &= H(T, x(T)) - H(T_\mathrm{in}, x(T)) - Q_\mathrm{ext}(T) && \text{heat removed} \quad [\mathrm{W}]
\end{aligned}`,
    where: [
      { sym: "H",
        means: "the stream enthalpy function: H(T, x) is what the mixture carries at "
        + "that temperature and that conversion, on the elements datum",
        unit: "W" },
      { sym: "T", means: "The reactor temperature — one temperature for the "
        + "whole perfectly-mixed vessel, and also the outlet's.  In an "
        + "adiabatic or jacketed run it is not something you declare: it is "
        + "the unknown the energy balance solves for, and the axis every "
        + "curve on this page is drawn against.", unit: "K" },
      { sym: "H_\\mathrm{out}",
        means: "The enthalpy flow leaving with the product, on "
        + "the elements/formation datum: the outlet's molar flow priced at "
        + "the reactor temperature and the outlet composition.  Because the "
        + "datum is formation-from-elements, the chemical energy released is "
        + "already inside this one number.", unit: "W" },
      { sym: "H_\\mathrm{in}",
        means: "The enthalpy flow entering with the feed, on the "
        + "same datum, priced at the feed temperature and composition.  It is "
        + "a constant along the whole scan — only H_out moves.", unit: "W" },
      { sym: "Q_\\mathrm{ext}",
        means: "The rate of heat crossing the boundary from "
        + "outside (the jacket's UA·(T_coolant − T)).  Its sign convention is "
        + "heat into the reactor: positive when the jacket is hotter than the "
        + "contents.  It is identically zero in an adiabatic case, which is "
        + "why this page's witness has no coolant knob.", unit: "W" },
      { sym: "\\varphi", means: "The energy-balance residual: what the solver "
        + "drives to zero.  A steady state is a temperature at which it "
        + "vanishes, so counting the states is counting this function's "
        + "roots.", unit: "W" },
      { sym: "G", means: "The heat generation curve: the enthalpy the "
        + "chemistry releases, evaluated all at the feed temperature so that "
        + "it is pure chemistry with the sensible heat held out of it.  Note "
        + "this is not the G of the cooling-tower page (an air mass flow) — "
        + "same letter, different quantity.", unit: "W (plotted in kW)" },
      { sym: "R", means: "The heat removal curve: sensible heat carried out "
        + "by the product plus whatever the exchanger takes.  Here R is a "
        + "curve of watts against temperature — it is not the reflux ratio a "
        + "distillation page calls R, not the gas constant, and not the "
        + "retention factor the adsorption page writes R_f.",
        unit: "W (plotted in kW)" },
      { sym: "x", means: "The outlet composition at temperature T.  It is "
        + "written as a function of T because it is one: hotter means more "
        + "converted, which is exactly why G bends.", unit: "mole fractions" },
      { sym: "\\mathrm{W}",
        means: "The watt — the unit every quantity on the vertical "
        + "axis carries.  Worth pausing on: these are rates of energy, not "
        + "amounts of it.  Both curves are power, so their crossing is a "
        + "steady state and not an energy total.", unit: "W = J/s" },
      { sym: "T_\\mathrm{in}",
        means: "The feed temperature, declared in the stream and "
        + "constant across the whole diagram.  It is both what H_in is priced "
        + "at and the reference the generation curve is evaluated at.",
        unit: "K" },
    ],
    note: "On the elements datum this split is an identity, not a second "
      + "model: R − G reproduces phi exactly, point for point, which is what "
      + "makes the picture a view of the engine's own equation rather than a "
      + "parallel calculation drawn beside it.  Notice also that there is no "
      + "separate heat-of-reaction term to add — on that datum the heat of "
      + "reaction is already inside H, and G is what you get when you ask how "
      + "much the enthalpy fell at constant temperature.",
  },
  {
    n: 2,
    title: "Generation is a sigmoid, removal is a line",
    body: "In this example, heat generated rises steeply with temperature "
      + "because the rate constant does — the Arrhenius factor is "
      + "exponential — and then it stops rising, because the limiting "
      + "reactant runs out and there is no more chemical energy left to "
      + "release.  That is the sigmoid: the shape of one irreversible "
      + "exothermic reaction.  It is not the shape of every chemistry — a "
      + "reversible exotherm's generation falls again at high temperature "
      + "as its equilibrium recedes, and several reactions or an inhibited "
      + "rate give other curves, with other numbers of crossings.  Heat "
      + "removed is the sensible heat that leaves with the product, plus "
      + "whatever an exchanger takes; both terms are proportional to a "
      + "temperature difference, so removal is a straight line in T.  And a "
      + "straight line can cut a sigmoid once, twice or three times.  That is "
      + "the entire content of the diagram.",
    formula: String.raw`\begin{aligned}
G(T) &= \left(-\Delta H_\mathrm{rxn}(T_\mathrm{in})\right) \xi(T) && \text{one reaction; a sum over } \xi_j \text{ for several}\\
R(T) &= F c_p (T - T_\mathrm{in}) + \mathrm{UA}\,(T - T_\mathrm{coolant})
\end{aligned}`,
    where: [
      { sym: "\\Delta H_\\mathrm{rxn}",
        means: "The heat of reaction per mole of extent, always "
        + "Σ νᵢ·hᵢ(T) on the elements/formation datum, each species carrying "
        + "its own heat of formation.  A dH_rxn written in a reactions dict "
        + "is never a primary input here: where formation data exist it is "
        + "only cross-checked, and a disagreement is warned aloud.",
        unit: "J per mole of extent" },
      { sym: "\\xi",
        means: "The reaction extent — moles of reaction turned over "
        + "per second, an absolute amount, which is why every species' flow "
        + "follows from it as F_i,out = F_i,in + νᵢ·ξ.  It is not conversion: "
        + "conversion is a dimensionless fraction of one nominated reactant, "
        + "so one extent gives you every species at once while a conversion "
        + "is always about a single named one.", unit: "mol/s" },
      { sym: "\\xi_j", means: "The extent of reaction j when several run at "
        + "once — one per reaction, solved together, each species' flow being "
        + "the sum over all of them.", unit: "mol/s" },
      { sym: "F", means: "The total molar flow through the reactor.  Careful: "
        + "in the textbook removal line this is one number, whereas the "
        + "engine prices H_out on the outlet total, which equals the feed's "
        + "only when the stoichiometry conserves moles.", unit: "mol/s" },
      { sym: "c_p", means: "Molar heat capacity — the constant that makes the "
        + "textbook removal line straight.  The engine never uses it here: it "
        + "computes the exact enthalpy difference instead, which is precisely "
        + "why the drawn removal curve bends where the textbook line does "
        + "not.", unit: "J/(mol·K)" },
      { sym: "\\mathrm{UA}",
        means: "The overall heat-transfer coefficient times the "
        + "exchange area — one lumped number, the jacket's ability to move "
        + "heat per kelvin of difference.  It tilts the removal line: more "
        + "cooling capacity, steeper line, and stability is a statement about "
        + "slopes.", unit: "W/K" },
      { sym: "T_\\mathrm{coolant}",
        means: "The temperature of the medium in the "
        + "jacket, read only when a heat-exchange mode is declared.  It "
        + "enters the intercept — it slides the line without tilting it.  "
        + "This page's witness is adiabatic and declares none.", unit: "K" },
    ],
    note: "The removal line is straight in the textbook idealisation of a "
      + "constant heat capacity.  What the engine publishes is the exact "
      + "enthalpy difference, so the drawn curve bends a little: the heat "
      + "capacity being integrated depends on temperature, and on an outlet "
      + "composition that itself changes along the scan.  Straight enough to "
      + "read as a line; not straight by construction, and the difference is "
      + "visible if you look along it.",
  },
  {
    n: 3,
    title: "Which crossings the reactor can hold: compare the slopes",
    body: "Every crossing is a steady state.  The equations are satisfied "
      + "there and a steady-state solver will sit on it happily.  Whether the "
      + "reactor can hold it is a different question, and the diagram answers "
      + "it by comparing slopes.  Nudge the temperature up a little at a "
      + "crossing: if generation grows faster than removal, the surplus heat "
      + "pushes the temperature further up and the reactor leaves; if removal "
      + "grows faster, the extra removal pulls it back.  So a steady state "
      + "cannot be stable unless the removal line is steeper than the "
      + "generation curve where they meet.  That is a necessary condition, "
      + "not a sufficient one: the limits below say why passing it proves "
      + "nothing on its own.",
    formula: String.raw`\begin{aligned}
\frac{\mathrm{d}Q_\mathrm{rem}}{\mathrm{d}T} &> \frac{\mathrm{d}Q_\mathrm{gen}}{\mathrm{d}T} \quad \text{at the crossing} \quad \longleftarrow \quad \text{stable}\\[4pt]
\frac{\mathrm{d}R}{\mathrm{d}T} &> \frac{\mathrm{d}G}{\mathrm{d}T}
\end{aligned}`,
    where: [
      { sym: "Q_\\mathrm{rem}",
        means: "The same removal curve step 1 called R, written "
        + "out for the stability statement.  Two spellings of one quantity — "
        + "the classical literature uses both.", unit: "W" },
      { sym: "Q_\\mathrm{gen}",
        means: "The same generation curve step 1 called G.",
        unit: "W" },
      { sym: "\\mathrm{d}R/\\mathrm{d}T",
        means: "The slope of the removal curve at the crossing — "
        + "how much extra heat you get rid of for one more kelvin.  The "
        + "static half of stability is a contest between this and dG/dT: if a "
        + "small warm excursion removes more than it generates, the "
        + "temperature is pushed back — though the composition can still "
        + "move the other way, which is the half this test does not see.",
        unit: "W/K" },
      { sym: "\\mathrm{d}G/\\mathrm{d}T",
        means: "The slope of the generation curve — how much "
        + "extra heat one more kelvin of chemistry releases.", unit: "W/K" },
    ],
    note: "With a sigmoid and a line, where there are three crossings the "
      + "middle one fails this test — the generation curve is cutting upward "
      + "through the line there — which is why the reactor left to itself "
      + "cannot sit there.  That follows from the two shapes, not from the "
      + "root being in the middle: with other curves it is the slopes at "
      + "each crossing that decide, never its position in the list.  Feedback "
      + "control can hold it (a temperature loop on the coolant does exactly "
      + "that), but the open-loop plant cannot. "
      + " \"The solver converged\" and \"the plant can run there\" are "
      + "different claims, and this is the cleanest place in the corpus to see "
      + "that the second does not follow from the first.  The tool itself "
      + "only marks the middle crossing of three, by ordering: the slopes are "
      + "drawn for you to compare, and the tool does not compute dynamic "
      + "stability.",
  },
  {
    n: 4,
    title: "Ignition, extinction, and why they are not mirror images",
    body: "Now move something.  As a parameter changes, two of the crossings "
      + "slide toward each other, touch, and disappear — and at the moment "
      + "they touch the two curves are tangent, which is where a steady state "
      + "stops existing rather than merely becoming unstable.  If the reactor "
      + "was sitting on one of the two that vanished, it now has nowhere to "
      + "be: the only steady state left is the far crossing, and the "
      + "classical account has it move there — ignition when the cold pair "
      + "disappears, extinction when the hot pair does.  Whether it gets "
      + "there smoothly, overshoots or settles into an oscillation is a "
      + "dynamic question this static picture does not answer (the first "
      + "limit below).  How far it "
      + "travels is the ignition span reported beside the plot — the gap "
      + "between the coldest and the hottest crossing.",
    formula: String.raw`\begin{aligned}
\text{at ignition / extinction:}\quad & G(T) = R(T) \quad \text{and} \quad \frac{\mathrm{d}G}{\mathrm{d}T} = \frac{\mathrm{d}R}{\mathrm{d}T}\\
& \text{(the curves are tangent: the two roots merge)}
\end{aligned}`,
    note: "The consequence is hysteresis, and it is why a runaway is not the "
      + "mirror image of a shutdown.  The cold pair and the hot pair disappear "
      + "at different parameter values, so the setting that ignites the "
      + "reactor is not the setting that puts it out: back the parameter off "
      + "to where it was and the reactor stays hot.  Getting out of a runaway "
      + "means going well past the point that caused it, not undoing it.",
  },
  {
    n: 5,
    title: "What actually moves the removal line",
    body: "The generation curve belongs to the chemistry; the removal line is "
      + "the part an operator holds.  Write it as a slope and an intercept and "
      + "the handles are visible.  Coolant temperature enters the intercept "
      + "only — it slides the line sideways without tilting it.  UA and the "
      + "total flow enter the slope: more area, a better coefficient or a "
      + "higher throughput all tilt the line steeper.  Slope alone does not decide the count: a "
      + "nearly flat line through the feed point cuts the sigmoid once (hot), "
      + "a medium one can cut it three times, and a steep one cuts it once "
      + "(cold), so steepening a flat line can ADD crossings before it "
      + "removes them.  A strongly cooled reactor can therefore have one "
      + "steady state where the adiabatic version of the same chemistry has "
      + "three, but the count cannot be read off the slope alone — read it "
      + "off the intersections.",
    formula: String.raw`\begin{aligned}
R(T) &= (F c_p + \mathrm{UA})\, T - (F c_p T_\mathrm{in} + \mathrm{UA}\, T_\mathrm{coolant})\\[6pt]
\text{slope} &= F c_p + \mathrm{UA} && \text{flow and cooling tilt it}\\
\text{intercept} &= -(F c_p T_\mathrm{in} + \mathrm{UA}\, T_\mathrm{coolant}) && \text{feed and coolant slide it}
\end{aligned}`,
    note: "This page's witness is adiabatic: UA is zero and there is no "
      + "coolant to move, so the handles here are the feed temperature, the "
      + "feed flows and the reactor volume.  It is propylene-oxide hydration "
      + "with the rate law Furusawa, Nishimura and Miyauchi measured in 1969 "
      + "(tutorials/steady/reactors/cstr08_furusawa_bistable), and at their "
      + "first condition the engine finds three crossings: 292.4 K, 302.6 K "
      + "and 336.6 K.  Whether a reaction can show three is decided before "
      + "any curve is drawn, by the adiabatic rise measured in units of the "
      + "Arrhenius steepness, B = Ea ΔT_ad / (R T_in²): for one first-order "
      + "reaction three crossings need B above 4γ/(γ − 4), with γ = Ea / "
      + "(R T_in), a bound that tends to 4 for a very steep law.  Here Ea is 75.3 kJ/mol, "
      + "the engine's ΔT_ad is 57.8 K and T_in is 284.3 K, so B = 6.5 against "
      + "a bound of 4.6.  The esterification the corpus's other CSTRs run is "
      + "nearly thermoneutral (an adiabatic rise of about 11 K), B is about "
      + "1.5 (cstr05; cstr06, with Ea 70 kJ/mol and T_in 350 K, gives about "
      + "0.8), and no setting of any knob gives it a second crossing: "
      + "tutorials/steady/reactors/cstr06_jacketed, which declares "
      + "thermalMode heatExchange with UA and T_coolant, shows you a removal "
      + "line with a jacket in it (run it and switch the source to "
      + "\"Current run\"), and one steady state, for that reason.  "
      + "And watch the feed-flow knobs: raising a feed steepens the removal "
      + "line and lifts the generation curve's plateau, so what happens to the "
      + "number of crossings cannot be read off either curve alone.",
  },
];

export const VAN_HEERDEN_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "steady-state-only",
    title: "It says which states exist, not how the reactor reaches one.",
    body: "Nothing on this page is integrated in time. There is no thermal "
      + "inertia, no time constant, no ignition delay, no overshoot past the "
      + "hot crossing, and no answer to how long any of it takes — a vessel "
      + "with enough thermal mass can spend a long while far from every "
      + "crossing drawn here. The transient is a different calculation, not a "
      + "reading of this picture: it is choupoCtrl's subject, through the "
      + "dynamicCSTR unit.",
  },
  {
    id: "static-criterion",
    title: "The slope test is necessary, not sufficient.",
    body: "dR/dT > dG/dT rules a steady state out when it fails. Passing it "
      + "does not prove the reactor is stable there: that verdict needs the "
      + "full dynamic equations, material and energy together, and a state "
      + "that passes the slope comparison can still be dynamically unstable "
      + "and settle into a sustained oscillation rather than a fixed point. "
      + "Nothing here computes that.",
  },
  {
    id: "ordering-not-analysis",
    title: "The tool's unstable flag is an ordering, not a measurement.",
    body: "With exactly three roots the tool marks the middle one, which is "
      + "arithmetic on the engine's own list of root temperatures — it "
      + "evaluates dG/dT and dR/dT nowhere. With any other root count it makes "
      + "no stability claim at all. The slopes are on the plot for you to "
      + "read; nothing reads them for you.",
  },
  {
    id: "lumped-cstr",
    title: "One temperature and one composition, perfectly mixed.",
    body: "The unit is a lumped CSTR: no spatial gradients, no hot spot, no "
      + "mixing time, no wall or jacket dynamics. UA, in a case that declares "
      + "one, is a single overall conductance with no film, no fouling and no "
      + "coolant-side temperature rise inside it. A vessel that mixes "
      + "imperfectly can ignite locally while its average temperature still "
      + "sits on a crossing this diagram calls cold.",
  },
  {
    id: "one-reaction-here",
    title: "The witness carries a single reaction, and its heat is not the measured one.",
    body: "The construction generalises — G sums over the extents when there "
      + "are several, and the engine scans the same way — but this page's "
      + "witness has one reaction, propylene-oxide hydration, with the rate "
      + "law measured by Furusawa, Nishimura and Miyauchi (1969).  Its heat "
      + "is the engine's, priced from pure-liquid formation enthalpies on an "
      + "ideal liquid: an adiabatic rise of 57.8 K where the paper measured "
      + "45.5 to 48.6 K.  That 24 % moves the three-crossing window to "
      + "shorter residence times, so the engine finds three crossings at "
      + "the paper's first condition, where the experiment saw one cold "
      + "state, and one ignited state at its second, where the experiment "
      + "saw two.  The page shows the construction on a measured rate law; "
      + "it does not reproduce the measured states.  A second reaction that "
      + "only starts at high temperature, a decomposition, would add "
      + "generation that is simply not in the curve you are looking at.",
  },
  {
    id: "not-a-safety-analysis",
    title: "A diagram with two axes is not a hazard assessment.",
    body: "Loss of coolant, loss of agitation, a blocked vent, external fire, "
      + "the pressure the vapour reaches at the hot crossing, relief sizing, "
      + "and what the reactor does on the way rather than at rest — none of it "
      + "is on these axes, and none of it is computed anywhere in this tool. "
      + "The diagram is a good reason to ask those questions. It is not an "
      + "answer to any of them.",
  },
  {
    id: "property-windows",
    title: "The hot branch can sit outside the property correlations' declared range.",
    body: "An ignited crossing is often well above the temperatures the "
      + "vapour-pressure and heat-capacity fits were declared over, and the "
      + "engine says so rather than refusing: it raises an advisory naming "
      + "each component and each excursion. Those advisories are in the run's "
      + "own output and this page does not repeat them, so a hot answer read "
      + "here should be read together with the run's log.",
  },
];
