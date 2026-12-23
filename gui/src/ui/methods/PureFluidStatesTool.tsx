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

/*---------------------------------------------------------------------------*\
  PureFluidStatesTool -- the chapter "States of a pure fluid", the entry chapter
  of the sub-branch "Pure substances and cycles" of Thermodynamics (tool id
  `pure-fluid-states`; BACKLOG C747, design docs/design/c747-entry-chapters.md
  P3), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: say how one substance divides the pressure-
  temperature plane, what lies on and inside the boundary between liquid and
  vapour, and which pair of variables names a state; read on water.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Five live runs (the chapter's
  facts module names them).  The quality from an entropy or an enthalpy, the
  slope of the saturation line by a central difference, the latent heat as
  T times an entropy difference, the superheat and the subcooling are the
  page's declared arithmetic on the engine's numbers, marked so.  The three
  problems are arithmetic on their own statements.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { TexText } from "./lessonStep.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import { METHOD_TOOLS } from "./registry.js";
import { waterFacts, type WaterFacts } from "./gibbsChemicalPotentialFacts.js";
import { isobar } from "./rankineCycleFacts.js";
import {
  PURE_LIMITS, PURE_OPENING, PURE_PROBLEM_DATA, PURE_PROBLEMS, PURE_STEPS, PURE_VARIANTS,
} from "./pureFluidStatesLesson.js";
import {
  FLASH_OPS, FLASH_PAIRS, PURE_DOME_CASE, PURE_FLASH_CASE, PURE_PHASE_CASE, PURE_WATER_CASE, boilerOffsets, clapeyronAt,
  flashStates, leverFacts, phaseDiagram, plateauOverrides, satRows, solveClapeyron, solveOffsets, solveQuality, tableRows,
  type Clapeyron, type FlashState, type Lever, type PhaseDiagram, type SatRow,
} from "./pureFluidStatesFacts.js";

export const PURE_THEORY_LABEL = "sec:pure-fluid-states";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
export const g4 = sig(4), g6 = sig(6);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;

function liveRun(c: string, busy: boolean, key: string): EngineRun {
  return { mode: "live", case: c, busy, runKey: key };
}

function Row({ what, value, unit, by }: { what: string; value: string; unit: string; by: string }): JSX.Element {
  return (
    <Table.Tr data-number-of={by}>
      <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{value}</Table.Td>
      <Table.Td>{unit}</Table.Td><Table.Td>{by}</Table.Td>
    </Table.Tr>
  );
}
const HEAD = (
  <Table.Thead><Table.Tr>
    <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th>
  </Table.Tr></Table.Thead>
);

function Frame({ id, title, run, busy, arithmetic, children }: {
  id: string; title: string; run: string; busy: boolean; arithmetic: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">running the case</Text></Group>}
      <OriginMark of="engine" run={liveRun(run, busy, id)} note="the values marked engine are results of the run" />
      <OriginMark of="page" arithmetic={arithmetic} note="every sum, product, difference and quotient marked page is the page's arithmetic on the engine's numbers" />
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}

// ---- the figure: the pressure-temperature plane of water ------------------------------

const FIG = { w: 720, h: 330, l: 64, r: 16, t: 20, b: 44 } as const;

/** The pressure-temperature diagram of water as the engine's run published it; log pressure. */
export function PhaseFigure({ d }: { d: PhaseDiagram | null }): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 11, fill: ink } as const;
  const T0 = 200, T1 = 700, L0 = 0, L1 = 8;
  const x = (T: number): number => FIG.l + ((T - T0) / (T1 - T0)) * (FIG.w - FIG.l - FIG.r);
  const y = (P: number): number => FIG.h - FIG.b - ((Math.log10(Math.max(P, 1)) - L0) / (L1 - L0)) * (FIG.h - FIG.b - FIG.t);
  const line = (pts: readonly { T: number; P: number }[]): string => pts.map((p) => `${x(p.T).toFixed(1)},${y(p.P).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${FIG.w} ${FIG.h}`} width="100%" style={{ maxWidth: FIG.w, display: "block" }} role="img"
      aria-label="The pressure-temperature diagram of water: the line of liquid and vapour from the triple point to the critical point, the line of sublimation below it and the line of fusion rising from the triple point">
      <rect x={FIG.l} y={FIG.t} width={FIG.w - FIG.l - FIG.r} height={FIG.h - FIG.b - FIG.t} fill="none" stroke={ink} strokeWidth={0.6} />
      {[0, 2, 4, 6, 8].map((e) => (
        <g key={e}><line x1={FIG.l - 3} x2={FIG.l} y1={y(10 ** e)} y2={y(10 ** e)} stroke={ink} /><text x={FIG.l - 6} y={y(10 ** e) + 4} textAnchor="end" {...t}>1e{e}</text></g>
      ))}
      {[200, 300, 400, 500, 600, 700].map((T) => (
        <g key={T}><line x1={x(T)} x2={x(T)} y1={FIG.h - FIG.b} y2={FIG.h - FIG.b + 3} stroke={ink} /><text x={x(T)} y={FIG.h - FIG.b + 15} textAnchor="middle" {...t}>{T}</text></g>
      ))}
      <text x={FIG.w / 2} y={FIG.h - 6} textAnchor="middle" {...t}>temperature, K</text>
      <text x={12} y={FIG.h / 2} {...t} transform={`rotate(-90 12 ${FIG.h / 2})`} textAnchor="middle">pressure, Pa (logarithmic)</text>
      {d && (
        <g>
          <polyline points={line(d.saturation)} fill="none" stroke={ink} strokeWidth={1.6} />
          <polyline points={line(d.sublimation)} fill="none" stroke={ink} strokeWidth={1.2} strokeDasharray="5 3" />
          <polyline points={line(d.fusion)} fill="none" stroke={ink} strokeWidth={1.2} strokeDasharray="2 3" />
          <circle cx={x(d.triple.T)} cy={y(d.triple.P)} r={4} fill={ink} />
          <circle cx={x(d.critical.T)} cy={y(d.critical.P)} r={4} fill="none" stroke={ink} strokeWidth={1.6} />
          <text x={x(d.triple.T) + 8} y={y(d.triple.P) + 14} {...t}>triple point: {g6(d.triple.T)} K, {g6(d.triple.P)} Pa</text>
          <text x={x(d.critical.T) - 8} y={y(d.critical.P) - 8} textAnchor="end" {...t}>critical point: {g6(d.critical.T)} K, {g6(d.critical.P)} Pa</text>
          <text x={x(430)} y={y(3e4)} {...t}>liquid-vapour</text>
          <text x={x(246)} y={y(15)} {...t}>solid-vapour</text>
          <text x={x(278)} y={y(3e6)} {...t}>solid-liquid</text>
        </g>
      )}
    </svg>
  );
}

