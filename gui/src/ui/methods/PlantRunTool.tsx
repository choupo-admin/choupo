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
  PlantRunTool -- the chapter "Operating cost, cash flow and break-even of a
  plant" (commission C212, item B; a handbook chapter since C535).

  THE TASK (CLAUDE.md section 10): from the balances and the investment of one
  plant to a cost of manufacture, a cash flow and a verdict, with each factor
  that is the reader's to declare marked as such and each relation set beside
  what the engine prints.

  TWO LIVE RUNS of bundled cases (plantRunEngine.ts): the spray-drying plant
  of economics04 (its discount rate, tax rate, selling price and project life
  are the controls; a second run puts the engine's break-even price back in)
  and the ammonia plant of economics03 (construction schedule, ramp-up,
  start-up cost, loan).  The itemised cost, the crew, depreciation by class,
  the tornado and the market arithmetic are the chapter's own arithmetic on an
  illustrative plant (plantRunMath.ts, React-free, held by tests/plantRun.test.ts),
  marked as the page's.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import {
  Anchor, Alert, Box, Group, Loader, NativeSelect, NumberInput, Stack, Table, Text, Title,
} from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import { inkVar } from "../../theme/inks.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import {
  PLANT_RUN_LIMITS, PLANT_RUN_OPENING, PLANT_RUN_QUIZ, PLANT_RUN_STEPS,
} from "./plantRunLesson.js";
import {
  ECON_DEFAULTS, ECON_WITNESS, STARTUP_WITNESS, comdOf, econOverrides, elasticityFromBreakEven,
  npvOfRows, operatingBreakEven, operatorsPerShift, otherCharges, paybackOfRows, readAppraisalLog, simplePaybackOfRows,
  type EconKnobs,
} from "./plantRunEngine.js";
import {
  ENGINE_FACTS, RANGES, actualised, apparentConsumption,
  breakEvenOf, cashFlowOf, cifOf, classesStart, compareDepreciation, composedRate,
  converted, crewOf, enginePositions, groupsOf, itemise, nominalRate, plantStart,
  sensitivityOf, turton, unitMargin, type AssetClass, type CostRoute, type EngineFact,
  type FactorRange, type RunPlant,
} from "./plantRunMath.js";
import { setActiveMethodTool } from "./registry.js";
import { niceTicks } from "./axisTicks.js";

const f = (x: number | null | undefined, p = 2): string =>
  (x === null || x === undefined || !Number.isFinite(x) ? "—" : x.toFixed(p).replace(/^-(?=[0.]*$)/, ""));
const n0 = (x: number | null | undefined): string =>
  (x === null || x === undefined || !Number.isFinite(x) ? "—" : (Math.round(x) + 0).toLocaleString("en-US").replace(/,/g, "\u00a0"));
const pc = (x: number | null, p = 1): string => (x === null ? "none" : `${(100 * x).toFixed(p)} %`);

const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const TEXTC = "var(--mantine-color-text)";

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
} as const;

const KNOBS = {
  discountRate: { id: "discountRate", label: "Discount rate i", min: 0.02, max: 0.25, step: 0.005, unit: "fraction" },
  taxRate: { id: "taxRate", label: "Tax rate t", min: 0, max: 0.5, step: 0.01, unit: "fraction" },
  price: { id: "price", label: "Selling price of the powder", min: 10, max: 30, step: 0.5, unit: "EUR/kg" },
  projectLife: { id: "projectLife", label: "Project life n", min: 9, max: 20, step: 1, unit: "year" },
} as const;

function Num({ label, value, onChange, unit, step: st = 1, min = 0, w = 140 }: {
  label: string; value: number; onChange: (v: number) => void; unit?: string;
  step?: number; min?: number; w?: number;
}): JSX.Element {
  return (
    <NumberInput size="xs" label={label} description={unit} value={value} min={min} step={st} w={w}
      onChange={(v) => { if (typeof v === "number" && Number.isFinite(v)) onChange(v); }} />
  );
}

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={{ border: `1px solid ${GRID}`, borderRadius: 6 }}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

/** The one short note per section: what the engine does and the file it is in. */
function InEngine({ id, facts }: { id: string; facts: readonly EngineFact[] }): JSX.Element {
  return (
    <Text size="xs" c="dimmed" data-engine={id}>
      In the engine: {facts.map((g) => `${g.says} (${g.file})`).join(" ")}
    </Text>
  );
}

function Waiting({ runs, what }: { runs: { busy: boolean; err: string | null; result: unknown }[]; what: string }): JSX.Element | null {
  const err = runs.find((r) => r.err !== null)?.err ?? null;
  if (err !== null) {
    return (
      <Alert color="red" variant="light" title="The engine reported an error: its message, verbatim">
        <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{err}</Text>
      </Alert>
    );
  }
  if (runs.some((r) => r.busy || r.result === null)) {
    return (
      <Group gap="sm" wrap="nowrap" align="center" data-pr-waiting="">
        <Loader size="xs" />
        <Text size="xs" c="dimmed">{what}</Text>
      </Group>
    );
  }
  return null;
}

/** One line of a check: the engine's number, the relation's number, the difference. */
function CheckRow({ label, engine, relation, digits = 0, unit }: {
  label: string; engine: number | null; relation: number | null; digits?: number; unit?: string;
}): JSX.Element {
  const d = engine !== null && relation !== null ? relation - engine : null;
  return (
    <Table.Tr>
      <Table.Td>{label}</Table.Td>
      <Table.Td ta="right">{digits === 0 ? n0(engine) : f(engine, digits)}</Table.Td>
      <Table.Td ta="right">{digits === 0 ? n0(relation) : f(relation, digits)}</Table.Td>
      <Table.Td ta="right">{d === null ? "—" : (digits === 0 ? n0(d) : f(d, digits))}{unit ? ` ${unit}` : ""}</Table.Td>
    </Table.Tr>
  );
}

function CheckTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <PanTable>
      <Table.Thead><Table.Tr>
        <Table.Th>quantity</Table.Th><Table.Th ta="right">engine</Table.Th>
        <Table.Th ta="right">relation of the chapter</Table.Th><Table.Th ta="right">difference</Table.Th>
      </Table.Tr></Table.Thead>
      <Table.Tbody>{children}</Table.Tbody>
    </PanTable>
  );
}

// ---- charts ---------------------------------------------------------------------------------

/** The engine's cash flow (bars) and the running sum of the discounted flows (line). */
function CashFlowChart({ rows }: { rows: readonly { year: number; cashFlow: number; cumulativeDCF: number }[] }): JSX.Element {
  const W = 560, H = 250, ML = 62, MR = 14, MT = 12, MB = 38;
  const vals = rows.flatMap((r) => [r.cashFlow, r.cumulativeDCF, 0]);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const span = Math.max(hi - lo, 1);
  const sy = (v: number) => MT + (1 - (v - lo) / span) * (H - MT - MB);
  const y0 = rows[0]!.year, y1 = rows[rows.length - 1]!.year;
  const sx = (y: number) => ML + ((y - y0 + 0.5) / (y1 - y0 + 1)) * (W - ML - MR);
  const bw = Math.max(4, ((W - ML - MR) / (y1 - y0 + 1)) * 0.6);
  const line = rows.map((r) => `${sx(r.year).toFixed(1)},${sy(r.cumulativeDCF).toFixed(1)}`).join(" ");
  const ticks = niceTicks(lo / 1e6, hi / 1e6);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Cash flow of each year and the running sum of the discounted flows" data-chart="cash-flow">
      <line x1={ML} x2={W - MR} y1={sy(0)} y2={sy(0)} stroke={INK} strokeWidth={0.8} />
      {rows.map((r) => (
        <rect key={r.year} x={sx(r.year) - bw / 2} width={bw}
          y={Math.min(sy(r.cashFlow), sy(0))} height={Math.abs(sy(r.cashFlow) - sy(0))} fill={inkVar.info} opacity={0.55} />
      ))}
      <polyline points={line} fill="none" stroke={inkVar.warning} strokeWidth={2} />
      {rows.map((r) => (
        <text key={r.year} x={sx(r.year)} y={H - MB + 13} textAnchor="middle" fontSize={9} fill={INK}>{r.year}</text>
      ))}
      {ticks.map((v, k) => (
        <text key={k} x={ML - 5} y={sy(v * 1e6) + 3} textAnchor="end" fontSize={9} fill={INK}>{v}</text>
      ))}
      <text x={(ML + W - MR) / 2} y={H - 5} textAnchor="middle" fontSize={10} fill={TEXTC}>year (0 = start-up)</text>
      <text x={12} y={(MT + H - MB) / 2} fontSize={10} fill={TEXTC} textAnchor="middle"
        transform={`rotate(-90 12 ${(MT + H - MB) / 2})`}>million EUR</text>
    </svg>
  );
}

