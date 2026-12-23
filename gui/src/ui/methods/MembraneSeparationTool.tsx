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
  MembraneSeparationTool -- the chapter "The membrane as a separator", the
  FIRST chapter of the Membranes family (tool id `membrane-separation`;
  BACKLOG C674, step-0 verdict S1 of 2026-12-12), in the handbook form
  (lessonDocument.tsx).

  THE TASK, in one sentence: given a feed and a selective barrier, the
  student writes the balances that hold for every membrane process, names
  the driving force and flux law of each variant, and sees where the wall
  concentration differs from the bulk -- before any batch calculation.

  WHAT IS THE ENGINE'S AND WHAT IS THE PAGE'S.  The worked example is a live
  run of steady/membranes/membrane01_RO_NaCl_seawater as shipped
  (membraneSeparationFacts.separationFacts).  The masses of water and salt,
  the closures, the molar stage cut, the intrinsic rejection and the
  van 't Hoff test of the flux law are arithmetic of the page on engine
  numbers, each under an origin mark that says so.  The engine has no gas
  separation or pervaporation unit; the four problems are balances of the
  page on the numbers of each statement.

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
  SEPARATION_LIMITS, SEPARATION_OPENING, SEPARATION_PROBLEM, SEPARATION_PROBLEMS, SEPARATION_STEPS,
} from "./membraneSeparationLesson.js";
import {
  DECLARED, SEPARATION_WITNESS, separationFacts, solveBrackish, solveGas, solvePolarised, solveStack,
  type SeparationFacts,
} from "./membraneSeparationFacts.js";

export const SEPARATION_THEORY_LABEL = "sec:membrane-separation";

const sig = (n: number) => (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "—";
const g3 = sig(3), g4 = sig(4);
/** Five figures; a number below 1e-3 in exponent form, so a small flow does not print as a row of zeros. */
const g5 = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? (v !== 0 && Math.abs(v) < 1e-3 ? v.toExponential(4) : String(Number(v.toPrecision(5)))) : "—";
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const NO_OVERRIDES: readonly DictOverride[] = [];

function liveRun(busy: boolean, key: string): EngineRun {
  return { mode: "live", case: SEPARATION_WITNESS, busy, runKey: key };
}

// ---- figure 1: the system, for every variant -----------------------------------

/** The separator as a schematic: feed, retentate and permeate across a barrier. */
function SeparatorFigure(): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 9, fill: ink } as const;
  const tb = { fontSize: 10, fill: ink, fontWeight: 700 } as const;
  const arrow = (x1: number, y1: number, x2: number, y2: number): JSX.Element => (
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={ink} strokeWidth={1.4} markerEnd="url(#sep-arrow)" />
  );
  return (
    <Box px="sm" py={8} style={CARD} data-card="separator-figure" data-figure-bench="">
      <svg viewBox="0 0 540 210" width="100%" style={{ maxWidth: 640, display: "block" }} role="img"
        aria-label="A feed enters a channel, a selective barrier passes the permeate to a second channel, and the retentate leaves the feed channel">
        <defs>
          <marker id="sep-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
            <path d="M0,0 L7,3.5 L0,7 z" fill={ink} />
          </marker>
        </defs>
        <rect x={84} y={30} width={332} height={148} fill="none" stroke={ink} strokeWidth={0.8} strokeDasharray="5 3" />
        <text x={88} y={24} {...t}>system boundary: the module</text>
        <rect x={96} y={44} width={308} height={56} fill="var(--mantine-color-blue-1)" opacity={0.45} />
        <rect x={96} y={100} width={308} height={62} fill="var(--mantine-color-teal-1)" opacity={0.45} />
        <line x1={96} y1={100} x2={404} y2={100} stroke={ink} strokeWidth={3.2} strokeDasharray="7 3" />
        <text x={250} y={58} textAnchor="middle" {...t}>feed channel: bulk concentration c_b</text>
        <text x={250} y={92} textAnchor="middle" {...t}>wall layer: c_m &gt; c_b</text>
        {[150, 250, 350].map((x) => (
          <g key={x}>{arrow(x, 104, x, 124)}</g>
        ))}
        <text x={250} y={142} textAnchor="middle" {...t}>flux J_i = L_i × driving force</text>
        <text x={250} y={156} textAnchor="middle" {...t}>permeate channel</text>
        {arrow(14, 72, 94, 72)}
        <text x={14} y={42} {...tb}>Feed</text>
        <text x={14} y={56} {...t}>m_F, c_F, p_F</text>
        {arrow(406, 72, 486, 72)}
        <text x={422} y={42} {...tb}>Retentate</text>
        <text x={422} y={56} {...t}>m_R, c_R, p_R</text>
        {arrow(406, 134, 486, 134)}
        <text x={422} y={152} {...tb}>Permeate</text>
        <text x={422} y={166} {...t}>m_P, c_P, p_P</text>
        <text x={250} y={196} textAnchor="middle" {...t}>m_F = m_P + m_R   and   m_F w_F,i = m_P w_P,i + m_R w_R,i, for every component i</text>
      </svg>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        One module as a separator, for every variant of the chapter.  m is a mass flow in kg/s, w a mass
        fraction in kg/kg, c a concentration in kmol/m³ and p a pressure in Pa; the subscripts F, R and P
        mark feed, retentate and permeate, and i a component.  The barrier is drawn dashed; c_b is the
        concentration in the bulk of the feed channel and c_m the concentration at the barrier wall.
      </Text>
      <OriginMark of="page" note="a schematic of the system; it holds no number" />
    </Box>
  );
}

