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
  rankineSources.test -- section "Other heat sources", the limits and the
  references of the chapter `rankine-cycle` (C675 R4).

  THE DEFECT IT WOULD HAVE CAUGHT: a button that writes knob values the engine
  does not follow (a saturated source on the liquid side of the saturation
  line, a pressure past the critical one) and a limit that cites an engine
  line that is no longer there.  The three sources are native runs recorded
  2026-12-14 (fixtures c675_source_*.json), the two refusals likewise.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { OriginWordsProvider } from "../src/ui/methods/origin.js";
import { RankineCycleTool, type RankineRuns } from "../src/ui/methods/RankineCycleTool.js";
import { RANKINE_LIMITS, RANKINE_STEPS } from "../src/ui/methods/rankineCycleLesson.js";
import { HEAT_SOURCES, KNOBS, efficiency, exhaustMoisture, knobOverrides, sourceKnobValues, sourceRow, steamTemperatureMin } from "../src/ui/methods/rankineCycleFacts.js";
import { fixture } from "./rankineFixtures.js";
import { commitPrediction, resetPredictions } from "../src/ui/methods/lessonPredict.js";

const REPO = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const runs: RankineRuns = {
  cycle: fixture("base"), dome: fixture("dome"), lowCondenser: fixture("condenser_0p05"), highCondenser: fixture("condenser_0p15"),
  betterTurbine: fixture("turbine_0p90"), betterPump: fixture("pump_1p00"), reversible: fixture("reversible"), base: fixture("base"),
  doublePressure: fixture("pressure_160"), weakPump: fixture("pump_0p60"), weakTurbine: fixture("turbine_0p80"),
  sources: { solar: fixture("source_solar"), nuclear: fixture("source_nuclear"), geothermal: fixture("source_geothermal") },
};
const html = (r: RankineRuns = runs): string => {
  resetPredictions();
  ["rk-a", "rk-b", "rk-c", "rk-d", "rk-e"].forEach((id) => commitPrediction(id, 0));
  return renderToStaticMarkup(createElement(MantineProvider, null, createElement(OriginWordsProvider, { value: "words" },
    createElement(RankineCycleTool as (p: { runs?: RankineRuns }) => JSX.Element, { runs: r }))));
};
const json = (n: string): { exit: number; error: string; _comment: string } =>
  JSON.parse(readFileSync(join(REPO, "gui", "tests", "fixtures", `c675_${n}.json`), "utf-8"));

describe("the heat sources", () => {
  it("each source's recorded run is the one its button asks for, and the engine followed it", () => {
    for (const s of HEAT_SOURCES) {
      const row = sourceRow(runs.sources![s.id]);
      expect(row.P3! / 1e5).toBeCloseTo(s.knobs.boilerPressure!, 6);
      expect(row.T3!).toBeCloseTo(s.knobs.steamTemperature!, 6);
      expect(row.vf3).toBe(1);
    }
  });
  it("the saturated sources sit above their saturation temperature by less than the page's margin and by more than zero", () => {
    for (const id of ["nuclear", "geothermal"] as const) {
      const s = HEAT_SOURCES.find((x) => x.id === id)!;
      const tsat = runs.sources![id]!.kpis?.["boiler"]?.["Tsat"] ?? NaN;
      expect(s.knobs.steamTemperature! - tsat).toBeGreaterThan(0);
      expect(s.knobs.steamTemperature! - tsat).toBeLessThan(0.5);
      expect(steamTemperatureMin(runs.sources![id])).toBeGreaterThan(s.knobs.steamTemperature!);
    }
  });
  it("every source's knobs are inside the knob domain and its overrides name the case's own keys", () => {
    for (const s of HEAT_SOURCES) {
      const v = sourceKnobValues(s);
      for (const k of KNOBS) { expect(v[k.id]).toBeGreaterThanOrEqual(k.min); expect(v[k.id]).toBeLessThanOrEqual(k.max); }
      expect(knobOverrides(s.knobs).map((o) => o.key)).toEqual(["P_out", "outletT"]);
    }
  });
  it("the saturated sources end wetter than the base case and the engine advises on the moisture", () => {
    expect(exhaustMoisture(runs.sources!.nuclear)!).toBeGreaterThan(exhaustMoisture(runs.base)!);
    expect(exhaustMoisture(runs.sources!.geothermal)!).toBeGreaterThan(exhaustMoisture(runs.base)!);
    for (const id of ["nuclear", "geothermal"] as const) {
      const log = JSON.stringify(readFileSync(join(REPO, "gui", "tests", "fixtures", `c675_source_${id}.json`), "utf-8"));
      expect(log).toContain("erosion limit of the last stages");
    }
  });
  it("one number, one value: the table prints the efficiency the facts function gives, and a button per source", () => {
    const out = html();
    for (const s of HEAT_SOURCES) {
      const e = `${(100 * efficiency(runs.sources![s.id])!).toFixed(1)} %`;
      expect(out).toMatch(new RegExp(`data-source="${s.id}"[\\s\\S]*?${e.replace(".", "\\.")}`));
      expect(out).toContain(`data-source-apply="${s.id}"`);
    }
  });
  it("the organic Rankine cycle row has no number and no button", () => {
    const out = html();
    const row = out.slice(out.indexOf('data-source="orc"'));
    const cells = row.slice(row.indexOf(">"), row.indexOf("</tr>"));
    expect(cells.replace(/<[^>]*>/g, " ")).not.toMatch(/\d/);
    expect(cells).not.toContain("data-source-apply");
    expect(cells).toContain("nothing is claimed either way");
  });
  it("a source the engine refuses shows its sentence and a disabled button", () => {
    const out = html({ ...runs, sources: { ...runs.sources, geothermal: null }, sourceErrs: { geothermal: "ERROR: the boiler outlet is liquid" } });
    expect(out).toContain("ERROR: the boiler outlet is liquid");
    expect(out).toMatch(/data-source-apply="geothermal"[^>]*disabled|disabled[^>]*data-source-apply="geothermal"/);
  });
});

