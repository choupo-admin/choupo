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

#include "DedicatedDensity.H"

#include "DensityResolver.H"
#include "thermo/DedicatedFormulation.H"
#include "thermo/PropertyDomainError.H"
#include "thermo/ThermoPackage.H"
#include "thermo/electrolyte/ElectrolyteModel.H"
#include "thermo/electrolyte/PatekLiBr.H"

#include <cmath>
#include <stdexcept>

namespace Choupo {
namespace liquidProperty {

namespace {
const DedicatedFormulation* foundOn(const ThermoPackage& thermo)
{
    if (!thermo.hasElectrolyte()) return nullptr;
    const DedicatedFormulation* d = thermo.electrolyte().dedicated();
    return (d && d->patekLiBr) ? d : nullptr;
}
} // namespace

bool DedicatedDensity::appliesTo(const ThermoPackage& thermo, const std::vector<std::size_t>& set)
{
    if (set.size() != 2 || !foundOn(thermo)) return false;
    const auto& el = thermo.electrolyte();
    const std::size_t s = el.soluteIndex(), w = el.solventIndex();
    return s != w
        && ((set[0] == s && set[1] == w) || (set[0] == w && set[1] == s));
}

DedicatedDensity::DedicatedDensity(const Binding& b)
    : thermo_(b.thermo), set_(b.set)
{
    if (!thermo_ || !appliesTo(*thermo_, set_))
        throw std::runtime_error("DedicatedDensity: bound to a set that is not the"
            " package's {salt, solvent} with a dedicated formulation.");
    salt_    = thermo_->electrolyte().soluteIndex();
    solvent_ = thermo_->electrolyte().solventIndex();
    const DedicatedFormulation& d = *foundOn(*thermo_);
    id_      = "dedicatedFormulation." + d.model;
    record_  = d.record;
    setName_ = setDisplayName(*thermo_, set_);
}

DensityAnswer DedicatedDensity::evaluate(scalar T, scalar P, const sVector& x) const
{
    (void)P;
    const DedicatedFormulation& d = *foundOn(*thermo_);
    const electrolyte::PatekLiBr& k = *d.patekLiBr;
    const scalar ns = salt_ < x.size() ? x[salt_] : 0.0;
    const scalar nw = solvent_ < x.size() ? x[solvent_] : 0.0;
    if (!(ns + nw > 0.0))
        throw PropertyDomainError(PropertyDomainError::Kind::invalidState,
            "liquid density of " + setName_ + ": empty composition");
    const scalar xs = ns / (ns + nw);
    //  The formulation's own door: window, then the crystallisation line.
    try { (void)k.atMass(T, k.wOfX(xs)); }
    catch (const std::exception& e)
    {
        throw PropertyDomainError(PropertyDomainError::Kind::outsideHardDomain,
            "liquid density of " + setName_ + " from the dedicated formulation "
            + d.model + " (" + record_ + "): " + e.what()
            + "  The state is not handed to another method.",
            "a state inside the formulation's window and above its crystallisation line");
    }
    const scalar rhoMol = k.rho(T, xs);                       // mol of solution per m3
    if (!(rhoMol > 0.0) || !std::isfinite(rhoMol))
        throw PropertyDomainError(PropertyDomainError::Kind::invalidState,
            "liquid density of " + setName_ + ": the formulation " + d.model
            + " gives no finite positive density at T = " + std::to_string(T) + " K");
    DensityAnswer a;
    a.v = 1.0 / rhoMol;                                       // m3 per mole of the set's mixture
    //  kg/m3 on the ENGINE's molar masses, so that M_mix / rho is the
    //  formulation's molar volume exactly (a pump reads v = M_mix / rho).
    const scalar M = (xs * thermo_->comp(salt_).MW()
                      + (1.0 - xs) * thermo_->comp(solvent_).MW()) / 1000.0;
    a.rho = M / a.v;
    a.methodId = id_;
    a.label = "property kernel: the dedicated formulation of the set (" + d.model + ", "
            + d.citation + "), its density equation at the temperature; the equation"
              " carries no pressure term";
    a.leaves.push_back({ thermo_->comp(salt_).name(),    id_, xs });
    a.leaves.push_back({ thermo_->comp(solvent_).name(), id_, 1.0 - xs });
    a.pressureApplied    = false;
    a.quality.origin     = "literature";
    a.quality.provenance = record_;
    a.quality.domain     = "inside the formulation's window and above its crystallisation line (hard)";
    a.quality.evidence   = "the formulation's stated accuracy of its density equation (" + record_ + ", `density.accuracy`)";
    return a;
}

} // namespace liquidProperty
} // namespace Choupo
