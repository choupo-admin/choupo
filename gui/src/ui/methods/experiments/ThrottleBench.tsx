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
  ThrottleBench -- Experiment 3 of the page `thermo-experiments`: the valve
  beside the piston (design docs/design/c679-thermo-virtual-labs.md section
  5.2).  The six parts of an experiment, in order: apparatus (the SVG drawing),
  predict, move, read, the line of the balance that explains it; the problems
  are in the tool file.

  Two knobs: the gas (nitrogen, hydrogen, carbon dioxide) and the upstream
  pressure (the five engine rows of the case).  Everything printed is an
  engine row or the page's arithmetic on engine rows (throttleModel.ts).  The
  glass scene of the shared kit (throttle3d/) shows the valve, its two
  thermometers and gauges and the reversible piston; the SVG drawing stays
  beside it and is the whole figure where WebGL2 is absent.
\*---------------------------------------------------------------------------*/

import { lazy, Suspense, useMemo, useState } from "react";
import { Box, Group, Loader, SegmentedControl, Slider, Stack, Table, Text } from "@mantine/core";

import { OriginMark } from "../origin.js";
import type { EngineRun } from "../originKinds.js";
import { useMethodRun } from "../../../case/methodRun.js";
import { listGrip } from "../../glassLab/grips.js";
import { ApparatusFrame, BalanceStrip, PredictField, type BalanceLine } from "./ExperimentFrame.js";
import {
  GASES, GAS_NAME, INVERSION_BAR, INVERSION_T, P_OUT_BAR, THROTTLE_BAR, THROTTLE_WITNESS, T_UP,
  inversionRows, inversionTemperature, pistonRow, referenceRow, shortfall, valveRow,
  type Gas, type OpSource, type ValveRow,
} from "./throttleModel.js";
import { sceneState } from "./throttle3d/throttleScene.js";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g4 = sig(4), g5 = sig(5);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const Throttle3D = lazy(() => import("./throttle3d/Throttle3D.js"));

/** The operation diagnostics of a run, by operation name. */
export function opSourceOf(results: readonly { name: string; diagnostics?: unknown }[] | undefined): OpSource {
  const by = new Map<string, Readonly<Record<string, number>>>();
  for (const r of results ?? []) if (r.diagnostics && typeof r.diagnostics === "object") by.set(r.name, r.diagnostics as Record<string, number>);
  return (name) => by.get(name);
}

/** The live run of the witness. */
export function useThrottleSource(): { src: OpSource | null; busy: boolean; err: string | null; runKey: string } {
  const run = useMethodRun(THROTTLE_WITNESS, [], "throttle", "choupoProps");
  const src = useMemo(() => (run.result?.operationResults ? opSourceOf(run.result.operationResults) : null), [run.result]);
  return { src, busy: run.busy, err: run.err, runKey: run.result ? "done" : "wait" };
}

/** The predict field's question and the engine's answer it reveals. */
export function throttlePrediction(row: ValveRow): { question: string; unit: string; actual: number } {
  return {
    question: `${GAS_NAME[row.gas][0]!.toUpperCase()}${GAS_NAME[row.gas].slice(1)} at ${row.Tin} K and ${row.bar} bar passes through an insulated valve to ${P_OUT_BAR} bar.  What is the outlet temperature?`,
    unit: "K", actual: row.Tout,
  };
}

/** The balance lines of the valve, evaluated with the numbers just read. */
export function throttleBalanceLines(r: ValveRow): BalanceLine[] {
  return [
    { id: "mass", general: "n_out = n_in", origin: "page", struck: [{ term: "accumulation", why: "steady flow through the valve" }],
      surviving: "one mole in, one mole out" },
    { id: "energy", general: "Q + W = n (h_out − h_in)", origin: "engine",
      struck: [{ term: "Q", why: "the valve is insulated" }, { term: "W", why: "no shaft crosses the boundary" }],
      surviving: `h_out − h_in = ${g5(r.Hout)} − ${r.Hin < 0 ? `(${g5(r.Hin)})` : g5(r.Hin)} = ${g4(r.Hout - r.Hin)} J/mol` },
    { id: "entropy", general: "s_out − s_in = ∫δq/T_b + s_gen", origin: "engine",
      struck: [{ term: "∫δq/T_b", why: "no heat crosses the boundary" }],
      surviving: `s_gen = ${g5(r.Sout)} − ${g5(r.Sin)} = ${g4(r.Sgen)} J/(mol K)` },
  ];
}

