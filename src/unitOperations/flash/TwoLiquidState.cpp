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
#include "unitOperations/flash/TwoLiquidState.H"

#include "core/Advisory.H"
#include "solver/StabilityTest.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/phase/Phase.H"
#include "unitOperations/flash/IsothermalFlash.H"
#include "unitOperations/flash/StreamEquilibrium.H"

#include <cmath>
#include <exception>
#include <iomanip>
#include <memory>
#include <sstream>
#include <string>

namespace Choupo::flashState {

bool declaresTwoLiquids(const ThermoPackage& thermo)
{
    return thermo.hasActivity() && !thermo.hasReactiveEquilibrium()
        && thermo.vleWorld() != "phiPhi"
        && thermo.phasesOfType("liquid").size() >= 2
        && !thermo.phasesOfType("vapor").empty()
        && thermo.phasesOfType("solid").empty();
}

namespace {

void keptAsOne(const std::string& why)
{
    AdvisoryLog::instance().add("twoLiquids", "warning", "flash",
        "a liquid the tangent-plane test finds unstable was kept as ONE"
        " liquid: the three-phase search gave no answer (" + why + ").  Its"
        " enthalpy leaves out the heat of the split");
}

} // namespace

bool resolveTwoLiquids(FlashSolution& fs, const FlashInput& in,
                       const ThermoPackage& thermo)
{
    if (!fs.converged || fs.threePhase || fs.liquidLiquid || fs.twoLiquids) return false;
    if (!(fs.V_over_F < 1.0 - 1.0e-9) || !declaresTwoLiquids(thermo)) return false;

    const sVector& x = (fs.V_over_F > 1.0e-9) ? fs.x : in.z;
    const Phase& liquid = thermo.phase(thermo.phasesOfType("liquid")[0]);
    //  What the test and the search raise is filed as the path: the state they
    //  end on is priced, and speaks for itself, in the caller's frame.
    AdvisoryFrame search("two liquids in a vapour-liquid answer");
    try
    {
        solver::StabilityStarts st;
        st.binaryMidpoints = true;
        st.secondOrder     = true;
        const auto r = solver::michelsenTPD(liquid, in.T, in.P / 1.0e5, x,
                                            solver::tmRefusalThreshold, 100, 1.0e-6, st);
        if (!r.unstable && !r.marginal) return false;
    }
    catch (const std::exception&)
    {
        rethrowHardRefusal();
        return false;           // the liquid could not be judged: one liquid, as before
    }

    //  The search a `phaseSet VLLE` unit runs on its own feed.
    FlashOptions o;
    o.verbosity      = 0;
    o.phaseSet       = PhaseSet::VLLE;
    o.certifyLiquids = true;
    FlashSolution t;
    try
    {
        t = IsothermalFlash::solveCore(in, thermo, o);
    }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();
        keptAsOne(e.what());
        return false;
    }
    if (!t.converged) { keptAsOne("not converged: " + t.regime); return false; }
    if (!t.threePhase && !t.liquidLiquid) return false;     // one liquid after all

    const auto ports = vllePorts(t, thermo.n());
    auto layers = std::make_shared<LiquidLayers>();
    layers->alpha  = ports.alpha.beta;  layers->xAlpha = ports.alpha.z;
    layers->beta   = ports.beta.beta;   layers->xBeta  = ports.beta.z;
    const scalar L = layers->alpha + layers->beta;
    if (!(layers->alpha > 1.0e-9 && layers->beta > 1.0e-9)) return false;

    fs.V_over_F = ports.vapour.beta;
    if (fs.V_over_F > 1.0e-9) fs.y = ports.vapour.z;
    fs.x.assign(thermo.n(), 0.0);
    for (std::size_t i = 0; i < thermo.n(); ++i)
        fs.x[i] = (layers->alpha * layers->xAlpha[i] + layers->beta * layers->xBeta[i]) / L;
    fs.K        = t.K;
    fs.residual = t.residual;
    fs.regime   = (fs.V_over_F > 1.0e-9) ? "two-phase, the liquid in two layers"
                                         : "two liquids";
    fs.twoLiquids = layers;
    return true;
}

std::string threePhaseLineSentence(const ThermoPackage& thermo, const sVector& z,
                                   scalar T, scalar P)
{
    if (!declaresTwoLiquids(thermo)) return "";
    std::size_t present = 0;
    for (scalar v : z) if (v > 0.0) ++present;
    if (present != 2) return "";
    const auto vapourAt = [&](scalar t, bool& ok)
    {
        FlashInput in; in.F = 1.0; in.T = t; in.P = P; in.z = z;
        std::string discarded;
        const auto fs = flashDiscardingSupercriticalSplit(in, thermo, FlashOptions{}, discarded);
        ok = ok && fs.converged;
        return vapourFractionOf(fs);
    };
    bool ok = true;
    const scalar below = vapourAt(T - 0.05, ok), above = vapourAt(T + 0.05, ok);
    if (!ok || !(above - below > 1.0e-2)) return "";
    std::ostringstream m;
    m << "the outlet lies on the three-phase line of this pair: a vapour and two"
         " liquids of two components have one temperature at one pressure, "
      << std::fixed << std::setprecision(2) << T << " K at "
      << std::setprecision(4) << P / 1.0e5 << " bar, and there the vapour"
         " fraction takes any value from " << std::setprecision(4) << below
      << " to " << above << ".  A stream of this T, P and composition does not"
         " say which, so no outlet is published: ask for a temperature above or"
         " below the line, or for a duty that ends outside it";
    return m.str();
}

std::string twoLayersSentence(const FlashSolution& fs, const ThermoPackage& thermo)
{
    if (!fs.twoLiquids) return "";
    const auto& l = *fs.twoLiquids;
    const auto leading = [&](const sVector& x)
    {
        std::size_t k = 0;
        for (std::size_t i = 1; i < x.size(); ++i) if (x[i] > x[k]) k = i;
        std::ostringstream m;
        m << std::fixed << std::setprecision(4) << x[k] << " " << thermo.comp(k).name();
        return m.str();
    };
    std::ostringstream m;
    m << "the liquid leaving is TWO liquids: " << std::fixed << std::setprecision(4)
      << l.alpha << " of the stream at x = " << leading(l.xAlpha) << " and "
      << l.beta << " at x = " << leading(l.xBeta)
      << "; the duty prices each at its own composition";
    return m.str();
}

} // namespace Choupo::flashState
