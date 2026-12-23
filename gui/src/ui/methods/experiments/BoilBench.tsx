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
  BoilBench -- Experiment 4 of the page `thermo-experiments`: a binary mixture
  boiled under a piston (design docs/design/c679-thermo-virtual-labs.md
  section 5.4).  The six parts of an experiment, in order: apparatus (the SVG
  drawing), predict, move, read, the line of the balance that explains it; the
  problems are in the tool file.

  Two knobs: the charge (the overall benzene fraction, three engine charges)
  and the heat added (the engine's seven states of the charge, from the liquid
  below its boiling range to the vapour above it).  Everything printed is an
  engine row or the page's arithmetic on engine rows (boilModel.ts).  A glass
  scene of the shared kit (boil3d/) shows the charge under its piston, the
  piston at a height that follows the vapour fraction (schematic); the SVG
  drawing stays beside it and is the whole figure where WebGL2 is absent.
\*---------------------------------------------------------------------------*/

import { lazy, Suspense, useMemo, useState } from "react";
import { Box, Group, Loader, SegmentedControl, Slider, Stack, Table, Text } from "@mantine/core";

import { OriginMark } from "../origin.js";
import type { EngineRun } from "../originKinds.js";
import { useMethodRun } from "../../../case/methodRun.js";
import { listGrip } from "../../glassLab/grips.js";
import { ApparatusFrame, BalanceStrip, PredictField, type BalanceLine } from "./ExperimentFrame.js";
import { opSourceOf } from "./ThrottleBench.js";
import {
  BOIL_CHARGES, BOIL_P_PA, BOIL_WITNESS, STATE_LABEL, boilStates, boilingRange, heatOfBoiling, heatSince, leverResidual, lensRows, relativeVolatility,
  type BoilRow, type LensPoint, type OpSource,
} from "./boilModel.js";
import { sceneState } from "./boil3d/boilScene.js";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g4 = sig(4), g5 = sig(5);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const Boil3D = lazy(() => import("./boil3d/Boil3D.js"));

/** The live run of the witness. */
export function useBoilSource(): { src: OpSource | null; busy: boolean; err: string | null; runKey: string } {
  const run = useMethodRun(BOIL_WITNESS, [], "boil", "choupoProps");
  const src = useMemo(() => (run.result?.operationResults ? opSourceOf(run.result.operationResults) : null), [run.result]);
  return { src, busy: run.busy, err: run.err, runKey: run.result ? "done" : "wait" };
}

/** The question of the predict field for a charge, and the engine's answer it reveals. */
export function boilPrediction(z: number, bub: BoilRow): { question: string; unit: string; actual: number } {
  return {
    question: `A closed charge of ${z} benzene and ${g4(1 - z)} toluene is heated under a piston at 1 atm.  Benzene boils at 353 K and toluene at 384 K.  At what temperature does the first bubble form?`,
    unit: "K", actual: bub.T,
  };
}

/** The balance lines of the charge, evaluated with the numbers just read. */
export function boilBalanceLines(start: BoilRow, r: BoilRow): BalanceLine[] {
  const lev = leverResidual(r);
  return [
    { id: "mass", general: "n_B = n z = (n_L x) + (n_V y)", origin: "engine", struck: [{ term: "inflow and outflow", why: "the charge is closed" }],
      surviving: r.x === null || r.y === null ? `one phase: x = y = z = ${g4(r.z)}` : `z = (1 − ${g4(r.V)}) ${g4(r.x)} + ${g4(r.V)} ${g4(r.y)}; residual ${g4(lev)}` },
    { id: "energy", general: "Q + W_other = n (h_2 − h_1)", origin: "engine", struck: [{ term: "W_other", why: "the only work is the piston's boundary work, which h already carries at constant pressure" }],
      surviving: `Q/n = H − H_start = ${g5(r.H / 1000)} − ${start.H < 0 ? `(${g5(start.H / 1000)})` : g5(start.H / 1000)} = ${g5(heatSince(start, r) / 1000)} kJ/mol` },
  ];
}

