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
  ColumnSystemTool -- the chapter "The column as a system", the FIRST chapter
  of the Distillation family (tool id `column-system`; BACKLOG C674, the
  owner's criterion of 2026-12-10), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: given a column, state what crosses its boundary
  (feed, two products, two duties) and what the balances fix, before any
  stage is solved and before any chart is drawn.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The worked example is a live
  run of steady/distillation/column36_glass_pilot as shipped
  (columnSystemFacts.systemFacts): flows, compositions, duties and enthalpy
  flows are the engine's; every sum, every difference and the stage flows of
  Step 5 are the page's arithmetic on them, marked so.  The five problems are
  balances of the page on declared states, marked as assumptions.

  THE FIGURE is a schematic of the column as a system: the boundary, the
  streams and the two duties, each carrying its symbol and, once the run has
  ended, the number the engine printed.  It links on to the chapter "The
  glass column" for the same column seen from inside.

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
import { METHOD_TOOLS } from "./registry.js";
import {
  COLUMN_VARIANTS, SYSTEM_LIMITS, SYSTEM_OPENING, SYSTEM_PROBLEM, SYSTEM_PROBLEMS, SYSTEM_STEPS,
} from "./columnSystemLesson.js";
import {
  SYSTEM_WITNESS, solveCondenser, solveLines, solveProducts, solveReboiler, solveSpecification, systemFacts,
  type SystemFacts,
} from "./columnSystemFacts.js";

export const SYSTEM_THEORY_LABEL = "sec:column-system";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly DictOverride[] = [];

function liveRun(busy: boolean, key: string): EngineRun {
  return { mode: "live", case: SYSTEM_WITNESS, busy, runKey: key };
}

// ---- the figure: the column as a system ---------------------------------------------

/** The column as a system: boundary, streams and duties, with the engine's numbers once the run has ended. */
export function ColumnSystemFigure({ f }: { f: SystemFacts | null }): JSX.Element {
  const ink = "currentColor";
  const duty = "var(--mantine-color-orange-6)";
  const t = { fontSize: 11, fill: ink } as const;
  const tv = { fontSize: 10.5, fill: ink } as const;
  const v = (x: number | null | undefined, unit: string): string => `${g4(x)} ${unit}`;
  //  a symbol with a subscript, as SVG text: base, then the subscript lowered and smaller
  const sb = (base: string, sub: string, rest: string): JSX.Element => (
    <>{base}<tspan dy={3} fontSize={8.5}>{sub}</tspan><tspan dy={-3}>{rest}</tspan></>
  );
  const trays = [100, 125, 150, 175, 225, 250, 275, 300];
  const vap = f ? f.vapour.engine : null;
  return (
    <svg viewBox="0 0 820 440" width="100%" style={{ maxWidth: 820, display: "block" }} role="img"
      aria-label="A distillation column drawn as a system: a feed enters, a distillate leaves through the condenser and a bottoms through the reboiler, with the condenser duty out and the reboiler duty in, all inside one boundary">
      <defs>
        <marker id="cs-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" fill={ink} />
        </marker>
        <marker id="cs-arrow-duty" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
          <path d="M0,0 L7,3.5 L0,7 z" fill={duty} />
        </marker>
      </defs>
      <rect x={190} y={16} width={450} height={408} fill="none" stroke={ink} strokeWidth={1} strokeDasharray="6 4" />
      <text x={198} y={32} {...tv}>boundary of the system</text>
      {/* the shell and its stages */}
      <rect x={330} y={70} width={70} height={290} fill="none" stroke={ink} strokeWidth={1.6} />
      {trays.map((y) => <line key={y} x1={330} y1={y} x2={400} y2={y} stroke={ink} strokeWidth={0.8} />)}
      <text x={365} y={92} textAnchor="middle" {...tv}>stage 1</text>
      <text x={365} y={216} textAnchor="middle" {...tv}>feed stage</text>
      <text x={365} y={337} textAnchor="middle" {...tv}>stage N</text>
      {/* feed */}
      <line x1={20} y1={205} x2={328} y2={205} stroke={ink} strokeWidth={1.4} markerEnd="url(#cs-arrow)" />
      <text x={24} y={134} {...t} fontWeight={700}>Feed</text>
      <text x={24} y={149} {...tv}>F = {v(f?.F, "kmol/h")}</text>
      <text x={24} y={164} {...tv}>z = {g3(f?.z)} {f?.light ?? ""}</text>
      <text x={24} y={179} {...tv}>T = {v(f?.feedT, "K")}</text>
      <text x={24} y={194} {...tv}>q = {g4(f?.feedQ)}</text>
      {/* overhead vapour, condenser, reflux, distillate */}
      <polyline points="365,70 365,46 478,46" fill="none" stroke={ink} strokeWidth={1.4} markerEnd="url(#cs-arrow)" />
      <text x={372} y={38} {...tv}>{sb("V", "1", ` = ${v(vap, "kmol/h")}`)}</text>
      <rect x={480} y={30} width={80} height={70} fill="none" stroke={ink} strokeWidth={1.4} />
      <text x={520} y={60} textAnchor="middle" {...t}>Condenser</text>
      <text x={520} y={76} textAnchor="middle" {...tv}>total</text>
      <polyline points="480,84 402,84" fill="none" stroke={ink} strokeWidth={1.4} markerEnd="url(#cs-arrow)" />
      <text x={404} y={100} {...tv}>reflux</text>
      <text x={404} y={113} {...tv}>{sb("L", "0", " = R D")}</text>
      <text x={404} y={126} {...tv}>R = {g3(f?.R)}</text>
      <line x1={470} y1={84} x2={470} y2={150} stroke={ink} strokeWidth={1.4} />
      <line x1={470} y1={150} x2={795} y2={150} stroke={ink} strokeWidth={1.4} markerEnd="url(#cs-arrow)" />
      <text x={648} y={106} {...t} fontWeight={700}>Distillate</text>
      <text x={648} y={121} {...tv}>D = {v(f?.D, "kmol/h")}</text>
      <text x={648} y={136} {...tv}>{sb("x", "D", ` = ${g3(f?.xD)}`)}</text>
      <line x1={560} y1={66} x2={700} y2={66} stroke={duty} strokeWidth={1.6} strokeDasharray="5 3" markerEnd="url(#cs-arrow-duty)" />
      <text x={566} y={44} {...tv}>{sb("Q", "C", " out")}</text>
      <text x={566} y={57} {...tv}>{v(f ? -f.Q_C : null, "kW")}</text>
      {/* sump, reboiler, boil-up, bottoms */}
      <polyline points="400,322 478,322" fill="none" stroke={ink} strokeWidth={1.4} markerEnd="url(#cs-arrow)" />
      <text x={406} y={312} {...tv}>{sb("L", "N-1", "")}</text>
      <rect x={480} y={296} width={80} height={90} fill="none" stroke={ink} strokeWidth={1.4} />
      <text x={520} y={338} textAnchor="middle" {...t}>Reboiler</text>
      <polyline points="480,356 402,356" fill="none" stroke={ink} strokeWidth={1.4} markerEnd="url(#cs-arrow)" />
      <text x={406} y={374} {...tv}>boil-up {sb("V", "N", "")}</text>
      <text x={404} y={387} {...tv}>{v(f?.boilup, "kmol/h")}</text>
      <line x1={700} y1={336} x2={562} y2={336} stroke={duty} strokeWidth={1.6} strokeDasharray="5 3" markerEnd="url(#cs-arrow-duty)" />
      <text x={566} y={310} {...tv}>{sb("Q", "R", " in")}</text>
      <text x={566} y={323} {...tv}>{v(f?.Q_R, "kW")}</text>
      <line x1={520} y1={386} x2={520} y2={412} stroke={ink} strokeWidth={1.4} />
      <line x1={520} y1={412} x2={795} y2={412} stroke={ink} strokeWidth={1.4} markerEnd="url(#cs-arrow)" />
      <text x={648} y={368} {...t} fontWeight={700}>Bottoms</text>
      <text x={648} y={383} {...tv}>B = {v(f?.B, "kmol/h")}</text>
      <text x={648} y={398} {...tv}>{sb("x", "B", ` = ${g3(f?.xB)}`)}</text>
      <text x={24} y={396} {...tv}>compositions are mole</text>
      <text x={24} y={410} {...tv}>fractions of the light</text>
      <text x={24} y={424} {...tv}>component</text>
    </svg>
  );
}

// ---- the example: tables of the engine's numbers and the page's sums ----------------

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
    <Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>unit</Table.Th><Table.Th>number of</Table.Th>
  </Table.Tr></Table.Thead>
);

