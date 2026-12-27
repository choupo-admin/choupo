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
  ChemicalCompetitionTool -- the chapter "How chemical companies compete"
  (tool id `chemical-competition`; BACKLOG C1000 slices K1-K3: steps 1-14, the cards of steps 7-14 in ChemicalCompetitionCards.tsx), in the
  handbook form (lessonDocument.tsx).

  The costs are rows of recorded native runs (chemicalCompetitionTable.json);
  the NPV of producer C at the market price is a LIVE engine run of the case
  with the product price replaced (useMethodRun).  The curve, the margins, the
  marginal producer and the operating rate are the page's arithmetic in
  chemicalCompetitionFacts.ts, marked as such.  The eight producers are a
  declared teaching construction (rule M-4).
\*---------------------------------------------------------------------------*/

import { useState } from "react";
import { Box, Slider, Switch, Table, Text, Title } from "@mantine/core";

import { LessonDocument, type LessonBlock, type LessonDoc, type Piece } from "./lessonDocument.js";
import { OriginMark } from "./origin.js";
import { Plot, PLOT_COLORS, darkLayout } from "../plotting/plotly.js";
import { useMethodRun, type DictOverride, type MethodRunState } from "../../case/methodRun.js";
import { COMPETITION_LIMITS, COMPETITION_OPENING, COMPETITION_STEPS } from "./chemicalCompetitionLesson.js";
import { COMPETITION_QUIZ } from "./chemicalCompetitionQuiz.js";
import {
  BASE_ID, CC_CASE_PATH, CC_WITNESS, DEMAND_KNOB, LUMP_ID, MARKET, PRODUCERS, PUBLIC_PRICE, VERDICT_TEXT,
  cashMinusVariable, goldenRow, industry, lumpOverRest, marginal, marketPrice, operatingRate, producerById,
  recordedRun, runPrice, shortRunFloor, standing, sourceOf, sweepRate, totalCapacity, verdictCounts, verdict,
  type Placed,
  DUTY_KNOB, DEMAND1_KNOB, DEMAND2_KNOB, FREIGHT_KNOB, HYDROGEN_KNOB, MIN_PAID_KNOB, RATE_KNOB, RATE_BASE_HYDROGEN, RATE_PRICES, INDEXED_HYDROGENS, INDEXED_SHARES,
  costBuild, economicsOverrides, rateOverride, indexedPrice,
} from "./chemicalCompetitionFacts.js";
import { Problems, Step7, Step8, Step9, Step10, Step11, Step12, Step13, Step14, type CardsCtx } from "./ChemicalCompetitionCards.js";

export const COMPETITION_THEORY_LABEL = "sec:chemical-competition";

const sig = (v: number | null | undefined, n = 4): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "\u2014";
const eur = (v: number | null | undefined): string => (typeof v === "number" ? v.toFixed(4) : "\u2014");
const mEur = (v: number | null | undefined): string => (typeof v === "number" ? sig(v / 1e6, 4) : "\u2014");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const RECORDED = { mode: "recorded" as const, case: CC_CASE_PATH, commit: "native runs, recorded" };

const recMark = (note: string): JSX.Element => <OriginMark of="engine" run={RECORDED} note={note} />;
const pageMark = (what: string): JSX.Element => (
  <OriginMark of="page" arithmetic={what} note="a sum, quotient or difference of engine rows" />
);
function Frame({ id, title, children }: { id: string; title: string; children: React.ReactNode }): JSX.Element {
  return <Box p="xs" style={CARD} data-card={id}><Title order={5}>{title}</Title>{children}</Box>;
}

/** The product-price override of a live run: the first `price` of constant/economics is the product. */
export const priceOverride = (price: number): DictOverride[] => [
  { file: "constant/economics", key: "price", value: runPrice(price), occurrence: 1 },
];

/** Chart 1 as data: steps of width = production and height = cash cost, outlines at the direct variable cost and the full cost,
 *  the demand line and the price lines.  Exported so a test reads the price the figure shows. */