function BoilDrawing({ lens, row, z }: { lens: readonly LensPoint[]; row: BoilRow; z: number }): JSX.Element {
  const ink = "currentColor";
  const Ts = lens.flatMap((p) => [p.Tbub, p.Tdew]), lo = Math.min(...Ts) - 3, hi = Math.max(...Ts) + 3;
  const cx = (c: number): number => 205 + c * 140, cy = (T: number): number => 150 - ((T - lo) / Math.max(1, hi - lo)) * 125;
  const vf = Math.min(1, Math.max(0, row.V));
  const pistonY = 70 - 28 * vf;
  return (
    <svg viewBox="0 0 360 230" width="100%" style={{ minWidth: 300, maxWidth: 400, display: "block" }} role="img"
      aria-label="A cylinder under a piston with the liquid and vapour compositions, and the temperature against benzene fraction with the bubble and dew lines" data-boil-figure="">
      <line x1={14} y1={30} x2={14} y2={125} stroke={ink} strokeWidth={1.6} />
      <line x1={84} y1={30} x2={84} y2={125} stroke={ink} strokeWidth={1.6} />
      <line x1={14} y1={125} x2={84} y2={125} stroke={ink} strokeWidth={1.6} />
      <rect x={14} y={pistonY} width={70} height={5} fill={ink} />
      <line x1={49} y1={pistonY} x2={49} y2={pistonY - 14} stroke={ink} strokeWidth={1.6} />
      <rect x={15} y={100} width={68} height={24} fill={ink} fillOpacity={0.16} />
      <text x={49} y={146} textAnchor="middle" fontSize={11} fontWeight={700} fill={ink}>1 mol, z = {g4(z)}</text>
      <text x={49} y={160} textAnchor="middle" fontSize={11} fill={ink}>T = {g5(row.T)} K</text>
      <text x={49} y={174} textAnchor="middle" fontSize={11} fill={ink}>vapour {g4(row.V)} mol</text>
      <text x={49} y={188} textAnchor="middle" fontSize={11} fill={ink}>x = {row.x === null ? "—" : g4(row.x)}, y = {row.y === null ? "—" : g4(row.y)}</text>
      <line x1={205} y1={150} x2={345} y2={150} stroke={ink} strokeWidth={1.2} />
      <line x1={205} y1={150} x2={205} y2={20} stroke={ink} strokeWidth={1.2} />
      <text x={275} y={168} textAnchor="middle" fontSize={11} fill={ink}>benzene mole fraction</text>
      <text x={200} y={18} textAnchor="end" fontSize={11} fill={ink}>T (K)</text>
      <polyline fill="none" stroke={ink} strokeWidth={1.4} points={lens.map((p) => `${cx(p.z)},${cy(p.Tbub)}`).join(" ")} />
      <polyline fill="none" stroke={ink} strokeWidth={1.4} strokeDasharray="5 3" points={lens.map((p) => `${cx(p.z)},${cy(p.Tdew)}`).join(" ")} />
      <line x1={cx(z)} y1={20} x2={cx(z)} y2={150} stroke={ink} strokeWidth={1} strokeDasharray="1 3" />
      {row.x !== null && row.y !== null && <line x1={cx(row.x)} y1={cy(row.T)} x2={cx(row.y)} y2={cy(row.T)} stroke={ink} strokeWidth={1.2} />}
      <circle cx={cx(z)} cy={cy(row.T)} r={4} fill={ink} />
      <text x={355} y={184} textAnchor="end" fontSize={10} fill={ink}>solid: first bubble · dashed: last drop</text>
    </svg>
  );
}

