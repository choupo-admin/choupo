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
  chemicalCompetitionFacts -- what the chapter "How chemical companies
  compete" shows (BACKLOG C779, slice K1, design
  docs/design/c779-how-chemical-companies-compete.md), read from ONE generated
  table:

    chemicalCompetitionTable.json   native runs of tutorials/plant/
        ammoniaPEQ02_feasibility150bar, eight times, under two scalar overrides
        (the price of the hydrogen bought at the fence, the scale of the plant),
        and of producer C at the prices a live run of the page can be asked at
        (bin/curate/c779_cost_curve.py).

  NO COST IS COMPUTED HERE.  A cost is an engine row of one run; what this
  module does is the PAGE's arithmetic on those rows, each function marked
  `page`: sorting by cash cost, the running sum of the capacities, the first
  producer whose running sum reaches the demand (the marginal producer, rule
  M-3: the price of the constructed market is its cash cost, looked up and
  never typed), the margins, and the operating rate.  The eight producers are
  a declared teaching construction (rule M-4): no company stands behind any.
\*---------------------------------------------------------------------------*/

import TABLE from "./chemicalCompetitionTable.json";

export const CC_WITNESS = "plant/ammoniaPEQ02_feasibility150bar";
export const CC_CASE_PATH = "tutorials/plant/ammoniaPEQ02_feasibility150bar";

export interface Run {
  productionCostPerKg: number; breakEven_price_ProductNH3: number; breakEven_price_H2Feed: number;
  breakEven_operating_variable: number; breakEven_operating_fixed: number; C_RM: number; C_UT: number;
  FCI: number; NPV: number; revenue: number; IRR: number | null; operatingHours: number;
}
export interface Producer {
  id: string; hydrogen: number; scale: number; source: string;
  annualKg: number; capacity_kt: number; variable: number; variableTurton: number; cash: number; full: number; FCI: number; NPV: number; run: Run;
}
export interface Placed extends Producer { from: number; to: number }
interface Source { phrase: string; page: string; role: string }
interface Table {
  market: { price: number; unitValue: string; low: string; high: string; origin: string };
  sources: Record<string, Source>;
  producers: Producer[];
  priceRunsC: { price: number; NPV: number; IRR: number | null }[];
  golden: Record<string, number>;
}
export const CC_TABLE = TABLE as unknown as Table;
export const MARKET = CC_TABLE.market;

/** PAGE: the producers sorted by cash cost, lowest first (a tie keeps the table's order). */
export const PRODUCERS: readonly Producer[] = [...CC_TABLE.producers].sort((a, b) => a.cash - b.cash);
export const producerById = (id: string): Producer => {
  const p = PRODUCERS.find((x) => x.id === id);
  if (!p) throw new Error(`producer ${id} is not in the table`);
  return p;
};
/** The producer that is the case as shipped (no override): C. */
export const BASE_ID = "C";
/** The producer whose start is the lump of step 6. */
export const LUMP_ID = "B";

/** The hydrogen cost of a producer with the sentence of the case's provenance that carries it (verbatim). */
export const sourceOf = (p: Producer): Source => CC_TABLE.sources[p.source]!;

/** PAGE: the industry as a curve: producers sorted by cash cost, each placed after the running sum of the capacities before it (kt/yr).
 *  `withLump` false leaves producer B out (step 6, before it starts). */
export function industry(withLump = true): Placed[] {
  let at = 0;
  return PRODUCERS.filter((p) => withLump || p.id !== LUMP_ID).map((p) => {
    const q: Placed = { ...p, from: at, to: at + p.capacity_kt };
    at = q.to;
    return q;
  });
}
/** PAGE: the capacity of the industry, kt/yr. */
export const totalCapacity = (ind: readonly Placed[]): number => (ind.length ? ind[ind.length - 1]!.to : 0);

/** The demand knob of steps 3 to 6, kt/yr: from one producer's capacity to nearly the capacity of the eight (the table's total, 3985.8). */
export const DEMAND_KNOB = { id: "demand", min: 300, max: 3900, def: 2300, step: 50 } as const;

/** PAGE (rule M-3): the marginal producer is the first on the curve whose running sum reaches the demand.
 *  CONVENTION ON A BOUNDARY: a demand exactly equal to the running sum at the end of a producer is supplied in full by that producer
 *  (`to >= demand`), which then sets the price.  A demand above the capacity of the industry returns "short": no producer on the
 *  curve can supply it and the curve sets no price (with B off the capacity is below the top of the demand knob). */
export function marginal(ind: readonly Placed[], demand: number): Placed | "short" {
  return ind.find((p) => p.to >= demand) ?? "short";
}
/** PAGE: the price of the constructed market at a demand: the cash cost of the marginal producer (the MEDIUM-TERM price: it covers the
 *  cash cost of the last plant needed); null when the industry is short of capacity. */