export function curveFigure(ind: readonly Placed[], demand: number, showPublic: boolean) {
  const m = marginal(ind, demand);
  const price = m === "short" ? null : m.cash;
  const x = ind.map((p) => (p.from + p.to) / 2), w = ind.map((p) => p.capacity_kt);
  const runs = (p: Placed): boolean => p.from < demand;
  const outline = (name: string, y: number[], color: string, dash?: string) => ({
    x, y, width: w, type: "bar" as const, name, marker: { color: "transparent", line: { color, width: 1.5 } },
    hovertemplate: `%{text}: ${name} %{y:.4f} EUR/kg<extra></extra>`, text: ind.map((p) => p.id), textposition: "none" as const, ...(dash ? {} : {}),
  });
  const data = [
    { x, y: ind.map((p) => p.cash), width: w, type: "bar" as const, name: "cash cost", text: ind.map((p) => p.id), textposition: "outside" as const,
      marker: { color: ind.map((p) => (runs(p) ? PLOT_COLORS.accent : PLOT_COLORS.axis)) },
      hovertemplate: "%{text}: cash cost %{y:.4f} EUR/kg<extra></extra>" },
    outline("direct variable cost (short-run floor)", ind.map((p) => p.variable), PLOT_COLORS.accent2),
    outline("full cost", ind.map((p) => p.full), PLOT_COLORS.warm),
  ];
  const line = (o: Record<string, unknown>) => ({ type: "line" as const, ...o });
  const shapes = [
    line({ x0: demand, x1: demand, y0: 0, y1: 1, yref: "paper", line: { color: PLOT_COLORS.warm2, width: 2 } }),
    ...(price !== null ? [line({ x0: 0, x1: 1, xref: "paper", y0: price, y1: price, line: { color: PLOT_COLORS.series[4], width: 2 } })] : []),
    ...(showPublic ? [line({ x0: 0, x1: 1, xref: "paper", y0: PUBLIC_PRICE, y1: PUBLIC_PRICE, line: { color: PLOT_COLORS.series[5], width: 2, dash: "dash" } })] : []),
  ];
  return { data, shapes, price, marginalId: m === "short" ? null : m.id };
}

function CurveChart({ demand, showPublic }: { demand: number; showPublic: boolean }): JSX.Element {
  const ind = industry(true);
  const fig = curveFigure(ind, demand, showPublic);
  return (
    <Box style={{ minWidth: 0, height: 340 }} data-chart={showPublic ? "curve-public" : "curve"} data-price={fig.price ?? ""}>
      <Plot data={fig.data as never} layout={{
        ...darkLayout, barmode: "overlay", margin: { l: 60, r: 20, t: 20, b: 50 }, shapes: fig.shapes as never,
        xaxis: { ...darkLayout.xaxis, title: { text: "running sum of the annual productions, kt/yr" }, range: [0, totalCapacity(ind) * 1.02] },
        yaxis: { ...darkLayout.yaxis, title: { text: "EUR per kg of ammonia" }, rangemode: "tozero" },
        legend: { ...darkLayout.legend, orientation: "h", y: -0.25 },
      }} useResizeHandler style={{ width: "100%", height: "100%" }} />
    </Box>
  );
}

interface Ctx extends CardsCtx {
  demand: number; setDemand: (d: number) => void; lump: boolean; setLump: (b: boolean) => void;
  runAll: MethodRunState; runBefore: MethodRunState; runHigh: MethodRunState;
}

function DemandKnob({ ctx }: { ctx: Ctx }): JSX.Element {
  return (
    <Box mt="xs">
      <Text size="sm">Demand of the market: {ctx.demand} kt/yr</Text>
      <Slider min={DEMAND_KNOB.min} max={DEMAND_KNOB.max} step={DEMAND_KNOB.step} value={ctx.demand}
        onChange={ctx.setDemand} data-knob={DEMAND_KNOB.id} />
      <OriginMark of="assumption" note="the demand is the reader's input" />
    </Box>
  );
}

