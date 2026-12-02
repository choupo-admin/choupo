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
  The pump-and-system lesson, as DATA, for the reason every lesson in this
  directory is: prose is the part of a tool that rots with nothing failing,
  and an argument held as data can be asserted against the engine numbers it
  claims to describe (tests/pumpSystemLesson.test.ts recomputes the scaling
  claims from the witness's own sweep CSV).

  THE FACT THIS PAGE IS BUILT ON: a pump does not set a flow.  Two curves set
  it together, and the student who believes otherwise reads every pump
  datasheet wrongly for years.

  WHAT THE PAGE MAY CLAIM is bounded by what the engine models, and that was
  read off the source before a word of this was written:

    * `src/unitOperations/hydraulics/Pipe.cpp` -- the system side.  The
      single-phase branch computes dP = f (L/D) rho v^2/2  +  sumK rho v^2/2
      +  rho g dz, with f from the registered friction family (the witness
      declares Churchill, whose declared window is all Re and all roughness).
      So the static-plus-friction split, and the near-quadratic growth, are
      real and the page may teach them.
    * `src/unitOperations/rotating/Pump.cpp` -- the machine side.  It is an
      INCOMPRESSIBLE closed form, dP = eta W_shaft / Q, with eta a declared
      CONSTANT.  There is no speed, no impeller diameter, no efficiency
      curve and no suction geometry on the typed-efficiency path this page
      draws; its opt-in `selection` / `curve` path (C441, Pump.cpp, the selection block)
      does compute NPSH available and NPSH3, which this page does not use.

  So steps 4 and 5 -- throttling versus speed, and NPSH -- are written as
  what the diagram does NOT decide, with the classical relations stated and
  explicitly NOT evaluated.  Writing them as though the page computed them
  would be the exact failure this project's honesty rules exist to prevent.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

export const PUMP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "The pump does not set the flow",
    body: "This is the thing to get right first, because everything else "
      + "follows from it.  A pump is not a flow meter with a motor attached: "
      + "install the same pump on two different pipe runs and you get two "
      + "different flows.  The flow is decided by two curves at once — what "
      + "the pipework demands at each flow, and what the machine can deliver "
      + "at each flow.  In this example one curve only rises and the other "
      + "only falls, so they meet at exactly one place, and that crossing is "
      + "the operating point: the only flow this installation can run at.  "
      + "That uniqueness is a property of these two curves, not of pumps.  "
      + "A real pump curve can droop near shut-off or carry a dip, a system "
      + "curve can be flat or shaped by a control valve, and then the two "
      + "may cross twice or more.  And not every crossing holds: one on the "
      + "rising branch of a drooping pump curve, where the pump's curve climbs "
      + "more steeply with flow than the system's, is unstable — the flow "
      + "hunts instead of settling.",
    formula: String.raw`\Delta p_\mathrm{pump}(Q^*) = \Delta p_\mathrm{system}(Q^*) \quad \longrightarrow \quad Q^*, \text{ the operating point}`,
    where: [
      { sym: "\\Delta p_\\mathrm{pump}",
        means: "The pressure rise the pump delivers at a given "
        + "flow.  In this model it is a closed form, not a machine "
        + "characteristic: a fixed shaft power times a fixed efficiency, "
        + "divided by the volume passing through.  The curve falls simply "
        + "because the same power is spread over more volume — there is no "
        + "speed, no impeller diameter and no measured curve behind it.",
        unit: "Pa" },
      { sym: "\\Delta p_\\mathrm{system}",
        means: "The pressure the pipework demands at that "
        + "flow — exactly three terms: distributed friction, minor losses, "
        + "and static elevation.  There is no fourth: no terminal-vessel "
        + "pressure difference is modelled anywhere in the sum.",
        unit: "Pa" },
      { sym: "Q", means: "Volumetric flow through the system.  It is never "
        + "chosen by the pump: the feed's molar flow sets it, and the sweep "
        + "imposes that point by point.", unit: "m³/s" },
      { sym: "Q^*", means: "The operating point — the one flow at which the "
        + "two curves agree.  It is not a setting: it is where the "
        + "installation ends up, which is the whole lesson of the page.  The tool "
        + "reports it as the molar flow F* in kmol/h; convert with Q* = F* M / (3600 ρ) "
        + "(M in kg/kmol, ρ in kg/m³) to compare it with the curves above.",
        unit: "m³/s" },
    ],
    note: "The single crossing on this page also rests on the model's "
      + "curve: Choupo's pump is the constant-power hyperbola of step 3, not "
      + "a measured centrifugal H(Q), and a hyperbola can never droop.  So "
      + "the page can show one operating point and cannot show two, or an "
      + "unstable one: that is a limit of the model, not a reassurance about "
      + "real machines.  Read the plot below as two answers to the same "
      + "question.  The "
      + "sweep behind it imposes a flow at each of its points and asks each "
      + "side what pressure it would want there; at every flow but one the "
      + "two answers differ, and the difference has nowhere to go.  The "
      + "system curve in this case carries no terminal-pressure term, so the "
      + "crossing is exactly the flow at which the delivered pressure comes "
      + "back to the pressure the suction was given — the closure that makes "
      + "that one flow, and no other, a state this installation can sit in.",
  },
  {
    n: 2,
    title: "The system curve: what the pipework demands",
    body: "Split the demand in two, because the halves behave completely "
      + "differently.  The static head is the part that does not care how "
      + "fast you push: lifting the liquid through an elevation, and pushing "
      + "it into a vessel held at a different pressure (this model carries "
      + "the elevation only).  Stop the flow "
      + "entirely and it is still there.  The friction head is everything "
      + "the moving liquid rubs away — the pipe wall along the run, plus the "
      + "elbows, bends and valves — and it grows roughly as the square of "
      + "the flow, because it is driven by the velocity head ρv²/2.",
    formula: String.raw`\begin{aligned}
\Delta p_\mathrm{system} &= \rho\, g\, \Delta z &&\text{(static: flat in } Q)\\
&\quad + \left( \frac{f L}{D} + \sum K \right) \frac{\rho\, v^2}{2} &&\text{(friction: grows} \approx Q^2)\\[4pt]
\text{with}\quad v &= \frac{Q}{A}
\end{aligned}`,
    where: [
      { sym: "\\rho", means: "Liquid density — and the two curves on this "
        + "diagram use two numbers that agree to 2e-4.  The pump asks the "
        + "property kernel's liquid-density methods (C378 pilot): pure water "
        + "by its IAPWS-95 reference equation, with pressure, 997.14 kg/m³ at "
        + "its 3 bar suction; the pipe still asks the package's older route, "
        + "the component record's declared volume carried in temperature by "
        + "Rackett, V(T) = Vliq·Rackett(T)/Rackett(298 K), 996.93–996.95 "
        + "kg/m³ — the run's property table prints both, and the pipe "
        + "moves to the methods in a later slice.  Pressures and heads may be "
        + "compared across the crossing to that 2e-4.  Earlier the pipe ran "
        + "bare Rackett, about 12 % low "
        + "for water, and the two sides read 997 against 877 — worth "
        + "knowing, because that is the shape of the mistake: a head is a "
        + "pressure divided by a density, so two densities silently make "
        + "two different metres.  What still differs is the shape: the "
        + "pump's water carries pressure and the measured thermal expansion, "
        + "the pipe's carries Rackett's and no pressure, so they drift apart "
        + "away from 25 °C and 1 bar.",
        unit: "kg/m³" },
      { sym: "g", means: "Standard gravitational acceleration.",
        unit: "m/s²" },
      { sym: "\\Delta z",
        means: "Elevation change from pipe inlet to outlet — and "
        + "the whole of the static term, the only flow-independent "
        + "contribution.  Elevation only: an installation discharging into a "
        + "pressurised header has static head this curve does not contain.",
        unit: "m" },
      { sym: "f", means: "The Darcy friction factor — the one term here that "
        + "is not constant: it falls slowly as the Reynolds number rises, "
        + "which is why the friction curve is only roughly quadratic.",
        unit: "dimensionless" },
      { sym: "L", means: "Straight pipe length, entering only through the "
        + "ratio L/D.  Fittings are counted separately and carry no length.",
        unit: "m" },
      { sym: "D", means: "Internal pipe diameter.", unit: "m" },
      { sym: "\\sum K", means: "The sum of minor-loss coefficients over the "
        + "declared fittings.  It multiplies the velocity head directly, so "
        + "this term is exactly quadratic in Q — unlike the distributed "
        + "friction, whose f drifts.", unit: "dimensionless" },
      { sym: "v", means: "Mean velocity in the pipe.", unit: "m/s" },
      { sym: "A", means: "The pipe's internal cross-sectional area.",
        unit: "m²" },
    ],
    note: "Roughly the square, not exactly: the minor-loss term is truly "
      + "quadratic, because ΣK is a constant, but the distributed friction "
      + "carries the friction factor f, and f falls slowly as the Reynolds "
      + "number rises — so the friction term grows a little less steeply "
      + "than Q².  In this case the static part is the elevation term "
      + "alone: the pipe model carries no terminal-pressure-difference term, "
      + "so an installation discharging into a pressurised vessel has a "
      + "static head this diagram does not include.",
  },
  {
    n: 3,
    title: "The pump curve: what this model delivers",
    body: "A real centrifugal pump's curve falls as flow rises — that shape "
      + "is the impeller's own characteristic, and it is measured on a test "
      + "rig, not derived.  The curve on this page falls too, but for a "
      + "different reason, and the difference matters: the pump model here "
      + "is given a fixed shaft power and a fixed efficiency, so the "
      + "pressure rise is whatever that power buys when it is spread over "
      + "the volume passing through.  Twice the flow, half the rise.",
    formula: String.raw`\Delta p_\mathrm{pump} = \frac{\eta\, W_\mathrm{shaft}}{Q} \qquad (Q = \text{volumetric flow})`,
    where: [
      { sym: "\\eta", means: "Pump efficiency — a declared constant, read once "
        + "and applied at every flow.  It is not a curve and not a function "
        + "of Q, so this model has no best-efficiency point and no "
        + "efficiency-versus-flow reading exists.  It splits the shaft work: "
        + "the η fraction becomes pressure, the rest heats the liquid.",
        unit: "dimensionless" },
      { sym: "W_\\mathrm{shaft}",
        means: "Shaft power supplied to the pump — one of "
        + "three mutually exclusive specifications.  Note it is power, not "
        + "rotational speed: nothing in this model converts between the two.",
        unit: "W" },
    ],
    note: "So the falling line above is a constant-shaft-power hyperbola of "
      + "the model, never a manufacturer's tested H(Q) curve, and the plot "
      + "says so beside itself.  Because η is a declared constant here and "
      + "not a curve, there is no best-efficiency point on this diagram "
      + "either: a real pump is efficient over a band and poor outside it, "
      + "and choosing an operating point is partly about landing in that "
      + "band.  If the case had specified the pump by P_out or dP instead, "
      + "the line would come out flat — a specification echoed back rather "
      + "than a characteristic — and the tool greys it and says that too.",
  },
  {
    n: 4,
    title: "Moving the operating point: throttle the system, or change the machine",
    body: "There are two places to push, and they cost wildly different "
      + "amounts.  Throttling closes a valve, which raises ΣK: the system "
      + "curve steepens, the crossing slides left to a lower flow at a "
      + "higher pressure, and the head the valve eats is destroyed — "
      + "dissipated as heat in the liquid.  You still pay the pump for it.  "
      + "Changing speed moves the pump curve instead, and the affinity "
      + "laws relate one speed to another: the flow follows the speed, the "
      + "head follows its square, and the power follows its cube.  That "
      + "cube is the whole argument for variable-speed drives — head a "
      + "throttle destroys is head the pump never has to produce in the "
      + "first place.",
    formula: String.raw`\begin{aligned}
\text{throttle:}\quad & \sum K \uparrow \;\longrightarrow\; \text{system curve steepens} \;\longrightarrow\; Q^* \text{ falls}\\
\text{affinity:}\quad & Q \propto N \qquad H \propto N^2 \qquad P \propto N^3
\end{aligned}`,
    where: [
      { sym: "N", means: "Rotational speed, in the affinity laws.  Not "
        + "computed by this engine — the pump model has no speed and no "
        + "impeller diameter, only a shaft power and an efficiency.  Turning "
        + "the shaft power down is a different experiment from slowing the "
        + "pump, and no affinity relation is evaluated anywhere on this "
        + "page.", unit: "rev/s (nominal)" },
      { sym: "H", means: "Pump head — the pressure rise expressed as a height "
        + "of the liquid.  See the ρ warning in step 2 before converting "
        + "either curve to head.", unit: "m" },
      { sym: "P", means: "Pump power in the affinity law.  The engine has the "
        + "quantity (it is the shaft power) but never scales it with a speed, "
        + "because there is no speed to scale by.  The cube relation also "
        + "holds only between homologous points, and carries over to an "
        + "installation's operating point only when the system curve passes "
        + "through the origin — which one with a static lift does not.",
        unit: "W" },
    ],
    note: "Neither move is computed on this page, and the difference is "
      + "worth being precise about.  There is no valve knob: a throttle "
      + "raises ΣK, and although the classroom case declares a globe valve, "
      + "no knob "
      + "reaches its K — the panel steepens the system curve by shrinking D "
      + "or lengthening L instead, which moves the crossing the same way "
      + "through a different mechanism.  And this pump model has no speed "
      + "at all — W_shaft is shaft power, not rpm — so the affinity laws "
      + "above are stated and never evaluated.  Nothing you see on the plot "
      + "is an affinity-law prediction.  Be careful with the cube even away "
      + "from this page: it relates homologous points on the pump's own "
      + "curves, and it carries over to the installation's operating point "
      + "only when the system curve passes through the origin — all "
      + "friction, no static head.  With a static lift the crossing does "
      + "not slide along an affinity parabola, and the saving is smaller "
      + "than the cube suggests.  Still real; still smaller.",
  },
  {
    n: 5,
    title: "NPSH: the separate question that can stop the whole thing",
    body: "A good operating point is not enough, because cavitation is "
      + "decided somewhere else entirely — on the suction side, before the "
      + "impeller.  The NPSH available is how much head the liquid arrives "
      + "with above its own vapour pressure, and it falls as flow rises, "
      + "because the suction line's friction grows with flow.  The NPSH "
      + "required is the pump's own property, measured by its maker, and it "
      + "rises with flow over most of the range.  Read the datasheet's "
      + "number for what it is: the NPSH required is usually NPSH3, the "
      + "suction head at which the pump's total head has already fallen by "
      + "3 per cent in a test.  So at NPSH3 the pump is not on the edge of "
      + "cavitation — it is cavitating hard enough to lose head.  The first "
      + "bubbles appear earlier, at a higher suction head called incipient "
      + "cavitation, and between the two the pump can erode with no visible "
      + "loss of head at all.  That is why NPSH available greater than NPSH "
      + "required is a minimum, indicative condition, never the design "
      + "criterion: a pump is selected with a margin above NPSH required, "
      + "and how much margin depends on the liquid, the energy level of the "
      + "pump and the service — the manufacturer states it, and the "
      + "Hydraulic Institute's guideline on NPSH margin (ANSI/HI 9.6.1) is "
      + "the usual reference.  None of that is visible in a pump-versus-"
      + "system diagram, however good the crossing looks.",
    formula: String.raw`\begin{aligned}
\mathrm{NPSH}_a &= \frac{P_\mathrm{source} - P_\mathrm{vap}}{\rho\, g} + z_\mathrm{suction} - h_\mathrm{f,suction} && \text{(falls with } Q)\\
\mathrm{NPSH}_r &= \mathrm{NPSH}_3 && \text{(usually; rises with } Q)\\
\mathrm{NPSH}_i &> \mathrm{NPSH}_3 && \text{(the first bubbles appear before the head falls)}\\[4pt]
\text{minimum:}\quad \mathrm{NPSH}_a &> \mathrm{NPSH}_r, \qquad \text{selection:}\quad \mathrm{NPSH}_a \ge \mathrm{NPSH}_r + \Delta\mathrm{NPSH}_\mathrm{m}
\end{aligned}`,
    where: [
      { sym: "\\mathrm{NPSH}_a",
        means: "Net positive suction head available — how much "
        + "head the liquid arrives with above its own vapour pressure, "
        + "falling as flow rises.  Not computed on this page: the typed-efficiency pump "
        + "it draws publishes no NPSH and carries no suction geometry (the "
        + "pump unit's opt-in selection, Pump.cpp, the selection block, does compute it).", unit: "m" },
      { sym: "\\mathrm{NPSH}_r",
        means: "Net positive suction head required — the "
        + "pump's own property, measured by its maker, rising with flow over "
        + "most of the range.  Not computed, and could not be: it is measured "
        + "machine data, and this model carries no measured data of any "
        + "kind.", unit: "m" },
      { sym: "\\mathrm{NPSH}_3",
        means: "The suction head at which the pump's total head "
        + "has fallen by 3 per cent in a suction test at constant flow and "
        + "speed — the usual definition behind a datasheet's NPSH required.  "
        + "At this point the pump is already cavitating.", unit: "m" },
      { sym: "\\mathrm{NPSH}_i",
        means: "The incipient-cavitation NPSH: the suction head "
        + "at which the first vapour bubbles appear.  It lies above NPSH3, "
        + "often well above it, and is seldom on a datasheet.", unit: "m" },
      { sym: "\\Delta\\mathrm{NPSH}_\\mathrm{m}",
        means: "The NPSH margin a selection keeps above NPSH "
        + "required (sometimes stated as a ratio instead of a difference).  "
        + "Its size is the manufacturer's, or the Hydraulic Institute "
        + "guideline's for that service; this page gives no value.",
        unit: "m" },
      { sym: "P_\\mathrm{source}",
        means: "Absolute pressure on the liquid surface of the "
        + "vessel the pump draws from.  Not the pressure at the pump's "
        + "suction flange: that one already contains the static head and "
        + "the suction-line friction, so putting it here would count both "
        + "twice.  With a flange pressure the line reduces to "
        + "(P − P_vap)/(ρg) plus the velocity head.",
        unit: "Pa" },
      { sym: "P_\\mathrm{vap}",
        means: "The liquid's vapour pressure at the suction "
        + "temperature — the floor the suction pressure must stay above.",
        unit: "Pa" },
      { sym: "z_\\mathrm{suction}",
        means: "Static head of liquid above (or below) the "
        + "pump centreline on the suction side.", unit: "m" },
      { sym: "h_\\mathrm{f,suction}",
        means: "Friction head lost in the suction line "
        + "alone — which is why a long or throttled suction is the classic "
        + "way to cavitate a pump that is otherwise sized correctly.",
        unit: "m" },
    ],
    note: "This page computes none of this, and will not pretend "
      + "otherwise: this diagram's pump (typed efficiency) publishes no NPSH -- the pump unit's opt-in `selection` or `curve`, C441, does -- "
      + "the pump model carries no suction geometry, and it never checks its "
      + "inlet against the liquid's vapour pressure.  The lines above are a "
      + "question you have to answer somewhere else, with the pump's own "
      + "suction data and the margin its maker states.  This diagram "
      + "cannot fail you on it — which is exactly what makes it dangerous "
      + "to read on its own.",
  },
];

