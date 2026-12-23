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
  PistonBench -- Experiment 1 of the page `thermo-experiments`: the adiabatic
  piston (design docs/design/c679-thermo-virtual-labs.md section 5.1).  The
  six parts of an experiment, in order: apparatus, predict, move, read, the
  line of the balance that explains it (then the problems, in the tool file).

  The bench holds two knobs: the external pressure (the slider; its low end
  is free expansion into a vacuum) and the number of lots of weights (1, 2,
  4, 8 or reversible).  Everything it prints is a live engine run through
  `usePistonRun` or the page's arithmetic on its numbers (pistonModel.ts).
\*---------------------------------------------------------------------------*/

import { lazy, Suspense, useState } from "react";
import { Box, Group, Loader, SegmentedControl, Slider, Stack, Table, Text } from "@mantine/core";

import { OriginMark } from "../origin.js";
import type { EngineRun } from "../originKinds.js";
import { PISTON_KNOBS } from "../thermoExperimentsLesson.js";
import type { GripSpec } from "../../glassLab/grips.js";
import { ApparatusFrame, BalanceStrip, PredictField, type BalanceLine } from "./ExperimentFrame.js";
import { PISTON_WITNESS, R_GAS, workRatio, type PistonResult, type PistonSpec, type PistonState } from "./pistonModel.js";
import { usePistonRun } from "./usePistonRun.js";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
export const g4 = sig(4), g5 = sig(5);
/** A number written after a minus sign: a negative one stands in brackets. */
export const minus = (v: number): string => (v < 0 ? `(${g5(v)})` : g5(v));
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const Piston3D = lazy(() => import("./piston3d/Piston3D.js"));

export type StepChoice = "1" | "2" | "4" | "8" | "reversible";

/** The path the reader chose, out of one engine result. */
export interface ChosenPath {
  /** end state of the chosen path */
  end: PistonState;
  work: number; Sgen: number;
  reversible: boolean;
}

export function chosenPath(r: PistonResult, choice: StepChoice): ChosenPath {
  if (choice === "reversible" && r.reversible)
    return { end: r.reversible, work: r.workReversible ?? 0, Sgen: r.reversible.S - r.start.S, reversible: true };
  return { end: r.path[r.path.length - 1]!, work: r.work, Sgen: r.Sgen, reversible: false };
}

/** The spec the engine runs for a reader's choice: "reversible" is read off the same run as one step. */
export function pistonSpecFor(Pext_bar: number, choice: StepChoice, ratio: number): PistonSpec {
  const steps = (choice === "reversible" ? 1 : Number(choice)) as 1 | 2 | 4 | 8;
  return { T1: PISTON_KNOBS.T1, P1: PISTON_KNOBS.P1_bar * 1e5, Pext: Pext_bar * 1e5, steps, volumeRatio: ratio };
}

// ---- the apparatus ----------------------------------------------------------------

function Cylinder({ x, state, vmax, title }: { x: number; state: PistonState; vmax: number; title: string }): JSX.Element {
  const ink = "currentColor";
  const H = 120, top = 40, w = 90;
  const gas = Math.max(8, H * (state.v / vmax));
  return (
    <g data-cylinder={title}>
      <rect x={x} y={top} width={w} height={H} fill="none" stroke={ink} strokeWidth={1.6} />
      <rect x={x + 1} y={top + H - gas} width={w - 2} height={gas} fill={ink} fillOpacity={0.12} />
      <rect x={x - 6} y={top + H - gas - 8} width={w + 12} height={8} fill={ink} />
      <line x1={x + w / 2} y1={top - 14} x2={x + w / 2} y2={top + H - gas - 10} stroke={ink} strokeWidth={1.2} />
      <text x={x + w / 2} y={top + H + 18} textAnchor="middle" fontSize={11} fontWeight={700} fill={ink}>{title}</text>
      <text x={x + w / 2} y={top + H + 33} textAnchor="middle" fontSize={11} fill={ink}>T = {g5(state.T)} K</text>
      <text x={x + w / 2} y={top + H + 47} textAnchor="middle" fontSize={11} fill={ink}>P = {g4(state.P / 1e5)} bar</text>
      <text x={x + w / 2} y={top + H + 61} textAnchor="middle" fontSize={11} fill={ink}>V = {g4(state.v * 1000)} L/mol</text>
    </g>
  );
}

