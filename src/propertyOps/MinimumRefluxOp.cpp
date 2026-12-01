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
    This file is part of Choupo (GPL-3.0-or-later).  See MinimumRefluxOp.H.
\*---------------------------------------------------------------------------*/
/* SPDX-License-Identifier: GPL-3.0-or-later */

#include "MinimumRefluxOp.H"

#include "core/Constants.H"
#include "thermo/ThermoPackage.H"
#include "unitOperations/distillation/MinimumReflux.H"

#include <cmath>
#include <iomanip>
#include <memory>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

namespace mr = minimumReflux;

std::size_t indexIn(const std::vector<std::string>& names, const std::string& nm,
                    const std::string& where)
{
    for (std::size_t i = 0; i < names.size(); ++i) if (names[i] == nm) return i;
    std::string all;
    for (const auto& n : names) all += " " + n;
    throw std::runtime_error("minimumReflux: `" + nm + "` in `" + where
                             + "` is not a component of this operation (" + all + " )");
}

std::string fmt(const sVector& v)
{
    std::ostringstream o;
    o << std::fixed << std::setprecision(6) << "(";
    for (std::size_t i = 0; i < v.size(); ++i) o << (i ? ", " : " ") << v[i];
    o << " )";
    return o.str();
}

} // namespace

int MinimumRefluxOp::run(const DictPtr& dict, const ThermoPackage& globalThermo, int verbosity)
{
    diag_.clear();
    tables_.clear();

    //  ---- the equilibrium and the component names --------------------------
    std::vector<std::string> names;
    mr::Equilibrium eq;
    std::string eqText;
    std::unique_ptr<ThermoPackage> override;
    if (dict->found("relativeVolatility"))
    {
        auto rv = dict->subDict("relativeVolatility");
        sVector alpha;
        for (const auto& k : rv->keys())
        {
            names.push_back(k);
            alpha.push_back(rv->lookupScalar(k));
            if (!(alpha.back() > 0.0))
                throw std::runtime_error("minimumReflux: relativeVolatility of `" + k + "` must be positive");
        }
        eq = mr::constantAlpha(alpha);
        eqText = "constant relative volatilities (declared; no property read)";
    }
    else
    {
        override = thermoForOp(dict);
        const ThermoPackage& thermo = override ? *override : globalThermo;
        for (std::size_t i = 0; i < thermo.n(); ++i) names.push_back(thermo.comp(i).name());
        const scalar P = dict->subDict("state")->lookupScalar("P", Dims::pressure);
        eq = mr::packageEquilibrium(thermo, P);
        std::ostringstream o;
        o << "the case's own package, bubble and dew points at P = " << P / 1.0e5 << " bar";
        eqText = o.str();
    }
    const std::size_t n = names.size();
    if (n != 2 && n != 3)
        throw std::runtime_error("minimumReflux: needs 2 or 3 components; got " + std::to_string(n)
            + ".  Four or more components need the zero-volume method (Doherty & Malone "
              "Sec. 4.5), which is not built.");
    binary_ = n == 2;

    //  ---- the declared feed and products ------------------------------------
    auto feed = dict->subDict("feed");
    auto fc = feed->subDict("composition");
    sVector zF(n, 0.0);
    scalar sumF = 0.0;
    for (const auto& k : fc->keys()) { zF[indexIn(names, k, "feed.composition")] = fc->lookupScalar(k); }
    for (const auto v : zF) sumF += v;
    if (std::abs(sumF - 1.0) > 1.0e-6)
        throw std::runtime_error("minimumReflux: feed.composition sums to " + std::to_string(sumF) + ", not 1");
    if (!feed->found("q"))
        throw std::runtime_error("minimumReflux: declare the feed's liquid fraction `q` in `feed` "
                                 "(1 = saturated liquid, 0 = saturated vapour); it has no default");
    const scalar q = feed->lookupScalar("q");

    auto dd = dict->subDict("distillate");
    if (dd->keys().size() != n - 1)
        throw std::runtime_error("minimumReflux: `distillate` takes exactly " + std::to_string(n - 1)
            + " mole fraction(s) (the last is the difference to 1); got " + std::to_string(dd->keys().size()));
    sVector xD(n, -1.0);
    scalar sumD = 0.0;
    for (const auto& k : dd->keys())
    {
        const std::size_t i = indexIn(names, k, "distillate");
        xD[i] = dd->lookupScalar(k);
        sumD += xD[i];
    }
    for (auto& v : xD) if (v < 0.0) v = 1.0 - sumD;
    for (const auto v : xD)
        if (v < 0.0) throw std::runtime_error("minimumReflux: the declared distillate fractions sum above 1");

    auto bd = dict->subDict("bottoms");
    if (bd->keys().size() != 1)
        throw std::runtime_error("minimumReflux: `bottoms` takes exactly ONE mole fraction; the others "
                                 "follow from the overall balance (the products and the feed are collinear)");
    const std::size_t kB = indexIn(names, bd->keys().front(), "bottoms");
    const scalar xBk = bd->lookupScalar(bd->keys().front());

    //  The operating reflux is a design choice and has no default (the rule
    //  of the shortcut column): a multiple of r_min, or a ratio.
    const bool haveFactor = dict->found("refluxFactor");
    const bool haveRatio  = dict->found("refluxRatio");
    if (haveFactor == haveRatio)
        throw std::runtime_error("minimumReflux: declare EXACTLY ONE of `refluxFactor` (r = refluxFactor * "
            "r_min) and `refluxRatio` (r itself): the reflux at which stages and the feed stage are "
            "counted.  It has no default: the operating reflux is a design choice (a first estimate is "
            "1.5 r_min for a homogeneous column, Doherty & Malone p. 220)");
    const scalar factor = haveFactor ? dict->lookupScalar("refluxFactor") : 0.0;
    const scalar ratio  = haveRatio ? dict->lookupScalar("refluxRatio") : -1.0;
    if (haveFactor && !(factor >= 1.0))
        throw std::runtime_error("minimumReflux: refluxFactor must be >= 1");
    if (haveRatio && !(ratio >= 0.0))
        throw std::runtime_error("minimumReflux: refluxRatio must be >= 0");

    mr::Options opt;
    if (dict->found("scan")) opt.nScan = static_cast<int>(dict->subDict("scan")->lookupScalar("n"));
    if (dict->found("tolerance"))
    {
        auto t = dict->subDict("tolerance");
        opt.tolR     = t->lookupScalarOrDefault("r", opt.tolR);
        opt.tolPinch = t->lookupScalarOrDefault("pinch", opt.tolPinch);
    }
    opt.maxStages = static_cast<int>(dict->lookupScalarOrDefault("maxStages", opt.maxStages));
    if (opt.nScan < 4 || opt.maxStages < 4)
        throw std::runtime_error("minimumReflux: scan.n and maxStages must be at least 4");

    const mr::Spec spec = mr::balance(zF, xD, kB, xBk, q);
    const mr::Result res = mr::solve(eq, spec, factor, opt, ratio);
    found_ = res.found;
    hasDesign_ = res.hasDesign;

    //  ---- diagnostics ----------------------------------------------------------
    diag_["feasible"]        = res.found ? 1.0 : 0.0;
    diag_["feasibleWindows"] = static_cast<scalar>(res.windows);
    diag_["D_F"] = spec.DF;
    diag_["B_F"] = spec.BF;
    int notEnded = 0;
    for (const auto& row : res.scan) if (!row.ended) ++notEnded;
    diag_["marchesNotEnded"] = static_cast<scalar>(notEnded);
    diag_["stalledRefluxes"] = static_cast<scalar>(res.nStalled);
    if (res.found)
    {
        diag_["r_min"]    = res.rMin;
        diag_["tau_min"]  = res.tauMin;
        diag_["s_min"]    = res.sMin;
        diag_["VB_F_min"] = res.VBFmin;
        diag_["controllingPinch"] = static_cast<scalar>(res.controllingPinch);
        diag_["r"] = res.design.r;
        if (res.rMin > 0.0) diag_["r_over_r_min"] = res.design.r / res.rMin;
        diag_["s"] = res.design.s;
        //  For a binary every stripping stage inside the overlap is a possible
        //  feed stage; "crossings" counts intersections of two curves, a ternary notion.
        if (!binary_) diag_["crossings"] = static_cast<scalar>(res.design.crossings.size());
        if (res.hasDesign)
        {
            diag_["N_rect"]    = res.nRect;
            diag_["N_strip"]   = res.nStrip;
            diag_["N_total"]   = static_cast<scalar>(res.nTotal);
            diag_["feedStage"] = static_cast<scalar>(res.feedStage);
        }
    }
    //  The binary limit, closed form (Eq. 4.59 at the feed pinch, saturated
    //  liquid feed): r_min = (x_D - y*(z_F))/(y*(z_F) - z_F), y* from the SAME
    //  equilibrium.  Exact unless a tangent pinch controls.
    scalar closed = 0.0;
    bool haveClosed = false;
    if (binary_ && std::abs(q - 1.0) < 1.0e-12 && res.found)
    {
        sVector yF;
        scalar Tf = 0.0;
        const std::size_t c = std::abs(xD[0] - spec.xB[0]) >= std::abs(xD[1] - spec.xB[1]) ? 0 : 1;
        if (eq.bubble(zF, yF, Tf) && std::abs(yF[c] - zF[c]) > 1.0e-14)
        {
            closed = (xD[c] - yF[c]) / (yF[c] - zF[c]);
            haveClosed = true;
            diag_["r_min_closedForm"]      = closed;
        }
    }

    //  ---- tables ------------------------------------------------------------------
    const scalar kS3 = std::sqrt(3.0);
    std::size_t light = 0;
    if (binary_) light = xD[0] >= spec.xB[0] ? 0 : 1;
    auto XY = [&](const sVector& x, const sVector& y, scalar& X, scalar& Y)
    {
        if (binary_) { X = x[light]; Y = y[light]; }
        else         { X = x[2] + 0.5 * x[0]; Y = 0.5 * kS3 * x[0]; }
    };
    auto profileTable = [&](const std::string& nm, const std::string& what, const mr::Profile& pr)
    {
        PublishedTable t;
        t.name = nm;
        t.description = what;
        t.columns.push_back({ "stage", "-" });
        for (const auto& c : names) t.columns.push_back({ "x_" + c, "-" });
        for (const auto& c : names) t.columns.push_back({ "y_" + c, "-" });
        t.columns.push_back({ "T", "K" });
        t.columns.push_back({ "X", "-" });
        t.columns.push_back({ "Y", "-" });
        for (std::size_t k = 0; k < pr.stages.size(); ++k)
        {
            const auto& st = pr.stages[k];
            std::vector<scalar> row{ static_cast<scalar>(k) };
            for (const auto v : st.x) row.push_back(v);
            for (const auto v : st.y) row.push_back(v);
            row.push_back(st.T);
            scalar X = 0.0, Y = 0.0;
            XY(st.x, st.y, X, Y);
            row.push_back(X);
            row.push_back(Y);
            t.rows.push_back(std::move(row));
        }
        if (!t.rows.empty()) tables_.push_back(std::move(t));
    };

    {
        PublishedTable t;
        t.name = "scan";
        t.description = "one row per reflux ratio of the scan: tau = r/(r+1), r, whether the two profiles "
                        "intersect (1) or not (0), the smallest distance between them in mole fraction, the "
                        "points marched in both sections, and whether both marches ended at a pinch (1)";
        t.columns = { {"tau", "-"}, {"r", "-"}, {"feasible", "-"}, {"distance", "-"}, {"stages", "-"}, {"ended", "-"}, {"stalled", "-"} };
        for (const auto& row : res.scan)
            t.rows.push_back({ row.tau, row.r, row.feasible ? 1.0 : 0.0,
                               std::isfinite(row.distance) ? row.distance : -1.0,
                               static_cast<scalar>(row.stages), row.ended ? 1.0 : 0.0,
                               row.stalled ? 1.0 : 0.0 });
        tables_.push_back(std::move(t));
    }
    const std::string stageDoc = ": stage 0 is the product (reboiler liquid / reflux), then one row per "
                                 "theoretical stage away from it; liquid x, its equilibrium vapour y, T";
    if (res.found)
    {
        profileTable("stripping_min",  "stripping profile at r_min" + stageDoc, res.atMin.strip);
        profileTable("rectifying_min", "rectifying profile at r_min" + stageDoc, res.atMin.rect);
        profileTable("stripping",  "stripping profile at the operating r" + stageDoc, res.design.strip);
        profileTable("rectifying", "rectifying profile at the operating r" + stageDoc, res.design.rect);

        PublishedTable t;
        t.name = "pinches";
        t.description = "the end of each march: section (1 stripping, 2 rectifying), at (1 r_min, 2 the operating r), "
                        "r, the liquid there, the max-norm residual of the pinch equation (4.58 / 4.57), the "
                        "collinearity residual (4.62 / 4.60), and how the march ended (0 pinch, 1 maxStages, "
                        "2 equilibrium solve not converged)";
        t.columns = { {"section", "-"}, {"at", "-"}, {"r", "-"} };
        for (const auto& c : names) t.columns.push_back({ "x_" + c, "-" });
        t.columns.push_back({ "residual", "-" });
        t.columns.push_back({ "collinearity", "-" });
        t.columns.push_back({ "end", "-" });
        t.columns.push_back({ "X", "-" });
        t.columns.push_back({ "Y", "-" });
        auto addPinch = [&](scalar section, scalar at, scalar r, const mr::Profile& pr)
        {
            if (pr.stages.empty()) return;
            const auto& st = pr.stages.back();
            std::vector<scalar> row{ section, at, r };
            for (const auto v : st.x) row.push_back(v);
            row.push_back(pr.pinchResidual);
            row.push_back(pr.collinearity);
            row.push_back(static_cast<scalar>(static_cast<int>(pr.end)));
            scalar X = 0.0, Y = 0.0;
            XY(st.x, st.y, X, Y);
            row.push_back(X);
            row.push_back(Y);
            t.rows.push_back(std::move(row));
        };
        addPinch(1, 1, res.atMin.r, res.atMin.strip);
        addPinch(2, 1, res.atMin.r, res.atMin.rect);
        addPinch(1, 2, res.design.r, res.design.strip);
        addPinch(2, 2, res.design.r, res.design.rect);
        tables_.push_back(std::move(t));
    }
    {
        PublishedTable t;
        t.name = "points";
        t.description = "the declared points: 1 feed, 2 distillate, 3 bottoms (by the overall balance), "
                        "4 the profiles' crossing at the operating reflux (the feed stage's liquid)";
        t.columns = { {"point", "-"} };
        for (const auto& c : names) t.columns.push_back({ "x_" + c, "-" });
        t.columns.push_back({ "X", "-" });
        t.columns.push_back({ "Y", "-" });
        auto addPoint = [&](scalar id, const sVector& x)
        {
            std::vector<scalar> row{ id };
            for (const auto v : x) row.push_back(v);
            scalar X = 0.0, Y = 0.0;
            XY(x, x, X, Y);              // a binary point sits on the diagonal
            row.push_back(X);
            row.push_back(Y);
            t.rows.push_back(std::move(row));
        };
        addPoint(1, zF);
        addPoint(2, xD);
        addPoint(3, spec.xB);
        if (res.hasDesign)
        {
            const mr::Crossing* best = nullptr;
            for (const auto& c : res.design.crossings)
                if (!best || c.nRect + c.nStrip < best->nRect + best->nStrip) best = &c;
            if (best) addPoint(4, best->x);
        }
        tables_.push_back(std::move(t));
    }
    {
        PublishedTable t;
        t.name = "outline";
        t.columns = { {"X", "-"}, {"Y", "-"} };
        if (binary_)
        {
            t.description = "the diagonal y = x of the y-x diagram";
            t.rows = { { 0.0, 0.0 }, { 1.0, 1.0 } };
        }
        else
        {
            t.description = "the triangle's corners in the equilateral picture (" + names[0] + " on top, "
                          + names[1] + " left, " + names[2] + " right)";
            t.rows = { { 0.5, 0.5 * kS3 }, { 0.0, 0.0 }, { 1.0, 0.0 }, { 0.5, 0.5 * kS3 } };
        }
        tables_.push_back(std::move(t));
    }
    if (binary_)
    {
        PublishedTable t;
        t.name = "equilibrium";
        t.description = "the equilibrium curve y*(x) of " + names[light] + " the marches step on";
        t.columns = { {"X", "-"}, {"Y", "-"}, {"T", "K"} };
        for (int k = 0; k <= 50; ++k)
        {
            sVector x(2, 0.0), y;
            scalar T = 0.0;
            x[light] = static_cast<scalar>(k) / 50.0;
            x[1 - light] = 1.0 - x[light];
            if (eq.bubble(x, y, T)) t.rows.push_back({ x[light], y[light], T });
        }
        if (!t.rows.empty()) tables_.push_back(std::move(t));
    }
    title_ = binary_ ? "y-x diagram of " + names[light]
                     : "triangle: " + names[0] + " (top), " + names[1] + " (left), " + names[2] + " (right)";

    //  ---- the log -------------------------------------------------------------------
    if (verbosity >= 2)
    {
        std::cout << std::defaultfloat << std::setprecision(6)
                  << "\n=========================  minimumReflux  ==========================\n"
                  << "  Boundary value method (Doherty & Malone 2001, Secs. 4.2-4.3, 5.5).\n"
                  << "  ASSUMED: constant molar overflow (no energy balance), one liquid per\n"
                  << "  stage (not tested), total condenser.  A first estimate for a rigorous\n"
                  << "  column, not a replacement for it.\n"
                  << "  Equilibrium: " << eqText << "\n"
                  << "  components  ";
        for (const auto& c : names) std::cout << c << "  ";
        std::cout << "\n  feed        " << fmt(zF) << "   q = " << q << "\n"
                  << "  distillate  " << fmt(xD) << "\n"
                  << "  bottoms     " << fmt(spec.xB) << "   (overall balance, Eqs. 4.4-4.7)\n"
                  << std::fixed << std::setprecision(5)
                  << "  D/F = " << spec.DF << "   B/F = " << spec.BF << "\n"
                  << "  rectifying line (4.11), stripping line (4.12), s from r by (4.10)\n"
                  << "  scan: " << res.scan.size() << " reflux ratios, tau = r/(r+1) from 0 to "
                  << res.scan.back().tau << " (r up to " << res.scan.back().r << "); feasible windows: "
                  << res.windows << "\n";
        if (notEnded > 0)
            std::cout << "  NOTE: at " << notEnded << " reflux ratio(s) of the scan a march did not end at a\n"
                      << "  pinch within maxStages = " << opt.maxStages << " (or its equilibrium solve stopped):\n"
                      << "  a crossing beyond the marched stages is not seen (table `scan`, column `ended`).\n";
        if (res.nStalled > 0)
            std::cout << "  STALLED: " << res.nStalled << " reflux ratio(s) of the scan have NO verdict (first: "
                      << res.stalledReason << ");\n"
                      << "  they are counted neither feasible nor infeasible (table `scan`, column `stalled`).\n";
        if (!res.found && res.nStalled > 0)
            std::cout << "  VERDICT: STALLED, NOT INFEASIBLE.  No reflux of the scan was certified feasible,\n"
                      << "  and the verdict at " << res.nStalled << " of them is unknown (" << res.stalledReason << ").\n"
                      << "  Raise maxStages or change the equilibrium route before reading this as a finding.\n";
        else if (!res.found)
            std::cout << "  VERDICT: INFEASIBLE AT EVERY REFLUX OF THE SCAN.  The two profiles never\n"
                      << "  intersect: no column makes this product pair from this feed, however\n"
                      << "  tall.  This is a finding about the PRODUCTS (a distillation boundary,\n"
                      << "  or a trace specification the other section cannot reach), not about\n"
                      << "  the reflux.  Smallest distance on the scan: see table `scan`.\n";
        else
        {
            if (res.atZero)
                std::cout << "  the profiles intersect already at r = 0: r_min = 0\n";
            std::cout << "  r_min           = " << res.rMin << "   (tau = " << res.tauMin << ", bisection to "
                      << std::scientific << std::setprecision(1) << opt.tolR << std::fixed << std::setprecision(5) << ")\n"
                      << "  s_min           = " << res.sMin << "   (4.10)\n"
                      << "  (V_B/F)_min     = " << res.VBFmin << "   (4.69)\n"
                      << "  controlling pinch: "
                      << (res.controllingPinch == 0 ? "the two pinches coincide (binary feed pinch)"
                        : res.controllingPinch == 1 ? "one profile ends on the other"
                        : "a JUMP in feasibility: tangent pinch suspected")
                      << "; distance just below r_min = " << std::scientific << std::setprecision(2)
                      << res.distanceBelow << std::fixed << std::setprecision(5) << "\n";
            if (haveClosed)
                std::cout << "  binary closed form (4.59 at the feed pinch) = " << closed
                          << "   difference = " << std::scientific << std::setprecision(2)
                          << res.rMin - closed << std::fixed << std::setprecision(5) << "\n";
            if (res.bracketStalled)
                std::cout << "  NOTE: the bracket of r_min touched a stalled reflux (no verdict): r_min is an UPPER\n"
                          << "  bound within the bisection tolerance, not a certified lower edge.\n";
            if (res.windows > 1)
                std::cout << "  NOTE: " << res.windows << " feasible windows on the scan; r_min is the lower edge of the\n"
                          << "  LOWEST one, and feasibility is lost and regained above it (table `scan`).\n";
            if (haveFactor)
                std::cout << "  at r = " << factor << " r_min = " << res.design.r << "  (s = " << res.design.s << "):\n";
            else
                std::cout << "  at the declared r = " << res.design.r << " = " << res.design.r / res.rMin
                          << " r_min  (s = " << res.design.s << "):\n";
            if (res.hasDesign)
            {
                std::cout << std::setprecision(2)
                          << "    feed stage position from the top   N_rect  = " << res.nRect << "\n"
                          << "    stages below it, reboiler included N_strip = " << res.nStrip << "\n"
                          << "    theoretical stages                 N_total = " << res.nTotal
                          << "   feed on stage " << res.feedStage << " from the top\n";
                if (!binary_ && res.design.crossings.size() > 1)
                    std::cout << "    NOTE: the profiles intersect " << res.design.crossings.size()
                              << " times at this reflux (p. 220, step 3d);\n"
                              << "    the design with the fewest stages is the one reported.\n";
            }
            else
                std::cout << "    the profiles do NOT intersect at this reflux (feasibility is not\n"
                          << "    monotone here): no stage count.\n";
        }
        std::cout << "====================================================================\n"
                  << std::defaultfloat << std::setprecision(6);
    }
    return 0;
}