// ---- figure 2: concentration polarisation ----------------------------------------

function PolarisationFigure(): JSX.Element {
  const ink = "currentColor";
  const t = { fontSize: 9, fill: ink } as const;
  const pts: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const s = i / 40;                           // 0 at the wall, 1 at the edge of the layer
    pts.push(`${(96 + s * 190).toFixed(1)},${(40 + (1 - Math.exp(-4 * s)) * 38).toFixed(1)}`);
  }
  return (
    <Box px="sm" py={8} style={CARD} data-card="polarisation-figure" data-figure-bench="">
      <svg viewBox="0 0 420 190" width="100%" style={{ maxWidth: 480, display: "block" }} role="img"
        aria-label="Concentration of the retained species against distance from the membrane: highest at the wall, falling to the bulk value across the boundary layer">
        <line x1={40} y1={150} x2={380} y2={150} stroke={ink} strokeWidth={1} />
        <line x1={40} y1={20} x2={40} y2={150} stroke={ink} strokeWidth={1} />
        <rect x={92} y={20} width={4} height={130} fill={ink} opacity={0.75} />
        <text x={94} y={14} textAnchor="middle" {...t}>membrane</text>
        <polyline points={pts.join(" ")} fill="none" stroke="var(--mantine-color-blue-7)" strokeWidth={2} />
        <line x1={96} y1={78} x2={380} y2={78} stroke={ink} strokeWidth={0.8} strokeDasharray="4 3" />
        <line x1={286} y1={150} x2={286} y2={84} stroke={ink} strokeWidth={0.8} strokeDasharray="4 3" />
        <line x1={44} y1={132} x2={92} y2={132} stroke={ink} strokeWidth={1.4} />
        <text x={102} y={36} {...t}>c_m, at the wall</text>
        <text x={300} y={72} {...t}>c_b, bulk of the channel</text>
        <text x={46} y={126} {...t}>c_P</text>
        <text x={190} y={166} textAnchor="middle" {...t}>distance from the membrane, y</text>
        <text x={288} y={162} textAnchor="middle" {...t}>δ</text>
        <text x={190} y={124} textAnchor="middle" {...t}>boundary layer of thickness δ</text>
        <text x={190} y={136} textAnchor="middle" {...t}>convection to the wall = back-diffusion</text>
        <text x={14} y={85} textAnchor="middle" {...t} transform="rotate(-90 14 85)">concentration of the retained species</text>
      </svg>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        Concentration polarisation of a retained species.  The permeate carries the solute toward the
        wall at the rate J_v c; diffusion carries it back at D dc/dy; at steady state the two balance
        across the layer of thickness δ = D/k, and the concentration at the wall, c_m, exceeds that of the
        bulk, c_b.  The permeate concentration c_P is below both.
      </Text>
      <OriginMark of="page" note="a schematic of the film model; the curve is drawn, not computed" />
    </Box>
  );
}

