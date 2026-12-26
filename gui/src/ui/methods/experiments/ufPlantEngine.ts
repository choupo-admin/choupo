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
  The engine's recorded run of the plant room (C702 S3 + S4, one run since C709).

  The numbers of this file come from the engine: `choupoBatch` ran
  tutorials/batch/membrane/diafilter05_peg_nacl_one_run, in which ONE vessel
  concentrates to C* = c_g/e on the gel law and then, when its recipe sets
  `diafiltrateRatio` to 1, washes at constant volume to 20 ppm of NaCl.
  bin/curate/record_uf_plant_run.py wrote ufPlantEngineRun.json from the run's
  `arc1_...` and `arc2_...` values and from its trajectory (volume, polymer g/L
  and salt ppm are unit conversions of engine columns), and refuses a run that is
  not the one of the case's golden.  This recorded run is the INITIAL state of the
  page and what it shows when the browser's engine cannot run the case; the live
  run (ufPlantLive.ts) replaces it as soon as the engine answers.  Nothing below
  integrates a law; it reads the trajectory and says so (OriginMark mode
  "recorded" or "live").
\*---------------------------------------------------------------------------*/

import run from "./ufPlantEngineRun.json";
import type { EngineRun } from "../originKinds.js";

export interface EnginePoint {
  t_h: number; V_L: number; C_gL: number; J_LMH: number; cs_ppm: number;
  /** make-up over the volume in the vessel, since the run began */
  diavolumes: number;
  /** permeate since the run began */
  V_perm_L: number;
  stage: "conc" | "DF";
}
export interface EnginePlantRun {
  case: string; commit: string; MW: { water: number; NaCl: number; PEG20000: number }; area_m2: number; TMP_bar: number;
  t_conc_s: number; t_DF_s: number; V_r_L: number; VCF: number; diavolumes: number; V_DF_L: number;
  R_obs_NaCl: number; recovery_PEG: number;
  /** the salt kept by the wash alone (amount at the end over amount at the switch), and the law at the rejection of the switch */
  washoutActual: number; washoutIdeal: number;
  /** the state of the switch stands twice: the last of "conc" and the first of "DF" */
  points: EnginePoint[];
}
/** The same charge at ONE make-up ratio from the start to the end (Example 8 of the chapter `batch-membrane`). */
export interface PartialRatioRun {
  ratio: number; t_end_s: number; V_initial_L: number; V_final_L: number; diavolumes: number; V_perm_L: number; V_DF_L: number;
  m_DF_kg: number; recovery_NaCl: number; recovery_PEG: number; cs_ppm: number;
}
/** What the recorder writes beside the page's own run. */
export interface RecordedPlantRun extends EnginePlantRun {
  m_DF_kg: number; recovery_NaCl: number; partial: PartialRatioRun;
  /** the case's declared c_gel, and the unit's own results on the product of concentration and flux: c_g/e and the largest product the run met */
  c_gel_gL: number; c_gelOverE_gL: number; cJ_max_gm2h: number;
}

export const ENGINE_PLANT = run as unknown as RecordedPlantRun;

export const enginePlantOrigin = (r: EnginePlantRun = ENGINE_PLANT): EngineRun =>
  ({ mode: "recorded", case: r.case, commit: r.commit });

/** The engine's stage times in hours and their sum (the run's own end times). */
export function engineTimes(r: EnginePlantRun = ENGINE_PLANT): { t_conc_h: number; t_DF_h: number; t_total_h: number } {
  const c = r.t_conc_s / 3600, d = r.t_DF_s / 3600;
  return { t_conc_h: c, t_DF_h: d, t_total_h: c + d };
}
