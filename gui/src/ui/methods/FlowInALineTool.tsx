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
  FlowInALineTool -- the chapter "Flow of a fluid in a line", the FIRST
  chapter of the family Pressure and flow (tool id `flow-in-a-line`; BACKLOG
  C674), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: the student writes the mechanical-energy balance
  between two points of a line, evaluates the friction term, and finds the
  pressure difference of a flow or the flow of a difference of level --
  before any pump.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The worked example is a live
  run of steady/hydraulics/pipe01_water_line as shipped
  (flowInALineFacts.lineFacts): pressures, the three terms of the drop,
  density, viscosity, velocity, Reynolds number and friction factor are kpis
  of its pipe unit.  The terms per unit mass, the recomputed Reynolds number
  and friction factor, the gravity flow between two reservoirs and the three
  problems are the page's arithmetic, each under an origin mark that says so.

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
  GRAVITY, LINE_LIMITS, LINE_OPENING, LINE_PROBLEM, LINE_PROBLEMS, LINE_STEPS,
} from "./flowInALineLesson.js";
import {
  CP_WATER, G_STANDARD, LINE_CASE, LINE_WITNESS, gravityFlow, lineFacts, solveLaminar, solvePumped,
  solveTurbulent, sumK, waterLine, type LineFacts,
} from "./flowInALineFacts.js";

export const LINE_THEORY_LABEL = "sec:flow-in-a-line";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4), g5 = sig(5);
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly DictOverride[] = [];

function liveRun(busy: boolean, key: string): EngineRun {
  return { mode: "live", case: LINE_WITNESS, busy, runKey: key };
}

// ---- figure 1: the line between two sections, every term of the balance ------

/** The labels of the first figure, as data: a test reads them. */
export const LINE_FIGURE = {
  section1: "section 1: P₁, z₁, v₁",
  section2: "section 2: P₂, z₂, v₂",
  machine: "machine: shaft work w_s (J/kg)",
  machineNote: "pump, fan, compressor: w_s > 0; turbine: w_s < 0; none: w_s = 0",
  fittings: "valve and fittings: ΣK",
  pipe: "pipe: L, D, ε; friction loss e_f ≥ 0 (J/kg)",
  datum: "datum, z = 0",
} as const;

function LineFigure(): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 11, fill: ink } as const;
  const F = LINE_FIGURE;
  return (
    <Box px="sm" py={8} style={CARD} data-card="line-figure" data-figure-bench="">
      <Box style={SCROLL}>
        <svg viewBox="0 0 720 262" width="100%" style={{ minWidth: 560, maxWidth: 760, display: "block" }}
          role="img" aria-label="A line between section 1 and section 2 with a machine, a valve, a rising pipe and a datum of elevation">
          <defs>
            <marker id="line-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <path d="M0,0 L7,3.5 L0,7 z" fill={ink} />
            </marker>
          </defs>
          {/* datum */}
          <line x1={30} y1={236} x2={640} y2={236} stroke={ink} strokeWidth={1} strokeDasharray="6 3" />
          <text x={30} y={252} {...t}>{F.datum}</text>
          {/* the pipe */}
          <polyline points="80,180 340,180 340,92 570,92" fill="none" stroke={ink} strokeWidth={3} />
          <line x1={420} y1={92} x2={470} y2={92} stroke={ink} strokeWidth={3} markerEnd="url(#line-arrow)" />
          {/* sections */}
          <circle cx={80} cy={180} r={4} fill={ink} />
          <circle cx={570} cy={92} r={4} fill={ink} />
          <text x={30} y={160} {...t}>{F.section1}</text>
          <text x={582} y={114} {...t}>section 2:</text>
          <text x={582} y={130} {...t}>P₂, z₂, v₂</text>
          {/* machine */}
          <circle cx={175} cy={180} r={14} fill="var(--mantine-color-body)" stroke={ink} strokeWidth={1.5} />
          <path d="M167,173 L185,180 L167,187 z" fill="none" stroke={ink} strokeWidth={1.2} />
          <text x={100} y={210} {...t}>{F.machine}</text>
          <text x={100} y={225} {...t} fontSize={10}>{F.machineNote}</text>
          {/* valve */}
          <path d="M262,171 L262,189 L290,171 L290,189 z" fill="var(--mantine-color-body)" stroke={ink} strokeWidth={1.5} />
          <text x={258} y={160} textAnchor="middle" {...t}>{F.fittings}</text>
          {/* pipe label */}
          <text x={356} y={78} {...t}>{F.pipe}</text>
          {/* elevations */}
          <line x1={80} y1={234} x2={80} y2={188} stroke={ink} strokeWidth={1} markerEnd="url(#line-arrow)" />
          <text x={72} y={214} textAnchor="end" {...t}>z₁</text>
          <line x1={570} y1={234} x2={570} y2={100} stroke={ink} strokeWidth={1} markerEnd="url(#line-arrow)" />
          <text x={578} y={172} {...t}>z₂</text>
        </svg>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        A line between two sections.  P absolute pressure (Pa), z elevation above the datum (m), v mean
        velocity (m/s), L length (m), D internal diameter (m), ε wall roughness (m), K loss coefficient of
        a fitting (dimensionless).  Per kg of fluid, in steady flow: ∫dP/ρ + g (z₂ − z₁) + (v₂² − v₁²)/2 + e_f = w_s,
        each term in J/kg.  The figure holds for a liquid and for a gas; the machine and the fittings are
        present or absent according to the line.
      </Text>
      <OriginMark of="page" note="schematic drawn by the page; it carries no computed number" />
    </Box>
  );
}