function Frame({ id, title, busy, runKey, arithmetic, children }: {
  id: string; title: string; busy: boolean; runKey: string; arithmetic: string; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card={id}>
      <Title order={5}>{title}</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the column</Text></Group>}
      <OriginMark of="engine" run={liveRun(busy, `${id}:${runKey}`)}
        note="flows, compositions, temperatures, duties and enthalpy flows are the kpis, stream rows and parts of the run" />
      <OriginMark of="page" arithmetic={arithmetic}
        note="every sum, product and difference below is the page's arithmetic on the engine's numbers" />
      <Box style={SCROLL}><Table withTableBorder withColumnBorders fz="xs" data-table={id}>{HEAD}<Table.Tbody>{children}</Table.Tbody></Table></Box>
    </Box>
  );
}

function BalanceCard({ f, busy }: { f: SystemFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="overall" title="Example 1. The overall balances of the pilot column (engine run)" busy={busy}
      runKey={`${f?.F ?? "-"}`} arithmetic="F − D − B; F z_i, D x_D,i and B x_B,i = a flow times the mole fraction of that component; recovery = D x_D / (F z)">
      <Row what="feed, F" value={g4(f?.F)} unit="kmol/h" by="engine" />
      <Row what="distillate, D" value={g4(f?.D)} unit="kmol/h" by="engine" />
      <Row what="bottoms, B" value={g4(f?.B)} unit="kmol/h" by="engine" />
      <Row what="F − D − B" value={g3(f?.massResidual)} unit="kmol/h" by="page" />
      {(f?.components ?? []).flatMap((c) => [
        <Row key={`${c.component}f`} what={`${c.component} in the feed, F z_i`} value={g4(c.feed)} unit="kmol/h" by="page" />,
        <Row key={`${c.component}d`} what={`${c.component} in the distillate, D x_D,i`} value={g4(c.distillate)} unit="kmol/h" by="page" />,
        <Row key={`${c.component}b`} what={`${c.component} in the bottoms, B x_B,i`} value={g4(c.bottoms)} unit="kmol/h" by="page" />,
        <Row key={`${c.component}r`} what={`${c.component}: feed less products`} value={g3(c.residual)} unit="kmol/h" by="page" />,
      ])}
      <Row what={`fraction of the ${f?.light ?? "light component"} of the feed that leaves in the distillate`} value={g4(f?.recovery)} unit="-" by="page" />
    </Frame>
  );
}

