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
  ColumnLiquidStability -- does a converged column's stage liquid split?
  (C538 slice A).

  Every column model solves ONE liquid per stage.  A stage whose liquid sits
  inside a miscibility gap is then published as one liquid at exit 0: its
  K-values, temperature and duty are those of a liquid that cannot exist.
  This module runs the EXISTING Michelsen tangent-plane test
  (solver/StabilityTest.H, the flash's own code and threshold) on every stage
  liquid of the CONVERGED profile, with trial starts from each pure component,
  each binary midpoint and the neighbouring stages' liquids.

    tm < -1e-3        the run is NOT converged: refused by name (stage, T, P, x,
                      the trial composition, tm, the remedy).
    -1e-3 <= tm < 0   an advisory; the run stands.
    tm >= 0           stable; nothing changes.

  Published: profile column `tpd` (tm_min per stage) and KPIs tpdMin,
  tpdMinStage, stagesUnstable, tpdTested.  NOT TESTED, announced once and
  counted (tpdTested = 0): a package with reactive equilibrium, a package
  whose liquid has no activity model, a profile without stage compositions.
  The test is a search by starts, not a proof of stability.
\*---------------------------------------------------------------------------*/

#pragma once

#include <map>
#include <string>

#include "core/Types.H"
#include "result/UnitProfile.H"
#include "solver/StabilityTest.H"

namespace Choupo { class ThermoPackage; class Phase; }

namespace Choupo::columnLiquidStability {

//  The per-stage tangent-plane test of the check below (its starts: pure components, binary
//  midpoints, the neighbouring stages, an unstable stage's trial lent to the others), returned
//  stage by stage.  ONE home: `check` and the column's two-liquid solve (liquidPhases two) call it.
//  C765: P_bar is PER STAGE (size N, bar), each stage tested at its own pressure.
std::vector<solver::StabilityResult> stageStability(const Phase& ph, const std::vector<scalar>& P_bar,
                                                    const std::vector<scalar>& T,
                                                    const std::vector<sVector>& x);

//  Returns 0, or 1 when a stage liquid is unstable beyond the threshold.
//  Reads T and x_<comp> from `profile`, adds the `tpd` column and the KPIs.
//  `policyVerdict` (one result per stage), when given, IS the verdict: the phase policy of a
//  `liquidPhases two;` column took it on the state it accepted (the same searches), and the check
//  publishes it without deriving it again.
int check(const std::string& unitName, const ThermoPackage& thermo, const std::vector<scalar>& P_bar,
          UnitProfile& profile, std::map<std::string, scalar>& kpis,
          const std::vector<solver::StabilityResult>* policyVerdict = nullptr);

//  C550 S2c, COLUMN HALF: `operation { certifyLiquids yes; }`.  INFORMATION ONLY.  After the
//  column is accepted, each stage's PUBLISHED liquid (the two liquids xI_/xII_ of a split stage,
//  the stage x otherwise) is handed to solver::certifyLiquidStability at the stage's own (T, P).
//  Adds the profile column `proven` (1 proven stable, 0 undecided, -1 unstable, -2 not
//  certifiable; the worst of a split stage's two liquids), the KPIs `stagesProven`,
//  `stagesCertUnstable`, `stagesUndecided`, `stagesNotCertifiable`, and prints the table headed
//  `proven (model, T, P)`.  Never refuses, never read by the phase policy or the solve.
void certifyStages(const std::string& unitName, const ThermoPackage& thermo, const std::vector<scalar>& P_bar,
                   UnitProfile& profile, std::map<std::string, scalar>& kpis, int verbosity);

//  The overhead condensate of a TOTAL condenser (composition y_1 at its bubble
//  point): refused when it is two liquids, pointing at `condenser { type
//  decanter; }` (C538 B4).  Returns 0 or 1.
int checkCondensate(const std::string& unitName, const ThermoPackage& thermo, scalar P_bar,
                    scalar T_cond, const sVector& xD);

//  A published liquid product (the decanter's distillate): refused when it is two
//  liquids published as one.  Returns 0 or 1.
int checkProduct(const std::string& unitName, const ThermoPackage& thermo, scalar P_bar,
                 scalar T, const sVector& x, const std::string& what);

}