function BreakEvenChart({ p }: { p: RunPlant }): JSX.Element {
  const W = 520, H = 230, ML = 52, MR = 14, MT = 12, MB = 38;
  const c0 = itemise(p, 0), c1 = itemise(p, 1);
  const hi = Math.max(c1.sales, c1.total) * 1.05;
  const sx = (x: number) => ML + x * (W - ML - MR);
  const sy = (y: number) => H - MB - (y / hi) * (H - MT - MB);
  const be = breakEvenOf(p);
  const mark = (x: number | null, col: string, k: number) => x === null || x > 1 ? null : (
    <line key={k} x1={sx(x)} x2={sx(x)} y1={MT} y2={H - MB} stroke={col} strokeDasharray="4 3" strokeWidth={1.1} />
  );
  return (
    <Box data-chart="break-even" style={{ maxWidth: W }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Sales and total cost against capacity sold">
        <line x1={ML} x2={W - MR} y1={H - MB} y2={H - MB} stroke={INK} strokeWidth={0.8} />
        {[0, 0.25, 0.5, 0.75, 1].map((x) => (
          <text key={x} x={sx(x)} y={H - MB + 13} textAnchor="middle" fontSize={9} fill={INK}>{Math.round(100 * x)}</text>
        ))}
        {niceTicks(0, hi).map((y, k) => (
          <text key={k} x={ML - 5} y={sy(y) + 3} textAnchor="end" fontSize={9} fill={INK}>{y}</text>
        ))}
        <text x={(ML + W - MR) / 2} y={H - 5} textAnchor="middle" fontSize={10} fill={TEXTC}>capacity sold (% of design)</text>
        <text x={12} y={(MT + H - MB) / 2} fontSize={10} fill={TEXTC} textAnchor="middle"
          transform={`rotate(-90 12 ${(MT + H - MB) / 2})`}>M EUR per year</text>
        <line x1={sx(0)} y1={sy(0)} x2={sx(1)} y2={sy(c1.sales)} stroke={inkVar.info} strokeWidth={2} />
        <line x1={sx(0)} y1={sy(c0.total)} x2={sx(1)} y2={sy(c1.total)} stroke={inkVar.warning} strokeWidth={2} />
        <line x1={sx(0)} y1={sy(c0.total)} x2={sx(1)} y2={sy(c0.total)} stroke={INK} strokeDasharray="2 3" strokeWidth={1} />
        {mark(be.accounting, inkVar.warning, 1)}
        {mark(be.npv, inkVar.success, 2)}
        {be.accounting !== null && be.accounting <= 1 &&
          <circle cx={sx(be.accounting)} cy={sy(be.accounting * c1.sales)} r={4} fill={inkVar.warning} />}
      </svg>
      <Text size="xs" c="dimmed">
        Sales (blue line), total cost (orange line), the fixed part (dotted), the accounting break-even (orange dashed) and the NPV break-even (green dashed).
      </Text>
    </Box>
  );
}

function Tornado({ rows, base }: {
  rows: ReturnType<typeof sensitivityOf>; base: number;
}): JSX.Element {
  const W = 540, ML = 150, MR = 20, rowH = 22, MT = 8, MB = 26;
  const H = MT + rows.length * rowH + MB;
  const lo = Math.min(base, ...rows.map((r) => Math.min(r.npvLow, r.npvHigh)));
  const hi = Math.max(base, ...rows.map((r) => Math.max(r.npvLow, r.npvHigh)));
  const span = Math.max(hi - lo, 1e-9);
  const sx = (v: number) => ML + ((v - lo) / span) * (W - ML - MR);
  return (
    <Box data-chart="tornado" style={{ maxWidth: W }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="NPV when each input is moved one at a time">
        {rows.map((r, k) => {
          const y = MT + k * rowH;
          const a = Math.min(r.npvLow, r.npvHigh), b = Math.max(r.npvLow, r.npvHigh);
          return (
            <g key={r.key}>
              <text x={ML - 6} y={y + 14} textAnchor="end" fontSize={10} fill={TEXTC}>{r.label}</text>
              <rect x={sx(a)} y={y + 3} width={Math.max(sx(b) - sx(a), 1)} height={rowH - 8} fill={inkVar.info} opacity={0.75} />
            </g>
          );
        })}
        <line x1={sx(base)} x2={sx(base)} y1={MT - 2} y2={H - MB + 2} stroke={inkVar.warning} strokeWidth={1.4} />
        {/* the base label gives way to an end that stands closer than two labels are wide */}
        {(Math.min(sx(base) - sx(lo), sx(hi) - sx(base)) < 36 ? [lo, hi] : [lo, base, hi]).map((v, k) => (
          <text key={k} x={sx(v)} y={H - 8} textAnchor="middle" fontSize={9} fill={INK}>{v.toFixed(1)}</text>
        ))}
      </svg>
      <Text size="xs" c="dimmed">NPV in million EUR; the orange line is the base case.</Text>
    </Box>
  );
}

// ---- the chapter ---------------------------------------------------------------------------------

export function PlantRunTool(): JSX.Element {
  // ---- the engine's runs ---------------------------------------------------------
  const [kn, setKn] = useState<EconKnobs>(ECON_DEFAULTS);
  const knKey = JSON.stringify(kn);
  const runE = useMethodRun(ECON_WITNESS, econOverrides(kn), knKey, "choupoSolve");
  const eco = runE.result?.economics ?? null;
  const lg = useMemo(() => readAppraisalLog(runE.result?.log), [runE.result]);
  const pStar = eco?.breakEvenPrices?.find((b) => b.stream === "powder")?.breakEven ?? null;
  //  the second run puts the engine's break-even price back in the appraisal
  const runB = useMethodRun(pStar !== null ? ECON_WITNESS : null, econOverrides(kn, pStar ?? kn.price), `${knKey}|${pStar}`, "choupoSolve");
  const ecoB = runB.result?.economics ?? null;
  const runS = useMethodRun(STARTUP_WITNESS, [], "shipped", "choupoSolve");
  const ecoS = runS.result?.economics ?? null;
  const lgS = useMemo(() => readAppraisalLog(runS.result?.log), [runS.result]);
  const runLive: EngineRun = { mode: "live", case: ECON_WITNESS, busy: runE.busy, runKey: knKey };
  const runBack: EngineRun = { mode: "live", case: `${ECON_WITNESS} at the break-even price`, busy: runE.busy || runB.busy };
  const runStartup: EngineRun = { mode: "live", case: STARTUP_WITNESS, busy: runS.busy };

  // ---- the chapter's own illustrative plant ----------------------------------------
  const [p, setP] = useState<RunPlant>(plantStart());
  const set = <K extends keyof RunPlant>(k: K, v: RunPlant[K]) => setP((q) => ({ ...q, [k]: v }));
  const [route, setRoute] = useState<CostRoute>("itemised");
  const [classes, setClasses] = useState<AssetClass[]>(classesStart());
  const [singleLife, setSingleLife] = useState(10);
  const [t1, setT1] = useState(0.03);
  const [t2, setT2] = useState(0.06);
  const [infl, setInfl] = useState(0.02);
  const [delta, setDelta] = useState(0.10);
  const [mk, setMk] = useState({
    cost: 100, idxThen: 400, idxNow: 500, amount: 100, fx: 1.1,
    prod: 120, imp: 80, exp: 30, fob: 1000, freight: 0.08, insurance: 0.01,
    rawPerUnit: 1.9,
  });

  const crew = useMemo(() => crewOf(p), [p]);
  const c = useMemo(() => itemise(p), [p]);
  const tu = useMemo(() => turton(p), [p]);
  const grp = useMemo(() => groupsOf(p), [p]);
  const dep = useMemo(() => compareDepreciation(classes, singleLife, p.tax, p.rate, 25), [classes, singleLife, p.tax, p.rate]);
  const be = useMemo(() => breakEvenOf(p, route), [p, route]);
  const cfr = useMemo(() => cashFlowOf(p, route), [p, route]);
  const sens = useMemo(() => sensitivityOf(p, delta, route), [p, delta, route]);
  const built = composedRate(t1, t2);
  const mkt = unitMargin(p.price, mk.rawPerUnit);

  const pctInput = (key: keyof RunPlant & string, r: FactorRange) => {
    const range = r.source.startsWith("Peters") ? "pointer: Peters, Timmerhaus & West (2003), ch. 6" : r.source;
    const v = p[key] as number;
    const out = r.lo !== null && r.hi !== null && (v < r.lo - 1e-12 || v > r.hi + 1e-12);
    return (
      <Box key={key} data-factor={key}>
        <NumberInput size="xs" label={`${r.label} (% of ${r.basis})`} description={range + "; starting value: illustration"}
          value={+(100 * v).toFixed(3)} min={0} step={0.5} w={250}
          error={out ? "outside the declared range" : undefined}
          onChange={(x) => { if (typeof x === "number" && Number.isFinite(x)) set(key, x / 100 as never); }} />
      </Box>
    );
  };

  // ---- the figure and its controls --------------------------------------------------
  const rowsE = eco?.cashFlow ?? [];
  const figure = (
    <Box data-pr-figure="">
      <OriginMark of={["engine", "assumption"]} run={runLive}
        note="the appraisal of the bundled spray-drying plant (economics04); the controls rewrite its declared discount rate, tax rate, powder price and project life" />
      <Box style={KNOB_GRID} mt={6}>
        <KnobSlider knob={KNOBS.discountRate} value={kn.discountRate} onChange={(v) => setKn((k) => ({ ...k, discountRate: v }))} />
        <KnobSlider knob={KNOBS.taxRate} value={kn.taxRate} onChange={(v) => setKn((k) => ({ ...k, taxRate: v }))} />
        <KnobSlider knob={KNOBS.price} value={kn.price} onChange={(v) => setKn((k) => ({ ...k, price: v }))} />
        <KnobSlider knob={KNOBS.projectLife} value={kn.projectLife} onChange={(v) => setKn((k) => ({ ...k, projectLife: Math.round(v) }))} />
      </Box>
      <Waiting runs={[runE]} what="The engine is solving the case and its appraisal." />
      {eco && rowsE.length > 0 && (
        <Box mt={8} style={{ maxWidth: 560 }}>
          <CashFlowChart rows={rowsE} />
          <Text size="xs" c="dimmed">
            Bars: the cash flow of each year. Line: the running sum of the discounted flows, which crosses zero at the discounted payback
            ({f(eco.discountedPayback, 2)} years). NPV {f(eco.NPV / 1e6, 3)} million EUR at {pc(eco.discountRate, 1)}; IRR {eco.IRR === null ? "none" : pc(eco.IRR, 2)};
            fixed capital {f(eco.FCI / 1e6, 3)} million EUR.
          </Text>
        </Box>
      )}
    </Box>
  );

  // ---- Example 1: the engine's cost of manufacture ----------------------------------
  const ex1 = (
    <Example n={1} title="Cost of manufacture of the spray-drying plant">
      <OriginMark of={["engine", "page"]} run={runLive}
        arithmetic="the right column is 0.180 I + 2.73 C_OL + 1.23 (C_RM + C_UT + C_WT) evaluated on the engine's printed bills" />
      <Waiting runs={[runE]} what="The engine is solving the case." />
      {eco && lg.cOL !== null && lg.cRM !== null && lg.cUT !== null && lg.cWT !== null && lg.comD !== null && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr><Table.Th>term</Table.Th><Table.Th ta="right">base, EUR per year</Table.Th><Table.Th ta="right">engine term, EUR per year</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody data-pr-comd="">
              <Table.Tr><Table.Td>0.180 I, with I = {n0(eco.FCI)} EUR</Table.Td><Table.Td ta="right">{n0(eco.FCI)}</Table.Td><Table.Td ta="right">{n0(lg.fciTerm)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>2.73 C_OL</Table.Td><Table.Td ta="right">{n0(lg.cOL)}</Table.Td><Table.Td ta="right">{n0(lg.labourTerm)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>1.23 (C_RM + C_UT + C_WT)</Table.Td><Table.Td ta="right">{n0(lg.cRM + lg.cUT + lg.cWT)}</Table.Td><Table.Td ta="right">{n0(lg.variableTerm)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td><b>COM_d</b></Table.Td><Table.Td /><Table.Td ta="right"><b>{n0(lg.comD)}</b></Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <CheckTable>
            <CheckRow label="COM_d, EUR per year" engine={lg.comD} relation={comdOf(eco.FCI, lg.cOL, lg.cRM, lg.cUT, lg.cWT)} />
          </CheckTable>
          <Text size="xs">
            C_RM is the mass flow of each purchased stream times its price times the operating hours (the stream factor times 8760 h); C_WT is {n0(lg.cWT)}, the engine&apos;s explicit zero.
          </Text>
        </>
      )}
      <InEngine id="comD" facts={[ENGINE_FACTS.comD, ENGINE_FACTS.wasteZero]} />
    </Example>
  );

  // ---- Example 2: the itemised cost of the illustrative plant -------------------------
  const ex2 = (
    <Example n={2} title="Itemised cost of production and Choupo's three terms on the same bills">
      <OriginMark of={["page", "reference", "assumption"]}
        note="factor pointers (no numbers): Peters, Timmerhaus & West, 5th ed., 2003, ch. 6; Towler & Sinnott, ch. 8; Turton et al., ch. 8. The plant and the starting values are illustrations." />
      <Text size="xs" c="dimmed">
        Raw material, catalyst and solvent, and utilities are quantity times price from the mass and energy balance at full capacity, never a percentage of anything.
      </Text>
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Design production" unit="million units / yr" value={p.capacity} onChange={(v) => set("capacity", v)} />
        <Num label="Price" unit="EUR / unit" value={p.price} step={0.1} onChange={(v) => set("price", v)} />
        <Num label="Quantity sold" unit="fraction of design" value={p.load} step={0.05} onChange={(v) => set("load", Math.min(v, 1))} />
        <Num label="Raw materials" unit="M EUR / yr at full capacity" value={p.rawMaterial} step={1} w={190} onChange={(v) => set("rawMaterial", v)} />
        <Num label="Catalyst and solvents" unit="M EUR / yr" value={p.catalystSolvent} step={0.1} onChange={(v) => set("catalystSolvent", v)} />
        <Num label="Utilities" unit="M EUR / yr" value={p.utilities} step={0.5} onChange={(v) => set("utilities", v)} />
        <Num label="Fixed capital I" unit="M EUR" value={p.fci} step={5} onChange={(v) => set("fci", v)} />
        <Num label="Depreciation life" unit="year, straight line" value={p.deprLife} step={1} onChange={(v) => set("deprLife", Math.max(1, Math.round(v)))} />
        <Num label="Rent" unit="M EUR / yr" value={p.rent} step={0.1} onChange={(v) => set("rent", v)} />
        <Num label="Financing (interest)" unit="M EUR / yr" value={p.financing} step={0.1} onChange={(v) => set("financing", v)} />
      </Group>
      <Title order={6}>The factors, each with a pointer to its source</Title>
      <Group gap="md" align="flex-start" wrap="wrap">
        {RANGES.map((r) => pctInput(r.key as keyof RunPlant & string, r))}
      </Group>
      <Text size="xs" c="dimmed" data-range-source="">Ranges: none shipped. {RANGES[0]?.source}.</Text>
      <PanTable>
        <Table.Thead><Table.Tr><Table.Th>Group</Table.Th><Table.Th>Line</Table.Th><Table.Th ta="right">M EUR / yr</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody data-itemised="">
          <Table.Tr><Table.Td rowSpan={9}>Direct</Table.Td><Table.Td>Raw materials (balance)</Table.Td><Table.Td ta="right">{f(c.rawMaterial)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Operating labour (Example 4)</Table.Td><Table.Td ta="right">{f(c.labour)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Supervision</Table.Td><Table.Td ta="right">{f(c.supervision)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Utilities</Table.Td><Table.Td ta="right">{f(c.utilities)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Maintenance and repairs</Table.Td><Table.Td ta="right">{f(c.maintenance)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Operating supplies</Table.Td><Table.Td ta="right">{f(c.supplies)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Royalties</Table.Td><Table.Td ta="right">{f(c.royalty)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Catalysts and solvents</Table.Td><Table.Td ta="right">{f(c.catalystSolvent)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Laboratory</Table.Td><Table.Td ta="right">{f(c.laboratory)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Indirect</Table.Td><Table.Td>Plant overhead</Table.Td><Table.Td ta="right">{f(c.overhead)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td rowSpan={4}>Fixed</Table.Td><Table.Td>Depreciation (I / life)</Table.Td><Table.Td ta="right">{f(c.depreciation)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Local taxes</Table.Td><Table.Td ta="right">{f(c.taxes)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Insurance</Table.Td><Table.Td ta="right">{f(c.insurance)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Rent</Table.Td><Table.Td ta="right">{f(c.rent)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td rowSpan={3}>General</Table.Td><Table.Td>Administration</Table.Td><Table.Td ta="right">{f(c.admin)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Distribution and selling</Table.Td><Table.Td ta="right">{f(c.selling)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Research and development</Table.Td><Table.Td ta="right">{f(c.research)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Financing</Table.Td><Table.Td>Interest on loans</Table.Td><Table.Td ta="right">{f(c.financing)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td colSpan={2}><b>Total, depreciation and financing included</b></Table.Td><Table.Td ta="right" data-total=""><b>{f(c.total)}</b></Table.Td></Table.Tr>
          <Table.Tr><Table.Td colSpan={2}><b>Cash cost (without depreciation and financing)</b></Table.Td><Table.Td ta="right" data-cash=""><b>{f(c.cash)}</b></Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <Title order={6}>Choupo&apos;s three terms, on the same bills</Title>
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>Term</Table.Th><Table.Th ta="right">Choupo, M EUR / yr</Table.Th>
          <Table.Th>The itemised lines it stands for</Table.Th><Table.Th ta="right">Itemised, M EUR / yr</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody data-turton="">
          <Table.Tr><Table.Td>0.180 I</Table.Td><Table.Td ta="right">{f(tu.termFci)}</Table.Td>
            <Table.Td>maintenance, supplies, taxes, insurance, rent, and the overhead and administration charged on maintenance</Table.Td>
            <Table.Td ta="right">{f(grp.fciRelated)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>2.73 C_OL</Table.Td><Table.Td ta="right">{f(tu.termLabour)}</Table.Td>
            <Table.Td>labour, supervision, laboratory, and the overhead and administration charged on them</Table.Td>
            <Table.Td ta="right">{f(grp.labourRelated)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>1.23 (C_RM + C_UT + C_WT)</Table.Td><Table.Td ta="right">{f(tu.termVariable)}</Table.Td>
            <Table.Td>raw materials, catalysts and solvents, utilities, royalty (C_WT = 0)</Table.Td>
            <Table.Td ta="right">{f(grp.variable)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>(inside the 1.23)</Table.Td><Table.Td ta="right">—</Table.Td>
            <Table.Td>distribution and selling, research and development</Table.Td>
            <Table.Td ta="right">{f(grp.sellingResearch)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><b>COM_d</b></Table.Td><Table.Td ta="right" data-comd=""><b>{f(tu.comD)}</b></Table.Td>
            <Table.Td><b>cash cost, itemised</b></Table.Td><Table.Td ta="right"><b>{f(c.cash)}</b></Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <Text size="xs" data-turton-diff="">
        The two differ by <b>{f(tu.comD - c.cash)} M EUR a year</b> ({pc((tu.comD - c.cash) / c.cash)} of the itemised cash cost). Neither is the error: the
        engine&apos;s factors stand for what the lines add up to on a typical plant, and its 1.23 carries the overheads that ride on the bills; the itemised lines
        follow the factors declared above. The engine&apos;s C_RM here is the raw materials plus the catalysts and solvents, and its labour is the hired crew of Example 4.
      </Text>
      <InEngine id="royalty" facts={[ENGINE_FACTS.royalty]} />
    </Example>
  );

  // ---- Example 3: the engine's operators and labour bill -------------------------------
  const nOL = lg.P !== null && lg.Nnp !== null ? operatorsPerShift(lg.P, lg.Nnp) : null;
  const positions = nOL !== null ? enginePositions(nOL) : null;
  const colBill = positions !== null && lg.salary !== null && lg.hours !== null ? positions * lg.salary * lg.hours : null;
  const ex3 = (
    <Example n={3} title="Operators and labour bill of the spray-drying plant">
      <OriginMark of={["engine", "page"]} run={runLive}
        arithmetic="the right column evaluates N_OL, the 4.5 positions per operator and the bill on the engine's printed P, N_np, wage and paid hours" />
      <Waiting runs={[runE]} what="The engine is solving the case." />
      {nOL !== null && lg.cOL !== null && (
        <>
          <Text size="sm">
            P = {f(lg.P, 1)} particulate-solids steps and N_np = {f(lg.Nnp, 1)}, so N_OL = (6.29 + 31.7 x {f(lg.P, 1)}² + 0.23 x {f(lg.Nnp, 1)})^(1/2) = {f(nOL, 3)}{" "}
            operators per shift; the wage is {f(lg.salary, 0)} EUR/h for {f(lg.hours, 0)} h a year.
          </Text>
          <CheckTable>
            <CheckRow label="operators per shift (the engine prints two decimals)" engine={lg.nPerShift} relation={nOL} digits={2} />
            <CheckRow label="C_OL = 4.5 N_OL x wage x paid hours, EUR per year" engine={lg.cOL} relation={colBill} />
          </CheckTable>
        </>
      )}
      <InEngine id="labour" facts={[ENGINE_FACTS.positions, ENGINE_FACTS.operatorHours, ENGINE_FACTS.crew]} />
    </Example>
  );

  // ---- Example 4: the crew from shifts and hours ----------------------------------
  const ex4 = (
    <Example n={4} title="Crew on the payroll from shifts and hours">
      <OriginMark of={["page", "assumption"]} note="the crew is arithmetic on the hours set below; the wage and the days are illustrations" />
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Operators on duty per shift" value={p.operatorsPerShift} step={1} onChange={(v) => set("operatorsPerShift", v)} w={170} />
        <Num label="Shifts per day" value={p.shiftsPerDay} step={1} onChange={(v) => set("shiftsPerDay", Math.min(3, Math.max(1, Math.round(v))))} />
        <Num label="Hours per shift" unit="h" value={p.hoursPerShift} step={1} onChange={(v) => set("hoursPerShift", v)} />
        <Num label="Operating days" unit="day / yr" value={p.daysPerYear} step={5} onChange={(v) => set("daysPerYear", v)} />
        <Num label="Hours one operator is paid" unit="h / yr" value={p.hoursPerOperatorYear} step={20} w={170}
          onChange={(v) => set("hoursPerOperatorYear", Math.max(1, v))} />
        <Num label="Loaded wage" unit="EUR / h" value={p.wage} step={1} onChange={(v) => set("wage", v)} />
      </Group>
      <PanTable>
        <Table.Tbody data-crew="">
          <Table.Tr><Table.Td>Hours a post is staffed per year</Table.Td><Table.Td ta="right">{f(crew.postHours, 0)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>People per post</Table.Td><Table.Td ta="right">{f(crew.perPost, 3)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>On duty at a time</Table.Td><Table.Td ta="right">{crew.onDuty}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><b>On the payroll</b></Table.Td><Table.Td ta="right" data-hired=""><b>{crew.hired}</b></Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Labour bill, M EUR / yr</Table.Td><Table.Td ta="right">{f(crew.cost, 3)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Round the clock (8760 h), people per post</Table.Td><Table.Td ta="right">{f(crew.roundTheClock, 3)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>The engine&apos;s positions for the same operators per shift (x 4.5)</Table.Td><Table.Td ta="right" data-engine-positions="">{f(enginePositions(p.operatorsPerShift), 1)}</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        One shift of 8 h a day needs {f(1 * 8 * p.daysPerYear / p.hoursPerOperatorYear, 2)} people per post and three shifts {f(3 * 8 * p.daysPerYear / p.hoursPerOperatorYear, 2)}, at {f(p.daysPerYear, 0)} operating days and {f(p.hoursPerOperatorYear, 0)} paid hours.
      </Text>
    </Example>
  );

  // ---- Example 5: the engine's depreciation ------------------------------------------
  const chargedYears = rowsE.filter((r) => r.year >= 1 && r.depreciation > 0).length;
  const d1 = rowsE.find((r) => r.year === 1)?.depreciation ?? null;
  const ex5 = (
    <Example n={5} title="Straight-line depreciation of the spray-drying plant">
      <OriginMark of={["engine", "page"]} run={runLive}
        arithmetic="the relation column is I divided by the number of years in which the engine's table charges depreciation" />
      <Waiting runs={[runE]} what="The engine is solving the case." />
      {eco && d1 !== null && chargedYears > 0 && (
        <CheckTable>
          <CheckRow label="depreciation of year 1, EUR per year" engine={d1} relation={eco.FCI / chargedYears} />
        </CheckTable>
      )}
      {eco && (
        <Text size="xs">
          Depreciation is charged in {chargedYears} of the {eco.projectLife} operating years: the depreciable life is shorter than the project life, so the taxable income
          rises by the annual depreciation in the years after it.
        </Text>
      )}
      <InEngine id="depr" facts={[ENGINE_FACTS.straightLine, ENGINE_FACTS.otherDepreciation]} />
    </Example>
  );

  // ---- Example 6: asset classes against one line ------------------------------------------
  const ex6 = (
    <Example n={6} title="Depreciation by asset class against one straight line">
      <OriginMark of={["page", "assumption"]} note="the classes, lives and residuals are illustrations: the tax rules of a country and a year decide them" />
      <PanTable>
        <Table.Thead><Table.Tr><Table.Th>Asset class</Table.Th><Table.Th>Cost, M EUR</Table.Th><Table.Th>Life, yr</Table.Th><Table.Th>Residual, %</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {classes.map((k, idx) => (
            <Table.Tr key={idx}>
              <Table.Td>{k.name}</Table.Td>
              <Table.Td><Num label="" value={k.cost} step={1} w={90} onChange={(v) => setClasses(classes.map((x, j) => j === idx ? { ...x, cost: v } : x))} /></Table.Td>
              <Table.Td><Num label="" value={k.life} step={1} w={80} onChange={(v) => setClasses(classes.map((x, j) => j === idx ? { ...x, life: Math.max(1, Math.round(v)) } : x))} /></Table.Td>
              <Table.Td><Num label="" value={+(100 * k.residual).toFixed(2)} step={1} w={80} onChange={(v) => setClasses(classes.map((x, j) => j === idx ? { ...x, residual: Math.min(1, v / 100) } : x))} /></Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="One straight line over" unit="year (what the engine does)" value={singleLife} step={1} w={190} onChange={(v) => setSingleLife(Math.max(1, Math.round(v)))} />
        <Text size="xs" c="dimmed">Tax rate {pc(p.tax, 0)} and discount rate {pc(p.rate, 1)} of Example 9.</Text>
      </Group>
      <PanTable>
        <Table.Thead><Table.Tr><Table.Th>Year</Table.Th>
          {[1, 2, 3, 4, 5, 10, 11, 25].map((y) => <Table.Th key={y} ta="right">{y}</Table.Th>)}</Table.Tr></Table.Thead>
        <Table.Tbody data-depr="">
          <Table.Tr><Table.Td>By class, M EUR</Table.Td>{[1, 2, 3, 4, 5, 10, 11, 25].map((y) => <Table.Td key={y} ta="right">{f(dep.byClass[y - 1])}</Table.Td>)}</Table.Tr>
          <Table.Tr><Table.Td>One line, M EUR</Table.Td>{[1, 2, 3, 4, 5, 10, 11, 25].map((y) => <Table.Td key={y} ta="right">{f(dep.single[y - 1])}</Table.Td>)}</Table.Tr>
        </Table.Tbody>
      </PanTable>
      <Text size="sm" data-depr-pv="">
        Present value of the tax saved, by class: <b>{f(dep.pvShieldClass, 3)} M EUR</b>; one line: <b>{f(dep.pvShieldSingle, 3)} M EUR</b>.
        Left on the books after 25 years: {f(dep.bookClass, 2)} against {f(dep.bookSingle, 2)} M EUR (the residuals).
      </Text>
    </Example>
  );

  // ---- Example 7: the engine's cash flow table and its checks -----------------------------
  const r1 = rowsE.find((r) => r.year === 1);
  const cf1 = r1 ? (r1.revenue - r1.opex - otherCharges(r1) - r1.depreciation) * (1 - kn.taxRate) + r1.depreciation : null;
  const npvRows = eco ? npvOfRows(rowsE, eco.discountRate) : null;
  const npvAtIrr = eco && eco.IRR !== null ? npvOfRows(rowsE, eco.IRR) : null;
  const dpb = eco ? paybackOfRows(rowsE, eco.discountRate, true) : null;
  const spb = eco ? simplePaybackOfRows(rowsE, eco.FCI) : null;
  const ex7 = (
    <Example n={7} title="Cash flow, NPV, IRR and paybacks of the spray-drying plant">
      <OriginMark of={["engine", "page"]} run={runLive}
        arithmetic="the right column recomputes each quantity from the engine's own year-by-year table: the cash flow from taxable income, the NPV as the discounted sum, the paybacks from the running sums" />
      <Waiting runs={[runE]} what="The engine is solving the case." />
      {eco && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              {["year", "capital", "revenue", "cost of manufacture", "royalty and start-up", "depreciation", "taxable income", "tax", "cash flow", "discount factor", "running sum"].map((h, k) => (
                <Table.Th key={k} ta={k === 0 ? "left" : "right"}>{h}</Table.Th>))}
            </Table.Tr></Table.Thead>
            <Table.Tbody data-pr-rows="">
              {rowsE.map((r) => (
                <Table.Tr key={r.year}>
                  <Table.Td>{r.year}</Table.Td><Table.Td ta="right">{n0(r.investment)}</Table.Td><Table.Td ta="right">{n0(r.revenue)}</Table.Td>
                  <Table.Td ta="right">{n0(r.opex)}</Table.Td><Table.Td ta="right">{n0(otherCharges(r))}</Table.Td><Table.Td ta="right">{n0(r.depreciation)}</Table.Td>
                  <Table.Td ta="right">{n0(r.taxableIncome)}</Table.Td><Table.Td ta="right">{n0(r.tax)}</Table.Td><Table.Td ta="right">{n0(r.cashFlow)}</Table.Td>
                  <Table.Td ta="right">{f(r.discountFactor, 4)}</Table.Td><Table.Td ta="right">{n0(r.cumulativeDCF)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="xs" c="dimmed">EUR. The royalty column is revenue less cost, depreciation and taxable income, that is the royalty window{lg.royaltyRate !== null ? ` (${pc(lg.royaltyRate, 1)} of sales in operating years 1 to ${lg.royaltyExpiry})` : ""}.</Text>
          <CheckTable>
            <CheckRow label="cash flow of year 1, (R - K - d)(1 - t) + d, EUR" engine={r1?.cashFlow ?? null} relation={cf1} />
            <CheckRow label="NPV, sum of CF (1 + i)^(-j), EUR" engine={eco.NPV} relation={npvRows} />
            <CheckRow label="NPV at the engine's IRR, EUR (zero by definition)" engine={0} relation={npvAtIrr} />
            <CheckRow label="simple payback, years (the undiscounted operating flows reach I)" engine={eco.simplePayback} relation={spb} digits={3} />
            <CheckRow label="discounted payback, years" engine={eco.discountedPayback} relation={dpb} digits={3} />
          </CheckTable>
          {lg.wcUsed !== null && lg.wcSales !== null && lg.wcFraction !== null && (
            <Text size="xs" data-pr-wc="">
              Working capital W, three accepted methods on this plant: {pc(lg.wcSalesFrac, 1)} of annual sales = {n0(lg.wcSales)} EUR; {pc(lg.wcFciFrac, 1)} of the fixed capital =
              {" "}{n0(lg.wcFraction)} EUR; used in the appraisal (a fraction of the fixed capital) {n0(lg.wcUsed)} EUR.
            </Text>
          )}
        </>
      )}
      <InEngine id="cf" facts={[ENGINE_FACTS.appraise, ENGINE_FACTS.taxable, ENGINE_FACTS.wcSalvage, ENGINE_FACTS.paybackDisc]} />
    </Example>
  );

  // ---- Example 8: construction, ramp-up, start-up cost and a loan -----------------------------
  const rowsS = ecoS?.cashFlow ?? [];
  const shownS = rowsS.filter((r) => r.year <= 3 || r.year === rowsS[rowsS.length - 1]?.year);
  const ex8 = (
    <Example n={8} title="Construction schedule, ramp-up, start-up cost and a loan">
      <OriginMark of={["engine", "page"]} run={runStartup}
        arithmetic="the NPV row recomputes the discounted sum of the engine's table, with the construction outflows (j < 0) compounded by (1 + i)^(-j)" />
      <Waiting runs={[runS]} what="The engine is solving the ammonia plant of the case; it takes longer than the first." />
      {ecoS && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              {["year", "production", "capital", "revenue", "cost of manufacture", "start-up cost", "cash flow", "running sum"].map((h, k) => (
                <Table.Th key={k} ta={k === 0 ? "left" : "right"}>{h}</Table.Th>))}
            </Table.Tr></Table.Thead>
            <Table.Tbody data-pr-startup="">
              {shownS.map((r) => (
                <Table.Tr key={r.year}>
                  <Table.Td>{r.year}</Table.Td><Table.Td ta="right">{f(r.productionFraction ?? null, 2)}</Table.Td><Table.Td ta="right">{n0(r.investment)}</Table.Td>
                  <Table.Td ta="right">{n0(r.revenue)}</Table.Td><Table.Td ta="right">{n0(r.opex)}</Table.Td><Table.Td ta="right">{n0(r.startupCost ?? null)}</Table.Td>
                  <Table.Td ta="right">{n0(r.cashFlow)}</Table.Td><Table.Td ta="right">{n0(r.cumulativeDCF)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="xs" c="dimmed">EUR; years 1 to 3 and the last year (year {rowsS[rowsS.length - 1]?.year}) are shown; the case declares three construction years, a ramp-up of the first two operating years and a start-up cost in year 1.</Text>
          <CheckTable>
            <CheckRow label="project NPV, EUR" engine={ecoS.NPV} relation={npvOfRows(rowsS, ecoS.discountRate)} />
            <CheckRow label="discounted payback, years" engine={ecoS.discountedPayback} relation={paybackOfRows(rowsS, ecoS.discountRate, true)} digits={3} />
          </CheckTable>
          {lgS.equityNpv !== null && (
            <Text size="sm" data-pr-equity="">
              With a loan of {f(lgS.loanFraction, 2)} of the fixed capital the owners&apos; view differs from the project&apos;s: equity NPV {n0(lgS.equityNpv)} EUR at {pc(lgS.equityRate, 1)},
              equity IRR {f(lgS.equityIrr, 2)} %, equity discounted payback {f(lgS.equityPayback, 2)} years, beside the project NPV {n0(ecoS.NPV)} EUR.
              {ecoS.sensitivity ? ` The engine's sensitivity of the project NPV to the loan's rate and share: ${ecoS.sensitivity.inputs.map((s) => `${s.input} swing ${n0(s.NPVswing)} EUR`).join("; ")}.` : ""}
            </Text>
          )}
        </>
      )}
      <InEngine id="startup" facts={[ENGINE_FACTS.appraise]} />
    </Example>
  );

  // ---- Example 9: the illustrative plant's cash flow ---------------------------------------------
  const ex9 = (
    <Example n={9} title="Cash flow and discount rate of the illustrative plant">
      <OriginMark of={["page", "assumption"]} note="the year-end discounted cash flow of the engine's appraisal without construction years; the rates, tax and capital are illustrations" />
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Working capital W" unit="M EUR" value={p.workingCapital} step={1} onChange={(v) => set("workingCapital", v)} />
        <Num label="Project life n" unit="year" value={p.life} step={1} onChange={(v) => set("life", Math.max(1, Math.round(v)))} />
        <Num label="Salvage" unit="% of I" value={+(100 * p.salvage).toFixed(2)} step={1} onChange={(v) => set("salvage", v / 100)} />
        <Num label="Tax rate" unit="%" value={+(100 * p.tax).toFixed(2)} step={1} onChange={(v) => set("tax", v / 100)} />
        <Num label="Discount rate i" unit="%" value={+(100 * p.rate).toFixed(3)} step={0.5} onChange={(v) => set("rate", v / 100)} />
        <NativeSelect size="xs" label="Cost route" description="itemised, or the engine's COM_d" w={190} value={route}
          data={[{ value: "itemised", label: "itemised (Example 2)" }, { value: "turton", label: "Choupo COM_d" }]}
          onChange={(e) => setRoute(e.currentTarget.value as CostRoute)} />
      </Group>
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Component T1 (risk-free)" unit="%" value={+(100 * t1).toFixed(3)} step={0.5} onChange={(v) => setT1(v / 100)} w={170} />
        <Num label="Component T2 (risk premium)" unit="%" value={+(100 * t2).toFixed(3)} step={0.5} onChange={(v) => setT2(v / 100)} w={190} />
        <Num label="Inflation (current prices only)" unit="%" value={+(100 * infl).toFixed(3)} step={0.5} onChange={(v) => setInfl(v / 100)} w={200} />
        <Anchor component="button" type="button" size="xs" onClick={() => set("rate", built)}>Set i = {pc(built, 2)}</Anchor>
      </Group>
      <Text size="xs" data-rate="">
        (1 + {f(t1, 3)})(1 + {f(t2, 3)}) - 1 = <b>{pc(built, 2)}</b>; the same rate in current prices with {pc(infl, 1)} inflation:{" "}
        <b>{pc(nominalRate(built, infl), 2)}</b> (valid only if the flows are in current prices).
      </Text>
      <PanTable>
        <Table.Tbody data-cashflow="">
          <Table.Tr><Table.Td>Sales, M EUR / yr</Table.Td><Table.Td ta="right">{f(cfr.sales)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Cash cost of production, M EUR / yr</Table.Td><Table.Td ta="right">{f(cfr.cash)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Depreciation, M EUR / yr</Table.Td><Table.Td ta="right">{f(cfr.depreciation)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Taxable income, M EUR / yr</Table.Td><Table.Td ta="right">{f(cfr.sales - cfr.cash - cfr.depreciation)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Cash flow, years 1 to {Math.min(p.deprLife, p.life)} (after tax, depreciation added back)</Table.Td><Table.Td ta="right">{f(cfr.cf[1])}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Cash flow, last year (working capital and taxed salvage back)</Table.Td><Table.Td ta="right">{f(cfr.cf[p.life])}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Year 0: fixed capital and working capital</Table.Td><Table.Td ta="right">{f(cfr.cf[0])}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><b>NPV at {pc(p.rate, 2)}, M EUR</b></Table.Td><Table.Td ta="right" data-npv=""><b>{f(cfr.npv)}</b></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><b>IRR</b></Table.Td><Table.Td ta="right" data-irr=""><b>{cfr.irr === null ? "none" : pc(cfr.irr, 2)}</b></Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Simple payback, year</Table.Td><Table.Td ta="right">{f(cfr.simplePayback)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><b>Discounted payback, year</b></Table.Td><Table.Td ta="right" data-dpb=""><b>{f(cfr.discountedPayback)}</b></Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      {cfr.irr !== null && cfr.irr > 2 && (
        <Alert color="orange" variant="light">
          An IRR above 200 % indicates a scale error upstream: the cash flow is far larger than the investment. The engine prints a warning for the same condition.
        </Alert>
      )}
      <InEngine id="irr" facts={[ENGINE_FACTS.irrWarning]} />
    </Example>
  );

  // ---- Example 10: the engine's three break-evens --------------------------------------------------
  const xCheck = lg.F !== null && lg.V !== null && lg.R !== null ? operatingBreakEven(lg.F, lg.R, lg.V) : null;
  const npvBack = ecoB?.NPV ?? null;
  const ex10 = (
    <Example n={10} title="Three break-evens of the spray-drying plant">
      <OriginMark of={["engine", "page"]} run={runBack}
        arithmetic="the operating break-even is F/(R - V) on the engine's printed F, V and R; the last row is a second engine run with the powder price set to the engine's break-even price" />
      <Waiting runs={[runE, runB]} what="The engine is solving the case, and then the same case at the break-even price." />
      {eco && (
        <>
          <CheckTable>
            <CheckRow label="operating break-even x* = F/(R - V), fraction of nameplate" engine={lg.xOperating} relation={xCheck} digits={4} />
          </CheckTable>
          <Text size="sm" data-pr-be="">
            Fixed part F = {n0(lg.F)} EUR/yr (0.180 I + 2.73 C_OL + depreciation); variable part V = {n0(lg.V)} EUR/yr at full production; sales R = {n0(lg.R)} EUR/yr at full
            production, net of the royalty on sales. Break-even in the NPV, for the fraction of nameplate production sold: {f(lg.xNpv, 4)}. Break-even in the price of the powder:
            {" "}<b>{f(pStar, 3)} EUR/kg</b> against {f(kn.price, 3)} EUR/kg declared.
          </Text>
          {npvBack !== null && (
            <Text size="sm" data-pr-back="">
              The appraisal run again with the powder at {f(pStar, 4)} EUR/kg returns an NPV of {n0(npvBack)} EUR (zero within the engine&apos;s bisection tolerance), against {n0(eco.NPV)} EUR
              at the declared price.
            </Text>
          )}
          <Text size="xs" c="dimmed">
            The three answers differ because the NPV answers carry the capital charge, the tax, the working capital, the royalty window and the discounting, and the operating one is a
            single year&apos;s cost against its sales.
          </Text>
        </>
      )}
      <InEngine id="breakEven" facts={[ENGINE_FACTS.breakEven, ENGINE_FACTS.royalty]} />
    </Example>
  );

  // ---- Example 11: the illustrative plant's break-even ----------------------------------------
  const ex11 = (
    <Example n={11} title="Break-even capacity of the illustrative plant">
      <OriginMark of={["page", "assumption"]} note="costs of Example 2, sales at its price; the NPV break-even from the cash flow of Example 9" />
      <BreakEvenChart p={p} />
      <PanTable>
        <Table.Tbody data-breakeven="">
          <Table.Tr><Table.Td>Fixed part of the total cost (at 0 % sold), M EUR / yr</Table.Td><Table.Td ta="right">{f(be.fixed)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Part that grows to 100 %, M EUR / yr</Table.Td><Table.Td ta="right">{f(be.variableFull)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Sales at 100 %, M EUR / yr</Table.Td><Table.Td ta="right">{f(be.salesFull)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td><b>Break-even, accounting (with depreciation and financing)</b></Table.Td><Table.Td ta="right" data-be-acc=""><b>{pc(be.accounting)}</b></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><b>Break-even, cash (without them)</b></Table.Td><Table.Td ta="right" data-be-cash=""><b>{pc(be.cash)}</b></Table.Td></Table.Tr>
          <Table.Tr><Table.Td><b>Break-even, NPV = 0 at the discount rate</b></Table.Td><Table.Td ta="right" data-be-npv=""><b>{pc(be.npv)}</b></Table.Td></Table.Tr>
          <Table.Tr><Table.Td>Check: the NPV with that fraction put back, M EUR</Table.Td>
            <Table.Td ta="right" data-be-check="">{be.npv === null ? "—" : f(cashFlowOf({ ...p, load: be.npv }, route).npv, 6)}</Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        The quantity sold in Example 2 is {pc(p.load, 0)} of the design production: the plant lies {be.npv !== null && p.load > be.npv ? "above" : "below"} its NPV break-even.
      </Text>
    </Example>
  );

  // ---- Example 12: the price elasticity from the break-even price ------------------------------
  const eP = eco && pStar !== null ? elasticityFromBreakEven(kn.price, pStar) : null;
  const slope = eco && npvBack !== null && pStar !== null && Math.abs(kn.price - pStar) > 1e-12 ? (eco.NPV - npvBack) / (kn.price - pStar) : null;
  const ex12 = (
    <Example n={12} title="Elasticity of the NPV to the selling price of the powder">
      <OriginMark of={["engine", "page"]} run={runBack}
        arithmetic="the slope b is the difference of the two engine NPVs over the difference of the two prices; E_p = p / (p - p*) and (p/NPV) b are the same number if the NPV is linear in the price" />
      <Waiting runs={[runE, runB]} what="The engine is solving the case at the declared price and at the break-even price." />
      {eco && eP !== null && slope !== null && eco.NPV !== 0 && (
        <CheckTable>
          <CheckRow label="E_p = p/(p - p*), from the break-even price" engine={eP} relation={(slope * kn.price) / eco.NPV} digits={4} />
        </CheckTable>
      )}
      {eco && slope !== null && (
        <Text size="sm">
          b = {f(slope / 1e6, 4)} million EUR of NPV per EUR/kg of price. The engine&apos;s `sensitivity {"{}"}` block moves declared inputs one at a time on the converged flowsheet (Example 8 shows its output for the loan);
          this case declares none, so the slope here comes from two appraisals.
        </Text>
      )}
      <InEngine id="sens" facts={[ENGINE_FACTS.sensitivity]} />
    </Example>
  );

  // ---- Example 13: the tornado of the illustrative plant --------------------------------------
  const ex13 = (
    <Example n={13} title="One-at-a-time sensitivity of the illustrative plant">
      <OriginMark of={["page", "assumption"]} note="one input at a time on the cash flow of Example 9; no probability is attached to any input" />
      <Group gap="md" align="flex-end">
        <Num label="Relative step" unit="%" value={+(100 * delta).toFixed(2)} step={1} onChange={(v) => setDelta(Math.min(0.5, Math.max(0.01, v / 100)))} />
      </Group>
      <Tornado rows={sens} base={cfr.npv} />
      <PanTable>
        <Table.Thead><Table.Tr><Table.Th>Input</Table.Th><Table.Th ta="right">NPV at -step, M EUR</Table.Th><Table.Th ta="right">NPV at +step, M EUR</Table.Th>
          <Table.Th ta="right">Elasticity</Table.Th><Table.Th ta="right">Share of cash cost</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody data-sens="">
          {sens.map((r) => (
            <Table.Tr key={r.key} data-sens-row={r.key}>
              <Table.Td>{r.label}{r.above10 ? " (above 10 % of the cost)" : ""}</Table.Td>
              <Table.Td ta="right">{f(r.npvLow)}</Table.Td><Table.Td ta="right">{f(r.npvHigh)}</Table.Td>
              <Table.Td ta="right">{f(r.elasticity)}</Table.Td>
              <Table.Td ta="right">{r.costShare === null ? "—" : pc(r.costShare)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        Elasticity: per cent change of the NPV per per cent change of the input. The fixed capital also moves the lines that rest on it (maintenance, taxes, insurance, depreciation).
        A one-at-a-time sensitivity ranks levers; it measures no risk.
      </Text>
    </Example>
  );

  // ---- Example 14: the market arithmetic -----------------------------------------------------------
  const ex14 = (
    <Example n={14} title="Price index, currency, apparent consumption, CIF and unit margin">
      <OriginMark of={["page", "assumption"]} note="arithmetic on the numbers set below; the indices, the rate and the uplifts are illustrations" />
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Cost quoted" value={mk.cost} onChange={(v) => setMk({ ...mk, cost: v })} />
        <Num label="Index in the quotation year" value={mk.idxThen} onChange={(v) => setMk({ ...mk, idxThen: Math.max(1e-9, v) })} w={190} />
        <Num label="Index now" value={mk.idxNow} onChange={(v) => setMk({ ...mk, idxNow: v })} />
        <Num label="Amount to convert" value={mk.amount} onChange={(v) => setMk({ ...mk, amount: v })} w={170} />
        <Num label="Target units per source unit" value={mk.fx} step={0.05} onChange={(v) => setMk({ ...mk, fx: v })} w={200} />
      </Group>
      <Text size="sm" data-market-index="">
        Brought to the present level: {mk.cost} x {mk.idxNow} / {mk.idxThen} = <b>{f(actualised(mk.cost, mk.idxNow, mk.idxThen), 2)}</b>.
        Converted: {mk.amount} x {mk.fx} = <b>{f(converted(mk.amount, mk.fx), 2)}</b>.
      </Text>
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Production" unit="tonne / yr" value={mk.prod} onChange={(v) => setMk({ ...mk, prod: v })} />
        <Num label="Imports" unit="tonne / yr" value={mk.imp} onChange={(v) => setMk({ ...mk, imp: v })} />
        <Num label="Exports" unit="tonne / yr" value={mk.exp} onChange={(v) => setMk({ ...mk, exp: v })} />
        <Num label="FOB price" value={mk.fob} step={10} onChange={(v) => setMk({ ...mk, fob: v })} />
        <Num label="Freight" unit="% of FOB" value={+(100 * mk.freight).toFixed(2)} step={1} onChange={(v) => setMk({ ...mk, freight: v / 100 })} />
        <Num label="Insurance" unit="% of FOB" value={+(100 * mk.insurance).toFixed(2)} step={0.5} onChange={(v) => setMk({ ...mk, insurance: v / 100 })} />
        <Num label="Raw material per unit sold" unit="EUR / unit" value={mk.rawPerUnit} step={0.1} w={180} onChange={(v) => setMk({ ...mk, rawPerUnit: v })} />
      </Group>
      <Text size="sm" data-market-trade="">
        Apparent consumption = {mk.prod} + {mk.imp} - {mk.exp} = <b>{f(apparentConsumption(mk.prod, mk.imp, mk.exp), 1)}</b> tonne / yr.
        CIF = {mk.fob} x (1 + {f(mk.freight, 3)} + {f(mk.insurance, 3)}) = <b>{f(cifOf(mk.fob, mk.freight, mk.insurance), 2)}</b>.
        Unit gross margin = {f(p.price, 2)} - {f(mk.rawPerUnit, 2)} = <b>{f(mkt.margin, 2)} EUR per unit</b> ({pc(mkt.fraction)} of the price, price of Example 2).
      </Text>
      <Text size="sm">
        The volume forecast is treated in the{" "}
        <Anchor component="button" type="button" onClick={() => setActiveMethodTool("demand-forecast")}>demand-forecast</Anchor> chapter.
      </Text>
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it -----------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number) => PLANT_RUN_STEPS.find((s) => s.n === n)!.title;
  const blocks: LessonBlock[] = [
    //  The figure and its controls stand before the first section's text.
    { id: "cost", title: titleOf(1), pieces: [bench(figure), { kind: "step", n: 1 }, bench(ex1), bench(ex2)] },
    { id: "labour", title: titleOf(2), pieces: [{ kind: "step", n: 2 }, bench(ex3), bench(ex4)] },
    { id: "depreciation", title: titleOf(3), pieces: [{ kind: "step", n: 3 }, bench(ex5), bench(ex6)] },
    { id: "cash-flow", title: titleOf(4), pieces: [{ kind: "step", n: 4 }, bench(ex7), bench(ex8), bench(ex9)] },
    { id: "break-even", title: titleOf(5), pieces: [{ kind: "step", n: 5 }, bench(ex10), bench(ex11)] },
    { id: "sensitivity", title: titleOf(6), pieces: [{ kind: "step", n: 6 }, bench(ex12), bench(ex13)] },
    { id: "market", title: titleOf(7), pieces: [{ kind: "step", n: 7 }, bench(ex14)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Operating cost, cash flow and break-even of a plant",
    question: PLANT_RUN_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {eco
            ? <>The spray-drying plant of the engine&apos;s run: NPV {f(eco.NPV / 1e6, 3)} million EUR at {pc(eco.discountRate, 1)}, IRR {eco.IRR === null ? "none" : pc(eco.IRR, 2)}, discounted payback {f(eco.discountedPayback, 2)} years.</>
            : <>The net present value of the spray-drying plant is read from the engine&apos;s run and appears when it has finished.</>}
        </Text>
        <OriginMark of="engine" run={runLive} />
      </Group>
    ),
    steps: PLANT_RUN_STEPS, quiz: PLANT_RUN_QUIZ, limits: PLANT_RUN_LIMITS,
    blocks,
  };
  return <LessonDocument tool="plant-running-cost" doc={doc} />;
}
