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
  ChemicalCompetitionCards -- the cards of steps 7 to 14 of the chapter "How
  chemical companies compete" (BACKLOG C1000, slices K2 and K3), drawn by
  ChemicalCompetitionTool.tsx.

  Every number is an engine row of a recorded run (chemicalCompetitionTable.json),
  a LIVE run of the shipped case under scalar overrides, or the page's arithmetic
  of chemicalCompetitionFacts.ts (marked `page`).  The freight, the duty and the
  split of the producers between two regions are declared inputs, origin
  `assumption`.  The royalty row is the golden row of another case, read by the
  generator.
\*---------------------------------------------------------------------------*/

import { Box, SegmentedControl, Slider, Table, Text, Title } from "@mantine/core";

import { OriginMark } from "./origin.js";
import { Plot, PLOT_COLORS, darkLayout } from "../plotting/plotly.js";
import type { MethodRunState } from "../../case/methodRun.js";
import {
  BASE_ID, CC_CASE_PATH, CC_WITNESS, DEMAND1_KNOB, DEMAND2_KNOB, DUTY_KNOB, FREIGHT_KNOB, H2_PER_KG, HYDROGEN_KNOB, INDEXED_HYDROGENS, INDEXED_SHARES, LUMP_ID,
  MIN_PAID_KNOB, PRODUCERS, RATE_BASE_HYDROGEN, RATE_KNOB, RATE_PRICES, REGION_NAME, REGION_OF, ROYALTY, SCALE_PAIRS, SCALE_RUNS,
  ELECTRICITY, powerRows, breakEvenFreight, cashFall, cashSlope, costShares, deliveredCost, electricityPerKg, entryCapital, formulaOf, freightShare, goldenRow, hydrogenRecorded, indexedPrice, indexedRecorded,
  industry, lumpCapitalOverBase, marginal, producerById, rateRecorded, regionOrder, royaltyOverCash, royaltyPerYear, scaleExponent, serving,
  shareToHoldNpv, takeOrPay, tradeEquilibrium, volumeExposure, type Region,
} from "./chemicalCompetitionFacts.js";

export const sig = (v: number | null | undefined, n = 4): string =>
  typeof v === "number" && Number.isFinite(v) ? String(Number(v.toPrecision(n))) : "\u2014";
export const eur = (v: number | null | undefined): string => (typeof v === "number" ? v.toFixed(4) : "\u2014");
export const mEur = (v: number | null | undefined): string => (typeof v === "number" ? sig(v / 1e6, 4) : "\u2014");
const CARD = { border: "1px solid var(--mantine-color-default-border)", borderRadius: 4 } as const;
const SCROLL = { overflowX: "auto", maxWidth: "100%" } as const;
const RECORDED = { mode: "recorded" as const, case: CC_CASE_PATH, commit: "native runs, recorded" };
const recMark = (note: string): JSX.Element => <OriginMark of="engine" run={RECORDED} note={note} />;
const pageMark = (what: string): JSX.Element => <OriginMark of="page" arithmetic={what} note="a sum, quotient or difference of engine rows" />;
const assumeMark = (note: string): JSX.Element => <OriginMark of="assumption" note={note} />;
function Frame({ id, title, children }: { id: string; title: string; children: React.ReactNode }): JSX.Element {
  return <Box p="xs" style={CARD} data-card={id}><Title order={5}>{title}</Title>{children}</Box>;
}
const liveMark = (run: MethodRunState, responds: string[], note: string): JSX.Element =>
  <OriginMark of="engine" run={{ mode: "live", case: CC_WITNESS, busy: run.busy, responds }} note={note} />;

export interface CardsCtx {
  hydrogen: number; setHydrogen: (h: number) => void; runH: MethodRunState;
  rate: number; setRate: (r: number) => void; runRate: MethodRunState;
  minPaid: number; setMinPaid: (m: number) => void;
  idxH: number; setIdxH: (h: number) => void; share: number; setShare: (s: number) => void; runIdx: MethodRunState;
  freight: number; setFreight: (f: number) => void; duty: number; setDuty: (d: number) => void;
  d1: number; setD1: (d: number) => void; d2: number; setD2: (d: number) => void;
}

const live = (run: MethodRunState, key: string): number | undefined => run.result?.kpis?.economics?.[key];
const liveText = (run: MethodRunState, v: string): string => (run.busy ? "running" : run.err ? "run failed" : v);