// ---- figure 3: the variants ---------------------------------------------------------

/** The seven variants as data: a test reads the cells. */
export const VARIANTS = [
  { id: "mf", name: "Microfiltration", permeates: "water and dissolved species", retained: "suspended particles, cells",
    force: "pressure difference", law: "J_v = Δp / (μ (R_m + R_f))", where: "Batch filtration (flux decline by fouling)", chapter: "batch-membrane" },
  { id: "uf", name: "Ultrafiltration", permeates: "water and small solutes", retained: "macromolecules, colloids",
    force: "pressure difference", law: "J_v = Δp / (μ (R_m + R_f)); gel layer at the wall", where: "Batch filtration; case membrane19 (gel polarisation)", chapter: "batch-membrane" },
  { id: "nf", name: "Nanofiltration", permeates: "water, monovalent ions", retained: "multivalent ions, organic solutes",
    force: "pressure less osmotic pressure", law: "J_w = A (Δp − Δπ); J_s = B (c_m − c_P)", where: "Batch filtration; engine cases membrane02, membrane10, membrane12", chapter: "batch-membrane" },
  { id: "ro", name: "Reverse osmosis", permeates: "water", retained: "dissolved salts and small solutes",
    force: "pressure less osmotic pressure", law: "J_w = A (Δp − Δπ); J_s = B (c_m − c_P)", where: "The worked example of this chapter (membrane01)", chapter: "this" },
  { id: "gs", name: "Gas separation", permeates: "the faster gas", retained: "the slower gas",
    force: "partial-pressure difference", law: "J_i = (Π_i / ℓ) (p_F x_i − p_P y_i)", where: "Problem 3 (no engine unit)", chapter: "none" },
  { id: "pv", name: "Pervaporation", permeates: "the more permeable liquid component, as vapour", retained: "the other liquid components",
    force: "activity difference (vapour pressure, vacuum on the permeate)", law: "J_i = (Π_i / ℓ) (γ_i x_i p_i,sat − y_i p_P)", where: "Balances of this chapter only (no engine unit)", chapter: "none" },
  { id: "ed", name: "Electrodialysis", permeates: "ions, through charged membranes", retained: "water and uncharged species",
    force: "electric potential (current)", law: "n_ion = ξ N I / (z F)", where: "Problem 4; engine cases ed01, edbatch01 (electrodialysis stack)", chapter: "engine" },
] as const;

