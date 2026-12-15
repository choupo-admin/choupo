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
  The chapter "Centrifugal pump in its system" as DATA (C535, the handbook
  form: docs/design/c535-handbook-chapter.md).  One step per quantity or
  method, titled by it; the page (PumpSystemTool.tsx) sets the worked
  examples beside the step that defines their quantity.

  Every relation is written AS THE ENGINE EVALUATES IT, read in the source
  before it was written here:

    * `src/unitOperations/hydraulics/Pipe.cpp`, the single-phase branch:
      dP = f (L/D) rho v^2/2 + sumK rho v^2/2 + rho g dz, P_out = P_in - dP,
      the outlet temperature held; rho and mu from the liquid-property door
      at the pipe's inlet state; f from the registered friction family
      (`hydraulics/friction/FrictionFactorCorrelation.cpp`; the witness
      declares Churchill); the band 2300 <= Re < 4000 announced.
    * `src/unitOperations/rotating/Pump.cpp`: the typed-efficiency pump,
      dP = eta W_shaft / Q with eta a declared constant (the pump of the
      figure); the pump on a declared `curve` (H, eta and NPSHr read off the
      case's record, linear between its rows, refused outside them, with no
      speed and no viscosity correction); the NPSH available of
      `PumpSelection.H` (inlet stream pressure, Raoult bubble pressure,
      declared static head, inlet velocity and suction-line loss) and the
      minimum max(1.25 NPSH3, NPSH3 + 0.6 m).

  Where the textbook relation differs (the terminal-pressure term of the
  system curve, a measured characteristic with a finite shut-off head, an
  NPSH available that falls with flow, the affinity laws) the step gives
  both and names them.  The affinity laws are stated and evaluated nowhere:
  the engine's pump has no speed variable.
\*---------------------------------------------------------------------------*/

import type { LessonStep, SymbolGloss } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";
export type { LessonStep, SymbolGloss };

/** The chapter's opening paragraph: its summary. */
export const PUMP_OPENING = "A centrifugal pump delivers the flow at which the pressure rise it produces "
  + "equals the pressure difference the piping system requires.  The system requirement is the sum of a "
  + "static term, independent of flow, and of friction in the pipe and its fittings, which grows close to "
  + "the square of the flow: \\(\\Delta p_\\mathrm{sys} = \\rho g\\,\\Delta z + (fL/D + \\sum K)\\,\\rho v^2/2\\).  "
  + "The pump's rise falls as the flow increases.  The intersection of the two curves is the operating "
  + "point; the head there, \\(H = \\Delta p/(\\rho g)\\), the efficiency and the shaft power are read at "
  + "that flow, and the net positive suction head available at the pump inlet is compared with the head "
  + "the pump requires.  The flow is changed by moving one of the curves: a valve steepens the system "
  + "curve, a change of speed displaces the pump curve.  The figure below is an engine run: water at "
  + "25 °C through a pump of fixed shaft power and efficiency and a steel line with two elbows, a globe "
  + "valve and a static rise, solved at thirteen feed flows.";

