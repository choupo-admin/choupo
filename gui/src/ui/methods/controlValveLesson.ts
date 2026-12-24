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
  controlValveLesson -- the control-valve chapter as DATA (C509; a handbook
  chapter since C535, docs/design/c535-handbook-chapter.md).  Pinned by
  tests/controlValve.test.ts.

  One step per quantity or method, titled by it: the pressure balance of a
  pumped line, the flow coefficient and the sizing equation, the inherent
  characteristics, the authority, the installed characteristic, the valve
  gain, rangeability, choked flow and cavitation, the fail position.  Each
  relation is stated as the engine or the page evaluates it; the engine
  statements the text relies on are CV_CITES (a file and a fragment of it,
  never a line number), held to the source by the test.

  SOURCES.  One, read: the Control Valve Handbook, 6th ed. (Emerson 2023),
  entry "control-valve" of lessonReferences.json.  Read 2026-12-05 (task
  11): the definitions (inherent at a constant drop, installed,
  rangeability, linear and equal percentage, the last two from ISA 51.1),
  the installed gain and the 4:1 band of loop gain (section 2.1.4), the
  advice on the choice of characteristic (sections 5.4.1-5.4.2).  Read
  2026-12-06 for the handbook form (downloaded again from the entry's URL;
  pp. 110-114 as text, p. 113 as the page image because its equations are
  figures): the validity of the standard sizing method (p. 109-110), the
  Equation Constants table (N1, p. 111), F_P = 1 and F_LP = F_L with no
  attached fittings (p. 112), F_F, the choked drop, the sizing drop as the
  lesser of the two, the cavitating-or-flashing note and the liquid sizing
  equation (p. 113).  It does NOT carry: the word authority (it says the
  share of the drop left at the valve), the formulas f = R^(x-1) and
  f = sqrt(x) (the shapes are named there, the formulas are the page's),
  the installed-flow formula (the page's own algebra, four lines, printed),
  or the two plant practices of the rangeability section, stated with no
  author.  The cavitation index and the vena-contracta test of the regime
  are letdown.ts's, whose own header names where they were read.

  NOTHING IS QUOTED, and no standard is cited by number in the prose.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

/** One citation of the engine: the file must hold the fragment. */
export interface CvCite { readonly file: string; readonly contains: string }

const PUMP = "src/unitOperations/rotating/Pump.cpp";
const PIPE = "src/unitOperations/hydraulics/Pipe.cpp";
const VALVE = "src/unitOperations/valve/Valve.H";

/** The engine statements the sections rely on (a fragment, never a line number). */
export const CV_CITES: Readonly<Record<string, CvCite>> = {
  pumpOneSpec: { file: PUMP, contains: "Pump: specify EXACTLY ONE of 'W_shaft', 'P_out', or 'dP' in " },
  pumpConstantPower: { file: PUMP, contains: "dP = (Q_vol > 0.0) ? (eta * W_shaft / Q_vol) : 0.0;" },
  pumpHead: { file: PUMP, contains: "const scalar head_m = dP / (rho * 9.80665);" },
  pipeVelocityHead: { file: PIPE, contains: "const scalar velHead     = 0.5 * rho * v * v;" },
  pipeFriction: { file: PIPE, contains: "const scalar dP_friction = f * (L / D) * velHead;" },
  pipeFittings: { file: PIPE, contains: "const scalar dP_fittings = sumK * velHead;" },
  pipeElevation: { file: PIPE, contains: "const scalar dP_elevation = rho * g_standard * dz;" },
  pipeSum: { file: PIPE, contains: "const scalar dP = dP_friction + dP_fittings + dP_elevation;" },
  valveOnlyPressure: { file: VALVE, contains: "The ONLY operation parameter is the downstream pressure:" },
  valveIsenthalpic: { file: VALVE, contains: "H_out(T_out, P_out)  =  H_in(T_feed)" },
};

/** The chapter's first paragraph: its summary (the one number follows it on the page, live). */
export const CV_OPENING = "A control valve is a variable resistance in series with the line it "
  + "serves.  Its capacity at a given travel is stated by the flow coefficient, which relates the "
  + "flow of a liquid to the square root of the pressure drop across the valve; its inherent "
  + "characteristic is the variation of that coefficient with travel at a constant pressure drop.  "
  + "In service the drop is not constant: the pump's pressure rise, less the static head, is shared "
  + "between the line and the valve, and the line's share grows with the square of the flow.  The "
  + "fraction of the shared pressure taken by the wide-open valve at the rated flow is the "
  + "authority \\(a\\).  With the capacity fraction \\(f\\) of the inherent characteristic, the "
  + "installed flow relative to the wide-open flow is \\(q = f/\\sqrt{a + (1-a)f^2}\\); its slope "
  + "against the travel is the valve's contribution to the loop gain, and the ratio of the largest "
  + "to the smallest slope over the working travel measures how far one controller tuning serves "
  + "the whole range.  The figure below is the pressure balance of one pumped line: the pump and "
  + "the pipe are solved by the engine over a sweep of the flow, and the valve takes the difference.";

export type FailAction = "open" | "closed" | "inPlace";

export interface FailService {
  id: string;
  service: string;
  /** What the valve does to the plant, in a sentence. */
  role: string;
  /** What happens on each fail action, authored. */
  consequence: Readonly<Record<FailAction, string>>;
  /** Why the safe direction is not one word. */
  pull: string;
  /** The EduTool that holds the numbers which decide it. */
  tool: "overpressure" | "process-safety";
  toolLabel: string;
}

/** The six services of the fail-position section.  AUTHORED text: the page
 *  says it is not computed and not engine-checked. */
export const FAIL_SERVICES: readonly FailService[] = [
  {
    id: "jacket-steam", service: "Steam to a reactor jacket",
    role: "Heats a batch reactor whose reaction needs heat to start.",
    consequence: {
      open: "The jacket stays hot. If the reaction has already started and gives heat, the jacket adds to it.",
      closed: "The jacket cools. An endothermic reaction slows and stops; the batch cools toward the surroundings.",
      inPlace: "The heat input stays at its last value while the reactor drifts.",
    },
    pull: "Closed is the usual safe side for a reaction that releases heat. A product that solidifies when it cools reverses the choice.",
    tool: "process-safety", toolLabel: "Process safety",
  },
  {
    id: "reactor-cooling", service: "Cooling water to a reactor",
    role: "Removes the heat of an exothermic reaction.",
    consequence: {
      open: "The reactor overcools. A reaction that needs a minimum temperature slows down, and its reagent can accumulate unreacted.",
      closed: "Cooling is lost while the reaction still releases heat; the temperature climbs at the adiabatic rate until something else stops it.",
      inPlace: "The cooling stays at its last value; the heat release may rise or fall away from it.",
    },
    pull: "Open is the usual safe side against runaway. A reagent that accumulates in a cold reactor and then reacts at once pulls the other way.",
    tool: "process-safety", toolLabel: "Process safety",
  },
  {
    id: "fuel-gas", service: "Fuel gas to a fired heater",
    role: "Sets the burner duty of a furnace heating a process stream.",
    consequence: {
      open: "The burner keeps firing at full supply. With the process flow lost, the tubes overheat.",
      closed: "The flame goes out and the furnace cools; the process stream is no longer heated.",
      inPlace: "The firing stays at its last duty.",
    },
    pull: "Closed is the usual safe side for the furnace; the process downstream of it sees a lost heat input instead.",
    tool: "process-safety", toolLabel: "Process safety",
  },
  {
    id: "reflux", service: "Reflux to a distillation column",
    role: "Returns condensed overhead to the top of the column.",
    consequence: {
      open: "Reflux keeps flowing. If the pump or the drum level is the failure, an open valve passes whatever the drum holds until it empties.",
      closed: "The top loses its liquid; the overhead composition drifts toward the heavier components and the drum level rises.",
      inPlace: "The reflux holds at its last flow while the feed and the heat input move.",
    },
    pull: "Which side is safe depends on what else fails with the air: the quality of the overhead product, the drum and the pump each name a different one.",
    tool: "process-safety", toolLabel: "Process safety",
  },
  {
    id: "flare-letdown", service: "Let-down to the flare",
    role: "Opens to bring a vessel's pressure down in an upset.",
    consequence: {
      open: "The vessel depressures into the flare header, and the flare takes the inventory at the valve's capacity.",
      closed: "Nothing relieves the vessel through this path; its pressure rises with the upset.",
      inPlace: "The valve stays where it was: shut if it was shut when the air failed.",
    },
    pull: "Open protects the vessel and loads the flare; closed protects the flare and leaves the vessel to its own relief device.",
    tool: "overpressure", toolLabel: "Overpressure",
  },
  {
    id: "compressor-feed", service: "Feed to a compressor",
    role: "Throttles the gas that reaches the machine's suction.",
    consequence: {
      open: "The machine keeps drawing. If its discharge has stopped, the pressure it builds climbs toward its limit.",
      closed: "The machine is starved; its suction pressure falls, and a suction below atmospheric can draw air into the system.",
      inPlace: "The suction flow holds at its last value as the demand changes.",
    },
    pull: "The two failures hurt different things: the machine and its discharge on one side, the purity and the pressure of the suction side on the other.",
    tool: "overpressure", toolLabel: "Overpressure",
  },
];

export const CV_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Pressure balance of a pumped line",
    body: "A pump, a line and a control valve in series carry the same flow, and the pump's pressure "
      + "rise is the sum of what the three others take: the static head, the line's friction and "
      + "fittings, and the valve.  The valve's pressure drop is therefore not a property of the valve; "
      + "it is the remainder of this balance at each flow.  The pump and the line are the engine's, in "
      + "the tutorial case steady/hydraulics/pumpSystem01_operating_point, a pump followed by a pipe, "
      + "swept over thirteen feed flows and solved in the browser.  The engine's pump accepts exactly "
      + "one of three specifications (shaft power, outlet pressure, pressure rise) or a tested curve; "
      + "this case gives the shaft power, so the rise is the hydraulic power over the volumetric flow "
      + "and falls as the flow grows.  The engine's pipe takes its {@friction-factor|friction factor} from the Churchill "
      + "correlation, sums the declared resistance coefficients of its fittings, and adds the static "
      + "head of its rise; friction and fittings are both multiples of the velocity head.  The valve "
      + "of this chapter is placed in that line by the page: at each flow it takes what the pump "
      + "gives less what the line takes.  The figure stacks the three shares, with the pump's rise of the rated flow; the "
      + "table gives the engine's numbers at the rated and at the minimum flow.  Controls: the pump's "
      + "shaft power, the rated flow (valve wide open), the minimum flow, and the opening of a linear "
      + "valve, which moves the flow in the figure.",
    formula: String.raw`\begin{aligned}
\Delta P_p &= \frac{\eta\,W}{Q}\\
\Delta P_{\mathrm{line}} &= \Big(f_D\,\frac{L}{D} + \Sigma K\Big)\frac{\rho v^2}{2}\\
\Delta P_z &= \rho\,g\,\Delta z\\
\Delta P_v &= \Delta P_p - \Delta P_{\mathrm{line}} - \Delta P_z
\end{aligned}`,
    where: [
      { sym: "\\Delta P_p", means: "the pump's pressure rise", unit: "Pa" },
      { sym: "\\eta", means: "the pump's efficiency", unit: "-" },
      { sym: "W", means: "the pump's shaft power", unit: "W" },
      { sym: "Q", means: "the volumetric flow", unit: "m3/s" },
      { sym: "\\Delta P_{\\mathrm{line}}", means: "the pressure the line takes in friction and fittings", unit: "Pa" },
      { sym: "f_D", means: "the Darcy friction factor of the pipe, from the Churchill correlation", unit: "-" },
      { sym: "L", means: "the pipe's length", unit: "m" },
      { sym: "D", means: "the pipe's internal diameter", unit: "m" },
      { sym: "\\Sigma K", means: "the sum of the resistance coefficients of the line's fittings", unit: "-" },
      { sym: "\\rho", means: "the liquid's density", unit: "kg/m3" },
      { sym: "v", means: "the mean velocity in the pipe", unit: "m/s" },
      { sym: "\\Delta P_z", means: "the static head of the line's rise", unit: "Pa" },
      { sym: "g", means: "the standard acceleration of gravity", unit: "m/s2" },
      { sym: "\\Delta z", means: "the rise of the line's outlet above its inlet", unit: "m" },
      { sym: "\\Delta P_v", means: "the pressure drop across the control valve", unit: "Pa" },
    ],
    note: "Engine relations: src/unitOperations/rotating/Pump.cpp and "
      + "src/unitOperations/hydraulics/Pipe.cpp.  A centrifugal pump's tested curve has a finite "
      + "head at zero flow; the constant-power relation of this case rises without bound as the flow "
      + "falls, and is the engine's statement of the specification it was given, not a maker's "
      + "curve.  The line of the case already holds a fully open globe valve among its fittings; the "
      + "control valve of this chapter is a further element.",
  },
  {
    n: 2,
    title: "Flow coefficient and the sizing equation",
    body: "The flow coefficient \\(C_v\\) of a valve at a given travel is its capacity: the flow of "
      + "liquid it passes per unit square root of the pressure drop across it, in the units of the "
      + "trade.  The liquid sizing equation of the ISA and IEC procedure, as the Control Valve "
      + "Handbook prints it, gives the coefficient a duty requires.  \\(N_1\\) is a numerical constant "
      + "of the units: 0.865 for a flow in m3/h and pressures in bar, 1.00 for US gallons per minute "
      + "and psi.  \\(F_P\\) is the piping geometry factor, equal to 1 when reducers or other fittings "
      + "are not attached to the valve.  The sizing drop is the lesser of the actual drop and the "
      + "choked drop of the section on choked flow.  The procedure is valid for a single-phase "
      + "Newtonian liquid in fully turbulent flow.  The equation is a square-root law: at a fixed "
      + "travel the drop grows with the square of the flow.  This page works in SI with a "
      + "coefficient \\(C\\) that absorbs the density, \\(Q = C\\sqrt{\\Delta P_v}\\), and converts to "
      + "the trade coefficient only in the worked example.  The engine states a valve differently in "
      + "two places.  Its valve unit is an isenthalpic throttle whose single operating value is the "
      + "downstream pressure: travel, flow coefficient and characteristic are not among its inputs.  "
      + "A valve in a line of the engine's pipe is a fitting with a resistance coefficient \\(K\\), a "
      + "number of velocity heads.  The two statements are the same law, and equating them gives the "
      + "resistance coefficient that corresponds to a flow coefficient in a pipe of cross-section \\(A\\).",
    formula: String.raw`\begin{aligned}
C_v &= \frac{q}{N_1\,F_P\,\sqrt{\Delta P_{\mathrm{sizing}}\,/\,(\rho_1/\rho_o)}}\\
Q &= C\,\sqrt{\Delta P_v}\\
\Delta P_v &= K\,\frac{\rho v^2}{2}
\;\Rightarrow\; K = \frac{2A^2}{\rho\,C^2}
\end{aligned}`,
    where: [
      { sym: "C_v", means: "the valve's flow coefficient in trade units", unit: "US gal/min per psi0.5" },
      { sym: "q", means: "the volumetric flow in the units N1 is given for", unit: "m3/h" },
      { sym: "N_1", means: "the numerical constant of the units", unit: "-" },
      { sym: "F_P", means: "the piping geometry factor", unit: "-" },
      { sym: "\\Delta P_{\\mathrm{sizing}}", means: "the pressure drop used for sizing: the lesser of the actual and the choked drop", unit: "bar" },
      { sym: "\\rho_1", means: "the liquid's density at the valve inlet", unit: "kg/m3" },
      { sym: "\\rho_o", means: "the density of water at 15.5 °C, the reference of the specific gravity", unit: "kg/m3" },
      { sym: "C", means: "the page's flow coefficient, which absorbs the density", unit: "m3/(s Pa0.5)" },
      { sym: "K", means: "the resistance coefficient of a fitting: its pressure drop in velocity heads of the pipe", unit: "-" },
      { sym: "A", means: "the cross-section of the pipe", unit: "m2" },
    ],
    note: "The sizing equation and its constants were read in the Control Valve Handbook (Sources).  "
      + "The page's coefficient C and its conversion to a resistance coefficient are algebra on the "
      + "same square-root law.  The engine's valve unit: src/unitOperations/valve/Valve.H.",
  },
  {
    n: 3,
    title: "Inherent flow characteristics",
    body: "The inherent flow characteristic is the relation between the flow coefficient and the "
      + "travel, measured with a constant pressure drop across the valve.  It is a property of the "
      + "trim.  Three shapes are named by convention.  Linear: the coefficient is proportional to "
      + "the travel.  Equal percentage: equal increments of travel change the coefficient by equal "
      + "fractions of its current value, so it grows exponentially; the page writes the exponential "
      + "with the rangeability \\(R\\), the ratio of the largest to the smallest coefficient over "
      + "which the valve keeps its stated characteristic.  Quick opening: most of the capacity is "
      + "reached in the first part of the travel; the page draws a square root.  The names and their "
      + "definitions are the instrumentation terminology's (Sources).  The formulas are the page's: "
      + "the exponential is the one function that the definition of equal percentage implies once "
      + "\\(R\\) is declared, and the square root is a drawing with no source.  \\(R\\) is a control "
      + "of the figure.",
    formula: String.raw`\begin{gathered}f = C/C_{\max}\\ f_{\mathrm{lin}} = x\\ f_{\mathrm{eq}} = R^{\,x-1}\\ f_{\mathrm{qo}} = \sqrt{x}\end{gathered}`,
    where: [
      { sym: "f", means: "the flow coefficient relative to its value wide open", unit: "-" },
      { sym: "C_{\\max}", means: "the flow coefficient wide open", unit: "m3/(s Pa0.5)" },
      { sym: "x", means: "the opening, the fraction of full travel", unit: "-" },
      { sym: "R", means: "the rangeability declared for the equal-percentage trim", unit: "-" },
      { sym: "f_{\\mathrm{lin}}", means: "the linear characteristic", unit: "-" },
      { sym: "f_{\\mathrm{eq}}", means: "the equal-percentage characteristic", unit: "-" },
      { sym: "f_{\\mathrm{qo}}", means: "the quick-opening characteristic, as the page draws it", unit: "-" },
    ],
    note: "At x = 0 the equal-percentage curve stands at 1/R, not at zero: a real valve seats and "
      + "leaks, which the page leaves out.",
  },
  {
    n: 4,
    title: "Valve authority",
    body: "The pressure that the line and the valve share is the pump's rise less the static head, "
      + "\\(P_t\\).  The authority \\(a\\) is the fraction of it that the valve takes when it is wide "
      + "open at the rated flow; the line takes the rest.  An authority of 1 is a valve alone on a "
      + "constant pressure; an authority near 0 is a valve in a line that takes almost all the "
      + "pressure.  The Control Valve Handbook does not use the word: it speaks of the share of the "
      + "system's drop left at the valve.  On this page the authority is not typed: it is formed "
      + "from the engine's pump rise, line drop and static head at the rated flow.  Because the "
      + "pump's rise falls and the line's drop grows with the flow, the authority falls as the "
      + "rated flow is raised, and reaches zero at the flow where the pump curve and the system "
      + "curve cross: beyond it a valve cannot be sized.",
    formula: String.raw`\begin{gathered}P_t = \Delta P_p - \Delta P_z\\ a = \frac{\Delta P_{v,0}}{P_t}\end{gathered}`,
    where: [
      { sym: "P_t", means: "the pressure available to the line and the valve together, at the rated flow", unit: "Pa" },
      { sym: "a", means: "the valve's authority", unit: "-" },
      { sym: "\\Delta P_{v,0}", means: "the valve's pressure drop when wide open at the rated flow", unit: "Pa" },
    ],
  },
  {
    n: 5,
    title: "Installed flow characteristic",
    body: "The installed flow characteristic is the relation between the flow and the travel when "
      + "the drop across the valve is left to vary with the process.  In a line the drop is largest "
      + "at small flow, where the line takes little, and shrinks as the valve opens.  The page "
      + "derives the installed flow under two assumptions: the available pressure \\(P_t\\) is the "
      + "same at every flow, and the line's drop is proportional to the square of the flow.  The "
      + "result depends on the inherent characteristic and on the authority only.  With an "
      + "authority of 1 the installed curve is the inherent one; as the authority falls the "
      + "installed flow rises steeply at small openings and flattens toward full travel.  The "
      + "figure draws the installed curve over the inherent one for one trim; the marked opening is "
      + "the one below which the installed flow exceeds the inherent curve by more than a tenth.  "
      + "Neither assumption holds exactly for the engine's line: its friction factor varies with the "
      + "{@reynolds-number|Reynolds number}, and its constant-power pump gives a larger rise at smaller flow.  The "
      + "second example of this section measures both departures on the run.",
    formula: String.raw`\begin{gathered}q = \frac{f(x)}{\sqrt{a + (1-a)\,f(x)^2}}\\ \Delta P_v(q) = P_t\,\big(1-(1-a)\,q^2\big)\end{gathered}`,
    where: [
      { sym: "q", means: "the installed flow relative to the flow with the valve wide open", unit: "-" },
      { sym: "f(x)", means: "the inherent characteristic at the opening x", unit: "-" },
      { sym: "k", means: "the line's resistance: its drop is k times the flow squared", unit: "Pa s2/m6" },
      { sym: "Q_{\\max}", means: "the flow with the valve wide open", unit: "m3/s" },
    ],
    derivation: [
      { step: "The source holds one pressure for the line and the valve in series; the line drops its resistance times the flow squared, and the valve the rest.",
        eq: String.raw`P_t = k\,Q^2 + \Delta P_v` },
      { step: "The valve passes a flow set by its flow coefficient, so its drop is the flow squared over the coefficient squared (turbulent, incompressible, unchoked).",
        eq: String.raw`\begin{gathered}Q = C\sqrt{\Delta P_v}\\ \Delta P_v = Q^2/C^2\end{gathered}` },
      { step: "Wide open the coefficient is its largest and the flow is the wide-open flow; the valve takes the fraction a of the available pressure and the line the rest.",
        eq: String.raw`\begin{gathered}a = \frac{Q_{\max}^2/C_{\max}^2}{P_t}\\ 1-a = \frac{k\,Q_{\max}^2}{P_t}\end{gathered}` },
      { step: "Divide the first equation, with the valve's drop substituted, by the available pressure. In relative flow and relative coefficient it solves in closed form.",
        eq: String.raw`\begin{gathered}1 = q^2\Big[(1-a) + \frac{a}{f^2}\Big]\\ q = \frac{f}{\sqrt{a+(1-a)f^2}}\end{gathered}` },
    ],
    note: "With a = 1 the relation gives q = f.  As a approaches zero, q approaches 1 for every "
      + "opening above zero: the valve then changes the flow only when it is nearly shut.  The "
      + "installed-flow relation is the page's algebra; no source was read for it.",
  },
  {
    n: 6,
    title: "Valve gain and loop gain",
    body: "The installed valve gain is the slope of the installed characteristic: the change of "
      + "relative flow per unit change of travel.  It multiplies the gains of the process, the "
      + "transmitter and the controller to give the loop gain, so a loop tuned at the travel of "
      + "lowest valve gain has a proportionally higher loop gain at the travel of highest valve "
      + "gain.  The page evaluates the gain as the analytic derivative of the installed relation, "
      + "prints its largest and smallest value over the working travel (from the opening 0.1 to "
      + "full travel) and their ratio, and ranks no characteristic.  The ratio depends on the "
      + "authority in opposite senses for different trims.  At an authority near 1 the linear trim "
      + "has the most uniform gain; where the line takes most of the pressure, the equal-percentage "
      + "trim has.  This is the content of the Control Valve Handbook's advice: linear for a "
      + "constant drop, equal percentage where the system absorbs a large share of the drop.  The "
      + "same book gives a working limit, which it calls a guideline with nothing exact about it: "
      + "the loop gain should not vary by more than 4:1 over the operating range.  If the rest of "
      + "the loop is unchanged along the travel, the {@gain-margin|gain margin} at the travel of highest gain is "
      + "the margin at the travel of lowest gain divided by the ratio; the last column of the table "
      + "does that division for the margin set by the control beside it.",
    formula: String.raw`\begin{gathered}G_v(x) = \mathrm{d}q/\mathrm{d}x = \frac{a\,\mathrm{d}f/\mathrm{d}x}{\big(a+(1-a)f^2\big)^{3/2}}\\ \mathrm{GM}_{\mathrm{high}} = \frac{\mathrm{GM}_{\mathrm{low}}}{G_{v,\max}/G_{v,\min}}\end{gathered}`,
    where: [
      { sym: "G_v", means: "the installed valve gain: the slope of the installed flow against the opening", unit: "-" },
      { sym: "\\mathrm{d}q/\\mathrm{d}x", means: "the slope of the installed characteristic", unit: "-" },
      { sym: "\\mathrm{d}f/\\mathrm{d}x", means: "the slope of the inherent characteristic", unit: "-" },
      { sym: "\\mathrm{GM}_{\\mathrm{high}}", means: "the gain margin left at the opening of highest valve gain", unit: "-" },
      { sym: "\\mathrm{GM}_{\\mathrm{low}}", means: "the loop's gain margin at the opening of lowest valve gain: the factor by which the loop gain may grow before the loop is on the edge of instability", unit: "-" },
      { sym: "G_{v,\\max}", means: "the largest valve gain over the working travel", unit: "-" },
      { sym: "G_{v,\\min}", means: "the smallest valve gain over the working travel", unit: "-" },
    ],
    note: "The division of the gain margin is the page's arithmetic on one assumption: the process, "
      + "the transmitter and the controller keep their gains while the valve moves.",
    leadsTo: {
      tool: "bode", toolLabel: "Frequency response", stepTitle: "The open loop, and the two crossover frequencies",
      body: "The gain margin of a given loop, and what a change of its gain does to it, are worked on the {@frequency-response|frequency-response} page.",
    },
  },
  {
    n: 7,
    title: "Rangeability and installed turndown",
    body: "Rangeability is a property of the valve: the ratio of the largest to the smallest flow "
      + "coefficient within which the valve keeps its stated characteristic.  The installed "
      + "turndown is a property of the valve in its line: the wide-open flow over the smallest flow "
      + "it controls.  The page takes the smallest controlled flow as the installed flow at a "
      + "lowest controlling opening \\(x_{\\min}\\), a declared value and a control of the table.  "
      + "The installed turndown is smaller than the rangeability once the line has its share, "
      + "because the installed flow at small openings is above the inherent curve.  The opening "
      + "that a demanded flow needs follows from the installed relation solved for the capacity "
      + "fraction.  A valve sized for the largest load carries the minimum load at a small opening, "
      + "which can lie below \\(x_{\\min}\\).  A smaller valve in parallel, of capacity \\(s\\) "
      + "relative to the large one, carries the same flow at a larger opening.  Two plant practices "
      + "bear on this, stated here without a source: splitting the duty between a running valve and "
      + "a smaller starting valve, and controlling the flow of a line with one valve only, since two "
      + "valves in one flow loop are two controllers acting on one variable.  The first addresses a "
      + "valve unable to hold the minimum load, the second an interaction between loops.",
    formula: String.raw`\begin{gathered}f = \frac{q\sqrt{a}}{\sqrt{1-(1-a)\,q^{2}}}\\ q_{\min} = q\big(s\,f(x_{\min})\big)\\ \mathrm{turndown} = 1/q_{\min}\end{gathered}`,
    where: [
      { sym: "q_{\\min}", means: "the smallest relative flow the valve controls", unit: "-" },
      { sym: "s", means: "the capacity of the valve relative to the large valve's: 1 for the large valve, less than 1 for the starting valve", unit: "-" },
      { sym: "x_{\\min}", means: "the lowest opening at which the page counts the valve as controlling: a declared value", unit: "-" },
      { sym: "\\mathrm{turndown}", means: "the wide-open flow over the smallest flow the valve controls", unit: "-" },
    ],
    note: "The starting valve of the table carries the whole minimum load alone.  The hand-over "
      + "between the two valves is not drawn.",
  },
  {
    n: 8,
    title: "Choked flow and cavitation",
    body: "The pressure of a liquid falls to a minimum at the vena contracta, just downstream of "
      + "the restriction, and recovers partly behind it.  When the minimum reaches the vapor "
      + "pressure, vapor forms; a larger drop then no longer raises the flow, which is choked.  "
      + "The liquid sizing procedure gives the choked drop from the inlet pressure, the vapor "
      + "pressure, the critical pressure and the valve's liquid pressure recovery factor "
      + "\\(F_L\\); without attached fittings it is the first two relations below.  A drop above it "
      + "means flashing when the outlet pressure is below the {@vapour-pressure|vapor pressure} and cavitation when "
      + "it is above.  The page evaluates the choked drop with the functions of the letdown "
      + "chapter, and takes its regime from them too.  That regime is a different test from the "
      + "sizing procedure's: it reports cavitation as soon as the single-phase vena-contracta "
      + "pressure, \\(P_1 - \\Delta P_v/F_L^2\\), reaches the vapor pressure, which happens at a "
      + "smaller drop than choking because \\(F_F\\) is below 1.  The table therefore prints choking "
      + "and regime separately.  In a pumped line the valve's drop is largest at the smallest "
      + "flow, so that is where the check is made; the figure draws the valve's drop of the "
      + "constant-pressure model against the relative flow, with the choked drop.  The vapor "
      + "pressure of water is an engine evaluation at the temperature of the control; the critical "
      + "pressure is read from the water record of the same case; \\(F_L\\) is a control, and its "
      + "default is the letdown chapter's labeled default.",
    formula: String.raw`\begin{gathered}F_F = 0.96 - 0.28\sqrt{P_v/P_c}\\ \Delta P_{\mathrm{choked}} = F_L^2\,\big(P_1 - F_F\,P_v\big)\\ \sigma = \frac{P_1 - P_v}{P_1 - P_2}\end{gathered}`,
    where: [
      { sym: "F_F", means: "the liquid critical pressure ratio factor", unit: "-" },
      { sym: "P_v", means: "the vapor pressure of the liquid at the inlet temperature, from the engine", unit: "Pa" },
      { sym: "P_c", means: "the critical pressure of the liquid", unit: "Pa" },
      { sym: "\\Delta P_{\\mathrm{choked}}", means: "the largest pressure drop that still raises the flow", unit: "Pa" },
      { sym: "F_L", means: "the valve's liquid pressure recovery factor", unit: "-" },
      { sym: "P_1", means: "the pressure upstream of the valve", unit: "Pa" },
      { sym: "\\sigma", means: "the cavitation index of the letdown chapter: larger is further from cavitation", unit: "-" },
      { sym: "P_2", means: "the pressure downstream of the valve, the discharge vessel's", unit: "Pa" },
    ],
    note: "The downstream pressure is the engine's pump inlet pressure, so that the line starts and "
      + "ends at one pressure.  The factor F_F and the choked drop were read in the Control Valve "
      + "Handbook (Sources); the cavitation index and the vena-contracta test are the letdown "
      + "chapter's, with their sources named there.",
  },
  {
    n: 9,
    title: "Fail position on loss of actuator air",
    body: "When the air supply of a pneumatic actuator is lost the valve goes where its spring puts "
      + "it: open, closed, or where it stood.  The choice is a design decision made service by "
      + "service, and the position that protects one item can harm another.  The six services below "
      + "state, for each fail position, the consequence and the consideration that pulls the other "
      + "way.  The consequences are AUTHORED text, written for this chapter from plant practice in "
      + "general: nothing here is computed and nothing is checked by the engine.  The quantities "
      + "that decide a real case, a relief rate or an adiabatic temperature rise, are treated in "
      + "the chapters on overpressure and on process safety.",
    note: "The position of the valve relative to the pump matters as well: a valve in the suction "
      + "line lowers the pressure at the pump inlet and with it the net positive suction head "
      + "available.",
  },
];

