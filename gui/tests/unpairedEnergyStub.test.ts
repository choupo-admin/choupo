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

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { parse, toJson } from "../src/dict/index.js";
import type { JsonDict } from "../src/dict/index.js";
import { flowsheetToGraph } from "../src/case/toGraph.js";
import { hasSingleHeatDuty, namedDuties } from "../src/case/dutyTypes.js";
import { dutyUtilityLabel, energyLeaves, singleDutyWord } from "../src/case/dutyUtility.js";
import { stubOwnerOf, stubPortOf } from "../src/case/stubDocking.js";
import { collectViews } from "./flowsheetCorpusViews.js";

//  C716: an energy port with no partner unit is DRAWN (a stub on a dashed
//  energy wire), valued by the run's own kpi -- here the case's recorded
//  `expected` file, the numbers the run prints.
const TUT = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", "tutorials", "steady", "power");
const load = (c: string) => toJson(parse(
  readFileSync(join(TUT, c, "system", "flowsheetDict"), "utf8"), { sourceName: "flowsheetDict" })) as JsonDict;
const stubs = (c: string) => flowsheetToGraph(load(c)).nodes
  .filter((n) => (n.data as { energyStub?: unknown }).energyStub !== undefined);

describe("unpaired energy ports are drawn", () => {
  it("rankine05: one work-out stub on steamTurbine, wired, valued by the run", () => {
    const g = flowsheetToGraph(load("rankine05_condensing_cycle"));
    const s = stubs("rankine05_condensing_cycle");
    expect(s.map((n) => n.id)).toEqual(["duty:steamTurbine:eout:shaft"]);
    expect((s[0]!.data as { energyStub: { dir: string; kind: string } }).energyStub)
      .toMatchObject({ dir: "out", kind: "work" });
    const e = g.edges.find((x) => x.id === "e:energy:steamTurbine:out:shaft");
    expect(e?.source).toBe("unit:steamTurbine");
    expect(e?.target).toBe("duty:steamTurbine:eout:shaft");
    expect((e?.data as { kind: string }).kind).toBe("energy");
    //  the value the canvas shows is the kpi the run prints (-19.435 kW)
    const expected = readFileSync(join(TUT, "rankine05_condensing_cycle", "expected"), "utf8");
    const m = /kpi\s+steamTurbine\s+W_shaft_kW\s+(\S+)/.exec(expected);
    expect(Number(m![1])).toBeCloseTo(-19.435, 3);
    expect((s[0]!.data as { energyStub: { quantity?: string } }).energyStub.quantity).toBe("W_shaft");
  });

  it("rankine01: a paired work wire draws no unpaired stub", () => {
    const g = flowsheetToGraph(load("rankine01_water"));
    expect(stubs("rankine01_water")).toHaveLength(0);
    expect(g.edges.filter((x) => (x.data as { unpaired?: boolean })?.unpaired)).toHaveLength(0);
  });
});

//  ---- the general rule (C716): every duty and every shaft work a run
//  publishes for a unit is on the drawing, whether a dictionary declared a port
//  for it or not ----------------------------------------------------------------
type D = Record<string, unknown>;
const unit = (name: string, type: string, operation: D = {}, extra: D = {}) =>
  ({ name, type, in: `${name}In`, outputs: [`${name}Out`], operation, ...extra });
const graph = (...units: D[]) => flowsheetToGraph({ units } as unknown as JsonDict);
const ids = (g: ReturnType<typeof graph>) => g.nodes.map((n) => n.id).filter((i) => i.startsWith("duty:"));