function ThrottleDrawing({ rows, row }: { rows: readonly ValveRow[]; row: ValveRow }): JSX.Element {
  const ink = "currentColor";
  const Ts = rows.flatMap((r) => [r.Tout, r.Tin]), lo = Math.min(...Ts) - 10, hi = Math.max(...Ts) + 10;
  const bars = rows.map((r) => r.bar), pMin = Math.min(...bars), pMax = Math.max(...bars);
  const cx = (p: number): number => 215 + ((p - pMin) / Math.max(1e-9, pMax - pMin)) * 125;
  const cy = (T: number): number => 140 - ((T - lo) / Math.max(1, hi - lo)) * 110;
  return (
    <svg viewBox="0 0 360 215" width="100%" style={{ minWidth: 300, maxWidth: 400, display: "block" }} role="img"
      aria-label="A cylinder of gas discharging through an insulated valve, and the outlet temperature against the upstream pressure" data-throttle-figure="">
      <rect x={10} y={40} width={60} height={70} fill="none" stroke={ink} strokeWidth={1.6} />
      <rect x={11} y={41} width={58} height={68} fill={ink} fillOpacity={0.14} />
      <text x={40} y={78} textAnchor="middle" fontSize={11} fill={ink}>{row.bar} bar</text>
      <line x1={70} y1={75} x2={112} y2={75} stroke={ink} strokeWidth={1.6} />
      <polygon points="112,64 112,86 134,75" fill="none" stroke={ink} strokeWidth={1.6} />
      <polygon points="156,64 156,86 134,75" fill="none" stroke={ink} strokeWidth={1.6} />
      <line x1={156} y1={75} x2={185} y2={75} stroke={ink} strokeWidth={1.6} />
      <text x={134} y={58} textAnchor="middle" fontSize={11} fill={ink}>valve</text>
      <text x={40} y={128} textAnchor="middle" fontSize={11} fill={ink}>T = {g5(row.Tin)} K</text>
      <text x={40} y={142} textAnchor="middle" fontSize={11} fontWeight={700} fill={ink}>{GAS_NAME[row.gas]}</text>
      <text x={134} y={108} textAnchor="middle" fontSize={11} fill={ink}>h kept</text>
      <text x={134} y={122} textAnchor="middle" fontSize={11} fontWeight={700} fill={ink}>T = {g5(row.Tout)} K</text>
      <text x={134} y={136} textAnchor="middle" fontSize={11} fill={ink}>{P_OUT_BAR} bar</text>
      <line x1={200} y1={140} x2={350} y2={140} stroke={ink} strokeWidth={1.2} />
      <line x1={200} y1={140} x2={200} y2={22} stroke={ink} strokeWidth={1.2} />
      <text x={275} y={160} textAnchor="middle" fontSize={11} fill={ink}>upstream pressure (bar)</text>
      <text x={196} y={20} textAnchor="end" fontSize={11} fill={ink}>T out (K)</text>
      <line x1={200} y1={cy(T_UP)} x2={350} y2={cy(T_UP)} stroke={ink} strokeWidth={1} strokeDasharray="4 3" />
      <text x={348} y={cy(T_UP) - 4} textAnchor="end" fontSize={10} fill={ink}>ideal gas</text>
      <polyline fill="none" stroke={ink} strokeWidth={1.4} points={rows.map((r) => `${cx(r.bar)},${cy(r.Tout)}`).join(" ")} />
      <circle cx={cx(row.bar)} cy={cy(row.Tout)} r={4} fill={ink} />
      <text x={200} y={176} fontSize={10} fill={ink}>{g5(pMin)} to {g5(pMax)} bar</text>
    </svg>
  );
}

