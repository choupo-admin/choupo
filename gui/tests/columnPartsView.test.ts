/* Copyright (C) 2026 Vítor Geraldes */
/* SPDX-License-Identifier: GPL-3.0-or-later */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { columnTopView, topWirePhase } from "../src/case/columnPartsView.js";
import { flowsheetToGraph } from "../src/case/toGraph.js";

//  The `columnParts` block of a real column28 run (C589 S2, native engine).
const cp = JSON.parse(readFileSync(new URL("./fixtures/column28.columnParts.json", import.meta.url), "utf-8"));

describe("columnPartsView (C589 S3)", () => {
  it("reads the parts in physical order and the phase of each published stream", () => {
    const v = columnTopView(cp.column28)!;
    expect(cp.column28.parts.map((p: any) => p.kind)).toEqual(["shell", "condenser", "decanter", "reboiler"]);
    expect(v.condensers).toHaveLength(1);
    expect(v.receiver?.kind).toBe("decanter");
    expect(v.reboiler?.kind).toBe("reboiler");
    expect(v.phases["overhead"]).toBe("vapour");
    expect(v.phases["condensate"]).toBe("twoLiquid");   // organicLiquid published: L + L
    expect(v.phases["reflux"]).toBe("liquid");
    expect(v.twoLiquid).toBe(true);
  });
  it("a drum column has no L+L and an old result has no view at all", () => {
    expect(columnTopView(cp.recovery)!.twoLiquid).toBe(false);
    expect(columnTopView(cp.recovery)!.receiver?.kind).toBe("refluxDrum");
    expect(columnTopView(undefined)).toBeNull();
    expect(columnTopView({ parts: [], streams: {} })).toBeNull();
  });
  it("wire phase: the published one, else the default -- nothing invented", () => {
    expect(topWirePhase(columnTopView(cp.column28), "condensate", "liquid")).toBe("twoLiquid");
    expect(topWirePhase(null, "condensate", "liquid")).toBe("liquid");
  });
  it("zones: several published condenser parts are consecutive exchangers", () => {
    const z = { ...cp.column28, parts: [cp.column28.parts[0],
      { ...cp.column28.parts[1], tag: "desuperheater" }, { ...cp.column28.parts[1], tag: "condenser" },
      ...cp.column28.parts.slice(2)] };
    expect(columnTopView(z)!.condensers.map((p) => p.tag)).toEqual(["desuperheater", "condenser"]);
  });
  it("the graph draws top vapour -> condenser (utility enters) -> condensate -> decanter", () => {
    const fs = { units: [{ name: "col", type: "distillationColumn", in: ["feed"], outputs: ["aq", "bot"],
      operation: { nStages: 10, condenser: { type: "decanter", T: "298 K", reflux: "organic" } } }] } as any;
    const g = flowsheetToGraph(fs);
    const e = (id: string) => g.edges.find((x) => x.id === id)!;
    expect([e("e:decanter:col:vapour").source, e("e:decanter:col:vapour").target]).toEqual(["unit:col", "duty:col:condPart"]);
    expect([e("e:decanter:col:condensate").source, e("e:decanter:col:condensate").target]).toEqual(["duty:col:condPart", "duty:col:decanter"]);
    expect(e("e:duty:col:condenser").target).toBe("duty:col:condPart");
    expect(g.nodes.find((n) => n.id === "duty:col:reboilerPart")?.type).toBe("columnPartNode");
    expect(e("e:duty:col:reboiler").target).toBe("duty:col:reboilerPart");
  });
});
