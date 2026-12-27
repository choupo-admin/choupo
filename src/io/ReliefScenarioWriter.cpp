/*---------------------------------------------------------------------------*\
       \|/       C hemicals     | Open-source, glass-box chemical process simulator
      \\|//      H eat-transfer | https://choupo.org
     \\\|///     O perations    |
      \\|//      U nits         | Copyright (C) 2026 Vítor Geraldes
       \|/       P roperties    | Licence: GPL-3.0-or-later
        |        O ptimization  |
       /|\                      |
-------------------------------------------------------------------------------
    SPDX-License-Identifier: GPL-3.0-or-later
    Credit and attribution: see AUTHORS
    Required legal notices:  see NOTICE
\*---------------------------------------------------------------------------*/

#include "ReliefScenarioWriter.H"

#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace fs = std::filesystem;

namespace Choupo {
namespace ReliefScenarioWriter {

namespace {

//  RFC 4180, and only when needed, as `equipmentList.csv` does.
std::string field(const std::string& s)
{
    if (s.find_first_of(",\"\n") == std::string::npos) return s;
    std::string o = "\"";
    for (char c : s) { if (c == '"') o += '"'; o += c; }
    return o + "\"";
}

//  A number the cause was computed with; empty where there is none.
std::string num(scalar v)
{
    if (!(v > 0.0)) return {};
    std::ostringstream o;
    o << std::defaultfloat << std::setprecision(10) << v;
    return o.str();
}

} // namespace

std::size_t write(const std::string& caseRoot, const SimulationResult& result,
                  int verbosity)
{
    std::ostringstream t;
    std::size_t n = 0;
    for (const auto& [id, sz] : result.sizings)
    {
        if (!sz.relief.present()) continue;
        const auto& r = sz.relief;
        const std::string head = field(id) + "," + field(r.protects) + ","
            + r.side + "," + num(r.Pset_g * 1e-5) + ",";
        for (const auto& s : r.scenarios)
        {
            t << head << s.scenario << "," << field(s.status) << "," << s.bound
              << "," << s.prefix << "," << field(s.stream) << "," << s.phase
              << "," << num(s.W_kg_h) << "," << num(s.P1_Pa * 1e-5) << ","
              << num(s.T1_K) << "," << num(s.A_mm2) << "," << field(s.note)
              << "\n";
            ++n;
        }
        for (const auto& a : r.absent)
        {
            t << head << a.scenario << "," << field(a.status) << ",,,,,,,,,"
              << field(a.reason) << "\n";
            ++n;
        }
    }
    if (n == 0) return 0;
    const fs::path file = fs::path(caseRoot) / "reports" / "equipment"
                        / "reliefScenarios.csv";
    std::error_code ec;
    fs::create_directories(file.parent_path(), ec);
    std::ofstream f(file.string(), std::ios::out | std::ios::trunc);
    if (!f.is_open())
        throw std::runtime_error("relief scenarios: cannot open "
                                 + file.string());
    f << "valve,protects,side,P_set_barg,scenario,status,bound,prefix,stream,"
         "phase,W_kg_h,P1_bar_abs,T1_K,A_mm2,note\n" << t.str();
    if (verbosity >= 2)
        std::cout << "  [relief] causes of overpressure ->"
                     " reports/equipment/reliefScenarios.csv  (" << n
                  << " rows; regenerated whole)\n";
    return n;
}

} // namespace ReliefScenarioWriter
} // namespace Choupo