export const CV_LIMITS: readonly LessonLimit[] = [
  { id: "constant-head",
    title: "Constant available pressure",
    body: "The installed relation holds the pressure available to the line and the valve constant as the flow changes. "
      + "A pump's rise grows as the flow falls, which gives the valve more drop at low flow than the relation states. "
      + "The second example of the section on the installed characteristic prints the difference for the engine's constant-power pump." },
  { id: "liquid-only",
    title: "Turbulent single-phase liquid",
    body: "Every relation here assumes a turbulent, incompressible liquid below its choked drop. A gas follows other sizing "
      + "relations (the letdown chapter treats it), and a liquid that flashes does not obey the square-root law." },
  { id: "friction",
    title: "Stiction and hysteresis",
    body: "A real valve sticks and lags, most of all at small openings, where these effects dominate its behavior; the curves here are smooth. What the sensor at the other end of the loop adds, a {@measurement-lag|measurement lag} above all, is the subject of the chapter Loop instruments." },
  { id: "conventions",
    title: "Characteristic formulas, rangeability and minimum opening are declared values",
    body: "The names of the three inherent shapes were read in a source; their formulas, the rangeability R and the lowest controlling "
      + "opening are values the page declares. A maker's valve carries its own certified characteristic." },
  { id: "specific-gravity",
    title: "Trade coefficient at a specific gravity of 1",
    body: "The trade flow coefficient of the worked example is evaluated with the specific gravity set to 1 and with the piping geometry "
      + "factor at 1 (fittings are not attached). The engine's density at the run is printed beside it; the reference density of the "
      + "specific gravity was not evaluated." },
  { id: "authored",
    title: "Fail-position consequences are authored text",
    body: "The consequences of the section on the fail position are written text. They are not computed from a model of the plant and the engine has not checked them." },
];

