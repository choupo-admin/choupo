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

#include "DewPoint.H"
#include "solver/NewtonRaphson.H"
#include "thermo/SaturationCurves.H"
#include "unitOperations/flash/IncipientPhase.H"
#include "unitOperations/flash/SaturationVerdict.H"

#include <cmath>
#include <iomanip>
#include <iostream>
#include <sstream>
#include "thermo/activityCoefficient/ActivityModel.H"

namespace Choupo {

namespace {
//  What a dew point finished by Newton says of itself (C669).
std::string saturationNote(const saturationVerdict::Verdict& v,
                           const std::string& how)
{
    std::ostringstream m;
    m << how << " (max|d ln f| = "
      << std::scientific << std::setprecision(2) << v.residualAsked
      << " there): finished by Newton on ln K and T, "
      << v.newtonIterations << " iteration(s), residual " << v.residual
      << (v.resolutionLimited ? ", ABOVE fugacityTol: the K-function's"
                                " resolution, announced" : "");
    return m.str();
}
} // namespace

//  ---- THE SOLVER, EXTRACTED --------------------------------------------
//
//  Lifted verbatim out of `solve()` so a caller that is not a unit -- the
//  phase-envelope op -- can ask for a dew temperature without carrying a
//  second copy of the residual sum(y_i/K_i) = 1.  Two homes for one equation
//  is the arity sin, and this one would drift invisibly: both copies would
//  converge, to slightly different curves, and nothing would say which.
//
//  The unit keeps its console tracing and calls this for the arithmetic; the
//  numbers must not move, which is what the dew goldens check.
DewPoint::Result DewPoint::compute(const ThermoPackage& thermo,
                                   const sVector&       y,
                                   scalar               P,
                                   scalar               T_init,
                                   const OuterTrace&    onOuter,
                                   const solver::NROptions* nroOverride)
{
    Result out;
    const std::size_t n = thermo.n();
    sVector x = y;                       // initial liquid-composition guess

    scalar T0 = T_init;
    if (T0 <= 0.0)
    {
        T0 = 0.0;
        for (std::size_t i = 0; i < n; ++i)
            T0 += y[i] * (thermo.comp(i).Tb() > 0 ? thermo.comp(i).Tb() : 350.0);
    }

    //  A phiPhi package carries an `ideal` activity PLACEHOLDER (it is unused
    //  in the phi-phi K), so the name says nothing about the liquid: the
    //  liquid is an EoS root and its fugacity depends on its composition.
    //  Reading the placeholder as "ideal" made ONE outer pass and left the
    //  incipient liquid at x = y, where the cubic has a single root and the
    //  dew equation holds trivially (EX-05: 209.6 K at 5 bar for a lean gas
    //  whose dew point is 235.8 K).  The liquid's composition is therefore
    //  iterated AT EVERY T of the search, from Wilson's seed, which places it
    //  on the other side of the surface.
    if (thermo.hasEos() && thermo.vleWorld() == "phiPhi")
    {
        sVector xLast = y;
        bool    settled = true;
        auto f = [&](scalar T)
        {
            const auto r = incipientPhase::liquid(thermo, T, P, y,
                                                  saturationOnEnvelope::wilsonSeed(thermo, T, P));
            if (!r.trial.empty()) xLast = r.trial;
            settled = r.converged;
            if (!std::isfinite(r.S)) return 1.0e6;
            return r.S - 1.0;
        };
        auto df = [&](scalar T)
        {
            const scalar dT = 1.0e-3;
            return (f(T + dT) - f(T - dT)) / (2.0 * dT);
        };
        solver::NROptions nro;
        nro.tolerance          = 1.0e-8;
        nro.maxIter            = 60;
        nro.lower              = 200.0;
        nro.upper              = 700.0;
        nro.bracket            = true;
        nro.monotoneIncreasing = false;
        nro.maxStep            = 25.0;
        if (nroOverride) nro = *nroOverride;
        //  ONE LOWER BRACKET FOR EVERY CALLER (DP-03): a phi-phi dew point of a
        //  light gas lies below 200 K, and the unit's own 200 K floor made
        //  "no dew point" out of a temperature the envelope op drew.  The
        //  gamma-phi path keeps its 200 K bracket.
        nro.lower = std::min(nro.lower, 100.0);
        auto r = solver::newton1D(f, df, T0, nro);
        out.T = r.x;
        out.newtonIterations = r.iterations;
        out.outerIterations  = 1;
        f(out.T);                                 // leaves xLast at the answer
        out.x = xLast;
        out.converged = r.converged;
        //  C669: THE VERDICT IS THE RESIDUAL OF THE DEW EQUATIONS at the
        //  state that would be published (unitOperations/flash/
        //  SaturationVerdict.H), not the incipient liquid's last step.  The
        //  search above only asks; an unmet residual is finished by Newton on
        //  (ln K, ln T), and a point it cannot certify is refused by name.
        saturationVerdict::Verdict verdict;
        scalar Pw = P;
        std::string how;
        if (out.converged)
        {
            verdict = saturationVerdict::certify(
                thermo, saturationVerdict::Incipient::liquid,
                saturationVerdict::Unknown::temperature, y, out.T, Pw, out.x);
            out.newtonIterations += verdict.newtonIterations;
            if (verdict.newtonIterations > 0 && verdict.accepted())
                how = "the small step was NOT the solution";
        }
        (void)settled;      // the step's own flag is no longer the verdict
        scalar d2 = 0.0;
        for (std::size_t i = 0; i < n; ++i)
            d2 += (out.x[i] - y[i]) * (out.x[i] - y[i]);
        out.compDelta = std::sqrt(d2);
        const sVector K = thermo.Kvec(out.T, P, out.x, y);
        //  x = y is a dew point only where the cubic has TWO roots at that
        //  composition (a pure fluid below its critical point, an azeotrope);
        //  where the roots coincide the liquid IS the vapour and K = 1 is the
        //  trivial solution, pure components included.
        if (out.converged && out.compDelta <= 1.0e-6
            && coincidentEosRoots(thermo, out.T, P, y))
        {
            out.converged = false;
            out.note = "the incipient liquid equals the vapour and the cubic's"
                       " two roots coincide: the trivial root, not a dew point"
                       " (a supercritical or one-root state)";
        }
        else if (out.converged && trivialSaturationRoot(thermo, out.T, P, y, K))
        {
            out.converged = false;
            out.note = "every K = 1 on one cubic root: the trivial root, not a"
                       " dew point";
        }
        else if (out.converged && !verdict.accepted())
        {
            out.converged = false;
            out.note = verdict.refusal();
        }
        else if (out.converged && !how.empty())
            out.note = saturationNote(verdict, how);

        //  C682 S2: THE FAST PATH WAS REFUSED; THE POINT IS READ ON THE PHASE
        //  ENVELOPE of the vapour's composition (saturationOnEnvelope,
        //  BubblePoint.H).  Between the critical pressure and the
        //  cricondenbar a vapour has TWO dew temperatures: both are returned,
        //  the higher one published as the dew temperature.
        int present = 0;
        for (scalar v : y) if (v > 0.0) ++present;
        if (!out.converged && present >= 2)
        {
            const std::string fast = out.note.empty()
                ? "the temperature search did not converge" : out.note;
            const auto found = saturationOnEnvelope::locate(thermo, y,
                saturationLine::Kind::dew, saturationLine::Target::pressure, P);
            out.roots = found.roots;
            if (!found.asked.empty())
            {
                const auto& root = found.roots[saturationOnEnvelope::primary(
                    found, saturationLine::Target::pressure, 0.0)];
                out.T = root.T;
                out.x = root.incipient;
                d2 = 0.0;
                for (std::size_t i = 0; i < n; ++i)
                    d2 += (out.x[i] - y[i]) * (out.x[i] - y[i]);
                out.compDelta  = std::sqrt(d2);
                out.converged  = true;
                out.onEnvelope = true;
                out.note = "fast path refused (" + fast + "); the point was"
                           " located on the traced phase envelope ("
                         + found.envelope + "): "
                         + saturationOnEnvelope::describe(found,
                               saturationLine::Target::pressure);
            }
            else
                out.note = "fast path refused (" + fast + "); "
                         + (found.envelope.empty() ? std::string()
                                : "the phase envelope was traced (" + found.envelope + "): ")
                         + found.refusal;
        }
        if (onOuter) onOuter(0, out.T, out.compDelta);
        return out;
    }

    const bool isIdeal = (thermo.activity().modelName() == "ideal");
    const scalar compTol  = 1.0e-6;
    const int    maxOuter = isIdeal ? 1 : 30;

    scalar Tdew = T0;
    int    outerIt = 0;

    //  ACCELERATION OF THE OUTER LOOP (announced in `out.note`).  The
    //  successive substitution x <- y/K converges LINEARLY, at the rate of the
    //  dominant eigenvalue of the map; where the liquid is strongly non-ideal
    //  that rate is near one (acetone + water on UNIFAC, y_acetone = 0.8,
    //  1 atm: lambda = 0.82, |dx| 3e-4 after the 30-pass budget, so the dew
    //  point of a perfectly ordinary vapour was reported "not converged").
    //  The dominant-eigenvalue step (Crowe & Nishio 1975; Michelsen &
    //  Mollerup 2007, section 12.2) extrapolates the geometric tail when two
    //  successive corrections are parallel.  It never replaces the
    //  convergence test: the loop ends only on |dx| < compTol.
    sVector dPrev;
    int     sinceAccel = 0;
    int     nAccel     = 0;

    for (outerIt = 0; outerIt < maxOuter; ++outerIt)
    {
        auto f = [&](scalar T)
        {
            auto K = thermo.Kvec(T, P, x, y);
            scalar s = 0.0;
            //  An absent component is not a term (C35, the flash's rule): a
            //  zero nonvolatile (K = 0) is 0/0 = NaN here.
            for (std::size_t i = 0; i < n; ++i) if (y[i] != 0.0) s += y[i] / K[i];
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
        nro.lower              = 200.0;
        nro.upper              = 700.0;
        nro.bracket            = true;
        nro.monotoneIncreasing = false;   // sum y_i / K_i decreases with T
        nro.maxStep            = 25.0;
        if (nroOverride) nro = *nroOverride;

        auto r = solver::newton1D(f, df, Tdew, nro);
        Tdew = r.x;
        out.newtonIterations += r.iterations;
        out.converged = r.converged;

        auto K = thermo.Kvec(Tdew, P, x, y);
        sVector xNew(n);
        scalar xsum = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            xNew[i] = (y[i] == 0.0) ? 0.0 : y[i] / K[i];
            xsum += xNew[i];
        }
        for (auto& v : xNew) v /= xsum;

        scalar dsum = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        {
            scalar d = xNew[i] - x[i];
            dsum += d*d;
        }
        out.compDelta = std::sqrt(dsum);
        if (onOuter) onOuter(outerIt, Tdew, out.compDelta);
        sVector dCur(n);
        for (std::size_t i = 0; i < n; ++i) dCur[i] = xNew[i] - x[i];
        x = xNew;
        if (out.compDelta < compTol) break;
        if (!isIdeal && !dPrev.empty() && ++sinceAccel >= 3)
        {
            scalar dd = 0.0, dp = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                dd += dCur[i] * dPrev[i];
                dp += dPrev[i] * dPrev[i];
            }
            const scalar lam = (dp > 0.0) ? dd / dp : 0.0;
            if (lam > 0.3 && lam < 0.97)
            {
                sVector xa(n);
                scalar  sum = 0.0;
                bool    ok  = true;
                for (std::size_t i = 0; i < n; ++i)
                {
                    xa[i] = x[i] + dCur[i] * lam / (1.0 - lam);
                    if (y[i] == 0.0) xa[i] = 0.0;
                    else if (!(xa[i] > 0.0)) ok = false;
                    sum += xa[i];
                }
                if (ok && sum > 0.0)
                {
                    for (auto& v : xa) v /= sum;
                    x = xa;
                    ++nAccel;
                    sinceAccel = 0;
                    dPrev.clear();
                    continue;
                }
            }
        }
        dPrev = dCur;
    }
    if (nAccel > 0)
        out.note = "outer loop on the liquid composition accelerated by the"
                   " dominant-eigenvalue step " + std::to_string(nAccel)
                   + " time(s) (linear rate near 1)";
    out.T = Tdew;
    out.x = x;
    out.outerIterations = outerIt + 1;
    //  The outer loop on x is part of the answer: an exhausted one leaves a
    //  dew T for a liquid composition that is not the incipient liquid, and
    //  the last Newton's verdict says nothing about that (the flash's rule,
    //  DEV.md 4c C131).  And a trivial root (every present K = 1) is not a
    //  dew point at all (thermo/SaturationCurves.H, trivialSaturationRoot).
    //  C669: "the incipient liquid" is judged by the residual of the dew
    //  equations at (Tdew, x), not by the step |dx|2 < compTol, which only
    //  ends the substitution (SaturationVerdict.H).  A slow substitution
    //  (rate lambda: distance to the fixed point |dx| lambda/(1 - lambda))
    //  or a spent budget is finished by Newton on (ln K, ln T).
    if (out.converged)
    {
        scalar Pw = P;
        const auto verdict = saturationVerdict::certify(
            thermo, saturationVerdict::Incipient::liquid,
            saturationVerdict::Unknown::temperature, y, out.T, Pw, out.x);
        out.newtonIterations += verdict.newtonIterations;
        Tdew = out.T;  x = out.x;
        if (!verdict.accepted())
        {
            out.converged = false;
            out.note = verdict.refusal();
        }
        else if (verdict.newtonIterations > 0)
            out.note = (out.note.empty() ? "" : out.note + "; ")
                     + saturationNote(verdict, "the small step was NOT the solution");
    }
    if (out.converged
        && trivialSaturationRoot(thermo, Tdew, P, y, thermo.Kvec(Tdew, P, x, y)))
        out.converged = false;
    return out;
}

