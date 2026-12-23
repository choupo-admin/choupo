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
  DryingBalanceTool -- the chapter "Moisture and heat balances of a dryer",
  the FIRST chapter of the Drying family (tool id `drying-balance`; BACKLOG
  C674, the owner's correction of 2026-12-10), in the handbook form
  (lessonDocument.tsx).

  THE TASK, in one sentence: given a wet solid and the dryness wanted, the
  student states the water to remove and the heat it takes, then chooses how
  the heat reaches the solid and where the vapour goes -- before any chart.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The convective route of the
  worked example is a live run of steady/drying/solidDryer01_sugar as
  shipped (dryingBalanceFacts.convectiveFacts).  The gas-heater duty, the
  contact route under vacuum and the four problems are balances of the page
  on declared constants, each under an origin mark that says so.  The page
  states that the engine has no contact or vacuum dryer.

  THE PROBLEMS are open: a statement on a new state and, apart from it and
  folded, the worked solution with the error most often made.  There is no
  multiple-choice quiz on this chapter.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  BALANCE_LIMITS, BALANCE_OPENING, BALANCE_PROBLEM, BALANCE_PROBLEMS, BALANCE_STEPS,
} from "./dryingBalanceLesson.js";
import {
  BALANCE_WITNESS, DECLARED, contactRoute, convectiveFacts, heaterDuty,
  solveAir, solveSteam, solveVacuum, solveWater, type ConvectiveFacts,
} from "./dryingBalanceFacts.js";
import { DryerFlowsFigure, HeatPerWaterFigure } from "./dryingBalanceFigures.js";

export const BALANCE_THEORY_LABEL = "sec:drying-balance";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly DictOverride[] = [];

function liveRun(busy: boolean, key: string): EngineRun {
  return { mode: "live", case: BALANCE_WITNESS, busy, runKey: key };
}

// ---- the figure: heat supply against vapour destination ----------------------

type Destination = "gas" | "condenser" | "steam";

/** One vapour destination as a schematic: the chamber, the wet solid, and the path of the vapour. */
function DestinationSketch({ kind }: { kind: Destination }): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 9, fill: ink } as const;
  const arrow = (x1: number, y1: number, x2: number, y2: number, dash?: string): JSX.Element => (
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={1.2} strokeDasharray={dash}
      markerEnd={`url(#dry-arrow-${kind})`} />
  );
  const label = kind === "gas" ? "Carrier gas through the chamber; the vapour leaves in the gas"
    : kind === "condenser" ? "Chamber under vacuum; the vapour flows to a condenser, the vacuum pump takes the non-condensable gas"
      : "Loop of superheated steam with a reheater; the excess steam is purged";
  return (
    <svg viewBox="0 0 200 84" width="100%" style={{ maxWidth: 220, display: "block" }} role="img" aria-label={label}>
      <defs>
        <marker id={`dry-arrow-${kind}`} markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
          <path d="M0,0 L6,3 L0,6 z" fill={ink} />
        </marker>
      </defs>
      <rect x={60} y={22} width={70} height={40} fill="none" stroke={ink} strokeWidth={1.2} />
      <rect x={66} y={50} width={58} height={8} fill="var(--mantine-color-orange-6)" opacity={0.7} />
      <text x={95} y={46} textAnchor="middle" {...t}>wet solid</text>
      {kind === "gas" && (
        <>
          {arrow(8, 34, 58, 34)}{arrow(132, 34, 192, 34)}
          <text x={6} y={28} {...t}>gas, Y_in</text>
          <text x={136} y={28} {...t}>gas, Y_out</text>
          <text x={100} y={78} textAnchor="middle" {...t}>P ≈ 101 kPa</text>
        </>
      )}
      {kind === "condenser" && (
        <>
          {arrow(132, 34, 150, 34)}
          <rect x={152} y={24} width={22} height={20} fill="none" stroke={ink} strokeWidth={1.2} />
          <text x={163} y={18} textAnchor="middle" {...t}>condenser</text>
          {arrow(163, 46, 163, 66)}{arrow(176, 30, 196, 30, "3 2")}
          <text x={163} y={78} textAnchor="middle" {...t}>condensate</text>
          <text x={186} y={52} textAnchor="middle" {...t}>pump</text>
          <text x={30} y={46} textAnchor="middle" {...t}>P = 1–30 kPa</text>
        </>
      )}
      {kind === "steam" && (
        <>
          {arrow(132, 34, 170, 34)}
          <path d="M172,34 L172,8 L30,8 L30,34 L58,34" fill="none" stroke={ink} strokeWidth={1.2}
            markerEnd={`url(#dry-arrow-${kind})`} />
          <rect x={84} y={2} width={24} height={12} fill="var(--mantine-color-body)" stroke={ink} strokeWidth={1.2} />
          <text x={96} y={11} textAnchor="middle" {...t}>heat</text>
          {arrow(172, 34, 196, 34)}
          <text x={184} y={48} textAnchor="middle" {...t}>purge</text>
          <text x={100} y={78} textAnchor="middle" {...t}>steam, P ≥ 101 kPa</text>
        </>
      )}
    </svg>
  );
}