/** The T-s sketch: the reversible path is the vertical line; the chosen path ends to its right by S_gen. */
function TsSketch({ r, c }: { r: PistonResult; c: ChosenPath }): JSX.Element {
  const ink = "currentColor";
  const pts = [r.start, c.end, ...(r.reversible ? [r.reversible] : [])];
  const sMin = Math.min(...pts.map((p) => p.S)), sMax = Math.max(...pts.map((p) => p.S));
  const tMin = Math.min(...pts.map((p) => p.T)), tMax = Math.max(...pts.map((p) => p.T));
  const sx = (s: number): number => 60 + (sMax > sMin ? ((s - sMin) / (sMax - sMin)) * 180 : 0);
  const ty = (t: number): number => 150 - (tMax > tMin ? ((t - tMin) / (tMax - tMin)) * 110 : 0);
  const a = r.start, b = r.reversible, e = c.end;
  return (
    <svg viewBox="0 0 320 190" width="100%" style={{ minWidth: 280, maxWidth: 340, display: "block" }} role="img"
      aria-label="Temperature against entropy: the reversible path is vertical; the chosen path ends to its right by the entropy generated" data-ts-sketch="">
      <line x1={50} y1={160} x2={290} y2={160} stroke={ink} strokeWidth={1.2} />
      <line x1={50} y1={160} x2={50} y2={20} stroke={ink} strokeWidth={1.2} />
      <text x={170} y={182} textAnchor="middle" fontSize={11} fill={ink}>s (J/(mol K))</text>
      <text x={8} y={90} fontSize={11} fill={ink} transform="rotate(-90 14 90)" textAnchor="middle">T (K)</text>
      {b && <line x1={sx(a.S)} y1={ty(a.T)} x2={sx(b.S)} y2={ty(b.T)} stroke={ink} strokeWidth={1.6} />}
      <line x1={sx(a.S)} y1={ty(a.T)} x2={sx(e.S)} y2={ty(e.T)} stroke={ink} strokeWidth={1.2} strokeDasharray="5 4" />
      {[{ p: a, t: "start" }, { p: e, t: c.reversible ? "reversible end" : "chosen end" }].map(({ p, t }) => (
        <g key={t}>
          <circle cx={sx(p.S)} cy={ty(p.T)} r={3.5} fill={ink} />
          <text x={sx(p.S) + 8} y={ty(p.T) + (t === "start" && a.T < e.T ? 6 : -6)} fontSize={11} fill={ink}>{t}</text>
        </g>
      ))}
      {!c.reversible && b && <circle cx={sx(b.S)} cy={ty(b.T)} r={3.5} fill="none" stroke={ink} strokeWidth={1.4} />}
      {!c.reversible && b && <text x={sx(b.S) + 8} y={ty(b.T) - 6} fontSize={11} fill={ink}>reversible end</text>}
    </svg>
  );
}

export function PistonFigure({ r, c, choice }: { r: PistonResult; c: ChosenPath; choice: StepChoice }): JSX.Element {
  const states: { s: PistonState; title: string }[] = [
    { s: r.start, title: "start" },
    ...(r.reversible && !c.reversible ? [{ s: r.reversible, title: "reversible end" }] : []),
    { s: c.end, title: c.reversible ? "reversible end" : choice === "1" ? "sudden end" : `${choice} lots, end` },
  ];
  const vmax = Math.max(...states.map((x) => x.s.v));
  return (
    <ApparatusFrame id="piston"
      caption="One mole of gas in an insulated cylinder under a piston.  Piston heights are the molar volumes of the run; the dashed line on the temperature-entropy sketch is the path of the chosen way, which is not a sequence of equilibrium states.  The reversible path is the vertical line, and the chosen end lies to its right by the entropy generated.">
      <Group gap="md" wrap="wrap" align="flex-start">
        <svg viewBox={`0 0 ${states.length * 130 + 10} 250`} width={states.length * 130 + 10} style={{ display: "block", maxWidth: "100%" }}
          role="img" aria-label="Cylinders with piston at the start and at the end states, each with temperature, pressure and volume" data-piston-figure="">
          {states.map((x, i) => <Cylinder key={x.title} x={10 + i * 130} state={x.s} vmax={vmax} title={x.title} />)}
        </svg>
        <TsSketch r={r} c={c} />
      </Group>
    </ApparatusFrame>
  );
}

// ---- the reading ----------------------------------------------------------------

function Row({ what, value, unit, by }: { what: string; value: string; unit: string; by: string }): JSX.Element {
  return (
    <Table.Tr data-number-of={by}>
      <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{value}</Table.Td>
      <Table.Td>{unit}</Table.Td><Table.Td>{by}</Table.Td>
    </Table.Tr>
  );
}