// ---- step 1 ----------------------------------------------------------------------------------
function Step1(): JSX.Element {
  return (
    <Frame id="step1" title="Eight producers of one product">
      {recMark("eight native runs of the shipped case under two scalar overrides")}
      <OriginMark of="reference" note="each hydrogen cost is a figure of the case's own provenance; the sentence is copied from it" />
      <Text size="sm" fw={600} mt="xs" data-construction="declared">
        A teaching construction: one plant model, eight sets of a hydrogen cost and a scale; no company stands behind any producer.
      </Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="producers">
          <Table.Thead><Table.Tr>
            <Table.Th>producer</Table.Th><Table.Th>hydrogen, EUR/kg</Table.Th><Table.Th>scale</Table.Th><Table.Th>production, kt/yr</Table.Th>
            <Table.Th>source of the hydrogen cost, as the case's provenance gives it</Table.Th>
          </Table.Tr></Table.Thead>
          <Table.Tbody>{PRODUCERS.map((p) => {
            const s = sourceOf(p);
            return (
              <Table.Tr key={p.id} data-producer={p.id}>
                <Table.Td>{p.id}</Table.Td><Table.Td>{sig(p.hydrogen)}</Table.Td><Table.Td>{sig(p.scale)}</Table.Td>
                <Table.Td>{sig(p.capacity_kt, 5)}</Table.Td>
                <Table.Td>ACER 2025, {s.page}: {s.phrase}</Table.Td>
              </Table.Tr>
            );
          })}</Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4}>Producer {BASE_ID} is the case as shipped.  Producer {LUMP_ID} is four times its scale and is unreal as one train; it stands for a lump of capacity.</Text>
    </Frame>
  );
}

