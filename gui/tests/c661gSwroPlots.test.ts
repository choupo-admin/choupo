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

/* C661 slice G: the four plots of the seawater RO plant, read from the real files of a
   swro01_campoDalias run (fixtures/swro01/). */
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { groupProfileSeries } from "../src/case/profileSeries";
import { hasSiColumns } from "../src/ui/plotting/csvShape";
import { BJERRUM_FAMILIES, familyById, splitPhMarkers } from "../src/case/bjerrumSweep";
import { secondLawSurface, secondLawBars, leastWorkBar } from "../src/case/secondLawSurface";

vi.mock("@mantine/core", () => ({ useComputedColorScheme: () => "dark" }));
vi.mock("plotly.js-cartesian-dist-min", () => ({ default: {} }));
vi.mock("react-plotly.js/factory", () => ({ default: () => "RawPlot" }));

const fx = (p: string) => readFileSync(join(__dirname, "fixtures", "swro01", p), "utf8");
const csv = (text: string) => {
  const [h, ...rows] = text.trim().split(/\r?\n/);
  const header = h!.split(",");
  const cols: { [k: string]: number[] } = {};
  header.forEach((n) => (cols[n] = []));
  for (const r of rows) r.split(",").forEach((c, i) => cols[header[i]!]!.push(Number(c)));
  return { header, cols };
};

describe("C661 G plot 1: the profile along the pressure vessel", () => {
  const { cols } = csv(fx("RO1_profile.csv"));
  const groups = groupProfileSeries(cols, "z");
  const g = (id: string) => groups.find((x) => x.id === id);
  it("the pressure group holds feed pressure, transmembrane dP, wall osmotic dpi and NDP, in bar", () => {
    const p = g("membranePressure")!;
    expect(p.keys.sort()).toEqual(["NDP_Pa", "P_b", "dP_trans_Pa", "dpi_wall_Pa"]);
    expect(p.unit).toBe("bar");
    expect(p.convert(cols.P_b![0]!)).toBeCloseTo(cols.P_b![0]! / 1e5, 12);
  });
  it("NDP falls along the vessel as the brine concentrates; the flux follows it", () => {
    const n = cols.NDP_Pa!, j = cols.J_w!;
    expect(n[n.length - 1]!).toBeLessThan(n[0]!);
    expect(j[j.length - 1]!).toBeLessThan(j[0]!);
    expect(g("permeateFlux")!.convert(j[0]!)).toBeCloseTo(j[0]! * 3.6e6, 9);
    expect(g("permeateFlux")!.unit).toBe("L/(m2 h)");
  });
  it("NDP is the flux read backwards: J_w / A_w_eff = NDP at every row (one constant)", () => {
    const a = cols.J_w!.map((j, i) => j / cols.NDP_Pa![i]!);
    for (const x of a) expect(x / a[0]!).toBeCloseTo(1, 6);
  });
  it("the polarisation and bulk TDS groups exist and read the engine's columns", () => {
    expect(g("polarisation")!.keys).toEqual(["CP_factor"]);
    expect(g("bulkTDS")!.keys).toEqual(["TDS_bulk_kg_m3"]);
    expect(cols.CP_factor!.every((v) => v >= 1)).toBe(true);
    expect(cols.TDS_bulk_kg_m3![cols.TDS_bulk_kg_m3!.length - 1]!).toBeGreaterThan(cols.TDS_bulk_kg_m3![0]!);
  });
});