export function ThrottleBench({ preset, initialGas = "N2", initialIndex = 4 }: {
  preset?: OpSource; initialGas?: Gas; initialIndex?: number;
}): JSX.Element {
  const live = useThrottleSource();
  const src = preset ?? live.src;
  const [gas, setGas] = useState<Gas>(initialGas);
  const [index, setIndex] = useState<number>(initialIndex);
  const run: EngineRun = { mode: "live", case: THROTTLE_WITNESS, busy: live.busy, runKey: live.runKey };
  const bars = THROTTLE_BAR[gas];
  const i = Math.min(index, bars.length - 1);
  const grips = useMemo(() => [listGrip("pressure", "upstream pressure", THROTTLE_BAR[gas].map((b) => `${b} bar`), { kind: "slide", from: [-0.36, 0.05, 0.07], to: [-0.08, 0.05, 0.07] }, "below")], [gas]);
  const rows = src ? bars.map((b) => valveRow(src, gas, b)).filter((r): r is ValveRow => r !== null) : [];
  const row = rows.find((r) => r.bar === bars[i]) ?? null;
  const piston = src ? pistonRow(src, gas) : null;
  const pistonValve = src && piston ? valveRow(src, gas, piston.bar) : null;
  const ref = src ? referenceRow(src, gas) : null;
  const refValve = src && ref ? valveRow(src, gas, ref.bar) : null;
  const pred = row ? throttlePrediction(row) : null;

  return (
    <Stack gap="sm" data-experiment="throttle">
      <Text size="sm">
        A cylinder of gas at {T_UP} K discharges through an insulated valve to {P_OUT_BAR} bar.  {piston && <>Beside it, the same gas
        expands reversibly against a piston from {piston.bar} bar to {P_OUT_BAR} bar.  </>}The orange handle under the tube and the second
        slider both set the upstream pressure.  The first slider sets the gas, the
        second the upstream pressure.
      </Text>
      {row && (
        <Suspense fallback={null}>
          <Throttle3D state={sceneState(row, piston, P_OUT_BAR)} fallback={null} grips={{ specs: grips, values: { pressure: i }, onCommit: (_id, v) => setIndex(v) }} />
        </Suspense>
      )}
      {row && (
        <ApparatusFrame id="throttle"
          caption="The valve and the outlet temperature of the chosen gas against the upstream pressure; the dashed line is the ideal gas, whose temperature does not change across a valve.  The dot is the chosen state.">
          <ThrottleDrawing rows={rows} row={row} />
        </ApparatusFrame>
      )}
      {!row && <Box p="xs" style={CARD}><Text size="sm" c="dimmed">{live.err ?? "The engine is computing the states of the valve."}</Text></Box>}

      {pred && (
        <Box p="xs" style={CARD} data-section="predict">
          <PredictField id={`throttle-${gas}-${row!.bar}`} question={pred.question} unit={pred.unit} actual={pred.actual} digits={5} />
        </Box>
      )}

      <Box p="xs" style={CARD} data-section="move">
        <Stack gap="xs">
          <Text size="sm" fw={600}>Gas</Text>
          <SegmentedControl size="xs" value={gas} onChange={(v) => { setGas(v as Gas); setIndex(THROTTLE_BAR[v as Gas].length - 1); }}
            data={GASES.map((g) => ({ value: g, label: GAS_NAME[g] }))} aria-label="Gas" data-knob="gas" />
          <Text size="sm" fw={600}>Upstream pressure, bar</Text>
          <Box px="md" pb="lg">
            <Slider value={i} onChange={setIndex} min={0} max={bars.length - 1} step={1}
              label={(k) => `${bars[k]} bar`} aria-label="Upstream pressure" data-knob="pressure" />
          </Box>
        </Stack>
      </Box>

      {live.busy && !preset && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the valve, the piston and the reference states</Text></Group>}
      {live.err && !preset && <Text size="xs" c="red" ff="monospace">{live.err}</Text>}

      {row && src && (
        <Box p="xs" style={CARD} data-section="read">
          <OriginMark of="engine" run={run}
            note="the outlet temperature, the enthalpies and entropies, the reversible piston and the reference-equation enthalpies are the engine's: flashSpec by pressure and enthalpy, by pressure and entropy, propertyPoint, referenceEoS" />
          <OriginMark of={["page", "assumption"]}
            assumed={<>an ideal gas keeps its temperature across the valve, because its enthalpy depends on temperature alone</>}
            arithmetic="ΔT = T_out − T_in; mean coefficient = ΔT / (P_out − P_in); s_gen = s_out − s_in; ideal-gas s_gen = R ln (P_in / P_out); the inversion and the reference-equation temperature by linear interpolation between two engine rows"
            note="the differences, the coefficient and the interpolations are arithmetic of the page on engine numbers; the page forms the coefficient from two rows" />
          <Box style={SCROLL}>
            <Table withTableBorder withColumnBorders fz="xs" data-throttle-table="">
              <Table.Thead><Table.Tr>
                <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                <Table.Tr data-number-of="engine"><Table.Td>outlet temperature, valve</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(row.Tout)}</Table.Td><Table.Td>K</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>change of temperature, valve</Table.Td><Table.Td style={{ textAlign: "right" }}>{g4(row.dT)}</Table.Td><Table.Td>K</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>mean coefficient, (T_out − T_in) / (P_out − P_in)</Table.Td><Table.Td style={{ textAlign: "right" }}>{g4(row.mu)}</Table.Td><Table.Td>K/bar</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>change of temperature, ideal gas</Table.Td><Table.Td style={{ textAlign: "right" }}>0</Table.Td><Table.Td>K</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                <Table.Tr data-number-of="engine"><Table.Td>entropy out of the valve less entropy in</Table.Td><Table.Td style={{ textAlign: "right" }}>{g4(row.Sgen)}</Table.Td><Table.Td>J/(mol K)</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>R ln (P_in / P_out), the ideal-gas value</Table.Td><Table.Td style={{ textAlign: "right" }}>{g4(row.SgenIdeal)}</Table.Td><Table.Td>J/(mol K)</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                {piston && pistonValve && (
                  <>
                    <Table.Tr data-number-of="engine"><Table.Td>reversible piston from 300 K, {piston.bar} bar to {P_OUT_BAR} bar: outlet temperature</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(piston.Tout)}</Table.Td><Table.Td>K</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                    <Table.Tr data-number-of="engine"><Table.Td>valve between the same pressures: outlet temperature</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(pistonValve.Tout)}</Table.Td><Table.Td>K</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                    <Table.Tr data-number-of="page"><Table.Td>piston colder than the valve by</Table.Td><Table.Td style={{ textAlign: "right" }}>{g4(pistonValve.Tout - piston.Tout)}</Table.Td><Table.Td>K</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                  </>
                )}
                {ref && refValve && (
                  <>
                    <Table.Tr data-number-of="engine"><Table.Td>{ref.equation}, enthalpy of the upstream state at {ref.bar} bar</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(ref.hUp)}</Table.Td><Table.Td>J/kg</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                    <Table.Tr data-number-of="page"><Table.Td>temperature at {P_OUT_BAR} bar with that enthalpy, {ref.equation}</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(ref.Tout)}</Table.Td><Table.Td>K</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                    <Table.Tr data-number-of="page"><Table.Td>change of temperature, {ref.equation}, at {ref.bar} bar</Table.Td><Table.Td style={{ textAlign: "right" }}>{g4(ref.dT)}</Table.Td><Table.Td>K</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                    <Table.Tr data-number-of="page"><Table.Td>the cubic equation's cooling falls short of it by</Table.Td><Table.Td style={{ textAlign: "right" }}>{g4(shortfall(refValve.dT, ref.dT) * 100)}</Table.Td><Table.Td>%</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                  </>
                )}
              </Table.Tbody>
            </Table>
          </Box>
          {!ref && <Text size="xs" c="dimmed" mt={4}>The reading above is the cubic equation's alone for {GAS_NAME[gas]}; the reference-equation comparison is for nitrogen and carbon dioxide.</Text>}
          <Text size="sm" mt={4}>
            The valve keeps the enthalpy, so the gas ends at the temperature where its enthalpy at {P_OUT_BAR} bar equals the
            enthalpy it had upstream.  The enthalpy of an ideal gas depends on temperature alone and the gas stays at {T_UP} K; what a real
            gas does is a property of the gas.  Nearly all of the entropy generated is the pressure term.
          </Text>
          <Text size="sm" fw={600} mt="xs">The sign of the effect: valve from {INVERSION_BAR} bar at several upstream temperatures</Text>
          <Box style={SCROLL}>
            <Table withTableBorder withColumnBorders fz="xs" data-inversion-table="">
              <Table.Thead><Table.Tr><Table.Th>gas</Table.Th><Table.Th>T in / K</Table.Th><Table.Th>T out / K (engine)</Table.Th><Table.Th>change / K (page)</Table.Th></Table.Tr></Table.Thead>
              <Table.Tbody>
                {(["H2", "N2"] as const).flatMap((g) => inversionRows(src, g).map((r) => (
                  <Table.Tr key={`${g}${r.Tin}`} data-number-of="engine"><Table.Td>{GAS_NAME[g]}</Table.Td><Table.Td style={{ textAlign: "right" }}>{r.Tin}</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(r.Tout)}</Table.Td><Table.Td style={{ textAlign: "right" }}>{g4(r.dT)}</Table.Td></Table.Tr>
                )))}
              </Table.Tbody>
            </Table>
          </Box>
          {(["H2", "N2"] as const).map((g) => {
            const T = inversionTemperature(inversionRows(src, g));
            return <Text key={g} size="sm" mt={2} data-inversion={g}>Inversion of {GAS_NAME[g]} at {INVERSION_BAR} bar, between two engine rows (page): {T === null ? "not inside the rows" : `${g5(T)} K`}; the rows run from {INVERSION_T[g][0]} K to {INVERSION_T[g][INVERSION_T[g].length - 1]} K.</Text>;
          })}
        </Box>
      )}

      {row && (
        <Box p="xs" style={CARD} data-section="balance">
          <Text size="sm" fw={600} mb={4}>The line of the balance that explains it</Text>
          <BalanceStrip lines={throttleBalanceLines(row)} />
          <Text size="sm" mt={4}>
            With no heat and no work the enthalpy carries the whole balance, and the entropy balance has only the generation
            left.  The cooling a student expects is the piston's, where the gas does work; the valve wastes that work as
            entropy and cools only as far as the gas's own departure from ideal behaviour allows.
          </Text>
        </Box>
      )}
    </Stack>
  );
}
