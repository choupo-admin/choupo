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

#include "BubblePoint.H"
#include "unitOperations/flash/IncipientPhase.H"
#include "unitOperations/flash/SaturationVerdict.H"
#include "solver/NewtonRaphson.H"
#include "core/Advisory.H"
#include "thermo/SaturationCurves.H"

#include <algorithm>
#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <sstream>

namespace Choupo {

namespace {
//  The K-values a bubble point of liquid x reads at T.  On a vapour whose
//  fugacity does not depend on its own composition this is K(T, P, x, x),
//  unchanged.  On an ASSOCIATED ideal-gas vapour (DEV.md 4c C201 item 1) the
//  dimer split depends on y, so the K is the package's at the liquid's own
//  incipient vapour (`incipientPhase::vapour`, the one home of that
//  iteration).  A gamma-phi package with an EoS vapour iterates it too
//  (EX-04, 2026-11-15): it used to keep K(T, P, x, x), pricing the vapour at
//  the liquid's composition, while `BubblePoint::pressure` iterated y, so the
//  round trip T_bubble(P_bubble(T)) missed T by 1.3e-4 at 1 atm and 7.8e-4
//  at 20 bar on ethanol + water under PR.  Its seed is the Raoult K, the
//  seed `pressure` uses, so both solves iterate the same vapour.
sVector bubbleK(const ThermoPackage& thermo, scalar T, scalar P,
                const sVector& x, bool* settled = nullptr)
{
    if (settled) *settled = true;
    //  A phiPhi package prices the vapour on the same cubic as the liquid, so
    //  the incipient vapour is NOT the liquid: K(T, P, x, x) asks the cubic
    //  for a vapour root at the liquid's own composition and is wrong by
    //  about a kelvin on a natural gas near its bubble line (EX-05's mirror,
    //  measured 2026-11-15).  Iterate the vapour, seeded by Wilson's K; the
    //  iteration's own `converged` flag is reported to the caller (DP-02).
    if (thermo.hasEos() && thermo.vleWorld() == "phiPhi")
    {
        const auto r = incipientPhase::vapour(thermo, T, P, x,
                                              wilsonK(thermo, T, P));
        if (!r.K.empty())
        {
            if (settled) *settled = r.converged;
            return r.K;
        }
    }
    //  `vapourAssociationPriced()` is asked first and always: on an EoS
    //  vapour it is what announces, once per run, that the association is
    //  not added on top of the EoS -- an announcement this kernel has always
    //  raised and must not lose by short-circuiting past it.
    const bool associated = thermo.vapourAssociationPriced();
    if (!associated && thermo.vleWorld() != "phiPhi"
        && thermo.vapourFugacityDependsOnComposition())
    {
        const auto r = incipientPhase::vapour(thermo, T, P, x,
                                              thermo.Kvec_Raoult(T, P, &x));
        if (!r.K.empty())
        {
            if (settled) *settled = r.converged;
            return r.K;
        }
        //  The iteration produced no K: the y = x form this slice removed is
        //  NOT used silently in its place -- the point is refused by name
        //  (CL-02).
        if (settled) *settled = false;
        return thermo.Kvec(T, P, x, x);
    }
    const sVector K0 = thermo.Kvec(T, P, x, x);
    if (!associated) return K0;
    const auto r = incipientPhase::vapour(thermo, T, P, x, K0);
    return r.K.empty() ? K0 : r.K;
}
//  THE PHI-PHI REFUSALS, ONE HOME (DP-01, DP-02): `compute` and the unit's
//  traced path both end here, so the two cannot disagree about a point.
//  A converged bubble point whose incipient vapour equals the liquid is a
//  point only where the cubic has TWO roots at that composition (a pure
//  fluid below its critical point, an azeotrope); and an incipient vapour
//  that did not settle in its pass budget is a liquid near the mixture's
//  critical point, where the bubble temperature is not resolved.
void phiPhiBubbleRefusals(const ThermoPackage& thermo, scalar Tbub, scalar P,
                          const sVector& x, const sVector& y,
                          const saturationVerdict::Verdict& verdict,
                          bool& converged, std::string& note)
{
    if (!converged) return;
    scalar d2 = 0.0;
    for (std::size_t i = 0; i < x.size(); ++i)
        d2 += (y[i] - x[i]) * (y[i] - x[i]);
    if (std::sqrt(d2) <= 1.0e-6 && coincidentEosRoots(thermo, Tbub, P, x))
    {
        converged = false;
        note = "the incipient vapour equals the liquid and the cubic's two"
               " roots coincide: the trivial root, not a bubble point (a"
               " supercritical or one-root state)";
    }
    else if (!verdict.accepted())
    {
        converged = false;
        note = verdict.refusal();
    }
}

//  The same refusal on a GAMMA-PHI package (CL-02; C669: on the residual of
//  the bubble equations, not on the incipient vapour's last step): a state
//  the equations do not hold at publishes no bubble temperature, and the
//  y = x vapour is not used in its place.
void gammaPhiBubbleRefusals(const saturationVerdict::Verdict& verdict,
                            bool& converged, std::string& note)
{
    if (!converged || verdict.accepted()) return;
    converged = false;
    note = verdict.refusal();
}

//  THE T SEED IS THE WEIGHTED BOILING POINT AT THE PRESSURE (C235).  The
//  mole-weighted NORMAL boiling point is a subcooled state at any pressure
//  above 1 atm.  An ideal vapour prices it smoothly; on a cubic EoS this
//  kernel then read K(T, P, x, x) (it iterates the vapour since EX-04,
//  2026-11-15), the y = x vapour is a liquid at that state,
//  the cubic returns its liquid root, f(T) turns non-monotone and the
//  Newton walked down to its 200 K bracket (column14's feed at 8.93 bar).
//  A vapour whose fugacity depends on composition therefore uses each
//  component's own saturation temperature at P
//  (`pureSaturationTemperature`); an ideal vapour keeps the plain weighted
//  Tb, byte-identical.  ONE helper, both Newtons call it.
scalar weightedBoilingGuess(const ThermoPackage& thermo, const sVector& x,
                            scalar P)
{
    const std::size_t n = thermo.n();
    const bool real = thermo.hasEos() && thermo.vapourFugacityDependsOnComposition();
    scalar T0 = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        scalar t = (thermo.comp(i).Tb() > 0 ? thermo.comp(i).Tb() : 350.0);
        if (real && x[i] > 0.0)
        {
            const scalar ts = pureSaturationTemperature(thermo, i, P);
            if (ts > 0.0) t = ts;
        }
        T0 += x[i] * t;
    }
    return T0;
}
} // namespace

