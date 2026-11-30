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

#include "thermo/pureFluid/PureFluidModel.H"

#include <cmath>
#include "thermo/pureFluid/IF97WaterFluid.H"
#include "thermo/equationOfState/ReferencePureFluid.H"
#include "thermo/iapws/IF97.H"
#include "thermo/iapws/IAPWSTransport.H"

#include <algorithm>
#include <map>
#include <memory>
#include <stdexcept>

namespace Choupo {

// ===========================================================================
//  IF97WaterFluid -- the unit bridge over the kernel
// ===========================================================================
//
// Kernel table units -> Choupo per-mole units.  MW in g/mol (== kg/kmol):
//   h[J/mol]  = h[kJ/kg]  * MW          s,cp  same factor
//   v[m³/mol] = v[m³/kg]  * MW / 1000

scalar IF97WaterFluid::h_molar(scalar T_K, scalar p_Pa) const
{
    return IF97::props(p_Pa, T_K).h * mw_;
}

scalar IF97WaterFluid::s_molar(scalar T_K, scalar p_Pa) const
{
    return IF97::props(p_Pa, T_K).s * mw_;
}

scalar IF97WaterFluid::v_molar(scalar T_K, scalar p_Pa) const
{
    return IF97::props(p_Pa, T_K).v * mw_ / 1000.0;
}

scalar IF97WaterFluid::cp_molar(scalar T_K, scalar p_Pa) const
{
    return IF97::props(p_Pa, T_K).cp * mw_;
}

scalar IF97WaterFluid::p_sat(scalar T_K) const
{
    return IF97::psat(T_K);   // region 4, [Pa]
}

scalar IF97WaterFluid::dlnp_sat_dT(scalar T_K) const
{
    return IF97::dlnpsat_dT(T_K);   // region 4, closed form, [1/K]
}

int PureFluidModel::compareToSaturation(scalar T_K, scalar p_Pa, scalar factor) const
{
    const scalar line = p_sat(T_K) * factor;
    return p_Pa > line ? 1 : (p_Pa < line ? -1 : 0);
}

//  The default: a kernel that declares no closed slope is differenced on its
//  own p_sat (fourth-order central, relative step 1e-4; second-order one-sided
//  within two steps of a window edge).  Documented local fallback (C545 step 3).
scalar PureFluidModel::dlnp_sat_dT(scalar T_K) const
{
    const auto w = saturationWindow();
    const scalar h = 1.0e-4 * T_K;
    auto lnP = [this](scalar T) { return std::log(p_sat(T)); };
    if (T_K - 2.0 * h < w.first)
        return (-3.0 * lnP(T_K) + 4.0 * lnP(T_K + h) - lnP(T_K + 2.0 * h)) / (2.0 * h);
    if (T_K + 2.0 * h > w.second)
        return ( 3.0 * lnP(T_K) - 4.0 * lnP(T_K - h) + lnP(T_K - 2.0 * h)) / (2.0 * h);
    return (lnP(T_K - 2.0 * h) - 8.0 * lnP(T_K - h)
            + 8.0 * lnP(T_K + h) - lnP(T_K + 2.0 * h)) / (12.0 * h);
}

scalar IF97WaterFluid::T_sat(scalar p_Pa) const
{
    return IF97::Tsat(p_Pa);  // region 4 inverse, closed form, [K]
}

std::pair<scalar, scalar> IF97WaterFluid::saturationWindow() const
{
    return { IF97::Tmin, IF97::Tcrit };   // region 4: 273.15 K .. 647.096 K
}

std::pair<scalar, scalar> IF97WaterFluid::temperatureDomain() const
{
    return { IF97::Tmin, IF97::Tmax12 };  // 273.15 K .. 1073.15 K (region 5 not implemented)
}

// --- Transport: (T,p) -> density from IF97, then the IAPWS transport kernels.
//     The contract is (T,p); the (rho,T) dependence of the R12-08/R15-11
//     kernels is an internal detail bridged here via IF97::props(p,T).rho.

scalar IF97WaterFluid::mu(scalar T_K, scalar p_Pa) const
{
    const scalar rho = IF97::props(p_Pa, T_K).rho;     // kg/m3
    return IAPWSTransport::mu(rho, T_K);               // Pa.s (R12-08, mu2 off)
}

scalar IF97WaterFluid::lambda(scalar T_K, scalar p_Pa) const
{
    const scalar rho = IF97::props(p_Pa, T_K).rho;     // kg/m3
    return IAPWSTransport::lambda(rho, T_K);           // W/(m.K) (R15-11, bg)
}

scalar IF97WaterFluid::sigma(scalar T_K) const
{
    return IAPWSTransport::sigma(T_K);                 // N/m (R1-76, sat line)
}

double IF97WaterFluid::verify() const
{
    // ONE number guards the whole IAPWS-water stack: the frozen IF97
    // thermodynamic kernel AND the IAPWS transport kernels (R12-08 mu,
    // R15-11 lambda, R1-76 sigma).  Worst relative deviation wins.
    return std::max(IF97::verify(), IAPWSTransport::verify());
}

// ===========================================================================
//  PureFluidModel base -- transport defaults (THROW: no universal fallback)
// ===========================================================================

scalar PureFluidModel::mu(scalar, scalar) const
{
    throw std::runtime_error(
        "PureFluidModel '" + type() + "': no viscosity formulation -- this "
        "pure-fluid kernel does not ship a transport release.");
}

scalar PureFluidModel::lambda(scalar, scalar) const
{
    throw std::runtime_error(
        "PureFluidModel '" + type() + "': no thermal-conductivity formulation "
        "-- this pure-fluid kernel does not ship a transport release.");
}

scalar PureFluidModel::sigma(scalar) const
{
    throw std::runtime_error(
        "PureFluidModel '" + type() + "': no surface-tension formulation -- "
        "this pure-fluid kernel does not ship a transport release.");
}

// ===========================================================================
//  PureFluidModel base -- default T_sat (bisection inverse of p_sat)
// ===========================================================================
//
// Any kernel that exposes only p_sat(T) gets a usable Tsat(p) for free.
// IF97 overrides this with its closed-form region-4 quadratic; this default
// exists so a future pure-fluid kernel need only supply p_sat.
scalar PureFluidModel::T_sat(scalar p_Pa) const
{
    scalar lo = 200.0, hi = 1000.0;   // generous bracket (sub-triple .. super-Tc)
    for (int it = 0; it < 80; ++it)
    {
        const scalar mid = 0.5 * (lo + hi);
        if (p_sat(mid) < p_Pa) lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi);
}

// ===========================================================================
//  The phase a density is asked for (PureFluidModel.H, defect 1 of C378's
//  pilot): the one decision, saturated branch on and across the line.
// ===========================================================================
PureFluidPhaseState pureFluidPhaseState(const PureFluidModel& m, scalar T_K,
                                            scalar p_Pa, bool liquidAsked)
{
    PureFluidPhaseState s;
    s.pEval = p_Pa;
    const auto w = m.saturationWindow();
    if (!(T_K >= w.first && T_K < w.second))
        return s;                                   // no saturation line: one fluid
    //  The two CLEAR sides are decided by the kernel's comparison with the
    //  line, which need not solve p_sat (compareToSaturation); the saturated
    //  branches need the pressure itself.
    if (liquidAsked)
    {
        if (m.compareToSaturation(T_K, p_Pa, 1.0 + pureFluidSaturationBand) > 0)
        {
            s.branch = PureFluidPhaseBranch::liquidBranch;
            return s;
        }
        const scalar ps = m.p_sat(T_K);
        s.branch    = PureFluidPhaseBranch::saturatedLiquid;
        s.pEval     = ps;                           // the router's liquid side
        s.farAcross = p_Pa < ps * (1.0 - pureFluidSaturationBand);
        return s;
    }
    if (m.compareToSaturation(T_K, p_Pa, 1.0 - pureFluidSaturationBand) < 0)
    {
        s.branch = PureFluidPhaseBranch::vapourBranch;
        return s;
    }
    const scalar ps = m.p_sat(T_K);
    s.branch    = PureFluidPhaseBranch::saturatedVapour;
    s.pEval     = ps * (1.0 - 1.0e-9);              // just below: the vapour side
    s.farAcross = p_Pa > ps * (1.0 + pureFluidSaturationBand);
    return s;
}

scalar pureFluidStreamPressure(const PureFluidModel& m, scalar T_K,
                               scalar p_Pa, scalar vapFrac)
{
    if (vapFrac > 0.0 && vapFrac < 1.0) return p_Pa;    // not this rule's case
    const PureFluidPhaseState s = pureFluidPhaseState(m, T_K, p_Pa, vapFrac <= 0.0);
    const bool onLine = (s.branch == PureFluidPhaseBranch::saturatedLiquid
                      || s.branch == PureFluidPhaseBranch::saturatedVapour)
                     && !s.farAcross;
    return onLine ? s.pEval : p_Pa;
}

//  The same rule for a PHASE of a mixture the pure-fluid route prices (x >= the
//  pure threshold, a trace of something else).  A VAPOUR phase whose total
//  pressure lies above the pure fluid's saturation band but whose PARTIAL
//  pressure share*P does not is a legitimate vapour (the trace lowers the
//  boiling point of the mixture below the pure fluid's: methanol 1e-5 in water,
//  the band edge 4e-4 K under Tsat); pricing it at (T, P) would hand it the
//  liquid branch and lose the latent heat across the whole two-phase band.
//  Every other state is pureFluidStreamPressure's, bit for bit.
scalar pureFluidPhasePressure(const PureFluidModel& m, scalar T_K, scalar p_Pa,
                              scalar vapFrac, scalar share)
{
    if (vapFrac >= 1.0 && share > 0.0 && share < 1.0
        && pureFluidPhaseState(m, T_K, p_Pa, false).farAcross)
    {
        const scalar pw = share * p_Pa;
        if (!pureFluidPhaseState(m, T_K, pw, false).farAcross)
            return pureFluidStreamPressure(m, T_K, pw, 1.0);
    }
    //  The mirror: a LIQUID phase with a LESS volatile trace.  Raoult lowers the
    //  liquid's own vapour pressure to share*psat, so the liquid is stable for
    //  every P above share*psat, including the window psat(1 - band) > P >
    //  share*psat where the pure fluid would be a vapour.  There the liquid is
    //  priced on its saturated side (the router's liquid branch), never on the
    //  vapour branch (T, P) would hand it.
    if (vapFrac <= 0.0 && share > 0.0 && share < 1.0)
    {
        const PureFluidPhaseState sl = pureFluidPhaseState(m, T_K, p_Pa, true);
        if (sl.branch == PureFluidPhaseBranch::saturatedLiquid && sl.farAcross
            && p_Pa >= share * m.p_sat(T_K) * (1.0 - pureFluidSaturationBand))
            return pureFluidStreamPressure(m, T_K, m.p_sat(T_K), 0.0);
    }
    return pureFluidStreamPressure(m, T_K, p_Pa, vapFrac);
}

// ===========================================================================
//  Explicit factory (no auto-registration macros)
// ===========================================================================

std::map<std::string, PureFluidModel::Factory>& PureFluidModel::registry()
{
    static std::map<std::string, Factory> r;
    return r;
}

void PureFluidModel::registerType(const std::string& name, Factory f)
{
    registry()[name] = std::move(f);
}

std::unique_ptr<PureFluidModel>
PureFluidModel::New(const DictPtr& dict, scalar MW_g_per_mol)
{
    const std::string method = dict->lookupWord("method");
    auto it = registry().find(method);
    if (it == registry().end())
    {
        std::string avail;
        for (const auto& kv : registry())
            avail += (avail.empty() ? "" : ", ") + kv.first;
        throw std::runtime_error(
            "PureFluidModel::New: unknown method '" + method
            + "' -- available: " + avail);
    }
    return it->second(dict, MW_g_per_mol);
}

std::vector<std::string> PureFluidModel::availableTypes()
{
    std::vector<std::string> out;
    for (const auto& kv : registry()) out.push_back(kv.first);
    return out;
}

void PureFluidModel::registerBuiltins()
{
    registerType("IF97",
        [](const DictPtr&, scalar mw) -> std::unique_ptr<PureFluidModel>
        { return std::make_unique<IF97WaterFluid>(mw); });
    registerType("Helmholtz",
        [](const DictPtr& d, scalar mw) -> std::unique_ptr<PureFluidModel>
        { return std::make_unique<HelmholtzPureFluid>(d, mw); });
}

} // namespace Choupo