// ---- the cards -----------------------------------------------------------------------

function TableCard({ rows, busy }: { rows: readonly SatRow[]; busy: boolean }): JSX.Element {
  return (
    <Frame id="saturation" title="Example 1. Vapour pressure and the saturated states of water (engine run)" run={PURE_DOME_CASE} busy={busy}
      arithmetic="no arithmetic on the values: the page chooses the row of the run nearest each of six temperatures and prints that row's own temperature">
      {tableRows(rows).map(({ index, row }) => (
        <Row key={index} what={`row at T = ${g6(row.T)} K: P sat, v_f, v_g`}
          value={`${g6(row.psat)} Pa; ${g4(row.v_f)}; ${g4(row.v_g)} m3/kg`} unit="" by="engine" />
      ))}
    </Frame>
  );
}

function PointsCard({ d, rows, busy }: { d: PhaseDiagram | null; rows: readonly SatRow[]; busy: boolean }): JSX.Element {
  const first = rows[0], last = rows[rows.length - 1];
  return (
    <Frame id="points" title="Example 2. The two ends of the saturation line (engine runs)" run={PURE_PHASE_CASE} busy={busy}
      arithmetic="the temperature and pressure of each end read from the two runs side by side; no difference is formed">
      <Row what="triple point, diagram run: temperature" value={g6(d?.triple.T)} unit="K" by="engine" />
      <Row what="triple point, diagram run: pressure" value={g6(d?.triple.P)} unit="Pa" by="engine" />
      <Row what="first row of the dome run: temperature" value={g6(first?.T)} unit="K" by="engine" />
      <Row what="first row of the dome run: saturation pressure" value={g6(first?.psat)} unit="Pa" by="engine" />
      <Row what="critical point, diagram run: temperature" value={g6(d?.critical.T)} unit="K" by="engine" />
      <Row what="critical point, diagram run: pressure" value={g6(d?.critical.P)} unit="Pa" by="engine" />
      <Row what="last row of the dome run: temperature" value={g6(last?.T)} unit="K" by="engine" />
      <Row what="last row of the dome run: saturation pressure" value={g6(last?.psat)} unit="Pa" by="engine" />
      <Row what="last row of the dome run: latent heat" value={g6(last?.h_fg)} unit="J/kg" by="engine" />
    </Frame>
  );
}

