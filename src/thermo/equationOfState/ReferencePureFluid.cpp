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

#include "ReferencePureFluid.H"

#include <cmath>
#include <iostream>
#include <stdexcept>

namespace Choupo {

HelmholtzPureFluid::HelmholtzPureFluid(const DictPtr& dict, scalar mw)
:   mw_(mw)
{
    const std::string equation = dict->lookupWord("equation");
    fluid_ = &helmholtz::ReferenceFluid::load(equation);
    std::cout << "[pureFluid] Helmholtz: " << f().equation()
              << " -- reference equation of state of " << f().fluid()
              << "; primary " << f().citation() << "; " << f().windowSentence()
              << "; the publication's check values reproduced at load\n";
}

helmholtz::State HelmholtzPureFluid::stateAt(scalar T, scalar p) const
{
    f().announceIfOutside(T, p);
    return f().at(T, f().density(T, p));
}

scalar HelmholtzPureFluid::h_molar(scalar T, scalar p) const
{ return stateAt(T, p).h * mw_ / 1000.0; }

scalar HelmholtzPureFluid::s_molar(scalar T, scalar p) const
{ return stateAt(T, p).s * mw_ / 1000.0; }

//  The liquid ROOT of the equation at (T, p), stable or metastable; below T_c only.
scalar HelmholtzPureFluid::h_molarLiquid(scalar T, scalar p) const
{
    if (T >= f().Tc()) return h_molar(T, p);
    return f().at(T, f().densityOnBranch(T, p, true)).h * mw_ / 1000.0;
}

scalar HelmholtzPureFluid::s_molarLiquid(scalar T, scalar p) const
{
    if (T >= f().Tc()) return s_molar(T, p);
    return f().at(T, f().densityOnBranch(T, p, true)).s * mw_ / 1000.0;
}

scalar HelmholtzPureFluid::v_molar(scalar T, scalar p) const
{ return mw_ / 1000.0 / f().density(T, p); }

scalar HelmholtzPureFluid::cp_molar(scalar T, scalar p) const
{ return stateAt(T, p).cp * mw_ / 1000.0; }

scalar HelmholtzPureFluid::p_sat(scalar T) const
{ return f().saturation(T).psat; }

//  The side of the line from the two branch roots' Gibbs energies at
//  p / factor, without the Maxwell solve, wherever that decides it
//  (ReferenceFluid::sideOfSaturation; more than 1e-9 R T from equal g, so
//  the rounding of p / factor against p_sat * factor cannot change it);
//  on the line itself, the default's comparison with the converged p_sat.
int HelmholtzPureFluid::compareToSaturation(scalar T, scalar p, scalar factor) const
{
    const int side = f().sideOfSaturation(T, p / factor);
    return side != 0 ? side : PureFluidModel::compareToSaturation(T, p, factor);
}

//  The Clapeyron slope of the equation's own Maxwell solution (exact on the
//  converged solution; the same slope T_sat's Newton uses), C545 step 3:
//      d psat/dT = (s'' - s') / (1/rho'' - 1/rho') .
//  At the critical temperature the two phases coincide (0/0): the base
//  class's one-sided difference answers there.
scalar HelmholtzPureFluid::dlnp_sat_dT(scalar T) const
{
    const helmholtz::Saturation s = f().saturation(T);
    const scalar dv = 1.0 / s.rhoV - 1.0 / s.rhoL;
    const scalar slope = (s.vapour.s - s.liquid.s) / dv;
    if (!(dv > 0.0) || !std::isfinite(slope) || !(s.psat > 0.0))
        return PureFluidModel::dlnp_sat_dT(T);
    return slope / s.psat;
}

scalar HelmholtzPureFluid::T_sat(scalar p) const
{
    // Newton on ln p along the equation's own saturation curve, with the
    // Clapeyron slope  dpsat/dT = (s'' - s') / (1/rho'' - 1/rho')  from the
    // same Maxwell solution; safeguarded by bisection inside the bracket.
    scalar lo = f().Ttriple(), hi = f().Tc();
    if (!(p >= p_sat(lo) && p <= p_sat(hi)))
        throw std::runtime_error("Helmholtz " + f().equation() + ": T_sat asked at p = "
            + std::to_string(p) + " Pa, outside the saturation curve (triple point "
              "to the critical point)");
    if (p == p_sat(hi)) return hi;
    scalar T = 0.5 * (lo + hi);
    for (int it = 0; it < 100; ++it)
    {
        const helmholtz::Saturation s = f().saturation(T);
        if (s.psat < p) lo = T; else hi = T;
        const scalar slope = (s.vapour.s - s.liquid.s) / (1.0 / s.rhoV - 1.0 / s.rhoL);
        scalar Tn = T - (s.psat - p) / slope;
        if (!(Tn > lo && Tn < hi)) Tn = 0.5 * (lo + hi);
        if (std::fabs(Tn - T) <= 1.0e-12 * T) return Tn;
        T = Tn;
    }
    return T;
}

std::pair<scalar, scalar> HelmholtzPureFluid::saturationWindow() const
{
    return { f().Ttriple(), f().Tc() };
}

double HelmholtzPureFluid::verify() const
{
    return f().worstRelativeDeviation();
}

} // namespace Choupo
