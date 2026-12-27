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
  compete" shows (BACKLOG C1000, slice K1, design
  docs/design/c779-how-chemical-companies-compete.md), read from ONE generated
  table:

    chemicalCompetitionTable.json   native runs of tutorials/plant/
        ammoniaPEQ02_feasibility150bar, eight times, under two scalar overrides
        (the price of the hydrogen bought at the fence, the scale of the plant),
        of producer C at the prices a live run of the page can be asked at, of a
        formula price moved by a sensitivity on the hydrogen, and of the price of
        electricity in EUR/GJ (bin/curate/c779_cost_curve.py).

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
  annualProductMass: number; directVariableCostPerKg: number; variableCostPerKg: number; C_WT: number; C_OL: number;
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
  scaleRuns: { scale: number; FCI: number; cash: number; full: number; costExtrapolations: { locus: string; message: string }[] }[];
  hydrogenRuns: { hydrogen: number; cash: number; full: number; breakEven_price_H2Feed: number; C_RM: number; NPV: number }[];
  h2PerKgProduct: number;
  rateRuns: { rate: number; price: number; cash: number; full: number; C_RM: number; C_UT: number; NPV: number; revenue: number;
    breakEven_operating_variable: number; breakEven_operating_fixed: number }[];
  indexedRuns: { hydrogen: number; share: number; price: number; NPV: number }[];
  indexedBase: { hydrogen: number; price: number };
  indexedFormulas: { share: number; base: number; coefficient: number }[];
  electricity: { baseEurPerGJ: number; kW: number; eurPerHour: number; operatingHours: number; NPV: number; runs: { eurPerMWh: number; eurPerGJ: number; NPV: number }[] };
  specialty: { case: string; path: string; rows: Record<string, number> }[];
  royalty: { rate: number; basis: string; expiry: number; source: string; case: string; rows: Record<string, number> };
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

/** The bills of a producer per kilogram, and the three engine rows they add up to.  The bills are engine rows over the engine's `annualProductMass` (a hand
 *  division); `directVariableCostPerKg`, `variableCostPerKg` and `productionCostPerKg` are the run's own rows (C1000 E1), beside the hand sums.
 *  The factors 1.23, 0.180 and 2.73 are the costing method's (Theory Guide par:cost-per-kg). */
export interface CostBuild { bills: { label: string; perKg: number }[]; billsByHand: number; bills_run: number; variableByHand: number; variable_run: number;
  labor: number; capitalShare: number; cashByHand: number; cash_run: number }
export function costBuild(p: Producer): CostBuild {
  const m = p.run.annualProductMass, r = p.run;
  const bills = [{ label: "raw materials", perKg: r.C_RM / m }, { label: "utilities, less the steam sold", perKg: r.C_UT / m }, { label: "waste treatment", perKg: r.C_WT / m }];
  const sum = bills.reduce((s, b) => s + b.perKg, 0), labor = 2.73 * r.C_OL / m, capitalShare = 0.18 * r.FCI / m;
  return { bills, billsByHand: sum, bills_run: r.directVariableCostPerKg, variableByHand: 1.23 * sum, variable_run: r.variableCostPerKg,
    labor, capitalShare, cashByHand: 1.23 * sum + labor + capitalShare, cash_run: r.productionCostPerKg };
}

/** PAGE: the capacity of the lump (producer B) over the capacity of the other producers together. */
export function lumpOverRest(): number {
  return producerById(LUMP_ID).capacity_kt / totalCapacity(industry(false));
}
/** The shipped case's price of the product, EUR/kg (the public price). */
export const PUBLIC_PRICE = MARKET.price;
export const ENGINE_NOTE = "native runs of the shipped case with single values changed, recorded";

/** PAGE: how many producers of the industry are in each state at a price (the finding of step 5 is read from this). */
export function verdictCounts(ind: readonly Placed[], price: number): Record<Verdict, number> {
  const c: Record<Verdict, number> = { stops: 0, cashLoss: 0, cashOnly: 0, earns: 0 };
  for (const p of ind) c[verdict(p, price)] += 1;
  return c;
}


// ======================================================================================================================
//  K2 -- steps 7 to 10 and the geography step.  Every number is a row of a recorded run of the same table; what follows is
//  the PAGE's arithmetic on those rows (each function marked `page`), and the knobs with their domains.
// ======================================================================================================================

