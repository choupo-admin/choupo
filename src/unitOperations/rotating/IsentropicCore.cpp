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

#include "IsentropicCore.H"
#include "core/Constants.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "solver/NewtonRaphson.H"
#include "unitOperations/flash/StreamEquilibrium.H"
#include "unitOperations/flash/SpecifiedFlash.H"

#include "core/Advisory.H"

#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace rotating {

namespace {

//  The equilibrium split of the discharge state, or nullopt when it is dry
//  (single phase) or the working fluid is a pure-fluid package.
std::optional<FlashSolution> outletEquilibrium(const ThermoPackage& thermo,
                                               scalar T, scalar P_Pa,
                                               const sVector& y)
{
    std::size_t dom = 0;
    for (std::size_t i = 1; i < y.size(); ++i) if (y[i] > y[dom]) dom = i;
    if (thermo.hasPureFluid(dom) && ThermoPackage::isEffectivelyPure(y, dom))
        return std::nullopt;
    //  A DRY DISCHARGE SKIPS THE FLASH (C493 cost).  The flash's own first
    //  question (`IsothermalFlash::solveCore`, the "incipient liquid" seed) is
    //  the dew sum  S = sum z_i / K_i  on the package's ideal K (Psat/P, or the
    //  Wilson estimate under phi-phi -- the very seeds that block builds).  A
    //  state far on the dry side of it, S < kDryDewSum, cannot be a split, so
    //  the flash is not run and the answer is the one it would have returned:
    //  single-phase vapour.  Anything the screen cannot price (a K that is not
    //  finite and positive, a refusal) falls through to the flash.
    {
        constexpr scalar kDryDewSum = 0.5;
        bool   priced = true;
        //  The screen prices K by Raoult (gamma = 1).  Under gamma-phi with a
        //  non-ideal activity model that K can be wrong by a factor gamma
        //  (NRTL tau = -3: gamma = 0.12, a true dew sum 2.8 against a screened
        //  0.3), so the screen is not applied: the flash is run.
        if (thermo.vleWorld() != "phiPhi" && thermo.hasActivity()
            && thermo.activity().modelName() != "ideal")
            priced = false;
        sVector K0(thermo.n(), 1.0);
        try
        {
            if (thermo.vleWorld() == "phiPhi")
            {
                for (std::size_t i = 0; i < thermo.n(); ++i)
                {
                    if (y[i] <= 0.0) continue;
                    const auto& c = thermo.comp(i);
                    if (!(c.Tc() > 0.0 && c.Pc() > 0.0)) { priced = false; break; }
                    K0[i] = (c.Pc() * 1.0e5 / P_Pa)
                          * std::exp(5.373 * (1.0 + c.omega())
                                     * (1.0 - c.Tc() / T));
                }
            }
            else
            {
                K0 = thermo.Kvec_Raoult(T, P_Pa, &y);
            }
        }
        catch (const std::exception&) { priced = false; }
        if (priced)
        {
            scalar S = 0.0;
            for (std::size_t i = 0; i < thermo.n(); ++i)
            {
                if (y[i] <= 0.0) continue;
                if (!(std::isfinite(K0[i]) && K0[i] > 0.0)) { priced = false; break; }
                S += y[i] / K0[i];
            }
            if (priced && S < kDryDewSum) return std::nullopt;
        }
    }
    std::string deferred;     // advisories belong to the converged state
    return flashState::equilibriumAt(T, P_Pa, y, /*pinned=*/false,
                                     /*vfCarried=*/1.0, thermo,
                                     "rotating outlet", "model", &deferred);
}

//  The two-phase split of the discharge (nullopt: dry, pure fluid, or all
//  liquid -- the last is refused at the converged state, see
//  `refuseFullyCondensed`).
std::optional<FlashSolution> outletSplit(const ThermoPackage& thermo,
                                         scalar T, scalar P_Pa,
                                         const sVector& y)
{
    auto fs = outletEquilibrium(thermo, T, P_Pa, y);
    if (fs && flashState::isSplit(*fs)) return fs;
    return std::nullopt;
}

//  True when the flash says the discharge state is entirely liquid (V/F = 0,
//  no vapour, not a two-liquid or three-phase split).
bool outletFullyLiquid(const ThermoPackage& thermo, scalar T, scalar P_Pa,
                       const sVector& y)
{
    auto fs = outletEquilibrium(thermo, T, P_Pa, y);
    return fs && !flashState::isSplit(*fs) && !fs->threePhase
        && !fs->liquidLiquid && fs->V_over_F <= 1.0e-9;
}

void refuseFullyCondensed(const char* machine, scalar T, scalar P_Pa,
                          const char* which)
{
    std::ostringstream m;
    m << "rotating: the " << which << " discharge would be fully condensed ("
      << "subcooled liquid at " << std::fixed << std::setprecision(2) << T
      << " K, " << std::setprecision(4) << (P_Pa / 1.0e5) << " bar): a "
      << machine << " prices a vapour or a vapour-liquid discharge and "
         "does not model a liquid outlet (it would be published as dry "
         "vapour at exit 0).  Declare a "
      << (std::string(machine) == "turbine"
              ? "smaller shaft work or a higher outlet pressure"
              : "smaller shaft work or a lower outlet pressure (a machine "
                "that moves liquid is a pump)");
    throw std::runtime_error(m.str());
}

} // namespace

