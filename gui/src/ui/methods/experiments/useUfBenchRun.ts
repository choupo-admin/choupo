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
  Where the bench's numbers come from (C702 S2).

  The case steady/membranes/membrane29_labstak_m20_peg_nacl sweeps the
  transmembrane pressure over its four solutions with `outerDict`; the
  sweep driver is not exposed by the browser build of the engine, so the page
  reads a RECORDED run (ufBenchRun.json: choupoSolve's sweep_TMP.csv, the
  declared k_film, c_gel and A_w of the case, and the two student groups'
  tables of constant/experimental/).  The recorded run is announced as such
  on every engine number (an OriginMark with mode "recorded").  When the
  sweep runs in the browser the hook below becomes a live run; no component
  changes, because every number is read through ufBenchModel.ts.
\*---------------------------------------------------------------------------*/

import type { EngineRun } from "../originKinds.js";
import { RUN, type UfRun } from "./ufBenchModel.js";

export interface UfBenchRun { run: UfRun; origin: EngineRun; live: false; }

const RECORDED: UfBenchRun = {
  run: RUN,
  origin: { mode: "recorded", case: RUN.case, commit: RUN.commit },
  live: false,
};

/** The run the bench reads: the recorded one today. */
export function useUfBenchRun(): UfBenchRun {
  return RECORDED;
}