function QualityCard({ lv, busy }: { lv: Lever | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="quality" title="Example 3. The exhaust of an expansion: the quality three ways (engine runs)" run={PURE_FLASH_CASE} busy={busy}
      arithmetic="the quality from the entropy and from the enthalpy of the state with the saturated legs at its temperature, and the specific volume by the lever rule on the legs">
      <Row what="temperature of the state" value={g6(lv?.T)} unit="K" by="engine" />
      <Row what="vapour fraction published by the flash" value={g6(lv?.xEngine)} unit="-" by="engine" />
      <Row what="saturated liquid entropy s_f" value={g6(lv ? lv.leg.s_f / 1000 : null)} unit="kJ/(kg K)" by="engine" />
      <Row what="saturated vapour entropy s_g" value={g6(lv ? lv.leg.s_g / 1000 : null)} unit="kJ/(kg K)" by="engine" />
      <Row what="saturated liquid enthalpy h_f" value={g6(lv ? lv.leg.h_f / 1000 : null)} unit="kJ/kg" by="engine" />
      <Row what="saturated vapour enthalpy h_g" value={g6(lv ? lv.leg.h_g / 1000 : null)} unit="kJ/kg" by="engine" />
      <Row what="quality from the entropy" value={g6(lv?.xFromS)} unit="-" by="page" />
      <Row what="quality from the enthalpy" value={g6(lv?.xFromH)} unit="-" by="page" />
      <Row what="specific volume by the lever rule" value={g4(lv?.v)} unit="m3/kg" by="page" />
    </Frame>
  );
}

