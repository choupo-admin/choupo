// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  Every value of a predicted record says how far to trust it: its article, the
 *  measured error of its method, or that there is no validation yet. */
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { VALIDATION, checkText, trustRows } from "../src/case/predictionErrors.js";

const dir = resolve(__dirname, "../../data/groupEstimative/components");
const rows = (f: string) => Object.fromEntries(trustRows(readFileSync(join(dir, f), "utf8")).map((r) => [r.field, r]));

it("a network record: articles for what is measured, the method's error for what is predicted", () => {
  const r = rows("1Nonanol.dat");
  expect(r["Tb"]).toMatchObject({ kind: "measured", sources: ["10.1016/j.jct.2006.05.001"] });
  expect(r["liquidDensity"]!.kind).toBe("measured");
  expect(r["liquidDensity"]!.sources.length).toBeGreaterThan(10);
  expect(r["liquidThermalConductivity"]!.check).toMatchObject({ class: "screening", unit: "%" });
  expect(r["Tc"]!.check).toMatchObject({ method: "joback, Tb of the record", class: "Tb 400-500 K" });
  expect(checkText(r["omega"]!)).toBe("no validation yet");
  expect(checkText(r["vaporPressure"]!)).toBe("prediction shifted to agree with measurements");
});

it("a group-contribution record: the boiling point's error is that of its own range", () => {
  const r = rows("110Diiododecane.dat");
  expect(r["Tb"]!.check).toMatchObject({ method: "joback", class: "predicted Tb 600-650 K" });
  expect(r["Pc"]!.check).toBeNull();
});

it("no group under 10 compounds is reported, and every network class met in the records has its row", () => {
  expect(VALIDATION.length).toBeGreaterThan(20);
  expect(VALIDATION.filter((v) => v.compounds > 0 && v.compounds < 10)).toEqual([]);
  for (const f of readdirSync(dir).filter((_, i) => i % 40 === 0).filter((x) => x.endsWith(".dat"))) {
    const raw = readFileSync(join(dir, f), "utf8");
    for (const r of trustRows(raw))
      if (/^(liquid|surface)/.test(r.field) && r.kind === "predicted") expect(r.check ?? r.sources.length, `${f} ${r.field}`).toBeTruthy();
  }
});
