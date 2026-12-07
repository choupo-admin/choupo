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
  EconomicsErrorsTool -- the chapter "Errors in the economics of a plant"
  (commission C210, synthesis item E7; a handbook chapter since C535).

  THE TASK (CLAUDE.md section 10): before an economics chapter is handed in,
  to check eight common errors against its numbers: the wrong calculation and
  the right one on the same inputs, and what the engine does about each.

  ONE LIVE RUN of a bundled case (economics04_building_royalty_breakeven, the
  spray-drying plant of the plant-running-cost chapter; its discount rate, tax
  rate, powder price and project life are the controls; a second run puts the
  engine's break-even price back in).  Each error is set beside the engine's
  printed numbers for that plant, and then on an editable illustrative plant
  whose arithmetic is economicsErrorsMath.ts (React-free, held by
  tests/economicsErrors.test.ts, which also holds each guard sentence to the
  engine source it cites), marked as the page's.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Box, Group, Loader, NativeSelect, NumberInput, Stack, Table, Text, TextInput, Title,
} from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import { inkVar } from "../../theme/inks.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import {
  ECON_ERRORS_LIMITS, ECON_ERRORS_OPENING, ECON_ERRORS_QUIZ, ECON_ERRORS_STEPS,
} from "./economicsErrorsLesson.js";
import {
  GUARDS, UNITS, annuityFactor, buildingCost, irrOf, plantDefaults, plantNpv,
  profitBreakEvenN, rateAndIrr, royalty, soldQuantity, spreadOf, taxBase,
  twoRevenues, utilityBill, wcDefaults, workingCapitals,
  type ClassId, type Guard, type GuardKind, type PlantEcon,
} from "./economicsErrorsMath.js";
import {
  ECON_DEFAULTS, ECON_WITNESS, econOverrides, npvOfRows, readAppraisalLog, type EconKnobs,
} from "./plantRunEngine.js";

const f = (x: number | null | undefined, p = 2): string =>
  (x === null || x === undefined || !Number.isFinite(x) ? "—" : x.toFixed(p));
const n0 = (x: number | null | undefined): string =>
  (x === null || x === undefined || !Number.isFinite(x) ? "—" : Math.round(x).toLocaleString("en-US").replace(/,/g, " "));
const pct = (x: number | null, p = 1): string => (x === null ? "none" : `${(100 * x).toFixed(p)} %`);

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

const KIND_WORD: Record<GuardKind, string> = {
  refuses: "refused by the engine", announces: "announced by the engine",
  constructs: "evaluated once, not compared", none: "no check in the engine",
};

// ---- small parts -----------------------------------------------------------------------------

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

/** The one short note per section: what the engine does about the class, and the file it is in. */
function InEngine({ id }: { id: ClassId }): JSX.Element {
  const gs: readonly Guard[] = GUARDS[id];
  return (
    <Text size="xs" c="dimmed" data-guard={id}>
      In the engine: {gs.map((g, k) => (
        <span key={k} data-guard-kind={g.kind}>
          {k > 0 ? " " : ""}{KIND_WORD[g.kind]}: {g.says}
          {g.file !== "" && <> (<code>{g.file}</code>{g.gate ? <>, held by the check <code>{g.gate}</code></> : null})</>}
        </span>
      ))}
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
      <Group gap="sm" wrap="nowrap" align="center" data-ee-waiting="">
        <Loader size="xs" />
        <Text size="xs" c="dimmed">{what}</Text>
      </Group>
    );
  }
  return null;
}

/** The two sides of an error on the same inputs. */
function Side({ title, tone, children }: {
  title: string; tone: "wrong" | "right"; children: React.ReactNode;
}): JSX.Element {
  return (
    <Box data-side={tone} p="xs" style={{
      flex: "1 1 280px", minWidth: 240, borderRadius: 4,
      border: `1px solid ${tone === "wrong" ? inkVar.error : inkVar.success}`,
    }}>
      <Text size="sm" fw={600}>{tone === "wrong" ? "Erroneous: " : "Correct: "}{title}</Text>
      <Box mt={4}>{children}</Box>
    </Box>
  );
}

