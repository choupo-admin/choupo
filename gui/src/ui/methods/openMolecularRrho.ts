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
  openMolecularRrho -- the ideal-gas entropy of the water molecule from its
  structure, by the rigid-rotor harmonic-oscillator (RRHO) approximation.

  The arithmetic the chapter "From molecular structure to properties" sets
  beside the engine's record: the geometry and the three harmonic frequencies
  are those of the PySCF example of the chapter's table of programs (the
  geometry that example prints, not optimised; the RHF/def2-SVP frequencies
  it printed), the constants are the 2019 SI values.  The translational term
  is the Sackur-Tetrode relation, the rotational term the asymmetric-top
  high-temperature limit with symmetry number 2, the vibrational term the
  harmonic oscillator.  Nothing here is fitted.
\*---------------------------------------------------------------------------*/

const KB = 1.380649e-23;       // J/K
const H = 6.62607015e-34;      // J s
const C_CM = 2.99792458e10;    // cm/s
const NA = 6.02214076e23;      // 1/mol
const AMU = 1.66053906660e-27; // kg
export const R_GAS = KB * NA;  // J/(mol K)

/** The geometry of the PySCF example: element, atomic mass (u), x y z (angstrom). */
export const WATER_ATOMS: readonly { el: string; mass: number; xyz: readonly [number, number, number] }[] = [
  { el: "O", mass: 15.999, xyz: [0, 0, 0.1173] },
  { el: "H", mass: 1.008, xyz: [0, 0.7572, -0.4692] },
  { el: "H", mass: 1.008, xyz: [0, -0.7572, -0.4692] },
];

/** The harmonic frequencies that example printed, 1/cm. */
export const WATER_FREQ_CM: readonly number[] = [1790, 3972, 4062];

/** Symmetry number of the rotation of water (C2v). */
export const WATER_SIGMA = 2;

export interface Rrho { trans: number; rot: number; vib: number; total: number; }

/** Molar mass, u. */
export const waterMass = (): number => WATER_ATOMS.reduce((s, a) => s + a.mass, 0);

/** Principal moments of inertia, kg m^2 (planar C2v: the axes are the symmetry axes). */
export function waterInertia(): [number, number, number] {
  const M = waterMass();
  const com = [0, 1, 2].map((i) => WATER_ATOMS.reduce((s, a) => s + a.mass * a.xyz[i]!, 0) / M);
  const I: [number, number, number] = [0, 0, 0];
  for (const a of WATER_ATOMS) {
    const x = a.xyz[0] - com[0]!, y = a.xyz[1] - com[1]!, z = a.xyz[2] - com[2]!;
    I[0] += a.mass * (y * y + z * z);
    I[1] += a.mass * (x * x + z * z);
    I[2] += a.mass * (x * x + y * y);
  }
  return [I[0] * AMU * 1e-20, I[1] * AMU * 1e-20, I[2] * AMU * 1e-20];
}

/** The three terms of the entropy, J/(mol K), at T (K) and P (Pa). */
export function waterRrho(T: number, P: number): Rrho {
  const m = waterMass() * AMU;
  const trans = R_GAS * (Math.log(Math.pow(2 * Math.PI * m * KB * T / (H * H), 1.5) * KB * T / P) + 2.5);
  const [ia, ib, ic] = waterInertia();
  const rot = R_GAS * (Math.log(Math.sqrt(Math.PI) / WATER_SIGMA
    * Math.pow(8 * Math.PI * Math.PI * KB * T / (H * H), 1.5) * Math.sqrt(ia * ib * ic)) + 1.5);
  let vib = 0;
  for (const nu of WATER_FREQ_CM) {
    const x = H * C_CM * nu / (KB * T);
    vib += R_GAS * (x / (Math.exp(x) - 1) - Math.log(1 - Math.exp(-x)));
  }
  return { trans, rot, vib, total: trans + rot + vib };
}

/** The value of `key <number>;` in a record's text, or null. */
export function recordNumber(text: string | null, key: string): number | null {
  if (!text) return null;
  const m = new RegExp(`^\\s*${key}\\s+([-+0-9.eE]+)\\s*;`, "m").exec(text);
  return m ? Number(m[1]) : null;
}

/** Molar mass of a formula from standard atomic masses (g/mol). */
export const ATOMIC_MASS: Readonly<Record<string, number>> = { C: 12.011, H: 1.008, O: 15.999 };
export const formulaMass = (counts: Readonly<Record<string, number>>): number =>
  Object.entries(counts).reduce((s, [el, n]) => s + n * (ATOMIC_MASS[el] ?? NaN), 0);
