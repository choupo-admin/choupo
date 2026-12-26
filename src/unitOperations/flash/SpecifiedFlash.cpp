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

#include "SpecifiedFlash.H"
#include "thermo/PureSaturation.H"
#include "thermo/PropertyDomainError.H"

#include "core/Advisory.H"
#include "solver/NewtonRaphson.H"
#include "unitOperations/flash/PureSaturationPlateau.H"
#include "unitOperations/flash/StreamEquilibrium.H"
#include "thermo/iapws/IF97.H"

#include <algorithm>
#include <atomic>
#include <cmath>
#include <functional>
#include <iomanip>
#include <iostream>
#include <limits>
#include <sstream>
#include <stdexcept>
#include <vector>

namespace Choupo {
namespace flashState {

const char* specPairWord(SpecPair p)
{
    switch (p)
    {
        case SpecPair::PH:  return "PH";
        case SpecPair::PS:  return "PS";
        case SpecPair::TVF: return "TVF";
        case SpecPair::PVF: return "PVF";
    }
    return "?";
}

std::optional<SpecPair> specPairFromWord(const std::string& w)
{
    if (w == "PH")  return SpecPair::PH;
    if (w == "PS")  return SpecPair::PS;
    if (w == "TVF") return SpecPair::TVF;
    if (w == "PVF") return SpecPair::PVF;
    return std::nullopt;
}

FlashOptions FlashSpecification::defaultFlashOptions()
{
    FlashOptions o;
    o.tolerance      = 1.0e-12;   // Rachford-Rice
    o.compositionTol = 1.0e-12;   // the activity-coefficient outer loop
    o.maxOuterIter   = 500;
    o.verbosity      = 0;
    return o;
}

//  The documented defaults, one per kind of residual (the raw residual is
//  the verdict's channel -- see the header).  Each is two to three orders
//  above the noise of the flash it is taken on, and tight enough that the
//  recovered T or P agrees with the state it came from to ~1e-10 relative.
solver::ConvergenceControls FlashSpecification::defaultControls(SpecPair p)
{
    solver::ConvergenceControls c;
    c.relTol  = 0.0;
    c.maxIter = 100;
    switch (p)
    {
        case SpecPair::PH:  c.tolerance = 1.0e-6;  break;   // J/mol
        case SpecPair::PS:  c.tolerance = 1.0e-9;  break;   // J/(mol K)
        case SpecPair::TVF:
        case SpecPair::PVF: c.tolerance = 1.0e-11; break;   // vapour fraction
    }
    return c;
}

namespace {

constexpr scalar NaN = std::numeric_limits<scalar>::quiet_NaN();

std::string num(scalar v, int prec = 10)
{
    std::ostringstream os;
    os << std::setprecision(prec) << v;
    return os.str();
}

[[noreturn]] void refuse(SpecPair p, const std::string& why)
{
    throw std::runtime_error(std::string("specifiedFlash (")
        + specPairWord(p) + "): " + why);
}

//  A bracket [lo, hi] of an INCREASING f, found by stepping from x0 (step,
//  doubling) toward the sign change, never beyond [xmin, xmax].
struct Bracket
{
    bool   found = false;
    scalar lo = NaN, flo = NaN, hi = NaN, fhi = NaN;
    scalar fAtMin = NaN, fAtMax = NaN;      // for the refusal, when not found
};

Bracket bracketIncreasing(const std::function<scalar(scalar)>& f,
                          scalar x0, scalar step,
                          scalar xmin, scalar xmax)
{
    Bracket b;
    x0 = std::clamp(x0, xmin, xmax);
    scalar fx = f(x0);
    if (fx == 0.0) { b.found = true; b.lo = b.hi = x0; b.flo = b.fhi = 0.0; return b; }
    const int dir = (fx < 0.0) ? +1 : -1;
    scalar x = x0;
    for (int k = 0; k < 200; ++k)
    {
        const scalar xn = std::clamp(x + dir * step, xmin, xmax);
        const scalar fn = f(xn);
        if (fn == 0.0)      // a root exactly on the step (or at the window edge)
        {
            b.found = true;
            b.lo = b.hi = xn; b.flo = b.fhi = 0.0;
            return b;
        }
        if ((fn >= 0.0) != (fx >= 0.0))
        {
            b.found = true;
            if (dir > 0) { b.lo = x;  b.flo = fx; b.hi = xn; b.fhi = fn; }
            else         { b.lo = xn; b.flo = fn; b.hi = x;  b.fhi = fx; }
            return b;
        }
        if (xn == xmin || xn == xmax)
        {
            (dir > 0 ? b.fAtMax : b.fAtMin) = fn;
            (dir > 0 ? b.fAtMin : b.fAtMax) = (x0 == xmin || x0 == xmax) ? fx : NaN;
            return b;
        }
        x = xn; fx = fn; step *= 2.0;
    }
    return b;
}

struct Searcher
{
    const ThermoPackage&      thermo;
    const sVector&            z;
    const FlashSpecification& spec;
    int                       verbosity;
    int                       flashes = 0;
    std::string               discarded;

    Searcher(const ThermoPackage& t, const sVector& zz,
             const FlashSpecification& sp, int v)
        : thermo(t), z(zz), spec(sp), verbosity(v) {}

