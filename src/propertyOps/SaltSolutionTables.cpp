/*---------------------------------------------------------------------------*\
  SaltSolutionTables -- see SaltSolutionTables.H.
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "SaltSolutionTables.H"

#include "thermo/RecordResolver.H"
#include "thermo/electrolyte/PatekLiBr.H"

#include <cmath>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

using electrolyte::PatekLiBr;
namespace fs = std::filesystem;

PatekLiBr loadFormulation(const DictPtr& dict, int verbosity)
{
    const std::string name = dict->lookupWord("formulation");
    const std::string sub = "parameters/PatekLiBr/" + name + ".dat";
    const fs::path rec = records::resolveRecord(sub);
    if (rec.empty() || !fs::exists(rec))
        throw std::runtime_error("saltSolutionTables: the formulation record '"
            + sub + "' was not found (a sealed case carries it under constant/"
            "parameters/PatekLiBr/).");
    const fs::path wat = records::resolveRecord("components/water.dat");
    if (wat.empty() || !fs::exists(wat))
        throw std::runtime_error("saltSolutionTables: components/water.dat was"
            " not found -- the formulation reads the water vapour pressure,"
            " Eq. (28), from it.");
    PatekLiBr m = PatekLiBr::fromRecord(Dictionary::fromFile(rec.string()),
                                        Dictionary::fromFile(wat.string()),
                                        rec.string());
    if (verbosity >= 1)
    {
        //  The worst check value, relative to one unit of its last digit.
        const PatekLiBr::CheckRow* worst = nullptr;
        for (const auto& c : m.checks())
            if (!worst || std::abs(c.got - c.want) / c.unit
                          > std::abs(worst->got - worst->want) / worst->unit)
                worst = &c;
        std::ostringstream os;
        os << "[saltSolutionTables] " << m.citation() << "\n"
           << "[saltSolutionTables] crystallisation line: " << m.solubilityCitation()
           << " (" << m.crystallisation().size() << " measured points)\n"
           << "[saltSolutionTables] the paper's check values: " << m.checks().size()
           << " reproduced within one unit of the last printed digit; worst "
           << worst->property << "(x = " << worst->x << ", T = " << worst->T
           << " K) = " << std::setprecision(10) << worst->got << " against "
           << worst->want << " (" << std::setprecision(2)
           << std::abs(worst->got - worst->want) / worst->unit << " of a digit)\n";
        std::cout << os.str();
    }
    return m;
}

std::ofstream openCsv(const DictPtr& dict)
{
    const std::string file = dict->subDict("output")->lookupWord("file");
    records::refuseStandardsWrite("saltSolutionTables", "file", file);
    std::ofstream csv(file);
    if (!csv.is_open())
        throw std::runtime_error("saltSolutionTables: cannot open output file '"
                                 + file + "'");
    csv << std::setprecision(9);
    return csv;
}

double gridT(double from, double to, int n, int i)
{
    if (i == n - 1) return to;
    return from + i * (to - from) / (n - 1);
}

std::string pct(scalar w)
{
    std::ostringstream os;
    os << std::setprecision(4) << 100.0 * w;
    return os.str();
}

} // anonymous namespace

int SaltSolutionTables::run(const DictPtr& dict, const ThermoPackage& /*thermo*/,
                            int verbosity)
{
    diag_.clear();
    tables_.clear();
    mode_.clear();

    const bool hasPoint = dict->found("point");
    const bool hasIso   = dict->found("isosteres");
    const bool hasCr    = dict->found("crystallisation");
    if (static_cast<int>(hasPoint) + hasIso + hasCr != 1)
        throw std::runtime_error("saltSolutionTables: give exactly ONE mode"
            " block -- point { T ...; w ...; } | isosteres { w (...); from ...;"
            " to ...; n ...; } | crystallisation { }");

    const PatekLiBr m = loadFormulation(dict, verbosity);

    //  ---- point -------------------------------------------------------------
    if (hasPoint)
    {
        mode_ = "point";
        auto pt = dict->subDict("point");
        const scalar T = pt->lookupScalar("T");
        const scalar w = pt->lookupScalar("w");
        const auto st = m.atMass(T, w);      // refuses with the margin in the sentence
        diag_["p_kPa"] = st.p / 1.0e3;
        diag_["rho"] = st.rho;
        diag_["cp"] = st.cp / 1.0e3;
        diag_["h"] = st.h / 1.0e3;
        diag_["s"] = st.s / 1.0e3;
        diag_["x"] = st.x;
        diag_["margin_K"] = st.margin.K;
        diag_["marginAtLeast"] = st.margin.atLeast ? 1.0 : 0.0;
        if (verbosity >= 2)
        {
            std::ostringstream os;
            os << std::setprecision(9)
               << "saltSolutionTables: T = " << T << " K, w = " << pct(w)
               << " wt % " << m.salt() << " (x = " << st.x << ")\n"
               << "    p   = " << st.p / 1.0e3 << " kPa\n"
               << "    rho = " << st.rho << " kg/m3\n"
               << "    cp  = " << st.cp / 1.0e3 << " kJ/(kg K)\n"
               << "    h   = " << st.h / 1.0e3 << " kJ/kg\n"
               << "    s   = " << st.s / 1.0e3 << " kJ/(kg K)\n"
               << "    margin to crystallisation " << (st.margin.atLeast ? "at least " : "")
               << std::setprecision(4) << st.margin.K << " K\n";
            std::cout << os.str();
        }
        if (dict->found("output"))
        {
            auto csv = openCsv(dict);
            csv << "T,w,x,p,rho,cp,h,s,margin_K,marginAtLeast\n";
            csv << T << "," << w << "," << st.x << "," << st.p << "," << st.rho << ","
                << st.cp << "," << st.h << "," << st.s << "," << st.margin.K << ","
                << (st.margin.atLeast ? 1 : 0) << "\n";
        }
        return 0;
    }

    //  ---- isosteres: p, rho, cp, h, s against T at constant w ---------------
    if (hasIso)
    {
        mode_ = "isosteres";
        auto id = dict->subDict("isosteres");
        const auto ws = id->lookupList("w");
        const scalar from = id->lookupScalar("from");
        const scalar to   = id->lookupScalar("to");
        const int n = id->lookupCount("n");
        if (ws.empty() || n < 2 || !(from < to))
            throw std::runtime_error("saltSolutionTables.isosteres: need a"
                " non-empty w list, n >= 2 and from < to.");
        auto csv = openCsv(dict);
        csv << "w,T,x,status,p,rho,cp,h,s,margin_K,marginAtLeast\n";
        int nOk = 0, nRefused = 0;
        for (std::size_t k = 0; k < ws.size(); ++k)
        {
            const scalar w = ws[k];
            PublishedTable tab;
            tab.name = "isostere" + std::to_string(k + 1);
            tab.description = "one row per temperature at w = " + pct(w) + " wt % "
                + m.salt() + ", the rows the formulation evaluates (crystallised"
                " or out-of-window rows are not drawn)";
            tab.columns = { { "T", "K" }, { "p", "kPa" }, { "rho", "kg/m3" },
                            { "cp", "kJ/(kg K)" }, { "h", "kJ/kg" },
                            { "s", "kJ/(kg K)" }, { "margin_K", "K" } };
            bool told = false;
            for (int i = 0; i < n; ++i)
            {
                const scalar T = gridT(from, to, n, i);
                std::string status = "ok";
                PatekLiBr::MassState st;
                scalar marginK = 0.0;
                bool haveMargin = false;
                try
                {
                    st = m.atMass(T, w);
                    marginK = st.margin.K;
                    haveMargin = true;
                }
                catch (const std::runtime_error& e)
                {
                    ++nRefused;
                    if (T < m.Tmin() || T > m.Tmax() || w < 0.0 || w > m.wMax())
                        status = "outsideWindow";
                    else if (w > m.crystallisation().back().w)
                        status = "noLine";
                    else
                    {
                        status = "crystallises";
                        marginK = m.crystallisationMargin(T, w).K;
                        haveMargin = true;
                    }
                    if (!told && verbosity >= 1)
                        std::cout << "saltSolutionTables: row refused -- " << e.what() << "\n";
                    told = true;
                }
                csv << w << "," << T << "," << m.xOfW(w) << "," << status;
                if (status == "ok")
                {
                    ++nOk;
                    csv << "," << st.p << "," << st.rho << "," << st.cp << ","
                        << st.h << "," << st.s << "," << st.margin.K << ","
                        << (st.margin.atLeast ? 1 : 0) << "\n";
                    tab.rows.push_back({ T, st.p / 1.0e3, st.rho, st.cp / 1.0e3,
                                         st.h / 1.0e3, st.s / 1.0e3, st.margin.K });
                }
                else
                {
                    csv << ",,,,,,";
                    if (haveMargin) csv << marginK;
                    csv << ",\n";
                }
            }
            tables_.push_back(std::move(tab));
        }
        diag_["n_points"] = nOk;
        diag_["n_refused"] = nRefused;
        if (verbosity >= 2)
            std::cout << "saltSolutionTables: " << ws.size() << " isosteres, "
                      << nOk << " rows evaluated, " << nRefused << " refused -> "
                      << dict->subDict("output")->lookupWord("file") << "\n";
        return 0;
    }

    //  ---- crystallisation: the measured line, with p where the window holds --
    mode_ = "crystallisation";
    auto csv = openCsv(dict);
    csv << "w,T,sdW,sdT,x,inWindow,p\n";
    PublishedTable line;
    line.name = "crystallisation";
    line.description = "one row per measured crystallisation point inside the"
        " formulation's temperature window, with the vapour pressure of the"
        " saturated solution there";
    line.columns = { { "w", "-" }, { "T", "K" }, { "p", "kPa" } };
    int nIn = 0;
    for (const auto& c : m.crystallisation())
    {
        const scalar x = m.xOfW(c.w);
        const bool in = c.T >= m.Tmin() && c.T <= m.Tmax() && c.w <= m.wMax();
        csv << c.w << "," << c.T << "," << c.sdW << "," << c.sdT << "," << x
            << "," << (in ? 1 : 0) << ",";
        if (in)
        {
            //  ON the line the margin is zero: evaluated directly, not through
            //  the door that refuses a margin below zero by rounding.
            const scalar p = m.p(c.T, x);
            csv << p;
            line.rows.push_back({ c.w, c.T, p / 1.0e3 });
            ++nIn;
        }
        csv << "\n";
    }
    tables_.push_back(std::move(line));
    diag_["n_points"] = static_cast<scalar>(m.crystallisation().size());
    diag_["n_inWindow"] = nIn;
    diag_["wLast"] = m.crystallisation().back().w;
    diag_["TLast"] = m.crystallisation().back().T;
    return 0;
}

