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
  steamCycleEquipmentFacts -- BACKLOG C1005 slice S1c.  What these tests hold:
    (a) the recorded base rows (boiler 1.5 mol of gas per mol of water (100 kg/s of steam), condenser 293.15 K, air 1 %,
        steam 85 kmol/h) equal the shipped goldens (`expected`) to 1e-9
        (compositions to 1e-8: the golden prints them at 12 digits);
    (b) rankine05's feedwater state: the three water duties sum to that case's
        golden boiler Q_kW (R9);
    (c) the guard of R4: no gas-flow row below the measured floor is offered, the
        override writer refuses one, and every grid row keeps the stack at or above
        the feedwater; the crossed exhibit is the one row below it;
    (d) residual x vent of the deaerator rows constant within 1 % (R11) and the
        ug/kg of the base row;
    (e) the live scalar overrides write the shipped files' own units and keys
        (the GUI's applyScalarOverride accepts each, once);
    (f) T-Q points: the last water point is the total duty, shares sum to one.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { applyScalarOverride } from "../src/case/methodRun";
import {
  CONSTANTS, GAS_FLOOR_PER_WATER, GAS_GRID_PER_WATER, GAS_KNOB_MIN_PER_WATER, FEEDWATER_T_K, OWN_GAS_PER_WATER,
  airFractionOverrides, airFractionsOffered, boilerRow, condenser02Row, condenser03Row, coolantOffered,
  coolantOverrides, crossedExhibit, deaeratorRow, deaeratorRows, gasFlowOffered, gasFlowOverrides,
  rankine05Row, residualVentProduct, steamOverrides,
} from "../src/ui/methods/steamCycleEquipmentFacts";

const STEADY = resolve(__dirname, "../../tutorials/steady");
const CASE = {
  boiler: "power/boiler01_three_sections", cond02: "heat/condenser02_surface_vacuum",
  cond03: "heat/condenser03_air_in_steam", dea: "absorption/deaerator01_single_stage", r05: "power/rankine05_condensing_cycle",
};

function golden(c: string): Map<string, number> {
  const m = new Map<string, number>();
  for (const ln of readFileSync(resolve(STEADY, c, "expected"), "utf8").split("\n")) {
    const p = ln.trim().split(/\s+/);
    if (p.length >= 4 && (p[0] === "kpi" || p[0] === "stream")) m.set(`${p[0]}/${p[1]}/${p[2]}`, Number(p[3]));
  }
  return m;
}
const near = (a: number, b: number, rel: number) => Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b), 1e-300);
const text = (c: string, f: string) => readFileSync(resolve(STEADY, c, f), "utf8");