// -----------------------------------------------------------------------
//  Static helper: programmatic bubble-T evaluation, no I/O.
//
//  Solves   f(T) = Σ K_i(T, x) x_i  -  1  =  0
//  for the bubble-point temperature at composition x and pressure P.
//  The residual is monotone increasing in T (vapour pressures rise with
//  T faster than activities change for any non-pathological γ-model),
//  so a 1-D Newton with bracket [200, 700] K is robust.
// -----------------------------------------------------------------------
namespace {
BubblePoint::Result bubbleTemperature(const ThermoPackage& thermo,
        const sVector& xIn, scalar P, scalar T_init,
        const std::function<void(const solver::NRTrace&)>& onIter)
{
    using Result = BubblePoint::Result;
    const std::size_t n = thermo.n();
    const sVector x = thermo.saturatedLiquidBasis(xIn, "a saturated liquid (a"
        " bubble point: the liquid that holds the whole feed)");   // C458

    //  THE T SEARCH WALKS, AND SAYS SO (PO-02, 2026-11-12).  The starting guess
    //  (the mole-weighted normal boiling point) and every Newton step are
    //  temperatures this solve INVENTED; a pair-span or vapour-pressure-window
    //  excursion raised at one of them describes the path, not the published
    //  bubble temperature (the ethanol + ethylene glycol + water reproducer
    //  announced "used at T = 387.9 K" for an answer at 365.3 K, inside every
    //  span).  The frame closes before the evaluation at the converged T,
    //  which IS the answer and speaks in full: the contract of
    //  core/Advisory.H, "which state is this advisory about".
    AdvisoryFrame walk("bubble-point temperature search");

    // Initial T guess: mole-fraction-weighted normal boiling point.
    scalar T0 = T_init;
    if (T0 <= 0.0)
    {
        T0 = weightedBoilingGuess(thermo, x, P);
    }

    const bool phiPhi = thermo.hasEos() && thermo.vleWorld() == "phiPhi";
    bool settled = true;
    auto K_at = [&](scalar T) { return bubbleK(thermo, T, P, x, &settled); };
    auto f = [&](scalar T)
    {
        auto K = K_at(T);
        scalar s = 0.0;
        for (std::size_t i = 0; i < n; ++i) s += K[i] * x[i];
        return s - 1.0;
    };
    auto df = [&](scalar T)
    {
        const scalar dT = 1.0e-3;
        return (f(T + dT) - f(T - dT)) / (2.0 * dT);
    };

    solver::NROptions nro;
    nro.tolerance          = 1.0e-8;
    nro.maxIter            = 60;
    //  A phi-phi bubble point of a light gas lies below 200 K (DP-03): the
    //  floor is the dew solve's, 100 K, for every caller.  The gamma-phi path
    //  keeps 200 K.
    nro.lower              = phiPhi ? 100.0 : 200.0;
    nro.upper              = 700.0;
    nro.bracket            = true;
    nro.monotoneIncreasing = true;
    nro.maxStep            = 25.0;
    if (onIter) nro.onIter = onIter;

    auto r = solver::newton1D(f, df, T0, nro);
    walk.close();                       // the search is over; what follows is the answer

    scalar Tbub = r.x;
    auto K = K_at(Tbub);
    Result out;
    out.y.assign(n, 0.0);
    for (std::size_t i = 0; i < n; ++i) out.y[i] = K[i] * x[i];
    out.iterations = r.iterations;
    out.residual   = r.residual;
    (void)settled;          // the step's own flag is no longer the verdict

    //  C669: THE VERDICT IS THE RESIDUAL OF THE BUBBLE EQUATIONS at the state
    //  that would be published (unitOperations/flash/SaturationVerdict.H):
    //  K_i(T, P, x, y) x_i = y_i for every component, which carries
    //  sum(K x) = 1.  The search above only asks.  The incipient vapour's
    //  step (1e-13 inside a pass budget) was the old verdict: near a
    //  mixture's critical point the substitution contracts at a rate near
    //  one, the budget ends first, and the point was refused although it
    //  exists.  An unmet residual is finished by Newton on (ln K, ln T).
    saturationVerdict::Verdict verdict;
    scalar Pw = P;
    std::string how;
    if (r.converged)
    {
        verdict = saturationVerdict::certify(
            thermo, saturationVerdict::Incipient::vapour,
            saturationVerdict::Unknown::temperature, x, Tbub, Pw, out.y);
        if (verdict.newtonIterations > 0 && verdict.accepted())
            how = "the small step was NOT the solution";
    }
    if (!how.empty())
    {
        K = thermo.Kvec(Tbub, P, x, out.y);
        std::ostringstream m;
        m << how << " (max|d ln f| = " << std::scientific
          << std::setprecision(2) << verdict.residualAsked
          << " there): finished by Newton on ln K and T, "
          << verdict.newtonIterations << " iteration(s), residual "
          << verdict.residual
          << (verdict.resolutionLimited ? ", ABOVE fugacityTol: the"
                " K-function's resolution, announced" : "");
        out.note = m.str();
    }
    out.T = Tbub;
    //  A trivial root (every present K = 1) is not a bubble point
    //  (thermo/SaturationCurves.H, trivialSaturationRoot).
    out.converged  = r.converged && !trivialSaturationRoot(thermo, Tbub, P, x, K);
    if (phiPhi)
        phiPhiBubbleRefusals(thermo, Tbub, P, x, out.y, verdict,
                             out.converged, out.note);
    else
        gammaPhiBubbleRefusals(verdict, out.converged, out.note);
    return out;
}
} // namespace