const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;

// ---- step 7: scale and feedstock ----------------------------------------------------------------------------------
/** The scales run at hydrogen 2.0, with the cost extrapolations the engine announced at each (its own EXTRAPOLATIONS AND VALIDITY block). */
export const SCALE_RUNS = CC_TABLE.scaleRuns;
/** The pairs of adjacent scales whose capital exponent the page shows: both ends at or between 0.5 and 2 times the shipped plant. */
export const SCALE_PAIRS: readonly (readonly [number, number])[] = [[0.5, 1], [1, 2]];
export const scaleRun = (s: number): Table["scaleRuns"][number] => {
  const r = SCALE_RUNS.find((x) => near(x.scale, s));
  if (!r) throw new Error(`scale ${s} was not run`);
  return r;
};
/** PAGE: the capital exponent between two scales, n = ln(FCI_b / FCI_a) / ln(s_b / s_a), from two engine rows. */
export function scaleExponent(a: number, b: number): number {
  return Math.log(scaleRun(b).FCI / scaleRun(a).FCI) / Math.log(b / a);
}
/** PAGE: the fall of the cash cost over a range of scales, as a fraction of the cash cost at the first. */
export const cashFall = (a: number, b: number): number => 1 - scaleRun(b).cash / scaleRun(a).cash;
/** The hydrogen knob of step 7, EUR/kg (the grid of the recorded runs). */
export const HYDROGEN_KNOB = { id: "hydrogen", min: 1.5, max: 10, def: 2, step: 0.5 } as const;
export const hydrogenRecorded = (h: number): Table["hydrogenRuns"][number] | null => CC_TABLE.hydrogenRuns.find((r) => near(r.hydrogen, h)) ?? null;
/** PAGE: the slope of the cash cost with the hydrogen price over the whole recorded grid (EUR/kg per EUR/kg): it is the hydrogen bought per kg of product times
 *  Turton's factor on the raw-material bill, read from two engine rows. */
export function cashSlope(): number {
  const g = CC_TABLE.hydrogenRuns;
  const a = g[0]!, b = g[g.length - 1]!;
  return (b.cash - a.cash) / (b.hydrogen - a.hydrogen);
}
/** The hydrogen bought per kg of ammonia: the slope of the engine's raw-material bill with the hydrogen price over the annual production. */
export const H2_PER_KG = CC_TABLE.h2PerKgProduct;
/** The hydrogen override of a live run (the SECOND `price` of constant/economics is the hydrogen). */
export const hydrogenOverrideValue = (h: number): number => Math.round(h * 1e4) / 1e4;

/** The price of the electricity of producer C moved in its own unit by the case's sensitivity (engine rows), and the electricity bought. */
export const ELECTRICITY = CC_TABLE.electricity;
/** The rows of the electricity table: the runs of the sensitivity and the case at its own price. */
export const powerRows = (): { eurPerMWh: number; eurPerGJ: number; NPV: number }[] =>
  [...ELECTRICITY.runs, { eurPerMWh: 3.6 * ELECTRICITY.baseEurPerGJ, eurPerGJ: ELECTRICITY.baseEurPerGJ, NPV: ELECTRICITY.NPV }].sort((a, b) => a.eurPerMWh - b.eurPerMWh);
/** PAGE: electricity bought per kilogram of ammonia, kWh/kg, and its bill per kilogram, EUR/kg (engine rows over the engine's production). */
export const electricityPerKg = (): { kWh: number; eur: number } => {
  const m = producerById(BASE_ID).run.annualProductMass / ELECTRICITY.operatingHours;   // kg/h
  return { kWh: ELECTRICITY.kW / m, eur: ELECTRICITY.eurPerHour / m };
};

