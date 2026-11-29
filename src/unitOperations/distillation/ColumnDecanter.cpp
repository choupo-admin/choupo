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

#include "unitOperations/distillation/ColumnDecanter.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <stdexcept>

#include "thermo/ThermoPackage.H"
#include "thermo/phase/Phase.H"
#include "unitOperations/flash/IsothermalFlash.H"

namespace Choupo::columnDecanter {

namespace {
std::size_t waterIndex(const ThermoPackage& thermo)
{
    for (std::size_t i = 0; i < thermo.n(); ++i)
        if (thermo.comp(i).name() == "water") return i;
    return static_cast<std::size_t>(-1);
}
}

Spec read(const DictPtr& cd, const std::string& unit)
{
    const std::string who = "DistillationColumn '" + unit + "': `condenser { type decanter; }`";
    Spec s;
    s.declared = true;
    if (!cd->found("T"))
        throw std::runtime_error(who + " needs the decanter temperature: `T 313.15 K;`"
            " (the condensate is cooled to it and split there).");
    s.T = cd->lookupScalar("T", Dims::temperature);
    if (!(s.T > 0.0))
        throw std::runtime_error(who + ": `T` must be a positive temperature.");
    if (!cd->found("reflux"))
        throw std::runtime_error(who + " needs `reflux organic;` or"
            " `reflux aqueous;`: which layer the column takes back whole.");
    std::string word;
    bool isWord = true;
    try { word = cd->lookupWord("reflux"); } catch (const std::exception&) { isWord = false; }
    if (isWord)
    {
        if (word == "organic")      { s.word = "organic"; s.fOrg = 1.0; s.fAq = 0.0; }
        else if (word == "aqueous") { s.word = "aqueous"; s.fOrg = 0.0; s.fAq = 1.0; }
        else
            throw std::runtime_error(who + ": `reflux " + word + ";` is not known."
                "  Accepted: organic, aqueous.");
    }
    else
        throw std::runtime_error(who + ": `reflux ( fOrganic fAqueous );` is not built: a share of EACH"
            " layer refluxed leaves a distillate that is two liquids, and this column publishes one"
            " liquid per product.  Write `reflux organic;` or `reflux aqueous;` (the whole layer"
            " returns, the whole other layer is the distillate).");
    return s;
}

Result split(const ThermoPackage& thermo, const Spec& spec, scalar P_Pa,
             const sVector& zin, scalar C, scalar Lr)
{
    Result r;
    sVector z = zin;
    { scalar s = 0.0; for (auto v : z) s += v; if (s > 0.0) for (auto& v : z) v /= s; }
    r.xOrg = z; r.xAq = z; r.xAlpha = z; r.xBeta = z; r.xReflux = z;

    if (thermo.phasesOfType("liquid").size() < 2)
        throw std::runtime_error("the decanter splits the condensate with the liquid-liquid"
            " flash, which needs TWO named liquid phases in thermoPhysPropDict"
            " (`formulation gammaGamma; liquidPhases ( {name waterRich;} {name organicRich;} );`"
            " with a vapour block); this package declares "
            + std::to_string(thermo.phasesOfType("liquid").size()) + ".");
    const std::size_t iW = waterIndex(thermo);
    if (iW == static_cast<std::size_t>(-1))
        throw std::runtime_error("`reflux organic|aqueous` names the aqueous liquid as the one"
            " richer in the component `water`, and this package has none.");

    FlashInput in;
    in.F = 1.0; in.T = spec.T; in.P = P_Pa; in.z = z;
    FlashOptions opts;
    opts.phaseSet  = PhaseSet::LL;
    opts.verbosity = 0;
    const auto sol = IsothermalFlash::solveCore(in, thermo, opts);

    if (sol.converged && sol.liquidLiquid)
    {
        r.split  = true;
        r.xAlpha = sol.x;
        r.xBeta  = sol.y;
        const scalar bBeta = sol.V_over_F;
        bool alphaIsAq = true;
        if (iW != static_cast<std::size_t>(-1)) alphaIsAq = sol.x[iW] >= sol.y[iW];
        r.xAq  = alphaIsAq ? sol.x : sol.y;
        r.xOrg = alphaIsAq ? sol.y : sol.x;
        r.wAq  = alphaIsAq ? 1.0 - bBeta : bBeta;
        r.wOrg = 1.0 - r.wAq;
    }

    if (!r.split)
    {
        r.xReflux = z;           // one liquid: a total condenser
        return r;
    }

    //  THE WHOLE CHOSEN LAYER REFLUXES AND THE WHOLE OTHER LAYER IS THE DISTILLATE: the
    //  decanter fixes the reflux, so R is a RESULT (R = w_chosen / w_other, found by the
    //  column's outer iteration), never a specification.
    r.xReflux = (spec.word == "organic") ? r.xOrg : r.xAq;
    (void)C; (void)Lr;
    return r;
}

scalar closure(const ThermoPackage& thermo, scalar T, const Result& r)
{
    if (!r.split) return 0.0;
    const auto liq = thermo.phasesOfType("liquid");
    const auto gA = thermo.phase(liq[0]).activityCoefficients(T, r.xAlpha);
    const auto gB = thermo.phase(liq[1]).activityCoefficients(T, r.xBeta);
    scalar m = 0.0;
    for (std::size_t i = 0; i < r.xAlpha.size(); ++i)
        if (r.xAlpha[i] > 1.0e-14 && r.xBeta[i] > 1.0e-14)
            m = std::max(m, std::abs(std::log(gA[i] * r.xAlpha[i]) - std::log(gB[i] * r.xBeta[i])));
    return m;
}

void print(const ThermoPackage& thermo, const Spec& spec, scalar P_Pa,
           const Result& r, scalar C, scalar Lr, scalar D, const sVector& xDist)
{
    const std::size_t n = thermo.n();
    std::cout << "\n  [decanter] T = " << std::fixed << std::setprecision(2) << spec.T
              << " K,  P = " << std::setprecision(4) << P_Pa / 1.0e5 << " bar,  condensate "
              << std::setprecision(4) << C * 3600.0 << " kmol/h\n";
    if (!r.split)
    {
        std::cout << "  [decanter] the condensate is ONE liquid at the decanter temperature:"
                     " the decanter behaves as a total condenser (reflux = distillate"
                     " composition).\n";
        return;
    }
    const auto line = [&](const char* nm, const sVector& x, scalar w)
    {
        std::cout << "    " << std::left << std::setw(8) << nm << std::right << " fraction "
                  << std::setprecision(6) << w << "  x = (";
        for (std::size_t i = 0; i < n; ++i)
            std::cout << (i ? ", " : "") << thermo.comp(i).name() << " " << std::setprecision(6) << x[i];
        std::cout << ")\n";
    };
    line("organic", r.xOrg, r.wOrg);
    line("aqueous", r.xAq, r.wAq);
    std::cout << "    reflux   the whole " << spec.word << " layer, " << std::setprecision(4)
              << Lr * 3600.0 << " kmol/h returned; the whole other layer is the distillate, "
              << D * 3600.0 << " kmol/h\n"
              << "    reflux ratio R = " << std::setprecision(8) << Lr / D
              << "  (a RESULT of the decanter, not a specification)\n";
    std::cout << "    distillate x = (";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << (i ? ", " : "") << thermo.comp(i).name() << " " << std::setprecision(6) << xDist[i];
    std::cout << ")\n";
    std::cout << "    LL closure max|ln(gamma x)_I - ln(gamma x)_II| = " << std::scientific
              << std::setprecision(3) << closure(thermo, spec.T, r) << "\n"
              << std::defaultfloat;
}

}
