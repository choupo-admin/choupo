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
  C1011 L1 -- the dated reading of the law on working fluids
  (gui/src/case/refrigerantLaw.json through refrigerantLawFacts.ts).  The
  defects each test would have caught:
    (a) a row of Annex IV quoted from the text before its corrigendum (7(d));
    (b) a quotient or a threshold test written twice and disagreeing;
    (c) the worked example of Annex VI not reproduced by the page's own mixture rule;
    (d) a law step without its date on screen.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";

import {
  LAW, LAW_READ_ON, dateWords, gwpOf, isFluorinated, lawScreenLine, mixtureGwp, passesGwp, passesRow, plusDays, prohibitionsFor,
  quotaBase, quotaKgPerTonne, quotaRows, quotaShare, row,
} from "../src/ui/methods/refrigerantLawFacts.js";

describe("(a) the reading and its corrections", () => {
  it("point 7(d) is quoted as corrected, with the corrigendum named", () => {
    const r = row("iv-7d");
    expect(r.quote).toMatch(/GWP of 750 or more for chillers above a rated capacity of 12 kW/);
    expect(r.correctedBy).toMatch(/2025\/90271/);
  });
  it("point 7(b) keeps the words as printed", () => {
    expect(row("iv-7b").quote).toMatch(/150 GWP or more/);
  });
  it("every row has a locator, a quote, an https address and a primary source", () => {
    for (const r of LAW.rows) {
      expect(r.locator.length, r.id).toBeGreaterThan(3);
      expect(r.quote.length, r.id).toBeGreaterThan(10);
      expect(r.url.startsWith("https://"), r.id).toBe(true);
      expect(LAW.sources.find((s) => s.id === r.source)?.kind, r.id).toBe("primary");
    }
  });
});

describe("(b) the page's arithmetic on the annex values", () => {
  it("the quota quotient is 1000 over the potential, and a fluid passes a limit by comparison", () => {
    expect(quotaKgPerTonne("hfc-134a")).toBe(1000 / gwpOf("hfc-134a"));
    expect(passesGwp("hfc-32", row("iv-8b").limit!.gwp!)).toBe(false);
    expect(passesGwp("hfc-1234yf", row("iv-8b").limit!.gwp!)).toBe(true);
    expect(passesRow("hfc-32", row("iv-8b"))).toBe(false);
    expect(passesRow("ammonia", row("iv-8b"))).toBe(true);
    expect(isFluorinated("ammonia")).toBe(false);
    expect(isFluorinated("hfc-134a")).toBe(true);
  });
  it("the phase-down shares are quotients of the base value and fall with the period", () => {
    const rows = quotaRows();
    expect(rows.length).toBe(10);
    for (let i = 1; i < rows.length; i++) expect(rows[i]!.tonnesCO2e!).toBeLessThan(rows[i - 1]!.tonnesCO2e!);
    expect(quotaShare(rows[0]!)).toBe(rows[0]!.tonnesCO2e! / quotaBase());
    expect(rows[rows.length - 1]!.tonnesCO2e).toBe(0);
  });
  it("the finder lists the rows that name a 6 kW split air-to-water machine and none of the monobloc rows", () => {
    const ids = prohibitionsFor({ family: "split", circuit: "airToWater", kW: 6 }).map((r) => r.id);
    expect(ids).toEqual(["iv-9a", "iv-9b", "iv-9d"]);
    expect(prohibitionsFor({ family: "split", circuit: "airToWater", kW: 20 }).map((r) => r.id)).toEqual(["iv-9a", "iv-9e", "iv-9f"]);
    expect(prohibitionsFor({ family: "chiller", kW: 12 }).map((r) => r.id)).toEqual(["iv-7a", "iv-7b", "iv-7c"]);
    expect(prohibitionsFor({ family: "chiller", kW: 12.5 }).map((r) => r.id)).toEqual(["iv-7a", "iv-7d"]);
  });
  it("dates are words of the row's ISO date, and a later date is whole days after", () => {
    expect(dateWords("2027-01-01")).toBe("1 January 2027");
    expect(plusDays("2027-01-01", 31)).toBe("2027-02-01");
  });
});

describe("(c) Annex VI's worked example", () => {
  it("60 % dimethyl ether, 10 % HFC-152a and 30 % isobutane give the annex's own total", () => {
    const ex = row("vi-example");
    expect(mixtureGwp(ex.mixture!)).toBeCloseTo(13.0, 9);
    expect(ex.gwpPrinted).toBe("13,0");
  });
});

describe("(d) the screen carries the date", () => {
  it("the sentence of every law step names the read-on date, the version and the corrigendum", () => {
    const s = lawScreenLine();
    expect(s).toContain(dateWords(LAW_READ_ON));
    expect(s).toContain(LAW.sources[0]!.versionRead);
    expect(s).toMatch(/Laws change/);
  });
});
