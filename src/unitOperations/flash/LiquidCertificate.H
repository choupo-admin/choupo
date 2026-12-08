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
-------------------------------------------------------------------------------
Function
    Choupo::certifyPublishedLiquid, Choupo::applyLiquidCertificate

Description
    THE LIQUID CERTIFICATE OF THE FLASH, BY DEFAULT (C655 slice 1a; design
    record docs/design/c655-certificate-by-default.md; Theory Guide
    \\ref{sec:stability-certificate}).  For `phaseSet LL` and `VLLE`
    `IsothermalFlash::solveCore` hands its converged answer here once the
    search is over.  One certificate per answer, on liquid alpha (at equal
    activities the two liquids share one tangent plane), at

        eps = -tmRefusalThreshold  (1e-3: the proof and the search judge on
                                    ONE band, the one the flash refuses on),

    on the liquid phase's OWN activity model and on the present components
    only (solver/PresentComponentsCertificate.H).  The verdict decides:

      PROVEN STABLE   the answer stands; one line at verbosity >= 2;
      UNDECIDED       the answer stands; a NOTE on stderr and an advisory
                      (the box budget is a count, never a time);
      NOT CERTIFIABLE the answer stands; one info line naming the reason
                      (a model with no interval enclosure, an equation-of-
                      state liquid, a reactive package);
      UNSTABLE        the answer is NOT published: the solution is marked not
                      converged with a message naming the certificate's
                      point and tm, and the unit refuses as it does for an
                      unconverged split (slice 1b will first restart the
                      search from that point).

    A VERDICT IS A STATEMENT ABOUT THE ACTIVITY MODEL'S GIBBS SURFACE AS
    STORED, not about the real mixture.  `operation { certifyLiquids no; }`
    switches the whole thing off (the answer and the log are then what they
    were before C655); `yes` is accepted and also prints the older
    information block (liquid beta too).

\*---------------------------------------------------------------------------*/

#pragma once

#include "unitOperations/flash/IsothermalFlash.H"
#include "solver/StabilityCertificate.H"

#include <string>

namespace Choupo {

struct LiquidCertificateVerdict
{
    //  false: nothing to certify (not converged, single vapour).
    bool                         ran = false;
    solver::StabilityCertificate cert;
    //  The certificate's own sentence, or the reason nothing could be run.
    std::string                  sentence;
};

//  Certify liquid alpha of `sol` at (T, P).  Never throws on a model that
//  cannot be certified: that is the NOT CERTIFIABLE verdict, with its reason.
LiquidCertificateVerdict certifyPublishedLiquid(const FlashSolution& sol,
                                                const ThermoPackage& thermo,
                                                scalar T_K, scalar P_Pa);

//  certifyPublishedLiquid, then the decision above applied to `sol`
//  (UNSTABLE clears `sol.converged` and rewrites `sol.regime`), the lines
//  printed (verbosity >= 2) and the advisories raised.  Returns the verdict.
//  `restartable` (slice 1b): an UNSTABLE verdict leaves `sol` untouched and
//  prints nothing, for the caller to restart the search from the point.
LiquidCertificateVerdict applyLiquidCertificate(FlashSolution& sol,
                            const ThermoPackage& thermo,
                            scalar T_K, scalar P_Pa, int verbosity,
                            bool printed, bool restartable = false);

//  The slice 1b restart, announced: one NOTE on stderr and, at verbosity
//  >= 2, one line, naming the certificate's point and the new pair.
void announceCertificateRestart(const FlashSolution& restarted,
                                const sVector& certificatePoint,
                                const ThermoPackage& thermo, int verbosity,
                                int round, bool routeChanged = false);

//  Appended to a refused answer's message after a restart (round >= 1).
void noteRestartInRefusal(FlashSolution& sol, int rounds);

} // namespace Choupo
