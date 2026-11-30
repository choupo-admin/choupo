// Copyright (C) 2026 Vítor Geraldes
// SPDX-License-Identifier: GPL-3.0-or-later
//
// C545 step 3: the ANALYTIC d ln Psat / dT of every vapour-pressure home
// against a high-order finite difference of the value the same home returns.
//
//   psat_derivatives_check <component> [<component> ...]
//
// For each component record named: its selected `vaporPressure` law
// (VaporPressureModel::dlnPsat_dT against Psat_Pa), sampled over the record's
// declared Trange (the correlation's own formula) and on both continuations
// (below T_lo, above T_hi).  Then the pure-fluid kernels: IF97 region 4 and
// every Helmholtz reference equation named with `--helmholtz <equation>`
// (PureFluidModel::dlnp_sat_dT against p_sat) over their saturation windows.
//
// The reference is a SIXTH-order central difference of ln P with a step that
// shrinks towards the nearest point where the surface is not smooth (a window
// edge, the critical temperature of a tau^1.5 form), so its own truncation
// stays orders below the 1e-8 the gate asks.
//
// Prints one line per form:  FORM <name> records=<n> points=<n> worst=<rel>
// at=<component>@<T>, and a final RESULT line.  Run from the repository root.

#include "core/Dictionary.H"
#include "thermo/Component.H"
#include "thermo/Database.H"
#include "thermo/equationOfState/ReferencePureFluid.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"
#include "thermo/pureFluid/IF97WaterFluid.H"
#include "thermo/pureFluid/PureFluidModel.H"
#include "thermo/vaporPressure/VaporPressureModel.H"

#include <cmath>
#include <functional>
#include <algorithm>
#include <iomanip>
#include <iostream>
#include <limits>
#include <map>
#include <memory>
#include <sstream>
#include <string>
#include <vector>

using namespace Choupo;

namespace {

struct Worst
{
    int records = 0, points = 0;
    double worst = 0.0;
    std::string at;
};

//  Sixth-order central difference of f at T with step h.
double fd6(const std::function<double(double)>& f, double T, double h)
{
    return ( 45.0 * (f(T + h)       - f(T - h))
            - 9.0 * (f(T + 2.0 * h) - f(T - 2.0 * h))
            +       (f(T + 3.0 * h) - f(T - 3.0 * h))) / (60.0 * h);
}

//  The step: 1e-3 T, shrunk to 1/40 of the distance to the nearest kink so
//  the three-step stencil stays well inside the smooth piece.
double stepAt(double T, const std::vector<double>& kinks)
{
    double h = 1.0e-3 * T;
    for (double k : kinks)
        if (std::isfinite(k)) h = std::min(h, std::fabs(T - k) / 40.0);
    return h;
}

void sample(Worst& w, const std::string& who, double lo, double hi, int M,
            const std::vector<double>& kinks,
            const std::function<double(double)>& lnP,
            const std::function<double(double)>& slope)
{
    for (int k = 0; k < M; ++k)
    {
        const double T = lo + (k + 0.5) / M * (hi - lo);
        const double h = stepAt(T, kinks);
        if (!(h > 1.0e-7 * T)) continue;             // on a kink: no reference there
        const double a = slope(T);
        const double f = fd6(lnP, T, h);
        if (!std::isfinite(f)) continue;             // Psat underflowed: nothing to compare
        //  within a factor e^50 of the smallest normal double the VALUE has
        //  lost digits (denormals), so its difference is no reference
        if (lnP(T - 3.0 * h) < -650.0) continue;
        const double rel = std::fabs(a - f) / std::max(std::fabs(f), 1.0e-300);
        w.points += 1;
        if (!(rel <= w.worst))
        {
            w.worst = rel;
            std::ostringstream o;
            o << who << "@" << std::setprecision(7) << T;
            w.at = o.str();
        }
    }
}

} // namespace