    //  ONE trial state.  A package that cannot answer, or a flash that does
    //  not converge, refuses the trial (no side of the root is assumed, no
    //  high-side rule).  Newton's search lets that refusal reach the caller;
    //  only the stall rescue's bisection catches it, to price the bracket's
    //  other interior points, counts and announces the refused trials, and
    //  refuses by name if no interior point of the bracket can be priced.
    FlashSolution flashAt(scalar T, scalar P)
    {
        ++flashes;
        FlashInput in; in.F = 1.0; in.T = T; in.P = P; in.z = z;
        FlashSolution fs;
        try
        {
            fs = flashDiscardingSupercriticalSplit(in, thermo, spec.flash,
                                                   discarded);
        }
        catch (const std::exception& e)
        {
            rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
            spec.lastUnanswerableT = T;
            if (spec.lastUnanswerableSink) *spec.lastUnanswerableSink = T;
            refuse(spec.pair, "the package could not answer the trial state"
                " T = " + num(T) + " K, P = " + num(P) + " Pa (" + e.what()
                + ").  The specification is refused rather than searched"
                " around: narrow the window (Tmin/Tmax, Pmin/Pmax) or move the"
                " seed into the package's range.");
        }
        if (!fs.converged)
            refuse(spec.pair, "the isothermal flash did not converge at the"
                " trial state T = " + num(T) + " K, P = " + num(P) + " Pa"
                " (regime '" + fs.regime + "', residual " + num(fs.residual)
                + ").");
        return fs;
    }