describe("the refusals the limits name are the engine's, recorded", () => {
  it("a wet turbine inlet is refused by the turbine", () => {
    const r = json("refusal_wet_inlet");
    expect(r.exit).not.toBe(0);
    expect(r.error).toContain("turbine 'steamTurbine' cannot take inlet");
    expect(r.error).toContain("LIQUID");
  });
  it("a supercritical boiler pressure is refused by the steam equations", () => {
    const r = json("refusal_supercritical");
    expect(r.exit).not.toBe(0);
    expect(r.error).toContain("22.064 MPa");
    expect(KNOBS[0]!.max * 1e5).toBeLessThan(22.064e6);
  });
});

/** Each citation of the limits is the engine's text still on that line (the key repeats the prose token). */
const FILES: Record<string, string> = {
  "Turbine.cpp": "src/unitOperations/rotating/Turbine.cpp",
  "PhaseChanger.cpp": "src/unitOperations/heatTransfer/PhaseChanger.cpp",
  "IF97.cpp": "src/thermo/iapws/IF97.cpp",
};
const CLAIMS: Record<string, string> = {
  "Turbine.cpp:186": "ProcessStream out;",
  "Turbine.cpp:210-235": "ANNOUNCED only",
  "Turbine.cpp:64": "THE INLET MUST BE A VAPOUR, OR WET AS THE CASE DECLARES",
  "IF97.cpp:388": "22.064 MPa only",
  "PhaseChanger.cpp:224": "held from inlet unless set explicitly",
};
describe("the limits", () => {
  const body = RANKINE_LIMITS.map((l) => l.body).join(" ");
  it("every engine line the limits cite is held, and every claim is cited", () => {
    const cited = [...body.matchAll(/([A-Za-z0-9_]+\.cpp):(\d+)(?:-(\d+))?/g)].map((m) => m[0]);
    expect(new Set(cited)).toEqual(new Set(Object.keys(CLAIMS)));
    for (const [key, needle] of Object.entries(CLAIMS)) {
      const [file, range] = key.split(":") as [string, string];
      const [a, b] = range.split("-").map(Number) as [number, number | undefined];
      const lines = readFileSync(join(REPO, FILES[file]!), "utf-8").split("\n");
      expect(lines.slice(a - 1, (b ?? a)).join("\n"), key).toContain(needle);
    }
  });
  it("the limits name what the engine does not do, and no title repeats a section's", () => {
    const ids = RANKINE_LIMITS.map((l) => l.id);
    for (const id of ["no-extraction", "no-moisture-penalty", "wet-inlet", "no-supercritical", "no-pressure-drop", "no-source-side"]) expect(ids).toContain(id);
    const titles = new Set(RANKINE_STEPS.map((s) => s.title));
    for (const l of RANKINE_LIMITS) expect(titles.has(l.title)).toBe(false);
  });
});

describe("the references", () => {
  const refs = JSON.parse(readFileSync(join(REPO, "gui", "src", "ui", "methods", "lessonReferences.json"), "utf-8")).lessons["rankine-cycle"].references as
    { text: string; verified: { method: string } }[];
  it("carry the works that were verified, and only those", () => {
    const text = refs.map((r) => r.text).join("\n");
    for (const w of ["R7-97(2012)", "Carnot", "Rankine", "Wagner", "Smith", "Bejan"]) expect(text).toContain(w);
    expect(refs.every((r) => ["crossref", "official", "catalogue", "pdf"].includes(r.verified.method))).toBe(true);
  });
});
