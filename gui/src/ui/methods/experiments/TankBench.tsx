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
  TankBench -- Experiment 2 of the page `thermo-experiments`: the sealed tank
  of water (design docs/design/c679-thermo-virtual-labs.md section 5.3).  The
  six parts of an experiment, in order: apparatus (the glass tank, the SVG
  drawing beside it), predict, move, read, the line of the balance that
  explains it; the problems are in the tool file.

  Two knobs: the fill (the mean density of the contents, three engine fills)
  and the temperature (every row of the engine's saturation line inside the
  dome, then the engine's single-phase continuation).  Everything printed is
  an engine row or the page's arithmetic on engine rows (tankModel.ts).
\*---------------------------------------------------------------------------*/

import { lazy, Suspense, useMemo, useState } from "react";
import { Box, Group, Loader, SegmentedControl, Slider, Stack, Table, Text } from "@mantine/core";

import { OriginMark } from "../origin.js";
import type { EngineRun } from "../originKinds.js";
import { useMethodRun } from "../../../case/methodRun.js";
import { TANK_KNOBS } from "../thermoExperimentsLesson.js";
import { listGrip } from "../../glassLab/grips.js";
import { ApparatusFrame, BalanceStrip, PredictField, type BalanceLine } from "./ExperimentFrame.js";
import {
  TANK_T_START, TANK_WITNESS, heatSince, joinOf, readTankRun, readableT, satAt, tankStateAt, levelCurve,
  type TankData, type TankState,
} from "./tankModel.js";
import { sceneState } from "./tank3d/tankScene.js";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g4 = sig(4), g5 = sig(5);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

const Tank3D = lazy(() => import("./tank3d/Tank3D.js"));

/** The case's CSV files out of a run, by file name. */
export function csvSourceOf(files: Readonly<Record<string, string>> | undefined): (name: string) => string | undefined {
  return (name) => {
    if (!files) return undefined;
    const key = Object.keys(files).find((k) => k === name || k.endsWith("/" + name));
    return key !== undefined ? files[key] : undefined;
  };
}

/** The data of the page: the live run of the witness. */
export function useTankData(): { data: TankData | null; busy: boolean; err: string | null; runKey: string } {
  const run = useMethodRun(TANK_WITNESS, [], "tank", "choupoProps");
  const data = useMemo(() => {
    const d = run.result ? readTankRun(csvSourceOf(run.result.csvFiles)) : null;
    return d && d.dome.length > 1 ? d : null;
  }, [run.result]);
  return { data, busy: run.busy, err: run.err, runKey: run.result ? "done" : "wait" };
}

/** The question of the predict field for a fill, and the engine's answer it reveals. */
export function tankPrediction(data: TankData, fill: number): { question: string; unit: string; actual: number | null } {
  const j = joinOf(data.dome, fill);
  if (j)
    return {
      question: `The sealed tank holds water of mean density ${fill} kg/m3 and is heated from 100 °C.  At what temperature is only one phase left?`,
      unit: "K", actual: j.T,
    };
  const T = 640.05;
  const s = tankStateAt(data, fill, readableT(data, fill).reduce((a, b) => (Math.abs(b - T) < Math.abs(a - T) ? b : a)));
  return {
    question: `The sealed tank holds water of mean density ${fill} kg/m3 (the critical density) and is heated from 100 °C.  What is the liquid level, in percent of the height, near 640 K?`,
    unit: "%", actual: s && s.level !== null ? s.level * 100 : null,
  };
}

/** The balance lines of the tank state, evaluated with the numbers just read. */
export function tankBalanceLines(fill: number, start: TankState, s: TankState): BalanceLine[] {
  return [
    {
      id: "mass", general: "m = ρ V = constant", origin: "page",
      struck: [{ term: "inflow and outflow", why: "the tank is sealed" }],
      surviving: `v = 1/ρ = 1/${fill} = ${g5(1 / fill)} m3/kg at every temperature`,
    },
    {
      id: "energy", general: "Q + W = m (u2 − u1)", origin: "engine",
      struck: [{ term: "W", why: "the wall is rigid: the volume does not change" }],
      surviving: `Q/m = u2 − u1 = ${g5(s.u / 1000)} − ${start.u < 0 ? `(${g5(start.u / 1000)})` : g5(start.u / 1000)} = ${g5(heatSince(start, s) / 1000)} kJ/kg`,
    },
  ];
}

function TankDrawing({ s, curve, fill, join }: {
  s: TankState; curve: { T: number; level: number }[]; fill: number; join: number | null;
}): JSX.Element {
  const ink = "currentColor", H = 130, top = 24, w = 80, x = 14;
  const liq = s.level === null ? 0.5 : s.level, h = H * liq;
  const Tmin = curve.length ? curve[0]!.T : TANK_T_START, Tmax = Math.max(...curve.map((c) => c.T), s.T);
  const cx = (T: number): number => 190 + ((T - Tmin) / Math.max(1, Tmax - Tmin)) * 130, cy = (l: number): number => top + H - l * H;
  return (
    <svg viewBox="-16 0 366 215" width="100%" style={{ minWidth: 300, maxWidth: 380, display: "block" }} role="img"
      aria-label="The sealed tank with its liquid level, and the level against temperature for the chosen fill" data-tank-figure="">
      <rect x={x} y={top} width={w} height={H} fill="none" stroke={ink} strokeWidth={1.6} />
      <rect x={x + 1} y={top + H - h} width={w - 2} height={h} fill={ink} fillOpacity={s.level === null ? 0.06 : 0.16} />
      {s.level !== null && s.level > 0 && s.level < 1 && <line x1={x} y1={top + H - h} x2={x + w} y2={top + H - h} stroke={ink} strokeWidth={1.4} />}
      <text x={x + w / 2} y={top + H + 16} textAnchor="middle" fontSize={11} fontWeight={700} fill={ink}>sealed tank, {fill} kg/m3</text>
      <text x={x + w / 2} y={top + H + 31} textAnchor="middle" fontSize={11} fill={ink}>T = {g5(s.T)} K</text>
      <text x={x + w / 2} y={top + H + 45} textAnchor="middle" fontSize={11} fill={ink}>P = {g4(s.p / 1e6)} MPa</text>
      <text x={x + w / 2} y={top + H + 59} textAnchor="middle" fontSize={11} fill={ink}>{s.level === null ? "no meniscus" : `level = ${g4(s.level * 100)} %`}</text>
      <line x1={180} y1={top + H} x2={330} y2={top + H} stroke={ink} strokeWidth={1.2} />
      <line x1={180} y1={top + H} x2={180} y2={top} stroke={ink} strokeWidth={1.2} />
      <text x={255} y={top + H + 16} textAnchor="middle" fontSize={11} fill={ink}>T (K)</text>
      <text x={172} y={top + 5} textAnchor="end" fontSize={11} fill={ink}>level</text>
      <polyline fill="none" stroke={ink} strokeWidth={1.4} points={curve.map((c) => `${cx(c.T)},${cy(c.level)}`).join(" ")} />
      {join !== null && <line x1={cx(join)} y1={top} x2={cx(join)} y2={top + H} stroke={ink} strokeWidth={1} strokeDasharray="4 3" />}
      {s.level !== null && <circle cx={cx(s.T)} cy={cy(s.level)} r={4} fill={ink} />}
    </svg>
  );
}

export function TankBench({ preset, initialFill = TANK_KNOBS.defaultFill, initialIndex = 0 }: {
  preset?: TankData; initialFill?: number; initialIndex?: number;
}): JSX.Element {
  const live = useTankData();
  const data = preset ?? live.data;
  const [fill, setFill] = useState<number>(initialFill);
  const [index, setIndex] = useState<number>(initialIndex);
  const run: EngineRun = { mode: "live", case: TANK_WITNESS, busy: live.busy, runKey: live.runKey };
  const Ts = data ? readableT(data, fill) : [];
  const i = Math.min(index, Math.max(0, Ts.length - 1));
  const temps = Ts.map((t) => `${g5(t)} K`).join("|");
  const grips = useMemo(() => [
    listGrip("temperature", "temperature", temps.split("|"), { kind: "slide", from: [-0.08, 0.012, 0.1], to: [0.08, 0.012, 0.1] }, "right"),
    listGrip("fill", "fill, mean density", TANK_KNOBS.fills.map((f) => `${f} kg/m3${f === 322 ? " (critical)" : ""}`), { kind: "slide", from: [0.12, 0.14, 0], to: [0.12, 0.28, 0] }, "right"),
  ], [temps]);
  const s = data && Ts.length ? tankStateAt(data, fill, Ts[i]!) : null;
  const start = data ? tankStateAt(data, fill, TANK_T_START) : null;
  const join = data ? joinOf(data.dome, fill) : null;
  const curve = data ? levelCurve(data, fill) : [];
  const pred = data ? tankPrediction(data, fill) : null;
  const j97 = data?.joinIF97, j95 = data?.joinIAPWS95;
  const x = s && s.x !== null ? s.x : null;

  return (
    <Stack gap="sm" data-experiment="tank">
      <Text size="sm">
        A rigid, sealed tank holds water and its vapour, with no air, and is heated from {TANK_T_START - 273.15} °C.
        The orange handles in the picture and the sliders below do the same.  The slider of the fill sets the mean density, which is how full the tank is; the slider of the temperature
        steps through the rows of the engine.
      </Text>
      {s && (
        <Suspense fallback={null}>
          <Tank3D state={sceneState(s)} fallback={null} grips={{ specs: grips, values: { temperature: i, fill: TANK_KNOBS.fills.findIndex((f) => f === fill) },
            onCommit: (id, v) => { if (id === "temperature") setIndex(v); else { setFill(TANK_KNOBS.fills[v]!); setIndex(0); } } }} />
        </Suspense>
      )}
      {s && (
        <ApparatusFrame id="tank"
          caption="The sealed tank at the chosen temperature, and the liquid level in its sight glass against temperature for the chosen fill; the dashed line marks the temperature at which only one phase is left.  A fill below the critical density ends dry, a fill above it ends full of liquid, and only the critical fill passes through the critical point.">
          <TankDrawing s={s} curve={curve} fill={fill} join={join ? join.T : null} />
        </ApparatusFrame>
      )}
      {!s && <Box p="xs" style={CARD}><Text size="sm" c="dimmed">{live.err ?? "The engine is computing the states of the tank."}</Text></Box>}

      {pred && (
        <Box p="xs" style={CARD} data-section="predict">
          <PredictField id={`tank-${fill}`} question={pred.question} unit={pred.unit} actual={pred.actual} digits={4} />
        </Box>
      )}

      <Box p="xs" style={CARD} data-section="move">
        <Stack gap="xs">
          <Text size="sm" fw={600}>Fill: mean density of the contents, kg/m3</Text>
          <SegmentedControl size="xs" value={String(fill)} onChange={(v) => { setFill(Number(v)); setIndex(0); }}
            data={TANK_KNOBS.fills.map((n) => ({ value: String(n), label: n === 322 ? "322 (critical)" : n < 322 ? `${n} (below critical)` : `${n} (above critical)` }))}
            aria-label="Fill, kg/m3" data-knob="fill" />
          <Text size="sm" fw={600}>Temperature, K</Text>
          <Box px="md" pb="lg">
            <Slider value={i} onChange={setIndex} min={0} max={Math.max(1, Ts.length - 1)} step={1}
              label={(k) => `${g5(Ts[k])} K`} aria-label="Temperature of the tank" data-knob="temperature" />
          </Box>
        </Stack>
      </Box>

      {live.busy && !preset && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the saturation line and the single-phase states</Text></Group>}
      {live.err && !preset && <Text size="xs" c="red" ff="monospace">{live.err}</Text>}

      {s && start && data && (
        <Box p="xs" style={CARD} data-section="read">
          <OriginMark of="engine" run={run}
            note="the saturation line (T, psat, v_f, v_g, h_f, h_g) is the engine's IAPWS-IF97 steamTables saturation scan; the single-phase states after the last phase is gone are its IAPWS-95 referenceEoS points at the mean density" />
          <OriginMark of="page"
            arithmetic="x = (v − v_f)/(v_g − v_f); level = (1 − x) v_f / v; u = (1 − x) u_f + x u_g with u = h − P_sat v; Q/m = u2 − u1; the join by linear interpolation between two engine rows"
            note="the quality, the level, the internal energy of the two-phase tank, the heat added and the join are arithmetic of the page on engine numbers" />
          <Box style={SCROLL}>
            <Table withTableBorder withColumnBorders fz="xs" data-tank-table="">
              <Table.Thead><Table.Tr>
                <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th>
              </Table.Tr></Table.Thead>
              <Table.Tbody>
                <Table.Tr data-number-of="engine"><Table.Td>temperature</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(s.T)}</Table.Td><Table.Td>K</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                <Table.Tr data-number-of="engine"><Table.Td>pressure</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(s.p / 1e6)}</Table.Td><Table.Td>MPa</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>vapour quality</Table.Td><Table.Td style={{ textAlign: "right" }}>{x === null ? "—" : g4(x)}</Table.Td><Table.Td>–</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>liquid level, volume fraction</Table.Td><Table.Td style={{ textAlign: "right" }}>{s.level === null ? "—" : g4(s.level)}</Table.Td><Table.Td>–</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>heat added since {TANK_T_START - 273.15} °C, Q/m</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(heatSince(start, s) / 1000)}</Table.Td><Table.Td>kJ/kg</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>temperature at which one phase is left</Table.Td><Table.Td style={{ textAlign: "right" }}>{join ? g5(join.T) : "—"}</Table.Td><Table.Td>K</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                <Table.Tr data-number-of="page"><Table.Td>the phase that remains</Table.Td><Table.Td style={{ textAlign: "right" }}>{join ? join.phase : "critical region"}</Table.Td><Table.Td>–</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                {j97 && j95 && (
                  <>
                    <Table.Tr data-number-of="engine"><Table.Td>saturation pressure at {g5(j97.T)} K, IAPWS-IF97</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(j97.psat / 1e6)}</Table.Td><Table.Td>MPa</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                    <Table.Tr data-number-of="engine"><Table.Td>saturation pressure at {g5(j95.T)} K, IAPWS-95</Table.Td><Table.Td style={{ textAlign: "right" }}>{g5(j95.psat / 1e6)}</Table.Td><Table.Td>MPa</Table.Td><Table.Td>engine</Table.Td></Table.Tr>
                    <Table.Tr data-number-of="page"><Table.Td>the two formulations, relative difference</Table.Td><Table.Td style={{ textAlign: "right" }}>{((j97.psat - j95.psat) / j95.psat).toExponential(3)}</Table.Td><Table.Td>–</Table.Td><Table.Td>page</Table.Td></Table.Tr>
                  </>
                )}
                {satAt(data.dome, s.T) === null && <Table.Tr data-number-of="engine"><Table.Td>formulation at this temperature</Table.Td><Table.Td style={{ textAlign: "right" }}>IAPWS-95</Table.Td><Table.Td>–</Table.Td><Table.Td>engine</Table.Td></Table.Tr>}
              </Table.Tbody>
            </Table>
          </Box>
          <Text size="sm" mt={4}>
            Inside the dome the pressure is the same function of temperature for every fill; the fills differ only in
            what the heat does to the level.  A fill below the critical density loses its liquid and a fill above it
            loses its vapour.
          </Text>
        </Box>
      )}

      {s && start && (
        <Box p="xs" style={CARD} data-section="balance">
          <Text size="sm" fw={600} mb={4}>The line of the balance that explains it</Text>
          <BalanceStrip lines={tankBalanceLines(fill, start, s)} />
          <Text size="sm" mt={4}>
            With no work, all the heat goes into internal energy, and the specific volume is the fill itself.  The
            level moves because the volumes of the two saturated legs move with temperature while the volume of the
            tank does not.
          </Text>
        </Box>
      )}
    </Stack>
  );
}
