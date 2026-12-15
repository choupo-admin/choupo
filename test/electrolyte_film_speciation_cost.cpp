/*---------------------------------------------------------------------------*\
    Copyright (C) 2026 Vítor Geraldes
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/
/*
electrolyte_film_speciation_cost -- C715 slice E1a-0: MEASUREMENT harness for
the electrolyte reactive film (design section 7.3.7).  No engine edit; it
prints numbers and asserts nothing.

Build and run FROM THE REPOSITORY ROOT:
    g++ -std=c++17 -O2 -pthread -I src -I . test/electrolyte_film_speciation_cost.cpp \
        -L build/linux64Gcc -lchoupo -Wl,-rpath,build/linux64Gcc -o /tmp/efsc
    /tmp/efsc

CO2-NaOH on the engine's basis: totals Na = m and HCO3 = f m (f = C/Na,
the carbon loading of the bulk), pH SOLVED.  For m in {0.01 .. 2} mol/kg,
two activity models (davies, pitzerHMW), two networks (FULL curated closure;
RESTRICTED to water-dissociation + CO2aq-formation + CO3-formation, the
film-owned shape of 7.1), the harness prints per state:
  us/solve unseeded, us/solve seeded from a NEIGHBOURING node (+2 % in m and
  f, the film's node-to-node step), us/solve seeded from a FD TRIAL state
  (+1e-6 relative, the finite-difference step of a Jacobian column), Newton
  steps and gamma passes per solve (SpeciationResult::newtonIters/gammaIters),
  and the solver's own tolerances (read from SpeciationSolver.cpp, quoted).
Then the FD CONDITIONING: d ln c_CO2aq / d ln Na and d ln c_OH / d ln T_HCO3
by central difference at relative steps 1e-2 .. 1e-9, unseeded and seeded, so
the noise floor of the speciation (its tolerance) against the FD step shows.
*/

#include "core/Dictionary.H"
#include "materials/MaterialRegistry.H"
#include "thermo/Database.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/SpeciationSolver.H"

#include <chrono>
#include <cmath>
#include <cstdio>
#include <filesystem>
#include <iostream>
#include <map>
#include <string>
#include <vector>

using namespace Choupo;
namespace fs = std::filesystem;
using electrolyte::SpeciationInput;
using electrolyte::SpeciationResult;
using electrolyte::SpeciationSolver;

namespace
{
double now()
{
    return std::chrono::duration<double>(
        std::chrono::steady_clock::now().time_since_epoch()).count();
}

SpeciationInput state(double Na, double C, double T = 298.15)
{
    SpeciationInput in;
    in.totals[SpeciesId("Na")] = Na;
    in.totals[SpeciesId("HCO3")] = C;
    in.solvePH = true;
    in.T = T;
    in.announceClosure = false;
    return in;
}

double molality(const SpeciationResult& r, const std::string& name)
{
    for (const auto& s : r.rows) if (s.name == name) return s.molality;
    return 0.0;
}

struct Stat { double us = 0; double newton = 0, gamma = 0; bool ok = true; };

// Mean over reps of one solve; `seed` null = unseeded.
Stat timeSolve(const SpeciationSolver& s, const SpeciationInput& in0,
               const SpeciationResult* seed, int reps)
{
    SpeciationInput in = in0;
    in.seed = seed;
    Stat st;
    SpeciationResult r = s.solve(in, 0);     // warm caches, not timed
    const double t0 = now();
    long nt = 0, gm = 0;
    for (int k = 0; k < reps; ++k)
    {
        r = s.solve(in, 0);
        nt += r.newtonIters; gm += r.gammaIters;
    }
    st.us = (now() - t0) / reps * 1e6;
    st.newton = double(nt) / reps; st.gamma = double(gm) / reps;
    return st;
}
} // namespace

