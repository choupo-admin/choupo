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
  BodeTool -- the frequency-response chapter: an engineering handbook chapter
  of process control with a live engine (C535, docs/design/c535-handbook-chapter.md).
  The prose is DATA (bodeLesson.ts), the arithmetic is bodeMath.ts's;
  LessonDocument draws the chapter.

  FORM.  The opening paragraph (the summary), then the measured Bode diagram
  of a stirred tank with its control, drawn by the engine at once; one section
  per quantity (frequency response, the decibel, the first-order lag, the
  corner, gain / integrator / dead time, the PID block, the open loop and its
  margins, the validity of the criterion), each with a worked example; problems
  and limits last.

  TWO PLANES, kept apart.  PLANE A, MEASURED: `ctrl19_freq_response_cstr` is a
  stirred tank with a sinusoidal tracer substitution on its feed and a
  `frequencyResponse {}` block that least-squares fits a + b sin(wt) +
  c cos(wt) to the outlet; one run is one point.  The chapter sweeps the drive
  frequency with `useEngineSeries` (seven runs of choupoCtrl in the browser,
  each with its own time step and run length) and plots what the engine
  published.  The tank's time constant scales the case's authored holdup.

  PLANE B, CONSTRUCTED.  Under a banner that says so, the classical
  arithmetic: the four elements, the open loop, the two crossovers and the two
  margins.  Nothing in src/ computes any of it (bodeMath.ts's header carries the
  search and its date).  The authority to draw it is EpsilonNtuTool's, restated
  there: method geometry a tool may own where the engine's own answer is the
  judge, and the judge exists for the first-order lag only; the measured points
  are laid on that curve and the largest disagreement is printed as a number.

  THE TWO PLOTS ARE INLINE SVG: plotly cannot load in the node test
  environment and `bodeMath` must stay importable by the tests that pin it.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Alert, Box, Group, Loader, SegmentedControl, Stack, Table, Text, Title,
} from "@mantine/core";

import { Tex } from "./lessonStep.js";
import { BODE_LIMITS, BODE_OPENING, BODE_QUIZ, BODE_STEPS } from "./bodeLesson.js";
import { KnobSlider, PanelNote, type PanelKnob } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { useEngineSeries } from "../../case/engineSeries.js";
import { ink } from "../../theme/inks.js";
import {
  BODE_WITNESS, FIT_CYCLES, SAMPLING_PHASE_BIAS_RAD, STEPS_PER_PERIOD,
  WITNESS_DRIVE_AMPLITUDE_KMOL_S, WITNESS_TAU_S,
  bodeOverrides, bodeSweepGrid, combine, controllerResponse, dB,
  deadTimeResponse, firstOrderLagResponse, gainResponse, integratorResponse,
  loopWindow, margins, openLoopResponse, parallelGains, processResponse,
  readMeasuredPoint, startsBeyondMinus180, toDeg,
  type ControllerMode, type LoopSpec, type MeasuredPoint, type Response,
} from "./bodeMath.js";
import { OriginMark, type EngineRun } from "./origin.js";

// ---- Drawing constants ------------------------------------------------------

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const ELEMENT = "var(--mantine-color-dimmed)";

/** The inks of the two planes, resolved at render time (theme/inks). */
const inks = () => ({
  measured: ink("info"), constructed: ink("warning"), mark: ink("experimental"),
});

const VW = 760;                 // viewBox width
const PANEL_H = 190;            // one panel (magnitude or phase)
const X0 = 62, X1 = VW - 14;

/** Decade grid lines inside [wLo, wHi], as powers of ten. */
function decades(wLo: number, wHi: number): number[] {
  const out: number[] = [];
  for (let e = Math.ceil(Math.log10(wLo)); e <= Math.floor(Math.log10(wHi)); ++e)
    out.push(Math.pow(10, e));
  return out;
}

interface Axes {
  x: (w: number) => number;
  yMag: (db: number) => number;
  yPhase: (deg: number) => number;
  magTicks: number[];
  phaseTicks: number[];
  magTop: number;
  magBot: number;
  phaseTop: number;
  phaseBot: number;
}

function makeAxes(
  wLo: number, wHi: number, magTop: number, magBot: number,
  phaseTop: number, phaseBot: number,
): Axes {
  const lx0 = Math.log10(wLo), lx1 = Math.log10(wHi);
  const x = (w: number) => X0 + ((X1 - X0) * (Math.log10(w) - lx0)) / (lx1 - lx0);
  const yMag = (db: number) =>
    14 + (PANEL_H - 42) * (1 - (db - magBot) / (magTop - magBot));
  const yPhase = (deg: number) =>
    14 + (PANEL_H - 42) * (1 - (deg - phaseBot) / (phaseTop - phaseBot));
  const magTicks: number[] = [];
  const stepDb = (magTop - magBot) > 160 ? 40 : 20;
  for (let v = Math.ceil(magBot / stepDb) * stepDb; v <= magTop; v += stepDb)
    magTicks.push(v);
  const phaseTicks: number[] = [];
  const stepDeg = (phaseTop - phaseBot) > 360 ? 90 : 45;
  for (let v = Math.ceil(phaseBot / stepDeg) * stepDeg; v <= phaseTop; v += stepDeg)
    phaseTicks.push(v);
  return { x, yMag, yPhase, magTicks, phaseTicks, magTop, magBot, phaseTop, phaseBot };
}