std::string SaltSolutionTables::diagnosticUnit(const std::string& key) const
{
    static const std::map<std::string, std::string> u = {
        { "p_kPa", "kPa" }, { "rho", "kg/m3" }, { "cp", "kJ/(kg K)" },
        { "h", "kJ/kg" }, { "s", "kJ/(kg K)" }, { "x", "-" },
        { "margin_K", "K" }, { "marginAtLeast", "-" }, { "n_points", "-" },
        { "n_refused", "-" }, { "n_inWindow", "-" }, { "wLast", "-" },
        { "TLast", "K" } };
    const auto it = u.find(key);
    return it == u.end() ? std::string() : it->second;
}

std::string SaltSolutionTables::defaultViews(const std::string& op) const
{
    if (mode_ == "isosteres" && !tables_.empty())
    {
        std::string s;
        for (const auto& t : tables_)
        {
            if (t.rows.empty()) continue;
            const std::string w = t.description.substr(t.description.find("w = ") + 4,
                t.description.find(" wt %") - t.description.find("w = ") - 4);
            s += " { name " + t.name + "; label \"w = " + w + " wt %\"; op " + op
               + "; table " + t.name + "; x T; y p; style lines; }";
        }
        if (s.empty()) return {};
        return "{ name isosteres; type series; op " + op + "; title \"" + op
             + ": vapour pressure of the solution against temperature at constant"
               " salt mass fraction\"; xAxis { label \"temperature, T\"; }"
               " yAxis { label \"vapour pressure, p\"; scale log; } series (" + s + " ); }\n";
    }
    if (mode_ == "crystallisation")
        return "{ name crystallisation; type series; op " + op + "; table crystallisation;"
               " x w; y ( T ); style markers; title \"" + op + ": the measured"
               " crystallisation line inside the window (below it the solution"
               " crystallises)\"; xAxis { label \"salt mass fraction, w\"; }"
               " yAxis { label \"temperature, T\"; } }\n";
    return {};
}

} // namespace Choupo