//  ---- THE DEW PRESSURE (C682 S2) ----------------------------------------
//  Read on the traced phase envelope of y.  No blind search in P exists for
//  it, on purpose: between the critical temperature and the cricondentherm a
//  vapour has two dew pressures (retrograde condensation between them), and
//  only the line knows how many there are.
DewPoint::PressureResult DewPoint::pressure(const ThermoPackage& thermo,
                                            const sVector&       y,
                                            scalar               T,
                                            scalar               P_hint)
{
    PressureResult out;
    out.x.assign(thermo.n(), 0.0);
    if (!(thermo.hasEos() && thermo.vleWorld() == "phiPhi"))
    {
        out.note = "the dew pressure is read on the traced phase envelope, which"
                   " needs one equation of state for both phases (formulation"
                   " phiPhi); this package is not one";
        return out;
    }
    const auto found = saturationOnEnvelope::locate(thermo, y,
        saturationLine::Kind::dew, saturationLine::Target::temperature, T);
    out.roots = found.roots;
    if (found.asked.empty())
    {
        out.note = (found.envelope.empty() ? std::string()
                        : "the phase envelope was traced (" + found.envelope + "): ")
                 + found.refusal;
        return out;
    }
    const auto& root = found.roots[saturationOnEnvelope::primary(
        found, saturationLine::Target::temperature, P_hint)];
    out.P = root.P;
    out.x = root.incipient;
    out.converged = true;
    out.note = "the point was located on the traced phase envelope ("
             + found.envelope + "): "
             + saturationOnEnvelope::describe(found,
                   saturationLine::Target::temperature);
    return out;
}

