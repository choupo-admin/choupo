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
-------------------------------------------------------------------------------
File
    src/postProcessing/views/Calibration.cpp

Description
    The reader, the evaluation and the expansion of the postDict `calibration`
    request; see Calibration.H.
\*---------------------------------------------------------------------------*/

#include "postProcessing/views/Calibration.H"

#include "propertyOps/EvidencePartition.H"
#include "thermo/Database.H"
#include "thermo/SaturationCurves.H"
#include "thermo/ThermoPackage.H"

#include <algorithm>
#include <cmath>
#include <filesystem>
#include <iomanip>
#include <iostream>
#include <limits>
#include <set>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace views {
namespace calibration {

namespace {

const scalar kNaN = std::numeric_limits<scalar>::quiet_NaN();

[[noreturn]] void refuse(const std::string& where, const std::string& what)
{
    throw std::runtime_error("system/postDict calibration, " + where + ": " + what);
}

bool isWord(const std::string& s)
{
    if (s.empty()) return false;
    for (char c : s)
        if (!(std::isalnum(static_cast<unsigned char>(c)) || c == '_')) return false;
    return true;
}

struct Loaded
{
    std::string path, file, citation, doi, sha256, review, licence;
    std::vector<scalar> x, y, T, P;      // NaN where the file has no such column
};

//  The one place the dataset's columns are named: the spellings the props
//  bench's `experimental {}` overlay and fitParameters(T_bubble) read.
Loaded loadDataset(const Request& q, const std::string& path)
{
    const std::string at = "'" + q.name + "' dataset '" + path + "'";
    EvidenceDataset ds;
    ds.path = path;
    const auto tab = EvidencePartition::loadTable(ds, "calibration '" + q.name + "'");
    Loaded L;
    L.path = path;
    L.file = std::filesystem::path(path).filename().string();
    const int cx = tab.column("x[" + q.c1 + "]");
    const int cT = tab.column("T_bubble");
    const int cy = tab.column("y_eq_" + q.c1);
    const int cP = tab.column("P_bubble") >= 0 ? tab.column("P_bubble") : tab.column("P");
    if (cx < 0)
        refuse(at, "no column `x[" + q.c1 + "]` -- the dataset's x is the liquid mole fraction of the"
                   " FIRST component of `pair`; swap the pair or the dataset's columns");
    if (q.kind == "txy" && cT < 0) refuse(at, "kind txy needs a `T_bubble` column");
    if (q.kind == "xy" && cy < 0) refuse(at, "kind xy needs a `y_eq_" + q.c1 + "` column");
    scalar Pfile = kNaN;
    if (tab.file->found("pressure")) Pfile = tab.file->lookupScalar("pressure");
    if (cP < 0 && std::isnan(Pfile))
        refuse(at, "the dataset states no pressure (a `P` column or `pressure <value> <unit>;`): the"
                   " model is asked at the measured pressure, and none is declared");
    if (tab.file->found("provenance"))
    {
        auto pv = tab.file->subDict("provenance");
        L.citation = pv->lookupWordOrDefault("citation", "");
        L.doi      = pv->lookupWordOrDefault("doi", "");
        L.sha256   = pv->lookupWordOrDefault("sha256", "");
        L.review   = pv->lookupWordOrDefault("reviewStatus", "");
        L.licence  = pv->lookupWordOrDefault("licence", "");
    }
    if (L.citation.empty())
        refuse(at, "no `provenance { citation \"...\"; }` -- a measurement without its source is not"
                   " drawn as evidence");
    for (const auto& r : tab.rows)
    {
        L.x.push_back(r[cx]);
        L.T.push_back(cT >= 0 ? r[cT] : kNaN);
        L.y.push_back(cy >= 0 ? r[cy] : kNaN);
        L.P.push_back(cP >= 0 ? r[cP] : Pfile);
    }
    return L;
}

struct Point { scalar T = 0, y = 0; bool ok = false; };

Point modelAt(const ThermoPackage& th, std::size_t i1, std::size_t i2, scalar x1, scalar P, scalar& Tguess)
{
    sVector x(th.n(), 0.0);
    x[i1] = x1;
    x[i2] = 1.0 - x1;
    const BubbleTSolve s = bubbleTSolve(th, x, P, Tguess, 1.0e-8);
    Point p;
    if (!s.converged && !(std::abs(s.residual) <= kTxyAcceptResidual)) return p;
    const auto K = th.Kvec(s.T, P, x, x);
    if (trivialSaturationRoot(th, s.T, P, x, K)) return p;
    p.T = s.T;
    p.y = K[i1] * x1;
    p.ok = true;
    Tguess = s.T;
    return p;
}

std::string num(scalar v)
{
    std::ostringstream o;
    o << std::setprecision(10) << v;
    return o.str();
}

}   // namespace

std::vector<Request> parse(const DictPtr& postDict)
{
    std::vector<Request> out;
    const auto list = postDict->lookupDictList("calibration");
    static const std::set<std::string> known = { "name", "unitOp", "pair", "kind", "data" };
    for (std::size_t k = 0; k < list.size(); ++k)
    {
        const auto& d = list[k];
        const std::string at = "calibration[" + std::to_string(k) + "]";
        for (const auto& key : d->keys())
            if (!known.count(key))
                refuse(at, "unknown key `" + key + "` -- the request reads name, unitOp, pair, kind,"
                           " data (the model is never written: it is the one the case prices with)");
        for (const char* req : { "name", "unitOp", "pair", "kind", "data" })
            if (!d->found(req)) refuse(at, std::string("declare `") + req + "`");
        Request q;
        q.name = d->lookupWord("name");
        if (!isWord(q.name)) refuse(at, "a name is a word (letters, digits, _)");
        for (const auto& o : out)
            if (o.name == q.name) refuse(at, "name '" + q.name + "' declared twice");
        q.unitOp = d->lookupWord("unitOp");
        const auto pr = d->lookupWordList("pair");
        if (pr.size() != 2 || pr[0] == pr[1]) refuse(at, "`pair ( a b );` names two different components");
        q.c1 = pr[0];
        q.c2 = pr[1];
        q.kind = d->lookupWord("kind");
        if (q.kind != "txy" && q.kind != "xy")
            refuse(at, "kind is txy or xy (got '" + q.kind + "'); pxy and others are not built");
        q.data = d->lookupWordList("data");
        if (q.data.empty()) refuse(at, "`data` lists at least one dataset");
        for (const auto& p : q.data)
        {
            if (p.rfind("constant/", 0) != 0 || p.find("..") != std::string::npos)
                refuse(at, "dataset '" + p + "' is outside constant/ -- a case is self-contained");
            if (!std::filesystem::exists(p))
                refuse(at, "dataset '" + p + "' does not exist -- copy it into constant/experiments/"
                           " with its provenance");
        }
        out.push_back(std::move(q));
    }
    return out;
}

std::vector<DictPtr> expandedViews(const std::vector<Request>& reqs)
{
    std::vector<DictPtr> out;
    auto add = [&](const std::string& txt)
    {
        out.push_back(Dictionary::fromString("v ( " + txt + " );", "<calibration>")->lookupDictList("v").at(0));
    };
    for (const auto& q : reqs)
    {
        const std::string tn = "calibration_" + q.name;
        const std::string pairWords = q.c1 + " + " + q.c2;
        auto ser = [&](const std::string& nm, const std::string& label, const std::string& tbl,
                       const std::string& x, const std::string& y, const std::string& style)
        {
            return "{ name " + nm + "; label \"" + label + "\"; unitOp " + q.unitOp + "; table " + tbl
                 + "; x " + x + "; y " + y + "; style " + style + "; }";
        };
        const std::string note = "note \"The model is the case's own package, asked at each measured point's"
            " own composition and pressure, not at any unit's pressure.  Markers are the measurements;"
            " the lines are the model at the first dataset's pressure.\";";
        const std::string axX = " xAxis { label \"mole fraction of " + q.c1 + "\"; unit \"-\"; scale linear; }";
        if (q.kind == "txy")
        {
            add("{ name " + tn + "_txy; type series; title \"T-x-y of " + pairWords
                + ": the measurements beside the model the case prices with\";" + axX
                + " yAxis { label \"bubble temperature\"; unit \"K\"; scale linear; } " + note + " series ( "
                + ser("modelLiquid", "model, liquid", tn + "_curve", "x", "T_model", "lines")
                + ser("modelVapour", "model, vapour", tn + "_curve", "y_model", "T_model", "lines")
                + ser("measLiquid", "measured, liquid", tn, "x", "T_exp", "markers")
                + ser("measVapour", "measured, vapour", tn, "y_exp", "T_exp", "markers") + " ); }");
            add("{ name " + tn + "_dT; type series; title \"T deviation, model - measured, at the measured points\";"
                + axX + " yAxis { label \"model - measured\"; unit \"K\"; scale linear; } series ( "
                + ser("dT", "model - measured", tn, "x", "dT", "markers") + " ); }");
        }
        else
        {
            add("{ name " + tn + "_xy; type series; title \"x-y of " + pairWords
                + ": the measurements beside the model the case prices with\";" + axX
                + " yAxis { label \"vapour mole fraction of " + q.c1 + "\"; unit \"-\"; scale linear; } "
                + note + " series ( "
                + ser("diagonal", "y = x", tn + "_curve", "x", "diag", "lines")
                + ser("model", "model", tn + "_curve", "x", "y_model", "lines")
                + ser("meas", "measured", tn, "x", "y_exp", "markers") + " ); }");
        }
        add("{ name " + tn + "_dy; type series; title \"Vapour-composition deviation, model - measured, at the measured points\";"
            + axX + " yAxis { label \"model - measured\"; unit \"-\"; scale linear; } series ( "
            + ser("dy", "model - measured", tn, "x", "dy", "markers") + " ); }");
        add("{ name " + tn + "_table; type table; title \"" + pairWords + ": deviation per dataset\";"
            " unitOp " + q.unitOp + "; table " + tn + "_summary; x set; y ( n P_Pa AAD_T_K max_dT_K AAD_y max_dy ); }");
    }
    return out;
}

void publish(const std::vector<Request>& reqs, const SimulationResult& result,
             std::vector<Publication>& pubs, int /*verbosity*/)
{
    if (reqs.empty()) return;
    if (!result.thermoForPost)
        throw std::runtime_error("system/postDict calibration: this run offers no thermophysical package");
    const auto thermoPtr = result.thermoForPost();
    const ThermoPackage& th = *thermoPtr;
    std::cout << "\n=== Calibration evidence (postDict `calibration`) ===\n";
    for (const auto& q : reqs)
    {
        const std::string at = "'" + q.name + "'";
        Publication* pub = nullptr;
        for (auto& p : pubs) if (p.name == "unit:" + q.unitOp) pub = &p;
        if (!pub)
        {
            std::string have;
            for (const auto& p : pubs)
                if (p.name.rfind("unit:", 0) == 0) have += " " + p.name.substr(5);
            refuse(at, "unitOp '" + q.unitOp + "' is not a unit of this run (units:" + have + ")");
        }
        std::size_t i1 = th.n(), i2 = th.n();
        for (std::size_t i = 0; i < th.n(); ++i)
        {
            if (th.comp(i).name() == q.c1) i1 = i;
            if (th.comp(i).name() == q.c2) i2 = i;
        }
        if (i1 == th.n() || i2 == th.n())
            refuse(at, "the pair (" + q.c1 + " " + q.c2 + ") is not in the case's components");

        //  the record that priced the pair: the engine's own resolution log
        const PairResolution* rec = nullptr;
        for (const auto& r : result.thermoResolution)
            if ((r.i == q.c1 && r.j == q.c2) || (r.i == q.c2 && r.j == q.c1)) rec = &r;
        std::string recFit, recCite;
        struct RecEv { std::string role, doi, sha, dataset; };
        std::vector<RecEv> recEv;
        std::cout << "  " << q.name << "  (unit " << q.unitOp << ", kind " << q.kind << ", pair "
                  << q.c1 << " + " << q.c2 << ")\n";
        if (rec)
        {
            std::cout << "    pair record  : " << rec->model << ", " << rec->source << "  [" << rec->status
                      << "]"
                      << (rec->provSource.empty() || rec->provSource == rec->source ? std::string()
                              : "  provenance " + rec->provSource) << "\n";
            try
            {
                //  the log names a record by its tree path ("data/standards/..."):
                //  as written, else beside the active database root
                std::string recPath;
                if (rec->source != "inline" && rec->source != "ideal-default")
                    for (const std::string& c : { rec->source,
                             (std::filesystem::path(Database::currentRoot()).parent_path() / rec->source).string(),
                             (std::filesystem::path(Database::currentRoot()) / rec->source).string() })
                        if (recPath.empty() && std::filesystem::exists(c)) recPath = c;
                if (!recPath.empty())
                {
                    auto rd = Dictionary::fromFile(recPath);
                    if (rd->found("provenance"))
                    {
                        auto pv = rd->subDict("provenance");
                        recFit  = pv->lookupWordOrDefault("fitData", "");
                        recCite = pv->lookupWordOrDefault("citation", "");
                        if (pv->found("evidence"))
                            for (const auto& e : pv->lookupDictList("evidence"))
                                recEv.push_back({ e->lookupWordOrDefault("role", ""),
                                                  e->lookupWordOrDefault("doi", ""),
                                                  e->lookupWordOrDefault("sha256", ""),
                                                  e->lookupWordOrDefault("dataset", "") });
                    }
                }
            }
            catch (const std::exception&) { /* an unreadable record states nothing */ }
            if (!recCite.empty()) std::cout << "                   citation: " << recCite << "\n";
            if (!recFit.empty())  std::cout << "                   fitData : " << recFit << "\n";
        }
        else
            std::cout << "    pair record  : none -- the case prices this pair without a binary record"
                         " (predictive model, equation of state or ideal mixing)\n";

        PublishedTable T, S, C;
        T.name = "calibration_" + q.name;
        T.description = "one row per measured point: the measurement and the model at that point's own x and P";
        T.columns = { {"set","-"}, {"x","-"}, {"y_exp","-"}, {"y_model","-"}, {"T_exp","K"}, {"T_model","K"},
                      {"dT","K"}, {"dy","-"}, {"P_Pa","Pa"} };
        S.name = "calibration_" + q.name + "_summary";
        S.description = "one row per dataset: points, pressure, and the deviation statistics at the measured points";
        S.columns = { {"set","-"}, {"n","-"}, {"P_Pa","Pa"}, {"AAD_T_K","K"}, {"max_dT_K","K"},
                      {"AAD_y","-"}, {"max_dy","-"} };
        C.name = "calibration_" + q.name + "_curve";
        C.description = "the model's own curve at the first dataset's pressure, 49 points";
        C.columns = { {"x","-"}, {"T_model","K"}, {"y_model","-"}, {"diag","-"} };

        scalar Pfirst = 0.0;
        std::vector<Loaded> sets;
        for (const auto& p : q.data) sets.push_back(loadDataset(q, p));
        for (std::size_t s = 0; s < sets.size(); ++s)
        {
            const Loaded& L = sets[s];
            scalar Tg = 350.0;
            //  the points in ascending x, so a line through them is a line
            std::vector<std::size_t> ord(L.x.size());
            for (std::size_t k = 0; k < ord.size(); ++k) ord[k] = k;
            std::sort(ord.begin(), ord.end(), [&](std::size_t a, std::size_t b) { return L.x[a] < L.x[b]; });
            scalar sT = 0, sy = 0, mT = 0, my = 0, mTx = 0, myx = 0;
            std::size_t nT = 0, ny = 0, nBad = 0;
            for (const std::size_t k : ord)
            {
                const Point m = modelAt(th, i1, i2, L.x[k], L.P[k], Tg);
                if (!m.ok) { ++nBad; continue; }
                const scalar dT = std::isnan(L.T[k]) ? kNaN : m.T - L.T[k];
                const scalar dy = std::isnan(L.y[k]) ? kNaN : m.y - L.y[k];
                if (!std::isnan(dT)) { sT += std::abs(dT); ++nT; if (std::abs(dT) > mT) { mT = std::abs(dT); mTx = L.x[k]; } }
                if (!std::isnan(dy)) { sy += std::abs(dy); ++ny; if (std::abs(dy) > my) { my = std::abs(dy); myx = L.x[k]; } }
                T.rows.push_back({ static_cast<scalar>(s + 1), L.x[k], L.y[k], m.y, L.T[k], m.T, dT, dy, L.P[k] });
            }
            const scalar aT = nT ? sT / static_cast<scalar>(nT) : kNaN;
            const scalar ay = ny ? sy / static_cast<scalar>(ny) : kNaN;
            const scalar Pmin = *std::min_element(L.P.begin(), L.P.end());
            const scalar Pmax = *std::max_element(L.P.begin(), L.P.end());
            if (s == 0) Pfirst = L.P[0];
            S.rows.push_back({ static_cast<scalar>(s + 1), static_cast<scalar>(L.x.size()), L.P[0], aT, mT, ay, my });
            std::cout << "    dataset " << (s + 1) << "    : " << L.path << "  n=" << L.x.size()
                      << "  P=" << num(Pmin / 1000.0) << (Pmax > Pmin ? ".." + num(Pmax / 1000.0) : std::string())
                      << " kPa (each point is solved at its OWN P, not at the unit's)\n"
                      << "                   " << L.citation << "\n"
                      << "                   reviewStatus " << (L.review.empty() ? "undeclared" : L.review)
                      << (L.licence.empty() ? "" : ";  licence " + L.licence) << "\n";
            std::cout << std::fixed << std::setprecision(4);
            if (nT) std::cout << "                   AAD(T) " << aT << " K   max |dT| " << mT << " K @ x=" << mTx << "\n";
            if (ny) std::cout << "                   AAD(y) " << ay << "     max |dy| " << my << "     @ x=" << myx << "\n";
            std::cout << std::defaultfloat << std::setprecision(6);
            if (nBad)
                std::cout << "                   " << nBad << " point(s) the model could not solve are left out\n";
            if (rec && !recEv.empty())
            {
                std::string role;
                for (const auto& e : recEv)
                    if ((!L.sha256.empty() && e.sha == L.sha256) || (!L.doi.empty() && e.doi == L.doi))
                        role = e.role;
                //  The role is a GRAMMAR KEY of the record's evidence table, read here; the
                //  sentence printed below claims only what the record itself declares.
                const bool declaredHeldOut = (role == "validation");
                if (role == "fit")
                    std::cout << "    NOTE  the record was FITTED to this dataset (role fit in its evidence):"
                                 " these deviations are IN-SAMPLE.\n";
                else if (declaredHeldOut)
                    std::cout << "    NOTE  the record's own evidence declares this dataset HELD OUT of its fit:"
                                 " these deviations are OUT-OF-SAMPLE by that declaration (no partition was"
                                 " consumed by this run).\n";
                else
                    std::cout << "    NOTE  the record's evidence does NOT list this dataset: this is a"
                                 " COMPARISON of the record with data it does not claim, not a check of its"
                                 " calibration.\n";
            }
            else if (rec && !recFit.empty())
            {
                const bool named = recFit.find(L.file) != std::string::npos
                    || (!L.doi.empty() && recFit.find(L.doi) != std::string::npos);
                if (!named)
                    std::cout << "    NOTE  the record's fitData does not name this dataset: this is a"
                                 " COMPARISON of the record with data it does not claim, not a check of its"
                                 " calibration.\n";
            }
            else if (rec)
                std::cout << "    NOTE  the record lists no evidence and no fitData: whether it was fitted to this"
                             " dataset is UNKNOWN (not guessed).\n";
        }
        scalar Tg = 350.0;
        for (int k = 1; k < 50; ++k)
        {
            const scalar x1 = static_cast<scalar>(k) / 50.0;
            const Point m = modelAt(th, i1, i2, x1, Pfirst, Tg);
            if (m.ok) C.rows.push_back({ x1, m.T, m.y, x1 });
        }
        std::cout << "    a deviation is information: it never fails the run.  Tables on unit " << q.unitOp << "\n";
        pub->tables.push_back(std::move(T));
        pub->tables.push_back(std::move(S));
        pub->tables.push_back(std::move(C));
    }
}

} // namespace calibration
} // namespace views
} // namespace Choupo