scalar outletH(const ThermoPackage& thermo, scalar T, scalar P_Pa,
               const sVector& y)
{
    if (auto sp = outletSplit(thermo, T, P_Pa, y))
        return flashState::hOfState(*sp, T, P_Pa, y, thermo);
    return thermo.H_real(T, P_Pa, y);
}

scalar outletS(const ThermoPackage& thermo, scalar T, scalar P_Pa,
               const sVector& y)
{
    if (auto sp = outletSplit(thermo, T, P_Pa, y))
        return flashState::sOfState(*sp, T, P_Pa, y, thermo);
    return thermo.S_real(T, P_Pa, y);
}

OutletPhase outletPhase(const ThermoPackage& thermo, scalar T, scalar P_Pa,
                        const sVector& y)
{
    OutletPhase ph;
    if (auto sp = outletSplit(thermo, T, P_Pa, y))
    {
        ph.condenses = true;
        ph.vf = sp->V_over_F;
        scalar mw = 0.0, sx = 0.0;
        for (std::size_t i = 0; i < sp->x.size() && i < thermo.n(); ++i)
        {
            mw += sp->x[i] * thermo.comp(i).MW();
            sx += sp->x[i];
        }
        ph.condMW = sx > 0.0 ? mw / sx : 0.0;
    }
    return ph;
}

void announceCondensing(const std::string& machine, const std::string& unit,
                        scalar F_kmol_s, scalar T, scalar P_Pa,
                        const OutletPhase& ph)
{
    if (!ph.condenses) return;
    const scalar kg_s = F_kmol_s * (1.0 - ph.vf) * ph.condMW;
    std::ostringstream m;
    m << "the discharge CONDENSES at " << std::fixed << std::setprecision(2)
      << T << " K, " << std::setprecision(4) << (P_Pa / 1.0e5)
      << " bar: V/F = " << ph.vf << ", condensate " << std::scientific
      << std::setprecision(4) << kg_s << " kg/s (the values of the pass that"
         " first raised this; a recycle re-solves them and the stream table"
         " carries the converged state).  The outlet is priced on its"
         " equilibrium phases, the surface the energy report uses, and"
         " published as a two-phase stream (DEV.md 4c C493)";
    if (AdvisoryLog::instance().addAnnouncedOnce(
            "rotatingCondenses:" + machine + ":" + unit, "model", "info",
            machine + " '" + unit + "'", m.str()))
        std::cout << "  [" << machine << "] '" << unit << "': " << m.str()
                  << ".\n";
}

scalar solveT_for_S(const ThermoPackage& thermo, scalar s_target,
                    scalar P_Pa, const sVector& y, scalar T_guess,
                    scalar tol)
{
    auto f  = [&](scalar T) { return outletS(thermo, T, P_Pa, y) - s_target; };
    auto df = [&](scalar T) {
        const scalar dT = 0.5;
        return (f(T + dT) - f(T - dT)) / (2.0 * dT);
    };
    solver::NROptions o;
    o.tolerance          = tol;          // J/(mol*K)
    o.maxIter            = 50;
    o.lower              = 100.0;
    o.upper              = 2500.0;
    o.bracket            = true;
    o.monotoneIncreasing = true;
    o.maxStep            = 200.0;
    auto r = solver::newton1D(f, df, T_guess, o);
    if (!r.converged)
        throw std::runtime_error(
            "rotating: inner Newton on T(S) did not converge "
            "(discharge state outside the EoS comfort range --- check "
            "W_shaft / F / eta are physically reasonable)");
    return r.x;
}