/** One panel's frame: decade verticals, value horizontals, axis labels. */
function Frame({ ax, wLo, wHi, kind, label }: {
  ax: Axes; wLo: number; wHi: number;
  kind: "mag" | "phase"; label: string;
}): JSX.Element {
  const ticks = kind === "mag" ? ax.magTicks : ax.phaseTicks;
  const y = kind === "mag" ? ax.yMag : ax.yPhase;
  return (
    <>
      {decades(wLo, wHi).map((w) => (
        <line key={`d${w}`} x1={ax.x(w)} x2={ax.x(w)}
          y1={y(kind === "mag" ? ax.magTop : ax.phaseTop)}
          y2={y(kind === "mag" ? ax.magBot : ax.phaseBot)}
          stroke={GRID} strokeWidth={1} />
      ))}
      {ticks.map((v) => (
        <g key={`t${v}`}>
          <line x1={X0} x2={X1} y1={y(v)} y2={y(v)} stroke={GRID}
            strokeWidth={1} strokeDasharray={v === 0 ? "" : "2 4"} />
          <text x={X0 - 6} y={y(v) + 3} textAnchor="end" fontSize={9} fill={INK}>
            {v}
          </text>
        </g>
      ))}
      <text x={X0 - 52} y={14} fontSize={9} fill={INK}>{label}</text>
    </>
  );
}

/** A polyline over the drawn window, one point per pixel column. */
function curve(
  ax: Axes, wLo: number, wHi: number,
  value: (w: number) => number, y: (v: number) => number,
  windowLo: number, windowHi: number,
): string {
  const n = 320;
  const pts: string[] = [];
  for (let i = 0; i <= n; ++i) {
    const w = wLo * Math.pow(wHi / wLo, i / n);
    const v = value(w);
    //  A value outside the drawn window is left out, never drawn as a flat line at its edge.
    if (!Number.isFinite(v) || v < windowLo || v > windowHi) continue;
    pts.push(`${ax.x(w).toFixed(2)},${y(v).toFixed(2)}`);
  }
  return pts.join(" ");
}

// ---- Knob descriptors -------------------------------------------------------

const TAU_KNOB: PanelKnob = {
  id: "tau", label: "tank time constant τ = N/F", min: 30, max: 1200, step: 10,
  unit: "s",
  why: "Scales the witness tank's authored holdup, so the residence time N/F "
    + "moves and every flow stays where it was.  The measured points slide "
    + "along the frequency axis; the curve's shape is fixed, because a "
    + "first-order lag depends on ω and τ only through their product.",
};

const LOOP_KNOBS: PanelKnob[] = [
  { id: "K", label: "process gain K", min: 0.1, max: 10, step: 0.1,
    why: "Moves the whole magnitude curve up or down and leaves the phase "
      + "curve unchanged; the gain crossover slides along the curve and the "
      + "phase margin changes with it." },
  { id: "tau", label: "process time constant τ", min: 1, max: 600, step: 1,
    unit: "s",
    why: "The lag's corner: the frequency from which the magnitude falls at "
      + "−20 dB/decade and at which the phase is −45°." },
  { id: "theta", label: "dead time θ", min: 0, max: 300, step: 1, unit: "s",
    why: "Leaves the magnitude curve unchanged and lowers the phase curve "
      + "by ωθ; a larger dead time moves the phase crossover to lower "
      + "frequency." },
  { id: "Kc", label: "controller gain K_c", min: 0.1, max: 20, step: 0.1,
    why: "The gain the operator adjusts: a larger value gives a faster "
      + "loop at the cost of gain margin." },
  { id: "tauI", label: "integral time τ_I", min: 1, max: 2000, step: 1,
    unit: "s",
    why: "A small τ_I is strong integral action: more low-frequency gain, "
      + "and up to 90° of additional lag where it acts." },
  { id: "tauD", label: "derivative time τ_D", min: 0, max: 300, step: 1,
    unit: "s",
    why: "Adds phase near the crossover and raises the magnitude at high "
      + "frequency, which is also the amplification of measurement noise." },
];

type LoopKnobs = { K: number; tau: number; theta: number;
  Kc: number; tauI: number; tauD: number };

const LOOP_DEFAULTS: LoopKnobs = {
  K: 2, tau: 240, theta: 30, Kc: 1.5, tauI: 240, tauD: 0,
};

// ---- The measured plane -----------------------------------------------------

function MeasuredChart({ tauS, measured }: {
  tauS: number; measured: (MeasuredPoint | null)[];
}): JSX.Element {
  const { measured: MEASURED, constructed: CONSTRUCTED } = inks();
  //  A FIXED axis is safe HERE and nowhere else on this page: the window is
  //  set in w*tau (0.02 to 50), and a first-order lag's curve is universal in
  //  that product — it can never leave [0, -34] dB or [0, -89] deg over this
  //  span, whatever tau the reader chooses.  The loop chart below has no such
  //  guarantee and measures its own range.
  const wLo = 0.02 / tauS, wHi = 50 / tauS;
  const ax = makeAxes(wLo, wHi, 6, -40, 10, -100);
  const lag = (w: number) => firstOrderLagResponse(tauS, w);
  const shown = measured.filter((m): m is MeasuredPoint => m !== null);
  return (
    <svg viewBox={`0 0 ${VW} ${2 * PANEL_H}`} width="100%"
      preserveAspectRatio="xMidYMid meet" role="img"
      aria-label="Measured Bode diagram of the stirred tank">
      <g>
        <Frame ax={ax} wLo={wLo} wHi={wHi} kind="mag" label="magnitude [dB]" />
        <polyline fill="none" stroke={CONSTRUCTED} strokeWidth={1.6}
          points={curve(ax, wLo, wHi, (w) => dB(lag(w).mag), ax.yMag, -40, 6)} />
        {shown.map((m) => (
          <circle key={`m${m.wtau}`} cx={ax.x(m.omegaRadS)}
            cy={ax.yMag(Math.max(-40, dB(m.amplitudeRatio)))} r={3.4}
            fill={MEASURED} />
        ))}
      </g>
      <g transform={`translate(0, ${PANEL_H})`}>
        <Frame ax={ax} wLo={wLo} wHi={wHi} kind="phase" label="phase [°]" />
        <polyline fill="none" stroke={CONSTRUCTED} strokeWidth={1.6}
          points={curve(ax, wLo, wHi, (w) => toDeg(lag(w).phaseRad),
            ax.yPhase, -100, 10)} />
        {shown.map((m) => (
          <circle key={`p${m.wtau}`} cx={ax.x(m.omegaRadS)}
            cy={ax.yPhase(toDeg(m.phaseRad))} r={3.4} fill={MEASURED} />
        ))}
        {decades(wLo, wHi).map((w) => (
          <text key={`lx${w}`} x={ax.x(w)} y={PANEL_H - 16} textAnchor="middle"
            fontSize={9} fill={INK}>{w.toExponential(0)}</text>
        ))}
        <text x={(X0 + X1) / 2} y={PANEL_H - 4} textAnchor="middle" fontSize={9}
          fill={INK}>ω [rad/s]</text>
      </g>
    </svg>
  );
}

