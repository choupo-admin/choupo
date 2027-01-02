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
  The Bode-diagram chapter, as DATA, so the arithmetic it states can be
  recomputed against the tool's own `bodeMath` in tests/bodeLesson.test.ts.

  FORM.  A handbook chapter of process control (C535): the opening paragraph
  is the summary; one section per quantity or method; worked examples inside
  the sections (drawn by BodeTool.tsx from the engine's runs, or from the
  chapter's own arithmetic, each marked); problems and limits last.

  WHAT IS THE ENGINE'S AND WHAT IS NOT.  Choupo integrates plants in the time
  domain and MEASURES a frequency response one frequency per run; it computes
  no transfer function, no margin and no Bode curve for a controller.  The
  first sections concern the quantity the engine measures; the sections on
  the controller, the open loop and the margins are classical arithmetic
  evaluated by this chapter, and say so where they begin.  Every statement
  about the engine carries the file and line that makes it true.
\*---------------------------------------------------------------------------*/

import type { LessonLimit, LessonStep } from "./lessonStep.js";
import type { QuizQuestion } from "./lessonQuiz.js";

export const BODE_OPENING = "The frequency response of a stable, linear, time-invariant system is "
  + "the steady answer to a sinusoidal input: an output sinusoid of the same angular frequency "
  + "\\(\\omega\\), whose amplitude ratio \\(\\mathrm{AR}\\) and phase \\(\\varphi\\) depend on "
  + "\\(\\omega\\) alone.  The Bode diagram plots \\(20\\log_{10}\\mathrm{AR}\\) and \\(\\varphi\\) "
  + "against \\(\\omega\\) on a {@logarithmic-scale|logarithmic axis}.  Blocks in series multiply their amplitude ratios "
  + "and add their phases, so on these axes an open loop is the sum of its blocks.  Two "
  + "frequencies are read from it: the gain crossover \\(\\omega_c\\), where \\(\\mathrm{AR}=1\\), "
  + "and the phase crossover \\(\\omega_u\\), where \\(\\varphi=-180^\\circ\\); the phase margin and "
  + "the gain margin measure the distance from the stability boundary at each.  Choupo measures "
  + "one point of the diagram per run: the tank of the figure is driven by a sinusoidal feed, the "
  + "engine integrates it, and a least-squares fit reads the amplitude and phase of the outlet.  "
  + "The first-order closed form is drawn through the engine's points; the controller, the open "
  + "loop and the margins are classical arithmetic evaluated by this chapter.";

export const BODE_STEPS: readonly LessonStep[] = [
  {
    n: 1,
    title: "Frequency response of a linear system",
    defines: [
      { id: "frequency-response", name: "Frequency response",
        terms: ["frequency response"] },
    ],
    body: "The frequency response of a linear, time-invariant and stable system driven by a sinusoid is its answer, once the "
      + "start-up transient has decayed: a sinusoid of the same frequency.  Linearity "
      + "preserves the frequency and the shape, time invariance makes the answer the same from "
      + "one cycle to the next, and stability makes the transient decay; an unstable system has "
      + "no steady sinusoidal response.  The output differs from the input in two quantities "
      + "only, its amplitude and its phase, and a sweep of the frequency gives two curves: the "
      + "Bode diagram.  The engine realizes the experiment directly: its `sinusoidal` signal "
      + "writes the drive onto a manipulated variable (src/control/signal/Signals.H:124), the "
      + "dynamic driver integrates the plant, and the `frequencyResponse {}` block fits the "
      + "outlet after a discard window (src/dynamicDriver/DynamicDriver.cpp:2110-2157).  One run "
      + "is one point of the diagram.  The fit is the linear least-squares problem "
      + "\\(y\\approx a+b\\sin\\omega t+c\\cos\\omega t\\) over the fit window, solved in closed "
      + "form from its 3 x 3 normal equations; the amplitude is the hypotenuse of \\(b\\) and "
      + "\\(c\\) (src/dynamicDriver/DynamicDriver.cpp:2133), the phase is "
      + "\\(\\operatorname{atan2}(c,b)\\) (src/dynamicDriver/DynamicDriver.cpp:2135), published "
      + "as the lag of the outlet behind the drive (src/dynamicDriver/DynamicDriver.cpp:2147), "
      + "and the share of the outlet's variance that a single sinusoid leaves unexplained is "
      + "published as `fit_{@residual|residual}_rel` (src/dynamicDriver/DynamicDriver.cpp:2152).  The "
      + "engine's own description of this output is \"one point of a Bode plot\" "
      + "(src/control/signal/Signal.H:42).",
    derivation: [
      { step: "The drive on one inlet, a sinusoid about a mean.",
        eq: String.raw`u(t) = \mathrm{mean} + A \sin(\omega t)`},
      { step: "The outlet after the transient has decayed: a sinusoid of the same frequency, "
          + "described by two unknowns.",
        eq: String.raw`y(t) = \mathrm{mean}_\mathrm{out} + A\, \mathrm{AR} \sin(\omega t + \varphi)`},
      { step: "The two unknowns are the ordinates of the Bode diagram, each against ω "
          + "on a {@logarithmic-scale|logarithmic axis}." },
    ],
    formula: String.raw`\begin{aligned}
\text{in}\quad u(t) &= \mathrm{mean} + A \sin(\omega t)\\
\text{out}\quad y(t) &= \mathrm{mean}_\mathrm{out} + A\, \mathrm{AR} \sin(\omega t + \varphi)
 \qquad \text{(transient gone)}
\end{aligned}`,
    where: [
      { sym: "u", means: "the input signal, the manipulated variable of the experiment (here a tracer feed rate)" },
      { sym: "y", means: "the output signal, the measured response (here the outlet tracer flow)" },
      { sym: "t", means: "time", unit: "s" },
      { sym: "A", means: "the amplitude of the input swing, in the input's own units (half the peak-to-peak)" },
      { sym: "\\mathrm{mean} \\,/\\, \\mathrm{mean}_\\mathrm{out}",
        means: "the steady values about which the input and the output oscillate; they drop out of the diagram" },
      { sym: "\\omega", means: "angular frequency of the drive, ω = 2π f; the abscissa of both curves", unit: "rad/s" },
      { sym: "\\mathrm{AR}", means: "the amplitude ratio, the output swing divided by the input swing; the magnitude curve" },
      { sym: "\\varphi", means: "the phase of the output relative to the input; negative for a lag; the phase curve", unit: "rad (drawn in degrees)" },
    ],
    note: "Around an operating point and over a small swing most process units behave linearly, "
      + "and a control loop holds a plant near one operating point with small swings; the "
      + "diagram describes that linearized behavior.",
  },
  {
    n: 2,
    title: "Logarithmic axes and the decibel",
    body: "A process, a valve, a sensor and a controller in series multiply their amplitude "
      + "ratios and add their phases.  The logarithm of the magnitude turns the product into a "
      + "sum, so that on logarithmic axes an open loop is drawn by stacking its blocks.  A loop "
      + "of interest spans three or four decades of frequency and several of magnitude, which a "
      + "linear axis cannot hold.  The magnitude is expressed in decibels, defined on power as "
      + "\\(10\\log_{10}(P_2/P_1)\\); power is proportional to the square of amplitude, which "
      + "gives the factor 20 for an amplitude ratio.",
    derivation: [
      { step: "Blocks in series multiply their magnitudes and add their phases (a complex product).",
        eq: String.raw`\lvert G_1 G_2 \rvert = \lvert G_1 \rvert \lvert G_2 \rvert \qquad \angle(G_1 G_2) = \angle G_1 + \angle G_2`},
      { step: "The decibel is a fixed multiple of the logarithm of the amplitude ratio, so that it "
          + "also adds: 10·log10(AR²) = 20·log10(AR).",
        eq: String.raw`\mathrm{dB} = 20 \log_{10}(\mathrm{AR})`},
      { step: "Three values that recur: unity, the corner of a lag and the halving of a swing.",
        eq: String.raw`\begin{aligned}
\mathrm{AR} = 1 \quad &\longrightarrow\quad 20 \log_{10}(1) = 0\ \mathrm{dB}\\
\mathrm{AR} = 1/\sqrt{2} \quad &\longrightarrow\quad 20 \log_{10}(0.70711) = -3.0103\ \mathrm{dB}\\
\mathrm{AR} = 1/2 \quad &\longrightarrow\quad 20 \log_{10}(0.5) = -6.0206\ \mathrm{dB}
\end{aligned}`},
    ],
    formula: String.raw`\mathrm{dB} = 20 \log_{10}(\mathrm{AR})`,
    where: [
      { sym: "\\mathrm{dB}", means: "the decibel, 20 log10 of the amplitude ratio; 0 dB is a system that passes the swing unchanged, a negative value is attenuation" },
      { sym: "G", means: "the response of a system at one frequency as a complex number, of magnitude AR and angle φ; G₁ and G₂ are two blocks in series" },
      { sym: "\\mathrm{decade}", means: "a factor of ten in frequency; slopes are quoted in dB per decade" },
    ],
    note: "A slope of -20 dB/decade is a fall of the output swing by a factor of ten for every "
      + "factor of ten in frequency.  The slopes met in chemical loops are 0, -20 and, "
      + "above two lags, -40 dB/decade.",
  },
  {
    n: 3,
    title: "The first-order lag of a stirred tank",
    defines: [
      { id: "first-order-frequency-response", name: "Frequency response of a first-order lag", terms: ["frequency response of a first-order lag"] },
    ],
    body: "A constant-volume stirred tank fed with a tracer is the one element that the engine "
      + "measures, and its lag follows from the engine's own balance.  The unit integrates "
      + "dn/dt = F z_in - F (n/Sum n) (src/unitOperations/dynamic/DynamicCSTR.cpp:1098).  The outflow "
      + "is what keeps the liquid volume (src/unitOperations/dynamic/DynamicCSTR.cpp:1088); it equals "
      + "the inflow here because tracer and carrier have one molar volume and the temperature does not move.  The witness case holds F fixed "
      + "by substituting tracer for carrier, so that the residence time cannot move with the "
      + "experiment.  Written for the tracer in mole fraction, the balance is a first-order "
      + "ordinary differential equation whose {@time-constant|time constant} is the residence time that the "
      + "unit computes for itself (src/unitOperations/dynamic/DynamicCSTR.cpp:713).  Substituting "
      + "\\(x_\\mathrm{in}=\\exp(i\\omega t)\\) gives the response in one line, and its "
      + "magnitude and angle are the two curves of the diagram, the frequency response of a first-order lag.",
    derivation: [
      { step: "The tracer balance with constant inventory N and constant flow F.",
        eq: String.raw`N \frac{\mathrm{d}x}{\mathrm{d}t} = F x_\mathrm{in} - F x`},
      { step: "Division by F introduces the residence time.",
        eq: String.raw`\tau = \frac{N}{F} \qquad \tau \frac{\mathrm{d}x}{\mathrm{d}t} + x = x_\mathrm{in}`},
      { step: "The sinusoid of \"Frequency response of a linear system\" is substituted and the sine and cosine parts are matched; "
          + "in complex form (x_in = exp(iωt)) the result is one expression.",
        eq: String.raw`G(i\omega) = \frac{1}{1 + i\omega\tau}`},
      { step: "The magnitude and the angle of that complex number.",
        eq: String.raw`\mathrm{AR} = \frac{1}{\sqrt{1 + (\omega\tau)^2}} \qquad \varphi = -\arctan(\omega\tau)`},
    ],
    formula: String.raw`\begin{aligned}
\tau &= \frac{N}{F}\\[4pt]
G(i\omega) &= \frac{1}{1 + i\omega\tau}\\[4pt]
\mathrm{AR} &= \frac{1}{\sqrt{1 + (\omega\tau)^2}} &\qquad \varphi &= -\arctan(\omega\tau)
\end{aligned}`,
    where: [
      { sym: "N", means: "the total molar inventory of the tank, declared by the case as `holdupMolar`", unit: "kmol" },
      { sym: "F", means: "the molar flow through the tank (constant volume: inflow equals outflow)", unit: "kmol/s" },
      { sym: "x \\,/\\, x_\\mathrm{in}", means: "the tracer mole fraction in the tank (equal to that at the outlet, the tank being well mixed) and in the feed" },
      { sym: "\\tau", means: "the time constant, here the residence time N/F; the only property of the plant on which the curve depends", unit: "s" },
      { sym: "i", means: "the imaginary unit; the substitution s = iω turns a transfer function into a frequency response" },
      { sym: "s", means: "the Laplace variable; a lag is 1/(τs + 1)" },
    ],
    note: "The response depends on \\(\\omega\\) and \\(\\tau\\) only through their product, so every "
      + "first-order lag has the same curve displaced along the frequency axis by its own "
      + "\\(\\tau\\); the amplitude ratio cannot exceed 1.  The engine realizes the relation in "
      + "discrete time: the drive is held across each step, which adds a phase bias stated in "
      + "Limits.",
  },
  {
    n: 4,
    title: "Corner frequency and asymptotes",
    defines: [
      { id: "corner-frequency", name: "Corner frequency",
        terms: ["corner frequency"] },
    ],
    body: "The curve of a first-order lag is fixed by three facts.  For \\(\\omega\\tau\\ll1\\) "
      + "the amplitude ratio is 1 (0 dB) and the phase is zero.  For \\(\\omega\\tau\\gg1\\) "
      + "the amplitude ratio falls as \\(1/(\\omega\\tau)\\), that is -20 dB per decade, and the "
      + "phase approaches -90 degrees.  The two asymptotes meet at the corner frequency "
      + "\\(\\omega=1/\\tau\\); there the true curve lies 3.0103 dB below their intersection and "
      + "half of the total phase, -45 degrees, is spent.  The corner is also the identification "
      + "rule: the frequency at which the amplitude ratio has fallen to 0.707 of its "
      + "low-frequency value is \\(1/\\tau\\), and the -45 degree point gives the same value "
      + "independently.",
    formula: String.raw`\begin{array}{llll}
\omega\tau \ll 1 & \mathrm{AR} \to 1 & 0\ \mathrm{dB} & \varphi \to 0^\circ\\
\omega\tau = 1 & \mathrm{AR} = 1/\sqrt{2} & -3.0103\ \mathrm{dB} & \varphi = -45^\circ\\
\omega\tau \gg 1 & \mathrm{AR} \to 1/(\omega\tau) & -20\ \mathrm{dB}/\text{decade} & \varphi \to -90^\circ
\end{array}`,
    where: [
      { sym: "\\text{corner frequency}", means: "ω = 1/τ, where the two asymptotes meet; a tank of residence time 240 s has its corner at 1/240 = 4.167e-3 rad/s", unit: "rad/s" },
    ],
  },
  {
    n: 5,
    title: "Gain, integrator and dead time",
    body: "A chemical loop is the product of four kinds of block.  A gain moves the magnitude "
      + "curve bodily and leaves the phase unchanged.  An integrator (a level in a tank with a "
      + "pumped outlet, a batch temperature under constant heating) has a magnitude falling at "
      + "-20 dB/decade at every frequency and a constant phase of -90 degrees.  A dead time "
      + "(a pipe run, a conveyor, an analyzer cycle) has a magnitude of exactly one at every "
      + "frequency, so that the magnitude curve does not show it, and a phase that falls "
      + "without bound.  The gain of the process is identified by the engine from a step "
      + "response and published with the dead time and the lag (src/propertyOps/ReactionCurve.H:229).  "
      + "Choupo's unit operations lack a transport delay; the only delay in the dynamic "
      + "driver is one step between a routed outlet and its inlet, announced as such "
      + "(src/unitOperations/dynamic/DynamicUnitOperation.H:151-154), so the dead-time curve has "
      + "no engine answer to be checked against.",
    formula: String.raw`\begin{array}{llll}
\text{gain} & K & \lvert G \rvert = K & \text{slope } 0 \quad \angle G = 0\\
\text{lag} & \dfrac{1}{\tau s + 1} & \lvert G \rvert = \dfrac{1}{\sqrt{1 + (\omega\tau)^2}}
 & \to -20\ \mathrm{dB}/\text{dec} \quad 0 \to -90^\circ\\[8pt]
\text{integrator} & \dfrac{1}{s} & \lvert G \rvert = \dfrac{1}{\omega}
 & -20\ \mathrm{dB}/\text{dec} \quad \angle G = -90^\circ\\[8pt]
\text{dead time} & \exp(-\theta s) & \lvert G \rvert = 1 & \text{slope } 0 \quad \angle G = -\omega\theta
\end{array}`,
    where: [
      { sym: "K", means: "the {@steady-state|steady-state} gain of the process, the final change of the output per unit sustained change of the input" },
      { sym: "\\theta", means: "dead time, a pure delay", unit: "s" },
    ],
    note: "The phase of a dead time, \\(-\\omega\\theta\\), is linear in \\(\\omega\\) and passes "
      + "-180 and -360 degrees without limit.  A loop containing a dead time is therefore "
      + "destabilized by a sufficiently large gain, whatever the derivative action.",
  },
  {
    n: 6,
    title: "The PID controller as a block",
    body: "A PID controller has a frequency response like any block.  In the ideal textbook "
      + "form the integral term is large at low frequency and contributes up to -90 degrees of "
      + "phase there; the derivative term grows with frequency and contributes up to +90 "
      + "degrees, and amplifies measurement noise for the same reason.  The two cancel at "
      + "\\(\\omega = 1/\\sqrt{\\tau_I\\tau_D}\\), where the controller is a pure gain.  The "
      + "engine's controller is written in the parallel form "
      + "\\(u = u_\\mathrm{bias} + K_p e + K_i\\int e\\,\\mathrm{d}t - K_d\\,\\mathrm{d}PV/\\mathrm{d}t\\) "
      + "(src/control/PIDController.cpp:123-127), and states the conversion from the textbook "
      + "spelling in the message it raises when a case declares that spelling "
      + "(src/control/PIDController.cpp:75).  The curve drawn here is that of the ideal "
      + "textbook form.  The engine differentiates the measured variable over one time step, "
      + "not the error (src/control/PIDController.cpp:115-120), so that its derivative term "
      + "has no set-point response, while the proportional and integral terms act on the "
      + "error.  It also stops integrating while the output is outside its bounds "
      + "(src/control/PIDController.cpp:135); that is a nonlinear operation and has no "
      + "frequency response.",
    derivation: [
      { step: "The ideal textbook form, in which most published tuning rules are written (some are "
          + "given for the series or the parallel form and are converted first).",
        eq: String.raw`G_c(s) = K_c \left( 1 + \frac{1}{\tau_I s} + \tau_D s \right)`},
      { step: "With s = iω, 1/i = -i: the integral term is negative imaginary, the "
          + "derivative term positive imaginary, and they subtract.",
        eq: String.raw`G_c(i\omega) = K_c \left( 1 + i \left( \omega\tau_D - \frac{1}{\omega\tau_I} \right) \right)`},
      { step: "Magnitude and angle.  The bracket is real, and the controller adds no phase, at "
          + "ω = 1/√(τ_I·τ_D).",
        eq: String.raw`\begin{aligned}
\lvert G_c \rvert &= K_c \sqrt{1 + \left( \omega\tau_D - \frac{1}{\omega\tau_I} \right)^2}\\[4pt]
\angle G_c &= \arctan\!\left( \omega\tau_D - \frac{1}{\omega\tau_I} \right)
\end{aligned}`},
      { step: "The conversion to the gains of the dict.",
        eq: String.raw`K_p = K_c \qquad K_i = \frac{K_c}{\tau_I} \qquad K_d = K_c \tau_D`},
    ],
    formula: String.raw`\begin{aligned}
G_c(i\omega) &= K_c \left( 1 + i \left( \omega\tau_D - \frac{1}{\omega\tau_I} \right) \right)\\[4pt]
K_p &= K_c &\qquad K_i &= \frac{K_c}{\tau_I} &\qquad K_d &= K_c \tau_D
\end{aligned}`,
    where: [
      { sym: "G_c", means: "the response of the controller at one frequency" },
      { sym: "K_c", means: "controller gain in the textbook form, the proportional action" },
      { sym: "\\tau_I", means: "integral time, the time the integral term takes to repeat the proportional action; a small value is strong integral action", unit: "s" },
      { sym: "\\tau_D", means: "derivative time, the lead with which the derivative term extrapolates the error", unit: "s" },
      { sym: "K_p \\,/\\, K_i \\,/\\, K_d",
        means: "the three gains of the engine's dict, in the parallel form; e is in the unit of the measured variable (PV) and u in that of the manipulated variable (MV), so that K_p is dimensionless only when the two share a unit",
        unit: "K_p [MV/PV], K_i [MV/(PV s)], K_d [MV s/PV]" },
    ],
  },
  {
    n: 7,
    title: "The open loop, and the two crossover frequencies",
    defines: [
      { id: "phase-margin", name: "Phase margin",
        terms: ["phase margin"] },
      { id: "gain-margin", name: "Gain margin",
        terms: ["gain margin"] },
    ],
    body: "Stability is read from the open loop: the response met by a signal that goes once "
      + "round the ring with the feedback connection cut.  Its magnitude is the product of the "
      + "blocks and its phase the sum, drawn here as the sum of the curves.  If a disturbance "
      + "returns with its phase inverted, negative feedback has become positive, and if it also "
      + "returns at least as large as it left, it grows at each passage and the loop oscillates.  "
      + "Two frequencies result, each read on one curve and judged on the other: the gain "
      + "crossover \\(\\omega_c\\), where the open-loop magnitude is 1, gives the phase margin; "
      + "the phase crossover \\(\\omega_u\\), where the open-loop phase is -180 degrees, gives "
      + "the gain margin.  With a dead time the phase crosses -180 degrees repeatedly, and the "
      + "margins are read at the first crossing; the construction scans a logarithmic grid and "
      + "refines the first sign change by bisection.  The margins are conventions of "
      + "distance, not guarantees: the gain margin covers a valve more effective than its "
      + "datasheet, the phase margin covers a delay, a filter or a fouling layer absent from "
      + "the model, and the usual targets of 30 to 45 degrees and a factor of 2 are "
      + "conventions.  The figure of this section is the construction of the chapter, "
      + "classical arithmetic that the engine does not compute.",
    formula: String.raw`\begin{aligned}
L(i\omega) &= G_c(i\omega)\, G_p(i\omega)\\[4pt]
\text{gain crossover}\quad & \lvert L(\omega_c) \rvert = 1 \ (0\ \mathrm{dB})
 &\Rightarrow\quad & \mathrm{PM} = 180^\circ + \angle L(\omega_c)\\
\text{phase crossover}\quad & \angle L(\omega_u) = -180^\circ
 &\Rightarrow\quad & \mathrm{GM} = \frac{1}{\lvert L(\omega_u) \rvert}
\end{aligned}`,
    where: [
      { sym: "L", means: "the open-loop response: controller, process and every other block of the ring (valve, sensor, delay)" },
      { sym: "G_p", means: "the process response from the manipulated variable to the measurement" },
      { sym: "\\omega_c", means: "the gain crossover frequency, where the open-loop magnitude is 1; the phase margin is read here", unit: "rad/s" },
      { sym: "\\omega_u", means: "the phase crossover frequency, where the open-loop phase is -180 degrees; the gain margin is read here, and it is the frequency at which the loop would oscillate", unit: "rad/s" },
      { sym: "\\mathrm{PM}", means: "the phase margin, the additional lag that the loop tolerates at ω_c before the phase reaches -180 degrees", unit: "°" },
      { sym: "\\mathrm{GM}", means: "the gain margin, the factor by which the loop gain can be multiplied before the magnitude reaches 1 at ω_u; often quoted in dB" },
    ],
  },
  {
    n: 8,
    title: "Validity of the margin criterion",
    body: "The reading of the two crossover frequencies is the Bode form of the Nyquist stability criterion, with "
      + "conditions: the open loop is itself stable and its phase crosses -180 degrees once, "
      + "falling.  A resonance, an unstable open loop (an exothermic reactor held at the middle "
      + "steady state) or a magnitude curve that crosses 0 dB three times can make the simple "
      + "reading report a stable loop that is not.  The general statement is Nyquist's, which "
      + "counts encirclements of the point -1 instead of reading two numbers.  An integrating "
      + "process under integral action has its pole at the origin, outside the stated "
      + "condition; the construction then reports whether the phase already lies below -180 "
      + "degrees at the lowest frequency drawn, in which case no margin is read.",
    where: [
      { sym: "\\mathrm{margin}", means: "a distance from a boundary, not a statement of acceptable behavior: a loop of 45 degrees of phase margin can still ring beyond its specification" },
    ],
  },
];

export const BODE_LIMITS: readonly LessonLimit[] = [
  {
    id: "no-frequency-domain",
    title: "Frequency-domain computation in the engine",
    body: "The engine's frequency-domain content is a time "
      + "integrator and the `frequencyResponse {}` experiment, which measures one point of a "
      + "Bode diagram per run (src/dynamicDriver/DynamicDriver.cpp:2110-2157).  The measured "
      + "points of this chapter are that experiment, swept.  Transfer functions, Nyquist "
      + "plots, the gain margin and the phase margin are evaluated only by this "
      + "chapter: the constructed curve, the elements and both margins are classical "
      + "arithmetic and are not an engine answer.",
  },
  {
    id: "one-judged-element",
    title: "Engine check of the first-order lag",
    body: "The measured points are laid on the constructed first-order curve, so that this "
      + "element is compared with the engine at every run.  The integrator, the dead time and "
      + "the PID have no engine answer to be compared with: no unit operation "
      + "models a transport delay, and the frequency response of the controller is not "
      + "computed.  Their curves are the textbook closed forms.",
  },
  {
    id: "linear-only",
    title: "Linearization",
    body: "The witness tank is linear in the tracer, which is why the fit residual of the "
      + "engine is small; the case is arranged so that the comparison is meaningful.  A real "
      + "loop is linear near an operating point and over a small swing.  Saturation, the "
      + "characteristic of a valve and the anti-windup of the controller lie outside this "
      + "description.",
  },
  {
    id: "measured-bias",
    title: "Phase bias of the measurement",
    body: "The engine applies the sine drive as a zero-order hold: it is evaluated at the "
      + "start of each step and held across it (src/dynamicDriver/DynamicDriver.cpp:1857-1859).  "
      + "A held sinusoid trails the continuous one by half a step, so the response read by the "
      + "fit carries a lag of \\(\\omega\\Delta t/2\\) radians.  Here \\(\\Delta t\\) is the drive "
      + "period divided by 1000, so that the bias is \\(\\pi/1000\\) = 3.1416e-3 rad = 0.18 "
      + "degrees at every point of the sweep.  It is printed beside the residual and left "
      + "uncorrected, being part of the measurement.  The chapter Loop instruments shows what a long {@sample-time|sample time} does to a closed loop.",
  },
  {
    id: "no-closed-loop-run",
    title: "Closed-loop behavior",
    body: "The margins are read from the construction; the loop is neither closed nor "
      + "integrated here, so that the margins are not confirmed by a closed-loop run.  Choupo "
      + "runs closed loops (`choupoCtrl` and the PID; tutorials/ctrl/), and the numbers K, "
      + "\\(\\tau\\) and \\(\\theta\\) are identified by the engine from a step response in the "
      + "`reactionCurve` property operation (src/propertyOps/ReactionCurve.H), which also "
      + "publishes three cited tuning rules (src/propertyOps/ReactionCurve.H:137) and their "
      + "disagreement.  The chapter Test and tune records such a {@process-reaction-curve|reaction curve} and closes the loop with "
      + "each rule.",
  },
  {
    id: "theory-guide-gap",
    title: "Theory Guide coverage",
    body: "The Theory Guide destination of this chapter is the PID chapter (ch:pid), which "
      + "derives the controller whose three terms are drawn here.  It does not treat the "
      + "frequency response, whose derivations are this chapter's own.",
  },
];

/** Problems at the foot of the chapter (ids kept from the earlier form). */
export const BODE_QUIZ: readonly QuizQuestion[] = [
  {
    id: "sine-in-sine-out", steps: [1],
    q: "A stable linear time-invariant process is driven by a steady sine wave.  What is the outlet once the transient has decayed?",
    options: [
      "A sine wave of a different frequency",
      "A distorted wave with harmonics",
      "A sine wave of the same frequency, changed only in amplitude and in phase",
      "A constant",
    ],
    correct: 2,
    feedback: "Linearity keeps frequency and shape, time invariance keeps the answer the same each cycle, and stability lets the transient decay; only the swing and the lag change (frequency response of a linear system).",
    origins: ["page"],
  },
  {
    id: "log-axes", steps: [2],
    q: "Why are magnitude and frequency drawn on logarithmic axes?",
    options: [
      "Because the amplitude ratios of blocks in series multiply, so that on logarithmic axes a loop is drawn by stacking blocks",
      "Because chemical processes are nonlinear",
      "Because a linear axis cannot show negative values",
      "Only for the smoothness of the curves",
    ],
    correct: 0,
    feedback: "Amplitude ratios multiply and phases add; the logarithm turns the multiplication into addition, and a loop spans decades of frequency that a linear axis cannot hold (logarithmic axes and the decibel).",
    origins: ["page"],
  },
  {
    id: "corner", steps: [4],
    q: "For a first-order lag, what holds at the corner, omega times tau = 1?",
    options: [
      "The magnitude is zero and the phase is -180 degrees",
      "The true curve is 3 dB below the crossing of the asymptotes and half of the total phase is spent",
      "The magnitude is flat and the phase is zero",
      "The loop is unstable",
    ],
    correct: 1,
    feedback: "The two asymptotes meet at the corner, and the true curve lies 3 dB below their intersection, with half of the total phase lag, -45 degrees (corner frequency and asymptotes).",
    origins: ["page"],
  },
  {
    id: "integral-costs-phase", steps: [6],
    q: "Which statement about PID action on the Bode diagram holds?",
    options: [
      "Integral action is large at low frequency and costs phase margin; derivative action adds phase and amplifies noise",
      "Derivative action costs phase margin",
      "Integral action is large at high frequency",
      "Neither term affects the phase",
    ],
    correct: 0,
    feedback: "Integral action removes offset at low frequency and contributes up to -90 degrees of phase; derivative action grows at high frequency, adding up to +90 degrees and amplifying measurement noise (the PID controller as a block).",
    origins: ["page"],
  },
  {
    id: "margins", steps: [7, 8],
    q: "Under what condition is a reading of the gain and phase margins as stability safe?",
    options: [
      "Always: they are a universal test",
      "When the open loop is stable and its phase crosses -180 degrees once, falling",
      "When the dead time is zero",
      "When the controller has no integral term",
    ],
    correct: 1,
    feedback: "The Bode reading is a special case of Nyquist's criterion.  A resonance, an unstable open loop or a magnitude curve crossing 0 dB three times can make it report a stable loop that is not (validity of the margin criterion).",
    origins: ["page"],
  },
];
