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
-------------------------------------------------------------------------------
Class
    Choupo::liquidProperty::DedicatedDensity

Description
    The liquid density of a constituent set that HAS a dedicated formulation
    (C776 S4): the set is exactly the package's {salt, solvent} and the
    package found a formulation written for that set alone
    (DedicatedFormulation.H; Theory Guide sec:dedicated-flowsheet).  The
    formulation carries its own density equation; the door reads it, so the
    density a pump or a valve prices is the one the formulation prints (one
    quantity, one value).  Until 2026-12-23 the door refused the set ("no
    method applies") although the package held the equation.

    The answer is the formulation's molar density of the solution at (T, x),
    x the salt's mole fraction over the set, through the formulation's own
    window and crystallisation door: outside them the request is a typed
    domain error with the formulation's sentence, never another method.  The
    equation is at the solution's vapour-liquid equilibrium and carries no
    pressure term (said, as a solution record's law says it).

    The method names no chemistry: the set, the kernel and its words come
    from the package's lookup.
\*---------------------------------------------------------------------------*/

#pragma once

#include "DensityMethod.H"

namespace Choupo {
namespace liquidProperty {

class DedicatedDensity : public DensityMethod
{
public:
    explicit DedicatedDensity(const Binding& b);
    std::string   id() const override { return id_; }
    DensityAnswer evaluate(scalar T_K, scalar P_Pa, const sVector& x) const override;

    //  True when `set` is exactly the package's {salt, solvent} and the
    //  package found a dedicated formulation with a density equation.
    static bool appliesTo(const ThermoPackage& thermo, const std::vector<std::size_t>& set);

private:
    const ThermoPackage* thermo_ = nullptr;
    std::vector<std::size_t> set_;
    std::size_t salt_ = 0, solvent_ = 0;
    std::string id_, record_, setName_;
};

} // namespace liquidProperty
} // namespace Choupo
