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
  kineticTheoryFacts -- the numbers of the chapter `kinetic-theory` (BACKLOG
  C1088).  THE ENGINE'S and THE LITERATURE'S: kineticTheoryTable.json, native
  runs of choupoProps with the reference values of Berg and Moldover (2012) and
  Kestin et al. (1984) beside them (bin/curate/c1088_kinetic_rows.py).  THE
  SIMULATIONS': kineticTheorySim.json, recorded runs of a model gas with their
  checks (bin/curate/c1088_kinetic_discs.py).  THE PAGE'S: every function marked
  `page`; each hand example is held to the engine's value in the chapter's test.
\*---------------------------------------------------------------------------*/

import table from "./kineticTheoryTable.json";
import sim from "./kineticTheorySim.json";
import { KB, NA, R, freePathOf, meanSpeed, numberDensity, rmsSpeed } from "./kineticTheoryGas.js";
import { LIQ } from "./diffusionFilmsFacts.js";

export { KB, NA, R, freePathOf, meanSpeed, numberDensity, rmsSpeed };

/** Fixed decimals, true minus sign. */
export const f = (v: number, d = 1): string => (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d).replace("-", "\u2212");
/** `n` significant digits without an exponent. */
export const g = (v: number, n = 3): string => String(Number(v.toPrecision(n))).replace("-", "\u2212");
const SUP: Record<string, string> = { "-": "\u207b", 0: "\u2070", 1: "\u00b9", 2: "\u00b2", 3: "\u00b3", 4: "\u2074", 5: "\u2075", 6: "\u2076", 7: "\u2077", 8: "\u2078", 9: "\u2079" };
/** Scientific notation, `d` decimals. */
export const e = (v: number, d = 2): string => { const [m, p] = v.toExponential(d).split("e"); return `${m!.replace("-", "\u2212")} \u00d7 10${[...p!.replace("+", "")].map((c) => SUP[c]).join("")}`; };
/** A signed percentage. */
export const pct = (v: number, d = 1): string => `${v > 0 ? "+" : ""}${f(v, d)} %`;
/** Micropascal seconds of a value in Pa s; mW/(m K) of a value in W/(m K). */
export const uPas = (v: number, d = 2): string => f(v * 1e6, d);
export const mW = (v: number, d = 1): string => f(v * 1e3, d);

// ---- the engine's rows ------------------------------------------------------------------------------

export type GasId = "He" | "H2" | "N2" | "Ar" | "CH4" | "CO2";
export const GASES: readonly GasId[] = ["He", "H2", "N2", "Ar", "CH4", "CO2"];
export const NAME: Readonly<Record<string, string>> = { He: "He", H2: "H\u2082", N2: "N\u2082", O2: "O\u2082", Ar: "Ar", CH4: "CH\u2084", CO2: "CO\u2082", neon: "Ne", krypton: "Kr", Xe: "Xe", water: "water" };
export const T0 = 300, P0 = 1e5, T25 = 298.15;
export const TEMPS: readonly number[] = table.T;
export const REC = table.records, COLL = table.collision, AT25 = table.at25C, PRESSURE = table.pressure, POLAR = table.polar, EXPO = table.exponent;
export const muOf = (gas: GasId | "O2"): readonly number[] => table.mu.ChapmanEnskog[gas];
const at = (T: number): number => TEMPS.indexOf(T);
export const mu = (gas: GasId | "O2", T = T0): number => muOf(gas)[at(T)]!;
export const kEucken = (gas: GasId | "O2", T = T0): number => table.kappa.Eucken[gas][at(T)]!;
export const kModified = (gas: GasId | "O2", T = T0): number => table.kappa.modifiedEucken[gas][at(T)]!;
export const cpR = (gas: GasId | "O2", T = T0): number => table.cpOverR[gas][at(T)]!;
export const MIX_H2N2 = table.mixture["H2-N2"], MIX_HEAR = table.mixture["He-Ar"];
/** Kestin et al. (1984) beside the engine: pure helium and argon against temperature, and their mixtures. */
export const NOBLE = table.heliumArgon;
export const noble = (gas: "He" | "Ar", T: number): (typeof NOBLE.He)[number] => NOBLE[gas].find((r) => r.T === T)!;
export const mixed = (T: number, x: number): (typeof NOBLE.mixture)[number] => NOBLE.mixture.find((r) => r.T === T && r.xHe === x)!;
export const REFERENCE_GASES = Object.keys(AT25.gases) as (keyof typeof AT25.gases)[];
/** The liquid of the contrast in section 5, read from the table of `diffusion-and-films`. */
export const WATER_MU = (T: number): number => LIQ.mu[LIQ.T.indexOf(T)]!;

