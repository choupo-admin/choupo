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
  LavalNozzleTool -- the chapter "Compressible flow in a nozzle and the steam
  ejector" (C673; handbook form), in the family Pressure and flow, after the
  Gas line.

  THE TASK, in one sentence: a reader who has never followed compressible
  flow derives the area-velocity relation from three ideas, works a nozzle
  by hand, solves new problems on paper against worked solutions, and only
  then moves a back pressure and an ejector and sees what each regime is.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The engine has no nozzle unit.
  Its ejector unit stands in one table, as stored results beside the page's
  perfect-gas ejector (ejectorUnit.ts).  For every curve the engine
  supplies the ideal-gas heat capacity Cp_ig of the gas
  against temperature: a live `propertyScan1D` in the browser (useEngineCsv),
  with the recorded `propertyPoint` run of lavalNozzle.ts as the fallback.
  The heat-capacity ratio k = Cp_ig / (Cp_ig - R) is the engine's own
  definition, evaluated by the page at the stagnation temperature.  Every
  number outside that table is the page's arithmetic (lavalNozzle.ts), marked so; the
  ejector's efficiencies, the prices and the pump's efficiency are inputs.
\*---------------------------------------------------------------------------*/

import { useMemo, useState, type ReactNode } from "react";
import { Box, Group, SegmentedControl, Stack, Switch, Table, Text, Title } from "@mantine/core";

import type { ExploreSpec } from "../../case/exploreSynth.js";
import { DryChart, type ChartGuide, type ChartSeries } from "./DryChart.js";
import { EJECTOR_CASE, EJECTOR_TABLE, jetRow } from "./ejectorUnit.js";
import { useEngineCsv } from "./engineBench.js";
import { KnobSlider } from "./knobPanel.js";
import {
  EJECTOR_ETA, ENGINE_GAS, ENGINE_GAS_CASE, ENGINE_GAS_COMMIT, ENGINE_GAS_T, NOZZLE_X_IN,
  areaRatio, backLimits, chokedFlowFunction, chokedMassFlow, cpAt, cpMass, criticalPressureRatio,
  ejectorCompression, ejectorCurve, ejectorEntrainment, gammaOfCp, machFromArea, machFromPressure,
  motiveThroatDiameter, motiveVelocity, normalShock, nozzleArea, nozzleProfile, nozzleState, pRatio,
  parseCpCsv, pumpPower, recordedCp, soundSpeed, stagedEjectors, tRatio,
  type CpTable, type EjectorInput, type GasId, type Regime,
} from "./lavalNozzle.js";
import { JET_SCHEMATIC, LAVAL_LIMITS, LAVAL_OPENING, LAVAL_STEPS, type JetKind } from "./lavalNozzleLesson.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";

const g4 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(4))) : "—";
const g3 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(3))) : "—";
const BOX = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const DIM = "var(--mantine-color-dimmed)";
const BLUE = "var(--mantine-color-blue-7)", ORANGE = "var(--mantine-color-orange-8)", RED = "var(--mantine-color-red-8)",
  GREY = "var(--mantine-color-gray-6)", GREEN = "var(--mantine-color-green-8)";
const INK = "var(--mantine-color-text)";
const BAR = 1e5;

export const LAVAL_GASES: readonly GasId[] = ["air", "steam", "flue"];

/** The controls of the nozzle. */
export const T0_KNOB = { id: "T0", label: "stagnation temperature \\(T_0\\)", unit: "K", min: 300, max: 1200, step: 10,
  def: 300, why: "the temperature in the feeding vessel; the engine's heat-capacity ratio is taken at it" } as const;
export const P0_KNOB = { id: "p0", label: "stagnation pressure \\(p_0\\)", unit: "bar", min: 1.5, max: 20, step: 0.5,
  def: 7, why: "the pressure in the feeding vessel; every pressure of the nozzle is a fraction of it" } as const;
export const EXIT_KNOB = { id: "exit", label: "exit area over throat area", unit: "", min: 1.1, max: 4, step: 0.0125,
  def: 1.6875, why: "the geometry; 1.6875 is the nozzle of exit Mach 2 for a heat-capacity ratio of 1.4" } as const;
export const BACK_KNOB = { id: "back", label: "back pressure over \\(p_0\\)", unit: "", min: 0.02, max: 1, step: 0.005,
  def: 0.6, why: "the pressure of the space the nozzle discharges into, as a fraction of the vessel pressure" } as const;

/** The controls of the ejector. */
export const PM_KNOB = { id: "Pm", label: "motive steam pressure", unit: "bar", min: 3, max: 20, step: 0.5, def: 10,
  why: "absolute pressure of the steam at the motive nozzle" } as const;
export const PS_KNOB = { id: "Ps", label: "suction pressure", unit: "mbar", min: 10, max: 300, step: 5, def: 60,
  why: "the pressure the ejector holds at the top of the column" } as const;
export const CR_KNOB = { id: "cr", label: "design compression ratio of one stage", unit: "", min: 1.5, max: 8, step: 0.1,
  def: 3, why: "discharge pressure over suction pressure the stage is built for" } as const;
export const LOAD_KNOB = { id: "load", label: "load", unit: "kg/h", min: 5, max: 500, step: 5, def: 50,
  why: "the gas the ejector must draw: air leaking in and uncondensed vapor" } as const;
export const STAGES_KNOB = { id: "stages", label: "number of stages to the atmosphere", unit: "", min: 1, max: 5, step: 1,
  def: 3, why: "stages in series at equal compression ratio, from the suction pressure to 1.013 bar" } as const;
export const STEAM_PRICE_KNOB = { id: "steamPrice", label: "price of steam", unit: "EUR/t", min: 5, max: 80, step: 1,
  def: 30, why: "an input of the reader" } as const;
export const POWER_PRICE_KNOB = { id: "powerPrice", label: "price of electricity", unit: "EUR/MWh", min: 20, max: 300, step: 5,
  def: 100, why: "an input of the reader" } as const;

/** Assumed by the page: motive and suction temperatures, the pump's efficiency, the hours. */
export const MOTIVE_T_K = 453.15;      // near saturation at 10 bar; held for every motive pressure
export const SUCTION_T_K = 313.15;
/** Motive pressure of the chapter's worked ejector problem (problem 5), Pa; chapters that run the same ejector read it here. */
export const JET_MOTIVE_P = 8e5;
export const PUMP_ETA = 0.5;
export const HOURS_PER_YEAR = 8000;
export const P_ATM = 101325;

/** The page's ejector on the duty of the table of ejectorUnit.ts, at a diffuser efficiency. */
export function tableDuty(etaD: number): EjectorInput {
  const d = EJECTOR_TABLE.duty;
  return { k: gammaOfCp(cpAt(recordedCp("steam"), d.Tm)), MW: ENGINE_GAS.steam.MW, Pm: d.Pm, Tm: d.Tm, Ps: d.Ps, Ts: d.Ts, etaN: d.etaN, etaM: d.etaM, etaD };
}
/** PAGE: the entrainment ratio of the perfect gas when its jet is given the velocity of the unit's jet (the kinetic energy
 *  of the jet, which the model writes as the nozzle efficiency times the drop, scaled by the square of the two velocities). */
export function entrainmentAtUnitJet(etaD: number): number | null {
  const e = tableDuty(etaD), f = jetRow("jet").unit / motiveVelocity(e);
  return ejectorEntrainment({ ...e, etaN: e.etaN * f * f }, EJECTOR_TABLE.cr);
}

const REGIME_TEXT: Readonly<Record<Regime, string>> = {
  subsonic: "subsonic throughout: the nozzle is a venturi, the gas speeds up to the throat and slows down again",
  shockInside: "choked, with a normal shock inside the diverging part: supersonic from the throat to the shock, subsonic from there to the exit",
  overexpanded: "choked and supersonic to the exit; the jet leaves BELOW the back pressure (over-expanded) and is compressed outside by oblique shocks",
  design: "the design condition: the supersonic jet leaves at the back pressure",
  underexpanded: "choked and supersonic to the exit; the jet leaves ABOVE the back pressure (under-expanded) and expands further outside",
};

function Readout({ label, value, unit, dataKey }: { label: string; value: string; unit: string; dataKey: string }): JSX.Element {
  return (
    <Box px="sm" py={4} style={BOX} data-readout={dataKey} miw={120}>
      <Text size="xs" c="dimmed">{label}</Text>
      <Text size="md" fw={600}>{value} <Text span size="xs" c="dimmed">{unit}</Text></Text>
    </Box>
  );
}

