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
  A RECORDED engine run for the NaCl + NH4Cl chapters of the salt-mixtures
  page (DEV.md 4c C570, slice S8): the electrolyteMixingFit operation of the
  curation case data/curation/mixing/NH4-Na-Cl, run by choupoProps at commit
  bf6304c0bb (build/c570-s3 worktree).  Three logs hold the numbers, copied,
  never retyped:
    fit-caseKT-window.log       the case as shipped (its own K(T) of halite and
                                sal-ammoniac), window 293.0-303.3 K -> CASE_ROWS
    fit-catalogueKT-window.log  the same window with the catalogue's K(T)
                                -> CATALOGUE_ROWS, CATALOGUE_FIT
    diag-catalogue-290-341K.log the catalogue's K(T) on every binary end-point
                                of the laboratory, 290-341 K -> BINARY_CATALOGUE
  (the logs are in /home/vitor/.cache/choupo/c570/runs/s3/).  The case's own
  `expected` file holds the headline numbers (CASE_FIT) and a GUI test reads it
  and compares: if the case is re-recorded the test goes red here.
  r = ln IAP - ln K(T) of the saturating solid; r(zero) at theta = psi = 0,
  r(fit) at the fitted values; mSat is the re-solved solubility of the
  saturating salt, mol/kg water; errPct the relative error against the
  measurement.  The measured rows themselves are NOT stored here: the page
  reads the case's own .dat files (saltMixingNH4Na.ts).
\*---------------------------------------------------------------------------*/

export type NH4NaRole = "fitted" | "heldOut" | "binary";
export interface NH4NaRow {
  T: number; mNaCl: number; mNH4Cl: number; solid: "NaCl" | "NH4Cl";
  rZero: number; rFit: number; mSat: number; errPct: number; role: NH4NaRole;
}

export const NH4NA_RUN = {
  commit: "bf6304c0bb",
  logs: ["fit-caseKT-window.log", "fit-catalogueKT-window.log", "diag-catalogue-290-341K.log"],
  caseDir: "data/curation/mixing/NH4-Na-Cl",
} as const;

