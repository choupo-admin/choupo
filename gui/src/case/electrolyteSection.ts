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
  electrolyteSection -- the ONE shared module of the EduTools section
  "Electrolyte activity models" (C704; reduced by C1047 to what its chapters
  share): the temperature and the upper molality of the comparisons, the
  water-only basis of an `ionActivity` run, the shape of a run the readers
  take, and one declared step of arithmetic.

  NO PHYSICS HERE.  The activity coefficients are the engine's.
\*---------------------------------------------------------------------------*/

export const ES_CASE_NAME = "electrolyteSection";
export const ES_T_25 = 298.15;
/** The curves run to 6 mol/kg: past the measured tables of CaCl2 and Na2SO4, which is where the models part. */
export const ES_M_MAX = 6;

/** The water-only basis the `ionActivity` operations override with the
 *  per-ion model they name. */
export const ES_THERMO = [
  "recordType    thermophysicalPropertySystem;",
  "schemaVersion 1;", "",
  "components    ( water );", "",
  "equilibrium", "{",
  "    formulation gammaPhi;",
  "    liquid { activityModel ideal; standardState pureLiquid; }",
  "    vapour { fugacityModel idealGas; }",
  "}", "",
].join("\n");

/** What the readers take from an engine run: diagnostics, CSV files and notes. */
export interface EsRun {
  operationResults?: readonly { name: string; diagnostics: { [k: string]: number } }[];
  csvFiles?: { [rel: string]: string };
  advisories?: readonly { category: string; severity: string; locus: string; message: string }[];
}

/** 100 (x / ref - 1): the difference of two values, per cent. */
export const diffPct = (x: number, ref: number): number => 100 * (x / ref - 1);