// ---- step 8: commodity against specialty ----------------------------------------------------------------------------
export interface CostShare { label: string; path: string; variable: number; fixed: number; share: number; cashPerKg: number; operatingBreakEven: number | null }
/** PAGE: the share of the yearly cost that is variable, V / (V + F), on the engine's break-even rows of the same costing method. */
export const variableShare = (variable: number, fixed: number): number => variable / (variable + fixed);
/** The three cases of step 8: the ammonia of producer C (its own run's rows) and the two tablet plants (golden rows read by the generator). */
export function costShares(): CostShare[] {
  const c = producerById(BASE_ID);
  const rows: CostShare[] = [{
    label: "ammonia, producer C", path: CC_CASE_PATH, variable: c.run.breakEven_operating_variable, fixed: c.run.breakEven_operating_fixed,
    share: variableShare(c.run.breakEven_operating_variable, c.run.breakEven_operating_fixed), cashPerKg: c.cash, operatingBreakEven: null,
  }];
  for (const s of CC_TABLE.specialty) {
    rows.push({ label: s.case, path: s.path, variable: s.rows.breakEven_operating_variable!, fixed: s.rows.breakEven_operating_fixed!,
      share: variableShare(s.rows.breakEven_operating_variable!, s.rows.breakEven_operating_fixed!), cashPerKg: s.rows.productionCostPerKg!,
      operatingBreakEven: s.rows.breakEven_operating_fraction ?? null });
  }
  return rows;
}

// ---- step 10: contracts -----------------------------------------------------------------------------------------------
/** The operating-rate knob of step 10 (the engine's stream factor of the plant), at the hydrogen cost of producer A. */
export const RATE_KNOB = { id: "operatingRate", min: 0.5, max: 0.95, def: 0.9, step: 0.05 } as const;
export const RATE_BASE_HYDROGEN = CC_TABLE.indexedBase.hydrogen;
export const rateValue = (r: number): number => Math.round(r * 100) / 100;
export const rateRecorded = (rate: number, price: number): Table["rateRuns"][number] | null =>
  CC_TABLE.rateRuns.find((r) => near(r.rate, rateValue(rate)) && near(r.price, price)) ?? null;
/** The two product prices of the volume family: the case's public price and the highest monthly import unit value. */
export const RATE_PRICES = [PUBLIC_PRICE, 0.692] as const;
/** PAGE: the spread of the plant's net present value over the operating rates of the knob at one price: the volume exposure of the seller (M EUR). */
export function volumeExposure(price: number): { lo: number; hi: number; span: number } {
  const v = CC_TABLE.rateRuns.filter((r) => near(r.price, price)).map((r) => r.NPV / 1e6);
  return { lo: Math.min(...v), hi: Math.max(...v), span: Math.max(...v) - Math.min(...v) };
}
/** The minimum-paid-fraction knob of the take-or-pay arithmetic on the bought feed (a share of the feed bill at the declared stream factor). */
export const MIN_PAID_KNOB = { id: "minPaid", min: 0.5, max: 1, def: 0.9, step: 0.05 } as const;
/** PAGE: take-or-pay on the hydrogen and nitrogen bought over the fence.  The feed bill at the operating rate is the engine's C_RM; the clause obliges the
 *  plant to pay for a share of the bill at the declared stream factor whatever it takes: paid = max(C_RM(rate), minPaid x C_RM(declared)); the difference is
 *  the cost of gas paid and not taken (EUR/yr).  It protects the SELLER OF THE FEED and moves the volume risk to the ammonia plant. */
export function takeOrPay(rate: number, minPaid: number): { taken: number; paid: number; notTaken: number; perKg: number } | null {
  const at = rateRecorded(rate, RATE_PRICES[1]), ref = rateRecorded(RATE_KNOB.def, RATE_PRICES[1]);
  if (!at || !ref) return null;
  const paid = Math.max(at.C_RM, minPaid * ref.C_RM);
  const kg = at.revenue / at.price;
  return { taken: at.C_RM, paid, notTaken: paid - at.C_RM, perKg: (paid - at.C_RM) / kg };
}
/** The pass-through of the formula-price families: the hydrogens and the shares run. */
export const INDEXED_HYDROGENS: readonly number[] = [...new Set(CC_TABLE.indexedRuns.map((r) => r.hydrogen))];
export const INDEXED_SHARES: readonly number[] = [...new Set(CC_TABLE.indexedRuns.map((r) => r.share))];
/** The formula price as the case declares it, `price { base; coefficient; stream H2Feed; }`: the coefficient is the share times the hydrogen bought per kg of
 *  product, and the base makes the price equal the base price at the base hydrogen cost. */
