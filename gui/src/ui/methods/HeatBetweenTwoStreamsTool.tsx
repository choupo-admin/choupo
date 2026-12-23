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
  HeatBetweenTwoStreamsTool -- the chapter "Heat transfer between two
  streams", the FIRST chapter of the Heat family (tool id
  `heat-between-two-streams`; BACKLOG C674, the entry chapters), in the
  handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: two fluids separated by a wall -- the student
  states the energy balance of each stream, the local rate equation and the
  overall coefficient as resistances in series, before any integrated method.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The worked example is a live
  run of steady/heat/heatExchanger02_geometry_U as shipped
  (heatBetweenTwoStreamsFacts.exchangerFacts): duty, U, area, film
  coefficients, resistances, terminal temperatures and the four enthalpy
  flows are the run's.  The differences, sums, shares and the ratio
  Q/(U A LMTD) are the page's arithmetic on them, and the four problems are
  the page's, each under an origin mark that says so.

  THE PROBLEMS are open: a statement on a new state and, apart from it and
  folded, the worked solution with the error most often made.  There is no
  multiple-choice quiz on this chapter.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, SimpleGrid, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  TWO_STREAMS_LIMITS, TWO_STREAMS_OPENING, TWO_STREAMS_PROBLEM, TWO_STREAMS_PROBLEMS, TWO_STREAMS_STEPS,
} from "./heatBetweenTwoStreamsLesson.js";
import {
  TWO_STREAMS_WITNESS, controllingSide, exchangerFacts, solveCondenser, solveCooler, solvePlane, solveTube,
  type ExchangerFacts,
} from "./heatBetweenTwoStreamsFacts.js";

export const TWO_STREAMS_THEORY_LABEL = "sec:heat-between-two-streams";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4), g5 = sig(5);
const pct = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? `${(100 * v).toFixed(1)} %` : "—";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly DictOverride[] = [];
const HOT = "var(--mantine-color-red-6)", COLD = "var(--mantine-color-blue-6)";

function liveRun(busy: boolean, key: string): EngineRun {
  return { mode: "live", case: TWO_STREAMS_WITNESS, busy, runKey: key };
}

// ---- figure 1: the element of wall, the temperature across it, the resistances ----

function WallElementFigure(): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 10, fill: ink } as const;
  return (
    <Box px="sm" py={8} style={CARD} data-card="wall-element" data-figure-bench="">
      <svg viewBox="0 0 560 232" width="100%" style={{ maxWidth: 640, display: "block" }} role="img"
        aria-label="An element of wall between a hot and a cold fluid, with the temperature across the two films, the two deposits and the wall, and the five resistances in series">
        <defs>
          <marker id="h2s-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill={ink} />
          </marker>
        </defs>
        {/* the layers */}
        <rect x={150} y={30} width={60} height={150} fill={HOT} opacity={0.10} />
        <rect x={210} y={30} width={15} height={150} fill={ink} opacity={0.28} />
        <rect x={225} y={30} width={60} height={150} fill={ink} opacity={0.55} />
        <rect x={285} y={30} width={15} height={150} fill={ink} opacity={0.28} />
        <rect x={300} y={30} width={60} height={150} fill={COLD} opacity={0.10} />
        <text x={180} y={22} textAnchor="middle" {...t}>film</text>
        <text x={255} y={22} textAnchor="middle" {...t}>wall, k</text>
        <text x={330} y={22} textAnchor="middle" {...t}>film</text>
        {/* the temperature across the element */}
        <polyline points="20,55 150,55 210,85 225,92 285,104 300,111 360,150 540,150"
          fill="none" stroke={ink} strokeWidth={1.8} />
        <text x={24} y={47} {...t}>bulk temperature T_h</text>
        <text x={85} y={110} textAnchor="middle" {...t}>hot fluid</text>
        <text x={450} y={100} textAnchor="middle" {...t}>cold fluid</text>
        <text x={536} y={166} textAnchor="end" {...t}>bulk temperature T_c</text>
        {/* the heat through the element */}
        <line x1={100} y1={168} x2={395} y2={168} stroke={ink} strokeWidth={1.2} markerEnd="url(#h2s-arrow)" />
        <text x={94} y={171} textAnchor="end" {...t}>dQ through dA</text>
        {/* the resistances, under their layers */}
        <text x={20} y={205} {...t}>resistance, m² K/W:</text>
        <text x={180} y={205} textAnchor="middle" {...t}>1/h_h</text>
        <text x={217} y={220} textAnchor="middle" {...t}>R_f,h</text>
        <text x={255} y={205} textAnchor="middle" {...t}>δ/k</text>
        <text x={293} y={220} textAnchor="middle" {...t}>R_f,c</text>
        <text x={330} y={205} textAnchor="middle" {...t}>1/h_c</text>
        <text x={372} y={205} {...t}>sum = 1/U</text>
        <line x1={217} y1={182} x2={217} y2={210} stroke={ink} strokeWidth={0.6} strokeDasharray="2 2" />
        <line x1={293} y1={182} x2={293} y2={210} stroke={ink} strokeWidth={0.6} strokeDasharray="2 2" />
      </svg>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        An element of wall of area dA between a hot and a cold fluid.  The line is the temperature, in K,
        from the bulk of the hot fluid (T_h) to the bulk of the cold fluid (T_c): it falls through the film
        of the hot fluid, the deposit on the hot face (lighter band), the wall of thermal conductivity k, in
        W/(m K), the deposit on the cold face and the film of the cold fluid.  The same heat dQ, in W,
        crosses every layer; each layer takes the share of T_h − T_c that its resistance is of the sum 1/U.
        Film coefficients h_h and h_c and U in W/(m² K); fouling resistances R_f,h and R_f,c in m² K/W;
        wall thickness δ in m.  Not to scale: the cold film is drawn as the largest resistance.
      </Text>
      <OriginMark of="page" note="a schematic of the relations of this section and the next; it carries no data" />
    </Box>
  );
}