export function BoilBench({ preset, initialCharge = 0.5, initialIndex = 1 }: {
  preset?: OpSource; initialCharge?: number; initialIndex?: number;
}): JSX.Element {
  const live = useBoilSource();
  const src = preset ?? live.src;
  const [z, setZ] = useState<number>(initialCharge);
  const [index, setIndex] = useState<number>(initialIndex);
  const run: EngineRun = { mode: "live", case: BOIL_WITNESS, busy: live.busy, runKey: live.runKey };
  const rows = src ? boilStates(src, z) : [];
  const lens = src ? lensRows(src) : [];
  const i = Math.min(index, Math.max(0, rows.length - 1));
  const row = rows[i] ?? null;
  const heats = rows.map((r) => STATE_LABEL[r.state]).join("|");
  const grips = useMemo(() => [
    listGrip("heat", "heat added", heats.split("|"), { kind: "slide", from: [-0.08, 0.012, 0.1], to: [0.08, 0.012, 0.1] }, "right"),
    listGrip("charge", "benzene in the charge", BOIL_CHARGES.map(String), { kind: "slide", from: [0.13, 0.12, 0], to: [0.13, 0.24, 0] }, "right"),
  ], [heats]);
  const bub = rows.find((r) => r.state === "bub") ?? null, dew = rows.find((r) => r.state === "dew") ?? null;
  const pred = bub ? boilPrediction(z, bub) : null;

  return (
    <Stack gap="sm" data-experiment="boil">
      <Text size="sm">
        One mole of benzene and toluene is held under a piston at {BOIL_P_PA} Pa and heated.  The orange handle on the hot plate adds heat, the one
        beside the cylinder changes the charge; the sliders below do the same.  The first slider sets the
        charge, the second the heat added, stepping through the engine's states from the liquid below its boiling range
        to the vapour above it.
      </Text>
      {row && (
        <Suspense fallback={null}>
          <Boil3D state={sceneState(row)} fallback={null} grips={{ specs: grips, values: { heat: i, charge: BOIL_CHARGES.findIndex((c) => c === z) },
            onCommit: (id, v) => { if (id === "heat") setIndex(v); else setZ(BOIL_CHARGES[v]!); } }} />
        </Suspense>
      )}
      {row && lens.length > 0 && (
        <ApparatusFrame id="boil"
          caption="The charge under its piston at the chosen heat, and the bubble line (solid) and the dew line (dashed) of benzene and toluene at 1 atm; the dotted vertical is the charge and the horizontal segment joins the liquid and the vapour at the temperature read.">
          <BoilDrawing lens={lens} row={row} z={z} />
        </ApparatusFrame>
      )}
      {!row && <Box p="xs" style={CARD}><Text size="sm" c="dimmed">{live.err ?? "The engine is computing the states of the charge."}</Text></Box>}

      {pred && (
        <Box p="xs" style={CARD} data-section="predict">
          <PredictField id={`boil-${z}`} question={pred.question} unit={pred.unit} actual={pred.actual} digits={5} />
        </Box>
      )}

      <Box p="xs" style={CARD} data-section="move">
        <Stack gap="xs">
          <Text size="sm" fw={600}>Charge: benzene mole fraction</Text>
          <SegmentedControl size="xs" value={String(z)} onChange={(v) => setZ(Number(v))}
            data={BOIL_CHARGES.map((c) => ({ value: String(c), label: String(c) }))} aria-label="Charge" data-knob="charge" />
          <Text size="sm" fw={600}>Heat added</Text>
          <Box px="md" pb="lg">
            <Slider value={i} onChange={setIndex} min={0} max={Math.max(1, rows.length - 1)} step={1}
              label={(k) => (rows[k] ? STATE_LABEL[rows[k]!.state] : "")} aria-label="Heat added to the charge" data-knob="heat" />
          </Box>
        </Stack>
      </Box>

      {live.busy && !preset && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the bubble, dew and intermediate states</Text></Group>}
      {live.err && !preset && <Text size="xs" c="red" ff="monospace">{live.err}</Text>}

      {row && bub && dew && rows[0] && (
        <Box p="xs" style={CARD} data-section="read">
          <OriginMark of="engine" run={run}
            note="T, the enthalpy of the charge, the vapour fraction and the compositions of both phases are the engine's: flashSpec by pressure and vapour fraction at 0, 0.25, 0.5, 0.75 and 1, and by pressure and enthalpy below and above the boiling range" />
          <OriginMark of="page"
            arithmetic="boiling range = T_dew − T_bub; heat = H − H_start; lever-rule residual = z − [(1 − V) x + V y]; relative volatility = (y_B / x_B) / (y_T / x_T)"
            note="the range, the heats, the residual and the volatility are arithmetic of the page on engine rows" />
          <Box style={SCROLL}>
            <Table withTableBorder withColumnBorders fz="xs" data-boil-table="">
              <Table.Thead><Table.Tr>
                <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                <Table.Tr data-number-of="engine"><Table.Td>state</Table.Td><Table.Td style={{ textAlign: "right" }}>{STATE_LABEL[row.state]}</Table.Td><Table.Td>–</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                <Table.Tr data-number-of="engine"><Table.Td>temperature</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(row.T)}</Table.Td><Table.Td>K</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                <Table.Tr data-number-of="engine"><Table.Td>enthalpy of the charge</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(row.H)}</Table.Td><Table.Td>J/mol</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                <Table.Tr data-number-of="engine"><Table.Td>vapour fraction</Table.Td><Table.Td style={{ textAlign: "right" }}>{g4(row.V)}</Table.Td><Table.Td>mol/mol</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                <Table.Tr data-number-of="engine"><Table.Td>benzene in the liquid, x</Table.Td><Table.Td style={{ textAlign: "right" }}>{row.x === null ? "—" : g4(row.x)}</Table.Td><Table.Td>–</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                <Table.Tr data-number-of="engine"><Table.Td>benzene in the vapour, y</Table.Td><Table.Td style={{ textAlign: "right" }}>{row.y === null ? "—" : g4(row.y)}</Table.Td><Table.Td>–</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>heat added since the first state</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(heatSince(rows[0], row) / 1000)}</Table.Td><Table.Td>kJ/mol</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>residual of the lever rule</Table.Td><Table.Td style={{ textAlign: "right" }}>{leverResidual(row) === null ? "—" : g4(leverResidual(row))}</Table.Td><Table.Td>–</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>relative volatility, benzene to toluene</Table.Td><Table.Td style={{ textAlign: "right" }}>{relativeVolatility(row) === null ? "—" : g4(relativeVolatility(row))}</Table.Td><Table.Td>–</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>boiling range of the charge</Table.Td><Table.Td style={{ textAlign: "right" }}>{g4(boilingRange(bub, dew))}</Table.Td><Table.Td>K</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>heat from the first bubble to the last drop</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(heatOfBoiling(bub, dew) / 1000)}</Table.Td><Table.Td>kJ/mol</Table.Td><Table.Td>page</Table.Td></Table.Tr>
              </Table.Tbody>
            </Table>
          </Box>
          <Text size="sm" mt={4}>
            The temperature rises all the way from the first bubble to the last drop, the first bubble is richer in benzene
            than the charge and the last drop poorer, and the composition of the charge never changes.
          </Text>
        </Box>
      )}

      {row && rows[0] && (
        <Box p="xs" style={CARD} data-section="balance">
          <Text size="sm" fw={600} mb={4}>The line of the balance that explains it</Text>
          <BalanceStrip lines={boilBalanceLines(rows[0], row)} />
          <Text size="sm" mt={4}>
            The material balance on benzene fixes how the two phases share it; the energy balance at constant pressure
            fixes how much heat the move along the range takes.
          </Text>
        </Box>
      )}
    </Stack>
  );
}
