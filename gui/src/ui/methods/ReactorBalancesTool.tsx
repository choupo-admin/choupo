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
  ReactorBalancesTool -- the chapter "Mole and energy balances of a chemical
  reactor", the FIRST chapter of the Reactors family (tool id
  `reactor-balances`; BACKLOG C674), in the handbook form (lessonDocument.tsx).

  THE TASK, in one sentence: the student writes the mole balance of a species
  on a reacting volume, specialises it to the batch reactor, the stirred tank
  and the tube, writes the energy balance beside it, and finds which chapter
  treats each industrial reactor -- before any chart or model menu.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The worked example is three
  live runs of shipped cases on one reaction (reactorBalancesFacts.ts): an
  isothermal stirred tank, an isothermal tube of the same volume, and the
  same tube adiabatic.  The species balance and its residual, the closed
  forms in the Damkohler number, the batch time and the product of extent
  and heat of reaction are the page's arithmetic on the engine's numbers,
  each under an origin mark that says so.  The four problems are the page's.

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
import type { MethodToolId } from "./registry.js";
import {
  REACTOR_LIMITS, REACTOR_OPENING, REACTOR_PROBLEM, REACTOR_PROBLEMS, REACTOR_STEPS,
} from "./reactorBalancesLesson.js";
import {
  EXCESS_WITNESS, PARALLEL_WITNESS, SERIES_TANK_WITNESS, SERIES_TUBE_WITNESS,
  excessFacts, yieldFacts, type ExcessFacts, type YieldFacts,
} from "./reactorYieldFacts.js";
import {
  ADIABATIC_WITNESS, CSTR_WITNESS, PFR_WITNESS, SPECIES_LABEL,
  adiabaticFacts, batchTime, cstrConversion, pfrConversion, reactorFacts,
  solveBatch, solveExcess, solveHeat, solveTank, solveYield, solveTube, type ReactorFacts,
} from "./reactorBalancesFacts.js";

export const REACTOR_THEORY_LABEL = "sec:reactor-balances";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4), g5 = sig(5);
const ex = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? (v === 0 ? "0" : v.toExponential(1)) : "—";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly DictOverride[] = [];

function liveRun(witness: string, busy: boolean, key: string): EngineRun {
  return { mode: "live", case: witness, busy, runKey: key };
}

// ---- the first figure: the balance on a reacting volume, and its three forms --

/** SVG text with subscripts: `F_{j0}` and `r_j` are set with the index lowered. */
function sub(s: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /_(\{[^}]*\}|[A-Za-z0-9])/g;
  let last = 0, m: RegExpExecArray | null, i = 0, lowered = false;
  const push = (txt: string, low: boolean): void => {
    if (!txt) return;
    out.push(<tspan key={i++} dy={low ? 3 : lowered ? -3 : 0} fontSize={low ? "72%" : undefined}>{txt}</tspan>);
    lowered = low;
  };
  while ((m = re.exec(s)) !== null) {
    push(s.slice(last, m.index), false);
    push(m[1]!.replace(/[{}]/g, ""), true);
    last = m.index + m[0].length;
  }
  push(s.slice(last), false);
  if (lowered) out.push(<tspan key={i++} dy={-3}>{""}</tspan>);
  return out;
}

/** The three ideal reactors of the figure, as data: a test reads the equations. */
export const IDEAL_REACTORS = [
  { id: "batch" as const, title: "Batch reactor", state: "closed; contents uniform; unsteady",
    balance: "dN_j/dt = r_j V", design: "t = N_{A0} ∫ dX / ((−r_A) V)" },
  { id: "cstr" as const, title: "Continuous stirred tank (CSTR)", state: "steady; contents uniform, at the outlet state",
    balance: "F_{j0} − F_j + r_j V = 0", design: "V = F_{A0} X / (−r_A)_{out}" },
  { id: "pfr" as const, title: "Plug-flow reactor (PFR)", state: "steady; no mixing along the flow",
    balance: "dF_j/dV = r_j", design: "V = F_{A0} ∫ dX / (−r_A)" },
] as const;

