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
  dataSourcesCase -- what the chapter "Sources of property data" reads from
  the bundled case it runs: tutorials/props/curation/curate02_vle_heldout_
  ethanol_water (fourteen measured ethanol + water bubble points, ten fitted
  and four held out).

  This module PARSES the case's own files (the dataset with its provenance
  and stated uncertainties, the propsDict with its split and the origin text
  of its acceptance band).  It fits nothing and types no number of the case:
  what the chapter shows is what the files say today.  The engine's own
  numbers (held-out deviation, band, verdict) come from the run, not from here.
\*---------------------------------------------------------------------------*/

import DATASET from "../../../../tutorials/props/curation/curate02_vle_heldout_ethanol_water/constant/experiments/etoh-water-bubble-lai2014.dat?raw";
import PROPS_DICT from "../../../../tutorials/props/curation/curate02_vle_heldout_ethanol_water/system/propsDict?raw";

import { readDataset, type DataRow } from "./leastSquaresRun.js";

/** The bundled identifier of the witness (no `tutorials/` prefix). */
export { LS_WITNESS as DS_WITNESS, LS_OP as DS_OP } from "./leastSquaresRun.js";

/** The case directory, as the prose names it. */
export const DS_CASE_DIR = "tutorials/props/curation/curate02_vle_heldout_ethanol_water";

/** One field of the dataset's `provenance {}` block, or null when absent. */
export function provenanceField(text: string, key: string): string | null {
  const block = /provenance\s*\{([\s\S]*?)\n\}/.exec(text);
  if (!block) return null;
  const m = new RegExp(`^\\s*${key}\\s+(?:"([^"]*)"|([^";]*));`, "m").exec(block[1]!);
  return m ? (m[1] ?? m[2])!.trim() : null;
}

/** The fields the chapter quotes from the dataset's provenance block. */
export interface Provenance {
  source: string; reviewStatus: string; citation: string;
  archive: string; doi: string; sha256: string;
}

export function readProvenance(text: string): Provenance | null {
  const keys = ["source", "reviewStatus", "citation", "archive", "doi", "sha256"] as const;
  const out: Partial<Provenance> = {};
  for (const k of keys) {
    const v = provenanceField(text, k);
    if (v === null) return null;
    out[k] = v;
  }
  return out as Provenance;
}

/** The confidence level (per cent) the dataset states for its uncertainties. */
export function uncertaintyLevel(text: string): number | null {
  const m = /uncertainty\s*\{[\s\S]*?level\s+([0-9.]+)\s*;/.exec(text);
  return m ? Number(m[1]) : null;
}

/** The rows the validation role holds out: the rows the `fit` entry discards
 *  (1-based), as the propsDict declares them. */
export function heldOutRows(props: string): number[] | null {
  const m = /role\s+fit\s*;\s*discard\s*\(([^)]*)\)/.exec(props);
  if (!m) return null;
  const rows = m[1]!.trim().split(/\s+/).map(Number);
  return rows.length > 0 && rows.every((r) => Number.isInteger(r) && r > 0) ? rows : null;
}

/** The two catalogue-model errors at the pure endpoints that the case adds to
 *  the largest held-out uncertainty (kelvin, as magnitudes), read from the
 *  origin sentence of its acceptance band. */
export function endpointErrors(props: string): { water: number; ethanol: number } | null {
  const w = /water\s+-?([0-9.]+)\s*K/.exec(props.slice(props.indexOf("origin  \"declared")));
  const e = /ethanol\s+-?([0-9.]+)\s*K/.exec(props.slice(props.indexOf("origin  \"declared")));
  return w && e ? { water: Number(w[1]), ethanol: Number(e[1]) } : null;
}

export interface CaseReading {
  rows: readonly DataRow[];
  held: readonly (DataRow & { row: number })[];
  fitted: number;
  /** mean of the held-out temperatures, K */
  meanT: number;
  /** mean and largest of the held-out stated expanded uncertainties, K */
  meanU: number;
  maxU: number;
  endpoints: { water: number; ethanol: number };
  /** the raw band, in per cent, as the case's own origin sentence prints it */
  statedRaw: number;
  provenance: Provenance;
  level: number;
}

/** Everything the chapter reads from the case's files, or null if any piece
 *  of the declaration has drifted from the shape this reader knows. */
export function readCase(dataset: string = DATASET, props: string = PROPS_DICT): CaseReading | null {
  const rows = readDataset(dataset);
  const heldRows = heldOutRows(props);
  const endpoints = endpointErrors(props);
  const provenance = readProvenance(dataset);
  const level = uncertaintyLevel(dataset);
  if (!rows || !heldRows || !endpoints || !provenance || level === null) return null;
  if (heldRows.some((r) => r > rows.length)) return null;
  const held = heldRows.map((row) => ({ row, ...rows[row - 1]! }));
  const meanT = held.reduce((a, r) => a + r.T, 0) / held.length;
  const meanU = held.reduce((a, r) => a + r.U, 0) / held.length;
  const maxU = Math.max(...held.map((r) => r.U));
  const stated = /=\s*([0-9.]+)\s*%,\s*rounded UP/.exec(props);
  if (!stated) return null;
  return { rows, held, fitted: rows.length - held.length, meanT, meanU, maxU,
    endpoints, statedRaw: Number(stated[1]), provenance, level };
}
