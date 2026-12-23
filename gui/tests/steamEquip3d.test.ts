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
  AIR_X_MAX, BANNER, DUTY_MAX_BOILER_MW, DUTY_MAX_COND_MW, EXHIBIT_BANNER, T_SCALE_BOILER, T_SCALE_COND, bannerFor, boilerTags, condenserATags, condenserBTags, deaeratorScales, deaeratorTags, equipScale, lawsSentence, boilerCard, boilerInstruments, boilerRange, boilerState,
  boilerView, chooseView, condenserACard, condenserAInstruments, condenserARow, condenserAState, condenserBCard, condenserBInstruments, condenserBRow, condenserBState,
  ctrlBar, dutyKey, gasKey, mw, GASES, DEA_BANNER, DO_RANGE, VENT_MAX_KMOL_H, VENT_O2_RANGE, YX_DECADES, T_SCALE_DEA, deaeratorCard, deaeratorInstruments, deaeratorRowFor, deaeratorState, lawCode, lawWord, logFraction, phaseCode, phaseOf, thermoFraction, waterKey, GAS_OFFERED, COOLANT_OFFERED, type Instrument,
} from "../src/ui/methods/experiments/steamEquip3d/steamEquipScene.js";
import { SECTIONS, CROSSED_SENTENCE, distribution, controllingOf, largestResistance } from "../src/ui/methods/steamCycleEquipmentChapterFacts.js";
import { airFractionsOffered, deaeratorRows } from "../src/ui/methods/steamCycleEquipmentFacts.js";
import SteamEquip3D from "../src/ui/methods/experiments/steamEquip3d/SteamEquip3D.js";
import { probeWebGL2 } from "../src/ui/glassLab/webglProbe.js";

const J = table as unknown as Record<string, any>;
const at = (o: unknown, path: string): number => path.split(".").reduce((a: any, k) => a[k], o) as number;