/** The case as shipped: operation mix_NH4_Na_Cl, rows of the printed table. */
export const CASE_ROWS: readonly NH4NaRow[] = [
  { T: 297.5, mNaCl: 5.7499, mNH4Cl: 0.9346, solid: "NaCl", rZero: 0.0662, rFit: 0.0087, mSat: 5.736, errPct: -0.24, role: "fitted" },
  { T: 302.0, mNaCl: 5.7766, mNH4Cl: 0.9346, solid: "NaCl", rZero: 0.0686, rFit: 0.0119, mSat: 5.7573, errPct: -0.33, role: "heldOut" },
  { T: 295.5, mNaCl: 5.349, mNH4Cl: 1.8697, solid: "NaCl", rZero: 0.1186, rFit: 0.0074, mSat: 5.3378, errPct: -0.21, role: "fitted" },
  { T: 300.2, mNaCl: 5.3728, mNH4Cl: 1.8697, solid: "NaCl", rZero: 0.1174, rFit: 0.0075, mSat: 5.3612, errPct: -0.22, role: "fitted" },
  { T: 298.7, mNaCl: 4.9825, mNH4Cl: 2.8038, solid: "NaCl", rZero: 0.1602, rFit: 0.0021, mSat: 4.9794, errPct: -0.06, role: "fitted" },
  { T: 297.4, mNaCl: 4.6257, mNH4Cl: 3.739, solid: "NaCl", rZero: 0.2097, rFit: 0.0117, mSat: 4.6096, errPct: -0.35, role: "fitted" },
  { T: 296.9, mNaCl: 0.4277, mNH4Cl: 6.8847, solid: "NH4Cl", rZero: 0.0046, rFit: -0.0101, mSat: 6.9185, errPct: 0.49, role: "fitted" },
  { T: 302.4, mNaCl: 0.4277, mNH4Cl: 7.3404, solid: "NH4Cl", rZero: 0.0164, rFit: 0.0078, mSat: 7.3122, errPct: -0.38, role: "heldOut" },
  { T: 293.2, mNaCl: 0.8556, mNH4Cl: 6.3285, solid: "NH4Cl", rZero: 0.027, rFit: -0.0114, mSat: 6.3628, errPct: 0.54, role: "fitted" },
  { T: 297.6, mNaCl: 0.8556, mNH4Cl: 6.6476, solid: "NH4Cl", rZero: 0.0302, rFit: 0.0003, mSat: 6.6466, errPct: -0.02, role: "fitted" },
  { T: 297.5, mNaCl: 1.7109, mNH4Cl: 6.0686, solid: "NH4Cl", rZero: 0.0785, rFit: 0.0106, mSat: 6.0389, errPct: -0.49, role: "fitted" },
  { T: 302.6, mNaCl: 1.7109, mNH4Cl: 6.4279, solid: "NH4Cl", rZero: 0.077, rFit: 0.0283, mSat: 6.3443, errPct: -1.3, role: "heldOut" },
  { T: 299.4, mNaCl: 2.566, mNH4Cl: 5.5967, solid: "NH4Cl", rZero: 0.1112, rFit: 0.0059, mSat: 5.5817, errPct: -0.27, role: "heldOut" },
  { T: 302.9, mNaCl: 2.566, mNH4Cl: 5.8736, solid: "NH4Cl", rZero: 0.1211, rFit: 0.0379, mSat: 5.7736, errPct: -1.7, role: "heldOut" },
  { T: 299.6, mNaCl: 3.4224, mNH4Cl: 5.0694, solid: "NH4Cl", rZero: 0.1561, rFit: 0.0052, mSat: 5.0575, errPct: -0.24, role: "fitted" },
  { T: 297.6, mNaCl: 3.8154, mNH4Cl: 4.7001, solid: "NH4Cl", rZero: 0.176, rFit: -0.0126, mSat: 4.727, errPct: 0.57, role: "fitted" },
  { T: 298.2, mNaCl: 4.3, mNH4Cl: 4.35, solid: "NH4Cl", rZero: 0.1641, rFit: -0.0629, mSat: 4.4763, errPct: 2.9, role: "heldOut" },
  { T: 298.2, mNaCl: 4.3, mNH4Cl: 4.35, solid: "NaCl", rZero: 0.1692, rFit: -0.0638, mSat: 4.3847, errPct: 1.97, role: "heldOut" },
  { T: 293.1, mNaCl: 6.1343, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.0015, rFit: 0.0015, mSat: 6.1318, errPct: -0.04, role: "binary" },
  { T: 297.6, mNaCl: 6.136, mNH4Cl: 0.0, solid: "NaCl", rZero: -0.0031, rFit: -0.0031, mSat: 6.1413, errPct: 0.09, role: "binary" },
  { T: 302.0, mNaCl: 6.1605, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.0016, rFit: 0.0016, mSat: 6.1578, errPct: -0.04, role: "binary" },
  { T: 293.4, mNaCl: 0.0, mNH4Cl: 6.9892, solid: "NH4Cl", rZero: -0.0014, rFit: -0.0014, mSat: 6.9942, errPct: 0.07, role: "binary" },
  { T: 297.8, mNaCl: 0.0, mNH4Cl: 7.3294, solid: "NH4Cl", rZero: 0.0027, rFit: 0.0027, mSat: 7.3196, errPct: -0.13, role: "binary" },
  { T: 303.2, mNaCl: 0.0, mNH4Cl: 7.7347, solid: "NH4Cl", rZero: -0.0012, rFit: -0.0012, mSat: 7.7393, errPct: 0.06, role: "binary" },
];