/** The matrix of the two choices, as data: a test reads the cells. */
export const DRYER_MATRIX = {
  destinations: [
    { id: "gas" as const, title: "Into a carrier gas",
      conditions: "air or nitrogen at a total pressure near 101 kPa; wet solid at the wet-bulb temperature of the gas",
      balance: "m_s (X_in − X_out) = G (Y_out − Y_in)" },
    { id: "condenser" as const, title: "Into a condenser, under vacuum",
      conditions: "chamber at 1 to 30 kPa absolute; wet solid at the boiling point of water there, 7 to 69 °C",
      balance: "condensate = m_s (X_in − X_out)" },
    { id: "steam" as const, title: "Into superheated steam",
      conditions: "steam loop at 101 kPa or above; wet solid at 100 °C or above",
      balance: "steam purged = m_s (X_in − X_out)" },
  ],
  supplies: [
    { id: "direct", title: "Hot gas or steam over the solid",
      conditions: "direct (convective): the stream that carries the vapour also brings the heat",
      cells: [
        "Tray and band (conveyor) dryers; direct rotary dryer; fluidised-bed dryer; pneumatic (flash) dryer; spray dryer",
        "Not used: a gas at 1 to 30 kPa is too thin to carry the heat",
        "Superheated-steam fluidised-bed, pneumatic and band dryers",
      ] },
    { id: "indirect", title: "Heated wall",
      conditions: "indirect (contact): steam, hot water or thermal oil behind a wall, shelf, drum or paddle",
      cells: [
        "Drum dryer; steam-tube rotary dryer; paddle and disc dryers with a gas sweep",
        "Vacuum tray (shelf) dryer; double-cone tumble dryer; vacuum paddle dryer; agitated filter-dryer; freeze dryer (below 0.61 kPa, ice sublimes)",
        "Fluidised bed in steam with immersed heating tubes",
      ] },
    { id: "radiant", title: "Radiation or dielectric field",
      conditions: "infrared emitters, or a microwave (2 450 MHz) or radio-frequency field absorbed in the wet solid",
      cells: [
        "Infrared band dryers for coatings and webs; microwave and radio-frequency dryers with an air sweep",
        "Microwave-vacuum dryers; radiant shelves of freeze dryers",
        "Uncommon",
      ] },
  ],
} as const;

