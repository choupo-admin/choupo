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
  reactiveFilmData -- the engine's linear reactive liquid film, as the
  `one-flux-many-units` chapter reads it (C714, on the props operation
  `reactiveFilm` of C715).

  WITNESS.  tutorials/props/reactor/reactiveFilm01_testB (choupoProps), run in
  the browser.  Its operation `testB` prints delta, Ha, a, b, a-b, CI, J0,
  J_delta, consumed, E, E_zeroBulk and the gas-side flux (src/propertyOps/
  ReactiveFilmBench.cpp, diag_[...] lines 70-86); its `sweep` writes
  reactiveFilmSweep.csv (Cb, Ha, a, b, aMinusB, E_zeroBulk, J0, J_delta, CI) for
  Cb = 0 and Cb = 1 over Ha = 0.01 to 100, 41 points each (same file, lines
  133-171).  The knob is the rate constant k' of operation `testB` (the first
  `kprime` of the file; the second belongs to op `limits`).

  NO PHYSICS HERE.  Every number is a diagnostic or a CSV cell of the run.  The
  engine publishes the two end fluxes of the film and not the concentration
  profile, so the page draws no profile.  The page's own steps are the
  selection of rows (Ha up to a bound, the first row whose J_delta is
  negative), the ratio J_delta / J0 and the sign of a flux.
\*---------------------------------------------------------------------------*/

import type { ScalarOverride } from "../../case/methodRun.js";
import { tutorialByName } from "../../cases/tutorials.js";

/** What the page reads of a run: the operations' diagnostics and the CSV files (a RunResult, or a native run's JSON). */
export interface FilmRun {
  operationResults?: readonly { name: string; diagnostics: { [k: string]: number } }[];
  csvFiles?: { readonly [relPath: string]: string };
}

export const FILM_WITNESS = "props/reactor/reactiveFilm01_testB";
export const FILM_DICT = "system/propsDict";
export const FILM_OP = "testB";
export const FILM_SWEEP = "reactiveFilmSweep.csv";
/** The Theory Guide section of the film. */
export const FILM_THEORY = "sec:linear-reactive-film";

/** Rows of the sweep are drawn up to this Ha (page choice: beyond it J_delta(Cb = 1) dwarfs the other curves). */
export const FIGURE_HA_MAX = 10;

/** The declared inputs of operation `testB`, in the order of the file and with their units. */
export const FILM_INPUTS: readonly { key: string; sym: string; unit: string; means: string }[] = [
  { key: "D_A", sym: "D_A", unit: "m²/s", means: "diffusivity of the solute in the liquid" },
  { key: "kL", sym: "k_L", unit: "m/s", means: "liquid film coefficient" },
  { key: "kG", sym: "k_G", unit: "m/s", means: "gas film coefficient" },
  { key: "kprime", sym: "k′", unit: "1/s", means: "pseudo-first-order rate constant" },
  { key: "mc", sym: "m_c", unit: "-", means: "interface distribution C_G/C_L" },
  { key: "CGb", sym: "C_G,b", unit: "mol/m³", means: "solute in the bulk gas" },
  { key: "Cb", sym: "C_b", unit: "mol/m³", means: "solute in the bulk liquid" },
];

/** The text of the first operation block of the witness's propsDict (the block of `testB`). */
function testBBlock(): string {
  const raw = tutorialByName(FILM_WITNESS)?.files.rawFiles?.[FILM_DICT];
  if (raw === undefined) throw new Error(`reactiveFilmData: ${FILM_WITNESS} is not in the bundled corpus`);
  const start = raw.indexOf(`name   ${FILM_OP};`);
  const end = raw.indexOf("}", start);
  if (start < 0 || end < 0) throw new Error("reactiveFilmData: operation testB not found in propsDict");
  return raw.slice(start, end);
}

/** The declared value of one input of `testB`, read from the case's own dictionary. */
export function declaredInput(key: string): number {
  const m = new RegExp(`^\\s*${key}\\s+([-+0-9.eE]+)\\s*;`, "m").exec(testBBlock());
  if (!m) throw new Error(`reactiveFilmData: key ${key} not found in operation testB`);
  return Number(m[1]);
}

/** The k' override of the witness; null at the declared value (the run is then the case as shipped). */
export function kprimeOverrides(kprime: number | null): ScalarOverride[] {
  if (kprime === null) return [];
  return [{ file: FILM_DICT, key: "kprime", value: Number(kprime.toPrecision(6)), occurrence: 1, unit: "" }];
}

/** The diagnostics of the operation `name` of a run (the engine's numbers), or null. */
export function filmDiag(run: FilmRun | null | undefined, name = FILM_OP): { [k: string]: number } | null {
  return run?.operationResults?.find((o) => o.name === name)?.diagnostics ?? null;
}

export interface SweepRow { Cb: number; Ha: number; a: number; b: number; aMinusB: number; E_zeroBulk: number; J0: number; J_delta: number; CI: number }

/** The engine's sweep file, parsed. */
export function sweepRows(run: FilmRun | null | undefined): SweepRow[] {
  const f = run?.csvFiles;
  const key = f && Object.keys(f).find((k) => k === FILM_SWEEP || k.endsWith("/" + FILM_SWEEP));
  if (!f || key === undefined) return [];
  const lines = f[key]!.split("\n").map((l) => l.trim()).filter((l) => l !== "");
  const head = (lines[0] ?? "").split(",");
  return lines.slice(1).map((l) => {
    const c = l.split(",");
    const g = (n: string): number => Number(c[head.indexOf(n)]);
    return { Cb: g("Cb"), Ha: g("Ha"), a: g("a"), b: g("b"), aMinusB: g("aMinusB"), E_zeroBulk: g("E_zeroBulk"),
      J0: g("J0"), J_delta: g("J_delta"), CI: g("CI") };
  });
}

/** The rows of one bulk concentration, in the file's order (increasing Ha). */
export const sweepFor = (rows: readonly SweepRow[], Cb: number): SweepRow[] => rows.filter((r) => r.Cb === Cb);

/** The bulk concentrations the sweep holds, ascending. */
export const sweepBulks = (rows: readonly SweepRow[]): number[] => [...new Set(rows.map((r) => r.Cb))].sort((x, y) => x - y);

/** PAGE: the first row of a sweep whose J_delta is negative (the bulk consumes more than the film delivers); null if none. */
export function firstNegative(rows: readonly SweepRow[]): SweepRow | null {
  return rows.find((r) => r.J_delta < 0) ?? null;
}

/** PAGE: J_delta / J0, the one function of the page for it. */
export const fluxRatio = (J0: number, Jdelta: number): number => Jdelta / J0;

/** PAGE: the direction of a flux, from its sign alone. */
export const fluxDirection = (J: number): "into the bulk" | "out of the bulk" | "none" =>
  J > 0 ? "into the bulk" : J < 0 ? "out of the bulk" : "none";