// ---- nitrogen at 300 K and 1 bar, by hand --------------------------------------------------------------

/** page: the elementary picture and its ingredients for a gas whose collision diameter is the record's sigma. */
export function elementary(gas: GasId | "O2", T = T0, P = P0) {
  const M = REC[gas].M, d = REC[gas].sigma_A * 1e-10, n = numberDensity(T, P), v = meanSpeed(T, M), m = (M * 1e-3) / NA, lambda = freePathOf(d, T, P), rho = n * m;
  const cv = (cpR(gas, T) - 1) * R;
  return { M, d, n, v, m, lambda, rho, cv, rms: rmsSpeed(T, M), z: v / lambda, spacing: n ** (-1 / 3), wall: (n * v) / 4, mu: (rho * v * lambda) / 3, k: ((n * v * lambda) / 3) * (cv / NA), D: (v * lambda) / 3 };
}
export const N2 = elementary("N2");
/** page: number in front of hard spheres in the first approximation, over the elementary third. */
export const FRONT = { mu: (15 * Math.PI) / 32, k: (75 * Math.PI) / 64, D: (9 * Math.PI) / 16 } as const;
/** page: the fit of Neufeld, Janzen and Aziz (1972) term by term, with the constants the recorder read in the engine's source. */
export const omegaTerms = (Ts: number): [number, number, number] => { const [a, b, c, d, q, h] = COLL.fit as [number, number, number, number, number, number]; return [a / Ts ** b, c * Math.exp(-d * Ts), q * Math.exp(-h * Ts)]; };
export const omega = (Ts: number): number => omegaTerms(Ts).reduce((s, x) => s + x, 0);
/** page: the Chapman-Enskog formula worked by hand, Pa s; M in g/mol, sigma in angstrom. */
export const chapmanEnskog = (M: number, T: number, sigma: number, om: number): number => (COLL.constant * Math.sqrt(M * T)) / (sigma * sigma * om);
/** page: conductivity from a viscosity, W/(m K). */
export const monatomicK = (muV: number, M: number): number => (15 / 4) * (R / (M * 1e-3)) * muV;
export const euckenK = (muV: number, M: number, c: number): number => (muV / (M * 1e-3)) * R * (c + 1.25);
export const modifiedK = (muV: number, M: number, c: number): number => (muV / (M * 1e-3)) * R * (3.75 + 1.32 * (c - 2.5));
/** page: Prandtl number c_p mu / k. */
export const prandtl = (gas: GasId, k: number): number => (cpR(gas) * R * mu(gas)) / (REC[gas].M * 1e-3) / k;
/** page: self-diffusivity that the modified Eucken form carries, m2/s. */
export const D_SELF = (1.32 * mu("N2")) / N2.rho;
/** page: slope of ln(mu) against ln(T) between two temperatures. */
export const slope = (m1: number, m2: number, T1: number, T2: number): number => Math.log(m2 / m1) / Math.log(T2 / T1);
/** The mixture of helium and argon where Wilke's rule puts the largest viscosity. */
export const PEAK = MIX_HEAR.mu.reduce((b, v, i) => (v > MIX_HEAR.mu[b]! ? i : b), 0);

