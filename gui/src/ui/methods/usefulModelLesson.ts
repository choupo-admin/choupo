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
  usefulModelLesson -- the text of the chapter "What makes a model useful?"
  (BACKLOG C1031): five steps, limits, two problems and a quiz of four.

  EVERY NUMBER is read through usefulModelFacts.ts: native runs of the pipe
  and pump cases (engine), arithmetic on them (page), or a rule or a list with
  its source (reference).
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
import {
  DECLARED, GPM, MOTORS, OUT_OF_WINDOW, PUMP_SPEED, RULE, SHIPPED, boreAt, decisionMargin, estimate, frictionSpread, g2, g3, kPa, m3h,
  motorsText, p3, pct, pointAt, spreadOnPower, type Point,
} from "./usefulModelFacts.js";

const E = estimate(SHIPPED), M = decisionMargin(SHIPPED), PIPE = SHIPPED.pipe, PUMP = SHIPPED.pump;
export const EDGE: Point = pointAt(2150), SMALL_FLOW: Point = pointAt(1500);
const EE = estimate(EDGE), ES = estimate(SMALL_FLOW);
/** The efficiency above which the smaller of the two motors at the edge flow is enough. */
const edgeEta = (EE.Q * EDGE.pipe.deltaP) / (EE.motors.semi[0]! * 1000);
const lossPerMetre = (PIPE.dP_friction + PIPE.dP_fittings) / DECLARED.L / 1000;
const TIMES = "\\(\\times\\)";

export const USEFUL_OPENING = "A model is useful when it changes a decision, or when it proves that the decision stays the same. "
  + "This chapter follows one decision: the size of the motor of a pump that lifts water through a pipe. "
  + "Three kinds of knowledge answer it: a law of physics, a correlation that joins theory with measurements, and a rule of thumb. "
  + "Each answer has a margin, the range in which the true value is expected. Motors are sold in fixed sizes, so a margin matters only when a motor size lies inside it.";

