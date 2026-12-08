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
    (implementation; see LiquidCertificate.H)

\*---------------------------------------------------------------------------*/

#include "unitOperations/flash/LiquidCertificate.H"

#include "core/Advisory.H"
#include "solver/PresentComponentsCertificate.H"
#include "solver/StabilityTest.H"
#include "thermo/ThermoPackage.H"
#include "thermo/phase/LiquidPhase.H"

#include <cstdio>
#include <iostream>
#include <sstream>

namespace Choupo {

LiquidCertificateVerdict certifyPublishedLiquid(const FlashSolution& sol,
                                                const ThermoPackage& thermo,
                                                scalar T_K, scalar P_Pa)
{
    LiquidCertificateVerdict v;
    //  Is a liquid published?  A split (LL or VLLE) and a liquid with its
    //  vapour carry liquid alpha in `x`; a single liquid is the whole answer;
    //  a single vapour holds none.
    const bool liquid = sol.threePhase || sol.liquidLiquid || sol.V_over_F < 1.0;
    if (!sol.converged || !liquid) return v;
    v.ran = true;

    solver::StabilityCertificateOptions opt;
    opt.eps = -solver::tmRefusalThreshold;

    std::string why;
    const ActivityModel* model = nullptr;
    if (thermo.hasReactiveEquilibrium())
        why = "the package resolves a reactive electrolyte equilibrium"
              " (speciation is solved jointly)";
    else
    {
        const auto liq = thermo.phasesOfType("liquid");
        if (!liq.empty())
            if (const auto* lp = dynamic_cast<const LiquidPhase*>(&thermo.phase(liq[0])))
                model = &lp->activity();
        if (!model)
            why = "the package has no activity-coefficient liquid"
                  " (equation-of-state liquid)";
    }
    if (!why.empty())
    {
        v.cert.verdict = solver::StabilityVerdict::NotCertifiable;
        v.cert.T = T_K; v.cert.P = P_Pa; v.cert.eps = opt.eps;
        v.cert.reason = why;
        v.sentence = v.cert.sentence();
        return v;
    }
    v.cert = solver::certifyPresentLiquidStability(*model, T_K, P_Pa, sol.x, opt);
    v.sentence = v.cert.sentence();
    return v;
}

LiquidCertificateVerdict
applyLiquidCertificate(FlashSolution& sol, const ThermoPackage& thermo,
                       scalar T_K, scalar P_Pa, int verbosity, bool printed,
                       bool restartable)
{
    const LiquidCertificateVerdict v = certifyPublishedLiquid(sol, thermo, T_K, P_Pa);
    if (!v.ran) return v;
    using solver::StabilityVerdict;
    const char* where = "isothermalFlash liquid certificate";
    //  `printed`: the older information block of `certifyLiquids yes;` prints
    //  the same sentence; the decision is the same either way.
    const bool say = verbosity >= 2 && !printed;
    switch (v.cert.verdict)
    {
        case StabilityVerdict::ProvenStable:
            if (say)
                std::cout << "  [flash] liquids " << v.sentence << "\n    "
                          << solver::StabilityCertificate::assumptions() << "\n\n";
            break;
        case StabilityVerdict::NotCertifiable:
            if (say)
                std::cout << "  [flash] liquids " << v.sentence << "\n\n";
            //  No advisory: NOT CERTIFIABLE is a property of the declared model
            //  (C655 design record), said once at verbosity >= 2; a run below
            //  that verbosity prints and publishes exactly what it did before.
            break;
        case StabilityVerdict::Undecided:
        {
            if (say)
                std::cout << "  [flash] liquids " << v.sentence << "\n\n";
            const std::string m = v.sentence
                + " (a larger box budget or `certifyLiquids no;` is the user's choice;"
                  " the search's answer is kept)";
            if (AdvisoryLog::instance().add("solver", "warning", where, m))
                std::cerr << "NOTE: " << where << ": " << m << ".\n";
            break;
        }
        case StabilityVerdict::Unstable:
        {
            if (restartable && !v.cert.point.empty()) break;   // the caller restarts
            std::ostringstream m;
            m << "isothermalFlash liquid stability certificate (C655): the split"
                 " the search found is NOT a stable state of the activity model: "
              << v.sentence
              << ".  A further phase lowers the Gibbs energy; the answer is refused"
                 " rather than published.  `operation { certifyLiquids no; }` restores"
                 " the unproven answer.";
            if (verbosity >= 2) std::cout << "  [flash] liquids " << v.sentence << "\n\n";
            sol.converged = false;
            sol.certificateRefused = true;
            sol.regime    = m.str();
            break;
        }
    }
    return v;
}

void announceCertificateRestart(const FlashSolution& r, const sVector& pt,
                                const ThermoPackage& thermo, int verbosity,
                                int round, bool routeChanged)
{
    auto fmt = [&](const sVector& v)
    {
        std::ostringstream o;
        o.precision(4);
        for (std::size_t i = 0; i < v.size() && i < thermo.n(); ++i)
            if (v[i] > 1.0e-6)
                o << (o.tellp() > 0 ? ", " : "") << thermo.comp(i).name() << " " << v[i];
        return o.str();
    };
    std::ostringstream m;
    m << "the liquid stability certificate found the search's answer UNSTABLE at ("
      << fmt(pt) << "); the search was restarted from that point (round "
      << round << ")";
    if (r.converged && (r.liquidLiquid || r.threePhase))
        m << " and published liquid alpha (" << fmt(r.x) << ") + liquid beta ("
          << fmt(r.y) << ")";
    else if (r.converged)
        m << " and published the liquid (" << fmt(r.x) << ")";
    else
        m << " and found no answer";
    if (routeChanged)
        m << "; the restart used the stability-driven route; the case declares"
             " gibbsMinimisation";
    std::cerr << "NOTE: isothermalFlash: " << m.str() << ".\n";
    if (verbosity >= 2)
        std::cout << "  [flash] liquids " << m.str() << "\n\n";
}

void noteRestartInRefusal(FlashSolution& sol, int rounds)
{
    if (rounds > 0 && !sol.converged)
        sol.regime += "  (the search was restarted from the certificate's point "
                      + std::to_string(rounds) + " time(s) and the answer is still unstable)";
}

} // namespace Choupo
