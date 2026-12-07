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
  plantRunEngine -- what the chapter "Operating cost, cash flow and break-even
  of a plant" reads from the engine, and the relations it sets beside it.

  Two bundled cases are run in the browser by choupoSolve:

    economics04_building_royalty_breakeven  (spray-dried powder: costing,
        discounted cash flow, royalty window, three break-evens, three
        working-capital methods), whose scalars the knobs below rewrite;
    economics03_startup_years  (ammonia: construction schedule, ramp-up,
        start-up cost, loan, equity view), run at its own values.

  The appraisal publishes its headline numbers and its year-by-year table in
  the result (`economics`); the terms of the cost of manufacture and the
  operating break-even are PRINTED by the engine in its run log and are read
  from there, line by line, by `readAppraisalLog`.  A line that is not found
  yields null and the chapter says so; nothing is substituted.

  The relations (`comdOf`, `operatorsPerShift`, `npvOfRows`, `paybackOfRows`,
  `operatingBreakEven`, `elasticityFromBreakEven`) are the chapter's own
  arithmetic on those numbers, marked as such where they are drawn.  The
  engine's equations are in src/postProcessing/EconomicsPass.cpp (`appraise`).
\*---------------------------------------------------------------------------*/

import type { CashFlowRow, Economics } from "../../adapters/SolverAdapter.js";
import type { DictOverride } from "../../case/methodRun.js";

export const ECON_WITNESS = "steady/economics/economics04_building_royalty_breakeven";
export const STARTUP_WITNESS = "steady/economics/economics03_startup_years";

/** The knobs of the first witness, with the value the case declares. */
export interface EconKnobs { discountRate: number; taxRate: number; price: number; projectLife: number }
export const ECON_DEFAULTS: EconKnobs = { discountRate: 0.10, taxRate: 0.21, price: 20, projectLife: 10 };

/** The scalars the knobs rewrite: `system/postDict` carries `discountRate`,
 *  `taxRate` and `projectLife` once each; `constant/economics` carries the
 *  powder's `price` as its first `price` entry (products are listed before the
 *  raw materials). */
export function econOverrides(k: EconKnobs, powderPrice: number = k.price): DictOverride[] {
  return [
    { file: "system/postDict", key: "discountRate", value: k.discountRate },
    { file: "system/postDict", key: "taxRate", value: k.taxRate },
    { file: "system/postDict", key: "projectLife", value: k.projectLife },
    { file: "constant/economics", key: "price", value: powderPrice, occurrence: 1 },
  ];
}

export const num = (re: RegExp, s: string): number | null => {
  const m = re.exec(s);
  if (!m || m[1] === undefined) return null;
  const v = Number(m[1]);
  return Number.isFinite(v) ? v : null;
};

export interface AppraisalLog {
  fciTerm: number | null;        // 0.180 FCI, EUR/yr
  P: number | null; Nnp: number | null; nPerShift: number | null;
  salary: number | null; hours: number | null;
  cOL: number | null; labourTerm: number | null;
  cRM: number | null; cUT: number | null; cWT: number | null;
  variableTerm: number | null; comD: number | null;
  F: number | null; V: number | null; R: number | null; xOperating: number | null; xNpv: number | null;
  royaltyRate: number | null; royaltyExpiry: number | null; royaltyTotal: number | null;
  wcSales: number | null; wcFraction: number | null; wcUsed: number | null; wcSalesFrac: number | null; wcFciFrac: number | null;
  equityNpv: number | null; equityIrr: number | null; loanFraction: number | null;
  equityRate: number | null; equityPayback: number | null;
}

