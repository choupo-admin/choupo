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
  AdsorptionOperationTool -- the chapter "Adsorption as an operation: a fluid,
  a solid and a capacity", the FIRST chapter of the Adsorption family (tool id
  `adsorption-operation`; BACKLOG C674), in the handbook form
  (lessonDocument.tsx).

  THE TASK, in one sentence: given a fluid with a solute, a porous solid and
  a boundary, write the solute balance, say what the capacity (the isotherm,
  its kinds, several solutes), the contact (stirred tank, fixed bed), the rate
  and the regeneration decide -- before any one method.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  Two live runs of choupoBatch:
  the closed vessel batch11_adsorber_henry (the balance line against the
  isotherm) and the glass bed batch31_glass_bed_packings (the stoichiometric
  time, the capacity used and the shares of the resistances).  The line, its
  intersection with the isotherm, the stoichiometric time evaluated on engine
  numbers and the four problems are arithmetic of the page, each under a mark
  that says so.  The case inputs are marked as inputs.
\*---------------------------------------------------------------------------*/

import { Box, Group, Loader, Stack, Table, Text, Title } from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import type { RunResult } from "../../adapters/SolverAdapter.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { niceTicks } from "./axisTicks.js";
import { OriginMark } from "./origin.js";
import type { EngineRun } from "./originKinds.js";
import {
  ADSOP_LIMITS, ADSOP_OPENING, ADSOP_PROBLEM, ADSOP_PROBLEMS, ADSOP_STEPS,
} from "./adsorptionOperationLesson.js";
import {
  BED_INPUTS, BED_WITNESS, TANK_INPUTS, TANK_WITNESS, bedFacts, solveBed, solveDose, solveSwing, solveUnused,
  tankFacts, type BedFacts, type TankFacts,
} from "./adsorptionOperationFacts.js";

export const ADSOP_THEORY_LABEL = "sec:adsorption-operation";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly DictOverride[] = [];

const live = (c: string, busy: boolean, key: string): EngineRun => ({ mode: "live", case: c, busy, runKey: key });

// ---- the first figure: fluid, solid and boundary ------------------------------------

export function AdsorptionSystemFigure(): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 10, fill: ink } as const;
  return (
    <Box px="sm" py={8} style={CARD} data-card="adsop-system" data-figure-bench="">
      <svg viewBox="0 0 360 230" width="100%" style={{ maxWidth: 440, display: "block", margin: "0 auto" }}
        role="img" aria-label="A fluid with a solute enters a boundary that encloses a porous solid and leaves with less solute; the solid holds the difference">
        <defs>
          <marker id="adsop-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill={ink} />
          </marker>
        </defs>
        <rect x={100} y={25} width={160} height={160} fill="none" stroke={ink} strokeWidth={1} strokeDasharray="5 3" />
        <rect x={130} y={55} width={100} height={100} fill="none" stroke={ink} strokeWidth={1.5} />
        {[0, 1, 2, 3, 4].map((i) => [0, 1, 2, 3, 4].map((j) => (
          <circle key={`${i}-${j}`} cx={145 + i * 17} cy={70 + j * 20} r={5} fill="none" stroke={ink} strokeWidth={0.8} />
        )))}
        <line x1={14} y1={105} x2={130} y2={105} stroke={ink} strokeWidth={1.3} markerEnd="url(#adsop-arrow)" />
        <line x1={230} y1={105} x2={346} y2={105} stroke={ink} strokeWidth={1.3} markerEnd="url(#adsop-arrow)" />
        <text x={14} y={91} {...t}>fluid in</text>
        <text x={14} y={122} {...t}>c_0</text>
        <text x={346} y={91} textAnchor="end" {...t}>fluid out</text>
        <text x={346} y={122} textAnchor="end" {...t}>c</text>
        <text x={180} y={174} textAnchor="middle" {...t}>porous solid, q (mol/kg)</text>
        <text x={180} y={211} textAnchor="middle" {...t}>boundary of the solute balance</text>
      </svg>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        The system of every adsorption equipment: a fluid with its solute at the concentration c, a porous solid
        that holds the solute at the loading q, and the boundary of the balance (dashed).  What the fluid
        loses between the entry and the exit the solid gains.  For a closed vessel, c_0 and c are the concentrations at the
        start and at the end; for a bed they are the concentrations of the feed and of the fluid leaving.
      </Text>
      <OriginMark of="page" note="a schematic of the balance; it carries no number of the engine" />
    </Box>
  );
}

