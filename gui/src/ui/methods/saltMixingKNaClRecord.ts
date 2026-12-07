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
  A RECORDED engine result for the estimation of theta and psi of NaCl + KCl
  + water: the operation electrolyteMixingFit of the curation case
  data/curation/mixing/K-Na-Cl, read from that case's own `expected` file
  (the golden of the last commit that changed it, f9d612738b).  The case is
  not bundled in the browser, so the chapter quotes the golden; the test
  tests/saltMixingKNaCl.test.ts reads `expected` and holds every number here
  to it, so a re-record of the case turns that test red.

  held_298: the catalogue's theta and psi HELD (no fit) on the 293.0-303.3 K
  ternary rows.  fit_298: theta and psi fitted on the same 17 rows, case-local
  and diagnostic (nothing is promoted).  The case's K(T) of halite and sylvite
  and its pair records are the catalogue's; the fit window is 293.0-303.3 K.
\*---------------------------------------------------------------------------*/

export const KNACL_CASE = {
  caseDir: "data/curation/mixing/K-Na-Cl",
  engineCommit: "f9d612738b",
  operation: "electrolyteMixingFit",
  window: "293.0-303.3 K",
} as const;

/** `diag fit_298 ...` of the case's expected file. */
export const KNACL_FIT = {
  theta: 0.00624836118176,
  psi: -0.00665514916143,
  thetaSe: 0.0099808496218,
  psiSe: 0.00201163538165,
  correlation: -0.993064986892,
  inSampleAadPct: 0.590211384549,
  inSampleMaxPct: 1.8033369309,
  nFit: 17,
  fieldsAgree: false,
} as const;

/** `diag held_298 ...`: the catalogue's theta and psi, held, on the same rows. */
export const KNACL_HELD = {
  aadPctNaCl: 1.21797311667,
  aadPctKCl: 1.11026177631,
  nNaCl: 9,
  nKCl: 8,
} as const;