// ---- step 7 -------------------------------------------------------------------------------------------------------------
export function Step7({ ctx }: { ctx: CardsCtx }): JSX.Element {
  const rec = hydrogenRecorded(ctx.hydrogen), power = electricityPerKg();
  const lc = live(ctx.runH, "productionCostPerKg"), lf = live(ctx.runH, "breakEven_price_ProductNH3"), lb = live(ctx.runH, "breakEven_price_H2Feed");
  return (
    <Frame id="step7" title="Feedstock, then scale">
      {recMark("hydrogen grid of producer C, and five scales at hydrogen 2.0, native runs")}{pageMark("capital exponent from two fixed-capital rows; slope of the cash cost")}
      <Box mt="xs">
        <Text size="sm">Hydrogen price of producer {BASE_ID}: {ctx.hydrogen} EUR/kg</Text>
        <Slider min={HYDROGEN_KNOB.min} max={HYDROGEN_KNOB.max} step={HYDROGEN_KNOB.step} value={ctx.hydrogen} onChange={ctx.setHydrogen} data-knob={HYDROGEN_KNOB.id} />
        {assumeMark("the hydrogen price is the reader's input; the grid is the one the generator ran")}
      </Box>
      <Box data-card="live-hydrogen">
        {liveMark(ctx.runH, ["hydrogen"], `the case of producer ${BASE_ID} with the price of its hydrogen replaced`)}
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="hydrogen-live">
            <Table.Thead><Table.Tr><Table.Th>quantity, EUR/kg</Table.Th><Table.Th>live run</Table.Th><Table.Th>recorded run</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr data-row="cash"><Table.Td>cash cost</Table.Td><Table.Td>{liveText(ctx.runH, eur(lc))}</Table.Td><Table.Td>{eur(rec?.cash)}</Table.Td></Table.Tr>
              <Table.Tr data-row="full"><Table.Td>full cost</Table.Td><Table.Td>{liveText(ctx.runH, eur(lf))}</Table.Td><Table.Td>{eur(rec?.full)}</Table.Td></Table.Tr>
              <Table.Tr data-row="h2be"><Table.Td>break-even hydrogen price</Table.Td><Table.Td>{liveText(ctx.runH, eur(lb))}</Table.Td><Table.Td>{eur(rec?.breakEven_price_H2Feed)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Box>
        <Text size="sm" data-slope={sig(cashSlope())}>
          Slope of the cash cost with the hydrogen price over the recorded grid: {sig(cashSlope(), 4)} EUR/kg per EUR/kg (page); hydrogen bought per kilogram of product (engine ratio): {sig(H2_PER_KG, 4)} kg/kg.
        </Text>
      </Box>
      <Box mt="xs" data-card="electricity">
        <Text size="sm" fw={600}>The price of electricity, beside the price of hydrogen</Text>
        <Text size="sm">The compressors buy {sig(power.kWh, 3)} kWh for each kilogram of ammonia.  At the {sig(3.6 * ELECTRICITY.baseEurPerGJ, 3)} EUR/MWh of the case that is {eur(power.eur)} EUR/kg.
          The hydrogen of a kilogram costs {eur(H2_PER_KG * producerById(BASE_ID).hydrogen)}.</Text>
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="electricity">
            <Table.Thead><Table.Tr><Table.Th>electricity, EUR/MWh</Table.Th><Table.Th>the same, EUR/GJ</Table.Th><Table.Th>net present value of producer {BASE_ID}, M EUR</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>{powerRows().map((r) => (
              <Table.Tr key={r.eurPerMWh} data-power={r.eurPerMWh}><Table.Td>{sig(r.eurPerMWh, 3)}</Table.Td><Table.Td>{sig(r.eurPerGJ, 4)}</Table.Td><Table.Td>{mEur(r.NPV)}</Table.Td></Table.Tr>
            ))}</Table.Tbody>
          </Table>
        </Box>
        <Text size="sm">Even free electricity leaves this plant at a loss.  One gigajoule is 1000/3.6 kWh, so a price in EUR/MWh is 3.6 times the price in EUR/GJ, the unit in which Choupo keeps the prices of utilities.</Text>
      </Box>
      <Box style={SCROLL} mt="xs">
        <Table withTableBorder withColumnBorders fz="xs" data-table="scales">
          <Table.Thead><Table.Tr><Table.Th>scale</Table.Th><Table.Th>fixed capital, M EUR</Table.Th><Table.Th>cash cost, EUR/kg</Table.Th><Table.Th>full cost, EUR/kg</Table.Th>
            <Table.Th>cost correlations the engine announces as extrapolated</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{SCALE_RUNS.map((s) => (
            <Table.Tr key={s.scale} data-scale={s.scale}><Table.Td>{s.scale}</Table.Td><Table.Td>{mEur(s.FCI)}</Table.Td><Table.Td>{eur(s.cash)}</Table.Td><Table.Td>{eur(s.full)}</Table.Td>
              <Table.Td>{s.costExtrapolations.length ? s.costExtrapolations.map((x) => x.locus).join("; ") : "none announced"}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Box style={SCROLL} mt="xs">
        <Table withTableBorder withColumnBorders fz="xs" data-table="exponents">
          <Table.Thead><Table.Tr><Table.Th>between scales</Table.Th><Table.Th>capital exponent (page)</Table.Th><Table.Th>cash cost falls by</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{SCALE_PAIRS.map(([a, b]) => (
            <Table.Tr key={`${a}-${b}`} data-exponent={`${a}-${b}`}><Table.Td>{a} and {b}</Table.Td><Table.Td>{sig(scaleExponent(a, b), 3)}</Table.Td><Table.Td>{sig(100 * cashFall(a, b), 2)} %</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4}>The exponent is the one the engine's cost correlations give for this synthesis loop; each scale announces its own extrapolated correlations (the table names them), so no exponent is a property of plants.</Text>
    </Frame>
  );
}

// ---- step 8 -------------------------------------------------------------------------------------------------------------
export function Step8(): JSX.Element {
  const rows = costShares();
  return (
    <Frame id="step8" title="Where the cost sits: commodity and two specialties">
      {recMark("break-even rows of producer C and stored results of two plant cases")}{pageMark("the variable share V / (V + F)")}
      <OriginMark of="assumption" note="the tablets' prices are the plant cases' own declarations and stand for no market" />
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="shares">
          <Table.Thead><Table.Tr><Table.Th>case</Table.Th><Table.Th>variable cost, M EUR/yr</Table.Th><Table.Th>fixed cost, M EUR/yr</Table.Th><Table.Th>variable share</Table.Th>
            <Table.Th>cash cost per kg, EUR</Table.Th><Table.Th>operating break-even, share of capacity</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{rows.map((r, i) => (
            <Table.Tr key={r.label} data-share={i}><Table.Td>{r.label}</Table.Td><Table.Td>{mEur(r.variable)}</Table.Td><Table.Td>{mEur(r.fixed)}</Table.Td>
              <Table.Td>{sig(r.share, 3)}</Table.Td><Table.Td>{sig(r.cashPerKg, 5)}</Table.Td><Table.Td>{r.operatingBreakEven === null ? "\u2014" : sig(r.operatingBreakEven, 3)}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4}>Cases: {rows.map((r) => r.path.replace("tutorials/", "")).join(", ")}.  Qualification of a supplier and value in use are not in any row.</Text>
    </Frame>
  );
}

// ---- step 9 -------------------------------------------------------------------------------------------------------------
export function Step9(): JSX.Element {
  return (
    <Frame id="step9" title="Hydrogen bought over the fence against the price the plant can pay">
      {recMark("the hydrogen cost of each producer and its break-even hydrogen price at the declared product price")}{pageMark("the difference of the two")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="make-or-buy">
          <Table.Thead><Table.Tr><Table.Th>producer</Table.Th><Table.Th>hydrogen bought, EUR/kg</Table.Th><Table.Th>break-even hydrogen price, EUR/kg</Table.Th><Table.Th>hydrogen minus break-even, EUR/kg</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{PRODUCERS.map((p) => (
            <Table.Tr key={p.id} data-integration={p.id}><Table.Td>{p.id}</Table.Td><Table.Td>{sig(p.hydrogen)}</Table.Td><Table.Td>{eur(p.run.breakEven_price_H2Feed)}</Table.Td>
              <Table.Td>{sig(p.hydrogen - p.run.breakEven_price_H2Feed, 3)}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4}>A positive difference is a hydrogen the plant pays more for than it can afford at the declared product price; the capital of the hydrogen plant is inside the price paid.  Integrating moves that capital and its risk inside the fence.</Text>
    </Frame>
  );
}

// ---- step 10 ------------------------------------------------------------------------------------------------------------
export function Step10({ ctx }: { ctx: CardsCtx }): JSX.Element {
  const lo = RATE_PRICES[0], hi = RATE_PRICES[1];
  const recHi = rateRecorded(ctx.rate, hi), recLo = rateRecorded(ctx.rate, lo);
  const top = takeOrPay(ctx.rate, ctx.minPaid);
  const idxRec = indexedRecorded(ctx.idxH, ctx.share), fixedRec = indexedRecorded(ctx.idxH, 0);
  const quoted = indexedPrice(ctx.idxH, ctx.share), f = formulaOf(ctx.share);
  const exp = volumeExposure(hi);
  return (
    <Frame id="step10" title="Contracts: volume, feed and price">
      {recMark("operating-rate family and formula-price family, native runs at the hydrogen cost of producer A")}{pageMark("take-or-pay cost on the raw-material bill; the formula price by hand")}
      <Box mt="xs" data-card="volume">
        <Text size="sm" fw={600}>Volume: the operating rate of the plant</Text>
        <Text size="sm">Operating rate (the engine's stream factor): {ctx.rate}</Text>
        <Slider min={RATE_KNOB.min} max={RATE_KNOB.max} step={RATE_KNOB.step} value={ctx.rate} onChange={ctx.setRate} data-knob={RATE_KNOB.id} />
        {assumeMark("the operating rate is the reader's input")}
        {liveMark(ctx.runRate, ["operatingRate"], `the case at the hydrogen cost of producer A (${RATE_BASE_HYDROGEN} EUR/kg) and the highest monthly price, at this rate`)}
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="volume">
            <Table.Thead><Table.Tr><Table.Th>product price, EUR/kg</Table.Th><Table.Th>NPV, live run, M EUR</Table.Th><Table.Th>NPV, recorded run, M EUR</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr data-volume="high"><Table.Td>{eur(hi)}</Table.Td><Table.Td>{liveText(ctx.runRate, mEur(ctx.runRate.result?.economics?.NPV))}</Table.Td><Table.Td>{mEur(recHi?.NPV)}</Table.Td></Table.Tr>
              <Table.Tr data-volume="low"><Table.Td>{eur(lo)}</Table.Td><Table.Td>{"\u2014"}</Table.Td><Table.Td>{mEur(recLo?.NPV)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Box>
        <Text size="sm" data-exposure={sig(exp.span, 4)}>Over the operating rates of the knob the net present value at {eur(hi)} EUR/kg spans {sig(exp.lo, 4)} to {sig(exp.hi, 4)} M EUR ({sig(exp.span, 4)} M EUR): the volume exposure of the seller, the risk a clause would reallocate (page).</Text>
      </Box>
      <Box mt="xs" data-card="take-or-pay">
        <Text size="sm" fw={600}>Take-or-pay on the hydrogen and nitrogen bought over the fence</Text>
        <Text size="sm">Minimum paid share of the feed bill at the declared stream factor: {ctx.minPaid}</Text>
        <Slider min={MIN_PAID_KNOB.min} max={MIN_PAID_KNOB.max} step={MIN_PAID_KNOB.step} value={ctx.minPaid} onChange={ctx.setMinPaid} data-knob={MIN_PAID_KNOB.id} />
        {assumeMark("the clause's minimum is the reader's input")}
        <Text size="sm">Choupo runs no clause of this kind.  This table is an argument by hand on the feed bill of the run.</Text>
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="take-or-pay">
            <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr><Table.Td>feed bill at this rate, engine row, M EUR/yr</Table.Td><Table.Td>{mEur(top?.taken)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>feed bill under the clause, M EUR/yr (page)</Table.Td><Table.Td>{mEur(top?.paid)}</Table.Td></Table.Tr>
              <Table.Tr data-row="not-taken"><Table.Td>gas paid and not taken, M EUR/yr (page)</Table.Td><Table.Td>{mEur(top?.notTaken)}</Table.Td></Table.Tr>
              <Table.Tr><Table.Td>the same per kilogram of ammonia, EUR/kg (page)</Table.Td><Table.Td>{sig(top?.perKg, 3)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Box>
        <Text size="xs" c="dimmed">The clause protects the seller of the feed and moves the volume risk to the ammonia plant.  The band of the table above is the volume risk the clause would reallocate, not a take-or-pay cost.</Text>
      </Box>
      <Box mt="xs" data-card="formula">
        <Text size="sm" fw={600}>Formula price: the product price follows the hydrogen cost</Text>
        <Text size="sm">Hydrogen cost of the family</Text>
        <SegmentedControl size="xs" data={INDEXED_HYDROGENS.map((h) => ({ value: String(h), label: String(h) }))} value={String(ctx.idxH)}
          onChange={(v) => ctx.setIdxH(Number(v))} data-knob="indexedHydrogen" />
        <Text size="sm">Share of the hydrogen cost passed through to the price</Text>
        <SegmentedControl size="xs" data={INDEXED_SHARES.map((s) => ({ value: String(s), label: String(s) }))} value={String(ctx.share)}
          onChange={(v) => ctx.setShare(Number(v))} data-knob="indexedShare" />
        {assumeMark("the hydrogen cost and the share are the reader's inputs")}
        <Text size="sm" data-formula-text="">A copy of the case declares the price of ammonia as {f.base.toFixed(4)} + {f.coefficient.toFixed(4)} x the price of hydrogen.  One sensitivity on the hydrogen then moves both prices, and the last column
          reads its result.  The live run is an independent check: it receives the two prices as plain numbers.</Text>
        {liveMark(ctx.runIdx, ["indexedHydrogen", "indexedShare"], "the case with both prices written as numbers")}
        <Box style={SCROLL}>
          <Table withTableBorder withColumnBorders fz="xs" data-table="formula">
            <Table.Thead><Table.Tr><Table.Th>price</Table.Th><Table.Th>price by hand, EUR/kg</Table.Th><Table.Th>NPV, live run, M EUR</Table.Th><Table.Th>NPV, formula moved by the sensitivity, M EUR</Table.Th></Table.Tr></Table.Thead>
            <Table.Tbody>
              <Table.Tr data-formula="indexed"><Table.Td>formula (share {ctx.share})</Table.Td><Table.Td>{eur(quoted)}</Table.Td><Table.Td>{liveText(ctx.runIdx, mEur(ctx.runIdx.result?.economics?.NPV))}</Table.Td><Table.Td>{mEur(idxRec?.NPV)}</Table.Td></Table.Tr>
              <Table.Tr data-formula="fixed"><Table.Td>fixed price</Table.Td><Table.Td>{eur(indexedPrice(ctx.idxH, 0))}</Table.Td><Table.Td>{"\u2014"}</Table.Td><Table.Td>{mEur(fixedRec?.NPV)}</Table.Td></Table.Tr>
            </Table.Tbody>
          </Table>
        </Box>
        <Text size="xs" c="dimmed">A share of one covers the hydrogen alone; the residual exposure at that share is the estimate's allocation of general expenses on the raw-material bill, not a cost a seller carries.</Text>
      </Box>
    </Frame>
  );
}

// ---- step 11: geography -------------------------------------------------------------------------------------------------
export interface GeoFigure { data: unknown[]; shapes: unknown[]; prices: { 1: number | null; 2: number | null } }
/** Chart G1 as data: each producer's cash cost at its gate and its delivered cost into the OTHER region; lines at the two regional prices.  Exported for a test. */
export function geoFigure(freight: number, duty: number, d1: number, d2: number): GeoFigure {
  const t = tradeEquilibrium(regionOrder(1), regionOrder(2), d1, d2, freight, duty);
  const ids = PRODUCERS.map((p) => p.id);
  const data = [
    { x: ids, y: PRODUCERS.map((p) => p.cash), type: "bar" as const, name: "cash cost at the gate", marker: { color: PRODUCERS.map((p) => (REGION_OF[p.id] === 1 ? PLOT_COLORS.accent : PLOT_COLORS.warm)) },
      hovertemplate: "%{x}: cash cost %{y:.4f} EUR/kg<extra></extra>" },
    { x: ids, y: PRODUCERS.map((p) => deliveredCost(p.cash, freight, duty)), type: "scatter" as const, mode: "markers" as const, name: "duty-paid delivered cost into the other region",
      marker: { color: PLOT_COLORS.warm2, size: 9, symbol: "diamond" }, hovertemplate: "%{x}: delivered %{y:.4f} EUR/kg<extra></extra>" },
  ];
  const line = (y: number, color: string, dash: string) => ({ type: "line" as const, x0: 0, x1: 1, xref: "paper", y0: y, y1: y, line: { color, width: 2, dash } });
  const shapes = [
    ...(t.price[1] !== null ? [line(t.price[1]!, PLOT_COLORS.accent, "solid")] : []),
    ...(t.price[2] !== null ? [line(t.price[2]!, PLOT_COLORS.warm, "dash")] : []),
  ];
  return { data, shapes, prices: { 1: t.price[1], 2: t.price[2] } };
}

export function Step11({ ctx }: { ctx: CardsCtx }): JSX.Element {
  const o1 = regionOrder(1), o2 = regionOrder(2);
  const t = tradeEquilibrium(o1, o2, ctx.d1, ctx.d2, ctx.freight, ctx.duty);
  const fig = geoFigure(ctx.freight, ctx.duty, ctx.d1, ctx.d2);
  const serve = t.short ? [] : serving(o1, o2, t);
  const region = (r: Region | null): string => (r === null ? "none" : REGION_NAME[r]);
  return (
    <Frame id="step11" title="Two regions, one freight, one duty">
      {recMark("the cash costs of the eight producers")}{pageMark("delivered cost, import parity, netback and the transport equilibrium")}
      {assumeMark("the split of the producers between two regions, the freight and the duty are declared inputs of the page; the duty is a round teaching number whose range includes zero")}
      <Box mt="xs">
        <Text size="sm">Freight: {ctx.freight} EUR per tonne</Text>
        <Slider min={FREIGHT_KNOB.min} max={FREIGHT_KNOB.max} step={FREIGHT_KNOB.step} value={ctx.freight} onChange={ctx.setFreight} data-knob={FREIGHT_KNOB.id} />
        <Text size="sm">Ad valorem duty on the customs value: {sig(100 * ctx.duty, 3)} %</Text>
        <Slider min={DUTY_KNOB.min} max={DUTY_KNOB.max} step={DUTY_KNOB.step} value={ctx.duty} onChange={ctx.setDuty} data-knob={DUTY_KNOB.id} />
        <Text size="sm">Demand of {REGION_NAME[1]}: {ctx.d1} kt/yr</Text>
        <Slider min={DEMAND1_KNOB.min} max={DEMAND1_KNOB.max} step={DEMAND1_KNOB.step} value={ctx.d1} onChange={ctx.setD1} data-knob={DEMAND1_KNOB.id} />
        <Text size="sm">Demand of {REGION_NAME[2]}: {ctx.d2} kt/yr</Text>
        <Slider min={DEMAND2_KNOB.min} max={DEMAND2_KNOB.max} step={DEMAND2_KNOB.step} value={ctx.d2} onChange={ctx.setD2} data-knob={DEMAND2_KNOB.id} />
      </Box>
      <Box style={{ minWidth: 0, height: 320 }} data-chart="G1" data-price1={fig.prices[1] ?? ""} data-price2={fig.prices[2] ?? ""}>
        <Plot data={fig.data as never} layout={{
          ...darkLayout, margin: { l: 60, r: 20, t: 20, b: 50 }, shapes: fig.shapes as never,
          xaxis: { ...darkLayout.xaxis, title: { text: "producer (blue: region 1, orange: region 2)" } },
          yaxis: { ...darkLayout.yaxis, title: { text: "EUR per kg of ammonia" }, rangemode: "tozero" }, legend: { ...darkLayout.legend, orientation: "h", y: -0.3 },
        }} useResizeHandler style={{ width: "100%", height: "100%" }} />
      </Box>
      {t.short
        ? <Text size="sm" data-trade="short">The two demands together exceed the production of the eight producers: no equilibrium is drawn.</Text>
        : (
          <>
            <Box style={SCROLL}>
              <Table withTableBorder withColumnBorders fz="xs" data-table="trade">
                <Table.Thead><Table.Tr><Table.Th></Table.Th><Table.Th>{REGION_NAME[1]}</Table.Th><Table.Th>{REGION_NAME[2]}</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>
                  <Table.Tr data-trade="production"><Table.Td>production, kt/yr</Table.Td><Table.Td>{sig(t.production[1], 5)}</Table.Td><Table.Td>{sig(t.production[2], 5)}</Table.Td></Table.Tr>
                  <Table.Tr data-trade="gate"><Table.Td>price at the gate of the marginal producer, EUR/kg</Table.Td><Table.Td>{eur(t.gatePrice[1])}</Table.Td><Table.Td>{eur(t.gatePrice[2])}</Table.Td></Table.Tr>
                  <Table.Tr data-trade="price"><Table.Td>price paid by the customers, EUR/kg</Table.Td><Table.Td>{eur(t.price[1])}</Table.Td><Table.Td>{eur(t.price[2])}</Table.Td></Table.Tr>
                </Table.Tbody>
              </Table>
            </Box>
            <Text size="sm" data-flow={sig(t.flow, 5)} data-setby={t.setBy} data-stopped={t.stoppedBy}>
              {t.importer === null
                ? "No trade: each region is served by its own producers and priced on its own curve."
                : `Trade: ${sig(Math.abs(t.flow), 5)} kt/yr flows into ${region(t.importer)}; the price there is set by ${t.setBy === "import parity" ? "the import parity, the delivered cost of the marginal exporter" : "its own marginal producer"} (${eur(t.price[t.importer])} EUR/kg); the flow stops on ${t.stoppedBy === "price" ? "the delivered cost of the next unit" : t.stoppedBy === "capacity" ? "the exporter's capacity" : "the importer's demand"}.`}
            </Text>
            {t.importer !== null && t.netback !== null && (
              <Text size="sm" data-netback={eur(t.netback)}>
                Import parity (delivered cost of the marginal exporter): {eur(t.importParity)} EUR/kg.  Netback of the importer's price at the exporter's gate: {eur(t.netback)} EUR/kg (page).
              </Text>
            )}
            <Box style={SCROLL}>
              <Table withTableBorder withColumnBorders fz="xs" data-table="serving">
                <Table.Thead><Table.Tr><Table.Th>producer</Table.Th><Table.Th>region</Table.Th><Table.Th>produces, kt/yr</Table.Th><Table.Th>ships abroad, kt/yr</Table.Th></Table.Tr></Table.Thead>
                <Table.Tbody>{serve.map((s) => (
                  <Table.Tr key={s.id} data-serving={s.id}><Table.Td>{s.id}</Table.Td><Table.Td>{s.region}</Table.Td><Table.Td>{sig(s.produced, 5)}</Table.Td><Table.Td>{sig(s.shipped, 5)}</Table.Td></Table.Tr>
                ))}</Table.Tbody>
              </Table>
            </Box>
          </>
        )}
      <Text size="xs" c="dimmed" mt={4} data-freight-share={sig(freightShare(ctx.freight), 3)}>
        Freight is {sig(100 * freightShare(ctx.freight), 3)} % of the cash cost of the cheapest producer (page).  The prices of the two regions can differ by at most the freight and the duty while the exporter has capacity left; a product whose freight is large against its price keeps prices of its own, one whose freight is small has a single price.
      </Text>
    </Frame>
  );
}

// ---- step 12: licensing --------------------------------------------------------------------------------------------------
export function Step12(): JSX.Element {
  return (
    <Frame id="step12" title="A license as a row of another case">
      <OriginMark of="engine" run={{ mode: "recorded", case: `tutorials/${ROYALTY.case}`, commit: "stored results of the case" }} note="the royalty rows of the plant case economics04" />
      {pageMark("the royalty per year inside the window and its ratio to the cost of manufacture")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="royalty">
          <Table.Thead><Table.Tr><Table.Th>quantity</Table.Th><Table.Th>value</Table.Th><Table.Th>origin</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>
            <Table.Tr><Table.Td>declared rate, share of sales</Table.Td><Table.Td>{sig(ROYALTY.rate, 3)}</Table.Td><Table.Td>the case's royalty block ({ROYALTY.source})</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>years of the window</Table.Td><Table.Td>{ROYALTY.rows.royalty_years}</Table.Td><Table.Td>engine row royalty_years</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>royalty paid over the window, M EUR</Table.Td><Table.Td>{mEur(ROYALTY.rows.royalty_total)}</Table.Td><Table.Td>engine row royalty_total</Table.Td></Table.Tr>
            <Table.Tr data-row="per-year"><Table.Td>royalty per year inside the window, M EUR/yr</Table.Td><Table.Td>{mEur(royaltyPerYear())}</Table.Td><Table.Td>page</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>cost of manufacture without depreciation, M EUR/yr</Table.Td><Table.Td>{mEur(ROYALTY.rows.COM_d)}</Table.Td><Table.Td>engine row COM_d</Table.Td></Table.Tr>
            <Table.Tr><Table.Td>royalty per year over that cost</Table.Td><Table.Td>{sig(royaltyOverCash(), 3)}</Table.Td><Table.Td>page</Table.Td></Table.Tr>
          </Table.Tbody>
        </Table>
      </Box>
      <Text size="xs" c="dimmed" mt={4}>The royalty is an added line of that appraisal; the costing method also carries its own allowance for patents and royalties inside its general-expense factor, so the two may count the same payment twice unless the declared royalty replaces the allowance.</Text>
    </Frame>
  );
}

// ---- step 13: barriers ---------------------------------------------------------------------------------------------------
export function Step13(): JSX.Element {
  return (
    <Frame id="step13" title="Capital and the band between running and building">
      {recMark("fixed capital, cash cost and full cost of each producer")}{pageMark("the entry band full cost minus cash cost and the capital ratio of the lump")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="entry">
          <Table.Thead><Table.Tr><Table.Th>producer</Table.Th><Table.Th>fixed capital, M EUR</Table.Th><Table.Th>cash cost, EUR/kg</Table.Th><Table.Th>full cost, EUR/kg</Table.Th><Table.Th>entry band, EUR/kg</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{PRODUCERS.map((p) => (
            <Table.Tr key={p.id} data-entry={p.id}><Table.Td>{p.id}</Table.Td><Table.Td>{mEur(p.FCI)}</Table.Td><Table.Td>{eur(p.cash)}</Table.Td><Table.Td>{eur(p.full)}</Table.Td><Table.Td>{eur(p.full - p.cash)}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
      <Text size="sm" mt="xs" data-lump-capital={sig(lumpCapitalOverBase(), 3)}>
        The lump of step 6 (producer {LUMP_ID}) asks {sig(lumpCapitalOverBase(), 3)} times the fixed capital of the shipped plant (page); the plants span {sig(Math.min(...entryCapital().map((e) => e.FCI)) / 1e6, 3)} to {sig(Math.max(...entryCapital().map((e) => e.FCI)) / 1e6, 3)} M EUR.
      </Text>
    </Frame>
  );
}

// ---- step 14: the questions ---------------------------------------------------------------------------------------------
export interface Question { id: string; q: string; step: number | null; answer: string }
/** The ten questions with the row of the page that answers each, or "open".  Exported so a test reads every answer. */
export function questions(demand: number): Question[] {
  const ind = industry(true), m = marginal(ind, demand), c = producerById(BASE_ID);
  const rank = PRODUCERS.findIndex((p) => p.id === BASE_ID) + 1;
  const sh = costShares()[0]!;
  const t = tradeEquilibrium(regionOrder(1), regionOrder(2), DEMAND1_KNOB.def, DEMAND2_KNOB.def, FREIGHT_KNOB.def, DUTY_KNOB.def);
  return [
    { id: "q1", q: "Where is this plant on the curve?", step: 3, answer: `producer ${BASE_ID} is ${rank} of ${PRODUCERS.length} by cash cost, at ${eur(c.cash)} EUR/kg` },
    { id: "q2", q: "Who is the marginal producer, and what moves its cost?", step: 7,
      answer: `${m === "short" ? "none: the demand exceeds the curve" : `producer ${m.id} at the default demand`}; the hydrogen price moves the cash cost by ${sig(cashSlope(), 3)} EUR/kg per EUR/kg` },
    { id: "q3", q: "Which capacity is announced?", step: null, answer: "open: the industry of the chapter is a construction, and announced capacity belongs to the reader's own sources" },
    { id: "q4", q: "How much of the cost is feedstock?", step: 8, answer: `${sig(100 * c.run.C_RM / (sh.variable + sh.fixed), 3)} % of the yearly cost of the break-even appraisal is the raw-material bill of producer ${BASE_ID}` },
    { id: "q5", q: "Who carries the volume risk?", step: 10, answer: "the seller's exposure is the band of the operating-rate family; a take-or-pay clause on the feed moves it to the ammonia plant" },
    { id: "q6", q: "Who carries the price risk?", step: 10, answer: "a fixed price leaves the seller with the hydrogen cost; a formula that passes the hydrogen cost through leaves the allocation of the estimate" },
    { id: "q7", q: "What does a license cost?", step: 12, answer: `${mEur(royaltyPerYear())} M EUR per year inside the window on the plant case of the royalty row, for ${ROYALTY.rows.royalty_years} years` },
    { id: "q8", q: "What is the plant worth at the bottom of the cycle?", step: 6, answer: `${mEur(goldenRow("sens_price_ProductNH3_NPV_low"))} M EUR if the lowest monthly price held for the plant's life` },
    { id: "q9", q: "Which market does a plant serve?", step: 11, answer: t.importer === null ? "its own region at the default knobs" : `${REGION_NAME[t.importer]} imports at the default knobs, ${t.setBy === "local" ? "and its price is set by its own marginal producer" : "and its price is set by the import parity"}` },
    { id: "q10", q: "What must an entrant charge?", step: 13, answer: `its full cost, ${eur(c.full)} EUR/kg at the scale of producer ${BASE_ID}, ${eur(c.full - c.cash)} EUR/kg above an incumbent's running price` },
  ];
}
export function Step14({ demand }: { demand: number }): JSX.Element {
  const qs = questions(demand);
  return (
    <Frame id="step14" title="Ten questions and the rows that answer them">
      {pageMark("each answer is read from a table of the chapter")}
      <Box style={SCROLL}>
        <Table withTableBorder withColumnBorders fz="xs" data-table="questions">
          <Table.Thead><Table.Tr><Table.Th>question</Table.Th><Table.Th>step</Table.Th><Table.Th>answer</Table.Th></Table.Tr></Table.Thead>
          <Table.Tbody>{qs.map((q) => (
            <Table.Tr key={q.id} data-question={q.id}><Table.Td>{q.q}</Table.Td><Table.Td>{q.step ?? "\u2014"}</Table.Td><Table.Td>{q.answer}</Table.Td></Table.Tr>
          ))}</Table.Tbody>
        </Table>
      </Box>
    </Frame>
  );
}

// ---- problems -------------------------------------------------------------------------------------------------------------
/** The worked solutions, as data; exported so a test holds each to the engine's rows. */
export function problemSolutions() {
  const ind = industry(true), a = producerById("A"), e = producerById("E");
  const mg = marginal(ind, 3000);
  const e2 = scaleExponent(1, 2), fci2 = SCALE_RUNS.find((s) => s.scale === 2)!.FCI, fci1 = SCALE_RUNS.find((s) => s.scale === 1)!.FCI;
  const tau = breakEvenFreight(a.cash, e.cash, 0.05);
  const hold = shareToHoldNpv(3.9);
  return { marginal3000: mg === "short" ? null : mg, price3000: mg === "short" ? null : mg.cash, e2, sixTenths: fci1 * Math.pow(2, 0.6), fci2, tau, hold, a, e };
}
export function Problems(): JSX.Element {
  const s = problemSolutions();
  const P: { id: string; statement: string; solution: JSX.Element }[] = [
    { id: "p1", statement: "At a demand of 3000 kt/yr, who is the marginal producer and what is the medium-term price?  Find it on the table before moving the knob.",
      solution: <>The first producer in order of cash cost at which the running sum of the productions reaches the demand is {s.marginal3000 ? s.marginal3000.id : "none"}, so the price of the constructed market is its cash cost, {eur(s.price3000)} EUR/kg (page lookup on the table of step 1).</> },
    { id: "p2", statement: "The fixed capital doubles when the plant is doubled in scale.  Compare the engine's number with what the rule of thumb of the six-tenths gives, and say why the two differ.",
      solution: <>The engine's fixed capital at twice the shipped scale is {mEur(s.fci2)} M EUR, a capital exponent of {sig(s.e2, 3)} (page); the rule gives {mEur(s.sixTenths)} M EUR.  The costing method evaluates several correlations outside their fitted sizes at twice the scale (the table of step 7 names them), and the plant is the synthesis loop without its hydrogen plant.</> },
    { id: "p3", statement: `At a duty of five per cent, at what freight does producer A, in region 1, deliver ammonia into region 2 at the cash cost of producer E?`,
      solution: <>The delivered cost is (cash cost + freight) x (1 + duty); set equal to the cash cost of producer E, {eur(s.e.cash)} EUR/kg, the freight is {sig(s.tau, 4)} EUR per tonne (page, {eur(s.a.cash)} EUR/kg at the gate).  Above it producer A cannot undercut E in region 2.</> },
    { id: "p4", statement: "At a hydrogen cost of 3.9 EUR/kg, what share of the hydrogen cost must a formula price pass through to hold the net present value at its value at 1.7 EUR/kg, and what does the answer say?",
      solution: <>The net present value is linear in the product price, so the share is read from two recorded runs: {sig(s.hold, 4)} (page).  A share of one covers the hydrogen alone; the excess over one is the estimate's allocation of general expenses on the raw-material bill, an artifact of the costing method and not a cost a seller carries.</> },
  ];
  return (
    <Frame id="problems" title="Open problems, with worked solutions">
      {pageMark("lookups and quotients of the chapter's tables")}
      {P.map((p) => (
        <Box key={p.id} mt="xs" data-problem={p.id}>
          <Text size="sm">{p.statement}</Text>
          <details><summary style={{ cursor: "pointer" }}>Worked solution</summary><Text size="sm" mt={4}>{p.solution}</Text></details>
        </Box>
      ))}
    </Frame>
  );
}
