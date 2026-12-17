/*---------------------------------------------------------------------------*\
  C696 S2a-1G: the GUI's evaluator of the `temperatureSeries` form.  The
  case-local Na-Cl record of pitzer_tseries_nacl_equivalence, evaluated in
  TypeScript, is held to the rows the engine printed for the STANDARDS record
  (expected file of that case) at 1e-12; unknown words and beta2 throw by name.
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  aPhi, lnGammaPMSingle, seriesDelta, virialsAt, type PitzerSaltRecord,
} from "../src/ui/methods/saltMixingMath.js";
import { parsePitzerSalt, readPitzerSalt } from "../src/ui/methods/saltMixingData.js";

const CASE = resolve(__dirname, "../../tutorials/props/electrolyte/pitzer_tseries_nacl_equivalence");
const RECORD = "constant/parameters/Pitzer/pairs/Na-Cl.dat";
const raw = readFileSync(resolve(CASE, RECORD), "utf8");
const rec = parsePitzerSalt(raw, "Na", "Cl", RECORD);

// phi(m) of a 1:1 salt, the single-salt kernel's osmotic coefficient.
function phi(m: number, T: number, s: PitzerSaltRecord): number {
  const v = virialsAt(s, T);
  const sI = Math.sqrt(m);
  return 1 - aPhi(T) * sI / (1 + 1.2 * sI)
    + m * (v.beta0 + v.beta1 * Math.exp(-s.alpha1 * sI)) + m * m * v.Cphi;
}

const rows = readFileSync(resolve(CASE, "expected"), "utf8").split("\n")
  .filter((l) => l.startsWith("diag    k_"))
  .map((l) => l.trim().split(/\s+/))
  .map(([, name, key, val]) => ({
    T: Number(name!.slice(2, 5)) + Number(name!.slice(5)) / 100,
    key: key!, val: Number(val),
  }));

describe("temperatureSeries evaluator (C696 S2a-1G)", () => {
  it("reads the case-local record as a series", () => {
    expect(rec.tForm).toBe("temperatureSeries");
    expect(rec.series?.beta0?.map((t) => t.basis)).toEqual(["invT", "lnT", "T", "T2"]);
    expect(rec.beta0).toBe(0.07534);
  });

  it("holds the engine's expected rows at 1e-12", () => {
    expect(rows.length).toBe(20);
    for (const r of rows) {
      const m = r.key.endsWith("3m") ? 3 : 1;
      const got = r.key.startsWith("gamma_pm") ? Math.exp(lnGammaPMSingle(m, r.T, rec))
        : r.key.startsWith("phi") ? phi(m, r.T, rec)
        : Math.exp(-2 * m * phi(m, r.T, rec) * 18.015 / 1000);
      // aw: water 18.015 g/mol, the engine's PitzerSingleSalt value
      const tol = r.key.startsWith("aw") ? 1e-11 : 1e-12;
      expect(Math.abs(got / r.val - 1), `${r.key} ${r.T}`).toBeLessThan(tol);
    }
  });

  it("equals the standards sp_q* record (one function, two forms) at 1e-12", () => {
    const std = readPitzerSalt("Na", "Cl");
    for (const T of [273.15, 323.15, 348.15, 373.15]) {
      const a = virialsAt(std, T), b = virialsAt(rec, T);
      expect(Math.abs(a.beta0 - b.beta0)).toBeLessThan(1e-12);
      expect(Math.abs(a.beta1 - b.beta1)).toBeLessThan(1e-12);
      expect(Math.abs(a.Cphi - b.Cphi)).toBeLessThan(1e-12);
    }
  });

  it("returns the 25 C values untouched at 298.15 K", () => {
    expect(virialsAt(rec, 298.15)).toEqual({ beta0: 0.07534, beta1: 0.2769, Cphi: 0.00148 });
  });

  it("evaluates the pole words and the log-of-ratio forms", () => {
    const T = 330, T0 = 200;
    expect(seriesDelta([{ basis: "invTminusT0", c: 2, T0 }], T))
      .toBeCloseTo(2 * (1 / (T - T0) - 1 / (298.15 - T0)), 14);
    expect(seriesDelta([{ basis: "invT0minusT", c: 2, T0: 500 }], T))
      .toBeCloseTo(2 * (1 / (500 - T) - 1 / (500 - 298.15)), 14);
    expect(seriesDelta([{ basis: "lnTminusT0", c: 3, T0 }], T))
      .toBeCloseTo(3 * Math.log((T - T0) / (298.15 - T0)), 14);
    expect(seriesDelta([{ basis: "T3", c: 1 }], T)).toBeCloseTo(T ** 3 - 298.15 ** 3, 6);
    // invT2 (low-T L1a): c [1/T^2 - 1/T0^2], zero at 298.15 K, as PitzerTemperatureSeries.H
    expect(seriesDelta([{ basis: "invT2", c: 3000 }], T)).toBeCloseTo(3000 * (1 / (T * T) - 1 / (298.15 * 298.15)), 12);
    expect(seriesDelta([{ basis: "invT2", c: 3000 }], 298.15)).toBe(0);
  });

  it("throws by word and file on an unknown tCorrelationForm", () => {
    const bad = raw.replace("tCorrelationForm temperatureSeries;", "tCorrelationForm bogusForm;");
    expect(() => parsePitzerSalt(bad, "Na", "Cl", "x/Na-Cl.dat")).toThrow(/bogusForm.*|x\/Na-Cl\.dat/);
    try { parsePitzerSalt(bad, "Na", "Cl", "x/Na-Cl.dat"); } catch (e) {
      expect(String(e)).toContain("bogusForm");
      expect(String(e)).toContain("x/Na-Cl.dat");
    }
  });

  it("throws on an unknown basis word, a beta2 series and dbeta2_dT", () => {
    expect(() => parsePitzerSalt(raw.replace("basis T2;", "basis T4;"), "Na", "Cl", "f.dat"))
      .toThrow(/T4/);
    expect(() => parsePitzerSalt(
      raw.replace("temperatureSeries\n{", "temperatureSeries\n{\n    beta2 ( { basis T; coefficient 1e-3; } );"),
      "Na", "Cl", "f.dat")).toThrow(/beta2/);
    expect(() => parsePitzerSalt(raw.replace("beta2 0.0;", "beta2 0.0; dbeta2_dT 1e-3;"), "Na", "Cl", "f.dat"))
      .toThrow(/dbeta2_dT/);
  });
});