function BalanceFigure(): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 10, fill: ink } as const;
  const head = { fontSize: 10.5, fill: ink, fontWeight: 700 } as const;
  const arrow = (x1: number, y1: number, x2: number, y2: number): JSX.Element => (
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={1.3} markerEnd="url(#rb-arrow)" />
  );
  const tank = (cx: number): JSX.Element => (
    <>
      <rect x={cx - 25} y={152} width={50} height={56} fill="none" stroke={ink} strokeWidth={1.3} />
      <line x1={cx - 25} y1={164} x2={cx + 25} y2={164} stroke={ink} strokeWidth={0.8} strokeDasharray="3 2" />
      <line x1={cx} y1={144} x2={cx} y2={194} stroke={ink} strokeWidth={1.3} />
      <line x1={cx - 11} y1={194} x2={cx + 11} y2={194} stroke={ink} strokeWidth={2.2} />
    </>
  );
  const C = [110, 330, 550] as const;
  return (
    <Box px="sm" py={8} style={CARD} data-card="reactor-balance-figure" data-figure-bench="">
      <svg viewBox="0 0 660 296" width="100%" style={{ maxWidth: 760, display: "block" }} role="img"
        aria-label="Mole balance of a species on a reacting volume, and the batch reactor, the continuous stirred tank and the plug-flow reactor as its three ideal forms">
        <defs>
          <marker id="rb-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill={ink} />
          </marker>
        </defs>
        <text x={330} y={14} textAnchor="middle" {...head}>Any reactor, species j:  in − out + generation = accumulation</text>
        <rect x={245} y={30} width={170} height={74} rx={34} fill="none" stroke={ink} strokeWidth={1.3} />
        <text x={330} y={54} textAnchor="middle" {...t}>reacting volume V (m³)</text>
        <text x={330} y={70} textAnchor="middle" {...t}>{sub("generation  ∫ r_j dV")}</text>
        <text x={330} y={86} textAnchor="middle" {...t}>{sub("accumulation  dN_j/dt")}</text>
        {arrow(140, 67, 243, 67)}{arrow(417, 67, 520, 67)}
        <text x={140} y={58} {...t}>{sub("in:  F_{j0}  (mol/s)")}</text>
        <text x={430} y={58} {...t}>{sub("out:  F_j  (mol/s)")}</text>
        <text x={330} y={122} textAnchor="middle" {...t}>{sub("F_{j0} − F_j + ∫ r_j dV = dN_j/dt,   r_j in mol/(m³ s), negative for a reactant")}</text>
        {IDEAL_REACTORS.map((r, i) => (
          <g key={r.id} data-ideal-reactor={r.id}>
            <text x={C[i]} y={140} textAnchor="middle" {...head}>{r.title}</text>
            <text x={C[i]} y={232} textAnchor="middle" {...t}>{r.state}</text>
            <text x={C[i]} y={250} textAnchor="middle" {...t}>{sub(r.balance)}</text>
            <text x={C[i]} y={268} textAnchor="middle" {...t}>{sub(r.design)}</text>
          </g>
        ))}
        {tank(C[0])}
        {tank(C[1])}
        {arrow(262, 172, 303, 172)}{arrow(357, 200, 398, 200)}
        <text x={262} y={164} {...t}>{sub("F_{j0}")}</text>
        <text x={384} y={192} {...t}>{sub("F_j")}</text>
        <rect x={490} y={172} width={120} height={24} fill="none" stroke={ink} strokeWidth={1.3} />
        <line x1={540} y1={172} x2={540} y2={196} stroke={ink} strokeWidth={0.8} strokeDasharray="3 2" />
        <line x1={554} y1={172} x2={554} y2={196} stroke={ink} strokeWidth={0.8} strokeDasharray="3 2" />
        <text x={547} y={166} textAnchor="middle" {...t}>dV</text>
        {arrow(452, 184, 488, 184)}{arrow(612, 184, 648, 184)}
        <text x={452} y={176} {...t}>{sub("F_{j0}")}</text>
        <text x={630} y={176} {...t}>{sub("F_j")}</text>
        <text x={330} y={290} textAnchor="middle" {...t}>{sub("A: limiting reactant;  X = (F_{A0} − F_A)/F_{A0};  −r_A in mol/(m³ s);  N in mol, F in mol/s, V in m³, t in s")}</text>
      </svg>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        Mole balance of species j on a reacting volume (top) and its three ideal forms (bottom).  The balance
        holds for every reactor; each ideal form states how the rate varies over the volume.  The second line
        under each reactor is the balance of the top specialised to it, the third the design equation for a
        conversion X of the limiting reactant A.  Flows in mol/s, amounts in mol, volume in m³, rate in
        mol/(m³ s) and negative for a reactant.
      </Text>
      <OriginMark of={["reference", "page"]}
        note="the balance and the three ideal reactors are those of the reaction-engineering texts in the list of sources; the drawing is the page's" />
    </Box>
  );
}

// ---- the second figure: industrial reactors against the choices that fix them --

interface ChapterRef { tool: MethodToolId; label: string }
const CH = {
  balances: { tool: "reactor-balances", label: "Balances" },
  sizing: { tool: "levenspiel", label: "Sizing" },
  models: { tool: "reactor-ladder", label: "Models" },
  limit: { tool: "approach-to-equilibrium", label: "Equilibrium limit" },
  stability: { tool: "vanheerden", label: "Stability" },
  pellet: { tool: "thiele", label: "Pellet" },
  fluid: { tool: "fluidised-beds", label: "Fluidised bed" },
} as const satisfies Record<string, ChapterRef>;