/** The balance lines of the chosen path, evaluated with the numbers just read. */
export function pistonBalanceLines(r: PistonResult, c: ChosenPath): BalanceLine[] {
  const a = r.start, e = c.end;
  return [
    {
      id: "energy", general: "u2 − u1 = q + w", origin: "engine",
      struck: [{ term: "q", why: "the wall and the piston are insulated" }],
      surviving: `w = u2 − u1 = ${g5(e.u)} − ${minus(a.u)} = ${g5(c.work)} J/mol  (u = h − P v)`,
    },
    {
      id: "entropy", general: "s2 − s1 = ∫δq/T_b + s_gen", origin: "engine",
      struck: [{ term: "∫δq/T_b", why: "q = 0 along the whole path" }],
      surviving: `s_gen = s2 − s1 = ${g5(e.S)} − ${g5(a.S)} = ${g5(c.Sgen)} J/(mol K)`,
    },
  ];
}

/** The outside pressure, on a rail beside the cylinder: pushed down, the pressure rises, as the piston goes. */
const PEXT_GRIP: readonly GripSpec[] = [{
  id: "pext", label: "outside pressure", unit: "bar", min: PISTON_KNOBS.PextMin_bar, max: PISTON_KNOBS.PextMax_bar, step: PISTON_KNOBS.PextStep_bar,
  part: { kind: "slide", from: [0.13, 0.42, 0], to: [0.13, 0.14, 0] }, labelAt: "right",
}];

