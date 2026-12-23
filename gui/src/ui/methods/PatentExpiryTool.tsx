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
  PatentExpiryTool -- "Patent expiry and generic entry" (commission C195; a
  handbook chapter since C535).

  THE TASK (CLAUDE.md section 10): the student of a pharmaceutical plant
  group declares the originator's sales and the loss-of-exclusivity date, the
  rivals and the erosion curves, and reads the volume and price per year the
  plant would see, the pair the case's economics can hold (`rampUp`, one
  `price`), and what late entry or deeper erosion does to the revenue.

  THE ENGINE.  The market arithmetic is patentExpiryMath.ts (React-free, held
  by tests/patentExpiry.test.ts): no unit operation computes a market.  The
  engine computes what the case's economics does with the pair, so Examples 6
  and 7 run the bundled case economics03_startup_years (the one that declares
  `rampUp`) through choupoSolve and set its revenue, discount factors and
  present value beside the relations of step 5.  Every curve point carries an
  origin word, and a point the student edits becomes `assumed`.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Badge, Box, Button, Group, Loader, NumberInput, SegmentedControl,
  Stack, Table, Text, TextInput, Title,
} from "@mantine/core";

import { useMethodRun } from "../../case/methodRun.js";
import { inkVar } from "../../theme/inks.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import {
  PATENT_LIMITS, PATENT_OPENING, PATENT_QUIZ, PATENT_STEPS,
} from "./patentExpiryLesson.js";
import {
  CASE_DECLARED_PRICE_EUR, ENGINE_FACTS, ENGINE_WITNESS, PATENT_SOURCES, addMonthsIso,
  defaultInputs, engineYears, equivalentPriceFactor, fallingPv, fullRevenue, originatorVolume,
  pasteBlock, pvOfRevenue, runModel, scenarios, type DeclaredCurve, type EngineFact,
  type PatentInputs, type PriceMode,
} from "./patentExpiryMath.js";
import { setActiveMethodTool } from "./registry.js";
import { niceTicks } from "./axisTicks.js";

export const DEEPER_FACTOR_DEFAULT = 0.5;

const INK = "var(--mantine-color-dimmed)";
const GRID = "var(--mantine-color-default-border)";
const TEXTC = "var(--mantine-color-text)";
const BLUE = inkVar.info;
const ORANGE = inkVar.warning;

const KNOB_DISCOUNT = { id: "discountRate", label: "Discount rate i of the engine run", min: 0.04, max: 0.2, step: 0.005, unit: "fraction" } as const;

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>
        {children}
      </Table>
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
      In the engine: {facts.map((g) => `${g.says.replace(/\.$/, "")} (${g.file})`).join("; ")}.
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
      <Group gap="sm" wrap="nowrap" align="center" data-pe-waiting="">
        <Loader size="xs" />
        <Text size="xs" c="dimmed">{what}</Text>
      </Group>
    );
  }
  return null;
}

const fmt = (x: number, p = 2): string => (Number.isFinite(x) ? x.toFixed(p) : "\u2014");
const fmtM = (x: number, p = 2): string => fmt(x / 1e6, p);
const n0 = (x: number | null | undefined): string =>
  (x === null || x === undefined || !Number.isFinite(x) ? "\u2014" : Math.round(x).toLocaleString("en-US").replace(/,/g, " "));

// ---- A small line chart (SVG) ---------------------------------------------

interface Series { label: string; color: string; xs: number[]; ys: number[]; dashed?: boolean; }