export const PUMP_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "not-a-manufacturer-curve",
    title: "The pump curve is a model, not a datasheet.",
    body: "Δp = η·W_shaft/Q is the constant-shaft-power characteristic of "
      + "Choupo's pump model. A real machine's H(Q) is measured on a test "
      + "rig and has its own shape; the two agree only in falling. Nothing "
      + "here is fitted to, or checked against, a tested curve.  The model "
      + "curve also diverges as Q → 0: a constant-power hyperbola has no "
      + "shut-off head, so its left end describes no machine at all.  Do "
      + "not select a pump from this diagram.",
  },
  {
    id: "no-npsh",
    title: "No NPSH and no cavitation check on this diagram's pump.",
    body: "Neither NPSH available nor NPSH required is computed or "
      + "published by this diagram's pump (the pump unit's opt-in selection, C441, does). The pump model has no suction geometry and "
      + "never compares its inlet pressure with the liquid's vapour "
      + "pressure. A crossing on this diagram is silent about whether the "
      + "pump can actually run there.",
  },
  {
    id: "constant-efficiency",
    title: "η is a declared constant, so there is no best-efficiency point.",
    body: "The case states one efficiency and the model uses it at every "
      + "flow. A real pump's efficiency is a curve that peaks at the BEP and "
      + "falls away either side, which is half of what makes a pump the "
      + "right or wrong choice for a duty. That curve does not exist here, "
      + "so neither does any efficiency-versus-flow reading.",
  },
  {
    id: "no-affinity-laws",
    title: "No speed and no impeller diameter, so the affinity laws are unreachable.",
    body: "The model's inputs are shaft power and efficiency; rotational "
      + "speed and impeller size appear nowhere. Q ∝ N, H ∝ N² and P ∝ N³ "
      + "are stated in the lesson as the reason variable speed beats "
      + "throttling, and are never evaluated by this page. Turning W_shaft "
      + "down is not the same experiment as slowing the pump.",
  },
  {
    id: "static-head-is-elevation-only",
    title: "The static head here is ρgΔz alone.",
    body: "The pipe model's static term is the elevation change. There is no "
      + "terminal-pressure-difference term, so an installation pumping into "
      + "a vessel held above or below the suction pressure has a static head "
      + "this system curve does not contain. Suction and discharge vessel "
      + "pressures are not part of the model.",
  },
  {
    id: "no-valve-knob",
    title: "Throttling is emulated, not actuated.",
    body: "A throttle raises ΣK. The case declares its fittings — elbows and "
      + "a globe valve — but no knob reaches their K, so the panel steepens "
      + "the system curve by shrinking the diameter or lengthening the pipe "
      + "instead. The crossing moves the same way; the mechanism on the "
      + "screen is not the mechanism in the plant.",
  },
  {
    id: "fixed-sweep-window",
    title: "The swept flow window is fixed, and the view never extrapolates.",
    body: "The witness's outerDict declares its flow range as a list, which "
      + "the scalar-override channel the knobs ride cannot rewrite (v1). "
      + "Push the knobs far enough and the crossing leaves the window: the "
      + "tool then says there is no crossing inside it rather than "
      + "extrapolating one.",
  },
  {
    id: "steady-incompressible-liquid",
    title: "Steady state, single-phase, incompressible liquid.",
    body: "Both curves are families of converged steady solves. Start-up, "
      + "valve slam, water hammer, surge and any transient at all are "
      + "outside this picture, and so is a compressible or two-phase "
      + "suction — the pump model's own closed form assumes an "
      + "incompressible liquid.",
  },
];