int main()
try
{
    const fs::path repo = fs::current_path();
    electrolyte::AqueousActivity::registerBuiltins();
    const Database db((repo / "data").string());    // sets the catalogue root

    const std::string restrictedBlock =
        "speciation { networkScope restricted;"
        " network ( water-dissociation CO2aq-formation CO3-formation );"
        " reason \"E1a-0 film-owned shape: the three equilibria of the film\"; }";

    std::cout << "# E1a-0 -- cost of ONE speciation, CO2-NaOH, T = 298.15 K, pH solved\n"
              << "# columns: model network m[mol/kg] C/Na | us unseeded | us seeded(+2% node)"
                 " | us seeded(+1e-6 FD trial) | newton/gamma steps (unseeded, node, FD)"
                 " | pH I\n";
    for (const std::string model : {"davies", "pitzerHMW"})
    for (int restricted = 0; restricted < 2; ++restricted)
    {
        SpeciationSolver solver(model);
        if (restricted)
            solver.applyNetworkScope(
                Dictionary::fromString(restrictedBlock)->subDict("speciation"));
        for (double m : {0.01, 0.1, 0.5, 1.0, 2.0})
        for (double f : {0.05, 0.25, 0.45})
        {
            const SpeciationInput in = state(m, f * m);
            const SpeciationResult base = solver.solve(in, 0);
            const int reps = model == "davies" ? 200 : 60;
            const Stat u = timeSolve(solver, in, nullptr, reps);
            const SpeciationResult nb = solver.solve(state(1.02 * m, 1.02 * f * m), 0);
            // seed from the NEIGHBOUR, solve at the base state
            const Stat n = timeSolve(solver, in, &nb, reps);
            const SpeciationResult fd = solver.solve(state(m * (1 + 1e-6), f * m), 0);
            const Stat d = timeSolve(solver, in, &fd, reps);
            std::printf("%-9s %-10s m=%-5.2f f=%-4.2f | %9.1f | %9.1f | %9.1f |"
                        " %4.1f/%3.1f  %4.1f/%3.1f  %4.1f/%3.1f | pH %.3f I %.4f\n",
                        model.c_str(), restricted ? "restricted" : "full", m, f,
                        u.us, n.us, d.us, u.newton, u.gamma, n.newton, n.gamma,
                        d.newton, d.gamma, base.pH, base.I);
        }
    }

    std::cout << "\n# FD conditioning: central difference d ln c_OH / d ln Na and"
                 " d ln c_CO2aq / d ln T_HCO3 at m = 0.5, f = 0.25 (restricted)\n"
              << "# model | relative step h | unseeded (OH, CO2aq) | seeded from base (OH, CO2aq)\n";
    for (const std::string model : {"davies", "pitzerHMW"})
    {
        SpeciationSolver solver(model);
        solver.applyNetworkScope(
            Dictionary::fromString(restrictedBlock)->subDict("speciation"));
        const double m = 0.5, f = 0.25;
        const SpeciationResult base = solver.solve(state(m, f * m), 0);
        auto d = [&](double h, bool seeded, double& dOH, double& dCO2)
        {
            auto run = [&](double Na, double C)
            {
                SpeciationInput in = state(Na, C);
                if (seeded) in.seed = &base;
                return solver.solve(in, 0);
            };
            const SpeciationResult a = run(m * (1 + h), f * m), b = run(m * (1 - h), f * m);
            dOH = (std::log(molality(a, "OH")) - std::log(molality(b, "OH")))
                / (std::log(1 + h) - std::log(1 - h));
            const SpeciationResult c = run(m, f * m * (1 + h)), e = run(m, f * m * (1 - h));
            dCO2 = (std::log(molality(c, "CO2aq")) - std::log(molality(e, "CO2aq")))
                 / (std::log(1 + h) - std::log(1 - h));
        };
        double ref1 = 0, ref2 = 0;
        d(1e-4, true, ref1, ref2);
        for (double h : {1e-2, 1e-3, 1e-4, 1e-5, 1e-6, 1e-7, 1e-8, 1e-9})
        {
            double u1, u2, s1, s2;
            d(h, false, u1, u2); d(h, true, s1, s2);
            std::printf("%-9s h=%.0e | %.9f  %.9f | %.9f  %.9f | err vs h=1e-4 seeded:"
                        " unseeded %.1e %.1e, seeded %.1e %.1e\n",
                        model.c_str(), h, u1, u2, s1, s2, std::fabs(u1 - ref1),
                        std::fabs(u2 - ref2), std::fabs(s1 - ref1), std::fabs(s2 - ref2));
        }
    }
    return 0;
}
catch (const std::exception& e)
{
    std::cerr << "ERROR " << e.what() << "\n";
    return 1;
}