/** Same window and operation with the catalogue's K(T): the refused fit. */
export const CATALOGUE_ROWS: readonly NH4NaRow[] = [
  { T: 297.5, mNaCl: 5.7499, mNH4Cl: 0.9346, solid: "NaCl", rZero: 0.1013, rFit: 0.0299, mSat: 5.7038, errPct: -0.8, role: "fitted" },
  { T: 302.0, mNaCl: 5.7766, mNH4Cl: 0.9346, solid: "NaCl", rZero: 0.1003, rFit: 0.0303, mSat: 5.7293, errPct: -0.82, role: "heldOut" },
  { T: 295.5, mNaCl: 5.349, mNH4Cl: 1.8697, solid: "NaCl", rZero: 0.1553, rFit: 0.0198, mSat: 5.3211, errPct: -0.52, role: "fitted" },
  { T: 300.2, mNaCl: 5.3728, mNH4Cl: 1.8697, solid: "NaCl", rZero: 0.1504, rFit: 0.0175, mSat: 5.3479, errPct: -0.46, role: "fitted" },
  { T: 298.7, mNaCl: 4.9825, mNH4Cl: 2.8038, solid: "NaCl", rZero: 0.1943, rFit: 0.0078, mSat: 4.9723, errPct: -0.2, role: "fitted" },
  { T: 297.4, mNaCl: 4.6257, mNH4Cl: 3.739, solid: "NaCl", rZero: 0.2448, rFit: 0.0206, mSat: 4.601, errPct: -0.53, role: "fitted" },
  { T: 296.9, mNaCl: 0.4277, mNH4Cl: 6.8847, solid: "NH4Cl", rZero: 0.0077, rFit: -0.0027, mSat: 6.8935, errPct: 0.13, role: "fitted" },
  { T: 302.4, mNaCl: 0.4277, mNH4Cl: 7.3404, solid: "NH4Cl", rZero: 0.0007, rFit: 0.0018, mSat: 7.3342, errPct: -0.09, role: "heldOut" },
  { T: 293.2, mNaCl: 0.8556, mNH4Cl: 6.3285, solid: "NH4Cl", rZero: 0.0431, rFit: 0.005, mSat: 6.3145, errPct: -0.22, role: "fitted" },
  { T: 297.6, mNaCl: 0.8556, mNH4Cl: 6.6476, solid: "NH4Cl", rZero: 0.0309, rFit: 0.0089, mSat: 6.6214, errPct: -0.39, role: "fitted" },
  { T: 297.5, mNaCl: 1.7109, mNH4Cl: 6.0686, solid: "NH4Cl", rZero: 0.0795, rFit: 0.0202, mSat: 6.0188, errPct: -0.82, role: "fitted" },
  { T: 302.6, mNaCl: 1.7109, mNH4Cl: 6.4279, solid: "NH4Cl", rZero: 0.0607, rFit: 0.0377, mSat: 6.3303, errPct: -1.52, role: "heldOut" },
  { T: 299.4, mNaCl: 2.566, mNH4Cl: 5.5967, solid: "NH4Cl", rZero: 0.1056, rFit: 0.01, mSat: 5.5752, errPct: -0.38, role: "heldOut" },
  { T: 302.9, mNaCl: 2.566, mNH4Cl: 5.8736, solid: "NH4Cl", rZero: 0.1038, rFit: 0.0502, mSat: 5.7625, errPct: -1.89, role: "heldOut" },
  { T: 299.6, mNaCl: 3.4224, mNH4Cl: 5.0694, solid: "NH4Cl", rZero: 0.1499, rFit: 0.0024, mSat: 5.0649, errPct: -0.09, role: "fitted" },
  { T: 297.6, mNaCl: 3.8154, mNH4Cl: 4.7001, solid: "NH4Cl", rZero: 0.1767, rFit: -0.0268, mSat: 4.7466, errPct: 0.99, role: "fitted" },
  { T: 298.2, mNaCl: 4.3, mNH4Cl: 4.35, solid: "NH4Cl", rZero: 0.1627, rFit: -0.094, mSat: 4.5021, errPct: 3.5, role: "heldOut" },
  { T: 298.2, mNaCl: 4.3, mNH4Cl: 4.35, solid: "NaCl", rZero: 0.2037, rFit: -0.0624, mSat: 4.3711, errPct: 1.65, role: "heldOut" },
  { T: 293.1, mNaCl: 6.1343, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.0401, rFit: 0.0401, mSat: 6.0671, errPct: -1.1, role: "binary" },
  { T: 297.6, mNaCl: 6.136, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.0319, rFit: 0.0319, mSat: 6.0821, errPct: -0.88, role: "binary" },
  { T: 302.0, mNaCl: 6.1605, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.0332, rFit: 0.0332, mSat: 6.1038, errPct: -0.92, role: "binary" },
  { T: 293.4, mNaCl: 0.0, mNH4Cl: 6.9892, solid: "NH4Cl", rZero: 0.014, rFit: 0.014, mSat: 6.9409, errPct: -0.69, role: "binary" },
  { T: 297.8, mNaCl: 0.0, mNH4Cl: 7.3294, solid: "NH4Cl", rZero: 0.0026, rFit: 0.0026, mSat: 7.3198, errPct: -0.13, role: "binary" },
  { T: 303.2, mNaCl: 0.0, mNH4Cl: 7.7347, solid: "NH4Cl", rZero: -0.0196, rFit: -0.0196, mSat: 7.8124, errPct: 1.0, role: "binary" },
];