// ---- figure 2 and the calculation of section 5: two reservoirs ---------------

function ReservoirFigure(): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 11, fill: ink } as const;
  const water = "var(--mantine-color-blue-4)";
  return (
    <svg viewBox="0 0 720 232" width="100%" style={{ minWidth: 560, maxWidth: 760, display: "block" }}
      role="img" aria-label="Two open reservoirs at different levels joined by a pipe">
      <defs>
        <marker id="res-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto-start-reverse">
          <path d="M0,0 L7,3.5 L0,7 z" fill={ink} />
        </marker>
      </defs>
      <text x={30} y={20} {...t}>surface 1: atmospheric pressure, v₁ ≈ 0</text>
      <rect x={30} y={46} width={120} height={66} fill={water} opacity={0.35} />
      <path d="M30,30 L30,112 L150,112 L150,30" fill="none" stroke={ink} strokeWidth={1.5} />
      <rect x={450} y={142} width={120} height={58} fill={water} opacity={0.35} />
      <path d="M450,124 L450,200 L570,200 L570,124" fill="none" stroke={ink} strokeWidth={1.5} />
      <text x={450} y={218} {...t}>surface 2: atmospheric pressure, v₂ ≈ 0</text>
      <polyline points="150,102 300,102 300,186 450,186" fill="none" stroke={ink} strokeWidth={3} />
      <text x={162} y={92} {...t}>pipe: L, D, ε; ΣK of entrance, bends, valve and exit</text>
      <line x1={150} y1={46} x2={612} y2={46} stroke={ink} strokeWidth={1} strokeDasharray="5 3" />
      <line x1={570} y1={142} x2={612} y2={142} stroke={ink} strokeWidth={1} strokeDasharray="5 3" />
      <line x1={604} y1={50} x2={604} y2={138} stroke={ink} strokeWidth={1}
        markerStart="url(#res-arrow)" markerEnd="url(#res-arrow)" />
      <text x={612} y={98} {...t}>H = z₁ − z₂ (m)</text>
    </svg>
  );
}