describe("recorded base rows equal the shipped goldens", () => {
  it("boiler at 1.5 mol of gas per mol of water: every section and gas heater row, the stream temperatures", () => {
    const g = golden(CASE.boiler);
    const r = boilerRow(OWN_GAS_PER_WATER)!;
    for (const u of ["economiser", "evaporator", "superheater"] as const) {
      const s = r.sections[u];
      for (const k of ["Q_kW", "Q_latent_kW", "Q_sensible_kW", "T_in", "T_out", "Tsat"] as const) {
        const want = g.get(`kpi/${u}/${k}`)!;
        expect(want, `${u}/${k}`).toBeDefined();
        expect(near(s[k], want, 1e-9) || Math.abs(s[k] - want) < 1e-12, `${u}/${k}: ${s[k]} vs ${want}`).toBe(true);
      }
    }
    const gasUnit = { economiser: "gasEconomiser", evaporator: "gasEvaporator", superheater: "gasSuperheater" } as const;
    for (const u of Object.keys(gasUnit) as (keyof typeof gasUnit)[]) {
      for (const k of ["Q_kW", "T_in", "T_out"] as const) {
        const want = g.get(`kpi/${gasUnit[u]}/${k}`)!;
        expect(near(r.gas[u][k], want, 1e-9), `${gasUnit[u]}/${k}`).toBe(true);
      }
    }
    expect(near(r.stack_T_K, g.get("stream/stack/T")!, 1e-9)).toBe(true);
  });
  it("condenser02 at 293.15 K", () => {
    const g = golden(CASE.cond02);
    const r = condenser02Row(293.15)!;
    for (const k of ["Q_kW", "Q_UAdT_kW", "Q_capacity_kW", "U_overall", "h_condensation", "R_film", "R_wall", "R_coolant", "T_wall", "Tsat", "dT_film", "area", "vf_out"] as const) {
      const want = g.get(`kpi/condenser/${k}`)!;
      expect(want, k).toBeDefined();
      expect(near(r[k], want, 1e-9), `${k}: ${r[k]} vs ${want}`).toBe(true);
    }
    expect(r.controllingResistanceCode).toBe(g.get("kpi/condenser/controllingResistanceCode"));
  });
  it("condenser03 at 1 % air", () => {
    const g = golden(CASE.cond03);
    const r = condenser03Row(0.01)!;
    for (const n of ["airVent", "hotwell", "ventOut", "drain"] as const) {
      expect(near(r.streams[n].F_kmol_s, g.get(`stream/${n}/F`)!, 1e-9), `${n}/F`).toBe(true);
      expect(near(r.streams[n].T, g.get(`stream/${n}/T`)!, 1e-9), `${n}/T`).toBe(true);
      for (const c of ["O2", "water"]) {
        const want = g.get(`stream/${n}/${c}`);
        if (want !== undefined) expect(near(r.streams[n].composition[c]!, want, 1e-8), `${n}/${c}`).toBe(true);
      }
    }
    expect(near(r.Q_kW.airCooler, g.get("kpi/airCooler/Q_kW")!, 1e-9)).toBe(true);
  });
  it("deaerator at 85 kmol/h", () => {
    const g = golden(CASE.dea);
    const r = deaeratorRow(85)!;
    expect(near(r.T_K, g.get("kpi/dea/T_out")!, 1e-9)).toBe(true);
    expect(near(r.V_over_F, g.get("kpi/dea/V_over_F")!, 1e-9)).toBe(true);
    expect(near(r.vent_kmol_h, g.get("kpi/dea/F_vapor")! * 3600, 1e-9)).toBe(true);
    expect(near(r.vent_kmol_h, g.get("stream/vent/F")! * 3600, 1e-9)).toBe(true);
    expect(near(r.deaerated_composition.O2!, g.get("stream/deaerated/O2")!, 1e-8)).toBe(true);
    expect(near(r.vent_composition.O2!, g.get("stream/vent/O2")!, 1e-8)).toBe(true);
    // the ug/kg of the base row: x_O2 MW_O2 / (F_mass/F), divided in the generator (R10)
    expect(r.residual_ug_per_kg.O2).toBeGreaterThan(5.15);
    expect(r.residual_ug_per_kg.O2).toBeLessThan(5.2);
  });
});

describe("rankine05's feedwater state (R9)", () => {
  it("the three water duties sum to that case's golden boiler duty", () => {
    const x = rankine05Row();
    const g = golden(CASE.r05);
    expect(near(x.golden_boiler_Q_kW, g.get("kpi/boiler/Q_kW")!, 1e-12)).toBe(true);
    expect(near(x.feedwater_T_K, g.get("kpi/boiler/T_in")!, 1e-12)).toBe(true);
    // rankine05 runs 1 mol/s of water, the boiler case 100 kg/s: the comparison is per mol/s of water
    const W = CONSTANTS.water_mol_s;
    const sum = x.row.sections.economiser.Q_kW + x.row.sections.evaporator.Q_kW + x.row.sections.superheater.Q_kW;
    expect(near(sum / W, g.get("kpi/boiler/Q_kW")!, 1e-8), `${sum / W} vs ${g.get("kpi/boiler/Q_kW")}`).toBe(true);
    expect(near(x.row.water_Q_kW, sum, 1e-12)).toBe(true);
    // the latent part is the same row as rankine05's Q_latent_kW, per mol/s
    expect(near(x.row.sections.evaporator.Q_latent_kW / W, g.get("kpi/boiler/Q_latent_kW")!, 1e-8)).toBe(true);
    expect(x.row.stack_above_feedwater).toBe(true);
  });
});