/** The industrial variants, as data: a test holds every chapter named to the family. */
export const REACTOR_VARIANTS: readonly {
  id: string; type: string; phases: string; flow: string; thermal: string; balance: string;
  chapters: readonly ChapterRef[];
}[] = [
  { id: "batch", type: "Stirred batch vessel",
    phases: "liquid; liquid with a suspended solid or a sparged gas",
    flow: "batch; contents mixed", thermal: "jacket or coil; temperature held or programmed",
    balance: "dN_j/dt = r_j V", chapters: [CH.balances] },
  { id: "semibatch", type: "Semibatch vessel",
    phases: "liquid, one reactant fed over time or one product removed",
    flow: "inlet without outlet; volume varies", thermal: "feed rate limited by the cooling capacity",
    balance: "F_j0 + r_j V = dN_j/dt", chapters: [] },
  { id: "cstr", type: "Continuous stirred tank, single or in series",
    phases: "liquid", flow: "continuous; contents mixed", thermal: "jacket, coil or external loop; adiabatic",
    balance: "F_j0 − F_j + r_j V = 0", chapters: [CH.balances, CH.sizing, CH.stability] },
  { id: "tube", type: "Tubular reactor: empty tube, or coil in a furnace",
    phases: "homogeneous gas or liquid", flow: "continuous; plug flow", thermal: "fired, jacketed or adiabatic",
    balance: "dF_j/dV = r_j", chapters: [CH.balances, CH.sizing] },
  { id: "fixed-adiabatic", type: "Adiabatic fixed bed of catalyst; beds in series with cooling between them",
    phases: "gas, or liquid, over a solid catalyst", flow: "continuous; plug flow through the bed",
    thermal: "adiabatic in each bed", balance: "dF_j/dW = r'_j",
    chapters: [CH.models, CH.limit, CH.pellet] },
  { id: "multitubular", type: "Multitubular fixed bed",
    phases: "gas over a solid catalyst held in tubes", flow: "continuous; plug flow in each tube",
    thermal: "cooled or heated through the tube wall", balance: "dF_j/dW = r'_j, with heat through the wall",
    chapters: [CH.pellet] },
  { id: "fluidised", type: "Fluidised bed",
    phases: "gas through a bed of fine catalyst or reacting solid",
    flow: "solid mixed; gas between plug flow and mixed, part of it in bubbles",
    thermal: "nearly uniform temperature; immersed coils", balance: "two-phase model of the bed",
    chapters: [CH.fluid] },
  { id: "gas-liquid", type: "Gas-liquid and three-phase reactors: bubble column, sparged tank, trickle bed, slurry",
    phases: "gas and liquid, with or without a solid catalyst", flow: "each phase with its own pattern",
    thermal: "jacket, coil or external exchanger", balance: "one balance per phase, with transfer between phases",
    chapters: [] },
];

function VariantsFigure(): JSX.Element {
  return (
    <Box px="sm" py={8} style={CARD} data-card="reactor-variants" data-figure-bench="">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-reactor-variants="" style={{ minWidth: 760 }}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Reactor</Table.Th><Table.Th>Phases</Table.Th><Table.Th>Operation and flow pattern</Table.Th>
              <Table.Th>Thermal mode</Table.Th><Table.Th>Mole balance</Table.Th><Table.Th>Chapters of this family</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {REACTOR_VARIANTS.map((v) => (
              <Table.Tr key={v.id} data-variant={v.id}>
                <Table.Td style={{ verticalAlign: "top" }}><Text size="xs" fw={700}>{v.type}</Text></Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.phases}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.flow}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}>{v.thermal}</Table.Td>
                <Table.Td style={{ verticalAlign: "top" }}><Text size="xs" ff="monospace">{v.balance}</Text></Table.Td>
                <Table.Td style={{ verticalAlign: "top" }} data-variant-chapters="">
                  {v.chapters.length > 0 ? v.chapters.map((c) => c.label).join(", ") : "not treated in this family"}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        Industrial reactors by phases, operation and flow pattern, and thermal mode, with the form of the mole
        balance and the chapters of this family that treat each.  F in mol/s, N in mol, V in m³, W in kg of
        catalyst, r in mol/(m³ s) and r' in mol/(kg s).  The chapters Rate constants and Feed ratio apply to
        every row: the first gives the rate constant of the rate law, the second the reactant ratio at the
        inlet of a reactor in a recycle loop.
      </Text>
      <OriginMark of="page"
        note="the division by operation, flow pattern, phases and thermal mode is the common one of the reaction-engineering texts; the list of types and the assignment of chapters are the page's" />
    </Box>
  );
}

// ---- the worked example ---------------------------------------------------------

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

function Running({ busy, err, what }: { busy: boolean; err: string | null; what: string }): JSX.Element {
  return (
    <>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">{what}</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
    </>
  );
}

