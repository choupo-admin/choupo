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
    This file is part of Choupo.  See PinchPass.H for the full notice.

    SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "PinchPass.H"

#include "core/Advisory.H"
#include "result/EnergyItems.H"   // unitHeatDuties, isProcessToProcessExchanger

#include "core/Dictionary.H"
#include "streams/UtilityCircuit.H"
#include "result/SimulationResult.H"
#include "core/Units.H"

#include <algorithm>
#include <cmath>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <map>
#include <set>
#include <sstream>
#include <stdexcept>
#include <vector>

namespace Choupo {

namespace {

//  One straight segment of the stream population (hypothesis: constant CP
//  per segment -- see the header).  Temperatures in K, CP in W/K.
struct Segment
{
    std::string unit;
    bool   hot = false;      // hot = being COOLED (a heat source)
    scalar Tlo = 0.0, Thi = 0.0;   // actual temperatures, Tlo < Thi
    scalar CP  = 0.0;              // |Q| / (Thi - Tlo)  [W/K]
};

//  Composite curve of one population: piecewise-linear H(T), built from the
//  boundary temperatures upward.  Returns (T, H) points with H in W,
//  H = 0 at the curve's cold end.
std::vector<std::pair<scalar, scalar>>
composite(const std::vector<Segment>& segs, bool hot, scalar shift)
{
    std::set<scalar> Ts;
    for (const auto& s : segs)
        if (s.hot == hot) { Ts.insert(s.Tlo + shift); Ts.insert(s.Thi + shift); }
    std::vector<std::pair<scalar, scalar>> pts;
    if (Ts.empty()) return pts;
    std::vector<scalar> T(Ts.begin(), Ts.end());
    scalar H = 0.0;
    pts.emplace_back(T.front(), 0.0);
    for (std::size_t i = 0; i + 1 < T.size(); ++i)
    {
        scalar cp = 0.0;
        const scalar mid = 0.5 * (T[i] + T[i + 1]) - shift;
        for (const auto& s : segs)
            if (s.hot == hot && s.Tlo <= mid && mid <= s.Thi) cp += s.CP;
        H += cp * (T[i + 1] - T[i]);
        pts.emplace_back(T[i + 1], H);
    }
    return pts;
}

//  A CSV cell for a number, at the precision the curves file uses.
std::string num(scalar v)
{
    std::ostringstream o;
    o << std::setprecision(10) << v;
    return o.str();
}

} // anonymous

PinchPass::PinchPass(const DictPtr& dict)
{
    if (dict)
    {
        //  Temperature DIFFERENCES: `10 C` is refused, not read as 283.15 K
        //  (Dims::temperature cannot tell the two apart; DEV.md 4c C454).
        dTmin_       = dict->lookupTemperatureDifferenceOrDefault("dTmin", 10.0);
        latentWidth_ = dict->lookupTemperatureDifferenceOrDefault("latentWidth", 1.0);
    }
    if (dTmin_ <= 0.0)
        throw std::runtime_error("pinchPass: dTmin must be positive"
            " (a zero approach makes every match infinitely large).");
}

int PinchPass::run(SimulationResult& result)
{
    // ---- 1. the stream population, from the converged result ---------------
    //  Hypothesis (header): each duty-carrying unit contributes ONE segment
    //  between its first non-utility inlet's T and first non-utility
    //  outlet's T, at CP = |Q| / |dT|.
    auto processT = [&](const std::vector<std::string>& names) -> scalar
    {
        for (const auto& n : names)
        {
            auto it = result.streams.find(n);
            if (it == result.streams.end()) continue;
            if (it->second.category == "utility") continue;
            return it->second.T;
        }
        return -1.0;
    };

    //  THE POPULATION IS PUBLISHED, AND SO IS WHAT IT LEAVES OUT (2026-10-25,
    //  DEV.md 4c C150 R16).  This pass reads the generic `Q` KPI, which only
    //  heater / phaseChanger / isothermalFlash / heatExchanger publish; every
    //  other heat duty the plant carries -- a column's reboiler and
    //  condenser, a reactor's Q_kW, a crystalliser's cooling -- has its ONE
    //  home in `reporting::unitHeatDuties` and was simply absent, so the
    //  printed "targets" were those of an incomplete population with nothing
    //  saying so.  Now every boundary heat duty is either a SEGMENT below or
    //  an EXCLUDED row with its reason, the targets are labelled as the
    //  targets of the extracted segments, and both lists go to
    //  reports/pinch/population.csv.  No duty is added to the population
    //  here: which of them to extract, and how (a column's two ports as two
    //  slices, a reactor at which temperature), is a methodology decision
    //  this slice names rather than takes.
    //
    //  A PROCESS-TO-PROCESS EXCHANGER IS HEAT ALREADY RECOVERED.  Its `Q` used
    //  to enter as ONE hot segment (its cold side never seen) and to be
    //  counted as current COOLING, so the "integration could recover" line
    //  offered the recovered heat as a further saving.  It now enters as BOTH
    //  its sides -- the streams the pinch method extracts from an existing
    //  match -- and its duty is counted in neither current-utility sum, nor
    //  in the utility-placement violations below.
    //  A UTILITY IS NOT A PROCESS STREAM (2026-11-05, DEV.md 4c C230).  The
    //  streams that are a service, from the two sources the engine already
    //  owns and no name test: a stream tagged `category` utility, and the
    //  stream pairs of the case's declared `utilities` circuits
    //  (`utilityCircuits::circuitOfStream`, the ONE home of that attribution).
    std::map<std::string, std::string> serviceOf;       // stream -> label
    for (const auto& kv : result.streams)
        if (kv.second.category == "utility")
            serviceOf[kv.first] = "category " + kv.second.category;
    for (const auto& kv : result.utilityCircuitOf)
        if (!kv.second.empty()) serviceOf[kv.first] = "circuit " + kv.second;
    try
    {
        if (std::filesystem::exists("system/flowsheetDict"))
        {
            const DictPtr fd = Dictionary::fromFile("system/flowsheetDict");
            const auto circuits = utilityCircuits::read(fd);
            for (const auto& kv : utilityCircuits::circuitOfStream(
                     circuits, result.boundaryAliasOf))
                serviceOf[kv.first] = "circuit " + kv.second;
        }
    }
    catch (const std::exception&) {}
    int nUtilitySides = 0;

    struct PopRow
    {
        std::string unit, kpi, role, side, reason;
        scalar Tin = 0.0, Tout = 0.0, Q = 0.0, CP = 0.0;
    };
    std::vector<PopRow> population;

    std::vector<Segment> segs;
    std::vector<bool> recovered;            // per segment: an exchanger side
    scalar heatCur = 0.0, coolCur = 0.0;    // raw unintegrated duties [W]
    scalar excludedW = 0.0;
    int    nExcluded = 0;
    auto addSegment = [&](const std::string& unit, scalar Tin, scalar Tout,
                          scalar Qabs, bool hotByDuty, bool isRecovered,
                          const std::string& side)
    {
        Segment s;
        s.unit = unit;
        const scalar dT = Tout - Tin;
        PopRow r;
        r.unit = unit; r.kpi = "Q"; r.Tin = Tin; r.Tout = Tout;
        if (std::abs(dT) < latentWidth_)
        {
            //  Near-isothermal duty (latent): a slice of width latentWidth_
            //  centred on the unit temperature -- the standard treatment.
            const scalar Tc = 0.5 * (Tin + Tout);
            s.hot = hotByDuty;
            s.Tlo = Tc - 0.5 * latentWidth_;
            s.Thi = Tc + 0.5 * latentWidth_;
            s.CP  = Qabs / latentWidth_;
            r.reason = "near-isothermal: a latent slice of latentWidth";
        }
        else
        {
            s.hot = dT < 0.0;                       // cooled -> heat source
            s.Tlo = std::min(Tin, Tout);
            s.Thi = std::max(Tin, Tout);
            s.CP  = Qabs / std::abs(dT);
        }
        if (!isRecovered) (s.hot ? coolCur : heatCur) += Qabs;
        r.role = isRecovered ? "recovered" : "segment";
        r.side = side.empty() ? (s.hot ? "hot" : "cold") : side;
        r.Q = (s.hot ? -1.0 : 1.0) * Qabs;
        r.CP = s.CP;
        population.push_back(r);
        segs.push_back(std::move(s));
        recovered.push_back(isRecovered);
    };
    auto exclude = [&](const std::string& unit, const std::string& kpi,
                       scalar W, const std::string& reason)
    {
        PopRow r;
        r.unit = unit; r.kpi = kpi; r.role = "excluded"; r.Q = W;
        r.reason = reason;
        population.push_back(r);
        excludedW += std::abs(W);
        ++nExcluded;
    };
    //  A DUTY BELOW 1e-9 OF THE PLANT'S OWN LARGEST DUTY IS ROUND-OFF (the
    //  rule the energy report states, EnergyBalanceReport.cpp, C390: "a duty
    //  below 1e-9 of the larger stream enthalpy is round-off"; here the
    //  plant's largest heat duty is the scale, which is never larger than
    //  that enthalpy flow, so this floor is the stricter of the two).  An
    //  adiabatic bed whose outlet T is solved to the Newton tolerance
    //  publishes Q_kW = -2.5e-7 kW, which passed the absolute 1e-6 W floor
    //  and became three "excluded boundary duties" of 0.0000 kW in the
    //  ammonia converter.  The absolute 1e-6 W floor stays for tiny plants.
    scalar maxDutyW = 0.0;
    for (const auto& u : result.topology)
    {
        auto ku = result.kpis.find(u.name);
        if (ku == result.kpis.end()) continue;
        auto q0 = ku->second.find("Q");
        if (q0 != ku->second.end()) maxDutyW = std::max(maxDutyW, std::abs(q0->second));
        for (const auto& d : reporting::unitHeatDuties(ku->second, u.name,
                     reporting::partsOf(result.columnParts, u.name)))
            maxDutyW = std::max(maxDutyW, std::abs(d.W));
    }
    const scalar noiseW = std::max(1.0e-6, 1.0e-9 * maxDutyW);
    for (const auto& u : result.topology)
    {
        auto ku = result.kpis.find(u.name);
        if (ku == result.kpis.end()) continue;
        const auto& kp = ku->second;
        auto q = kp.find("Q");
        const bool hasQ = q != kp.end() && std::abs(q->second) >= noiseW;
        const bool exchanger = reporting::isProcessToProcessExchanger(u.type);
        if (hasQ && exchanger)
        {
            //  Does one side of this exchanger run on a service?  The
            //  service stream's own temperature says which side it is (the
            //  closer of the two sides' terminal temperatures).
            std::string svcIn, svcOut, svcWhy;
            for (const auto& n : u.ins)
            { auto it = serviceOf.find(n);
              if (it != serviceOf.end() && svcIn.empty())
              { svcIn = n; svcWhy = it->second; } }
            for (const auto& n : u.outs)
            { auto it = serviceOf.find(n);
              if (it != serviceOf.end() && svcOut.empty()) svcOut = n; }
            auto f0 = [&](const char* k) -> scalar
            { auto it = kp.find(k); return it == kp.end() ? -1.0 : it->second; };
            const scalar Thi0 = f0("T_hot_in"),  Tho0 = f0("T_hot_out");
            const scalar Tci0 = f0("T_cold_in"), Tco0 = f0("T_cold_out");
            if (!svcIn.empty() && !svcOut.empty() && Thi0 > 0.0 && Tho0 > 0.0
                && Tci0 > 0.0 && Tco0 > 0.0)
            {
                const scalar Ts = result.streams.at(svcIn).T;
                const bool utilIsCold =
                    std::abs(Ts - Tci0) <= std::abs(Ts - Thi0);
                const scalar Qabs = std::abs(q->second);
                //  the PROCESS side enters as an ordinary segment, and its
                //  duty is the current utility use (not recovered heat)
                if (utilIsCold)
                    addSegment(u.name + " [hot side]", Thi0, Tho0, Qabs,
                               true, false, "hot");
                else
                    addSegment(u.name + " [cold side]", Tci0, Tco0, Qabs,
                               false, false, "cold");
                PopRow r;
                r.unit = u.name + (utilIsCold ? " [cold side]" : " [hot side]");
                r.kpi = "Q"; r.role = "utility";
                r.side = utilIsCold ? "cold" : "hot";
                r.Tin = utilIsCold ? Tci0 : Thi0;
                r.Tout = utilIsCold ? Tco0 : Tho0;
                r.Q = (utilIsCold ? 1.0 : -1.0) * Qabs;
                r.reason = "served by a declared utility (" + svcWhy + ", stream "
                           + svcIn + " -> " + svcOut + "): a utility is not a"
                             " process stream, so it is not in the population";
                population.push_back(r);
                ++nUtilitySides;
                continue;
            }
            auto f = [&](const char* k) -> scalar
            { auto it = kp.find(k); return it == kp.end() ? -1.0 : it->second; };
            const scalar Thi = f("T_hot_in"),  Tho = f("T_hot_out");
            const scalar Tci = f("T_cold_in"), Tco = f("T_cold_out");
            if (Thi > 0.0 && Tho > 0.0 && Tci > 0.0 && Tco > 0.0)
            {
                addSegment(u.name + " [hot side]",  Thi, Tho,
                           std::abs(q->second), true,  true, "hot");
                addSegment(u.name + " [cold side]", Tci, Tco,
                           std::abs(q->second), false, true, "cold");
            }
            else
                exclude(u.name, "Q", q->second, "a process-to-process"
                        " exchanger publishing no per-side temperatures");
            continue;
        }
        bool tookGeneric = false;
        if (hasQ)
        {
            const scalar Tin  = processT(u.ins);
            const scalar Tout = processT(u.outs);
            if (Tin > 0.0 && Tout > 0.0)
            {
                addSegment(u.name, Tin, Tout, std::abs(q->second),
                           q->second < 0.0, false, "");
                tookGeneric = true;
            }
            else
            {
                exclude(u.name, "Q", q->second, "no process-side inlet and"
                        " outlet temperature to place it at");
                tookGeneric = true;     // its Q_kW twin is the same duty
            }
        }
        if (exchanger) continue;        // recovered heat, never a boundary duty
        for (const auto& d : reporting::unitHeatDuties(kp, u.name,
                     reporting::partsOf(result.columnParts, u.name)))
        {
            if (std::abs(d.W) < noiseW) continue;
            if (tookGeneric && d.port.empty()) continue;   // the Q_kW twin
            exclude(u.name, d.kpi, d.W, "a boundary heat duty published as `"
                    + d.kpi + "`; this pass reads only the generic `Q` of a"
                      " unit with a process inlet and outlet");
        }
    }

    //  The population, printed before anything is computed from it.
    std::cout << "[pinch] population: " << segs.size() << " segment"
              << (segs.size() == 1 ? "" : "s")
              << " extracted (generic duty `Q` on a process inlet/outlet;"
                 " an exchanger's two sides as recovered heat)\n";
    for (const auto& r : population)
    {
        if (r.role == "excluded") continue;
        if (r.role == "utility")
        {
            std::cout << "[pinch]   utility   " << r.unit << "  " << r.side
                      << "  " << r.Tin << " -> " << r.Tout << " K  "
                      << r.Q / 1.0e3 << " kW  (" << r.reason << ")\n";
            continue;
        }
        std::cout << "[pinch]   " << r.role << "  " << r.unit << "  "
                  << r.side << "  " << r.Tin << " -> " << r.Tout << " K  "
                  << r.Q / 1.0e3 << " kW  CP " << r.CP / 1.0e3 << " kW/K"
                  << (r.reason.empty() ? "" : "  (" + r.reason + ")") << "\n";
    }
    if (nExcluded > 0)
    {
        std::cout << "[pinch] NOT in the population: " << nExcluded
                  << " heat dut" << (nExcluded == 1 ? "y" : "ies") << ", "
                  << excludedW / 1.0e3 << " kW in all -- the targets below"
                     " are NOT the plant's:\n";
        for (const auto& r : population)
            if (r.role == "excluded")
                std::cout << "[pinch]   excluded  " << r.unit << "  " << r.kpi
                          << " = " << r.Q / 1.0e3 << " kW  -- " << r.reason
                          << "\n";
        std::ostringstream m;
        m << nExcluded << " boundary heat dut" << (nExcluded == 1 ? "y" : "ies")
          << " (" << excludedW / 1.0e3 << " kW) are not in the pinch"
             " population, so Q_H,min / Q_C,min are the targets of the "
          << segs.size() << " extracted segment"
          << (segs.size() == 1 ? "" : "s")
          << ", not of the plant (reports/pinch/population.csv lists them)";
        AdvisoryLog::instance().add("validity", "warning", "pinchPass",
                                    m.str() + ".");
    }
    {
        namespace fs = std::filesystem;
        fs::create_directories("reports/pinch");
        std::ofstream pcsv("reports/pinch/population.csv");
        pcsv << "unit,kpi,role,side,T_in_K,T_out_K,Q_kW,CP_kW_K,reason\n"
             << std::setprecision(10);
        for (const auto& r : population)
            pcsv << r.unit << "," << r.kpi << "," << r.role << "," << r.side
                 << "," << (r.role == "excluded" ? std::string() : num(r.Tin))
                 << "," << (r.role == "excluded" ? std::string() : num(r.Tout))
                 << "," << r.Q / 1.0e3 << ","
                 << (r.role == "excluded" ? std::string() : num(r.CP / 1.0e3))
                 << "," << r.reason << "\n";
    }
    if (segs.empty())
    {
        std::cout << "[pinch] no duty-carrying units with process-side"
                     " temperatures -- nothing to target.\n";
        return 0;
    }

    // ---- 2. the problem table (Linnhoff & Flower 1978), printed ------------
    //  Shifted temperatures: hot - dTmin/2, cold + dTmin/2, so feasibility
    //  in the table means a real approach of at least dTmin.
    const scalar hs = -0.5 * dTmin_, cs = +0.5 * dTmin_;
    std::set<scalar, std::greater<scalar>> bounds;
    for (const auto& s : segs)
    {
        const scalar sh = s.hot ? hs : cs;
        bounds.insert(s.Tlo + sh);
        bounds.insert(s.Thi + sh);
    }
    std::vector<scalar> T(bounds.begin(), bounds.end());   // descending

    std::cout << "[pinch] problem table (Linnhoff-Flower), dTmin = "
              << dTmin_ << " K; shifted T* = T_hot - dTmin/2 = T_cold +"
                 " dTmin/2\n"
              << "[pinch]   interval        T* hi     T* lo   sumCP_hot"
                 "  sumCP_cold    dH [kW]   cascade [kW]\n";
    scalar cascade = 0.0, minCascade = 0.0;
    scalar Tpinch = T.empty() ? 0.0 : T.front();
    std::vector<scalar> cum;      // cascade AFTER each interval
    //  One row of the published problem table (reports/pinch/problemTable.csv):
    //  the console prints the same numbers, the page draws THIS file.
    struct TableRow
    {
        scalar Thi = 0.0, Tlo = 0.0, cpH = 0.0, cpC = 0.0, dH = 0.0;
        scalar casIn = 0.0, casOut = 0.0;
        std::string hotUnits, coldUnits;
    };
    std::vector<TableRow> table;
    for (std::size_t i = 0; i + 1 < T.size(); ++i)
    {
        const scalar mid = 0.5 * (T[i] + T[i + 1]);
        scalar cpH = 0.0, cpC = 0.0;
        TableRow tr;
        for (const auto& s : segs)
        {
            const scalar sh = s.hot ? hs : cs;
            if (s.Tlo + sh <= mid && mid <= s.Thi + sh)
            {
                (s.hot ? cpH : cpC) += s.CP;
                std::string& names = s.hot ? tr.hotUnits : tr.coldUnits;
                names += (names.empty() ? "" : ";") + s.unit;
            }
        }
        const scalar dH = (cpH - cpC) * (T[i] - T[i + 1]);   // surplus > 0
        tr.Thi = T[i]; tr.Tlo = T[i + 1]; tr.cpH = cpH; tr.cpC = cpC;
        tr.dH = dH; tr.casIn = cascade;
        cascade += dH;
        tr.casOut = cascade;
        table.push_back(std::move(tr));
        cum.push_back(cascade);
        std::cout << "[pinch]   " << std::setw(8) << (i + 1)
                  << std::fixed << std::setprecision(2)
                  << std::setw(10) << T[i] << std::setw(10) << T[i + 1]
                  << std::setw(12) << cpH / 1.0e3
                  << std::setw(12) << cpC / 1.0e3
                  << std::setw(11) << dH / 1.0e3
                  << std::setw(15) << cascade / 1.0e3 << "\n";
        std::cout.unsetf(std::ios::fixed);
        if (cascade < minCascade - 1.0e-9)
        {
            minCascade = cascade;
            Tpinch = T[i + 1];
        }
    }
    std::cout.precision(6);                           // the table's setprecision(2) must not leak
    const scalar QHmin = -minCascade + 0.0;           // >= 0 (+0.0: never "-0")
    const scalar QCmin = cascade + QHmin;

    //  THE CASCADE DECIDES WHAT KIND OF PROBLEM THIS IS (DEV.md 4c C234).  The
    //  corrected cascade (the heat flow at each interval boundary once
    //  Q_H,min is fed in at the top) is >= 0 everywhere and touches zero where
    //  the problem is limited.  A zero at an INTERIOR boundary is a pinch (two
    //  or more: several pinches); zeros only at the two ENDS mean no pinch --
    //  a THRESHOLD problem, no hot utility (top zero) or no cold utility
    //  (bottom zero) -- and a "pinch at T*" line there would only be the top
    //  or the bottom of the range.  The interior zeros are looked for in the
    //  whole corrected cascade, never read off the single minimum.
    const std::size_t nB = T.size();                  // boundaries 0..nB-1
    scalar throughput = 0.0;
    for (const auto& tr : table) throughput += std::abs(tr.dH);
    const scalar zeroTol = 1.0e-9 * throughput + 1.0e-6;     // [W]
    auto corrected = [&](std::size_t k) -> scalar
    { return (k == 0 ? 0.0 : cum[k - 1]) + QHmin; };
    std::vector<std::size_t> interiorZeros;
    for (std::size_t k = 1; k + 1 < nB; ++k)
        if (std::abs(corrected(k)) <= zeroTol) interiorZeros.push_back(k);
    const bool topZero    = QHmin <= zeroTol;
    const bool bottomZero = nB >= 2 && std::abs(corrected(nB - 1)) <= zeroTol;
    const int nPinches = static_cast<int>(interiorZeros.size());
    std::string problemClass;
    int classCode = 0;
    if (nPinches == 1)      { problemClass = "interiorPinch";   classCode = 1; }
    else if (nPinches > 1)  { problemClass = "severalPinches";  classCode = 2; }
    else if (topZero && bottomZero)
                            { problemClass = "thresholdNoUtility";      classCode = 5; }
    else if (topZero)       { problemClass = "thresholdNoHotUtility";   classCode = 3; }
    else                    { problemClass = "thresholdNoColdUtility";  classCode = 4; }
    const bool hasPinch = nPinches > 0;
    //  With a pinch, T_pinch is the first (hottest) interior zero; the single
    //  minimum alone would put it at the top of the range whenever Q_H,min = 0.
    if (hasPinch) Tpinch = T[interiorZeros.front()];

    {
        namespace fs = std::filesystem;
        fs::create_directories("reports/pinch");
        std::ofstream tcsv("reports/pinch/problemTable.csv");
        tcsv << "interval,T_star_hi_K,T_star_lo_K,sumCP_hot_kW_K,"
                "sumCP_cold_kW_K,dH_kW,cascade_in_kW,cascade_out_kW,"
                "corrected_in_kW,corrected_out_kW,boundary_out,hot_streams,"
                "cold_streams\n" << std::setprecision(10);
        for (std::size_t i = 0; i < table.size(); ++i)
        {
            const auto& tr = table[i];
            std::string tag;
            if (i + 2 == nB) tag = bottomZero ? "bottomZero" : "bottom";
            else if (std::abs(corrected(i + 1)) <= zeroTol) tag = "pinch";
            tcsv << i + 1 << "," << tr.Thi << "," << tr.Tlo << ","
                 << tr.cpH / 1.0e3 << "," << tr.cpC / 1.0e3 << ","
                 << tr.dH / 1.0e3 << "," << tr.casIn / 1.0e3 << ","
                 << tr.casOut / 1.0e3 << ","
                 << corrected(i) / 1.0e3 << "," << corrected(i + 1) / 1.0e3
                 << "," << tag << "," << tr.hotUnits << ","
                 << tr.coldUnits << "\n";
        }
    }

    scalar sumHot = 0.0, sumCold = 0.0;                    // [W]
    for (const auto& s : segs)
        (s.hot ? sumHot : sumCold) += s.CP * (s.Thi - s.Tlo);
    const scalar QrecMax = sumHot - QCmin;                 // = sumCold - QHmin
    if (std::abs((sumCold - QHmin) - QrecMax) > 1.0e-6 * (1.0 + sumHot))
        AdvisoryLog::instance().add("validity", "warning", "pinchPass",
            "the two readings of the maximum heat recovery disagree"
            " (hot total - Q_C,min vs cold total - Q_H,min): the cascade does"
            " not close, which is a defect of the pass.");
    std::cout << "[pinch] CLASS: " << problemClass << " (" << nPinches
              << " interior pinch" << (nPinches == 1 ? "" : "es")
              << "; Q_H,min " << (topZero ? "= 0" : "> 0") << ", Q_C,min "
              << (bottomZero ? "= 0" : "> 0") << ") -> reports/pinch/"
                 "problemTable.csv, summary.csv\n";
    std::cout << "[pinch] maximum heat recovery Q_recovery,max = "
              << QrecMax / 1.0e3 << " kW (hot total " << sumHot / 1.0e3
              << " - Q_C,min = cold total " << sumCold / 1.0e3
              << " - Q_H,min); Q_H,min - Q_C,min = "
              << (QHmin - QCmin) / 1.0e3 << " kW = cold total - hot total\n";
    std::cout << "[pinch] targets of the " << segs.size() << " extracted"
                 " segment" << (segs.size() == 1 ? "" : "s")
              << (nExcluded > 0 ? " (NOT the plant's: " + std::to_string(nExcluded)
                                  + (nExcluded == 1 ? " heat duty" : " heat duties")
                                  + " excluded, listed above)"
                                : std::string(" (every boundary heat duty is"
                                              " in the population)"))
              << ": Q_H,min = " << QHmin / 1.0e3
              << " kW, Q_C,min = " << QCmin / 1.0e3 << " kW";
    if (hasPinch)
    {
        std::cout << ", pinch at T* = " << Tpinch << " K (hot " << Tpinch - hs
                  << " K / cold " << Tpinch - cs << " K)";
        if (nPinches > 1)
        {
            std::cout << "; further pinches at T* =";
            for (std::size_t j = 1; j < interiorZeros.size(); ++j)
                std::cout << " " << T[interiorZeros[j]];
            std::cout << " K -- the problem splits into independent sub-problems";
        }
        std::cout << "\n";
    }
    else
        std::cout << "; NO pinch (the cascade touches zero only at the "
                  << (topZero && bottomZero ? "top and the bottom of the range"
                      : topZero ? "top of the range" : "bottom of the range")
                  << ")\n";
    //  A THRESHOLD problem has no pinch (DEV.md 4c C230, C234).
    if (!hasPinch)
        std::cout << "[pinch] THRESHOLD problem (" << problemClass << "): "
                  << (topZero && bottomZero
                        ? "the streams exchange all their heat with each other"
                        : topZero
                        ? "no hot utility is needed and the cold-utility"
                          " target is the whole surplus"
                        : "no cold utility is needed and the hot-utility"
                          " target is the whole deficit")
                  << "; the temperature the candidate table and the"
                     " diagnostics below are measured from is only the "
                  << (topZero ? "top" : "bottom") << " of the range, not a"
                     " pinch\n";
    //  The current duties are the UTILITY-served ones: an exchanger's duty is
    //  heat already recovered and is in neither sum.
    std::cout << "[pinch] current (unintegrated) utility duties of the"
                 " extracted segments: heating "
              << heatCur / 1.0e3 << " kW vs target " << QHmin / 1.0e3
              << " kW; cooling " << coolCur / 1.0e3 << " kW vs target "
              << QCmin / 1.0e3 << " kW -- ";
    if (heatCur >= QHmin)
        std::cout << "integration of these segments could recover "
                  << (heatCur - QHmin) / 1.0e3 << " kW of heating.\n";
    else
        //  Below the target is possible only through an EXISTING match that
        //  runs closer than dTmin: the target is then a statement about the
        //  approach, never a saving.
        std::cout << "the current utilities are BELOW this dTmin's target by "
                  << (QHmin - heatCur) / 1.0e3 << " kW of heating: an existing"
                     " exchanger runs closer than dTmin, so this target is no"
                     " saving.\n";

    // ---- 3. composite curves CSV -------------------------------------------
    namespace fs = std::filesystem;
    fs::create_directories("reports/pinch");
    std::ofstream csv("reports/pinch/compositeCurves.csv");
    csv << "curve,T_K,H_kW\n" << std::setprecision(10);
    auto emit = [&](const char* name, bool hot, scalar shift)
    {
        for (const auto& [Tp, H] : composite(segs, hot, shift))
            csv << name << "," << Tp << "," << H / 1.0e3 << "\n";
    };
    emit("hot",         true,  0.0);
    emit("cold",        false, 0.0);
    emit("hotShifted",  true,  hs);
    emit("coldShifted", false, cs);

    // ---- 4. P2: the candidate-match analysis table -------------------------
    //  (Linnhoff & Hindmarsh 1983 design-method rules as ANALYSIS -- the
    //  table names what the physics ADMITS per region; it recommends no
    //  network, and no row is ever called "optimal".  Hypotheses: header.)
    const scalar TpHot  = Tpinch - hs;   // pinch on the hot/cold scales
    const scalar TpCold = Tpinch - cs;

    //  Clip a segment to one side of the pinch (its own scale's pinch T).
    auto clip = [](const Segment& s, scalar Tp, bool above)
        -> std::pair<bool, Segment>
    {
        Segment c = s;
        if (above) c.Tlo = std::max(s.Tlo, Tp);
        else       c.Thi = std::min(s.Thi, Tp);
        return { c.Thi - c.Tlo > 1.0e-9, c };
    };

    //  THE TARGETS OF A POPULATION, recomputed from scratch (third external
    //  review, 2026-11-25).  The clipping above uses the FIRST pinch only, so
    //  with several pinches a pair could be feasible at dTmin and still cross
    //  a later pinch, turning the targets 0/10 kW into 5/15 kW unflagged.
    //  Rather than clip by every pinch, each candidate is judged by the thing
    //  that matters: the targets of the population AFTER the match.  The
    //  match is the counter-current one the Q_max bound assumes: the hot
    //  stream is cooled from its top, the cold stream heated from its
    //  bottom, by Q on both.  Same problem-table arithmetic as above.
    auto targetsOf = [&](const std::vector<Segment>& pop)
        -> std::pair<scalar, scalar>
    {
        std::set<scalar, std::greater<scalar>> bd;
        for (const auto& q : pop)
        {
            const scalar sh = q.hot ? hs : cs;
            bd.insert(q.Tlo + sh); bd.insert(q.Thi + sh);
        }
        std::vector<scalar> Tb(bd.begin(), bd.end());
        scalar cas = 0.0, mn = 0.0;
        for (std::size_t i = 0; i + 1 < Tb.size(); ++i)
        {
            const scalar mid = 0.5 * (Tb[i] + Tb[i + 1]);
            scalar a = 0.0, b = 0.0;
            for (const auto& q : pop)
            {
                const scalar sh = q.hot ? hs : cs;
                if (q.Tlo + sh <= mid && mid <= q.Thi + sh)
                    (q.hot ? a : b) += q.CP;
            }
            cas += (a - b) * (Tb[i] - Tb[i + 1]);
            mn = std::min(mn, cas);
        }
        return { -mn + 0.0, cas - mn };
    };
    //  The population with `Q` [W] moved from hot piece H to cold piece C.
    auto afterMatch = [&](const Segment& H, const Segment& C, scalar Q)
    {
        std::vector<Segment> out;
        bool dropH = false, dropC = false;
        for (const auto& q : segs)
        {
            const bool isH = !dropH && q.hot && q.unit == H.unit
                && q.Tlo <= H.Tlo + 1.0e-9 && q.Thi >= H.Thi - 1.0e-9;
            const bool isC = !dropC && !q.hot && q.unit == C.unit
                && q.Tlo <= C.Tlo + 1.0e-9 && q.Thi >= C.Thi - 1.0e-9;
            if (!isH && !isC) { out.push_back(q); continue; }
            //  cut the matched interval out of the segment, keep the rest
            const scalar a = isH ? H.Thi - Q / q.CP : C.Tlo;
            const scalar b = isH ? H.Thi            : C.Tlo + Q / q.CP;
            (isH ? dropH : dropC) = true;
            Segment lo = q, hi = q;
            lo.Thi = std::min(q.Thi, a);
            hi.Tlo = std::max(q.Tlo, b);
            if (lo.Thi - lo.Tlo > 1.0e-9) out.push_back(lo);
            if (hi.Thi - hi.Tlo > 1.0e-9) out.push_back(hi);
        }
        return out;
    };
    const auto baseTargets = targetsOf(segs);
    const scalar penTol = 1.0e-9 * throughput + 1.0e-6;       // [W]

    struct Row
    {
        std::string region, hotU, coldU, feas, rule, limit, rec;
        scalar Qmax = 0.0, penalty = 0.0, QmaxMER = 0.0;
        bool mer = true;
    };
    std::vector<Row> rows;
    std::size_t admissible = 0, merCompatible = 0;

    for (const bool above : { true, false })
    {
        for (const auto& h : segs)
        {
            if (!h.hot) continue;
            auto [okH, H] = clip(h, TpHot, above);
            if (!okH) continue;
            for (const auto& c : segs)
            {
                if (c.hot) continue;
                auto [okC, C] = clip(c, TpCold, above);
                if (!okC) continue;

                Row r;
                r.region = above ? "abovePinch" : "belowPinch";
                r.hotU = H.unit;
                r.coldU = C.unit;

                //  The CP rule binds only AT the pinch: above, both
                //  segments must start there; below, both must end there.
                const bool pinchMatch = above
                    ? (std::abs(H.Tlo - TpHot) < 1.0e-6
                       && std::abs(C.Tlo - TpCold) < 1.0e-6)
                    : (std::abs(H.Thi - TpHot) < 1.0e-6
                       && std::abs(C.Thi - TpCold) < 1.0e-6);
                const bool cpOk = above ? (H.CP <= C.CP + 1.0e-9)
                                        : (H.CP + 1.0e-9 >= C.CP);
                if (!pinchMatch)
                    r.rule = "not a pinch match (CP rule does not bind)";
                else if (cpOk)
                    r.rule = above ? "pinch match: CP_hot <= CP_cold holds"
                                   : "pinch match: CP_hot >= CP_cold holds";
                else
                    r.rule = above
                        ? "pinch match: CP_hot <= CP_cold VIOLATED"
                        : "pinch match: CP_hot >= CP_cold VIOLATED";

                //  Exact counter-current bound of two straight segments at
                //  dTmin (end approaches suffice -- hypothesis, header).
                const scalar Qh = H.CP * (H.Thi - H.Tlo);
                const scalar Qc = C.CP * (C.Thi - C.Tlo);
                const scalar Qa = std::min(H.CP, C.CP)
                                * (H.Thi - C.Tlo - dTmin_);
                r.Qmax = std::max(0.0, std::min({ Qh, Qc, Qa }));
                r.feas = r.Qmax > 1.0e-9 ? "yes" : "no";
                if (r.Qmax <= 1.0e-9)
                    r.limit = "no feasible approach at dTmin";
                else if (Qa <= std::min(Qh, Qc) + 1.0e-9)
                    r.limit = "approach dTmin binds at an exchanger end";
                else if (Qh <= Qc)
                    r.limit = "hot stream duty exhausted";
                else
                    r.limit = "cold stream duty exhausted";

                //  Penalty at Q_max: the rise of the hot-utility target (=
                //  that of the cold one) once this match is made.  The
                //  largest duty that leaves the targets alone is found by
                //  bisection (the penalty is taken as non-decreasing in Q;
                //  an independent scan checks that in the test).
                r.penalty = 0.0; r.QmaxMER = r.Qmax; r.mer = true;
                if (r.Qmax > 1.0e-9)
                {
                    auto penaltyAt = [&, &hot = H, &cold = C](scalar Q) -> scalar
                    {
                        const auto t = targetsOf(afterMatch(hot, cold, Q));
                        return t.first - baseTargets.first;
                    };
                    r.penalty = penaltyAt(r.Qmax);
                    if (r.penalty <= penTol) r.penalty = 0.0;   // rounding, not a rise
                    r.mer = r.penalty <= penTol;
                    if (!r.mer)
                    {
                        scalar lo = 0.0, hi = r.Qmax;
                        for (int it = 0; it < 60; ++it)
                        {
                            const scalar m = 0.5 * (lo + hi);
                            (penaltyAt(m) <= penTol ? lo : hi) = m;
                        }
                        r.QmaxMER = lo < 1.0e-3 ? 0.0 : lo;   // [W]: below a milliwatt is the bisection tolerance, not a duty
                    }
                }
                if (r.Qmax <= 1.0e-9)
                    r.rec = "not admissible";
                else if (!r.mer)
                {
                    std::ostringstream o;
                    o << "temperature-feasible at dTmin but NOT compatible"
                         " with maximum energy recovery: the full "
                      << r.Qmax / 1.0e3 << " kW raises both utility targets"
                         " by " << r.penalty / 1.0e3 << " kW (at most "
                      << r.QmaxMER / 1.0e3 << " kW leaves them alone)";
                    r.rec = o.str();
                }
                else if (pinchMatch && !cpOk)
                    r.rec = "thermodynamically admissible candidate"
                            " (away from the pinch only)";
                else
                    r.rec = "thermodynamically admissible candidate";
                if (r.Qmax > 1.0e-9) ++admissible;
                if (r.Qmax > 1.0e-9 && r.mer) ++merCompatible;
                rows.push_back(std::move(r));
            }
        }
    }

    //  The coursework violation diagnostics, applied to the P1 population:
    //  heating demanded below the pinch / cooling demanded above it.
    scalar heatBelow = 0.0, coolAbove = 0.0;
    //  The table is a FEASIBILITY ASSESSMENT of each hot x cold pair on its
    //  own (DEV.md 4c C234): Q_max is the limit of THAT pair alone, so the
    //  column is not additive, and the CP rule compares CP_hot with CP_cold.
    std::cout << "[pinch] candidate matches: feasibility assessment of "
              << rows.size() << " hot x cold pair(s), " << admissible
              << " temperature-feasible, " << merCompatible
              << " of them compatible with maximum energy recovery at their"
                 " full Q_max (the others raise the utility targets: see the"
                 " penalty column); each Q_max is the limit of its own"
                 " pair, NOT additive -> reports/pinch/candidateMatches.csv\n";
    if (nPinches > 1)
        std::cout << "[pinch] SEVERAL PINCHES (" << nPinches << "): the"
                     " abovePinch/belowPinch labels and the CP rule refer to"
                     " the hottest one (T* = " << Tpinch << " K); whether a"
                     " match keeps the targets is decided for ALL pinches by"
                     " recomputing the targets after it (targetPenalty_kW).\n";
    //  Without a pinch the two lines below are not the coursework violations
    //  (the temperature they are measured from is an end of the range): they
    //  are the utility duty the TARGET says the problem does not need.
    const char* vioCool = hasPinch ? "VIOLATION cooler above the pinch:"
                                   : "EXCESS cold utility (threshold problem,"
                                     " no pinch):";
    const char* vioHeat = hasPinch ? "VIOLATION heater below the pinch:"
                                   : "EXCESS hot utility (threshold problem,"
                                     " no pinch):";
    for (std::size_t si = 0; si < segs.size(); ++si)
    {
        const Segment& s = segs[si];
        if (recovered[si]) continue;    // an exchanger side: no utility to misplace
        if (s.hot)
        {
            auto [ok, A] = clip(s, TpHot, true);
            if (!ok) continue;
            const scalar Q = A.CP * (A.Thi - A.Tlo);
            coolAbove += Q;
            std::cout << "[pinch]   " << vioCool
                      << " unit '" << s.unit << "' rejects "
                      << Q / 1.0e3 << " kW above " << TpHot
                      << " K -- the design method serves this by process"
                         " recovery, never a cold utility\n";
        }
        else
        {
            auto [ok, B] = clip(s, TpCold, false);
            if (!ok) continue;
            const scalar Q = B.CP * (B.Thi - B.Tlo);
            heatBelow += Q;
            std::cout << "[pinch]   " << vioHeat
                      << " unit '" << s.unit << "' draws "
                      << Q / 1.0e3 << " kW below " << TpCold
                      << " K -- the design method serves this by process"
                         " recovery, never a hot utility\n";
        }
    }

    std::ofstream mcsv("reports/pinch/candidateMatches.csv");
    mcsv << "region,hotStream,coldStream,temperatureFeasible,pinchRule,"
            "maximumCandidateDuty_kW,limitingReason,recommendation,"
            "targetPenalty_kW,maximumTargetPreservingDuty_kW\n"
         << std::setprecision(10);
    for (const auto& r : rows)
        mcsv << r.region << "," << r.hotU << "," << r.coldU << ","
             << r.feas << "," << r.rule << "," << r.Qmax / 1.0e3 << ","
             << r.limit << "," << r.rec << ","
             << r.penalty / 1.0e3 << "," << r.QmaxMER / 1.0e3 << "\n";

    // ---- 4b. the classification, as a WORD, and what the page annotates ----
    //  H_pinch is the heat flow at the pinch on the slid composite axis (the
    //  cold curve slid right by Q_C,min), read here on the hot curve so the
    //  page draws the pinch gap without interpolating anything itself.
    scalar Hpinch = 0.0;
    if (hasPinch)
    {
        const auto hc = composite(segs, true, 0.0);
        for (const auto& pt : hc) if (pt.first <= TpHot + 1.0e-9) Hpinch = pt.second;
        for (std::size_t i = 0; i + 1 < hc.size(); ++i)
            if (hc[i].first < TpHot && TpHot < hc[i + 1].first)
                Hpinch = hc[i].second + (hc[i + 1].second - hc[i].second)
                       * (TpHot - hc[i].first) / (hc[i + 1].first - hc[i].first);
    }
    {
        std::ofstream scsv("reports/pinch/summary.csv");
        scsv << "key,value\n" << std::setprecision(10)
             << "class," << problemClass << "\n"
             << "n_pinches," << nPinches << "\n"
             << "pinch_T_star_K,";
        for (std::size_t j = 0; j < interiorZeros.size(); ++j)
            scsv << (j ? ";" : "") << T[interiorZeros[j]];
        scsv << "\n"
             << "H_pinch_kW," << (hasPinch ? num(Hpinch / 1.0e3) : std::string())
             << "\n"
             << "cold_curve_offset_kW," << QCmin / 1.0e3 << "\n";
    }

    // ---- 5. KPIs ------------------------------------------------------------
    auto& k = result.kpis["pinch"];
    k["Q_H_min_kW"]        = QHmin / 1.0e3;
    k["Q_C_min_kW"]        = QCmin / 1.0e3;
    k["T_pinch_K"]         = Tpinch;              // shifted scale
    k["T_pinch_hot_K"]     = Tpinch - hs;
    k["T_pinch_cold_K"]    = Tpinch - cs;
    k["dTmin_K"]           = dTmin_;
    k["Q_heat_current_kW"] = heatCur / 1.0e3;
    k["Q_cool_current_kW"] = coolCur / 1.0e3;
    //  What the targets are the targets OF (C150 R16): the segment count and
    //  the boundary heat duties left out, so a reader of the KPIs alone can
    //  tell a plant target from the target of a partial population.
    k["segments"]          = static_cast<scalar>(segs.size());
    k["duties_excluded"]   = static_cast<scalar>(nExcluded);
    k["utility_sides"]     = static_cast<scalar>(nUtilitySides);
    k["pinch_exists"]      = hasPinch ? 1.0 : 0.0;
    //  The cascade's classification (DEV.md 4c C234): the WORD is published in
    //  reports/pinch/summary.csv; the code is its KPI twin (1 interiorPinch,
    //  2 severalPinches, 3 thresholdNoHotUtility, 4 thresholdNoColdUtility,
    //  5 thresholdNoUtility).
    k["n_pinches"]         = static_cast<scalar>(nPinches);
    k["problem_class"]     = static_cast<scalar>(classCode);
    k["Q_recovery_max_kW"] = QrecMax / 1.0e3;
    k["Q_hot_total_kW"]    = sumHot / 1.0e3;
    k["Q_cold_total_kW"]   = sumCold / 1.0e3;
    k["Q_excluded_kW"]     = excludedW / 1.0e3;
    k["candidates_total"]      = static_cast<scalar>(rows.size());
    k["candidates_admissible"] = static_cast<scalar>(admissible);
    k["candidates_mer_compatible"] = static_cast<scalar>(merCompatible);
    k["violation_heat_below_pinch_kW"] = heatBelow / 1.0e3;
    k["violation_cool_above_pinch_kW"] = coolAbove / 1.0e3;
    return 0;
}

} // namespace Choupo