int main(int argc, char** argv)
{
    VaporPressureModel::registerBuiltins();
    HeatCapacityModel::registerBuiltins();
    PureFluidModel::registerBuiltins();
    Database db("data");

    std::map<std::string, Worst> forms;
    std::vector<std::string> helm;
    int noLaw = 0, failedLoad = 0;
    std::string firstFail;
    const double inf = std::numeric_limits<double>::infinity();

    for (int a = 1; a < argc; ++a)
    {
        const std::string name = argv[a];
        if (name == "--helmholtz" && a + 1 < argc) { helm.push_back(argv[++a]); continue; }
        try
        {
            const Component c = db.loadComponent(name);
            if (!c.hasVaporPressure()) { noLaw += 1; continue; }
            const VaporPressureModel& m = c.vp();
            auto lnP   = [&](double T) { return std::log(m.Psat_Pa(T)); };
            auto slope = [&](double T) { return m.dlnPsat_dT(T); };
            const auto win = m.continuationWindow();     // [T_lo, T_hi]: the formula's own piece
            const auto rng = m.range();                  // the record's declared Trange
            std::vector<double> kinks = { win.first, win.second };
            if (c.Tc() > 0.0) kinks.push_back(c.Tc());
            Worst& w = forms[m.modelName()];
            w.records += 1;
            //  (1) the declared validity range, clipped to the formula's piece
            double lo = (rng.second > rng.first) ? rng.first : std::max(win.first, 200.0);
            double hi = (rng.second > rng.first) ? rng.second
                      : (std::isfinite(win.second) ? win.second : 600.0);
            lo = std::max(lo, win.first);
            if (std::isfinite(win.second)) hi = std::min(hi, win.second);
            if (hi > lo) sample(w, name, lo, hi, 24, kinks, lnP, slope);
            //  (2) the continuations, where ln P is linear in 1/T
            Worst& wc = forms[m.modelName() + ":continued"];
            wc.records += 1;
            if (std::isfinite(win.first) && win.first > 2.0)
                sample(wc, name, 0.6 * win.first, win.first, 6, kinks, lnP, slope);
            if (std::isfinite(win.second))
                sample(wc, name, win.second, 1.5 * win.second, 6, kinks, lnP, slope);
        }
        catch (const std::exception& e)
        {
            //  a record with no vapour-pressure law (a salt, a gas-only
            //  species) refuses to load here by name: nothing to check
            if (std::string(e.what()).find("no 'vaporPressure' block") != std::string::npos)
            { noLaw += 1; continue; }
            failedLoad += 1;
            if (firstFail.empty()) firstFail = name + ": " + std::string(e.what()).substr(0, 160);
        }
    }

    //  The pure-fluid kernels.
    {
        IF97WaterFluid w97(18.015268);
        const auto win = w97.saturationWindow();
        Worst& w = forms["IF97-region4"];
        w.records += 1;
        sample(w, "water", win.first, win.second, 400, { win.first, win.second },
               [&](double T) { return std::log(w97.p_sat(T)); },
               [&](double T) { return w97.dlnp_sat_dT(T); });
    }
    for (const std::string& eq : helm)
    {
        const DictPtr d = Dictionary::fromString(
            "method Helmholtz;\nequation " + eq + ";\n", "<psat check>");
        std::unique_ptr<PureFluidModel> pf = PureFluidModel::New(d, 18.015268);
        const auto win = pf->saturationWindow();
        Worst& w = forms["Helmholtz"];
        w.records += 1;
        //  the last 0.5 % below the critical temperature is left out: the
        //  Maxwell solution's own tolerance dominates the reference there
        sample(w, eq, win.first, win.first + 0.995 * (win.second - win.first), 40,
               { win.first, win.second, inf },
               [&](double T) { return std::log(pf->p_sat(T)); },
               [&](double T) { return pf->dlnp_sat_dT(T); });
    }

    double worst = 0.0;
    for (const auto& kv : forms)
    {
        std::cout << "FORM " << kv.first << " records=" << kv.second.records
                  << " points=" << kv.second.points << " worst=" << std::scientific
                  << std::setprecision(3) << kv.second.worst << std::defaultfloat
                  << " at=" << (kv.second.at.empty() ? "-" : kv.second.at) << "\n";
        worst = std::max(worst, kv.second.worst);
    }
    if (!firstFail.empty()) std::cout << "FIRSTFAIL " << firstFail << "\n";
    std::cout << "RESULT worst=" << std::scientific << std::setprecision(3) << worst
              << std::defaultfloat << " noLaw=" << noLaw << " failedLoad=" << failedLoad << "\n";
    return 0;
}
