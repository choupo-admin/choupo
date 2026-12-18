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


#include "thermo/solidEquilibrium/FreezeEquilibrium.H"
#include "thermo/solidEquilibrium/SolidEquilibriumService.H"
#include "thermo/vaporPressure/VaporPressureModel.H"

#include <algorithm>
#include <cmath>
#include <functional>
#include <iomanip>
#include <map>
#include <sstream>
#include <string>
#include <vector>
#include <stdexcept>

namespace Choupo {

namespace {

//  Brent's method (Brent 1973, ch. 4) on a bracketed root, x = ln W.
double brent(const std::function<double(double)>& f, double a, double b,
             double fa, double fb, double tol, int& evals)
{
    double c = a, fc = fa, d = b - a, e = d;
    for (int it = 0; it < 200; ++it)
    {
        if ((fb > 0.0) == (fc > 0.0)) { c = a; fc = fa; d = b - a; e = d; }
        if (std::fabs(fc) < std::fabs(fb))
        { a = b; b = c; c = a; fa = fb; fb = fc; fc = fa; }
        const double tol1 = 2.0 * 1e-16 * std::fabs(b) + 0.5 * tol;
        const double xm = 0.5 * (c - b);
        if (std::fabs(xm) <= tol1 || fb == 0.0) return b;
        if (std::fabs(e) >= tol1 && std::fabs(fa) > std::fabs(fb))
        {
            double p, q, r;
            const double s = fb / fa;
            if (a == c) { p = 2.0 * xm * s; q = 1.0 - s; }
            else
            {
                q = fa / fc; r = fb / fc;
                p = s * (2.0 * xm * q * (q - r) - (b - a) * (r - 1.0));
                q = (q - 1.0) * (r - 1.0) * (s - 1.0);
            }
            if (p > 0.0) q = -q;
            p = std::fabs(p);
            if (2.0 * p < std::min(3.0 * xm * q - std::fabs(tol1 * q),
                                   std::fabs(e * q)))
            { e = d; d = p / q; }
            else { d = xm; e = d; }
        }
        else { d = xm; e = d; }
        a = b; fa = fb;
        b += (std::fabs(d) > tol1) ? d : (xm > 0.0 ? tol1 : -tol1);
        fb = f(b); ++evals;
    }
    throw std::runtime_error("freezePath: Brent did not converge in 200"
                             " iterations on ln W.");
}

} // namespace

namespace
{
std::size_t waterIndex(const std::vector<std::string>& names)
{
    const auto it = std::find(names.begin(), names.end(), "water");
    if (it == names.end())
        throw std::runtime_error("IceLawProvider: no component named"
                                 " 'water' in the caller's list.");
    return static_cast<std::size_t>(it - names.begin());
}
} // namespace

IceLawProvider::IceLawProvider
(
    const std::vector<std::string>& names,
    const std::vector<Component>& comps
)
:
    comps_(comps),
    iw_(waterIndex(names)),
    ice_(Dictionary::fromString(
        "name ice; mode crystallizing; component water;", "freezePath.op"),
        names, comps),
    Mw_(comps[iw_].MW() / 1000.0)
{}

double IceLawProvider::lnAwIce(double T, double P) const
{
    sVector x(comps_.size(), 0.0);
    x[iw_] = 1.0;
    return std::log(ice_.fEffective(T, P, x)[0 + iw_]
                    / comps_[iw_].vp().Psat_Pa(T));
}

FreezeEquilibrium::FreezeEquilibrium
(
    const electrolyte::SpeciationSolver& solver,
    const electrolyte::SpeciationInput& base,
    const std::vector<std::string>& admitted,
    const std::map<std::string, double>& nuW,
    const IceLawProvider& ice, std::string who, double W0
)
:
    solver_(solver), base_(base), admitted_(admitted), nuW_(nuW), ice_(ice),
    who_(std::move(who)), W0_(W0)
{}

FreezeState FreezeEquilibrium::inner
(
    const std::map<SpeciesId, double>& N, double W, double T
) const
{
    FreezeState out;
    electrolyte::SpeciationInput in = base_;
    in.T = T;
    in.announceClosure = false;
    for (auto& kv : in.totals) kv.second = N.at(kv.first) / W;
    if (admitted_.empty())
        out.res = solver_.solve(in, 0);
    else
    {
        in.sinksFor = admitted_;
        solidEq::SolidEquilibriumService::Outcome oc;
        try
        {
            oc = solidEq::SolidEquilibriumService::equilibrateMinerals(
                solver_, in, admitted_, 0,
                solidEq::SolidEquilibriumService::Route::coupled, false);
        }
        catch (const std::exception& e)
        {
            std::ostringstream at;
            at << std::setprecision(12) << "W = " << W << " kg, T = " << T
               << " K";
            throw std::runtime_error(std::string(e.what())
                + " [freezePath inner solve at " + at.str() + "]");
        }
        out.res = oc.aqueous;
        out.formed = oc.formed;
        for (const auto& s : oc.aqueous.sinks)
            if (!sinkNu_.count(s.mineral)) sinkNu_[s.mineral] = s.masterNu;
        for (const auto& s : oc.sinks)
            if (!sinkNu_.count(s.mineral)) sinkNu_[s.mineral] = s.masterNu;
        for (const auto& [p, n] : out.formed)
            out.hyd += W * ice_.MW_kg_per_mol() * nuW_[p] * n;
    }
    out.lnr = std::log(out.res.aw) - ice_.lnAwIce(T);
    out.W = W;
    return out;
}

FreezeState FreezeEquilibrium::noIce
(
    const std::map<SpeciesId, double>& N, double Wsys, double T
) const
{
    FreezeState x = inner(N, Wsys, T);
    if (x.hyd <= 0.0) return x;
    auto g = [&](double lnW)
    { const double w = std::exp(lnW);
      return w + inner(N, w, T).hyd - Wsys; };
    double hi = std::log(Wsys), fhi = x.hyd;
    double lo = hi, flo = fhi;
    for (int k = 0; k < 60 && flo > 0.0; ++k)
    { hi = lo; fhi = flo; lo += std::log(0.9); flo = g(lo); }
    if (flo > 0.0)
        throw std::runtime_error(who_ + ": no ice-free liquid water"
            " found with the hydrates at T = " + std::to_string(T));
    int ev = 0;
    const double W = std::exp(brent(g, lo, hi, flo, fhi, 1e-13, ev));
    return inner(N, W, T);
}

void FreezeEquilibrium::guardB
(
    const std::map<SpeciesId, double>& N, double W, double T,
    const FreezeState& at
) const
{
    bool anyHydrate = false;
    for (const auto& [p, n] : at.formed)
        if (n > 0.0 && nuW_[p] > 0.0) anyHydrate = true;
    if (!anyHydrate) return;
    const double W2 = W * (1.0 - 1.0e-4);
    const FreezeState b = inner(N, W2, T);
    if (!((W + at.hyd) - (W2 + b.hyd) > 0.0))
        throw std::runtime_error(who_ + ": guard (b) at T = "
            + std::to_string(T) + " K: the water held by liquid plus"
            " hydrates, g(W) = W (1 + M_w Sum nu_p n_p), does not rise with"
            " the liquid water W (slope 1 - m_sat/m_hyd <= 0 near a"
            " congruently melting hydrate).  The outer loop on ln W has no"
            " unique answer here; the inner form (water as a component of"
            " the speciation) is the named later item.");
}

double FreezeEquilibrium::iceOnset
(
    const std::map<SpeciesId, double>& N, double Wsys, double Tlo, double Thi
) const
{
    double lo = Tlo, hi = Thi;
    for (int it = 0; it < 60 && hi - lo > 1e-11; ++it)
    {
        const double mid = 0.5 * (lo + hi);
        (noIce(N, Wsys, mid).lnr > 0.0 ? lo : hi) = mid;
    }
    return 0.5 * (lo + hi);
}

double FreezeEquilibrium::invariantT
(
    const std::map<SpeciesId, double>& N, double Ws, double Tlo, double Thi
) const
{
    double tlo = Tlo, thi = Thi;
    for (int it = 0; it < 60 && thi - tlo > 1e-9; ++it)
    {
        const double mid = 0.5 * (tlo + thi);
        (inner(N, Ws, mid).lnr > 0.0 ? tlo : thi) = mid;
    }
    return 0.5 * (tlo + thi);
}

FreezeState FreezeEquilibrium::freezeAt
(
    const std::map<SpeciesId, double>& N, double Wsys, double T, double Tlast,
    double Wseed, const std::function<void(const FreezeState&)>& afterIceFree
) const
{
    FreezeState sol = noIce(N, Wsys, T);
    double W = sol.W;
    guardB(N, W, T, sol);
    sol.iceNow = sol.lnr > 0.0;
    if (afterIceFree) afterIceFree(sol);

    if (!sol.iceNow) return sol;

    auto r = [&](double lnW) { return inner(N, std::exp(lnW), T).lnr; };
    //  Seeded from the previous temperature's liquid water.
    double hi = std::log(std::min(W, Wseed));
    double fhi = r(hi);
    if (!(fhi > 0.0)) { hi = std::log(W); fhi = sol.lnr; }
    double lo = hi, flo = fhi;
    FreezeState atLo = sol;
    //  The bracket steps DOWN in ln W from the seed.  A step whose
    //  inner solve fails (the active set of the admitted solids
    //  cycling at a concentration far past the root) is halved
    //  from the last good point, never skipped.
    double step = std::log(0.85);
    for (int k = 0; k < 200 && flo > 0.0; ++k)
    {
        hi = lo; fhi = flo;
        for (;;)
        {
            try
            {
                atLo = inner(N, std::exp(hi + step), T);
                break;
            }
            catch (const std::exception& e)
            {
                step *= 0.5;
                if (std::fabs(step) < 1e-6)
                    throw std::runtime_error(who_ + ": at T = "
                        + std::to_string(T) + " K the inner"
                        " speciation fails just below W = "
                        + std::to_string(std::exp(hi)) + " kg while"
                        " a_w is still above ice's: " + e.what());
            }
        }
        lo = hi + step;
        flo = atLo.lnr;
        bool saturated = false;
        for (const auto& [p, nn] : atLo.formed)
            if (nn > 0.0) saturated = true;
        //  Guard (a): a_w flat in W with a solid saturated and
        //  still above ice's -- past the invariant point.
        if (flo > 0.0 && saturated
            && std::fabs(flo - fhi) < 1e-10 * std::max(1.0, std::fabs(flo)))
        {
            atLo.iceNow = true;
            atLo.invariant = true;
            atLo.Te = invariantT(N, std::exp(lo), T, Tlast);
            return atLo;
        }
        if (atLo.res.I > 40.0 || lo < std::log(1e-8 * W0_))
            throw std::runtime_error(who_ + ": at T = "
                + std::to_string(T) + " K no liquid water amount"
                " brings a_w down to ice's before I = "
                + std::to_string(atLo.res.I) + " mol/kg -- past"
                " any meaning of the activity model.");
    }
    int ev = 0;
    W = std::exp(brent(r, lo, hi, flo, fhi, 1e-14, ev));
    FreezeState out = inner(N, W, T);
    guardB(N, W, T, out);
    out.iceNow = true;
    return out;
}

} // namespace Choupo