// ---- figure 2: the temperature profiles along the area ---------------------------

type Flow = "co" | "counter" | "condensing";

function ProfileSketch({ kind }: { kind: Flow }): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 9, fill: ink } as const;
  const id = `h2s-prof-${kind}`;
  const hot = kind === "co" ? "M28,22 Q70,55 170,60" : kind === "counter" ? "M28,22 L170,70" : "M28,30 L170,30";
  const cold = kind === "co" ? "M28,100 Q70,74 170,70" : kind === "counter" ? "M170,100 L28,48" : "M28,100 Q80,55 170,48";
  const label = kind === "co" ? "Co-current flow: both temperatures approach one another along the area"
    : kind === "counter" ? "Counter-current flow: the cold stream enters at the end where the hot stream leaves"
      : "A condensing hot stream at its saturation temperature and a cold stream that warms";
  return (
    <svg viewBox="0 0 200 128" width="100%" style={{ maxWidth: 230, display: "block" }} role="img" aria-label={label}>
      <defs>
        <marker id={`${id}-h`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill={HOT} /></marker>
        <marker id={`${id}-c`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6 z" fill={COLD} /></marker>
      </defs>
      <line x1={24} y1={10} x2={24} y2={110} stroke={ink} strokeWidth={0.8} />
      <line x1={24} y1={110} x2={176} y2={110} stroke={ink} strokeWidth={0.8} />
      <text x={6} y={16} {...t}>T</text>
      <text x={100} y={123} textAnchor="middle" {...t}>area A, from the hot inlet</text>
      <path d={hot} fill="none" stroke={HOT} strokeWidth={1.6} markerEnd={`url(#${id}-h)`} />
      <path d={cold} fill="none" stroke={COLD} strokeWidth={1.6} markerEnd={`url(#${id}-c)`} />
      {kind === "co" && (<>
        <text x={120} y={48} {...t}>T_h</text><text x={120} y={88} {...t}>T_c</text>
        <text x={32} y={64} {...t}>ΔT₁</text><text x={176} y={68} {...t}>ΔT₂</text>
      </>)}
      {kind === "counter" && (<>
        <text x={110} y={42} {...t}>T_h</text><text x={110} y={96} {...t}>T_c</text>
        <text x={32} y={38} {...t}>ΔT₁</text><text x={176} y={88} {...t}>ΔT₂</text>
      </>)}
      {kind === "condensing" && (<>
        <text x={110} y={24} {...t}>T_h = T_sat</text><text x={120} y={70} {...t}>T_c</text>
        <text x={32} y={68} {...t}>ΔT₁</text><text x={176} y={42} {...t}>ΔT₂</text>
      </>)}
    </svg>
  );
}

function ProfilesFigure(): JSX.Element {
  const panels: readonly { kind: Flow; title: string }[] = [
    { kind: "co", title: "Co-current" }, { kind: "counter", title: "Counter-current" },
    { kind: "condensing", title: "One stream condensing" },
  ];
  return (
    <Box px="sm" py={8} style={CARD} data-card="profiles" data-figure-bench="">
      <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="xs">
        {panels.map((p) => (
          <Box key={p.kind} data-profile={p.kind}>
            <Text size="xs" fw={700}>{p.title}</Text>
            <ProfileSketch kind={p.kind} />
          </Box>
        ))}
      </SimpleGrid>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        Temperature T of the hot stream (red) and of the cold stream (blue), in K, against the area A, in m²,
        measured from the end at which the hot stream enters; the arrowhead on each curve is the direction
        of flow.  ΔT₁ and ΔT₂ are the temperature differences at the two ends.  Constant U and heat capacity
        rates.  In the third panel the hot stream is a pure vapour condensing at its saturation temperature
        T_sat, and the profile is the same for either direction of the cold stream.  Schematic; no scale.
      </Text>
      <OriginMark of="page" note="schematics of the profiles the relation of this section gives; they carry no data" />
    </Box>
  );
}

// ---- the variants ------------------------------------------------------------------

/** The industrial variants, as data: a test reads the rows. */
export const HEAT_VARIANTS: readonly { id: string; variant: string; differs: string; treated: string }[] = [
  { id: "sensible", variant: "Both streams change temperature only (liquid or gas; double-pipe and shell-and-tube exchangers)",
    differs: "Finite heat capacity rate on both sides; the flow arrangement matters",
    treated: "Engine unit heatExchanger; this chapter's example and the chapter Rating" },
  { id: "condensing", variant: "One stream condenses (condensers; steam heaters)",
    differs: "That stream at or near its saturation temperature; its film coefficient depends on the film temperature difference; zones where vapour is desuperheated or condensate subcooled",
    treated: "Engine unit phaseChanger (condenser) with a condensing-film coefficient; no chapter of this family. Problem 4 treats the balance and the limit of a zero capacity-rate ratio" },
  { id: "boiling", variant: "One stream boils (reboilers, vaporisers, evaporators)",
    differs: "That stream at its saturation temperature; the boiling coefficient depends on the heat flux, which has an upper limit",
    treated: "Engine unit phaseChanger (boiler) and evaporator; no chapter of this family" },
  { id: "plate", variant: "Plate exchangers (gasketed, brazed, welded)",
    differs: "Plane, thin wall; close to counter-current flow; high film coefficients on both sides",
    treated: "Not an engine unit. Problem 1 treats the plane wall" },
  { id: "air", variant: "Air-cooled exchangers",
    differs: "The air film controls; finned tubes; cross-flow; the area is quoted on the bare or on the finned surface",
    treated: "Not an engine unit. Problem 2 treats a controlling gas film" },
  { id: "jacket", variant: "Jacketed and coiled vessels",
    differs: "Contents mixed, at one temperature in space; in a batch that temperature changes with time; the inner coefficient depends on the agitator",
    treated: "The engine takes the jacket in the balance of the vessel, as a declared duty or as a declared product U A with the temperature of the coolant; it computes no film coefficient. No chapter of this family" },
  { id: "fired", variant: "Fired heaters and furnaces",
    differs: "Radiation from flame and hot gas in the radiant section, with a rate in the fourth power of the absolute temperature; convection in the convection section",
    treated: "Not an engine unit; the engine's heater takes the duty. No chapter of this family" },
  { id: "direct", variant: "Direct contact (cooling towers, quench, barometric condensers)",
    differs: "No wall: the two streams touch, and heat transfer is coupled to mass transfer",
    treated: "Engine unit coolingTower; the chapter Tower" },
];

function VariantsTable(): JSX.Element {
  return (
    <Box px="sm" py={8} style={CARD} data-card="variants">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-variants-table="" style={{ minWidth: 620 }}>
          <Table.Thead><Table.Tr>
            <Table.Th style={{ width: "28%" }}>variant</Table.Th>
            <Table.Th style={{ width: "36%" }}>what differs in the balance or in the rate</Table.Th>
            <Table.Th>engine unit and chapter</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {HEAT_VARIANTS.map((v) => (
              <Table.Tr key={v.id} data-heat-variant={v.id}>
                <Table.Td style={{ verticalAlign: "top" }}>{v.variant}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.differs}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.treated}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        Industrial heat-transfer equipment by what happens to the two streams and by the form of the wall.
        The energy balance of each stream holds in every row; the local rate equation with an overall
        coefficient holds in every row but the radiant section of a fired heater and direct contact.
      </Text>
      <OriginMark of={["page", "engine"]}
        note="the rows and the remarks are the page's classification; the engine units named are those registered in the engine's unit-operation factory" />
    </Box>
  );
}

// ---- the worked example: three tables on one engine run ----------------------------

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

function BalancesCard({ f, busy, err }: { f: ExchangerFacts; busy: boolean; err: string | null }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="example-balances">
      <Title order={5}>Energy balance of each stream (engine run)</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the exchanger</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={liveRun(busy, `bal:${f.Q_kW ?? "-"}`)}
        note="temperatures, duty, heat capacity rates and the unit's enthalpy gap are kpis of the run; the four enthalpy flows are its stream rows" />
      <OriginMark of="page"
        arithmetic="hot side = H_h,in − H_h,out; cold side = H_c,out − H_c,in; C (T_in − T_out) of each stream"
        note="the two differences of enthalpy flows and the two products are the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-balances-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="hot stream, inlet temperature" value={g5(f.Th_in)} unit="K" by="engine" />
            <Row what="hot stream, outlet temperature" value={g5(f.Th_out)} unit="K" by="engine" />
            <Row what="cold stream, inlet temperature" value={g5(f.Tc_in)} unit="K" by="engine" />
            <Row what="cold stream, outlet temperature" value={g5(f.Tc_out)} unit="K" by="engine" />
            <Row what="duty reported by the unit, Q" value={g5(f.Q_kW)} unit="kW" by="engine" />
            <Row what="hot side, H_h,in − H_h,out" value={g5(f.hotSide)} unit="kW" by="page" />
            <Row what="cold side, H_c,out − H_c,in" value={g5(f.coldSide)} unit="kW" by="page" />
            <Row what="enthalpy gap of the unit (in less out)" value={g3(f.gap_kW)} unit="kW" by="engine" />
            <Row what="heat capacity rate of the hot stream, C_h" value={g5(f.C_hot === null ? null : f.C_hot / 1000)} unit="kW/K" by="engine" />
            <Row what="heat capacity rate of the cold stream, C_c" value={g5(f.C_cold === null ? null : f.C_cold / 1000)} unit="kW/K" by="engine" />
            <Row what="C_h (T_h,in − T_h,out)" value={g5(f.hotCdT)} unit="kW" by="page" />
            <Row what="C_c (T_c,out − T_c,in)" value={g5(f.coldCdT)} unit="kW" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The duty, the enthalpy given up by the hot stream and the enthalpy taken by the cold stream are one
        number read three ways: both balances close.  The products of a heat capacity rate and a
        temperature change differ from it by a fraction of one per cent, because the engine obtains each
        outlet temperature from the enthalpy of the stream and the specific heat capacity of water is not
        constant between inlet and outlet.
      </Text>
    </Box>
  );
}

function ResistancesCard({ f, busy }: { f: ExchangerFacts; busy: boolean }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="example-resistances">
      <Title order={5}>Overall coefficient from the resistances (engine run)</Title>
      <OriginMark of="engine" run={liveRun(busy, `res:${f.U ?? "-"}`)}
        note="film coefficients, the three resistances on the outer surface, U and the controlling side are kpis of the run" />
      <OriginMark of="page" arithmetic="sum of the three resistances; its reciprocal; each resistance over the sum"
        note="the sum, its reciprocal and the shares are the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-resistances-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="film coefficient outside the tubes (shell side), h_o" value={g4(f.h_outer)} unit="W/(m² K)" by="engine" />
            <Row what="film coefficient inside the tubes, h_i" value={g4(f.h_inner)} unit="W/(m² K)" by="engine" />
            <Row what="outer film, 1/h_o" value={g4(f.R_outer)} unit="m² K/W" by="engine" />
            <Row what="tube wall, r_o ln(r_o/r_i)/k" value={g4(f.R_wall)} unit="m² K/W" by="engine" />
            <Row what="inner film on the outer surface, r_o/(r_i h_i)" value={g4(f.R_inner)} unit="m² K/W" by="engine" />
            <Row what="sum of the three resistances" value={g4(f.R_sum)} unit="m² K/W" by="page" />
            <Row what="reciprocal of the sum" value={g5(f.U_fromR)} unit="W/(m² K)" by="page" />
            <Row what="overall coefficient reported by the unit, U_o" value={g5(f.U)} unit="W/(m² K)" by="engine" />
            <Row what="share of the outer film" value={pct(f.share?.outer)} unit="of 1/U" by="page" />
            <Row what="share of the tube wall" value={pct(f.share?.wall)} unit="of 1/U" by="page" />
            <Row what="share of the inner film" value={pct(f.share?.inner)} unit="of 1/U" by="page" />
            <Row what="controlling resistance named by the unit" value={controllingSide(f.controlling)} unit="" by="engine" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The case declares no fouling, so the sum has three terms: the tube of the relation of the section
        Overall coefficient with both fouling resistances zero.  The reciprocal of the sum is the
        coefficient the unit reports, and it is lower than either film coefficient.
      </Text>
    </Box>
  );
}