export const PUMP_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Pump and system characteristics",
    body: "The figure plots two pressure differences against the feed flow \\(F\\).  The falling curve is the "
      + "pressure rise \\(\\Delta p_\\mathrm{pump}\\) the pump unit reports; the rising curve is the pressure "
      + "drop \\(\\Delta p_\\mathrm{sys}\\) the pipe unit reports for the same flow.  Each of the thirteen "
      + "points is a complete converged solution of the two units in series at an imposed feed flow.  The "
      + "abscissa is in kmol/h and the ordinate in bar, conversions of the engine's kmol/s and Pa.  A "
      + "pressure difference is expressed as a head by dividing by \\(\\rho g\\); the engine reports the "
      + "pump's head with the liquid density at the pump inlet and \\(g\\) = 9.80665 m/s².  The volumetric "
      + "flow follows from the molar flow, the molar mass and the same density.",
    formula: String.raw`H = \frac{\Delta p}{\rho\, g} \qquad\qquad Q = \frac{F\, M}{\rho}`,
    where: [
      { sym: "H", means: "Head: a pressure difference expressed as a height of the liquid pumped.", unit: "m" },
      { sym: "\\Delta p", means: "Pressure difference: the rise across the pump "
        + "(\\(\\Delta p_\\mathrm{pump}\\)) or the drop across the line (\\(\\Delta p_\\mathrm{sys}\\)).",
        unit: "Pa" },
      { sym: "\\rho", means: "Liquid density.  Both units take it from the engine's liquid-property "
        + "methods, each at its own inlet temperature and pressure; for pure water the method is the "
        + "IAPWS-95 reference equation.  It is constant through a unit (incompressible liquid).",
        unit: "kg/m³" },
      { sym: "g", means: "Standard acceleration of gravity, 9.80665.", unit: "m/s²" },
      { sym: "Q", means: "Volumetric flow of liquid.", unit: "m³/s" },
      { sym: "F", means: "Molar flow of the feed, the variable the sweep imposes.", unit: "kmol/s" },
      { sym: "M", means: "Molar mass of the liquid (mole-fraction average for a mixture).",
        unit: "kg/kmol" },
    ],
    note: "The pump of the figure is the engine's pump with a typed efficiency and a declared shaft power.  "
      + "Its curve is the relation of that model, given under Pump characteristic, and it is drawn as such: "
      + "it is the characteristic of no manufactured pump.  When a run specifies the pump by its discharge "
      + "pressure or its pressure rise, the pump column is constant across the sweep; the figure then draws "
      + "it grey and dashed, as a specification and not a characteristic.",
  },
  {
    n: 2,
    title: "System curve",
    body: "The system curve is the pressure difference the line requires as a function of flow.  The pipe "
      + "unit evaluates the mechanical-energy balance of an incompressible liquid in a pipe of constant "
      + "diameter as three terms: distributed friction by the Darcy-Weisbach equation, the losses of the "
      + "fittings as multiples of the velocity head, and the static term of the elevation change.  The "
      + "outlet pressure is the inlet pressure less their sum, and the outlet temperature is the inlet "
      + "temperature.  The static term does not depend on the flow and is the intercept of the curve at "
      + "zero flow; the other two are proportional to the velocity head \\(\\rho v^2/2\\).",
    formula: String.raw`\begin{aligned}
\Delta p_\mathrm{sys} &= f\,\frac{L}{D}\,\frac{\rho v^2}{2} + \sum K\,\frac{\rho v^2}{2} + \rho\, g\, \Delta z\\[4pt]
v &= \frac{Q}{A}
\end{aligned}`,
    where: [
      { sym: "\\Delta p_\\mathrm{sys}", means: "Pressure drop from the inlet to the outlet of the line "
        + "(the pipe unit's deltaP).", unit: "Pa" },
      { sym: "f", means: "Darcy {@friction-factor|friction factor} (four times the Fanning factor).", unit: "dimensionless" },
      { sym: "L", means: "Length of straight pipe.", unit: "m" },
      { sym: "D", means: "Internal diameter.", unit: "m" },
      { sym: "v", means: "Mean velocity in the pipe.", unit: "m/s" },
      { sym: "\\sum K", means: "Sum of the loss coefficients of the declared fittings, each multiplied "
        + "by its count.", unit: "dimensionless" },
      { sym: "\\Delta z", means: "Elevation of the outlet above the inlet.", unit: "m" },
      { sym: "A", means: "Internal cross-section of the pipe, πD²/4.", unit: "m²" },
    ],
    note: "The engine differs from the general textbook form in three respects.  (1) The textbook static "
      + "term is \\(\\rho g\\,\\Delta z + (p_2 - p_1)\\), with \\(p_1\\) and \\(p_2\\) the pressures of the "
      + "suction and the delivery vessels; the pipe unit carries the elevation only, so a line discharging "
      + "into a vessel at another pressure has a static term this curve lacks.  (2) The textbook balance "
      + "includes the change of velocity head between the two ends; the pipe has one diameter and the term "
      + "is zero.  (3) Friction dissipates mechanical energy as heat in the liquid; the pipe unit holds the "
      + "temperature.  The head loss the pipe reports (head_loss_m) is the friction and fittings terms "
      + "divided by \\(\\rho g\\), without the elevation.  The balance of a line without a pump is the subject of the chapter Line.",
  },
  {
    n: 3,
    title: "Friction factor and fittings",
    body: "The friction factor is a function of the {@reynolds-number|Reynolds number} and the relative roughness.  The pipe "
      + "unit takes it from the correlation the case declares; the case of the figure declares Churchill's, "
      + "one explicit expression for every Reynolds number and roughness, which contains the laminar law "
      + "\\(f = 64/\\mathrm{Re}\\) as its limit at low Reynolds number and a turbulent rough-pipe form at "
      + "high.  In turbulent flow \\(f\\) decreases slowly as the flow increases, so the distributed "
      + "friction grows with an exponent somewhat below 2, while the fittings term, whose coefficients are "
      + "constants, is proportional to \\(\\rho v^2\\).  The viscosity comes from the case's property "
      + "dictionary; a pipe without a liquid viscosity is refused, because the Reynolds number needs it.",
    formula: String.raw`\begin{aligned}
\mathrm{Re} &= \frac{\rho\, v\, D}{\mu}\\[4pt]
f &= 8\left[\left(\frac{8}{\mathrm{Re}}\right)^{12} + \frac{1}{(a + b)^{3/2}}\right]^{1/12}\\[4pt]
a &= \left\{-2.457\,\ln\!\left[\left(\frac{7}{\mathrm{Re}}\right)^{0.9} + 0.27\,\frac{\varepsilon}{D}\right]\right\}^{16},
\qquad b = \left(\frac{37530}{\mathrm{Re}}\right)^{16}
\end{aligned}`,
    where: [
      { sym: "\\mathrm{Re}", means: "Reynolds number of the pipe flow.", unit: "dimensionless" },
      { sym: "\\mu", means: "Dynamic viscosity of the liquid at the pipe inlet state.", unit: "Pa·s" },
      { sym: "a", means: "Turbulent group of Churchill's expression.", unit: "dimensionless" },
      { sym: "b", means: "Transition group of Churchill's expression.", unit: "dimensionless" },
      { sym: "\\varepsilon", means: "Absolute roughness of the pipe wall, declared with the geometry.",
        unit: "m" },
    ],
    note: "The engine classifies the flow as laminar below Re = 2300 and turbulent from 4000.  Between "
      + "the two the regime is not set by the Reynolds number, and the run announces that the friction "
      + "factor there is Churchill's interpolation between the two laws and not a prediction.  A fitting "
      + "enters as a declared constant \\(K\\); the engine applies no dependence of \\(K\\) on the Reynolds "
      + "number or on the size of the fitting, and uses no equivalent length.  A handbook that tabulates "
      + "fittings as equivalent lengths \\(L_e\\) states the same loss as \\(K = f L_e/D\\).",
  },
  {
    n: 4,
    title: "Pump characteristic: head, efficiency and power",
    body: "A centrifugal pump at constant speed has a characteristic: its head, its efficiency and its "
      + "shaft power as functions of flow, measured on a test stand.  The head is largest at or near zero "
      + "flow (shut-off) and falls as the flow increases; the efficiency rises from zero to a maximum at "
      + "the best-efficiency point and falls beyond it.  The hydraulic power is the product of the pressure "
      + "rise and the volumetric flow, and the efficiency is its ratio to the shaft power.  The engine's "
      + "pump evaluates this relation in one of two ways.  With a typed efficiency and a declared shaft "
      + "power (the pump of the figure) the pressure rise is \\(\\eta W/Q\\) with \\(\\eta\\) constant: a "
      + "hyperbola in the flow.  On a declared curve the engine reads \\(H\\), \\(\\eta\\) and the net "
      + "positive suction head required off the case's record at the flow the feed carries, linearly "
      + "between the rows of the record, and the pressure rise and the shaft power are results.",
    formula: String.raw`\begin{aligned}
P_h &= \Delta p_\mathrm{pump}\, Q, \qquad \eta = \frac{P_h}{W}\\[4pt]
\text{typed efficiency:}\quad \Delta p_\mathrm{pump} &= \frac{\eta\, W}{Q}\\[4pt]
\text{declared curve:}\quad \Delta p_\mathrm{pump} &= \rho\, g\, H(Q), \qquad W = \frac{Q\, \Delta p_\mathrm{pump}}{\eta(Q)}
\end{aligned}`,
    where: [
      { sym: "P_h", means: "Hydraulic power: the part of the shaft power delivered to the liquid as "
        + "pressure (the pump unit's W_hydraulic).", unit: "W" },
      { sym: "\\Delta p_\\mathrm{pump}", means: "Pressure rise across the pump (the pump unit's dP).",
        unit: "Pa" },
      { sym: "\\eta", means: "Pump efficiency.  A declared constant on the typed path; read off the "
        + "record on a declared curve.", unit: "dimensionless" },
      { sym: "W", means: "Shaft power.  Declared (W_shaft) or a result, according to the specification.",
        unit: "W" },
    ],
    note: "Differences from a measured characteristic.  The typed-efficiency relation has no shut-off "
      + "head (it diverges as the flow tends to zero), no best-efficiency point and no dependence on "
      + "speed or impeller diameter; it is the curve of constant hydraulic power \\(\\eta W\\).  On a "
      + "declared curve the engine uses the head in metres as read: it applies no correction for speed, "
      + "impeller trim or viscosity, and it refuses a flow outside the rows of the record.  On either "
      + "path the discharge temperature is the one at which the stream enthalpy has risen by the whole "
      + "shaft work per mole, so the loss \\((1-\\eta)W\\) appears as a temperature rise of the liquid.  A "
      + "third path estimates the best-efficiency value of \\(\\eta\\) from the duty and a declared speed "
      + "by a published statistical correlation; it is not used in this chapter.",
  },
  {
    n: 5,
    title: "Operating point",
    body: "The pump and the line carry the same flow, and the pressure the pump adds is the pressure the "
      + "line removes.  The operating point is the flow \\(Q^*\\) at which the two characteristics are "
      + "equal.  A pump curve that falls monotonically and a system curve that rises monotonically "
      + "intersect once at most.  A measured head curve that rises near shut-off, or a flat system curve, "
      + "can give two intersections; an intersection is stable when the system curve is the steeper of "
      + "the two there (the slope of \\(\\Delta p_\\mathrm{sys}\\) against \\(Q\\) exceeds that of "
      + "\\(\\Delta p_\\mathrm{pump}\\)), so that an excess of flow leaves the pump short of the pressure "
      + "the line requires.",
    formula: String.raw`\Delta p_\mathrm{pump}(Q^*) = \Delta p_\mathrm{sys}(Q^*)`,
    where: [
      { sym: "Q^*", means: "Volumetric flow at the operating point.  The figure reports the "
        + "corresponding molar flow \\(F^*\\) in kmol/h.", unit: "m³/s" },
    ],
    note: "The engine does not solve this equation in the case of the figure.  The flowsheet is a feed of "
      + "declared flow, the pump and the pipe in sequence; at each flow the pump adds its rise and the "
      + "pipe subtracts its drop, and the delivered pressure equals the feed pressure only at the "
      + "operating point.  The run sweeps the feed flow and reports both differences, and this page "
      + "locates the change of sign of their difference and interpolates linearly between the two "
      + "bracketing flows.  The interpolated point is the page's; every plotted point is the engine's.  "
      + "The typed-efficiency curve is monotonic, so the figure shows one intersection or none inside the "
      + "swept flows, and it is never extrapolated.",
  },
  {
    n: 6,
    title: "Net positive suction head",
    body: "The net positive suction head available, \\(\\mathrm{NPSH}_a\\), is the total head of the "
      + "liquid at the pump inlet above the head of its {@vapour-pressure|vapour pressure}.  The pump requires a minimum of "
      + "it: \\(\\mathrm{NPSH}_3\\) is the value at which, in a suction test at constant flow and speed, "
      + "the head has fallen by 3 % through cavitation.  Vapour forms at a higher value than "
      + "\\(\\mathrm{NPSH}_3\\), so a pump is selected with a margin above it.  The engine forms "
      + "\\(\\mathrm{NPSH}_a\\) for a pump on a declared curve (or with a selection block) from the inlet "
      + "stream and three declared suction quantities, reads \\(\\mathrm{NPSH}_3\\) off the record, and "
      + "reports whether the available head reaches the larger of 1.25 \\(\\mathrm{NPSH}_3\\) and "
      + "\\(\\mathrm{NPSH}_3\\) + 0.6 m.",
    formula: String.raw`\begin{aligned}
\mathrm{NPSH}_a &= \frac{p_\mathrm{in} - p_v}{\rho\, g} + z_e + \frac{c_e^2}{2 g} - H_{v,s}\\[4pt]
p_v &= \sum_i x_i\, p^\mathrm{sat}_i(T_\mathrm{in})\\[4pt]
\mathrm{NPSH}_a &\ge \max\left(1.25\,\mathrm{NPSH}_3,\ \mathrm{NPSH}_3 + 0.6\ \text{m}\right)
\end{aligned}`,
    where: [
      { sym: "\\mathrm{NPSH}_a", means: "Net positive suction head available (the pump unit's npsha_m).",
        unit: "m" },
      { sym: "p_\\mathrm{in}", means: "Absolute pressure of the pump's inlet stream.  With a declared "
        + "static head and line loss it is the pressure on the liquid surface of the suction vessel.",
        unit: "Pa" },
      { sym: "p_v", means: "Vapour pressure of the liquid at the inlet temperature (p_vapour): the "
        + "mole-fraction sum of the pure-component saturation pressures, an estimate for a non-ideal "
        + "mixture.", unit: "Pa" },
      { sym: "z_e", means: "Static head of the liquid surface above the pump axis (staticHead); "
        + "negative for a suction lift.  Zero when the case declares none.", unit: "m" },
      { sym: "c_e", means: "Velocity at the inlet reference section (inletVelocity).  Zero when the "
        + "case declares none.", unit: "m/s" },
      { sym: "H_{v,s}", means: "Head lost in the suction line (lineLoss).  A declared number; zero "
        + "when the case declares none.", unit: "m" },
      { sym: "x_i", means: "Mole fraction of component i in the liquid.", unit: "dimensionless" },
      { sym: "p^\\mathrm{sat}_i", means: "Saturation pressure of pure component i.", unit: "Pa" },
      { sym: "T_\\mathrm{in}", means: "Temperature of the inlet stream.", unit: "K" },
      { sym: "\\mathrm{NPSH}_3", means: "Net positive suction head at which the head has fallen by 3 % "
        + "(npsh3_m); the usual meaning of the NPSH required of a data sheet.", unit: "m" },
    ],
    note: "In an installation the loss in the suction line grows with the flow, so \\(\\mathrm{NPSH}_a\\) "
      + "falls as the flow increases while \\(\\mathrm{NPSH}_3\\) rises, and the two are compared at the "
      + "largest flow of the service.  In the engine \\(H_{v,s}\\) is a declared constant: "
      + "\\(\\mathrm{NPSH}_a\\) varies with the flow only if the case changes it, and the suction line is "
      + "not computed by a pipe unit.  The margin rule above is the minimum the engine's source gives; "
      + "the Hydraulic Institute guideline on NPSH margin states margins by service and energy level.  "
      + "The typed-efficiency pump of the figure reports no NPSH quantity: an intersection on the figure "
      + "says nothing about cavitation.",
  },
  {
    n: 7,
    title: "Flow control: throttling and speed",
    body: "The flow of an installed pump is changed by moving one of the two curves.  A throttling "
      + "valve in the delivery line adds a loss coefficient \\(K_v\\) to \\(\\sum K\\): the system curve "
      + "steepens about its static intercept and the operating point moves to a smaller flow and a larger "
      + "pressure rise.  The pressure the valve takes is dissipated; the corresponding power is produced "
      + "by the pump and paid at its efficiency.  A change of rotational speed displaces the pump curve "
      + "instead.  Between homologous points of the same pump the affinity laws hold: the flow varies as "
      + "the speed, the head as its square and the shaft power as its cube, at equal efficiency.",
    formula: String.raw`\begin{aligned}
\text{throttling:}\quad \Delta p_v &= K_v\,\frac{\rho v^2}{2}, \qquad P_v = \Delta p_v\, Q\\[4pt]
\text{affinity:}\quad \frac{Q_2}{Q_1} &= \frac{N_2}{N_1}, \qquad \frac{H_2}{H_1} = \left(\frac{N_2}{N_1}\right)^{2}, \qquad \frac{W_2}{W_1} = \left(\frac{N_2}{N_1}\right)^{3}
\end{aligned}`,
    where: [
      { sym: "\\Delta p_v", means: "Pressure drop across the throttling valve.", unit: "Pa" },
      { sym: "K_v", means: "Loss coefficient of the valve at its opening.", unit: "dimensionless" },
      { sym: "P_v", means: "Power dissipated in the valve.", unit: "W" },
      { sym: "N", means: "Rotational speed; subscripts 1 and 2 denote two speeds of the same pump.",
        unit: "1/s" },
    ],
    note: "The engine evaluates neither a valve opening nor a speed in this chapter's runs.  The fitting "
      + "coefficients of the line are declared in a list the controls of the figure do not reach; the "
      + "length and diameter controls steepen the system curve through the distributed term, which moves "
      + "the intersection in the same direction as a valve.  The pump unit has no speed variable: the "
      + "shaft-power control changes the hydraulic power of the model, which is a different change from "
      + "a change of speed, and a declared curve is used at the speed of its record.  The affinity laws "
      + "are therefore the textbook's, stated here and evaluated nowhere on this page.  They relate "
      + "points on the pump's own curves; the operating point of an installation follows them only when "
      + "the system curve passes through the origin.  With a static head the flow falls faster than the "
      + "speed and the power saving is smaller than the cube.",
  },
];