BubblePoint::Result BubblePoint::compute(const ThermoPackage& thermo,
                                         const sVector&       xIn,
                                         scalar               P,
                                         scalar               T_init)
{
    return bubbleTemperature(thermo, xIn, P, T_init, nullptr);
}

// -----------------------------------------------------------------------
//  Static helper: programmatic bubble-P evaluation, no I/O (DEV.md 4c C92).
//
//  S(P) = Σ K_i(T, P, x, y) x_i with y the incipient vapour iterated to its
//  own composition; S > 1 below the bubble pressure, S < 1 above it.  The
//  vapour starts from the ideal K (Psat/P, or H/P for a Henry solute) and
//  never from y = x, which for a liquid-rich composition lets the EoS take a
//  liquid-like root for the "vapour" (see the relief-valve sizer).
// -----------------------------------------------------------------------
BubblePoint::PressureResult BubblePoint::pressure(const ThermoPackage& thermo,
                                                  const sVector&       xIn,
                                                  scalar               T,
                                                  scalar               P_start)
{
    const std::size_t n = thermo.n();
    const sVector x = thermo.saturatedLiquidBasis(xIn, "a saturated liquid (a"
        " bubble point: the liquid that holds the whole feed)");   // C458
    PressureResult out;
    sVector y(n, 0.0);

    //  The incipient vapour at each trial P has ONE home,
    //  `incipientPhase::vapour` -- the same iteration the isothermal flash's
    //  phase test runs (DEV.md 4c C110, G7), so this bubble pressure and the
    //  flash cannot disagree about one liquid again.
    //  `trivial` is set when every present K came back 1 to 1e-9: the cubic
    //  had ONE root at that (T, P), so the "liquid" and the "vapour" are the
    //  same phase and S = sum x = 1 says nothing about boiling.
    bool trivial = false;
    auto sumKx = [&](scalar P) -> scalar
    {
        const auto r = incipientPhase::vapour(thermo, T, P, x,
                                              thermo.Kvec_Raoult(T, P, &x));
        y = r.trial;
        trivial = !r.K.empty();
        for (std::size_t i = 0; i < n && trivial; ++i)
            if (x[i] != 0.0 && std::abs(r.K[i] - 1.0) > 1.0e-9) trivial = false;
        return r.S;
    };

    constexpr scalar Pfloor = 1.0e3, Pceil = 1.0e9;      // 0.01 bar, 10 kbar
    scalar Phi = (P_start > Pfloor) ? P_start : Pfloor;
    while (sumKx(Phi) > 1.0)
    {
        if (Phi >= Pceil) { out.P = Phi; return out; }   // not converged
        Phi *= 2.0;
    }
    scalar Plo = Pfloor;
    if (Phi <= Pfloor || sumKx(Plo) <= 1.0)
    {
        //  THE FLOOR ANSWERED WITH ONE ROOT (2026-10-21, DEV.md 4c C123).
        //  A cubic at 0.01 bar and a temperature near or above a solvent's
        //  critical point (methanol at 473 K: 0.92 Tc) has no liquid root;
        //  K = 1 for every component and S = 1, which the test above used to
        //  read as "this liquid does not boil even at 0.01 bar" -- a bubble
        //  pressure of 1 kPa, `converged`, returned for a CO2-in-methanol
        //  liquid whose measured bubble pressure is 7.5 MPa (Brunner 1987),
        //  and a store sizer's "the liquid would boil in the vessel" disarmed
        //  for every such liquid.  So: when the floor's answer is TRIVIAL,
        //  look for a pressure that boils by halving down from Phi; a
        //  non-trivial S <= 1 keeps halving, a trivial one ends the search,
        //  and finding none is `converged false` -- no bubble pressure found
        //  -- never `belowFloor`.  A floor answer that is not trivial takes
        //  the path it always took, bit for bit.
        if (Phi > Pfloor && trivial)
        {
            bool found = false;
            Plo = Phi;
            while (Plo > Pfloor)
            {
                Plo = std::max(0.5 * Plo, Pfloor);
                const scalar S = sumKx(Plo);
                if (trivial) break;
                if (S > 1.0) { found = true; break; }
            }
            if (!found)
            {
                out.P = Plo;  out.converged = false;
                return out;
            }
        }
        else
        {
            out.P = Pfloor;  out.belowFloor = true;  out.converged = true;
            sumKx(Pfloor);   out.y = y;
            return out;
        }
    }
    for (int it = 0; it < 200 && Phi / Plo > 1.0 + 1.0e-10; ++it)
    {
        const scalar Pm = std::sqrt(Plo * Phi);
        if (sumKx(Pm) > 1.0) Plo = Pm; else Phi = Pm;
    }
    out.P = std::sqrt(Plo * Phi);
    sumKx(out.P);
    out.y = y;
    //  C669: the bisection brackets S(P) = 1 with the incipient vapour where
    //  its substitution stood; the verdict is the residual of the bubble
    //  equations at the published P (SaturationVerdict.H), finished by Newton
    //  on (ln K, ln P) when it is not met.  A trivial bracket (one cubic
    //  root) is left to the callers' own tests, as before.
    if (trivial) { out.converged = true; return out; }
    scalar Tw = T;
    const auto verdict = saturationVerdict::certify(
        thermo, saturationVerdict::Incipient::vapour,
        saturationVerdict::Unknown::pressure, x, Tw, out.P, out.y);
    out.converged = verdict.accepted();
    return out;
}