export function readAppraisalLog(log: string | null | undefined): AppraisalLog {
  const s = log ?? "";
  const op = /sqrt\(6\.29 \+ 31\.7 x P\^2 \+ 0\.23 x N_np\) = sqrt\(6\.29 \+ 31\.7 x ([\d.]+)\^2 \+ 0\.23 x ([\d.]+)\) = ([\d.]+)\/shift/.exec(s);
  const sal = /salary\/operator = ([\d.]+) EUR\/h x ([\d.]+) h\/yr/.exec(s);
  const roy = /rate ([\d.]+) of the year's sales; carried by operating years 1\.\.(\d+)/.exec(s);
  const eq = /equity NPV\(ie=([\d.]+)\) = (-?\d+) EUR/.exec(s);
  return {
    fciTerm: num(/0\.180 x FCI\s+=\s+(-?[\d.]+)\s+EUR\/yr/, s),
    P: op ? Number(op[1]) : null, Nnp: op ? Number(op[2]) : null, nPerShift: op ? Number(op[3]) : null,
    salary: sal ? Number(sal[1]) : null, hours: sal ? Number(sal[2]) : null,
    cOL: num(/C_OL \(labour\)\s+=\s+(-?[\d.]+)/, s),
    labourTerm: num(/2\.73\s+x C_OL\s+=\s+(-?[\d.]+)/, s),
    cRM: num(/C_RM \(raw materials\)\s+=\s+(-?[\d.]+)/, s),
    cUT: num(/C_UT \(utilities, allocated\)\s+=\s+(-?[\d.]+)/, s),
    cWT: num(/C_WT \(waste\)\s+NOT COSTED\s+=\s+(-?[\d.]+)/, s),
    variableTerm: num(/1\.23\s+x \(C_RM\+C_UT\+C_WT\)\s+=\s+(-?[\d.]+)/, s),
    comD: num(/COM_d \(total\)\s+=\s+(-?[\d.]+)/, s),
    F: num(/FIXED\s+F = .*=\s*(-?[\d.]+) EUR\/yr/, s),
    V: num(/VARIABLE V = .*=\s*(-?[\d.]+) EUR\/yr/, s),
    R: num(/SALES\s+R =\s*(-?[\d.]+) EUR\/yr at x = 1/, s),
    xOperating: num(/x = F \/ \(R - V\) = (-?[\d.]+)/, s),
    xNpv: num(/on a copy: (-?[\d.]+)\s+\(NPV there/, s),
    royaltyRate: roy ? Number(roy[1]) : null, royaltyExpiry: roy ? Number(roy[2]) : null,
    royaltyTotal: num(/total over the project (-?\d+) EUR/, s),
    wcSales: num(/x annual sales\s+=\s+(-?[\d.]+) EUR/, s),
    wcSalesFrac: num(/([\d.]+) x annual sales/, s),
    wcFciFrac: num(/([\d.]+) x fixed capital\s+=/, s),
    wcFraction: num(/x fixed capital\s+=\s+(-?[\d.]+) EUR/, s),
    wcUsed: num(/USED IN THE APPRAISAL\s+=\s+(-?[\d.]+) EUR/, s),
    equityNpv: eq ? Number(eq[2]) : null, equityRate: eq ? Number(eq[1]) : null,
    equityIrr: num(/equity IRR\s+=\s+(-?[\d.]+) %/, s),
    equityPayback: num(/equity discounted payback\s+=\s+(-?[\d.]+) yr/, s),
    loanFraction: num(/loan = ([\d.]+) x the fixed capital/, s),
  };
}

// ---- the chapter's own relations ------------------------------------------------

/** COM_d = 0.180 I + 2.73 C_OL + 1.23 (C_RM + C_UT + C_WT). */
export const comdOf = (fci: number, cOL: number, cRM: number, cUT: number, cWT: number): number =>
  0.180 * fci + 2.73 * cOL + 1.23 * (cRM + cUT + cWT);

/** N_OL = (6.29 + 31.7 P^2 + 0.23 N_np)^(1/2): operators per shift. */
export const operatorsPerShift = (P: number, Nnp: number): number =>
  Math.sqrt(6.29 + 31.7 * P * P + 0.23 * Nnp);

/** NPV = sum over the years of CF_t / (1 + i)^t, t negative in construction. */
export function npvOfRows(rows: readonly CashFlowRow[], i: number): number {
  return rows.reduce((a, r) => a + r.cashFlow / Math.pow(1 + i, r.year), 0);
}

/** The discounted payback of a table of cash flows: the year at which the running
 *  sum of discounted flows reaches zero, linear within the year; null when it never does. */
export function paybackOfRows(rows: readonly CashFlowRow[], i: number, discounted: boolean): number | null {
  let cum = 0;
  for (let k = 0; k < rows.length; k++) {
    const r = rows[k]!;
    const v = discounted ? r.cashFlow / Math.pow(1 + i, r.year) : r.cashFlow;
    const next = cum + v;
    if (next >= 0 && cum < 0 && r.year >= 1) return (r.year - 1) + (-cum) / v;
    cum = next;
  }
  return null;
}

/** The engine's simple payback: the operating time after start-up at which the
 *  undiscounted operating cash flows first add up to the fixed capital, linear
 *  within the year (it excludes the working capital and the end-of-life recovery). */
export function simplePaybackOfRows(rows: readonly CashFlowRow[], fci: number): number | null {
  let cum = 0;
  for (const r of rows) {
    if (r.year < 1) continue;
    if (r.cashFlow > 0 && cum + r.cashFlow >= fci) return (r.year - 1) + (fci - cum) / r.cashFlow;
    cum += r.cashFlow;
  }
  return null;
}

/** x* = F / (S - V). */
export const operatingBreakEven = (F: number, S: number, V: number): number | null =>
  S - V > 0 ? F / (S - V) : null;

/** NPV is linear in the selling price p and zero at p*, so (p/NPV) dNPV/dp = p / (p - p*). */
export const elasticityFromBreakEven = (p: number, pStar: number): number | null =>
  Math.abs(p - pStar) > 1e-12 ? p / (p - pStar) : null;

/** The rows of the appraisal that carry operating years: the charges between the
 *  revenue and the taxable income that no column names (royalty, start-up cost). */
export const otherCharges = (r: CashFlowRow): number =>
  r.revenue - r.opex - r.depreciation - r.taxableIncome;

export type { Economics, CashFlowRow };