int DewPoint::solve(const DictPtr& dict,
                    const ThermoPackage& thermo,
                    int verbosity)
{
    auto operDict = dict->subDict("operation");
    auto compDict = dict->subDict("composition");

    //  `operation { T ...; }` in place of `P`: the DEW PRESSURE at that
    //  temperature (C682 S2), read on the phase envelope.
    if (!operDict->found("P") && operDict->found("T"))
    {
        const scalar T = operDict->lookupScalar("T", Dims::temperature);
        const std::size_t n = thermo.n();
        sVector y(n, 0.0);
        scalar ysum = 0.0;
        for (const auto& key : compDict->keys())
        {
            y[thermo.indexOf(key)] = compDict->lookupScalar(key);
            ysum += compDict->lookupScalar(key);
        }
        if (std::abs(ysum - 1.0) > 1.0e-6)
        {
            std::cerr << "Warning: vapour composition sums to " << ysum
                      << "; normalising.\n";
            for (auto& v : y) v /= ysum;
        }
        std::cout << "Vapour composition (y):\n";
        for (std::size_t i = 0; i < n; ++i)
            std::cout << "  " << thermo.comp(i).name() << "  = " << y[i] << "\n";
        std::cout << "Temperature: " << T << " K  (dew PRESSURE asked)\n\n";
        const auto res = pressure(thermo, y, T);
        std::cout << "  [dewT] " << (res.converged ? "" : "NO dew pressure: ")
                  << res.note << ".\n";
        if (!res.roots.empty())
        {
            std::cout << "  [dewT] crossings of " << std::defaultfloat << T
                      << " K on the traced phase envelope:\n";
            for (const auto& root : res.roots)
            {
                std::cout << "      " << std::left << std::setw(7)
                          << saturationOnEnvelope::kindName(root.kind) << std::right
                          << std::fixed << std::setprecision(4) << root.P * 1.0e-5
                          << " bar   incipient:";
                for (std::size_t i = 0; i < n; ++i)
                    std::cout << "  " << thermo.comp(i).name() << " "
                              << std::setprecision(6) << root.incipient[i];
                std::cout << "\n";
            }
        }
        kpis_.clear();
        kpis_["T"]         = T;
        kpis_["converged"] = res.converged ? 1.0 : 0.0;
        kpis_["P_dew"]     = res.P;
        kpis_["envelopeCrossings"] = static_cast<scalar>(res.roots.size());
        //  two dew pressures (retrograde): each is published, in line order
        int nDew = 0, k = 0;
        for (const auto& root : res.roots)
            if (root.kind == saturationLine::Kind::dew) ++nDew;
        for (const auto& root : res.roots)
            if (nDew > 1 && root.kind == saturationLine::Kind::dew)
                kpis_["P_dew_" + std::to_string(++k)] = root.P;
        for (std::size_t i = 0; i < n; ++i)
            kpis_["x_" + thermo.comp(i).name()] = res.x[i];
        std::cout << "\n=========================  Dew-P Result  ===========================\n"
                  << "  P_dew:         " << std::fixed << std::setprecision(4)
                  << res.P * 1.0e-5 << "  bar\n"
                  << "  Converged:     " << (res.converged ? "yes" : "NO") << "\n"
                  << "===================================================================\n\n"
                  << std::defaultfloat << std::setprecision(6);
        return res.converged ? 0 : 1;
    }

    const scalar P     = operDict->lookupScalar("P", Dims::pressure);
    const scalar Tinit = operDict->lookupScalarOrDefault("Tinit", 0.0,
                                                          Dims::temperature);

    const std::size_t n = thermo.n();
    sVector y(n, 0.0);
    scalar ysum = 0.0;
    for (const auto& key : compDict->keys())
    {
        std::size_t i = thermo.indexOf(key);
        y[i] = compDict->lookupScalar(key);
        ysum += y[i];
    }
    if (std::abs(ysum - 1.0) > 1.0e-6)
    {
        std::cerr << "Warning: vapour composition sums to " << ysum
                  << "; normalising.\n";
        for (auto& v : y) v /= ysum;
    }

    sVector x = y;     // initial liquid-composition guess

    scalar T0 = Tinit;
    if (T0 <= 0.0)
    {
        T0 = 0.0;
        for (std::size_t i = 0; i < n; ++i)
            T0 += y[i] * (thermo.comp(i).Tb() > 0 ? thermo.comp(i).Tb() : 350.0);
    }

    std::cout << "Vapour composition (y):\n";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << "  " << thermo.comp(i).name() << "  = " << y[i] << "\n";
    std::cout << "Pressure: " << (P * 1.0e-5) << " bar\n"
              << "Initial T guess: " << T0 << " K\n\n";

    //  `isIdeal` still decides the console trace; the tolerance and the outer
    //  cap now live with the loop, in `compute`, where they are used.  Keeping
    //  dead copies here would be two homes for a convergence control -- the
    //  kind that goes stale without a symptom, because the live one still
    //  works.
    const bool isIdeal = (thermo.activity().modelName() == "ideal");

    scalar Tdew = T0;
    int    outerIt = 0;
    scalar compDelta = 0.0;
    bool   converged = false;
    int    totalNewtonIter = 0;
    (void)compDelta;    // reported below out of `res`, kept for the printout

    if (verbosity >= 3 && !isIdeal)
        std::cout << "Outer loop on liquid composition (γ depends on x):\n"
                  << "   it       Tdew         |Δx|2\n"
                  << "  ----  -----------  -----------\n";

    //  ONE HOME FOR THE ARITHMETIC.  The loop lives in `compute`; this unit
    //  supplies the console trace and the residual history through the hook,
    //  so the equation exists once.  Before this the phase-envelope op would
    //  have needed its own copy of sum(y_i/K_i) = 1 -- two homes that both
    //  converge, to slightly different curves, with nothing to say which.
    solver::NROptions nroTraced;
    nroTraced.tolerance          = 1.0e-8;
    nroTraced.maxIter            = 60;
    nroTraced.lower              = 200.0;
    nroTraced.upper              = 700.0;
    nroTraced.bracket            = true;
    nroTraced.monotoneIncreasing = false;
    nroTraced.maxStep            = 25.0;
    if (verbosity >= 4 || (verbosity >= 3 && isIdeal))
    {
        std::cout << "Dew-T Newton-Raphson:\n"
                  << "   it       T [K]        f(T)         df/dT          \u0394T\n"
                  << "  ----  -----------  -------------  -------------  -------------\n";
        nroTraced.onIter = [&](const solver::NRTrace& tr)
        {
            std::cout << "  " << std::setw(4) << tr.iteration
                      << "  " << std::fixed << std::setprecision(4)
                      << std::setw(11) << tr.x
                      << "  " << std::scientific << std::setprecision(5)
                      << std::setw(13) << tr.f
                      << "  " << std::setw(13) << tr.dfdx
                      << "  " << std::setw(13) << tr.dx << "\n";
        };
    }

    auto res = compute(thermo, y, P, T0,
        [&](int it, scalar T, scalar d)
        {
            recordResidual(d);
            if (verbosity >= 3 && !isIdeal)
                std::cout << "  " << std::setw(4) << it
                          << "  " << std::fixed << std::setprecision(4)
                          << std::setw(11) << T
                          << "  " << std::scientific << std::setprecision(3)
                          << std::setw(11) << d << "\n";
        },
        &nroTraced);

    Tdew            = res.T;
    x               = res.x;
    converged       = res.converged;
    compDelta       = res.compDelta;
    outerIt         = res.outerIterations - 1;
    totalNewtonIter = res.newtonIterations;

    auto K = thermo.Kvec(Tdew, P, x, y);
    if (!converged && trivialSaturationRoot(thermo, Tdew, P, y, K))
        std::cout << "  [dewT] the root found is TRIVIAL: every present K = 1"
                     " at T = " << std::fixed << std::setprecision(4) << Tdew
                  << " K, so the liquid was priced as the vapour itself (one"
                     " root of the cubic for both phases).  It is not a dew"
                     " point and is reported as NOT converged.\n";
    if (!converged && !res.note.empty())
        std::cout << "  [dewT] NOT converged: " << res.note << ".\n";
    else if (converged && !res.note.empty())
        std::cout << "  [dewT] " << res.note << ".\n";
    if (res.onEnvelope || !res.roots.empty())
    {
        std::cout << "  [dewT] crossings of " << std::defaultfloat << (P * 1.0e-5)
                  << " bar on the traced phase envelope:\n";
        for (const auto& root : res.roots)
        {
            std::cout << "      " << std::left << std::setw(7)
                      << saturationOnEnvelope::kindName(root.kind) << std::right
                      << std::fixed << std::setprecision(4) << root.T << " K   incipient:";
            for (std::size_t i = 0; i < n; ++i)
                std::cout << "  " << thermo.comp(i).name() << " "
                          << std::setprecision(6) << root.incipient[i];
            std::cout << "\n";
        }
        std::cout << std::defaultfloat << std::setprecision(6);
    }
    //  KPIs (C682 S2): the dew unit publishes its answer like the bubble unit.
    kpis_.clear();
    kpis_["T_dew"]     = Tdew;
    kpis_["P"]         = P;
    kpis_["converged"] = converged ? 1.0 : 0.0;
    if (res.onEnvelope)
    {
        kpis_["onEnvelope"] = 1.0;
        kpis_["envelopeCrossings"] = static_cast<scalar>(res.roots.size());
        //  two dew temperatures (above the critical pressure): each is published
        int nDew = 0, k = 0;
        for (const auto& root : res.roots)
            if (root.kind == saturationLine::Kind::dew) ++nDew;
        for (const auto& root : res.roots)
            if (nDew > 1 && root.kind == saturationLine::Kind::dew)
                kpis_["T_dew_" + std::to_string(++k)] = root.T;
    }
    for (std::size_t i = 0; i < n; ++i)
        kpis_["x_" + thermo.comp(i).name()] = x[i];
    std::cout << "\n=========================  Dew-T Result  ===========================\n"
              << "  T_dew:         " << std::fixed << std::setprecision(4) << Tdew
              << "  K  ( " << (Tdew - 273.15) << " °C )\n"
              << "  Converged:     " << (converged ? "yes" : "NO") << "\n"
              << "  Outer iter.:   " << (outerIt + 1) << "\n"
              << "  Total Newton:  " << totalNewtonIter << "\n\n";

    std::cout << "  Component         y          x          K\n"
              << "  -------------------------------------------------\n";
    for (std::size_t i = 0; i < n; ++i)
        std::cout << "  " << std::left << std::setw(14) << thermo.comp(i).name()
                  << std::right << std::fixed << std::setprecision(6)
                  << "  " << y[i]
                  << "  " << x[i]
                  << std::setprecision(4) << "  " << K[i] << "\n";
    std::cout << "===================================================================\n\n";

    return converged ? 0 : 1;
}

} // namespace Choupo