/** The catalogue's K(T) on the laboratory's binary end-points, 290-341 K. */
export const BINARY_CATALOGUE: readonly NH4NaRow[] = [
  { T: 293.1, mNaCl: 6.1343, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.0401, rFit: 0.0401, mSat: 6.0671, errPct: -1.1, role: "binary" },
  { T: 297.6, mNaCl: 6.136, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.0319, rFit: 0.0319, mSat: 6.0821, errPct: -0.88, role: "binary" },
  { T: 302.0, mNaCl: 6.1605, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.0332, rFit: 0.0332, mSat: 6.1038, errPct: -0.92, role: "binary" },
  { T: 304.3, mNaCl: 6.178, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.035, rFit: 0.035, mSat: 6.1179, errPct: -0.97, role: "binary" },
  { T: 307.8, mNaCl: 6.1894, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.027, rFit: 0.027, mSat: 6.1427, errPct: -0.75, role: "binary" },
  { T: 311.5, mNaCl: 6.2072, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.0193, rFit: 0.0193, mSat: 6.1735, errPct: -0.54, role: "binary" },
  { T: 313.9, mNaCl: 6.2168, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.0119, rFit: 0.0119, mSat: 6.1958, errPct: -0.34, role: "binary" },
  { T: 318.1, mNaCl: 6.2457, mNH4Cl: 0.0, solid: "NaCl", rZero: 0.0035, rFit: 0.0035, mSat: 6.2394, errPct: -0.1, role: "binary" },
  { T: 321.5, mNaCl: 6.264, mNH4Cl: 0.0, solid: "NaCl", rZero: -0.0083, rFit: -0.0083, mSat: 6.2789, errPct: 0.24, role: "binary" },
  { T: 323.4, mNaCl: 6.2801, mNH4Cl: 0.0, solid: "NaCl", rZero: -0.0124, rFit: -0.0124, mSat: 6.3025, errPct: 0.36, role: "binary" },
  { T: 327.8, mNaCl: 6.309, mNH4Cl: 0.0, solid: "NaCl", rZero: -0.0287, rFit: -0.0287, mSat: 6.3617, errPct: 0.84, role: "binary" },
  { T: 333.7, mNaCl: 6.3573, mNH4Cl: 0.0, solid: "NaCl", rZero: -0.0498, rFit: -0.0498, mSat: 6.4507, errPct: 1.47, role: "binary" },
  { T: 293.4, mNaCl: 0.0, mNH4Cl: 6.9892, solid: "NH4Cl", rZero: 0.014, rFit: 0.014, mSat: 6.9409, errPct: -0.69, role: "binary" },
  { T: 297.8, mNaCl: 0.0, mNH4Cl: 7.3294, solid: "NH4Cl", rZero: 0.0026, rFit: 0.0026, mSat: 7.3198, errPct: -0.13, role: "binary" },
  { T: 303.2, mNaCl: 0.0, mNH4Cl: 7.7347, solid: "NH4Cl", rZero: -0.0196, rFit: -0.0196, mSat: 7.8124, errPct: 1.0, role: "binary" },
  { T: 307.6, mNaCl: 0.0, mNH4Cl: 8.0965, solid: "NH4Cl", rZero: -0.0338, rFit: -0.0338, mSat: 8.2404, errPct: 1.78, role: "binary" },
  { T: 313.3, mNaCl: 0.0, mNH4Cl: 8.5132, solid: "NH4Cl", rZero: -0.0699, rFit: -0.0699, mSat: 8.8385, errPct: 3.82, role: "binary" },
  { T: 318.8, mNaCl: 0.0, mNH4Cl: 8.972, solid: "NH4Cl", rZero: -0.0977, rFit: -0.0977, mSat: 9.4748, errPct: 5.6, role: "binary" },
  { T: 323.7, mNaCl: 0.0, mNH4Cl: 9.4391, solid: "NH4Cl", rZero: -0.1169, rFit: -0.1169, mSat: 10.1067, errPct: 7.07, role: "binary" },
  { T: 329.1, mNaCl: 0.0, mNH4Cl: 9.8405, solid: "NH4Cl", rZero: -0.1651, rFit: -0.1651, mSat: 10.9036, errPct: 10.8, role: "binary" },
  { T: 333.4, mNaCl: 0.0, mNH4Cl: 10.2266, solid: "NH4Cl", rZero: -0.1959, rFit: -0.1959, mSat: 11.6511, errPct: 13.93, role: "binary" },
  { T: 340.2, mNaCl: 0.0, mNH4Cl: 10.771, solid: "NH4Cl", rZero: -0.2626, rFit: -0.2626, mSat: 13.2431, errPct: 22.95, role: "binary" },
];

