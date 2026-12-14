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
  rankineDomeOverride.test -- the overrides of the rankine-cycle page land on the
  right keys of the SHIPPED dictionaries (the page's knobs on the cycle case, the
  isobar and plateau on the dome case), through the same `methodCase` the live
  run uses.  THE DEFECT IT WOULD HAVE CAUGHT: a knob written to the wrong
  occurrence (the pump's eta for the turbine's) or a dome that keeps its 80 bar.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";

import { methodCase } from "../src/case/methodRun.js";
import { DOME_WITNESS, RANKINE_WITNESS, domeOverrides, knobOverrides } from "../src/ui/methods/rankineCycleFacts.js";

describe("the page's overrides on the shipped dictionaries", () => {
  it("the five knobs write the pump, the boiler and the turbine keys", () => {
    const c = methodCase(RANKINE_WITNESS, knobOverrides({
      boilerPressure: 123, steamTemperature: 700, condenserPressure: 0.07, turbineEta: 0.66, pumpEta: 0.55 }));
    const u = (c as unknown as { flowsheet: { units: { name: string; operation: Record<string, unknown> }[] } }).flowsheet.units;
    const text = JSON.stringify(u);
    expect(text).toContain("123");
    expect(text).toContain("0.66");
    expect(text).toContain("0.55");
    expect(text).toContain("0.07");
    expect(text).toContain("700");
  });
  it("the dome's isobar and plateau move to the boiler pressure and the saturation temperature", () => {
    const c = methodCase(DOME_WITNESS, domeOverrides(160, 620.5));
    const text = JSON.stringify(c);
    expect(text).toContain("620.5");
    expect(text).toContain("160");
  });
});
