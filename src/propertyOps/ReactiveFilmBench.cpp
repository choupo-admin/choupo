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
\*---------------------------------------------------------------------------*/

#include "ReactiveFilmBench.H"

#include "thermo/RecordResolver.H"
#include "unitOperations/separation/packed/LinearReactiveFilm.H"

#include <algorithm>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <sstream>
#include <stdexcept>

namespace Choupo {

int ReactiveFilmBench::run(const DictPtr& dict,
                           const ThermoPackage& /*thermo*/,
                           int verbosity)
{
    diag_.clear();
    const std::string opName = dict->lookupWordOrDefault("name", "reactiveFilm");
    const std::string locus  = "reactiveFilm '" + opName + "'";

    packed::LinearFilmInput in;
    in.D_A    = dict->lookupScalar("D_A");
    in.kL     = dict->lookupScalar("kL");
    in.kprime = dict->lookupScalar("kprime");
    in.mc     = dict->lookupScalar("mc");
    in.CGb    = dict->lookupScalar("CGb");
    in.Cb     = dict->lookupScalar("Cb");
    const bool noGas = (dict->lookupWordOrDefault("gasResistance", "") == "none");
    in.kG = noGas ? std::numeric_limits<scalar>::infinity()
                  : dict->lookupScalar("kG");

    packed::LinearFilmResult r;
    try { r = packed::linearReactiveFilm(in); }
    catch (const std::exception& e)
    {
        throw std::runtime_error(locus + ": " + e.what());
    }

    diag_["delta"]      = r.delta;
    diag_["Ha"]         = r.Ha;
    diag_["a"]          = r.a;
    diag_["b"]          = r.b;
    diag_["aMinusB"]    = r.aMinusB;
    diag_["CI"]         = r.CI;
    diag_["J0"]         = r.J0;
    diag_["J_delta"]    = r.Jdelta;
    diag_["consumed"]   = r.consumed;
    diag_["E"]          = r.E;
    diag_["E_defined"]  = r.EDefined ? 1.0 : 0.0;
    diag_["E_zeroBulk"] = r.E_zeroBulk;
    diag_["closureResidual"] = r.J0 - r.Jdelta - r.consumed;
    if (!noGas)
    {
        const scalar gasFlux = in.kG * (in.CGb - in.mc * r.CI);
        diag_["gasSideFlux"]     = gasFlux;
        diag_["gasSideResidual"] = gasFlux - r.J0;
    }

    if (verbosity >= 1)
    {
        std::cout << "\n  " << locus << "  (declared bench knobs, not a property"
                     " of any liquid)\n" << std::setprecision(12)
                  << "    delta = " << r.delta << " m   Ha = " << r.Ha
                  << "   a = " << r.a << "   b = " << r.b << "\n"
                  << "    CI = " << r.CI << "   J0 = " << r.J0
                  << "   J_delta = " << r.Jdelta << "   consumed = "
                  << r.consumed << "\n";
        if (r.EDefined)
            std::cout << "    E = J0/(kL (CI - Cb)) = " << r.E << "\n";
    }

    //  Branch continuity of the stable evaluation (printed, golden-pinned).
    if (dict->lookupWordOrDefault("continuity", "no") == "yes")
    {
        auto rel = [](scalar x, scalar y)
        { return std::fabs(x - y) / std::fabs(y); };   // a, b, a-b > 0 on both branch points: no floor
        const scalar us = 1.0e-3, ul = 20.0;
        //  series side of u = 1e-3 (evaluated just below) against the direct
        //  form just below too: the jump is series - direct at the same u.
        const scalar uBelow = std::nextafter(us, 0.0);
        const auto s = packed::filmCoefficients(uBelow);
        const auto d = packed::filmCoefficientsDirect(uBelow);
        diag_["jump_small_a"]       = rel(s.a, d.a);
        diag_["jump_small_b"]       = rel(s.b, d.b);
        diag_["jump_small_aMinusB"] = rel(s.aMinusB, d.aMinusB);
        const auto L = packed::filmCoefficients(ul * (1.0 + 1.0e-9));
        const auto Ld = packed::filmCoefficientsDirect(ul * (1.0 + 1.0e-9));
        diag_["jump_large_a"]       = rel(L.a, Ld.a);
        diag_["jump_large_b"]       = rel(L.b, Ld.b);
        diag_["jump_large_aMinusB"] = rel(L.aMinusB, Ld.aMinusB);
        if (verbosity >= 1)
            std::cout << std::scientific << std::setprecision(3)
                << "    continuity: small-u jumps a/b/(a-b) = "
                << diag_["jump_small_a"] << " " << diag_["jump_small_b"]
                << " " << diag_["jump_small_aMinusB"]
                << "; large-u jumps a/b/(a-b) = " << diag_["jump_large_a"]
                << " " << diag_["jump_large_b"] << " "
                << diag_["jump_large_aMinusB"] << "\n";
    }

    //  Optional sweep CSV.
    if (dict->found("sweep"))
    {
        auto sw = dict->subDict("sweep");
        const std::vector<scalar> range = sw->lookupList("Ha");
        if (range.size() != 2 || !(range[0] > 0.0) || !(range[1] > range[0]))
            throw std::runtime_error(locus + ": sweep.Ha must be ( low high ),"
                " 0 < low < high.");
        const int n = std::max(2, static_cast<int>(
            std::lround(sw->lookupScalarOrDefault("points", 41.0))));
        std::vector<scalar> cbs = sw->found("Cb")
            ? sw->lookupList("Cb") : std::vector<scalar>{ in.Cb };
        std::string csv;
        if (dict->found("output"))
        {
            csv = dict->subDict("output")->lookupWordOrDefault("sweep", "");
            records::refuseStandardsWrite("reactiveFilm", "output.sweep", csv);
        }
        if (!csv.empty())
        {
            std::ofstream f(csv);
            if (!f)
                throw std::runtime_error(locus + ": cannot write '" + csv + "'.");
            f << std::setprecision(15);
            f << "Cb,Ha,a,b,aMinusB,E_zeroBulk,J0,J_delta,CI\n";
            for (scalar cb : cbs)
                for (int i = 0; i < n; ++i)
                {
                    const scalar Ha = range[0]
                        * std::pow(range[1] / range[0], scalar(i) / (n - 1));
                    packed::LinearFilmInput s = in;
                    s.Cb = cb;
                    s.kprime = (Ha * in.kL) * (Ha * in.kL) / in.D_A;
                    const auto q = packed::linearReactiveFilm(s);
                    f << cb << ',' << q.Ha << ',' << q.a << ',' << q.b << ','
                      << q.aMinusB << ',' << q.E_zeroBulk << ',' << q.J0 << ','
                      << q.Jdelta << ',' << q.CI << '\n';
                }
        }
        diag_["sweep_points"] = static_cast<scalar>(n * cbs.size());
    }
    return 0;
}

} // namespace Choupo