function LineChart({ series, xLabel, yLabel, yMax, caption, id }: {
  series: Series[]; xLabel: string; yLabel: string; yMax?: number;
  caption: string; id: string;
}): JSX.Element {
  const W = 520, H = 230, ML = 52, MR = 14, MT = 12, MB = 40;
  const xs = series.flatMap((s) => s.xs);
  const xMin = Math.min(...xs), xMax = Math.max(...xs);
  const top = yMax ?? Math.max(...series.flatMap((s) => s.ys), 1e-9) * 1.1;
  const sx = (x: number) => ML + ((x - xMin) / Math.max(xMax - xMin, 1e-9)) * (W - ML - MR);
  const sy = (y: number) => H - MB - (y / top) * (H - MT - MB);
  const ticks = niceTicks(0, top);
  return (
    <Box data-chart={id} style={{ maxWidth: W }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={caption}>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={ML} x2={W - MR} y1={sy(t)} y2={sy(t)} stroke={GRID} strokeWidth={0.6} />
            <text x={ML - 5} y={sy(t) + 3} textAnchor="end" fontSize={9} fill={INK}>
              {t >= 100 ? t.toFixed(0) : t.toFixed(2)}
            </text>
          </g>
        ))}
        {Array.from(new Set(xs)).sort((a, b) => a - b).map((x) => (
          <text key={x} x={sx(x)} y={H - MB + 13} textAnchor="middle" fontSize={9} fill={INK}>{x}</text>
        ))}
        <text x={(ML + W - MR) / 2} y={H - 6} textAnchor="middle" fontSize={10} fill={TEXTC}>{xLabel}</text>
        <text x={12} y={(MT + H - MB) / 2} fontSize={10} fill={TEXTC} textAnchor="middle"
          transform={`rotate(-90 12 ${(MT + H - MB) / 2})`}>{yLabel}</text>
        {series.map((s) => (
          <g key={s.label}>
            <polyline fill="none" stroke={s.color} strokeWidth={2}
              strokeDasharray={s.dashed ? "5 3" : undefined}
              points={s.xs.map((x, i) => `${sx(x)},${sy(s.ys[i] ?? 0)}`).join(" ")} />
            {s.xs.map((x, i) => <circle key={i} cx={sx(x)} cy={sy(s.ys[i] ?? 0)} r={2.4} fill={s.color} />)}
          </g>
        ))}
      </svg>
      <Group gap="md" mt={2}>
        {series.map((s) => (
          <Text key={s.label} size="xs" c="dimmed">
            <span style={{ color: s.color, fontWeight: 700 }}>{s.dashed ? "- - " : "— "}</span>{s.label}
          </Text>
        ))}
      </Group>
    </Box>
  );
}

// ---- The editable curve tables ---------------------------------------------