function LatentCard({ w, c, plate, busyW, busyD }: {
  w: WaterFacts | null; c: Clapeyron | null; plate: SatRow | null; busyW: boolean; busyD: boolean;
}): JSX.Element {
  return (
    <Stack gap="xs" data-card="latent">
      <Frame id="latent-450" title="Example 4. Latent heat at 450 K from the two states (engine run)" run={PURE_WATER_CASE} busy={busyW}
        arithmetic="the enthalpy of the vapour less that of the liquid, and the temperature times the difference of the entropies">
        <Row what="temperature of both states" value={g4(w?.liquid.T)} unit="K" by="engine" />
        <Row what="enthalpy of vaporisation, h vapour less h liquid" value={g6(w?.dh)} unit="J/kg" by="page" />
        <Row what="T times (s vapour less s liquid)" value={g6(w?.TdS)} unit="J/kg" by="page" />
      </Frame>
      <Frame id="clapeyron" title="Example 5. The slope of the saturation line on the dome (engine run)" run={PURE_DOME_CASE} busy={busyD}
        arithmetic="the central difference of the saturation pressure over the two neighbouring rows, and the right side of the Clapeyron equation of the same row">
        <Row what="temperature of the row" value={g6(c?.T)} unit="K" by="engine" />
        <Row what="saturation pressure of the row" value={g6(c?.psat)} unit="Pa" by="engine" />
        <Row what="latent heat of the row" value={g6(c?.h_fg)} unit="J/kg" by="engine" />
        <Row what="volume difference v_g less v_f of the row" value={g4(c?.dv)} unit="m3/kg" by="page" />
        <Row what="slope of the engine's table, central difference" value={g6(c?.slope)} unit="Pa/K" by="page" />
        <Row what="latent heat over T (v_g less v_f)" value={g6(c?.rhs)} unit="Pa/K" by="page" />
        <Row what="their ratio" value={g4(c?.ratio)} unit="-" by="page" />
      </Frame>
      <Frame id="plateau-80" title="Example 6. The latent heat at the 80 bar of the steam cycle's boiler (engine run)" run={PURE_DOME_CASE} busy={busyD}
        arithmetic="the saturated legs of the dome run's own plateau at its saturation temperature; the same run the steam-cycle chapter reads">
        <Row what="saturation temperature at 80 bar" value={g6(plate?.T)} unit="K" by="engine" />
        <Row what="saturated liquid enthalpy h_f" value={g6(plate ? plate.h_f / 1000 : null)} unit="kJ/kg" by="engine" />
        <Row what="saturated vapour enthalpy h_g" value={g6(plate ? plate.h_g / 1000 : null)} unit="kJ/kg" by="engine" />
        <Row what="latent heat" value={g6(plate ? plate.h_fg / 1000 : null)} unit="kJ/kg" by="engine" />
      </Frame>
    </Stack>
  );
}

function PairsCard({ f, busy }: { f: Record<string, FlashState> | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="pairs" title="Example 7. Four states, four pairs of variables (engine run)" run={PURE_FLASH_CASE} busy={busy}
      arithmetic="no arithmetic: the temperature, pressure and vapour fraction of each state are the flash's own">
      {FLASH_OPS.flatMap((n) => {
        const s = f?.[n];
        const tag = `${n} (${FLASH_PAIRS[n].pair}): ${FLASH_PAIRS[n].given}`;
        return [
          <Row key={`${n}T`} what={`${tag}: temperature`} value={g6(s?.T)} unit="K" by="engine" />,
          <Row key={`${n}P`} what={`${n}: pressure`} value={g6(s?.P)} unit="Pa" by="engine" />,
          <Row key={`${n}x`} what={`${n}: vapour fraction${s?.plateau ? " (on the plateau)" : ""}`} value={g6(s?.x)} unit="-" by="engine" />,
        ];
      })}
    </Frame>
  );
}

function OffsetsCard({ tsat, steamT, liquidT, busy }: {
  tsat: number | null; steamT: number | null; liquidT: number | null; busy: boolean;
}): JSX.Element {
  const o = boilerOffsets(tsat, steamT, liquidT);
  return (
    <Frame id="offsets" title="Example 8. Superheat and subcooling at 80 bar (engine runs)" run={PURE_DOME_CASE} busy={busy}
      arithmetic="the turbine inlet's temperature less the saturation temperature of 80 bar, and the saturation temperature less the temperature of the liquid the feed pump delivers">
      <Row what="saturation temperature at 80 bar" value={g6(tsat)} unit="K" by="engine" />
      <Row what="temperature of the turbine inlet (the expansion's reference state)" value={g6(steamT)} unit="K" by="engine" />
      <Row what="temperature of the liquid at the start of the boiler's isobar" value={g6(liquidT)} unit="K" by="engine" />
      <Row what="superheat of the inlet" value={g6(o?.superheat)} unit="K" by="page" />
      <Row what="subcooling of the liquid" value={g6(o?.subcooling)} unit="K" by="page" />
    </Frame>
  );
}

