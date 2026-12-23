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
  solventScreenRead -- the READER of the solventScreen operation's CSV (C766).
  One row per pure solvent (kind `pure`, every record of the pool) and one per
  best blend (`blend2`, `blend3`: the engine keeps the top rows of each).
  NOTHING IS COMPUTED HERE: a reader turns text into numbers and words, and the
  test bans arithmetic from this module.  Columns, as the engine writes them
  (src/propertyOps/SolventScreen.cpp, the header line of the CSV block):
  kind,rank,solvent1,solvent2,solvent3,phi1,phi2,phi3,source,dD,dP,dH (MPa^0.5),
  Ra (MPa^0.5), RED, one_liquid.
\*---------------------------------------------------------------------------*/

export interface ScreenRow {
  kind: "pure" | "blend2" | "blend3";
  /** The engine's rank inside its kind. */
  rank: number;
  /** Solvent names, 1 to 3. */
  solvents: string[];
  /** Volume fractions, as many as solvents. */
  phi: number[];
  source: string;
  dD: number; dP: number; dH: number;
  Ra: number; RED: number;
  oneLiquid: string;
}

export interface ScreenTable { pure: ScreenRow[]; blend2: ScreenRow[]; blend3: ScreenRow[] }

const NEED = ["kind", "rank", "solvent1", "solvent2", "solvent3", "phi1", "phi2", "phi3", "source",
  "dD_MPa05", "dP_MPa05", "dH_MPa05", "Ra_MPa05", "RED", "one_liquid"];

/** Parse the CSV; throws on a header it does not know, so a renamed column fails loudly. */
export function readScreenCsv(text: string): ScreenTable {
  const out: ScreenTable = { pure: [], blend2: [], blend3: [] };
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (lines.length === 0) return out;
  const cols = lines[0]!.split(",");
  for (const c of NEED) if (!cols.includes(c)) throw new Error(`solventScreen CSV lacks the column ${c}`);
  const ix = (c: string) => cols.indexOf(c);
  for (const line of lines.slice(1)) {
    const f = line.split(",");
    const kind = f[ix("kind")] as ScreenRow["kind"];
    if (kind !== "pure" && kind !== "blend2" && kind !== "blend3") continue;
    const n = kind === "pure" ? 1 : kind === "blend2" ? 2 : 3;
    const solvents = [f[ix("solvent1")]!, f[ix("solvent2")]!, f[ix("solvent3")]!].slice(0, n);
    const phi = [f[ix("phi1")]!, f[ix("phi2")]!, f[ix("phi3")]!].slice(0, n).map(Number);
    out[kind].push({
      kind, rank: Number(f[ix("rank")]), solvents, phi, source: f[ix("source")]!,
      dD: Number(f[ix("dD_MPa05")]), dP: Number(f[ix("dP_MPa05")]), dH: Number(f[ix("dH_MPa05")]),
      Ra: Number(f[ix("Ra_MPa05")]), RED: Number(f[ix("RED")]), oneLiquid: f[ix("one_liquid")]!,
    });
  }
  return out;
}

/** The row of a pure solvent by name, or undefined. */
export function pureRow(t: ScreenTable, name: string): ScreenRow | undefined {
  return t.pure.find((r) => r.solvents[0] === name);
}

/** The name a reader sees for a catalogue identifier: the words of the identifier apart, its leading
 *  locants with their commas (14Dioxane is 1,4-dioxane).  The catalogue holds identifiers only. */
export function solventName(id: string): string {
  if (/^[A-Z0-9]+$/.test(id)) return id;                                   // a formula: CS2
  const locants = (d: string): string => d.split("").join(",");
  return id
    .replace(/^nN(?=[A-Z])/, "N,N-").replace(/^([nomp])(?=[A-Z])/, "$1-")
    .replace(/^(\d+)(?=[A-Z])/, (_, d: string) => `${locants(d)}-`)
    .replace(/([a-z])(\d+)(?=[A-Z])/g, (_, c: string, d: string) => `${c}-${locants(d)}-`)
    .replace(/([a-z])(?=[A-Z])/g, "$1 ")
    .replace(/[A-Z](?=[a-z])/g, (c) => c.toLowerCase());
}

/** The label of a row: names joined with the fractions of a blend. */
export function rowLabel(r: ScreenRow): string {
  return r.kind === "pure" ? solventName(r.solvents[0]!) : r.solvents.map((s, i) => `${solventName(s)} ${r.phi[i]!.toFixed(1)}`).join(" + ");
}