int BubblePoint::solve(const DictPtr& dict,
                       const ThermoPackage& thermo,
                       int verbosity)
{
    auto operDict = dict->subDict("operation");
    auto compDict = dict->subDict("composition");

    const scalar P     = operDict->lookupScalar("P", Dims::pressure);
    const scalar Tinit = operDict->lookupScalarOrDefault("Tinit", 0.0,
                                                          Dims::temperature);

    const std::size_t n = thermo.n();
    sVector x(n, 0.0);
    scalar xsum = 0.0;
    for (const auto& key : compDict->keys())
    {
        std::size_t i = thermo.indexOf(key);
        x[i] = compDict->lookupScalar(key);
        xsum += x[i];
    }
    if (std::abs(xsum - 1.0) > 1.0e-6)
    {
        std::cerr << "Warning: liquid composition sums to " << xsum
                  << "; normalising.\n";
        for (auto& v : x) v /= xsum;
    }
    x = thermo.saturatedLiquidBasis(x, "a saturated liquid (a bubble"
        " point: the liquid that holds the whole feed)");      // C458

    std::cout << "Liquid composition (x):\n";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << "  " << thermo.comp(i).name() << "  = " << x[i] << "\n";
    std::cout << "Pressure: " << (P * 1.0e-5) << " bar\n";
    if (Tinit > 0.0)
        std::cout << "Initial T guess: " << Tinit << " K\n\n";
    else
        std::cout << "Initial T guess: weighted Tb"
                  << (thermo.hasEos() && thermo.vapourFugacityDependsOnComposition()
                          ? " at the pressure (Trouton, real vapour)" : "")
                  << "\n\n";

    // The compute() helper is silent; for verbosity ≥ 3 we re-run the
    // Newton manually here so the iteration trace is visible.  At lower
    // verbosity we call compute() once and skip the print loop.
    BubblePoint::Result r;
    if (verbosity >= 3)
    {
        //  ONE HOME FOR THE ARITHMETIC (C669): the traced path is the same
        //  function with a trace hook, so the search, the verdict and the
        //  refusals cannot differ between a quiet and a verbose run.
        std::cout << "Bubble-T Newton-Raphson:\n"
                  << "   it       T [K]        f(T)         df/dT          ΔT\n"
                  << "  ----  -----------  -------------  -------------  -------------\n";
        r = bubbleTemperature(thermo, x, P, Tinit,
            [this](const solver::NRTrace& tr)
            {
                recordResidual(std::abs(tr.f));
                std::cout << "  " << std::setw(4) << tr.iteration
                          << "  " << std::fixed << std::setprecision(4)
                          << std::setw(11) << tr.x
                          << "  " << std::scientific << std::setprecision(5)
                          << std::setw(13) << tr.f
                          << "  " << std::setw(13) << tr.dfdx
                          << "  " << std::setw(13) << tr.dx << "\n";
            });
    }
    else
    {
        r = BubblePoint::compute(thermo, x, P, Tinit);
    }

    if (!r.converged && !r.note.empty())
        std::cout << "  [bubbleT] NOT converged: " << r.note << ".\n";
    else if (r.converged && !r.note.empty())
        std::cout << "  [bubbleT] " << r.note << ".\n";
    if (!r.converged)
    {
        const auto Kt = bubbleK(thermo, r.T, P, x);
        if (trivialSaturationRoot(thermo, r.T, P, x, Kt))
            std::cout << "  [bubbleT] the root found is TRIVIAL: every present"
                         " K = 1 at T = " << std::fixed << std::setprecision(4)
                      << r.T << " K, so the vapour was priced as the liquid itself"
                         " (one root of the cubic for both phases).  It is not a"
                         " bubble point and is reported as NOT converged.\n";
    }

    kpis_.clear();
    kpis_["T_bubble"]   = r.T;
    kpis_["P"]          = P;
    kpis_["converged"]  = r.converged ? 1.0 : 0.0;
    kpis_["iterations"] = static_cast<scalar>(r.iterations);
    for (std::size_t i = 0; i < n; ++i)
        kpis_["y_" + thermo.comp(i).name()] = r.y[i];

    std::cout << "\n=========================  Bubble-T Result  ========================\n"
              << "  T_bubble:      " << std::fixed << std::setprecision(4) << r.T
              << "  K  ( " << (r.T - 273.15) << " °C )\n"
              << "  Converged:     " << (r.converged ? "yes" : "NO") << "\n"
              << "  Iterations:    " << r.iterations << "\n"
              << "  Final |f|:     " << std::scientific << std::setprecision(3)
              << r.residual << "\n\n";

    //  The K of the published state (C669): K(T, P, x, y) at the vapour the
    //  verdict was read on, not a second substitution from its seed.
    auto K_final = r.converged ? thermo.Kvec(r.T, P, x, r.y)
                               : bubbleK(thermo, r.T, P, x);
    std::cout << "  Component         x          y          K\n"
              << "  -------------------------------------------------\n";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << "  " << std::left << std::setw(14) << thermo.comp(i).name()
                  << std::right << std::fixed << std::setprecision(6)
                  << "  " << x[i]
                  << "  " << r.y[i]
                  << std::setprecision(4) << "  " << K_final[i] << "\n";
    std::cout << "===================================================================\n\n";

    return r.converged ? 0 : 1;
}

} // namespace Choupo