function DryerMatrixFigure(): JSX.Element {
  const M = DRYER_MATRIX;
  return (
    <Box px="sm" py={8} style={CARD} data-card="dryer-matrix" data-figure-bench="">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-dryer-matrix="" style={{ minWidth: 640 }}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th style={{ width: "19%" }}>
                <Text size="xs" fw={700}>Vapour destination →</Text>
                <Text size="xs" fw={700}>Heat supply ↓</Text>
              </Table.Th>
              {M.destinations.map((d) => (
                <Table.Th key={d.id} style={{ width: "27%", verticalAlign: "top" }} data-destination={d.id}>
                  <Text size="xs" fw={700}>{d.title}</Text>
                  <DestinationSketch kind={d.id} />
                  <Text size="xs" fw={400}>{d.conditions}</Text>
                  <Text size="xs" fw={400} ff="monospace" mt={2}>{d.balance}</Text>
                </Table.Th>
              ))}
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {M.supplies.map((s) => (
              <Table.Tr key={s.id} data-supply={s.id}>
                <Table.Th style={{ verticalAlign: "top" }}>
                  <Text size="xs" fw={700}>{s.title}</Text>
                  <Text size="xs" fw={400}>{s.conditions}</Text>
                </Table.Th>
                {s.cells.map((c, i) => <Table.Td key={i} style={{ verticalAlign: "top" }}>{c}</Table.Td>)}
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        Dryers by heat supply (rows) and vapour destination (columns).  Each column head gives the operating
        pressure, the temperature of the solid while it holds free water, and the water balance of that
        destination, with m_s in kg of dry solid per s, X in kg of water per kg of dry solid, G in kg of dry gas
        per s and Y in kg of vapour per kg of dry gas.  Temperatures in the vacuum column are the saturation
        temperatures of water at 1 and 30 kPa; 0.61 kPa is its triple-point pressure.
      </Text>
      <OriginMark of={["reference", "page"]}
        note="rows after the handbooks' division into direct, indirect and radiant or dielectric dryers; the placing of dryer types in the cells is the page's" />
    </Box>
  );
}

// ---- the worked example: one solid by two routes ------------------------------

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

function ConvectiveRoute({ f, busy, err }: { f: ConvectiveFacts; busy: boolean; err: string | null }): JSX.Element {
  const h = heaterDuty(f);
  return (
    <Box p="xs" style={CARD} data-card="route-convective">
      <Title order={5}>Route 1. Direct dryer, vapour into hot air (engine run)</Title>
      <Text size="sm" mt={4}>
        Wet sucrose and hot air enter one adiabatic dryer; the dried solid and the humid exhaust leave at one
        temperature, which the engine finds from the enthalpy balance.  The case is run as shipped.
      </Text>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the dryer</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={liveRun(busy, `conv:${f.waterRemoved ?? "-"}`)}
        note="moisture contents, water removed, product flow, temperatures and enthalpy flows are kpis and stream rows of the run" />
      <OriginMark of="page"
        arithmetic="m_s = product flow / (1 + X_out); G and Y of a gas stream = its molar flow split by its mole fractions and weighed by the molar masses of water, N2, O2 and Ar; the two sides of the water balance; the sum of the four enthalpy flows"
        note="the dry-solid flow, the dry-gas flow, the humidity ratios and the two balance sides are the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-convective-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="moisture content of the feed, X_in" value={g4(f.X_in)} unit="kg water / kg dry solid" by="engine" />
            <Row what="moisture content of the product, X_out" value={g3(f.X_out)} unit="kg water / kg dry solid" by="engine" />
            <Row what="equilibrium moisture content at the water activity of the hot air" value={g3(f.X_eq)} unit="kg water / kg dry solid" by="engine" />
            <Row what="product flow (dry solid and its moisture)" value={g4(f.productFlow)} unit="kg/s" by="engine" />
            <Row what="dry solid, m_s" value={g4(f.m_s)} unit="kg dry solid/s" by="page" />
            <Row what="water removed, reported by the unit" value={g4(f.waterRemoved)} unit="kg/s" by="engine" />
            <Row what="solid side, m_s (X_in − X_out)" value={g4(f.solidSide)} unit="kg/s" by="page" />
            <Row what="dry air, G" value={g4(f.gasIn.G)} unit="kg dry air/s" by="page" />
            <Row what="humidity ratio of the hot air, Y_in" value={g3(f.gasIn.Y)} unit="kg vapour / kg dry air" by="page" />
            <Row what="humidity ratio of the exhaust, Y_out" value={g3(f.gasOut.Y)} unit="kg vapour / kg dry air" by="page" />
            <Row what="gas side, G (Y_out − Y_in)" value={g4(f.gasSideWater)} unit="kg/s" by="page" />
            <Row what="temperature of the wet feed" value={g4(f.T_feed)} unit="K" by="engine" />
            <Row what="temperature of the hot air" value={g4(f.gasIn.T)} unit="K" by="engine" />
            <Row what="outlet temperature of solid and exhaust" value={g4(f.T_out)} unit="K" by="engine" />
            <Row what="wet-bulb temperature of the hot air" value={g4(f.T_wb)} unit="K" by="engine" />
            <Row what="enthalpy flows in less enthalpy flows out" value={g3(f.enthalpyResidual)} unit="kW" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The three water rows agree: the unit's own figure, the solid side and the gas side are one balance
        read three ways.  The enthalpy flows of the two feeds equal those of the two products, with no duty
        across the casing: the heat that evaporates the water is the sensible heat the air loses between its
        inlet and the outlet temperature.
      </Text>
      <OriginMark of={["page", "assumption"]}
        assumed={<>ambient temperature {g4(DECLARED.T0)} K; heat capacities {DECLARED.cAir} kJ/(kg K) for dry air
          and {DECLARED.cVapour} kJ/(kg K) for water vapour, constant</>}
        arithmetic="Q_h = G (c_g + Y_in c_v)(T_in − T_0); specific heat consumption = Q_h / water removed"
        note="the case declares hot air and no heater; the heater duty is the page's balance on the engine's air stream" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-heater-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="humid heat of the air, c_H" value={g4(h?.cH)} unit="kJ/(kg dry air K)" by="page" />
            <Row what={`heater duty from ${g4(DECLARED.T0)} K, Q_h`} value={g4(h?.Q)} unit="kW" by="page" />
            <Row what="specific heat consumption" value={g4(h?.perKg)} unit="kJ / kg water" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

function ContactRouteCard({ f }: { f: ConvectiveFacts }): JSX.Element {
  const c = contactRoute(f);
  const h = heaterDuty(f);
  return (
    <Box p="xs" style={CARD} data-card="route-contact">
      <Title order={5}>Route 2. Contact dryer under vacuum, vapour into a condenser (balance of the page)</Title>
      <Text size="sm" mt={4} data-no-engine-unit="">
        The same dry solid, between the same two moisture contents and from the same feed temperature, in a
        chamber at {DECLARED.P} kPa heated through its wall.  Choupo has no contact dryer and no vacuum dryer
        among its units: the numbers below are computed by the page and no engine run stands behind them.
      </Text>
      <OriginMark of={["page", "assumption"]}
        assumed={<>chamber at {DECLARED.P} kPa; water saturated there at {DECLARED.Tsat} K with a latent heat
          of {DECLARED.lambda} kJ/kg; {DECLARED.cWater} kJ/(kg K) for liquid water and {DECLARED.cSolid} kJ/(kg K)
          for dry sucrose; free water, product leaving at the saturation temperature, no loss from the casing</>}
        arithmetic="condensate = m_s (X_in − X_out); |Q_c| = condensate × λ; Q = |Q_c| + m_s (c_s + X_in c_w)(T_sat − T_feed)"
        note="m_s, X_in, X_out and the feed temperature are those of Route 1; every heat is the page's balance" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-contact-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="condensate (water removed)" value={g4(c?.m_w)} unit="kg/s" by="page" />
            <Row what="temperature of the wet solid, T_sat at the chamber pressure" value={g4(DECLARED.Tsat)} unit="K" by="assumption" />
            <Row what="condenser duty, |Q_c|" value={g4(c?.latent)} unit="kW" by="page" />
            <Row what="sensible heat of the wet feed to T_sat" value={g3(c?.sensible)} unit="kW" by="page" />
            <Row what="heat through the wall, Q" value={g4(c?.Q)} unit="kW" by="page" />
            <Row what="specific heat consumption" value={g4(c?.perKg)} unit="kJ / kg water" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      {c && h ? (
        <Text size="sm" data-routes-compared="">
          Both routes remove {g4(c.m_w)} kg/s of water.  The direct dryer takes {g4(h.perKg)} kJ per kg of
          water at its heater and the contact dryer {g4(c.perKg)} kJ per kg at its wall, a ratio
          of {g3(h.perKg / c.perKg)}.  The difference leaves the direct dryer as the sensible heat of the
          exhaust above ambient temperature.  The contact dryer holds the wet solid at {g4(DECLARED.Tsat)} K
          and needs a condenser of {g4(c.latent)} kW and a vacuum pump; its size follows from the heat-transfer
          coefficient at the wall, which this balance does not contain.
        </Text>
      ) : (
        <Text size="sm" c="dimmed" data-routes-pending="">
          The comparison of the two routes is written here when the engine run of Route 1 has ended.
        </Text>
      )}
    </Box>
  );
}

// ---- the problems: statement, then the worked solution, apart and folded -----

const f0 = (v: number): string => v.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const f1 = (v: number): string => v.toFixed(1);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const B = BALANCE_PROBLEM;
  const w = solveWater(), a = solveAir(), v = solveVacuum(), s = solveSteam();
  return {
    1: {
      lines: [
        `X_in = ${B.wIn} / (1 − ${B.wIn}) = ${g4(w.Xin)} and X_out = ${B.wOut} / (1 − ${B.wOut}) = ${g4(w.Xout)} kg water / kg dry solid.`,
        `m_s = ${B.feed} × (1 − ${B.wIn}) = ${f0(w.ms)} kg dry solid/h.`,
        `m_w = ${f0(w.ms)} × (${g4(w.Xin)} − ${g4(w.Xout)}) = ${f1(w.mw)} kg water/h.`,
        `Product = ${B.feed} − ${f1(w.mw)} = ${f1(w.product)} kg/h; check: ${f1(w.product)} × (1 − ${B.wOut}) = ${f0(w.product * (1 - B.wOut))} kg dry solid/h.`,
      ],
      error: `Subtracting the wet-basis fractions, ${B.feed} × (${B.wIn} − ${B.wOut}) = ${f0(w.wrong)} kg/h, is wrong: `
        + `${B.wOut * 100} % refers to the product, not to the ${B.feed} kg/h of feed.`,
    },
    2: {
      lines: [
        `G = m_w / (Y_out − Y_in) = ${f1(w.mw)} / (${B.Yout} − ${B.Yin}) = ${f0(a.G)} kg dry air/h.`,
        `c_H = ${DECLARED.cAir} + ${B.Yin} × ${DECLARED.cVapour} = ${g4(a.cH)} kJ/(kg dry air K).`,
        `Q_h = ${f0(a.G)} × ${g4(a.cH)} × (${B.Tin} − ${B.T0}) / 3600 = ${f1(a.Q)} kW.`,
        `Specific heat consumption = ${f1(a.Q)} × 3600 / ${f1(w.mw)} = ${f0(a.perKg)} kJ per kg of water.`,
      ],
      error: "Dividing the water by Y_out alone ignores the vapour the air brings in; dividing by the flow of "
        + "humid air in place of dry air mixes two bases.",
    },
    3: {
      lines: [
        `Latent heat: ${f1(w.mw)} × ${B.lambda} / 3600 = ${f1(v.latent)} kW.`,
        `Sensible heat of the wet feed: ${f0(w.ms)} × (${B.cs} + ${g4(w.Xin)} × ${DECLARED.cWater}) × (${B.Tsat} − ${B.Tfeed}) / 3600 = ${f1(v.sensible)} kW.`,
        `Heat through the wall = ${f1(v.latent)} + ${f1(v.sensible)} = ${f1(v.Q)} kW.`,
        `Condensate = ${f1(v.condensate)} kg/h; condenser duty = ${f1(v.Qc)} kW.`,
        `Specific heat consumption = ${f0(v.perKg)} kJ per kg of water, against ${f0(a.perKg)} in Problem 2: a ratio of ${g3(a.perKg / v.perKg)}.`,
      ],
      error: "Using the latent heat at 100 °C in place of the value at the chamber pressure, or heating only "
        + "the dry solid and forgetting the water it carries, each shifts the wall heat by a few per cent.",
    },
    4: {
      lines: [
        `Steam purged = water removed = ${f1(s.purge)} kg/h.`,
        `Heat to the solid: (${f1(w.mw)} × ${B.lambdaSteam} + ${f0(w.ms)} × (${B.cs} + ${g4(w.Xin)} × ${DECLARED.cWater}) × (${B.TsatSteam} − ${B.Tfeed})) / 3600 = ${f1(s.floor)} kW.`,
        `Superheating the evaporated water to ${B.TsOut} °C: ${f1(w.mw)} × ${B.cv} × (${B.TsOut} − ${B.TsatSteam}) / 3600 = ${f1(s.superheat)} kW.`,
        `S = (${f1(s.floor)} + ${f1(s.superheat)}) × 3600 / (${B.cv} × (${B.TsIn} − ${B.TsOut})) = ${f0(s.S)} kg steam/h, ${f1(s.perKgWater)} kg per kg of water.`,
        `Condensing the purge at 100 °C releases ${f1(s.purge)} × ${B.lambdaSteam} / 3600 = ${f1(s.recovered)} kW.`,
      ],
      error: "The steam circulated is not the steam consumed: only the purge leaves the loop, and its latent "
        + "heat is available to another duty.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed="the states of the four problems and the property values given in each statement"
        arithmetic="the balances of the sections above, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {BALANCE_PROBLEMS.map((p) => (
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

// ---- the chapter ---------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function balanceBlocks(parts: {
  figure: React.ReactNode; convective: React.ReactNode; contact: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: BALANCE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("water", 1),
    section("heat", 2),
    section("two-choices", 3, bench(parts.figure)),
    section("carrier-gas", 4),
    section("condenser", 5),
    section("steam", 6),
    section("example", 7, bench(parts.convective), bench(parts.contact)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export function DryingBalanceTool({ result }: { result?: RunResult | null } = {}): JSX.Element {
  const run = useMethodRun(result === undefined ? BALANCE_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const f = convectiveFacts(result === undefined ? run.result : result);
  const busy = result === undefined && run.busy;

  const doc: LessonDoc = {
    form: "handbook",
    title: "Moisture and heat balances of a dryer",
    question: BALANCE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Wet sucrose dried in hot air from X = {g3(f.X_in)} to {g3(f.X_out)} kg/kg dry solid: {g4(f.waterRemoved)} kg/s
          of water removed from {g4(f.m_s)} kg/s of dry solid.
        </Text>
        <OriginMark of={["engine", "page"]} run={liveRun(busy, `open:${f.waterRemoved ?? "-"}`)}
          arithmetic="dry solid = product flow / (1 + X_out)" />
      </Group>
    ),
    steps: BALANCE_STEPS,
    quiz: [],
    limits: BALANCE_LIMITS,
    blocks: balanceBlocks({
      figure: <DryerMatrixFigure />,
      convective: (
        <Stack gap="sm">
          <DryerFlowsFigure f={f} mark={<><OriginMark of="engine" run={liveRun(busy, `flows:${f.waterRemoved ?? "-"}`)} note="the streams and the moisture contents of the run" />
            <OriginMark of="page" arithmetic="water in and out = m_s X; vapor in and out = G Y; dry air per kilogram of water = G / water removed" /></>} />
          <ConvectiveRoute f={f} busy={busy} err={result === undefined ? run.err : null} />
        </Stack>
      ),
      contact: (
        <Stack gap="sm">
          <ContactRouteCard f={f} />
          <HeatPerWaterFigure f={f} mark={<OriginMark of={["page", "assumption"]} assumed="the constants of the heater and of the contact dryer named in the two cards"
            arithmetic="heat per kilogram = Q_h / water removed for the direct dryer; Q / condensate for the contact dryer, latent and sensible apart" />} />
        </Stack>
      ),
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="drying-balance" doc={doc} />;
}