export const PUMP_LIMITS: readonly { id: string; title: string; body: string }[] = [
  {
    id: "not-a-manufacturer-curve",
    title: "The pump curve of the figure is the constant-power relation of the model.",
    body: "Δp = η·W_shaft/Q with a declared constant η.  A measured H(Q) has a finite shut-off head and "
      + "its own shape; the two share only the falling trend, and the model curve diverges as Q tends to "
      + "zero.  The figure is not a basis for selecting a pump.",
  },
  {
    id: "illustrative-curve",
    title: "The curve record of Examples 4 and 6 is illustrative.",
    body: "The record of case steady/rotating/pump04_manufacturer_curve was constructed for that "
      + "tutorial with the shape of a small single-stage radial pump; its provenance says so and the run "
      + "prints it.  It is the curve of no manufactured pump.",
  },
  {
    id: "no-npsh",
    title: "NPSH is computed for the pump on a declared curve only.",
    body: "The typed-efficiency pump of the figure reports neither the NPSH available nor a required "
      + "value.  The NPSH available of Example 6 uses a declared suction-line loss, constant with flow, "
      + "and a vapour pressure by {@raoult-law|Raoult's law}.",
  },
  {
    id: "constant-efficiency",
    title: "The efficiency of the figure's pump is one declared value.",
    body: "It is applied at every flow.  The efficiency of a real pump is a curve with a maximum at the "
      + "best-efficiency point; that curve appears in this chapter only through the record of Example 4.",
  },
  {
    id: "no-affinity-laws",
    title: "The affinity laws are stated and not evaluated.",
    body: "The pump unit takes a shaft power and an efficiency, or a curve at the speed of its record.  "
      + "Rotational speed and impeller diameter are not variables of the model, and a curve is not "
      + "rescaled to another speed.",
  },
  {
    id: "static-head-is-elevation-only",
    title: "The static term of the system curve is ρgΔz.",
    body: "The pipe unit carries the elevation change and no difference of pressure between the suction "
      + "and the delivery vessels.",
  },
  {
    id: "no-valve-knob",
    title: "Throttling is represented by length and diameter.",
    body: "The case declares two elbows and a globe valve as fittings; their coefficients are fixed in "
      + "this page.  The length and diameter controls steepen the system curve through the distributed "
      + "friction term.",
  },
  {
    id: "fixed-sweep-window",
    title: "The swept flows are fixed.",
    body: "The case sweeps thirteen feed flows between two declared ends, which the controls of the "
      + "figure do not change.  When the intersection lies outside them the figure reports that there is "
      + "none inside the swept flows; it is never extrapolated.",
  },
  {
    id: "steady-incompressible-liquid",
    title: "Steady state, single-phase incompressible liquid, Newtonian.",
    body: "Start-up, water hammer and surge are outside both units' models, and so is a two-phase or "
      + "vapour suction: the pump refuses an inlet that is not a liquid.",
  },
];