export const CV_QUIZ: readonly QuizQuestion[] = [
  {
    id: "datasheet-drop", steps: [1],
    q: "What fixes the pressure drop across a control valve in service?",
    options: [
      "The valve's datasheet",
      "What the pump and the line leave over at that flow",
      "The valve's size alone",
      "The inlet temperature",
    ],
    correct: 1,
    feedback: "The valve shares the available pressure with the line, so its drop is the remainder of the pressure balance at that flow.",
    origins: ["page"],
  },
  {
    id: "promise", steps: [3, 5],
    q: "A linear valve is installed in a line that takes most of the available pressure. What is the shape of flow against opening?",
    options: [
      "A straight line, because the valve is linear",
      "Steep at small openings and flattening toward full travel",
      "Flat at small openings and steep at the end",
      "Independent of the opening",
    ],
    correct: 1,
    feedback: "The drop across the valve shrinks as it opens, so each increment of opening adds less flow than the inherent characteristic states.",
    origins: ["page"],
  },
  {
    id: "which-shape", steps: [6],
    q: "Which characteristic gives the most uniform valve gain when the valve holds nearly all the available pressure?",
    options: [
      "Equal percentage, always",
      "Quick opening",
      "Linear",
      "None: the gain is the same for every shape",
    ],
    correct: 2,
    feedback: "With an authority near one the installed curve is the inherent one, and the linear curve has a constant slope; equal percentage has the more uniform gain when the line takes most of the drop.",
    origins: ["page"],
  },
  {
    id: "bigger", steps: [7],
    q: "A valve is sized for the maximum load with a large margin. What is the consequence at the minimum load?",
    options: [
      "None: a larger valve controls every flow a smaller one does",
      "It carries the minimum load at a smaller opening, which can lie below the lowest opening at which it controls",
      "The pump runs backwards",
      "Its authority falls to zero",
    ],
    correct: 1,
    feedback: "The larger the valve, the smaller the opening that carries the minimum flow, and the lower its installed turndown.",
    origins: ["page"],
  },
  {
    id: "where-cavitates", steps: [8],
    q: "In a pumped line, at which end of the flow range is the drop across the control valve, and with it the risk of choking, the largest?",
    options: [
      "At maximum flow",
      "At minimum flow",
      "At half flow",
      "The same everywhere",
    ],
    correct: 1,
    feedback: "At small flow the line takes little, so the valve takes almost all the available pressure: choking and cavitation are checked there.",
    origins: ["page"],
  },
];
