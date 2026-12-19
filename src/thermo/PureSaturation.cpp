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

#include "thermo/PureSaturation.H"

#include "core/Advisory.H"
#include "core/Constants.H"
#include "thermo/Component.H"
#include "thermo/SaturationCurves.H"
#include "thermo/ThermoPackage.H"
#include "thermo/equationOfState/EquationOfState.H"
#include "thermo/pureFluid/PureFluidModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"

#include <algorithm>
#include <cmath>
#include <functional>

namespace Choupo {

namespace {

//  The search visits temperatures the answer does not describe: what a
//  correlation announces there is a trial.  The caller re-reads the curve AT
//  the answer, outside the frame, so a true extrapolation is still said.
constexpr const char* searchLabel = "pure saturation search";

//  The Newton stops improving at the arithmetic's noise in ln K: ~1e-13 on a
//  cubic, 1e-9 to 5e-6 on PC-SAFT (measured on propane, 41 to 0.1 bar), whose
//  ln phi is a numerical derivative at a bisected density.  Inside the flash's
//  own band (FlashOptions::tolerance) it stops; otherwise it spends its budget
//  and the best iterate is accepted at `kTxyAcceptResidual`, the tolerance
//  this engine already accepts a noisy saturation point at (about 2e-4 K).
constexpr scalar lnKgoal = 1.0e-8;

PureSaturation miss(SaturationLaw law, SaturationMiss why, scalar Tlow = 0.0)
{
    PureSaturation s;
    s.law = law; s.why = why; s.Tlow = Tlow;
    return s;
}

PureSaturation found(SaturationLaw law, scalar v, scalar Tlow = 0.0)
{
    PureSaturation s;
    s.value = v; s.law = law; s.Tlow = Tlow;
    return s;
}

//  The lowest temperature searched on a vapour-pressure curve, from the
//  COMPONENT: 150 K, or 0.4 Tc when that is lower, so N2, H2, CO and Ar get
//  their saturation below Tc.  An equation of state has no fitted range to
//  leave: its line is searched down to 0.25 Tc, below most triple points.
scalar lowestSearched(scalar Tc)
{
    return Tc > 0.0 ? std::min<scalar>(150.0, 0.4 * Tc) : 150.0;
}

//  ---- the equation of state's own line ------------------------------------

struct EosPoint
{
    bool   twoRoots = false;
    scalar lnK      = 0.0;      // ln phi_L - ln phi_V
    scalar slope    = 0.0;      // along the search variable
};

//  ln K of the pure fluid and its exact slope.  With phi_L and phi_V on their
//  own roots, at constant P    d ln K/dT   = (H_V - H_L)/(R T^2)   (inT)
//  and at constant T           d ln K/dlnP = Z_L - Z_V
//  (H the residual enthalpies: the ideal-gas part is common to both phases).
EosPoint eosPoint(const ThermoPackage& thermo, std::size_t i,
                  const sVector& pure, scalar T, scalar P, bool inT)
{
    EosPoint e;
    const EquationOfState& eos = thermo.eos();
    if (coincidentEosRoots(thermo, T, P, pure)
        || eos.vapourRootIsPseudo(T, P, pure)
        || eos.liquidRootIsPseudo(T, P, pure))
        return e;
    const sVector K = thermo.Kvec(T, P, pure, pure);
    if (!(K[i] > 0.0) || !std::isfinite(K[i])) return e;
    e.lnK = std::log(K[i]);
    const scalar RT = constant::R * T;
    e.slope = inT
        ? (eos.H_residual(T, P, pure) - eos.H_residualLiquid(T, P, pure)) / (RT * T)
        : (eos.molarVolumeLiquid(T, P, pure) - eos.molarVolume(T, P, pure)) * P / RT;
    e.twoRoots = std::isfinite(e.slope) && (inT ? e.slope > 0.0 : e.slope < 0.0);
    return e;
}

//  The root of ln K in x, from a seed.  First a state with two real roots is
//  found (the seed itself, as a rule; else the nearest one, walking out on
//  both sides by `step`), then Newton with the exact slope.  ln K is monotone
//  wherever both roots exist, so each iterate tightens a bracket; a step that
//  leaves the two-root region is halved back toward the last good state.
std::optional<scalar> eosRoot(const std::function<EosPoint(scalar)>& at,
                              scalar seed, scalar lo, scalar hi, scalar step,
                              SaturationMiss& why)
{
    why = SaturationMiss::noTwoRoots;
    scalar x = std::clamp(seed, lo, hi);
    EosPoint e = at(x);
    for (int k = 1; k <= 400 && !e.twoRoots; ++k)
    {
        const scalar d = step * ((k + 1) / 2) * (k % 2 ? 1.0 : -1.0);
        const scalar xk = std::clamp(seed + d, lo, hi);
        e = at(xk);
        if (e.twoRoots) x = xk;
    }
    if (!e.twoRoots) return std::nullopt;

    scalar best = x, bestLnK = std::abs(e.lnK);
    for (int it = 0, stale = 0; it < 100 && stale < 3 && bestLnK > 0.0; ++it)
    {
        const bool below = (e.slope > 0.0) == (e.lnK < 0.0);
        (below ? lo : hi) = x;
        scalar xn = x - e.lnK / e.slope;
        if (!(xn >= lo && xn <= hi)) xn = 0.5 * (lo + hi);
        if (xn == x) break;
        EosPoint en = at(xn);
        for (int h = 0; h < 60 && !en.twoRoots; ++h)
        {
            xn = 0.5 * (xn + x);
            en = at(xn);
        }
        if (!en.twoRoots) break;
        x = xn; e = en;
        if (std::abs(e.lnK) < bestLnK) { best = x; bestLnK = std::abs(e.lnK); stale = 0; }
        else if (bestLnK <= lnKgoal) ++stale;        // at the noise floor
    }
    why = SaturationMiss::notConverged;
    if (!(bestLnK <= kTxyAcceptResidual)) return std::nullopt;
    why = SaturationMiss::none;
    return best;
}

//  Wilson's vapour pressure (the K-value seed of the flash, at K = 1):
//  ln(P/Pc) = 5.373 (1 + omega)(1 - Tc/T).  It needs only what the equation
//  of state itself needs, and it is exact at the critical point.
scalar wilsonP(const Component& c, scalar T)
{
    return c.Pc() * 1.0e5
         * std::exp(5.373 * (1.0 + c.omega()) * (1.0 - c.Tc() / T));
}

scalar wilsonT(const Component& c, scalar P)
{
    const scalar d = 1.0 - std::log(P / (c.Pc() * 1.0e5))
                         / (5.373 * (1.0 + c.omega()));
    return d > 0.0 ? c.Tc() / d : c.Tc();
}

PureSaturation onEos(const ThermoPackage& thermo, std::size_t i,
                     scalar given, bool inT)
{
    const SaturationLaw law = SaturationLaw::equationOfState;
    const Component& c = thermo.comp(i);
    const scalar Tc = c.Tc(), Pc = c.Pc() * 1.0e5;
    if (c.isGasOnly() || c.isNonvolatile() || c.hasNoLiquidModel()
        || !thermo.hasEos() || !thermo.eos().hasLiquidRoot()
        || !(Tc > 0.0) || !(Pc > 0.0))
        return miss(law, SaturationMiss::noCurve);
    const scalar Tlow = 0.25 * Tc;
    if (given >= (inT ? Pc : Tc)) return miss(law, SaturationMiss::aboveCritical, Tlow);
    if (!inT && given < Tlow)     return miss(law, SaturationMiss::belowBracket, Tlow);

    sVector pure(thermo.n(), 0.0);
    pure[i] = 1.0;
    AdvisoryFrame trial(searchLabel, true);
    SaturationMiss why = SaturationMiss::none;
    if (inT)
    {
        const auto T = eosRoot(
            [&](scalar x) { return eosPoint(thermo, i, pure, x, given, true); },
            wilsonT(c, given), Tlow, Tc, 1.0e-3 * Tc, why);
        if (!T)
        {
            //  No root in the window: is the line below it, or not there?
            const EosPoint e = eosPoint(thermo, i, pure, Tlow, given, true);
            return miss(law, e.twoRoots && e.lnK > 0.0
                                 ? SaturationMiss::belowBracket
                                 : why, Tlow);
        }
        if (*T >= Tc) return miss(law, SaturationMiss::aboveCritical, Tlow);
        return found(law, *T, Tlow);
    }
    const auto u = eosRoot(
        [&](scalar x) { return eosPoint(thermo, i, pure, given, std::exp(x), false); },
        std::log(wilsonP(c, given)), std::log(1.0e-10), std::log(Pc), 5.0e-3, why);
    if (!u) return miss(law, why, Tlow);
    return found(law, std::exp(*u), Tlow);
}

//  ---- the vapour-pressure curve -------------------------------------------

//  Psat(T) = P by bisection between `lo` and `hi` on the package's door to
//  the curve.  Psat rises with T, so a root inside the window the record
//  declares IS the root: that window is tried first and the correlation is
//  then never read outside it (C234).
PureSaturation onCurveT(const ThermoPackage& thermo, std::size_t i, scalar P,
                        scalar lo, scalar hi, SaturationLaw law)
{
    const scalar Tlow = lo;
    {
        AdvisoryFrame trial(searchLabel, true);
        bool inWindow = false;
        if (thermo.comp(i).hasVaporPressure())
        {
            const auto w = thermo.comp(i).vp().range();
            const scalar a = std::max(lo, w.first), b = std::min(hi, w.second);
            if (w.first > 0.0 && a < b
                && thermo.Psat(i, a) < P && thermo.Psat(i, b) >= P)
            {
                lo = a; hi = b; inWindow = true;
            }
        }
        if (!inWindow)
        {
            if (!(thermo.Psat(i, hi) >= P))
                return miss(law, SaturationMiss::aboveCritical, Tlow);
            if (thermo.Psat(i, lo) >= P)
                return miss(law, SaturationMiss::belowBracket, Tlow);
        }
        for (int it = 0; it < 90; ++it)
        {
            const scalar mid = 0.5 * (lo + hi);
            if (thermo.Psat(i, mid) < P) lo = mid; else hi = mid;
        }
    }
    const scalar T = 0.5 * (lo + hi);
    (void) thermo.Psat(i, T);          // what the curve has to say AT the answer
    return found(law, T, Tlow);
}

} // namespace

SaturationLaw saturationLaw(const ThermoPackage& thermo, std::size_t i)
{
    if (thermo.pureFluidModel(i))      return SaturationLaw::pureFluidMethod;
    if (thermo.vleWorld() == "phiPhi") return SaturationLaw::equationOfState;
    return SaturationLaw::vapourPressure;
}

PureSaturation pureSaturationTemperature(const ThermoPackage& thermo,
                                         std::size_t i, scalar P)
{
    const SaturationLaw law = saturationLaw(thermo, i);
    if (!(P > 0.0) || !std::isfinite(P)) return miss(law, SaturationMiss::noCurve);
    if (law == SaturationLaw::equationOfState) return onEos(thermo, i, P, true);

    const Component& c = thermo.comp(i);
    const scalar Tlow = lowestSearched(c.Tc());
    if (law == SaturationLaw::pureFluidMethod)
    {
        const PureFluidModel& m = *thermo.pureFluidModel(i);
        const auto w = m.saturationWindow();
        //  Within 1e-6 of an end pressure the answer is the end: a method's
        //  own inverse may refuse there on the last digit of its limit.
        constexpr scalar edge = 1.0e-6;
        const scalar pLo = m.p_sat(w.first), pHi = m.p_sat(w.second);
        if (P >= pHi * (1.0 - edge))
            return miss(law, SaturationMiss::aboveCritical, Tlow);
        if (std::abs(P / pLo - 1.0) <= edge) return found(law, w.first, Tlow);
        if (P > pLo) return found(law, m.T_sat(P), Tlow);
        //  Below the method's triple point the package's K reads the record's
        //  correlation, joined at the edge and announced: so does this.
        if (!c.hasVaporPressure() || !(Tlow < w.first))
            return miss(law, SaturationMiss::belowBracket, w.first);
        return onCurveT(thermo, i, P, Tlow, w.first, law);
    }

    if (!thermo.hasSaturationCurve(i) || c.isNonvolatile() || c.isGasOnly())
        return miss(law, SaturationMiss::noCurve, Tlow);
    //  A dome exists at P only below the declared critical pressure: a curve
    //  fitted on a sublimation range (CO2) can pass P > Pc below Tc.
    const scalar Pc = c.Pc() * 1.0e5;
    if (Pc > 0.0 && P >= Pc) return miss(law, SaturationMiss::aboveCritical, Tlow);
    return onCurveT(thermo, i, P, Tlow, c.Tc() > 0.0 ? c.Tc() : 1200.0, law);
}

PureSaturation pureSaturationPressure(const ThermoPackage& thermo,
                                      std::size_t i, scalar T)
{
    const SaturationLaw law = saturationLaw(thermo, i);
    if (!(T > 0.0) || !std::isfinite(T)) return miss(law, SaturationMiss::noCurve);
    if (law == SaturationLaw::equationOfState) return onEos(thermo, i, T, false);

    const Component& c = thermo.comp(i);
    const scalar Tlow = lowestSearched(c.Tc());
    if (law == SaturationLaw::vapourPressure
        && (!thermo.hasSaturationCurve(i) || c.isNonvolatile() || c.isGasOnly()))
        return miss(law, SaturationMiss::noCurve);
    if (c.Tc() > 0.0 && T >= c.Tc())
        return miss(law, SaturationMiss::aboveCritical, Tlow);
    const scalar ps = thermo.Psat(i, T);
    if (!(ps > 0.0) || !std::isfinite(ps)) return miss(law, SaturationMiss::noCurve, Tlow);
    return found(law, ps, Tlow);
}

scalar saturationPressureOrCurve(const ThermoPackage& thermo, std::size_t i,
                                 scalar T)
{
    const PureSaturation s = pureSaturationPressure(thermo, i, T);
    return s.value ? *s.value : thermo.Psat(i, T);
}

} // namespace Choupo