function VariantsFigure(): JSX.Element {
  return (
    <Box px="sm" py={8} style={CARD} data-card="variants-figure" data-figure-bench="">
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-variants-table="" style={{ minWidth: 820 }}>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Variant</Table.Th><Table.Th>Passes through</Table.Th><Table.Th>Held back</Table.Th>
              <Table.Th>Driving force</Table.Th><Table.Th>Flux law</Table.Th><Table.Th>Treated in</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {VARIANTS.map((v) => (
              <Table.Tr key={v.id} data-variant={v.id}>
                <Table.Th>{v.name}</Table.Th><Table.Td>{v.permeates}</Table.Td><Table.Td>{v.retained}</Table.Td>
                <Table.Td>{v.force}</Table.Td><Table.Td ff="monospace">{v.law}</Table.Td><Table.Td>{v.where}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4} data-figure-caption="">
        The membrane processes by what crosses the barrier, the driving force and the flux law.  J_v and
        J_w are volume fluxes in m/s, J_s and J_i molar fluxes in kmol/(m² s); Δp and Δπ are the pressure
        and osmotic-pressure differences in Pa; μ is the viscosity in Pa s and R_m and R_f the resistances
        of membrane and deposit in 1/m; Π_i is a permeability and ℓ the thickness of the selective layer;
        ξ is the current efficiency, N the number of cell pairs, I the current in A, z the charge number
        and F the Faraday constant.  The balances of the first two sections hold in every row.
      </Text>
      <OriginMark of={["reference", "page"]}
        note="the division into these processes follows the membrane-technology textbooks of the list below; the wording of the cells and the assignment of engine cases to rows are the page's" />
    </Box>
  );
}

// ---- the worked example: one RO element -----------------------------------------------

function Cell({ v, f = g4 }: { v: number | null; f?: (n: number | null) => string }): JSX.Element {
  return <Table.Td style={{ textAlign: "right" }}>{f(v)}</Table.Td>;
}

function BalanceTable({ f }: { f: SeparationFacts }): JSX.Element {
  const rel = (d: number | null, base: number | null): number | null =>
    d !== null && base !== null && base !== 0 ? d / base : null;
  const rows: { what: string; unit: string; by: string; vals: (number | null)[]; res: number | null; fmt?: (n: number | null) => string }[] = [
    { what: "total mass flow", unit: "kg/s", by: "engine", vals: [f.feed.total, f.permeate.total, f.retentate.total], res: rel(f.closure.total, f.feed.total) },
    { what: "water", unit: "kg/s", by: "page", vals: [f.feed.water, f.permeate.water, f.retentate.water], res: rel(f.closure.water, f.feed.water) },
    { what: "salt (NaCl)", unit: "kg/s", by: "page", vals: [f.feed.salt, f.permeate.salt, f.retentate.salt], res: rel(f.closure.salt, f.feed.salt), fmt: g4 },
    { what: "salt mass fraction", unit: "kg/kg", by: "page", vals: [f.feed.wSalt, f.permeate.wSalt, f.retentate.wSalt], res: null, fmt: g4 },
  ];
  return (
    <Box style={SCROLL}>
      <Table withTableBorder withColumnBorders fz="xs" data-balance-table="">
        <Table.Thead><Table.Tr>
          <Table.Th>quantity</Table.Th><Table.Th>unit</Table.Th><Table.Th>feed</Table.Th><Table.Th>permeate</Table.Th>
          <Table.Th>retentate</Table.Th><Table.Th>(feed − permeate − retentate) / feed</Table.Th><Table.Th>origin</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {rows.map((r) => (
            <Table.Tr key={r.what} data-number-of={r.by}>
              <Table.Td>{r.what}</Table.Td><Table.Td>{r.unit}</Table.Td>
              {r.vals.map((v, i) => <Cell key={i} v={v} f={r.fmt ?? g5} />)}
              <Table.Td style={{ textAlign: "right" }}>{r.res === null ? "—" : g3(r.res)}</Table.Td>
              <Table.Td>{r.by}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Box>
  );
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

const pct = (v: number | null): string => (v === null ? "—" : g4(v * 100));
const spread = (xs: number[]): number => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return (Math.max(...xs) - Math.min(...xs)) / m;
};

function ExampleCard({ f, busy, err }: { f: SeparationFacts; busy: boolean; err: string | null }): JSX.Element {
  const key = `${f.recovery ?? "-"}`;
  const n = f.nodes;
  const labels = ["feed end", "middle", "retentate end"];
  const bar = (p: number): string => g4(p / 1e5);
  const nodeRow = (what: string, unit: string, by: string, get: (x: (typeof n)[number]) => string): JSX.Element => (
    <Table.Tr key={what} data-number-of={by}>
      <Table.Td>{what}</Table.Td><Table.Td>{unit}</Table.Td>
      {n.map((x, i) => <Table.Td key={i} style={{ textAlign: "right" }}>{get(x)}</Table.Td>)}
      <Table.Td>{by}</Table.Td>
    </Table.Tr>
  );
  return (
    <Box p="xs" style={CARD} data-card="example-ro">
      <Title order={5}>One spiral-wound reverse-osmosis element (engine run)</Title>
      <Text size="sm" mt={4}>
        A sodium chloride solution at 25 °C and 55 bar enters one element; the permeate leaves at
        atmospheric pressure.  The case is run as shipped.
      </Text>
      {busy && <Group gap={6}><Loader size="xs" /><Text size="xs" c="dimmed">solving the module</Text></Group>}
      {err && <Text size="xs" c="red" ff="monospace">{err}</Text>}
      <Title order={6} mt="xs">Balances on water and salt</Title>
      <OriginMark of="engine" run={liveRun(busy, `bal:${key}`)}
        note="the total mass flows and the molar flows and compositions of the three streams are rows of the run" />
      <OriginMark of="page"
        arithmetic="mass of a component = molar flow × mole fraction × molar mass (18.015 kg/kmol for water, 58.44 for NaCl); salt mass fraction = salt / (salt + water); the residual is the feed less the two outlets, over the feed"
        note="the masses of water and salt, their fractions and the residuals are the page's arithmetic on engine numbers" />
      <BalanceTable f={f} />
      <Text size="sm">
        The feed equals the sum of the two outlets for the total mass, for the water and for the salt, to
        round-off.  The element creates and consumes neither; it moves water through the barrier and leaves
        most of the salt in the retentate.
      </Text>
      <Title order={6} mt="xs">Recovery and rejection</Title>
      <OriginMark of="engine" run={liveRun(busy, `perf:${key}`)}
        note="the recovery, the observed rejection, the mean flux, the mean polarisation index and the feed density are kpis of the run" />
      <OriginMark of="page"
        arithmetic="molar stage cut = permeate molar flow / feed molar flow; water recovery = water in the permeate / water in the feed; 1 − w_P/w_F on the salt mass fractions; intrinsic rejection = 1 − (1 − R_obs)/(1 + Γ); area = permeate mass flow / (J_w ρ_feed)"
        note="the stage cut, the water recovery, the intrinsic rejection and the area are the page's arithmetic on engine numbers" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-performance-table="">
          {HEAD}
          <Table.Tbody>
            <Row what="recovery Y, permeate volume flow / feed volume flow" value={pct(f.recovery)} unit="%" by="engine" />
            <Row what="stage cut θ, permeate molar flow / feed molar flow" value={pct(f.molarCut)} unit="%" by="page" />
            <Row what="water recovery, water in the permeate / water in the feed" value={pct(f.waterRecovery)} unit="%" by="page" />
            <Row what="observed rejection of salt, R_obs" value={pct(f.R_obs)} unit="%" by="engine" />
            <Row what="1 − w_P / w_F on the salt mass fractions" value={pct(f.R_obs_page)} unit="%" by="page" />
            <Row what="polarisation index Γ, mean along the channel" value={g4(f.Gamma_avg)} unit="—" by="engine" />
            <Row what="intrinsic rejection of salt, R_int (from the mean index)" value={pct(f.R_int)} unit="%" by="page" />
            <Row what="mean water flux, J_w" value={g4(f.J_avg === null ? null : f.J_avg * 1e5)} unit="10⁻⁵ m/s" by="engine" />
            <Row what="mean water flux, J_w" value={g4(f.fluxLMH)} unit="L/(m² h)" by="page" />
            <Row what="density of the feed, ρ_feed" value={g5(f.rho_feed)} unit="kg/m³" by="engine" />
            <Row what="membrane area, permeate mass flow / (J_w ρ_feed)" value={g4(f.area)} unit="m²" by="page" />
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" data-recovery-note="">
        Three fractions of the feed that permeates carry three values, each under its own definition.  The
        recovery is a ratio of volumes: the engine takes the permeate volume as J_w times the area and
        converts it to mass at the density of the feed, so the permeate mass flow over the feed mass flow
        equals the recovery.  The stage cut counts moles and the water recovery counts only water.  They
        differ because water, salt and the mixture have different molar masses and the permeate is almost
        pure water.  The observed rejection agrees with one minus the ratio of the salt mass fractions.
        The intrinsic rejection is higher, because the permeate is compared with the wall concentration,
        which exceeds that of the bulk by the factor 1 + Γ.
      </Text>
      <Title order={6} mt="xs">The flux law with the wall concentration</Title>
      <OriginMark of="engine" run={liveRun(busy, `prof:${key}`)}
        note="the flux, the bulk concentration, the polarisation index and the bulk pressure at each point are columns of the run's profile along the channel; the permeate pressure is that of the permeate stream" />
      <OriginMark of="page"
        arithmetic="c_m = c_b (1 + Γ); π = ν c R T with ν = 2, c in mol/m³ and T = 298.15 K; net force = (p_b − p_P) − π; implied permeability = J_w / net force"
        note="the wall concentration, the osmotic pressures, the net forces and the implied permeabilities are the page's arithmetic on engine numbers" />
      <OriginMark of="assumption" note="the water permeability of the membrane record is an input of the case"
        assumed={<>the water permeability of the membrane record SW30HR, {g3(DECLARED.A_record * 1e6)} × 10⁻⁶ m/(s bar),
          is declared by the case&apos;s membrane record, fitted to this case; it is an input and not a result</>} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-profile-table="">
          <Table.Thead><Table.Tr>
            <Table.Th>quantity</Table.Th><Table.Th>unit</Table.Th>
            {labels.map((l) => <Table.Th key={l}>{l}</Table.Th>)}<Table.Th>origin</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>
            {nodeRow("position along the channel, z", "m", "engine", (x) => g3(x.z))}
            {nodeRow("water flux, J_w", "10⁻⁵ m/s", "engine", (x) => g4(x.J * 1e5))}
            {nodeRow("bulk concentration of salt, c_b", "kmol/m³", "engine", (x) => g4(x.c_b))}
            {nodeRow("polarisation index, Γ", "—", "engine", (x) => g4(x.Gamma))}
            {nodeRow("wall concentration, c_b (1 + Γ)", "kmol/m³", "page", (x) => g4(x.c_m))}
            {nodeRow("pressure difference across the membrane, Δp", "bar", "engine", (x) => bar(x.P_b - (f.permeate.P ?? 0)))}
            {nodeRow("osmotic pressure at the wall, π_m", "bar", "page", (x) => bar(x.pi_m))}
            {nodeRow("net driving force, Δp − π_m", "bar", "page", (x) => bar(x.net_m))}
            {nodeRow("implied permeability, J_w / (Δp − π_m)", "10⁻⁶ m/(s bar)", "page", (x) => g4(x.A_m))}
            {nodeRow("osmotic pressure at the bulk, π_b", "bar", "page", (x) => bar(x.pi_b))}
            {nodeRow("net driving force on the bulk value, Δp − π_b", "bar", "page", (x) => bar(x.net_b))}
            {nodeRow("implied permeability on the bulk value", "10⁻⁶ m/(s bar)", "page", (x) => g4(x.A_b))}
          </Table.Tbody>
        </Table>
      </Box>
      {n.length === 3 ? (
        <Text size="sm" data-profile-note="">
          With the wall concentration the permeability the flux implies is {g4(n[0]!.A_m)}, {g4(n[1]!.A_m)} and
          {" "}{g4(n[2]!.A_m)} × 10⁻⁶ m/(s bar) at the three points, a spread of {g3(spread(n.map((x) => x.A_m)) * 100)} %,
          and it is the record&apos;s {g3(DECLARED.A_record * 1e6)} × 10⁻⁶ to within {g3(Math.max(...n.map((x) => Math.abs(x.A_m / (DECLARED.A_record * 1e6) - 1))) * 100)} %.
          With the bulk concentration it is {g4(n[0]!.A_b)}, {g4(n[1]!.A_b)} and {g4(n[2]!.A_b)} × 10⁻⁶: a
          different value at each point, {g3(spread(n.map((x) => x.A_b)) * 100)} % apart, and
          {" "}{g3((1 - n[0]!.A_b / n[0]!.A_m) * 100)} % below the record at the feed end.  The osmotic pressure
          at the wall is the one the flux obeys; the flux calculated from the bulk concentration is too high
          by the ratio of the two net forces, {g3(n[0]!.net_b / n[0]!.net_m)} at the feed end, and that ratio
          grows along the channel: the excess of osmotic pressure at the wall falls with the flux, but the net force falls by a larger fraction.
        </Text>
      ) : (
        <Text size="sm" c="dimmed" data-profile-pending="">
          The test of the flux law is written here when the engine run has ended.
        </Text>
      )}
    </Box>
  );
}

// ---- the problems: statement, then the worked solution, apart and folded -----

const f0 = (v: number): string => v.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const f1 = (v: number): string => v.toFixed(1);
const f2 = (v: number): string => v.toFixed(2);

/** The worked solution of each problem, as lines; exported so a test reads the numbers. */
export function problemSolutions(): Readonly<Record<number, { lines: string[]; error: string }>> {
  const B = SEPARATION_PROBLEM;
  const a = solveBrackish(), p = solvePolarised(), g = solveGas(), e = solveStack();
  const bar = (v: number): string => g4(v);
  return {
    1: {
      lines: [
        `Q_P = Y Q_F = ${B.recovery} × ${B.feedFlow} = ${f1(a.Qp)} m³/h, and Q_R = ${B.feedFlow} − ${f1(a.Qp)} = ${f1(a.Qr)} m³/h.`,
        `c_P = (1 − R_obs) c_F = (1 − ${B.rejection}) × ${B.cF} = ${f1(a.cP)} mg/L.`,
        `c_R = (c_F − Y c_P) / (1 − Y) = (${B.cF} − ${B.recovery} × ${f1(a.cP)}) / (1 − ${B.recovery}) = ${f0(a.cR)} mg/L.`,
        `Salt flows, in kg/h: feed ${f1(a.sFeed)}; permeate ${f2(a.sPerm)}; retentate ${f1(a.sRet)}.  Feed less the two outlets: ${f2(a.closure)} kg/h, so the balance closes.`,
      ],
      error: `Taking the retentate as c_F / (1 − Y) = ${f0(a.cRwrong)} mg/L assumes that no salt crosses the barrier; `
        + `here that overstates the retentate concentration by ${f1((a.cRwrong / a.cR - 1) * 100)} %, and the salt `
        + "leaving in the permeate is counted nowhere.  The error grows as the rejection falls or the recovery rises.",
    },
    2: {
      lines: [
        `Osmotic pressure of the bulk: π_b = ν c_b R T = ${B.nu} × ${f0(B.cBulk * 1000)} mol/m³ × ${DECLARED.R} × ${B.T} K = ${bar(p.pib)} bar.`,
        "The wall concentration depends on the flux, c_m = c_b exp(J_w / k), and the flux on the wall, J_w = A (Δp − π_m), so the pair is solved by trial on J_w.",
        `J_w = ${g4(p.J * 1e5)} × 10⁻⁵ m/s gives c_m = ${B.cBulk} exp(${g4(p.J / B.k)}) = ${g4(p.cm)} kmol/m³ and π_m = ${bar(p.pim)} bar.`,
        `Check: A (Δp − π_m) = ${B.A * 1e6} × 10⁻⁶ × (${B.dp} − ${bar(p.pim)}) = ${g4(B.A * (B.dp - p.pim) * 1e5)} × 10⁻⁵ m/s, equal to the flux assumed.`,
        `With the bulk concentration: J_w = A (Δp − π_b) = ${B.A * 1e6} × 10⁻⁶ × (${B.dp} − ${bar(p.pib)}) = ${g4(p.Jbulk * 1e5)} × 10⁻⁵ m/s, ${g3(p.ratio)} times the flux with the wall.`,
      ],
      error: `Using π_b in place of π_m predicts a flux ${f0((p.ratio - 1) * 100)} % too high.  The polarisation is `
        + `not a small correction here: the wall is ${g3(p.cm / B.cBulk)} times the bulk, so the osmotic pressure `
        + "the pressure must overcome is that much larger.",
    },
    3: {
      lines: [
        `(a) Component balance on the faster species: ${B.xF} = θ × ${B.yP} + (1 − θ) × ${B.xR}, so θ = (${B.xF} − ${B.xR}) / (${B.yP} − ${B.xR}) = ${g3(g.theta)}.`,
        `Permeate ${f1(g.permeate)} kmol/h and retentate ${f1(g.retentate)} kmol/h; the fraction of the faster species in the permeate is θ y_P / x_F = ${g3(g.recovery)}.`,
        `(b) At the feed end the partial pressure of the faster species on the feed side is x_F p_F = ${g3(B.xF * B.pF)} bar; on the permeate side it is y p_P, which cannot exceed it, so y ≤ x_F p_F / p_P = ${g3(g.yMax)}.`,
        `The specified ${B.yP} exceeds ${g3(g.yMax)}: ${g.attainable ? "attainable" : "it cannot be attained at these pressures, by any membrane"}, although the balance of (a) closes.`,
        `(c) For y_P = ${B.yP2}: θ = (${B.xF} − ${B.xR}) / (${B.yP2} − ${B.xR}) = ${g3(g.theta2)}, permeate ${f1(g.permeate2)} kmol/h, and the fraction of the faster species recovered is ${g3(g.recovery2)}.`,
      ],
      error: "The balances close for any permeate composition; they do not know the pressures.  Specifying "
        + "the permeate composition from the balance alone, without the limit set by the pressure ratio, "
        + "designs a module that no membrane can realise.  A lower permeate purity buys a larger stage cut "
        + "and a higher recovery.",
    },
    4: {
      lines: [
        `Salt removed: ${B.edFlow} m³/h × (${B.edIn} − ${B.edOut}) g/L = ${f1(e.massKgH)} kg/h = ${f1(e.nSalt * 3600)} mol/h = ${g4(e.nSalt)} mol/s (z = 1).`,
        `From n = ξ N I / (z F): I = n z F / (ξ N) = ${g4(e.nSalt)} × ${DECLARED.Faraday} / (${B.xi} × ${B.pairs}) = ${g4(e.I)} A.`,
        `The current passes through every membrane of the stack in series, so the least area of each membrane is I / i_lim = ${g4(e.I)} / ${B.iLim} = ${g3(e.Amin)} m².`,
      ],
      error: `Leaving out N, or taking ξ = 1, changes the current: without N it is ${f0(e.I * B.pairs)} A, the current `
        + "of a single cell pair that removes the whole duty.  The N cell pairs move the salt in parallel for the "
        + "same current, which is why a stack is built of pairs.",
    },
  };
}

function Problems(): JSX.Element {
  const sol = problemSolutions();
  return (
    <Stack gap="sm" data-problems="">
      <OriginMark of={["page", "assumption"]}
        assumed="the states of the four problems and the property values given in each statement"
        arithmetic="the balances and flux laws of the sections above, evaluated on the numbers of each statement"
        note="the problems are on states that appear nowhere else in the chapter; their solutions are the page's arithmetic" />
      {SEPARATION_PROBLEMS.map((p) => (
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
export function separationBlocks(parts: {
  system: React.ReactNode; polarisation: React.ReactNode; variants: React.ReactNode;
  example: React.ReactNode; problems: React.ReactNode;
}): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: SEPARATION_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  return [
    section("system", 1, bench(parts.system)),
    section("recovery-rejection", 2),
    section("flux", 3),
    section("polarisation", 4, bench(parts.polarisation)),
    section("variants", 5, bench(parts.variants)),
    section("example", 6, bench(parts.example)),
    { id: "problems", title: "Problems", pieces: [bench(parts.problems)] },
  ];
}

export function MembraneSeparationTool({ result }: { result?: RunResult | null } = {}): JSX.Element {
  const run = useMethodRun(result === undefined ? SEPARATION_WITNESS : null, NO_OVERRIDES, "", "choupoSolve");
  const f = separationFacts(result === undefined ? run.result : result);
  const busy = result === undefined && run.busy;

  const doc: LessonDoc = {
    form: "handbook",
    title: "The membrane as a separator",
    question: SEPARATION_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Seawater-strength sodium chloride solution through one reverse-osmosis element: recovery {pct(f.recovery)} %,
          observed rejection of salt {pct(f.R_obs)} %, mean wall excess Γ = {g3(f.Gamma_avg)}.
        </Text>
        <OriginMark of="engine" run={liveRun(busy, `open:${f.recovery ?? "-"}`)} />
      </Group>
    ),
    steps: SEPARATION_STEPS,
    quiz: [],
    limits: SEPARATION_LIMITS,
    blocks: separationBlocks({
      system: <SeparatorFigure />,
      polarisation: <PolarisationFigure />,
      variants: <VariantsFigure />,
      example: <ExampleCard f={f} busy={busy} err={result === undefined ? run.err : null} />,
      problems: <Problems />,
    }),
  };
  return <LessonDocument tool="membrane-separation" doc={doc} />;
}