function Example({ n, title, children }: { n: number; title: string; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={{ ...BOX, borderRadius: 6 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** A problem to solve on paper: the statement, then the worked solution behind a fold. */
function Problem({ n, statement, children }: { n: number; statement: ReactNode; children: ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-problem={n} style={{ ...BOX, borderRadius: 6 }}>
      <Text size="sm"><Text span fw={700}>Problem {n}.</Text> {statement}</Text>
      <Box component="details" mt={6} data-problem-solution={n}>
        <Box component="summary" style={{ cursor: "pointer" }}>
          <Text span size="sm" fw={600}>Worked solution</Text>
        </Box>
        <Stack gap={4} mt={4}>{children}</Stack>
      </Box>
    </Box>
  );
}
const Line = ({ children }: { children: ReactNode }): JSX.Element => <Text size="sm">{children}</Text>;

function Figure({ id, caption, children }: { id: string; caption: string; children: ReactNode }): JSX.Element {
  return (
    <Box px="sm" py={8} style={BOX} data-figure={id}>
      {children}
      <Text size="xs" c="dimmed" mt={4}>{caption}</Text>
    </Box>
  );
}
const T = ({ x, y, children, anchor = "middle", size = 12, fill = INK, weight }: {
  x: number; y: number; children: ReactNode; anchor?: "start" | "middle" | "end"; size?: number; fill?: string; weight?: number;
}): JSX.Element => <text x={x} y={y} textAnchor={anchor} fontSize={size} fill={fill} fontWeight={weight}>{children}</text>;
const Arrow = ({ x1, y1, x2, y2, color = INK }: { x1: number; y1: number; x2: number; y2: number; color?: string }): JSX.Element => {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 7;
  return (
    <g stroke={color} fill={color} strokeWidth={1.5}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      <polygon stroke="none" points={`${x2},${y2} ${x2 - h * Math.cos(a - 0.4)},${y2 - h * Math.sin(a - 0.4)} ${x2 - h * Math.cos(a + 0.4)},${y2 - h * Math.sin(a + 0.4)}`} />
    </g>
  );
};

// ---- the three schematics of the three ideas ------------------------------------------

const EnergyFigure = (): JSX.Element => (
  <Figure id="energy" caption="Energy.  A vessel feeds a nozzle with no heat and no shaft work: the stagnation enthalpy h_0 (J/kg) is the same in the vessel, where the gas is at rest, and in the jet, where part of it is kinetic energy.  Perfect gas: T_0 = T + V^2/(2 c_p).">
    <svg viewBox="0 0 640 170" width="100%" role="img" aria-label="A vessel at rest feeding a nozzle; the stagnation enthalpy is conserved between the vessel and the jet">
      <rect x={30} y={30} width={200} height={110} fill="none" stroke={INK} strokeWidth={2} />
      <T x={130} y={62} weight={700}>vessel (stagnation state)</T>
      <T x={130} y={82}>V ≈ 0</T>
      <T x={130} y={100}>p_0, T_0</T>
      <T x={130} y={120}>h_0 = h(T_0)</T>
      <path d="M230 60 L330 78 L330 92 L230 110" fill="none" stroke={INK} strokeWidth={2} />
      <T x={300} y={20} size={11} fill={DIM}>nozzle: no heat, no work</T>
      <Arrow x1={335} y1={85} x2={470} y2={85} color={BLUE} />
      <T x={400} y={72} fill={BLUE} weight={700}>jet: velocity V</T>
      <T x={540} y={62} anchor="middle">p &lt; p_0, T &lt; T_0</T>
      <T x={540} y={88} weight={700}>h + V²/2 = h_0</T>
      <T x={540} y={112} size={11} fill={DIM}>enthalpy h (J/kg) falls by V²/2</T>
    </svg>
  </Figure>
);

const MassFigure = (): JSX.Element => (
  <Figure id="mass" caption="Mass.  Steady flow in a passage of varying area: the mass flow (kg/s) is the same at the three sections.  For a liquid the density is constant and V A is constant; for a gas the density changes as well.">
    <svg viewBox="0 0 640 170" width="100%" role="img" aria-label="A passage of varying area with three sections; density times velocity times area is the same at each">
      <path d="M40 30 C200 30 240 65 320 65 C400 65 440 40 600 40" fill="none" stroke={INK} strokeWidth={2} />
      <path d="M40 140 C200 140 240 105 320 105 C400 105 440 130 600 130" fill="none" stroke={INK} strokeWidth={2} />
      {[[90, 30, 140, "1"], [320, 65, 105, "2"], [550, 40, 130, "3"]].map(([x, y1, y2, n]) => (
        <g key={String(n)}>
          <line x1={Number(x)} y1={Number(y1)} x2={Number(x)} y2={Number(y2)} stroke={GREY} strokeDasharray="4 3" />
          <T x={Number(x)} y={n === "2" ? 42 : Number(y1) - 6} size={11} fill={DIM}>section {n}: area A_{n} (m²)</T>
        </g>
      ))}
      <Arrow x1={105} y1={85} x2={160} y2={85} color={BLUE} />
      <Arrow x1={335} y1={85} x2={430} y2={85} color={BLUE} />
      <T x={130} y={76} size={11} fill={BLUE}>V_1</T>
      <T x={382} y={76} size={11} fill={BLUE}>V_2</T>
      <T x={320} y={162} weight={700}>ρ_1 V_1 A_1 = ρ_2 V_2 A_2 = ρ_3 V_3 A_3 = mass flow (kg/s)</T>
    </svg>
  </Figure>
);

const SoundFigure = (): JSX.Element => {
  //  A source moving to the right emitted pulses at equal intervals; each pulse is a circle of
  //  radius a t around the point where it was emitted.
  const panel = (cx: number, Ma: number, label: string): JSX.Element => (
    <g key={Ma}>
      {[1, 2, 3, 4].map((i) => (
        <circle key={i} cx={cx - Ma * 16 * i} cy={80} r={16 * i} fill="none" stroke={BLUE} strokeWidth={1} />
      ))}
      <circle cx={cx} cy={80} r={3.5} fill={RED} />
      <T x={cx - Ma * 20} y={168} weight={700}>{label}</T>
    </g>
  );
  return (
    <Figure id="sound" caption="Sound.  A source (red) moves to the right and emits a pressure pulse at equal intervals; each pulse spreads as a circle at the speed of sound a (m/s).  Below Ma = 1 the pulses run ahead of the source: the gas ahead is warned.  At Ma = 1 they pile up on it.  Above Ma = 1 the source outruns them and the gas ahead receives no signal.">
      <svg viewBox="0 0 640 180" width="100%" role="img" aria-label="Pressure pulses from a source moving at Mach 0.5, 1 and 2">
        {panel(120, 0.5, "Ma = 0.5: V < a")}
        {panel(345, 1, "Ma = 1: V = a")}
        {panel(600, 2, "Ma = 2: V > a")}
      </svg>
    </Figure>
  );
};

/** The jet outside the exit plane, SCHEMATIC: the kind of wave follows the regime; positions and angles are drawn by hand. */
function JetSchematic({ kind, x0, yc, h }: { kind: JetKind; x0: number; yc: number; h: number }): JSX.Element | null {
  if (kind === "none") return null;
  const W = 150;                                    // drawn length of the jet, px
  const wave = (a: [number, number], b: [number, number], c: string): JSX.Element =>
    <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={c} strokeWidth={1.5} />;
  const edge = (sign: 1 | -1, k: number[]): string =>
    k.map((m, i) => `${i ? "L" : "M"}${(x0 + (W * i) / (k.length - 1)).toFixed(1)} ${(yc + sign * h * m).toFixed(1)}`).join(" ");
  const shape = kind === "obliqueShocks" ? [1, 0.82, 0.9, 0.75, 0.8] : kind === "expansionFans" ? [1, 1.35, 1.15, 1.3, 1.2] : [1, 1, 1, 1, 1];
  const xm = x0 + 0.37 * W, xe = x0 + 0.74 * W;
  return (
    <g data-jet-schematic={kind}>
      <path d={edge(-1, shape)} fill="none" stroke={GREY} strokeDasharray="5 3" strokeWidth={1.5} />
      <path d={edge(1, shape)} fill="none" stroke={GREY} strokeDasharray="5 3" strokeWidth={1.5} />
      {kind === "obliqueShocks" && <>
        {wave([x0, yc - h], [xm, yc], RED)}{wave([x0, yc + h], [xm, yc], RED)}
        {wave([xm, yc], [xe, yc - 0.85 * h], RED)}{wave([xm, yc], [xe, yc + 0.85 * h], RED)}
        <T x={x0 + W / 2} y={yc - h - 14} size={11} fill={RED} weight={700}>oblique shocks</T>
      </>}
      {kind === "expansionFans" && <>
        {[0.2, 0.5, 0.8].map((f) => <g key={f}>
          {wave([x0, yc - h], [x0 + f * 0.8 * W, yc + 0.6 * h * (1 - f)], BLUE)}
          {wave([x0, yc + h], [x0 + f * 0.8 * W, yc - 0.6 * h * (1 - f)], BLUE)}
        </g>)}
        <T x={x0 + W / 2} y={yc - 1.35 * h - 14} size={11} fill={BLUE} weight={700}>expansion fans</T>
      </>}
      <T x={x0 + W / 2} y={yc + 1.4 * h + 16} size={10} fill={DIM}>schematic: waves drawn by hand</T>
    </g>
  );
}

// ---- the nozzle, drawn at the state of the controls --------------------------------------

export function NozzleFigure({ exitRatio, shockX, regime }: { exitRatio: number; shockX: number | null; regime: Regime }): JSX.Element {
  const X = (x: number): number => 110 + ((x - NOZZLE_X_IN) / (1 - NOZZLE_X_IN)) * 400;
  const r = (x: number): number => 26 * Math.sqrt(nozzleArea(x, exitRatio));
  const xs = Array.from({ length: 61 }, (_, i) => NOZZLE_X_IN + ((1 - NOZZLE_X_IN) * i) / 60);
  const wall = (sign: 1 | -1): string => xs.map((x, i) => `${i ? "L" : "M"}${X(x).toFixed(1)} ${(105 + sign * r(x)).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 700 210" width="100%" role="img" data-nozzle-regime={regime} data-jet={JET_SCHEMATIC[regime].kind}
      aria-label="Converging-diverging nozzle between a vessel and a discharge space, with the throat, the exit and the shock position">
      <path d={wall(-1)} fill="none" stroke={INK} strokeWidth={2} />
      <path d={wall(1)} fill="none" stroke={INK} strokeWidth={2} />
      <line x1={20} y1={105 - r(NOZZLE_X_IN)} x2={110} y2={105 - r(NOZZLE_X_IN)} stroke={INK} strokeWidth={2} />
      <line x1={20} y1={105 + r(NOZZLE_X_IN)} x2={110} y2={105 + r(NOZZLE_X_IN)} stroke={INK} strokeWidth={2} />
      <T x={62} y={100} weight={700}>vessel</T>
      <T x={62} y={116} size={11}>p_0, T_0, V ≈ 0</T>
      <line x1={X(0)} y1={105 - r(0)} x2={X(0)} y2={105 + r(0)} stroke={GREY} strokeDasharray="4 3" />
      <T x={X(0)} y={22} size={11} fill={DIM}>throat: smallest area A_t</T>
      <line x1={X(0)} y1={26} x2={X(0)} y2={105 - r(0) - 3} stroke={GREY} />
      <T x={X(-0.25)} y={198} size={11} fill={DIM}>converging part</T>
      <T x={X(0.5)} y={198} size={11} fill={DIM}>diverging part</T>
      <T x={X(1) - 4} y={22} size={11} fill={DIM} anchor="end">exit: area A_e</T>
      <T x={650} y={176} size={11} weight={700}>discharge</T>
      <T x={650} y={190} size={11}>back pressure p_b</T>
      <JetSchematic kind={JET_SCHEMATIC[regime].kind} x0={X(1)} yc={105} h={r(1)} />
      <Arrow x1={X(-0.4)} y1={105} x2={X(-0.15)} y2={105} color={BLUE} />
      {shockX !== null && (
        <g data-shock="">
          <line x1={X(shockX)} y1={105 - r(shockX)} x2={X(shockX)} y2={105 + r(shockX)} stroke={RED} strokeWidth={3} />
          <T x={X(shockX)} y={105 - r(shockX) - 6} size={11} fill={RED} weight={700}>normal shock</T>
        </g>
      )}
    </svg>
  );
}

// ---- the ejector and the two-stage system ----------------------------------------------

const EjectorFigure = (): JSX.Element => (
  <Figure id="ejector" caption="A steam ejector, in section.  Motive steam (pressure P_m) expands in a Laval nozzle to the suction pressure P_s and entrains the suction gas; the two mix in the converging section and the throat; a shock and the diverging diffuser raise the pressure to the discharge pressure P_d.  Entrainment ratio: kg of suction gas per kg of motive steam.">
    <svg viewBox="0 0 640 220" width="100%" role="img" aria-label="Section of a steam ejector: motive nozzle, suction chamber, mixing section, throat and diffuser">
      <path d="M20 95 L90 95 L112 104 L150 98" fill="none" stroke={BLUE} strokeWidth={2} />
      <path d="M20 125 L90 125 L112 116 L150 122" fill="none" stroke={BLUE} strokeWidth={2} />
      <T x={55} y={114} size={11} fill={BLUE} weight={700}>motive steam</T>
      <T x={55} y={86} size={11} fill={BLUE}>P_m, T_m</T>
      <T x={106} y={140} anchor="start" size={10} fill={BLUE}>Laval nozzle</T>
      <path d="M100 60 L100 30 L180 30 L180 60 L260 92 L360 92 L600 55" fill="none" stroke={INK} strokeWidth={2} />
      <path d="M100 160 L100 190 L180 190 L180 160 L260 128 L360 128 L600 165" fill="none" stroke={INK} strokeWidth={2} />
      <line x1={100} y1={60} x2={100} y2={95} stroke={INK} strokeWidth={2} />
      <line x1={100} y1={125} x2={100} y2={160} stroke={INK} strokeWidth={2} />
      <Arrow x1={140} y1={12} x2={140} y2={52} color={GREEN} />
      <T x={150} y={18} anchor="start" size={11} fill={GREEN} weight={700}>suction gas from the column, P_s</T>
      <Arrow x1={152} y1={110} x2={250} y2={110} color={BLUE} />
      <T x={200} y={104} size={10} fill={BLUE}>supersonic jet</T>
      <T x={215} y={208} size={11} fill={DIM}>mixing section (converging)</T>
      <T x={310} y={84} size={11} fill={DIM}>throat (constant area)</T>
      <line x1={352} y1={92} x2={352} y2={128} stroke={RED} strokeWidth={3} />
      <T x={352} y={145} size={10} fill={RED}>shock</T>
      <T x={480} y={208} size={11} fill={DIM}>diffuser (diverging): pressure recovered</T>
      <Arrow x1={520} y1={110} x2={610} y2={110} color={INK} />
      <T x={560} y={100} size={11} weight={700}>discharge, P_d</T>
    </svg>
  </Figure>
);

const TwoStageFigure = (): JSX.Element => (
  <Figure id="two-stage" caption="Two ejector stages on a vacuum column, with a condenser between them.  The intercondenser removes the motive steam of stage 1 (and the condensable vapor), so that stage 2 compresses the non-condensable gas only.  Each condenser drains through a barometric leg, about 10 m of water for a full vacuum, into a sealed hotwell.">
    <svg viewBox="0 0 640 230" width="100%" role="img" aria-label="Vacuum column, first ejector stage, intercondenser with barometric leg, second ejector stage, aftercondenser and vent">
      <rect x={20} y={40} width={60} height={160} fill="none" stroke={INK} strokeWidth={2} />
      <T x={50} y={120} size={11} weight={700}>column</T>
      <T x={50} y={136} size={10}>top at P_s</T>
      <Arrow x1={80} y1={60} x2={130} y2={60} color={GREEN} />
      <path d="M130 50 L170 56 L210 48 L210 72 L170 64 L130 70 Z" fill="none" stroke={INK} strokeWidth={2} />
      <T x={170} y={40} size={11} weight={700}>stage 1</T>
      <Arrow x1={150} y1={16} x2={150} y2={50} color={BLUE} />
      <T x={158} y={20} anchor="start" size={10} fill={BLUE}>motive steam</T>
      <Arrow x1={210} y1={60} x2={250} y2={60} color={INK} />
      <rect x={250} y={40} width={70} height={60} fill="none" stroke={INK} strokeWidth={2} />
      <T x={285} y={64} size={10} weight={700}>inter-</T>
      <T x={285} y={78} size={10} weight={700}>condenser</T>
      <Arrow x1={285} y1={14} x2={285} y2={40} color={GREY} />
      <T x={292} y={22} anchor="start" size={10} fill={DIM}>cooling water</T>
      <line x1={285} y1={100} x2={285} y2={196} stroke={INK} strokeWidth={2} />
      <T x={278} y={150} anchor="end" size={10} fill={DIM}>barometric leg</T>
      <rect x={255} y={196} width={60} height={22} fill="none" stroke={INK} strokeWidth={2} />
      <T x={285} y={211} size={10}>hotwell</T>
      <Arrow x1={320} y1={60} x2={370} y2={60} color={GREEN} />
      <T x={345} y={52} size={9} fill={GREEN}>gas</T>
      <path d="M370 50 L410 56 L450 48 L450 72 L410 64 L370 70 Z" fill="none" stroke={INK} strokeWidth={2} />
      <T x={410} y={40} size={11} weight={700}>stage 2</T>
      <Arrow x1={390} y1={16} x2={390} y2={50} color={BLUE} />
      <T x={398} y={20} anchor="start" size={10} fill={BLUE}>motive steam</T>
      <Arrow x1={450} y1={60} x2={490} y2={60} color={INK} />
      <rect x={490} y={40} width={70} height={60} fill="none" stroke={INK} strokeWidth={2} />
      <T x={525} y={64} size={10} weight={700}>after-</T>
      <T x={525} y={78} size={10} weight={700}>condenser</T>
      <Arrow x1={560} y1={60} x2={620} y2={60} color={GREEN} />
      <T x={590} y={52} size={9} fill={GREEN}>vent, 1 atm</T>
      <line x1={525} y1={100} x2={525} y2={196} stroke={INK} strokeWidth={2} />
      <rect x={495} y={196} width={60} height={22} fill="none" stroke={INK} strokeWidth={2} />
      <T x={525} y={211} size={10}>hotwell</T>
      <T x={405} y={150} size={10} fill={DIM}>condensate: motive steam that has touched</T>
      <T x={405} y={164} size={10} fill={DIM}>the process vapor (an effluent)</T>
    </svg>
  </Figure>
);

// ---- the tool ---------------------------------------------------------------------------

export function LavalNozzleTool(): JSX.Element {
  const [gas, setGas] = useState<GasId>("air");
  const [T0, setT0] = useState<number>(T0_KNOB.def);
  const [p0bar, setP0] = useState<number>(P0_KNOB.def);
  const [exitRatio, setExit] = useState<number>(EXIT_KNOB.def);
  const [back, setBack] = useState<number>(BACK_KNOB.def);
  const [Pm, setPm] = useState<number>(PM_KNOB.def);
  const [PsMbar, setPs] = useState<number>(PS_KNOB.def);
  const [cr, setCr] = useState<number>(CR_KNOB.def);
  const [load, setLoad] = useState<number>(LOAD_KNOB.def);
  const [stages, setStages] = useState<number>(STAGES_KNOB.def);
  const [condensers, setCondensers] = useState(true);
  const [steamPrice, setSteamPrice] = useState<number>(STEAM_PRICE_KNOB.def);
  const [powerPrice, setPowerPrice] = useState<number>(POWER_PRICE_KNOB.def);

  //  THE ENGINE, LIVE: Cp_ig of the chosen gas against temperature (propertyScan1D in T).
  const rec = ENGINE_GAS[gas];
  const spec = useMemo<ExploreSpec>(() => ({
    components: Object.keys(rec.composition), properties: ["Cp_ig"],
    axis: { variable: "T", from: ENGINE_GAS_T[0]!, to: ENGINE_GAS_T[ENGINE_GAS_T.length - 1]!, n: ENGINE_GAS_T.length },
    state: { P: P_ATM, composition: { ...rec.composition } },
  }), [rec]);
  const live = useEngineCsv(spec);
  const liveTab = useMemo(() => (live.csv ? parseCpCsv(live.csv) : null), [live.csv]);
  const tab: CpTable = liveTab ?? recordedCp(gas);
  const engineRun: EngineRun = liveTab
    ? { mode: "live", case: `propertyScan1D in T of Cp_ig, ${rec.label}`, responds: ["gas"], busy: live.busy, runKey: gas }
    : { mode: "recorded", case: ENGINE_GAS_CASE, commit: ENGINE_GAS_COMMIT };
  const kOf = (g: GasId, T: number): number => gammaOfCp(cpAt(g === gas ? tab : recordedCp(g), T));

  const k = kOf(gas, T0), MW = rec.MW, p0 = p0bar * BAR;
  const a0 = soundSpeed(k, T0, MW);
  const lim = useMemo(() => backLimits(exitRatio, k), [exitRatio, k]);
  const st = useMemo(() => nozzleState(exitRatio, k, back), [exitRatio, k, back]);
  const prof = useMemo(() => nozzleProfile(exitRatio, k, back), [exitRatio, k, back]);
  const zip = (y: readonly number[], f = 1): (readonly [number, number])[] => prof.x.map((x, i) => [x, y[i]! * f] as const);
  const throat: ChartGuide = { dir: "v", at: 0, label: "throat", color: GREY, dash: "4 3" };
  const SETN = ["gas", "stagnation temperature", "stagnation pressure", "exit area ratio", "back pressure"] as const;

  // ---- the engine's heat-capacity ratio -------------------------------------------------
  const gammaSeries: ChartSeries[] = LAVAL_GASES.map((g, i) => ({
    id: g, label: `${ENGINE_GAS[g].label}${g === gas && liveTab ? " (run now)" : " (recorded run)"}`,
    color: [BLUE, GREEN, ORANGE][i]!, dots: true,
    pts: (g === gas ? tab : recordedCp(g)).T.map((t, j) => [t, gammaOfCp((g === gas ? tab : recordedCp(g)).cp[j]!)] as const),
  }));
  const gammaCard = (
    <Box px="sm" py={8} style={BOX} data-card="engine-gamma">
      <OriginMark of={["engine", "page"]} run={engineRun}
        note="Cp_ig is the engine's (the catalogue records, through the case's property package); k = Cp_ig / (Cp_ig - R) is the engine's own definition of its `gamma`, evaluated by the page on the engine's Cp_ig and interpolated linearly between the scan's temperatures.  The speed of sound is the page's arithmetic on it." />
      <Group gap="md" mt={6} align="flex-start" wrap="wrap">
        <Box style={{ flex: "2 1 360px", minWidth: 280 }} data-chart="gamma">
          <DryChart series={gammaSeries} guides={[{ dir: "v", at: T0, label: "T_0", color: INK, dash: "2 3" }]}
            xLabel="temperature T, K" yLabel="heat-capacity ratio k = c_p/c_v, -"
            aria="Heat-capacity ratio of air, steam and a flue gas against temperature, from the engine's ideal-gas heat capacity" />
          <Text size="xs" c="dimmed">
            Heat-capacity ratio (dimensionless) against temperature in K, ideal gas at 1.01325 bar.  Air: N2 0.7808, O2 0.2095,
            Ar 0.0097.  Flue gas: methane burnt in the stoichiometric air, N2 0.7149, CO2 0.0950, H2O 0.1901 (mole fractions).
          </Text>
        </Box>
        <Box style={{ flex: "1 1 240px", minWidth: 230 }}>
          <Text size="xs" c="dimmed" mb={4}>gas</Text>
          <SegmentedControl size="xs" value={gas} onChange={(v) => setGas(v as GasId)} data-knob="gas"
            data={LAVAL_GASES.map((g) => ({ value: g, label: ENGINE_GAS[g].label }))} />
          <Box mt={10}><KnobSlider knob={T0_KNOB} value={T0} onChange={setT0} showWhy /></Box>
          <Group gap={6} wrap="wrap" mt={10}>
            <Readout dataKey="cp" label="Cp_ig (engine)" unit="J/(mol K)" value={g4(cpAt(tab, T0))} />
            <Readout dataKey="k" label="k at T_0" unit="" value={g4(k)} />
            <Readout dataKey="MW" label="molar mass" unit="kg/kmol" value={g4(MW)} />
            <Readout dataKey="a0" label="speed of sound at T_0" unit="m/s" value={g4(a0)} />
          </Group>
        </Box>
      </Group>
    </Box>
  );

  // ---- the area ratio against the Mach number -------------------------------------------
  const areaPts = Array.from({ length: 146 }, (_, i) => 0.2 + 0.02 * i).map((m) => [m, areaRatio(m, k)] as const);
  const areaCard = (
    <Box px="sm" py={8} style={BOX} data-card="area-mach">
      <OriginMark of="page" arithmetic="A/A* = (1/Ma) [ (2/(k+1)) (1 + (k-1)/2 Ma^2) ]^((k+1)/(2(k-1))), at the engine's k" set={["gas", "stagnation temperature"]} />
      <Box data-chart="area">
        <DryChart series={[{ id: "area", label: "A/A*", color: BLUE, pts: areaPts }]}
          guides={[{ dir: "v", at: 1, label: "Ma = 1", color: RED }, { dir: "h", at: exitRatio, label: "exit area ratio of the control", color: GREY, dash: "4 3" }]}
          xLabel="Mach number Ma, -" yLabel="area over sonic area A/A*, -" yDomain={[0.8, 4.2]}
          aria="Area ratio against Mach number: a minimum of one at Mach one, two Mach numbers for every larger area" />
      </Box>
      <Text size="xs" c="dimmed" mt={4}>
        Area over the sonic area against the Mach number, at k = {g4(k)}.  The minimum is at Ma = 1.  The gray line is the exit of
        the nozzle of the controls, A_e/A* = {g4(exitRatio)}: it is met at Ma = {g4(lim.MaSub)} (subsonic) and Ma = {g4(lim.MaSup)} (supersonic).
      </Text>
    </Box>
  );

  // ---- worked examples: fixed states, the engine's k --------------------------------------
  const ex = (g: GasId, T: number, P: number, Ma: number): { k: number; MW: number; cp: number; a0: number; Tt: number; a: number; V: number; p: number; ar: number; flux: number } => {
    const kk = kOf(g, T), M = ENGINE_GAS[g].MW, Tt = T / tRatio(Ma, kk), a = soundSpeed(kk, Tt, M);
    return { k: kk, MW: M, cp: cpMass(kk, M), a0: soundSpeed(kk, T, M), Tt, a, V: Ma * a, p: P / pRatio(Ma, kk),
      ar: areaRatio(Ma, kk), flux: chokedMassFlow(kk, P, T, M, 1e-4) };
  };
  const e1 = ex("air", 300, 7e5, 2), e2 = ex("flue", 1200, 7e5, 2);
  const byHand = (e: ReturnType<typeof ex>, T: number, name: string): JSX.Element => (
    <>
      <Line>1. The gas.  The engine gives k = {g4(e.k)} for {name} at {T} K; M = {g4(e.MW)} kg/kmol.  Then c_p = k R / ((k - 1) M) = {g4(e.cp)} J/(kg K).</Line>
      <Line>2. Energy.  T_0/T = 1 + (k - 1)/2 Ma² = {g4(tRatio(2, e.k))}, so T = {g4(e.Tt)} K: the gas has cooled by {g4(T - e.Tt)} K.</Line>
      <Line>3. Sound.  a = √(k R T / M) = {g4(e.a)} m/s at the exit (it was {g4(e.a0)} m/s in the vessel); V = Ma a = {g4(e.V)} m/s.  Check with the energy balance: V²/(2 c_p) = {g4((e.V * e.V) / (2 * e.cp))} K, the cooling of line 2.</Line>
      <Line>4. Pressure.  p_0/p = (T_0/T)^(k/(k-1)) = {g4(pRatio(2, e.k))}, so p = {g4(e.p / BAR)} bar.</Line>
      <Line>5. Area.  A/A* = {g4(e.ar)}: the exit is that many times the throat.</Line>
      <Line>6. Mass flow.  The throat is choked: {g4(e.flux)} kg/s through each cm² of throat ({g4(e.flux * 3600)} kg/h).</Line>
    </>
  );
  const sh = normalShock(2, e1.k);
  const examples = (
    <Stack gap="sm">
      <Example n={1} title="Air expanded to Mach 2">
        <OriginMark of={["engine", "page"]} run={engineRun} arithmetic="steps 1, 3 and 5 of the chapter at Ma = 2; k from the engine's Cp_ig at 300 K" />
        <Line>Air at p_0 = 7 bar and T_0 = 300 K expands without friction or heat to Ma = 2.  Find the temperature, the velocity, the pressure, the area ratio and the mass flow per unit of throat area.</Line>
        {byHand(e1, 300, "air")}
        <Line>With the round k = 1.4 of the tables the same lines give T_0/T = {g4(tRatio(2, 1.4))}, p_0/p = {g4(pRatio(2, 1.4))} and A/A* = {g4(areaRatio(2, 1.4))}.</Line>
      </Example>
      <Example n={2} title="A combustion gas expanded to Mach 2">
        <OriginMark of={["engine", "page"]} run={engineRun} arithmetic="the same lines with the flue gas's own k and molar mass at 1200 K" />
        <Line>The flue gas of methane burnt in the stoichiometric air, at p_0 = 7 bar and T_0 = 1200 K, expands to Ma = 2.</Line>
        {byHand(e2, 1200, "this flue gas")}
        <Line>Against air at the same Mach number: the lower k leaves the gas at a lower pressure ({g4(e2.p / BAR)} against {g4(e1.p / BAR)} bar) and asks for a wider exit ({g4(e2.ar)} against {g4(e1.ar)}).  A nozzle cut for cold air is the wrong nozzle for a hot combustion gas.</Line>
      </Example>
      <Example n={3} title="A normal shock at Mach 2 in air">
        <OriginMark of={["engine", "page"]} run={engineRun} arithmetic="the shock relations of the chapter at Ma_1 = 2 and the k of Example 1" />
        <Line>The jet of Example 1 passes a normal shock.  Ma_2 = {g4(sh.Ma2)}; p_2/p_1 = {g4(sh.p)}; ρ_2/ρ_1 = {g4(sh.rho)}; T_2/T_1 = {g4(sh.T)}.  The stagnation temperature is unchanged, 300 K; the stagnation pressure falls to {g4(sh.p0)} of its value, {g4(7 * sh.p0)} bar: {g4(100 * (1 - sh.p0))} % of it is lost.</Line>
        <Line>With k = 1.4: Ma_2 = {g4(normalShock(2, 1.4).Ma2)}, p_2/p_1 = {g4(normalShock(2, 1.4).p)}, p_02/p_01 = {g4(normalShock(2, 1.4).p0)}.</Line>
      </Example>
    </Stack>
  );

  // ---- problems on paper, each with its worked solution ----------------------------------
  const kA = kOf("air", 320), mwA = ENGINE_GAS.air.MW, dOr = 0.005, aOr = (Math.PI * dOr * dOr) / 4;
  const p1flow = chokedMassFlow(kA, 10e5, 320, mwA, aOr);
  const kF = kOf("flue", 1000), mwF = ENGINE_GAS.flue.MW, maF = machFromPressure(1 / 5, kF), tF = 1000 / tRatio(maF, kF);
  const kS = kOf("steam", 500), shS = normalShock(1.8, kS);
  const kN = kOf("air", 300), limN = backLimits(2.5, kN), stN = nozzleState(2.5, kN, 0.5);
  const ejP: EjectorInput = { k: kOf("steam", MOTIVE_T_K), MW: ENGINE_GAS.steam.MW, Pm: JET_MOTIVE_P, Tm: MOTIVE_T_K, Ps: 6000, Ts: SUCTION_T_K, ...EJECTOR_ETA };
  const wP = ejectorEntrainment(ejP, 3), steamP = wP ? 50 / wP : NaN;
  const problems = (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["engine", "page"]} run={engineRun}
        note="Each heat-capacity ratio is the engine's, at the temperature the problem states; the solutions are the page's arithmetic, the same functions as the figures." />
      <Problem n={1} statement={<>A vessel holds air at 10 bar (absolute) and 320 K and leaks to the atmosphere (1.013 bar) through a hole of 5 mm.  Is the hole choked, and what mass flow leaves?  Take k = {g4(kA)} and M = {g4(mwA)} kg/kmol.</>}>
        <Line>Critical pressure ratio: p*/p_0 = (2/(k+1))^(k/(k-1)) = {g4(criticalPressureRatio(kA))}, so p* = {g4(10 * criticalPressureRatio(kA))} bar.  The atmosphere is below it: the hole is choked.</Line>
        <Line>Area: π d²/4 = {g4(aOr * 1e6)} mm².  Flow function √k (2/(k+1))^((k+1)/(2(k-1))) = {g4(chokedFlowFunction(kA))}.</Line>
        <Line>Mass flow = flow function × A p_0 / √(R T_0 / M) = {g4(p1flow)} kg/s = {g4(p1flow * 3600)} kg/h.  It would be the same into a vacuum, and doubles if the vessel pressure doubles.</Line>
        <Line>Where it goes wrong: using the gauge pressure for p_0; using the atmosphere's pressure in a liquid-orifice formula.</Line>
      </Problem>
      <Problem n={2} statement={<>A flue gas at 5 bar and 1000 K (k = {g4(kF)}, M = {g4(mwF)} kg/kmol) is to leave a nozzle at 1 bar, fully expanded.  Find the exit Mach number, temperature and velocity, and the exit area over the throat area.</>}>
        <Line>Pressure fixes the Mach number: p_0/p = 5 = (1 + (k-1)/2 Ma²)^(k/(k-1)), so Ma² = (2/(k-1)) (5^((k-1)/k) - 1) and Ma = {g4(maF)}.</Line>
        <Line>T = T_0 / (1 + (k-1)/2 Ma²) = {g4(tF)} K; a = √(k R T / M) = {g4(soundSpeed(kF, tF, mwF))} m/s; V = Ma a = {g4(maF * soundSpeed(kF, tF, mwF))} m/s.</Line>
        <Line>A_e/A* = {g4(areaRatio(maF, kF))}.  The exit pressure is below the critical pressure ({g4(5 * criticalPressureRatio(kF))} bar), so the nozzle must diverge.</Line>
        <Line>Where it goes wrong: computing the speed of sound at T_0 instead of at the exit temperature.</Line>
      </Problem>
      <Problem n={3} statement={<>Steam at a stagnation temperature of 500 K (k = {g4(kS)}, ideal gas) flows at Ma = 1.8 and passes a normal shock.  Find the Mach number behind it, the pressure and temperature ratios, and the fraction of stagnation pressure lost.</>}>
        <Line>Ma_2² = (1 + (k-1)/2 Ma_1²) / (k Ma_1² - (k-1)/2), so Ma_2 = {g4(shS.Ma2)}.</Line>
        <Line>p_2/p_1 = 1 + 2k/(k+1) (Ma_1² - 1) = {g4(shS.p)}; ρ_2/ρ_1 = {g4(shS.rho)}; T_2/T_1 = (p_2/p_1)/(ρ_2/ρ_1) = {g4(shS.T)}.</Line>
        <Line>p_02/p_01 = (ρ_2/ρ_1)^(k/(k-1)) (p_1/p_2)^(1/(k-1)) = {g4(shS.p0)}: {g4(100 * (1 - shS.p0))} % lost.  T_0 is unchanged.</Line>
        <Line>Where it goes wrong: taking the stagnation pressure as conserved across the shock.</Line>
      </Problem>
      <Problem n={4} statement={<>A nozzle has an exit area 2.5 times its throat and is fed with air at 300 K (k = {g4(kN)}).  Find the three limiting back pressures as fractions of p_0, and say what the flow is at p_b/p_0 = 0.5.</>}>
        <Line>The area ratio 2.5 is met at Ma = {g4(limN.MaSub)} (subsonic) and Ma = {g4(limN.MaSup)} (supersonic), by trial on A/A*.</Line>
        <Line>p_b1/p_0 = {g4(limN.r1)} (subsonic root); p_b3/p_0 = {g4(limN.r3)} (supersonic root); p_b2/p_0 = p_b3/p_0 × p_2/p_1 at Ma = {g4(limN.MaSup)} = {g4(limN.r2)}.</Line>
        <Line>0.5 lies between p_b2 and p_b1: the throat is choked and a normal shock stands in the diverging part.  By trial on its position, the shock is where the area is {g4(stN.shockArea)} times the throat, at Ma = {g4(stN.MaShock)} ahead of it; the exit is subsonic at Ma = {g4(stN.MaExit)} and the stagnation pressure at the exit is {g4(stN.p0Exit)} of p_0.</Line>
        <Line>Where it goes wrong: placing the shock at the exit for every back pressure between p_b3 and p_b1.</Line>
      </Problem>
      <Problem n={5} statement={<>An ejector stage takes steam at 8 bar and {g4(MOTIVE_T_K)} K and holds 60 mbar, discharging at 180 mbar; the load is 50 kg/h at {g4(SUCTION_T_K)} K.  With the model of the chapter (efficiencies {EJECTOR_ETA.etaN}, {EJECTOR_ETA.etaM}, {EJECTOR_ETA.etaD}; k = {g4(ejP.k)}; one gas of M = {g4(ejP.MW)} kg/kmol), find the entrainment ratio, the steam flow and the throat of the motive nozzle.</>}>
        <Line>c_p = {g4(cpMass(ejP.k, ejP.MW))} J/(kg K).  Jet velocity V_m = √(2 η_n c_p T_m [1 - (P_s/P_m)^((k-1)/k)]) = {g4(motiveVelocity(ejP))} m/s.</Line>
        <Line>The compression ratio is 3.  By trial on ω in the mixing and diffuser equations: ω = {g4(wP)} kg/kg (check: the model returns P_d/P_s = {g4(wP ? ejectorCompression(ejP, wP) : NaN)}).</Line>
        <Line>Steam = load / ω = {g4(steamP)} kg/h.  The motive nozzle is choked: its throat is {g4(1000 * motiveThroatDiameter(ejP, steamP / 3600))} mm in diameter.</Line>
        <Line>Where it goes wrong: taking the nozzle's expansion to the discharge pressure instead of the suction pressure.</Line>
        <Line>How far to trust it: this is the dry perfect gas, a hand estimate that asks for too much steam.  On the duty of the table in the ejector section, with these same
          efficiencies, it entrains {g3(jetRow("omega").page85)} kg/kg and the engine's ejector unit, whose steam condenses, {g3(jetRow("omega").unit85)}.</Line>
      </Problem>
    </Stack>
  );

  // ---- the nozzle at a back pressure --------------------------------------------------------
  const iso = (branch: "sub" | "sup"): (readonly [number, number])[] => prof.x.filter((x, i) => i === 0 || x !== prof.x[i - 1])
    .map((x) => [x, 1 / pRatio(x < 0 ? machFromArea(nozzleArea(x, exitRatio), k, "sub") : machFromArea(nozzleArea(x, exitRatio), k, branch), k)] as const);
  const mdot = st.flow * chokedMassFlow(k, p0, T0, MW, 1e-4);
  const nozzleCard = (
    <Box px="sm" py={8} style={BOX} data-card="nozzle">
      <OriginMark of={["page", "engine"]} run={engineRun} set={SETN}
        arithmetic="isentropic relations and the normal shock of the chapter along the page's nozzle (area 3 A_t at the inlet, a parabola in x on each side of the throat); the shock's position by bisection on the exit pressure"
        note="The engine supplies k; the engine has no nozzle unit, and every curve is the page's arithmetic." />
      <Group gap="md" mt={6} align="flex-start" wrap="wrap">
        <Box style={{ flex: "2 1 380px", minWidth: 280 }}>
          <NozzleFigure exitRatio={exitRatio} shockX={st.shockX} regime={st.regime} />
          <Text size="sm" fw={600} data-regime={st.regime}>At p_b/p_0 = {g4(back)}: {REGIME_TEXT[st.regime]}.</Text>
          <Text size="sm" data-jet-sentence={JET_SCHEMATIC[st.regime].kind}>{JET_SCHEMATIC[st.regime].sentence}</Text>
          <Box data-chart="pressure" mt={6}>
            <DryChart
              series={[
                { id: "p", label: "pressure at the back pressure of the control", color: BLUE, pts: zip(prof.p) },
                { id: "sub", label: "isentropic, subsonic after the throat (p_b1)", color: GREY, dash: "6 4", pts: iso("sub") },
                { id: "sup", label: "isentropic, supersonic after the throat (p_b3)", color: ORANGE, dash: "6 4", pts: iso("sup") },
              ]}
              guides={[throat, { dir: "h", at: back, label: "p_b/p_0", color: INK, dash: "2 3" },
                { dir: "h", at: criticalPressureRatio(k), label: "p*/p_0", color: RED }]}
              xLabel="position along the nozzle x (throat at 0, exit at 1), -" yLabel="pressure over vessel pressure p/p_0, -"
              yDomain={[0, 1.05]} aria="Pressure along the nozzle at the chosen back pressure, between the two isentropic solutions" />
          </Box>
          <Text size="xs" c="dimmed">
            Static pressure over the vessel pressure along the nozzle.  Dashed: the two isentropic flows with a sonic throat.  Red: the
            critical pressure, reached at the throat of a choked nozzle.  A vertical step in the blue line is the normal shock.
          </Text>
        </Box>
        <Box style={{ flex: "1 1 250px", minWidth: 240 }}>
          <KnobSlider knob={BACK_KNOB} value={back} onChange={setBack} showWhy />
          <Box mt={10}><KnobSlider knob={EXIT_KNOB} value={exitRatio} onChange={setExit} showWhy /></Box>
          <Box mt={10}><KnobSlider knob={P0_KNOB} value={p0bar} onChange={setP0} showWhy /></Box>
          <Group gap={6} wrap="wrap" mt={10} data-readouts="">
            <Readout dataKey="r1" label="p_b1/p_0: throat sonic" unit="" value={g4(lim.r1)} />
            <Readout dataKey="r2" label="p_b2/p_0: shock at exit" unit="" value={g4(lim.r2)} />
            <Readout dataKey="r3" label="p_b3/p_0: design" unit="" value={g4(lim.r3)} />
            <Readout dataKey="MaExit" label="exit Mach number" unit="" value={g4(st.MaExit)} />
            <Readout dataKey="pExit" label="exit-plane pressure" unit="bar" value={g4(st.pExit * p0bar)} />
            <Readout dataKey="flow" label="mass flow / choked" unit="" value={g4(st.flow)} />
            <Readout dataKey="mdot" label="mass flow per cm² of throat" unit="kg/s" value={g4(mdot)} />
            <Readout dataKey="MaShock" label="Mach ahead of the shock" unit="" value={g4(st.MaShock)} />
            <Readout dataKey="p0loss" label="stagnation pressure kept" unit="" value={g4(st.p0Exit)} />
          </Group>
        </Box>
      </Group>
    </Box>
  );
  const speedCard = (
    <Box px="sm" py={8} style={BOX} data-card="speeds">
      <OriginMark of={["page", "engine"]} run={engineRun} set={SETN}
        arithmetic="a = a_0 sqrt(T/T_0), V = Ma a, with a_0 = sqrt(k R T_0 / M) from the engine's k" />
      <Group gap="md" align="flex-start" wrap="wrap">
        <Box style={{ flex: "1 1 300px", minWidth: 270 }} data-chart="speeds">
          <DryChart
            series={[{ id: "V", label: "velocity V", color: BLUE, pts: zip(prof.V, a0) },
              { id: "a", label: "speed of sound a", color: ORANGE, pts: zip(prof.a, a0) }]}
            guides={[throat]} xLabel="position along the nozzle x, -" yLabel="velocity, m/s" yZero
            aria="Velocity of the gas and local speed of sound along the nozzle; they cross at the throat when it is choked" />
          <Text size="xs" c="dimmed">Velocity of the gas and local speed of sound, m/s.  The gas cools as it accelerates, so a falls while V
            rises; when the nozzle is choked the two cross at the throat and nowhere else.</Text>
        </Box>
        <Box style={{ flex: "1 1 300px", minWidth: 270 }} data-chart="mach">
          <DryChart series={[{ id: "Ma", label: "Mach number", color: BLUE, pts: zip(prof.Ma) }]}
            guides={[throat, { dir: "h", at: 1, label: "Ma = 1", color: RED }]}
            xLabel="position along the nozzle x, -" yLabel="Mach number Ma, -" yZero
            aria="Mach number along the nozzle at the chosen back pressure" />
          <Text size="xs" c="dimmed">Mach number along the nozzle.  Lower the back pressure from 1: the peak at the throat rises to 1
            (choking), then a supersonic stretch grows behind the throat and ends at the shock, which reaches the exit at p_b2.</Text>
        </Box>
      </Group>
    </Box>
  );

  // ---- the ejector -----------------------------------------------------------------------------
  const kSt = kOf("steam", MOTIVE_T_K);
  const ej: EjectorInput = { k: kSt, MW: ENGINE_GAS.steam.MW, Pm: Pm * BAR, Tm: MOTIVE_T_K, Ps: PsMbar * 100, Ts: SUCTION_T_K, ...EJECTOR_ETA };
  const curve = useMemo(() => ejectorCurve(ej, cr), [ej.k, ej.Pm, ej.Ps, cr]);   // eslint-disable-line react-hooks/exhaustive-deps
  const design = Array.from({ length: 40 }, (_, i) => 1.2 + 0.2 * i)
    .map((c) => [c, ejectorEntrainment(ej, c) ?? NaN] as const).filter((p) => Number.isFinite(p[1]));
  const steam1 = curve && curve.wDesign > 0 ? load / curve.wDesign : NaN;
  const SETE = ["motive steam pressure", "suction pressure", "design compression ratio", "load"] as const;
  const ejectorCard = (
    <Box px="sm" py={8} style={BOX} data-card="ejector">
      <OriginMark of={["page", "assumption", "engine"]} run={engineRun} set={SETE}
        assumed={`nozzle, mixing and diffuser efficiencies ${EJECTOR_ETA.etaN}, ${EJECTOR_ETA.etaM}, ${EJECTOR_ETA.etaD}; motive steam at ${MOTIVE_T_K} K and load at ${SUCTION_T_K} K; steam as an ideal gas on both sides`}
        note="The curves are the page's one-dimensional model with constant-pressure mixing, on a dry perfect gas; the only engine number is the heat-capacity ratio of steam.  The engine's ejector unit takes every state from the property package; the table after this card sets the two side by side." />
      <Group gap="md" mt={6} align="flex-start" wrap="wrap">
        <Box style={{ flex: "2 1 380px", minWidth: 280 }}>
          <Box data-chart="ejector-curve">
            {curve ? (
              <DryChart series={[{ id: "w", label: "entrainment ratio of the built stage", color: BLUE, pts: curve.pts.map(([P, w]) => [P / 100, w] as const) }]}
                guides={[{ dir: "v", at: curve.PdCritical / 100, label: "critical discharge pressure", color: RED }]}
                xLabel="discharge pressure P_d, mbar" yLabel="entrainment ratio, kg suction / kg motive" yZero
                aria="Entrainment ratio of a fixed ejector against its discharge pressure: constant up to the critical discharge pressure, then falling to zero" />
            ) : <Text size="sm" c="red" data-ejector-impossible="">One stage of this model cannot reach a compression ratio of {g4(cr)} at this motive pressure, even with no load: more stages are needed.</Text>}
          </Box>
          <Text size="xs" c="dimmed">
            A stage built for the design compression ratio, at fixed motive and suction pressures.  Left of the red line both streams are
            choked inside the ejector and the discharge pressure does not reach the suction: the entrainment is constant.  Right of it the
            ejector breaks: the entrainment falls along the mixing model and reaches zero at {g4(curve ? curve.PdZero / 100 : NaN)} mbar,
            beyond which discharge gas flows back into the column.
          </Text>
          <Box data-chart="ejector-design" mt={8}>
            <DryChart series={[{ id: "wd", label: "entrainment ratio at the design point", color: GREEN, pts: design }]}
              guides={[{ dir: "v", at: cr, label: "design", color: INK, dash: "2 3" }]}
              xLabel="compression ratio of the stage P_d/P_s, -" yLabel="entrainment ratio, kg/kg" yZero
              aria="Design entrainment ratio of one ejector stage against its compression ratio" />
          </Box>
          <Text size="xs" c="dimmed">What a stage can be built for: the entrainment ratio against the compression ratio, at the motive and
            suction pressures of the controls.  A higher compression ratio is paid in steam.</Text>
        </Box>
        <Box style={{ flex: "1 1 250px", minWidth: 240 }}>
          <KnobSlider knob={PM_KNOB} value={Pm} onChange={setPm} showWhy />
          <Box mt={10}><KnobSlider knob={PS_KNOB} value={PsMbar} onChange={setPs} showWhy /></Box>
          <Box mt={10}><KnobSlider knob={CR_KNOB} value={cr} onChange={setCr} showWhy /></Box>
          <Box mt={10}><KnobSlider knob={LOAD_KNOB} value={load} onChange={setLoad} showWhy /></Box>
          <Group gap={6} wrap="wrap" mt={10}>
            <Readout dataKey="w" label="entrainment ratio" unit="kg/kg" value={g4(curve?.wDesign)} />
            <Readout dataKey="PdCrit" label="critical discharge pressure" unit="mbar" value={g4(curve ? curve.PdCritical / 100 : NaN)} />
            <Readout dataKey="steam" label="motive steam" unit="kg/h" value={g4(steam1)} />
            <Readout dataKey="Vm" label="jet velocity" unit="m/s" value={g4(motiveVelocity(ej))} />
            <Readout dataKey="MaJet" label="jet Mach number" unit="" value={g4(machFromPressure(ej.Ps / ej.Pm, kSt))} />
            <Readout dataKey="throat" label="motive nozzle throat" unit="mm" value={g4(1000 * motiveThroatDiameter(ej, steam1 / 3600))} />
            <Readout dataKey="kSteam" label="k of steam (engine)" unit="" value={g4(kSt)} />
          </Group>
        </Box>
      </Group>
    </Box>
  );

  // ---- the perfect gas beside the engine's ejector unit -----------------------------------------
  const tb = EJECTOR_TABLE, duty = tb.duty;
  const unitRun: EngineRun = { mode: "recorded", case: EJECTOR_CASE, commit: "stored results" };
  const rowName: Readonly<Record<string, string>> = {
    drop: "enthalpy drop of the steam, without loss, kJ/kg", jet: "jet velocity, m/s", jetT: "temperature of the jet, K",
    cr: `compression ratio at ${g3(tb.omega)} kg of load per kg of steam`, omega: `kg of load per kg of steam at a compression ratio of ${g3(tb.cr)}`,
    steam: `kg of steam per kg of load, from ${g3(duty.Ps / BAR)} bar to the atmosphere`, zero: "compression ratio with no load",
  };
  const shown = (v: number): string => (v >= 100 ? v.toFixed(0) : v.toPrecision(3));
  const unitCard = (
    <Box px="sm" py={8} style={BOX} data-card="page-vs-unit">
      <Title order={5}>The hand estimate beside the engine's ejector unit</Title>
      <OriginMark of={["engine", "page"]} run={unitRun}
        arithmetic="the page's columns: the three equations of this step on the same streams and efficiencies, with the heat-capacity ratio of steam at the motive temperature"
        note="The unit's columns are stored runs; the controls do not move this table." />
      <Text size="sm" mt={4}>
        Steam at {g3(duty.Pm / BAR)} bar and {duty.Tm} K draws humid air at {g3(duty.Ps / BAR)} bar and {duty.Ts} K.  Both columns use the same balances and the same
        efficiencies: {duty.etaN} for the nozzle, {duty.etaM} for the mixing, and two values for the diffuser, {tb.etaD} (the case) and {tb.etaDPage} (this page).
      </Text>
      <Box style={SCROLL} mt={6}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="page-vs-unit">
          <Table.Thead>
            <Table.Tr><Table.Th rowSpan={2}></Table.Th><Table.Th colSpan={2}>diffuser {tb.etaD}</Table.Th><Table.Th colSpan={2}>diffuser {tb.etaDPage}</Table.Th></Table.Tr>
            <Table.Tr><Table.Th>page: dry perfect gas</Table.Th><Table.Th>unit: steam that condenses</Table.Th><Table.Th>page</Table.Th><Table.Th>unit</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {tb.rows.map((r) => (
              <Table.Tr key={r.key} data-model-row={r.key}>
                <Table.Td>{rowName[r.key] ?? r.label}</Table.Td>
                {[r.page, r.unit, r.page85, r.unit85].map((v, i) => <Table.Td key={i} style={{ textAlign: "right" }}>{shown(v)}</Table.Td>)}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt={6}>
        Why they differ.  A gas that never condensed would leave the nozzle at {shown(jetRow("jetT").page)} K.  Real steam cannot stay dry at that temperature: at equilibrium {g3(100 * tb.wetExit)} %
        of the jet is liquid and the jet stays at {shown(jetRow("jetT").unit)} K.  The steam that condenses releases its latent heat, the heat becomes velocity, and the jet
        leaves at {shown(jetRow("jet").unit)} m/s where the perfect gas gives {shown(jetRow("jet").page)}.  A faster jet draws more load, and this explains nearly all of the difference: give the perfect gas the
        unit's jet velocity and its {g3(jetRow("omega").page)} kg of load per kg of steam becomes {g3(entrainmentAtUnitJet(tb.etaD))}, beside the unit's {g3(jetRow("omega").unit)}.  The rest comes from the
        mixture, which is wet and holds air.
      </Text>
      <Text size="sm" mt={4}>
        How to use the two.  The perfect gas can be worked on paper and shows every direction; for steam it asks for too much motive flow, and the error grows toward the largest
        compression ratio.  The unit assumes that steam condenses the moment it can, while in a real nozzle it condenses late.  No measured ejector is behind either column.
      </Text>
    </Box>
  );

  // ---- ejector against a dry vacuum pump -------------------------------------------------------
  const sys = stagedEjectors(ej, P_ATM, stages, load, condensers);
  const other = stagedEjectors(ej, P_ATM, stages, load, !condensers);
  const kLoad = kOf("air", SUCTION_T_K);
  const pumpW = pumpPower(kLoad, ENGINE_GAS.air.MW, SUCTION_T_K, ej.Ps, P_ATM, load / 3600, PUMP_ETA);
  const steamCost = sys.steam !== null ? (sys.steam / 1000) * steamPrice * HOURS_PER_YEAR : NaN;
  const powerCost = (pumpW / 1e6) * powerPrice * HOURS_PER_YEAR;
  const compareCard = (
    <Box px="sm" py={8} style={BOX} data-card="compare">
      <OriginMark of={["page", "assumption", "engine"]} run={engineRun}
        set={[...SETE, "number of stages", "condensers", "price of steam", "price of electricity"]}
        assumed={`the pump's overall efficiency ${PUMP_ETA}; ${HOURS_PER_YEAR} h/year; the load compressed by the pump as air at ${SUCTION_T_K} K; condensers that remove all the motive steam`}
        note="Stage steam = stage load / entrainment ratio of the page's model at that stage's own suction pressure; pump power = adiabatic compression of the load to 1.013 bar over the assumed efficiency.  The tables are the page's; one sentence under them quotes stored results of the engine's ejector unit." />
      <Group gap="md" mt={6} align="flex-start" wrap="wrap">
        <Box style={{ flex: "2 1 380px", minWidth: 280, ...SCROLL }}>
          <Table withTableBorder withColumnBorders fz="xs" data-stage-table="">
            <Table.Thead><Table.Tr>
              <Table.Th>stage</Table.Th><Table.Th>suction, mbar</Table.Th><Table.Th>discharge, mbar</Table.Th>
              <Table.Th>entrainment, kg/kg</Table.Th><Table.Th>gas drawn, kg/h</Table.Th><Table.Th>motive steam, kg/h</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {sys.stages.map((s, i) => (
                <Table.Tr key={i} data-stage-row={i + 1}>
                  <Table.Td>{i + 1}</Table.Td><Table.Td>{g4(s.Ps / 100)}</Table.Td><Table.Td>{g4(s.Pd / 100)}</Table.Td>
                  <Table.Td>{s.w === null ? "cannot reach it" : g4(s.w)}</Table.Td><Table.Td>{g4(s.load)}</Table.Td><Table.Td>{g4(s.steam)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
          <Table withTableBorder withColumnBorders fz="xs" mt={8} data-compare-table="">
            <Table.Thead><Table.Tr>
              <Table.Th></Table.Th><Table.Th>ejectors, {stages} stage{stages > 1 ? "s" : ""}</Table.Th><Table.Th>dry vacuum pump</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>what it consumes</Table.Td><Table.Td>{g4(sys.steam)} kg/h of steam</Table.Td><Table.Td>{g4(pumpW / 1000)} kW of electricity</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>per kg of load</Table.Td><Table.Td>{g4(sys.steam !== null ? sys.steam / load : NaN)} kg of steam</Table.Td><Table.Td>{g4(pumpW / 1000 / load)} kWh</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>cost per year</Table.Td><Table.Td>{g3(steamCost)} EUR</Table.Td><Table.Td>{g3(powerCost)} EUR</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>effluent</Table.Td><Table.Td>{g4(sys.steam)} kg/h of condensate that has met the process vapor</Table.Td><Table.Td>none from the machine</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>{condensers ? "without condensers" : "with condensers"}</Table.Td><Table.Td>{g4(other.steam)} kg/h of steam</Table.Td><Table.Td>—</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
          <Text size="sm" mt={6} data-unit-train="">
            The engine&apos;s ejector unit says the same about condensers.  From {g3(duty.Ps / BAR)} bar to the atmosphere, with a diffuser efficiency of {tb.etaD}, one stage takes {shown(jetRow("steam").unit)} kg of
            steam per kg of load; two stages with a condenser between them, at {g3(tb.train.between / BAR)} bar, take {shown(tb.train.steamPerLoad)} (stored results of the cases ejector03 and ejector02).
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            The stages share the compression from the suction pressure to 1.013 bar at equal ratio ({g4(Math.pow(P_ATM / ej.Ps, 1 / stages))} each).
            A stage the model cannot build at that ratio is named; add a stage.  The pump's energy is small beside the steam's: the
            ejector is chosen for its price, its tolerance of corrosive and dirty vapors and its absence of moving parts, and it is
            paid for in steam and in condensate.
          </Text>
        </Box>
        <Box style={{ flex: "1 1 250px", minWidth: 240 }}>
          <KnobSlider knob={STAGES_KNOB} value={stages} onChange={setStages} showWhy />
          <Switch mt={10} size="sm" checked={condensers} onChange={(e) => setCondensers(e.currentTarget.checked)}
            label="condensers between the stages" data-knob="condensers" />
          <Box mt={10}><KnobSlider knob={STEAM_PRICE_KNOB} value={steamPrice} onChange={setSteamPrice} showWhy /></Box>
          <Box mt={10}><KnobSlider knob={POWER_PRICE_KNOB} value={powerPrice} onChange={setPowerPrice} showWhy /></Box>
        </Box>
      </Group>
    </Box>
  );

  // ---- the chapter, in the order set for it -----------------------------------------------------
  const bench = (node: ReactNode): Piece => ({ kind: "bench", node });
  const title = (n: number): string => LAVAL_STEPS.find((s) => s.n === n)!.title;
  const blocks: LessonBlock[] = [
    { id: "energy", title: title(1), pieces: [bench(<EnergyFigure />), { kind: "step", n: 1 }] },
    { id: "mass", title: title(2), pieces: [bench(<MassFigure />), { kind: "step", n: 2 }] },
    { id: "sound", title: title(3), pieces: [bench(<SoundFigure />), { kind: "step", n: 3 }, bench(gammaCard)] },
    { id: "area-velocity", title: title(4), pieces: [{ kind: "step", n: 4 }] },
    { id: "isentropic", title: title(5), pieces: [{ kind: "step", n: 5 }, bench(areaCard)] },
    { id: "shock", title: title(6), pieces: [{ kind: "step", n: 6 }] },
    { id: "worked-examples", title: "Worked examples", pieces: [bench(examples)] },
    { id: "problems-on-paper", title: "Problems on paper, with worked solutions", pieces: [bench(problems)] },
    { id: "nozzle", title: title(7), pieces: [{ kind: "step", n: 7 }, bench(nozzleCard), bench(speedCard)] },
    { id: "ejector", title: title(8), pieces: [bench(<EjectorFigure />), { kind: "step", n: 8 }, bench(ejectorCard), bench(unitCard)] },
    { id: "ejector-or-pump", title: title(9), pieces: [{ kind: "step", n: 9 }, bench(<TwoStageFigure />), bench(compareCard)] },
    { id: "practical-notes", title: title(10), pieces: [{ kind: "step", n: 10 }] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Compressible flow in a nozzle and the steam ejector",
    question: LAVAL_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          For {rec.label} at {T0} K the engine gives k = {g4(k)}, and the speed of sound there is {g4(a0)} m/s; a choked throat
          passes {g4(chokedMassFlow(k, p0, T0, MW, 1e-4))} kg/s per cm² at {g4(p0bar)} bar.
        </Text>
        <OriginMark of={["engine", "page"]} run={engineRun} set={["gas", "stagnation temperature", "stagnation pressure"]}
          note="k from the engine's ideal-gas heat capacity; the speed of sound and the choked flow are the page's arithmetic on it" />
      </Group>
    ),
    steps: LAVAL_STEPS, quiz: [], limits: LAVAL_LIMITS,
    blocks,
  };
  return <LessonDocument tool="laval-nozzle" doc={doc} />;
}