// ---- the Knudsen number ------------------------------------------------------------------------------------

export const PRESSURES = [{ name: "1 bar", P: 1e5 }, { name: "0.10 bar", P: 1e4 }, { name: "1 mbar", P: 100 }, { name: "0.001 mbar", P: 0.1 }] as const;
/** The three channels the example's author chose. */
export const CHANNELS = [
  { id: "pore", name: "a catalyst pore, 10 nm", at: "1 bar", L: 1e-8, P: 1e5 },
  { id: "line", name: "a vacuum line, 50 mm", at: "0.001 mbar", L: 0.05, P: 0.1 },
  { id: "head", name: "a column head, 25 mm line", at: "0.10 bar", L: 0.025, P: 1e4 },
] as const;
export const pathN2 = (P: number): number => freePathOf(N2.d, T0, P);
export const knudsen = (P: number, L: number): number => pathN2(P) / L;
export const length = (m: number): string => (m < 1e-6 ? `${g(m * 1e9, 2)} nm` : m < 1e-3 ? `${g(m * 1e6, 2)} \u00b5m` : m < 1 ? `${g(m * 1e3, 2)} mm` : `${g(m, 2)} m`);

// ---- the recorded simulations ---------------------------------------------------------------------------------

export const SIM = sim, CHECKS = sim.checks;
export type CheckId = keyof typeof CHECKS;
interface Check { value: number; se?: number; theory?: number; band: (number | null)[]; inBand: number }
export const check = (id: CheckId): Check => CHECKS[id] as unknown as Check;
/** "value ± standard error", with as many decimals as the error asks for. */
export function measured(id: CheckId): string { const c = check(id); return pm(c.value, c.se ?? 0); }
export function pm(v: number, se: number): string { const d = se > 0 ? Math.min(5, Math.max(0, Math.ceil(-Math.log10(se)) + (Number(se.toExponential(0)[0]) < 3 ? 1 : 0))) : 3; return se > 0 ? `${f(v, d)} \u00b1 ${f(se, d)}` : f(v, d); }
export const theory = (id: CheckId, d: number): string => f(check(id).theory!, d);

export type PathKey = "0.02" | "0.04" | "0.08";
export const FLIGHTS = sim.flights;
/** page: share of flights between a and b for an exponential law of mean `mean`. */
export const share = (a: number, b: number, mean: number): number => Math.exp(-a / mean) - Math.exp(-b / mean);
/** page: free path of discs in a plane, in diameters, dilute gas; phi is the part of the area they cover. */
export const discPath = (phi: number): number => Math.PI / (8 * Math.SQRT2 * phi);

// ---- where the engine says what this chapter quotes ----------------------------------------------------------------

export const KINETIC_ENGINE_SOURCES = [
  { file: "src/thermo/transport/ChapmanEnskog.H", line: 32, contains: "Low-pressure gas viscosity from kinetic theory", claim: "the engine's Chapman-Enskog viscosity is for a gas at low pressure" },
  { file: "src/thermo/transport/NeufeldOmega.H", line: 39, contains: "1.16145", claim: "the collision integral is the fit of Neufeld, Janzen and Aziz" },
  { file: "src/thermo/transport/NeufeldOmega.H", line: 50, contains: "WHAT IS NOT HERE", claim: "the collision integral of diffusion is absent" },
  { file: "src/thermo/transport/ModifiedEucken.H", line: 36, contains: "1.32", claim: "the internal energy is weighted by 1.32" },
  { file: "src/thermo/transport/GasMixingRules.H", line: 40, contains: "Wilke 1950", claim: "the viscosity of a mixture follows Wilke's rule" },
  { file: "src/thermo/transport/Fuller.H", line: 35, contains: "T^1.75", claim: "the gas diffusivity is Fuller's correlation" },
] as const;
