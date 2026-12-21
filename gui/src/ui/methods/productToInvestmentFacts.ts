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


/*---------------------------------------------------------------------------*\
  productToInvestmentFacts -- what the chapter "From product to investment"
  reads from one engine run, and the arithmetic of its problems.

  THE WITNESS
    plant   steady/economics/economics01_esterification_dcf (choupoSolve): an
            ethyl-acetate plant (reactor, heater, flash drum) taken through
            sizing, costing and the economic appraisal.  The run publishes the
            three streams it prices (feed, vapProd, liqProd), the appraisal
            (kpis.economics and the economics object of the result: revenue,
            raw-material and utility bills, gross margins, capital, cost of
            manufacture, net present value, the loss-year credit, the
            hours on stream and where they came from, the price of each stream
            with its kind) and the sentences of its log.

  NO ECONOMIC QUANTITY IS EVALUATED HERE.  The stream factor, the annual
  quantities, the raw-material bill formed again from flow, price and hours, the
  two ratios of the economic potential, the annualised capital, the multiple of
  the capital that a year of operation costs and the net present value without
  the loss credit are the page's declared arithmetic on the engine's numbers.
\*---------------------------------------------------------------------------*/

import type { RunResult } from "../../adapters/SolverAdapter.js";
import { P2I_PROBLEM_DATA } from "./productToInvestmentLesson.js";

export const P2I_CASE = "steady/economics/economics01_esterification_dcf";
/** The streams the case prices (constant/economics) and the third that leaves with no price. */
export const FEED = "feed";
export const PRODUCT = "vapProd";
export const OTHER = "liqProd";
/** Hours in a year, the page's declaration (the engine's stream factor is hours over this). */
export const HOURS_PER_YEAR = 8760;
export const SECONDS_PER_HOUR = 3600;

const fin = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export interface PricedStream { name: string; role: string; price: number; unit: string; kind: string; origin: string; costYear: string }

/** ENGINE: the appraised plant as the run publishes it. */
export interface Plant {
  feedKgS: number; productKgS: number; otherKgS: number;
  hours: number; hoursFrom: string;
  revenue: number; rawMaterials: number; utilities: number; potential: number; potentialUtilities: number;
  fixedCapital: number; workingCapital: number; totalCapital: number; operating: number;
  npv: number; irr: number | null; discountedPayback: number | null; simplePayback: number | null;
  discountRate: number; projectLife: number; taxRate: number; lossYears: number; creditNpv: number; credit: number;
  accLo: number; accHi: number; estimateClass: number;
  prices: Readonly<Record<string, PricedStream>>;
}

export function plant(r: RunResult | null | undefined): Plant | null {
  const e = r?.economics;
  const k = r?.kpis?.["economics"];
  if (!e || !k) return null;
  const flow = (name: string): number | null => fin(r?.streams?.find((s) => s.name === name)?.F_mass);
  const feed = flow(FEED), prod = flow(PRODUCT), other = flow(OTHER);
  const need = [feed, prod, other, fin(e.operatingHours), fin(e.revenue), fin(k["C_RM"]), fin(k["C_UT"]), fin(k["grossMargin_RM"]),
    fin(k["grossMargin_RM_UT"]), fin(e.FCI), fin(e.WC), fin(e.TCI), fin(e.COM_d), fin(e.NPV), fin(e.discountRate), fin(e.projectLife),
    fin(e.taxRate), fin(k["lossYears"]), fin(k["taxCreditOnLoss_NPV"]), fin(k["taxCreditOnLoss"])];
  if (need.some((x) => x === null)) return null;
  const prices: Record<string, PricedStream> = {};
  for (const o of e.priceOrigins ?? []) prices[o.name] = { name: o.name, role: o.role, price: o.price, unit: o.unit, kind: o.kind, origin: o.origin, costYear: o.costYear };
  if (!prices[FEED] || !prices[PRODUCT]) return null;
  return {
    feedKgS: feed!, productKgS: prod!, otherKgS: other!, hours: e.operatingHours!, hoursFrom: e.operatingHoursFrom ?? "",
    revenue: e.revenue, rawMaterials: k["C_RM"]!, utilities: k["C_UT"]!, potential: k["grossMargin_RM"]!, potentialUtilities: k["grossMargin_RM_UT"]!,
    fixedCapital: e.FCI, workingCapital: e.WC, totalCapital: e.TCI, operating: e.COM_d,
    npv: e.NPV, irr: e.IRR, discountedPayback: e.discountedPayback, simplePayback: e.simplePayback,
    discountRate: e.discountRate, projectLife: e.projectLife, taxRate: e.taxRate, lossYears: k["lossYears"]!,
    creditNpv: k["taxCreditOnLoss_NPV"]!, credit: k["taxCreditOnLoss"]!,
    accLo: e.accLo, accHi: e.accHi, estimateClass: e.estimateClass, prices,
  };
}

/** ENGINE: the sentences of the log the chapter quotes, verbatim; null where the log has none. */
export interface LogSentences { hours: string | null; potential: string | null; potentialUtilities: string | null; lossCredit: string | null; irr: string | null }

