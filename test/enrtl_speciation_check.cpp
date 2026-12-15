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
/*---------------------------------------------------------------------------*\
  enrtl_speciation_check -- C715 E4-0d: the Austgen 1989 eNRTL set wired into
  the SpeciationSolver as `activityModel { ionic eNRTL; set Austgen1989; }`.

    1. Speciates 30 wt % MEA (per kg of apparent water, CO2 loadings 0.2, 0.5,
       0.7 at 40 C and 120 C; 50 wt % at the same six) on TRUE water, prints
       gammaIters and wall time, and writes every answer (true moles, the
       solvent inputs) to the JSON the independent numpy re-code of Austgen's
       eq 2 reads (test/scratch/austgen_eq2.py).
    2. Prints a_w against gamma_w x_w,true at the answer (to 1e-12) and r_w.
    3. Fires every solver/factory refusal by name: R-A1, R-A7, R-A3 (both
       ways), R-A2 (b, d), and the missing oxygen balance.

  Build and run (from the worktree root, after `make all`):
    g++ -std=c++17 -O1 -Wall -Wextra -Wpedantic -I src -I . test/enrtl_speciation_check.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o /tmp/esc
    /tmp/esc states.json && python3 test/scratch/austgen_eq2.py states.json
  The MEA liquid density is a STAND-IN here (the kernel test's, linear about
  1012 kg/m3): the engine's comes from liquidProperty::evaluate through the
  builder (the second part of E4-0d).  The numpy code gets the same input.
\*---------------------------------------------------------------------------*/

#include "thermo/Database.H"
#include "thermo/electrolyte/SpeciationSolver.H"
#include "thermo/electrolyte/ENRTLActivity.H"
#include "thermo/electrolyte/SolventProperties.H"

#include <algorithm>
#include <chrono>
#include <iomanip>
#include <unistd.h>
#include <cmath>
#include <cstdio>
#include <filesystem>
#include <fstream>
#include <functional>
#include <sstream>
#include <string>

using namespace Choupo::electrolyte;
namespace fs = std::filesystem;

namespace {

int failures = 0;
void verdict(const std::string& what, bool ok, const std::string& detail = "")
{
    std::printf("%-4s %s %s\n", ok ? "PASS" : "FAIL", what.c_str(), detail.c_str());
    if (!ok) ++failures;
}

double rhoMEA(double T) { return 1012.0 - 0.80 * (T - 298.15); }

void probe(const std::string& tag, const std::string& needle, const std::function<void()>& f)
{
    try { f(); verdict("refusal " + tag, false, "(did not fire)"); }
    catch (const std::exception& e)
    {
        const std::string m = e.what();
        verdict("refusal " + tag, m.find(needle) != std::string::npos,
                ": " + m.substr(0, 150));
    }
}

void writeFile(const fs::path& p, const std::string& text)
{
    fs::create_directories(p.parent_path());
    std::ofstream(p) << text;
}

} // namespace