function CurveEditor({ curve, onEdit, active }: {
  curve: DeclaredCurve; onEdit: (idx: number, y: number) => void; active: boolean;
}): JSX.Element {
  return (
    <Box data-curve={curve.id} data-curve-active={active ? "yes" : "no"}>
      <Text size="sm" fw={600}>{curve.label}</Text>
      <Text size="xs" c="dimmed">Source: {curve.source}.{active ? "" : " (not driving the result under the current price mode)"}</Text>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{curve.xLabel}</Table.Th>
            <Table.Th>{curve.yLabel}</Table.Th>
            <Table.Th>origin</Table.Th>
            <Table.Th>why</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {curve.points.map((p, i) => (
            <Table.Tr key={p.x} data-curve-point={`${curve.id}:${p.x}`} data-point-origin={p.origin}>
              <Table.Td>{p.x}</Table.Td>
              <Table.Td>
                <NumberInput size="xs" value={Number(p.y.toFixed(4))} step={0.01} min={0}
                  decimalScale={4} w={90} aria-label={`${curve.id} at ${p.x}`}
                  onChange={(v) => { if (typeof v === "number" && Number.isFinite(v)) onEdit(i, v); }} />
              </Table.Td>
              <Table.Td>
                <Badge size="sm" miw="max-content" styles={{ label: { whiteSpace: "nowrap", overflowWrap: "normal" } }} variant={p.origin === "stated" ? "filled" : "light"}
                  color={p.origin === "stated" ? "teal" : "orange"}>{p.origin}</Badge>
              </Table.Td>
              <Table.Td>{p.note}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
    </Box>
  );
}

export function PatentExpiryTool(): JSX.Element {
  const [inp, setInp] = useState<PatentInputs>(defaultInputs());
  const [deeper, setDeeper] = useState(DEEPER_FACTOR_DEFAULT);
  const [rate, setRate] = useState(0.1);

  const sum = useMemo(() => runModel(inp), [inp]);
  const scen = useMemo(() => scenarios(inp, deeper), [inp, deeper]);
  const byN = useMemo(() => runModel({ ...inp, priceMode: "byCompetitors" }), [inp]);
  const byT = useMemo(() => runModel({ ...inp, priceMode: "byTime" }), [inp]);
  const firstEntry = addMonthsIso(inp.loeDate, inp.entryLagMonths);
  const launch = firstEntry ? addMonthsIso(firstEntry, 12 * inp.delayYears) : null;
  const v0 = originatorVolume(inp);

  const set = <K extends keyof PatentInputs>(k: K, v: PatentInputs[K]) => setInp({ ...inp, [k]: v });
  const num = (k: keyof PatentInputs, label: string, opts: { step?: number; min?: number; unit?: string; w?: number } = {}) => (
    <NumberInput size="xs" label={label} description={opts.unit}
      value={inp[k] as number} min={opts.min ?? 0} step={opts.step ?? 1} w={opts.w ?? 150}
      onChange={(v) => { if (typeof v === "number" && Number.isFinite(v)) set(k, v as never); }} />
  );
  const editCurve = (id: DeclaredCurve["id"], idx: number, y: number) =>
    setInp({
      ...inp,
      curves: inp.curves.map((c) => c.id !== id ? c : {
        ...c,
        points: c.points.map((p, i) => i !== idx ? p : {
          ...p, y, origin: "assumed", note: "edited in this chapter; the value is the reader's, not the study's",
        }),
      }),
    });
  const curve = (id: DeclaredCurve["id"]) => inp.curves.find((c) => c.id === id)!;
  const drives = (id: DeclaredCurve["id"]) =>
    id === "priceByCompetitors" ? inp.priceMode === "byCompetitors"
      : id === "priceByTime" ? inp.priceMode === "byTime" : true;

  const yearsAxis = sum.rows.map((r) => r.j);
  const base = scen[0]!.summary;

  // ---- the engine's runs: the case that declares `rampUp`, at the rate the knob sets ----------------
  const rateOv = [{ file: "system/postDict", key: "discountRate", value: rate }];
  const runE = useMethodRun(ENGINE_WITNESS, rateOv, `r=${rate}`, "choupoSolve");
  const ecoE = runE.result?.economics ?? null;
  const ys = useMemo(() => engineYears(ecoE?.cashFlow ?? []), [ecoE]);
  const ratios = useMemo(() => sum.rows.map((r) => r.priceRatio), [sum]);
  const rFull = fullRevenue(ys);
  const factor = ys.length > 0 ? equivalentPriceFactor(ys, ratios) : NaN;
  const basePrice = 0.5;     // the case's declared price of the product, EUR/kg (constant/economics, first entry)
  const pStarEng = Number.isFinite(factor) ? factor * basePrice : null;
  const runP = useMethodRun(pStarEng !== null ? ENGINE_WITNESS : null,
    [...rateOv, { file: "constant/economics", key: "price", value: pStarEng ?? basePrice, occurrence: 1 }],
    `r=${rate}|p=${pStarEng}`, "choupoSolve");
  const ysP = useMemo(() => engineYears(runP.result?.economics?.cashFlow ?? []), [runP.result]);
  const live: EngineRun = { mode: "live", case: ENGINE_WITNESS, busy: runE.busy, runKey: `r=${rate}` };
  const liveP: EngineRun = { mode: "live", case: `${ENGINE_WITNESS} at the equivalent price`, busy: runE.busy || runP.busy };

  // ---- the figure and its controls ---------------------------------------------------------------
  const figure = (
    <Box data-panel="inputs" data-pe-figure="">
      <OriginMark of={["reference", "assumption"]}
        note="defaults: the apalutamide dossier, sections 3.2-3.3 (derived from estimates); each value is replaceable" />
      <Group mt={6} align="flex-end" gap="md" wrap="wrap">
        {num("salesMEUR", "Originator net sales", { unit: "million EUR / yr", step: 10 })}
        {num("originatorPrice", "Originator net price", { unit: "EUR / tablet", step: 0.5 })}
        <TextInput size="xs" label="Loss of exclusivity (YYYY-MM-DD)" w={190}
          value={inp.loeDate} onChange={(e) => set("loeDate", e.currentTarget.value)}
          description="assumed: a US patent's anticipated expiry" />
        {num("entryLagMonths", "First generic entry after it", { unit: "months (EC 2009: >7 on average)", step: 1, w: 190 })}
        {num("delayYears", "Launch of the plant after the first entry", { unit: "years", step: 1, w: 220 })}
      </Group>
      <Group mt={6} align="flex-end" gap="md" wrap="wrap">
        {num("projectLife", "Project life", { unit: "operating years (the case's projectLife)", step: 1, w: 200 })}
        {num("discountRate", "Discount rate", { unit: "per year (the case's discountRate)", step: 0.01 })}
        {num("tabletMassG", "Packaged tablet mass", { unit: "g (the case's run)", step: 0.01 })}
        {num("capacityMTablets", "Design production Q", { unit: "million tablets / yr", step: 0.5 })}
        <Button size="xs" variant="subtle" onClick={() => { setInp(defaultInputs()); setDeeper(DEEPER_FACTOR_DEFAULT); }}>
          Declared defaults
        </Button>
      </Group>
      {launch === null && (
        <Text size="xs" c="red" mt={4}>
          The loss-of-exclusivity date is read in the form YYYY-MM-DD, for example 2035-12-03.
        </Text>
      )}
      <Group align="flex-start" gap="lg" mt={8} wrap="wrap">
        <Box style={{ flex: "1 1 400px", minWidth: 0, maxWidth: 520 }}>
        <LineChart id="volume-chart" caption="Tablets sold per year"
          xLabel="operating year" yLabel="million tablets / yr"
          series={[
            { label: "sold", color: BLUE, xs: yearsAxis, ys: sum.rows.map((r) => r.soldTablets / 1e6) },
            { label: "design production Q", color: INK, dashed: true, xs: yearsAxis,
              ys: yearsAxis.map(() => inp.capacityMTablets) },
          ]} />
        </Box>
        <Box style={{ flex: "1 1 400px", minWidth: 0, maxWidth: 520 }}>
        <LineChart id="price-chart" caption="Net ex-factory price per tablet"
          xLabel="operating year" yLabel="EUR / tablet"
          series={[{ label: "generic price", color: ORANGE, xs: yearsAxis, ys: sum.rows.map((r) => r.price) }]} />
        </Box>
      </Group>
      <OriginMark of={["page", "assumption"]} note="computed in this chapter from the curves of Examples 2 and 4; a reading of the model, not a forecast" />
    </Box>
  );

  // ---- Example 1: the volume and the dates ------------------------------------------------------------
  const ex1 = (
    <Example n={1} title="Volume of the declared market and the dates">
      <OriginMark of={["page", "assumption"]}
        note="V_0 = S_0 / P_0 on the sales and price set above; the dates add the lag to the declared loss of exclusivity" />
      <Text size="sm" data-derived="dates">
        Volume of the molecule before exclusivity ends: <b>{fmtM(v0)} million tablets a year</b>
        {" "}({fmt(inp.salesMEUR, 0)} million EUR / {fmt(inp.originatorPrice, 2)} EUR). First generic entry: <b>{firstEntry ?? "—"}</b>.
        Launch of the plant (year 0 of the cash flow): <b>{launch ?? "—"}</b>.
      </Text>
    </Example>
  );

  // ---- Example 2: the price curves ---------------------------------------------------------------------
  const ex2 = (
    <Example n={2} title="Price curves of the two readings">
      <OriginMark of={["reference", "assumption"]}
        note="stated points: Conrad and Lutter, FDA 2019, p. 2; EC sector inquiry fact sheet, p. 1; the rest assumed" />
      <Group gap="sm" align="center" data-panel="price-curves">
        <Text size="sm">Index of the price</Text>
        <SegmentedControl size="xs" value={inp.priceMode}
          onChange={(v) => set("priceMode", v as PriceMode)}
          data={[
            { value: "byCompetitors", label: "number of producers (US, FDA)" },
            { value: "byTime", label: "years since first entry (EU, EC)" },
          ]} />
      </Group>
      <LineChart id="price-curves" caption="Generic price ratio, two readings"
        xLabel="producers (solid) or years since first entry (dashed)"
        yLabel="price / originator's pre-LoE price" yMax={1}
        series={[
          { label: "by number of producers (FDA)", color: BLUE,
            xs: curve("priceByCompetitors").points.map((p) => p.x),
            ys: curve("priceByCompetitors").points.map((p) => p.y) },
          { label: "by years since first entry (EC)", color: ORANGE, dashed: true,
            xs: curve("priceByTime").points.map((p) => p.x),
            ys: curve("priceByTime").points.map((p) => p.y) },
        ]} />
      <Stack gap="sm">
        <CurveEditor curve={curve("priceByCompetitors")} active={drives("priceByCompetitors")}
          onEdit={(i, y) => editCurve("priceByCompetitors", i, y)} />
        <CurveEditor curve={curve("priceByTime")} active={drives("priceByTime")}
          onEdit={(i, y) => editCurve("priceByTime", i, y)} />
      </Stack>
    </Example>
  );

  // ---- Example 3: the two measured readings at the same market stage -------------------------------------
  const ex3 = (
    <Example n={3} title="The two published readings at the same market stage">
      <OriginMark of={["reference", "page", "assumption"]}
        note="the price cut of each reading at the producers and the market year of the model above; stated points: FDA 2019 p. 2 (1, 2, 4 and 6 producers), EC 2009 p. 1 (entry and two years)" />
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>market year k</Table.Th><Table.Th>producers n</Table.Th>
            <Table.Th>price cut, by producers (FDA)</Table.Th><Table.Th>price cut, by time (EC)</Table.Th>
            <Table.Th>difference (points)</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody data-readings="">
          {byN.rows.slice(0, Math.min(6, byN.rows.length)).map((r, i) => {
            const cutN = 100 * (1 - r.priceRatio / inp.priceDepth);
            const cutT = 100 * (1 - (byT.rows[i]?.priceRatio ?? NaN) / inp.priceDepth);
            return (
              <Table.Tr key={r.k} data-reading-row={r.k}>
                <Table.Td>{r.k}</Table.Td><Table.Td>{r.n}</Table.Td>
                <Table.Td>{fmt(cutN, 1)} %</Table.Td><Table.Td>{fmt(cutT, 1)} %</Table.Td>
                <Table.Td>{fmt(cutN - cutT, 1)}</Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        The two readings measure different things in different markets and years: a US median over products entered in 2015-2017, indexed by the producers, and
        a European average over medicines entered in 2000-2007, indexed by time. The difference at four producers is the spread of the launch price that a
        report states as a range.
      </Text>
    </Example>
  );

  // ---- Example 4: the share curves and the year table -----------------------------------------------------
  const lastSold = sum.rows[sum.rows.length - 1]?.soldTablets ?? 0;
  const ex4 = (
    <Example n={4} title="Generic share, producers and the newcomer's volume, year by year">
      <OriginMark of={["reference", "assumption", "page"]}
        note="generic share: EC 2009 p. 2 for years 1-2, the rest assumed; producers and split assumed, no source; the table is the model's arithmetic" />
      <Box data-panel="volume-curves">
        <LineChart id="share-curve" caption="Cumulative generic share of the molecule's volume"
          xLabel="years since first generic entry (end of year)" yLabel="generic share" yMax={1}
          series={[{ label: "cumulative generic share G", color: BLUE,
            xs: curve("genericShare").points.map((p) => p.x),
            ys: curve("genericShare").points.map((p) => p.y) }]} />
        <Stack gap="sm" mt="sm">
          <CurveEditor curve={curve("genericShare")} active
            onEdit={(i, y) => editCurve("genericShare", i, y)} />
          <CurveEditor curve={curve("rivals")} active
            onEdit={(i, y) => editCurve("rivals", i, y)} />
          <CurveEditor curve={curve("newcomerShare")} active
            onEdit={(i, y) => editCurve("newcomerShare", i, y)} />
        </Stack>
      </Box>
      <Box data-panel="result">
        <PanTable>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>op. year j</Table.Th>
              <Table.Th>market year k</Table.Th>
              <Table.Th>producers n</Table.Th>
              <Table.Th>generic share g</Table.Th>
              <Table.Th>newcomer share w</Table.Th>
              <Table.Th>price ratio</Table.Th>
              <Table.Th>sold (M tablets)</Table.Th>
              <Table.Th>sold (t)</Table.Th>
              <Table.Th>EUR / tablet</Table.Th>
              <Table.Th>EUR / kg</Table.Th>
              <Table.Th>revenue (M EUR)</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {sum.rows.map((r) => (
              <Table.Tr key={r.j} data-year-row={r.j}>
                <Table.Td>{r.j}</Table.Td>
                <Table.Td>{r.k}</Table.Td>
                <Table.Td>{r.n}</Table.Td>
                <Table.Td>{fmt(r.genericShare, 3)}</Table.Td>
                <Table.Td>{fmt(r.newcomerShare, 3)}</Table.Td>
                <Table.Td>{fmt(r.priceRatio, 3)}</Table.Td>
                <Table.Td>{fmtM(r.soldTablets)}{r.capped ? " (at Q)" : ""}</Table.Td>
                <Table.Td>{fmt(r.soldKg / 1000, 1)}</Table.Td>
                <Table.Td>{fmt(r.price, 3)}</Table.Td>
                <Table.Td>{fmt(r.pricePerKg, 0)}</Table.Td>
                <Table.Td>{fmt(r.revenueMEUR, 2)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      </Box>
      <Text size="xs" c="dimmed" data-share-note="">
        At the end of the table the newcomer holds {fmt(100 * lastSold / v0, 1)} % of the molecule&apos;s volume; the apalutamide case declares a 25 % market
        share (dossier 4.1, an estimate) and produces {fmt(inp.capacityMTablets, 1)} million tablets a year from the first year, which is{" "}
        {fmt(100 * inp.capacityMTablets * 1e6 / v0, 1)} % of the volume V<sub>0</sub> of Example 1.
      </Text>
    </Example>
  );

  // ---- Example 5: the sensitivities -------------------------------------------------------------------
  const ex5 = (
    <Example n={5} title="Late launch and deeper erosion, each moved alone">
      <OriginMark of={["page", "assumption"]}
        note="the same curves, one input moved at a time; a reading of the model, not a prediction" />
      <Group align="flex-end" data-panel="sensitivity">
        <NumberInput size="xs" label="Deeper erosion: price ratio multiplied by"
          description="assumed stress; 0.5 prices every year at half the curve's" value={deeper}
          min={0.05} max={1} step={0.05} decimalScale={2} w={230}
          onChange={(v) => { if (typeof v === "number" && Number.isFinite(v)) setDeeper(v); }} />
      </Group>
      <PanTable>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>scenario</Table.Th>
            <Table.Th>PV of revenue at the launch (M EUR)</Table.Th>
            <Table.Th>PV at the first generic entry (M EUR)</Table.Th>
            <Table.Th>change vs as declared</Table.Th>
            <Table.Th>mean volume (M tablets / yr)</Table.Th>
            <Table.Th>price p* (EUR / tablet)</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {scen.map((s) => (
            <Table.Tr key={s.id} data-scenario={s.id}>
              <Table.Td>{s.label}</Table.Td>
              <Table.Td>{fmt(s.summary.pvRevenueMEUR, 1)}</Table.Td>
              <Table.Td>{fmt(s.summary.pvAtFirstEntryMEUR, 1)}</Table.Td>
              <Table.Td>{s.id === "base" ? "—" : `${fmt(s.pvChangePct, 1)} %`}</Table.Td>
              <Table.Td>{fmtM(s.summary.meanTablets)}</Table.Td>
              <Table.Td>{fmt(s.summary.pasteTabletPrice, 3)}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed">
        The case&apos;s NPV is taken at the launch, so a late entrant appears almost unchanged in the first column and worse off in the second; both are listed
        because both are used in comparisons.
      </Text>
    </Example>
  );

  // ---- Example 6: the engine's ramp-up and revenue -------------------------------------------------------
  const first = ys.slice(0, 4);
  const ex6 = (
    <Example n={6} title="Ramp-up and revenue in the engine's appraisal">
      <OriginMark of={["engine", "page"]} run={live}
        arithmetic="the right column is u_t R_full, with u_t the engine's printed production fraction and R_full the revenue of the first full-production year; the controls rewrite the case's declared discount rate" />
      <Box maw={320}>
        <KnobSlider knob={KNOB_DISCOUNT} value={rate} onChange={setRate} />
      </Box>
      <Waiting runs={[runE]} what="The engine is solving the case and its appraisal." />
      {ecoE && first.length > 0 && Number.isFinite(rFull) && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>operating year t</Table.Th><Table.Th ta="right">production fraction u_t (engine)</Table.Th>
              <Table.Th ta="right">revenue, engine, EUR per year</Table.Th><Table.Th ta="right">u_t R_full, EUR per year</Table.Th>
              <Table.Th ta="right">discount factor, engine</Table.Th><Table.Th ta="right">(1 + i)^-t</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody data-pe-ramp="">
              {first.map((y) => (
                <Table.Tr key={y.t}>
                  <Table.Td>{y.t}</Table.Td><Table.Td ta="right">{fmt(y.u, 3)}</Table.Td>
                  <Table.Td ta="right">{n0(y.revenue)}</Table.Td><Table.Td ta="right">{n0(y.u * rFull)}</Table.Td>
                  <Table.Td ta="right">{fmt(y.d, 4)}</Table.Td><Table.Td ta="right">{fmt(Math.pow(1 + ecoE.discountRate, -y.t), 4)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="xs">
            The working capital of this case is invested in full at year 0 whatever the ramp-up; the NPV is {n0(ecoE.NPV)} EUR at {fmt(100 * ecoE.discountRate, 1)} %.
          </Text>
        </>
      )}
      <InEngine id="ramp" facts={[ENGINE_FACTS.ramp, ENGINE_FACTS.bounds, ENGINE_FACTS.revenue, ENGINE_FACTS.discount]} />
    </Example>
  );

  // ---- Example 7: the equivalent price in the engine -------------------------------------------------------
  const pvConst = pvOfRevenue(ys);
  const pvFalling = Number.isFinite(rFull) ? fallingPv(ys, rFull, ratios) : NaN;
  const pvEngineAtStar = ysP.length > 0 ? pvOfRevenue(ysP) : null;
  const ex7 = (
    <Example n={7} title="Equivalent single price of the model's falling prices, run in the engine">
      <OriginMark of={["engine", "page"]} run={liveP}
        arithmetic="the falling price is the model's price ratio of each operating year applied to the case's declared price; p* is sum(u rho d)/sum(u d) on the engine's own fractions and discount factors; the engine is then run at p* alone" />
      <Waiting runs={[runE, runP]} what="The engine is solving the case, and then the same case at the equivalent price." />
      {ecoE && pStarEng !== null && pvEngineAtStar !== null && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>quantity</Table.Th><Table.Th ta="right">engine</Table.Th>
              <Table.Th ta="right">relation of the chapter</Table.Th><Table.Th ta="right">difference</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody data-pe-check="">
              <Table.Tr>
                <Table.Td>present value of the revenue at p* = {fmt(pStarEng, 5)} EUR/kg, EUR</Table.Td>
                <Table.Td ta="right">{n0(pvEngineAtStar)}</Table.Td>
                <Table.Td ta="right">{n0(pvFalling)}</Table.Td>
                <Table.Td ta="right">{n0(pvEngineAtStar - pvFalling)}</Table.Td>
              </Table.Tr>
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-pe-pstar="">
            With the case&apos;s declared price of {fmt(basePrice, 3)} EUR/kg held constant, the present value of the revenue is {n0(pvConst)} EUR; the model&apos;s
            falling prices on the same ramp give {n0(pvFalling)} EUR, which one constant price of <b>{fmt(pStarEng, 5)} EUR/kg</b> ({fmt(100 * factor, 1)} % of the declared
            price) reproduces in the engine.
          </Text>
          <Text size="xs" c="dimmed">
            The revenue is linear in the one price, so the equality tests the engine&apos;s ramp-up and discounting against the arithmetic of this section; it is not a
            test of the market curves, which the engine does not hold.
          </Text>
        </>
      )}
      <InEngine id="price" facts={[ENGINE_FACTS.revenue, ENGINE_FACTS.discount]} />
    </Example>
  );

  // ---- Example 8: what the case reads for the tablet plant -----------------------------------------------
  const ex8 = (
    <Example n={8} title="Ramp-up list and price for the declared tablet plant">
      <OriginMark of={["page", "assumption"]}
        note="rampUp and price from the table of Example 4, for the discount rate and tablet mass set above" />
      <Text size="sm" data-paste-summary="">
        Mean volume <b>{fmtM(base.meanTablets)} million tablets a year</b>; revenue <b>{fmt(base.totalRevenueMEUR, 1)} M EUR</b> over {inp.projectLife} years
        ({fmt(base.pvRevenueMEUR, 1)} M EUR in present value at the launch); volume-weighted mean price <b>{fmt(base.meanPrice, 3)} EUR a tablet</b>;
        discounted-volume-weighted price p* <b>{fmt(base.pasteTabletPrice, 3)} EUR a tablet = {fmt(base.pastePricePerKg, 1)} EUR/kg</b> of packagedTablets.
        The case declares one price of {fmt(CASE_DECLARED_PRICE_EUR, 1)} EUR a tablet, the four-producer price of the FDA reading.
      </Text>
      <Box component="pre" data-paste-block="" mt={6} p="xs"
        style={{ overflowX: "auto", fontSize: 12, border: `1px solid ${GRID}`, borderRadius: 4 }}>
        {pasteBlock(inp, base)}
      </Box>
      <Text size="xs" c="dimmed">
        The case&apos;s own keys: <code>rampUp</code> in <code>system/postDict</code> economics, <code>production perYear</code> in its batchPlan,
        <code> price</code> in <code>constant/economics</code>. Beside <code>streamFactor fromBatchPlan</code> the ramp scales revenue and variable costs; the
        working capital does not follow it.
      </Text>
    </Example>
  );

  // ---- the chapter: one section per quantity, titled by it ---------------------------------------------
  const sources = (
    <Box data-panel="sources">
      <Title order={5}>Sources read</Title>
      <OriginMark of="reference" note="every stated point above comes from the first two" />
      <PanTable>
        <Table.Tbody>
          {PATENT_SOURCES.map((s) => (
            <Table.Tr key={s.short} data-source={s.short}>
              <Table.Td style={{ whiteSpace: "nowrap", verticalAlign: "top" }}><b>{s.short}</b></Table.Td>
              <Table.Td>
                <Text size="xs">{s.cite}</Text>
                <Text size="xs" c="dimmed">Read: {s.read}.</Text>
                {s.url.startsWith("http")
                  ? <Anchor href={s.url} target="_blank" rel="noopener noreferrer" size="xs"
                      style={{ overflowWrap: "anywhere" }}>{s.url}</Anchor>
                  : <Text size="xs" c="dimmed" style={{ overflowWrap: "anywhere" }}>{s.url}</Text>}
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </PanTable>
      <Text size="xs" c="dimmed" mt={4}>
        Related chapters: <Anchor component="button" type="button" size="xs" onClick={() => setActiveMethodTool("ip-strategy")}>
          intellectual property as competitive strategy</Anchor>, <Anchor component="button" type="button" size="xs"
          onClick={() => setActiveMethodTool("front-end-loading")}>front-end loading</Anchor>.
      </Text>
    </Box>
  );

  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number) => PATENT_STEPS.find((s) => s.n === n)!.title;
  const blocks: LessonBlock[] = [
    { id: "volume", title: titleOf(1), pieces: [bench(figure), { kind: "step", n: 1 }, bench(ex1)] },
    { id: "price-ratio", title: titleOf(2), pieces: [{ kind: "step", n: 2 }, bench(ex2), bench(ex3)] },
    { id: "share", title: titleOf(3), pieces: [{ kind: "step", n: 3 }, bench(ex4)] },
    { id: "revenue", title: titleOf(4), pieces: [{ kind: "step", n: 4 }, bench(ex5)] },
    { id: "case-pair", title: titleOf(5), pieces: [{ kind: "step", n: 5 }, bench(ex6), bench(ex7), bench(ex8), bench(sources)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Patent expiry and generic entry",
    question: PATENT_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          Declared market: {fmtM(v0)} million tablets a year before exclusivity ends; at the declared curves the plant sells {fmtM(base.meanTablets)} million tablets a
          year on average at a constant-price equivalent of {fmt(base.pasteTabletPrice, 3)} EUR a tablet.
        </Text>
        <OriginMark of={["page", "assumption"]} />
      </Group>
    ),
    steps: PATENT_STEPS, quiz: PATENT_QUIZ, limits: PATENT_LIMITS,
    blocks,
  };
  return <LessonDocument tool="patent-expiry" doc={doc} />;
}
