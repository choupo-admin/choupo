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
  heatPumpScaleGoldens -- C1010 slice S1a-1: the two heat-pump cases moved from
  1 mol/s to 1 kg/s of fluid.  Defect caught: a rescale that moves an
  INTENSIVE golden row (a temperature, a pressure, a ratio, an efficiency, a
  density) or a row by a factor other than the mass factor, so that the
  README's COP and the lesson's ratios would silently change.  It reads the
  CURRENT `expected` of both cases and the rows as they were at 1 mol/s
  (fixtures/c1010_heatpump_goldens_before.json) and holds three sets:
    equal       every row equal to 1e-9 relative;
    scaled      new / old equals the mass factor (1 / old massFlow in kg/s) to 1e-6;
    roundOff    rows that were zero within round-off: new and old both below 1e-9
                in magnitude (no ratio is meaningful);
  plus the rows that are NEW (the water case's pump electricity utility rows,
  the compressor's volume, density and vf_out_isen rows of C1011)
  and the mass flow row, which reads 1 kg/s.
\*---------------------------------------------------------------------------*/

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const ROOT = new URL("../../", import.meta.url);
const before = JSON.parse(readFileSync(new URL("gui/tests/fixtures/c1010_heatpump_goldens_before.json", ROOT), "utf8")) as {
  cases: Record<string, {
    oldMassFlowKgPerS: number; massFactor: number;
    equal: Record<string, number | string>; scaled: Record<string, number>; roundOff: Record<string, number>; newRows: string[];
  }>;
};

/** The golden rows of an `expected` file as "kind name key" -> value word. */
function goldens(caseName: string): Map<string, string> {
  const txt = readFileSync(new URL(`tutorials/steady/power/${caseName}/expected`, ROOT), "utf8");
  const rows = new Map<string, string>();
  for (const line of txt.split("\n")) {
    if (line.startsWith("#") || line.trim() === "") continue;
    const t = line.trim().split(/\s+/);
    if (t.length >= 4) rows.set(t.slice(0, 3).join(" "), t[3]!);
  }
  return rows;
}

for (const [name, b] of Object.entries(before.cases)) {
  describe(`${name}: the rescale to 1 kg/s`, () => {
    const now = goldens(name);
    it("the mass factor is the reciprocal of the old mass flow, and the valve prints 1 kg/s", () => {
      expect(b.massFactor).toBeCloseTo(1 / b.oldMassFlowKgPerS, 9);
      expect(Number(now.get("kpi expansionValve massFlow"))).toBe(1);
    });
    it("every intensive row is equal to 1e-9 relative", () => {
      for (const [k, old] of Object.entries(b.equal)) {
        const v = now.get(k);
        expect(v, k).toBeDefined();
        if (typeof old === "number") {
          const x = Number(v);
          expect(Math.abs(x - old), k).toBeLessThanOrEqual(1e-9 * Math.max(Math.abs(x), Math.abs(old)));
        } else expect(v, k).toBe(old);
      }
    });
    it("every extensive row is the old one times the mass factor, to 1e-6 relative", () => {
      expect(Object.keys(b.scaled).length).toBeGreaterThan(30);
      for (const [k, old] of Object.entries(b.scaled)) {
        const x = Number(now.get(k));
        expect(Math.abs(x / old / b.massFactor - 1), k).toBeLessThanOrEqual(1e-6);
      }
    });
    it("the round-off rows stay below 1e-9 kW in magnitude", () => {
      for (const [k, old] of Object.entries(b.roundOff)) {
        expect(Math.abs(old), k).toBeLessThan(1e-9);
        expect(Math.abs(Number(now.get(k))), k).toBeLessThan(1e-9);
      }
    });
    it("the sets and the new rows are the whole file", () => {
      const named = new Set([...Object.keys(b.equal), ...Object.keys(b.scaled), ...Object.keys(b.roundOff), ...b.newRows]);
      expect([...now.keys()].filter((k) => !named.has(k))).toEqual([]);
      for (const k of b.newRows) expect(now.has(k), k).toBe(true);
    });
  });
}