/** One line of a check: the engine's number, the relation's number, the difference. */
function CheckRow({ label, engine, relation, digits = 0 }: {
  label: string; engine: number | null; relation: number | null; digits?: number;
}): JSX.Element {
  const d = engine !== null && relation !== null ? relation - engine : null;
  const fm = (x: number | null) => (digits === 0 ? n0(x) : f(x, digits));
  return (
    <Table.Tr>
      <Table.Td>{label}</Table.Td>
      <Table.Td ta="right">{fm(engine)}</Table.Td>
      <Table.Td ta="right">{fm(relation)}</Table.Td>
      <Table.Td ta="right">{fm(d)}</Table.Td>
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

/** NPV against the discount rate; the declared rate (dashed) and the IRR (point). */
function NpvChart({ rates, npvs, irr, chosen, unitLabel }: {
  rates: readonly number[]; npvs: readonly number[]; irr: number | null; chosen: number; unitLabel: string;
}): JSX.Element {
  const W = 540, H = 230, ML = 56, MR = 14, MT = 12, MB = 38;
  const lo = Math.min(0, ...npvs), hi = Math.max(0, ...npvs);
  const span = Math.max(hi - lo, 1e-9);
  const xMax = rates[rates.length - 1] ?? 0.8;
  const sx = (x: number) => ML + (x / xMax) * (W - ML - MR);
  const sy = (y: number) => H - MB - ((y - lo) / span) * (H - MT - MB);
  return (
    <Box data-chart="npv-vs-rate" style={{ maxWidth: W }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label="Net present value against discount rate">
        <line x1={ML} x2={W - MR} y1={sy(0)} y2={sy(0)} stroke={INK} strokeWidth={0.8} />
        {rates.filter((_, k) => k % 4 === 0).map((x) => (
          <text key={x} x={sx(x)} y={H - MB + 13} textAnchor="middle" fontSize={9} fill={INK}>{Math.round(100 * x)}</text>
        ))}
        {[lo, (lo + hi) / 2, hi].map((y, k) => (
          <text key={k} x={ML - 5} y={sy(y) + 3} textAnchor="end" fontSize={9} fill={INK}>{y.toFixed(1)}</text>
        ))}
        <text x={(ML + W - MR) / 2} y={H - 5} textAnchor="middle" fontSize={10} fill={TEXTC}>discount rate (%)</text>
        <text x={12} y={(MT + H - MB) / 2} fontSize={10} fill={TEXTC} textAnchor="middle"
          transform={`rotate(-90 12 ${(MT + H - MB) / 2})`}>{unitLabel}</text>
        <polyline fill="none" stroke={inkVar.info} strokeWidth={2}
          points={rates.map((x, k) => `${sx(x)},${sy(npvs[k] ?? 0)}`).join(" ")} />
        {chosen <= xMax && <line x1={sx(chosen)} x2={sx(chosen)} y1={MT} y2={H - MB} stroke={inkVar.warning}
          strokeDasharray="4 3" strokeWidth={1.2} />}
        {irr !== null && irr <= xMax && <circle cx={sx(irr)} cy={sy(0)} r={4} fill={inkVar.success} />}
      </svg>
      <Text size="xs" c="dimmed">
        Blue line: NPV(i). Orange dashed line: the discount rate declared. Green point: the IRR, where the curve crosses zero.
      </Text>
    </Box>
  );
}

// ---- reading what the engine printed -------------------------------------------------------------

interface BuildingLog { grades: { grade: string; area: number; cost: number }[]; rooms: number | null; area: number | null; total: number | null }
function readBuilding(log: string | null | undefined): BuildingLog {
  const s = log ?? "";
  const grades: BuildingLog["grades"] = [];
  const re = /grade\s+(\w+)\s+([\d.]+) m2\s+->\s+(\d+) EUR/g;
  for (let m = re.exec(s); m !== null; m = re.exec(s)) grades.push({ grade: m[1]!, area: Number(m[2]), cost: Number(m[3]) });
  const t = /Building \((\d+) room\(s\), ([\d.]+) m2 of room area\)\s+C_BM =\s+(\d+) EUR/.exec(s);
  return { grades, rooms: t ? Number(t[1]) : null, area: t ? Number(t[2]) : null, total: t ? Number(t[3]) : null };
}
const readFlow = (log: string | null | undefined): number | null => {
  const m = /powder\s+([\d.]+) kg\/s x/.exec(log ?? "");
  return m ? Number(m[1]) : null;
};

// ---- the chapter ---------------------------------------------------------------------------------

export function EconomicsErrorsTool(): JSX.Element {
  // ---- the engine's runs ---------------------------------------------------------
  const [kn, setKn] = useState<EconKnobs>(ECON_DEFAULTS);
  const knKey = JSON.stringify(kn);
  const runE = useMethodRun(ECON_WITNESS, econOverrides(kn), knKey, "choupoSolve");
  const eco = runE.result?.economics ?? null;
  const lg = useMemo(() => readAppraisalLog(runE.result?.log), [runE.result]);
  const bld = useMemo(() => readBuilding(runE.result?.log), [runE.result]);
  const flow = useMemo(() => readFlow(runE.result?.log), [runE.result]);
  const pStar = eco?.breakEvenPrices?.find((b) => b.stream === "powder")?.breakEven ?? null;
  const runB = useMethodRun(pStar !== null ? ECON_WITNESS : null, econOverrides(kn, pStar ?? kn.price), `${knKey}|${pStar}`, "choupoSolve");
  const ecoB = runB.result?.economics ?? null;
  const runLive: EngineRun = { mode: "live", case: ECON_WITNESS, busy: runE.busy, runKey: knKey };
  const runBack: EngineRun = { mode: "live", case: `${ECON_WITNESS} at the break-even price`, busy: runE.busy || runB.busy };
  const rows = eco?.cashFlow ?? [];
  const opRows = rows.filter((r) => r.revenue > 0);
  const y1 = opRows[0] ?? null;

  // ---- the illustrative plants (the page's arithmetic) ------------------------------
  const [sold, setSold] = useState({ productionM: 14, marketM: 8, share: 0.25, factor: 6, price: 3, scaleSlip: 1 });
  const sr = useMemo(() => soldQuantity(sold), [sold]);
  const [plant, setPlant] = useState<PlantEcon>(plantDefaults());
  const [pBE, setPBE] = useState(2.0);
  const tr = useMemo(() => twoRevenues(plant, pBE), [plant, pBE]);
  const tx = useMemo(() => taxBase(plant), [plant]);
  const setP = <K extends keyof PlantEcon>(k: K, v: PlantEcon[K]) => setPlant({ ...plant, [k]: v });
  const [roy, setRoy] = useState({ rate: 0.08, sales: 30, window: 0, L: 10, i: 0.10 });
  const rr = useMemo(() => royalty(roy), [roy]);
  const [wc, setWc] = useState(wcDefaults());
  const wr = useMemo(() => workingCapitals(wc), [wc]);
  const [rt, setRt] = useState({ I: 30, cf: 6, L: 10, i: 0.60, scale: 12 });
  const rres = useMemo(() => rateAndIrr(rt), [rt]);
  const [ub, setUb] = useState({ qty: 10800, qtyUnit: "GJ", price: 0.10, priceUnit: "kWh" });
  const bill = useMemo(() => utilityBill(ub.qty, ub.qtyUnit, ub.price, ub.priceUnit), [ub]);
  const [area, setArea] = useState(1500);
  const [decl, setDecl] = useState({ perM2: 600, year: 2026, source: "", reason: "" });
  const [other, setOther] = useState(200);
  const bc = useMemo(() => buildingCost(area, decl), [area, decl]);
  const unitOpts = UNITS.map((u) => ({ value: u.id, label: `${u.id} (${u.dim})` }));

  // ---- the figure: the engine's NPV against the discount rate ------------------------
  const rates = useMemo(() => Array.from({ length: 41 }, (_, k) => 0.02 * k), []);
  const npvCurve = useMemo(() => rates.map((x) => npvOfRows(rows, x) / 1e6), [rates, rows]);
  const figure = (
    <Box data-ee-figure="">
      <OriginMark of={["engine", "assumption"]} run={runLive}
        note="the appraisal of the bundled spray-drying plant (economics04); the controls rewrite its declared discount rate, tax rate, powder price and project life" />
      <Box style={KNOB_GRID} mt={6}>
        <KnobSlider knob={KNOBS.discountRate} value={kn.discountRate} onChange={(v) => setKn((k) => ({ ...k, discountRate: v }))} />
        <KnobSlider knob={KNOBS.taxRate} value={kn.taxRate} onChange={(v) => setKn((k) => ({ ...k, taxRate: v }))} />
        <KnobSlider knob={KNOBS.price} value={kn.price} onChange={(v) => setKn((k) => ({ ...k, price: v }))} />
        <KnobSlider knob={KNOBS.projectLife} value={kn.projectLife} onChange={(v) => setKn((k) => ({ ...k, projectLife: Math.round(v) }))} />
      </Box>
      <Waiting runs={[runE]} what="The engine is solving the case and its appraisal." />
      {eco && rows.length > 0 && (
        <Box mt={8}>
          <NpvChart rates={rates} npvs={npvCurve} irr={eco.IRR} chosen={eco.discountRate} unitLabel="NPV (million EUR)" />
          <Text size="xs" c="dimmed">
            NPV of the engine&apos;s cash-flow table against the discount rate. At the declared {pct(eco.discountRate, 1)} the NPV is {f(eco.NPV / 1e6, 3)} million EUR;
            the IRR is {eco.IRR === null ? "none" : pct(eco.IRR, 2)}; the fixed capital is {f(eco.FCI / 1e6, 3)} million EUR.
          </Text>
        </Box>
      )}
    </Box>
  );

  // ---- Example 1: the engine's revenue and the product flow ---------------------------
  const ex1 = (
    <Example n={1} title="Revenue of the spray-drying plant">
      <OriginMark of={["engine", "page"]} run={runLive}
        arithmetic="the relation column is R / (3600 p H), the mass flow that the printed revenue implies at the declared price and the operating hours" />
      <Waiting runs={[runE]} what="The engine is solving the case." />
      {eco && eco.operatingHours !== undefined && flow !== null && (
        <>
          <CheckTable>
            <CheckRow label="revenue R, EUR per year" engine={eco.revenue} relation={3600 * flow * kn.price * eco.operatingHours} />
            <CheckRow label="mass flow of the powder, kg/s (printed to four decimals)" engine={flow}
              relation={eco.revenue / (3600 * kn.price * eco.operatingHours)} digits={4} />
          </CheckTable>
          <Text size="xs">
            Operating hours H = {n0(eco.operatingHours)} h per year ({eco.operatingHoursFrom ?? "declared"}). The first row is evaluated on the flow as the engine printed it, rounded to four
            decimals; the second recovers the flow from the revenue. The quantity sold is the stream&apos;s own flow: the case declares no sales quantity.
          </Text>
        </>
      )}
      <InEngine id="sold" />
    </Example>
  );

  // ---- Example 2: the page's illustration of class 1 ---------------------------------
  const ex2 = (
    <Example n={2} title="Quantity sold of an illustrative plant">
      <OriginMark of={["page", "assumption"]} note="computed here from the inputs; the inputs are illustrations" />
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Plant production Q" unit="million packs / yr" value={sold.productionM} step={1}
          onChange={(v) => setSold({ ...sold, productionM: v })} />
        <Num label="Market demand D" unit="million packs / yr, as the series gives it" value={sold.marketM} step={1}
          onChange={(v) => setSold({ ...sold, marketM: v })} w={190} />
        <Num label="Share won s" value={sold.share} step={0.05} onChange={(v) => setSold({ ...sold, share: v })} />
        <Num label="Unargued factor" unit="to fill the plant" value={sold.factor} step={0.5}
          onChange={(v) => setSold({ ...sold, factor: v })} />
        <Num label="Price" unit="EUR / pack" value={sold.price} step={0.1} onChange={(v) => setSold({ ...sold, price: v })} />
        <NativeSelect size="xs" label="Series is in" description="read as millions"
          value={String(sold.scaleSlip)} w={150}
          data={[{ value: "1", label: "millions (read right)" }, { value: "1000", label: "thousands (read as millions)" }]}
          onChange={(e) => setSold({ ...sold, scaleSlip: Number(e.currentTarget.value) })} />
      </Group>
      <Group align="stretch" gap="sm" wrap="wrap">
        <Side tone="wrong" title="book the factor and the series as written">
          <Text size="sm" data-sold-wrong="">
            N = D s x factor x slip = <b>{f(sr.wrong, 1)} million packs a year</b> = {f(sr.wrongOverProduction, 2)} x the production.
            Revenue <b>{f(sr.revenueWrongMEUR, 1)} M EUR</b> a year.
          </Text>
          {sr.wrongOverProduction > 1 && (
            <Text size="xs" c="red" mt={4} data-impossible="">
              Impossible: the plant makes at most {f(sold.productionM, 1)} million packs a year.
            </Text>
          )}
        </Side>
        <Side tone="right" title="the smaller of the plant and the market share">
          <Text size="sm" data-sold-right="">
            N = min(Q, D s) = <b>{f(sr.right, 2)} million packs a year</b>. Revenue <b>{f(sr.revenueRightMEUR, 1)} M EUR</b> a year.
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            Filling the plant would need the market share multiplied by <b>{f(sr.fillFactor, 2)}</b>: the assumption to be argued and shown in the report.
            The forecast behind D is the subject of the demand-forecast chapter.
          </Text>
        </Side>
      </Group>
    </Example>
  );

  // ---- Example 3: the engine's three break-evens and the price put back --------------
  const npvBack = ecoB?.NPV ?? null;
  const ex3 = (
    <Example n={3} title="Break-even answers and the price put back">
      <OriginMark of={["engine"]} run={runBack}
        note="the printed break-evens of the first run; the second run sets the powder price to the engine's own break-even price" />
      <Waiting runs={[runE, runB]} what="The engine is solving the case at the declared price and at the break-even price." />
      {eco && (
        <>
          <Text size="sm" data-ee-be="">
            Operating break-even {f(lg.xOperating, 4)} of the nameplate production; NPV break-even {f(lg.xNpv, 4)}; price break-even
            {" "}<b>{f(pStar, 3)} EUR/kg</b> against {f(kn.price, 3)} EUR/kg declared. The three differ because the NPV answers carry the capital charge, the tax, the working capital,
            the royalty window and the discounting, and the operating one is a single year&apos;s cost against its sales.
          </Text>
          {npvBack !== null && pStar !== null && (
            <Text size="sm" data-ee-back="">
              The appraisal run again with the powder at {f(pStar, 4)} EUR/kg returns an NPV of <b>{n0(npvBack)} EUR</b> (zero within the engine&apos;s bisection tolerance), against
              {" "}{n0(eco.NPV)} EUR at the declared price.
            </Text>
          )}
        </>
      )}
      <InEngine id="twoRevenues" />
    </Example>
  );

  // ---- Example 4: the page's break-even at two prices ---------------------------------
  const ex4 = (
    <Example n={4} title="Break-even at two prices, illustrative plant">
      <OriginMark of={["page", "assumption"]} note="one illustrative plant, shared with Example 6" />
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Investment I" unit="M EUR" value={plant.I} onChange={(v) => setP("I", v)} />
        <Num label="Fixed costs F" unit="M EUR / yr" value={plant.F} onChange={(v) => setP("F", v)} />
        <Num label="Variable cost v" unit="EUR / pack" value={plant.v} step={0.1} onChange={(v) => setP("v", v)} />
        <Num label="Price p of the NPV" unit="EUR / pack" value={plant.p} step={0.1} onChange={(v) => setP("p", v)} />
        <Num label="Sold N" unit="million packs / yr" value={plant.N} onChange={(v) => setP("N", v)} />
        <Num label="Tax rate t" value={plant.t} step={0.01} onChange={(v) => setP("t", v)} />
        <Num label="Life L" unit="years" value={plant.L} onChange={(v) => setP("L", Math.max(1, Math.round(v)))} />
        <Num label="Depreciable life" unit="years" value={plant.Ld} onChange={(v) => setP("Ld", Math.max(1, Math.round(v)))} />
        <Num label="Discount rate i" value={plant.i} step={0.01} onChange={(v) => setP("i", v)} />
        <Num label="Price in the break-even" unit="EUR / pack, from another table" value={pBE} step={0.1} onChange={setPBE} w={210} />
      </Group>
      <Text size="sm" data-npv-base="">
        At N = {f(plant.N, 1)} and p = {f(plant.p, 2)}: NPV = <b>{f(plantNpv(plant, plant.N, plant.p), 1)} M EUR</b>;
        accounting break-even (profit zero) = {f(profitBreakEvenN(plant, plant.p), 2)} million packs a year.
      </Text>
      <Group align="stretch" gap="sm" wrap="wrap">
        <Side tone="wrong" title="break-even at another price than the NPV's">
          <Text size="sm" data-be-wrong="">
            N* = <b>{f(tr.nWrong, 2)}</b> million packs a year (revenue at N = {f(tr.revenueBreakEven, 1)} M EUR, the NPV uses {f(tr.revenueNpv, 1)}).
            The NPV at that quantity is <b>{f(tr.npvAtWrong, 1)} M EUR</b>, not zero.
          </Text>
        </Side>
        <Side tone="right" title="one revenue, tested by putting N* back">
          <Text size="sm" data-be-right="">
            N* = <b>{f(tr.nConsistent, 2)}</b> million packs a year. NPV at N* = <b>{f(tr.npvAtConsistent, 6)} M EUR</b>.
          </Text>
        </Side>
      </Group>
    </Example>
  );

  // ---- Example 5: the engine's tax ------------------------------------------------------
  const taxRate = eco?.taxRate ?? kn.taxRate;
  const royaltyY1 = y1 ? y1.revenue - y1.opex - y1.depreciation - y1.taxableIncome : null;
  const rowsOnSales = rows.map((r) => (r.revenue > 0 ? { ...r, cashFlow: r.cashFlow + r.tax - taxRate * r.revenue } : r));
  const ex5 = (
    <Example n={5} title="Tax of the first operating year">
      <OriginMark of={["engine", "page"]} run={runLive}
        arithmetic="t x taxable income and t x revenue are evaluated on the engine's rows; the NPV on sales replaces the tax of every operating year by t x revenue and discounts the engine's other flows unchanged" />
      <Waiting runs={[runE]} what="The engine is solving the case." />
      {eco && y1 && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr><Table.Th>quantity, EUR per year</Table.Th><Table.Th ta="right">value</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody data-ee-tax="">
              <Table.Tr><Table.Td>revenue R</Table.Td><Table.Td ta="right">{n0(y1.revenue)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>cost of manufacture K (COM_d)</Table.Td><Table.Td ta="right">{n0(y1.opex)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>depreciation d</Table.Td><Table.Td ta="right">{n0(y1.depreciation)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>royalty (revenue less K, d and the taxable income)</Table.Td><Table.Td ta="right">{n0(royaltyY1)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>taxable income, engine</Table.Td><Table.Td ta="right">{n0(y1.taxableIncome)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <CheckTable>
            <CheckRow label="tax of the year, EUR (t x taxable income)" engine={y1.tax} relation={taxRate * y1.taxableIncome} />
            <CheckRow label="NPV at the declared rate, EUR (sum of the engine's flows)" engine={eco.NPV} relation={npvOfRows(rows, eco.discountRate)} />
          </CheckTable>
          <Group align="stretch" gap="sm" wrap="wrap">
            <Side tone="wrong" title="rate times sales">
              <Text size="sm" data-ee-tax-wrong="">
                T = t R = <b>{n0(taxRate * y1.revenue)} EUR</b> against the engine&apos;s {n0(y1.tax)} EUR, a factor of {f(taxRate * y1.revenue / y1.tax, 2)}; NPV <b>{n0(npvOfRows(rowsOnSales, eco.discountRate))} EUR</b>.
              </Text>
            </Side>
            <Side tone="right" title="rate times taxable income">
              <Text size="sm" data-ee-tax-right="">
                T = t (R - K - d - royalty) = <b>{n0(taxRate * y1.taxableIncome)} EUR</b>; NPV <b>{n0(eco.NPV)} EUR</b>.
              </Text>
            </Side>
          </Group>
        </>
      )}
      <InEngine id="taxBase" />
    </Example>
  );

  // ---- Example 6: the page's tax --------------------------------------------------------
  const ex6 = (
    <Example n={6} title="Tax on sales and on taxable income">
      <OriginMark of={["page", "assumption"]} note="the plant of Example 4" />
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>sales S</Table.Th><Table.Th>cost K</Table.Th><Table.Th>depreciation d</Table.Th>
          <Table.Th>taxable income S-K-d</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody><Table.Tr data-tax-base="">
          <Table.Td>{f(tx.sales, 2)}</Table.Td><Table.Td>{f(tx.costOfManufacture, 2)}</Table.Td>
          <Table.Td>{f(tx.depreciation, 2)}</Table.Td><Table.Td>{f(tx.taxableIncome, 2)}</Table.Td>
        </Table.Tr></Table.Tbody>
      </PanTable>
      <Group align="stretch" gap="sm" wrap="wrap">
        <Side tone="wrong" title="rate times sales">
          <Text size="sm" data-tax-wrong="">
            T = t S = <b>{f(tx.taxWrong, 2)} M EUR</b>; cash flow {f(tx.cashFlowWrong, 2)} M EUR a year; NPV <b>{f(tx.npvWrong, 1)} M EUR</b>.
          </Text>
        </Side>
        <Side tone="right" title="rate times taxable income">
          <Text size="sm" data-tax-right="">
            T = t (S - K - d) = <b>{f(tx.taxRight, 2)} M EUR</b>; cash flow {f(tx.cashFlowRight, 2)} M EUR a year; NPV <b>{f(tx.npvRight, 1)} M EUR</b>.
          </Text>
        </Side>
      </Group>
    </Example>
  );

  // ---- Example 7: the engine's royalty --------------------------------------------------
  const lifeN = rows.length > 0 ? rows[rows.length - 1]!.year : 0;
  const E = lg.royaltyExpiry;
  const pvOf = (upTo: number) => opRows.reduce((a, r) => (r.year <= upTo ? a + (lg.royaltyRate ?? 0) * r.revenue / Math.pow(1 + (eco?.discountRate ?? 0), r.year) : a), 0);
  const sumOf = (upTo: number) => opRows.reduce((a, r) => (r.year <= upTo ? a + (lg.royaltyRate ?? 0) * r.revenue : a), 0);
  const ex7 = (
    <Example n={7} title="Royalty inside the patent window">
      <OriginMark of={["engine", "page"]} run={runLive}
        arithmetic="the relation column is the sum of r x revenue over operating years 1 to E, on the engine's yearly revenues; the present values discount the same flows at the declared rate, before the tax they save" />
      <Waiting runs={[runE]} what="The engine is solving the case." />
      {eco && E !== null && lg.royaltyRate !== null && (
        <>
          <CheckTable>
            <CheckRow label={`royalty over the project, EUR (rate ${f(lg.royaltyRate, 3)}, years 1 to ${E})`} engine={lg.royaltyTotal} relation={sumOf(E)} />
          </CheckTable>
          <Group align="stretch" gap="sm" wrap="wrap">
            <Side tone="wrong" title={`royalty in every one of the ${lifeN} years`}>
              <Text size="sm" data-ee-roy-wrong="">
                {n0(sumOf(lifeN))} EUR undiscounted, present value <b>{n0(pvOf(lifeN))} EUR</b>.
              </Text>
            </Side>
            <Side tone="right" title={`royalty only in the ${E} years of the licensed window`}>
              <Text size="sm" data-ee-roy-right="">
                {n0(sumOf(E))} EUR undiscounted, present value <b>{n0(pvOf(E))} EUR</b>.
              </Text>
            </Side>
          </Group>
        </>
      )}
      <InEngine id="royalty" />
    </Example>
  );

  // ---- Example 8: the page's royalty ----------------------------------------------------
  const ex8 = (
    <Example n={8} title="Royalty window of an illustrative plant">
      <OriginMark of={["page", "assumption"]} note="the rate and the window are declared by the author; nothing here is a licence term" />
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Royalty rate r" value={roy.rate} step={0.01} onChange={(v) => setRoy({ ...roy, rate: v })} />
        <Num label="Net sales S" unit="M EUR / yr" value={roy.sales} onChange={(v) => setRoy({ ...roy, sales: v })} />
        <Num label="Licensed years in force E" unit="0 = patent expired" value={roy.window} step={1}
          onChange={(v) => setRoy({ ...roy, window: Math.round(v) })} w={170} />
        <Num label="Life L" unit="years" value={roy.L} onChange={(v) => setRoy({ ...roy, L: Math.max(1, Math.round(v)) })} />
        <Num label="Discount rate i" value={roy.i} step={0.01} onChange={(v) => setRoy({ ...roy, i: v })} />
      </Group>
      <Group align="stretch" gap="sm" wrap="wrap">
        <Side tone="wrong" title="royalty in every year of the project">
          <Text size="sm" data-roy-wrong="">
            {f(roy.rate * roy.sales, 2)} M EUR a year for {roy.L} years: present value <b>{f(rr.pvWrong, 2)} M EUR</b> of a cost that does not exist after the patent.
          </Text>
        </Side>
        <Side tone="right" title="royalty only while a licensed patent is in force">
          <Text size="sm" data-roy-right="">
            {roy.window} year{roy.window === 1 ? "" : "s"} charged: present value <b>{f(rr.pvRight, 2)} M EUR</b>.
          </Text>
          <Text size="xs" c="dimmed" mt={4}>
            If the patent is in force and no licence is held, the product cannot be sold lawfully; a royalty line does not repair that.
          </Text>
        </Side>
      </Group>
    </Example>
  );

  // ---- Example 9: the engine's working capital ------------------------------------------
  const costOf = (w: number) => w * (1 - Math.pow(1 + (eco?.discountRate ?? 0), -lifeN));
  const ex9 = (
    <Example n={9} title="Working capital by the engine's methods">
      <OriginMark of={["engine", "page"]} run={runLive}
        arithmetic="each relation column is the declared fraction times the engine's fixed capital or revenue; the cost to the NPV is W [1 - (1 + i)^-n] for the capital invested at year 0 and recovered at the end of year n" />
      <Waiting runs={[runE]} what="The engine is solving the case." />
      {eco && lg.wcFciFrac !== null && lg.wcSalesFrac !== null && (
        <>
          <CheckTable>
            <CheckRow label={`method A: ${f(lg.wcFciFrac, 2)} x fixed capital, EUR`} engine={lg.wcFraction} relation={lg.wcFciFrac * eco.FCI} />
            <CheckRow label={`method B: ${f(lg.wcSalesFrac, 2)} x annual sales, EUR`} engine={lg.wcSales} relation={lg.wcSalesFrac * eco.revenue} />
            <CheckRow label="used in the appraisal, EUR (the fraction of the fixed capital declared)" engine={lg.wcUsed} relation={eco.WC} />
          </CheckTable>
          <Text size="sm" data-ee-wc="">
            The largest of the printed methods is {f(Math.max(lg.wcFraction ?? 0, lg.wcSales ?? 0, lg.wcUsed ?? 0) / Math.max(1, Math.min(lg.wcFraction ?? Infinity, lg.wcSales ?? Infinity, lg.wcUsed ?? Infinity)), 2)} times the smallest.
            Cost to the NPV of the capital used: {n0(costOf(eco.WC))} EUR, {f(100 * costOf(eco.WC) / eco.WC, 1)} % of the sum.
          </Text>
        </>
      )}
      <InEngine id="workingCapital" />
    </Example>
  );

  // ---- Example 10: the page's three working capitals -----------------------------------
  const ex10 = (
    <Example n={10} title="Three working capitals of an illustrative plant">
      <OriginMark of={["page", "assumption"]} note="the fractions and the days are illustrations; the author cites their own" />
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Fixed capital I" unit="M EUR" value={wc.fci} onChange={(v) => setWc({ ...wc, fci: v })} />
        <Num label="Sales S" unit="M EUR / yr" value={wc.sales} onChange={(v) => setWc({ ...wc, sales: v })} />
        <Num label="Cost of manufacture K" unit="M EUR / yr" value={wc.com} onChange={(v) => setWc({ ...wc, com: v })} />
        <Num label="Raw materials M" unit="M EUR / yr" value={wc.rawMaterials} onChange={(v) => setWc({ ...wc, rawMaterials: v })} />
        <Num label="alpha (of I)" value={wc.fracFci} step={0.01} onChange={(v) => setWc({ ...wc, fracFci: v })} />
        <Num label="beta (of S)" value={wc.fracSales} step={0.01} onChange={(v) => setWc({ ...wc, fracSales: v })} />
        <Num label="Stock days" unit="raw material" value={wc.daysStock} onChange={(v) => setWc({ ...wc, daysStock: v })} />
        <Num label="Receivable days" value={wc.daysReceivables} onChange={(v) => setWc({ ...wc, daysReceivables: v })} />
        <Num label="Payable days" value={wc.daysPayables} onChange={(v) => setWc({ ...wc, daysPayables: v })} />
        <Num label="Cash days" value={wc.daysCash} onChange={(v) => setWc({ ...wc, daysCash: v })} />
      </Group>
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>method</Table.Th><Table.Th>working capital (M EUR)</Table.Th>
          <Table.Th>as % of I</Table.Th><Table.Th>cost to the NPV (M EUR)</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody>
          {([["A  fraction of the fixed capital", wr.a, wr.npvCost.a],
             ["B  fraction of annual sales", wr.b, wr.npvCost.b],
             ["C  build-up from days (the engine's block)", wr.c, wr.npvCost.c]] as const).map(([lab, v, c], k) => (
            <Table.Tr key={k} data-wc-method={"ABC"[k]}>
              <Table.Td>{lab}</Table.Td><Table.Td>{f(v, 2)}</Table.Td>
              <Table.Td>{f(100 * v / wc.fci, 1)}</Table.Td><Table.Td>{f(c, 2)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="sm" data-wc-spread="">
        Largest over smallest: <b>{f(wr.spread, 1)} x</b>. Method C lines (M EUR): stock {f(wr.cLines.stock, 2)},
        receivables {f(wr.cLines.receivables, 2)}, cash {f(wr.cLines.cash, 2)}, less payables {f(wr.cLines.payables, 2)}.
        The cost to the NPV is the time value only, because the capital is recovered at the end of year {wc.L}.
      </Text>
      <Group align="stretch" gap="sm" wrap="wrap">
        <Side tone="wrong" title="the method that suits the result">
          <Text size="sm">One figure is quoted and the rule behind it is left unstated.</Text>
        </Side>
        <Side tone="right" title="one method stated with its reason, the others as a range">
          <Text size="sm">One method is declared with its inputs and the alternatives enter the sensitivity as a range.</Text>
        </Side>
      </Group>
    </Example>
  );

  // ---- Example 11: the engine's IRR ------------------------------------------------------
  const irrRows = rows.length > 0 && rows[0]!.year === 0 ? irrOf(rows.map((r) => r.cashFlow)) : null;
  const ex11 = (
    <Example n={11} title="IRR of the spray-drying plant">
      <OriginMark of={["engine", "page"]} run={runLive}
        arithmetic="the relation column recomputes the IRR as the root of NPV(i) = 0 on the engine's cash-flow table, by scan and bisection" />
      <Waiting runs={[runE]} what="The engine is solving the case." />
      {eco && (
        <>
          <CheckTable>
            <CheckRow label="IRR, per cent" engine={eco.IRR === null ? null : 100 * eco.IRR} relation={irrRows === null ? null : 100 * irrRows} digits={3} />
            <CheckRow label="NPV at the declared rate, EUR" engine={eco.NPV} relation={npvOfRows(rows, eco.discountRate)} />
          </CheckTable>
          <Text size="sm" data-ee-irr="">
            The IRR of {eco.IRR === null ? "none" : pct(eco.IRR, 2)} is a property of the cash flow: it does not move when the discount rate control moves, while the NPV does.
            At a declared rate of {pct(eco.discountRate, 1)} the NPV is {f(eco.NPV / 1e6, 3)} million EUR{eco.IRR !== null && eco.discountRate > eco.IRR ? ", negative because the rate exceeds the IRR" : ""}.
          </Text>
        </>
      )}
      <InEngine id="discountRate" />
    </Example>
  );

  // ---- Example 12: the page's IRR -----------------------------------------------------------
  const ex12 = (
    <Example n={12} title="Discount rate and IRR of an illustrative cash flow">
      <OriginMark of={["page", "assumption"]} note="an illustrative equal-yearly cash flow" />
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Investment" unit="M EUR" value={rt.I} onChange={(v) => setRt({ ...rt, I: v })} />
        <Num label="Cash flow per year" unit="M EUR" value={rt.cf} step={0.5} onChange={(v) => setRt({ ...rt, cf: v })} />
        <Num label="Life" unit="years" value={rt.L} onChange={(v) => setRt({ ...rt, L: Math.max(1, Math.round(v)) })} />
        <Num label="Discount rate declared" unit="per year" value={rt.i} step={0.05} onChange={(v) => setRt({ ...rt, i: v })} w={170} />
        <Num label="Scale error multiplies the cash flow by" value={rt.scale} step={1} onChange={(v) => setRt({ ...rt, scale: v })} w={220} />
      </Group>
      <NpvChart rates={rres.rates} npvs={rres.npvs} irr={rres.irr} chosen={rt.i} unitLabel="NPV (M EUR)" />
      <Group align="stretch" gap="sm" wrap="wrap">
        <Side tone="wrong" title="the rate read as the cause of the IRR">
          <Text size="sm" data-rate-wrong="">
            With the cash flow multiplied by {rt.scale} (a scale error upstream) the IRR is <b>{pct(rres.irrScaled, 0)}</b> whatever rate was declared;
            at {pct(rt.i, 0)} the NPV is {f(rres.npvScaledAtChosen, 1)} M EUR. The rate did not produce the IRR.
          </Text>
        </Side>
        <Side tone="right" title="the IRR is a property of the cash flow; the rate is a requirement">
          <Text size="sm" data-rate-right="">
            This cash flow: IRR <b>{pct(rres.irr)}</b>, NPV at {pct(rt.i, 0)} = <b>{f(rres.npvAtChosen, 1)} M EUR</b>
            {rres.npvAtChosen < 0 ? " (a rate above the IRR turns the NPV negative)" : ""}.
            Present value factor at that rate: {f(annuityFactor(rt.i, rt.L), 3)}.
          </Text>
        </Side>
      </Group>
    </Example>
  );

  // ---- Example 13: units ------------------------------------------------------------------------
  const ex13 = (
    <Example n={13} title="Utility bill and its units">
      <OriginMark of={["page", "assumption"]} note="a conversion through the SI base unit; the tariff is an illustration" />
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Quantity used" value={ub.qty} step={100} onChange={(v) => setUb({ ...ub, qty: v })} />
        <NativeSelect size="xs" label="Quantity unit" value={ub.qtyUnit} data={unitOpts} w={150}
          onChange={(e) => setUb({ ...ub, qtyUnit: e.currentTarget.value })} />
        <Num label="Price" unit="EUR per priced unit" value={ub.price} step={0.01} onChange={(v) => setUb({ ...ub, price: v })} />
        <NativeSelect size="xs" label="Price is per" value={ub.priceUnit} data={unitOpts} w={150}
          onChange={(e) => setUb({ ...ub, priceUnit: e.currentTarget.value })} />
      </Group>
      {bill.ok ? (
        <Group align="stretch" gap="sm" wrap="wrap">
          <Side tone="wrong" title="the numbers multiplied as written">
            <Text size="sm" data-units-wrong="">
              {ub.qty} x {ub.price} = <b>{f(bill.wrong, 2)} EUR</b>
              {Math.abs(bill.ratio - 1) < 1e-9 ? "." : bill.ratio < 1
                ? <>, low by a factor of <b>{f(1 / bill.ratio, 1)}</b>.</>
                : <>, high by a factor of <b>{f(bill.ratio, 1)}</b>.</>}
            </Text>
          </Side>
          <Side tone="right" title="the quantity converted into the priced unit first">
            <Text size="sm" data-units-right="">
              {ub.qty} {ub.qtyUnit} = {f(bill.quantityInPriceUnit, 3)} {ub.priceUnit}; bill = <b>{f(bill.right, 2)} EUR</b>.
            </Text>
          </Side>
        </Group>
      ) : (
        <Alert color="red" variant="light" data-units-refused="">{bill.reason}</Alert>
      )}
      <Text size="xs" c="dimmed">
        The engine&apos;s utility slot is EUR per GJ: 0.10 EUR/kWh is {f(0.10 / (3.6e6 / 1e9), 1)} EUR/GJ.
      </Text>
      <InEngine id="units" />
    </Example>
  );

  // ---- Example 14: the engine's building -----------------------------------------------------
  const ex14 = (
    <Example n={14} title="Building cost by room grade">
      <OriginMark of={["engine", "page"]} run={runLive}
        arithmetic="the unit cost of a grade is its printed cost over its printed area; the sum is compared with the printed building cost" />
      <Waiting runs={[runE]} what="The engine is solving the case." />
      {eco && bld.grades.length > 0 && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>grade</Table.Th><Table.Th ta="right">area, m2</Table.Th><Table.Th ta="right">cost, EUR</Table.Th><Table.Th ta="right">unit cost, EUR per m2</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody data-ee-building="">
              {bld.grades.map((g) => (
                <Table.Tr key={g.grade}>
                  <Table.Td>{g.grade}</Table.Td><Table.Td ta="right">{f(g.area, 1)}</Table.Td>
                  <Table.Td ta="right">{n0(g.cost)}</Table.Td><Table.Td ta="right">{f(g.cost / g.area, 0)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <CheckTable>
            <CheckRow label="building cost, EUR (sum of the grades)" engine={bld.total} relation={bld.grades.reduce((a, g) => a + g.cost, 0)} />
          </CheckTable>
          <Text size="sm">
            Two grades of one building differ by a factor of {f(spreadOf(bld.grades.map((g) => g.cost / g.area)), 2)} in unit cost; a single bare price per square metre would misstate
            one of them by that factor. The area of {f(bld.area, 1)} m2 is the sum of the {bld.rooms} declared rooms and a lower bound of the built area.
          </Text>
        </>
      )}
      <InEngine id="unitCost" />
    </Example>
  );

  // ---- Example 15: the page's declared unit cost ------------------------------------------------
  const ex15 = (
    <Example n={15} title="A declared unit cost and the spread between two reports">
      <OriginMark of={["page", "assumption"]} note="the unit costs are placeholders to be replaced by a sourced value" />
      <Group gap="md" align="flex-end" wrap="wrap">
        <Num label="Floor area A" unit="m2" value={area} step={100} onChange={setArea} />
        <Num label="Unit cost u" unit="EUR / m2" value={decl.perM2} step={50} onChange={(v) => setDecl({ ...decl, perM2: v })} />
        <Num label="Another report's u" unit="EUR / m2" value={other} step={50} onChange={setOther} />
        <Num label="Price year" value={decl.year} step={1} onChange={(v) => setDecl({ ...decl, year: Math.round(v) })} />
        <TextInput size="xs" label="source" w={230} value={decl.source}
          onChange={(e) => setDecl({ ...decl, source: e.currentTarget.value })} />
        <TextInput size="xs" label="reason (why it describes this building)" w={260} value={decl.reason}
          onChange={(e) => setDecl({ ...decl, reason: e.currentTarget.value })} />
      </Group>
      <Group align="stretch" gap="sm" wrap="wrap">
        <Side tone="wrong" title="a bare number per m2">
          <Text size="sm" data-cost-wrong="">
            {f(area * decl.perM2 / 1e6, 2)} M EUR here against {f(area * other / 1e6, 2)} M EUR at the other figure:
            a spread of <b>{f(spreadOf([decl.perM2, other]), 1)} x</b> that cannot be resolved.
          </Text>
        </Side>
        <Side tone="right" title="a declaration with its source and reason">
          {bc.ok ? (
            <Text size="sm" data-cost-right="">
              {f(bc.totalMEUR, 2)} M EUR, declared {decl.year}: &ldquo;{decl.source}&rdquo; ({decl.reason}).
            </Text>
          ) : (
            <Text size="sm" c="red" data-cost-refused="">
              Refused, as the engine refuses a quote or a land price: no {bc.missing.join(" and no ")} declared.
            </Text>
          )}
        </Side>
      </Group>
    </Example>
  );

  // ---- the coverage of the guards -----------------------------------------------------------------
  const CLASS_LABEL: Record<ClassId, string> = {
    sold: "quantity sold", twoRevenues: "break-even and NPV on one revenue", taxBase: "tax base", royalty: "royalty window",
    workingCapital: "working capital", discountRate: "discount rate and IRR", units: "units of a bill", unitCost: "unit cost",
  };
  const coverage = (
    <Box data-ee-coverage="">
      <OriginMark of={["engine"]} note="the guards of the engine read from its source; each is held to the text it cites by the chapter's test" />
      <PanTable>
        <Table.Thead><Table.Tr><Table.Th>class</Table.Th><Table.Th>what the engine does</Table.Th></Table.Tr></Table.Thead>
        <Table.Tbody>
          {(Object.keys(GUARDS) as ClassId[]).map((id) => (
            <Table.Tr key={id} data-coverage={id}>
              <Table.Td>{CLASS_LABEL[id]}</Table.Td>
              <Table.Td>{Array.from(new Set(GUARDS[id].map((g) => KIND_WORD[g.kind]))).join("; ")}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Box>
  );

  // ---- the chapter: one section per quantity, titled by it -------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number) => ECON_ERRORS_STEPS.find((s) => s.n === n)!.title;
  const blocks: LessonBlock[] = [
    { id: "sold", title: titleOf(1), pieces: [bench(figure), { kind: "step", n: 1 }, bench(ex1), bench(ex2)] },
    { id: "break-even", title: titleOf(2), pieces: [{ kind: "step", n: 2 }, bench(ex3), bench(ex4)] },
    { id: "tax", title: titleOf(3), pieces: [{ kind: "step", n: 3 }, bench(ex5), bench(ex6)] },
    { id: "royalty", title: titleOf(4), pieces: [{ kind: "step", n: 4 }, bench(ex7), bench(ex8)] },
    { id: "working-capital", title: titleOf(5), pieces: [{ kind: "step", n: 5 }, bench(ex9), bench(ex10)] },
    { id: "irr", title: titleOf(6), pieces: [{ kind: "step", n: 6 }, bench(ex11), bench(ex12)] },
    { id: "units", title: titleOf(7), pieces: [{ kind: "step", n: 7 }, bench(ex13)] },
    { id: "unit-cost", title: titleOf(8), pieces: [{ kind: "step", n: 8 }, bench(ex14), bench(ex15)] },
    { id: "coverage", title: titleOf(9), pieces: [{ kind: "step", n: 9 }, bench(coverage)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Errors in the economics of a plant",
    question: ECON_ERRORS_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {eco
            ? <>The spray-drying plant of the engine&apos;s run: NPV {f(eco.NPV / 1e6, 3)} million EUR at {pct(eco.discountRate, 1)}, IRR {eco.IRR === null ? "none" : pct(eco.IRR, 2)}.</>
            : <>The net present value of the spray-drying plant is read from the engine&apos;s run and appears when it has finished.</>}
        </Text>
        <OriginMark of="engine" run={runLive} />
      </Group>
    ),
    steps: ECON_ERRORS_STEPS, quiz: ECON_ERRORS_QUIZ, limits: ECON_ERRORS_LIMITS,
    blocks,
  };
  return <LessonDocument tool="economics-errors" doc={doc} />;
}
