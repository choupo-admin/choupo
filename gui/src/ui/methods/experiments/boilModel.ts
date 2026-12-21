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
  boilModel -- Experiment 4 of the page `thermo-experiments`: a binary
  mixture boiled under a piston (docs/design/c679-thermo-virtual-labs.md
  section 5.4; BACKLOG C679, slice L5).

  One mole of benzene and toluene (a CLOSED charge, overall benzene fraction z)
  under a piston at 101 325 Pa is heated.

  ENGINE (one run of props/thermo/boil01_binary_isobaric_charge, read from the
  diagnostics of its flashSpec operations; ideal gamma-phi, Raoult declared):
    bub<NN>, dew<NN>   pair PVF at vapour fraction 0 and 1, z = NN/100
    vf<NN>_<FF>        pair PVF at vapour fraction 0.25, 0.5, 0.75
    sub<NN>, sup<NN>   pair PH, the charge's enthalpy below the first bubble
                       and above the last drop
  Every operation returns T, the molar enthalpy H of the charge, the vapour
  fraction and the benzene fraction of the liquid (x) and of the vapour (y).

  PAGE (marked `page` on the screen):
    boiling range        T_dew - T_bub
    heat since the start H - H_start (constant pressure: the piston's work is
                         inside H)
    lever rule           z = (1 - V/F) x + (V/F) y, the residual of the rows
    relative volatility  (y_B / x_B) / (y_T / x_T)
    a state between rows linear in V/F between the two engine rows around it
\*---------------------------------------------------------------------------*/

export const BOIL_WITNESS = "props/thermo/boil01_binary_isobaric_charge";
export const BOIL_CHARGES = [0.3, 0.5, 0.7] as const;
export type Charge = (typeof BOIL_CHARGES)[number];
export const BOIL_LENS_Z = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9] as const;
export const BOIL_P_PA = 101325;
/** the states of a charge, in the order the heat is added */
export const BOIL_STATES = ["sub", "bub", "vf25", "vf50", "vf75", "dew", "sup"] as const;
export type BoilState = (typeof BOIL_STATES)[number];
export const STATE_LABEL: Readonly<Record<BoilState, string>> = {
  sub: "liquid below its boiling range", bub: "first bubble", vf25: "a quarter vaporised", vf50: "half vaporised",
  vf75: "three quarters vaporised", dew: "last drop", sup: "vapour above its boiling range",
};

export type OpSource = (name: string) => Readonly<Record<string, number>> | undefined;
const tag = (z: number): string => String(Math.round(z * 100)).padStart(2, "0");
const opName = (z: number, s: BoilState): string =>
  s === "bub" || s === "dew" || s === "sub" || s === "sup" ? `${s}${tag(z)}` : `vf${tag(z)}_${s.slice(2)}`;

export interface BoilRow {
  state: BoilState; z: number;
  /** K, ENGINE */ T: number;
  /** J/mol, ENGINE: the enthalpy of the whole charge */ H: number;
  /** ENGINE: moles of vapour per mole of charge */ V: number;
  /** ENGINE: benzene mole fractions of the liquid and the vapour; null where that phase is absent */ x: number | null; y: number | null;
}

const fin = (v: number | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function boilRow(src: OpSource, z: number, s: BoilState): BoilRow | null {
  const d = src(opName(z, s));
  const T = fin(d?.["T"]), H = fin(d?.["H"]), V = fin(d?.["vaporFraction"]);
  if (T === null || H === null || V === null) return null;
  const x = fin(d?.["x_benzene"]), y = fin(d?.["y_benzene"]);
  return { state: s, z, T, H, V, x: s === "sup" ? null : x ?? z, y: s === "sub" ? null : y ?? z };
}

/** The rows of a charge, in the order the heat is added; a charge without the intermediate rows has only the first bubble and the last drop. */
export function boilStates(src: OpSource, z: number): BoilRow[] {
  return BOIL_STATES.map((s) => boilRow(src, z, s)).filter((r): r is BoilRow => r !== null);
}

export interface LensPoint { z: number; Tbub: number; Tdew: number; yFirst: number; xLast: number }
/** ENGINE rows of the T-x-y lens: the bubble line, the dew line and the tie-line ends. */
export function lensRows(src: OpSource): LensPoint[] {
  const out: LensPoint[] = [];
  for (const z of BOIL_LENS_Z) {
    const b = boilRow(src, z, "bub"), d = boilRow(src, z, "dew");
    if (b && d && b.y !== null && d.x !== null) out.push({ z, Tbub: b.T, Tdew: d.T, yFirst: b.y, xLast: d.x });
  }
  return out;
}

/** PAGE: the boiling range, K. */
export const boilingRange = (bub: BoilRow, dew: BoilRow): number => dew.T - bub.T;
/** PAGE: the heat from the first bubble to the last drop, J/mol. */
export const heatOfBoiling = (bub: BoilRow, dew: BoilRow): number => dew.H - bub.H;
/** PAGE: the heat added since the first row of the charge, J/mol. */
export const heatSince = (start: BoilRow, r: BoilRow): number => r.H - start.H;
/** PAGE: the residual of the lever rule on a two-phase row: z - [(1 - V) x + V y]. */
export function leverResidual(r: BoilRow): number | null {
  return r.x === null || r.y === null ? null : r.z - ((1 - r.V) * r.x + r.V * r.y);
}
/** PAGE: relative volatility of benzene to toluene from the two compositions of a two-phase row. */
export function relativeVolatility(r: BoilRow): number | null {
  if (r.x === null || r.y === null) return null;
  return (r.y / r.x) / ((1 - r.y) / (1 - r.x));
}

/** PAGE: between the engine rows at V/F = 0.25, 0.5, 0.75 (and the bubble and dew rows): the vapour fraction at which the vapour holds `y` benzene, with the heat there and the moles of liquid left; null outside the rows. */
export function stateAtVaporComposition(rows: readonly BoilRow[], y: number): { V: number; H: number; liquidLeft: number; T: number; x: number } | null {
  const two = rows.filter((r) => r.y !== null && r.x !== null && r.V >= 0 && r.V < 1);
  for (let i = 1; i < two.length; i++) {
    const a = two[i - 1]!, b = two[i]!;
    if ((a.y! - y) * (b.y! - y) <= 0 && a.y !== b.y) {
      const k = (y - a.y!) / (b.y! - a.y!), V = a.V + (b.V - a.V) * k;
      const z = a.z, x = (z - V * y) / (1 - V);
      return { V, H: a.H + (b.H - a.H) * k, liquidLeft: 1 - V, T: a.T + (b.T - a.T) * k, x };
    }
  }
  return null;
}