export const USEFUL_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The bound given by a law",
    body: `Water at ${m3h(E.Q).toFixed(1)} m³/h goes from an open tank to another open tank ${DECLARED.dz} m higher, through ${DECLARED.L} m of steel pipe with an inner diameter of ${DECLARED.D} m, two elbows and a valve. `
      + "The pump must raise the water, push it against any pressure difference between the tanks, and overcome friction. "
      + "Conservation of energy gives the work of the first two exactly. The second law of thermodynamics adds that friction only takes work away, and that a pump delivers less work than its shaft receives. "
      + `Without friction and with a perfect pump the shaft power would be ${p3(E.law)} kW. This is a lower bound: it holds for every pipe and every pump, and a later measurement cannot bring it down. `
      + `Both tanks are open to the air, so the pressure difference between them is zero and only the lift counts. The bound rules out every motor smaller than ${E.motors.law} kW. It says nothing about how much larger the motor must be.`,
    formula: String.raw`P_{\min} = \dot m\left(g\,\Delta z + \frac{\Delta p}{\rho}\right)`,
    where: [
      { sym: "P_{\\min}", means: "the lowest possible shaft power", unit: "W" },
      { sym: "\\dot m", means: "mass flow of water", unit: "kg/s" },
      { sym: "g", means: "acceleration of gravity", unit: "m/s²" },
      { sym: "\\Delta z", means: "lift, from the water surface of one tank to that of the other", unit: "m" },
      { sym: "\\Delta p", means: "pressure of the second tank minus that of the first, zero here", unit: "Pa" },
      { sym: "\\rho", means: "density of the water, taken as constant", unit: "kg/m³" },
      { sym: "P", means: "shaft power of the real pump", unit: "W" },
      { sym: "w_f", means: "work lost to friction, per kilogram of water", unit: "J/kg" },
      { sym: "\\eta", means: "efficiency of the pump: work received by the water over work given to the shaft", unit: "-" },
    ],
    derivation: [
      { step: "Energy given to the shaft, for a steady flow of a liquid of constant density", eq: String.raw`P = \frac{\dot m}{\eta}\left(g\,\Delta z + \frac{\Delta p}{\rho} + w_f\right)` },
      { step: "The second law limits the two unknowns", eq: String.raw`w_f \ge 0,\qquad \eta \le 1` },
      { step: "Both limits together give the bound", eq: String.raw`P \ge \dot m\left(g\,\Delta z + \frac{\Delta p}{\rho}\right)` },
    ],
    leadsTo: { tool: "logic-and-measurement", toolLabel: "Proof and assumption", stepTitle: "Mass and elements: what goes in comes out",
      body: "What the laws prove about a run, whatever the models in it." },
  },
  {
    n: 2,
    title: "Friction: form from theory, numbers from measurements",
    defines: [{ id: "semi-empirical-correlation", name: "Semi-empirical correlation", terms: ["semi-empirical correlation", "semi-empirical correlations"] }],
    body: "A semi-empirical correlation is an equation whose form comes from theory and whose constants are fitted to measurements. The friction of a flow in a pipe shows both halves. "
      + "A balance of forces makes the pressure loss proportional to the length of the pipe and collects everything unknown in one number, the {@friction-factor|friction factor}. "
      + "The eddies of a turbulent flow come and go in a fraction of a second, while the mean flow stays the same for hours. "
      + "These are slow and fast variables: the fast one settles to an average fixed by the slow one, so one factor for the mean flow is enough. "
      + "Dimensional analysis (the {@pi-theorem|Pi theorem}) then says that this factor can depend on two groups only: "
      + "the {@reynolds-number|Reynolds number}, which compares inertia with viscosity, and the height of the wall roughness over the diameter. "
      + "In slow, laminar flow the equations of motion are solved exactly and give 64 over the Reynolds number, with nothing calibrated. "
      + "Between these limits theory is silent, and measurements give the numbers. "
      + `For the line, the correlation gives a friction factor of ${g3(PIPE.frictionFactor)} and a loss of ${p3(kPa(PIPE.dP_friction))} kPa. `
      + "The losses of the elbows and of the valve use the same split: proportional to the kinetic energy of the flow by theory, with one measured coefficient for each fitting.",
    formula: String.raw`\begin{gathered}\Delta p_f = f\,\frac{L}{D}\,\frac{\rho v^2}{2}\\ f = \Phi\!\left(\mathrm{Re},\,\frac{\varepsilon}{D}\right),\quad \mathrm{Re} = \frac{\rho v D}{\mu}\end{gathered}`,
    where: [
      { sym: "\\Delta p_f", means: "pressure lost to friction along the pipe", unit: "Pa" },
      { sym: "f", means: "friction factor", unit: "-" },
      { sym: "L", means: "length of the pipe", unit: "m" },
      { sym: "D", means: "inner diameter of the pipe", unit: "m" },
      { sym: "v", means: "mean velocity of the water", unit: "m/s" },
      { sym: "\\Phi", means: "a function that dimensional analysis leaves unknown", unit: "-" },
      { sym: "\\mathrm{Re}", means: "Reynolds number", unit: "-" },
      { sym: "\\varepsilon", means: "height of the roughness of the wall", unit: "m" },
      { sym: "\\mu", means: "viscosity of the water", unit: "Pa·s" },
    ],
    leadsTo: { tool: "correlation-simplicity", toolLabel: "Dimensional analysis and the form of correlations", stepTitle: "Reduction in the number of variables",
      body: "The two groups derived, and why the function that remains is simple." },
  },
  {
    n: 3,
    title: "The rule of thumb",
    body: "A {@design-heuristic|rule of thumb} condenses many past designs into one number. Two rules are enough for a pumped line. "
      + `First, liquids of low viscosity are pumped at ${RULE.velocityLow} to ${RULE.velocityHigh} m/s, with a loss of about ${RULE.lossPerMetre / 1000} kPa per meter of pipe: slower flow wastes money on a wide pipe, faster flow on pumping. `
      + `Second, a centrifugal pump has an efficiency near ${pct(RULE.etaLow)} % at ${g3(RULE.gpmLow * GPM)} m³/h and near ${pct(RULE.etaHigh)} % at ${g3(RULE.gpmHigh * GPM)} m³/h. `
      + `The line lies between these two flows, so its margin runs from one efficiency to the other. With the lift added, the shaft power is ${p3(E.rule.low)} to ${p3(E.rule.high)} kW. `
      + "This needs neither a roughness nor a correlation, and it can be done before the pipe is drawn. "
      + `It is high here for two reasons. The line runs at ${PIPE.velocity.toFixed(2)} m/s, near the slow end of the range, and loses ${g2(lossPerMetre)} kPa per meter with its fittings. `
      + `The efficiency expected by the correlation of the next section, ${pct(PUMP.eta)} %, is also above both values of the rule.`,
    formula: String.raw`P_{\mathrm{rule}} = \frac{\dot V\left(\rho g\,\Delta z + r\,L\right)}{\eta}`,
    where: [
      { sym: "P_{\\mathrm{rule}}", means: "shaft power by the rules of thumb", unit: "W" },
      { sym: "\\dot V", means: "volume flow of water", unit: "m³/s" },
      { sym: "r", means: "pressure loss per meter of pipe given by the rule", unit: "Pa/m" },
    ],
    note: `The window of velocity also gives the diameter: this flow needs ${g3(boreAt(E.Q, RULE.velocityHigh) * 1000)} mm at ${RULE.velocityHigh} m/s and ${g3(boreAt(E.Q, RULE.velocityLow) * 1000)} mm at ${RULE.velocityLow} m/s. The line has ${g3(DECLARED.D * 1000)} mm.`,
    leadsTo: { tool: "rules-of-thumb", toolLabel: "Design heuristics", stepTitle: "Deviation of a heuristic from a run",
      body: "Rules of design set beside runs of the engine, with the distance between them." },
  },
  {
    n: 4,
    title: "The motor: which refinement changes the choice",
    defines: [{ id: "decision-margin", name: "Decision margin", terms: ["decision margin", "decision margins"] }],
    body: "The motor is the first size on sale at or above the shaft power. The correlations need one more number, the efficiency of the pump. "
      + `A correlation for well-designed pumps gives ${p3(PUMP.eta)} with a {@measurement-uncertainty|stated uncertainty} of ${g2(PUMP.eta_uncertainty)} on each side. The shaft power is then ${p3(E.semi.low)} to ${p3(E.semi.high)} kW. `
      + `The rule asked for ${motorsText(E.motors.rule)} kW; the correlations ask for ${motorsText(E.motors.semi)} kW over their whole margin. Replacing the rule by the correlations changed the choice, so that work was useful. `
      + `The next refinement could be a better friction factor. The three correlations in Choupo differ by ${pct(frictionSpread(SHIPPED), 1)} % at this flow, which moves the shaft power by ${pct(spreadOnPower(SHIPPED), 1)} %. The motor stays the same, and so this refinement is worth nothing here. `
      + "The decision margin is the change in one quantity, with the others held, that would change the choice. "
      + `Friction would have to rise by ${pct(M.friction)} % before a larger motor is needed. A refinement is worth its cost when the uncertainty of a quantity is larger than its decision margin. `
      + `At ${m3h(EE.Q).toFixed(1)} m³/h it is: the margin of the correlations contains the size ${EE.motors.semi[0]} kW, and what decides is the efficiency of the pump. The useful refinement there is the measured curve of the pump, from its maker.`,
    formula: String.raw`\begin{gathered}P = \frac{\dot V\,\Delta p_{\mathrm{pump}}}{\eta}\\ N = \min\{N_i : N_i \ge P\}\end{gathered}`,
    where: [
      { sym: "\\Delta p_{\\mathrm{pump}}", means: "pressure difference the pump supplies: lift, friction and fittings", unit: "Pa" },
      { sym: "N", means: "rated power of the motor chosen", unit: "W" },
      { sym: "N_i", means: "one of the sizes on sale", unit: "W" },
    ],
    note: "A project adds a margin of its own to the shaft power before it picks the motor, for wear, start-up and future flows. It is left out here to show the effect of each kind of knowledge alone.",
    leadsTo: { tool: "calculated-to-bought", toolLabel: "From the calculated size to the bought one", stepTitle: "Driver: rating and frame",
      body: "The margin a project adds, and the step from a calculated size to one that can be bought." },
  },
  {
    n: 5,
    title: "Where each kind of knowledge stops",
    body: "The law needs the density of the fluid and the geometry, and it gives a floor, never a size. "
      + "A correlation holds inside its window, the range of the measurements behind it (its {@validity-range|validity range}). "
      + `The efficiency of the pump is an example. The correlation covers a range of specific speed, a number that compares the flow of a pump with its head (the height it can lift) at a given speed of rotation. The same pump at ${OUT_OF_WINDOW.speed_rpm} rpm has a specific speed of ${g3(OUT_OF_WINDOW.nq)}, outside the range, and Choupo stops and asks for a measured efficiency. `
      + "The friction factor has a gap of its own: between laminar and turbulent flow the curve only joins two laws, and a run in that band says so. "
      + "A rule of thumb holds for the systems it was drawn from: water-like liquids, ordinary pumps, pipes chosen for lowest cost. For a syrup the rule still gives a number, and the number is wrong without warning. "
      + "The three kinds are therefore used together. The rule gives a first answer in a minute, the law catches an impossible one, and the correlation is brought in when the decision depends on it.",
    leadsTo: { tool: "fitted-model-limits", toolLabel: "Validity of fitted activity-coefficient models", stepTitle: "Extrapolation in temperature",
      body: "What a fitted model does outside its data." },
  },
];