export const formulaOf = (share: number): { share: number; base: number; coefficient: number } => {
  const f = CC_TABLE.indexedFormulas.find((x) => near(x.share, share));
  if (!f) throw new Error(`share ${share} was not run`);
  return f;
};
/** BY HAND: the product price the formula gives at a hydrogen cost.  In the recorded runs the engine evaluates it, moved by one sensitivity on the hydrogen;
 *  a live run is asked at this number, both prices written as plain numbers. */
export function indexedPrice(h: number, share: number): number {
  const f = formulaOf(share);
  return f.base + f.coefficient * h;
}
export const indexedRecorded = (h: number, share: number): Table["indexedRuns"][number] | null =>
  CC_TABLE.indexedRuns.find((r) => near(r.hydrogen, h) && near(r.share, share)) ?? null;
/** The share at which the indexed price covers the hydrogen alone: 1 (the share of 1.23 is Turton's factor on the raw-material bill, an allocation of the estimate). */
export const SHARE_HYDROGEN_ONLY = 1;

// ---- geography ----------------------------------------------------------------------------------------------------------
export type Region = 1 | 2;
/** The declared split of the eight producers between two regions (a teaching construction): region 1 holds the four producers whose hydrogen is the cheapest, region 2 the four dearest. */
export const REGION_OF: Readonly<Record<string, Region>> = { A: 1, B: 1, C: 1, D: 1, E: 2, F: 2, G: 2, H: 2 };
export const REGION_NAME: Readonly<Record<Region, string>> = { 1: "region 1 (cheap hydrogen)", 2: "region 2 (dear hydrogen)" };
/** The knobs of the geography step.  Freight is per tonne (EUR/t), the duty is ad valorem on the customs value (a fraction), the demands are per region (kt/yr). */
export const FREIGHT_KNOB = { id: "freight", min: 0, max: 600, def: 100, step: 10 } as const;
export const DUTY_KNOB = { id: "duty", min: 0, max: 0.1, def: 0.05, step: 0.005 } as const;
export const DEMAND1_KNOB = { id: "demandRegion1", min: 300, max: 2400, def: 1000, step: 50 } as const;
export const DEMAND2_KNOB = { id: "demandRegion2", min: 300, max: 2400, def: 1700, step: 50 } as const;
/** PAGE: producers of a region sorted by cash cost, placed side by side (its own merit order). */
export function regionOrder(r: Region): Placed[] {
  let at = 0;
  return PRODUCERS.filter((p) => REGION_OF[p.id] === r).map((p) => { const q: Placed = { ...p, from: at, to: at + p.capacity_kt }; at = q.to; return q; });
}
/** PAGE: the cash cost of the producer that supplies the Q-th kt of a merit order (the marginal unit at Q); null above the capacity or at zero. */
export function unitCost(order: readonly Placed[], q: number): number | null {
  if (q <= 0) return null;
  return order.find((p) => p.to >= q)?.cash ?? null;
}
/** PAGE: the delivered (duty-paid) cost of one unit shipped from a gate cost: (FOB + freight) x (1 + duty), freight in EUR/t -> EUR/kg. */
export const deliveredCost = (fob: number, freightPerTonne: number, duty: number): number => (fob + freightPerTonne / 1000) * (1 + duty);
/** PAGE: export parity (netback) at the exporter's gate from a duty-paid price at the destination: P / (1 + duty) - freight. */
export const netbackAt = (destPrice: number, freightPerTonne: number, duty: number): number => destPrice / (1 + duty) - freightPerTonne / 1000;

export interface Trade {
  short: boolean;
  /** kt/yr shipped from region 1 to region 2 when positive, from 2 to 1 when negative. */
  flow: number;
  production: Record<Region, number>;
  /** Prices at the gate of each region's marginal producer, EUR/kg (null when a region produces nothing). */
  gatePrice: Record<Region, number | null>;
  /** Price paid by the customers of each region: local marginal cost or the import parity, whichever is higher. */
  price: Record<Region, number | null>;
  /** The region that imports, and what sets its price: "import parity" (the delivered cost of the marginal exporter) or "local" (its own marginal producer). */
  importer: Region | null;
  setBy: "none" | "import parity" | "local";
  /** Why the flow stops: the exporter's capacity, the importer's demand, or a delivered cost above the displaced local producer. */
  stoppedBy: "no trade" | "capacity" | "demand" | "price";
  /** The delivered cost of the marginal exported unit (the import parity) and of the NEXT unit the exporter could ship (the bound the price keeps). */
  importParity: number | null;
  nextDelivered: number | null;
  /** Netback at the exporter's gate of the importer's price. */
  netback: number | null;
}
/** PAGE: the equilibrium of two regions with inelastic demands, one freight and one duty, as a TRANSPORT PROBLEM.  Units move from the exporter to the
 *  importer, one kt/yr at a time, while the delivered cost of the next unit of the exporter (its marginal cash cost + freight, x (1 + duty)) is below the cost of the
 *  local unit it displaces at the importer; both merit orders are filled in order of cash cost.  Never two separate lookups: a lookup per region would price the
 *  importer on its own curve whenever trade flows.  The price of the importer is the larger of its local marginal cost and the import parity. */