/** Catalogue K(T) fit, window 293.0-303.3 K (fit-catalogueKT-window.log). */
export const CATALOGUE_FIT = {
  theta: -0.221959735318, thetaSe: 0.0438178088511,
  psi: 0.0295561127422, psiSe: 0.00659420498027, correlation: -0.99968322357,
  naclField: { theta: -0.316294, thetaSe: 8.4e-2, psi: 0.043760, psiSe: 1.3e-2 },
  nh4clField: { theta: -0.065000, thetaSe: 3.0e-2, psi: 0.006322, psiSe: 4.5e-3 },
  fieldsAgree: false,
} as const;

/** Case K(T): the two fields alone (fit-caseKT-window.log, EACH FIELD ALONE). */
export const CASE_FIELDS = {
  naclField: { theta: -0.140361, thetaSe: 3.3e-2, psi: 0.017339, psiSe: 5.1e-3 },
  nh4clField: { theta: -0.061685, thetaSe: 4.3e-2, psi: 0.005815, psiSe: 6.4e-3 },
  fieldsAgree: true,
} as const;

/** Held-out groups (fit-caseKT-window.log, HELD OUT). */
export const CASE_HELD_OUT = [
  { what: "band 301.15-303.3 K", n: 3, aad: 0.673, max: 1.300 },
  { what: "level 2.566 mol/kg NaCl", n: 2, aad: 0.985, max: 1.703 },
  { what: "invariant point 298.2 K (Table 3)", n: 2, aad: 2.436, max: 2.903 },
] as const;

/** Headline numbers of operation mix_NH4_Na_Cl: copied from the case's
 *  `expected` (a GUI test compares them); combinationWeight is the ratio the
 *  case README names for the one identified combination theta + w psi. */
export const CASE_FIT = {
  theta: -0.127098833622, thetaSe: 0.0247209400935, psi: 0.0154925209354, psiSe: 0.00372026552167, correlation: -0.999683165225,
  nFit: 11, nHeldOut: 7, tMin: 293.2, tMax: 300.2,
  inSampleMaxPct: 0.573366298735, heldOutMaxPct: 2.90306616746, heldOutAadPct: 1.26597028189,
  thetaOnly: -0.0241845932703, combinationWeight: 6.5,
} as const;
