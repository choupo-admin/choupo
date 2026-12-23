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

/*---------------------------------------------------------------------------*\
  reactiveFilmCard -- the step "The reacting film with a finite bulk
  concentration" of `one-flux-many-units` (C714) shows the engine's run of
  reactiveFilm01_testB and nothing else.

  THE DEFECT IT WOULD HAVE CAUGHT: a card whose table or curves came from a
  number the page typed (test B written by hand) or from physics in the page,
  so that a re-record of the case, or a change of the film's closed form, left
  the chapter showing the old answer.  Here the NATIVE engine runs the witness
  and its diagnostics are compared with the case's `expected` file (the golden
  of test B: CI, J0, J_delta), the sweep file with the one committed beside the
  case, and the rendered card with the run.
\*---------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MantineProvider } from "@mantine/core";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { applyScalarOverride } from "../src/case/methodRun.js";
import { sig } from "../src/case/oneFluxManyUnits.js";
import { tutorialByName } from "../src/cases/tutorials.js";
import { ReactiveFilmView } from "../src/ui/methods/ReactiveFilmCard.js";
import {
  FILM_DICT, FILM_OP, FILM_WITNESS, declaredInput, filmDiag, firstNegative, fluxDirection, fluxRatio, kprimeOverrides, sweepBulks,
  sweepFor, sweepRows,
} from "../src/ui/methods/reactiveFilmData.js";
import { expectedValue } from "../src/ui/methods/electrolyteSideBySideData.js";
import { REPO, runNativeProps } from "./nativeProps.js";

const CASE = join(REPO, "tutorials", "props", "reactor", "reactiveFilm01_testB");
const expectedRaw = readFileSync(join(CASE, "expected"), "utf-8");
const want = (op: string, key: string): number => expectedValue(expectedRaw, "diag", op, key);

function witnessFiles(kprime: number | null): Record<string, string> {
  const raw = { ...tutorialByName(FILM_WITNESS)!.files.rawFiles! } as Record<string, string>;
  for (const o of kprimeOverrides(kprime)) raw[o.file] = applyScalarOverride(raw[o.file]!, o);
  return raw;
}
const render = (el: React.ReactElement): string => renderToStaticMarkup(createElement(MantineProvider, null, el));

describe("reactive film card: the knob", () => {
  it("writes k' of operation testB only, and not the k' of operation limits", () => {
    expect(kprimeOverrides(null)).toEqual([]);
    const text = witnessFiles(1234.5)[FILM_DICT]!;
    expect(text.match(/kprime\s+1234\.5\s*;/g)).toHaveLength(1);
    expect(text.match(/kprime\s+0\s*;/g)).toHaveLength(1);
    expect(declaredInput("kprime")).toBe(80);
  });

  it("reads the inputs from the case's dictionary, in the case's own numbers", () => {
    expect(declaredInput("D_A")).toBe(2e-9);
    expect(declaredInput("kL")).toBe(2e-4);
    expect(declaredInput("kG")).toBe(1e-2);
    expect(declaredInput("mc")).toBe(0.02);
    expect(declaredInput("CGb")).toBe(0.1);
    expect(declaredInput("Cb")).toBe(1);
  });
});

describe("reactive film card: the engine's run of test B", () => {
  const r = runNativeProps(witnessFiles(null));

  it("exits 0 and every diagnostic of testB equals the case's expected row", () => {
    expect(r.status, r.out.split("\n").slice(-6).join(" | ")).toBe(0);
    const d = filmDiag(r.run, FILM_OP)!;
    expect(d).not.toBeNull();
    for (const k of ["delta", "Ha", "a", "b", "aMinusB", "CI", "J0", "J_delta", "consumed", "E", "E_zeroBulk", "gasSideFlux"]) {
      const w = want(FILM_OP, k);
      expect(Number.isFinite(w), `expected row ${k}`).toBe(true);
      expect(Math.abs(d[k]! - w), k).toBeLessThanOrEqual(1e-9 * Math.abs(w));
    }
  });

  it("is the case's test B: Ha 2, J_delta negative, the gas-side flux equal to J0", () => {
    const d = filmDiag(r.run)!;
    expect(d.Ha).toBeCloseTo(2, 12);
    expect(d.J_delta).toBeLessThan(0);
    expect(Math.abs(d.gasSideFlux! - d.J0!)).toBeLessThan(1e-12);
    expect(fluxDirection(d.J_delta!)).toBe("out of the bulk");
    expect(fluxRatio(d.J0!, d.J_delta!)).toBe(d.J_delta! / d.J0!);
  });

  it("writes the sweep file the case commits, 41 values of Ha for Cb = 0 and Cb = 1", () => {
    const rows = sweepRows(r.run);
    expect(rows).toHaveLength(82);
    expect(sweepBulks(rows)).toEqual([0, 1]);
    const committed = readFileSync(join(CASE, "reactiveFilmSweep.csv"), "utf-8");
    //  cell by cell: a number to 1e-12 relative (another CPU's libm moves the last digit,
    //  nightly 2026-12-22: 0.000969346569968277 against ...278), any other cell exactly
    const cells = (t: string) => t.trim().split("\n").map((l) => l.split(","));
    const got = cells(r.run.csvFiles!["reactiveFilmSweep.csv"]!), want = cells(committed);
    expect(got.map((l) => l.length)).toEqual(want.map((l) => l.length));
    got.forEach((l, i) => l.forEach((c, j) => {
      const a = Number(c), b = Number(want[i]![j]);
      if (c.trim() === "" || !Number.isFinite(a) || !Number.isFinite(b)) expect(c, `${i},${j}`).toBe(want[i]![j]);
      else expect(Math.abs(a - b), `${i},${j}`).toBeLessThanOrEqual(1e-12 * Math.max(Math.abs(a), Math.abs(b)));
    }));
  });

  it("J_delta turns negative between Ha = 1 and Ha = 2 for Cb = 1 and never for Cb = 0", () => {
    const rows = sweepRows(r.run);
    const f = firstNegative(sweepFor(rows, 1))!;
    expect(f.Ha).toBeGreaterThan(1);
    expect(f.Ha).toBeLessThanOrEqual(2);
    expect(firstNegative(sweepFor(rows, 0))).toBeNull();
  });

  it("the card draws the run: every output row is the engine's number to the digits shown", () => {
    const html = render(createElement(ReactiveFilmView, { run: r.run, busy: false, err: null, logK: Math.log10(80), setLogK: () => undefined, kprime: 80 }));
    for (const k of ["CI", "J0", "J_delta"]) {
      const m = new RegExp(`data-film-row="${k}"[^>]*><td[^>]*>[^<]*</td><td[^>]*>([^<]*)</td>`).exec(html);
      expect(m, k).not.toBeNull();
      expect(m![1]!.replace(/&#x27;/g, "'")).toBe(sig(want(FILM_OP, k), 9));
    }
    expect(html).toContain("data-film-sign");
    expect(html).toContain("J_δ is first negative at the sweep value");
    expect(html).toContain("J_δ is positive over the whole sweep");
  });
});

describe("reactive film card: another k'", () => {
  it("a small k' leaves both fluxes positive and the film's consumption J_0 - J_delta as the engine closes it", () => {
    const r = runNativeProps(witnessFiles(0.01));
    expect(r.status, r.out.split("\n").slice(-6).join(" | ")).toBe(0);
    const d = filmDiag(r.run)!;
    expect(d.Ha).toBeLessThan(0.1);
    expect(d.J_delta).toBeGreaterThan(0);
    expect(Math.abs(d.closureResidual!)).toBeLessThan(1e-12);
  });
});