scalar solveT_for_H(const ThermoPackage& thermo, scalar h_target,
                    scalar P_Pa, const sVector& y, scalar T_guess)
{
    auto f  = [&](scalar T) { return outletH(thermo, T, P_Pa, y) - h_target; };
    auto df = [&](scalar T) {
        const scalar dT = 0.5;
        return (f(T + dT) - f(T - dT)) / (2.0 * dT);
    };
    // Inner h-Newton tolerance.  The legacy generic-EoS path keeps the
    // historical 1 J/mol (byte-stable goldens).  A PURE-FLUID (IF97) working
    // fluid -- the closed-power-cycle case -- gets a tighter 1e-3 J/mol so the
    // discharge enthalpy matches W_shaft closely enough that a closed loop
    // closes the first law to <1e-6 of the boiler duty.  Additive: no existing
    // turbine/compressor case routes through a pure-fluid kernel, so every
    // legacy golden is untouched.
    bool pureRoute = false;
    {
        std::size_t dom = 0;
        for (std::size_t i = 1; i < y.size(); ++i) if (y[i] > y[dom]) dom = i;
        pureRoute = thermo.hasPureFluid(dom)
                 && ThermoPackage::isEffectivelyPure(y, dom);
    }
    solver::NROptions o;
    o.tolerance          = pureRoute ? 1.0e-3 : 1.0;   // J/mol
    o.maxIter            = 50;
    o.lower              = 100.0;
    o.upper              = 2500.0;
    o.bracket            = true;
    o.monotoneIncreasing = true;
    o.maxStep            = 200.0;
    auto r = solver::newton1D(f, df, T_guess, o);
    if (!r.converged)
        throw std::runtime_error(
            "rotating: inner Newton on T(H) did not converge");
    return r.x;
}

DischargeResult dischargeAtPressure(const ThermoPackage& thermo,
                                    const sVector& y, scalar s_in,
                                    scalar P_out, bool expansion,
                                    const std::function<scalar(scalar)>& realTarget,
                                    scalar T_isen_seed, int outerIters)
{
    DischargeResult res;
    res.outerIters = outerIters;
    res.P_out      = P_out;
    scalar T_isen_warm = T_isen_seed;

    //  The three branches the outer Newton of `solveDischarge` ends in
    //  (mixture door, pure-fluid door, (T, P) search), extracted so a turbine
    //  given its P_out resolves a wet exhaust exactly as one given W_shaft.
    bool pureDoor = false;
    if (expansion)
    {
        std::size_t dom = 0;
        for (std::size_t i = 1; i < y.size(); ++i) if (y[i] > y[dom]) dom = i;
        pureDoor = thermo.hasPureFluid(dom)
                && ThermoPackage::isEffectivelyPure(y, dom);
    }
    bool singleComponent = false;
    {
        std::size_t dom1 = 0;
        for (std::size_t i = 1; i < y.size(); ++i) if (y[i] > y[dom1]) dom1 = i;
        singleComponent = ThermoPackage::isEffectivelyPure(y, dom1);
    }
    const bool mixDoor = expansion && !singleComponent;
    auto doorState = [&](flashState::SpecPair pair, scalar P, scalar target,
                         scalar seedT)
    {
        flashState::FlashSpecification spec;
        spec.pair   = pair;
        spec.P      = P;
        spec.target = target;
        spec.seed   = seedT;
        if (mixDoor)
        {
            spec.controls = flashState::FlashSpecification::defaultControls(pair);
            spec.controls.tolerance = (pair == flashState::SpecPair::PH)
                                    ? 1.0e-9 : 1.0e-10;
            spec.controls.maxIter   = 200;
            spec.controlsDeclared   = true;
        }
        return flashState::specifiedFlash(thermo, y, spec, 0, /*wantS=*/true);
    };

    //  The real-state target follows the isentropic enthalpy at P_out (a
    //  turbine given P_out: h_in + eta (h_isen - h_in)); a caller that already
    //  knows it passes a constant.
    if (mixDoor)
    {
        const auto iso = doorState(flashState::SpecPair::PS, P_out, s_in,
                                   T_isen_warm);
        const scalar h_out_real_target = realTarget(iso.H);
        const auto rl  = doorState(flashState::SpecPair::PH, P_out,
                                   h_out_real_target, iso.T);
        res.T_out_isen = iso.T;
        res.T_out      = rl.T;
        if (outletFullyLiquid(thermo, res.T_out, res.P_out, y))
            refuseFullyCondensed("turbine", res.T_out, res.P_out, "real");
        if (outletFullyLiquid(thermo, res.T_out_isen, res.P_out, y))
            refuseFullyCondensed("turbine", res.T_out_isen, res.P_out,
                                 "isentropic");
        res.vf         = outletPhase(thermo, res.T_out, res.P_out, y).vf;
        res.converged  = true;
        return res;
    }
    if (pureDoor)
    {
        const auto iso = doorState(flashState::SpecPair::PS, res.P_out, s_in,
                                   T_isen_warm);
        const scalar h_out_real_target = realTarget(iso.H);
        const auto rl  = doorState(flashState::SpecPair::PH, res.P_out,
                                   h_out_real_target, iso.T);
        //  A fully liquid discharge is outside the model, refused by name.
        if (iso.vaporFraction <= 1.0e-9)
            refuseFullyCondensed("turbine", iso.T, res.P_out, "isentropic");
        if (rl.vaporFraction <= 1.0e-9)
            refuseFullyCondensed("turbine", rl.T, res.P_out, "real");
        res.T_out_isen    = iso.T;
        res.T_out         = rl.T;
        res.vf            = rl.vaporFraction;
        res.wet           = rl.vaporFraction < 1.0 - 1.0e-12;
        res.s_out         = rl.S;
        res.pureFluidState = true;
        res.converged     = true;
        return res;
    }
    //  T_isen_warm holds the root at the LAST pressure the outer Newton
    //  evaluated, which is a finite-difference neighbour of P_out (the
    //  derivative's P +- dP), not P_out itself: published as is it satisfied
    //  S(T, P_out) = S_in only to ~0.01 J/(mol K).  Re-solve at P_out.
    T_isen_warm    = solveT_for_S(thermo, s_in, P_out, y, T_isen_warm, 1.0e-9);
    res.T_out_isen = T_isen_warm;
    const scalar h_out_real_target =
        realTarget(outletH(thermo, res.T_out_isen, P_out, y));
    res.T_out      = solveT_for_H(thermo, h_out_real_target, res.P_out, y,
                                  T_isen_warm);
    //  A fully condensed discharge (real or isentropic) is outside the model:
    //  refuse it by name rather than price it as dry vapour.
    if (outletFullyLiquid(thermo, res.T_out, res.P_out, y))
        refuseFullyCondensed(expansion ? "turbine" : "compressor",
                             res.T_out, res.P_out, "real");
    if (outletFullyLiquid(thermo, res.T_out_isen, res.P_out, y))
        refuseFullyCondensed(expansion ? "turbine" : "compressor",
                             res.T_out_isen, res.P_out, "isentropic");
    res.vf         = outletPhase(thermo, res.T_out, res.P_out, y).vf;
    res.converged  = true;
    return res;
}

