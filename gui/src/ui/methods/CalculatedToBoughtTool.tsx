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
  CalculatedToBoughtTool -- "From the calculated to the bought: margin, stock
  and rating" (C503), a handbook chapter with a live engine since C535
  (docs/design/c535-handbook-chapter.md).  The lesson is DATA
  (calculatedToBoughtLesson.ts); the readers and the page arithmetic are
  calculatedToBoughtMath.ts's; LessonDocument draws the chapter.

  WHAT IS THE ENGINE'S.  The exchanger bench runs hxBought01_margin_and_stock
  with the margin set and reads the calculated, required and bought areas, the
  tubes, the shell, the cost and the coefficient, correction, mean temperature
  difference and duty of the bought bundle.  The stock bench runs it once per
  stock tube length; the cost curve and the cover test run it once per swept
  margin.  The pipe bench runs line01_pumped_drum with the velocity ceiling set
  and reads its line list; the driver bench runs compressor03_staged_design and
  reads the shaft power and the driver rating.
  WHAT IS THE PAGE'S, and marked so: the minimum pipe bore from the engine's
  bore and velocity, the driver rating at a margin set on the page and the
  frame ladder, the cover test with the calculated bundle's coefficient held.
\*---------------------------------------------------------------------------*/

import { useMemo, useState } from "react";
import { Alert, Box, Group, Loader, SegmentedControl, Table, Text, Title } from "@mantine/core";

import { useMethodRun, useMethodRunSweep, type MethodRunState, type MethodSweepState } from "../../case/methodRun.js";
import {
  CB_COMPRESSOR_WITNESS, CB_LINE_WITNESS, CB_MARGINS, CB_STOCK_LENGTHS, CB_WITNESS,
  coveringMargin, driverAt, exchangerOverrides, lineOverrides, minimumBore, readDriver,
  readExchanger, readLines, toleratedFall, toleratedFallHeldU, type MarginPoint,
} from "./calculatedToBoughtMath.js";
import { niceTicks } from "./axisTicks.js";
import { CurveChart, HUE_A, HUE_B, type CurveSeries } from "./controlValveDrawings.js";
import { CB_LIMITS, CB_OPENING, CB_QUIZ, CB_STEPS } from "./calculatedToBoughtLesson.js";
import { KnobSlider } from "./knobPanel.js";
import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark, type EngineRun } from "./origin.js";

const KNOB_GRID = {
  display: "grid", gap: 12,
  gridTemplateColumns: "repeat(auto-fit, minmax(min(200px, 100%), 1fr))",
} as const;
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 6 } as const;
const MONO = { size: "xs", ff: "monospace" } as const;

const fx = (v: number | null | undefined, d: number): string =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(d) : "—";
const pct = (v: number | null | undefined, d = 1): string =>
  typeof v === "number" && Number.isFinite(v) ? `${(v * 100).toFixed(d)} %` : "—";
const money = (v: number | null | undefined): string =>
  typeof v === "number" && Number.isFinite(v) ? Math.round(v).toLocaleString("en-US") : "—";

function PanTable({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <Box data-pan-x="" style={{ width: "100%", overflowX: "auto" }}>
      <Table striped withTableBorder withColumnBorders fz="xs" mt={6}>{children}</Table>
    </Box>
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

/** A worked example, headed "Example n", standing in the text where its quantity is defined. */
function Example({ n, title, children }: { n: number; title: string; children: React.ReactNode }): JSX.Element {
  return (
    <Box p="xs" data-example={n} style={CARD}>
      <Title order={5}>Example {n}. {title}</Title>
      <Box mt={4} style={{ display: "flex", flexDirection: "column", gap: 6 }}>{children}</Box>
    </Box>
  );
}

const PENDING = (
  <Text size="xs" c="dimmed" data-example-pending="">
    The numbers of this example are read from the engine&apos;s runs and appear when they have finished.
  </Text>
);

function Waiting({ runs, what }: { runs: readonly MethodRunState[]; what: string }): JSX.Element | null {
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
      <Group gap="sm" wrap="nowrap" align="center" data-cb-waiting="">
        <Loader size="xs" /><Text size="xs" c="dimmed">{what}</Text>
      </Group>
    );
  }
  return null;
}