describe("the gas-flow floor (R4)", () => {
  it("every offered row keeps the stack at or above the feedwater; none is below the floor", () => {
    expect(GAS_KNOB_MIN_PER_WATER).toBeGreaterThanOrEqual(GAS_FLOOR_PER_WATER);
    expect(GAS_KNOB_MIN_PER_WATER - GAS_FLOOR_PER_WATER).toBeLessThan(CONSTANTS.gas_step_per_water);
    expect(Math.min(...GAS_GRID_PER_WATER)).toBe(GAS_KNOB_MIN_PER_WATER);
    for (const g of GAS_GRID_PER_WATER) {
      const r = boilerRow(g)!;
      expect(r, `gas ${g}`).not.toBeNull();
      expect(r.rc).toBe(0);
      expect(r.stack_T_K, `gas ${g}`).toBeGreaterThanOrEqual(FEEDWATER_T_K);
      expect(gasFlowOffered(g)).toBe(true);
    }
    expect(OWN_GAS_PER_WATER).toBeGreaterThanOrEqual(GAS_KNOB_MIN_PER_WATER);
  });
  it("the writer refuses a flow below the floor, and writes nothing at the case's own", () => {
    for (const g of [1.0, 1.3, 1.39, 1.3999]) {
      expect(gasFlowOffered(g), `${g}`).toBe(false);
      expect(() => gasFlowOverrides(g), `${g}`).toThrow();
    }
    expect(gasFlowOverrides(OWN_GAS_PER_WATER)).toEqual([]);
    const o = gasFlowOverrides(2);
    expect(o.map((x) => x.key)).toEqual(["N2", "O2", "CO2"]);
    const W = CONSTANTS.water_mol_s;
    expect(near(o[0]!.value, 1.74 * W, 1e-9)).toBe(true);
    expect(near(o.reduce((s, x) => s + x.value, 0), 2 * W, 1e-9)).toBe(true);
  });
  it("the crossed exhibit is the one recorded row below the feedwater, labelled, and the engine's second-law line reports it", () => {
    const c = crossedExhibit();
    expect(c.label).toMatch(/CROSSED/);
    expect(c.label).toMatch(/C1008/);
    expect(c.row.gas_per_water).toBeLessThan(GAS_FLOOR_PER_WATER);
    expect(c.row.rc).toBe(0);
    expect(c.row.stack_above_feedwater).toBe(false);
    expect(c.row.stack_T_K).toBeLessThan(FEEDWATER_T_K);
    expect(c.row.laws.secondLaw).toBe("VIOLATES");
    expect(c.row.laws.energy).toBe("HOLDS");
    expect(GAS_GRID_PER_WATER).not.toContain(c.row.gas_per_water);
  });
});

describe("the deaerator: residual inversely proportional to the vent (R11)", () => {
  it("residual x vent is constant within 1 % for oxygen and nitrogen (carbon dioxide drifts 5.6 %: stated, not claimed constant)", () => {
    const rows = deaeratorRows();
    expect(rows.length).toBeGreaterThanOrEqual(6);
    const spreadOf = (gas: "O2" | "N2" | "CO2") => {
      const p = rows.map((r) => residualVentProduct(r, gas));
      return Math.max(...p) / Math.min(...p) - 1;
    };
    for (const gas of ["O2", "N2"] as const) expect(spreadOf(gas), gas).toBeLessThan(0.01);
    // CO2 is the third gas of the Henry set; its product drifts (3.6 % over 75-100 kmol/h): the lesson is oxygen's
    expect(spreadOf("CO2")).toBeGreaterThan(0.01);
    expect(spreadOf("CO2")).toBeLessThan(0.06);
    // vent grows and residual falls with the steam flow
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i]!.vent_kmol_h).toBeGreaterThan(rows[i - 1]!.vent_kmol_h);
      expect(rows[i]!.residual_ug_per_kg.O2).toBeLessThan(rows[i - 1]!.residual_ug_per_kg.O2);
    }
  });
});