function RateCard({ f, busy }: { f: ExchangerFacts; busy: boolean }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="example-rate">
      <Title order={5}>Duty against U, area and the log-mean difference (engine run)</Title>
      <OriginMark of="engine" run={liveRun(busy, `rate:${f.LMTD ?? "-"}`)}
        note="area, log-mean difference, effectiveness, NTU and capacity-rate ratio are kpis of the run" />
      <OriginMark of="page"
        arithmetic="ΔT₁ = T_h,in − T_c,out; ΔT₂ = T_h,out − T_c,in; their logarithmic mean; F = Q / (U A ΔT_lm)"
        note="the two terminal differences, their logarithmic mean and the ratio F are the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-rate-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="area on the outer surface of the tubes, A_o" value={g4(f.area)} unit="m²" by="engine" />
            <Row what="terminal difference at the hot inlet, ΔT₁" value={g4(f.dT1)} unit="K" by="page" />
            <Row what="terminal difference at the hot outlet, ΔT₂" value={g4(f.dT2)} unit="K" by="page" />
            <Row what="logarithmic mean of ΔT₁ and ΔT₂" value={g5(f.lmtdPage)} unit="K" by="page" />
            <Row what="log-mean difference reported by the unit (counter-current)" value={g5(f.LMTD)} unit="K" by="engine" />
            <Row what="correction factor, F = Q / (U A ΔT_lm)" value={g4(f.F)} unit="-" by="page" />
            <Row what="effectiveness" value={g4(f.effectiveness)} unit="-" by="engine" />
            <Row what="number of transfer units" value={g4(f.NTU)} unit="-" by="engine" />
            <Row what="ratio of the heat capacity rates, C_r" value={g4(f.C_r)} unit="-" by="engine" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The exchanger has one shell pass and two tube passes: half of the tube length is in co-current
        flow with the shell fluid.  The duty is therefore less than U A times the log-mean difference of
        counter-current flow, and the ratio is the correction factor F of the arrangement.  The unit obtains
        the duty from the effectiveness of that arrangement at the number of transfer units and the
        capacity-rate ratio of the table; the chapter Rating derives the relation.
      </Text>
    </Box>
  );
}