/** Every instrument equals the table's value at its declared path (a duty in MW is the page's kW / 1000). */
const n4 = (x: number): string => String(Number(x.toPrecision(4)));
/** A card: at most eight rows, and no engine keyword, page tag or request code. */
function holdCard(card: { label: string; value: string }[]): string {
  const text = card.map((c) => `${c.label}: ${c.value}`).join("\n");
  expect(card.length).toBeLessThanOrEqual(8);
  expect(text).not.toMatch(/HOLDS|VIOLATES|NOT_JUDGED|\(page|E7|generator/);
  return text;
}
/** Every label of the scene that reads an instrument carries that instrument's value. */
function holdTags(tags: Record<string, string>, ins: Instrument[]): void {
  for (const i of ins) {
    const t = tags[i.id]!;
    expect(t).toContain(i.unit === "y/x" ? i.value.toExponential(2) : n4(i.value));
  }
}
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
      holdTags(boilerTags(s), boilerInstruments(v));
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
    expect(card[0]!.value).toContain("second law violated");
    holdCard(card);
    expect(Object.values(J.boiler.crossedExhibit.row.laws)).toContain("VIOLATES");
    expect(bannerFor(true)).toContain(EXHIBIT_BANNER);
    expect(bannerFor(false)).not.toContain("EXHIBIT");
    expect(boilerCard(boilerView(1.5, false)!)[0]!.label).not.toBe("EXHIBIT");
  });
  it("the card prints rows and nothing else: the duties, the latent part, the temperatures at the ends, the balances in words", () => {
    const v = boilerView(2, false)!, card = boilerCard(v), json = J.boiler.rows["2"];
    const text = holdCard(card);
    for (const sec of SECTIONS) expect(text).toContain(`${n4(json.sections[sec].Q_kW / 1000)} MW`);
    expect(text).toContain(`latent ${n4(json.sections.evaporator.Q_latent_kW / 1000)} MW`);
    for (const T of [json.gas.superheater.T_in, json.stack_T_K, json.feedwater_T_K, json.sections.superheater.T_out]) expect(text).toContain(`${Number((T as number).toPrecision(5))} K`);
    expect(text).toContain(lawsSentence(json.laws));
    expect(card.every((c) => c.origin === "engine")).toBe(true);
  });
  it("law verdicts are said in words, each law under the verdict the table gives it", () => {
    expect(lawsSentence({ mass: "HOLDS", secondLaw: "HOLDS", energy: "NOT_JUDGED" })).toBe("mass, second law hold; energy is not judged");
    expect(lawsSentence({ secondLaw: "VIOLATES" })).toBe("second law is violated");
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
      holdTags(condenserATags(s), condenserAInstruments(r));
      for (const [id, x] of [["bar-film", json.resistance_shares.R_film], ["bar-wall", json.resistance_shares.R_wall], ["bar-coolant", json.resistance_shares.R_coolant]] as const)
        expect(condenserATags(s)[id]).toContain(String(Number((x as number).toPrecision(3))));
      for (const T of [json.Tsat, json.T_wall, json.coolant_T_K]) { expect(T).toBeGreaterThanOrEqual(T_SCALE_COND.lo); expect(T).toBeLessThanOrEqual(T_SCALE_COND.hi); }
      expect(mw(json.Q_kW)).toBeLessThanOrEqual(DUTY_MAX_COND_MW);
      //  the controlling bar is the largest share, and the engine's code names it
      const shares = [s.shFilm!, s.shWall!, s.shCool!];
      expect(ctrlBar(s.ctrl!)).toBe(shares.indexOf(Math.max(...shares)));
      expect(controllingOf(r)).toBe(largestResistance(r));
      const card = holdCard(condenserACard(r));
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
      holdTags(condenserBTags(s), condenserBInstruments(r));
      holdCard(condenserBCard(r));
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
  it("the banner says in two sentences what is the engine's and what is a drawing; the colour bar carries the range", () => {
    expect(BANNER).toContain("computed by the engine");
    expect(BANNER).toContain("a drawing, not to scale");
    expect(BANNER.split(/\.\s+/).length).toBe(2);
    expect(equipScale({ tLo: 281.3, tHi: 1500 })).toMatchObject({ lo: "281.3 K", hi: "1500 K" });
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

describe("deaerator (S4): the scene state is the table's", () => {
  const steams: number[] = (J.constants as { steam_kmol_h: number[] }).steam_kmol_h;
  it("every recorded steam flow: temperature, vent, residuals, vent composition, y over x and the energy verdict are the row's", () => {
    expect(steams.length).toBe(8);
    for (const st of steams) {
      const json = J.deaerator.rows[String(st)], r = deaeratorRowFor(st)!, s = deaeratorState(r);
      expect(r).not.toBeNull();
      expect([s.kind, s.steam, s.tMix, s.vOverF, s.vent]).toEqual([3, json.steam_kmol_h, json.T_K, json.V_over_F, json.vent_kmol_h]);
      expect([s.doO2, s.doN2, s.doCO2]).toEqual([json.residual_ug_per_kg.O2, json.residual_ug_per_kg.N2, json.residual_ug_per_kg.CO2]);
      expect(s.ventO2).toBe(json.vent_composition.O2);
      for (const g of GASES) expect(s[`yx${g}`]).toBeCloseTo(json.vent_composition[g] / json.deaerated_composition[g], 6);
      //  the energy verdict is shown AS THE TABLE PRINTS IT (NOT_JUDGED is not turned into a pass)
      expect(lawWord(s.energy!)).toBe(json.laws.energy);
      expect(json.laws.energy).toBe("NOT_JUDGED");
      //  thermometer, dial and residual bar read their table path directly; the ratio bars are checked above from the two composition rows
      holdTags(deaeratorTags(s), deaeratorInstruments(r));
      expect(deaeratorTags(s)["tag-vent-o2"]).toContain(json.vent_composition.O2.toExponential(2));
      holdCard(deaeratorCard(r));
      for (const i of deaeratorInstruments(r).filter((x) => x.unit !== "y/x")) expect(i.value).toBe(at(json, i.from));
      for (const i of deaeratorInstruments(r).filter((x) => x.unit === "y/x")) expect(i.value).toBeCloseTo(json.vent_composition[i.from.split(".")[1]!] / json.deaerated_composition[i.from.split(".")[1]!], 6);
    }
  });
  it("every instrument is a table path; the residual and the ratios are the page's, the temperature and the vent the engine's", () => {
    const r = deaeratorRowFor(85)!, ins = deaeratorInstruments(r);
    expect(ins.map((i) => i.id)).toEqual(["thermometer-mix", "dial-vent", "bar-residual", "bar-yx-O2", "bar-yx-N2", "bar-yx-CO2"]);
    for (const i of ins) expect(i.origin).toBe(["thermometer-mix", "dial-vent"].includes(i.id) ? "engine" : "page");
    const json = J.deaerator.rows["85"];
    expect(ins[3]!.value).toBeCloseTo(json.vent_composition.O2 / json.deaerated_composition.O2, 6);
    expect(ins[3]!.value).toBe(distribution(r, "O2"));
  });
  it("every row sits inside the drawing's scales and ranges (nothing clips); the log tints span the recorded rows", () => {
    const rows = deaeratorRows();
    for (const r of rows) {
      expect(r.T_K).toBeGreaterThan(T_SCALE_DEA.lo); expect(r.T_K).toBeLessThan(T_SCALE_DEA.hi);
      expect(r.vent_kmol_h).toBeLessThanOrEqual(VENT_MAX_KMOL_H);
      expect(thermoFraction(r.T_K, T_SCALE_DEA)).toBeGreaterThan(0); expect(thermoFraction(r.T_K, T_SCALE_DEA)).toBeLessThan(1);
      for (const g of GASES) { const y = distribution(r, g); expect(Math.log10(y)).toBeGreaterThan(YX_DECADES.lo); expect(Math.log10(y)).toBeLessThan(YX_DECADES.hi); }
    }
    const lo = Math.min(...rows.map((r) => r.residual_ug_per_kg.O2)), hi = Math.max(...rows.map((r) => r.residual_ug_per_kg.O2));
    expect([DO_RANGE.lo, DO_RANGE.hi]).toEqual([lo, hi]);
    expect(logFraction(lo, DO_RANGE.lo, DO_RANGE.hi)).toBe(0); expect(logFraction(hi, DO_RANGE.lo, DO_RANGE.hi)).toBe(1);
    expect(VENT_O2_RANGE.hi).toBe(Math.max(...rows.map((r) => r.vent_composition.O2!)));
    //  less steam leaves more oxygen: the tint position falls as the steam rises (the table's own order)
    const pos = rows.map((r) => logFraction(r.residual_ug_per_kg.O2, DO_RANGE.lo, DO_RANGE.hi));
    for (let i = 1; i < pos.length; i++) expect(pos[i]!).toBeLessThan(pos[i - 1]!);
  });
  it("the verdict code round-trips the table's words; an unknown word is OTHER, never HOLDS", () => {
    for (const w of ["HOLDS", "NOT_JUDGED", "VIOLATES"]) expect(lawWord(lawCode(w))).toBe(w);
    expect(lawWord(lawCode("something else"))).toBe("OTHER");
  });
  it("the card prints rows: the vent, the residual per gas, the balances in words and why energy is not judged", () => {
    const r = deaeratorRowFor(85)!, c = deaeratorCard(r), text = holdCard(c);
    expect(text).toContain("energy is not judged");
    expect(text).toContain("declares no heat duty");
    expect(text).toContain(n4(r.vent_kmol_h));
    for (const g of GASES) expect(text).toContain(`${n4(r.residual_ug_per_kg[g])} ug/kg`);
  });
  it("the banner names the engine's rows and the drawing; the two colour bars carry the log ranges", () => {
    expect(DEA_BANNER).toContain("one equilibrium stage");
    expect(DEA_BANNER).toContain("a drawing, not to scale");
    expect(DEA_BANNER.split(/\.\s+/).length).toBe(2);
    const [water, vent] = deaeratorScales();
    expect([water!.lo, water!.hi]).toEqual([String(Number(DO_RANGE.lo.toPrecision(3))), `${Number(DO_RANGE.hi.toPrecision(3))} ug/kg`]);
    expect([vent!.lo, vent!.hi]).toEqual([VENT_O2_RANGE.lo, VENT_O2_RANGE.hi].map((x) => String(Number(x.toPrecision(3)))));
  });
  it("a steam flow that was not recorded has no scene", () => { expect(deaeratorRowFor(77)).toBeNull(); });
  it("the server render of the deaerator carries banner and card beside the fallback", () => {
    const r = deaeratorRowFor(85)!;
    const html = renderToString(createElement(MantineProvider, null, createElement(SteamEquip3D, { kind: "deaerator", state: deaeratorState(r), card: deaeratorCard(r), title: "t", fallback: createElement("p", null, "fallback") })));
    expect(html).toContain("equip-card");
    expect(html).toContain("data-kind=\"deaerator\"");
    expect(html).toContain("equip-scale");
    expect(html).toContain("energy is not judged");
  });
});

describe("the shared layout and kit (S4 slice b)", () => {
  it("the scene files import the ramp from the shared kit, not from another scene, and the view uses SceneLayout", () => {
    const sc = readFileSync(new URL("../src/ui/methods/experiments/steamEquip3d/steamEquipScene.ts", import.meta.url), "utf8");
    const vw = readFileSync(new URL("../src/ui/methods/experiments/steamEquip3d/SteamEquip3D.tsx", import.meta.url), "utf8");
    expect(sc).toContain('from "../sceneKit.js"');
    expect(sc).not.toContain("stages3d");
    expect(vw).toContain('from "../SceneLayout.js"');
    expect(vw).not.toMatch(/<GlassLabView|<Paper/);
  });
});