function CondenserCard({ f, busy }: { f: SystemFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="condenser" title="Example 2. Reflux and condenser of the pilot column (engine run)" busy={busy}
      runKey={`${f?.R ?? "-"}`} arithmetic="(R + 1) D and R D, the engine's reflux ratio times its distillate flow">
      <Row what="reflux ratio, R" value={g4(f?.R)} unit="-" by="engine" />
      <Row what="vapour leaving the top stage, the overhead stream" value={g4(f?.vapour.engine)} unit="kmol/h" by="engine" />
      <Row what="(R + 1) D" value={g4(f?.vapour.page)} unit="kmol/h" by="page" />
      <Row what="reflux stream" value={g4(f?.reflux.engine)} unit="kmol/h" by="engine" />
      <Row what="R D" value={g4(f?.reflux.page)} unit="kmol/h" by="page" />
      <Row what="temperature of the vapour leaving the top stage" value={g4(f?.T_top)} unit="K" by="engine" />
      <Row what="heat removed in the condenser, |Q_C| (the engine prints Q_C negative)" value={g4(f ? -f.Q_C : null)} unit="kW" by="engine" />
    </Frame>
  );
}

function ReboilerCard({ f, busy }: { f: SystemFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="reboiler" title="Example 3. Boil-up and reboiler of the pilot column (engine run)" busy={busy}
      runKey={`${f?.boilup ?? "-"}`} arithmetic="V_N + B; V_N / B">
      <Row what="boil-up, V_N" value={g4(f?.boilup)} unit="kmol/h" by="engine" />
      <Row what="liquid from the last tray to the reboiler, the sump stream" value={g4(f?.sump.engine)} unit="kmol/h" by="engine" />
      <Row what="V_N + B" value={g4(f?.sump.page)} unit="kmol/h" by="page" />
      <Row what="boil-up ratio, reported" value={g4(f?.boilupRatio.engine)} unit="-" by="engine" />
      <Row what="V_N / B" value={g4(f?.boilupRatio.page)} unit="-" by="page" />
      <Row what="temperature of the reboiler" value={g4(f?.T_bottom)} unit="K" by="engine" />
      <Row what="heat supplied in the reboiler, Q_R" value={g4(f?.Q_R)} unit="kW" by="engine" />
    </Frame>
  );
}