std::string MinimumRefluxOp::defaultViews(const std::string& op) const
{
    auto ser = [&](const std::string& nm, const std::string& label, const std::string& tbl,
                   const std::string& style)
    {
        return " { name " + nm + "; label \"" + label + "\"; op " + op + "; table " + tbl
             + "; x X; y Y; style " + style + "; }";
    };
    std::string s = ser("outline", binary_ ? "y = x" : "triangle", "outline", "lines");
    if (binary_) s += ser("equilibrium", "equilibrium y*(x)", "equilibrium", "lines");
    if (found_)
    {
        s += ser("stripping_min", "stripping profile at r_min", "stripping_min", "linesMarkers");
        s += ser("rectifying_min", "rectifying profile at r_min", "rectifying_min", "linesMarkers");
        s += ser("stripping", "stripping profile at the operating r", "stripping", "linesMarkers");
        s += ser("rectifying", "rectifying profile at the operating r", "rectifying", "linesMarkers");
        s += ser("pinches", "ends of the marches (pinches)", "pinches", "markers");
    }
    s += ser("points", "feed, distillate, bottoms, crossing", "points", "markers");
    return "{ name profiles; type series; title \"" + op + ": section profiles under constant molar overflow, "
           + title_ + "\"; xAxis { label \"" + (binary_ ? "liquid mole fraction, x" : "equilateral X")
           + "\"; unit \"-\"; scale linear; } yAxis { label \"" + (binary_ ? "vapour mole fraction, y" : "equilateral Y")
           + "\"; unit \"-\"; scale linear; } series (" + s + " ); }\n"
           "{ name scan; type series; op " + op + "; table scan; x tau; y ( distance ); style linesMarkers;"
           " title \"" + op + ": smallest distance between the two profiles against tau = r/(r+1) (0 = they intersect)\";"
           " xAxis { label \"tau = r/(r+1)\"; } yAxis { label \"distance between the profiles\"; } }\n";
}

} // namespace Choupo