export const USEFUL_LIMITS: readonly LessonLimit[] = [
  { id: "three-correlations", title: "The margin of friction",
    body: `The ${pct(frictionSpread(SHIPPED), 1)} % is the spread between three published correlations at one flow and one roughness. It measures how far they agree, not how far they are from the pipe. The roughness of a pipe also grows with corrosion and scale.` },
  { id: "fittings", title: "Coefficients of the fittings",
    body: "The coefficients of the elbows and of the valve are inputs of the case, without a stated uncertainty. The decision margin shows how far they could be wrong before the motor changes." },
  { id: "ends", title: "Ends of the line",
    body: "The losses where the water enters and leaves the pipe are outside the pressure difference. Each would add at most about one kinetic energy of the flow." },
  { id: "one-pump", title: "The pump is generic",
    body: `The efficiency is the one expected of a well-designed single-stage pump that runs at ${PUMP_SPEED} rpm at its best point. A real pump away from its best point does worse.` },
];

export interface UsefulProblem { n: number; title: string; statement: string; lines: readonly string[]; error: string }
const S = SMALL_FLOW, SE = S.pump;
const worse = { dp: S.pipe.deltaP + 0.1 * S.pipe.dP_friction };
const worseP = (ES.Q * worse.dp) / (SE.eta - SE.eta_uncertainty) / 1000;
const edgeLow = Math.min(...Object.values(EDGE.friction));
const edgeOther = (EE.Q * (EDGE.pipe.deltaP - EDGE.pipe.dP_friction + edgeLow)) / EDGE.pump.eta / 1000;
export const USEFUL_PROBLEMS: readonly UsefulProblem[] = [
  {
    n: 1, title: "The motor at a lower flow",
    statement: `The same line carries ${m3h(ES.Q).toFixed(1)} m³/h. The lift takes ${p3(kPa(S.pipe.dP_elevation))} kPa, friction ${p3(kPa(S.pipe.dP_friction))} kPa and the fittings ${p3(kPa(S.pipe.dP_fittings))} kPa. `
      + `The pump efficiency is ${p3(SE.eta)} ± ${g2(SE.eta_uncertainty)}. Choose the motor, and decide whether an error of 10 % in the friction loss would change it. The sizes near the answer are ${MOTORS.slice(3, 7).join(", ")} kW.`,
    lines: [
      `The pump supplies ${p3(kPa(S.pipe.deltaP))} kPa. The power given to the water is ${p3(ES.Q)} m³/s ${TIMES} ${p3(kPa(S.pipe.deltaP))} kPa = ${p3((ES.Q * S.pipe.deltaP) / 1000)} kW.`,
      `Divided by the highest and by the lowest efficiency, the shaft power is ${p3(ES.semi.low)} to ${p3(ES.semi.high)} kW. The motor is ${motorsText(ES.motors.semi)} kW over the whole margin.`,
      `With 10 % more friction and the lowest efficiency the shaft power is ${p3(worseP)} kW, still below ${motorsText(ES.motors.semi)} kW. The error does not matter for this decision.`,
    ],
    error: "Multiplying by the efficiency. The shaft receives more power than the water does, so the power given to the water is divided by the efficiency.",
  },
  {
    n: 2, title: "Which refinement to pay for",
    statement: `At ${m3h(EE.Q).toFixed(1)} m³/h the shaft power is ${p3(EE.semi.low)} to ${p3(EE.semi.high)} kW, with ${p3(EE.semi.mid)} kW at the central efficiency of ${p3(EDGE.pump.eta)}. The choice is between ${EE.motors.semi.join(" and ")} kW. `
      + "Two refinements are offered: a second friction correlation, or the measured curve of the pump. Decide which one can settle the choice.",
    lines: [
      `The friction correlations differ by ${pct(frictionSpread(EDGE), 1)} %. The lowest of them gives ${p3(edgeOther)} kW at the central efficiency, on the same side of ${EE.motors.semi[0]} kW as before.`,
      `The smaller motor is enough when the efficiency is at least ${p3(edgeEta)}. The correlation gives ${p3(EDGE.pump.eta)} ± ${g2(EDGE.pump.eta_uncertainty)}, so this value lies well inside its margin.`,
      "The measured curve of the pump settles the choice. The second friction correlation leaves it open.",
    ],
    error: "Refining the number that is easiest to refine. The quantity to refine is the one whose uncertainty is larger than its decision margin.",
  },
];