export function tradeEquilibrium(o1: readonly Placed[], o2: readonly Placed[], d1: number, d2: number, freightPerTonne: number, duty: number): Trade {
  const cap = (o: readonly Placed[]): number => (o.length ? o[o.length - 1]!.to : 0);
  const orders: Record<Region, readonly Placed[]> = { 1: o1, 2: o2 };
  const dem: Record<Region, number> = { 1: d1, 2: d2 };
  const empty: Trade = { short: true, flow: 0, production: { 1: 0, 2: 0 }, gatePrice: { 1: null, 2: null }, price: { 1: null, 2: null }, importer: null,
    setBy: "none", stoppedBy: "no trade", importParity: null, nextDelivered: null, netback: null };
  if (d1 + d2 > cap(o1) + cap(o2) + 1e-9) return empty;
  const ship = (from: Region, to: Region): { q: number; stop: Trade["stoppedBy"] } => {
    //  A region whose demand exceeds its own production capacity must import the excess whatever the price: those units are not tested.
    let q = Math.max(0, dem[to] - cap(orders[to]));
    for (;;) {
      const next = unitCost(orders[from], dem[from] + q + 1);
      if (next === null) return { q, stop: q > 0 ? "capacity" : "no trade" };
      const displaced = unitCost(orders[to], dem[to] - q);
      if (dem[to] - q < 1) return { q, stop: q > 0 ? "demand" : "no trade" };
      if (displaced === null) return { q, stop: q > 0 ? "demand" : "no trade" };
      if (!(deliveredCost(next, freightPerTonne, duty) < displaced)) return { q, stop: q > 0 ? "price" : "no trade" };
      q += 1;
    }
  };
  const east = ship(1, 2), west = ship(2, 1);
  const exporter: Region | null = east.q > 0 ? 1 : west.q > 0 ? 2 : null;
  const imp: Region | null = exporter === null ? null : exporter === 1 ? 2 : 1;
  const q = exporter === null ? 0 : exporter === 1 ? east.q : west.q;
  const stop = exporter === null ? "no trade" : exporter === 1 ? east.stop : west.stop;
  const prod: Record<Region, number> = { 1: d1, 2: d2 };
  if (exporter !== null && imp !== null) { prod[exporter] += q; prod[imp] -= q; }
  const gate: Record<Region, number | null> = { 1: unitCost(o1, prod[1]), 2: unitCost(o2, prod[2]) };
  const price: Record<Region, number | null> = { 1: gate[1], 2: gate[2] };
  let setBy: Trade["setBy"] = "none", parity: number | null = null, nextDel: number | null = null, nb: number | null = null;
  if (exporter !== null && imp !== null) {
    parity = deliveredCost(gate[exporter]!, freightPerTonne, duty);
    const nx = unitCost(orders[exporter], prod[exporter] + 1);
    nextDel = nx === null ? null : deliveredCost(nx, freightPerTonne, duty);
    const local = gate[imp];
    price[imp] = local === null ? parity : Math.max(local, parity);
    setBy = local === null || parity >= local ? "import parity" : "local";
    nb = netbackAt(price[imp]!, freightPerTonne, duty);
  }
  return { short: false, flow: exporter === 1 ? q : exporter === 2 ? -q : 0, production: prod, gatePrice: gate, price, importer: imp, setBy, stoppedBy: stop,
    importParity: parity, nextDelivered: nextDel, netback: nb };
}
/** PAGE: who serves which market.  The units an exporter ships are the LAST ones it produces (its marginal units); per producer: kt/yr produced, shipped abroad. */
export function serving(o1: readonly Placed[], o2: readonly Placed[], t: Trade): { id: string; region: Region; produced: number; shipped: number }[] {
  const out: { id: string; region: Region; produced: number; shipped: number }[] = [];
  for (const r of [1, 2] as Region[]) {
    const order = r === 1 ? o1 : o2;
    const prod = t.production[r];
    const shipped = t.flow !== 0 && ((t.flow > 0 && r === 1) || (t.flow < 0 && r === 2)) ? Math.abs(t.flow) : 0;
    for (const p of order) {
      const produced = Math.max(0, Math.min(p.to, prod) - p.from);
      const lo = Math.max(p.from, prod - shipped), hi = Math.min(p.to, prod);
      out.push({ id: p.id, region: r, produced, shipped: Math.max(0, hi - lo) });
    }
  }
  return out;
}
/** PAGE: the freight per tonne as a share of the cash cost of the cheapest producer: the figure that decides whether a product has regional prices (the gap between
 *  regions is bounded by freight and duty, so a product with freight small against its price has one price and a product with freight large against its price
 *  has prices of its own). */
