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
Description
    `residual { kind composite; blocks ( ... ); }` -- a JOINT fit of a system
    whose evidence lives on several pairs and several properties at once.

    The single kinds of `fitParameters` (T_bubble, T_bubble+LLE, T_bubble+HE,
    T_bubble+ternaryLLE) are mutually exclusive and their bubble rows read ONE
    pair.  A ternary system (benzene + ethanol + water) has bubble
    temperatures of one binary, tie lines of another and ternary tie lines of
    all three; fitted pair by pair, each answer ignores what the others know.
    A composite is the least-squares problem over ALL of that evidence, with
    the free parameters the union of the named free pairs' parameters and the
    held pairs read from their records.

        residual
        {
            kind    composite;
            blocks
            (
                { kind T_bubble;  pair ( a b ); dataset "..."; P 101.325 kPa;
                  sigma 0.2; origin "..."; }                      // sigma in K
                { kind LLE;       pair ( b c ); dataset "...";
                  liquidLiquid { sigmaRelative 0.05; origin "..."; } }
                { kind HE;        pair ( a b ); dataset "...";
                  excessEnthalpy { sigma 20; origin "..."; } }
                { kind ternaryLLE; dataset "...";
                  ternaryLLE { components ( a b c ); sigma 0.05; origin "..."; } }
            );
        }

    Each block contributes its rows with ITS OWN sigma (declared with its
    origin, never defaulted) and its own dataset, whose provenance is read and
    announced as for any evidence.  A row is (model - measured)/sigma,
    dimensionless, so all blocks add in one chi2.  The block kinds are the rows
    of the single kinds, evaluated by the same code (LleResidual.cpp); only the
    pair a row reads differs per block.  `LLE` accepts `scale absolute;`
    (sigma, mole fraction) beside the default `relative` (sigmaRelative).

    The search is the Levenberg-Marquardt of the single kinds (forward-
    difference Jacobian, bounds by clamping, the same `options`).  Only
    `objective { method leastSquares; }` is built (or no `objective` block).
    Reported: per block (rows, AAD, max, in the block's own unit) and per
    pair (parameters, standard errors, the correlation matrix).  Evaluate
    mode, held-out evidence, the proposal file and published tables are NOT
    built for a composite and are refused by name.
\*---------------------------------------------------------------------------*/

#include "FitParameters.H"
#include "FitAlgebra.H"
#include "FitObjective.H"
#include "EvidencePartition.H"
#include "LleResidual.H"
#include "core/Advisory.H"
#include "core/Units.H"
#include "thermo/Database.H"
#include "thermo/ThermoPackage.H"
#include "thermo/ThermoPackageBuilder.H"
#include "unitOperations/saturation/BubblePoint.H"

#include <algorithm>
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <sstream>
#include <stdexcept>

namespace Choupo {

namespace {

const char* const WHO = "fitParameters(composite)";

struct Block
{
    std::string kind;                 // T_bubble | LLE | HE | ternaryLLE
    std::string a, b;                 // the pair (comp1 carries x)
    std::string dataset;
    std::string origin;
    scalar      sigma = 1.0;          // the block's own divisor (K, dx, dx/x, J/mol, ln a)
    //  T_bubble rows
    sVector     x, T, P;
    //  LLE / HE / ternaryLLE rows: first = 0, local index
    lle::Rows   rows;
    sVector     w;                    // 1/sigma per row (non-bubble)
    std::size_t nRows() const
    { return kind == "T_bubble" ? x.size() : rows.size(); }
};

[[noreturn]] void refuse(const std::string& m)
{
    throw std::runtime_error(std::string(WHO) + ": " + m);
}

std::vector<std::string> pairOf(const DictPtr& bd, const std::string& at)
{
    if (!bd->found("pair")) refuse(at + " needs `pair ( a b );` (a is the component whose mole fraction the dataset carries).");
    const auto p = bd->lookupWordList("pair");
    if (p.size() != 2) refuse(at + ": `pair` names exactly TWO components.");
    return {p[0], p[1]};
}

scalar readOwnSigma(const DictPtr& bd, const std::string& at)
{
    if (!bd->found("sigma") || !bd->found("origin") || bd->lookupWord("origin").empty())
        refuse(at + " needs BOTH `sigma <K>;` and a non-empty `origin \"...\";` (where the"
               " weight came from); the engine does not choose a scale.");
    const scalar s = bd->lookupScalar("sigma");
    if (!(s > 0.0 && s <= 100.0)) refuse(at + ": `sigma` = " + std::to_string(s) + " K, in (0, 100].");
    return s;
}

std::string propertyOfFile(const EvidenceDataset& ds)
{
    return Dictionary::fromFile(ds.path)->lookupWordOrDefault("property", "");
}

std::vector<EvidenceDataset> fitSets(const DictPtr& bd, const std::string& at,
                                     const std::string& wantProperty, int verbosity)
{
    if (!bd->found("dataset"))
        refuse(at + " needs `dataset \"<file>\";` (one dataset per block; declare a second"
               " block for a second file).");
    const EvidencePartition part = EvidencePartition::read(bd, std::string(WHO) + " " + at);
    if (!part.validation().empty())
        refuse(at + ": held-out evidence is not built for a composite.");
    part.announce(std::string(WHO) + " " + at, verbosity);
    std::vector<EvidenceDataset> sets = part.fit();
    for (const auto& ds : sets)
        if (propertyOfFile(ds) != wantProperty)
            refuse(at + ": dataset '" + ds.path + "' declares `property " + propertyOfFile(ds)
                   + ";`; a `" + bd->lookupWord("kind") + "` block reads `property " + wantProperty + ";`.");
    return sets;
}

//  the segments of `...binaryParameters.<pair>.<key>`
std::string pairLabelOf(const std::string& path)
{
    std::vector<std::string> seg;
    std::string cur;
    for (char c : path) { if (c == '.') { seg.push_back(cur); cur.clear(); } else cur += c; }
    seg.push_back(cur);
    if (seg.size() >= 3 && seg[seg.size() - 3] == "binaryParameters") return seg[seg.size() - 2];
    return "(not a pair parameter)";
}

}  // namespace

int FitParameters::runCompositeFit(const DictPtr& dict, const DictPtr& fitSource,
                                   const std::vector<std::string>& paths,
                                   const sVector& value0, const sVector& lo,
                                   const sVector& hi, bool evalMode, bool replay,
                                   int verbosity)
{
    diag_.clear(); curation_.clear(); tables_.clear(); paramPaths_ = paths;
    if (evalMode) refuse("mode evaluate is not built for a composite (a composite is a FIT).");
    if (dict->found("evidence") || dict->found("dataset"))
        refuse("the datasets are declared inside each `blocks` entry; an op-level `evidence`"
               " or `dataset` beside them would be a second home for the same declaration.");
    fitobj::requireLeastSquares(dict, "composite");
    auto res = dict->subDict("residual");
    if (!res->hasDictList("blocks") || res->lookupDictList("blocks").empty())
        refuse("`residual { blocks ( { kind ...; pair ( a b ); dataset ...; } ... ); }` is empty.");
    const std::size_t P = paths.size();

    // ---- read the blocks --------------------------------------------------
    std::vector<Block> blocks;
    std::size_t bi = 0;
    for (const auto& bd : res->lookupDictList("blocks"))
    {
        Block B;
        const std::string at = "block " + std::to_string(bi);
        B.kind = bd->lookupWordOrDefault("kind", "");
        B.dataset = bd->lookupWordOrDefault("dataset", "");
        if (B.kind == "T_bubble")
        {
            const auto pr = pairOf(bd, at + " (T_bubble)"); B.a = pr[0]; B.b = pr[1];
            B.sigma = readOwnSigma(bd, at + " (T_bubble)");
            B.origin = bd->lookupWord("origin");
            const auto sets = fitSets(bd, at + " (T_bubble)", "binaryVLE.T_bubble", verbosity);
            const std::vector<std::string> xN{"x1", "x", "liquidMoleFraction", "x_" + B.a, "x[" + B.a + "]"};
            const std::vector<std::string> tN{"T", "Tbubble", "T_bubble", "temperature", "Boiling_temperature_at_pressure_P"};
            const std::vector<std::string> pN{"P", "Pressure", "pressure", "p"};
            std::size_t nP = 0;
            for (const auto& pt : EvidencePartition::loadAll(sets, xN, tN, std::string(WHO) + " " + at, pN))
            {
                B.x.push_back(pt.x); B.T.push_back(pt.y); B.P.push_back(pt.z);
                if (pt.hasZ()) ++nP;
            }
            if (B.x.empty()) refuse(at + ": the dataset loaded zero points.");
            const bool scalarP = bd->found("P");
            if (nP != 0 && nP != B.x.size()) refuse(at + ": some points carry a pressure and some do not.");
            if (nP != 0 && scalarP) refuse(at + ": `P` is declared AND the dataset carries a pressure column (two homes for one fact).");
            if (nP == 0)
            {
                if (!scalarP) refuse(at + ": no pressure; declare `P <value> <unit>;` in the block or give the dataset a P column.");
                B.P.assign(B.x.size(), bd->lookupScalar("P", Dims::pressure));
            }
        }
        else if (B.kind == "LLE")
        {
            const auto pr = pairOf(bd, at + " (LLE)"); B.a = pr[0]; B.b = pr[1];
            const bool relative = bd->lookupWordOrDefault("scale", "relative") == "relative";
            if (!relative && bd->lookupWord("scale") != "absolute") refuse(at + ": `scale` is relative or absolute.");
            B.sigma = lle::readSigma(bd, relative);
            B.origin = bd->subDict("liquidLiquid")->lookupWord("origin");
            B.rows = lle::load(fitSets(bd, at + " (LLE)", lle::propertyLLE, verbosity), B.a, B.sigma, 0,
                               std::string(WHO) + " " + at, relative);
            B.w.assign(B.rows.size(), 1.0 / B.sigma);
        }
        else if (B.kind == "HE")
        {
            const auto pr = pairOf(bd, at + " (HE)"); B.a = pr[0]; B.b = pr[1];
            B.sigma = lle::readSigmaHE(bd);
            B.origin = bd->subDict("excessEnthalpy")->lookupWord("origin");
            B.rows.first = 0; B.rows.sigmaHE = B.sigma;
            lle::loadHE(B.rows, fitSets(bd, at + " (HE)", lle::propertyHE, verbosity), B.a,
                        std::string(WHO) + " " + at);
            B.w.assign(B.rows.size(), 1.0 / B.sigma);
        }
        else if (B.kind == "ternaryLLE")
        {
            const auto comps = lle::readTernComponents(bd);
            B.a = comps[0]; B.b = comps[1];
            B.sigma = lle::readSigmaTern(bd);
            B.origin = bd->subDict("ternaryLLE")->lookupWord("origin");
            B.rows.first = 0; B.rows.sigmaTern = B.sigma;
            lle::loadTern(B.rows, fitSets(bd, at + " (ternaryLLE)", lle::propertyTern, verbosity), comps,
                          std::string(WHO) + " " + at);
            B.w.assign(B.rows.size(), 1.0 / B.sigma);
        }
        else
            refuse(at + ": `kind " + B.kind + ";` is not a block kind.  The block kinds are"
                   " T_bubble, LLE, HE and ternaryLLE.");
        if (B.nRows() == 0) refuse(at + " (" + B.kind + "): the dataset carries no rows.");
        blocks.push_back(std::move(B));
        ++bi;
    }
    const std::size_t nB = blocks.size();

    // ---- the package, rebuilt per evaluation ------------------------------
    DictPtr work = fitSource->deepCopy();
    if (work->lookupWordOrDefault("recordType", "") != "thermophysicalPropertySystem")
        refuse("the case system must declare `recordType thermophysicalPropertySystem;`.");
    sVector val = value0;
    auto buildThermo = [&](const sVector& v)
    {
        for (std::size_t i = 0; i < P; ++i) work->setScalarAtPath(paths[i], v[i]);
        return ThermoPackageBuilder::build(work, *database());
    };

    //  The residual vector, block after block; a block's rows are scaled by
    //  its own sigma.  `unweighted` (when given) gets the physical residual
    //  in the block's own unit (K, dx, J/mol, ln a).
    std::vector<std::size_t> offset(nB + 1, 0);
    for (std::size_t b = 0; b < nB; ++b) offset[b + 1] = offset[b] + blocks[b].nRows();
    const std::size_t N = offset[nB];
    auto residuals = [&](const ThermoPackage& th, sVector& r, sVector* unw)
    {
        r.assign(N, 0.0);
        if (unw) unw->assign(N, 0.0);
        const std::size_t n = th.n();
        for (std::size_t b = 0; b < nB; ++b)
        {
            const Block& B = blocks[b];
            const std::size_t i1 = th.indexOf(B.a);
            const std::size_t i2 = (B.kind == "ternaryLLE") ? 1 : th.indexOf(B.b);
            if (B.kind == "T_bubble")
            {
                for (std::size_t k = 0; k < B.x.size(); ++k)
                {
                    sVector x(n, 0.0);
                    x[i1] = B.x[k]; x[i2] = 1.0 - B.x[k];
                    auto bp = BubblePoint::compute(th, x, B.P[k]);
                    const scalar d = bp.converged ? bp.T - B.T[k] : lle::penalty;
                    r[offset[b] + k] = bp.converged ? d / B.sigma : lle::penalty;
                    if (unw) (*unw)[offset[b] + k] = d;
                }
            }
            else
                for (std::size_t k = 0; k < B.rows.size(); ++k)
                {
                    r[offset[b] + k] = lle::row(th, B.rows, k, i1, i2, &B.w);
                    if (unw) (*unw)[offset[b] + k] = lle::row(th, B.rows, k, i1, i2, nullptr);
                }
        }
    };
    auto chi2Of = [](const sVector& r) { scalar s = 0.0; for (scalar v : r) s += v * v; return s; };

    // ---- options, header --------------------------------------------------
    int    maxIter = 40;
    scalar tol = 1.0e-4, fdStep = 1.0e-3, lambda = 1.0e-3;
    if (dict->found("options"))
    {
        auto o = dict->subDict("options");
        if (o->found("maxIter"))   maxIter = static_cast<int>(o->lookupScalar("maxIter"));
        if (o->found("tolerance")) tol     = o->lookupScalar("tolerance");
        if (o->found("fdStep"))    fdStep  = o->lookupScalar("fdStep");
        if (o->found("lambda0"))   lambda  = o->lookupScalar("lambda0");
    }
    if (replay) maxIter = 0;
    if (verbosity >= 1)
    {
        std::cout << "\n==========================  FitParameters (composite)  ==========================\n"
                  << "  Kind:        composite   (" << nB << " blocks, " << N << " rows, " << P << " free parameters)\n";
        for (std::size_t b = 0; b < nB; ++b)
            std::cout << "    block " << b << "  " << std::left << std::setw(11) << blocks[b].kind
                      << std::right << " pair " << blocks[b].a << (blocks[b].kind == "ternaryLLE" ? "..." : "-" + blocks[b].b)
                      << "  " << blocks[b].nRows() << " rows  sigma " << blocks[b].sigma << "  \"" << blocks[b].origin << "\"\n";
        for (std::size_t i = 0; i < P; ++i)
            std::cout << "    " << paths[i] << " = " << std::fixed << std::setprecision(4) << val[i]
                      << "  [" << lo[i] << ", " << hi[i] << "]\n";
        std::cout << "  Objective:   leastSquares   sum of squared scaled residuals (Levenberg-Marquardt)\n";
    }

    AdvisoryFrame search("fitParameters(composite): Levenberg-Marquardt parameter search");
    ThermoPackage thermo = buildThermo(val);
    sVector r_curr;
    residuals(thermo, r_curr, nullptr);
    for (std::size_t b = 0; b < nB; ++b)
        if (blocks[b].kind == "LLE")
        {
            sVector rb(r_curr.begin() + offset[b], r_curr.begin() + offset[b + 1]);
            lle::requireSplitAtStart(blocks[b].rows, rb);
        }
    scalar chi2 = chi2Of(r_curr);

    std::ofstream logCsv;
    if (dict->found("output") && dict->subDict("output")->found("fit_log"))
    {
        logCsv.open(dict->subDict("output")->lookupWord("fit_log"));
        logCsv << "iter,chi2,lambda";
        for (const auto& p : paths) logCsv << "," << p;
        logCsv << "\n";
    }
    auto logIter = [&](int it)
    {
        if (verbosity >= 2)
        {
            std::cout << "  " << std::setw(4) << it << "   " << std::scientific << std::setprecision(5)
                      << std::setw(13) << chi2 << "   " << std::setprecision(2) << std::setw(9) << lambda;
            for (scalar v : val) std::cout << "  " << std::fixed << std::setprecision(4) << v;
            std::cout << "\n";
        }
        if (logCsv.is_open())
        {
            logCsv << it << "," << chi2 << "," << lambda;
            for (scalar v : val) logCsv << "," << v;
            logCsv << "\n";
        }
    };
    logIter(0);

    auto jacobian = [&](std::vector<sVector>& J)
    {
        J.assign(N, sVector(P, 0.0));
        sVector r0; residuals(thermo, r0, nullptr);
        for (std::size_t j = 0; j < P; ++j)
        {
            const scalar p0 = val[j];
            const scalar h = fdStep * std::max(std::abs(p0), 1.0);
            sVector v = val; v[j] = p0 + h;
            ThermoPackage th = buildThermo(v);
            sVector rh; residuals(th, rh, nullptr);
            for (std::size_t k = 0; k < N; ++k) J[k][j] = (rh[k] - r0[k]) / h;
        }
        buildThermo(val);   // leave the working dict at the current values
    };

    bool converged = replay;
    int iter = 0;
    for (iter = 1; iter <= maxIter; ++iter)
    {
        std::vector<sVector> J;
        jacobian(J);
        sVector dp;
        try { dp = fitAlgebra::solveDamped(J, r_curr, lambda); }
        catch (...) { lambda *= 10.0; logIter(iter); continue; }
        sVector trial = val;
        for (std::size_t j = 0; j < P; ++j) trial[j] = std::clamp(trial[j] + dp[j], lo[j], hi[j]);
        ThermoPackage thT = buildThermo(trial);
        sVector rT; residuals(thT, rT, nullptr);
        const scalar chiT = chi2Of(rT);
        if (chiT < chi2)
        {
            const scalar rel = std::abs(chi2 - chiT) / std::max(chi2, 1.0e-30);
            val = trial; chi2 = chiT; r_curr = rT; thermo = std::move(thT);
            lambda *= 0.7;
            logIter(iter);
            if (rel < tol) { converged = true; break; }
        }
        else
        {
            bool tiny = true;
            for (std::size_t j = 0; j < P; ++j)
                tiny = tiny && std::abs(dp[j]) < 1.0e-3 * fdStep * std::max(std::abs(val[j]), 1.0);
            if (tiny) { logIter(iter); converged = true; break; }
            lambda *= 2.5;
            if (lambda > 1.0e12)
                refuse("lambda diverged --- bad initial guess or non-identifiable parameters.");
            logIter(iter);
        }
    }
    search.close();

    // ---- the answer -------------------------------------------------------
    thermo = buildThermo(val);
    sVector rF, uF;
    residuals(thermo, rF, &uF);
    std::vector<sVector> J;
    jacobian(J);
    std::size_t nGood = 0, nPen = 0;
    scalar chi2F = 0.0;
    std::vector<bool> good(N, true);
    for (std::size_t k = 0; k < N; ++k)
    {
        if (std::fabs(rF[k]) >= 9.99e2) { good[k] = false; ++nPen; continue; }
        chi2F += rF[k] * rF[k]; ++nGood;
    }
    const int dof = static_cast<int>(nGood) - static_cast<int>(P);
    std::vector<sVector> JtJ(P, sVector(P, 0.0));
    for (std::size_t k = 0; k < N; ++k)
        if (good[k])
            for (std::size_t i = 0; i < P; ++i)
                for (std::size_t j = 0; j < P; ++j) JtJ[i][j] += J[k][i] * J[k][j];
    bool invOk = false; scalar cond = 0.0;
    const auto Inv = fitAlgebra::invertGaussJordan(JtJ, invOk, cond);
    const scalar s2 = (dof > 0) ? chi2F / dof : std::numeric_limits<scalar>::quiet_NaN();
    const scalar tc = fitAlgebra::tCrit95(dof);
    sVector se(P, std::numeric_limits<scalar>::quiet_NaN());
    std::vector<sVector> corr(P, sVector(P, std::numeric_limits<scalar>::quiet_NaN()));
    scalar maxCorr = 0.0;
    if (invOk && dof > 0)
    {
        for (std::size_t i = 0; i < P; ++i) se[i] = std::sqrt(std::max(Inv[i][i], 0.0) * s2);
        for (std::size_t i = 0; i < P; ++i)
            for (std::size_t j = 0; j < P; ++j)
            {
                const scalar d = std::sqrt(std::max(Inv[i][i] * Inv[j][j], 1.0e-300));
                corr[i][j] = Inv[i][j] / d;
                if (i != j) maxCorr = std::max(maxCorr, std::abs(corr[i][j]));
            }
    }
    const bool identifiable = invOk && dof > 0 && maxCorr < 0.999;

    diag_["n_data"]        = static_cast<scalar>(N);
    diag_["n_blocks"]      = static_cast<scalar>(nB);
    diag_["n_params"]      = static_cast<scalar>(P);
    diag_["dof"]           = static_cast<scalar>(dof);
    diag_["chi2"]          = chi2F;
    if (std::isfinite(s2)) diag_["chi2_reduced"] = s2;
    diag_["rms"]           = nGood ? std::sqrt(chi2F / static_cast<scalar>(nGood)) : std::numeric_limits<scalar>::quiet_NaN();
    diag_["converged"]     = converged ? 1.0 : 0.0;
    diag_["iter"]          = static_cast<scalar>(iter);
    diag_["identifiable"]  = identifiable ? 1.0 : 0.0;
    diag_["penalised_points"] = static_cast<scalar>(nPen);
    diag_["maxAbsCorr"]    = maxCorr;
    diag_["cond"]          = cond;
    int atBound = 0;
    for (std::size_t i = 0; i < P; ++i)
    {
        const scalar span = std::max(std::abs(hi[i] - lo[i]), 1.0e-30);
        const scalar tolB = std::max(1.0e-6 * span, 1.0e-8);
        const bool pinned = std::abs(val[i] - lo[i]) < tolB || std::abs(val[i] - hi[i]) < tolB;
        if (pinned) ++atBound;
        const std::string k = "fit." + std::to_string(i);
        diag_[k + ".value"] = val[i]; diag_[k + ".stderr"] = se[i];
        diag_[k + ".ci95"] = tc * se[i]; diag_[k + ".at_bound"] = pinned ? 1.0 : 0.0;
        for (std::size_t j = 0; j < P; ++j)
            if (j != i) diag_["corr." + std::to_string(i) + "." + std::to_string(j)] = corr[i][j];
    }
    diag_["params_at_bound"] = static_cast<scalar>(atBound);

    //  per block: rows, AAD and max of the physical residual in the block's unit
    struct BS { std::size_t n = 0; scalar aad = 0.0, mx = 0.0; std::string unit; };
    std::vector<BS> bs(nB);
    for (std::size_t b = 0; b < nB; ++b)
    {
        const Block& B = blocks[b];
        BS& s = bs[b];
        if (B.kind == "T_bubble") { s.unit = "K"; }
        else if (B.kind == "LLE") { s.unit = "mole fraction"; }
        else if (B.kind == "HE") { s.unit = "J/mol"; }
        else s.unit = "ln a";
        scalar sum = 0.0;
        for (std::size_t k = offset[b]; k < offset[b + 1]; ++k)
        {
            if (!good[k]) continue;
            sum += std::fabs(uF[k]); s.mx = std::max(s.mx, std::fabs(uF[k])); ++s.n;
        }
        s.aad = s.n ? sum / static_cast<scalar>(s.n) : 0.0;
        const std::string k = "block." + std::to_string(b);
        diag_[k + ".n_rows"] = static_cast<scalar>(B.nRows());
        diag_[k + ".n_used"] = static_cast<scalar>(s.n);
        diag_[k + ".aad"] = s.aad;
        diag_[k + ".max"] = s.mx;
        scalar c2 = 0.0;
        for (std::size_t kk = offset[b]; kk < offset[b + 1]; ++kk) if (good[kk]) c2 += rF[kk] * rF[kk];
        diag_[k + ".chi2"] = c2;
    }

    if (verbosity >= 1)
    {
        std::cout << std::scientific << std::setprecision(4)
                  << "\n  chi2 = " << chi2F << "   dof = " << dof << "   reduced chi2 = " << s2
                  << "   converged " << (converged ? "yes" : "NO") << " (" << iter << " iterations)\n"
                  << "  Identifiability: " << (identifiable ? "parameters individually determined" : "NOT individually identifiable")
                  << "   max |corr| = " << std::fixed << std::setprecision(3) << maxCorr << "\n"
                  << "\n  ERROR REPORT PER BLOCK   (unweighted, the block's own unit)\n";
        for (std::size_t b = 0; b < nB; ++b)
            std::cout << "    block " << b << "  " << std::left << std::setw(11) << blocks[b].kind << std::right
                      << " n " << std::setw(3) << bs[b].n << "   AAD " << std::scientific << std::setprecision(3) << bs[b].aad
                      << "  max " << bs[b].mx << "  " << bs[b].unit << "\n";
        std::cout << "\n  PARAMETERS PER PAIR\n";
        std::vector<std::string> done;
        for (std::size_t i = 0; i < P; ++i)
        {
            const std::string lab = pairLabelOf(paths[i]);
            if (std::find(done.begin(), done.end(), lab) != done.end()) continue;
            done.push_back(lab);
            std::cout << "    pair " << lab << "\n";
            std::vector<std::size_t> mem;
            for (std::size_t j = 0; j < P; ++j) if (pairLabelOf(paths[j]) == lab) mem.push_back(j);
            for (std::size_t j : mem)
                std::cout << "      " << paths[j].substr(paths[j].rfind('.') + 1) << " = " << std::fixed << std::setprecision(6)
                          << val[j] << "  +/- " << tc * se[j] << " (95 %)\n";
            if (mem.size() > 1)
            {
                std::cout << "      correlation:";
                for (std::size_t j : mem) std::cout << "  " << paths[j].substr(paths[j].rfind('.') + 1);
                std::cout << "\n";
                for (std::size_t i2 : mem)
                {
                    std::cout << "        " << std::setw(8) << paths[i2].substr(paths[i2].rfind('.') + 1);
                    for (std::size_t j : mem) std::cout << "  " << std::fixed << std::setprecision(3) << std::setw(7) << corr[i2][j];
                    std::cout << "\n";
                }
            }
        }
        if (nPen > 0) std::cout << "\n  " << nPen << " row(s) penalised (no solution at the fitted parameters); left out of the statistics.\n";
    }
    return 0;
}

}  // namespace Choupo
