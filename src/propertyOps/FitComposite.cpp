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
                { kind tieLine;   dataset "...";  [judgeOnly true;]
                  tieLine { components ( a b c ); distributed a; sigmaX 0.02;
                            sigmaLnD 0.08; sigmaStability 0.001; origin "..."; } }
            );
        }

    `tieLine` (C564) reads the same ternary tie-line datasets as `ternaryLLE`
    and asks the other question: not "are the activities equal AT the
    measured compositions" but "where do the engine's OWN flashed layers lie,
    from the measured midpoint" -- six rows per tie line (four layer
    compositions, ln D of the distributed component, the tangent-plane
    distance of the flashed liquids; LleResidual.H).  `judgeOnly true;` on a
    tieLine block keeps its rows OUT of the objective and of the degrees of
    freedom and reports them with the fitted parameters: evidence the fit
    never saw, judged in the same run.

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
    mode and op-level held-out `evidence` are NOT built for a composite and
    are refused by name (a `judgeOnly` block is its held-out evidence).

    A FIT SHOWS ITSELF (C581).  The composite publishes, per block, the
    measured points beside the fitted model (tables bubble<b>, binodal<b>,
    tieLines<b>, he<b>, ...), the fitted CURVE through them (bubbleCurve<b>,
    binodalCurve<b>), every scaled residual (`residuals`) and the per-block
    statistics with their bands (`blocks`); its default views draw them with
    no `views` declaration.  `acceptance { maxAAD <x> percent; maxLLE <x>;
    maxLnD <x>; maxHE <J/mol>; maxLnA <x>; origin "..."; }` is judged per
    block and gives the verdict (validated / notValidated on judgeOnly
    blocks; fitConsistent / notFitConsistent when only fitted blocks carry a
    band; noCriterion); `output { proposal <file>|auto; }` writes the fitted
    pairs with that verdict.  `judgeOnly true;` is read on every block kind.
    A start that splits no tie line is SCANNED for, and announced.
\*---------------------------------------------------------------------------*/

#include "FitParameters.H"
#include "FitAlgebra.H"
#include "FitObjective.H"
#include "EvidencePartition.H"
#include "LleResidual.H"
#include "core/Advisory.H"
#include "core/Banner.H"
#include "core/Units.H"
#include "thermo/Database.H"
#include "thermo/ThermoPackage.H"
#include "thermo/RecordResolver.H"
#include "thermo/ThermoPackageBuilder.H"
#include "unitOperations/saturation/TwoLiquidBubblePoint.H"