export const freightShare = (freightPerTonne: number): number => (freightPerTonne / 1000) / PRODUCERS[0]!.cash;

// ---- step 11: licensing -------------------------------------------------------------------------------------------------
/** PAGE: the royalty of `economics04` per year inside its window, the engine's total over the engine's years, and per kg of nothing: the case is a powder, so no
 *  per-kg figure is formed here. */
export const royaltyPerYear = (): number => CC_TABLE.royalty.rows.royalty_total! / CC_TABLE.royalty.rows.royalty_years!;
/** PAGE: the royalty total over the case's cost of manufacture without depreciation (a ratio of two engine rows of the same run). */
export const royaltyOverCash = (): number => royaltyPerYear() / CC_TABLE.royalty.rows.COM_d!;
export const ROYALTY = CC_TABLE.royalty;

// ---- step 12: barriers to entry ------------------------------------------------------------------------------------------
/** PAGE: the capital a new entrant must commit at the scale of each recorded plant, M EUR (FCI rows). */
export const entryCapital = (): { scale: number; FCI: number }[] => SCALE_RUNS.map((r) => ({ scale: r.scale, FCI: r.FCI }));
/** PAGE: the fixed capital of the largest lump (producer B) against the shipped plant (producer C) (the ratio of two engine rows). */
export const lumpCapitalOverBase = (): number => producerById(LUMP_ID).FCI / producerById(BASE_ID).FCI;

// ---- helpers of the problems and of the questions table ------------------------------------------------------------------
/** PAGE: the freight (EUR/t) at which the delivered cost of a producer into the other region equals a given cost, at a duty: tau = target / (1 + duty) - cash. */
export const breakEvenFreight = (cash: number, target: number, duty: number): number => (target / (1 + duty) - cash) * 1000;
/** PAGE: the share of the hydrogen cost that holds the net present value at its base-hydrogen value, at a hydrogen cost.  The net present value is LINEAR in the
 *  product price (two recorded runs at one hydrogen cost fix the line, and the other shares of the family lie on it: held by a test). */
export function shareToHoldNpv(h: number): number | null {
  const base = indexedRecorded(CC_TABLE.indexedBase.hydrogen, 0), r0 = indexedRecorded(h, 0), r1 = indexedRecorded(h, 1);
  if (!base || !r0 || !r1) return null;
  return (base.NPV - r0.NPV) / (r1.NPV - r0.NPV);
}
/** Override lists of the live runs, exported so a test applies them to the shipped dictionaries. */
export const economicsOverrides = (price: number | null, hydrogen: number | null): { file: string; key: string; value: number; occurrence: number }[] => [
  ...(price === null ? [] : [{ file: "constant/economics", key: "price", value: Math.round(price * 1e10) / 1e10, occurrence: 1 }]),
  ...(hydrogen === null ? [] : [{ file: "constant/economics", key: "price", value: hydrogenOverrideValue(hydrogen), occurrence: 2 }]),
];
export const rateOverride = (rate: number): { file: string; key: string; value: number; occurrence: number } =>
  ({ file: "system/postDict", key: "streamFactor", value: rateValue(rate), occurrence: 1 });