export function marketPrice(ind: readonly Placed[], demand: number): number | null {
  const m = marginal(ind, demand);
  return m === "short" ? null : m.cash;
}
/** PAGE: the SHORT-RUN floor at a demand: the direct variable cost of the marginal producer, below which that plant is better closed. */
export function shortRunFloor(ind: readonly Placed[], demand: number): number | null {
  const m = marginal(ind, demand);
  return m === "short" ? null : m.variable;
}
/** PAGE: the price a live run is asked at, the cash cost rounded to four decimals (the generator ran the same prices). */
export const runPrice = (price: number): number => Math.round(price * 1e4) / 1e4;
/** PAGE: the industry operating rate: the demand over the PRODUCTION of the industry at the declared stream factor (the widths are the
 *  engine's annual productions, not a nameplate), at most one. */
export const operatingRate = (ind: readonly Placed[], demand: number): number => Math.min(1, demand / totalCapacity(ind));

export type Verdict = "stops" | "cashLoss" | "cashOnly" | "earns";
export const VERDICT_TEXT: Readonly<Record<Verdict, string>> = {
  stops: "stops: the price is below the variable cost",
  cashLoss: "runs at a cash loss: the price is between the variable and the cash cost",
  cashOnly: "covers its cash cost and not the cost of capital: the price is between the cash and the full cost",
  earns: "earns the cost of capital: the price is at or above the full cost",
};
/** PAGE: what a producer does at a price (M-2: three costs, three questions). */
export function verdict(p: Producer, price: number): Verdict {
  if (price < p.variable) return "stops";
  if (price < p.cash) return "cashLoss";
  if (price < p.full) return "cashOnly";
  return "earns";
}

export interface Standing { producer: Placed; share: number; marginCash: number; marginFull: number; verdict: Verdict | "out" }
/** PAGE: for every producer, the share of its capacity the demand uses and, if it runs, its margins over the cash and the full cost at a price. */
export function standing(ind: readonly Placed[], demand: number, price: number): Standing[] {
  return ind.map((p) => {
    const share = Math.max(0, Math.min(1, (demand - p.from) / p.capacity_kt));
    return { producer: p, share, marginCash: price - p.cash, marginFull: price - p.full, verdict: share > 0 ? verdict(p, price) : "out" };
  });
}

/** The recorded run of producer C at a price (the generator's `priceRunsC`); null when none was recorded at that price. */
export function recordedRun(price: number): { NPV: number; IRR: number | null } | null {
  return CC_TABLE.priceRunsC.find((r) => r.price === runPrice(price)) ?? null;
}
/** The golden row `kpi economics <key>` of the case, as the generator read it from the case's expected file. */
export const goldenRow = (key: string): number | undefined => CC_TABLE.golden[key];

/** PAGE: points of chart 2: the demand swept from a tenth of the capacity to the capacity, with the price and the margin of C over its cash cost. */
export function sweepRate(ind: readonly Placed[], n = 40): { rate: number; price: number; marginC: number }[] {
  const cap = totalCapacity(ind), c = producerById(BASE_ID).cash;
  const out: { rate: number; price: number; marginC: number }[] = [];
  for (let i = 0; i <= n; i++) {
    const rate = 0.1 + 0.9 * i / n;
    const price = marketPrice(ind, rate * cap) ?? ind[ind.length - 1]!.cash;   // at rate 1 the last producer is marginal (boundary convention)
    out.push({ rate, price, marginC: price - c });
  }
  return out;
}

/** PAGE: the part of the cash cost that is not the direct variable cost, per kg (it holds the fixed cost without depreciation and Turton's general-expense factor). */
export const cashMinusVariable = (p: Producer): number => p.cash - p.variable;

/** PAGE: the capacity of the lump (producer B) over the capacity of the other producers together. */
export function lumpOverRest(): number {
  return producerById(LUMP_ID).capacity_kt / totalCapacity(industry(false));
}
/** The shipped case's price of the product, EUR/kg (the public price). */
export const PUBLIC_PRICE = MARKET.price;
export const ENGINE_NOTE = "native runs of the shipped case under scalar overrides, recorded by bin/curate/c779_cost_curve.py";

/** PAGE: how many producers of the industry are in each state at a price (the finding of step 5 is read from this). */
export function verdictCounts(ind: readonly Placed[], price: number): Record<Verdict, number> {
  const c: Record<Verdict, number> = { stops: 0, cashLoss: 0, cashOnly: 0, earns: 0 };
  for (const p of ind) c[verdict(p, price)] += 1;
  return c;
}