export function logSentences(r: RunResult | null | undefined): LogSentences {
  const lines = (r?.log ?? "").split("\n").map((l) => l.trim());
  const pick = (rx: RegExp): string | null => lines.find((l) => rx.test(l)) ?? null;
  return {
    hours: pick(/^Operating hours H = /),
    potential: pick(/^R - C_RM\s+=/),
    potentialUtilities: pick(/^R - C_RM - C_UT\s+=/),
    lossCredit: pick(/^\[assumed\] economics: \d+ operating year\(s\) have a NEGATIVE taxable income/),
    irr: pick(/^IRR\s+=/),
  };
}

// ---- the page's arithmetic ----------------------------------------------------------------

/** PAGE: the stream factor, hours over the hours of a year. */
export function streamFactor(p: Plant): number { return p.hours / HOURS_PER_YEAR; }
/** PAGE: the annual quantity of a stream, kg per year. */
export function annualKg(p: Plant, kgS: number): number { return kgS * SECONDS_PER_HOUR * p.hours; }
/** PAGE: the feed less the two product streams, kg/s: the closure of the mass of the boundary. */
export function massGap(p: Plant): number { return p.feedKgS - p.productKgS - p.otherKgS; }
/** PAGE: the raw-material bill formed from the flow, the price and the hours, EUR per year. */
export function rawMaterialBill(p: Plant): number { return annualKg(p, p.feedKgS) * p.prices[FEED]!.price; }
/** PAGE: the revenue formed the same way from the priced product. */
export function productRevenue(p: Plant): number { return annualKg(p, p.productKgS) * p.prices[PRODUCT]!.price; }
/** PAGE: the revenue less the raw-material bill, EUR per year. */
export function potentialFromParts(p: Plant): number { return p.revenue - p.rawMaterials; }
/** PAGE: the mass of priced product per mass of feed. */
export function pricedYield(p: Plant): number { return p.productKgS / p.feedKgS; }
/** PAGE: the price of the feed over the price of the product: the yield at which the potential is zero. */
export function thresholdYield(p: Plant): number { return p.prices[FEED]!.price / p.prices[PRODUCT]!.price; }
/** PAGE: the fraction of the mass that leaves the boundary which carries a price. */
export function pricedFraction(p: Plant): number { return p.productKgS / (p.productKgS + p.otherKgS); }

export interface Level { id: string; label: string; perYear: number; from: "engine" | "page" }
/** The annual money at each level of the hierarchy, largest first.  Raw materials and utilities are the
 *  engine's; the fixed capital spread evenly over the project life is the page's. */
export function levels(p: Plant): Level[] {
  const rows: Level[] = [
    { id: "raw", label: "raw materials", perYear: p.rawMaterials, from: "engine" },
    { id: "utilities", label: "utilities", perYear: p.utilities, from: "engine" },
    { id: "capital", label: "fixed capital spread over the project life", perYear: p.fixedCapital / p.projectLife, from: "page" },
  ];
  return rows.sort((a, b) => b.perYear - a.perYear);
}
/** PAGE: an amount as a fraction of the raw-material bill. */
export function shareOfRaw(p: Plant, x: number): number { return x / p.rawMaterials; }
/** PAGE: the annual cost of manufacture as a multiple of the total capital. */
export function theta(p: Plant): number { return p.operating / p.totalCapital; }
/** PAGE: the total capital as a fraction of one year of raw materials. */
export function capitalOverRaw(p: Plant): number { return p.totalCapital / p.rawMaterials; }
/** PAGE: the net present value without the credit of the loss years: the engine's sum less the credit's share of it. */
export function npvWithoutCredit(p: Plant): number { return p.npv - p.creditNpv; }

// ---- the problems ----------------------------------------------------------------------

export const P2I_PROBLEM = P2I_PROBLEM_DATA;

export function solveCapacity(): { hours: number; tonnes: number; revenue: number; hoursShort: number; revenueShort: number } {
  const c = P2I_PROBLEM.capacity;
  const hours = c.f * HOURS_PER_YEAR;
  const kg = c.mdot * SECONDS_PER_HOUR * hours;
  const hoursShort = hours - 3 * 7 * 24;
  return { hours, tonnes: kg / 1000, revenue: kg * c.price, hoursShort, revenueShort: c.mdot * SECONDS_PER_HOUR * hoursShort * c.price };
}
export function solvePotential(): { potential: number; zeroAt: number; revenueProduct: number; revenueBy: number; bill: number } {
  const q = P2I_PROBLEM.potential;
  const k = SECONDS_PER_HOUR * q.f * HOURS_PER_YEAR;
  const bill = q.feed.mdot * q.feed.price * k;
  const revenueProduct = q.product.mdot * q.product.price * k;
  const revenueBy = q.by.mdot * q.by.price * k;
  return { potential: revenueProduct + revenueBy - bill, zeroAt: (q.feed.mdot * q.feed.price - q.by.mdot * q.by.price) / q.product.price, revenueProduct, revenueBy, bill };
}
export function solveMoney(): { tci: number; theta: number; margin: number; years: number } {
  const m = P2I_PROBLEM.money;
  const tci = m.fixed * (1 + m.wcFraction);
  const margin = m.revenue - m.operating;
  return { tci, theta: m.operating / tci, margin, years: tci / margin };
}
