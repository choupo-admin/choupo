/* Copyright (C) 2026 Vítor Geraldes */
/*  SPDX-License-Identifier: GPL-3.0-or-later
    Part of Choupo (GPL-3.0-or-later); see NOTICE and AUTHORS.  */

#include "thermo/electrolyte/SideBySide.H"

#include "thermo/electrolyte/Bromley.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"
#include "thermo/electrolyte/ElectrolyteTemperatureSpan.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <map>
#include <numeric>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace electrolyte {

namespace {

constexpr double kMajor   = 0.01;    // a pair is major above 1 % of I
constexpr double kBand    = 25.0;    // % difference that warns
constexpr double kMwWater = 18.015e-3;

//  Strip the charge suffix some rows may carry ("Na+" -> "Na").
std::string bare(const std::string& n)
{
    std::size_t k = n.find_first_of("+-");
    return k == std::string::npos || k == 0 ? n : n.substr(0, k);
}

} // namespace

SideBySide compareFamilies(const SpeciationSolver& solver,
                           const SpeciationResult& res, double T)
{
    SideBySide out;
    out.T = T;
    out.I = res.I;
    if (solver.activity().modelName() != "pitzerHMW" || res.I <= 0.0) return out;

    IonState st;
    st.I = res.I;
    st.T = T;
    double sumM = 0.0;
    for (const auto& r : res.rows)
    {
        if (r.molality <= 0.0) continue;
        st.name.push_back(r.name);
        st.molality.push_back(r.molality);
        st.charge.push_back(r.z);
        sumM += r.molality;
    }

    double Ip = 0.0, Im = 0.0;
    for (std::size_t i = 0; i < st.name.size(); ++i)
    {
        const double e = 0.5 * st.charge[i] * st.charge[i] * st.molality[i];
        if (st.charge[i] > 0.0) Ip += e; else if (st.charge[i] < 0.0) Im += e;
    }
    if (Ip <= 0.0 || Im <= 0.0) return out;

    const ActivityResult P = solver.activity().evaluate(st, T);
    ActivityResult B;
    {
        Bromley::QuietScope quiet;
        Bromley brom;
        // every major pair must carry a Bromley value, or nothing is printed
        for (std::size_t c = 0; c < st.name.size(); ++c)
            for (std::size_t a = 0; a < st.name.size(); ++a)
            {
                if (st.charge[c] <= 0.0 || st.charge[a] >= 0.0) continue;
                const double sh = (0.5 * st.charge[c] * st.charge[c] * st.molality[c] / Ip)
                                * (0.5 * st.charge[a] * st.charge[a] * st.molality[a] / Im);
                if (sh <= kMajor) continue;
                if (!Bromley::hasPairValue(st.name[c], st.name[a])) return out;
            }
        B = brom.evaluate(st, T);
    }
    if (!P.gammaNamed || !B.gammaNamed) return out;

    for (std::size_t c = 0; c < st.name.size(); ++c)
        for (std::size_t a = 0; a < st.name.size(); ++a)
        {
            if (st.charge[c] <= 0.0 || st.charge[a] >= 0.0) continue;
            const double sh = (0.5 * st.charge[c] * st.charge[c] * st.molality[c] / Ip)
                            * (0.5 * st.charge[a] * st.charge[a] * st.molality[a] / Im);
            if (sh <= kMajor) continue;
            const int zc = int(std::lround(st.charge[c]));
            const int za = int(std::lround(-st.charge[a]));
            const int g  = std::gcd(zc, za);
            const double nuC = double(za / g), nuA = double(zc / g);
            auto mean = [&](const ActivityResult& r)
            {
                const double lg = nuC * std::log(r.gammaNamed(st.name[c], st.charge[c]))
                                + nuA * std::log(r.gammaNamed(st.name[a], st.charge[a]));
                return std::exp(lg / (nuC + nuA));
            };
            SideBySideRow row;
            row.pair     = bare(st.name[c]) + "-" + bare(st.name[a]);
            row.share    = sh;
            row.gPitzer  = mean(P);
            row.gBromley = mean(B);
            row.diffPct  = 100.0 * (row.gBromley - row.gPitzer) / row.gPitzer;
            Bromley::hasPairValue(st.name[c], st.name[a], &row.fitted);
            row.warn     = std::fabs(row.diffPct) > kBand;
            out.rows.push_back(row);

            //  the Pitzer pair's own temperature reach
            if (std::fabs(T - 298.15) > 0.5)
            {
                DictPtr d = findPitzerPair(bare(st.name[c]), bare(st.name[a]), false);
                const TemperatureSpan sp = pitzerSpan(d, row.pair);
                if (T < sp.lo - 0.01 || T > sp.hi + 0.01)
                {
                    std::ostringstream m;
                    m << std::fixed << std::setprecision(1) << T - 273.15;
                    out.tNotes.push_back(
                        "Pitzer pair " + row.pair + ": "
                        + (sp.tFunction
                               ? "its temperature terms are fitted for "
                                 + std::to_string(int(std::lround(sp.lo - 273.15)))
                                 + "-" + std::to_string(int(std::lround(sp.hi - 273.15)))
                                 + " C only; at " + m.str() + " C they are extrapolated"
                               : "the record carries no temperature terms, so beta0, "
                                 "beta1 and Cphi are the 25 C values at " + m.str() + " C")
                        + "; Bromley is the only one of the two with a stated "
                          "temperature rule (eq. 33, 0-100 C)");
                }
            }
        }
    if (out.rows.empty()) return out;
    std::sort(out.rows.begin(), out.rows.end(),
              [](const SideBySideRow& x, const SideBySideRow& y) { return x.share > y.share; });

    double mPitzerSum = 0.0;
    for (std::size_t i = 0; i < st.name.size(); ++i) mPitzerSum += st.molality[i];
    const double phiP = P.osmotic ? P.osmotic() : 1.0;
    const double phiB = B.osmotic ? B.osmotic() : 1.0;
    out.awPitzer  = std::exp(-kMwWater * phiP * sumM);
    out.awBromley = std::exp(-kMwWater * phiB * sumM);
    out.available = true;
    return out;
}

