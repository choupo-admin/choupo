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

#include "EquationOfState.H"
#include "core/RegistryRefusal.H"
#include "IdealGas.H"
#include "CubicMixingRule.H"
#include "SRK.H"
#include "PCSAFT.H"
#include "LeeKeslerPloecker.H"
#include "PR.H"
#include "thermo/Component.H"

#include <cmath>
#include <iostream>
#include <map>
#include <memory>
#include <set>
#include <stdexcept>

namespace Choupo {

std::map<std::string, EquationOfState::Factory>& EquationOfState::registry()
{
    static std::map<std::string, Factory> r;
    return r;
}

//  THE DEFAULT lnPhiDerivatives (C545, header "Derivatives of ln phi").
//  Central finite differences of the model's own phi / phiLiquid; the
//  composition by MOLE NUMBERS (n_k + h, renormalised: the engine's phi is not
//  degree 0 in a raw y), one-sided at x_k ~ 0; T and P by a relative step.
void EquationOfState::lnPhiDerivatives(scalar T, scalar P, const sVector& y,
                                       bool liquidRoot, sVector& dlnphi_dn,
                                       sVector& dlnphi_dT,
                                       sVector& dlnphi_dP) const
{
    static std::set<std::string> announced;
    if (announced.insert(modelName()).second)
        std::cout << "  [thermo] finite-difference phi derivatives for "
                  << modelName() << " (no analytic ln phi derivatives)\n";

    const std::size_t nc = y.size();
    scalar sum = 0.0;
    for (auto v : y) sum += v;
    sVector x = y;
    for (auto& v : x) v /= sum;

    auto lnphi = [&](scalar Tv, scalar Pv, const sVector& xv)
    {
        const sVector f = liquidRoot ? phiLiquid(Tv, Pv, xv) : phi(Tv, Pv, xv);
        sVector l(nc);
        for (std::size_t i = 0; i < nc; ++i) l[i] = std::log(f[i]);
        return l;
    };
    dlnphi_dn.assign(nc * nc, 0.0);
    for (std::size_t k = 0; k < nc; ++k)
    {
        const scalar h = 1.0e-6;
        const bool central = x[k] > 2.0 * h;
        auto at = [&](scalar d)
        {
            sVector xp = x;
            xp[k] += d;
            scalar s = 0.0;
            for (auto v : xp) s += v;
            for (auto& v : xp) v /= s;
            return lnphi(T, P, xp);
        };
        const sVector up = at(h);
        const sVector dn = at(central ? -h : 0.0);
        const scalar den = central ? 2.0 * h : h;
        for (std::size_t i = 0; i < nc; ++i)
            dlnphi_dn[i * nc + k] = (up[i] - dn[i]) / den;
    }
    const scalar hT = 1.0e-5 * T;
    const sVector tu = lnphi(T + hT, P, x), td = lnphi(T - hT, P, x);
    const scalar hP = 1.0e-5 * P;
    const sVector pu = lnphi(T, P + hP, x), pd = lnphi(T, P - hP, x);
    dlnphi_dT.assign(nc, 0.0);
    dlnphi_dP.assign(nc, 0.0);
    for (std::size_t i = 0; i < nc; ++i)
    {
        dlnphi_dT[i] = (tu[i] - td[i]) / (2.0 * hT);
        dlnphi_dP[i] = (pu[i] - pd[i]) / (2.0 * hP);
    }
}

void EquationOfState::registerModel(const std::string& name, Factory f)
{
    registry()[name] = std::move(f);
}

std::unique_ptr<EquationOfState>
EquationOfState::New(const DictPtr& dict, const std::vector<Component>& comps)
{
    const std::string modelName = dict->lookupWord("model");
    auto it = registry().find(modelName);
    if (it == registry().end())
        throw std::runtime_error(registryRefusal::message(
            "equation of state", modelName, registryRefusal::keysOf(registry())));
    return it->second(dict, comps);
}

void EquationOfState::registerBuiltins()
{
    //  The cubics' mixing rules ride the same explicit call (C408 (b)): one
    //  home, no main() edited.
    CubicMixingRule::registerBuiltins();

    registerModel("idealGas",
        [](const DictPtr&, const std::vector<Component>& comps)
            -> std::unique_ptr<EquationOfState>
        { return std::make_unique<IdealGas>(comps.size()); });

    registerModel("SRK",
        [](const DictPtr& dict, const std::vector<Component>& comps)
            -> std::unique_ptr<EquationOfState>
        { return SRK::fromDict(dict, comps); });

    registerModel("PR",
        [](const DictPtr& dict, const std::vector<Component>& comps)
            -> std::unique_ptr<EquationOfState>
        { return PR::fromDict(dict, comps); });
    registerModel("PengRobinson",
        [](const DictPtr& dict, const std::vector<Component>& comps)
            -> std::unique_ptr<EquationOfState>
        { return PR::fromDict(dict, comps); });

    registerModel("PCSAFT",
        [](const DictPtr& dict, const std::vector<Component>& comps)
            -> std::unique_ptr<EquationOfState>
        { return std::make_unique<PCSAFT>(dict, comps); });

    registerModel("LeeKeslerPloecker",
        [](const DictPtr& dict, const std::vector<Component>& comps)
            -> std::unique_ptr<EquationOfState>
        { return std::make_unique<LeeKeslerPloecker>(dict, comps); });
}

} // namespace Choupo
