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

import { describe, expect, it } from "vitest";
import { parseSequenceLine } from "../src/case/unitBanner.js";
import {
  FRAME_MS, IDLE_RUN_PROGRESS, progressOnChunk, replayAt, solvingSeconds, solvingHaloView, wasLit,
} from "../src/case/runProgress.js";

const S = (n: string, k: number, ph = "iterate") =>
  `<<<Choupo:unit-start name=${n} type=flash phase=${ph} pass=${k}>>>\n`;
const E = (n: string, k: number, ms: number, ph = "iterate") =>
  `<<<Choupo:unit-end name=${n} type=flash phase=${ph} pass=${k} ms=${ms.toFixed(3)} ok=1>>>\n`;

describe("C568 sequence lines", () => {
  it("parses start, end and tear lines, and nothing else", () => {
    expect(parseSequenceLine("<<<Choupo:unit-start name=F1 type=flash phase=single pass=0>>>"))
      .toEqual({ kind: "start", name: "F1", type: "flash", phase: "single", pass: 0 });
    expect(parseSequenceLine("<<<Choupo:unit-end name=F1 type=flash phase=final pass=7 ms=41.250 ok=0>>>"))
      .toEqual({ kind: "end", name: "F1", type: "flash", phase: "final", pass: 7, ms: 41.25, ok: false });
    expect(parseSequenceLine("<<<Choupo:tear-iter iter=3 residual=1.5e-04 tears=2 after=9>>>"))
      .toEqual({ kind: "tear", iter: 3, residual: 1.5e-4, tears: 2, after: 9 });
    expect(parseSequenceLine(">>>  Unit [0]:  F1   (type = flash)")).toBeNull();
    expect(parseSequenceLine("<<<Choupo:unit-end name=F1 type=flash phase=final pass=7>>>")).toBeNull();
  });

  it("records the whole sequence, fast units included, with the engine's ms", () => {
    let p = IDLE_RUN_PROGRESS;
    p = progressOnChunk(p, S("A", 0) + E("A", 0, 0.4) + S("B", 0) + E("B", 0, 80)
      + "<<<Choupo:tear-iter iter=0 residual=2.0e-02 tears=1 after=1>>>\n", 1000);
    expect(p.sequence.map((e) => [e.name, e.ms])).toEqual([["A", 0.4], ["B", 80]]);
    expect(p.unit).toBeNull();
    expect(p.tearIters).toEqual([{ iter: 0, residual: 0.02, tears: 1, after: 1 }]);
    expect(p.sequence.map(wasLit)).toEqual([false, true]);
  });

  it("a unit with a start and no end yet is the one in progress", () => {
    const p = progressOnChunk(IDLE_RUN_PROGRESS, S("A", 0) + E("A", 0, 1) + S("B", 0), 500);
    expect(p.unit).toBe("B");
    expect(p.since).toBe(500);
    expect(p.sequence[1]!.ms).toBeNull();
  });

  it("a partial line waits for its newline", () => {
    let p = progressOnChunk(IDLE_RUN_PROGRESS, "<<<Choupo:unit-start name=A type=flash ph", 0);
    expect(p.sequence).toHaveLength(0);
    p = progressOnChunk(p, "ase=single pass=0>>>\n", 5);
    expect(p.unit).toBe("A");
  });

  it("the 33 ms rule: nothing before one frame, a pulse after", () => {
    expect(FRAME_MS).toBe(33);
    expect(solvingSeconds(0, 32, FRAME_MS)).toBeNull();
    expect(solvingSeconds(0, 33, FRAME_MS)).toBe(0);
    const t = { node: "A", inSector: false };
    expect(solvingHaloView(0, "A", t, false)?.label).toBe("solving");
    expect(solvingHaloView(2, "A", t, false)?.label).toBe("solving · 2 s");
  });

  it("replayAt indexes the recorded sequence with the latest tear residual", () => {
    let p = progressOnChunk(IDLE_RUN_PROGRESS,
      S("A", 0) + E("A", 0, 1) + "<<<Choupo:tear-iter iter=0 residual=1.0e-01 tears=1 after=1>>>\n"
      + S("A", 1) + E("A", 1, 1) + "<<<Choupo:tear-iter iter=1 residual=1.0e-03 tears=1 after=2>>>\n", 0);
    expect(replayAt(p, 0).tear).toBeNull();            // before any tear row
    expect(replayAt(p, 1).tear?.residual).toBe(0.1);   // sweep 1 follows tear row 0
    expect(replayAt(p, 1).event?.pass).toBe(1);
    expect(replayAt(p, 99).event?.pass).toBe(1);
    expect(replayAt(IDLE_RUN_PROGRESS, 0).event).toBeNull();
  });

  it("a Newton probe is ONE line per sweep, recorded beside the sequence", () => {
    expect(parseSequenceLine("<<<Choupo:probe var=3 units=6 ms=2.705 after=4>>>"))
      .toEqual({ kind: "probe", variable: 3, units: 6, ms: 2.705, after: 4 });
    expect(parseSequenceLine("<<<Choupo:probe var=3 units=6>>>")).toBeNull();
    let p = progressOnChunk(IDLE_RUN_PROGRESS,
      S("A", 0) + E("A", 0, 1)
      + "<<<Choupo:probe var=0 units=1 ms=1.000 after=1>>>\n"
      + "<<<Choupo:probe var=1 units=1 ms=1.000 after=1>>>\n"
      + S("A", 1) + E("A", 1, 1), 0);
    expect(p.sequence).toHaveLength(2);          // probes add no unit event
    expect(p.probes).toHaveLength(2);
    expect(replayAt(p, 0).probes).toBe(0);
    expect(replayAt(p, 1).probes).toBe(2);
  });
});