DischargeResult solveDischarge(const ThermoPackage& thermo,
                               scalar T_in, scalar P_in, const sVector& y,
                               scalar h_in, scalar s_in,
                               scalar w_real_per_mol,
                               scalar w_isen_per_mol,
                               bool   expansion,
                               int    verbosity)
{
    DischargeResult res;

    const scalar h_out_isen_target = h_in + w_isen_per_mol;
    const scalar h_out_real_target = h_in + w_real_per_mol;

    // Initial guess for P_out via the cold ideal-gas relation.
    const scalar Cp_in = thermo.Cp_ig(T_in, y);
    const scalar gamma = Cp_in / (Cp_in - constant::R);
    const scalar T_isen_guess0 = T_in + w_isen_per_mol / Cp_in;
    scalar P_out_guess0 =
        P_in * std::pow(std::max(T_isen_guess0 / T_in, 1.0e-3),
                        gamma / (gamma - 1.0));
    // Keep the guess on the right side of P_in.
    if (expansion && P_out_guess0 >= P_in) P_out_guess0 = 0.5 * P_in;
    if (!expansion && P_out_guess0 <= P_in) P_out_guess0 = 2.0 * P_in;

    scalar T_isen_warm = std::max(T_isen_guess0, 120.0);

    //  A PURE-FLUID EXPANSION is resolved on the saturation plateau by the one
    //  door (see DischargeResult): (P_out, S_in) for the isentropic discharge,
    //  (P_out, H_out) for the real one.  Before, T(S) was Newton-searched on
    //  the (T, P) surface, which has no state on the plateau: a wet exhaust
    //  (every condensing steam turbine) drove the search below the IF97 box.
    bool pureDoor = false;
    if (expansion)
    {
        std::size_t dom = 0;
        for (std::size_t i = 1; i < y.size(); ++i) if (y[i] > y[dom]) dom = i;
        pureDoor = thermo.hasPureFluid(dom)
                && ThermoPackage::isEffectivelyPure(y, dom);
    }
    //  EVERY EXPANSION (pure or mixture) takes its isentropic and real states
    //  through the same door.  On a mixture, S(T) at fixed P has a kink at the
    //  dew point (measured: 21 against 0.15 J/(mol K) per K) and the root can
    //  sit in the sliver of two-phase states just below it, where a Newton on
    //  T with a central difference straddling the kink 2-cycles to its limit.
    //  The door never differentiates across it.  A compressor is dry and
    //  smooth: it keeps the T(S) and T(H) searches.
    //  A single-component fluid that is not a pure-fluid package keeps its
    //  (T, P) search: smooth, no two-phase sliver, and the door would price it
    //  on another surface.
    bool singleComponent = false;
    {
        std::size_t dom1 = 0;
        for (std::size_t i = 1; i < y.size(); ++i) if (y[i] > y[dom1]) dom1 = i;
        singleComponent = ThermoPackage::isEffectivelyPure(y, dom1);
    }
    const bool mixDoor = expansion && !singleComponent;
    const bool door    = pureDoor || mixDoor;
    auto doorState = [&](flashState::SpecPair pair, scalar P_out, scalar target,
                         scalar seedT)
    {
        flashState::FlashSpecification spec;
        spec.pair   = pair;
        spec.P      = P_out;
        spec.target = target;
        spec.seed   = seedT;
        if (mixDoor)
        {
            //  A mixture's isentropic machine must close S_out = S_in to far
            //  below the report's digits: the door's own tolerance argument,
            //  tightened (PH in J/mol, PS in J/(mol K)).
            spec.controls = flashState::FlashSpecification::defaultControls(pair);
            spec.controls.tolerance = (pair == flashState::SpecPair::PH)
                                    ? 1.0e-9 : 1.0e-10;
            spec.controls.maxIter   = 200;
            spec.controlsDeclared   = true;
        }
        return flashState::specifiedFlash(thermo, y, spec, 0,
                                          /*wantS=*/true);
    };

    auto outerResidual = [&](scalar P_out) {
        if (door)
        {
            const auto st = doorState(flashState::SpecPair::PS, P_out, s_in,
                                      T_isen_warm);
            T_isen_warm = st.T;
            return st.H - h_out_isen_target;
        }
        T_isen_warm = solveT_for_S(thermo, s_in, P_out, y, T_isen_warm);
        return outletH(thermo, T_isen_warm, P_out, y) - h_out_isen_target;
    };
    auto outerDeriv = [&](scalar P_out) {
        const scalar dP = std::max(P_out * 1.0e-4, 100.0);
        return (outerResidual(P_out + dP) - outerResidual(P_out - dP))
             / (2.0 * dP);
    };

    solver::NROptions oo;
    //  The door answers to ~1e-9, so a mixture expansion is matched to 1e-6
    //  J/mol: an isentropic machine then reports dS_gen ~ 0, not the 0.2 J/mol
    //  (4e-4 J/(mol K)) the coarse stop could leave.  A pure fluid keeps 1.
    oo.tolerance = mixDoor ? 1.0e-9 : 1.0;   // J/mol
    oo.maxIter   = 60;
    oo.bracket   = true;
    if (expansion)
    {
        oo.lower              = 1.0e2;     // never below ~1 mbar
        oo.upper              = P_in;      // turbine: P_out < P_in
        oo.monotoneIncreasing = true;      // H(T_isen(P),P) rises with P
        oo.maxStep            = 0.5 * P_in;
    }
    else
    {
        oo.lower              = P_in;      // compressor: P_out > P_in
        oo.upper              = 1.0e9;     // 10000 bar ceiling
        oo.monotoneIncreasing = true;
        oo.maxStep            = P_in;
    }

    if (verbosity >= 3)
    {
        std::cout << (expansion ? "Turbine" : "Compressor")
                  << ": outer Newton on P_out (isentropic match):\n"
                  << "   it    P_out_trial [bar]    residual [J/mol]\n"
                  << "  ----  ---------------------  -----------------\n";
    }
    oo.onIter = [&](const solver::NRTrace& tr)
    {
        res.outerIters = tr.iteration;
        if (verbosity >= 3)
            std::cout << "  " << std::setw(4) << tr.iteration
                      << "  " << std::fixed << std::setprecision(4)
                      << std::setw(21) << (tr.x / 1.0e5)
                      << "  " << std::scientific << std::setprecision(5)
                      << std::setw(17) << tr.f << "\n";
    };

    auto r = solver::newton1D(outerResidual, outerDeriv, P_out_guess0, oo);
    if (!r.converged) return res;     // converged stays false

    return dischargeAtPressure(thermo, y, s_in, r.x, expansion,
        [h_out_real_target](scalar) { return h_out_real_target; },
        T_isen_warm, res.outerIters);
}

} // namespace rotating
} // namespace Choupo