// ---- the quiz (C158) ---------------------------------------------------------

export const PUMP_QUIZ: readonly QuizQuestion[] = [
  {
    id: "who-sets-flow", steps: [1],
    q: "The same pump is installed on two different pipe runs.  What "
      + "happens to the flow?",
    options: [
      "It is the same, because the pump sets the flow",
      "It differs: the flow is where the pump curve and the system curve "
        + "cross, so the pipework takes part in deciding it",
      "It differs only if the pump is replaced",
      "It is set by the suction pressure alone",
    ],
    correct: 1,
    feedback: "A pump is not a flow meter with a motor attached: the flow "
      + "is decided by two curves at once, what the pipework demands and "
      + "what the machine delivers, and the operating point is their "
      + "crossing (step 1).",
  },
  {
    id: "system-curve", steps: [2],
    q: "Which part of the system curve stays when the flow is stopped "
      + "entirely?",
    options: [
      "The friction head in the pipe wall",
      "The minor losses in the valves",
      "The static head, the elevation lift that does not care how fast you "
        + "push",
    ],
    correct: 2,
    feedback: "The static head is flat in Q, while the friction head and "
      + "the fitting losses grow roughly as Q squared because they are "
      + "driven by the velocity head (step 2).",
  },
  {
    id: "throttle", steps: [4],
    q: "A valve is closed to throttle the flow.  What happens to the "
      + "operating point and to the head the valve takes?",
    options: [
      "The pump curve shifts up, and the head is recovered",
      "The operating point moves right to a higher flow",
      "The system curve steepens, the flow falls and the head the valve "
        + "eats is destroyed as heat while you still pay the pump for it",
      "Nothing changes, because the pump sets the flow",
    ],
    correct: 2,
    feedback: "Throttling raises the sum of K, so the system curve "
      + "steepens and the crossing slides to a lower flow at a higher "
      + "pressure (step 4).  Changing speed instead moves the pump curve "
      + "and avoids producing the head that a throttle only destroys.",
  },
  {
    id: "npsh", steps: [5],
    q: "The operating point looks good on the pump and system diagram.  "
      + "Does that mean the pump will not cavitate?",
    options: [
      "Yes: a crossing in the pump's useful range rules cavitation out",
      "Yes, if the efficiency is high",
      "No: cavitation is decided on the suction side by NPSH available "
        + "against NPSH required, which the diagram does not show",
    ],
    correct: 2,
    feedback: "Cavitation depends on how much head the liquid arrives with "
      + "above its vapour pressure, which falls as flow rises, against "
      + "the pump's own requirement (step 5).  NPSH required is usually "
      + "NPSH3, already a 3 per cent head loss, so a margin is needed.",
  },
];