function VariantsTable(): JSX.Element {
  const label = (id: string): string => METHOD_TOOLS.find((m) => m.id === id)?.label ?? id;
  return (
    <Box p="xs" style={CARD} data-card="variants">
      <OriginMark of="page" note="the division and the remark on each case are the page's, written from the chapter" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="variants" style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr><Table.Th>question</Table.Th><Table.Th>what changes</Table.Th><Table.Th>chapter</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {PURE_VARIANTS.map((v) => (
              <Table.Tr key={v.id} data-variant={v.id}>
                <Table.Td style={{ verticalAlign: "top" }}>{v.question}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}><TexText text={v.answer} /></Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.chapters.length > 0 ? v.chapters.map((c) => label(c)).join(", ") : v.where}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the problems ---------------------------------------------------------------------

const f1 = (v: number): string => v.toFixed(1);
const f3 = (v: number): string => v.toFixed(3);
const f4 = (v: number): string => v.toFixed(4);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const Q = PURE_PROBLEM_DATA;
  const q = solveQuality(), c = solveClapeyron(), o = solveOffsets();
  return {
    1: {
      lines: [
        `Lever rule on the volume: x = (v − v_f)/(v_g − v_f) = (${Q.quality.v} − ${Q.quality.v_f})/(${Q.quality.v_g} − ${Q.quality.v_f}) = ${f4(q.x)}.`,
        `One kilogram holds ${f4(q.x)} kg of vapour and ${f4(1 - q.x)} kg of liquid.`,
        `Check: (1 − x) v_f + x v_g = ${f4(q.vf)} + ${f4(q.vg)} = ${f4(q.vf + q.vg)} m3/kg, the given volume.`,
      ],
      error: `Taking the volume fraction of the vapour for the quality gives x v_g/v = ${f4(q.vg / Q.quality.v)} here; the quality is a mass fraction, `
        + "and the vapour is much lighter than the liquid.",
    },
    2: {
      lines: [
        `Volume difference: v_g − v_f = ${Q.clapeyron.v_g} − ${Q.clapeyron.v_f} = ${f3(c.dv)} m3/kg.`,
        `Clapeyron: dP/dT = h_fg/(T (v_g − v_f)) = ${Q.clapeyron.h_fg}/(${Q.clapeyron.T} × ${f3(c.dv)}) = ${f1(c.slope)} Pa/K.`,
        `The saturation pressure rises by about ${f1(c.slope)} Pa over one kelvin at that temperature.`,
      ],
      error: "Using the volume of the vapour alone for the difference leaves out the liquid's volume; the error is the "
        + "ratio of the two volumes, here a third of one percent, and larger near the critical point.",
    },
    3: {
      lines: [
        `The vapour is at ${Q.offsets.Tsteam} K, above the saturation temperature ${Q.offsets.Tsat} K: it is superheated by ${f1(o.superheat)} K.`,
        `The liquid is at ${Q.offsets.Tliquid} K, below ${Q.offsets.Tsat} K: it is subcooled by ${f1(o.subcooling)} K.`,
        "Both excesses are positive by definition; a negative value of either means the state is on the other side of the line.",
      ],
      error: "Subtracting in the same order for both gives a negative subcooling; the two definitions differ in the "
        + "order of the subtraction so that each excess is positive on its own side of the line.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed={<>a pure substance at equilibrium; the saturated volumes and the latent heat of each statement held constant</>}
        arithmetic="the lever rule, the Clapeyron equation and the definitions of superheat and subcooling, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {PURE_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement=""><TexText text={p.statement} /></Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {sol[p.n]!.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Where it goes wrong. {sol[p.n]!.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

// ---- the chapter ------------------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function pureBlocks(parts: {
  figure: React.ReactNode; table: React.ReactNode; points: React.ReactNode; quality: React.ReactNode;
  latent: React.ReactNode; pairs: React.ReactNode; offsets: React.ReactNode; variants: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: PURE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("surface", 1, bench(parts.figure)),
    section("saturation", 2, bench(parts.table), bench(parts.points)),
    section("quality", 3, bench(parts.quality)),
    section("latent", 4, bench(parts.latent)),
    section("states", 5, bench(parts.pairs), bench(parts.offsets)),
    section("divides", 6, bench(parts.variants)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export interface PureRuns {
  water?: RunResult | null; dome?: RunResult | null; domeAt?: RunResult | null; flash?: RunResult | null; phase?: RunResult | null;
}

export function PureFluidStatesTool({ results }: { results?: PureRuns } = {}): JSX.Element {
  const live = results === undefined;
  const flashRun = useMethodRun(live ? PURE_FLASH_CASE : null, [], "", "choupoProps");
  const flash = flashStates(live ? flashRun.result : results?.flash);
  const expandT = flash?.["expand"]?.T ?? null;
  const ov = plateauOverrides(expandT);
  const waterRun = useMethodRun(live ? PURE_WATER_CASE : null, [], "", "choupoProps");
  const domeRun = useMethodRun(live ? PURE_DOME_CASE : null, [], "", "choupoProps");
  const domeAtRun = useMethodRun(live && expandT !== null ? PURE_DOME_CASE : null, ov, JSON.stringify(ov), "choupoProps");
  const phaseRun = useMethodRun(live ? PURE_PHASE_CASE : null, [], "", "choupoProps");
  const pick = (a: RunResult | null | undefined, k: keyof PureRuns): RunResult | null | undefined => (live ? a : results?.[k]);

  const w = waterFacts(pick(waterRun.result, "water"));
  const dome = pick(domeRun.result, "dome");
  const rows = satRows(dome);
  const plate = satRows(dome, "plateau.csv")[0] ?? null;
  const lever = leverFacts(flash, pick(domeAtRun.result, "domeAt"));
  const diagram = phaseDiagram(pick(phaseRun.result, "phase"));
  const clap = clapeyronAt(rows);
  const liquidT = isobar(dome)[0]?.T ?? null;
  const busyDome = live && domeRun.busy;

  const figure = (
    <Stack gap="xs" data-card="phase-figure" data-figure-bench="">
      <PhaseFigure d={diagram} />
      <Group gap={8} wrap="wrap">
        <Text size="xs" c="dimmed" data-figure-caption="">
          The pressure-temperature plane of water, from the engine's run of its phase diagram.  Full line: liquid and
          vapour; dashed: solid and vapour; dotted: solid and liquid.  Filled circle: the point where the three meet;
          open circle: the end of the full line.
        </Text>
        <OriginMark of="engine" run={liveRun(PURE_PHASE_CASE, live && phaseRun.busy, `fig:${diagram?.critical.T ?? "-"}`)} />
      </Group>
      {live && phaseRun.err && <Text size="xs" c="red" ff="monospace">{phaseRun.err}</Text>}
    </Stack>
  );

  const doc: LessonDoc = {
    form: "handbook",
    title: "States of a pure fluid",
    question: PURE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Water at {g6(plate?.T)} K has a saturation pressure of {g6(plate?.psat)} Pa, and boiling it takes {g6(plate ? plate.h_fg / 1000 : null)} kJ/kg.
        </Text>
        <OriginMark of="engine" run={liveRun(PURE_DOME_CASE, busyDome, `open:${plate?.T ?? "-"}`)} />
      </Group>
    ),
    steps: PURE_STEPS,
    quiz: [],
    limits: PURE_LIMITS,
    blocks: pureBlocks({
      figure,
      table: <TableCard rows={rows} busy={busyDome} />,
      points: <PointsCard d={diagram} rows={rows} busy={live && phaseRun.busy} />,
      quality: <QualityCard lv={lever} busy={live && (flashRun.busy || domeAtRun.busy)} />,
      latent: <LatentCard w={w} c={clap} plate={plate} busyW={live && waterRun.busy} busyD={busyDome} />,
      pairs: <PairsCard f={flash} busy={live && flashRun.busy} />,
      offsets: <OffsetsCard tsat={plate?.T ?? null} steamT={flash?.["expand"]?.refT ?? null} liquidT={liquidT} busy={busyDome} />,
      variants: <VariantsTable />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="pure-fluid-states" doc={doc} />;
}

export default PureFluidStatesTool;
