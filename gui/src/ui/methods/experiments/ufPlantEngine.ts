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
  The engine's two-stage run of the plant room (C702 S3 + S4).

  The numbers of this file come from the engine: `choupoBatch` ran
  tutorials/batch/membrane/diafilter04_peg_nacl_concentrate_wash (concentration
  to C* = c_g/e on the gel law, `batchDiafilter`) and, from its final state,
  diafilter04b_peg_nacl_wash (constant-volume wash to 20 ppm of NaCl).
  bin/curate/record_uf_plant_run.py wrote ufPlantEngineRun.json from the two
  trajectories (volume, polymer g/L and salt ppm are unit conversions of engine
  columns).  This recorded run is the INITIAL state of the page and the fallback when
  the browser build of the engine cannot run the two cases; the live run
  (ufPlantLive.ts) replaces it as soon as the engine answers.  Nothing below
  integrates a law; it reads the trajectory and says so (OriginMark mode
  "recorded" or "live").
\*---------------------------------------------------------------------------*/

import run from "./ufPlantEngineRun.json";
import type { EngineRun } from "../originKinds.js";

export interface EnginePoint { t_h: number; V_L: number; C_gL: number; J_LMH: number; cs_ppm: number; diavolumes: number; stage: "conc" | "DF"; }
export interface EnginePlantRun {
  cases: string[]; commit: string; MW: { water: number; NaCl: number; PEG20000: number }; area_m2: number; TMP_bar: number;
  t_conc_s: number; t_DF_s: number; V_r_L: number; VCF: number; diavolumes: number; V_DF_L: number;
  R_obs_NaCl: number; recovery_PEG: number; washoutActual: number; washoutIdeal: number;
  points: EnginePoint[];
}

export const ENGINE_PLANT = run as unknown as EnginePlantRun;

export const enginePlantOrigin = (r: EnginePlantRun = ENGINE_PLANT): EngineRun =>
  ({ mode: "recorded", case: r.cases.join(" + "), commit: r.commit });

/** The engine's stage times in hours and their sum (the run's own end times). */
export function engineTimes(r: EnginePlantRun = ENGINE_PLANT): { t_conc_h: number; t_DF_h: number; t_total_h: number } {
  const c = r.t_conc_s / 3600, d = r.t_DF_s / 3600;
  return { t_conc_h: c, t_DF_h: d, t_total_h: c + d };
}