function EnergyCard({ f, busy }: { f: SystemFacts | null; busy: boolean }): JSX.Element {
  return (
    <Frame id="energy" title="Example 4. The energy balance of the pilot column (engine run)" busy={busy}
      runKey={`${f?.Q_R ?? "-"}`} arithmetic="H_F + Q_R + Q_C − H_D − H_B, with Q_C as printed (negative); Q_R − |Q_C| in the sign of the formula">
      <Row what="enthalpy flow of the feed, F h_F" value={g4(f?.H_F)} unit="kW" by="engine" />
      <Row what="heat supplied, Q_R" value={g4(f?.Q_R)} unit="kW" by="engine" />
      <Row what="enthalpy flow of the distillate, D h_D" value={g4(f?.H_D)} unit="kW" by="engine" />
      <Row what="enthalpy flow of the bottoms, B h_B" value={g4(f?.H_B)} unit="kW" by="engine" />
      <Row what="heat removed, |Q_C|" value={g4(f ? -f.Q_C : null)} unit="kW" by="engine" />
      <Row what="inflow less outflow" value={g3(f?.energyResidual)} unit="kW" by="page" />
      <Row what="Q_R − |Q_C|" value={g4(f ? f.Q_R + f.Q_C : null)} unit="kW" by="page" />
      <Row what="temperature of the feed" value={g4(f?.feedT)} unit="K" by="engine" />
      <Row what="bubble-point temperature of the feed" value={g4(f?.col.feed.T_bubble)} unit="K" by="engine" />
      <Row what="thermal state of the feed, q (liquid fraction)" value={g4(f?.feedQ)} unit="-" by="engine" />
    </Frame>
  );
}