describe("a duty or a work with no partner is drawn from what the unit is", () => {
  it("a turbine that declares no output still shows its work, once", () => {
    const g = graph(unit("T1", "turbine", { P_out: 1e5 }));
    expect(ids(g)).toEqual(["duty:T1:eout:shaft"]);
    const stub = g.nodes.find((n) => n.id === "duty:T1:eout:shaft")!;
    expect((stub.data as { energyStub: D }).energyStub).toMatchObject({ dir: "out", kind: "work", quantity: "W_shaft" });
  });

  it("a turbine wired to a compressor shows the wire and no stub", () => {
    const g = graph(
      unit("T1", "turbine", { P_out: 1e5 }, { energyOutputs: [{ name: "shaft", kind: "work", from: "W_shaft" }] }),
      unit("K1", "compressor", { P_out: 2e5 }, { energyInputs: [{ name: "drive", kind: "work", from: "T1.shaft" }] }));
    expect(ids(g).filter((i) => i.includes("eout"))).toEqual([]);
    expect(g.edges.some((e) => e.source === "unit:T1" && e.target === "unit:K1" && (e.data as D)["kind"] === "energy")).toBe(true);
  });

  it("the duty follows the key that chooses the unit's mode", () => {
    expect(hasSingleHeatDuty("mixer")).toBe(false);
    expect(hasSingleHeatDuty("mixer", { T: "300 K" } as unknown as JsonDict)).toBe(true);
    expect(hasSingleHeatDuty("packedAbsorber")).toBe(true);
    expect(hasSingleHeatDuty("packedAbsorber", { energy: "adiabatic" } as unknown as JsonDict)).toBe(false);
    expect(hasSingleHeatDuty("agitatedVessel", { thermalMode: "adiabatic" } as unknown as JsonDict)).toBe(false);
    expect(ids(graph(unit("M", "mixer")))).toEqual([]);
    expect(ids(graph(unit("M", "mixer", { T: 300 })))).toEqual(["duty:M:Q"]);
    expect(ids(graph(unit("R", "mill")))).toEqual(["duty:R:power"]);
  });

  it("each named duty of a twin-bed adsorber and of a decanter column has its own stub", () => {
    expect(ids(graph(unit("A", "tsaTwinBed"))).sort())
      .toEqual(["duty:A:duty-adsorptionCooling", "duty:A:duty-regeneration"]);
    expect(namedDuties("distillationColumn", { condenser: { aqueous: { returnT: 330 } } } as unknown as JsonDict))
      .toEqual([{ port: "refluxHeater", kpi: "Q_refluxHeater_kW", tier: "heating" }]);
  });

  it("an energy port's stub knows its owner, so it follows the unit in an arrangement", () => {
    expect(stubOwnerOf("duty:T1:eout:shaft")).toBe("unit:T1");
    expect(stubOwnerOf("duty:S:R1:ein:heat")).toBe("unit:S:R1");
    expect(stubPortOf("duty:T1:eout:shaft")).toBe("eout:shaft");
    expect(stubPortOf("duty:T1:Q")).toBe("Q");
  });

  it("the arrow follows the sign: cooling and generated power leave, heating and drawn power enter", () => {
    expect(energyLeaves({ data: { kind: "duty", tier: "cooling" } })).toBe(true);
    expect(energyLeaves({ data: { kind: "duty", tier: "heating" } })).toBe(false);
    expect(energyLeaves({ data: { kind: "duty", tier: "heating" } }, "cooling")).toBe(true);
    expect(energyLeaves({ data: { kind: "duty", tier: "power" } })).toBe(false);
    expect(energyLeaves({ data: { kind: "duty", tier: "power", generates: true } })).toBe(true);
    expect(energyLeaves({ data: { kind: "energy" } })).toBe(false);
  });
});

//  THE RATCHET.  The recorded kpis are what the runs publish.  A unit whose
//  golden pins a duty or a shaft work and whose card shows neither a stub nor an
//  energy wire is the defect C716 reported; the exceptions are heat that passes
//  between streams the drawing already shows, by name.
const BETWEEN_OWN_STREAMS = new Set(["evaporator", "coolingTower", "multiStreamHX"]);

describe("every recorded duty is on the drawing", () => {
  it("no shipped case prints a duty or a work its flowsheet does not show", () => {
    const missing: string[] = [];
    let judged = 0;
    for (const v of collectViews()) {
      let golden: string;
      try { golden = readFileSync(join(TUT, "..", "..", v.id, "expected"), "utf8"); } catch { continue; }
      const g = flowsheetToGraph(v.flowsheet, v.raw);
      for (const n of g.nodes.filter((x) => x.id.startsWith("unit:"))) {
        const name = n.id.slice("unit:".length);
        const type = ((n.data as { unit?: { type?: string } }).unit?.type) ?? "";
        if (BETWEEN_OWN_STREAMS.has(type)) continue;
        const shown = (heat: boolean) => g.edges.some((e) => {
          const d = e.data as { kind?: string; tier?: string; energyKind?: string } | undefined;
          if (e.source !== n.id && e.target !== n.id) return false;
          if (d?.kind === "duty") return heat ? d.tier !== "power" : d.tier === "power";
          return d?.kind === "energy" && (heat ? d.energyKind === "heat" : d.energyKind !== "heat");
        });
        for (const m of golden.matchAll(/^\s*kpi\s+(\S+)\s+(Q_kW|W_shaft_kW)\s+(\S+)/gm)) {
          if (m[1] !== name || Math.abs(Number(m[3])) < 1e-3) continue;
          judged++;
          if (!shown(m[2] === "Q_kW")) missing.push(`${v.id} ${name} (${type}) ${m[2]} ${m[3]}`);
        }
      }
    }
    expect(judged).toBeGreaterThan(200);
    expect(missing).toEqual([]);
  });

  it("an exchanger's own heat is a duty, never a heating from outside", () => {
    const own = dutyUtilityLabel({ allocated: false, carried: true, utility: "its own process streams (heatExchanger)" });
    expect(singleDutyWord("heating", own?.kind)).toBe("duty");
    expect(singleDutyWord("heating", "unserved")).toBe("heating");
    expect(singleDutyWord("cooling", "allocated")).toBe("cooling");
    expect(singleDutyWord("unknown")).toBe("duty");
  });
});
