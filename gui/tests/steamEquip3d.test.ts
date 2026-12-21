// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
/*  C1005 S3: the glass boiler and condenser's pure mapping.  Holds: every
 *  thermometer, dial, tint input and phase equals a row of the recorded table
 *  (read here straight from the JSON, not through the facts module) at EVERY
 *  recorded run; every row sits inside the drawing's scales; the crossed row is
 *  flagged as an exhibit and never reached by a knob; each card line is a row;
 *  the banner names what is engine and what is drawing; the scene file holds no
 *  physics constant; the drawing is chosen without WebGL2.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { createElement } from "react";
import { MantineProvider } from "@mantine/core";
import table from "../src/case/steamCycleEquipmentTable.json";
import {
  AIR_X_MAX, BANNER, DUTY_MAX_BOILER_MW, DUTY_MAX_COND_MW, EXHIBIT_BANNER, T_SCALE_BOILER, T_SCALE_COND, bannerFor, boilerCard, boilerInstruments, boilerRange, boilerState,
  boilerView, chooseView, condenserACard, condenserAInstruments, condenserARow, condenserAState, condenserBCard, condenserBInstruments, condenserBRow, condenserBState,
  ctrlBar, dutyKey, gasKey, mw, phaseCode, phaseOf, thermoFraction, waterKey, GAS_OFFERED, COOLANT_OFFERED, type Instrument,
} from "../src/ui/methods/experiments/steamEquip3d/steamEquipScene.js";
import { SECTIONS, CROSSED_SENTENCE, controllingOf, largestResistance } from "../src/ui/methods/steamCycleEquipmentChapterFacts.js";
import { airFractionsOffered } from "../src/ui/methods/steamCycleEquipmentFacts.js";
import SteamEquip3D from "../src/ui/methods/experiments/steamEquip3d/SteamEquip3D.js";
import { probeWebGL2 } from "../src/ui/glassLab/webglProbe.js";

const J = table as unknown as Record<string, any>;
const at = (o: unknown, path: string): number => path.split(".").reduce((a: any, k) => a[k], o) as number;

/** Every instrument equals the table's value at its declared path (a duty in MW is the page's kW / 1000). */
function holdInstruments(ins: Instrument[], rowJson: unknown): void {
  for (const i of ins) {
    const raw = at(rowJson, i.from);
    expect(i.value).toBeCloseTo(i.unit === "MW" ? Math.abs(raw) / 1000 : raw, 9);
    expect(i.origin).toBe(i.unit === "MW" ? "page" : "engine");
  }
}