// ---- the problems: statement, then the worked solution, apart and folded ----------

const f1 = (v: number): string => v.toFixed(1);
const f2 = (v: number): string => v.toFixed(2);
const e3 = (v: number): string => {
  const [m, e] = v.toExponential(2).split("e");
  return `${m} × 10${String(Number(e)).replace(/[-\d]/g, (c) => c === "-" ? "⁻" : "⁰¹²³⁴⁵⁶⁷⁸⁹"[Number(c)]!)}`;
};

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function twoStreamsSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const P = TWO_STREAMS_PROBLEM;
  const a = solvePlane(), b = solveTube(), c = solveCooler(), d = solveCondenser();
  return {
    1: {
      lines: [
        `Resistances, in m² K/W: hot film 1/${P.p1.hHot} = ${e3(a.rHot)}; plate ${P.p1.delta}/${P.p1.k} = ${e3(a.rWall)}; cold film 1/${P.p1.hCold} = ${e3(a.rCold)}; fouling 2 × ${P.p1.Rf} = ${e3(a.rFoul)}.`,
        `Clean: sum = ${e3(a.sumClean)} m² K/W, U = ${f1(a.Uclean)} W/(m² K).`,
        `Fouled: sum = ${e3(a.sumFouled)} m² K/W, U = ${f1(a.Ufouled)} W/(m² K).`,
        `Shares of the fouled sum: cold film ${pct(a.shares.cold)}, hot film ${pct(a.shares.hot)}, fouling ${pct(a.shares.foul)}, plate ${pct(a.shares.wall)}.  The cold film controls.`,
        `Heat flux: q = ${f1(a.Ufouled)} × (${P.p1.Th} − ${P.p1.Tc}) = ${(a.q / 1000).toFixed(2)} kW/m².`,
        `Deposit surface on the hot side: ${P.p1.Th} − q/h_h = ${P.p1.Th} − ${f1(a.q * a.rHot)} = ${f1(a.Tsurf)} °C.`,
      ],
      error: "Adding the film coefficients, or averaging them, in place of adding their reciprocals gives a "
        + "coefficient above the lowest film coefficient, which no series of resistances allows.",
    },
    2: {
      lines: [
        `Resistances on the outer surface, in m² K/W: steam film 1/${P.p2.hO} = ${e3(b.base.rOuter)}; wall (${P.p2.dO}/2) ln(${P.p2.dO}/${P.p2.dI})/${P.p2.k} = ${e3(b.base.rWall)}; air film (${P.p2.dO}/${P.p2.dI})/${P.p2.hI} = ${e3(b.base.rInner)}.`,
        `U_o = ${f2(b.base.Uo)} W/(m² K); the air film is ${pct(b.shareInner)} of the sum.`,
        `U_i = U_o × ${P.p2.dO}/${P.p2.dI} = ${f2(b.Ui)} W/(m² K): a larger coefficient on a smaller area, the same product.`,
        `Steam-side coefficient doubled: U_o = ${f2(b.steamDoubled)} W/(m² K), a change of ${pct(b.steamDoubled / b.base.Uo - 1)}.`,
        `Air-side coefficient doubled: U_o = ${f2(b.airDoubled)} W/(m² K), a change of ${pct(b.airDoubled / b.base.Uo - 1)}.`,
      ],
      error: "Omitting the factor r_o/r_i on the inner film mixes two reference surfaces; quoting U without "
        + "its surface leaves the area it multiplies undefined.",
    },
    3: {
      lines: [
        `Q = ${P.p3.mOil} × ${P.p3.cpOil} × (${P.p3.ThIn} − ${P.p3.ThOut}) = ${f1(c.Q)} kW.`,
        `Water outlet: ${P.p3.TcIn} + ${f1(c.Q)} / (${P.p3.mWater} × ${P.p3.cpWater}) = ${f2(c.TcOut)} °C.`,
        `Counter-current: ΔT₁ = ${P.p3.ThIn} − ${f2(c.TcOut)} = ${f2(c.counter.dT1)} K, ΔT₂ = ${P.p3.ThOut} − ${P.p3.TcIn} = ${f2(c.counter.dT2)} K, ΔT_lm = ${f2(c.counter.lm)} K, A = ${f1(c.Q)} × 1000 / (${P.p3.U} × ${f2(c.counter.lm)}) = ${f2(c.counter.A)} m².`,
        `Co-current: ΔT₁ = ${P.p3.ThIn} − ${P.p3.TcIn} = ${f2(c.co.dT1)} K, ΔT₂ = ${P.p3.ThOut} − ${f2(c.TcOut)} = ${f2(c.co.dT2)} K, ΔT_lm = ${f2(c.co.lm)} K, A = ${f2(c.co.A)} m², ${pct(c.co.A / c.counter.A - 1)} more.`,
      ],
      error: `Pairing the wrong ends: in counter-current flow the hot inlet faces the cold outlet.  The `
        + `difference of the two mean temperatures, ${f2(c.wrongMean)} K, is not the mean difference of `
        + "either arrangement.",
    },
    4: {
      lines: [
        `Q = ${P.p4.mWater} × ${P.p4.cpWater} × (${P.p4.TcOut} − ${P.p4.TcIn}) = ${f1(d.Q)} kW.`,
        `Steam condensed = ${f1(d.Q)} / ${P.p4.lambda} = ${d.steam.toFixed(4)} kg/s.`,
        `ΔT₁ = ${P.p4.Tsat} − ${P.p4.TcIn} = ${d.dT1} K, ΔT₂ = ${P.p4.Tsat} − ${P.p4.TcOut} = ${d.dT2} K, ΔT_lm = ${f2(d.lm)} K; F = 1 for any arrangement.`,
        `A = ${f1(d.Q)} × 1000 / (${P.p4.U} × ${f2(d.lm)}) = ${f2(d.A)} m².`,
        `The steam is at constant temperature: C_max is infinite and C_r = 0.  C_min = ${f2(d.Cc)} kW/K, NTU = ${P.p4.U} × ${f2(d.A)} / ${f1(d.Cc * 1000)} = ${d.NTU.toFixed(4)}.`,
        `ε = (${P.p4.TcOut} − ${P.p4.TcIn}) / (${P.p4.Tsat} − ${P.p4.TcIn}) = ${d.eps.toFixed(3)}; 1 − exp(−${d.NTU.toFixed(4)}) = ${d.epsFromNtu.toFixed(3)}.`,
      ],
      error: `Taking the arithmetic mean of the terminal differences gives ${f2(d.arithmeticA)} m², `
        + `${pct(1 - d.arithmeticA / d.A)} too small.  Writing a heat capacity rate for the steam from its `
        + "specific heat capacity ignores the latent heat, which is the whole of its duty.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = twoStreamsSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed="the states of the four problems and the film coefficients, conductivities, fouling resistances, heat capacities and latent heat given in each statement"
        arithmetic="the relations of the sections above, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {TWO_STREAMS_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
          <details data-problem-solution="" style={{ marginTop: 6 }}>
            <summary style={{ cursor: "pointer", fontSize: "var(--mantine-font-size-sm)" }}>Worked solution</summary>
            <Stack gap={2} mt={4}>
              {sol[p.n]!.lines.map((l) => <Text key={l} size="sm">{l}</Text>)}
              <Text size="sm" c="dimmed">Frequent error. {sol[p.n]!.error}</Text>
            </Stack>
          </details>
        </Box>
      ))}
    </Stack>
  );
}