export function PistonBench({ initialPext = PISTON_KNOBS.PextDefault_bar, initialChoice = "1" as StepChoice, preset }: {
  initialPext?: number; initialChoice?: StepChoice; preset?: PistonResult;
}): JSX.Element {
  const [Pext, setPext] = useState<number>(initialPext);
  const [choice, setChoice] = useState<StepChoice>(initialChoice);
  const [ratio, setRatio] = useState<number>(PISTON_KNOBS.volumeRatios[1]);
  const free = Pext === 0;
  const run = usePistonRun(preset ? null : pistonSpecFor(Pext, choice, ratio));
  const r = preset ?? run.result;
  const live: EngineRun = { mode: "live", case: PISTON_WITNESS, busy: run.busy, runKey: run.key };
  const c = r ? chosenPath(r, free ? "1" : choice) : null;
  const ratioW = r ? workRatio(r) : null;
  const marks = [0, 1, 2, 4, 6, 8, 10].map((v) => ({ value: v, label: v === 0 ? "0 (vacuum)" : String(v) }));
  const question = free
    ? `The piston is withdrawn and the gas expands into an evacuated space to ${ratio} times its volume.  What is its final temperature?`
    : choice === "reversible"
      ? `The weights for ${Pext} bar are added grain by grain.  What is the final temperature?`
      : choice === "1"
        ? `All the weights for ${Pext} bar are dropped on the piston at once.  What is the final temperature?`
        : `The weights for ${Pext} bar are put on in ${choice} lots of equal pressure ratio.  What is the final temperature?`;

  return (
    <Stack gap="sm" data-experiment="piston">
      <Text size="sm">
        One mole of nitrogen at {PISTON_KNOBS.T1} K and {PISTON_KNOBS.P1_bar} bar in an insulated cylinder under a piston
        loaded with weights.  The external pressure is set with the orange handle beside the cylinder or with the slider, and is applied in the number of lots
        chosen, or reversibly.
      </Text>
      {r && c && (
        <Suspense fallback={null}>
          <Piston3D result={r} reversible={c.reversible} fallback={null} grips={preset ? undefined : { specs: PEXT_GRIP, values: { pext: Pext }, onCommit: (_id, v) => setPext(v) }} />
        </Suspense>
      )}
      {r && c && <PistonFigure r={r} c={c} choice={free ? "1" : choice} />}
      {!r && <Box p="xs" style={CARD}><Text size="sm" c="dimmed">The engine is computing the states of the cylinder.</Text></Box>}

      <Box p="xs" style={CARD} data-section="predict">
        <PredictField id="piston" question={question} unit="K" actual={c ? c.end.T : null} />
      </Box>

      <Box p="xs" style={CARD} data-section="move">
        <Stack gap="xs">
          <Text size="sm" fw={600}>External pressure after the change, bar</Text>
          <Box px="md" pb="lg">
            <Slider value={Pext} onChange={setPext} min={PISTON_KNOBS.PextMin_bar} max={PISTON_KNOBS.PextMax_bar}
              step={PISTON_KNOBS.PextStep_bar} marks={marks} label={(v) => `${v} bar`} disabled={preset !== undefined}
              aria-label="External pressure, bar" data-knob="pext" />
          </Box>
          {!free ? (
            <>
              <Text size="sm" fw={600}>Number of lots of weights</Text>
              <SegmentedControl size="xs" value={choice} onChange={(v) => setChoice(v as StepChoice)}
                data={[...PISTON_KNOBS.steps.map((n) => ({ value: String(n), label: String(n) })), { value: "reversible", label: "reversible" }]}
                disabled={preset !== undefined} aria-label="Number of lots of weights" data-knob="steps" />
            </>
          ) : (
            <>
              <Text size="sm" fw={600}>Final volume over initial volume</Text>
              <SegmentedControl size="xs" value={String(ratio)} onChange={(v) => setRatio(Number(v))}
                data={PISTON_KNOBS.volumeRatios.map((n) => ({ value: String(n), label: String(n) }))}
                disabled={preset !== undefined} aria-label="Final volume over initial volume" data-knob="volumeRatio" />
            </>
          )}
        </Stack>
      </Box>

      {run.busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the states ({run.batches} engine runs done)</Text></Group>}
      {run.err && <Text size="xs" c="red" ff="monospace">{run.err}</Text>}

      {r && c && (
        <Box p="xs" style={CARD} data-section="read">
          <OriginMark of="engine" run={live}
            note="temperature, pressure, enthalpy, entropy and molar volume of every state are returned by the engine: propertyPoint for the start and for each end, flashSpec by pressure and entropy for the reversible end, flashSpec by pressure and enthalpy for each sudden step" />
          <OriginMark of="page"
            arithmetic={free
              ? "h2 target = u1 + P2 V2 (two passes of the pressure); w = u2 − u1; s_gen = s2 − s1; u = h − P v"
              : "h2 target = h1 + (P2 − P1) v1; w = u2 − u1; s_gen = s2 − s1; u = h − P v; the first-law residual = u2 − u1 + P2 (v2 − v1); hand values at the constant heat capacity of the start state"}
            note="the enthalpy target of each step, the work, the entropy generated and the hand values are arithmetic of the page on engine numbers" />
          <Box style={SCROLL}>
            <Table withTableBorder withColumnBorders fz="xs" data-piston-table="">
              <Table.Thead><Table.Tr>
                <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                <Row what="start: temperature, pressure" value={`${g5(r.start.T)}, ${g4(r.start.P / 1e5)}`} unit="K, bar" by="engine" />
                <Row what={`final temperature, ${c.reversible ? "reversible" : free ? "free expansion" : choice === "1" ? "one sudden step" : `${choice} lots`}`} value={g5(c.end.T)} unit="K" by="engine" />
                <Row what="final pressure" value={g4(c.end.P / 1e5)} unit="bar" by="engine" />
                <Row what="work received by the gas, w = u2 − u1" value={g5(c.work)} unit="J/mol" by="page" />
                <Row what="entropy generated, s2 − s1" value={g5(c.Sgen)} unit="J/(mol K)" by="page" />
                {r.reversible && !c.reversible && (
                  <>
                    <Row what="reversible path: final temperature" value={g5(r.reversible.T)} unit="K" by="engine" />
                    <Row what="reversible path: work received" value={g5(r.workReversible)} unit="J/mol" by="page" />
                    <Row what="work received, chosen path over reversible" value={g4(ratioW)} unit="–" by="page" />
                  </>
                )}
                {!free && (
                  <Row what="first law of the last step, u2 − u1 + P2 (v2 − v1)" value={c.reversible ? "—" : g4(r.firstLawResidual)} unit="J/mol" by="page" />
                )}
                {free && <Row what="final volume against the chosen one, v / V2 − 1" value={g4(r.volumeResidual)} unit="–" by="page" />}
                {free && <Row what="ideal gas: R ln (V2 / V1)" value={g5(R_GAS * Math.log(ratio))} unit="J/(mol K)" by="page" />}
                {!free && <Row what="hand, constant heat capacity, reversible" value={g5(r.handReversibleT)} unit="K" by="page" />}
                {!free && <Row what="hand, constant heat capacity, one sudden step" value={g5(r.handSuddenT)} unit="K" by="page" />}
                {!free && <Row what="ideal-gas heat capacity at the start, c_p" value={g5(r.Cp_ig)} unit="J/(mol K)" by="engine" />}
              </Table.Tbody>
            </Table>
          </Box>
          <Text size="sm" mt={4}>
            The hand values take the heat capacity of the start state as constant.  The engine's heat capacity of
            nitrogen rises with temperature, so the engine's end temperatures lie below the hand values and the
            gap grows with the temperature reached.
          </Text>
        </Box>
      )}

      {r && c && (
        <Box p="xs" style={CARD} data-section="balance">
          <Text size="sm" fw={600} mb={4}>The line of the balance that explains it</Text>
          <BalanceStrip lines={pistonBalanceLines(r, c)} />
          <Text size="sm" mt={4}>
            With no heat, the whole difference between the paths is in how much work the gas received, and the
            entropy balance says where it went: the work in excess of the reversible work raised the internal energy
            of the gas without being recoverable, and the entropy generated measures it.
          </Text>
        </Box>
      )}
    </Stack>
  );
}