describe("what the pictures read twice: one number", () => {
  it("T-Q water line ends at the total duty; shares sum to one; gas line starts at the stack", () => {
    for (const g of GAS_GRID_PER_WATER) {
      const r = boilerRow(g)!;
      const w = r.tq.water;
      expect(near(w[w.length - 1]!.Q_kW, r.water_Q_kW, 1e-9), `gas ${g}`).toBe(true);
      expect(near(r.shares.economiser + r.shares.evaporator + r.shares.superheater, 1, 1e-12)).toBe(true);
      expect(r.tq.gas[0]!.T).toBe(r.stack_T_K);
      for (let i = 1; i < w.length; i++) expect(w[i]!.Q_kW).toBeGreaterThanOrEqual(w[i - 1]!.Q_kW);
      // the drum temperature is the evaporator's Tsat row, in the T-Q diagram and the section row
      expect(w[2]!.T).toBe(r.sections.evaporator.Tsat);
    }
  });
  it("the three resistances: shares sum to one, the coolant side controls at the case's defaults", () => {
    for (const t of coolantOffered()) {
      const r = condenser02Row(t)!;
      const s = r.resistance_shares;
      expect(near(s.R_film + s.R_wall + s.R_coolant, 1, 1e-12)).toBe(true);
      expect(near(r.R_film + r.R_wall + r.R_coolant, 1 / r.U_overall, 1e-9), `U at ${t}`).toBe(true);
    }
    expect(condenser02Row(293.15)!.resistance_shares.R_coolant).toBeGreaterThan(condenser02Row(293.15)!.resistance_shares.R_film);
  });
  it("colder coolant is a recorded refusal that names the exhausting area, and is not offered", () => {
    const r = condenser02Row(283.15)!;
    expect(r.rc).not.toBe(0);
    expect(r.message).toMatch(/exhaust/i);
    expect(coolantOffered()).not.toContain(283.15);
    expect(() => coolantOverrides(283.15)).toThrow();
    expect(coolantOverrides(293.15)).toEqual([]);
  });
  it("steam lost per mole of air is the same at every air fraction (equilibrium at the zone temperatures); zero air is a refused run", () => {
    expect(condenser03Row(0)!.rc).not.toBe(0);
    expect(airFractionsOffered()).not.toContain(0);
    const ref = condenser03Row(0.01)!.steam_per_mole_air;
    for (const a of airFractionsOffered()) {
      const x = condenser03Row(a)!.steam_per_mole_air;
      expect(near(x.airVent!, ref.airVent!, 1e-6)).toBe(true);
      expect(near(x.ventOut!, ref.ventOut!, 1e-6)).toBe(true);
    }
    expect(ref.ventOut!).toBeLessThan(ref.airVent!);
  });
});

describe("live scalar overrides on stream-state values and dictionary keys", () => {
  it("each override is accepted by the GUI's applyScalarOverride, once, in the file's own unit", () => {
    const apply = (c: string, os: ReturnType<typeof gasFlowOverrides>) => {
      const files = [...new Set(os.map((o) => o.file))];
      const out: Record<string, string> = Object.fromEntries(files.map((f) => [f, text(c, f)]));
      for (const o of os) out[o.file] = applyScalarOverride(out[o.file]!, o);
      return out;
    };
    const gas = apply(CASE.boiler, gasFlowOverrides(2));
    expect(gas["0/flueHot"]).toMatch(/N2\s+9658\.6182\s+mol\/s;/);
    const cool = apply(CASE.cond02, coolantOverrides(303.15));
    expect(cool["system/flowsheetDict"]).toMatch(/T_in\s+303\.15\s+K;/);
    const air = apply(CASE.cond03, airFractionOverrides(0.02));
    expect(air["0/exhaust"]).toMatch(/water\s+5439\.9114\s+mol\/s;/);
    const dea = apply(CASE.dea, steamOverrides(90));
    expect(dea["0/steam"]).toMatch(/water\s+90\s+kmol\/h;/);
    expect(airFractionOverrides(0.01)).toEqual([]);
    expect(steamOverrides(85)).toEqual([]);
    expect(() => airFractionOverrides(0)).toThrow();
  });
  it("the case's own fractions are the gas split of the shipped file", () => {
    const t = text(CASE.boiler, "0/flueHot");
    const n2 = Number(/N2\s+([0-9.]+)\s+mol\/s;/.exec(t)![1]);
    const o2 = Number(/O2\s+([0-9.]+)\s+mol\/s;/.exec(t)![1]);
    const co2 = Number(/CO2\s+([0-9.]+)\s+mol\/s;/.exec(t)![1]);
    const own = OWN_GAS_PER_WATER * CONSTANTS.water_mol_s;
    expect(near(n2 + o2 + co2, own, 1e-9)).toBe(true);
    expect(near(n2 / own, CONSTANTS.gas_fractions.N2!, 1e-9)).toBe(true);
    expect(near(o2 / own, CONSTANTS.gas_fractions.O2!, 1e-9)).toBe(true);
    expect(near(co2 / own, CONSTANTS.gas_fractions.CO2!, 1e-9)).toBe(true);
  });
});
