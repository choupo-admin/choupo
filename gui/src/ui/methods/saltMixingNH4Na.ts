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
  The measured NaCl + NH4Cl + water rows of the salt-mixtures page, read from
  the curation case's OWN data files (one home: data/curation/mixing/NH4-Na-Cl
  /constant/experiments/, DEV.md 4c C570 S8).  The page types no measured
  number of this system; the engine reads these same files.
  Table 1 (Farelo, Fernandes & Avelino 2005, p. 1471): the saturation fields at a
  fixed level of the co-salt.  Table 3 (p. 1472): the isothermal invariant points.
\*---------------------------------------------------------------------------*/

const RAW = import.meta.glob(
  "../../../../data/curation/mixing/NH4-Na-Cl/constant/experiments/*.dat",
  { query: "?raw", import: "default", eager: true },
) as Record<string, string>;

export interface FieldRow {
  T: number; mNaCl: number; mNH4Cl: number; solid: "NaCl" | "NH4Cl";
  levelSalt: "NaCl" | "NH4Cl"; levelMolkg: number;
}
export interface InvariantRow { T: number; mNH4Cl: number; mNaCl: number }

function fileText(suffix: string): string {
  const k = Object.keys(RAW).find((p) => p.endsWith(suffix));
  if (!k) throw new Error(`measured file ${suffix} is not bundled`);
  return RAW[k]!;
}

/** Numeric data lines: those after the column header, outside the comment block. */
function dataLines(text: string): string[][] {
  const body = text.replace(/\/\*[\s\S]*?\*\//g, "").split("\n");
  return body.map((l) => l.trim().split(/\s+/)).filter((c) => c.length > 1 && /^[0-9.]+$/.test(c[0]!));
}

/** Table 1: the 80 rows of both saturation fields. */
export function fieldRows(): FieldRow[] {
  return dataLines(fileText("NaCl-NH4Cl-water-Farelo2005-T1.dat")).map((c) => ({
    T: Number(c[0]), mNaCl: Number(c[1]), mNH4Cl: Number(c[2]), solid: c[3] as FieldRow["solid"],
    levelSalt: c[4] as FieldRow["levelSalt"], levelMolkg: Number(c[5]),
  }));
}

/** Table 3: the invariant points (columns T, NH4Cl, NaCl). */
export function invariantRows(): InvariantRow[] {
  return dataLines(fileText("NaCl-NH4Cl-water-Farelo2005-T3.dat")).map((c) => ({
    T: Number(c[0]), mNH4Cl: Number(c[1]), mNaCl: Number(c[2]),
  }));
}
