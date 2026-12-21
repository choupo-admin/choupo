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
Class
    Choupo::PackageOsmotic

Description
    The osmotic pressure of the CASE'S OWN aqueous activity model:

        pi = - R T ln a_w / v_w

    with a_w the water activity the package's speciation engine returns for
    the solution (Pitzer-HMW osmotic sum on the same virial parameters as the
    gammas; Davies keeps phi = 1) and v_w the molar volume of pure liquid
    water from the one density door.  The solution is built from the solute
    concentrations through each component's DECLARED aqueous mapping (a salt
    dissociates to its ions, an ion maps to itself), never by name.  The
    module and the energy ledger therefore price the same pressure.

    Opt-in: `osmotic { model package; }`.  The default stays van't Hoff.
    The pressure is a property of the MIXTURE, so the per-solute entry point
    refuses; the module drives pressureDifference().
\*---------------------------------------------------------------------------*/

#pragma once

#include <limits>
#include "OsmoticModel.H"
#include "thermo/ThermoPackage.H"
#include "thermo/electrolyte/SpeciationSolver.H"

#include <cmath>
#include <stdexcept>

namespace Choupo {

class PackageOsmotic : public OsmoticModel
{
public:
    const std::string& type() const override { return type_; }

    //  The unit hands over what only it knows: the package, which components
    //  are the solutes, the solution density the concentrations close on, and
    //  the molar volume of pure water [m3/mol].
    void bind(const ThermoPackage& thermo,
              const std::vector<std::size_t>& soluteIdx,
              scalar rho, scalar v_w)
    {
        const auto& aq = thermo.aqueousChemistry();
        if (!aq.declared || aq.activityModel.empty())
            throw std::runtime_error(
                "osmotic { model package; }: the case declares no aqueous"
                " chemistry, so there is no water activity to read.  Add to"
                " constant/thermoPhysPropDict:\n"
                "    equilibrium { aqueous { activityModel { model pitzerHMW; } } }");
        mapping_.assign(soluteIdx.size(), {});
        MW_.assign(soluteIdx.size(), 0.0);
        for (std::size_t s = 0; s < soluteIdx.size(); ++s)
        {
            const std::string nm = thermo.comp(soluteIdx[s]).name();
            auto it = aq.aqueousMapping.find(ComponentId(nm));
            if (it == aq.aqueousMapping.end() || it->second.empty())
                throw std::runtime_error(
                    "osmotic { model package; }: solute '" + nm + "' declares"
                    " no aqueous mapping, so it cannot enter the water"
                    " activity.  Add to its component record\n"
                    "    aqueousMapping ( { species " + nm + "; nu 1; } );\n"
                    "(or a dissociatesTo block for a salt).");
            mapping_[s] = it->second;
            MW_[s] = thermo.comp(soluteIdx[s]).MW();
        }
        spec_ = &thermo.speciator();
        model_ = aq.activityModel;
        rho_ = rho;
        v_w_ = v_w;
        bound_ = true;
        last_[0] = Last{};      // a new binding: nothing remembered
        last_[1] = Last{};
    }
    const std::string& activityModelName() const { return model_; }
    scalar waterMolarVolume() const { return v_w_; }

    scalar osmoticPressure(const OsmoticContext&) const override
    {
        throw std::runtime_error("osmotic { model package; } prices the whole"
            " solution (a property of the mixture), not one solute at a time;"
            " this caller has no mixture to give it.  Use vanHoff or Pitzer"
            " here.");
    }

    scalar pressureDifference(const std::vector<scalar>& cm,
                              const std::vector<scalar>& cp,
                              const std::vector<scalar>&, scalar T) const override
    {
        return pressure(cm, T, 0) - pressure(cp, T, 1);
    }

    //  pi of the solution whose solute concentrations are c [kmol/m3].
    //
    //  `slot` names WHICH solution of the caller this is (0 the wall, 1 the
    //  permeate): each keeps its last speciation (C695).  The same
    //  composition asked again is answered from it (the flux Newton
    //  re-evaluates its converged point); a different one is solved with the
    //  last answer as the solver's warm start, because a march moves the
    //  wall a little from one node to the next and the Newton's trial fluxes
    //  less still.  The speciation is the same equations to the same
    //  tolerance either way (SpeciationInput::seed).
    scalar pressure(const std::vector<scalar>& c, scalar T, int slot = 0) const
    {
        if (!bound_)
            throw std::runtime_error("osmotic model package: not bound to a unit");
        electrolyte::SpeciationInput in;
        in.T = T;
        bool any = false;
        //  Molality: kg of WATER per m3 is rho minus the solutes' mass.
        scalar kgWater = rho_;
        for (std::size_t s = 0; s < c.size(); ++s) kgWater -= c[s] * MW_[s];
        if (kgWater <= 0.0)
            throw std::runtime_error("osmotic model package: the solutes'"
                " mass reaches the solution density; no water is left");
        for (std::size_t s = 0; s < c.size(); ++s)
            if (c[s] > 1.0e-30)
                for (const auto& st : mapping_[s])
                {
                    //  H and OH are the proton MEDIATORS of every family, never a
                    //  conserved total (a titrant NaOH bridges onto Na + OH): the
                    //  speciation closes them by electroneutrality (C661 C1).
                    if (st.species.key != spec_->solventIdentity().lyonium
                     && st.species.key != spec_->solventIdentity().lyate)
                        in.totals[st.species] += st.nu * c[s] * 1.0e3 / kgWater;
                    any = true;
                }
        if (!any) return 0.0;
        Last& last = last_[slot == 1 ? 1 : 0];
        if (last.has && last.T == T && last.c == c) return last.pi;
        if (last.has) in.seed = &last.res;
        auto res = spec_->solve(in, 0);
        last.pi  = -8.314462618 * T * std::log(res.aw) / v_w_;   // Pa
        last.res = std::move(res);
        last.c   = c;
        last.T   = T;
        last.has = true;
        return last.pi;
    }

private:
    inline static const std::string type_ = "package";
    std::vector<std::vector<SpeciesStoich>> mapping_;
    std::vector<scalar> MW_;
    const electrolyte::SpeciationSolver* spec_ = nullptr;
    std::string model_;
    //  No value until bind(): the unit gives both from the liquid-property door
    //  (pressure() refuses an unbound law), so no water constant stands in.
    scalar rho_ = std::numeric_limits<scalar>::quiet_NaN();
    scalar v_w_ = std::numeric_limits<scalar>::quiet_NaN();
    bool bound_ = false;
    //  the last speciation of each slot: the next call's memo and warm start
    struct Last
    {
        bool has = false;
        scalar T = 0.0, pi = 0.0;
        std::vector<scalar> c;
        electrolyte::SpeciationResult res;
    };
    mutable Last last_[2];
};

} // namespace Choupo