/** Options with the key found by its text, never typed. */
function keyed(options: readonly string[], right: string): { options: readonly string[]; correct: number } {
  return { options, correct: options.indexOf(right) };
}
export const USEFUL_QUIZ: readonly QuizQuestion[] = [
  {
    id: "q-um-law", q: `A supplier offers a special pump and a very smooth pipe for this line, and claims a shaft power of ${p3(E.law * 0.8)} kW at the same flow. What can be said?`,
    ...keyed(["It is possible with a high efficiency", "It is impossible, whatever the pump and the pipe", "It depends on the friction correlation", "A test of the pump is needed to know"], "It is impossible, whatever the pump and the pipe"),
    feedback: `The lift alone takes ${p3(E.law)} kW. Friction and a real efficiency only add to it.`,
    steps: [1], origins: ["engine", "page"],
  },
  {
    id: "q-um-part", q: "Which part of a turbulent friction correlation comes from measurements?",
    ...keyed(["That the loss is proportional to the length", "That only two groups matter", "The constants and the exponents", "The value 64 over the Reynolds number in laminar flow"], "The constants and the exponents"),
    feedback: "The other three come from the balance of forces, from dimensional analysis and from the exact solution of laminar flow.",
    steps: [2], origins: ["reference"],
  },
  {
    id: "q-um-refine", q: `Friction would have to rise by ${pct(M.friction)} % to change the motor, and the correlations agree within ${pct(frictionSpread(SHIPPED), 1)} %. What does a better friction correlation bring to this decision?`,
    ...keyed(["Nothing: the motor stays the same", "A smaller motor", "A larger motor, for safety", "A smaller margin, which always improves a decision"], "Nothing: the motor stays the same"),
    feedback: "The uncertainty is far smaller than the decision margin. A more exact number that leads to the same motor is work without effect.",
    steps: [4], origins: ["engine", "page"],
  },
  {
    id: "q-um-syrup", q: `The liquid is changed from water to a thick syrup. Which of the three estimates still holds, with the density of the syrup put in?`,
    ...keyed(["The rule of thumb", "The bound given by the law", "All three", "The pump efficiency measured with water"], "The bound given by the law"),
    feedback: "The law holds for any liquid. The rule was drawn from liquids of low viscosity, and the efficiency of a pump falls when the liquid is viscous.",
    steps: [1, 5], origins: ["reference"],
  },
];