// ---- step 2 ----------------------------------------------------------------------------------
function Step2(): JSX.Element {
  const c = producerById(BASE_ID), b = costBuild(c);
  return (
    <Frame id="step2" title={`Three costs of producer ${BASE_ID}`}>
      {recMark(`producer ${BASE_ID}: the stored results of the case`)}{pageMark("the sum of the bills and the factors of the costing method, beside the rows of the run")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="three-costs">
          <Table.Thead><Table.Tr><Table.Th>cost</Table.Th><Table.Th>EUR/kg</Table.Th><Table.Th>question it answers</Table.Th><Table.Th>row</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr data-cost="variable"><Table.Td>direct variable cost (short-run floor)</Table.Td><Table.Td>{eur(c.variable)}</Table.Td>
              <Table.Td>below it the plant is better closed</Table.Td><Table.Td>engine: directVariableCostPerKg</Table.Td></Table.Tr>
            <Table.Tr data-cost="cash"><Table.Td>cash cost</Table.Td><Table.Td>{eur(c.cash)}</Table.Td>
              <Table.Td>below it the plant loses cash every year (the medium-term price)</Table.Td><Table.Td>engine: productionCostPerKg</Table.Td></Table.Tr>
            <Table.Tr data-cost="full"><Table.Td>full cost</Table.Td><Table.Td>{eur(c.full)}</Table.Td>
              <Table.Td>below it nobody builds the plant</Table.Td><Table.Td>engine: breakEven_price_ProductNH3</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt="xs">From the bills to the cash cost.  The run prints the three totals; the other column adds them up by hand from its yearly bills and its production of {sig(c.run.annualProductMass / 1e6, 4)} kt per year.</Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="cost-build">
          <Table.Thead><Table.Tr><Table.Th>per kilogram of ammonia</Table.Th><Table.Th>by hand, EUR/kg</Table.Th><Table.Th>printed by the run, EUR/kg</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            {b.bills.map((x) => <Table.Tr key={x.label}><Table.Td>{x.label}</Table.Td><Table.Td>{eur(x.perKg)}</Table.Td><Table.Td /></Table.Tr>)}
            <Table.Tr data-build="bills"><Table.Td>the bills together</Table.Td><Table.Td>{eur(b.billsByHand)}</Table.Td><Table.Td>{eur(b.bills_run)}</Table.Td></Table.Tr>
            <Table.Tr data-build="variable"><Table.Td>the bills with the general expenses, x 1.23</Table.Td><Table.Td>{eur(b.variableByHand)}</Table.Td><Table.Td>{eur(b.variable_run)}</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>labor and its overheads, 2.73 x labor</Table.Td><Table.Td>{eur(b.labor)}</Table.Td><Table.Td /></Table.Tr>
            <Table.Tr><Table.Td>maintenance, insurance and the like, 0.18 x fixed capital</Table.Td><Table.Td>{eur(b.capitalShare)}</Table.Td><Table.Td /></Table.Tr>
            <Table.Tr data-build="cash"><Table.Td>cash cost</Table.Td><Table.Td>{eur(b.cashByHand)}</Table.Td><Table.Td>{eur(b.cash_run)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt="xs" data-rest={eur(cashMinusVariable(c))}>
        The part of the cash cost that is not the direct cost is {eur(cashMinusVariable(c))} EUR/kg (page difference); it is not the appraisal's fixed cost.
      </Text>
    </Frame>
  );
}

// ---- step 3 ----------------------------------------------------------------------------------
function Step3({ ctx }: { ctx: Ctx }): JSX.Element {
  const ind = industry(true);
  const m = marginal(ind, ctx.demand);
  const price = marketPrice(ind, ctx.demand);
  return (
    <Frame id="step3" title="The cost curve and the marginal producer">
      {recMark("the costs of the eight runs")}{pageMark("sorting by cash cost, the running sum of the productions and the first producer that reaches the demand")}
      <DemandKnob ctx={ctx} />
      <CurveChart demand={ctx.demand} showPublic={false} />
      <Text size="sm" data-marginal={m === "short" ? "short" : m.id} data-market-price={price ?? ""}>
        {m === "short"
          ? "The demand exceeds the production of the industry: no producer on the curve can supply it."
          : `The vertical line is the demand and the horizontal line the price.  The marginal producer is ${m.id}; the medium-term price of the constructed market is its cash cost, ${eur(price)} EUR/kg; its direct variable cost, the short-run floor, is ${eur(shortRunFloor(ind, ctx.demand))} EUR/kg.`}
      </Text>
    </Frame>
  );
}

// ---- step 4 ----------------------------------------------------------------------------------
function LiveNpv({ run, price, label }: { run: MethodRunState; price: number | null; label: string }): JSX.Element {
  const eco = run.result?.economics ?? null;
  const rec = price === null ? null : recordedRun(price);
  return (
    <Table.Tr data-live={label}>
      <Table.Td>{label}</Table.Td><Table.Td>{price === null ? "\u2014" : eur(runPrice(price))}</Table.Td>
      <Table.Td>{run.busy ? "running" : eco ? mEur(eco.NPV) : run.err ? "run failed" : "\u2014"}</Table.Td>
      <Table.Td>{rec ? mEur(rec.NPV) : "\u2014"}</Table.Td>
    </Table.Tr>
  );
}

function Step4({ ctx }: { ctx: Ctx }): JSX.Element {
  const ind = industry(true);
  const price = marketPrice(ind, ctx.demand);
  const rows = price === null ? [] : standing(ind, ctx.demand, price);
  const c = producerById(BASE_ID);
  return (
    <Frame id="step4" title="Who earns and who closes at the price of step 3">
      {recMark("the costs of the eight runs")}{pageMark("margins: the price less the cash cost and less the full cost")}
      <DemandKnob ctx={ctx} />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="standing">
          <Table.Thead><Table.Tr><Table.Th>producer</Table.Th><Table.Th>share of its production used</Table.Th><Table.Th>margin over cash cost, EUR/kg</Table.Th>
            <Table.Th>margin over full cost, EUR/kg</Table.Th><Table.Th>state</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((r) => (
            <Table.Tr key={r.producer.id} data-standing={r.producer.id}>
              <Table.Td>{r.producer.id}</Table.Td><Table.Td>{sig(r.share, 3)}</Table.Td>
              {r.verdict === "out"
                ? <><Table.Td colSpan={2}>—</Table.Td><Table.Td>closed: beyond the demand line</Table.Td></>
                : <><Table.Td>{sig(r.marginCash, 3)}</Table.Td><Table.Td>{sig(r.marginFull, 3)}</Table.Td><Table.Td>{VERDICT_TEXT[r.verdict]}</Table.Td></>}
            </Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4}>The state is the page's model: idling, mothballing and closure differ, and a closure also depends on the recovery that is expected.</Text>
      <Box mt="xs" data-card="live-c">
        <OriginMark of="engine" run={{ mode: "live", case: CC_WITNESS, busy: ctx.runAll.busy, responds: ["demand"] }}
          note={`the case of producer ${c.id} with its product price replaced by the price of step 3`} />
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="live-npv">
            <Table.Thead><Table.Tr><Table.Th>run</Table.Th><Table.Th>product price, EUR/kg</Table.Th>
              <Table.Th>NPV if this price held for the plant's life, M EUR (live)</Table.Th><Table.Th>recorded run, M EUR</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody><LiveNpv run={ctx.runAll} price={price} label={`producer ${c.id} at the market price`} /></Table.Tbody>
          </Table>
        </Box>
        <Text size="xs" c="dimmed">The full cost of producer {c.id} is {eur(c.full)} EUR/kg: at a price below it the net present value is negative, which is why a plant that covers its cash cost can still not repay its capital.</Text>
      </Box>
    </Frame>
  );
}

// ---- step 5 ----------------------------------------------------------------------------------
function Step5({ ctx }: { ctx: Ctx }): JSX.Element {
  const ind = industry(true);
  const counts = verdictCounts(ind, PUBLIC_PRICE);
  const c = producerById(BASE_ID);
  return (
    <Frame id="step5" title="The public price against the eight producers">
      {recMark("the costs of the eight runs and the case's declared product price")}
      <OriginMark of="reference" note={`${MARKET.origin}: ${MARKET.unitValue}`} />
      {pageMark("the state of each producer at the public price")}
      <DemandKnob ctx={ctx} />
      <CurveChart demand={ctx.demand} showPublic />
      <Text size="sm" data-public-price={PUBLIC_PRICE}>
        Public price: {sig(PUBLIC_PRICE, 3)} EUR/kg (dashed line); {MARKET.low}; {MARKET.high}.  It is an import customs value, not a price at the gate.
      </Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="public">
          <Table.Thead><Table.Tr><Table.Th>producer</Table.Th><Table.Th>direct variable cost</Table.Th><Table.Th>cash cost</Table.Th><Table.Th>full cost</Table.Th><Table.Th>at the public price</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{PRODUCERS.map((p) => (
            <Table.Tr key={p.id} data-public={p.id}><Table.Td>{p.id}</Table.Td><Table.Td>{eur(p.variable)}</Table.Td><Table.Td>{eur(p.cash)}</Table.Td><Table.Td>{eur(p.full)}</Table.Td>
              <Table.Td>{VERDICT_TEXT[verdict(p, PUBLIC_PRICE)]}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt="xs" data-finding={counts.earns}>
        Of the eight constructed producers, {counts.earns} earn the cost of capital at the public price, {counts.cashOnly} cover their cash cost only,
        {" "}{counts.cashLoss} run at a cash loss and {counts.stops} stop.  The reading is about the construction: the public price is a customs value set by
        producers that make their hydrogen from gas, these eight buy hydrogen at its full cost, and the net present value of the case includes the tax credit of the group on losses.
      </Text>
      <Text size="sm" data-h2-breakeven={sig(c.run.breakEven_price_H2Feed)}>
        Break-even hydrogen price of producer {c.id} at the declared product price (engine row): {sig(c.run.breakEven_price_H2Feed, 4)} EUR/kg.
      </Text>
    </Frame>
  );
}

// ---- step 6 ----------------------------------------------------------------------------------
function Step6({ ctx }: { ctx: Ctx }): JSX.Element {
  const before = industry(false), after = industry(true);
  const side = (ind: Placed[]) => {
    const m = marginal(ind, ctx.demand);
    return { m, price: m === "short" ? null : m.cash, rate: operatingRate(ind, ctx.demand) };
  };
  const b = side(before), a = side(after);
  const cashC = producerById(BASE_ID).cash;
  const sel = ctx.lump ? after : before;
  const cur = ctx.lump ? a : b;
  const curve = (ind: Placed[]) => sweepRate(ind);
  const traces = [
    { ind: before, name: "price, before B starts", color: PLOT_COLORS.warm, dash: "solid" },
    { ind: after, name: "price, after B starts", color: PLOT_COLORS.accent, dash: "solid" },
  ].flatMap((t) => [{ x: curve(t.ind).map((p) => p.rate), y: curve(t.ind).map((p) => p.price), type: "scatter" as const, mode: "lines" as const, name: t.name,
    line: { color: t.color, shape: "hv" as const }, hovertemplate: `${t.name}: %{y:.4f} EUR/kg<extra></extra>` },
    { x: curve(t.ind).map((p) => p.rate), y: curve(t.ind).map((p) => p.marginC), type: "scatter" as const, mode: "lines" as const,
      name: t.name.replace("price", `margin of ${BASE_ID}`), line: { color: t.color, dash: "dot" as const, shape: "hv" as const },
      hovertemplate: `${t.name.replace("price", "margin of " + BASE_ID)}: %{y:.4f} EUR/kg<extra></extra>` }]);
  const kg = producerById(BASE_ID).annualKg;
  const yearMargin = (price: number | null): string => (price === null ? "\u2014" : mEur((price - cashC) * kg));
  const high = runPrice(0.692);
  return (
    <Frame id="step6" title={`Producer ${LUMP_ID} starts: a lump of capacity`}>
      {recMark("the costs of the eight runs")}{pageMark("the marginal producer, the market price and the operating rate before and after the lump")}
      <DemandKnob ctx={ctx} />
      <Switch label={`Producer ${LUMP_ID} starts`} checked={ctx.lump} onChange={(e) => ctx.setLump(e.currentTarget.checked)} mt="xs" data-toggle="lump" />
      <Text size="xs" c="dimmed">Producer {LUMP_ID} adds {sig(lumpOverRest(), 3)} times the production of the other seven together (page quotient).</Text>
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="lump">
          <Table.Thead><Table.Tr><Table.Th></Table.Th><Table.Th>before</Table.Th><Table.Th>after</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr data-lump="marginal"><Table.Td>marginal producer</Table.Td>
              <Table.Td>{b.m === "short" ? "short of capacity" : b.m.id}</Table.Td><Table.Td>{a.m === "short" ? "short of capacity" : a.m.id}</Table.Td></Table.Tr>
            <Table.Tr data-lump="price"><Table.Td>price of the constructed market, EUR/kg</Table.Td><Table.Td>{eur(b.price)}</Table.Td><Table.Td>{eur(a.price)}</Table.Td></Table.Tr>
            <Table.Tr data-lump="rate"><Table.Td>industry operating rate: the demand over the production of the industry at the declared stream factor</Table.Td>
              <Table.Td>{sig(b.rate, 3)}</Table.Td><Table.Td>{sig(a.rate, 3)}</Table.Td></Table.Tr>
            <Table.Tr data-lump="year"><Table.Td>cash margin of producer {BASE_ID} over its year, M EUR/yr</Table.Td><Table.Td>{yearMargin(b.price)}</Table.Td><Table.Td>{yearMargin(a.price)}</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt="xs" data-selected={ctx.lump ? "after" : "before"}>
        Selected: {ctx.lump ? "after" : "before"} the start of B; capacity {sig(totalCapacity(sel), 5)} kt/yr; operating rate {sig(cur.rate, 3)}.
      </Text>
      <Box style={{ minWidth: 0, height: 320 }} data-chart="C2">
        <Plot data={traces as never} layout={{
          ...darkLayout, margin: { l: 60, r: 20, t: 20, b: 50 },
          xaxis: { ...darkLayout.xaxis, title: { text: "industry operating rate" }, range: [0.1, 1] },
          yaxis: { ...darkLayout.yaxis, title: { text: "EUR per kg" } }, legend: { ...darkLayout.legend, orientation: "h", y: -0.3 },
        }} useResizeHandler style={{ width: "100%", height: "100%" }} />
      </Box>
      <Box mt="xs" data-card="live-lump">
        <OriginMark of="engine" run={{ mode: "live", case: CC_WITNESS, busy: ctx.runAll.busy || ctx.runBefore.busy || ctx.runHigh.busy, responds: ["demand"] }}
          note={`the case of producer ${BASE_ID} at each price`} />
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="live-cycle">
            <Table.Thead><Table.Tr><Table.Th>run</Table.Th><Table.Th>product price, EUR/kg</Table.Th>
              <Table.Th>NPV if this price held for the plant's life, M EUR (live)</Table.Th><Table.Th>recorded run, M EUR</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <LiveNpv run={ctx.runBefore} price={b.price} label="market price before B starts" />
              <LiveNpv run={ctx.runAll} price={a.price} label="market price after B starts" />
              <LiveNpv run={ctx.runHigh} price={high} label="highest monthly import unit value of the year" />
              <Table.Tr data-live="low"><Table.Td>lowest monthly import unit value of the year</Table.Td><Table.Td>{eur(goldenRow("sens_price_ProductNH3_value_low"))}</Table.Td>
                <Table.Td>—</Table.Td><Table.Td>{mEur(goldenRow("sens_price_ProductNH3_NPV_low"))}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Box>
        <Text size="xs" c="dimmed">The two ends of the year are the case's stored results; a plant is built when the price is high and meets the low end after the lump.</Text>
      </Box>
    </Frame>
  );
}

/** The sections of the chapter, as data; exported so a test reads the table of contents. */
export function competitionBlocks(ctx: Ctx): LessonBlock[] {
  const bench = (node: React.ReactNode): Piece => ({ kind: "bench", node });
  const CARDS: Record<number, JSX.Element | undefined> = {
    1: <Step1 />, 2: <Step2 />, 3: <Step3 ctx={ctx} />, 4: <Step4 ctx={ctx} />, 5: <Step5 ctx={ctx} />, 6: <Step6 ctx={ctx} />,
    7: <Step7 ctx={ctx} />, 8: <Step8 />, 9: <Step9 />, 10: <Step10 ctx={ctx} />, 11: <Step11 ctx={ctx} />, 12: <Step12 />, 13: <Step13 />,
    14: <><Step14 demand={ctx.demand} /><Box mt="xs"><Problems /></Box></>,
  };
  return COMPETITION_STEPS.map((s) => ({
    id: `step${s.n}`, title: s.title,
    pieces: [{ kind: "step", n: s.n } as Piece, ...(CARDS[s.n] ? [bench(CARDS[s.n])] : [])],
  }));
}

export function ChemicalCompetitionTool(): JSX.Element {
  const [demand, setDemand] = useState<number>(DEMAND_KNOB.def);
  const [lump, setLump] = useState(false);
  const pAll = marketPrice(industry(true), demand), pBefore = marketPrice(industry(false), demand);
  const runAll = useMethodRun(pAll === null ? null : CC_WITNESS, priceOverride(pAll ?? PUBLIC_PRICE), `all|${pAll}`, "choupoSolve");
  const runBefore = useMethodRun(pBefore === null ? null : CC_WITNESS, priceOverride(pBefore ?? PUBLIC_PRICE), `before|${pBefore}`, "choupoSolve");
  const runHigh = useMethodRun(CC_WITNESS, priceOverride(0.692), "high|0.692", "choupoSolve");
  const [hydrogen, setHydrogen] = useState<number>(HYDROGEN_KNOB.def);
  const [rate, setRate] = useState<number>(RATE_KNOB.def);
  const [minPaid, setMinPaid] = useState<number>(MIN_PAID_KNOB.def);
  const [idxH, setIdxH] = useState<number>(INDEXED_HYDROGENS[1]!);
  const [share, setShare] = useState<number>(INDEXED_SHARES[4]!);
  const [freight, setFreight] = useState<number>(FREIGHT_KNOB.def);
  const [duty, setDuty] = useState<number>(DUTY_KNOB.def);
  const [d1, setD1] = useState<number>(DEMAND1_KNOB.def);
  const [d2, setD2] = useState<number>(DEMAND2_KNOB.def);
  const runH = useMethodRun(CC_WITNESS, economicsOverrides(null, hydrogen), `h2|${hydrogen}`, "choupoSolve");
  const runRate = useMethodRun(CC_WITNESS, [...economicsOverrides(RATE_PRICES[1], RATE_BASE_HYDROGEN), rateOverride(rate)], `rate|${rate}`, "choupoSolve");
  const runIdx = useMethodRun(CC_WITNESS, economicsOverrides(indexedPrice(idxH, share), idxH), `idx|${idxH}|${share}`, "choupoSolve");
  const ctx: Ctx = { demand, setDemand, lump, setLump, runAll, runBefore, runHigh, hydrogen, setHydrogen, runH, rate, setRate, runRate, minPaid, setMinPaid,
    idxH, setIdxH, share, setShare, runIdx, freight, setFreight, duty, setDuty, d1, setD1, d2, setD2 };
  const doc: LessonDoc = {
    form: "handbook",
    title: "How chemical companies compete",
    question: COMPETITION_OPENING,
    steps: COMPETITION_STEPS,
    quiz: COMPETITION_QUIZ,
    limits: COMPETITION_LIMITS,
    blocks: competitionBlocks(ctx),
  };
  return <LessonDocument tool="chemical-competition" doc={doc} />;
}

export default ChemicalCompetitionTool;