// ---- the kinds of isotherm ------------------------------------------------------------

/** The isotherms, as data: a test reads the names, forms and sources. */
export const ISOTHERM_KINDS = [
  { id: "henry", name: "Henry (linear)", form: "q = K c", use: "dilute limit of the Langmuir, BET and Toth forms; trace solute", source: "the limit of the forms named", engine: "read by the engine's adsorbent records" },
  { id: "langmuir", name: "Langmuir", form: "q = q_max K c / (1 + K c)", use: "uniform surface, one layer, saturation; the standard form for gases on zeolites and carbons", source: "Langmuir 1918", engine: "read by the engine's adsorbent records; extended to mixtures in the bed" },
  { id: "freundlich", name: "Freundlich", form: "q = K_F c^(1/n)", use: "a middle range of concentration, no saturation; dilute liquids on carbon", source: "Freundlich 1907", engine: "fitted on the page of the Isotherm chapter" },
  { id: "bet", name: "BET", form: "q = q_m C x / ((1 - x)(1 - x + C x)), x = p / p_sat", use: "several layers on a surface, near saturation; the surface area from nitrogen at 77 K", source: "Brunauer, Emmett and Teller 1938", engine: "not read by the engine" },
  { id: "sips", name: "Sips (Langmuir-Freundlich)", form: "q = q_max (K c)^(1/n) / (1 + (K c)^(1/n))", use: "a surface that is not uniform and still saturates; zeolites and carbons over a wide range", source: "Sips 1948", engine: "not read by the engine" },
  { id: "toth", name: "Toth", form: "q = q_max c / (b + c^t)^(1/t)", use: "the same cases as Sips, with the right behaviour at low concentration", source: "Ruthven 1984 (the primary paper not verified)", engine: "not read by the engine" },
  { id: "dubinin", name: "Dubinin-Radushkevich and Astakhov", form: "q = q_0 exp(-(A/E)^n), A = R T ln(p_sat / p)", use: "filling of micropores by volume; activated carbons and some zeolites; n = 2 is Dubinin-Radushkevich", source: "Ruthven 1984 (the primary papers not verified)", engine: "not read by the engine" },
] as const;