int main(int argc, char** argv)
{
    const std::string jsonOut = argc > 1 ? argv[1] : "states.json";
    Choupo::Database db((fs::current_path() / "data").string());   // the worktree's catalogue
    const double MwMEA = 61.084;
    std::ostringstream js;
    js << std::setprecision(17) << "[";
    bool first = true;
    double tMax = 0.0;
    double warmWorst = 0.0;
    {
        SpeciationSolver solver("eNRTL", "Austgen1989");
        solver.setSolventDensity("monoethanolamine", rhoMEA);
        const auto& model = dynamic_cast<const ENRTLActivity&>(solver.activity());
        for (double wt : { 0.30, 0.50 })
            for (double TC : { 40.0, 120.0 })
            {
                SpeciationResult prev;              // the neighbouring node (warm seed)
                bool havePrev = false;
                for (double load : { 0.2, 0.5, 0.7 })
                {
                    const double T = TC + 273.15;
                    const double mMEA = wt / (1.0 - wt) / (MwMEA * 1e-3);
                    SpeciationInput in;
                    in.T = T;
                    in.solvePH = true;
                    in.stoichiometricTotals = true;
                    in.totals[Choupo::SpeciesId("MEA")]  = mMEA;
                    in.totals[Choupo::SpeciesId("HCO3")] = load * mMEA;
                    in.apparentOxygen = 1000.0 / ENRTLActivity::Mw + mMEA + 2.0 * load * mMEA;
                    const auto t0 = std::chrono::steady_clock::now();
                    const SpeciationResult r = solver.solve(in, 0);
                    const double dt = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count();
                    tMax = std::max(tMax, dt);
                    // a_w against gamma_w x_w,true at the answer (the model's own last pass)
                    const auto& sp = model.lastSpecies();
                    const auto& lg = model.lastLnGamma();
                    double N = r.waterRatio * 1000.0 / ENRTLActivity::Mw;
                    for (const auto& row : r.rows) N += row.molality;
                    const double awModel = std::exp(lg[0]) * r.waterRatio * 1000.0 / ENRTLActivity::Mw / N;
                    std::printf("  %2.0f wt%% %5.1f C loading %.1f: pH %.6f a_w %.12f r_w %.8f gammaIters %d"
                                " wall %.2f ms\n", 100 * wt, TC, load, r.pH, r.aw, r.waterRatio,
                                r.gammaIters, 1e3 * dt);
                    verdict("a_w = gamma_w x_w,true", std::fabs(awModel / r.aw - 1.0) < 1e-12,
                            "rel " + std::to_string(std::fabs(awModel / r.aw - 1.0)));
                    const ENRTLSolventState s = model.solventState(T, { "H2O", "MEA" });
                    js << (first ? "" : ",") << "\n{\"T\": " << T << ", \"wt\": " << wt
                       << ", \"loading\": " << load << ", \"mMEA\": " << mMEA
                       << ", \"rw\": " << r.waterRatio << ", \"Mw\": " << ENRTLActivity::Mw
                       << ", \"MwMEA\": " << MwMEA << ", \"D\": [" << s.D[0] << ", " << s.D[1]
                       << "], \"density\": [" << s.density[0] << ", " << s.density[1] << "], \"m\": {";
                    first = false;
                    bool f2 = true;
                    for (const auto& row : r.rows)
                    { js << (f2 ? "" : ", ") << "\"" << row.name << "\": " << row.molality; f2 = false; }
                    js << "}}";
                    (void)sp;
                    // WARM START (C695 seed): the previous loading's answer, or this
                    // node's own answer at the first loading (the "same node" re-trial).
                    in.seed = havePrev ? &prev : &r;
                    const auto t1 = std::chrono::steady_clock::now();
                    const SpeciationResult w = solver.solve(in, 0);
                    const double dtw = std::chrono::duration<double>(std::chrono::steady_clock::now() - t1).count();
                    double d = std::fabs(w.pH - r.pH) + std::fabs(w.aw / r.aw - 1.0);
                    for (std::size_t k = 0; k < r.rows.size() && k < w.rows.size(); ++k)
                        if (r.rows[k].molality > 0.0)
                            d = std::max(d, std::fabs(w.rows[k].molality / r.rows[k].molality - 1.0));
                    warmWorst = std::max(warmWorst, d);
                    std::printf("      warm (seed %s): gammaIters %d wall %.2f ms, worst relative"
                                " difference from cold %.2e\n", havePrev ? "previous loading" : "itself",
                                w.gammaIters, 1e3 * dtw, d);
                    prev = r;
                    havePrev = true;
                }
            }
    }
    verdict("warm start agrees with cold", warmWorst < 1e-8,
            "worst " + std::to_string(warmWorst) + " (pH abs + a_w and every molality relative; tol 1e-8)");
    js << "\n]\n";
    std::ofstream(jsonOut) << js.str();
    std::printf("slowest state %.2f ms\n", 1e3 * tMax);

    // ---- refusals --------------------------------------------------------------
    probe("R-A1 eNRTL with no set", "[R-A1]", []{ SpeciationSolver s("eNRTL"); });
    probe("R-A7 set with another model's word", "[R-A7]", []{ SpeciationSolver s("pitzerHMW", "Austgen1989"); });
    probe("no oxygen balance given", "apparentOxygen", []{
        SpeciationSolver s("eNRTL", "Austgen1989");
        s.setSolventDensity("monoethanolamine", rhoMEA);
        SpeciationInput in; in.T = 313.15; in.solvePH = true; in.totals[Choupo::SpeciesId("MEA")] = 7.0;
        (void)s.solve(in, 0); });
    const fs::path home = fs::current_path();
    const fs::path tmp = fs::temp_directory_path() / ("enrtl_probe_" + std::to_string(::getpid()));
    auto inCase = [&](const std::string& tag, const std::string& needle,
                      const std::string& rel, const std::string& text,
                      const std::function<void()>& f)
    {
        fs::remove_all(tmp);
        writeFile(tmp / "constant" / rel, text);
        fs::create_directories(tmp / "system");
        fs::current_path(tmp);
        probe(tag, needle, f);
        fs::current_path(home);
        fs::remove_all(tmp);
    };
    const std::string shadow7a =
        "recordType aqueousSpeciation;\nschemaVersion 1;\nbasis moleFraction;\nset Austgen1989;\n"
        "reaction \"7a: MEACOO- + H2O = MEA + HCO3-\";\nlnK ( 2.8898 -3635.09 0.0 0.0 );\n";
    inCase("R-A3 case-local shadow without convention", "[R-A3]",
           "parameters/eNRTL/Austgen1989/7b-carbamate-local.dat", shadow7a,
           []{ SpeciationSolver s("eNRTL", "Austgen1989"); });
    inCase("R-A3 the tree loader refuses a set record", "[R-A3]",
           "chemistry/MEACOO-set.dat", shadow7a + "convention Austgen1989-x;\nspecies MEACOO;\n",
           []{ SpeciationSolver s("davies"); });
    inCase("R-A2 d a case-local record not admitted", "[R-A2 d]",
           "chemistry/HMEA-local.dat",
           "recordType aqueousSpeciation;\nschemaVersion 1;\nspecies HMEA; masters ( { ion MEA; nu 1; } { ion H; nu 1; } );\nlogK25 9.498;\n",
           []{ SpeciationSolver s("eNRTL", "Austgen1989"); });
    //  An admitted stem can only be reached by a case-local file of the SAME
    //  name, which the C413 shadow rule (RecordResolver.H checkLocalShadow)
    //  refuses first; R-A2 a-c stand behind it for a curated stem.
    inCase("R-A2 b an admitted stem naming the amine (shadow rule first)", "shadow",
           "chemistry/N2-dissolution.dat",
           "recordType gasLiquidEquilibrium;\nschemaVersion 1;\nconvention PHREEQC-gasMolal-v1;\n"
           "gasSpecies monoethanolamine;\ndissolvedSpecies MEA;\nsolvent water;\nlogK25 1.0;\n",
           []{ SpeciationSolver s("eNRTL", "Austgen1989"); });

    std::printf("%s: %d failure(s)\n", failures ? "FAIL" : "PASS", failures);
    return failures ? 1 : 0;
}