describe("C661 G plot 3: saturation indices from scaling.csv", () => {
  const { header, cols } = csv(fx("RO1_scaling.csv"));
  it("hasSiColumns recognises the file (so the SI = 0 line is drawn)", () => {
    expect(hasSiColumns(header)).toBe(true);
    expect(header[0]).toBe("station");
  });
  it("one series per mineral at the bulk and at the wall; station 0 is the feed", () => {
    const minerals = header.filter((h) => /^SI_.+_bulk$/.test(h)).map((h) => h.slice(3, -5));
    expect(minerals.length).toBeGreaterThanOrEqual(3);
    for (const m of minerals) {
      expect(header).toContain(`SI_${m}_bulk`);
      expect(header).toContain(`SI_${m}_wall`);
    }
    expect(cols.station![0]).toBe(0);
  });
  it("the wall is more saturated than the bulk at the last station for the salts (brucite, a pH-driven index, is the one that is not: measured -2.744 wall vs -2.738 bulk)", () => {
    const k = cols.station!.length - 1;
    const salts = header.filter((h) => /^SI_.+_bulk$/.test(h)).map((h) => h.slice(0, -5))
      .filter((b) => b !== "SI_brucite");
    expect(salts.length).toBe(8);
    for (const b of salts) expect(cols[`${b}_wall`]![k]!).toBeGreaterThan(cols[`${b}_bulk`]![k]!);
    //  the plant is scaling-prone where it says so: calcite is the one above SI = 0
    expect(cols.SI_calcite_wall![k]!).toBeGreaterThan(0);
    expect(cols.SI_gypsum_wall![k]!).toBeLessThan(0);
  });
});

describe("C661 G plot 2: boron against pH", () => {
  const kpis = JSON.parse(fx("kpis_split.json"));
  it("the boron family is H3BO3 / B(OH)4 and is a Bjerrum family", () => {
    const f = familyById("boron");
    expect(f.id).toBe("boron");
    expect(f.master).toBe("H3BO3");
    expect(BJERRUM_FAMILIES.map((x) => x.id)).toContain("boron");
    expect(f.label).toMatch(/H₃BO₃.*B\(OH\)₄/);
  });
  it("splitPhMarkers reads the solved pH of every pass from the kpis", () => {
    const m = splitPhMarkers(kpis);
    expect(m.map((x) => x.pH.toFixed(3))).toEqual(["8.159", "9.998", "10.437"]);
    expect(m[0]!.label).toBe("RO1 pH 8.16");
  });
  it("a run without a split publishes no markers", () => {
    expect(splitPhMarkers({ P1: { W: 3 } })).toEqual([]);
    expect(splitPhMarkers(undefined)).toEqual([]);
  });
  it("BjerrumPlot draws one vertical line and one label per marker", async () => {
    const { BjerrumPlot } = await import("../src/ui/plotting/BjerrumPlot");
    const table = "pH,H3BO3,BOH4\n6,4.9e-4,1e-7\n9,2.5e-4,2.4e-4\n12,1e-6,4.9e-4\n";
    const el: any = BjerrumPlot({ csv: table, family: "boron", T: 298.15, master: "H3BO3",
      open: null, markers: splitPhMarkers(kpis) });
    const layout = el.props.layout;
    expect(layout.shapes.map((s: any) => s.x0.toFixed(3))).toEqual(["8.159", "9.998", "10.437"]);
    expect(layout.annotations.map((a: any) => a.text)).toContain("RO2a pH 10.00");
    const none: any = BjerrumPlot({ csv: table, family: "boron", T: 298.15, master: "H3BO3", open: null });
    expect(none.props.layout.shapes).toBeUndefined();
  });
});

describe("C661 G plot 4: the second law of the plant", () => {
  const files = {
    "reports/balances/entropyBalance_byUnit.csv": fx("balances/entropyBalance_byUnit.csv"),
    "reports/balances/exergyBalance_byUnit.csv": fx("balances/exergyBalance_byUnit.csv"),
  };
  const s = secondLawSurface(files);
  it("19 units are judged and every one HOLDS", () => {
    expect(s.present).toBe(true);
    const units = s.rows.filter((r) => r.kind === "unit");
    expect(units.length).toBe(19);
    expect(units.every((r) => r.outcome === "HOLDS")).toBe(true);
    expect(secondLawBars(s).length).toBe(19);
  });
  it("the plant's least work and exergetic efficiency are the engine's", () => {
    const b = leastWorkBar(s)!;
    expect(b.leastKW).toBeCloseTo(4180.728, 2);
    expect(b.etaII!).toBeCloseTo(0.3655423, 6);
    expect(b.actualKW).toBeCloseTo(4180.728 / 0.3655423, 1);
  });
});