/** The species balance of one run: in, out, generation, residual. */
function SpeciesBalance({ f, tag }: { f: ReactorFacts; tag: string }): JSX.Element {
  return (
    <Box style={SCROLL}>
      <Table withTableBorder withColumnBorders fz="xs" data-species-balance={tag}>
        <Table.Thead><Table.Tr>
          <Table.Th>species j</Table.Th><Table.Th>ν_j</Table.Th>
          <Table.Th>in, F_j0 (mol/s)</Table.Th><Table.Th>out, F_j (mol/s)</Table.Th>
          <Table.Th>generation, ν_j ξ (mol/s)</Table.Th><Table.Th>in − out + generation (mol/s)</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {f.rows.length === 0 && (
            <Table.Tr><Table.Td colSpan={6}><Text size="xs" c="dimmed">The balance is written here when the engine run has ended.</Text></Table.Td></Table.Tr>
          )}
          {f.rows.map((r) => (
            <Table.Tr key={r.species} data-species={r.species}>
              <Table.Td>{SPECIES_LABEL[r.species] ?? r.species}</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{r.nu > 0 ? `+${r.nu}` : `−${-r.nu}`}</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{g5(r.Fin)}</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{g5(r.Fout)}</Table.Td>
              <Table.Td style={{ textAlign: "right" }}>{g5(r.generation)}</Table.Td>
              <Table.Td style={{ textAlign: "right" }} data-residual="">{ex(r.residual)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
}

function IsothermalCard({ kind, f, dH, busy, err }: {
  kind: "cstr" | "pfr"; f: ReactorFacts; dH: number | null; busy: boolean; err: string | null;
}): JSX.Element {
  const tank = kind === "cstr";
  const witness = tank ? CSTR_WITNESS : PFR_WITNESS;
  const closed = f.Da !== null ? (tank ? cstrConversion(f.Da) : pfrConversion(f.Da)) : null;
  const k = f.k ?? (f.Da !== null && f.tau !== null && f.tau > 0 ? f.Da / f.tau : null);
  return (
    <Box p="xs" style={CARD} data-card={`example-${kind}`}>
      <Title order={5}>{tank ? "Run 1. Isothermal stirred tank (engine run)" : "Run 2. Isothermal plug-flow reactor of the same volume (engine run)"}</Title>
      <Text size="sm" mt={4}>
        {tank
          ? "Equimolar acetic acid and ethanol enter a stirred tank held at the feed temperature.  The case is run as shipped."
          : "The same feed enters a tube of the same volume, held at the same temperature along its length.  The case is run as shipped."}
      </Text>
      <Running busy={busy} err={err} what={tank ? "solving the stirred tank" : "solving the tube"} />
      <OriginMark of="engine" run={liveRun(witness, busy, `${kind}:${f.X_kpi ?? "-"}`)}
        note={tank
          ? "the molar flows are stream rows (total flow times mole fraction); the extent, the rate, the conversion, the rate constant, the space time, the Damköhler number and the duty are kpis of the unit"
          : "the molar flows are stream rows (total flow times mole fraction); the conversion, the space time, the Damköhler number, the heat of reaction and the duty are kpis of the unit"} />
      <OriginMark of="page"
        arithmetic={tank
          ? "generation = ν_j ξ with the engine's ξ; residual = F_j0 − F_j + ν_j ξ; X from streams = (F_A0 − F_A)/F_A0; closed form X = Da/(1 + Da); (−r_A) V; ξ ΔH_rxn"
          : "ξ = F_A0 − F_A; generation = ν_j ξ; residual = F_j0 − F_j + ν_j ξ; X from streams = (F_A0 − F_A)/F_A0; k = Da/τ; closed form X = 1 − exp(−Da); ξ ΔH_rxn"}
        note={tank
          ? "the stoichiometric coefficients are those of the case's reaction; the heat of reaction is the kpi of Run 2, which the tank does not publish"
          : "the tube publishes no extent: the page takes it from the balance of ethanol, so that row closes by construction and the other three rows are the check"} />
      <SpeciesBalance f={f} tag={kind} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-design-table={kind}>
          {HEAD}
          <Table.Tbody>
            <Row what="reactor volume, V" value={g4(f.V)} unit="m³" by="engine" />
            <Row what="space time, τ" value={g4(f.tau)} unit="s" by="engine" />
            <Row what="rate constant at the reactor temperature, k" value={g4(k)} unit="1/s" by={tank ? "engine" : "page"} />
            <Row what="Damköhler number, Da = k τ" value={g5(f.Da)} unit="—" by="engine" />
            <Row what="reactor temperature" value={g4(f.T_out)} unit="K" by="engine" />
            <Row what="conversion of ethanol, X, reported by the unit" value={g5(f.X_kpi)} unit="—" by="engine" />
            <Row what="conversion from the streams, (F_A0 − F_A)/F_A0" value={g5(f.X_streams)} unit="—" by="page" />
            <Row what={tank ? "closed form, Da/(1 + Da)" : "closed form, 1 − exp(−Da)"} value={g5(closed)} unit="—" by="page" />
            <Row what="extent of reaction, ξ" value={g5(f.xi)} unit="mol/s" by={f.xiFrom ?? "page"} />
            {tank && <Row what="rate of consumption of ethanol at the outlet state, −r_A" value={g5(f.rate_kpi)} unit="mol/(m³ s)" by="engine" />}
            {tank && <Row what="generation term, (−r_A) V" value={g5(f.rateTimesV)} unit="mol/s" by="page" />}
            <Row what="duty, Q̇ (negative: heat removed)" value={g4(f.Q_kW)} unit="kW" by="engine" />
            <Row what={tank ? "heat of reaction, ΔH_rxn (kpi of Run 2)" : "heat of reaction, ΔH_rxn"} value={g4(tank ? dH : f.dHrxn_kJmol)} unit="kJ/mol" by="engine" />
            <Row what="extent times heat of reaction, ξ ΔH_rxn" value={g4(f.Q_fromExtent)} unit="kW" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        {tank
          ? "Each species closes: what enters, less what leaves, plus ν_j ξ is zero to the rounding of the run.  "
            + "The generation term (−r_A) V equals the extent, which is the design equation of the stirred tank read "
            + "backwards.  The conversion agrees with Da/(1 + Da), and the duty with the extent times the heat of reaction."
          : "The three species other than ethanol close with the extent taken from ethanol.  The conversion agrees "
            + "with 1 − exp(−Da) and is higher than that of the tank at the same Damköhler number, because the tube "
            + "works at every concentration between the inlet and the outlet and the tank only at the outlet one."}
      </Text>
    </Box>
  );
}

function BatchNote({ tube }: { tube: ReactorFacts }): JSX.Element {
  const k = tube.Da !== null && tube.tau !== null && tube.tau > 0 ? tube.Da / tube.tau : null;
  const t = k !== null && tube.X_kpi !== null && tube.X_kpi < 1 ? batchTime(k, tube.X_kpi) : null;
  return (
    <Box p="xs" style={CARD} data-card="example-batch">
      <Title order={5}>The batch reactor for the same conversion (closed form of the page)</Title>
      <OriginMark of={["page", "assumption"]}
        assumed="constant volume and temperature, the first-order rate of the two runs above"
        arithmetic="t = ln(1/(1 − X)) / k, with k = Da/τ and X of Run 2"
        note="no batch run stands behind this number; the rate constant and the conversion are the engine's" />
      <Text size="sm" mt={4} data-batch-time="">
        A batch of the same solution at the same temperature reaches the conversion of Run 2, {g5(tube.X_kpi)},
        in {g4(t)} s.  The space time of the tube is {g4(tube.tau)} s: at constant density each element of fluid in
        a plug-flow reactor is a batch that reacts for the space time.
      </Text>
    </Box>
  );
}

function AdiabaticCard({ f, dH, busy, err }: { f: ReactorFacts; dH: number | null; busy: boolean; err: string | null }): JSX.Element {
  const a = adiabaticFacts(f, dH);
  return (
    <Box p="xs" style={CARD} data-card="example-adiabatic">
      <Title order={5}>Run 3. The same tube, adiabatic (engine run)</Title>
      <Text size="sm" mt={4}>
        The tube of Run 2 with no heat exchanged through its wall: the engine integrates the temperature
        along the reactor together with the species.  The case is run as shipped.
      </Text>
      <Running busy={busy} err={err} what="solving the adiabatic tube" />
      <OriginMark of="engine" run={liveRun(ADIABATIC_WITNESS, busy, `adiabatic:${f.dT_rise ?? "-"}`)}
        note="the feed and outlet temperatures, the temperature rise and the duty are kpis and stream rows; the molar flows are stream rows" />
      <OriginMark of={["page", "assumption"]}
        assumed="a heat of reaction and a heat capacity of the mixture that do not vary between the feed and the outlet temperature"
        arithmetic="X = (F_A0 − F_A)/F_A0; ΔT_ad = ΔT / X; mean heat capacity = (−ΔH_rxn) y_A0 / ΔT_ad, with ΔH_rxn the kpi of Run 2"
        note="this unit publishes no conversion: the page reads it from the streams; the mean heat capacity is the value the engine's rise implies, not a property the engine reports" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-adiabatic-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="feed temperature, T_0" value={g5(f.T_in)} unit="K" by="engine" />
            <Row what="outlet temperature, T" value={g5(f.T_out)} unit="K" by="engine" />
            <Row what="temperature rise, T − T_0" value={g4(a.dT)} unit="K" by="engine" />
            <Row what="duty, Q̇" value={ex(f.Q_kW)} unit="kW" by="engine" />
            <Row what="conversion of ethanol from the streams, X" value={g5(a.X)} unit="—" by="page" />
            <Row what="largest residual of the four species balances" value={ex(f.worstResidual)} unit="mol/s" by="page" />
            <Row what="adiabatic temperature rise at complete conversion, ΔT / X" value={g4(a.perUnitConversion)} unit="K" by="page" />
            <Row what="mole fraction of ethanol in the feed, y_A0" value={g4(f.yA0)} unit="—" by="engine" />
            <Row what="mean molar heat capacity implied, (−ΔH_rxn) y_A0 X / ΔT" value={g4(a.cpImplied)} unit="J/(mol K)" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The heat of reaction is small, so the stream warms by a few kelvin.  The rate constant rises with the
        temperature along the tube, and the conversion is higher than that of the isothermal tube of Run 2 at
        the same volume.
      </Text>
    </Box>
  );
}


// ---- excess, yield and selectivity: four more engine runs (C771) -----------------

const NOTE_FLOWS = "the molar flows are stream rows (total flow times mole fraction) of the case run as shipped";

function YieldCard({ tank, tube, parallel, busy, err }: {
  tank: YieldFacts; tube: YieldFacts; parallel: YieldFacts; busy: boolean; err: string | null;
}): JSX.Element {
  const col = (f: YieldFacts, tag: string): JSX.Element => (
    <Table.Tr key={tag} data-yield-case={tag}>
      <Table.Td>{tag}</Table.Td>
      <Table.Td style={{ textAlign: "right" }}>{g4(f.X)}</Table.Td>
      <Table.Td style={{ textAlign: "right" }}>{g4(f.Y)}</Table.Td>
      <Table.Td style={{ textAlign: "right" }}>{g4(f.S_A)}</Table.Td>
      <Table.Td style={{ textAlign: "right" }}>{g4(f.S_DU)}</Table.Td>
      <Table.Td style={{ textAlign: "right" }}>{ex(f.identity)}</Table.Td>
    </Table.Tr>
  );
  return (
    <Box p="xs" style={CARD} data-card="example-yield">
      <Title order={5}>Run 5. Conversion, yield and selectivity of three networks (engine runs)</Title>
      <Text size="sm" mt={4}>
        The series network A → B → C of the shipped cases runs in a stirred tank and in a tube with the same rate
        constants, temperature and volume; B is the desired product.  The parallel network A → B and A → C is a
        conversion reactor whose two extents are given.  In all three the wanted step is 5 A → 3 B, so the maximum
        B from one mole of A is 3/5 of a mole.
      </Text>
      <Running busy={busy} err={err} what="solving the three selectivity cases" />
      <OriginMark of="engine" run={liveRun(SERIES_TANK_WITNESS, busy, `yield:${tank.FD ?? "-"}:${tube.FD ?? "-"}`)}
        note={NOTE_FLOWS} />
      <OriginMark of="page"
        arithmetic="X = (F_A0 − F_A)/F_A0; Y_B = F_B / (F_A0 · 3/5); S_B/A = F_B / ((F_A0 − F_A) · 3/5); S_B/C = F_B / F_C; the identity residual Y_B − S_B/A X"
        note="the coefficients 5 and 3 are those of the cases' first reaction" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-yield-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>case</Table.Th><Table.Th>conversion of A, X</Table.Th><Table.Th>yield of B on A fed, Y_B</Table.Th>
            <Table.Th>selectivity of B on A reacted, S_B/A</Table.Th><Table.Th>moles of B per mole of C, S_B/C</Table.Th>
            <Table.Th>Y_B − S_B/A X</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {col(tank, "series, stirred tank")}
            {col(tube, "series, tube")}
            {col(parallel, "parallel, conversion reactor")}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        At the same volume the tube converts more A and gives more B than the tank, and its fraction of the reacted
        A that is B is higher too, because the tank works everywhere at the outlet composition, where B is abundant
        and being consumed.  The identity Y = S X holds in every row.  The parallel case is given its extents instead of rates:
        its ratio of B to C is the ratio of the two extents, 0.12 to 0.04 kmol/h, as the case declares.
      </Text>
    </Box>
  );
}

function ExcessCard({ f, busy, err }: { f: ExcessFacts; busy: boolean; err: string | null }): JSX.Element {
  return (
    <Box p="xs" style={CARD} data-card="example-excess">
      <Title order={5}>Run 6. Hydrodealkylation of toluene with hydrogen in excess (engine run)</Title>
      <Text size="sm" mt={4}>
        Toluene + H₂ → benzene + CH₄ in a conversion reactor, 100 kmol/h of toluene and 300 kmol/h of hydrogen
        fed.  Toluene is the limiting reactant, as the case declares; one mole of it needs one mole of hydrogen.
      </Text>
      <Running busy={busy} err={err} what="solving the hydrodealkylation reactor" />
      <OriginMark of="engine" run={liveRun(EXCESS_WITNESS, busy, `excess:${f.XA ?? "-"}`)}
        note={`${NOTE_FLOWS}; the conversion is a kpi of the unit`} />
      <OriginMark of="page"
        arithmetic="F_B^st = F_A0 ν_B/ν_A; percent excess = 100 (F_B0 − F_B^st)/F_B^st; X_A and X_B from the streams; X_A/(1 + excess)" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-excess-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="toluene fed, F_A0" value={g4(f.FA0 === null ? null : f.FA0 / 1000 * 3600)} unit="kmol/h" by="engine" />
            <Row what="hydrogen fed, F_B0" value={g4(f.FB0 === null ? null : f.FB0 / 1000 * 3600)} unit="kmol/h" by="engine" />
            <Row what="hydrogen the toluene fed would consume, F_B^st" value={g4(f.FBst === null ? null : f.FBst / 1000 * 3600)} unit="kmol/h" by="page" />
            <Row what="percent excess of hydrogen" value={g4(f.excessPct)} unit="%" by="page" />
            <Row what="conversion of toluene, reported by the unit" value={g4(f.X_kpi)} unit="—" by="engine" />
            <Row what="conversion of toluene from the streams" value={g4(f.XA)} unit="—" by="page" />
            <Row what="conversion of hydrogen from the streams" value={g4(f.XB)} unit="—" by="page" />
            <Row what="conversion of toluene over (1 + excess)" value={g4(f.XB_predicted)} unit="—" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm">
        The hydrogen is fed at three times its need, a 200 % excess, and the unit converts three quarters of the
        toluene; the hydrogen, being in excess, is converted only a quarter.  The conversion of the excess reactant
        is the conversion of the limiting one divided by one plus the excess.
      </Text>
    </Box>
  );
}

// ---- the problems: statement, then the worked solution, apart and folded -----

const f1 = (v: number): string => v.toFixed(1);
const f3 = (v: number): string => v.toFixed(3);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const B = REACTOR_PROBLEM;
  const b = solveBatch(), k = solveTank(), u = solveTube(), h = solveHeat(), e = solveExcess(), y = solveYield();
  return {
    1: {
      lines: [
        `Constant volume and first order: t = ln(1/(1 − X)) / k.`,
        `X = ${B.X.toFixed(2)}: t = ln(1/${g3(1 - B.X)}) / ${B.k} = ${f1(b.t)} s.`,
        `X = ${B.Xhigh}: t = ln(1/${g3(1 - B.Xhigh)}) / ${B.k} = ${f1(b.tHigh)} s, twice the first: each tenfold reduction of the remaining A takes the same time.`,
        `The initial concentration does not appear: both times are unchanged when the charge is diluted.`,
      ],
      error: `Taking the rate as constant at its initial value gives t = X/k = ${f1(b.wrong)} s, less than half the answer: `
        + "the rate falls as A is consumed, and the integral of the design equation accounts for it.",
    },
    2: {
      lines: [
        `F_A0 = v_0 C_A0 = ${B.v0}×10⁻³ m³/s × ${B.CA0 * 1000} mol/m³ = ${f1(k.FA0)} mol/s.`,
        `Rate at the outlet state: −r_A = k C_A0 (1 − X) = ${B.k} × ${B.CA0 * 1000} × ${g3(1 - B.X)} = ${f1(k.rateOut)} mol/(m³ s).`,
        `V = F_A0 X / (−r_A) = ${f1(k.FA0)} × ${B.X.toFixed(2)} / ${f1(k.rateOut)} = ${f3(k.V)} m³.`,
        `Two equal tanks: 1 − X = (1 + k τ)⁻², so k τ = 1/√${g3(1 - B.X)} − 1 = ${f3(k.tau2 * B.k)} and τ = ${f1(k.tau2)} s per tank.`,
        `Each tank: v_0 τ = ${f3(k.V2each)} m³; total ${f3(k.V2)} m³, ${g3(k.V2 / k.V)} of the single tank.`,
      ],
      error: `Evaluating the rate at the feed concentration gives V = ${f3(k.wrong)} m³, ten times too small: `
        + "the contents of a stirred tank are at the outlet concentration.",
    },
    3: {
      lines: [
        `V = F_A0 ∫ dX/(−r_A) = (v_0 / k) ln(1/(1 − X)) = ${B.v0}×10⁻³ × ${f1(u.tau)} = ${f3(u.V)} m³.`,
        `Tank of Problem 2 over tube: ${f3(solveTank().V)} / ${f3(u.V)} = ${g3(u.ratio)}.`,
        `One tube: (π/4) × ${B.tubeD / 1000}² × ${B.tubeL} = ${(u.oneTube * 1000).toFixed(3)}×10⁻³ m³.`,
        `Tubes: ${f3(u.V)} / ${(u.oneTube * 1000).toFixed(3)}×10⁻³ = ${f1(u.V / u.oneTube)}, so ${u.tubes} tubes.`,
      ],
      error: "Using the decimal logarithm in place of the natural one gives a volume 2.3 times too small.  "
        + "The space time of the tube equals the batch time of Problem 1 only because the density is constant.",
    },
    4: {
      lines: [
        `ΔT_ad = (−ΔH_rxn) C_A0 / (ρ c_p) = ${-B.dH}×10³ kJ/kmol × ${B.CA0.toFixed(1)} kmol/m³ / (${B.rho} × ${B.cp} kJ/(m³ K)) = ${f1(h.dTad)} K.`,
        `At X = ${B.X.toFixed(2)}: T = ${B.T0} + ${f1(h.dTad)} × ${B.X.toFixed(2)} = ${f1(h.Tout)} °C, a rise of ${f1(h.dT)} K.`,
        `Isothermal duty: Q̇ = F_A0 X ΔH_rxn = ${f1(solveTank().FA0)} mol/s × ${B.X.toFixed(2)} × (${B.dH} kJ/mol) = ${f1(h.Q)} kW: ${f1(-h.Q)} kW are removed.`,
        `The volume of Problem 3 holds only for the isothermal reactor: in the adiabatic one the rate constant rises with the temperature along the tube.`,
      ],
      error: "Mixing kJ per mol with kmol per m³ loses a factor of 1000 in the rise.  The adiabatic temperature "
        + "rise is that of complete conversion; the rise of the reactor is its product with the conversion reached.",
    },
    5: {
      lines: [
        `CO needs 2 mol of H₂ per mol: the feed of CO would consume ${B.exCO} × 2 = ${f1(e.need)} mol/s of H₂, and ${B.exH2} mol/s are fed, so CO is limiting.`,
        `Percent excess of H₂ = 100 (${B.exH2} − ${f1(e.need)}) / ${f1(e.need)} = ${f1(e.excessPct)} %.`,
        `Extent ξ = ${B.exCO} × ${B.exX.toFixed(2)} = ${f1(B.exCO * B.exX)} mol/s; H₂ consumed 2ξ = ${f1(2 * B.exCO * B.exX)} mol/s, so X(H₂) = ${f1(2 * B.exCO * B.exX)}/${B.exH2} = ${g3(e.XB)}, equal to ${B.exX.toFixed(2)}/(1 + ${g3(e.excessPct / 100)}).`,
        `Outlet: CO ${f1(e.CO)}, H₂ ${f1(e.H2)}, CH₃OH ${f1(e.MeOH)} mol/s.`,
      ],
      error: `Taking the excess over the H₂ that reacted, ${f1(2 * B.exCO * B.exX)} mol/s, in place of the amount the whole CO feed would need, `
        + "makes the excess depend on the conversion; the excess is a property of the feed alone.",
    },
    6: {
      lines: [
        `X = (${B.ylFA0} − ${B.ylFA}) / ${B.ylFA0} = ${g3(y.X)}.`,
        `Yield of D on the A fed: ${B.ylFD} / ${B.ylFA0} = ${g3(y.Y)}.`,
        `Selectivity of D on the A reacted: ${B.ylFD} / (${B.ylFA0} − ${B.ylFA}) = ${g3(y.S)}.`,
        `D per U: ${B.ylFD} / ${B.ylFU} = ${g3(y.ratio)}.  Check: ${g3(y.S)} × ${g3(y.X)} = ${g3(y.S * y.X)} = Y.  Mole balance: ${B.ylFA0} − ${B.ylFA} − ${B.ylFD} − ${B.ylFU} = ${f1(y.closure)}.`,
      ],
      error: `The same reactor has a yield of ${g3(y.Y)} on one basis and ${g3(y.S)} on the other: a quoted yield means nothing until `
        + "the base (reactant fed or reactant reacted) is stated.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed="the reaction, the rate constant, the feed and the property values given in the statements"
        arithmetic="the design equations and the energy balance of the sections above, evaluated on the numbers of each statement"
        note="the problems are on a state that appears nowhere else in the chapter; their solutions are the page's arithmetic" />
      {REACTOR_PROBLEMS.map((p) => (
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
export function reactorBlocks(parts: {
  figure: React.ReactNode; variants: React.ReactNode; tank: React.ReactNode; tube: React.ReactNode;
  batch: React.ReactNode; adiabatic: React.ReactNode; problems: React.ReactNode;
  yields?: React.ReactNode; excess?: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: REACTOR_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("mole-balance", 1, bench(parts.figure)),
    section("extent", 2),
    section("excess-yield", 3, ...(parts.excess ? [bench(parts.excess)] : []), ...(parts.yields ? [bench(parts.yields)] : [])),
    section("batch", 4),
    section("cstr", 5),
    section("pfr", 6),
    section("energy", 7),
    section("variants", 8, bench(parts.variants)),
    section("example", 9, bench(parts.tank), bench(parts.tube), bench(parts.batch), bench(parts.adiabatic)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export interface ReactorRuns {
  cstr: RunResult | null; pfr: RunResult | null; adiabatic: RunResult | null;
  /** the four runs of the step on excess, yield and selectivity (C771) */
  seriesTank?: RunResult | null; seriesTube?: RunResult | null; parallel?: RunResult | null; hda?: RunResult | null;
}

export function ReactorBalancesTool({ results }: { results?: ReactorRuns | null } = {}): JSX.Element {
  const live = results === undefined;
  const runT = useMethodRun(live ? CSTR_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const runP = useMethodRun(live ? PFR_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const runA = useMethodRun(live ? ADIABATIC_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const runST = useMethodRun(live ? SERIES_TANK_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const runSP = useMethodRun(live ? SERIES_TUBE_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const runPar = useMethodRun(live ? PARALLEL_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const runH = useMethodRun(live ? EXCESS_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const yTank = yieldFacts(live ? runST.result : results?.seriesTank);
  const yTube = yieldFacts(live ? runSP.result : results?.seriesTube);
  const yPar = yieldFacts(live ? runPar.result : results?.parallel);
  const exc = excessFacts(live ? runH.result : results?.hda);
  const busyY = live && (runST.busy || runSP.busy || runPar.busy);
  const errY = live ? runST.err ?? runSP.err ?? runPar.err : null;
  const tube = reactorFacts(live ? runP.result : results?.pfr);
  const dH = tube.dHrxn_kJmol;
  const tank = reactorFacts(live ? runT.result : results?.cstr, dH);
  const adia = reactorFacts(live ? runA.result : results?.adiabatic, dH);
  const busyT = live && runT.busy, busyP = live && runP.busy, busyA = live && runA.busy;

  const doc: LessonDoc = {
    form: "handbook",
    title: "Mole and energy balances of a chemical reactor",
    question: REACTOR_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          One first-order liquid reaction at {g4(tank.T_out)} K with a space time of {g4(tank.tau)} s: conversion {g4(tank.X_kpi)} in
          a stirred tank and {g4(tube.X_kpi)} in a plug-flow reactor of the same volume.
        </Text>
        <OriginMark of="engine" run={liveRun(CSTR_WITNESS, busyT || busyP, `open:${tank.X_kpi ?? "-"}:${tube.X_kpi ?? "-"}`)}
          note="kpis of the two isothermal runs of the worked example" />
      </Group>
    ),
    steps: REACTOR_STEPS,
    quiz: [],
    limits: REACTOR_LIMITS,
    blocks: reactorBlocks({
      figure: <BalanceFigure />,
      variants: <VariantsFigure />,
      tank: <IsothermalCard kind="cstr" f={tank} dH={dH} busy={busyT} err={live ? runT.err : null} />,
      tube: <IsothermalCard kind="pfr" f={tube} dH={dH} busy={busyP} err={live ? runP.err : null} />,
      batch: <BatchNote tube={tube} />,
      adiabatic: <AdiabaticCard f={adia} dH={dH} busy={busyA} err={live ? runA.err : null} />,
      problems: <Problems />,
      yields: <YieldCard tank={yTank} tube={yTube} parallel={yPar} busy={busyY} err={errY} />,
      excess: <ExcessCard f={exc} busy={live && runH.busy} err={live ? runH.err : null} />,
    }),
  };
  return <LessonDocument tool="reactor-balances" doc={doc} />;
}
