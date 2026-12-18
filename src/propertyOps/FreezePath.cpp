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

#include "FreezePath.H"
#include "CasePackage.H"
#include "Speciate.H"
#include "core/Advisory.H"
#include <filesystem>
#include "thermo/Component.H"
#include "thermo/Database.H"
#include "thermo/RecordResolver.H"
#include "thermo/electrolyte/SpeciationSolver.H"
#include "thermo/phase/SolidPhase.H"
#include "thermo/solidEquilibrium/SolidEquilibriumService.H"
#include "thermo/vaporPressure/VaporPressureModel.H"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <fstream>
#include <functional>
#include <iomanip>
#include <iostream>
#include <limits>
#include <map>
#include <sstream>
#include <stdexcept>
#include <vector>

namespace Choupo {

namespace {

using electrolyte::SpeciationInput;
using electrolyte::SpeciationResult;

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

struct Inner
{
    SpeciationResult res;
    std::map<std::string, double> formed;   // mol / kg liquid water
    double hyd = 0.0;                       // kg hydrate water
    double lnr = 0.0;                       // ln a_w - ln a_w,ice
};

struct Row
{
    double T = 0.0, W = 0.0, ice = 0.0, hyd = 0.0, feedW = 0.0;
    double aw = 1.0, awIce = 1.0, lnr = 0.0, I = 0.0, pH = 0.0;
    bool   reportsPH = true;
    double waterRel = 0.0, masterRel = 0.0;
    std::map<std::string, double> solids;   // mol (cumulative) per basis
    std::map<std::string, double> SI;
    std::vector<electrolyte::SpeciesRow> species;
    std::string event;
};

} // namespace

int FreezePath::run(const DictPtr& dict, const ThermoPackage& /*thermo*/,
                    int verbosity)
{
    diag_.clear();
    const auto wall0 = std::chrono::steady_clock::now();
    const std::string who = "freezePath '"
        + dict->lookupWordOrDefault("name", "?") + "'";

    //  -- the activity model and network, exactly as `speciate` reads them
    const propertyOps::AqueousSurface surface =
        propertyOps::aqueousSurfaceOf(authoredV2());
    std::string model = dict->lookupWordOrDefault("activityModel", "");
    if (surface.present && model.empty()) model = surface.model;
    if (model.empty()) model = "davies";
    electrolyte::SpeciationSolver solver(model,
        propertyOps::resolveAqueousSet(dict, authoredV2()),
        propertyOps::resolveAqueousSetReason(dict, authoredV2()));
    solver.applyNetworkScope(dict);

    //  The analysis is the `speciate` grammar, read by its own reader.  That
    //  reader takes `temperature` as the scalar of ONE equilibrium; here it
    //  is the cooling grid, so the block is held aside while the analysis is
    //  read and put back (the same block, read below, so the unread-key
    //  audit sees every key of the op as read).
    if (!dict->found("temperature"))
        throw std::runtime_error(who + ": needs `temperature { from <K>; to"
            " <K>; n <points>; }` -- the cooling grid.");
    const DictPtr tg = dict->subDict("temperature");
    dict->erase("temperature");
    SpeciationInput base = propertyOps::readAnalysis(dict);
    dict->insert("temperature", tg);
    dict->found("temperature");
    const auto admitted = propertyOps::readEquilibrate(dict);
    if (!base.atmosphere.empty())
        throw std::runtime_error(who + ": `atmosphere {}` is not supported on"
            " the freeze path (an open system exchanges gas with the"
            " concentrate; that coupling is not built).");

    std::vector<std::string> suppressed;
    if (dict->found("suppress"))
        suppressed = dict->lookupWordList("suppress");
    for (const auto& s : suppressed)
        if (std::find(admitted.begin(), admitted.end(), s) != admitted.end())
            throw std::runtime_error(who + ": '" + s + "' is both admitted"
                " (equilibrate) and suppressed -- a solid is one or the other.");

    const std::string mode =
        dict->lookupWordOrDefault("crystallization", "equilibrium");
    if (mode != "equilibrium" && mode != "fractional")
        throw std::runtime_error(who + ": crystallization '" + mode
            + "': expected `equilibrium` (every solid stays in contact) or"
            " `fractional` (every solid, ice included, is removed at each"
            " step).");
    const bool fractional = (mode == "fractional");

    const double Tfrom = tg->lookupScalar("from");
    const double Tto   = tg->lookupScalar("to");
    const int    nT    = static_cast<int>(tg->lookupScalar("n"));
    if (nT < 2 || !(Tto < Tfrom))
        throw std::runtime_error(who + ": temperature grid needs n >= 2 and"
            " to < from (the path COOLS).");

    //  -- water and its ice: the SAME SolidPhase the freezingPoint op uses
    std::vector<std::string> names{"water"};
    std::vector<Component> comps;
    //  The CASE's water (case > standards): the package's own record when the
    //  property dictionary lists water, else the resolved catalogue record
    //  with the case overlay -- never a bare read of standards/.
    {
        const std::filesystem::path wp = records::componentBase("water");
        DictPtr wd = Dictionary::fromFile(wp.string());
        wd = Database::applyCaseOverlay("water", wd, wp.string()).dict;
        Component w;
        w.readFromDict(wd);
        comps.push_back(std::move(w));
    }
    SolidPhase ice(Dictionary::fromString(
        "name ice; mode crystallizing; component water;", "freezePath.op"),
        names, comps);
    const Component& water = comps[0];
    const double Mw = water.MW() / 1000.0;              // kg/mol
    auto lnAwIce = [&](double T)
    {
        sVector x(1, 1.0);
        return std::log(ice.fEffective(T, 101325.0, x)[0]
                        / water.vp().Psat_Pa(T));
    };

    for (const auto& s : suppressed)
    {
        bool found = false;
        for (const auto& m : solver.minerals()) if (m.mineral == s) found = true;
        if (!found)
            throw std::runtime_error(who + ": suppressed '" + s + "' is not a"
                " mineral of this network (no solubility constant here: an"
                " identity-only phase is priced only under a Pitzer set that"
                " owns it), so there is nothing to suppress or to report.");
    }

    //  -- each admitted mineral's water of hydration
    std::map<std::string, double> nuW;
    for (const auto& a : admitted)
    {
        bool found = false;
        for (const auto& m : solver.minerals())
            if (m.mineral == a) { nuW[a] = m.nuWater; found = true; }
        if (!found)
            throw std::runtime_error(who + ": admitted mineral '" + a
                + "' is not in this network's mineral list.");
    }

    //  -- the stoichiometry of every dissolved species on the masters, for the
    //     master balance read independently of the solver's own ledger
    std::map<std::string, std::vector<std::pair<std::string, double>>> stoich;
    for (const auto& r : solver.reactions()) stoich[r.species] = r.masters;

    const std::map<SpeciesId, double> feedTotals = base.totals;  // mol/kg
    const double W0 = 1.0;                           // basis: 1 kg feed water

    std::map<std::string, std::vector<std::pair<std::string, double>>> sinkNu;

    //  -- one inner solve at (N [mol], W [kg], T)
    auto inner = [&](const std::map<SpeciesId, double>& N, double W, double T)
    {
        Inner out;
        SpeciationInput in = base;
        in.T = T;
        in.announceClosure = false;
        for (auto& kv : in.totals) kv.second = N.at(kv.first) / W;
        if (admitted.empty())
            out.res = solver.solve(in, 0);
        else
        {
            in.sinksFor = admitted;
            solidEq::SolidEquilibriumService::Outcome oc;
            try
            {
                oc = solidEq::SolidEquilibriumService::equilibrateMinerals(
                    solver, in, admitted, 0,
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
                if (!sinkNu.count(s.mineral)) sinkNu[s.mineral] = s.masterNu;
            for (const auto& s : oc.sinks)
                if (!sinkNu.count(s.mineral)) sinkNu[s.mineral] = s.masterNu;
            for (const auto& [p, n] : out.formed)
                out.hyd += W * Mw * nuW[p] * n;
        }
        out.lnr = std::log(out.res.aw) - lnAwIce(T);
        return out;
    };
    auto anyHydrate = [&](const Inner& x)
    {
        for (const auto& [p, n] : x.formed)
            if (n > 0.0 && nuW[p] > 0.0) return true;
        return false;
    };

    //  Guard (b): g(W) = W + hydrate water must rise with W.
    auto guardB = [&](const std::map<SpeciesId, double>& N, double W,
                      double T, const Inner& at)
    {
        if (!anyHydrate(at)) return;
        const double W2 = W * (1.0 - 1.0e-4);
        const Inner b = inner(N, W2, T);
        if (!((W + at.hyd) - (W2 + b.hyd) > 0.0))
            throw std::runtime_error(who + ": guard (b) at T = "
                + std::to_string(T) + " K: the water held by liquid plus"
                " hydrates, g(W) = W (1 + M_w Sum nu_p n_p), does not rise with"
                " the liquid water W (slope 1 - m_sat/m_hyd <= 0 near a"
                " congruently melting hydrate).  The outer loop on ln W has no"
                " unique answer here; the inner form (water as a component of"
                " the speciation) is the named later item.");
    };

    struct PathOut { std::vector<Row> rows; double Tonset = NAN, Te = NAN, Tend = NAN; };

    auto path = [&](int n, bool narrate) -> PathOut
    {
        PathOut po;
        std::map<SpeciesId, double> N;               // mol in the liquid
        for (const auto& [k, m] : feedTotals) N[k] = m * W0;
        double Wsys = W0, iceCum = 0.0, hydCum = 0.0, Wprev = W0;
        std::map<std::string, double> solidsCum;
        bool hadIce = false;
        double Tlast = Tfrom;

        //  The ice-free liquid water of the current system at T.
        auto noIce = [&](double T, double& W) -> Inner
        {
            Inner x = inner(N, Wsys, T);
            W = Wsys;
            if (x.hyd <= 0.0) return x;
            auto g = [&](double lnW)
            { const double w = std::exp(lnW);
              return w + inner(N, w, T).hyd - Wsys; };
            double hi = std::log(Wsys), fhi = x.hyd;
            double lo = hi, flo = fhi;
            for (int k = 0; k < 60 && flo > 0.0; ++k)
            { hi = lo; fhi = flo; lo += std::log(0.9); flo = g(lo); }
            if (flo > 0.0)
                throw std::runtime_error(who + ": no ice-free liquid water"
                    " found with the hydrates at T = " + std::to_string(T));
            int ev = 0;
            W = std::exp(brent(g, lo, hi, flo, fhi, 1e-13, ev));
            return inner(N, W, T);
        };

        for (int i = 0; i < n; ++i)
        {
          try
          {
            const double T = Tfrom + (Tto - Tfrom) * i / (n - 1);
            Row row; row.T = T; row.feedW = W0;
            double W = Wsys;
            Inner sol = noIce(T, W);
            guardB(N, W, T, sol);
            bool iceNow = sol.lnr > 0.0;

            //  The liquidus: ice appears between the previous grid point and
            //  this one -- bisect T on the ice-free residual.
            if (iceNow && !hadIce && i > 0 && std::isnan(po.Tonset))
            {
                double lo = T, hi = Tlast;
                for (int it = 0; it < 60 && hi - lo > 1e-11; ++it)
                {
                    const double mid = 0.5 * (lo + hi);
                    double Wm;
                    (noIce(mid, Wm).lnr > 0.0 ? lo : hi) = mid;
                }
                po.Tonset = 0.5 * (lo + hi);
                if (narrate && verbosity >= 1)
                    std::cout << "  [freezePath] ice appears at T = "
                              << std::setprecision(10) << po.Tonset
                              << " K (" << po.Tonset - 273.15 << " C)\n";
            }

            if (iceNow)
            {
                auto r = [&](double lnW) { return inner(N, std::exp(lnW), T).lnr; };
                //  Seeded from the previous temperature's liquid water.
                double hi = std::log(std::min(W, Wprev));
                double fhi = r(hi);
                if (!(fhi > 0.0)) { hi = std::log(W); fhi = sol.lnr; }
                double lo = hi, flo = fhi;
                Inner atLo = sol;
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
                                throw std::runtime_error(who + ": at T = "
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
                        const double Ws = std::exp(lo);
                        double tlo = T, thi = Tlast;
                        for (int it = 0; it < 60 && thi - tlo > 1e-9; ++it)
                        {
                            const double mid = 0.5 * (tlo + thi);
                            (inner(N, Ws, mid).lnr > 0.0 ? tlo : thi) = mid;
                        }
                        po.Te = 0.5 * (tlo + thi);
                        if (narrate)
                        {
                            std::cout << "  [freezePath] guard (a): INVARIANT"
                                " POINT at T_e = " << std::setprecision(8)
                                << po.Te << " K (" << po.Te - 273.15
                                << " C): a_w is flat in W (ice and";
                            for (const auto& [p, nn] : atLo.formed)
                                if (nn > 0.0) std::cout << " " << p;
                            std::cout << " fix the liquid).  Below T_e the"
                                " liquid jumps to zero: every master goes to"
                                " the solids and the rest of the water to"
                                " ice.  The path ends here.\n";
                            AdvisoryLog::instance().add("thermo", "info", who,
                                "invariant point at T_e = "
                                + std::to_string(po.Te) + " K; the path ends.");
                        }
                        return po;
                    }
                    if (atLo.res.I > 40.0 || lo < std::log(1e-8 * W0))
                        throw std::runtime_error(who + ": at T = "
                            + std::to_string(T) + " K no liquid water amount"
                            " brings a_w down to ice's before I = "
                            + std::to_string(atLo.res.I) + " mol/kg -- past"
                            " any meaning of the activity model.");
                }
                int ev = 0;
                W = std::exp(brent(r, lo, hi, flo, fhi, 1e-14, ev));
                sol = inner(N, W, T);
                guardB(N, W, T, sol);
            }

            //  Ice from the water balance of this step.
            const double iceStep = Wsys - W - sol.hyd;
            if (iceStep < -1e-12 * W0)
                throw std::runtime_error(who + ": negative ice at T = "
                    + std::to_string(T) + " K (" + std::to_string(iceStep)
                    + " kg): the hydrates hold more water than the liquid"
                    " gives up -- refused (guard b).");
            hadIce = hadIce || iceNow;

            //  Report: cumulative ice, hydrate water and solids.
            row.W = W;
            row.ice = iceCum + std::max(0.0, iceStep);
            row.hyd = hydCum + sol.hyd;
            row.solids = solidsCum;
            for (const auto& p : admitted) row.solids[p] += sol.formed[p] * W;
            row.aw = sol.res.aw; row.awIce = std::exp(lnAwIce(T));
            row.lnr = std::log(sol.res.aw) - lnAwIce(T);
            row.I = sol.res.I; row.pH = sol.res.pH;
            row.reportsPH = sol.res.reportsPH;
            row.species = sol.res.rows;
            for (const auto& s : suppressed)
            {
                auto it = sol.res.SI.find(s);
                row.SI[s] = it == sol.res.SI.end() ? NAN : it->second;
            }
            row.waterRel = (row.W + row.ice + row.hyd - W0) / W0;

            //  Master balance, from the species table and the solids.
            double worst = 0.0;
            for (const auto& [k, m0] : feedTotals)
            {
                const std::string j = k.key;
                double dissolved = 0.0;
                for (const auto& s : sol.res.rows)
                {
                    if (s.isMaster && s.name == j) { dissolved += s.molality; continue; }
                    auto st = stoich.find(s.name);
                    if (st == stoich.end()) continue;
                    for (const auto& [mj, nu] : st->second)
                        if (mj == j) dissolved += nu * s.molality;
                }
                double inSolid = 0.0;
                for (const auto& [p, np] : row.solids)
                    for (const auto& [mj, nu] : sinkNu[p])
                        if (mj == j) inSolid += nu * np;
                const double tot = W * dissolved + inSolid;
                if (m0 > 0.0)
                    worst = std::max(worst, std::fabs(tot - m0 * W0) / (m0 * W0));
            }
            row.masterRel = worst;

            if (fractional)
            {
                for (const auto& p : admitted)
                {
                    const double np = sol.formed[p] * W;
                    if (np <= 0.0) continue;
                    for (const auto& [mj, nu] : sinkNu[p])
                    {
                        auto it = N.find(SpeciesId(mj));
                        if (it != N.end()) it->second -= nu * np;
                    }
                    solidsCum[p] += np;
                }
                iceCum += std::max(0.0, iceStep);
                hydCum += sol.hyd;
                Wsys = W;
            }
            Wprev = W;
            Tlast = T;
            po.rows.push_back(std::move(row));
          }
          catch (const std::exception& e)
          {
              //  A failure past the first point ENDS the path by name; the
              //  rows already solved stand (each closed its own balances).
              if (i == 0) throw;
              const double T = Tfrom + (Tto - Tfrom) * i / (n - 1);
              po.Tend = T;
              if (narrate)
              {
                  std::cout << "  [freezePath] the path ENDS before T = "
                            << std::setprecision(8) << T << " K (" << T - 273.15
                            << " C): " << e.what() << "\n";
                  AdvisoryLog::instance().add("thermo", "warning", who,
                      "the path ends before T = " + std::to_string(T)
                      + " K: the inner speciation failed (" + e.what() + ").");
              }
              return po;
          }
        }
        return po;
    };

    const PathOut po = path(nT, true);

    //  Guard (c): a fractional path depends on its step.  Halve it and say
    //  how much the end state moved.
    double halving = NAN;
    if (fractional)
    {
        const PathOut half = path(2 * nT - 1, false);
        if (!half.rows.empty() && !po.rows.empty())
        {
            const double a = po.rows.back().W, b = half.rows.back().W;
            halving = (b > 0.0) ? std::fabs(a - b) / b : NAN;   // no ratio where no water is left
        }
        std::cout << "  [freezePath] guard (c): fractional crystallization,"
                     " step " << (Tfrom - Tto) / (nT - 1) << " K; at half the"
                     " step the final liquid water differs by "
                  << halving << " (relative).  A difference that matters"
                     " means the step is too coarse for the answer.\n";
    }

    //  Guard (d): a suppressed solid above saturation is announced.
    for (const auto& s : suppressed)
    {
        double worst = -1e300, Tw = 0.0;
        for (const auto& r : po.rows)
            if (r.SI.at(s) > worst) { worst = r.SI.at(s); Tw = r.T; }
        if (worst > 0.0)
            std::cout << "  [freezePath] guard (d): suppressed '" << s
                      << "' is SUPERSATURATED on this path: SI up to "
                      << worst << " (at " << Tw << " K).\n";
        else if (verbosity >= 1)
            std::cout << "  [freezePath] suppressed '" << s
                      << "' stays undersaturated (max SI " << worst << ").\n";
    }

    //  -- the CSV
    const std::string outFile = dict->subDict("output")->lookupWord("file");
    records::refuseStandardsWrite("freezePath", "file", outFile);
    std::ofstream csv(outFile);
    if (!csv.is_open())
        throw std::runtime_error(who + ": cannot open output file");
    csv << "T_K,T_C,W_liquid_kg,ice_kg,hydrateWater_kg,feedWater_kg,"
           "waterBalanceRel,masterBalanceMaxRel,aw,aw_ice,lnaw_minus_lnawice,"
           "I,pH";
    for (const auto& p : admitted) csv << ",n_" << p << "_mol";
    for (const auto& s : suppressed) csv << ",SI_" << s;
    if (!po.rows.empty())
    {
        for (const auto& s : po.rows.front().species) csv << ",m_" << s.name;
        for (const auto& s : po.rows.front().species) csv << ",gamma_" << s.name;
    }
    csv << "\n" << std::scientific << std::setprecision(12);
    for (const auto& r : po.rows)
    {
        csv << r.T << "," << r.T - 273.15 << "," << r.W << "," << r.ice << ","
            << r.hyd << "," << r.feedW << "," << r.waterRel << ","
            << r.masterRel << "," << r.aw << "," << r.awIce << "," << r.lnr
            << "," << r.I << ",";
        if (r.reportsPH) csv << r.pH; else csv << "nan";
        for (const auto& p : admitted)
        { auto it = r.solids.find(p); csv << "," << (it == r.solids.end() ? 0.0 : it->second); }
        for (const auto& s : suppressed) csv << "," << r.SI.at(s);
        for (const auto& s : r.species) csv << "," << s.molality;
        for (const auto& s : r.species) csv << "," << s.gamma;
        csv << "\n";
    }

    //  -- the printed table and the diagnostics
    double wMax = 0.0, mMax = 0.0;
    for (const auto& r : po.rows)
    { wMax = std::max(wMax, std::fabs(r.waterRel)); mMax = std::max(mMax, r.masterRel); }
    if (verbosity >= 1)
    {
        std::cout << "  [freezePath] " << mode << " path, " << po.rows.size()
                  << " points, basis 1 kg feed water; activity model '"
                  << model << "'.\n"
                  << "    T [C]     W liq [kg]   ice [kg]     a_w        I        pH\n";
        const std::size_t stride = std::max<std::size_t>(1, po.rows.size() / 10);
        for (std::size_t k = 0; k < po.rows.size(); ++k)
        {
            if (k % stride && k + 1 != po.rows.size()) continue;
            const auto& r = po.rows[k];
            std::cout << "    " << std::fixed << std::setprecision(3)
                      << std::setw(8) << r.T - 273.15 << "  "
                      << std::setprecision(6) << std::setw(10) << r.W << "  "
                      << std::setw(10) << r.ice << "  " << std::setw(9) << r.aw
                      << "  " << std::setprecision(3) << std::setw(7) << r.I
                      << "  " << (r.reportsPH ? std::to_string(r.pH) : "n/a")
                      << "\n";
        }
        std::cout << std::scientific << std::setprecision(3)
                  << "    balances: water max |rel| " << wMax
                  << ", masters max |rel| " << mMax << "\n" << std::defaultfloat;
    }
    if (!(wMax < 1e-10))
        throw std::runtime_error(who + ": water balance does not close ("
            + std::to_string(wMax) + " relative).");

    diag_["nPoints"] = static_cast<scalar>(po.rows.size());
    diag_["waterBalanceMaxRel"] = wMax;
    diag_["masterBalanceMaxRel"] = mMax;
    if (!std::isnan(po.Tonset)) diag_["T_iceOnset_K"] = po.Tonset;
    if (!std::isnan(po.Te))     diag_["T_invariant_K"] = po.Te;
    if (!std::isnan(po.Tend))   diag_["T_pathEnd_K"] = po.Tend;
    if (!std::isnan(halving))   diag_["halvingDiffRel"] = halving;
    if (!po.rows.empty())
    {
        const auto& r = po.rows.back();
        diag_["W_last_kg"]   = r.W;
        diag_["ice_last_kg"] = r.ice;
        diag_["aw_last"]     = r.aw;
        diag_["I_last"]      = r.I;
        if (r.reportsPH)
        {
            diag_["pH_first"] = po.rows.front().pH;
            diag_["pH_last"]  = r.pH;
        }
        for (const auto& p : admitted)
        { auto it = r.solids.find(p); diag_["n_" + p + "_last"] = it == r.solids.end() ? 0.0 : it->second; }
    }
    const double secs = std::chrono::duration<double>(
        std::chrono::steady_clock::now() - wall0).count();
    if (verbosity >= 1)
        std::cout << "  [freezePath] wall time " << secs << " s\n";
    return 0;
}

} // namespace Choupo