function SweepWaiting({ s, what }: { s: MethodSweepState; what: string }): JSX.Element | null {
  const err = s.errs.find((e) => e !== null) ?? null;
  if (err !== null)
    return (
      <Alert color="red" variant="light" title="The engine reported an error: its message, verbatim">
        <Text size="xs" ff="monospace" style={{ whiteSpace: "pre-wrap" }}>{err}</Text>
      </Alert>
    );
  if (s.busy || s.results.length === 0 || s.results.some((r) => r === null))
    return (
      <Group gap="sm" wrap="nowrap" align="center" data-cb-waiting="">
        <Loader size="xs" /><Text size="xs" c="dimmed">{what}</Text>
      </Group>
    );
  return null;
}

/** Three bars on one scale: calculated, required with the margin, bought. */
function AreaBars({ calc, req, bought }: { calc: number; req: number; bought: number }): JSX.Element {
  const W = 360, x0 = 112, x1 = 340;
  const top = Math.max(calc, req, bought) * 1.05;
  const w = (a: number) => ((a / top) * (x1 - x0)).toFixed(1);
  const rows: { y: number; label: string; v: number; fill: string }[] = [
    { y: 14, label: "calculated", v: calc, fill: "var(--mantine-color-dimmed)" },
    { y: 52, label: "required", v: req, fill: HUE_A },
    { y: 90, label: "bought", v: bought, fill: HUE_B },
  ];
  return (
    <svg viewBox={`0 0 ${W} 130`} style={{ display: "block", width: "100%", maxWidth: 560 }}
      role="img" aria-label={`Three areas: calculated ${fx(calc, 1)} square metres, required with the margin ${fx(req, 1)}, bought ${fx(bought, 1)}.`}>
      {rows.map((r) => (
        <g key={r.label}>
          <text x={x0 - 6} y={r.y + 18} textAnchor="end" fontSize={11} fill="var(--mantine-color-text)">{r.label}</text>
          <rect x={x0} y={r.y} width={w(r.v)} height={26} fill={r.fill} rx={2} />
          <text x={x0 + Number(w(r.v)) - 4} y={r.y + 18} textAnchor="end" fontSize={11} fontWeight={600}
            fill="var(--mantine-color-white)">
            {fx(r.v, 1)}
          </text>
        </g>
      ))}
      <text x={x0} y={126} fontSize={10} fill="var(--mantine-color-dimmed)">area, m2</text>
    </svg>
  );
}

