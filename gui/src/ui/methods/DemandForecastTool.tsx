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
  DemandForecastTool -- "Demand forecast for a drug product" (commission
  C210, synthesis item E8; a handbook chapter with a live engine since C535,
  docs/design/c535-handbook-chapter.md).  The chapter is DATA
  (demandForecastLesson.ts); the arithmetic is demandForecastMath.ts's, held
  by tests/demandForecast.test.ts.

  FORM.  `form: "handbook"`: the opening paragraph is the summary; the figure
  (the three forecasts against the design production) and its controls come
  first; one section per quantity or method; eight worked examples where
  their quantity is defined; problems last.

  WHAT IS THE ENGINE'S.  The engine forecasts no demand.  Two live runs
  (choupoSolve in the browser) show what it does with the two declarations a
  forecast produces: the ammonia plant of economics03_startup_years, at its
  own declared `rampUp` (Example 7), and the donepezil tablet plant with the
  `perYear` of its batch plan set from the chapter's design production
  (Example 8).  WHAT IS THE PAGE'S, marked so: the trend, the dose count, the
  logistic share, the capacity factor and every re-evaluation of the engine's
  numbers.  SET BY THE READER: the history, the units and the factors.  The
  default series and factors are an invented illustration, labelled as one.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";

import {
  Alert, Anchor, Box, Checkbox, Group, Loader, NativeSelect, NumberInput,
  SegmentedControl, Stack, Table, Text, Textarea, Title,
} from "@mantine/core";

import { useMethodRun, type DictOverride } from "../../case/methodRun.js";
import { inkVar } from "../../theme/inks.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";
import { setActiveMethodTool } from "./registry.js";
import { DEMAND_LIMITS, DEMAND_OPENING, DEMAND_QUIZ, DEMAND_STEPS } from "./demandForecastLesson.js";
import {
  SCALE_FACTOR, costSplit, dddPacks, dddReconciliation, designKgPerYear, forecast, forgoneRevenue, lotsFor,
  maxAdjacentRatio, pasteBlock, scaleWarnings, unitsCheck, JUMP_RATIO,
  type DddInputs, type Forecast, type ForecastInputs, type MethodId,
  type Penetration, type Scale, type SeriesKind,
} from "./demandForecastMath.js";
import { niceTicks } from "./axisTicks.js";

/** The witnesses: the ammonia plant at its declared ramp-up, and the tablet plant's batch plan. */
export const RAMP_WITNESS = "steady/economics/economics03_startup_years";
export const LOT_WITNESS = "batch/plant/donepezil01_tablets";
const PRODUCT = "packagedTablets";

const f = (x: number | null | undefined, p = 2): string =>
  (x === null || x === undefined || !Number.isFinite(x) ? "—" : x.toFixed(p));
const GRID = "var(--mantine-color-default-border)";
const INK = "var(--mantine-color-dimmed)";
const TEXTC = "var(--mantine-color-text)";
const METHOD_COLOR: Record<MethodId, string> = { trend: inkVar.info, ddd: inkVar.success, penetration: inkVar.heat };
const METHOD_LABEL: Record<MethodId, string> = {
  trend: "A  linear trend", ddd: "B  dose count", penetration: "C  logistic share",
};
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(180px, 100%), 1fr))",
} as const;

export const DEFAULT_SERIES = [
  "2016 5200", "2017 5410", "2018 5630", "2019 5790", "2020 6010",
  "2021 6180", "2022 6390", "2023 6540", "2024 6760", "2025 6930",
].join("\n");

export function parseSeries(text: string): { years: number[]; values: number[]; bad: string[] } {
  const years: number[] = [], values: number[] = [], bad: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const t = line.trim();
    if (t === "") continue;
    const parts = t.split(/[\s,;]+/);
    const y = Number(parts[0]), v = Number(parts[1]);
    if (parts.length !== 2 || !Number.isFinite(y) || !Number.isFinite(v)) bad.push(t);
    else { years.push(y); values.push(v); }
  }
  return { years, values, bad };
}

interface Series { label: string; color: string; xs: number[]; ys: number[]; dashed?: boolean; }
interface Band { xs: number[]; lo: number[]; hi: number[]; color: string; }