// ---- The constructed plane --------------------------------------------------

function LoopChart({ spec, showElements }: {
  spec: LoopSpec; showElements: boolean;
}): JSX.Element {
  const { measured: MEASURED, constructed: CONSTRUCTED, mark: MARK } = inks();
  const { wLo, wHi } = loopWindow(spec);
  const m = margins(spec, wLo, wHi);
  const L = (w: number) => openLoopResponse(spec, w);

  //  THE AXES FOLLOW THE CURVE, because a fixed axis silently CLAMPS.  A
  //  clamped curve is drawn as a flat line along the edge of the panel, which
  //  is not "off the top" to a reader — it looks like a real plateau, and a
  //  plateau in a magnitude curve means something quite different.  Both
  //  ranges are rounded outwards to whole tick spacings so the gridlines stay
  //  on round numbers, and both always CONTAIN their reading line (0 dB and
  //  −180°) or the margin would have nothing to be measured from.
  const sampled = Array.from({ length: 240 }, (_, i) =>
    L(wLo * Math.pow(wHi / wLo, i / 239)));
  const dbs = sampled.map((r) => dB(r.mag)).filter(Number.isFinite);
  const degs = sampled.map((r) => toDeg(r.phaseRad)).filter(Number.isFinite);
  const roundOut = (v: number, step: number, up: boolean) =>
    step * (up ? Math.ceil(v / step) : Math.floor(v / step));
  const magTop = Math.max(20, roundOut(Math.max(...dbs, 0) + 6, 20, true));
  const magBot = Math.min(-20, roundOut(Math.min(...dbs, 0) - 6, 20, false));
  const phaseTop = Math.min(0, roundOut(Math.max(...degs, -180), 45, true));
  const phaseBot = Math.max(-720,
    Math.min(-225, roundOut(Math.min(...degs, -180) - 10, 45, false)));
  const ax = makeAxes(wLo, wHi, magTop, magBot, phaseTop, phaseBot);

  //  Each element drawn ALONE, as a dashed grey curve, so a reader can see
  //  the loop above it as the SUM of these on the log axes.  The controller's
  //  own gain is shown with the process gain (they are one flat line; drawing
  //  two would suggest they are separable on the diagram, and they are not).
  const elements: { key: string; r: (w: number) => Response }[] = [];
  if (showElements) {
    const flat = combine(gainResponse(spec.process.K),
      spec.controller.mode === "off" ? { mag: 1, phaseRad: 0 }
        : gainResponse(spec.controller.Kc));
    elements.push({ key: "gain", r: () => flat });
    elements.push({ key: "lag", r: (w) => firstOrderLagResponse(spec.process.tauS, w) });
    if (spec.process.integrating)
      elements.push({ key: "int", r: integratorResponse });
    if (spec.process.thetaS > 0)
      elements.push({ key: "dead", r: (w) => deadTimeResponse(spec.process.thetaS, w) });
    if (spec.controller.mode !== "off" && spec.controller.mode !== "P")
      elements.push({ key: "ctrl",
        r: (w) => controllerResponse({ ...spec.controller, Kc: 1 }, w) });
  }

  const markers = (
    <>
      {m.gain.found && (
        <line x1={ax.x(m.gain.omegaRadS)} x2={ax.x(m.gain.omegaRadS)}
          y1={14} y2={PANEL_H - 28} stroke={MARK} strokeWidth={1.2}
          strokeDasharray="4 3" />
      )}
      {m.phase.found && (
        <line x1={ax.x(m.phase.omegaRadS)} x2={ax.x(m.phase.omegaRadS)}
          y1={14} y2={PANEL_H - 28} stroke={MEASURED} strokeWidth={1.2}
          strokeDasharray="1 3" />
      )}
    </>
  );

  return (
    <svg viewBox={`0 0 ${VW} ${2 * PANEL_H}`} width="100%"
      preserveAspectRatio="xMidYMid meet" role="img"
      aria-label="Constructed open-loop Bode diagram with margins">
      <g>
        <Frame ax={ax} wLo={wLo} wHi={wHi} kind="mag" label="|L| [dB]" />
        {elements.map((e) => (
          <polyline key={e.key} fill="none" stroke={ELEMENT} strokeWidth={1}
            strokeDasharray="3 3" opacity={0.85}
            points={curve(ax, wLo, wHi, (w) => dB(e.r(w).mag), ax.yMag,
              magBot, magTop)} />
        ))}
        <polyline fill="none" stroke={CONSTRUCTED} strokeWidth={1.8}
          points={curve(ax, wLo, wHi, (w) => dB(L(w).mag), ax.yMag,
            magBot, magTop)} />
        {markers}
        {m.phase.found && Number.isFinite(m.gainMarginDb) && (
          <line x1={ax.x(m.phase.omegaRadS)} x2={ax.x(m.phase.omegaRadS)}
            y1={ax.yMag(0)} y2={ax.yMag(Math.max(magBot, -m.gainMarginDb))}
            stroke={MEASURED} strokeWidth={3} />
        )}
        <text x={X1} y={14} textAnchor="end" fontSize={9} fill={INK}>
          0 dB is the gain-crossover line
        </text>
      </g>
      <g transform={`translate(0, ${PANEL_H})`}>
        <Frame ax={ax} wLo={wLo} wHi={wHi} kind="phase" label="∠L [°]" />
        <line x1={X0} x2={X1} y1={ax.yPhase(-180)} y2={ax.yPhase(-180)}
          stroke={MEASURED} strokeWidth={1.2} />
        {elements.map((e) => (
          <polyline key={e.key} fill="none" stroke={ELEMENT} strokeWidth={1}
            strokeDasharray="3 3" opacity={0.85}
            points={curve(ax, wLo, wHi, (w) => toDeg(e.r(w).phaseRad),
              ax.yPhase, phaseBot, phaseTop)} />
        ))}
        <polyline fill="none" stroke={CONSTRUCTED} strokeWidth={1.8}
          points={curve(ax, wLo, wHi, (w) => toDeg(L(w).phaseRad),
            ax.yPhase, phaseBot, phaseTop)} />
        {markers}
        {m.gain.found && Number.isFinite(m.phaseMarginDeg) && (
          <line x1={ax.x(m.gain.omegaRadS)} x2={ax.x(m.gain.omegaRadS)}
            y1={ax.yPhase(-180)}
            y2={ax.yPhase(Math.max(phaseBot, -180 + m.phaseMarginDeg))}
            stroke={MARK} strokeWidth={3} />
        )}
        {decades(wLo, wHi).map((w) => (
          <text key={`lx${w}`} x={ax.x(w)} y={PANEL_H - 16} textAnchor="middle"
            fontSize={9} fill={INK}>{w.toExponential(0)}</text>
        ))}
        <text x={(X0 + X1) / 2} y={PANEL_H - 4} textAnchor="middle" fontSize={9}
          fill={INK}>ω [rad/s]</text>
      </g>
    </svg>
  );
}
// ---- The chapter -------------------------------------------------------------