describe("boiler: the scene state is the table's", () => {
  const grid = GAS_OFFERED.map((g) => ({ id: String(g), json: J.boiler.rows[String(g)] }));
  it("every recorded gas flow: each gas and water temperature and each duty equals the row's, every instrument too", () => {
    expect(grid.length).toBe(17);
    for (const { json, id } of grid) {
      const v = boilerView(Number(id), false)!, s = boilerState(v);
      expect(v.exhibit).toBe(false);
      for (const sec of SECTIONS) {
        expect([s[gasKey(sec, "in")], s[gasKey(sec, "out")]]).toEqual([json.gas[sec].T_in, json.gas[sec].T_out]);
        expect([s[waterKey(sec, "in")], s[waterKey(sec, "out")]]).toEqual([json.sections[sec].T_in, json.sections[sec].T_out]);
        expect(s[dutyKey(sec)]).toBe(json.sections[sec].Q_kW);
      }
      expect([s.tsat, s.stack, s.feed]).toEqual([json.sections.evaporator.Tsat, json.stack_T_K, json.feedwater_T_K]);
      expect(s.latent).toBeCloseTo(json.sections.evaporator.Q_latent_kW / json.sections.evaporator.Q_kW, 12);
      holdInstruments(boilerInstruments(v), json);
      expect(s.exhibit).toBe(0);
    }
  });
  it("the tint range spans every temperature the picture shows; every row is inside the scales", () => {
    const rows = [...grid.map((g) => g.json), J.boiler.crossedExhibit.row, J.boiler.rankine05.row];
    for (const json of rows) {
      const all: number[] = [json.stack_T_K, json.feedwater_T_K];
      for (const sec of SECTIONS) all.push(json.gas[sec].T_in, json.gas[sec].T_out, json.sections[sec].T_in, json.sections[sec].T_out);
      const r = boilerRange(json);
      expect([r.lo, r.hi]).toEqual([Math.min(...all), Math.max(...all)]);
      for (const T of all) { expect(T).toBeGreaterThanOrEqual(T_SCALE_BOILER.lo); expect(T).toBeLessThanOrEqual(T_SCALE_BOILER.hi); const f = thermoFraction(T, T_SCALE_BOILER); expect(f).toBeGreaterThanOrEqual(0); expect(f).toBeLessThanOrEqual(1); }
      for (const sec of SECTIONS) expect(mw(json.sections[sec].Q_kW)).toBeLessThanOrEqual(DUTY_MAX_BOILER_MW);
    }
  });
  it("the knob never reaches the crossed row: every offered gas flow is a boiler (stack at or above the feedwater)", () => {
    for (const { json } of grid) expect(json.stack_T_K).toBeGreaterThanOrEqual(json.feedwater_T_K);
    expect(boilerView(J.boiler.crossedExhibit.row.gas_per_water, false)).toBeNull();
  });
  it("the crossed row is the labelled exhibit: flag, label, banner and card say so, and the row is below the floor", () => {
    const v = boilerView(1.5, true)!, s = boilerState(v), card = boilerCard(v);
    expect(v.exhibit).toBe(true);
    expect(s.exhibit).toBe(1);
    expect(v.row.stack_T_K).toBeLessThan(v.row.feedwater_T_K);
    expect(card[0]!.label).toBe("EXHIBIT");
    expect(card[0]!.value).toContain(CROSSED_SENTENCE);
    expect(card[0]!.value).toContain("VIOLATES");
    expect(Object.values(J.boiler.crossedExhibit.row.laws)).toContain("VIOLATES");
    expect(bannerFor(1, 2, true)).toContain(EXHIBIT_BANNER);
    expect(bannerFor(1, 2, false)).not.toContain("EXHIBIT");
    expect(boilerCard(boilerView(1.5, false)!)[0]!.label).not.toBe("EXHIBIT");
  });
  it("the card prints rows and nothing else: duty, latent and sensible, temperatures of each section", () => {
    const v = boilerView(2, false)!, card = boilerCard(v), json = J.boiler.rows["2"];
    const text = card.map((c) => `${c.label}: ${c.value}`).join("\n");
    for (const sec of SECTIONS) {
      expect(text).toContain(`${sec}: duty`);
      expect(text).toContain(String(Number((json.sections[sec].Q_kW / 1000).toPrecision(4))));
      expect(text).toContain(String(Number(json.gas[sec].T_out.toPrecision(5))));
    }
    expect(card.every((c) => c.origin === "engine" || c.label === "circulation in the drum")).toBe(true);
  });
});

describe("condenser bench A: the scene state is the table's", () => {
  it("every recorded coolant: temperatures, duty, resistance shares and the controlling code are the row's", () => {
    expect(COOLANT_OFFERED.length).toBe(5);
    for (const Tc of COOLANT_OFFERED) {
      const json = J.condenser02.rows[Tc.toFixed(2)], r = condenserARow(Tc)!, s = condenserAState(r);
      expect([s.tsat, s.twall, s.tcool, s.q]).toEqual([json.Tsat, json.T_wall, json.coolant_T_K, -json.Q_kW]);
      expect([s.shFilm, s.shWall, s.shCool, s.ctrl]).toEqual([json.resistance_shares.R_film, json.resistance_shares.R_wall, json.resistance_shares.R_coolant, json.controllingResistanceCode]);
      holdInstruments(condenserAInstruments(r), json);
      for (const T of [json.Tsat, json.T_wall, json.coolant_T_K]) { expect(T).toBeGreaterThanOrEqual(T_SCALE_COND.lo); expect(T).toBeLessThanOrEqual(T_SCALE_COND.hi); }
      expect(mw(json.Q_kW)).toBeLessThanOrEqual(DUTY_MAX_COND_MW);
      //  the controlling bar is the largest share, and the engine's code names it
      const shares = [s.shFilm!, s.shWall!, s.shCool!];
      expect(ctrlBar(s.ctrl!)).toBe(shares.indexOf(Math.max(...shares)));
      expect(controllingOf(r)).toBe(largestResistance(r));
      const card = condenserACard(r).map((c) => `${c.label}: ${c.value}`).join("\n");
      expect(card).toContain(String(Number(json.h_condensation.toPrecision(4))));
      expect(card).toContain(String(Number(json.T_wall.toPrecision(5))));
    }
  });
  it("a coolant the engine refused has no scene", () => {
    expect(condenserARow(283.15)).toBeNull();
    expect(condenserARow(288.15)).toBeNull();
  });
});