function LineChart({ series, bands = [], xLabel, yLabel, id, caption }: {
  series: Series[]; bands?: Band[]; xLabel: string; yLabel: string; id: string; caption: string;
}): JSX.Element {
  const W = 520, H = 240, ML = 56, MR = 14, MT = 12, MB = 40;
  const xs = series.flatMap((s) => s.xs);
  const allY = [...series.flatMap((s) => s.ys), ...bands.flatMap((b) => [...b.lo, ...b.hi])];
  const xMin = Math.min(...xs), xMax = Math.max(...xs);
  const top = Math.max(...allY, 1e-9) * 1.08;
  const sx = (x: number) => ML + ((x - xMin) / Math.max(xMax - xMin, 1e-9)) * (W - ML - MR);
  const sy = (y: number) => H - MB - (y / top) * (H - MT - MB);
  const ticks = niceTicks(0, top);
  const xt = Array.from(new Set(xs)).sort((a, b) => a - b).filter((_, k, a) => k % Math.ceil(a.length / 8) === 0);
  return (
    <Box data-chart={id} style={{ maxWidth: W }}>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={caption}>
        {ticks.map((t, k) => (
          <g key={k}>
            <line x1={ML} x2={W - MR} y1={sy(t)} y2={sy(t)} stroke={GRID} strokeWidth={0.6} />
            <text x={ML - 5} y={sy(t) + 3} textAnchor="end" fontSize={9} fill={INK}>{t.toFixed(2)}</text>
          </g>
        ))}
        {xt.map((x) => (
          <text key={x} x={sx(x)} y={H - MB + 13} textAnchor="middle" fontSize={9} fill={INK}>{x}</text>
        ))}
        <text x={(ML + W - MR) / 2} y={H - 6} textAnchor="middle" fontSize={10} fill={TEXTC}>{xLabel}</text>
        <text x={12} y={(MT + H - MB) / 2} fontSize={10} fill={TEXTC} textAnchor="middle"
          transform={`rotate(-90 12 ${(MT + H - MB) / 2})`}>{yLabel}</text>
        {bands.map((b, k) => (
          <polygon key={k} fill={b.color} opacity={0.15}
            points={[...b.xs.map((x, i) => `${sx(x)},${sy(b.hi[i] ?? 0)}`),
              ...b.xs.map((x, i) => `${sx(x)},${sy(b.lo[i] ?? 0)}`).reverse()].join(" ")} />
        ))}
        {series.map((s) => (
          <g key={s.label}>
            <polyline fill="none" stroke={s.color} strokeWidth={2}
              strokeDasharray={s.dashed ? "5 3" : undefined}
              points={s.xs.map((x, k) => `${sx(x)},${sy(s.ys[k] ?? 0)}`).join(" ")} />
            {s.xs.map((x, k) => <circle key={k} cx={sx(x)} cy={sy(s.ys[k] ?? 0)} r={2.2} fill={s.color} />)}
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

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
  );
}

function Num({ label, value, onChange, unit, step: st = 1, min = 0, w = 140 }: {
  label: string; value: number; onChange: (v: number) => void; unit?: string;
  step?: number; min?: number; w?: number;
}): JSX.Element {
  return (
    <NumberInput size="xs" label={label} description={unit} value={value} min={min} step={st} w={w}
      onChange={(v) => { if (typeof v === "number" && Number.isFinite(v)) onChange(v); }} />
  );
}

function Figure({ children, caption }: { children: React.ReactNode; caption: React.ReactNode }): JSX.Element {
  return (
    <Box component="figure" m={0} mt={8} mb={8} style={{ minWidth: 0 }}>
      {children}
      <Text component="figcaption" size="xs" c="dimmed" mt={4}
        style={{ whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.35 }}>
        {caption}
      </Text>
    </Box>
  );
}

/** A worked example: headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Stack gap={6} mt={4}>{children}</Stack>
    </Box>
  );
}

const Withheld = (): JSX.Element => (
  <Text size="xs" c="dimmed" data-withheld="">
    The forecast waits for a series that passes the checks of Example 1.
  </Text>
);

const SCALE_OPTS = [
  { value: "", label: "not stated" },
  { value: "units", label: "units" },
  { value: "thousands", label: "thousands" },
  { value: "millions", label: "millions" },
];

export function DemandForecastTool(): JSX.Element {
  const [text, setText] = useState(DEFAULT_SERIES);
  const [kind, setKind] = useState<SeriesKind>("packs");
  const [seriesScale, setSeriesScale] = useState<Scale | "">("thousands");
  const [answerScale, setAnswerScale] = useState<Scale | "">("millions");
  const [jumpOk, setJumpOk] = useState(false);
  const [dddPerPack, setDddPerPack] = useState(28);
  const [ddd, setDdd] = useState<DddInputs>({
    population: 10.3e6, prevalence: 0.20, treated: 0.60, moleculeShare: 0.50,
    adherence: 0.80, dddPerDay: 1, dddPerPack: 28, growth: 0.02,
  });
  const [pen, setPen] = useState<Penetration>({ sMax: 0.30, jHalf: 3, k: 1.0 });
  const [penBase, setPenBase] = useState<"trend" | "last">("trend");
  const [plant, setPlant] = useState({
    designQ: 2.0, share: 0.25, factor: 1, tabletsPerPack: 28, tabletMassG: 0.5,
    delay: 1, horizon: 10, level: 0.95,
  });
  const [driver, setDriver] = useState<MethodId>("trend");

  const parsed = useMemo(() => parseSeries(text), [text]);
  const sf = seriesScale === "" ? NaN : SCALE_FACTOR[seriesScale];
  const af = answerScale === "" ? NaN : SCALE_FACTOR[answerScale];
  const verdict = useMemo(() => unitsCheck(
    { values: parsed.values, seriesScale, answerScale, jumpConfirmed: jumpOk }, parsed.years),
    [parsed, seriesScale, answerScale, jumpOk]);
  const refusals = [
    ...verdict.refusals,
    ...(parsed.bad.length ? [`Unreadable: ${parsed.bad.join("; ")}. The series is one "year value" pair per line.`] : []),
    ...(parsed.years.length < 3 ? ["At least three years are needed to fit a trend."] : []),
  ];
  const ok = refusals.length === 0;

  const setPl = <K extends keyof typeof plant>(k: K, v: (typeof plant)[K]) => setPlant({ ...plant, [k]: v });
  const inp: ForecastInputs | null = ok ? {
    years: parsed.years, values: parsed.values.map((v) => v * sf), kind, dddPerPack,
    delay: plant.delay, horizon: plant.horizon, share: plant.share, factor: plant.factor,
    designPacks: plant.designQ * af, level: plant.level, ddd: { ...ddd, dddPerPack },
    pen, penBase,
  } : null;
  const fcs = useMemo(() => {
    if (!inp) return null;
    const out: Partial<Record<MethodId, Forecast>> = {};
    for (const m of ["trend", "ddd", "penetration"] as const) {
      const r = forecast(m, inp);
      if (r) out[m] = r;
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, kind, seriesScale, answerScale, jumpOk, dddPerPack, ddd, pen, penBase, plant]);

  const unitLabel = kind === "DDD" ? "DDD" : "packs";
  const aw = answerScale === "millions" ? "million " : answerScale === "thousands" ? "thousand " : "";
  const show = (x: number) => x / af;
  const lastYear = parsed.years[parsed.years.length - 1] ?? 0;
  const trend = fcs?.trend;
  const chosen = fcs?.[driver];
  const warnings = chosen && inp ? scaleWarnings(inp.designPacks, chosen.meanSoldPacks / Math.max(plant.factor, 1e-12)) : [];

  // ---- the two engine runs ------------------------------------------------------------------
  const designKg = inp ? designKgPerYear(inp.designPacks, plant.tabletsPerPack, plant.tabletMassG) : NaN;
  const gKg = Number.isFinite(designKg) && designKg > 0 && designKg < 1e9 ? Math.round(designKg) : null;
  const rampRun = useMethodRun(RAMP_WITNESS, [], "plain", "choupoSolve");
  const lotOverrides: DictOverride[] = gKg === null ? [] : [{ file: "system/postDict", key: "perYear", value: gKg, unit: "kg" }];
  const lotRun = useMethodRun(gKg === null ? null : LOT_WITNESS, lotOverrides, `g${gKg}`, "choupoSolve");
  const rampInfo: EngineRun = { mode: "live", case: RAMP_WITNESS, busy: rampRun.busy, runKey: "plain" };
  const lotInfo: EngineRun = { mode: "live", case: LOT_WITNESS, busy: lotRun.busy, runKey: `g${gKg}` };
  const waiting = (what: string, run: { busy: boolean; result: unknown; err: string | null }): React.ReactNode =>
    run.err !== null ? (
      <Alert color="red" variant="light" title="The engine reported an error: its message, verbatim" data-engine-error="">
        <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{run.err}</Text>
      </Alert>
    ) : (run.busy || run.result === null) ? (
      <Group gap="sm" wrap="nowrap" align="center" data-waiting="">
        <Loader size="xs" />
        <Text size="xs" c="dimmed">the engine is solving {what}</Text>
      </Group>
    ) : null;

  const econ = rampRun.result?.economics ?? null;
  const plan = lotRun.result?.batchPlan && lotRun.result.batchPlan.multiProduct === false ? lotRun.result.batchPlan : null;
  const priceRow = lotRun.result?.economics?.priceOrigins?.find((p) => p.role === "product" && p.name === PRODUCT) ?? null;
  const lotsHere = plan ? lotsFor(plan.summary.productPerYear, plan.summary.lotSize) : null;

  // ---- the figure and its controls (first screen) ------------------------------------------------
  const refusalAlert = !ok ? (
    <Alert mt="sm" color="red" variant="light" title="Computation withheld" data-units-refusal="">
      <Stack gap={2}>{refusals.map((r, k) => <Text key={k} size="sm">{r}</Text>)}</Stack>
    </Alert>
  ) : null;
  const figureCard = (
    <Box data-panel="figure">
      <OriginMark of={["page", "assumption"]}
        note="the sold quantity of each method is the page's arithmetic on the history of Example 1; the share, the factor and the design production are declared" />
      <Box mt={8} style={KNOB_GRID}>
        <Num label="Design production Q" unit={`${aw}packs / yr`} value={plant.designQ} step={0.5} w={170} onChange={(v) => setPl("designQ", v)} />
        <Num label="Share of the market" unit="methods A and B" value={plant.share} step={0.05} onChange={(v) => setPl("share", v)} />
        <Num label="Capacity factor" unit="1 = the forecast share only" value={plant.factor} step={0.5} w={180} onChange={(v) => setPl("factor", v)} />
      </Box>
      {refusalAlert}
      {fcs && inp && (
        <Figure caption={<>Packs sold per year, {aw}packs, in operating years 1 to {plant.horizon} after a launch {plant.delay} year{plant.delay === 1 ? "" : "s"} after the last observed year ({lastYear}).
          The dashed line is the design production Q = {f(plant.designQ, 2)}; where a curve lies above it the forecast market would take more than the plant can make.</>}>
          <LineChart id="compare-chart" caption="Packs sold per year by method"
            xLabel="year" yLabel={`${aw}packs / yr`}
            series={[
              ...(["trend", "ddd", "penetration"] as const).flatMap((m) => {
                const r = fcs[m];
                return r ? [{ label: METHOD_LABEL[m], color: METHOD_COLOR[m], xs: r.rows.map((x) => x.year), ys: r.rows.map((x) => show(x.sold)) }] : [];
              }),
              { label: "design production Q", color: INK, dashed: true,
                xs: (fcs.trend?.rows ?? []).map((x) => x.year), ys: (fcs.trend?.rows ?? []).map(() => plant.designQ) },
            ]} />
        </Figure>
      )}
      <Alert color="yellow" variant="light" title="Illustrative inputs" data-not-measurement="">
        The history, the population and the shares are invented round numbers, and each method rests on an assumption that no statistic of the chapter tests.
        A forecast is not a measurement.
      </Alert>
    </Box>
  );

  // ---- Example 1: the series and its units ----------------------------------------------------------
  const lastPlain = (parsed.values[parsed.values.length - 1] ?? NaN) * sf;
  const ex1 = (
    <Example n={1} title="Units and jump check of the historic series">
      <OriginMark of={["page", "assumption"]} note="the default series is an invented illustration; the conversion and the check are the page's arithmetic" />
      <Group gap="md" align="flex-start" wrap="wrap" data-panel="series">
        <Textarea size="xs" label="Year and value, one pair per line" value={text} minRows={10}
          autosize w={220} onChange={(e) => setText(e.currentTarget.value)} data-series-input="" />
        <Stack gap="xs">
          <SegmentedControl size="xs" value={kind} onChange={(v) => setKind(v as SeriesKind)}
            data={[{ value: "packs", label: "series in packs" }, { value: "DDD", label: "series in DDD" }]} />
          <NativeSelect size="xs" label="Unit of the series" description="scale of the numbers in the history"
            value={seriesScale} data={SCALE_OPTS} w={210}
            onChange={(e) => setSeriesScale(e.currentTarget.value as Scale | "")} />
          <NativeSelect size="xs" label="Unit of the answer" description="scale of the results"
            value={answerScale} data={SCALE_OPTS} w={210}
            onChange={(e) => setAnswerScale(e.currentTarget.value as Scale | "")} />
          <Num label="DDD in one pack" unit="DDD / pack" value={dddPerPack} onChange={setDddPerPack} />
          <Checkbox size="xs" label="A large jump between adjacent years is real" checked={jumpOk}
            onChange={(e) => setJumpOk(e.currentTarget.checked)} />
        </Stack>
      </Group>
      {ok ? (
        <Text size="sm" data-units-check="">
          The last value, {parsed.values[parsed.values.length - 1]} {seriesScale}, is {f(lastPlain, 0)} {unitLabel} in plain units
          (factor {f(sf, 0)}) and {f(show(lastPlain), 3)} {aw}{unitLabel} in the unit of the answer. The largest ratio between adjacent years is {f(maxAdjacentRatio(parsed.values), 3)}{" "}
          against the limit of {JUMP_RATIO}.
        </Text>
      ) : (
        <Text size="sm" c="dimmed">The notice under the controls of the figure states what the series lacks.</Text>
      )}
    </Example>
  );

  // ---- Example 2: the trend -------------------------------------------------------------------------
  const fit = trend?.fit;
  const row1 = trend?.rows[0];
  const ex2 = (
    <Example n={2} title="Least-squares fit of the history and the forecast of the first operating year">
      <OriginMark of={["page", "assumption"]} note="ordinary least squares on the history of Example 1; the band is a prediction interval of a new year" />
      {ok && trend && fit && inp ? (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>slope b ({seriesScale} per yr)</Table.Th><Table.Th>intercept a</Table.Th>
              <Table.Th>R²</Table.Th><Table.Th>s ({seriesScale})</Table.Th>
              <Table.Th>t of slope</Table.Th><Table.Th>p of slope</Table.Th><Table.Th>df</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody><Table.Tr data-fit="">
              <Table.Td>{f(fit.slope / sf, 3)}</Table.Td>
              <Table.Td>{f(fit.intercept / sf, 1)}</Table.Td>
              <Table.Td>{f(fit.r2, 4)}</Table.Td>
              <Table.Td>{f(fit.s / sf, 3)}</Table.Td>
              <Table.Td>{f(fit.tSlope, 2)}</Table.Td>
              <Table.Td>{fit.pSlope < 0.001 ? "< 0.001" : f(fit.pSlope, 3)}</Table.Td>
              <Table.Td>{fit.df}</Table.Td>
            </Table.Tr></Table.Tbody>
          </PanTable>
          <Text size="sm" data-fit-hand="">
            The {fit.n} years have mean year {f(fit.tBar, 1)} and S_tt = {f(fit.sxx, 1)} yr²; S_ty = b S_tt = {f(fit.slope * fit.sxx / sf, 1)} ({seriesScale} yr), so that
            b = S_ty / S_tt = {f(fit.slope / sf, 3)} {seriesScale} per year, as tabulated. The p value is the probability, under a flat true line, of a slope as large as the
            fitted one.
            {row1 && (
              <> Operating year 1 is {row1.year}: ŷ₀ = {f(show(row1.market), 3)} {aw}packs, with the {f(100 * plant.level, 1)} % prediction interval
              {" "}{f(show(row1.lo ?? 0), 3)} to {f(show(row1.hi ?? 0), 3)}, a half-width of {f(show(fit.halfWidth(row1.year, plant.level)), 3)}{" "}
              ({f(100 * fit.halfWidth(row1.year, plant.level) / Math.max(fit.predict(row1.year), 1e-12), 1)} % of the fitted value).</>
            )}
          </Text>
          <Group gap="md" align="flex-end">
            <Num label="Prediction level" value={plant.level} step={0.01} min={0.5}
              onChange={(v) => setPl("level", Math.min(0.999, v))} />
          </Group>
          <LineChart id="trend-chart" caption="History, trend and prediction band"
            xLabel="year" yLabel={`${unitLabel} (${answerScale})`}
            series={[
              { label: "history", color: INK, xs: parsed.years, ys: parsed.values.map((v) => show(v * sf)) },
              { label: "trend forecast", color: METHOD_COLOR.trend, dashed: true,
                xs: trend.rows.map((r) => r.year), ys: trend.rows.map((r) => show(kind === "DDD" ? r.market * dddPerPack : r.market)) },
            ]}
            bands={[{ color: METHOD_COLOR.trend, xs: trend.rows.map((r) => r.year),
              lo: trend.rows.map((r) => show((r.lo ?? 0) * (kind === "DDD" ? dddPerPack : 1))),
              hi: trend.rows.map((r) => show((r.hi ?? 0) * (kind === "DDD" ? dddPerPack : 1))) }]} />
          {trend.notes.map((n, k) => <Text key={k} size="xs" c="orange">{n}</Text>)}
        </>
      ) : <Withheld />}
    </Example>
  );

  // ---- Example 3: the dose count ----------------------------------------------------------------------
  const base0 = dddPacks({ ...ddd, dddPerPack }, 0);
  const baseJ = dddPacks({ ...ddd, dddPerPack }, plant.delay + 1);
  const ex3 = (
    <Example n={3} title="Packs a year from the count of patients and doses">
      <OriginMark of={["assumption"]} note="every factor is an estimate that a report sources; the default values are illustrations" />
      <Box style={KNOB_GRID}>
        <Num label="Population N" unit="persons" value={ddd.population} step={100000} w={170}
          onChange={(v) => setDdd({ ...ddd, population: v })} />
        <Num label="Prevalence p" value={ddd.prevalence} step={0.01} onChange={(v) => setDdd({ ...ddd, prevalence: v })} />
        <Num label="Treated q" value={ddd.treated} step={0.05} onChange={(v) => setDdd({ ...ddd, treated: v })} />
        <Num label="Treatment share m" value={ddd.moleculeShare} step={0.05} onChange={(v) => setDdd({ ...ddd, moleculeShare: v })} />
        <Num label="Adherence c" value={ddd.adherence} step={0.05} onChange={(v) => setDdd({ ...ddd, adherence: v })} />
        <Num label="DDD per day u" value={ddd.dddPerDay} step={0.5} onChange={(v) => setDdd({ ...ddd, dddPerDay: v })} />
        <Num label="Growth g" unit="fraction per year" value={ddd.growth} step={0.005} min={-0.5} onChange={(v) => setDdd({ ...ddd, growth: v })} />
      </Box>
      <PanTable>
        <Table.Thead><Table.Tr>
          <Table.Th>quantity</Table.Th><Table.Th ta="right">base year</Table.Th><Table.Th ta="right">operating year 1</Table.Th>
        </Table.Tr></Table.Thead>
        <Table.Tbody data-dose-table="">
          <Table.Tr><Table.Td>patients on the molecule, N p q m (1+g)^j</Table.Td>
            <Table.Td ta="right">{f(base0.patients, 0)}</Table.Td><Table.Td ta="right">{f(baseJ.patients, 0)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>doses taken, patients x c x u x 365 (DDD per year)</Table.Td>
            <Table.Td ta="right">{f(base0.ddd, 0)}</Table.Td><Table.Td ta="right">{f(baseJ.ddd, 0)}</Table.Td></Table.Tr>
          <Table.Tr><Table.Td>packs, doses / {f(dddPerPack, 0)} DDD per pack</Table.Td>
            <Table.Td ta="right"><b>{f(base0.packs, 0)}</b></Table.Td><Table.Td ta="right"><b>{f(baseJ.packs, 0)}</b></Table.Td></Table.Tr>
        </Table.Tbody>
      </PanTable>
      {ok && inp ? (
        <Text size="sm" data-ddd-recon="">
          Base-year count of {f(show(base0.packs), 3)} {aw}packs against {f(show((inp.values[inp.values.length - 1] ?? 0) / (kind === "DDD" ? dddPerPack : 1)), 3)} {aw}packs observed
          in {lastYear}: ratio {f(dddReconciliation(inp), 2)}
          {Math.abs(Math.log(dddReconciliation(inp))) > Math.log(1.5)
            ? ", more than 50 % apart, so that one of the factors or the series is off." : "."}
        </Text>
      ) : <Withheld />}
    </Example>
  );

  // ---- Example 4: the logistic share ----------------------------------------------------------------------
  const fc = fcs?.penetration;
  const ex4 = (
    <Example n={4} title="Share and sold quantity along the logistic curve">
      <OriginMark of={["assumption"]} note="ceiling, midpoint and steepness cannot be estimated from the market history; the values are illustrations" />
      <Box style={KNOB_GRID}>
        <Num label="Ceiling S_max" value={pen.sMax} step={0.05} onChange={(v) => setPen({ ...pen, sMax: Math.min(1, v) })} />
        <Num label="Years to half, j_1/2" unit="years" value={pen.jHalf} step={0.5} onChange={(v) => setPen({ ...pen, jHalf: v })} />
        <Num label="Steepness k" unit="per year" value={pen.k} step={0.1} onChange={(v) => setPen({ ...pen, k: v })} />
      </Box>
      <SegmentedControl size="xs" value={penBase} onChange={(v) => setPenBase(v as "trend" | "last")}
        data={[{ value: "trend", label: "market follows the trend" }, { value: "last", label: "market held at the last year" }]} />
      <Text size="sm" data-rise-time="">
        The share passes from 10 % to 90 % of the ceiling in 2 ln 9 / k = {f(pen.k > 0 ? 2 * Math.log(9) / pen.k : NaN, 2)} years.
      </Text>
      {ok && fc ? (
        <PanTable>
          <Table.Thead><Table.Tr>
            <Table.Th>op. year j</Table.Th><Table.Th>year</Table.Th><Table.Th>market ({aw}packs)</Table.Th>
            <Table.Th>share S(j)</Table.Th><Table.Th>sold ({aw}packs)</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody data-logistic-table="">
            {fc.rows.map((r) => (
              <Table.Tr key={r.j}>
                <Table.Td>{r.j}</Table.Td><Table.Td>{r.year}</Table.Td><Table.Td>{f(show(r.market), 3)}</Table.Td>
                <Table.Td>{f(r.share, 4)}</Table.Td><Table.Td>{f(show(r.sold), 3)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      ) : <Withheld />}
    </Example>
  );

  // ---- Example 5: the sold quantity and the capacity factor -----------------------------------------------------
  const ex5 = (
    <Example n={5} title="Sold quantity, market and the factor that fills the plant, by method">
      <OriginMark of={["page", "assumption"]} note="sold = market x share x factor on the three forecasts; the share and the factor are assumptions that a report argues" />
      {ok && fcs ? (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>method</Table.Th><Table.Th>mean market ({aw}packs)</Table.Th>
              <Table.Th>mean sold ({aw}packs)</Table.Th><Table.Th>sold / market</Table.Th>
              <Table.Th>factor that would fill the plant</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {(["trend", "ddd", "penetration"] as const).map((m) => {
                const r = fcs[m];
                if (!r) return null;
                return (
                  <Table.Tr key={m} data-method-summary={m}>
                    <Table.Td><span style={{ color: METHOD_COLOR[m], fontWeight: 700 }}>{METHOD_LABEL[m]}</span></Table.Td>
                    <Table.Td>{f(show(r.meanMarketPacks), 3)}</Table.Td>
                    <Table.Td>{f(show(r.meanSoldPacks), 3)}</Table.Td>
                    <Table.Td>{f(r.meanSoldPacks / Math.max(r.meanMarketPacks, 1e-12), 3)}</Table.Td>
                    <Table.Td data-fill-factor={m}>{f(r.fillFactor * plant.factor, 2)}</Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-factor-note="">
            The capacity factor is {f(plant.factor, 2)}, an assumption.
            {plant.factor > 1
              ? ` The plant then sells ${f(plant.factor, 2)} times the share of the market that the method gives it, so that volume from elsewhere (other countries, an indication, a contract) must be argued.`
              : plant.factor < 1 ? " The plant then sells less than the share forecast for it." : " The plant then sells exactly the forecast share."}
            {" "}A plant of {f(plant.designQ, 2)} {aw}packs a year is filled exactly at the factor of the last column.
          </Text>
          {chosen?.rows.some((r) => r.soldOverMarket > 1) && (
            <Text size="sm" c="red" data-over-market="">
              In {chosen.rows.filter((r) => r.soldOverMarket > 1).length} of {chosen.rows.length} years of method {METHOD_LABEL[driver][0]} the plant would have to
              sell more than the entire forecast market.
            </Text>
          )}
          {warnings.map((w, k) => <Text key={k} size="xs" c="orange" data-scale-warning="">{w}</Text>)}
        </>
      ) : <Withheld />}
    </Example>
  );

  // ---- Example 6: the list and the design production the case reads ----------------------------------------------
  const ex6 = (
    <Example n={6} title="The production fractions and the design production of a case">
      <OriginMark of={["page", "assumption"]} note="rampUp and perYear for the method chosen; the tablets per pack and the tablet mass are declared" />
      <Box style={KNOB_GRID}>
        <Num label="Launch after last year" unit="years" value={plant.delay} onChange={(v) => setPl("delay", Math.round(v))} />
        <Num label="Operating years" value={plant.horizon} onChange={(v) => setPl("horizon", Math.min(30, Math.max(1, Math.round(v))))} />
        <Num label="Tablets per pack" value={plant.tabletsPerPack} onChange={(v) => setPl("tabletsPerPack", v)} />
        <Num label="Packaged tablet mass" unit="g" value={plant.tabletMassG} step={0.05} onChange={(v) => setPl("tabletMassG", v)} />
      </Box>
      <Group gap="sm" align="center">
        <Text size="sm">Method</Text>
        <SegmentedControl size="xs" value={driver} onChange={(v) => setDriver(v as MethodId)}
          data={[{ value: "trend", label: "A trend" }, { value: "ddd", label: "B dose count" }, { value: "penetration", label: "C logistic" }]} />
      </Group>
      {ok && chosen && inp ? (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>op. year j</Table.Th><Table.Th>year</Table.Th>
              <Table.Th>market ({answerScale})</Table.Th><Table.Th>share</Table.Th>
              <Table.Th>factor</Table.Th><Table.Th>sold ({answerScale})</Table.Th>
              <Table.Th>sold / market</Table.Th><Table.Th>rampUp</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody>
              {chosen.rows.map((r) => (
                <Table.Tr key={r.j} data-year-row={r.j}>
                  <Table.Td>{r.j}</Table.Td><Table.Td>{r.year}</Table.Td>
                  <Table.Td>{f(show(r.market), 3)}</Table.Td><Table.Td>{f(r.share, 3)}</Table.Td>
                  <Table.Td>{f(r.factor, 2)}</Table.Td><Table.Td>{f(show(r.sold), 3)}</Table.Td>
                  <Table.Td>{f(r.soldOverMarket, 3)}</Table.Td>
                  <Table.Td>{f(r.ramp, 4)}{r.capped ? " (plant-limited)" : ""}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Box component="pre" data-paste-block="" mt={2} p="xs"
            style={{ overflowX: "auto", fontSize: 12, border: `1px solid ${GRID}`, borderRadius: 4 }}>
            {pasteBlock(chosen, inp.designPacks, plant.tabletsPerPack, plant.tabletMassG, aw.trim(), af)}
          </Box>
          <Text size="xs" c="dimmed">
            Design production {f(designKg / 1000, 1)} t a year of packaged tablets: {f(show(inp.designPacks), 3)} {aw}packs x {f(plant.tabletsPerPack, 0)} tablets x {f(plant.tabletMassG, 3)} g.
          </Text>
        </>
      ) : <Withheld />}
    </Example>
  );

  // ---- Example 7: the engine's ramp-up ----------------------------------------------------------------------------
  const rows = econ?.cashFlow.filter((r) => r.year >= 1 && r.productionFraction !== undefined) ?? [];
  const rampRows: typeof rows = [];
  for (const r of rows) { if ((r.productionFraction ?? 1) >= 1) break; rampRows.push(r); }
  const fullRow = rows.find((r) => (r.productionFraction ?? 0) >= 1) ?? null;
  const R = econ?.revenue ?? NaN;
  const split = rampRows[0] && fullRow
    ? costSplit(rampRows[0].productionFraction ?? 0, rampRows[0].opex, 1, fullRow.opex) : null;
  const ex7 = (
    <Example n={7} title="Production fractions in the engine's cash flow of the ammonia plant">
      <OriginMark of={["engine", "page"]} run={rampInfo}
        arithmetic="revenue / R compared with the engine's fraction; the cost split from two years of the engine's table; the discounted revenue forgone = sum of (1 − u) R / (1 + i)^j"
        note="the fractions, revenues and costs are the engine's table of the case at its own declared rampUp; the quotients and the sum are the page's" />
      {waiting("the ammonia plant of economics03_startup_years at its declared ramp-up", rampRun)}
      {econ && rampRows.length > 0 && fullRow && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr>
              <Table.Th>op. year</Table.Th><Table.Th ta="right">production fraction u, engine</Table.Th>
              <Table.Th ta="right">revenue, engine</Table.Th><Table.Th ta="right">revenue / R, page</Table.Th>
              <Table.Th ta="right">cost of manufacture, engine</Table.Th>
            </Table.Tr></Table.Thead>
            <Table.Tbody data-engine-ramp="">
              {[...rampRows, fullRow].map((r) => (
                <Table.Tr key={r.year}>
                  <Table.Td>{r.year}</Table.Td><Table.Td ta="right">{f(r.productionFraction, 4)}</Table.Td>
                  <Table.Td ta="right">{f(r.revenue, 0)}</Table.Td><Table.Td ta="right">{f(r.revenue / R, 4)}</Table.Td>
                  <Table.Td ta="right">{f(r.opex, 0)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-engine-ramp-text="">
            R = {f(R, 0)} {econ.currency} a year is the revenue of full production. In every ramp year the engine's revenue equals u R, the largest deviation of revenue / R from u being
            {" "}{Math.max(...rampRows.map((r) => Math.abs(r.revenue / R - (r.productionFraction ?? 0)))).toExponential(1)}.
            {split && (
              <> Two years at different fractions fix the cost of manufacture as C = C_fix + u C_var, with C_var = {f(split.variable, 0)} and C_fix = {f(split.fixed, 0)} {econ.currency} a year:
              {" "}{f(100 * split.fixed / fullRow.opex, 1)} % of the full-production cost does not follow the production.</>
            )}
            {" "}The revenue that the ramp-up leaves unsold, discounted at {f(100 * econ.discountRate, 1)} % to the start-up instant, is
            {" "}{f(forgoneRevenue(R, rampRows.map((r) => r.productionFraction ?? 0), econ.discountRate), 0)} {econ.currency}; the NPV of the case is {f(econ.NPV, 0)} {econ.currency}.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- Example 8: the engine's lots ---------------------------------------------------------------------------------
  const trainMax = plan ? [...plan.trains].sort((a, b) => b.occupancy - a.occupancy)[0] ?? null : null;
  const lotEconomics = lotRun.result?.economics ?? null;
  const ex8 = (
    <Example n={8} title="Whole lots and train occupancy of the tablet plant for the design production of Example 6">
      <OriginMark of={["engine", "page", "assumption"]} run={lotInfo} set={["design production", "tablets per pack", "tablet mass"]}
        arithmetic="N = ceil(G / B); revenue / G; production = N B"
        assumed="the design production G = Q x tablets x mass, from the controls of the chapter"
        note="the lot, the lots a year, the production, the hours and the revenue are the engine's batch plan of the case with perYear set to G; the ceiling and the quotients are the page's" />
      {gKg === null ? <Withheld /> : waiting("the tablet plant's batch plan for the design production", lotRun)}
      {gKg !== null && plan && lotsHere !== null && (
        <>
          <PanTable>
            <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th ta="right">value</Table.Th><Table.Th>source</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody data-engine-lots="">
              <Table.Tr><Table.Td>declared production G (perYear)</Table.Td><Table.Td ta="right">{f(plan.summary.productPerYear, 0)} kg</Table.Td><Table.Td>set from the controls</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>product mass of one lot B</Table.Td><Table.Td ta="right">{f(plan.summary.lotSize, 3)} kg</Table.Td><Table.Td>engine, batch plan</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>whole lots a year, engine</Table.Td><Table.Td ta="right"><b>{plan.summary.lotsPerYear}</b></Table.Td><Table.Td>engine, batch plan</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>ceil(G / B), page</Table.Td><Table.Td ta="right"><b>{lotsHere}</b></Table.Td><Table.Td>page: G / B = {f(plan.summary.productPerYear / plan.summary.lotSize, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>production planned, N B</Table.Td><Table.Td ta="right">{f(plan.summary.production, 1)} kg</Table.Td><Table.Td>engine; the excess over G is {f(plan.summary.production - plan.summary.productPerYear, 1)} kg</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>equivalent flowsheet hours H = G / r_P</Table.Td><Table.Td ta="right">{f(plan.summary.equivalentHours, 1)} h a year</Table.Td><Table.Td>engine; streamFactor {f(plan.summary.streamFactor, 5)}</Table.Td></Table.Tr>
              {trainMax && (
                <Table.Tr><Table.Td>busiest train, {trainMax.name}</Table.Td><Table.Td ta="right">{f(trainMax.requiredTime, 0)} h of {f(trainMax.availableTime, 0)} h</Table.Td><Table.Td>engine; occupancy {f(100 * trainMax.occupancy, 1)} %</Table.Td></Table.Tr>
              )}
              {lotEconomics && priceRow && plan.summary.productPerYear > 0 && (
                <Table.Tr data-engine-revenue=""><Table.Td>annual revenue over G</Table.Td>
                  <Table.Td ta="right">{f(lotEconomics.revenue / plan.summary.productPerYear, 3)} {priceRow.unit}</Table.Td>
                  <Table.Td>engine: {f(lotEconomics.revenue, 0)} a year; the declared price is {f(priceRow.price, 3)} {priceRow.unit}</Table.Td></Table.Tr>
              )}
            </Table.Tbody>
          </PanTable>
          <Text size="sm" data-engine-lots-text="">
            The engine plans the whole lots that cover the declaration, {plan.summary.lotsPerYear} of {f(plan.summary.lotSize, 3)} kg, and its annual flows follow the declared production G, not
            the planned one. A design production that needs more hours than a train may run stops the plan: the message of the engine is shown in place of the table.
          </Text>
        </>
      )}
    </Example>
  );

  const related = (
    <Text size="sm">
      Related chapter:{" "}
      <Anchor component="button" type="button" onClick={() => setActiveMethodTool("patent-expiry")}>patent expiry and generic entry</Anchor>{" "}
      (the price per year, which this chapter does not forecast).
    </Text>
  );

  // ---- the chapter: one section per quantity or method ----------------------------------------------------------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const section = (id: string, n: number, ...after: Piece[]): LessonBlock =>
    ({ id, title: DEMAND_STEPS.find((s) => s.n === n)!.title, pieces: [{ kind: "step", n }, ...after] });
  const blocks: LessonBlock[] = [
    //  The figure stands before its own text: its top is on the first screen.
    { id: "comparison", title: "Forecast against the design production", pieces: [bench(figureCard)] },
    section("units", 1, bench(ex1)),
    section("trend", 2, bench(ex2)),
    section("doses", 3, bench(ex3)),
    section("logistic", 4, bench(ex4)),
    section("capacity", 5, bench(ex5)),
    section("production-fraction", 6, bench(ex6), bench(ex7), bench(ex8), bench(related)),
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "Demand forecast for a drug product",
    question: DEMAND_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {plan
            ? <>The tablet plant of the engine&apos;s run: a declared production of {f(plan.summary.productPerYear, 0)} kg a year is made in {plan.summary.lotsPerYear} whole lots of {f(plan.summary.lotSize, 1)} kg.</>
            : <>The engine&apos;s batch plan for the design production of the controls appears when the run has finished.</>}
        </Text>
        <OriginMark of="engine" run={lotInfo} />
      </Group>
    ),
    steps: DEMAND_STEPS, quiz: DEMAND_QUIZ, limits: DEMAND_LIMITS,
    blocks,
  };
  return <LessonDocument tool="demand-forecast" doc={doc} />;
}