function TrafficCard({ f, busy }: { f: SystemFacts | null; busy: boolean }): JSX.Element {
  const rows = f?.traffic ?? null;
  const Ls = (rows ?? []).map((r) => r.L).filter((x): x is number => x !== null);
  return (
    <Box p="xs" style={CARD} data-card="traffic">
      <Title order={5}>Example 5. Flows of liquid and vapour stage by stage (engine run, derived by the page)</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the column</Text></Group>}
      <OriginMark of="engine" run={liveRun(busy, `traffic:${f?.F ?? "-"}`)}
        note="temperature and the mole fractions of the light component on each stage are the stage profile of the run" />
      <OriginMark of="page"
        arithmetic="L_j and V_(j+1) from the two balances of Step 5 on the engine's x, y, D, B and distillate composition; at a stage where y(j+1) = x(j) the section does nothing and the flows are not defined"
        note="the engine of this case does not publish the stage flows; they are the page's" />
      {rows ? (
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="traffic" style={{ minWidth: 520 }}>
            <Table.Thead><Table.Tr>
              <Table.Th>stage</Table.Th><Table.Th>T, K</Table.Th><Table.Th>x, {f?.light}</Table.Th>
              <Table.Th>y, {f?.light}</Table.Th><Table.Th>L leaving, kmol/h</Table.Th><Table.Th>V leaving, kmol/h</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {rows.map((r) => (
                <Table.Tr key={r.stage} data-stage={r.stage}>
                  <Table.Td>{r.stage}{r.isFeed ? " (feed)" : r.isReboiler ? " (reboiler)" : ""}</Table.Td>
                  <Table.Td>{g4(r.T)}</Table.Td><Table.Td>{g3(r.x)}</Table.Td><Table.Td>{g3(r.y)}</Table.Td>
                  <Table.Td>{g4(r.L)}</Table.Td><Table.Td>{g4(r.V)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Box>
      ) : f?.trafficWhyNot ? (
        <Text size="sm" c="dimmed" data-traffic-why-not="">The page derives no stage flows for this run: {f.trafficWhyNot}.</Text>
      ) : (
        <Text size="sm" c="dimmed">The stage table is written when the engine run has ended.</Text>
      )}
      {Ls.length > 1 && (
        <Text size="sm" data-traffic-note="">
          The liquid flow leaving a stage runs from {g4(Math.min(...Ls))} to {g4(Math.max(...Ls))} kmol/h along
          the column; constant molar overflow would give one value above the feed and one below.
        </Text>
      )}
    </Box>
  );
}

// ---- the table of variants --------------------------------------------------------

function VariantsTable(): JSX.Element {
  const label = (id: string): string => METHOD_TOOLS.find((m) => m.id === id)?.label ?? id;
  return (
    <Box p="xs" style={CARD} data-card="variants">
      <OriginMark of="page" note="the division and the remark on each variant are the page's, written from the balances" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="variants" style={{ minWidth: 560 }}>
          <Table.Thead><Table.Tr>
            <Table.Th>variant</Table.Th><Table.Th>what it changes in the balances</Table.Th><Table.Th>chapter</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {COLUMN_VARIANTS.map((v) => (
              <Table.Tr key={v.id} data-variant={v.id}>
                <Table.Td style={{ verticalAlign: "top" }}>{v.variant}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.changes}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>
                  {v.chapters.length > 0 ? v.chapters.map((c) => label(c)).join(", ") : v.where}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    </Box>
  );
}

// ---- the problems: statement, then the worked solution, apart and folded -----------

const f0 = (v: number): string => v.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const f1 = (v: number): string => v.toFixed(1);
const f3 = (v: number): string => v.toFixed(3);
const f4 = (v: number): string => v.toFixed(4);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const Q = SYSTEM_PROBLEM;
  const a = solveProducts(), c = solveCondenser(), r = solveReboiler(), s = solveSpecification(), l = solveLines();
  const sp = Q.spec;
  return {
    1: {
      lines: [
        `Total: ${Q.F} = D + B.  Light component: ${Q.F} × ${Q.z} = D × ${Q.xD} + B × ${Q.xB}.`,
        `D = F (z − x_B) / (x_D − x_B) = ${Q.F} × (${Q.z} − ${Q.xB}) / (${Q.xD} − ${Q.xB}) = ${f1(a.D)} kmol/h.`,
        `B = ${Q.F} − ${f1(a.D)} = ${f1(a.B)} kmol/h.`,
        `Light component in the distillate: ${f1(a.D)} × ${Q.xD} = ${f1(a.lightD)} kmol/h, in the bottoms ${f1(a.lightB)} kmol/h; the sum is ${f1(a.lightD + a.lightB)} = ${Q.F} × ${Q.z}.`,
        `Fraction recovered in the distillate = ${f1(a.lightD)} / ${Q.F * Q.z} = ${f4(a.recovery)}.`,
      ],
      error: `Setting D = F z / x_D = ${f1(a.wrongD)} kmol/h assumes that all the light component leaves in the `
        + `distillate; the bottoms at ${Q.xB * 100} mol % still carry ${f1(a.lightB)} kmol/h of it.`,
    },
    2: {
      lines: [
        `D = ${f1(a.D)} kmol/h from Problem 1.  Reflux L_0 = R D = ${Q.R} × ${f1(a.D)} = ${f1(c.L0)} kmol/h.`,
        `V_1 = (R + 1) D = ${Q.R + 1} × ${f1(a.D)} = ${f1(c.V1)} kmol/h.`,
        `|Q_C| = V_1 λ = ${f1(c.V1)} × ${Q.lambda} / 3.6 = ${f0(c.Qc)} kW (kmol/h × MJ/kmol = MJ/h; 1 kW = 3.6 MJ/h).`,
      ],
      error: `Taking the duty on the distillate alone, D λ = ${f0(c.wrong)} kW, forgets that the reflux is `
        + "condensed too: the condenser handles all of the vapour, not the part that leaves.",
    },
    3: {
      lines: [
        `Saturated liquid feed: the feed adds to the liquid and not to the vapour, so V' = V_1 = ${f1(r.Vliquid)} kmol/h and Q_R = V' λ = ${f0(r.QRliquid)} kW, equal to |Q_C| = ${f0(r.Qc)} kW.`,
        `Saturated vapour feed: the feed brings its own vapour, so V' = V_1 − F = ${f1(c.V1)} − ${Q.F} = ${f1(r.Vvapour)} kmol/h.`,
        `New reboiler duty Q_R = ${f1(r.Vvapour)} × ${Q.lambda} / 3.6 = ${f0(r.QRvapour)} kW; it falls by F λ = ${f0(r.overall)} kW.`,
        `The condenser sees the same vapour V_1 = (R + 1) D, so |Q_C| stays ${f0(r.Qc)} kW; check by the energy balance: Q_R − |Q_C| = ${f0(r.QRvapour - r.Qc)} kW, which is the old difference of 0 less F λ.`,
      ],
      error: "Changing the feed state changes the reboiler and leaves the condenser alone, because the reflux "
        + "and the distillate are the same; lowering both duties, or neither, are the usual slips.",
    },
    4: {
      lines: [
        `B = F − D = ${sp.F} − ${sp.D} = ${s.B} kmol/h.`,
        `Light component demanded by the feed: ${sp.F} × ${sp.z} = ${s.demanded} kmol/h; supplied by the products: ${sp.D} × ${sp.xD} + ${s.B} × ${sp.xB} = ${s.supplied} kmol/h.`,
        `The balance misses by ${f1(s.residual)} kmol/h: the three specifications do not satisfy it, so they are not admissible together; two of them fix the third.`,
        `D and x_D given: x_B = (${s.demanded} − ${sp.D} × ${sp.xD}) / ${s.B} = ${f3(s.fromDxD.xB)}.`,
        `D and x_B given: x_D = (${s.demanded} − ${s.B} × ${sp.xB}) / ${sp.D} = ${f3(s.fromDxB.xD)}.`,
        `x_D and x_B given: D = ${sp.F} × (${sp.z} − ${sp.xB}) / (${sp.xD} − ${sp.xB}) = ${f1(s.fromXdXb.D)} kmol/h and B = ${f1(s.fromXdXb.B)} kmol/h.`,
      ],
      error: "Counting is not enough, the specifications must be independent.  D, x_D and x_B exceed the two "
        + `degrees of freedom by one: chosen separately they break the component balance, here by ${f1(s.residual)} kmol/h.`,
    },
    5: {
      lines: [
        `Above the feed, L_0 = ${f1(c.L0)} and V = V_1 = ${f1(c.V1)} kmol/h: y = (L_0 / V_1) x + D x_D / V_1 = ${f4(l.slopeAbove)} x + ${f4(l.interceptAbove)}.`,
        `At x = ${Q.xAbove}: y = ${f4(l.yAbove)}.`,
        `Below the feed, a saturated liquid feed adds F to the liquid: L' = L_0 + F = ${f1(l.Lbelow)} kmol/h, V' = V_1 = ${f1(l.Vbelow)} kmol/h, and y = (L' / V') x − B x_B / V' = ${f4(l.slopeBelow)} x − ${f4(l.interceptBelow)}.`,
        `At x = ${Q.xBelow}: y = ${f4(l.yBelow)}.`,
        `At x = z = ${Q.z}: the upper line gives ${f4(l.meetAbove)} and the lower ${f4(l.meetBelow)}; they meet there, as a feed that is a saturated liquid requires.`,
      ],
      error: "Using the flows above the feed for the lower line, L' = L_0, gives a slope of "
        + `${f4(l.slopeAbove)} for both and misses the feed altogether: the lines then never meet at z.`,
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed={<>one mixture of two components with equal molar latent heats of {SYSTEM_PROBLEM.lambda} MJ/kmol,
          constant molar flows in each section, a total condenser, no heat loss; the states of each statement</>}
        arithmetic="the balances of the steps above, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {SYSTEM_PROBLEMS.map((p) => (
        <Box key={p.n} p="xs" style={CARD} data-problem={p.n}>
          <Title order={5}>Problem {p.n}. {p.title}</Title>
          <Text size="sm" mt={4} data-problem-statement="">{p.statement}</Text>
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

// ---- the chapter ---------------------------------------------------------------

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function systemBlocks(parts: {
  figure: React.ReactNode; overall: React.ReactNode; condenser: React.ReactNode; reboiler: React.ReactNode;
  energy: React.ReactNode; traffic: React.ReactNode; variants: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: SYSTEM_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("overall", 1, bench(parts.figure), bench(parts.overall)),
    section("condenser", 2, bench(parts.condenser)),
    section("reboiler", 3, bench(parts.reboiler)),
    section("energy", 4, bench(parts.energy)),
    section("section", 5, bench(parts.traffic)),
    section("freedom", 6),
    section("variants", 7, bench(parts.variants)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export function ColumnSystemTool({ result }: { result?: RunResult | null } = {}): JSX.Element {
  const run = useMethodRun(result === undefined ? SYSTEM_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const res = result === undefined ? run.result : result;
  const f = systemFacts(res);
  const busy = result === undefined && run.busy;

  const figure = (
    <Stack gap="xs" data-card="system-figure" data-figure-bench="">
      <ColumnSystemFigure f={f} />
      <Group gap={8} wrap="wrap">
        <Text size="xs" c="dimmed" data-figure-caption="">
          The column as a system: one feed, two products and two duties cross the boundary.  Flows in kmol/h,
          duties in kW, temperatures in K, compositions as mole fractions of the light component; the reflux
          and the boil-up are internal.  The numbers are those of the engine's run of the pilot column.  The same
          column is drawn from the inside in the chapter The glass column.
        </Text>
        <OriginMark of="engine" run={liveRun(busy, `figure:${f?.F ?? "-"}`)} />
      </Group>
      {result === undefined && run.err && <Text size="xs" c="red" ff="monospace">{run.err}</Text>}
    </Stack>
  );

  const doc: LessonDoc = {
    form: "handbook",
    title: "The column as a system",
    question: SYSTEM_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Pilot column of benzene and toluene: a feed of {g4(f?.F)} kmol/h returns {g4(f?.D)} kmol/h of distillate
          at {g3(f?.xD)} and {g4(f?.B)} kmol/h of bottoms at {g3(f?.xB)} mole fraction of the light
          component, with {g4(f ? -f.Q_C : null)} kW removed at the head and {g4(f?.Q_R)} kW supplied at the foot.
        </Text>
        <OriginMark of={["engine", "page"]} run={liveRun(busy, `open:${f?.F ?? "-"}`)}
          arithmetic="the distillate is the condensate's composition; the bottoms are the liquid leaving the reboiler" />
      </Group>
    ),
    steps: SYSTEM_STEPS,
    quiz: [],
    limits: SYSTEM_LIMITS,
    blocks: systemBlocks({
      figure,
      overall: <BalanceCard f={f} busy={busy} />,
      condenser: <CondenserCard f={f} busy={busy} />,
      reboiler: <ReboilerCard f={f} busy={busy} />,
      energy: <EnergyCard f={f} busy={busy} />,
      traffic: <TrafficCard f={f} busy={busy} />,
      variants: <VariantsTable />,
      problems: <Problems />,
    }),
  };
  //  no wrapper: the lesson document is its own scroll container (Vítor 12-13)
  return <LessonDocument tool="column-system" doc={doc} />;
}

export default ColumnSystemTool;