describe("condenser bench B: the scene state is the table's", () => {
  it("every recorded air fraction: stream temperatures, zone duties, phases and haze come from the row", () => {
    const air = airFractionsOffered();
    expect(air.length).toBe(5);
    let prev = -1;
    for (const a of air) {
      const json = J.condenser03.rows[String(a)], r = condenserBRow(a)!, s = condenserBState(r);
      expect([s.tExh, s.tHot, s.tVent, s.tCold, s.tDrain, s.tOut]).toEqual(["exhaust", "hotwell", "airVent", "ventCold", "drain", "ventOut"].map((n) => json.streams[n].T));
      expect([s.qMain, s.qAir]).toEqual([-json.Q_kW.condenser, -json.Q_kW.airCooler]);
      expect([s.vfCold, s.vfHot, s.vfVent]).toEqual([json.streams.ventCold.vf, json.streams.hotwell.vf, json.streams.airVent.vf]);
      holdInstruments(condenserBInstruments(r), json);
      for (const n of Object.keys(json.streams)) { const T = json.streams[n].T; expect(T).toBeGreaterThanOrEqual(T_SCALE_COND.lo); expect(T).toBeLessThanOrEqual(T_SCALE_COND.hi); }
      expect(mw(json.Q_kW.condenser)).toBeLessThanOrEqual(DUTY_MAX_COND_MW); expect(mw(json.Q_kW.airCooler)).toBeLessThanOrEqual(DUTY_MAX_COND_MW);
      //  haze = the air mole fraction (O2 + N2) of the main-zone vent over the densest recorded row, and grows with the air
      const x = json.streams.airVent.composition.O2 + json.streams.airVent.composition.N2;
      expect(s.xAir).toBeCloseTo(x, 12); expect(s.haze).toBeCloseTo(x / AIR_X_MAX, 12);
      expect(s.haze).toBeGreaterThanOrEqual(prev - 1e-9); prev = s.haze!;
      expect(s.phCold).toBe(phaseCode(json.streams.ventCold.vf));
    }
    expect(prev).toBeCloseTo(1, 12);
  });
  it("phases are the engine's vapour fractions: hotwell and drain liquid, vent vapour, the cold-zone stream two-phase", () => {
    const r = condenserBRow(0.01)!;
    expect(phaseOf(r.streams.hotwell.vf)).toBe("liquid");
    expect(phaseOf(r.streams.drain.vf)).toBe("liquid");
    expect(phaseOf(r.streams.airVent.vf)).toBe("vapour");
    expect(phaseOf(r.streams.ventOut.vf)).toBe("vapour");
    expect(phaseOf(r.streams.ventCold.vf)).toBe("two-phase");
    const card = condenserBCard(r).map((c) => `${c.label}: ${c.value}`).join("\n");
    expect(card).toContain("two-phase");
    expect(card).toContain("exaggerated");
  });
  it("the air-free row (a recorded refusal) has no scene", () => { expect(condenserBRow(0)).toBeNull(); });
});

describe("banner, scales and the file's discipline", () => {
  it("the banner says what is the engine's and what is a drawing, with the tint range", () => {
    expect(BANNER).toContain("States computed by the engine");
    expect(BANNER).toContain("a drawing, not to scale");
    const b = bannerFor(281.3, 1500);
    expect(b).toContain("281.3 K to 1500 K");
    expect(b).toContain("a drawing, not to scale");
  });
  it("the scene module holds no physics constant (no temperature, pressure or property literal outside the scales)", () => {
    const src = readFileSync(new URL("../src/ui/methods/experiments/steamEquip3d/steamEquipScene.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/\b(373\.15|101325|4\.18|8\.314|1000 \*)/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{6}\b/);
  });
  it("the drawing is chosen without WebGL2, and the server render carries banner and card beside the fallback", () => {
    expect(chooseView({ webgl2: probeWebGL2(() => ({ getContext: () => null })) })).toBe("fallback");
    expect(chooseView({ webgl2: probeWebGL2(() => ({ getContext: () => ({}) })) })).toBe("3d");
    const v = boilerView(1.5, true)!;
    const html = renderToString(createElement(MantineProvider, null, createElement(SteamEquip3D, { kind: "boiler", state: boilerState(v), card: boilerCard(v), title: "t", exhibit: true, fallback: createElement("p", null, "fallback") })));
    expect(html).toContain("equip-card");
    expect(html).toContain("EXHIBIT");
    expect(html).toContain("data-kind=\"boiler\"");
  });
});