const BORDER = "1px solid var(--mantine-color-default-border)";
const CARD = { border: BORDER, borderRadius: 6 } as const;
const MONO = { size: "xs", ff: "monospace" } as const;

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const PENDING = (
  <Text size="sm" c="dimmed">
    The engine's runs for this example have not finished; the numbers appear when they have.
  </Text>
);

export function BodeTool(): JSX.Element {
  // ---- Plane A: the engine sweep -------------------------------------------
  const [tauS, setTauS] = useState(WITNESS_TAU_S);
  const N_POINTS = 7, WTAU_LO = 0.1, WTAU_HI = 10;
  const grid = useMemo(
    () => bodeSweepGrid(tauS, N_POINTS, WTAU_LO, WTAU_HI), [tauS]);
  const points = useMemo(() => grid.map((p) => ({
    label: `ω·τ = ${p.wtau.toFixed(3)}`,
    overrides: bodeOverrides(p, tauS),
  })), [grid, tauS]);
  const series = useEngineSeries(
    BODE_WITNESS, points, `bode:${tauS}:${N_POINTS}`, "choupoCtrl");

  const measured = useMemo(
    () => grid.map((p, i) => readMeasuredPoint(series.results[i]?.kpis, p)),
    [grid, series.results]);

  /** The largest gap between an engine point and the constructed first-order
   *  curve at the same frequency: printed, never asserted. */
  const agreement = useMemo(() => {
    let dAr = 0, dPhiDeg = 0, worstResidual = 0, n = 0;
    for (const m of measured) {
      if (!m) continue;
      const ref = firstOrderLagResponse(tauS, m.omegaRadS);
      dAr = Math.max(dAr, Math.abs(m.amplitudeRatio - ref.mag));
      dPhiDeg = Math.max(dPhiDeg, Math.abs(toDeg(m.phaseRad - ref.phaseRad)));
      if (Number.isFinite(m.residual))
        worstResidual = Math.max(worstResidual, m.residual);
      ++n;
    }
    return { dAr, dPhiDeg, worstResidual, n };
  }, [measured, tauS]);

  // ---- Plane B: the construction -------------------------------------------
  const [knobs, setKnobs] = useState<LoopKnobs>(LOOP_DEFAULTS);
  const [mode, setMode] = useState<ControllerMode>("PI");
  const [integrating, setIntegrating] = useState(false);
  const [showElements, setShowElements] = useState(true);

  const spec: LoopSpec = useMemo(() => ({
    process: { K: knobs.K, tauS: knobs.tau, thetaS: knobs.theta, integrating },
    controller: { mode, Kc: knobs.Kc, tauIS: knobs.tauI, tauDS: knobs.tauD },
  }), [knobs, mode, integrating]);
  const window_ = useMemo(() => loopWindow(spec), [spec]);
  const m = useMemo(
    () => margins(spec, window_.wLo, window_.wHi), [spec, window_]);
  //  C259 audit F5: the defaults with "+ integrator" start beyond −180°.
  const beyond = useMemo(
    () => startsBeyondMinus180(spec, window_.wLo), [spec, window_]);
  const gains = useMemo(() => parallelGains(spec.controller), [spec]);

  // ---- origin marks -------------------------------------------------------
  const engineRun: EngineRun = {
    mode: "live", case: BODE_WITNESS, busy: series.busy,
    responds: ["tank time constant"], runKey: `${tauS}:${N_POINTS}`,
  };
  const setTau = ["tank time constant"];

  // ---- the measured figure (first on the screen) --------------------------
  const figure = (
    <Box data-bode-card="measured">
      <Box component="figure" m={0} style={{ minWidth: 0 }}>
        <Box style={{ display: "grid", gap: 16, gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
          <Stack gap={8}>
            <OriginMark of="assumption" note="the tank's τ, set by the control" />
            <KnobSlider knob={TAU_KNOB} value={tauS} showWhy
              onChange={(v) => setTauS(v)} />
            {series.busy && (
              <Group gap={6}>
                <Loader size="xs" />
                <Text size="xs" c="dimmed">
                  measuring point {Math.min(series.done + 1, N_POINTS)} of {N_POINTS}
                </Text>
              </Group>
            )}
            <PanelNote>
              Each run writes nine declared scalars into the witness dicts: the drive
              frequency (twice, the carrier mirrors it), the end time, the time step,
              the cycles discarded and fitted, and the tank&apos;s authored holdup
              for τ (the two mole numbers and the volume, scaled together).  The same
              nine edits made by hand in the case directory give the same answer.
            </PanelNote>
            <PanelNote>
              Drive amplitude {WITNESS_DRIVE_AMPLITUDE_KMOL_S.toExponential(1)} kmol/s,
              declared by the case; the amplitude ratio is the engine&apos;s fitted
              outlet amplitude divided by it.
            </PanelNote>
            <PanelNote>
              The same sweep exists as a case run without the browser:{" "}
              <Text span ff="monospace" size="xs">tutorials/ctrl/ctrl20_bode_cstr</Text>{" "}
              drives four frequencies from a{" "}
              <Text span ff="monospace" size="xs">system/outerDict</Text> sweep and
              writes the Bode table as a CSV, with the first-order closed forms pinned
              as anchors in its golden.  This chapter differs in one respect: each
              point has its own time step and run length instead of one clock for all.
            </PanelNote>
          </Stack>
          <Box>
            <OriginMark of={["engine", "page"]} run={engineRun} set={setTau}
              arithmetic="curve: AR = 1/√(1+(ωτ)²), φ = −arctan(ωτ)" />
            <MeasuredChart tauS={tauS} measured={measured} />
          </Box>
        </Box>
        <Text component="figcaption" size="xs" c="dimmed" mt={4}
          style={{ whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.35 }}>
          Measured Bode diagram of the stirred tank.  Points: the engine&apos;s fit at
          seven drive frequencies, ωτ from 0.1 to 10 (case{" "}
          <Text span ff="monospace" size="xs">tutorials/{BODE_WITNESS}</Text>).
          Line: the first-order closed form of section &quot;The first-order lag of a
          stirred tank&quot; at the same τ, evaluated by this chapter.
        </Text>
      </Box>
      {series.failures.length > 0 && (
        <Alert color="orange" variant="light" title="Points the engine refused">
          {series.failures.map((f) => (
            <Text key={f.label} size="xs" ff="monospace">{f.label}: {f.message}</Text>
          ))}
        </Alert>
      )}
    </Box>
  );

  const mid = measured[3] ?? null;                 // ωτ = 1 exactly (grid of 7, 0.1 .. 10)
  const midRef = mid ? firstOrderLagResponse(tauS, mid.omegaRadS) : null;
  const dg = (v: number, d = 3): string => (Number.isFinite(v) ? v.toFixed(d) : "—");
  const de = (v: number, d = 3): string => (Number.isFinite(v) ? v.toExponential(d) : "—");

  // ---- Example 1: one run -------------------------------------------------
  const example1 = (
    <Example n={1} title="One run of the engine at the corner frequency">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["engine", "assumption"]} run={engineRun} set={setTau} />
        <OriginMark of="page" arithmetic="reference values: AR = 1/√2, φ = −45°; bias −π/1000" />
      </Group>
      {!(mid && midRef && grid[3]) ? PENDING : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            τ = {dg(tauS, 1)} s;  ωτ = {dg(grid[3].wtau, 3)};  ω = {de(mid.omegaRadS, 3)} rad/s;
            {" "}period = {dg(grid[3].periodS, 1)} s;  {grid[3].discardCycles} cycles discarded,
            {" "}{FIT_CYCLES} fitted;  Δt = {dg(grid[3].deltaTS, 3)} s;  {grid[3].steps} steps.{" "}
            AR = {dg(mid.amplitudeRatio, 4)};  φ = {dg(toDeg(mid.phaseRad), 3)}°;  fit_residual_rel = {de(mid.residual, 2)}
          </Text>
          <Text size="sm">
            At ωτ = 1 the closed form of the first-order lag gives AR = {dg(midRef.mag, 4)} and φ = {dg(toDeg(midRef.phaseRad), 3)}°.
            The engine&apos;s phase differs by {dg(toDeg(mid.phaseRad - midRef.phaseRad), 3)}°, the bias of the sampled drive stated under
            &quot;Phase bias of the measurement&quot; in Limits ({dg(toDeg(SAMPLING_PHASE_BIAS_RAD), 3)}° for {STEPS_PER_PERIOD} steps per period).
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 2: decibels ------------------------------------------------
  const rows2 = [0, 3, 6].map((i) => ({ i, p: grid[i]!, mp: measured[i] ?? null }));
  const example2 = (
    <Example n={2} title="Measured amplitude ratios in decibels">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["engine", "assumption"]} run={engineRun} set={setTau} />
        <OriginMark of="page" arithmetic="dB = 20·log10(AR)" />
      </Group>
      {rows2.some((r) => !r.mp) ? PENDING : (
        <>
          <Table withTableBorder data-example-table="">
            <Table.Thead>
              <Table.Tr><Table.Th>ωτ</Table.Th><Table.Th>AR (engine)</Table.Th><Table.Th>20 log10 AR, dB</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows2.map((r) => (
                <Table.Tr key={r.i}>
                  <Table.Td>{dg(r.p.wtau, 3)}</Table.Td>
                  <Table.Td>{dg(r.mp!.amplitudeRatio, 4)}</Table.Td>
                  <Table.Td>{dg(dB(r.mp!.amplitudeRatio), 3)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <Text size="sm">
            Two such tanks in series have the square of the amplitude ratio and twice the decibels: at ωτ = 1,
            AR = {dg(rows2[1]!.mp!.amplitudeRatio ** 2, 4)} and {dg(2 * dB(rows2[1]!.mp!.amplitudeRatio), 3)} dB.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 3: the sweep against the closed form -----------------------
  const example3 = (
    <Example n={3} title="The sweep against the first-order closed form">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["engine", "page", "assumption"]} run={engineRun} set={setTau}
          arithmetic="AR = 1/√(1+(ωτ)²), φ = −arctan(ωτ)" />
      </Group>
      {agreement.n === 0 ? PENDING : (
        <>
          <Box style={{ overflowX: "auto" }}>
            <Table withTableBorder data-example-table="">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>ωτ</Table.Th><Table.Th>ω, rad/s</Table.Th>
                  <Table.Th>AR engine</Table.Th><Table.Th>AR formula</Table.Th>
                  <Table.Th>φ engine, °</Table.Th><Table.Th>φ formula, °</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {grid.map((p, i) => {
                  const mp: MeasuredPoint | null = measured[i] ?? null;
                  const ref = firstOrderLagResponse(tauS, p.omegaRadS);
                  return (
                    <Table.Tr key={p.wtau}>
                      <Table.Td>{dg(p.wtau, 3)}</Table.Td>
                      <Table.Td>{de(p.omegaRadS, 3)}</Table.Td>
                      <Table.Td>{mp ? dg(mp.amplitudeRatio, 4) : "—"}</Table.Td>
                      <Table.Td>{dg(ref.mag, 4)}</Table.Td>
                      <Table.Td>{mp ? dg(toDeg(mp.phaseRad), 3) : "—"}</Table.Td>
                      <Table.Td>{dg(toDeg(ref.phaseRad), 3)}</Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          </Box>
          <Text size="sm">
            Worst of the {agreement.n} point{agreement.n === 1 ? "" : "s"} run so far: the amplitude ratio
            differs by {de(agreement.dAr, 2)} and the phase by {dg(agreement.dPhiDeg, 3)}°.  The largest share of the
            outlet&apos;s variance that the single sinusoid leaves unexplained (the engine&apos;s{" "}
            <Text span ff="monospace" size="xs">fit_residual_rel</Text>) is {de(agreement.worstResidual, 2)}.
            The phase difference is the measurement&apos;s own lag: the drive is held constant across each step of
            length Δt and trails the continuous sinusoid by half a step, so that the fitted phase carries{" "}
            <Tex mode="inline" src={String.raw`-\omega\,\Delta t/2`} /> = <Tex mode="inline" src={`-\\pi/${STEPS_PER_PERIOD}`} />{" "}
            = {de(SAMPLING_PHASE_BIAS_RAD, 3)} rad = {dg(Math.abs(toDeg(SAMPLING_PHASE_BIAS_RAD)), 3)}° at every point.
            It is shown and left uncorrected.
          </Text>
          <Text size="xs" c="dimmed">
            Run design, per point: {FIT_CYCLES} cycles fitted after whole cycles covering eight time constants of
            start-up ({grid.at(0)?.discardCycles ?? 1} at the slowest point, {grid.at(-1)?.discardCycles ?? 1} at the
            fastest), {STEPS_PER_PERIOD} accepted steps per period.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 4: asymptotes ------------------------------------------------
  const lo = measured[0] ?? null, hi = measured[6] ?? null, midA = measured[3] ?? null;
  const example4 = (
    <Example n={4} title="Asymptotes and the corner from the engine's points">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["engine", "assumption"]} run={engineRun} set={setTau} />
        <OriginMark of="page" arithmetic="asymptotes: AR → 1, φ → 0 (ωτ ≪ 1); AR → 1/(ωτ), φ → −90° (ωτ ≫ 1); corner ω = 1/τ" />
      </Group>
      {!(lo && hi && midA) ? PENDING : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            corner 1/τ = {de(1 / tauS, 3)} rad/s;{" "}
            ωτ = {dg(grid[0]!.wtau, 2)}: AR = {dg(lo.amplitudeRatio, 4)} (asymptote 1), φ = {dg(toDeg(lo.phaseRad), 2)}° (asymptote 0°);{" "}
            ωτ = {dg(grid[6]!.wtau, 1)}: AR = {dg(hi.amplitudeRatio, 4)} (asymptote {dg(1 / grid[6]!.wtau, 4)}), φ = {dg(toDeg(hi.phaseRad), 2)}° (asymptote −90°);{" "}
            slope from ωτ = 1 to 10: ({dg(dB(hi.amplitudeRatio), 2)} − {dg(dB(midA.amplitudeRatio), 2)}) dB / 1 decade = {dg(dB(hi.amplitudeRatio) - dB(midA.amplitudeRatio), 2)} dB/decade
          </Text>
          <Text size="sm">
            At the corner the engine&apos;s amplitude ratio is {dg(midA.amplitudeRatio, 4)}, that is {dg(dB(midA.amplitudeRatio), 3)} dB,
            against the {dg(dB(Math.SQRT1_2), 4)} dB of the closed form; the slope over the last decade approaches
            −20 dB/decade from above as ωτ grows.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 5: the elements at the corner of the process lag -----------
  const wRef = 1 / spec.process.tauS;
  const gpRef: Response = processResponse(spec.process, wRef);
  const example5 = (
    <Example n={5} title="The elements of the loop at the corner of the process lag">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["page", "assumption"]} set={["K", "τ", "θ", "integrator"]}
          arithmetic="G_p = K · 1/(τs+1) · [1/s] · exp(−θs) at s = i/τ" />
      </Group>
      <Text {...MONO} data-example-arithmetic="">
        ω = 1/τ = {de(wRef, 3)} rad/s;  gain K = {dg(spec.process.K, 2)}: {dg(dB(gainResponse(spec.process.K).mag), 2)} dB, 0°;{" "}
        lag: {dg(dB(firstOrderLagResponse(spec.process.tauS, wRef).mag), 2)} dB, {dg(toDeg(firstOrderLagResponse(spec.process.tauS, wRef).phaseRad), 1)}°;{" "}
        {spec.process.integrating
          ? <>integrator: {dg(dB(integratorResponse(wRef).mag), 2)} dB, −90°;{" "}</>
          : null}
        {spec.process.thetaS > 0
          ? <>dead time θ = {dg(spec.process.thetaS, 0)} s: 0 dB, {dg(toDeg(deadTimeResponse(spec.process.thetaS, wRef).phaseRad), 2)}°;{" "}</>
          : <>no dead time;{" "}</>}
        process: {dg(dB(gpRef.mag), 2)} dB, {dg(toDeg(gpRef.phaseRad), 1)}°
      </Text>
      <Text size="sm">
        The decibels of the elements add and so do their phases; the dead time contributes only to the phase.
      </Text>
    </Example>
  );

  // ---- Example 6: the controller ------------------------------------------
  const gcRef: Response = controllerResponse(spec.controller, wRef);
  const wCancel = mode === "PID" && spec.controller.tauDS > 0
    ? 1 / Math.sqrt(spec.controller.tauIS * spec.controller.tauDS) : NaN;
  const gcCancel = Number.isFinite(wCancel) ? controllerResponse(spec.controller, wCancel) : null;
  const example6 = (
    <Example n={6} title="The controller as a block, and its gains in the engine's dict">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["page", "assumption"]} set={["controller", "K_c", "τ_I", "τ_D"]}
          arithmetic="K_p = K_c, K_i = K_c/τ_I, K_d = K_c·τ_D (src/control/PIDController.cpp:75); G_c = K_c(1 + i(ωτ_D − 1/(ωτ_I)))" />
      </Group>
      {mode === "off" ? (
        <Text size="sm">The controller is switched off in the figure: its response is unity.</Text>
      ) : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            gains {"{"} Kp {dg(gains.Kp, 4)}; Ki {de(gains.Ki, 3)}; Kd {dg(gains.Kd, 4)}; {"}"};{" "}
            at ω = 1/τ = {de(wRef, 3)} rad/s: |G_c| = {dg(gcRef.mag, 3)} ({dg(dB(gcRef.mag), 2)} dB), ∠G_c = {dg(toDeg(gcRef.phaseRad), 2)}°
            {gcCancel
              ? <>;  at ω = 1/√(τ_I τ_D) = {de(wCancel, 3)} rad/s: |G_c| = {dg(gcCancel.mag, 4)} = K_c, ∠G_c = {dg(toDeg(gcCancel.phaseRad), 2)}°</>
              : null}
          </Text>
          <Text size="sm">
            The proportional gain K_c sets the level of the magnitude, the integral term lowers the phase at low
            frequency and the derivative term raises it at high frequency.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- the constructed figure ---------------------------------------------
  const loopCard = (
    <Box data-bode-card="loop">
      <Alert color="yellow" variant="light" title="Constructed by this chapter, not computed by Choupo">
        <Text size="sm">
          The drawing that follows is classical control arithmetic evaluated by this chapter: the four
          elements, the open loop, both crossover frequencies and both margins.  The engine&apos;s own
          frequency-domain content is the measurement of the preceding figure.  Only the first-order lag
          has an engine answer to be compared with, and it was compared.  The integrator, dead-time and PID curves are textbook closed forms; Choupo&apos;s unit
          operations lack a transport delay, and the engine does not evaluate the frequency
          response of the controller.
        </Text>
      </Alert>
      <Box mt="sm" style={{ display: "grid", gap: 16, gridTemplateColumns: "minmax(200px, 240px) 1fr" }}>
        <Stack gap={8}>
          <OriginMark of="assumption" note="the controller, the process K, τ, θ and the gains, set by the controls" />
          <Text size="xs" c="dimmed" fw={700} tt="uppercase">controller</Text>
          <SegmentedControl size="xs" fullWidth value={mode}
            onChange={(v) => setMode(v as ControllerMode)}
            data={[{ label: "off", value: "off" }, { label: "P", value: "P" },
              { label: "PI", value: "PI" }, { label: "PID", value: "PID" }]} />
          <SegmentedControl size="xs" fullWidth
            value={integrating ? "int" : "self"}
            onChange={(v) => setIntegrating(v === "int")}
            data={[{ label: "self-regulating", value: "self" },
              { label: "+ integrator", value: "int" }]} />
          <SegmentedControl size="xs" fullWidth
            value={showElements ? "on" : "off"}
            onChange={(v) => setShowElements(v === "on")}
            data={[{ label: "loop only", value: "off" },
              { label: "show elements", value: "on" }]} />
          {LOOP_KNOBS.filter((k) =>
            !(k.id === "tauI" && (mode === "off" || mode === "P"))
            && !(k.id === "tauD" && mode !== "PID")
            && !(k.id === "Kc" && mode === "off")).map((k) => (
            <KnobSlider key={k.id} knob={k} showWhy
              value={knobs[k.id as keyof LoopKnobs]}
              onChange={(v) => setKnobs((s) => ({ ...s, [k.id]: v }))} />
          ))}
          <PanelNote>
            In Choupo&apos;s dict the three controller numbers become{" "}
            <Text span ff="monospace" size="xs">
              gains {"{"} Kp {dg(gains.Kp, 4)}; Ki {de(gains.Ki, 3)}; Kd {dg(gains.Kd, 4)}; {"}"}
            </Text>{" "}
            by the engine&apos;s own conversion (src/control/PIDController.cpp:75).  K, τ and θ are
            identified by the engine from a step response in the reactionCurve property operation.
          </PanelNote>
        </Stack>
        <Box>
          <OriginMark of="page" note="the loop's frequency responses, evaluated by this chapter" />
          <LoopChart spec={spec} showElements={showElements} />
          <Text size="xs" c="dimmed" mt={4}>
            Open-loop Bode diagram (solid) and its elements (dashed grey).  The dotted vertical lines mark
            the gain crossover (violet) and the phase crossover (cyan); the thick segments are the phase
            margin and the gain margin.
          </Text>
        </Box>
      </Box>
    </Box>
  );

  // ---- Example 7: the margins ---------------------------------------------
  const example7 = (
    <Example n={7} title="Crossover frequencies and margins of the constructed loop">
      <Group gap={6} wrap="wrap">
        <OriginMark of={["page", "assumption"]} set={["controller", "K", "τ", "θ"]}
          arithmetic="PM = 180° + ∠L(ω_c) at |L| = 1;  GM = 1/|L(ω_u)| at ∠L = −180°" />
      </Group>
      <Text {...MONO} data-example-arithmetic="">
        ω_c = {m.gain.found ? `${de(m.gain.omegaRadS, 3)} rad/s` : "none in the window"};{" "}
        PM = {Number.isFinite(m.phaseMarginDeg)
          ? (beyond ? `${dg(m.phaseMarginDeg, 1)}° (not a reading)` : `${dg(m.phaseMarginDeg, 1)}°`) : "—"};{" "}
        ω_u = {m.phase.found ? `${de(m.phase.omegaRadS, 3)} rad/s` : "none in the window"};{" "}
        GM = {Number.isFinite(m.gainMargin) ? `${dg(m.gainMargin, 2)} (${dg(m.gainMarginDb, 1)} dB)` : "—"}
      </Text>
      <Text size="sm">
        {beyond
          ? <>The open loop lies below −180° at the lowest frequency drawn, so that the simple margin
              reading does not apply and the margins above carry no reading.  With the integrator and
              integral action the low-frequency phase is −180° + ω(τ_I − τ − θ), below −180° whenever τ_I
              is at or below τ + θ{mode === "PI" ? "; under PI it then never rises again, and the loop is unstable at every gain" : ""}.
              A margin is read for τ_I above τ + θ, and the pole of the integrator at the origin lies
              outside the open-loop-stable condition of the section on the validity of the criterion.</>
          : !m.gain.found && !m.phase.found
            ? "Neither curve crosses its line inside the window drawn, so that neither margin exists.  A loop whose magnitude never reaches 1 cannot be destabilised by phase alone."
            : !m.phase.found
              ? "The phase stays above −180° inside the window drawn, so that no gain margin exists.  A first-order lag with a pure gain is the textbook case: no gain destabilises it, and a dead time or a second lag brings the phase crossover into the window."
              : !m.gain.found
                ? "The magnitude stays below 0 dB inside the window drawn, so that no phase margin exists."
                : m.stable
                  ? "Both margins are positive: at the frequency where the loop would oscillate, the returning signal is smaller than the one that left."
                  : "At least one margin is negative: at ω_u the signal returns inverted and no smaller than it left, so that the loop grows its own oscillation."}
      </Text>
    </Example>
  );

  // ---- the chapter: one section per quantity or method --------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number): string => BODE_STEPS.find((s) => s.n === n)!.title;
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: titleOf(n), pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "frequency-response", title: titleOf(1),
      pieces: [bench(figure), { kind: "step", n: 1 }, bench(example1)] },
    section("decibel", 2, bench(example2)),
    section("first-order-lag", 3, bench(example3)),
    section("corner", 4, bench(example4)),
    section("elements", 5, bench(loopCard), bench(example5)),
    section("pid", 6, bench(example6)),
    section("open-loop", 7, bench(example7)),
    section("validity", 8),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Frequency response: the Bode diagram, gain and phase margins",
    question: BODE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {mid && midRef
            ? <>At ωτ = 1 the engine&apos;s fit of the tank&apos;s outlet gives an amplitude ratio of {dg(mid.amplitudeRatio, 4)} and
              a phase of {dg(toDeg(mid.phaseRad), 2)}°, against {dg(midRef.mag, 4)} and {dg(toDeg(midRef.phaseRad), 2)}° of the
              first-order closed form.</>
            : <>The engine&apos;s fit at ωτ = 1 appears when the run has finished.</>}
        </Text>
        <OriginMark of="engine" run={engineRun} />
      </Group>
    ),
    steps: BODE_STEPS, quiz: BODE_QUIZ, limits: BODE_LIMITS,
    blocks,
  };
  return <LessonDocument tool="bode" doc={doc} />;
}
