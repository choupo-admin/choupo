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