// ---- the problems (the page's questions, optional, at the end) --------------

export const PUMP_QUIZ: readonly QuizQuestion[] = [
  {
    id: "who-sets-flow", steps: [5],
    q: "The same pump, at the same speed, is installed on two lines of different length.  How do the two "
      + "flows compare?",
    options: [
      "They are equal, because the flow is a property of the pump",
      "They differ: each is the flow at which the pump curve and that line's system curve intersect",
      "They differ only if the impeller is changed",
      "Both are fixed by the suction pressure alone",
    ],
    correct: 1,
    feedback: "The operating point is the intersection of the pump curve with the system curve "
      + "(Operating point).  A longer line has a steeper system curve and a smaller flow.",
  },
  {
    id: "system-curve", steps: [2],
    q: "Which term of the system curve remains at zero flow?",
    options: [
      "The distributed friction in the pipe",
      "The losses of the fittings",
      "The static term of the elevation change",
    ],
    correct: 2,
    feedback: "The static term ρgΔz is independent of flow; the friction and fittings terms are "
      + "proportional to the velocity head and vanish with it (System curve).",
  },
  {
    id: "throttle", steps: [7],
    q: "A valve in the delivery line is partly closed.  What happens to the operating point and to the "
      + "pressure the valve takes?",
    options: [
      "The pump curve rises and the pressure is recovered downstream",
      "The operating point moves to a larger flow",
      "The system curve steepens, the flow falls, and the pressure the valve takes is dissipated at the "
        + "pump's expense",
      "Nothing changes",
    ],
    correct: 2,
    feedback: "Throttling adds to ΣK: the system curve steepens about its static intercept and the "
      + "intersection moves to a smaller flow at a larger pressure rise (Flow control: throttling and "
      + "speed).",
  },
  {
    id: "npsh", steps: [6],
    q: "The operating point lies in the useful range of the pump curve.  Does this exclude cavitation?",
    options: [
      "Yes: an intersection in the useful range excludes it",
      "Yes, when the efficiency is high",
      "No: cavitation is decided at the suction, by the NPSH available against the NPSH required with "
        + "its margin",
    ],
    correct: 2,
    feedback: "The pump-and-system diagram carries no suction quantity.  The NPSH available is compared "
      + "with NPSH3, which already corresponds to a 3 % loss of head, plus a margin (Net positive suction "
      + "head).",
  },
];
