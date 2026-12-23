/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
License
    This file is part of Choupo.

    Choupo is free software: you can redistribute it and/or modify it
    under the terms of the GNU General Public License as published
    by the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    Choupo is distributed in the hope that it will be useful, but WITHOUT
    ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or
    FITNESS FOR A PARTICULAR PURPOSE.  See the GNU General Public
    License for more details (https://www.gnu.org/licenses/gpl-3.0.html).

    SPDX-License-Identifier: GPL-3.0-or-later

    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

import { eventLabelRows } from "../src/ui/plotting/TrajectoryPlot.js";
import { describe, expect, it, vi } from "vitest";

// The tool's module graph reaches the Plotly bundle (browser-only: it needs
// `self`) through the plotting kit.  The logic under test never draws; mock
// the kit at its one seam so the pure functions load under node.
vi.mock("../src/ui/plotting/plotly.js", () => ({
  Plot: () => null,
  PLOT_COLORS: {
    background: "#1f1f1f", grid: "#3b3b3b", axis: "#828282", text: "#c9c9c9",
    accent: "#26c6da", accent2: "#80deea", warm: "#ffb74d", warm2: "#ff8a65",
    series: ["#26c6da", "#ffb74d"],
  },
  PLOT_CONFIG: {},
  darkLayout: { font: {}, xaxis: {}, yaxis: {}, legend: {} },
}));

import {
  BREAKTHROUGH_KNOBS,
  BREAKTHROUGH_WITNESS,
  correlationComparison,
  decideNormalisation,
  defaultKnobValues,
  detectBreakthrough,
  extractFrontMarkers,
  idealSquareWave,
  knobOverrides,
  type KpiMap,
} from "../src/ui/methods/BreakthroughTool.js";
// The classroom feed's mechanics (textual override + witness clone) — pure
// functions; nothing here touches the WASM adapter (that would need a browser).
import { applyScalarOverride, methodCase } from "../src/case/methodRun.js";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { REPO } from "./witnessOutputs.js";
import { tutorialByName } from "../src/cases/tutorials.js";

// The two REAL trajectory header shapes (verbatim from the tutorials' CSVs).
// batch13 tracks the OUTLET (c_out_/y_out_ columns) — the breakthrough feed;
// batch09 tracks bed HOLDUP only (n_/q_/p_ columns) — no curve to draw.
const BATCH13_HEADER =
  "t,bed.n_CO2,bed.n_He,bed.T,bed.c_out_CO2,bed.y_out_CO2,bed.c_out_He,"
  + "bed.y_out_He,bed.qbar_CO2,bed.model_closure_CO2";
const BATCH22_HEADER =
  "t,bed.n_CO2,bed.n_He,bed.T,bed.c_out_CO2,bed.y_out_CO2,bed.qbar_CO2,"
  + "bed.T_out,bed.T_max,bed.model_closure_CO2";
const BATCH09_HEADER =
  "t,adsorber.n_CO2,adsorber.T,adsorber.q_CO2,adsorber.p_CO2_bar,"
  + "adsorber.P_total_bar,adsorber.uptake_CO2_mol,adsorber.closure_worst_rel";

const cols = (header: string) => header.split(",");

// A KPI block shaped like batch13's `bed` unit (values from its golden).
const BED_KPIS: KpiMap = {
  bed: {
    Pe: 250,
    t_end: 4200,
    t_breakthrough_5pct_CO2: 2934.06908679,
    t_50_CO2: 3035.10088974,
    t_breakthrough_95pct_CO2: 3165.56529407,
    t_stoichiometric_CO2: 3040.51250948,
    retention_factor_CO2: 304.051250948,
    qbar_CO2_final: 2.87234042553,
    c_out_over_cin_final_CO2: 0.999999999943,
  },
};

describe("detectBreakthrough — the activation predicate over real headers", () => {
  it("activates on batch13 (outlet columns + t_stoichiometric KPI)", () => {
    const a = detectBreakthrough(cols(BATCH13_HEADER), BED_KPIS);
    expect(a.active).toBe(true);
    expect(a.unit).toBe("bed");
    expect(a.components).toEqual(["CO2"]);
    // c_out_ preferred over the also-present y_out_ column.
    expect(a.outletColumns).toEqual(["bed.c_out_CO2"]);
    expect(a.concentrationBasis).toBe(true);
    // batch13 is isothermal: no T_out/T_max columns.
    expect(a.thermalColumns).toEqual([]);
  });

  it("does NOT activate on batch09 (holdup-only run, no c_out/y_out)", () => {
    // Even WITH a stoichiometric KPI present the predicate must refuse —
    // there is no outlet history to draw a breakthrough curve from.
    const kpis: KpiMap = { adsorber: { t_stoichiometric_CO2: 100 } };
    const a = detectBreakthrough(cols(BATCH09_HEADER), kpis);
    expect(a.active).toBe(false);
    expect(a.unit).toBeNull();
  });

  it("does NOT activate on outlet columns without a t_stoichiometric KPI", () => {
    const kpis: KpiMap = { bed: { qbar_CO2_final: 2.87 } };
    expect(detectBreakthrough(cols(BATCH13_HEADER), kpis).active).toBe(false);
    expect(detectBreakthrough(cols(BATCH13_HEADER), undefined).active).toBe(false);
  });

  it("finds the thermal columns on batch22 (wall-cooled run)", () => {
    const a = detectBreakthrough(cols(BATCH22_HEADER), BED_KPIS);
    expect(a.active).toBe(true);
    expect(a.thermalColumns).toEqual(["bed.T_out", "bed.T_max"]);
  });

  it("falls back to y_out_ when the unit emits no c_out_ column", () => {
    const header = ["t", "bed.n_CO2", "bed.T", "bed.y_out_CO2"];
    const a = detectBreakthrough(header, BED_KPIS);
    expect(a.active).toBe(true);
    expect(a.outletColumns).toEqual(["bed.y_out_CO2"]);
    expect(a.concentrationBasis).toBe(false);
  });
});

describe("extractFrontMarkers — the four KPI-emitted front times, verbatim", () => {
  it("reads t_5% / t_50% / t_95% / t_st off a synthetic KPI block", () => {
    const m = extractFrontMarkers(BED_KPIS["bed"], "CO2");
    expect(m.t5).toBeCloseTo(2934.06908679, 6);
    expect(m.t50).toBeCloseTo(3035.10088974, 6);
    expect(m.t95).toBeCloseTo(3165.56529407, 6);
    expect(m.tStoich).toBeCloseTo(3040.51250948, 6);
  });

  it("a missing key is null (drawn as nothing), never re-derived", () => {
    const m = extractFrontMarkers({ t_50_CO2: 10 }, "CO2");
    expect(m.t5).toBeNull();
    expect(m.t50).toBe(10);
    expect(m.t95).toBeNull();
    expect(m.tStoich).toBeNull();
    // No KPI block at all: all four honest nulls.
    const none = extractFrontMarkers(undefined, "CO2");
    expect([none.t5, none.t50, none.t95, none.tStoich]).toEqual(
      [null, null, null, null]);
  });
});

describe("decideNormalisation — c_in from the run itself or not at all", () => {
  it("anchors c_in on the late plateau via c_out_over_cin_final", () => {
    const plateau = 40.3598507; // last c_out_CO2 sample (mol basis, engine's)
    const d = decideNormalisation(BED_KPIS["bed"], ["CO2"], { CO2: plateau });
    expect(d.cIn).not.toBeNull();
    // c_in = plateau / ratio — arithmetic on two engine numbers, no physics.
    expect(d.cIn!["CO2"]).toBeCloseTo(plateau / 0.999999999943, 9);
    expect(d.caption).toContain("c_out_over_cin_final");
  });

  it("draws unnormalized when the anchor KPI is absent — c_in never invented", () => {
    const d = decideNormalisation(
      { t_stoichiometric_CO2: 3040 }, ["CO2"], { CO2: 40.36 });
    expect(d.cIn).toBeNull();
    expect(d.caption).toContain("Unnormalized");
    expect(d.caption).toContain("never invented");
  });

  it("refuses a plateau the anchor cannot divide through (zero outlet)", () => {
    const d = decideNormalisation(BED_KPIS["bed"], ["CO2"], { CO2: 0 });
    expect(d.cIn).toBeNull();
    expect(d.caption).toContain("CO2");
  });

  it("all-or-nothing over multiple components (no mixed-axis normalization)", () => {
    const kpis = { ...BED_KPIS["bed"], c_out_over_cin_final_N2: 0.98 };
    const both = decideNormalisation(kpis, ["CO2", "N2"], { CO2: 40, N2: 12 });
    expect(both.cIn).not.toBeNull();
    // N2 loses its anchor => the WHOLE plot stays raw, N2 named in the caption.
    const oneShort = decideNormalisation(
      BED_KPIS["bed"], ["CO2", "N2"], { CO2: 40, N2: 12 });
    expect(oneShort.cIn).toBeNull();
    expect(oneShort.caption).toContain("N2");
  });
});

describe("idealSquareWave — pure geometry over the KPI t_st", () => {
  it("is a step from 0 to the plateau at t_stoichiometric", () => {
    const w = idealSquareWave(3040.5, 0, 4200, 1);
    expect(w.t).toEqual([0, 3040.5, 3040.5, 4200]);
    expect(w.y).toEqual([0, 0, 1, 1]);
  });
});

// ---- The classroom witness + knob map, against the REAL bundled corpus ------
// The standalone (self-feeding) mode clones batch13 and writes the knobs into
// its dicts.  These tests pin the whole knob→dict contract WITHOUT running the
// engine: every (file, key) must resolve uniquely in the witness's actual raw
// text (applyScalarOverride throws on missing/ambiguous — a knob that misses
// its dict would run the engine on the wrong question).

describe("the classroom witness — batch13 bundled and knob-addressable", () => {
  it("is in the bundled corpus, a choupoBatch fixed-bed case with raw dicts", () => {
    const entry = tutorialByName(BREAKTHROUGH_WITNESS);
    expect(entry).toBeDefined();
    expect(entry!.category).toBe("batch");
    const raws = entry!.files.rawFiles;
    expect(raws).toBeDefined();
    expect(raws!["system/flowsheetDict"]).toContain("fixedBedAdsorber");
    expect(raws!["system/controlDict"]).toContain("choupoBatch");
  });

  it("every knob's ScalarOverride resolves against the real witness raw text", () => {
    const raws = tutorialByName(BREAKTHROUGH_WITNESS)!.files.rawFiles!;
    for (const k of BREAKTHROUGH_KNOBS) {
      const raw = raws[k.file];
      expect(raw, `knob '${k.id}' names missing file '${k.file}'`).toBeDefined();
      // Resolves (unique match) — throws on missing or ambiguous keys.
      const out = applyScalarOverride(raw!,
        { file: k.file, key: k.key, value: 123.456 });
      expect(out).not.toBe(raw);
      // The number landed on the knob's own line, with the dict's declared
      // unit word surviving the override untouched.
      const line = new RegExp(
        `^[ \\t]*${k.key}[ \\t]+123\\.456[ \\t]*`
        + k.unit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "[ \\t]*;", "m");
      expect(out, `knob '${k.id}' (${k.file}:${k.key})`).toMatch(line);
    }
  });

  it("the defaults ARE the witness's authored values — overriding with them is byte-neutral", () => {
    const raws = tutorialByName(BREAKTHROUGH_WITNESS)!.files.rawFiles!;
    for (const k of BREAKTHROUGH_KNOBS) {
      const out = applyScalarOverride(raws[k.file]!,
        { file: k.file, key: k.key, value: k.def });
      expect(out, `default for knob '${k.id}' moved the witness text`)
        .toBe(raws[k.file]);
    }
  });

  it("methodCase clones the witness with the full default knob set applied", () => {
    const files = methodCase(BREAKTHROUGH_WITNESS,
      knobOverrides(defaultKnobValues()));
    expect(files.flowsheet).toBeDefined();
    expect(files.controlDict["application"]).toBe("choupoBatch");
    // The clone still carries the raw dicts the adapter writes into MEMFS.
    expect(files.rawFiles?.["system/flowsheetDict"]).toContain("fixedBedAdsorber");
  });

  it("a bogus key throws rather than silently running the wrong question", () => {
    expect(() => methodCase(BREAKTHROUGH_WITNESS,
      [{ file: "system/flowsheetDict", key: "noSuchKnob", value: 1 }]))
      .toThrow(/noSuchKnob/);
    // A bogus FILE is refused too — the other half of the same contract.
    expect(() => methodCase(BREAKTHROUGH_WITNESS,
      [{ file: "system/noSuchDict", key: "u", value: 1 }]))
      .toThrow(/noSuchDict/);
  });

  it("knobOverrides drops non-finite values — never writes NaN into a dict", () => {
    const values = defaultKnobValues();
    values["u"] = NaN;
    const overrides = knobOverrides(values);
    expect(overrides.map((o) => o.key)).not.toContain("u");
    // every knob but u, plus the mesh that follows the bed length
    expect(overrides).toHaveLength(BREAKTHROUGH_KNOBS.length);
    // The full default set covers every knob, u included, and the mesh.
    const all = knobOverrides(defaultKnobValues());
    expect(all).toHaveLength(BREAKTHROUGH_KNOBS.length + 1);
  });
  it("knobOverrides keeps the case's cell length when the bed length moves (the front is not widened by the mesh)", () => {
    const v = defaultKnobValues();
    const cells = (L: number) => knobOverrides({ ...v, L }).find((o) => o.key === "nCells")?.value;
    expect(cells(0.5)).toBe(100);   // the case as declared: L 0.5 m, nCells 100
    expect(cells(1.0)).toBe(200);
    expect(cells(2.0)).toBe(400);
  });
});

// ---- The transport-correlation comparison (DEV.md 4c C450) ------------------
// The panel reads the KPIs a case with operation.transportCorrelations
// publishes.  The block below is the GOLDEN of the shipped witness
// (batch30_bed_correlations/expected, the engine's own recorded numbers), so
// the test holds the tool to what the engine publishes, not to a copy.

function batch30Kpis(): KpiMap {
  const txt = readFileSync(join(REPO, "tutorials", "batch", "adsorber",
    "batch30_bed_correlations", "expected"), "utf8");
  const bed: { [k: string]: number } = {};
  for (const line of txt.split("\n")) {
    const f = line.trim().split(/\s+/);
    const key = f[2];
    if (f[0] === "kpi" && f[1] === "bed" && key !== undefined) bed[key] = Number(f[3]);
  }
  return { bed };
}

describe("correlationComparison — the declared value beside each estimate", () => {
  it("is empty on a case that declares no transportCorrelations (batch13)", () => {
    expect(correlationComparison(BED_KPIS.bed)).toEqual([]);
    expect(correlationComparison(undefined)).toEqual([]);
  });

  it("lays Dax declared against the four estimates with the engine's window verdict", () => {
    const rows = correlationComparison(batch30Kpis().bed);
    const dax = rows.filter((r) => r.quantity === "Dax (bed basis)");
    expect(dax.map((r) => r.model).sort()).toEqual(
      ["ChungWen", "EdwardsRichardson", "Gunn", "WakaoFunazkri"]);
    for (const r of dax) expect(r.declared).toBe(1e-4);
    const win = Object.fromEntries(dax.map((r) => [r.model, r.inWindow]));
    expect(win).toEqual({ ChungWen: false, EdwardsRichardson: true,
      Gunn: true, WakaoFunazkri: true });
    // Edwards & Richardson on the bed basis: eps D_L (8.83e-5 interstitial).
    const er = dax.find((r) => r.model === "EdwardsRichardson")!;
    expect(er.value).toBeCloseTo(0.4 * 8.83461224e-5, 9);
  });

  it("carries the film coefficients and the series with its shares", () => {
    const rows = correlationComparison(batch30Kpis().bed);
    const kf = rows.filter((r) => r.quantity === "k_f (CO2)");
    expect(kf.map((r) => [r.model, r.inWindow]).sort()).toEqual(
      [["WakaoFunazkri", true], ["WilsonGeankoplis", false]]);
    const ser = rows.find((r) => r.model === "Ruthven series")!;
    expect(ser.declared).toBe(0.05);
    expect(ser.value).toBeCloseTo(0.01134945, 7);
    expect(ser.shares!.film + ser.shares!.macropore + ser.shares!.micropore)
      .toBeCloseTo(1, 12);
    // The micropore resistance controls this bead; the ratio the panel shows
    // is the engine's two numbers, not a third.
    expect(ser.shares!.micropore).toBeGreaterThan(ser.shares!.macropore);
    expect(ser.value / ser.declared!).toBeCloseTo(0.226989, 5);
  });
});

describe("the labels of the event markers", () => {
  it("two events at one instant take two rows, distant ones the first, and the last turns inwards at the edge", () => {
    expect(eventLabelRows([{ x: 10, chars: 10 }, { x: 10, chars: 10 }, { x: 60, chars: 10 }, { x: 99, chars: 10 }], 0, 100))
      .toEqual([{ row: 0, anchor: "left" }, { row: 1, anchor: "left" }, { row: 0, anchor: "left" }, { row: 0, anchor: "right" }]);
  });
});