// ---- the chapter ---------------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function twoStreamsBlocks(parts: {
  wall: React.ReactNode; profiles: React.ReactNode; variants: React.ReactNode;
  balances: React.ReactNode; resistances: React.ReactNode; rate: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: TWO_STREAMS_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("balance", 1),
    section("rate", 2, bench(parts.wall)),
    section("resistances", 3),
    section("profiles", 4, bench(parts.profiles)),
    section("integrated", 5),
    section("variants", 6, bench(parts.variants)),
    section("example", 7, bench(parts.balances), bench(parts.resistances), bench(parts.rate)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export function HeatBetweenTwoStreamsTool({ result }: { result?: RunResult | null } = {}): JSX.Element {
  const run = useMethodRun(result === undefined ? TWO_STREAMS_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const f = exchangerFacts(result === undefined ? run.result : result);
  const busy = result === undefined && run.busy;

  const doc: LessonDoc = {
    form: "handbook",
    title: "Heat transfer between two streams",
    question: TWO_STREAMS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Water cooled from {g4(f.Th_in)} K to {g4(f.Th_out)} K by water warmed from {g4(f.Tc_in)} K
          to {g4(f.Tc_out)} K in a shell-and-tube exchanger: {g4(f.Q_kW)} kW through {g4(f.area)} m²
          with U = {g4(f.U)} W/(m² K).
        </Text>
        <OriginMark of="engine" run={liveRun(busy, `open:${f.Q_kW ?? "-"}`)} />
      </Group>
    ),
    steps: TWO_STREAMS_STEPS,
    quiz: [],
    limits: TWO_STREAMS_LIMITS,
    blocks: twoStreamsBlocks({
      wall: <WallElementFigure />,
      profiles: <ProfilesFigure />,
      variants: <VariantsTable />,
      balances: <BalancesCard f={f} busy={busy} err={result === undefined ? run.err : null} />,
      resistances: <ResistancesCard f={f} busy={busy} />,
      rate: <RateCard f={f} busy={busy} />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="heat-between-two-streams" doc={doc} />;
}