function IsothermKindsFigure(): JSX.Element {
  return (
    <Box px="sm" py={8} style={CARD} data-card="adsop-isotherms" data-figure-bench="">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-isotherm-kinds="" style={{ minWidth: 760 }}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th style={{ width: "14%" }}>Isotherm</Table.Th><Table.Th style={{ width: "22%" }}>Form</Table.Th>
              <Table.Th style={{ width: "30%" }}>Used for</Table.Th><Table.Th style={{ width: "16%" }}>Source</Table.Th>
              <Table.Th style={{ width: "18%" }}>In the engine</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {ISOTHERM_KINDS.map((k) => (
              <Table.Tr key={k.id} data-isotherm={k.id}>
                <Table.Th style={{ verticalAlign: "top" }}>{k.name}</Table.Th>
                <Table.Td style={{ verticalAlign: "top", fontFamily: "monospace" }}>{k.form}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{k.use}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{k.source}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{k.engine}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        The kinds of isotherm.  q is the loading, c the concentration (the partial pressure p for a gas), q_max
        the saturation loading, K, K_F, b, t, n, C and E parameters regressed on measured points.  At low
        concentration the forms of Langmuir, BET and Toth reduce to the linear one, those of Freundlich and
        Sips to a power law, and the Dubinin forms to neither.
      </Text>
      <OriginMark of={["reference", "page"]}
        note="the forms and their uses are those of the textbooks and papers in the list below; which of them the engine reads is the page's reading of the engine's adsorbent records" />
    </Box>
  );
}

// ---- small chart helper --------------------------------------------------------------

interface Series { pts: readonly (readonly [number, number])[]; color: string; dash?: string; dots?: boolean; label: string }

function Chart({ series, xLabel, yLabel, xMax, yMax, marks, aria }: {
  series: readonly Series[]; xLabel: string; yLabel: string; xMax: number; yMax: number;
  marks?: readonly { x?: number; y?: number; label: string }[]; aria: string;
}): JSX.Element {
  const W = 420, H = 250, ml = 52, mr = 14, mt = 14, mb = 40;
  const X = (v: number): number => ml + (v / xMax) * (W - ml - mr);
  const Y = (v: number): number => H - mb - (v / yMax) * (H - mt - mb);
  const xTicks = niceTicks(0, xMax), yTicks = niceTicks(0, yMax);
  const t = { fontSize: 10, fill: "currentColor" } as const;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 520, display: "block", margin: "0 auto" }} role="img" aria-label={aria}>
      <line x1={ml} y1={H - mb} x2={W - mr} y2={H - mb} stroke="currentColor" strokeWidth={1} />
      <line x1={ml} y1={mt} x2={ml} y2={H - mb} stroke="currentColor" strokeWidth={1} />
      {xTicks.map((v) => (
        <text key={`x${v}`} x={X(v)} y={H - mb + 13} textAnchor="middle" {...t}>{v}</text>
      ))}
      {yTicks.map((v) => (
        <text key={`y${v}`} x={ml - 5} y={Y(v) + 3} textAnchor="end" {...t}>{v}</text>
      ))}
      <text x={(ml + W - mr) / 2} y={H - 6} textAnchor="middle" {...t}>{xLabel}</text>
      <text x={12} y={(mt + H - mb) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(mt + H - mb) / 2})`} {...t}>{yLabel}</text>
      {marks?.map((m) => m.x !== undefined ? (
        <g key={m.label}>
          <line x1={X(m.x)} y1={mt} x2={X(m.x)} y2={H - mb} stroke="currentColor" strokeWidth={0.8} strokeDasharray="3 3" />
          <text x={X(m.x) + 3} y={mt + 9} {...t}>{m.label}</text>
        </g>
      ) : null)}
      {series.map((s) => (
        <g key={s.label} data-series={s.label}>
          {!s.dots && (
            <polyline fill="none" stroke={s.color} strokeWidth={1.6} strokeDasharray={s.dash}
              points={s.pts.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(" ")} />
          )}
          {s.dots && s.pts.map(([x, y], i) => <circle key={i} cx={X(x)} cy={Y(y)} r={3} fill={s.color} />)}
        </g>
      ))}
    </svg>
  );
}

const C_ENGINE = "var(--mantine-color-teal-6)";
const C_PAGE = "var(--mantine-color-violet-6)";
const C_ISO = "var(--mantine-color-orange-6)";

// ---- the worked example 1: the closed vessel ---------------------------------------------

const HEAD = (
  <Table.Thead><Table.Tr>
    <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>origin</Table.Th>
  </Table.Tr></Table.Thead>
);
function Row({ what, value, unit, by }: { what: string; value: string; unit: string; by: string }): JSX.Element {
  return (
    <Table.Tr data-number-of={by}>
      <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{value}</Table.Td>
      <Table.Td>{unit}</Table.Td><Table.Td>{by}</Table.Td>
    </Table.Tr>
  );
}

function TankCard({ f, busy, err }: { f: TankFacts | null; busy: boolean; err: string | null }): JSX.Element {
  const pMax = f ? Math.ceil(f.p0 * 10) / 10 : 1, qMax = f ? Math.ceil(TANK_INPUTS.n0 / TANK_INPUTS.m * 10) / 10 : 1;
  return (
    <Box p="xs" style={CARD} data-card="adsop-tank">
      <Title order={5}>Figure 2. A closed vessel: the line of the balance and the isotherm (engine run)</Title>
      <Text size="sm" mt={4}>
        One mole of carbon dioxide in a headspace of {TANK_INPUTS.V} m3 over {TANK_INPUTS.m} kg of a sorbent whose
        isotherm is linear, q = H p with H = {TANK_INPUTS.H} mol/(kg bar), a teaching record.  The engine integrates
        the uptake in time; the page draws the balance of the first section on the engine's rows.
      </Text>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the vessel</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={live(TANK_WITNESS, busy, `tank:${f?.qFinal ?? "-"}`)}
        note="the amount in the gas, the loading, the pressures and the time of every row are the run's" />
      <OriginMark of="page"
        arithmetic="the line q = (n0 - (n0 / p0) p) / m through the engine's first row; the isotherm q = H p; their crossing p = n0 / (m H + n0 / p0)"
        note="the line, its crossing with the isotherm and the residuals are the page's arithmetic on engine numbers" />
      <OriginMark of="assumption" assumed="n0, V, m and H of the case, held to its dictionaries by a test"
        note="inputs of the case, not results" />
      {f ? (
        <>
          <Chart aria="Loading against partial pressure: the balance line falls from the initial state, the isotherm rises from the origin, the engine's rows lie on the line and the two meet near the last row"
            xLabel="partial pressure of CO2 (bar)" yLabel="loading q (mol/kg)" xMax={pMax} yMax={qMax}
            series={[
              { label: "isotherm", color: C_ISO, pts: [[0, 0], [pMax, TANK_INPUTS.H * pMax]] },
              { label: "balance line", color: C_PAGE, dash: "5 3", pts: [[0, TANK_INPUTS.n0 / TANK_INPUTS.m], [f.p0, 0]] },
              { label: "engine rows", color: C_ENGINE, dots: true, pts: f.rows.map((r) => [r.p, r.q] as const) },
            ]}
            marks={[{ x: f.pInf, label: "end of the contact" }]} />
          <Text size="xs" c="dimmed" data-figure-caption="">
            Loading against the partial pressure of the solute.  The solid line is the isotherm, the dashed line the
            balance of the first section, and the dots the engine's rows from t = 0 (at the pressure of the initial
            state, loading zero) to t = {g3(f.tEnd)} s.  The dots lie on the balance line and move along it to meet the isotherm.
          </Text>
          <Box style={SCROLL}>
            <Table withTableBorder withColumnBorders fz="xs" data-tank-table="">
              {HEAD}
              <Table.Tbody>
                <Row what="pressure of the initial state, p_0" value={g4(f.p0)} unit="bar" by="engine" />
                <Row what="amount in the gas at the end" value={g4(f.nFinal)} unit="mol" by="engine" />
                <Row what="loading at the end, q" value={g4(f.qFinal)} unit="mol/kg" by="engine" />
                <Row what="loading from the balance, (n_0 - n) / m" value={g4(f.qFromBalance)} unit="mol/kg" by="page" />
                <Row what="largest departure of an engine row from the line" value={g3(f.worstLineResidual)} unit="-" by="page" />
                <Row what="end of the contact: pressure where the line meets the isotherm" value={g4(f.pInf)} unit="bar" by="page" />
                <Row what="end of the contact: loading" value={g4(f.qInf)} unit="mol/kg" by="page" />
                <Row what="loading at the end of the run over that of the contact" value={g4(f.approach)} unit="-" by="page" />
              </Table.Tbody>
            </Table>
          </Box>
          <Text size="sm" data-tank-read="">
            The loading the engine reports, {g4(f.qFinal)} mol/kg, is the balance of the first section on the gas
            that is left, {g4(f.qFromBalance)} mol/kg, and every row lies on the line.  The run ends at {g4(100 * f.approach)} % of
            the way to the crossing, {g4(f.qInf)} mol/kg: the vessel has not quite reached equilibrium at {g3(f.tEnd)} s,
            and the line, which is a balance, says where it will stop.
          </Text>
        </>
      ) : (
        <Text size="sm" c="dimmed" data-tank-pending="">The line and its crossing with the isotherm are drawn when the engine run has ended.</Text>
      )}
    </Box>
  );
}

// ---- the worked example 2: the fixed bed -----------------------------------------------

function BedCard({ f, busy, err }: { f: BedFacts | null; busy: boolean; err: string | null }): JSX.Element {
  const tMax = f ? Math.ceil(f.curve.t[f.curve.t.length - 1]! / 500) * 500 : 1;
  return (
    <Box p="xs" style={CARD} data-card="adsop-bed">
      <Title order={5}>Figure 3. A fixed bed: breakthrough, stoichiometric time and unused bed (engine run)</Title>
      <Text size="sm" mt={4}>
        A gas of 15 % carbon dioxide in nitrogen passes down {BED_INPUTS.L} m of 13X zeolite beads at {BED_INPUTS.u} m/s,
        at 298 K and 1 bar.  The engine integrates the bed, with the isotherm, the film and pore resistances and the
        pressure drop; the case is run as shipped.
      </Text>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the bed</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={live(BED_WITNESS, busy, `bed:${f?.tSt ?? "-"}`)}
        note="the outlet curve, the breakthrough and stoichiometric times, the retention factor, the pressure drop and the shares of the resistances are the run's" />
      <OriginMark of="page"
        arithmetic="R = eps + rho_b q / c_f with q the engine's mean loading at the end of the run; t_st = (L / u) R; capacity used = t_b / t_st; L_UB = L (1 - t_b / t_st)"
        note="the check of the stoichiometric time, the capacity used and the length of unused bed are the page's arithmetic on engine numbers" />
      <OriginMark of="assumption" assumed="L, u, eps and rho_b of the case, held to its dictionaries by a test"
        note="inputs of the case, not results" />
      {f ? (
        <>
          <Chart aria="Outlet concentration over the feed concentration against time: zero until near the breakthrough time, rising to one; vertical marks at the breakthrough time and at the stoichiometric time"
            xLabel="time (s)" yLabel="c / c_feed at the outlet" xMax={tMax} yMax={1}
            series={[{ label: "outlet", color: C_ENGINE, pts: f.curve.t.map((t, i) => [t, Math.min(1, f.curve.r[i]!)] as const) }]}
            marks={[{ x: f.tB, label: "t_b" }, { x: f.tSt, label: "t_st" }]} />
          <Text size="xs" c="dimmed" data-figure-caption="">
            The engine's outlet concentration over the feed's against time.  The mark t_b is the time at which the
            outlet reaches 5 % of the feed (the engine's breakthrough); t_st is the stoichiometric time of the
            ideally sharp front.  The area between the two marks and the curve is the capacity the width of the front leaves unused.
          </Text>
          <Box style={SCROLL}>
            <Table withTableBorder withColumnBorders fz="xs" data-bed-table="">
              {HEAD}
              <Table.Tbody>
                <Row what="breakthrough time, t_b (5 % of the feed)" value={g4(f.tB)} unit="s" by="engine" />
                <Row what="stoichiometric time, t_st" value={g4(f.tSt)} unit="s" by="engine" />
                <Row what="retention factor, R" value={g4(f.R)} unit="-" by="engine" />
                <Row what="mean loading at the end of the run, q" value={g4(f.qEnd)} unit="mol/kg" by="engine" />
                <Row what="concentration of the feed, c_f (outlet plateau over its ratio to the feed's)" value={g4(f.cFeed)} unit="mol/m3" by="page" />
                <Row what="R = eps + rho_b q / c_f" value={g4(f.RPage)} unit="-" by="page" />
                <Row what="t_st = (L / u) R" value={g4(f.tStPage)} unit="s" by="page" />
                <Row what="t_st of the page over the engine's, less one" value={g3(f.tStRelDiff)} unit="-" by="page" />
                <Row what="share of R that the voids carry" value={g3(f.voidShare)} unit="-" by="page" />
                <Row what="capacity used at breakthrough, t_b / t_st" value={g4(f.capacityUsed)} unit="-" by="page" />
                <Row what="length of unused bed, L (1 - t_b / t_st)" value={g4(f.lub)} unit="m" by="page" />
                <Row what="pressure drop of the bed" value={g4(f.dP)} unit="Pa" by="engine" />
              </Table.Tbody>
            </Table>
          </Box>
          <Text size="sm" data-bed-read="">
            The bed holds until {g4(f.tB)} s and would have held {g4(f.tSt)} s with a sharp front: it uses {g3(100 * f.capacityUsed)} % of
            its capacity at breakthrough and the unused length is {g3(f.lub)} m of {BED_INPUTS.L} m.  The stoichiometric
            time of the page, from the loading at the end of the run, is {g4(f.tStPage)} s, within {g3(100 * Math.abs(f.tStRelDiff))} % of
            the engine's {g4(f.tSt)} s.  The page does not close to the figure the engine prints: the engine takes the loading
            in equilibrium with the feed at the feed state, the page the mean loading of a bed that has a
            pressure drop of {g3(f.dP)} Pa from its inlet to its outlet, and the difference is of that order.  Almost all of R,{" "}
            {g3(100 * (1 - f.voidShare))} %, is the solid.
          </Text>
          <Text size="sm" mt={4} data-rates-read="">
            The front is wide, and the engine's series estimate says which resistance holds it: the film carries {g3(100 * f.shareFilm)} %
            of the resistance, the macropores {g3(100 * f.shareMacro)} % and the micropores of the crystal {g3(100 * f.shareMicro)} %,
            for a coefficient k_LDF of {g3(f.kLDF)} 1/s.
          </Text>
        </>
      ) : (
        <Text size="sm" c="dimmed" data-bed-pending="">The curve, the times and the shares are written here when the engine run has ended.</Text>
      )}
    </Box>
  );
}

// ---- gas and liquid, regeneration, the map ----------------------------------------------------

export const GAS_LIQUID = [
  { id: "description", what: "How the solute is stated", gas: "partial pressure, or a concentration from it, the pressure and the temperature", liquid: "a concentration in the liquid" },
  { id: "voids", what: "The fluid in the voids of a bed", gas: "a small part of the balance: the retention factor is almost all solid", liquid: "a large part of the balance: the voids hold much of the solute and count in the retention factor" },
  { id: "pressure", what: "What limits the velocity", gas: "the pressure drop of the bed, which changes the concentration along it", liquid: "the pressure drop is small; the contact time and the pore diffusion decide" },
  { id: "heat", what: "Heat of adsorption", gas: "warms the bed: the loading falls and the front is affected", liquid: "taken up by the liquid's heat capacity; a bed is nearly isothermal" },
  { id: "rate", what: "Which resistance often decides", gas: "the micropores of a crystal or the macropores of a bead", liquid: "the film and the macropores: diffusion in a liquid is slow" },
  { id: "regeneration", what: "How a bed is regenerated", gas: "pressure, heat or a purge gas", liquid: "heat, a solvent, a change of pH, or steam" },
] as const;

export const REGENERATION = [
  { id: "tsa", name: "Temperature swing (TSA)", how: "heat the bed; the loading in equilibrium falls and a hot purge carries the solute away", where: "dilute solute, strongly held; long cycle", engine: "cases batch21_tsa_hot_purge, batch23_tsa_cycles, batch24_tsa_until_css" },
  { id: "psa", name: "Pressure swing (PSA)", how: "adsorb at high pressure and desorb at low; a short cycle, with a purge and a pressurisation", where: "bulk separation of a gas, weakly held; Skarstrom's cycle", engine: "cases batch19_feed_switch_purge, batch24_blowdown_inert" },
  { id: "elution", name: "Elution, displacement", how: "pass a fluid in which the solute is more soluble, or a species held more strongly", where: "liquids and chromatography; where heat would harm the product", engine: "the chapter Chromatography" },
] as const;

export const FAMILY_MAP = [
  { id: "isotherm", tool: "adsorption-isotherms", chapter: "Isotherm", question: "What isotherm do my laboratory points give, and do the points separate one form from another?" },
  { id: "batch", tool: "batch-adsorption", chapter: "Batch", question: "How much adsorbent, in how many stages, and for how long, in a stirred tank?" },
  { id: "bed", tool: "breakthrough", chapter: "Bed", question: "When does a fixed bed break through, and how wide is the front?" },
  { id: "scaleup", tool: "lub-scaleup", chapter: "Scale-up", question: "What length and diameter does the plant bed need, from a laboratory curve?" },
  { id: "chromatography", tool: "chromatography", chapter: "Chromatography", question: "When does each solute leave an elution column, and are they resolved?" },
  { id: "selection", tool: "adsorbent-selection", chapter: "Selection", question: "Which class of adsorbent, and what is its working capacity and regeneration?" },
] as const;

function GasLiquidFigure(): JSX.Element {
  return (
    <Box px="sm" py={8} style={CARD} data-card="adsop-gas-liquid" data-figure-bench="">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-gas-liquid="" style={{ minWidth: 640 }}>
          <Table.Thead><Table.Tr><Table.Th>Question</Table.Th><Table.Th>Gas</Table.Th><Table.Th>Liquid</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {GAS_LIQUID.map((r) => (
              <Table.Tr key={r.id} data-row={r.id}>
                <Table.Th style={{ verticalAlign: "top" }}>{r.what}</Table.Th>
                <Table.Td style={{ verticalAlign: "top" }}>{r.gas}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{r.liquid}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        What changes between a gas and a liquid as the fluid.  The balances of the sections above are the same in both
        columns; the rows are what the equipment and the isotherm must account for.
      </Text>
      <OriginMark of="page" note="the usual division of the texts in the list below, stated in words; it carries no number" />
    </Box>
  );
}

function RegenerationFigure(): JSX.Element {
  return (
    <Box px="sm" py={8} style={CARD} data-card="adsop-regeneration" data-figure-bench="">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-regeneration="" style={{ minWidth: 640 }}>
          <Table.Thead><Table.Tr><Table.Th>Regeneration</Table.Th><Table.Th>How the loading is lowered</Table.Th><Table.Th>Where it is used</Table.Th><Table.Th>In the engine</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {REGENERATION.map((r) => (
              <Table.Tr key={r.id} data-regeneration-row={r.id}>
                <Table.Th style={{ verticalAlign: "top" }}>{r.name}</Table.Th>
                <Table.Td style={{ verticalAlign: "top" }}>{r.how}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{r.where}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{r.engine}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        The three ways of giving a bed its capacity back.  Each acts on the loading in equilibrium, and the working
        capacity of the cycle is the difference between the loading at the end of the adsorption step and at the
        end of the regeneration.
      </Text>
      <OriginMark of={["reference", "page"]} note="the division follows Ruthven and Yang and Skarstrom's cycle; the cases named are the engine's tutorials that run each" />
    </Box>
  );
}

function FamilyMapFigure(): JSX.Element {
  return (
    <Box px="sm" py={8} style={CARD} data-card="adsop-map" data-figure-bench="">
      <Table withTableBorder withColumnBorders fz="xs" data-family-map="">
        <Table.Thead><Table.Tr><Table.Th>Chapter</Table.Th><Table.Th>The question it answers</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {FAMILY_MAP.map((r) => (
            <Table.Tr key={r.id} data-chapter={r.tool}>
              <Table.Th style={{ verticalAlign: "top" }}>{r.chapter}</Table.Th>
              <Table.Td>{r.question}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">The chapters of the family and the question each answers.</Text>
      <OriginMark of="page" note="the map of the family, as the curricular tree lists it" />
    </Box>
  );
}

// ---- the problems -------------------------------------------------------------------------

const f1 = (v: number): string => v.toFixed(1);
const f2 = (v: number): string => v.toFixed(2);
const f0 = (v: number): string => v.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const B = ADSOP_PROBLEM;
  const d = solveDose(), b = solveBed(), u = solveUnused(), s = solveSwing();
  return {
    1: {
      lines: [
        `q at the end = K c = ${B.K} × ${B.cEnd} = ${g4(d.q)} mol/kg.`,
        `m = V (c_0 − c) / q = ${B.V} × (${B.c0} − ${B.cEnd}) / ${g4(d.q)} = ${g4(d.m)} kg.`,
        `Check: the powder holds ${g4(d.m * d.q)} mol and the liquid lost ${g4(B.V * (B.c0 - B.cEnd))} mol.`,
      ],
      error: `Using the whole initial concentration, V c_0 / q = ${g4(d.wrongM)} kg, takes the solute left in the liquid as `
        + `if it were also adsorbed: the balance is on the solute that left the liquid, c_0 − c, and the answer is ${f1(100 * (d.wrongM / d.m - 1))} % too high.`,
    },
    2: {
      lines: [
        `ρ_b q / c_f = ${B.rhoB} × ${B.qStar} / ${B.cFeed} = ${g4(b.solidTerm)}.`,
        `R = ε + ρ_b q / c_f = ${B.eps} + ${g4(b.solidTerm)} = ${g4(b.R)}.`,
        `t_st = (L / u) R = (${B.L} / ${B.u}) × ${g4(b.R)} = ${f0(b.tSt)} s, ${f2(b.tSt / 3600)} h.`,
        `The voids carry ${g3(100 * b.voidShare)} % of R.`,
      ],
      error: `Leaving the voids out gives ${f0(b.wrongT)} s, ${f1(100 * (1 - b.wrongT / b.tSt))} % too low here; the error matters for a liquid, `
        + "where the voids carry a large share, and hardly for a gas on a strong adsorbent.",
    },
    3: {
      lines: [
        `Capacity used = t_b / t_st = ${u.used}.`,
        `L_UB = L (1 − t_b / t_st) = ${B.L} × (1 − ${B.tbOverTst}) = ${g4(u.lub)} m.`,
        `The unused length does not change with the length of the bed for the same front: a bed that reaches breakthrough at ${f0(solveBed().tSt)} s has length L + L_UB = ${g4(u.Lneeded)} m.`,
      ],
      error: `Taking the unused length as ${B.tbOverTst} × L = ${g4(u.wrongLub)} m reads the fraction used as the fraction unused; the unused part is the complement.`,
    },
    4: {
      lines: [
        `Δq = q_ads − q_reg = ${B.qAds} − ${B.qReg} = ${g4(s.dq)} mol/kg.`,
        `t_feed ≈ L ρ_b Δq / (u c_f) = ${B.L} × ${B.rhoB} × ${g4(s.dq)} / (${B.u} × ${B.cFeed}) = ${f0(s.tFeed)} s.`,
        `A clean bed, with the same formula and Δq = ${B.qAds}: ${f0(s.tClean)} s; the cycle runs ${g3(100 * s.ratio)} % of that.`,
      ],
      error: `Using the saturation loading in place of the working capacity gives ${f0(s.wrongT)} s on the feed per cycle, ${f1(100 * (s.wrongT / s.tFeed - 1))} % too long: the bed never returns to zero.`,
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed="the states of the four problems and the isotherm given in the first statement"
        arithmetic="the balances of the sections above, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {ADSOP_PROBLEMS.map((p) => (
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

// ---- the chapter --------------------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function adsopBlocks(parts: {
  system: React.ReactNode; isotherms: React.ReactNode; tank: React.ReactNode; bed: React.ReactNode;
  gasLiquid: React.ReactNode; regeneration: React.ReactNode; map: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: ADSOP_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("system", 1, bench(parts.system)),
    section("capacity", 2),
    section("isotherm-kinds", 3, bench(parts.isotherms)),
    section("competition", 4),
    section("tank", 5, bench(parts.tank)),
    section("bed", 6, bench(parts.bed)),
    section("rates", 7),
    section("gas-liquid", 8, bench(parts.gasLiquid)),
    section("regeneration", 9, bench(parts.regeneration)),
    section("map", 10, bench(parts.map)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export interface AdsopRuns { bed: RunResult | null; tank: RunResult | null }

export function AdsorptionOperationTool({ runs }: { runs?: AdsopRuns } = {}): JSX.Element {
  const bedRun = useMethodRun(runs === undefined ? BED_WITNESS : null, NO_OVERRIDES, "", "choupoBatch");
  const tankRun = useMethodRun(runs === undefined ? TANK_WITNESS : null, NO_OVERRIDES, "", "choupoBatch");
  const bed = bedFacts(runs === undefined ? bedRun.result : runs.bed);
  const tank = tankFacts(runs === undefined ? tankRun.result : runs.tank);
  const bedBusy = runs === undefined && bedRun.busy, tankBusy = runs === undefined && tankRun.busy;

  const doc: LessonDoc = {
    form: "handbook",
    title: "Adsorption as an operation: a fluid, a solid and a capacity",
    question: ADSOP_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {bed
            ? <>A bed of 13X beads holds a gas of carbon dioxide for {g4(bed.tB)} s of the {g4(bed.tSt)} s that a sharp front
              would take: it uses {g3(100 * bed.capacityUsed)} % of its capacity at breakthrough, and {g3(bed.lub)} m of its {BED_INPUTS.L} m are unused.</>
            : <>The first example is a bed of 13X beads and a gas of carbon dioxide; its numbers are written when the engine run has ended.</>}
        </Text>
        <OriginMark of={["engine", "page"]} run={live(BED_WITNESS, bedBusy, `open:${bed?.tSt ?? "-"}`)}
          arithmetic="t_b / t_st and L (1 - t_b / t_st) on the engine's two times" />
      </Group>
    ),
    steps: ADSOP_STEPS,
    quiz: [],
    limits: ADSOP_LIMITS,
    blocks: adsopBlocks({
      system: <AdsorptionSystemFigure />,
      isotherms: <IsothermKindsFigure />,
      tank: <TankCard f={tank} busy={tankBusy} err={runs === undefined ? tankRun.err : null} />,
      bed: <BedCard f={bed} busy={bedBusy} err={runs === undefined ? bedRun.err : null} />,
      gasLiquid: <GasLiquidFigure />,
      regeneration: <RegenerationFigure />,
      map: <FamilyMapFigure />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="adsorption-operation" doc={doc} />;
}