    //  C776 S3b: asked ONLY after `flashAt` refused a trial.  True when the
    //  isothermal flash says the trial T lies above every equilibrium state of
    //  this feed the package accepts at P (FlashSolution::aboveAcceptedStates,
    //  the one-volatile route at the package's concentrated edge).
    bool aboveAccepted(scalar T, scalar P)
    {
        FlashInput in; in.F = 1.0; in.T = T; in.P = P; in.z = z;
        try
        {
            const FlashSolution fs = flashDiscardingSupercriticalSplit(
                in, thermo, spec.flash, discarded);
            return !fs.converged && fs.aboveAcceptedStates;
        }
        catch (const std::exception&) { rethrowHardRefusal(); return false; }
    }
};

//  The saturation temperature (at P) or pressure (at T) of a pure stream, from
//  the package's one relation (thermo/PureSaturation.H), when it lies inside
//  the declared window.  Nothing for a component whose K in this package is
//  not a pure liquid's: a Henry solute (K = H/P) or a nonvolatile (K = 0).
std::optional<scalar> pureSaturationInWindow(const ThermoPackage& thermo,
                                             std::size_t i, bool findT,
                                             scalar given, scalar lo, scalar hi)
{
    if (thermo.isHenrySolute(i) || thermo.isMixedHenrySolute(i)
        || thermo.comp(i).isNonvolatile())
        return std::nullopt;
    try
    {
        const PureSaturation s = findT
            ? pureSaturationTemperature(thermo, i, given)
            : pureSaturationPressure(thermo, i, given);
        if (!s.value || !(*s.value >= lo && *s.value <= hi)) return std::nullopt;
        return s.value;
    }
    catch (const std::exception&) { rethrowHardRefusal(); return std::nullopt; }
}

scalar defaultTseed(const ThermoPackage& thermo, const sVector& z)
{
    scalar T0 = 0.0;
    for (std::size_t i = 0; i < z.size() && i < thermo.n(); ++i)
        T0 += z[i] * (thermo.comp(i).Tb() > 0.0 ? thermo.comp(i).Tb() : 350.0);
    return T0;
}

scalar defaultPseed(const ThermoPackage& thermo, const sVector& z, scalar T)
{
    scalar P0 = 0.0;
    for (std::size_t i = 0; i < z.size() && i < thermo.n(); ++i)
        if (z[i] > 0.0 && thermo.hasSaturationCurve(i))
        {
            try
            {
                const scalar ps = thermo.Psat(i, T);
                if (ps > 0.0 && std::isfinite(ps)) P0 += z[i] * ps;
            }
            catch (const std::exception&) { rethrowHardRefusal(); }
        }
    return (P0 > 0.0) ? P0 : 1.0e5;
}

//  The verdict, through the one decision of solver/Convergence.H.  `phi` and
//  `target` are the two terms the residual balances (its degenerate case:
//  the verdict falls to the raw residual, and the criterion says so).
solver::ResidualReport verdict(const solver::ConvergenceControls& c,
                               scalar rawInitial, scalar phi, scalar target,
                               int iterations)
{
    solver::ResidualReport rr;
    rr.iterations = iterations;
    const scalar r = phi - target;
    const auto nI = solver::normalizeResidual({ rawInitial }, { rawInitial, 0.0 });
    const auto nF = solver::normalizeResidual({ r }, { phi, target });
    rr.rawInitial  = std::fabs(rawInitial);
    rr.rawFinal    = std::fabs(r);
    rr.normInitial = nI.normalized;
    rr.normFinal   = nF.normalized;
    std::string crit;
    rr.converged = solver::convergedNow(c, rr.normInitial, rr.normFinal,
                                        rr.rawFinal, nF.degenerate, crit);
    rr.criterion = rr.converged ? crit
                 : (iterations >= c.maxIter ? solver::exhaustedCriterion(c)
                                            : solver::stalledCriterion());
    return rr;
}

scalar propertyOf(SpecPair p, const FlashSolution& fs, scalar T, scalar P,
                  const sVector& z, const ThermoPackage& thermo)
{
    return (p == SpecPair::PS) ? sOfState(fs, T, P, z, thermo)
                               : hOfState(fs, T, P, z, thermo);
}

//  A pure two-phase state on its curve with the vapour fraction q.
FlashSolution pureOnCurve(const sVector& z, scalar q)
{
    FlashSolution fs;
    fs.V_over_F  = q;
    fs.x         = z;
    fs.y         = z;
    fs.K.assign(z.size(), 1.0);
    fs.converged = true;
    fs.regime    = "pure component on its saturation curve (the vapour"
                   " fraction is the specification's, not the flash's)";
    return fs;
}

}  // namespace

SpecifiedState stateAtTP(const ThermoPackage& thermo, const sVector& z,
                         scalar T, scalar P, const FlashOptions& opts,
                         bool wantS)
{
    FlashSpecification spec;
    spec.flash = opts;
    Searcher s{ thermo, z, spec, 0 };
    SpecifiedState st;
    st.T = T; st.P = P;
    st.phases = s.flashAt(T, P);
    st.vaporFraction = vapourFractionOf(st.phases);
    st.H = hOfState(st.phases, T, P, z, thermo);
    if (wantS) st.S = sOfState(st.phases, T, P, z, thermo);
    st.route = "isothermal flash at (T, P)";
    st.flashes = s.flashes;
    if (!s.discarded.empty()) st.notes.push_back(s.discarded);
    return st;
}

//  The temperature range the package can answer in, for the components the
//  stream carries: the intersection of what each pure-fluid model DECLARES
//  (`PureFluidModel::temperatureDomain`; IF97 water [273.15, 1073.15] K,
//  region 5 not implemented); a model that declares nothing is unbounded.
namespace {
std::atomic<long> statCallsPH{0}, statSeeded{0}, statConfirmed{0},
                  statFallbacks{0}, statFlashesPH{0};
}

SeedStatistics seedStatistics()
{
    SeedStatistics s;
    s.callsPH   = statCallsPH.load();
    s.seeded    = statSeeded.load();
    s.confirmed = statConfirmed.load();
    s.fallbacks = statFallbacks.load();
    s.flashesPH = statFlashesPH.load();
    return s;
}

static std::pair<scalar, scalar> packageTemperatureDomain(
    const ThermoPackage& thermo, const sVector& z)
{
    scalar lo = 0.0, hi = std::numeric_limits<scalar>::infinity();
    for (std::size_t i = 0; i < z.size(); ++i)
    {
        if (!(z[i] > 0.0) || !thermo.hasPureFluid(i)) continue;
        const auto d = thermo.pureFluid(i).temperatureDomain();
        lo = std::max(lo, d.first);
        hi = std::min(hi, d.second);
    }
    return {lo, hi};
}

SpecifiedState specifiedFlash(const ThermoPackage&      thermo,
                              const sVector&            z,
                              const FlashSpecification& specIn,
                              int                       verbosity,
                              bool                      wantS)
{
    FlashSpecification spec = specIn;
    spec.lastUnanswerableSink = &specIn.lastUnanswerableT;   // the caller's copy, written by Searcher
    const SpecPair pair = spec.pair;
    const solver::ConvergenceControls ctl =
        spec.controlsDeclared ? spec.controls
                              : FlashSpecification::defaultControls(pair);
    const bool heldP = (pair != SpecPair::TVF);
    const scalar held = heldP ? spec.P : spec.T;
    if (!(held > 0.0) || !std::isfinite(held))
        refuse(pair, std::string("the held variable ") + (heldP ? "P" : "T")
            + " is missing or not positive.");
    if (!std::isfinite(spec.target))
        refuse(pair, "the specified value is missing.");
    const bool vfPair = (pair == SpecPair::TVF || pair == SpecPair::PVF);
    if (vfPair && (spec.target < 0.0 || spec.target > 1.0))
        refuse(pair, "the vapour fraction " + num(spec.target)
            + " lies outside [0, 1].");
    if (!(spec.Tmin > 0.0 && spec.Tmax > spec.Tmin)
        || !(spec.Pmin > 0.0 && spec.Pmax > spec.Pmin))
        refuse(pair, "the search window is empty (Tmin " + num(spec.Tmin)
            + ", Tmax " + num(spec.Tmax) + ", Pmin " + num(spec.Pmin)
            + ", Pmax " + num(spec.Pmax) + ").");
    //  The window is cut to the package's own temperature domain, so a trial
    //  state is never priced where the package refuses (a default window of
    //  [50, 1500] K is wider than IF97's [273.15, 1073.15] K).
    const auto dom = packageTemperatureDomain(thermo, z);
    if (heldP)
    {
        spec.Tmin = std::max(spec.Tmin, dom.first);
        spec.Tmax = std::min(spec.Tmax, dom.second);
        if (!(spec.Tmax >= spec.Tmin))
            refuse(pair, "the search window [" + num(specIn.Tmin) + ", "
                + num(specIn.Tmax) + "] K lies outside the package's"
                " temperature domain [" + num(dom.first) + ", "
                + num(dom.second) + "] K.");
    }
    else if (spec.T < dom.first || spec.T > dom.second)
        refuse(pair, "the specified T = " + num(spec.T) + " K lies outside"
            " the package's temperature domain [" + num(dom.first) + ", "
            + num(dom.second) + "] K.");
    const bool needS = wantS || pair == SpecPair::PS;

    Searcher srch{ thermo, z, spec, verbosity };
    SpecifiedState st;
    st.pair = pair;

    //  The entropy is the SPECIFICATION of a (P, S) flash and a by-product
    //  of every other: where the package has no entropy for the state (an
    //  electrolyte liquid, a precipitate), a (P, S) flash refuses and the
    //  others publish no S and say why -- never a neighbouring rung.
    auto optionalS = [&](const std::function<scalar()>& f) -> scalar
    {
        if (pair == SpecPair::PS) return f();
        try { return f(); }
        catch (const std::exception& e)
        {
            st.notes.push_back(std::string("the entropy of this state is not"
                " published: ") + e.what());
            return NaN;
        }
    };
    const auto sole = soleComponent(z);
    const scalar target = spec.target;

    //  The search is a WALK: its trial states' advisories are not about the
    //  answer (AdiabaticFlash's own frame, the same reason).  Closed before
    //  the answer is priced, which then speaks in full.
    AdvisoryFrame walk(std::string("specifiedFlash ") + specPairWord(pair)
                       + " search");

    auto trace = [&](int it, scalar x, scalar f)
    {
        if (verbosity < 3) return;
        const auto fl = std::cout.flags(); const auto pr = std::cout.precision();
        std::cout << "  [specifiedFlash " << specPairWord(pair) << "] it "
                  << std::setw(3) << it << "  " << (heldP ? "T = " : "P = ")
                  << std::setprecision(12) << x << (heldP ? " K" : " Pa")
                  << "   residual " << std::scientific << std::setprecision(4)
                  << f << "\n";
        std::cout.flags(fl); std::cout.precision(pr);
    };

    scalar T = heldP ? NaN : spec.T;
    scalar P = heldP ? spec.P : NaN;
    FlashSolution answer;
    bool   haveAnswer = false;   // the plateau and the pure curve build theirs
    scalar rawInitial = 0.0;
    int    iterations = 0;
    scalar stallAccepted = -1.0;    // >= 0: the residual accepted at the T floor
    std::string stallNote;          // set when the stall rescue ran

    // ======================== (P, H) and (P, S) ==========================
    if (pair == SpecPair::PH || pair == SpecPair::PS)
    {
        scalar wLo = spec.Tmin, wHi = spec.Tmax;
        std::optional<scalar> legL, legV, Tsat;
        if (sole) Tsat = pureSaturationInWindow(thermo, *sole, true, P,
                                                  spec.Tmin, spec.Tmax);
        if (Tsat)
        {
            const SaturationLegs legs = (pair == SpecPair::PS)
                ? pureSaturationEntropyLegs(*Tsat, P, z, thermo)
                : pureSaturationLegs(*Tsat, P, z, thermo);
            if (target >= legs.hLiquid && target <= legs.hVapour)
            {
                //  THE PLATEAU: the state is two-phase at Tsat, its
                //  coordinate the vapour fraction (lever rule on the legs).
                const scalar q = (target - legs.hLiquid) / legs.latent();
                T = *Tsat;
                answer = pureOnCurve(z, q);
                haveAnswer = true;
                st.onSaturationPlateau = true;
                st.route = "pure-component saturation plateau: T = Tsat(P), the"
                           " vapour fraction from the lever rule on the"
                           " saturated legs (closed form, no search)";
                rawInitial = 0.0;     // closed form: there is no seed
            }
            else if (target < legs.hLiquid) { wHi = *Tsat; legL = legs.hLiquid; }
            else                            { wLo = *Tsat; legV = legs.hVapour; }
        }
        //  THE PHASE-SEEDED ROUTE (C608, 2026-12-05; SpecifiedFlash.H,
        //  `vfSeed`).  A caller that marches a stream (a bed's RK stages)
        //  asks for thousands of states one step from the last; while the
        //  stream stays in one phase the residual of the general search
        //  below IS that phase's rung, so the same bracket and the same
        //  Newton are run on the rung (no trial flash) and the answer is
        //  confirmed by ONE flash.  Not confirmed = the general search, said.
        bool seededAnswer = false;
        const bool seedable = pair == SpecPair::PH && !haveAnswer && !sole
            && std::isfinite(spec.seed) && std::isfinite(spec.vfSeed)
            && (spec.vfSeed <= 1.0e-9 || spec.vfSeed >= 1.0 - 1.0e-9);
        if (pair == SpecPair::PH) ++statCallsPH;
        if (seedable)
        {
            ++statSeeded;
            const scalar vfR = (spec.vfSeed >= 0.5) ? 1.0 : 0.0;
            std::string why;
            try
            {
                auto fR = [&](scalar Tq) -> scalar
                { return thermo.H_stream_formation(Tq, P, vfR, z) - target; };
                const scalar seedT = std::clamp(spec.seed, wLo, wHi);
                const scalar raw0  = fR(seedT);
                const Bracket b = bracketIncreasing(fR, seedT, 10.0, wLo, wHi);
                if (!b.found)
                    why = "the seeded phase's enthalpy does not reach the target"
                          " inside the window";
                else
                {
                    const scalar x0 = (b.fhi - b.flo != 0.0)
                        ? b.lo + (b.hi - b.lo) * (-b.flo) / (b.fhi - b.flo) : b.lo;
                    auto dfR = [&](scalar Tq)
                    {
                        const scalar h = std::max(1.0e-5, 1.0e-7 * Tq);
                        if (Tq + h > wHi) return (fR(Tq) - fR(Tq - h)) / h;
                        if (Tq - h < wLo) return (fR(Tq + h) - fR(Tq)) / h;
                        return (fR(Tq + h) - fR(Tq - h)) / (2.0 * h);
                    };
                    solver::NROptions o;
                    o.tolerance = ctl.tolerance; o.maxIter = ctl.maxIter;
                    o.lower = b.lo; o.upper = b.hi; o.bracket = true;
                    o.monotoneIncreasing = true;
                    o.onIter = [&](const solver::NRTrace& tr)
                    { trace(tr.iteration, tr.x, tr.f); };
                    const auto r = solver::newton1D(fR, dfR, x0, o);
                    if (!r.converged)
                        why = "Newton on the seeded phase's rung did not meet"
                              " the tolerance";
                    else
                    {
                        const FlashSolution fs = srch.flashAt(r.x, P);
                        bool crystals = false;
                        for (const scalar s_i : fs.solidFlows)
                            if (s_i > 0.0) crystals = true;
                        if (isSplit(fs) || crystals
                            || vapourFractionOf(fs) != vfR)
                            why = "the state at the rung's answer T = " + num(r.x)
                                + " K is not the seeded single phase (it resolves"
                                  " to vapour fraction "
                                + num(vapourFractionOf(fs), 6) + ")";
                        else if (!(std::fabs(hOfState(fs, r.x, P, z, thermo)
                                             - target) <= ctl.tolerance))
                            why = "the confirmed state does not carry the target"
                                  " within the tolerance";
                        else
                        {
                            T = r.x;
                            answer = fs;
                            seededAnswer = true;
                            rawInitial = raw0;
                            iterations = r.iterations;
                            st.seededRung = true;
                            st.route = std::string("phase-seeded: bracketed Newton"
                                " in T on the ") + (vfR >= 0.5 ? "vapour" : "liquid")
                                + " rung, confirmed by one isothermal flash at the"
                                  " answer";
                            ++statConfirmed;
                        }
                    }
                }
            }
            catch (const std::exception& e)
            {
                rethrowHardRefusal();
                why = std::string("a trial of the seeded search was refused (")
                    + e.what() + ")";
            }
            if (!seededAnswer)
            {
                ++statFallbacks;
                st.seedFallback = true;
                st.seedFallbackReason = why;
                st.notes.push_back(std::string("specifiedFlash PH: the"
                    " phase-seeded search (") + (vfR >= 0.5 ? "vapour" : "liquid")
                    + " rung, seed T = " + num(spec.seed) + " K) was not"
                      " confirmed -- " + why + "; the general search over the"
                      " isothermal flash answered instead.");
            }
        }
        if (!haveAnswer && !seededAnswer)
        {
            //  f(T) = Phi(T) - target, increasing.  On a pure stream's single-
            //  phase side the window ends at Tsat and the end is the LEG (a
            //  flash ON the curve cannot say which side it is on).
            auto f = [&](scalar Tq) -> scalar
            {
                if (legL && Tq >= *Tsat) return *legL - target;
                if (legV && Tq <= *Tsat) return *legV - target;
                const FlashSolution fs = srch.flashAt(Tq, P);
                return propertyOf(pair, fs, Tq, P, z, thermo) - target;
            };
            scalar seed = std::isfinite(spec.seed) ? spec.seed
                        : (Tsat ? (legL ? *Tsat - 1.0 : *Tsat + 1.0)
                                : defaultTseed(thermo, z));
            seed = std::clamp(seed, wLo, wHi);
            //  THE PACKAGE'S EDGE ABOVE THE SEED (C776 S3b).  When the seed
            //  trial is refused and the isothermal flash says the seed lies
            //  above every equilibrium state the package accepts at this P
            //  (a liquid let down from a temperature where its equilibrium
            //  liquid would leave the package's window), H and S still
            //  increase with T, so the root is BELOW: the seed walks down
            //  (10 K, doubling) to an accepted trial, bisection locates the
            //  edge to 1e-6 K, and the window's top becomes the highest
            //  accepted T.  Said in the notes.  Any other refusal stands.
            try { rawInitial = f(seed); }
            catch (const std::exception&)
            {
                rethrowHardRefusal();
                if (!srch.aboveAccepted(seed, P)) throw;
                const scalar seed0 = seed;
                scalar Te = seed, Ta = NaN, fa = NaN, step = 10.0;
                int probes = 1;
                auto accepted = [&](scalar Tq, scalar& fq) -> bool
                {
                    ++probes;
                    try { fq = f(Tq); return true; }
                    catch (const std::exception&)
                    {
                        rethrowHardRefusal();
                        if (!srch.aboveAccepted(Tq, P)) throw;
                        return false;
                    }
                };
                while (!std::isfinite(Ta))
                {
                    const scalar Tq = std::max(wLo, Te - step);
                    scalar fq = NaN;
                    if (accepted(Tq, fq)) { Ta = Tq; fa = fq; break; }
                    if (Tq <= wLo)
                        refuse(pair, "every trial down to the window's bottom T = "
                            + num(wLo) + " K lies above the equilibrium states the"
                            " package accepts at P = " + num(P) + " Pa.");
                    Te = Tq; step *= 2.0;
                }
                while (Te - Ta > 1.0e-6)
                {
                    const scalar Tm = 0.5 * (Ta + Te);
                    scalar fm = NaN;
                    if (accepted(Tm, fm)) { Ta = Tm; fa = fm; } else Te = Tm;
                }
                wHi = Ta;
                seed = Ta;
                rawInitial = fa;
                st.notes.push_back("specifiedFlash " + std::string(specPairWord(pair))
                    + ": the seed T = " + num(seed0) + " K lies above every"
                      " equilibrium state of this feed the package accepts at P = "
                    + num(P) + " Pa (the isothermal flash's one-volatile route met"
                      " the package's edge there); the window's top was lowered"
                      " to the highest accepted T = " + num(Ta) + " K (edge"
                      " located to 1e-6 K in " + std::to_string(probes)
                    + " trials) and the search ran below it.");
            }
            const Bracket b = bracketIncreasing(f, seed, 10.0, wLo, wHi);
            if (!b.found)
                refuse(pair, std::string("the specified ")
                    + (pair == SpecPair::PS ? "S = " + num(target) + " J/(mol K)"
                                            : "H = " + num(target) + " J/mol")
                    + " is not reached at P = " + num(P) + " Pa inside the"
                    " window [" + num(wLo) + ", " + num(wHi) + "] K (the"
                    " residual at the end the search reached: "
                    + num(std::isfinite(b.fAtMax) ? b.fAtMax : b.fAtMin)
                    + ").  Widen Tmin/Tmax if the state exists further out;"
                    " otherwise no equilibrium state at this pressure carries"
                    " that value.");
            const scalar x0 = (b.fhi - b.flo != 0.0)
                ? b.lo + (b.hi - b.lo) * (-b.flo) / (b.fhi - b.flo) : b.lo;
            auto df = [&](scalar Tq)
            {
                const scalar h = std::max(1.0e-5, 1.0e-7 * Tq);
                //  one-sided inside the window near a bound: the package
                //  refuses beyond its domain
                if (Tq + h > wHi) return (f(Tq) - f(Tq - h)) / h;
                if (Tq - h < wLo) return (f(Tq + h) - f(Tq)) / h;
                return (f(Tq + h) - f(Tq - h)) / (2.0 * h);
            };
            solver::NROptions o;
            o.tolerance = ctl.tolerance; o.maxIter = ctl.maxIter;
            o.lower = b.lo; o.upper = b.hi; o.bracket = true;
            o.monotoneIncreasing = true;
            scalar lastDx = std::numeric_limits<scalar>::infinity();
            //  Newton's own best iterate (smallest |residual|), kept so the
            //  rescue can never publish something worse than Newton had.
            scalar nwBestX = NaN, nwBestF = std::numeric_limits<scalar>::infinity();
            o.onIter = [&](const solver::NRTrace& tr)
            {
                lastDx = std::fabs(tr.dx); trace(tr.iteration, tr.x, tr.f);
                if (std::isfinite(tr.f) && std::fabs(tr.f) < nwBestF)
                { nwBestF = std::fabs(tr.f); nwBestX = tr.x; }
            };
            const auto r = solver::newton1D(f, df, x0, o);
            T = r.x;
            iterations = r.iterations;
            if (std::isfinite(r.residual) && std::fabs(r.residual) < nwBestF)
            { nwBestF = std::fabs(r.residual); nwBestX = r.x; }
            //  A STALL is Newton failing with its steps already negligible
            //  (below 1e-6 K); a budget declared too small to get there
            //  (maxIter 3 ...) is the user's limit and still reports NOT
            //  converged (check_iteration_budgets, check_reactor_limits).
            //  The second stall signature: the DEFAULT budget (no
            //  `convergence {}` declared) used in full (steps oscillating,
            //  then creeping near 1e-6 K with the residual stuck).  A
            //  DECLARED tolerance or budget is the case's own limit: it is
            //  never rescued by budget exhaustion and never relaxed by the
            //  T-floor acceptance below.
            const bool budgetSpent = !spec.controlsDeclared
                                  && r.iterations >= ctl.maxIter
                                  && ctl.maxIter >= 20;
            if (!r.converged && (lastDx < 1.0e-6 || budgetSpent))
            {
                //  THE STALL RESCUE (bubble-point stall, 2026-11-29).  H(T)
                //  is continuous but very steep where V/F leaves 0 (slope
                //  ~1e7 J/mol/K), and Newton can then take ~1e-10 K steps
                //  with the residual stuck above the tolerance.  Only AFTER
                //  Newton has failed (so no converging path changes): plain
                //  bisection on the original sign-change bracket, until the
                //  residual meets the tolerance or the bracket reaches the
                //  T floor.  At the floor the midpoint is accepted only if
                //  the residual is explained by the slope (and only when the
                //  case did not declare its tolerance).
                //  A trial the package REFUSES is NEVER assumed to lie on
                //  either side of the root (measured: water IF97 + methanol,
                //  the refused band lies BELOW a root near the dew point).
                //  The bisection then prices the bracket's interior at
                //  1/4, 3/4, 1/8 ... of its width and continues from the
                //  first priced point; a bracket with no priceable interior
                //  point is refused by name, never published across.
                constexpr scalar widthFloor = 1.0e-9;       // K
                const scalar callerUnanswerable = specIn.lastUnanswerableT;
                std::vector<scalar> refusedT;
                auto listT = [&]
                {
                    std::string t;
                    for (std::size_t q = 0; q < refusedT.size() && q < 8; ++q)
                        t += (q ? ", " : "") + num(refusedT[q]);
                    return t;
                };
                auto priced = [&](scalar Tq, scalar& out) -> bool
                {
                    try { out = f(Tq); return true; }
                    catch (const std::exception&)
                    {
                        rethrowHardRefusal();
                        refusedT.push_back(Tq);
                        return false;
                    }
                };
                static const scalar fracs[] =
                    {0.5, 0.25, 0.75, 0.125, 0.375, 0.625, 0.875};
                scalar lo = b.lo, hi = b.hi, mid = 0.5 * (lo + hi), fm = NaN;
                int k = 0;
                for (; k < 200; ++k)
                {
                    bool ok = false;
                    for (const scalar fr : fracs)
                    {
                        mid = lo + fr * (hi - lo);
                        if (priced(mid, fm)) { ok = true; break; }
                    }
                    if (!ok)
                    {
                        if (spec.lastUnanswerableSink)
                            *spec.lastUnanswerableSink = refusedT.back();
                        refuse(pair, "the (P,H) search's bracket [" + num(lo)
                            + ", " + num(hi) + "] K contains a band the package"
                            " refuses (trials at T = " + listT() + " K, "
                            + std::to_string(refusedT.size()) + " refused): no"
                            " interior point of the bracket can be priced, so"
                            " the root is not published across an unpriced"
                            " band.  Narrow the window (Tmin/Tmax) or give a"
                            " seed on the priced side.");
                    }
                    trace(iterations + k + 1, mid, fm);
                    if (std::fabs(fm) <= ctl.tolerance) break;
                    if (hi - lo <= widthFloor) break;
                    if (fm > 0.0) hi = mid; else lo = mid;
                }
                iterations += k + 1;
                T = mid;
                std::string tail;
                //  never publish worse than Newton's own best iterate
                if (std::fabs(fm) > ctl.tolerance && nwBestF < std::fabs(fm))
                {
                    T = mid = nwBestX; fm = nwBestF;
                    tail += "  Newton's own best iterate was kept (residual "
                        + num(nwBestF, 4) + ", better than the bisection's).";
                }
                if (!refusedT.empty())
                    tail += "  " + std::to_string(refusedT.size())
                        + " bisection trial(s) were refused by the package (T = "
                        + listT() + " K); the search went on from the nearest"
                          " priced interior point of the bracket.";
                //  the rescue walked around its refused trials: the
                //  caller's last-unanswerable record stays what it was
                if (spec.lastUnanswerableSink)
                    *spec.lastUnanswerableSink = callerUnanswerable;
                if (std::fabs(fm) > ctl.tolerance)
                {
                    const scalar slope = std::fabs(df(mid));
                    const scalar width = hi - lo;
                    if (!spec.controlsDeclared && std::isfinite(slope)
                        && std::fabs(fm) <= slope * width)
                    {
                        stallAccepted = std::fabs(fm);
                        stallNote = "specifiedFlash " + std::string(specPairWord(pair))
                            + ": Newton in T stalled near a bubble or dew point"
                              " (the property is continuous but steep there:"
                              " |d"  + std::string(pair == SpecPair::PS ? "S" : "H")
                            + "/dT| = " + num(slope, 4) + " per K); the search"
                              " switched to bisection on its bracket and stopped"
                              " at the T floor " + num(widthFloor, 3) + " K, T = "
                            + num(mid) + " K, residual " + num(std::fabs(fm), 4)
                            + " accepted because it is below slope x width = "
                            + num(slope * width, 4) + "." + tail;
                        st.notes.push_back(stallNote);
                    }
                }
                else
                {
                    stallNote = "specifiedFlash " + std::string(specPairWord(pair))
                        + ": Newton in T stalled near a bubble or dew point; the"
                          " search switched to bisection on its bracket and met"
                          " the tolerance at T = " + num(mid) + " K." + tail;
                    st.notes.push_back(stallNote);
                }
            }
            const std::string rescued = stallNote.empty() ? std::string()
                : std::string(" (the stall rescue took over: bisection on the bracket)");
            st.route = Tsat ? std::string("pure component, single phase: ")
                              + (legL ? "liquid" : "vapour")
                              + " side of Tsat(P), bracketed Newton in T"
                            : "bracketed Newton in T over the isothermal flash";
            st.route += rescued;
        }
    }
    // ======================== (P, V/F) and (T, V/F) ======================
    else
    {
        const bool inT = (pair == SpecPair::PVF);
        const scalar beta = target;
        if (sole)
        {
            const auto sat = inT
                ? pureSaturationInWindow(thermo, *sole, true,  P, spec.Tmin, spec.Tmax)
                : pureSaturationInWindow(thermo, *sole, false, T, spec.Pmin, spec.Pmax);
            if (!sat)
                refuse(pair, std::string("the pure component '")
                    + thermo.comp(*sole).name() + "' has no saturation "
                    + (inT ? "temperature at P = " + num(P) + " Pa"
                           : "pressure at T = " + num(T) + " K")
                    + " inside the window (above its critical point, a Henry"
                    " solute, or a K that does not cross 1): a vapour"
                    " fraction cannot be specified where no two phases"
                    " coexist.");
            (inT ? T : P) = *sat;
            answer = pureOnCurve(z, beta);
            haveAnswer = true;
            st.onSaturationPlateau = (beta > 0.0 && beta < 1.0);
            st.route = std::string("pure component on its saturation curve: ")
                     + (inT ? "Tsat(P)" : "Psat(T)") + " from ln K = 0, the"
                       " vapour fraction declared";
        }
        else
        {
            //  The unknown: T (PVF) or u = ln P (TVF), each made INCREASING.
            auto stateAt = [&](scalar x) -> FlashSolution
            {
                return inT ? srch.flashAt(x, P) : srch.flashAt(T, std::exp(x));
            };
            const scalar xmin = inT ? spec.Tmin : std::log(spec.Pmin);
            const scalar xmax = inT ? spec.Tmax : std::log(spec.Pmax);
            scalar seed = std::isfinite(spec.seed)
                ? (inT ? spec.seed : std::log(spec.seed))
                : (inT ? defaultTseed(thermo, z)
                       : std::log(defaultPseed(thermo, z, T)));
            seed = std::clamp(seed, xmin, xmax);
            const scalar step = inT ? 10.0 : 0.5;
            const bool boundary = (beta <= 0.0 || beta >= 1.0);

            //  Increasing residual: V/F rises with T and falls with P.
            auto g = [&](scalar x) -> scalar
            {
                const scalar v = vapourFractionOf(stateAt(x));
                if (!boundary) return inT ? (v - beta) : (beta - v);
                //  The edge of the band AS THE FLASH DRAWS IT: +1 on the side
                //  where the boundary phase has appeared, -1 on the other.
                const bool past = (beta <= 0.0) ? (inT ? v > 0.0 : v <= 0.0)
                                                : (inT ? v >= 1.0 : v < 1.0);
                return past ? 1.0 : -1.0;
            };
            rawInitial = g(seed);
            const Bracket b = bracketIncreasing(g, seed, step, xmin, xmax);
            if (!b.found)
                refuse(pair, "no state with vapour fraction " + num(beta)
                    + " at " + (inT ? "P = " + num(P) + " Pa" : "T = " + num(T) + " K")
                    + " inside the window " + (inT
                        ? "[" + num(spec.Tmin) + ", " + num(spec.Tmax) + "] K"
                        : "[" + num(spec.Pmin) + ", " + num(spec.Pmax) + "] Pa")
                    + ": the two-phase band is not crossed there.");
            if (!boundary)
            {
                const scalar x0 = (b.fhi - b.flo != 0.0)
                    ? b.lo + (b.hi - b.lo) * (-b.flo) / (b.fhi - b.flo) : b.lo;
                auto dg = [&](scalar x)
                {
                    const scalar h = inT ? std::max(1.0e-5, 1.0e-7 * x) : 1.0e-7;
                    //  one-sided near a bound: the package refuses beyond its domain
                    if (x + h > xmax) return (g(x) - g(x - h)) / h;
                    if (x - h < xmin) return (g(x + h) - g(x)) / h;
                    return (g(x + h) - g(x - h)) / (2.0 * h);
                };
                solver::NROptions o;
                o.tolerance = ctl.tolerance; o.maxIter = ctl.maxIter;
                o.lower = b.lo; o.upper = b.hi; o.bracket = true;
                o.monotoneIncreasing = true;
                o.onIter = [&](const solver::NRTrace& tr)
                { trace(tr.iteration, inT ? tr.x : std::exp(tr.x), tr.f); };
                const auto r = solver::newton1D(g, dg, x0, o);
                (inT ? T : P) = inT ? r.x : std::exp(r.x);
                iterations = r.iterations;
                st.route = std::string("bracketed Newton on the flash's vapour"
                           " fraction in ") + (inT ? "T" : "ln P");
            }
            else
            {
                //  Bisection on the flash's own split predicate.  The residual
                //  handed to the verdict is the RELATIVE bracket width.
                scalar lo = b.lo, hi = b.hi;
                int k = 0;
                const scalar relTarget = (pair == SpecPair::PVF)
                    ? 1.0e-12 : 1.0e-12;
                for (; k < ctl.maxIter; ++k)
                {
                    const scalar width = inT ? (hi - lo) / std::fabs(hi) : (hi - lo);
                    trace(k, inT ? 0.5 * (lo + hi) : std::exp(0.5 * (lo + hi)), width);
                    if (width <= std::min(relTarget, ctl.tolerance * 10.0)) break;
                    const scalar mid = 0.5 * (lo + hi);
                    if (g(mid) > 0.0) hi = mid; else lo = mid;
                }
                iterations = k;
                //  The phases: from the side on which the boundary phase
                //  exists (the incipient vapour of a bubble point, the
                //  incipient liquid of a dew point); the vapour fraction is
                //  the specification's.
                const bool splitIsHi = (beta <= 0.0) ? inT : !inT;
                const scalar xs = splitIsHi ? hi : lo;
                FlashSolution fs = stateAt(xs);
                fs.V_over_F = beta;
                if (beta <= 0.0) fs.x = z; else fs.y = z;
                fs.regime = (beta <= 0.0) ? "bubble point (the edge of the"
                    " flash's two-phase band)" : "dew point (the edge of the"
                    " flash's two-phase band)";
                const scalar mid = 0.5 * (lo + hi);
                (inT ? T : P) = inT ? mid : std::exp(mid);
                answer = fs;
                haveAnswer = true;
                st.route = std::string("bisection in ") + (inT ? "T" : "ln P")
                         + " on the flash's split predicate ("
                         + (beta <= 0.0 ? "bubble" : "dew") + " point)";
                //  The verdict below is taken on the width, as a residual.
                const scalar width = inT ? (hi - lo) / std::fabs(hi) : (hi - lo);
                walk.close();
                st.phases = answer;
                st.T = T; st.P = P; st.vaporFraction = beta;
                st.H = hOfState(answer, T, P, z, thermo);
                if (needS) st.S = optionalS([&] { return sOfState(answer, T, P, z, thermo); });
                st.flashes = srch.flashes;
                solver::ConvergenceControls cw = ctl;
                cw.tolerance = std::max(ctl.tolerance, relTarget);
                st.report = verdict(cw, 1.0, width, 0.0, iterations);
                st.report.criterion = "bracket width (relative) on the flash's"
                    " split predicate: " + st.report.criterion;
                if (!st.report.converged)
                    refuse(pair, "the bisection on the band edge did not close"
                        " within maxIter " + std::to_string(ctl.maxIter)
                        + " (relative width " + num(width) + ").");
                if (!srch.discarded.empty()) st.notes.push_back(srch.discarded);
                return st;
            }
        }
    }

    walk.close();     // the search is over; what follows is the answer

    // ---- the answer, priced in full -------------------------------------
    if (!haveAnswer && !st.seededRung) answer = srch.flashAt(T, P);
    st.phases = answer;
    st.T = T;
    st.P = P;
    st.vaporFraction = haveAnswer ? answer.V_over_F : vapourFractionOf(answer);
    if (haveAnswer && sole)
    {
        //  A PURE state ON its curve is priced on the saturated legs (the
        //  pinned two-phase reading of PureSaturationPlateau.H), never at
        //  (T, P): on the curve a pure-fluid method answers one side of it,
        //  chosen by the last digits of P, and the latent heat is lost.
        const scalar q = answer.V_over_F;
        const SaturationLegs hl = pureSaturationLegs(T, P, z, thermo);
        st.H = hl.hLiquid + q * hl.latent();
        if (needS)
        {
            st.S = optionalS([&] {
                const SaturationLegs sl = pureSaturationEntropyLegs(T, P, z, thermo);
                return sl.hLiquid + q * sl.latent(); });
        }
    }
    else
    {
        st.H = hOfState(answer, T, P, z, thermo);
        if (needS) st.S = optionalS([&] { return sOfState(answer, T, P, z, thermo); });
    }
    st.flashes = srch.flashes;
    if (pair == SpecPair::PH) statFlashesPH += srch.flashes;

    const scalar phi = (pair == SpecPair::PH) ? st.H
                     : (pair == SpecPair::PS) ? st.S
                     : st.vaporFraction;
    solver::ConvergenceControls ctlAns = ctl;
    if (stallAccepted >= 0.0)       // the slope-explained residual at the T floor
        ctlAns.tolerance = std::max(ctl.tolerance, stallAccepted * (1.0 + 1.0e-6));
    st.report = verdict(ctlAns, rawInitial, phi, target, iterations);
    if (!st.report.converged)
    {
        //  C1013: a vapour beside two liquids of two components has one
        //  temperature at one pressure, and the enthalpy jumps across it.
        const std::string line = threePhaseLineSentence(thermo, z, T, P);
        refuse(pair, "the search did not meet its tolerance: residual "
            + num(st.report.rawFinal) + " against " + num(ctl.tolerance)
            + " after " + std::to_string(iterations) + " iteration(s) ("
            + st.report.criterion + ").  The state found is NOT published."
            + (line.empty() ? std::string() : "  Why: " + line + "."));
    }
    if (!stallNote.empty())
        AdvisoryLog::instance().add("solver",
            stallAccepted >= 0.0 ? "warning" : "info",
            "specifiedFlash bubble-point stall", stallNote);
    if (!srch.discarded.empty()) st.notes.push_back(srch.discarded);
    return st;
}

} // namespace flashState
} // namespace Choupo
