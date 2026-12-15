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

#include "LiquidPhase.H"
#include "thermo/activityCoefficient/HenryMixedSolventActivity.H"
#include "core/Constants.H"
#include "thermo/Component.H"
#include "thermo/pureFluid/PureFluidModel.H"
#include "thermo/pureFluid/SaturationCurve.H"
#include "thermo/activityCoefficient/Wilson.H"
#include "thermo/activityCoefficient/UNIFAC.H"
#include "thermo/activityCoefficient/UNIQUAC.H"
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "SaturatedVapour.H"

namespace Choupo {

LiquidPhase::LiquidPhase(const DictPtr& d,
                         const std::vector<std::string>& names,
                         const std::vector<Component>& comps)
:   name_(d->lookupWordOrDefault("name", "liquid")),
    components_(&comps),
    n_(names.size())
{
    DictPtr act = d->subDict("activity");
    act = injectUnifacGroups(act, names, comps);   // groups resolved from component data (validated copy)
    injectUniquacRQ(act, names, comps);      // UNIQUAC r/q from the component .dat
    // Models self-configure from the resolved components in their constructors
    // -- no Wilson dynamic_cast / setMolarVolumes dance.
    activity_ = ActivityModel::New(act, comps);
}

sVector LiquidPhase::fEffective(scalar T, scalar P_Pa, const sVector& x) const
{
    auto gamma = activity_->gamma(T, x);
    sVector f(n_);
    const HenryMixedSolventActivity* henryGroup = activity_->asHenryMixedSolvent();
    for (std::size_t i = 0; i < n_; ++i)
    {
        //  C729 S2: a solute of this liquid's mixed-solvent Henry group is
        //  referenced to infinite dilution in the group's first solvent,
        //  f_i = gamma_i H_i,r(T) = H_i,mix(T, x) per unit x_i -- the same
        //  product ThermoPackage::KvecAtGamma forms, so the VL and the
        //  named-phase paths stand on one fugacity.
        if (henryGroup && henryGroup->isSolute(i))
        {
            f[i] = gamma[i] * henryGroup->referenceFugacity(i, T);
            continue;
        }
        // f_i = γ_i · f_i^ref  (Pa, the canonical SI internal unit).
        //
        // The reference fugacity is the pure-liquid Psat when the species has
        // a vapour pressure.  For a NONVOLATILE species partitioned between two
        // liquid phases (LLE), Psat is undefined -- but it CANCELS EXACTLY in
        // the two-liquid ratio K = f_i^α/f_i^β, so the kernel uses a UNIT
        // reference (1 Pa) rather than forcing a fake vaporPressure into the
        // component's data.  The hammer lives HERE, explicit and announced,
        // not disguised as a bogus 1e-20 bar Psat in a duplicated record.
        //  The saturation pressure is the package's (C39): a declared
        //  pure-fluid method owns its component's curve here too.
        const PureFluidModel* pf = nullptr;
        if (pureFluids_)
        {
            const auto it = pureFluids_->find(i);
            if (it != pureFluids_->end()) pf = it->second.get();
        }
        const bool hasPsat = pf || (*components_)[i].hasVaporPressure();
        //  C458 slice 2: the 1 Pa reference below is the NONVOLATILE's and the
        //  gas-only species' (it cancels in a two-liquid ratio; a gas-only species
        //  above the trace level never reaches a liquid, the callers refuse it).  A closed-shell table molecule
        //  (`role gasData`) has no liquid model at all: refuse by name rather
        //  than invent the reference.
        if (!hasPsat && (*components_)[i].hasNoLiquidModel() && x[i] > 0.0)
            (*components_)[i].refuseNoLiquidModel(
                "its liquid fugacity (a liquid phase of the package holds it)");
        const scalar psat = hasPsat
            ? saturationPressure((*components_)[i], pf, T)
            : 1.0;
        //  phi_sat only for a real vapour and a volatile on a vapour-pressure
        //  record (a declared pure-fluid method owns its own curve and keeps
        //  the reference it had).
        const scalar phiSat = (vapourEos_ && hasPsat && !pf
                               && (*components_)[i].role() != "nonvolatile")
            ? liquidReferenceFactor(*vapourEos_, (*components_)[i], i, n_, T, P_Pa,
                                  psat,
                                  [&, i](scalar Tx)
                                  { return saturationPressure((*components_)[i], pf, Tx); })
            : 1.0;
        f[i] = gamma[i] * (phiSat == 1.0 ? psat : psat * phiSat);
    }
    return f;
}

} // namespace Choupo