function GravityCard(): JSX.Element {
  const G = GRAVITY;
  const r = gravityFlow();
  return (
    <Box px="sm" py={8} style={CARD} data-card="gravity" data-figure-bench="">
      <Box style={SCROLL}><ReservoirFigure /></Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        Gravity flow between two open reservoirs.  The balance between the two surfaces is
        g H = (f L/D + ΣK) v²/2, with H in m, v the mean velocity in the pipe in m/s and each side in J/kg.
      </Text>
      <Text size="sm" mt={8}>
        Water of density {G.rho} kg/m³ and viscosity {G.mu * 1000} mPa s flows through {G.L} m of steel pipe
        of {G.D * 1000} mm internal diameter and {G.eps * 1000} mm roughness, between surfaces {G.H} m apart.
        The fittings are {G.K.map((k) => `${k.count} × ${k.what} (K = ${k.K})`).join(", ")}: ΣK = {g3(r.sumK)}.
        The energy available is g H = {g4(G_STANDARD * G.H)} J/kg.  The friction factor is first taken
        as {G.f0}.
      </Text>
      <OriginMark of={["page", "assumption"]}
        assumed="the two fluid properties, the geometry of the line and the loss coefficients listed in the sentence above"
        arithmetic="v = √(2 g H / (f L/D + ΣK)); Re = ρ v D / μ; f from the Churchill expression of the section on the friction factor at that Re and ε/D; repeated until v changes by less than 1 part in 10 000"
        note="an iteration of the page with the expression the engine's pipe uses for f; no engine run stands behind these numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-gravity-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>pass</Table.Th><Table.Th>f assumed</Table.Th><Table.Th>v, m/s</Table.Th>
            <Table.Th>Re</Table.Th><Table.Th>f at that Re</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {r.passes.map((p) => (
              <Table.Tr key={p.n}>
                <Table.Td>{p.n}</Table.Td><Table.Td>{g4(p.fAssumed)}</Table.Td><Table.Td>{g4(p.v)}</Table.Td>
                <Table.Td>{g4(p.Re)}</Table.Td><Table.Td>{g4(p.fNew)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-gravity-result="">
        The velocity settles at {g4(r.v)} m/s, a flow of {g4(r.Q_m3h)} m³/h, at a Reynolds number
        of {g3(r.Re)} and a friction factor of {g4(r.f)}.  Check: (f L/D + ΣK) v²/2 = {g4(r.lost)} J/kg,
        equal to g H.  The straight pipe takes {g3(100 * (r.f * G.L / G.D) / (r.f * G.L / G.D + r.sumK))} %
        of the loss and the fittings the remainder.
      </Text>
    </Box>
  );
}

// ---- section 6: what each chapter of the family changes in the balance -------

/** The family's chapters as particular cases of the balance; exported so a test reads the rows. */
export const FAMILY_CASES = [
  { chapter: "Pump", tool: "pump-system", fluid: "liquid, constant density",
    change: "w_s > 0 supplied by a centrifugal pump; the line's requirement against flow is the system curve" },
  { chapter: "Gas line", tool: "gas-line", fluid: "gas, density falling along the pipe",
    change: "∫dP/ρ and the kinetic-energy term kept in full; the flow is limited by the speed of sound" },
  { chapter: "Nozzle and ejector", tool: "laval-nozzle", fluid: "gas, area changing over a short length",
    change: "e_f ≈ 0 and w_s = 0; the pressure term is exchanged for kinetic energy" },
  { chapter: "Valve", tool: "control-valve", fluid: "liquid or gas",
    change: "one local loss whose K is varied to set the flow" },
  { chapter: "Letdown", tool: "letdown", fluid: "liquid that flashes, or gas",
    change: "one large local loss with w_s = 0; the enthalpy is conserved and the phase or the temperature changes" },
  { chapter: "Compression and Selection", tool: "compression", fluid: "gas",
    change: "w_s > 0 supplied by a compressor; the density changes inside the machine" },
] as const;

function FamilyTable(): JSX.Element {
  return (
    <Box px="sm" py={8} style={CARD} data-card="family-cases">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-family-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>chapter</Table.Th><Table.Th>fluid</Table.Th><Table.Th>term of the balance that changes</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {FAMILY_CASES.map((c) => (
              <Table.Tr key={c.tool} data-family-case={c.tool}>
                <Table.Td>{c.chapter}</Table.Td><Table.Td>{c.fluid}</Table.Td><Table.Td>{c.change}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <OriginMark of="page" note="a reading of the family's chapters against the mechanical-energy balance of the first section; it carries no computed number" />
    </Box>
  );
}

// ---- the worked example: a shipped pipe case, the balance term by term --------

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

const REGIME = ["laminar", "transition", "turbulent"] as const;
const bar = (pa: number | null): number | null => (pa === null ? null : pa / 1e5);

function ExampleCard({ f, busy, err }: { f: LineFacts; busy: boolean; err: string | null }): JSX.Element {
  const C = LINE_CASE;
  const K = sumK(C.fittings);
  const regime = f.regime === null ? "—" : REGIME[Math.round(f.regime)] ?? "—";
  return (
    <Box p="xs" style={CARD} data-card="line-example">
      <Title order={5}>The state of the flow (engine run)</Title>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the pipe</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <OriginMark of="engine" run={liveRun(busy, `line:${f.deltaP ?? "-"}`)}
        note="pressures, the three terms of the pressure drop, density, viscosity, velocity, Reynolds number, friction factor, regime and head loss are kpis of the pipe unit; the temperatures are rows of its two streams" />
      <OriginMark of={["page", "assumption"]}
        assumed={<>the geometry the case declares: D = {C.D} m, L = {C.L} m, ε = {C.eps * 1000} mm,
          rise {C.dz} m, {C.fittings.map((k) => `${k.count} × ${k.what} (K = ${k.K})`).join(", ")}</>}
        arithmetic="mass flow = ρ v π D²/4; Re = ρ v D / μ; f from the Churchill expression at that Re and ε/D; 64/Re"
        note="the mass flow, the recomputed Reynolds number and the two recomputed friction factors are the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-state-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="density, ρ" value={g5(f.rho)} unit="kg/m³" by="engine" />
            <Row what="viscosity, μ" value={g4(f.mu === null ? null : f.mu * 1000)} unit="mPa s" by="engine" />
            <Row what="mean velocity, v" value={g4(f.v)} unit="m/s" by="engine" />
            <Row what="mass flow" value={g4(f.mdot)} unit="kg/s" by="page" />
            <Row what="Reynolds number, reported by the unit" value={g4(f.Re)} unit="—" by="engine" />
            <Row what="Reynolds number, ρ v D / μ" value={g4(f.Re_page)} unit="—" by="page" />
            <Row what="regime" value={regime} unit="—" by="engine" />
            <Row what="friction factor, reported by the unit" value={g4(f.f)} unit="—" by="engine" />
            <Row what="friction factor, Churchill expression" value={g4(f.f_page)} unit="—" by="page" />
            <Row what="laminar value 64/Re at this Reynolds number, for comparison" value={g3(f.f_laminar)} unit="—" by="page" />
            <Row what="temperature at the inlet and at the outlet" value={`${g4(f.T_in)} and ${g4(f.T_out)}`} unit="K" by="engine" />
          </Table.Tbody>
        </Table>
      </Box>
      <Title order={5} mt="sm">The balance, term by term</Title>
      <OriginMark of={["engine", "page"]} run={liveRun(busy, `bal:${f.deltaP ?? "-"}`)}
        arithmetic={`per kg: (P₁ − P₂)/ρ; g (z₂ − z₁) with g = ${G_STANDARD} m/s²; f (L/D) v²/2 with the engine's f; ΣK v²/2 with ΣK = ${K}; as a head: each divided by g`}
        note="the column in bar is the engine's; the columns in J/kg and in m are the page's arithmetic on the engine's ρ, v and f and on the declared geometry" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-balance-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>term</Table.Th><Table.Th>bar (engine)</Table.Th><Table.Th>J/kg (page)</Table.Th><Table.Th>m of water (page)</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {([
              ["elevation, g (z₂ − z₁)", f.dP_elevation, f.e_elevation],
              ["friction in the straight pipe, f (L/D) v²/2", f.dP_friction, f.e_friction],
              ["fittings, ΣK v²/2", f.dP_fittings, f.e_fittings],
              ["sum of the three terms", f.sumTerms,
                f.e_elevation !== null && f.e_friction !== null && f.e_fittings !== null
                  ? f.e_elevation + f.e_friction + f.e_fittings : null],
              ["pressure term, (P₁ − P₂)/ρ", f.deltaP, f.e_pressure],
            ] as const).map(([what, pa, e]) => (
              <Table.Tr key={what} data-balance-row="">
                <Table.Td>{what}</Table.Td><Table.Td style={{ textAlign: "right" }}>{g4(bar(pa))}</Table.Td>
                <Table.Td style={{ textAlign: "right" }}>{g4(e)}</Table.Td>
                <Table.Td style={{ textAlign: "right" }}>{g4(e === null ? null : e / G_STANDARD)}</Table.Td>
              </Table.Tr>
            ))}
            <Table.Tr data-balance-residual="">
              <Table.Td>pressure term less the sum (closure)</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>
                {g3(f.deltaP !== null && f.sumTerms !== null ? (f.deltaP - f.sumTerms) / 1e5 : null)}
              </Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{g3(f.residual)}</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{g3(f.residual === null ? null : f.residual / G_STANDARD)}</Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      {f.deltaP !== null && f.P_in !== null && f.P_out !== null && f.dP_elevation !== null ? (
        <Text size="sm" data-example-reading="">
          The pressure falls from {g4(bar(f.P_in))} to {g4(bar(f.P_out))} bar, a drop of {g4(bar(f.deltaP))} bar.
          The rise of {C.dz} m takes {g3(100 * f.dP_elevation / f.deltaP)} % of it, and that part is
          recovered if the line descends again; the friction of {C.L} m of pipe and the losses of three
          fittings take the rest and are not recovered.  The head loss the unit
          reports, {g4(f.head_loss)} m, is the friction and fittings terms of the last column.  The
          kinetic-energy term and the shaft work are zero in this line.
        </Text>
      ) : (
        <Text size="sm" c="dimmed" data-example-pending="">
          The reading of the balance is written here when the engine run has ended.
        </Text>
      )}
      <Title order={5} mt="sm">The energy lost to friction</Title>
      <OriginMark of={["engine", "page", "assumption"]} run={liveRun(busy, `heat:${f.dH ?? "-"}`)}
        assumed={<>a specific heat capacity of {CP_WATER} J/(kg K) for liquid water</>}
        arithmetic="dissipation = mass flow × (friction + fittings) in J/kg; temperature rise = (friction + fittings) / c_p; enthalpy difference = enthalpy flow of the inlet stream less that of the outlet stream"
        note="the two enthalpy flows are rows of the run; their difference, the dissipation and the temperature rise are the page's arithmetic" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-heat-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="mechanical energy dissipated by friction and fittings" value={g3(f.dissipated === null ? null : f.dissipated / 1000)} unit="kW" by="page" />
            <Row what="temperature rise this gives to the water in an insulated line" value={g3(f.dT)} unit="K" by="page" />
            <Row what="enthalpy flow at the inlet less enthalpy flow at the outlet, in the engine's streams" value={g3(f.dH)} unit="kW" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The pipe unit holds the temperature of the stream and lowers its pressure, so the enthalpy flow of
        its outlet stream is lower than that of its inlet stream by the amount in the last row.  In an
        insulated line the dissipated energy stays in the water as the small temperature rise of the
        second row.
      </Text>
    </Box>
  );
}

// ---- the problems: statement, then the worked solution, apart and folded -----

const f0 = (v: number): string => v.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const f1 = (v: number): string => v.toFixed(1);
const f3 = (v: number): string => v.toFixed(3);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const B = LINE_PROBLEM;
  const o = B.oil, w = B.water, q = B.p2, t = B.p3;
  const a = solveLaminar(), l = waterLine(), s = solveTurbulent(), p = solvePumped();
  return {
    1: {
      lines: [
        `Area = π × ${o.D}² / 4 = ${g4(Math.PI * o.D * o.D / 4)} m²; v = (${o.Q} / 3600) / area = ${g4(a.v)} m/s.`,
        `Re = ${o.rho} × ${g4(a.v)} × ${o.D} / ${o.mu} = ${f1(a.Re)}: laminar, far below 2300.`,
        `f = 64 / ${f1(a.Re)} = ${g4(a.f)}.`,
        `ΔP = ${g4(a.f)} × (${o.L} / ${o.D}) × ${o.rho} × ${g4(a.v)}² / 2 = ${f0(a.dP)} Pa = ${f1(a.dP / 1000)} kPa.`,
        `Check by the Hagen-Poiseuille relation: 32 × ${o.mu} × ${o.L} × ${g4(a.v)} / ${o.D}² = ${f0(a.dPhp)} Pa.`,
        `In laminar flow ΔP is proportional to v: at twice the flow, ${f1(2 * a.dP / 1000)} kPa (Re = ${f1(2 * a.Re)}, still laminar).`,
      ],
      error: `Using 16/Re, the Fanning factor, in the Darcy-Weisbach equation gives ${f1(a.dPwrong / 1000)} kPa, one quarter `
        + "of the answer.  Applying a turbulent correlation at this Reynolds number, or doubling the flow and "
        + "multiplying the pressure drop by four as in turbulent flow, are the other two errors.",
    },
    2: {
      lines: [
        `v = (${w.Q} / 3600) / (π × ${w.D}² / 4) = ${g4(l.v)} m/s; velocity head ρ v²/2 = ${f0(w.rho * l.head)} Pa.`,
        `Re = ${w.rho} × ${g4(l.v)} × ${w.D} / ${w.mu} = ${f0(l.Re)}: turbulent.  ε/D = ${g3(w.eps / w.D)}.`,
        `Churchill expression: f = ${g4(l.f)}.`,
        `Friction: ${g4(l.f)} × (${w.L} / ${w.D}) × ${f0(w.rho * l.head)} = ${f0(s.dPf)} Pa.`,
        `Fittings: ΣK = ${q.nElbow} × ${q.Kelbow} + ${q.Kcheck} = ${g3(s.K)}; ${g3(s.K)} × ${f0(w.rho * l.head)} = ${f0(s.dPk)} Pa.`,
        `Elevation: ${w.rho} × ${G_STANDARD} × ${q.dz} = ${f0(s.dPz)} Pa.`,
        `P₁ − P₂ = ${f0(s.dP)} Pa = ${f1(s.dP / 1000)} kPa; inlet pressure = ${q.Pout} + ${f1(s.dP / 1000)} = ${f1(s.Pin / 1000)} kPa.`,
      ],
      error: "Omitting the elevation term shifts the answer by "
        + `${f1(s.dPz / 1000)} kPa, and giving it the wrong sign for a rising line shifts it by twice that.  Entering the diameter in mm in the Reynolds number or in L/D, and reading a `
        + "Fanning chart as a Darcy factor, are the other frequent errors.",
    },
    3: {
      lines: [
        `Between the two surfaces P₁ = P₂ and v₁ = v₂ = 0, so the balance is g (z₂ − z₁) + e_f = w_s.`,
        `g (z₂ − z₁) = ${G_STANDARD} × ${t.lift} = ${f1(p.lift)} J/kg.  With w_s = 0 the balance requires e_f = −${f1(p.lift)} J/kg; a friction loss is never negative, so no flow passes in this direction without a machine.`,
        `ΣK = ${g3(s.K)} + ${t.Kentrance} + ${t.Kexit} = ${g3(p.K)}; with f = ${g4(l.f)} and v²/2 = ${f3(l.head)} J/kg from Problem 2, e_f = (${g4(l.f)} × ${w.L} / ${w.D} + ${g3(p.K)}) × ${f3(l.head)} = ${f1(p.ef)} J/kg.`,
        `w_s = ${f1(p.lift)} + ${f1(p.ef)} = ${f1(p.ws)} J/kg; head = w_s / g = ${f1(p.head)} m.`,
        `Mass flow = ${w.rho} × ${w.Q} / 3600 = ${g4(l.mdot)} kg/s; power given to the water = ${g4(l.mdot)} × ${f1(p.ws)} = ${f0(p.hydraulic)} W.`,
        `Shaft power = ${f0(p.hydraulic)} / ${t.eta} = ${f0(p.shaft)} W = ${g3(p.shaft / 1000)} kW.`,
      ],
      error: "Taking the sections inside the pipe in place of the two surfaces leaves the entrance and exit "
        + "losses out, or counts the kinetic energy of the jet twice.  Multiplying by the efficiency in "
        + "place of dividing gives a shaft power below the power given to the water.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed="the states of the three problems, with the fluid properties, loss coefficients and pump efficiency given in each statement"
        arithmetic="the relations of the sections above, evaluated on the numbers of each statement; the friction factor of Problems 2 and 3 by the Churchill expression"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {LINE_PROBLEMS.map((p) => (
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
export function lineBlocks(parts: {
  figure: React.ReactNode; gravity: React.ReactNode; family: React.ReactNode;
  example: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: LINE_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("balance", 1, bench(parts.figure)),
    section("friction-loss", 2),
    section("friction-factor", 3),
    section("fittings", 4),
    section("gravity-flow", 5, bench(parts.gravity)),
    section("family", 6, bench(parts.family)),
    section("example", 7, bench(parts.example)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export function FlowInALineTool({ result }: { result?: RunResult | null } = {}): JSX.Element {
  const run = useMethodRun(result === undefined ? LINE_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const f = lineFacts(result === undefined ? run.result : result);
  const busy = result === undefined && run.busy;

  const doc: LessonDoc = {
    form: "handbook",
    title: "Flow of a fluid in a line",
    question: LINE_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Water at {g4(f.T_in)} K, {g4(f.mdot)} kg/s in {LINE_CASE.L} m of pipe of {LINE_CASE.D} m diameter
          rising {LINE_CASE.dz} m: a pressure drop of {g4(bar(f.deltaP))} bar, of which {g3(bar(f.dP_elevation))} elevation, {g3(bar(f.dP_friction))} pipe
          friction and {g3(bar(f.dP_fittings))} fittings.
        </Text>
        <OriginMark of={["engine", "page"]} run={liveRun(busy, `open:${f.deltaP ?? "-"}`)}
          arithmetic="mass flow = ρ v π D²/4; Pa to bar" />
      </Group>
    ),
    steps: LINE_STEPS,
    quiz: [],
    limits: LINE_LIMITS,
    blocks: lineBlocks({
      figure: <LineFigure />,
      gravity: <GravityCard />,
      family: <FamilyTable />,
      example: <ExampleCard f={f} busy={busy} err={result === undefined ? run.err : null} />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="flow-in-a-line" doc={doc} />;
}