SideBySide reportSideBySide(const SpeciationSolver& solver,
                            const SpeciationResult& res, double T, int verbosity,
                            const std::string& family)
{
    if (family != "bromley")
        throw std::runtime_error("compareWith: '" + family + "' is not a family this table reads (bromley)");
    SideBySide t = compareFamilies(solver, res, T);
    if (!t.available || verbosity < 2) return t;

    std::ostream& os = std::cout;
    std::ios state(nullptr);
    state.copyfmt(os);
    os << "  [pitzer | bromley] side by side, one speciated state (I = "
       << std::fixed << std::setprecision(3) << t.I << " mol/kg, T = "
       << std::setprecision(2) << t.T - 273.15 << " C; pairs above 1 % of I):\n";
    os << "    pair        share%   gamma+- Pitzer  gamma+- Bromley    diff%\n";
    bool anyEq14 = false;
    for (const auto& r : t.rows)
    {
        os << "    " << std::left << std::setw(10) << r.pair << std::right
           << std::setw(8) << std::setprecision(1) << 100.0 * r.share
           << std::setw(16) << std::setprecision(4) << r.gPitzer
           << std::setw(16) << r.gBromley
           << std::setw(9) << std::showpos << std::setprecision(1) << r.diffPct
           << std::noshowpos << (r.fitted ? "" : " *") << "\n";
        anyEq14 = anyEq14 || !r.fitted;
    }
    os << "    a_w         Pitzer " << std::setprecision(5) << t.awPitzer
       << "   Bromley " << t.awBromley << "\n";
    if (anyEq14)
        os << "    * Bromley B by eq. (14) from the ion values, not a fitted salt\n";
    os.copyfmt(state);
    for (const auto& r : t.rows)
        if (r.warn)
            os << "  [warning] " << r.pair << " carries "
               << std::fixed << std::setprecision(1) << 100.0 * r.share
               << " % of I and the two families differ by "
               << std::showpos << r.diffPct << std::noshowpos
               << " %: the two families disagree beyond the engineering"
                  " family's stated band (25 %)\n";
    for (const auto& n : t.tNotes) os << "  [temperature] " << n << "\n";
    os.copyfmt(state);
    return t;
}

} // namespace electrolyte
} // namespace Choupo
