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
-------------------------------------------------------------------------------
Description
    StabilityCertificateOp.cpp -- see StabilityCertificateOp.H.
\*---------------------------------------------------------------------------*/

#include "StabilityCertificateOp.H"

#include "core/Dictionary.H"
#include "solver/StabilityCertificate.H"
#include "thermo/ThermoPackage.H"
#include "thermo/activityCoefficient/ActivityModel.H"

#include <cmath>
#include <iostream>
#include <memory>
#include <stdexcept>
#include <string>

namespace Choupo {

std::string StabilityCertificateOp::diagnosticUnit(const std::string& key) const
{
    if (key == "eps" || key == "tm_lower" || key == "tm_upper"
        || key == "lowestBound" || key == "narrowest" || key.rfind("y_", 0) == 0)
        return "-";
    if (key == "T") return "K";
    if (key == "P") return "Pa";
    return "-";
}

int StabilityCertificateOp::run(const DictPtr& dict, const ThermoPackage& globalThermo,
                                int /*verbosity*/)
{
    diag_.clear();
    headline_.clear();
    auto override = thermoForOp(dict);
    const ThermoPackage& thermo = override ? *override : globalThermo;

    auto stateDict = dict->subDict("state");
    auto compDict  = stateDict->subDict("composition");
    const scalar T    = stateDict->lookupScalar("T", Dims::temperature);
    const scalar P_Pa = stateDict->lookupScalar("P", Dims::pressure);

    const std::size_t n = thermo.n();
    sVector z(n, 0.0);
    scalar zsum = 0.0;
    for (const auto& key : compDict->keys())
    {
        const std::size_t i = thermo.indexOf(key);
        z[i] = compDict->lookupScalar(key);
        zsum += z[i];
    }
    if (!(zsum > 0.0))
        throw std::runtime_error("stabilityCertificate: the composition sums to zero");
    for (auto& v : z) v /= zsum;

    solver::StabilityCertificateOptions opt;
    opt.eps = dict->lookupScalarOrDefault("eps", opt.eps);
    opt.maxBoxes = static_cast<long>(
        std::llround(dict->lookupScalarOrDefault("maxBoxes", static_cast<scalar>(opt.maxBoxes))));

    const solver::StabilityCertificate c =
        solver::certifyLiquidStability(thermo.activity(), T, P_Pa, z, opt);

    //  NOT CERTIFIABLE is a refusal by name (the model or the feed), never a
    //  verdict about the liquid.
    if (c.verdict == solver::StabilityVerdict::NotCertifiable)
        throw std::runtime_error("stabilityCertificate: " + c.sentence());

    std::cout << "\n  stabilityCertificate (C550 S2b2): liquid stability by"
                 " interval bound-and-bisect\n"
              << "    feed (mole fractions, normalised):";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << "  " << thermo.comp(i).name() << " " << z[i];
    std::cout << "\n    declared: eps = " << opt.eps << ", box budget = "
              << opt.maxBoxes << "\n    " << c.sentence() << "\n";
    std::cout << "    " << solver::StabilityCertificate::assumptions() << "\n";
    if (c.verdict == solver::StabilityVerdict::Unstable)
    {
        std::cout << "    exhibited composition:";
        for (std::size_t i = 0; i < n; ++i)
            std::cout << "  " << thermo.comp(i).name() << " " << c.point[i];
        std::cout << "\n";
    }

    diag_["verdict"]     = static_cast<scalar>(static_cast<int>(c.verdict));
    diag_["eps"]         = c.eps;
    diag_["boxBudget"]   = static_cast<scalar>(c.boxBudget);
    diag_["boxes"]       = static_cast<scalar>(c.boxes);
    diag_["infeasible"]  = static_cast<scalar>(c.infeasible);
    diag_["pending"]     = static_cast<scalar>(c.pending);
    diag_["unresolved"]  = static_cast<scalar>(c.unresolved);
    diag_["narrowest"]   = c.narrowest;
    diag_["lowestBound"] = c.lowestBound;
    if (c.verdict == solver::StabilityVerdict::Unstable)
    {
        diag_["tm_lower"] = c.tmLower;
        diag_["tm_upper"] = c.tmUpper;
        for (std::size_t i = 0; i < n; ++i)
            diag_["y_" + thermo.comp(i).name()] = c.point[i];
    }
    headline_ = { "verdict", "boxes" };
    if (c.verdict == solver::StabilityVerdict::Unstable)
        headline_.push_back("tm_lower");
    return 0;
}

} // namespace Choupo
