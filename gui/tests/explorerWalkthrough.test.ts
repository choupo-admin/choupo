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

/*  The 2026-12-01 Explorer walk-through fixes that are pure logic:
 *  the state point reaches the engine dict, synthetic datasets are told apart,
 *  and the lens is named for what a student wants ("measured data"). */
import { describe, it, expect } from "vitest";
import { CATALOGUE } from "../src/case/catalogue.js";
import { psychroSpec } from "../src/case/methodFeeds.js";
import { synthesizeExploreCase } from "../src/case/exploreSynth.js";
import { isSyntheticDataset, type EvidenceDataset } from "../src/case/evidence.js";
import { PLOT_TYPES, LENS_SHORT } from "../src/case/exploreLenses.js";

describe("explorer walk-through", () => {
  it("psychroSpec carries the state point and the op dict gets it", () => {
    const spec = psychroSpec({ pair: ["air", "water"], catalogue: CATALOGUE, P: 101325,
      TminK: 273.15, TmaxK: 373.15, gridN: 40, rhFrom: 10, rhTo: 90, rhStep: 20, wbStepC: 10,
      state: { TC: 30, RHpct: 50 } });
    expect(spec.psychrometry?.state).toEqual({ TC: 30, RHpct: 50 });
    const files = JSON.stringify(synthesizeExploreCase(spec));
    expect(files).toContain("\"state\"");
  });
  it("a synthetic or untraceable dataset is flagged, a cited one is not", () => {
    const mk = (source: string, citation: string, doi = "", sha256 = ""): EvidenceDataset =>
      ({ provenance: { source, reviewStatus: "", citation, doi, sha256, archiveFile: "" } } as EvidenceDataset);
    expect(isSyntheticDataset(mk("synthetic", "x"))).toBe(true);
    expect(isSyntheticDataset(mk("", ""))).toBe(true);
    expect(isSyntheticDataset(mk("literature", "Gmehling 1977", "10.1/x"))).toBe(false);
  });
  it("the evidence lens is named for the student's task", () => {
    expect(PLOT_TYPES.find((p) => p.id === "evidence")?.label).toBe("Compare with measured data");
    expect(LENS_SHORT.evidence).toBe("measured data");
  });
});