export function CalculatedToBoughtTool(): JSX.Element {
  // ---- state ----------------------------------------------------------------
  const [margin, setMargin] = useState(0.1);
  const [stockIdx, setStockIdx] = useState<string>("all");
  const [uCoef, setUCoef] = useState(0.1);
  const [vmax, setVmax] = useState(3);
  const [mdOverride, setMdOverride] = useState<number | null>(null);
  const [frameStep, setFrameStep] = useState(100);

  const onlyLength = stockIdx === "all" ? null : CB_STOCK_LENGTHS[Number(stockIdx)] ?? null;

  // ---- the engine runs ------------------------------------------------------
  const main = useMethodRun(CB_WITNESS, exchangerOverrides(margin, onlyLength),
    JSON.stringify([margin, onlyLength]), "choupoSolve");
  const lengthSets = useMemo(
    () => CB_STOCK_LENGTHS.map((L) => exchangerOverrides(margin, L)), [margin]);
  const lengths = useMethodRunSweep(CB_WITNESS, lengthSets, `L${margin}`, "choupoSolve");
  const marginSets = useMemo(
    () => CB_MARGINS.map((m) => exchangerOverrides(m, onlyLength)), [onlyLength]);
  const margins = useMethodRunSweep(CB_WITNESS, marginSets, `M${onlyLength}`, "choupoSolve");
  const lineRun = useMethodRun(CB_LINE_WITNESS, lineOverrides(vmax), String(vmax), "choupoSolve");
  const compRun = useMethodRun(CB_COMPRESSOR_WITNESS, [], "", "choupoSolve");

  const hxEngine: EngineRun = {
    mode: "live", case: CB_WITNESS, busy: main.busy,
    responds: ["design margin", "stock tube lengths"], runKey: JSON.stringify([margin, onlyLength]),
  };
  const lenEngine: EngineRun = {
    mode: "live", case: CB_WITNESS, busy: lengths.busy, responds: ["design margin"], runKey: `L${margin}`,
  };
  const sweepEngine: EngineRun = {
    mode: "live", case: CB_WITNESS, busy: margins.busy, responds: ["stock tube lengths"], runKey: `M${onlyLength}`,
  };
  const lineEngine: EngineRun = {
    mode: "live", case: CB_LINE_WITNESS, busy: lineRun.busy, responds: ["velocity ceiling"], runKey: String(vmax),
  };
  const compEngine: EngineRun = { mode: "live", case: CB_COMPRESSOR_WITNESS, busy: compRun.busy };

  const hx = readExchanger(main.result);
  const lines = readLines(lineRun.result);
  const drv = readDriver(compRun.result);
  const md = mdOverride ?? drv?.margin ?? 1.1;
  const drvAt = drv ? driverAt(drv.powerShaft, md, frameStep) : null;
  const drvSource = useMemo(() => {
    const m = (compRun.log ?? "").match(/API recommends[^\n]*?\(Brown[^)]*\)/);
    return m ? m[0] : null;
  }, [compRun.log]);

  const points: MarginPoint[] = useMemo(() => {
    const out: MarginPoint[] = [];
    margins.results.forEach((r, i) => {
      const reading = readExchanger(r);
      if (reading) out.push({ margin: CB_MARGINS[i]!, reading });
    });
    return out;
  }, [margins.results]);
  const cover = coveringMargin(points, uCoef);
  const cost0 = points[0]?.reading.cost ?? null;
  const lenReadings = lengths.results.map((r) => readExchanger(r));
  const lenAll = lenReadings.every((r) => r !== null);
  const minArea = Math.min(...lenReadings.map((r) => r?.bought ?? Infinity));

  // ---- the benches ------------------------------------------------------------
  const benchExchanger = (
    <Box data-cb-card="exchanger">
      <OriginMark of={["engine", "assumption"]} run={hxEngine}
        note="the three areas, the tubes, the shell and the cost are the engine's (the condenser of hxBought01_margin_and_stock); the margin is set by the control" />
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "margin", label: "design margin m", min: 0, max: 0.3, step: 0.01 }}
          value={margin} onChange={setMargin} />
      </Box>
      <Box mt={8}><Waiting runs={[main]} what="The engine is designing the condenser at the set margin." /></Box>
      {hx && (
        <>
          <Figure caption={<>The condenser&apos;s three areas on one scale.  At a margin of {pct(hx.margin, 0)} the
            required area is {fx(hx.margined, 1)} m2 and the bought area {fx(hx.bought, 1)} m2, {pct(hx.surplus)} above
            the calculated {fx(hx.calculated, 1)} m2.</>}>
            <AreaBars calc={hx.calculated} req={hx.margined} bought={hx.bought} />
          </Figure>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>area calculated [m2]</Table.Td><Table.Td data-cb-calc="">{fx(hx.calculated, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>area required with the margin [m2]</Table.Td><Table.Td data-cb-margined="">{fx(hx.margined, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>area bought, installed [m2]</Table.Td><Table.Td data-cb-bought="">{fx(hx.bought, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>tubes</Table.Td><Table.Td>{fx(hx.nTubes, 0)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>tube length bought [m]</Table.Td><Table.Td>{fx(hx.tubeLength, 3)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>shell: calculated, then bought from the list [m]</Table.Td>
                <Table.Td>{fx(hx.shellCalculated, 3)}, then {fx(hx.shellBought, 2)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>purchased cost of the condenser [{hx.currency}]</Table.Td><Table.Td data-cb-cost="">{money(hx.cost)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
        </>
      )}
      <Text size="xs" c="dimmed" mt={6}>
        Case tutorials/steady/heat/{CB_WITNESS}, with the margin of its design block set by the control.  The reboiler of the
        same column is unchanged.  The stock lists are the case&apos;s own assumption.
      </Text>
    </Box>
  );

  const benchStock = (
    <Box data-cb-card="stock">
      <OriginMark of={["engine", "assumption"]} run={lenEngine}
        note="one engine run per stock length at the set margin; the lengths are the witness's own assumed list" />
      <Box mt={8}>
        <Text size="xs" c="dimmed" mb={4}>Stock on offer for the exchanger bench and the cost curve</Text>
        <SegmentedControl size="xs" fullWidth value={stockIdx} onChange={setStockIdx}
          aria-label="stock tube lengths"
          data={[{ value: "all", label: "all four" },
            ...CB_STOCK_LENGTHS.map((L, i) => ({ value: String(i), label: `${fx(L, 3)} m` }))]} />
      </Box>
      <Box mt={8}><SweepWaiting s={lengths} what="The engine is designing the condenser on each stock length." /></Box>
      {lenAll && (
        <PanTable>
          <Table.Thead>
            <Table.Tr><Table.Th>stock length [m]</Table.Th><Table.Th>tubes</Table.Th><Table.Th>area bought [m2]</Table.Th>
              <Table.Th>shell bought [m]</Table.Th><Table.Th>cost</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {lenReadings.map((r, i) => (
              <Table.Tr key={CB_STOCK_LENGTHS[i]} data-cb-length-row={CB_STOCK_LENGTHS[i]}
                style={r!.bought <= minArea * (1 + 1e-9) ? { fontWeight: 700 } : undefined}>
                <Table.Td>{fx(CB_STOCK_LENGTHS[i], 3)}</Table.Td><Table.Td>{fx(r!.nTubes, 0)}</Table.Td>
                <Table.Td>{fx(r!.bought, 2)}</Table.Td><Table.Td>{fx(r!.shellBought, 2)}</Table.Td>
                <Table.Td>{money(r!.cost)} {r!.currency}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      )}
      <Text size="xs" mt={6}>
        Bold: the length with the smallest installed area, the one the engine buys when all four are on offer.
        The margin is the one of the exchanger bench, {pct(margin, 0)}.
      </Text>
    </Box>
  );

  const benchCover = (
    <Box data-cb-card="uncertainty">
      <OriginMark of={["engine", "page", "assumption"]} run={sweepEngine}
        arithmetic="A_bought ≥ A_calc/(1 − u), on the engine's areas at each swept margin"
        note="the areas are the engine's, swept over the margin; the cover test is arithmetic on them" />
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "uCoef", label: "fall u of the overall coefficient to cover", min: 0, max: 0.3, step: 0.01 }}
          value={uCoef} onChange={setUCoef} />
      </Box>
      <Box mt={8}><SweepWaiting s={margins} what="The engine is sweeping the margin from 0 to 30 %." /></Box>
      {points.length > 0 && (
        <Text size="sm" mt={8} data-cb-cover="">
          For a coefficient {pct(uCoef, 0)} lower than calculated, the area must reach the calculated {fx(points[0]!.reading.calculated, 1)} m2
          divided by {fx(1 - uCoef, 2)}, that is {fx(points[0]!.reading.calculated / (1 - uCoef), 1)} m2.{" "}
          {cover
            ? <>The cheapest swept margin that covers it is {pct(cover.margin, 0)}, which buys{" "}
              {fx(cover.reading.bought, 1)} m2 for {money(cover.reading.cost)} {cover.reading.currency}.</>
            : <>No swept margin up to {pct(CB_MARGINS[CB_MARGINS.length - 1], 0)} covers it.</>}
        </Text>
      )}
    </Box>
  );

  const costPts: [number, number][] = points
    .filter((p) => p.reading.cost !== null && cost0 !== null)
    .map((p) => [p.margin, (p.reading.cost! / cost0! - 1) * 100]);
  const yMax = Math.max(1, ...costPts.map((p) => p[1])) * 1.1;
  const costSeries: CurveSeries[] = costPts.length > 1
    ? [{ name: "cost", pts: costPts, color: HUE_B, labelX: 0.12, labelDy: -10 }] : [];
  const benchCost = (
    <Box data-cb-card="cost">
      <OriginMark of={["engine", "page", "assumption"]} run={sweepEngine}
        arithmetic="extra cost = cost(m)/cost(0) − 1"
        note="the cost is the engine's purchased cost at each swept margin; the marker uses the fall u of the cover test" />
      <Box mt={8}><SweepWaiting s={margins} what="The engine is sweeping the margin from 0 to 30 %." /></Box>
      {costSeries.length > 0 && (
        <Figure caption={<>The condenser&apos;s purchased cost against the margin, as the percentage above the cost with none ({money(cost0)}{" "}
          {points[0]?.reading.currency}).  It rises in steps because the bought area does.
          {cover ? <> The dotted line marks the cheapest margin that covers a fall of {pct(uCoef, 0)}: {pct(cover.margin, 0)},
            at {fx((cover.reading.cost! / cost0! - 1) * 100, 1)} % above the cost with none.</> : <> No swept margin covers a fall of {pct(uCoef, 0)}.</>}</>}>
          <CurveChart series={costSeries} xMax={0.3} yMax={yMax} xLabel="margin on the duty" yLabel="extra cost over no margin, %"
            xTicks={[0, 0.1, 0.2, 0.3]} yTicks={niceTicks(0, yMax)}
            marks={cover ? [{ x: cover.margin, label: "covers u", color: "var(--mantine-color-dimmed)" }] : []}
            aria="Extra purchased cost of the condenser against the design margin, in percent over no margin." />
        </Figure>
      )}
    </Box>
  );

  const benchPipe = (
    <Box data-cb-card="pipe">
      <OriginMark of={["engine", "page", "assumption"]} run={lineEngine}
        arithmetic="d_min = d·√(v/v_max);  A_bought/A_min − 1 = v_max/v − 1"
        note="nominal size, bore and velocity are the engine's line list for line01_pumped_drum; the minimum bore is arithmetic on them; the ceiling is set by the control" />
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "vmax", label: "velocity ceiling of the liquid discharge window", unit: "m/s", min: 1.5, max: 4, step: 0.25 }}
          value={vmax} onChange={setVmax} />
      </Box>
      <Box mt={8}><Waiting runs={[lineRun]} what="The engine is sizing the lines at the set ceiling." /></Box>
      {lines.length > 0 && (
        <PanTable>
          <Table.Thead>
            <Table.Tr><Table.Th>line</Table.Th><Table.Th>service</Table.Th><Table.Th>bought: nominal size [in], schedule</Table.Th>
              <Table.Th>bore [mm]</Table.Th><Table.Th>velocity [m/s]</Table.Th><Table.Th>ceiling [m/s]</Table.Th>
              <Table.Th>smallest bore the ceiling allows [mm]</Table.Th><Table.Th>extra flow area</Table.Th><Table.Th>price of the line [USD]</Table.Th></Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {lines.map((l) => (
              <Table.Tr key={l.stream} data-cb-line={l.stream}>
                <Table.Td>{l.stream}</Table.Td><Table.Td>{l.service}</Table.Td>
                <Table.Td>{fx(l.nps, 2)}, {fx(l.schedule, 0)}</Table.Td><Table.Td>{fx(l.bore * 1000, 1)}</Table.Td>
                <Table.Td>{fx(l.velocity, 2)}</Table.Td><Table.Td>{fx(l.velocityMax, 2)}</Table.Td>
                <Table.Td>{l.fixedCeiling ? fx(l.boreMin * 1000, 1) : "other rule"}</Table.Td><Table.Td>{l.fixedCeiling ? pct(l.areaMargin) : "other rule"}</Table.Td><Table.Td>{l.cost === null ? "not costed" : money(l.cost)}</Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </PanTable>
      )}
      <Text size="xs" c="dimmed" mt={6}>
        Case tutorials/plant/{CB_LINE_WITNESS}, with the ceiling of its liquid-discharge window set by the control.
        The case declares a price for the 4 in line only; any other size is listed as not costed in the engine&apos;s line list.
        The ceiling of the suction line rises with the bore, so its smallest bore does not follow from this relation and is not computed.
      </Text>
    </Box>
  );

  const benchDriver = (
    <Box data-cb-card="driver">
      <OriginMark of={["engine", "page", "assumption"]} run={compEngine}
        arithmetic="P_rated = m_d·P_shaft;  P_frame = s·⌈P_rated/s⌉"
        note="the shaft power and the engine's own rating are compressor03_staged_design's; the rating at the set margin and the frame ladder are arithmetic on them" />
      <Box mt={8} style={KNOB_GRID}>
        <KnobSlider knob={{ id: "md", label: "driver margin (factor on the shaft power)", min: 1, max: 1.5, step: 0.01 }}
          value={Math.round(md * 100) / 100} onChange={(v) => setMdOverride(v)} />
        <KnobSlider knob={{ id: "frame", label: "assumed frame ladder: step between rungs", unit: "kW", min: 10, max: 500, step: 10 }}
          value={frameStep} onChange={setFrameStep} />
      </Box>
      <Box mt={8}><Waiting runs={[compRun]} what="The engine is sizing the compressor." /></Box>
      {drv && drvAt && (
        <>
          <PanTable>
            <Table.Thead>
              <Table.Tr><Table.Th>kW</Table.Th><Table.Th>value</Table.Th></Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>shaft power the machine needs (engine)</Table.Td><Table.Td data-cb-shaft="">{fx(drv.powerShaft, 1)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>driver rating at the engine&apos;s margin {fx(drv.margin, 2)} (engine)</Table.Td><Table.Td data-cb-engine-rating="">{fx(drv.rating, 1)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>driver rating at the set margin {fx(md, 2)} (arithmetic)</Table.Td><Table.Td data-cb-rating="">{fx(drvAt.rating, 1)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>frame bought from the assumed ladder (arithmetic)</Table.Td><Table.Td data-cb-frame="">{fx(drvAt.bought, 0)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>frame over the shaft power</Table.Td><Table.Td>{pct(drvAt.surplus)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </PanTable>
          <Text size="xs" mt={6} data-cb-driver-source="">
            The engine&apos;s note on its margin, from the run&apos;s log: {drvSource ? `“${drvSource}”` : "—"}
          </Text>
        </>
      )}
      <Text size="xs" c="dimmed" mt={6}>
        Case tutorials/steady/rotating/{CB_COMPRESSOR_WITNESS}, unchanged.  The engine carries no motor frame list and prices
        no driver, so the ladder is an assumption and no cost is shown.
      </Text>
    </Box>
  );

  // ---- worked examples (numbers read from the runs) ------------------------------
  const lenBought = lenAll
    ? lenReadings.reduce((a, r) => (r!.bought < a!.bought * (1 - 1e-9) ? r : a), lenReadings[0])!
    : null;
  const lenBoughtL = lenAll && lenBought ? CB_STOCK_LENGTHS[lenReadings.indexOf(lenBought)]! : null;
  const lenWorst = lenAll ? lenReadings.reduce((a, r) => (r!.bought > a!.bought ? r : a), lenReadings[0])! : null;

  const example1 = (
    <Example n={1} title="Calculated, required and bought area of the condenser">
      <Group gap={6} wrap="wrap">
        <OriginMark of="engine" run={hxEngine} />
        <OriginMark of="page" arithmetic="A_req = (1 + m)·A_calc;  surplus = A_bought/A_calc − 1;  rounding = A_bought/A_req − 1" />
      </Group>
      {!hx ? PENDING : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            A_req = (1 + {fx(hx.margin, 2)}) × {fx(hx.calculated, 2)} m2 = {fx((1 + hx.margin) * hx.calculated, 2)} m2 (the engine prints {fx(hx.margined, 2)} m2);
            {" "}A_bought = {fx(hx.bought, 2)} m2 on {fx(hx.nTubes, 0)} tubes of {fx(hx.tubeLength, 3)} m;
            {" "}A_bought/A_calc − 1 = {pct(hx.surplus, 2)}, of which the margin is {pct(hx.margin, 1)} and the rounding {pct(hx.bought / hx.margined - 1, 2)} over the required area
          </Text>
          <Text size="sm">
            The bought area exceeds the required one by whole tubes and a stock length.
            {hx.delivered !== null && <> The bought bundle delivers {fx(hx.delivered, 4)} times the duty at its own coefficient,
              against the {fx(1 + hx.margin, 2)} the margin asked: the delivered duty is the quantity the engine holds at or above the target, and it differs
              from the area ratio because the coefficient of the bought bundle differs from that of the calculated one.</>}
          </Text>
        </>
      )}
    </Example>
  );

  const example2 = (
    <Example n={2} title="Tube length and shell from the stock">
      <Group gap={6} wrap="wrap">
        <OriginMark of="engine" run={lenEngine} />
        <OriginMark of="page" arithmetic="shell surplus = D_bought/D_bundle − 1" />
      </Group>
      {!(lenAll && lenBought && lenWorst && lenBoughtL !== null) ? PENDING : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            smallest installed area: {fx(lenBought.bought, 2)} m2 on {fx(lenBoughtL, 3)} m with {fx(lenBought.nTubes, 0)} tubes;
            {" "}largest: {fx(lenWorst.bought, 2)} m2, {pct(lenWorst.bought / lenBought.bought - 1, 2)} more;
            {" "}shell: {fx(lenBought.shellCalculated, 3)} m needed, {fx(lenBought.shellBought, 2)} m bought
            {lenBought.shellBought !== null && <> ({pct(lenBought.shellBought / lenBought.shellCalculated - 1, 1)} larger)</>}
          </Text>
          <Text size="sm">
            At the set margin of {pct(margin, 0)} the engine buys the {fx(lenBoughtL, 3)} m length, the one with the smallest
            installed area.  Cost and shell follow in the table of the stock bench.
          </Text>
        </>
      )}
    </Example>
  );

  const hx0 = points[0]?.reading ?? null;
  const example3 = (
    <Example n={3} title="Fall of the overall coefficient covered by the bought bundle">
      <Group gap={6} wrap="wrap">
        <OriginMark of="engine" run={hxEngine} />
        <OriginMark of="page" arithmetic="u_max = 1 − |Q|/(U·F·ΔT_lm·A_bought) (the bundle's own U);  u_max = 1 − A_calc/A_bought (U of the calculated bundle held)" />
      </Group>
      {!hx ? PENDING : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            u_max (the bought bundle&apos;s own U, delivered/duty = {fx(hx.delivered, 4)}) = {pct(toleratedFall(hx), 2)};
            {" "}u_max (U of the calculated bundle held) = 1 − {fx(hx.calculated, 2)}/{fx(hx.bought, 2)} = {pct(toleratedFallHeldU(hx), 2)}
          </Text>
          <Text size="sm">
            At a margin of {pct(hx.margin, 0)} the bought bundle serves the duty if the coefficient falls by up to {pct(toleratedFall(hx), 1)} by the
            bundle&apos;s own coefficient, {pct(toleratedFallHeldU(hx), 1)} if the coefficient of the calculated bundle is held.  The two differ because the
            coefficient moves with the tube count; the first uses the engine&apos;s numbers for the bundle that is bought.
          </Text>
        </>
      )}
    </Example>
  );

  const example4 = (
    <Example n={4} title="Cost of the margin that covers the named fall">
      <Group gap={6} wrap="wrap">
        <OriginMark of="engine" run={sweepEngine} />
        <OriginMark of="page" arithmetic="cost(m)/cost(0) − 1;  extra cost per unit of margin" />
      </Group>
      {!(hx0 && cover && cost0 !== null && cover.reading.cost !== null) ? (
        points.length === 0 ? PENDING : (
          <Text size="sm">No swept margin up to {pct(CB_MARGINS[CB_MARGINS.length - 1], 0)} covers a fall of {pct(uCoef, 0)}.</Text>
        )
      ) : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            u = {pct(uCoef, 0)}: A_calc/(1 − u) = {fx(hx0.calculated / (1 - uCoef), 2)} m2;
            {" "}cheapest swept margin that reaches it = {pct(cover.margin, 0)}, A_bought = {fx(cover.reading.bought, 2)} m2;
            {" "}cost {money(cover.reading.cost)} against {money(cost0)} {hx0.currency} with none: {pct(cover.reading.cost / cost0 - 1, 2)} more
          </Text>
          <Text size="sm">
            The statement of the margin: {pct(cover.reading.bought / hx0.calculated - 1, 1)} extra area over the calculated one, for a fall of {pct(uCoef, 0)} in the overall coefficient,
            at {pct(cover.reading.cost / cost0 - 1, 1)} more on the purchased cost of the condenser.
          </Text>
        </>
      )}
    </Example>
  );

  const fixed = lines.filter((l) => l.fixedCeiling);
  const widest = fixed.length > 0 ? fixed.reduce((a, l) => (l.areaMargin > a.areaMargin ? l : a), fixed[0]!) : null;
  const example5 = (
    <Example n={5} title="Smallest bore and flow area surplus of the bought line">
      <Group gap={6} wrap="wrap">
        <OriginMark of="engine" run={lineEngine} />
        <OriginMark of="page" arithmetic="d_min = d·√(v/v_max);  A_bought/A_min − 1 = v_max/v − 1" />
      </Group>
      {!widest ? PENDING : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            line {widest.stream} ({widest.service}): d = {fx(widest.bore * 1000, 1)} mm, v = {fx(widest.velocity, 2)} m/s, v_max = {fx(widest.velocityMax, 2)} m/s;
            {" "}d_min = {fx(widest.bore * 1000, 1)} × √({fx(widest.velocity, 2)}/{fx(widest.velocityMax, 2)}) = {fx(minimumBore(widest.bore, widest.velocity, widest.velocityMax) * 1000, 1)} mm;
            {" "}A_bought/A_min − 1 = {fx(widest.velocityMax, 2)}/{fx(widest.velocity, 2)} − 1 = {pct(widest.areaMargin, 1)}
          </Text>
          <Text size="sm">
            Of the lines with a fixed ceiling, the one shown has the largest surplus of flow area at the set ceiling: the next nominal size above the minimum bore
            adds {pct(widest.areaMargin, 1)} of flow area, which lowers the velocity to {fx(widest.velocity, 2)} m/s.
          </Text>
        </>
      )}
    </Example>
  );

  const example6 = (
    <Example n={6} title="Driver rating and frame">
      <Group gap={6} wrap="wrap">
        <OriginMark of="engine" run={compEngine} />
        <OriginMark of="page" arithmetic="P_rated = m_d·P_shaft;  P_frame = s·⌈P_rated/s⌉" />
      </Group>
      {!(drv && drvAt) ? PENDING : (
        <>
          <Text {...MONO} data-example-arithmetic="">
            P_rated = {fx(md, 2)} × {fx(drv.powerShaft, 1)} kW = {fx(drvAt.rating, 1)} kW (the engine prints {fx(drv.rating, 1)} kW at its margin {fx(drv.margin, 2)});
            {" "}P_frame = {fx(frameStep, 0)} × ⌈{fx(drvAt.rating / frameStep, 3)}⌉ = {fx(drvAt.bought, 0)} kW;
            {" "}surplus over the shaft power = {pct(drvAt.surplus, 1)}
          </Text>
          <Text size="sm">
            The surplus of the frame over the shaft power is the margin, {pct(md - 1, 0)}, plus the rounding of the ladder of {fx(frameStep, 0)} kW steps.
          </Text>
        </>
      )}
    </Example>
  );

  // ---- the chapter: one section per quantity or method, titled by it -------------
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const titleOf = (n: number): string => CB_STEPS.find((s) => s.n === n)!.title;
  const blocks: LessonBlock[] = [
    { id: "area", title: titleOf(1), pieces: [bench(benchExchanger), { kind: "step", n: 1 }, bench(example1)] },
    { id: "stock", title: titleOf(2), pieces: [{ kind: "step", n: 2 }, bench(benchStock), bench(example2)] },
    { id: "margin", title: titleOf(3),
      pieces: [{ kind: "step", n: 3 }, bench(benchCover), bench(example3), bench(benchCost), bench(example4)] },
    { id: "pipe", title: titleOf(4), pieces: [{ kind: "step", n: 4 }, bench(benchPipe), bench(example5)] },
    { id: "driver", title: titleOf(5), pieces: [{ kind: "step", n: 5 }, bench(benchDriver), bench(example6)] },
  ];

  const doc: LessonDoc = {
    form: "handbook",
    title: "From the calculated to the bought: margin, stock and rating",
    question: CB_OPENING,
    openingNumber: (
      <Group gap={8} wrap="wrap" align="center" data-opening-number="">
        <Text size="sm">
          {hx
            ? <>The condenser of the figure, at a margin of {pct(hx.margin, 0)}: calculated {fx(hx.calculated, 1)} m2, bought {fx(hx.bought, 1)} m2,
              {" "}{pct(hx.surplus)} above the calculated area.</>
            : <>The areas of the condenser of the figure are read from the engine&apos;s run and appear when it has finished.</>}
        </Text>
        <OriginMark of="engine" run={hxEngine} />
      </Group>
    ),
    steps: CB_STEPS, quiz: CB_QUIZ, limits: CB_LIMITS,
    blocks,
  };
  return <LessonDocument tool="calculated-to-bought" doc={doc} />;
}