#include <algorithm>
#include <cmath>
#include <filesystem>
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
    //  tieLine rows: lle::tieLineRowsPer per tie line of rows.tern
    lle::TieLineSpec tl;
    bool        judge = false;        // judgeOnly: reported, never in chi2
    std::size_t nRows() const
    {
        if (kind == "tieLine") return lle::tieLineRowsPer * rows.tern.size();
        return kind == "T_bubble" ? x.size() : rows.size();
    }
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
        else if (B.kind == "tieLine")
        {
            B.tl = lle::readTieLineSpec(bd);
            B.a = B.tl.comps[0]; B.b = B.tl.comps[1];
            B.sigma = B.tl.sigmaX;
            B.origin = B.tl.origin;
            B.rows.first = 0;
            lle::loadTern(B.rows, fitSets(bd, at + " (tieLine)", lle::propertyTern, verbosity), B.tl.comps,
                          std::string(WHO) + " " + at);
        }
        else
            refuse(at + ": `kind " + B.kind + ";` is not a block kind.  The block kinds are"
                   " T_bubble, LLE, HE, ternaryLLE and tieLine.");
        //  `judgeOnly true;` on ANY block (C581, dialectic E13): its rows are
        //  evaluated with the fitted parameters and reported, never in the
        //  objective nor in the degrees of freedom -- evidence the fit never saw.
        if (bd->found("judgeOnly"))
        {
            const std::string j = bd->lookupWord("judgeOnly");
            if (j != "true" && j != "false") refuse(at + ": `judgeOnly` is true or false.");
            B.judge = j == "true";
        }
        if (B.nRows() == 0) refuse(at + " (" + B.kind + "): the dataset carries no rows.");
        blocks.push_back(std::move(B));
        ++bi;
    }
    const std::size_t nB = blocks.size();
    {
        bool anyFitted = false;
        for (const auto& B : blocks) anyFitted = anyFitted || !B.judge;
        if (!anyFitted) refuse("every block is `judgeOnly`: there is nothing to fit.");
    }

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
    std::vector<int> twoLiquidRows(nB, 0);      // bubble rows of the report pass that boil as two liquids
    auto residuals = [&](const ThermoPackage& th, sVector& r, sVector* unw)
    {
        if (unw) twoLiquidRows.assign(nB, 0);
        r.assign(N, 0.0);
        if (unw) unw->assign(N, 0.0);
        const std::size_t n = th.n();
        for (std::size_t b = 0; b < nB; ++b)
        {
            const Block& B = blocks[b];
            const std::size_t i1 = th.indexOf(B.a);
            const std::size_t i2 = (B.kind == "ternaryLLE") ? 1 : th.indexOf(B.b);
            //  a judged block costs nothing during the search (its rows are
            //  zero there); in the report pass (`unw` given) its rows carry
            //  their true scaled value, and no statistic of the fit reads them
            if (B.judge && !unw) continue;
            if (B.kind == "tieLine")
            {
                //  one flash per tie line serves its six rows
                const scalar sg[lle::tieLineRowsPer] = {B.tl.sigmaX, B.tl.sigmaX, B.tl.sigmaX, B.tl.sigmaX,
                                                        B.tl.sigmaLnD, B.tl.sigmaStability};
                for (std::size_t t = 0; t < B.rows.tern.size(); ++t)
                {
                    scalar u[lle::tieLineRowsPer], xa[3], xb[3], tm = 0.0;
                    const bool split = lle::tieLineFlash(th, B.tl, B.rows.tern[t], u, xa, xb, tm);
                    for (std::size_t q = 0; q < lle::tieLineRowsPer; ++q)
                    {
                        const std::size_t k = offset[b] + lle::tieLineRowsPer * t + q;
                        const bool pen = !split && q < 5;
                        r[k] = pen ? lle::penalty : u[q] / sg[q];
                        if (unw) (*unw)[k] = u[q];
                    }
                }
            }
            else if (B.kind == "T_bubble")
            {
                for (std::size_t k = 0; k < B.x.size(); ++k)
                {
                    sVector x(n, 0.0);
                    x[i1] = B.x[k]; x[i2] = 1.0 - B.x[k];
                    twoLiquidBubble::Liquids split;     // inside the model's gap: the two liquids' boiling point
                    auto bp = twoLiquidBubble::temperature(th, x, B.P[k], &split);
                    if (unw && split.two) ++twoLiquidRows[b];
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
                      << std::right << " pair " << blocks[b].a << (blocks[b].kind == "ternaryLLE" || blocks[b].kind == "tieLine" ? "..." : "-" + blocks[b].b)
                      << "  " << blocks[b].nRows() << " rows  sigma " << blocks[b].sigma
                      << (blocks[b].kind == "tieLine"
                              ? " (x), " + std::to_string(blocks[b].tl.sigmaLnD) + " (ln D of " + blocks[b].tl.comps[blocks[b].tl.distributed]
                                + "), " + std::to_string(blocks[b].tl.sigmaStability) + " (tangent-plane distance)"
                                + (blocks[b].judge ? "  JUDGED ONLY (not in the objective)" : "")
                              : std::string(blocks[b].judge ? "  JUDGED ONLY (not in the objective)" : ""))
                      << "  \"" << blocks[b].origin << "\"\n";
        for (std::size_t i = 0; i < P; ++i)
            std::cout << "    " << paths[i] << " = " << std::fixed << std::setprecision(4) << val[i]
                      << "  [" << lo[i] << ", " << hi[i] << "]\n";
        std::cout << "  Objective:   leastSquares   sum of squared scaled residuals (Levenberg-Marquardt)\n";
    }

    AdvisoryFrame search("fitParameters(composite): Levenberg-Marquardt parameter search");
    ThermoPackage thermo = buildThermo(val);
    sVector r_curr;
    residuals(thermo, r_curr, nullptr);
    //  A start that splits no measured tie line is not refused any more
    //  (C581, dialectic E9): the engine scans the pair's free energy parameters
    //  for one that does, and ANNOUNCES it (lle::startThatSplits).
    for (std::size_t b = 0; b < nB; ++b)
        if (blocks[b].kind == "LLE" && !blocks[b].judge)
        {
            const Block& B = blocks[b];
            sVector rb(r_curr.begin() + offset[b], r_curr.begin() + offset[b + 1]);
            std::vector<std::size_t> which;
            for (std::size_t i = 0; i < P; ++i)
            {
                const std::string lab = pairLabelOf(paths[i]);
                if (lab == B.a + "-" + B.b || lab == B.b + "-" + B.a) which.push_back(i);
            }
            std::size_t tried = 0;
            const bool moved = lle::startThatSplits(B.rows, rb, paths, which, lo, hi, val,
                [&](const sVector& v)
                {
                    ThermoPackage th = buildThermo(v);
                    const std::size_t i1 = th.indexOf(B.a), i2 = th.indexOf(B.b);
                    sVector out(B.rows.size(), 0.0);
                    for (std::size_t k = 0; k < B.rows.size(); ++k) out[k] = lle::row(th, B.rows, k, i1, i2, &B.w);
                    return out;
                }, std::cout, &tried);
            if (moved)
            {
                thermo = buildThermo(val);
                residuals(thermo, r_curr, nullptr);
                diag_["start_scan.block"] = static_cast<scalar>(b);
                diag_["start_scan.tried"] = static_cast<scalar>(tried);
            }
        }
    scalar chi2 = chi2Of(r_curr);

    std::ofstream logCsv;
    if (dict->found("output") && dict->subDict("output")->found("fit_log"))
    {
        const std::string logFile = dict->subDict("output")->lookupWord("fit_log");
        records::refuseStandardsWrite("fitComposite", "fit_log", logFile);
        logCsv.open(logFile);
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
            const scalar rel = (chi2 - chiT) / chi2;   // chiT < chi2, so chi2 > 0: no floor needed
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
    for (std::size_t b = 0; b < nB; ++b)
        if (twoLiquidRows[b] > 0 && verbosity >= 2)
            std::cout << "  TWO LIQUIDS: block " << blocks[b].a << " + " << blocks[b].b << ": " << twoLiquidRows[b] << " of "
                      << blocks[b].x.size() << " boiling points lie inside the gap this model predicts and are"
                         " scored on the boiling temperature of the two liquids.\n";
    std::vector<sVector> J;
    jacobian(J);
    std::size_t nGood = 0, nPen = 0;
    scalar chi2F = 0.0;
    std::vector<bool> good(N, true);
    for (std::size_t b = 0; b < nB; ++b)
        if (blocks[b].judge)
            for (std::size_t k = offset[b]; k < offset[b + 1]; ++k) good[k] = false;
    for (std::size_t k = 0; k < N; ++k)
    {
        if (!good[k]) continue;       // a judged row: in no statistic of the fit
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
    //  WHY the statistics are missing, in words (C581, dialectic E12): a
    //  singular normal matrix used to print `max |corr| = 0.000` and `+/- nan`.
    std::string notDetermined;
    if (!(invOk && dof > 0))
    {
        if (dof <= 0)
            notDetermined = "the objective holds " + std::to_string(nGood) + " row(s) for " + std::to_string(P)
                          + " free parameter(s): no degree of freedom is left";
        else
        {
            sVector cn(P, 0.0);
            for (std::size_t k = 0; k < N; ++k)
                if (good[k]) for (std::size_t i = 0; i < P; ++i) cn[i] += J[k][i] * J[k][i];
            scalar cmax = 0.0;
            for (scalar c : cn) cmax = std::max(cmax, c);
            std::string dead;
            for (std::size_t i = 0; i < P; ++i)
                if (cn[i] <= 1.0e-16 * cmax) dead += (dead.empty() ? "" : ", ") + pairLabelOf(paths[i]) + "." + paths[i].substr(paths[i].rfind('.') + 1);
            if (!dead.empty())
                notDetermined = "no row of the objective moves with " + dead + " (no fitted block reads it: a judgeOnly"
                                " block informs nothing); hold it, or give a fitted block that reads its pair";
            else
            {
                std::size_t bi2 = 0, bj2 = 0; scalar bc = 0.0;
                for (std::size_t i = 0; i < P; ++i)
                    for (std::size_t j = i + 1; j < P; ++j)
                    {
                        scalar d = 0.0;
                        for (std::size_t k = 0; k < N; ++k) if (good[k]) d += J[k][i] * J[k][j];
                        const scalar c = std::fabs(d) / std::sqrt(std::max(cn[i] * cn[j], 1.0e-300));
                        if (c > bc) { bc = c; bi2 = i; bj2 = j; }
                    }
                std::ostringstream o;
                o << "the normal matrix is singular (condition " << std::scientific << std::setprecision(1) << cond
                  << "); the closest pair of directions is " << pairLabelOf(paths[bi2]) << "." << paths[bi2].substr(paths[bi2].rfind('.') + 1)
                  << " with " << pairLabelOf(paths[bj2]) << "." << paths[bj2].substr(paths[bj2].rfind('.') + 1)
                  << " (|cos| = " << std::fixed << std::setprecision(4) << bc << "): the data fix a combination, not each";
                notDetermined = o.str();
            }
        }
    }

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
        else if (B.kind == "tieLine") { s.unit = "mole fraction (the four layer rows of each tie line)"; }
        else s.unit = "ln a";
        scalar sum = 0.0;
        for (std::size_t k = offset[b]; k < offset[b + 1]; ++k)
        {
            if (B.kind == "tieLine")
            {
                //  the block's AAD / max are those of the composition rows; ln D
                //  and the stability row are reported apart, below
                if ((k - offset[b]) % lle::tieLineRowsPer >= 4 || std::fabs(uF[k]) >= 9.99e2) continue;
                sum += std::fabs(uF[k]); s.mx = std::max(s.mx, std::fabs(uF[k])); ++s.n;
                continue;
            }
            if (B.judge ? std::fabs(uF[k]) >= 9.99e2 : !good[k]) continue;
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
        if (B.judge || B.kind == "tieLine") diag_[k + ".judgeOnly"] = B.judge ? 1.0 : 0.0;
        if (B.kind == "tieLine")
        {
            std::size_t nSplit = 0, nUnstable = 0;
            scalar lnAad = 0.0, lnMax = 0.0, dLo = 0.0, dHi = 0.0, tmWorst = 0.0;
            for (std::size_t t = 0; t < B.rows.tern.size(); ++t)
            {
                const std::size_t k0 = offset[b] + lle::tieLineRowsPer * t;
                tmWorst = std::max(tmWorst, uF[k0 + 5]);
                if (uF[k0 + 5] > 1.0e-3) ++nUnstable;
                if (std::fabs(uF[k0 + 4]) >= 9.99e2) continue;
                const scalar dev = 100.0 * (std::exp(uF[k0 + 4]) - 1.0);
                if (nSplit == 0) { dLo = dev; dHi = dev; }
                dLo = std::min(dLo, dev); dHi = std::max(dHi, dev);
                lnAad += std::fabs(uF[k0 + 4]); lnMax = std::max(lnMax, std::fabs(uF[k0 + 4]));
                ++nSplit;
            }
            diag_[k + ".tieLines"] = static_cast<scalar>(B.rows.tern.size());
            diag_[k + ".tieLines_split"] = static_cast<scalar>(nSplit);
            diag_[k + ".lnD_aad"] = nSplit ? lnAad / static_cast<scalar>(nSplit) : 0.0;
            diag_[k + ".lnD_max"] = lnMax;
            diag_[k + ".D_dev_min_pct"] = dLo;
            diag_[k + ".D_dev_max_pct"] = dHi;
            diag_[k + ".tpd_depth_max"] = tmWorst;
            diag_[k + ".tieLines_unstable"] = static_cast<scalar>(nUnstable);
        }
    }

    if (verbosity >= 1)
    {
        std::cout << std::scientific << std::setprecision(4)
                  << "\n  chi2 = " << chi2F << "   dof = " << dof << "   reduced chi2 = " << s2
                  << "   converged " << (converged ? "yes" : "NO") << " (" << iter << " iterations)\n"
                  << "  Identifiability: " << (identifiable ? "parameters individually determined" : "NOT individually identifiable");
        if (notDetermined.empty()) std::cout << "   max |corr| = " << std::fixed << std::setprecision(3) << maxCorr << "\n";
        else std::cout << "\n    NOT DETERMINED: " << notDetermined << ".\n    No standard error and no correlation is reported.\n";
        std::cout
                  << "\n  ERROR REPORT PER BLOCK   (unweighted, the block's own unit)\n";
        for (std::size_t b = 0; b < nB; ++b)
            std::cout << "    block " << b << "  " << std::left << std::setw(11) << blocks[b].kind << std::right
                      << " n " << std::setw(3) << bs[b].n << "   AAD " << std::scientific << std::setprecision(3) << bs[b].aad
                      << "  max " << bs[b].mx << "  " << bs[b].unit << (blocks[b].judge ? "   JUDGED ONLY" : "") << "\n";
        //  the tie-line blocks, tie line by tie line: what the flash gave
        for (std::size_t b = 0; b < nB; ++b)
        {
            const Block& B = blocks[b];
            if (B.kind != "tieLine") continue;
            const std::size_t d = B.tl.distributed;
            const std::string kb = "block." + std::to_string(b);
            std::cout << "\n  TIE LINES OF BLOCK " << b << (B.judge ? "   (JUDGED ONLY: not in the objective)" : "   (fitted)")
                      << "   flash of the measured midpoint, phaseSet LL; D = x_" << B.tl.comps[d] << "(phase2)/x_"
                      << B.tl.comps[d] << "(phase1)\n"
                      << "     tie   T [K]    D meas    D model   dev [%]   max|dx|   TPD depth\n";
            for (std::size_t t = 0; t < B.rows.tern.size(); ++t)
            {
                const std::size_t k0 = offset[b] + lle::tieLineRowsPer * t;
                const lle::TernTie& tt = B.rows.tern[t];
                const scalar Dm = tt.xII[d] / tt.xI[d];
                std::cout << "    " << std::setw(4) << (t + 1) << "  " << std::fixed << std::setprecision(2) << std::setw(7) << tt.T;
                if (std::fabs(uF[k0 + 4]) >= 9.99e2)
                {
                    std::cout << "  " << std::setprecision(4) << std::setw(8) << Dm << "   ONE LIQUID at the midpoint (penalised)\n";
                    continue;
                }
                scalar mx = 0.0;
                for (std::size_t q = 0; q < 4; ++q) mx = std::max(mx, std::fabs(uF[k0 + q]));
                std::cout << "  " << std::setprecision(4) << std::setw(8) << Dm << "  " << std::setw(8) << Dm * std::exp(uF[k0 + 4])
                          << "  " << std::showpos << std::setprecision(1) << std::setw(7) << 100.0 * (std::exp(uF[k0 + 4]) - 1.0) << std::noshowpos
                          << "  " << std::setprecision(4) << std::setw(8) << mx
                          << "  " << std::scientific << std::setprecision(2) << uF[k0 + 5] << std::fixed
                          << (uF[k0 + 5] > 1.0e-3 ? "  UNSTABLE: a third liquid lies below the tangent plane" : "") << "\n";
            }
            std::cout << "    D deviation " << std::showpos << std::setprecision(1) << diag_[kb + ".D_dev_min_pct"] << " .. "
                      << diag_[kb + ".D_dev_max_pct"] << std::noshowpos << " %   |d ln D| AAD " << std::setprecision(4) << diag_[kb + ".lnD_aad"]
                      << "  max " << diag_[kb + ".lnD_max"] << "   split " << static_cast<int>(diag_[kb + ".tieLines_split"]) << " of "
                      << B.rows.tern.size() << "   unstable flashed liquids " << static_cast<int>(diag_[kb + ".tieLines_unstable"]) << "\n";
        }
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
            {
                std::cout << "      " << paths[j].substr(paths[j].rfind('.') + 1) << " = " << std::fixed << std::setprecision(6) << val[j];
                if (std::isfinite(tc * se[j])) std::cout << "  +/- " << tc * se[j] << " (95 %)\n";
                else std::cout << "  +/- not determined\n";
            }
            if (mem.size() > 1 && notDetermined.empty())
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
    // =======================================================================
    //  A FIT SHOWS ITSELF (C581): per block the measured points beside the
    //  model, the fitted curve through them, the scaled residuals, the
    //  statistics against the declared band, the verdict -- published by the
    //  fit, drawn by default.  The reader judges whether the fit is reasonable.
    // =======================================================================
    auto g3 = [](scalar v) { std::ostringstream o; o << std::setprecision(3) << v; return o.str(); };
    auto baseName = [](const std::string& f) { const auto q = f.find_last_of('/'); return q == std::string::npos ? f : f.substr(q + 1); };
    const std::string OP = "@OP@";
    compositeViews_.clear();

    //  ---- the bands (E11): op-level `acceptance`, judged block by block ----
    struct Band { bool has = false; scalar v = 0.0; };
    Band bAAD, bLLE, bLnD, bHE, bLnA;
    std::string accOrigin;
    const bool hasAcc = dict->found("acceptance");
    if (hasAcc)
    {
        auto acc = dict->subDict("acceptance");
        auto rd = [&](const char* key, Band& bnd, scalar factor)
        {
            if (!acc->found(key)) return;
            bnd.has = true; bnd.v = acc->lookupScalar(key) * factor;
            if (!(bnd.v > 0.0)) refuse(std::string("`acceptance.") + key + "` must be positive.");
        };
        if (acc->found("maxAAD") && acc->unitWordOf("maxAAD") != "percent")
            refuse("`acceptance.maxAAD` of a composite is the relative deviation of the bubble"
                   " temperatures: write `maxAAD <x> percent;`.");
        rd("maxAAD", bAAD, 100.0); rd("maxLLE", bLLE, 1.0); rd("maxLnD", bLnD, 1.0);
        rd("maxHE", bHE, 1.0); rd("maxLnA", bLnA, 1.0);
        accOrigin = acc->lookupWordOrDefault("origin", "");
        if (accOrigin.empty()) refuse("`acceptance` needs a non-empty `origin \"...\";` (where the band came from).");
        if (!(bAAD.has || bLLE.has || bLnD.has || bHE.has || bLnA.has))
            refuse("`acceptance` carries no band.  The bands of a composite: `maxAAD <x> percent;` (T_bubble"
                   " blocks), `maxLLE <mole fraction>;` (LLE and tieLine layer compositions), `maxLnD <x>;`"
                   " (tieLine), `maxHE <J/mol>;` (HE), `maxLnA <x>;` (ternaryLLE).");
    }
    //  per block: 1 within, 0 outside, -1 no band reads this block
    std::vector<int> within(nB, -1);
    std::vector<scalar> stat(nB, 0.0), band(nB, std::numeric_limits<scalar>::quiet_NaN());
    for (std::size_t b = 0; b < nB; ++b)
    {
        const Block& B = blocks[b];
        stat[b] = bs[b].aad;
        const Band* bd = nullptr;
        if (B.kind == "T_bubble")
        {
            scalar sum = 0.0; std::size_t n = 0;
            for (std::size_t k = 0; k < B.x.size(); ++k)
                if (std::fabs(uF[offset[b] + k]) < 9.99e2) { sum += std::fabs(uF[offset[b] + k]) / B.T[k]; ++n; }
            stat[b] = n ? 100.0 * sum / static_cast<scalar>(n) : 0.0;
            diag_["block." + std::to_string(b) + ".aad_pct"] = stat[b];
            bd = &bAAD;
        }
        else if (B.kind == "LLE" || B.kind == "tieLine") bd = &bLLE;
        else if (B.kind == "HE") bd = &bHE;
        else bd = &bLnA;
        bool any = false, ok = true;
        if (bd->has) { any = true; band[b] = bd->v; ok = ok && bs[b].n > 0 && stat[b] <= bd->v; }
        if (B.kind == "tieLine")
        {
            const std::string kb = "block." + std::to_string(b);
            if (bLnD.has) { any = true; ok = ok && diag_[kb + ".lnD_aad"] <= bLnD.v; }
            if (any) ok = ok && diag_[kb + ".tieLines_split"] == diag_[kb + ".tieLines"];   // a missed split is a miss
        }
        if (any) within[b] = ok ? 1 : 0;
        if (any) diag_["block." + std::to_string(b) + ".within_band"] = ok ? 1.0 : 0.0;
    }
    std::string verdict = "noCriterion";
    {
        bool judgedBand = false, judgedOk = true, fitBand = false, fitOk = true;
        for (std::size_t b = 0; b < nB; ++b)
        {
            if (within[b] < 0) continue;
            if (blocks[b].judge) { judgedBand = true; judgedOk = judgedOk && within[b] == 1; }
            else { fitBand = true; fitOk = fitOk && within[b] == 1; }
        }
        if (judgedBand) verdict = (judgedOk && fitOk) ? "validated" : "notValidated";
        else if (fitBand) verdict = fitOk ? "fitConsistent" : "notFitConsistent";
    }
    curation_["verdict"] = verdict;
    if (hasAcc) curation_["acceptanceOrigin"] = accOrigin;

    //  ---- the tables and the default views ---------------------------------
    PublishedTable resTab;
    resTab.name = "residuals";
    resTab.description = "one row per residual of every block: (model - measured)/sigma with the block's own"
                         " declared sigma, dimensionless, so every block reads on one axis; judged = 1 for a"
                         " judgeOnly block (never in the objective)";
    resTab.columns = { {"row", "-"}, {"block", "-"}, {"scaled", "-"}, {"judged", "-"} };
    PublishedTable blkTab;
    blkTab.name = "blocks";
    blkTab.description = "one row per block: rows used, AAD and max of (model - measured) in the block's own unit,"
                         " the statistic the band judges (per cent for T_bubble), the band (NaN: none declared),"
                         " within (1 yes, 0 no, NaN no band), judged (1: judgeOnly)";
    blkTab.columns = { {"block", "-"}, {"rows", "-"}, {"aad", "-"}, {"max", "-"}, {"statistic", "-"},
                       {"band", "-"}, {"within", "-"}, {"judged", "-"} };
    std::string resSeries;
    const scalar NaN = std::numeric_limits<scalar>::quiet_NaN();
    for (std::size_t b = 0; b < nB; ++b)
    {
        const Block& B = blocks[b];
        const std::string tag = std::to_string(b);
        const bool three = B.kind == "ternaryLLE" || B.kind == "tieLine";
        const std::string what = "block " + tag + " " + B.kind + " " + B.a + (three ? " ..." : "-" + B.b)
                               + (B.judge ? " (JUDGED, never fitted)" : " (fitted)") + ", " + baseName(B.dataset);
        const std::string num = "AAD " + g3(bs[b].aad) + ", max " + g3(bs[b].mx)
                              + (within[b] == 1 ? ", WITHIN the declared band " + g3(band[b])
                                 : within[b] == 0 ? ", OUTSIDE the declared band " + g3(band[b]) : ", no band declared");
        const std::string mlab = B.judge ? "model with the fitted parameters (prediction)" : "fitted model";
        blkTab.rows.push_back({ static_cast<scalar>(b), static_cast<scalar>(bs[b].n), bs[b].aad, bs[b].mx, stat[b],
                                band[b], within[b] < 0 ? NaN : static_cast<scalar>(within[b]), B.judge ? 1.0 : 0.0 });
        bool anyRes = false;
        for (std::size_t k = offset[b]; k < offset[b + 1]; ++k)
        {
            if (B.kind == "tieLine" && (k - offset[b]) % lle::tieLineRowsPer == 5) continue;   // the stability row is no model-measured residual
            if (std::fabs(rF[k]) >= 9.99e2) continue;
            resTab.rows.push_back({ static_cast<scalar>(k + 1), static_cast<scalar>(b), rF[k], B.judge ? 1.0 : 0.0 });
            anyRes = true;
        }
        if (anyRes)
            resSeries += "{ name b" + tag + "; label \"" + what + "\"; op " + OP + "; table residuals; select { block " + tag
                       + "; } x row; y scaled; style markers; } ";
        const std::size_t i1 = thermo.indexOf(B.a);
        const std::size_t i2 = B.kind == "ternaryLLE" ? 1 : thermo.indexOf(B.b);
        if (B.kind == "T_bubble")
        {
            PublishedTable t; t.name = "bubble" + tag;
            t.description = "block " + tag + ": one row per measured bubble point of " + B.a + "-" + B.b
                          + " and the model at the same x and P";
            t.columns = { {"x", "-"}, {"P_Pa", "Pa"}, {"T_measured", "K"}, {"T_model", "K"}, {"residual", "K"}, {"scaled", "-"} };
            scalar pLo = B.P[0], pHi = B.P[0];
            for (std::size_t k = 0; k < B.x.size(); ++k)
            {
                const scalar d = uF[offset[b] + k];
                const bool okRow = std::fabs(d) < 9.99e2;
                t.rows.push_back({ B.x[k], B.P[k], B.T[k], okRow ? B.T[k] + d : NaN, okRow ? d : NaN, okRow ? d / B.sigma : NaN });
                pLo = std::min(pLo, B.P[k]); pHi = std::max(pHi, B.P[k]);
            }
            tables_.push_back(std::move(t));
            const bool isobaric = pHi - pLo <= 1.0e-6 * pHi;
            std::string model = "{ name model; label \"" + mlab + " at the measured x\"; op " + OP + "; table bubble" + tag
                              + "; x x; y T_model; style markers; } ";
            if (isobaric)
            {
                PublishedTable c; c.name = "bubbleCurve" + tag;
                c.description = "block " + tag + ": the bubble line (x) and dew line (y) of " + B.a + "-" + B.b
                              + " from the model with the fitted parameters, at the block's pressure";
                c.columns = { {"x", "-"}, {"y", "-"}, {"T_K", "K"} };
                for (int q = 0; q <= 50; ++q)
                {
                    sVector x(thermo.n(), 0.0);
                    x[i1] = 0.02 * q; x[i2] = 1.0 - x[i1];
                    try
                    {
                        auto bp = twoLiquidBubble::temperature(thermo, x, pLo);
                        if (bp.converged) c.rows.push_back({ x[i1], bp.y[i1], bp.T });
                    }
                    catch (...) {}
                }
                if (c.rows.size() > 2)
                {
                    model = "{ name model; label \"" + mlab + ", bubble line\"; op " + OP + "; table bubbleCurve" + tag
                          + "; x x; y T_K; style lines; } { name dew; label \"" + mlab + ", dew line\"; op " + OP
                          + "; table bubbleCurve" + tag + "; x y; y T_K; style lines; } ";
                    tables_.push_back(std::move(c));
                }
            }
            compositeViews_ += "{ name bubble" + tag + "; type series; title \"" + OP + ", " + what
                + ": measured bubble temperatures (markers) and the model (lines); " + num + " per cent (AAD " + g3(bs[b].aad)
                + " K)\"; xAxis { label \"mole fraction of " + B.a + "\"; } yAxis { label \"temperature\"; } series ( "
                  "{ name measured; label \"measured\"; op " + OP + "; table bubble" + tag + "; x x; y T_measured; style markers; } "
                + model + "); }\n";
        }
        else if (B.kind == "LLE")
        {
            PublishedTable t; t.name = "binodal" + tag;
            t.description = "block " + tag + ": one row per measured tie line of " + B.a + "-" + B.b + ": the mole fraction of "
                          + B.a + " in each liquid, measured and from the model (NaN where the model leaves one liquid)";
            t.columns = { {"tie", "-"}, {"T_K", "K"}, {"x_lo_measured", "-"}, {"x_lo_model", "-"},
                          {"x_hi_measured", "-"}, {"x_hi_model", "-"}, {"d_lo", "-"}, {"d_hi", "-"} };
            scalar tLo = 1e30, tHi = -1e30; std::size_t q = 0;
            for (const auto& tie : B.rows.ties)
            {
                const lle::Binodal m = lle::solveTie(thermo, tie.T, tie.xLo, tie.xHi, i1, i2);
                t.rows.push_back({ static_cast<scalar>(++q), tie.T, tie.xLo, m.split ? m.xLo : NaN, tie.xHi, m.split ? m.xHi : NaN,
                                   m.split ? m.xLo - tie.xLo : NaN, m.split ? m.xHi - tie.xHi : NaN });
                tLo = std::min(tLo, tie.T); tHi = std::max(tHi, tie.T);
            }
            tables_.push_back(std::move(t));
            std::string model = "{ name modelLo; label \"" + mlab + ", " + B.a + "-lean liquid\"; op " + OP + "; table binodal" + tag
                              + "; x x_lo_model; y T_K; style markers; } { name modelHi; label \"" + mlab + ", " + B.a
                              + "-rich liquid\"; op " + OP + "; table binodal" + tag + "; x x_hi_model; y T_K; style markers; } ";
            if (tHi - tLo > 0.5)
            {
                PublishedTable c; c.name = "binodalCurve" + tag;
                c.description = "block " + tag + ": the two branches of the binodal of " + B.a + "-" + B.b
                              + " from the model with the fitted parameters, over the measured temperatures";
                c.columns = { {"T_K", "K"}, {"x_lo", "-"}, {"x_hi", "-"} };
                for (int j = 0; j <= 30; ++j)
                {
                    const scalar T = tLo + (tHi - tLo) * j / 30.0;
                    const lle::Tie* near = &B.rows.ties.front();
                    for (const auto& tie : B.rows.ties) if (std::fabs(tie.T - T) < std::fabs(near->T - T)) near = &tie;
                    try
                    {
                        const lle::Binodal m = lle::solveTie(thermo, T, near->xLo, near->xHi, i1, i2);
                        if (m.split) c.rows.push_back({ T, m.xLo, m.xHi });
                    }
                    catch (...) {}
                }
                if (c.rows.size() > 2)
                {
                    model = "{ name modelLo; label \"" + mlab + ", " + B.a + "-lean liquid\"; op " + OP + "; table binodalCurve" + tag
                          + "; x x_lo; y T_K; style lines; } { name modelHi; label \"" + mlab + ", " + B.a + "-rich liquid\"; op "
                          + OP + "; table binodalCurve" + tag + "; x x_hi; y T_K; style lines; } ";
                    tables_.push_back(std::move(c));
                }
            }
            compositeViews_ += "{ name binodal" + tag + "; type series; title \"" + OP + ", " + what
                + ": the two liquids, measured (markers) and the model (lines); " + num + " mole fraction\"; xAxis { label \"mole fraction of "
                + B.a + " in each liquid\"; } yAxis { label \"temperature\"; } series ( "
                  "{ name measuredLo; label \"measured, " + B.a + "-lean liquid\"; op " + OP + "; table binodal" + tag
                + "; x x_lo_measured; y T_K; style markers; } { name measuredHi; label \"measured, " + B.a + "-rich liquid\"; op " + OP
                + "; table binodal" + tag + "; x x_hi_measured; y T_K; style markers; } " + model + "); }\n";
        }
        else if (B.kind == "tieLine")
        {
            const std::size_t d = B.tl.distributed;
            const std::size_t o = d == 0 ? 1 : 0;      // the abscissa of the diagram: the first non-distributed component
            PublishedTable t; t.name = "tieLines" + tag;
            t.description = "block " + tag + ": one row per measured ternary tie line (components 1,2,3 = " + B.tl.comps[0] + ", "
                          + B.tl.comps[1] + ", " + B.tl.comps[2] + "; mole fractions; layers I and II as the dataset names them):"
                            " the measured layers, the layers the model's own flash of the measured midpoint gives (NaN: one"
                            " liquid), and the partition ratio D = x(II)/x(I) of " + B.tl.comps[d];
            t.columns = { {"tie", "-"}, {"T_K", "K"},
                          {"x1_I_measured", "-"}, {"x2_I_measured", "-"}, {"x3_I_measured", "-"},
                          {"x1_II_measured", "-"}, {"x2_II_measured", "-"}, {"x3_II_measured", "-"},
                          {"x1_I_model", "-"}, {"x2_I_model", "-"}, {"x3_I_model", "-"},
                          {"x1_II_model", "-"}, {"x2_II_model", "-"}, {"x3_II_model", "-"},
                          {"D_measured", "-"}, {"D_model", "-"}, {"D_deviation_pct", "-"}, {"xD_I_measured", "-"},
                          {"xD_II_measured", "-"}, {"xD_I_model", "-"}, {"xD_II_model", "-"} };
            PublishedTable sm, sp;                      // the tie SEGMENTS: I, II, a NaN row between tie lines
            sm.name = "tieMeasured" + tag; sp.name = "tieModel" + tag;
            sm.description = "block " + tag + ": the measured tie lines as segments (layer I, layer II, a NaN row between tie"
                             " lines): mole fractions of " + B.tl.comps[o] + " (x_other) and of " + B.tl.comps[d] + " (x_distributed)";
            sp.description = "block " + tag + ": the model's tie lines (its own flash of each measured midpoint), same layout as tieMeasured" + tag;
            sm.columns = { {"tie", "-"}, {"x_other", "-"}, {"x_distributed", "-"} };
            sp.columns = sm.columns;
            for (std::size_t q = 0; q < B.rows.tern.size(); ++q)
            {
                const lle::TernTie& tt = B.rows.tern[q];
                scalar u[lle::tieLineRowsPer], xa[3] = {NaN, NaN, NaN}, xb[3] = {NaN, NaN, NaN}, tm = 0.0;
                const bool split = lle::tieLineFlash(thermo, B.tl, tt, u, xa, xb, tm);
                if (!split) for (int c = 0; c < 3; ++c) { xa[c] = NaN; xb[c] = NaN; }
                const scalar Dm = tt.xII[d] / tt.xI[d];
                const scalar Dc = split ? xb[d] / xa[d] : NaN;
                const scalar n1 = static_cast<scalar>(q + 1);
                t.rows.push_back({ n1, tt.T, tt.xI[0], tt.xI[1], tt.xI[2], tt.xII[0], tt.xII[1], tt.xII[2],
                                   xa[0], xa[1], xa[2], xb[0], xb[1], xb[2], Dm, Dc, split ? 100.0 * (Dc / Dm - 1.0) : NaN,
                                   tt.xI[d], tt.xII[d], xa[d], xb[d] });
                sm.rows.push_back({ n1, tt.xI[o], tt.xI[d] }); sm.rows.push_back({ n1, tt.xII[o], tt.xII[d] });
                sm.rows.push_back({ n1, NaN, NaN });
                if (split)
                {
                    sp.rows.push_back({ n1, xa[o], xa[d] }); sp.rows.push_back({ n1, xb[o], xb[d] });
                    sp.rows.push_back({ n1, NaN, NaN });
                }
            }
            const bool anyModel = !sp.rows.empty();
            tables_.push_back(std::move(t)); tables_.push_back(std::move(sm));
            if (anyModel) tables_.push_back(std::move(sp));
            const std::string kb = "block." + tag;
            const std::string dnum = "D deviation " + g3(diag_[kb + ".D_dev_min_pct"]) + " to " + g3(diag_[kb + ".D_dev_max_pct"])
                                   + " per cent, split " + g3(diag_[kb + ".tieLines_split"]) + " of " + g3(diag_[kb + ".tieLines"]);
            compositeViews_ += "{ name tieLines" + tag + "; type series; title \"" + OP + ", " + what
                + ": tie lines, measured and from the model's own flash of each measured midpoint; " + num + " mole fraction\";"
                  " xAxis { label \"mole fraction of " + B.tl.comps[o] + "\"; } yAxis { label \"mole fraction of " + B.tl.comps[d]
                + "\"; } series ( { name measured; label \"measured tie lines\"; op " + OP + "; table tieMeasured" + tag
                + "; x x_other; y x_distributed; style linesMarkers; } "
                + (anyModel ? "{ name model; label \"" + mlab + "\"; op " + OP + "; table tieModel" + tag
                              + "; x x_other; y x_distributed; style linesMarkers; } " : std::string()) + "); }\n";
            compositeViews_ += "{ name partition" + tag + "; type series; title \"" + OP + ", " + what + ": where " + B.tl.comps[d]
                + " goes -- its mole fraction in layer II against layer I (D is the slope from the origin); " + dnum + "\";"
                  " xAxis { label \"mole fraction of " + B.tl.comps[d] + " in layer I\"; } yAxis { label \"mole fraction of "
                + B.tl.comps[d] + " in layer II\"; } series ( { name measured; label \"measured\"; op " + OP + "; table tieLines" + tag
                + "; x xD_I_measured; y xD_II_measured; style markers; } "
                + (anyModel ? "{ name model; label \"" + mlab + "\"; op " + OP + "; table tieLines" + tag
                              + "; x xD_I_model; y xD_II_model; style linesMarkers; } " : std::string()) + "); }\n";
        }
        else if (B.kind == "HE")
        {
            PublishedTable t = lle::fitPointsTableHE(thermo, B.rows, i1, i2);
            t.name = "he" + tag;
            tables_.push_back(std::move(t));
            compositeViews_ += "{ name he" + tag + "; type series; title \"" + OP + ", " + what
                + ": excess enthalpy, measured and the model at the same points; " + num + " J/mol\"; xAxis { label \"mole fraction of "
                + B.a + "\"; } yAxis { label \"excess enthalpy\"; } series ( { name measured; label \"measured\"; op " + OP + "; table he" + tag
                + "; x x; y HE_measured; style markers; } { name model; label \"" + mlab + "\"; op " + OP + "; table he" + tag
                + "; x x; y HE_model; style markers; } ); }\n";
        }
        else
        {
            PublishedTable t = lle::fitPointsTableTern(thermo, B.rows);
            t.name = "ternaryActivity" + tag;
            tables_.push_back(std::move(t));
            compositeViews_ += "{ name ternaryActivity" + tag + "; type parity; title \"" + OP + ", " + what
                + ": ln activity of each component in liquid I against liquid II at the measured compositions (equal at equilibrium); "
                + num + " ln a\"; xAxis { label \"ln a, liquid I\"; } yAxis { label \"ln a, liquid II\"; } series ( { name points; label"
                  " \"one point per tie line and component\"; op " + OP + "; table ternaryActivity" + tag
                + "; x lnA_I; y lnA_II; style markers; } ); }\n";
        }
    }
    if (!resSeries.empty())
        compositeViews_ += "{ name residuals; type residuals; title \"" + OP + ": every residual in units of its own declared sigma"
                           " ((model - measured)/sigma; within about 2 is the measurement's own scatter) -- verdict " + verdict
                         + "\"; xAxis { label \"row\"; } yAxis { label \"scaled residual\"; } series ( " + resSeries + "); }\n";
    tables_.push_back(std::move(resTab));
    tables_.push_back(std::move(blkTab));

    //  ---- the verdict, said -------------------------------------------------
    if (verbosity >= 1)
    {
        std::cout << "\n  VERDICT AGAINST THE DECLARED ACCEPTANCE\n";
        if (!hasAcc)
            std::cout << "    no `acceptance` block was declared before the fit: no pass/fail is claimed (noCriterion).\n";
        for (std::size_t b = 0; b < nB; ++b)
        {
            const Block& B = blocks[b];
            std::cout << "    block " << b << "  " << std::left << std::setw(11) << B.kind << std::right << (B.judge ? " judged " : " fitted ")
                      << " statistic " << std::scientific << std::setprecision(3) << stat[b] << (B.kind == "T_bubble" ? " per cent" : "");
            if (within[b] < 0) std::cout << "   no band\n";
            else std::cout << "   band " << band[b] << "   " << (within[b] == 1 ? "WITHIN" : "OUTSIDE") << "\n";
        }
        std::cout << "    verdict: " << verdict;
        if (verdict == "validated") std::cout << "   (every judgeOnly block, evidence the fit never saw, is within its band)";
        else if (verdict == "notValidated") std::cout << "   (a block is outside its band)";
        else if (verdict == "fitConsistent") std::cout << "   (the fitted blocks are within their bands; NO block was held out, so no validation is claimed)";
        else if (verdict == "notFitConsistent") std::cout << "   (a fitted block is outside its band)";
        std::cout << "\n    The band answers a declared question.  Whether the fit is REASONABLE is the reader's decision:"
                     " see the figures (points against the curve, block by block) and the `residuals` and `blocks` tables.\n";
    }

    //  ---- the proposal (E11): the fitted pairs with the verdict -------------
    if (dict->found("output") && dict->subDict("output")->found("proposal"))
    {
        namespace fs = std::filesystem;
        std::string out = dict->subDict("output")->lookupWord("proposal");
        const std::string bpKey = ".binaryParameters.";
        std::vector<std::string> pairPaths;                 // `...binaryParameters.<pair>` of every pair with a free parameter
        std::string model = "NRTL";
        for (const auto& pth : paths)
        {
            const auto q = pth.find(bpKey);
            if (q == std::string::npos) continue;
            const std::string pp = pth.substr(0, pth.rfind('.'));
            if (std::find(pairPaths.begin(), pairPaths.end(), pp) == pairPaths.end()) pairPaths.push_back(pp);
        }
        auto walk = [&](const std::string& pth)
        {
            DictPtr dd = work; std::string cur;
            for (char c : pth + ".") { if (c == '.') { dd = dd->subDict(cur); cur.clear(); } else cur += c; }
            return dd;
        };
        if (pairPaths.empty())
            std::cout << "  (proposal skipped: no free parameter is a `binaryParameters.<pair>` entry.)\n";
        else
        {
            buildThermo(val);                               // the working dict at the fitted values
            const std::string amPath = pairPaths[0].substr(0, pairPaths[0].find(bpKey));
            model = walk(amPath)->lookupWordOrDefault("model", "NRTL");
            if (out == "auto")
            {
                const fs::path dir = fs::path("constant") / "parameters" / model;
                std::error_code ec; fs::create_directories(dir, ec);
                out = (dir / (dict->lookupWordOrDefault("name", "composite") + ".fit-proposal.dat")).string();
            }
            records::refuseStandardsWrite("fitParameters(composite)", "proposal", out);
            std::ofstream f(out);
            if (!f) std::cerr << "  fitParameters(composite): could not write proposal " << out << "\n";
            else
            {
                f << "/*---------------------------------------------------------------------------*\\\n"
                     "  fitParameters(composite) proposal -- operation " << dict->lookupWordOrDefault("name", "composite")
                  << " -- model " << model << "\n  written by choupoProps " << CHOUPO_VERSION << "\n\n"
                     "  The pairs this fit freed, at the fitted values, as a `binaryParameters` block\n"
                     "  ready for a `thermo { equilibrium { liquid { activityModel { ... } } } }`\n"
                     "  fragment of a later operation or for the case's thermoPhysPropDict.\n"
                     "  VERDICT: " << verdict << (hasAcc ? "" : "  (no acceptance band was declared before the fit)") << "\n"
                  << (identifiable ? "" : "  !! NOT individually identifiable: the fit reproduces the data, the individual values are not determined.\n")
                  << (converged ? "" : "  !! The search did NOT converge: these are the values it stopped at.\n")
                  << "  The verdict answers the declared band; whether the fit is reasonable is the\n"
                     "  reader's decision, on the figures the fit publishes.\n"
                     "\\*---------------------------------------------------------------------------*/\n\n"
                  << "model    " << model << ";\nverdict  " << verdict << ";\n\nbinaryParameters\n{\n";
                for (const auto& pp : pairPaths)
                {
                    DictPtr pd = walk(pp);
                    f << "    " << pp.substr(pp.rfind('.') + 1) << " { ";
                    for (const char* w : {"i", "j"}) if (pd->found(w)) f << w << " " << pd->lookupWord(w) << "; ";
                    for (const char* k : {"a_ij", "b_ij", "c_ij", "a_ji", "b_ji", "c_ji", "A_ij", "A_ji", "alpha"})
                        if (pd->found(k)) f << k << " " << lle::fmt8(pd->lookupScalar(k)) << "; ";
                    f << "}\n";
                }
                f << "}\n\nfit\n{\n    method      \"fitParameters(composite), Levenberg-Marquardt\";\n"
                  << "    chi2        " << std::setprecision(8) << chi2F << ";\n    dof         " << dof << ";\n"
                  << "    converged   " << (converged ? "true" : "false") << ";\n    identifiable " << (identifiable ? "true" : "false") << ";\n"
                  << "    blocks\n    (\n";
                for (std::size_t b = 0; b < nB; ++b)
                    f << "        { kind " << blocks[b].kind << "; role " << (blocks[b].judge ? "judged" : "fitted") << "; dataset \""
                      << blocks[b].dataset << "\"; rows " << bs[b].n << "; aad " << bs[b].aad << "; max " << bs[b].mx
                      << "; unit \"" << bs[b].unit << "\"; within " << (within[b] < 0 ? "noBand" : within[b] == 1 ? "true" : "false") << "; }\n";
                f << "    );\n";
                if (hasAcc) f << "    acceptanceOrigin \"" << accOrigin << "\";\n";
                else f << "    acceptance  none;\n";
                f << "}\n";
                if (verbosity >= 1) std::cout << "  proposal written to: " << out << "   (verdict " << verdict << ")\n";
            }
        }
    }
    return 0;
}

}  // namespace Choupo
