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

#include "FitParameters.H"
#include "FitAlgebra.H"
#include "EvidencePartition.H"
#include "CurationDossier.H"
#include "FitWeighting.H"
#include "FitReplay.H"
#include <memory>
#include "core/Advisory.H"
#include "core/Banner.H"
#include "core/Constants.H"
#include "core/ThermoResolution.H"
#include "core/Units.H"
#include "thermo/Database.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "thermo/ThermoPackage.H"
#include "thermo/ThermoPackageBuilder.H"
#include "unitOperations/saturation/TwoLiquidBubblePoint.H"

#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstdlib>
#include <ctime>
#include <filesystem>
#include <map>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <limits>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>
#include "thermo/vaporPressure/VaporPressureModel.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"

#include "thermo/RecordResolver.H"
namespace Choupo {

namespace {

struct ParamSpec
{
    std::string path;
    scalar      value;
    scalar      lo;
    scalar      hi;
};

//  A BINARY-PAIR PROPOSAL, CAPTURED AT THE FIT AND WRITTEN AFTER THE VERDICT.
//
//  The fit knows the coefficients; only the held-out pass knows whether they
//  reproduced evidence they never saw.  Carrying the first forward so the
//  record can state both is the whole reason this struct exists -- a promoted
//  `.dat` outlives every console line that qualified it.
struct PairProposal
{
    bool        ready = false;      // a single activityModel pair was fitted
    std::string outPath;
    std::string model;
    std::string pairName;
    std::string ci, cj;
    scalar      alpha = 0.30;
    scalar      a_ij = 0.0, b_ij = 0.0, a_ji = 0.0, b_ji = 0.0; scalar c_ij = 0.0, c_ji = 0.0, A_ij = 0.0, A_ji = 0.0;   // UNIQUAC's T^2 term; Wilson's energies [J/mol]
    bool        eosPair = false;    // a cubic's kij (binaryInteractions path), not an activity pair
    scalar      kij  = 0.0;
    scalar      chi2 = 0.0;
    scalar      rmsK = 0.0;
    std::size_t nFit = 0;
    bool        identifiable = false;
    bool        corrComputed = false;
    scalar      maxAbsCorr = 0.0;
};

std::string isoDateUtc()
{
    using namespace std::chrono;
    auto t = system_clock::to_time_t(system_clock::now());
    std::tm tm{}; gmtime_r(&t, &tm);
    std::ostringstream os;
    os << std::put_time(&tm, "%Y-%m-%d");
    return os.str();
}

// Compute the residual vector at the current parameter values.
//
// Algorithm:
//   For each (x_1, P_k, T_exp) point in the dataset, build x = (x_1, 1-x_1),
//   run twoLiquidBubble::temperature(thermo, x, P_k), capture T_bub_model,
//   residual_i = T_bub_model - T_exp.  Where the model splits x in TWO liquids
//   the boiling point is theirs, not the metastable one's (TwoLiquidBubblePoint.H).
// THE PRESSURE IS PER POINT (2026-08-25), and it used to be one scalar for the
// whole dataset.  A bubble point is (x, P, T); which two are independent is the
// experimenter's choice, and a study that measured three isobars has told us
// something a single-isobar study cannot: how the pair behaves ACROSS
// temperature.  With one scalar P, `pData` is that scalar repeated and the
// arithmetic is identical to what it was -- which is why every legacy case is
// byte-unchanged.
//
// If the bubble-T solver fails to converge at a point, we mark that
// row with a fixed 1.0e3 K penalty residual (NOT a NaN); the LM loop is
// tolerant of these and just inflates lambda.  Such points are counted
// (nFailed) and reported so they don't masquerade as a clean fit.
//
// chi2 = Σ residual_i^2.
//  THE RESIDUAL KIND OF THE RUNNING OP.  `P_bubble` swaps the roles of the
//  two coordinates (run() says how); the residual routine below reads this
//  flag instead of taking a ninth argument through every one of its call
//  sites.  One operation runs at a time; run() sets it before the first evaluation.
bool s_bubbleP = false; std::vector<scalar> s_liquids;   // liquids each row of the last pass boiled as (1, or 2 inside the model's gap: TwoLiquidBubblePoint.H)

int  countTwo(const sVector& l); void sayTwoLiquids(const sVector& l, bool kindP); void publishTwoLiquids(std::map<std::string, scalar>& d, const std::vector<PublishedTable>& t, bool kindP, int verbosity);
scalar computeResiduals(const ThermoPackage& thermo,
                        const sVector& pData_Pa,     // FIXED coordinate: P [Pa], or T [K] under P_bubble
                        const sVector& xData_first,
                        const sVector& tData_exp,    // MEASURED: T [K], or P [Pa] under P_bubble
                        sVector& residualsOut,
                        int* nFailed = nullptr,
                        std::size_t i1 = 0,        // component carrying x
                        std::size_t i2 = 1, const sVector* weights = nullptr) // 1-x; 1/U or none (FitWeighting.H)
{
    const std::size_t n = thermo.n();
    const std::size_t N = xData_first.size();
    residualsOut.assign(N, 0.0); s_liquids.assign(N, 1.0); twoLiquidBubble::Liquids split;
    scalar chi2 = 0.0;
    if (nFailed) *nFailed = 0;

    for (std::size_t k = 0; k < N; ++k)
    {   if (lle::current && lle::current->isRow(k)) { residualsOut[k] = lle::row(thermo, *lle::current, k, i1, i2, weights); chi2 += residualsOut[k] * residualsOut[k]; if (nFailed && std::fabs(residualsOut[k]) >= 9.99e2) ++(*nFailed); continue; } 
        sVector x(n, 0.0);
        x[i1] = xData_first[k];
        x[i2] = 1.0 - xData_first[k];

        scalar res;
        bool ok;
        if (s_bubbleP)
        {
            //  the bubble PRESSURE at the fixed T, started from the measured
            //  value (a start, never an answer: the solver brackets and
            //  bisects from it); the residual is RELATIVE
            auto r = twoLiquidBubble::pressure(thermo, x, pData_Pa[k], tData_exp[k], &split); const bool aRow = fitalpha::isAlphaRow(k);
            ok  = r.converged && !r.belowFloor;
            res = ok ? (aRow ? fitalpha::alphaResidual(r, x, i1, i2, k) : (r.P - tData_exp[k]) / tData_exp[k]) * fitalpha::scaleOf(k) : 1.0e3;
        }
        else
        {
            auto r = twoLiquidBubble::temperature(thermo, x, pData_Pa[k], &split);
            ok  = r.converged;
            res = ok ? (r.T - tData_exp[k]) * (weights ? (*weights)[k] : 1.0) : 1.0e3;
        }
        if (!ok && nFailed) ++(*nFailed);
        residualsOut[k] = res; s_liquids[k] = split.two ? 2.0 : 1.0;
        chi2 += res * res;
    }
    return chi2;
}

// Invert a (small, dense, symmetric-positive-semidefinite) P-by-P matrix by
// Gauss-Jordan with partial pivoting.  Returns the inverse; sets `ok=false`
// if the matrix is (numerically) singular, and reports a crude condition
// number as the ratio of the largest to the smallest pivot magnitude met
// during elimination -- a cheap, honest identifiability proxy (NOT the true
// 2-norm condition number, hence labelled "pivot-ratio estimate").
std::vector<sVector> invertGaussJordan(std::vector<sVector> A,
                                       bool& ok, scalar& condEstimate)
{
    const std::size_t P = A.size();
    ok = true;
    condEstimate = 1.0;
    std::vector<sVector> Inv(P, sVector(P, 0.0));
    for (std::size_t i = 0; i < P; ++i) Inv[i][i] = 1.0;

    // SCALE-INVARIANT singular test: a pivot is "zero" relative to the matrix
    // magnitude, not relative to 1e-300 (subnormals).  Without this, a wildly
    // ill-conditioned J^T J (the very case this feature exists to catch)
    // inverts to garbage yet is reported as fine.
    scalar matScale = 0.0;
    for (std::size_t i = 0; i < P; ++i)
        for (std::size_t j = 0; j < P; ++j)
            matScale = std::max(matScale, std::abs(A[i][j]));
    const scalar pivTol = std::max(1.0e-12 * matScale, 1.0e-300);

    scalar pivMax = 0.0, pivMin = 1.0e300;
    for (std::size_t col = 0; col < P; ++col)
    {
        // Partial pivot: largest |A[row][col]| at or below the diagonal.
        std::size_t pr = col;
        scalar best = std::abs(A[col][col]);
        for (std::size_t r = col + 1; r < P; ++r)
            if (std::abs(A[r][col]) > best) { best = std::abs(A[r][col]); pr = r; }
        if (best < pivTol) { ok = false; condEstimate = 1.0e300; return Inv; }
        if (pr != col) { std::swap(A[pr], A[col]); std::swap(Inv[pr], Inv[col]); }

        scalar piv = A[col][col];
        pivMax = std::max(pivMax, std::abs(piv));
        pivMin = std::min(pivMin, std::abs(piv));
        for (std::size_t j = 0; j < P; ++j) { A[col][j] /= piv; Inv[col][j] /= piv; }
        for (std::size_t r = 0; r < P; ++r)
        {
            if (r == col) continue;
            scalar f = A[r][col];
            for (std::size_t j = 0; j < P; ++j)
            {
                A[r][j]   -= f * A[col][j];
                Inv[r][j] -= f * Inv[col][j];
            }
        }
    }
    condEstimate = (pivMin > 0.0) ? pivMax / pivMin : 1.0e300;
    return Inv;
}

// Two-sided 95% Student-t critical value.  Small embedded table for the
// common low-dof regime (where t >> 1.96 and it MATTERS); 1.96 for dof > 30.
// Pedagogically honest: a fit on 11 points with 4 params has dof = 7, where
// t = 2.365, not 1.96 -- so the CI is ~20% wider than the naive normal one.
scalar tCrit95(int dof)
{
    static const scalar tbl[] = {
        0.0,                                                       // dof 0 (unused)
        12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306,   // 1..8
        2.262, 2.228, 2.201, 2.179, 2.160, 2.145, 2.131, 2.120,    // 9..16
        2.110, 2.101, 2.093, 2.086, 2.080, 2.074, 2.069, 2.064,    // 17..24
        2.060, 2.056, 2.052, 2.048, 2.045, 2.042                   // 25..30
    };
    if (dof <= 0)  return 0.0;
    if (dof <= 30) return tbl[dof];
    return 1.960;
}

// Solve  (J^T J + lambda*diag(J^T J)) * dp = -J^T r   by Gauss-Jordan.
// Returns dp in-place; throws if singular.  A pivot is judged against its own
// diagonal, so what counts as singular does not depend on the parameters' units.
sVector solveDamped(const std::vector<sVector>& J,
                    const sVector& r,
                    scalar lambda)
{
    const std::size_t N = J.size();
    if (N == 0) return {};
    const std::size_t P = J[0].size();

    // Build A = J^T J + lambda * diag(J^T J),  b = -J^T r
    std::vector<sVector> A(P, sVector(P, 0.0));
    sVector b(P, 0.0);
    for (std::size_t i = 0; i < P; ++i)
    {
        for (std::size_t j = 0; j < P; ++j)
            for (std::size_t k = 0; k < N; ++k)
                A[i][j] += J[k][i] * J[k][j];
        for (std::size_t k = 0; k < N; ++k)
            b[i] -= J[k][i] * r[k];
    }
    sVector diag(P, 0.0);
    for (std::size_t i = 0; i < P; ++i)
    {
        if (!(A[i][i] > 0.0))
            throw std::runtime_error("FitParameters: singular normal matrix --- the"
                " residuals do not depend on parameter " + std::to_string(i + 1)
                + " of the fit");
        diag[i] = A[i][i];
        A[i][i] *= (1.0 + lambda);
    }

    // Gauss-Jordan elimination
    for (std::size_t i = 0; i < P; ++i)
    {
        scalar piv = A[i][i];
        if (std::abs(piv) < 1.0e-14 * diag[i])
            throw std::runtime_error("FitParameters: singular normal matrix "
                "--- check that parameters are independent");
        for (std::size_t j = 0; j < P; ++j) A[i][j] /= piv;
        b[i] /= piv;
        for (std::size_t r2 = 0; r2 < P; ++r2)
        {
            if (r2 == i) continue;
            scalar f = A[r2][i];
            for (std::size_t j = 0; j < P; ++j) A[r2][j] -= f * A[i][j];
            b[r2] -= f * b[i];
        }
    }
    return b;
}

} // anonymous

int FitParameters::run(const DictPtr& dict,
                       const ThermoPackage& initialThermo,
                       int verbosity)
{
    // Kind dispatch FIRST: the isotherm kind is pair-data regression --- it
    // never rebuilds a thermoPackage, so the thermoDict guard below does not
    // apply to it.
    memSets_.clear(); memQuantities_.clear(); memSetQuantities_.clear(); memUnits_.clear(); memSetHeldOut_.clear();
    memHeldOutUnit_.clear(); memInSampleUnit_.clear(); pairParamUnits_.clear();
    if (dict->subDict("residual")->lookupWord("kind") == "isotherm")
        { fitobj::requireLeastSquares(dict, "isotherm"); return runIsothermFit(dict, verbosity); }
    // The membrane kind (DEV.md 4c C149/C152) fits a MEMBRANE RECORD's
    // parameters against measured rejections and fluxes; the package is the
    // case's as authored and is only read (FitParametersMembrane.cpp).
    if (dict->subDict("residual")->lookupWord("kind") == "membrane")
        { fitobj::requireLeastSquares(dict, "membrane"); return runMembraneFit(dict, initialThermo, verbosity); }

    // The AUTHORED v2 grammar (+ the op's own thermo{} fragment, C294) is the
    // ONE fit source (named-path mutation, rebuilt natively per iteration).
    const DictPtr fitSource = authoredV2For(dict);
    if (!fitSource || !database())
        throw std::runtime_error(
            "fitParameters: needs the authored property dict + database (set "
            "by choupoProps main before .run()) --- a thermoPackage REBUILD "
            "per iteration is required for parameter regression");

    // -- mode (forum #62-64): fit (default) adjusts; evaluate only SCORES ----
    const std::string mode = dict->lookupWordOrDefault("mode", "fit");
    const bool evalMode = (mode == "evaluate");
    if (mode != "fit" && mode != "evaluate")
        throw std::runtime_error("fitParameters: mode must be `fit` or "
            "`evaluate` (got '" + mode + "')");

    // -- parameters --------------------------------------------------------
    //  evaluate: OPTIONAL.  Absent -> score the package AS ASSEMBLED (the
    //  normal case: "how good are the pairs I HAVE against MY data?").
    //  Present -> a pinned what-if; entries carry `value` (initial/min/max are
    //  fit vocabulary and refuse).
    std::vector<DictPtr> paramList;
    if (dict->hasDictList("parameters")) paramList = dict->lookupDictList("parameters");
    if (!evalMode && paramList.empty())
        throw std::runtime_error("fitParameters: 'parameters' list is empty");

    std::vector<ParamSpec> params;
    params.reserve(paramList.size());
    for (const auto& p : paramList)
    {
        ParamSpec ps;
        ps.path  = p->lookupWord("path");
        if (evalMode)
        {
            if (p->found("initial") || p->found("min") || p->found("max"))
                throw std::runtime_error("fitParameters(evaluate): `initial`/"
                    "`min`/`max` are FIT vocabulary -- a pinned evaluation "
                    "takes `value` only (path " + ps.path + ")");
            ps.value = p->lookupScalar("value");
            ps.lo = -1.0e30; ps.hi = 1.0e30;
        }
        else
        {
            ps.value = p->lookupScalar("initial");
            ps.lo    = p->found("min") ? p->lookupScalar("min") : -1.0e30;
            ps.hi    = p->found("max") ? p->lookupScalar("max") :  1.0e30;
        }
        params.push_back(ps);
    }
    //  REPLAY BEFORE REFIT (C432, src/propertyOps/FitReplay.H): the suite's question
    //  "did the engine move THIS fit?" -- start at the stored values, run no search.
    const auto replayValues = fitReplay::stored(dict->lookupWordOrDefault("name", "fitParameters"));
    const bool replay = !evalMode && replayValues.has_value();
    if (replay) fitReplay::apply(dict->lookupWordOrDefault("name", "fitParameters"), *replayValues, params);
    const std::size_t P = params.size();

    //  THE UNIT OF EACH FITTED PAIR PARAMETER (DEV.md 4c C172).  A path
    //  `<...>.activityModel.binaryParameters.<i-j>.<key>` names a pair
    //  parameter of the model that block declares (`model NRTL;`), and THAT
    //  MODEL declares the unit of <key> (ActivityModel::pairParameterUnit,
    //  beside its formula).  Anything else -- a path that is not a pair
    //  parameter, a model or key with no declared unit -- publishes nothing,
    //  and the GUI says "unit not published".  Never read off the key name.
    pairParamUnits_.assign(P, std::string());
    for (std::size_t i = 0; i < P; ++i)
    {
        std::vector<std::string> seg;
        {
            std::string cur;
            for (char c : params[i].path)
                if (c == '.') { seg.push_back(cur); cur.clear(); }
                else cur += c;
            seg.push_back(cur);
        }
        if (seg.size() < 3 || seg[seg.size() - 3] != "binaryParameters") continue;
        DictPtr block = fitSource;
        for (std::size_t k = 0; block && k + 3 < seg.size(); ++k)
        {
            if (!block->found(seg[k])) { block = nullptr; break; }
            const EntryValue& ev = block->entryValue(seg[k]);
            block = std::holds_alternative<DictPtr>(ev) ? std::get<DictPtr>(ev)
                                                        : nullptr;
        }
        if (block && block->found("model"))
            pairParamUnits_[i] = ActivityModel::pairParameterUnit(
                block->lookupWord("model"), seg.back());
    }

    // -- residual block ----------------------------------------------------
    auto resDict = dict->subDict("residual");
    const std::string kind = resDict->lookupWord("kind"); if (kind == "composite") { std::vector<std::string> cPath; sVector cV, cLo, cHi; for (const auto& ps : params) { cPath.push_back(ps.path); cV.push_back(ps.value); cLo.push_back(ps.lo); cHi.push_back(ps.hi); } return runCompositeFit(dict, fitSource, cPath, cV, cLo, cHi, evalMode, replay, verbosity); }
    if (kind != "T_bubble" && kind != "P_bubble" && kind != lle::kindMixed && kind != lle::kindHE && kind != lle::kindTern)
        throw std::runtime_error("fitParameters: kind must be T_bubble,"
                                 " P_bubble, T_bubble+LLE, T_bubble+HE or T_bubble+ternaryLLE  (got '" + kind + "').  If the case was written for a newer"
                                 " engine, declare `minEngine <YYMM>;` in its controlDict so an older engine"
                                 " refuses by version");
    //  THE TWO BUBBLE-POINT KINDS ARE ONE ENGINE WITH THE ROLES SWAPPED
    //  (P_bubble since 2026-10-21, DEV.md 4c C123).  A binary bubble point is
    //  (x, P, T); the experimenter fixes one coordinate and measures the
    //  other.  An isobaric study (ThermoML's commonest) fixes P and reports
    //  T_bubble -- `T_bubble`, the residual in kelvin.  A high-pressure
    //  solubility study (Brunner et al. 1987: a gas in methanol to 110 MPa)
    //  fixes T and reports the bubble PRESSURE -- `P_bubble`, the residual
    //  RELATIVE, (P_model - P_exp)/P_exp, because one isotherm spans two
    //  orders of magnitude in P and a kelvin-like absolute residual would
    //  let the 1000-bar points outvote the 5-bar ones a loop actually runs
    //  at.  Below, `pExp` holds the FIXED coordinate (P or T) and `tExp` the
    //  MEASURED one (T or P); the names are the T_bubble engine's, and the
    //  swap is said once here rather than renamed in a thousand lines.
    const bool  kindP    = (kind == "P_bubble");
    s_bubbleP = kindP; const bool lleMode = lle::isMixed(kind); lle::requireFitMode(kind, evalMode, resDict->lookupWordOrDefault("weighting", "equal")); const fitobj::Spec objSpec = fitobj::read(dict, kind, evalMode); const fitalpha::Plan alphaPlan = fitalpha::read(resDict, kind, evalMode); fitalpha::g_rows = nullptr;
    const char* fixedKey = kindP ? "T" : "P";
    const std::string yUnit = kindP ? "rel" : "K";     // the residual's unit
    //  `residual.P` (or `residual.T` for P_bubble) is CONDITIONAL: it is the
    //  held coordinate when the evidence does not carry one per point, and
    //  it is REFUSED beside evidence that does (the arity rule below).
    const bool hasScalarP = resDict->found(fixedKey);
    if (kindP && resDict->found("weighting"))
        throw std::runtime_error("fitParameters(P_bubble): `weighting` is not"
            " read by this kind -- its residual is already RELATIVE, and a"
            " per-point 1/U on top of it would weight twice.");

    // -- explicit components (forum #63-3).  T_bubble historically assumed
    //  indices 0/1 -- an ORDER-DEPENDENT silent default.  evaluate REQUIRES
    //  the pair named; fit accepts absence with a deprecation warning.
    std::string comp1Name, comp2Name;
    if (resDict->found("components"))
    {
        const auto cl = resDict->lookupWordList("components");
        if (cl.size() != 2)
            throw std::runtime_error("fitParameters: residual.components must "
                "name exactly TWO components for kind=T_bubble");
        comp1Name = cl[0]; comp2Name = cl[1];
    }
    else if (evalMode)
        throw std::runtime_error("fitParameters(evaluate): residual.components "
            "is REQUIRED -- name the pair explicitly, e.g. "
            "`components ( ethanol water );` (the historical index-0/1 default "
            "is order-dependent and retired for new grammar)");
    else
        std::cerr << "[fitParameters] DEPRECATION: residual.components absent -- "
                     "assuming package components 0/1 (order-dependent).  Name "
                     "the pair explicitly.\n";

    // -- evaluate-mode guards: LM knobs and write-outputs are fit vocabulary --
    if (evalMode && dict->found("options"))
    {
        auto o = dict->subDict("options");
        for (const char* k : {"maxIter", "tolerance", "fdStep", "lambda0"})
            if (o->found(k))
                throw std::runtime_error(std::string("fitParameters(evaluate): "
                    "options.") + k + " is an LM knob -- evaluate adjusts "
                    "nothing and refuses fit vocabulary");
    }

    //  THE EVIDENCE PARTITION on the binary-VLE path (item 8, 2026-08-11).
    //  A binary bubble-point datum is (x1, T), which is exactly the (x, y) an
    //  EvidencePoint carries -- so this path needs the CONTRACT, not a second
    //  loader.  The op accepts either form and refuses BOTH declared together,
    //  the same posture the pure-property fits already take:
    //
    //      residual { data ( x1 T ... ); }     legacy, inline, claims nothing
    //      evidence ( { dataset ...; role fit; } ... )   the contract
    //
    //  Until this existed, every chi-square this operation produced was
    //  IN-SAMPLE and nothing said so.  It still computes that number -- a fit
    //  must be able to report how well it describes what it saw -- but it is
    //  now LABELLED, and the held-out claim is a separate section that only
    //  appears when evidence was actually withheld.
    //  ONLY engage when `evidence` is actually declared.  EvidencePartition::
    //  read() refuses a dict carrying NEITHER of its two forms -- correct for
    //  the pure-property fits, where one of them is mandatory -- but T_bubble
    //  has a THIRD, older form (`residual.data ( x1 T ... )`, inline), and
    //  calling read() unconditionally refused every legacy case in the corpus.
    //  Caught by three tutorials going red, which is what they are for.
    //  THREE FORMS, and the third is the LEGACY single `dataset "<path>";`.
    //  It reads one file, treats every point as fitting evidence and claims no
    //  validation -- exactly what the pure-property fits have always accepted,
    //  and what this path needed so that a case can SCORE an existing pair
    //  against a measured file without transcribing the numbers into the dict.
    //  Transcription is the arity sin, and a case built to demonstrate
    //  provenance must not commit it in its second operation.
    const bool engaged   = dict->found("evidence");
    const bool fromFiles = engaged || dict->found("dataset");
    if (fromFiles && resDict->found("data"))
        throw std::runtime_error("fitParameters: a dataset FILE and an inline "
            "`residual.data ( )` are BOTH declared.  One of them is the "
            "evidence and the other is a copy of it; a copy is where they "
            "start to disagree.  Declare one.");

    //  THE ACCEPTED COLUMN SPELLINGS, in one place because the fit subset and
    //  the held-out subset MUST be read by the same names -- a difference
    //  between the two readers would look like a model error.
    //
    //  `x_<comp1>` is derived from the case's own `residual.components`, and
    //  that is not a guess: the case has NAMED which component carries x, so a
    //  column called `x_ethanol` in a case declaring `components ( ethanol
    //  water )` is unambiguously that component's mole fraction.  It exists so
    //  a dataset extracted from the ThermoML archive -- which names its
    //  columns after the actual compounds and after ThermoML's own property
    //  vocabulary -- drops into a case without a hand edit, and a hand edit of
    //  a measured file is exactly what must not become routine.
    std::vector<std::string> xNames{"x1", "x", "liquidMoleFraction"};
    if (!comp1Name.empty()) { xNames.push_back("x_" + comp1Name); xNames.push_back("x[" + comp1Name + "]"); }
    const std::vector<std::string> tNames{
        "T", "Tbubble", "T_bubble", "temperature",
        "Boiling_temperature_at_pressure_P"};   // ThermoML's own property name
    const std::vector<std::string> pNames{"P", "Pressure", "pressure", "p",
                                          "P_bubble", "bubblePressure"};
    //  y = the MEASURED coordinate, z = the FIXED one (see kindP above).
    const std::vector<std::string>& yNames = kindP ? pNames : tNames;
    const std::vector<std::string>& zNames = kindP ? tNames : pNames;

    std::unique_ptr<EvidencePartition> partPtr;
    sVector xExp, tExp, pExp, alphaData;
    //  How the fit's pressure was established, for the announcement and for
    //  the arity refusal below.
    bool evidenceCarriesP = false;
    if (fromFiles)
    {
        partPtr = std::make_unique<EvidencePartition>(
            EvidencePartition::read(dict, "fitParameters(" + kind + ")"));
        const EvidencePartition& part = *partPtr;
        //  The band judges a RELATIVE held-out deviation (|dT|/T or |dP|/P),
        //  and is refused here, before any point is fitted, when declared in
        //  another unit (DEV.md 4c C172).
        part.requireBandInUnitOf(HeldOutStatistic::relativeAAD(),
                                 "fitParameters(" + kind + ")");
        //  The fitter is HANDED only the fit subset.  It is not forbidden to
        //  touch a validation point; it is never given one.
        std::size_t nWithP = 0;
        for (const auto& pt : EvidencePartition::loadAll(
                 lle::vleSets(part.fit(), lleMode), xNames, yNames,
                 "fitParameters(" + kind + ")", zNames, fitalpha::wNames(alphaPlan)))
        {
            xExp.push_back(pt.x); tExp.push_back(pt.y); alphaData.push_back(pt.w);
            pExp.push_back(pt.z);
            if (pt.hasZ()) ++nWithP;
        }
        //  A tie-line-only fit (a nearly immiscible pair has no usable bubble
        //  series): the mixed kind with no bubble rows is allowed when the fit
        //  carries tie lines; the tie-line rows are appended below.
        if (xExp.empty() && !(lleMode && !lle::lleSets(part.fit()).empty()))
            throw std::runtime_error("fitParameters: the fit evidence loaded "
                "ZERO points -- check the declared column names (x1 and T) "
                "and units in the datasets carrying `role fit`.");
        //  ALL OR NONE.  A partition whose datasets disagree about whether
        //  they carry a pressure would silently price half the residual at the
        //  declared scalar and half at its own -- two pressures for one fit,
        //  chosen by which file a point came from.
        if (nWithP != 0 && nWithP != xExp.size())
            throw std::runtime_error("fitParameters(T_bubble): " +
                std::to_string(nWithP) + " of " + std::to_string(xExp.size())
                + " fit points carry a pressure column and the rest do not."
                  "  Half a residual priced at the datasets' own pressures and"
                  " half at the declared scalar is two experiments reported as"
                  " one.  Give every `role fit` dataset a pressure column, or"
                  " none of them.");
        evidenceCarriesP = (nWithP != 0);
        part.announce("fitParameters(" + kind + ")", verbosity);
    }
    else
    {
        auto flat = resDict->lookupList("data");
        if (flat.empty() || flat.size() % 2 != 0)
            throw std::runtime_error("fitParameters: residual.data must be a "
                                     "flat (x1 T x1 T...) list of even length");
        const std::size_t nIn = flat.size() / 2;
        xExp.resize(nIn); tExp.resize(nIn);
        pExp.assign(nIn, std::numeric_limits<scalar>::quiet_NaN());
        for (std::size_t k = 0; k < nIn; ++k)
        {
            xExp[k] = flat[2*k    ];
            tExp[k] = flat[2*k + 1];
        }
    }
    std::size_t N = xExp.size();

    // -- THE PRESSURE: one scalar, or one per point, never both ------------
    //
    //  ARITY.  A pressure declared in the case AND a pressure measured in the
    //  dataset are two homes for one fact, and the drift they permit is not
    //  cosmetic: the case's copy is what the header and the console print,
    //  while the dataset's copy is what the bubble points are computed at.  A
    //  reader would be told 101.325 kPa about a fit performed at 13.15.  So
    //  the two forms are exclusive and the collision is refused by name --
    //  never resolved by an undeclared precedence.
    if (evidenceCarriesP && hasScalarP)
        throw std::runtime_error("fitParameters(T_bubble): `residual.P` is "
            "declared AND the fit evidence carries its own pressure column."
            "  Two homes for one fact: the declared scalar is what the report"
            " would print and the dataset's column is what the bubble points"
            " would be computed at, so a reader could be told one pressure"
            " about a fit performed at another.  Delete `residual.P;` -- the"
            " measurement already says where it was made.");
    if (!evidenceCarriesP)
    {
        if (!hasScalarP)
            throw std::runtime_error("fitParameters(" + kind + "): no "
                + std::string(kindP ? "temperature" : "pressure")
                + ".  A bubble " + (kindP ? "pressure" : "temperature")
                + " is meaningless without one.  Declare `residual."
                + fixedKey + " <value> <unit>;`, or give the evidence a"
                  " column named " + (kindP ? "T" : "P / Pressure")
                + " so each point carries the value it was measured at.");
        const scalar Pscalar = kindP
            ? resDict->lookupScalar("T", Dims::temperature)
            : resDict->lookupScalar("P", Dims::pressure);
        pExp.assign(N, Pscalar);
    }
    //  The span, for the header and for the identifiability note below.  A
    //  pair regressed over ONE isobar and a pair regressed over three are
    //  different claims about b_ij, and the run must not report them alike.
    fitalpha::stack(alphaPlan, fitalpha::fitRows, xExp, tExp, pExp, alphaData, true, "fit"); N = xExp.size(); scalar pLo = pExp.empty() ? 0.0 : pExp[0];
    scalar pHi = pLo;
    for (const scalar pv : pExp) { pLo = std::min(pLo, pv); pHi = std::max(pHi, pv); }
    std::size_t nIsobars = 0;
    {
        sVector distinct;
        for (const scalar pv : pExp)
        {
            bool seen = false;
            //  Distinct to 1 Pa: these are declared set-points, not solved
            //  quantities, so an exact-equality count would be honest too --
            //  the band is here only so a unit conversion's last bit cannot
            //  split one isobar into two.
            for (const scalar q : distinct) if (std::fabs(q - pv) < 1.0) { seen = true; break; }
            if (!seen) distinct.push_back(pv);
        }
        nIsobars = distinct.size();
    }
    //  ONE wording of the pressure, used by every line that prints it -- the
    //  header, the evaluate header, the summary.  Three transcriptions of one
    //  sentence drift exactly as three copies of a number do.
    auto pressureSpan = [&]() {
        std::ostringstream os;
        os << std::fixed << std::setprecision(4);
        if (kindP)
        {
            if (nIsobars <= 1) { os << "at T = " << pLo << " K"; return os.str(); }
            os << "across " << nIsobars << " isotherms, T = " << pLo
               << " .. " << pHi << " K";
            return os.str();
        }
        if (nIsobars <= 1) { os << "at P = " << (pLo/1.0e5) << " bar"; return os.str(); }
        os << "across " << nIsobars << " isobars, P = " << (pLo/1.0e5)
           << " .. " << (pHi/1.0e5) << " bar";
        return os.str();
    };
    lle::Rows lleFit, lleVal; if (lleMode && lle::isTern(kind)) { if (!partPtr) throw std::runtime_error("fitParameters(T_bubble+ternaryLLE): needs the `evidence ( )` form (ternary tie-line datasets are routed by their `property`)."); lle::refuseTernValidation(*partPtr); lleFit.first = xExp.size(); const auto ternComps = lle::readTernComponents(resDict); lleFit.sigmaTern = lle::readSigmaTern(resDict); lle::loadTern(lleFit, lle::ternSets(partPtr->fit()), ternComps, "fitParameters(T_bubble+ternaryLLE)"); if (!lleFit.active()) throw std::runtime_error("fitParameters(T_bubble+ternaryLLE): no `role fit` dataset carries `property ternaryLLE.tieLines;` -- without ternary tie lines this is a plain T_bubble fit; declare `kind T_bubble;`."); lle::append(lleFit, xExp, tExp, pExp); N = xExp.size(); } else if (lleMode && lle::isHE(kind)) { if (!partPtr) throw std::runtime_error("fitParameters(T_bubble+HE): needs the `evidence ( )` form (excess-enthalpy datasets are routed by their `property`)."); lle::refuseHEValidation(*partPtr); lleFit.first = xExp.size(); lleFit.sigmaHE = lle::readSigmaHE(resDict); lle::loadHE(lleFit, lle::heSets(partPtr->fit()), comp1Name, "fitParameters(T_bubble+HE)"); if (!lleFit.active()) throw std::runtime_error("fitParameters(T_bubble+HE): no `role fit` dataset carries `property binaryHE.excessEnthalpy;` -- without heats of mixing this is a plain T_bubble fit; declare `kind T_bubble;`."); lle::append(lleFit, xExp, tExp, pExp); N = xExp.size(); } else if (lleMode) { if (!partPtr) throw std::runtime_error("fitParameters(T_bubble+LLE): needs the `evidence ( )` form (tie-line datasets are routed by their `property`)."); const scalar sg = lle::readSigma(resDict, objSpec.binodalRelative); lleFit = lle::load(lle::lleSets(partPtr->fit()), comp1Name, sg, xExp.size(), "fitParameters(T_bubble+LLE)", objSpec.binodalRelative); if (!lleFit.active()) throw std::runtime_error("fitParameters(T_bubble+LLE): no `role fit` dataset carries `property binaryLLE.binodal;` -- without tie lines this is a plain T_bubble fit; declare `kind T_bubble;`."); lleVal = lle::load(lle::lleSets(partPtr->validation()), comp1Name, sg, 0, "fitParameters(T_bubble+LLE)", objSpec.binodalRelative); lle::requireBands(*partPtr, !lle::vleSets(partPtr->validation(), true).empty(), lleVal.active()); lle::append(lleFit, xExp, tExp, pExp); N = xExp.size(); }
    // -- options -----------------------------------------------------------
    int    maxIter = objSpec.runsLeastSquares() ? 40 : 0;
    scalar tol     = 1.0e-4;
    scalar fdStep  = 1.0e-3;
    scalar lambda  = 1.0e-3;
    if (dict->found("options"))
    {
        auto o = dict->subDict("options");
        if (o->found("maxIter") && objSpec.runsLeastSquares()) maxIter = static_cast<int>(o->lookupScalar("maxIter"));
        if (o->found("tolerance")) tol     = o->lookupScalar("tolerance");
        if (o->found("fdStep"))    fdStep  = o->lookupScalar("fdStep");
        if (o->found("lambda0"))   lambda  = o->lookupScalar("lambda0");
    }

    if (replay) maxIter = 0;
    // -- output files ------------------------------------------------------
    std::string fitLogPath, parityPath, proposalPath;
    if (dict->found("output"))
    {
        auto o = dict->subDict("output");
        if (o->found("fit_log"))  fitLogPath  = o->lookupWord("fit_log");
        if (o->found("parity"))   parityPath  = o->lookupWord("parity");
        if (evalMode && (o->found("fit_log") || o->found("promote")
                         || o->found("proposal")))
            throw std::runtime_error("fitParameters(evaluate): read-only mode "
                "-- fit_log/promote/proposal are fit outputs; only `parity` "
                "is meaningful here");
        // Opt-in promote: write a binary-pair proposal .dat for the fitted
        // pair (the author's explicit act; the GUI never writes -- credo).
        // `auto` => the canonical constant/parameters/<model>/<pair>.fit-<date>.dat.
        if (o->found("proposal")) proposalPath = o->lookupWord("proposal");

        //  THE FROZEN CATALOGUE IS NOT A DESTINATION.  Checked HERE, where the
        //  paths are read, and not at the three streams they later open: a
        //  fit that runs for a minute and then refuses has wasted the minute,
        //  and `proposal` in particular is captured now and written only after
        //  the held-out pass, so its refusal would arrive at the very end.
        records::refuseStandardsWrite("fitParameters", "fit_log",  fitLogPath);
        records::refuseStandardsWrite("fitParameters", "parity",   parityPath);
        records::refuseStandardsWrite("fitParameters", "proposal", proposalPath);
    }

    // -- Build initial thermoPackage --------------------------------------
    // A DEEP copy of the thermoDict (forum #63-7): the old `work = thermoDict()`
    // was an ALIAS, so every setScalarAtPath of the LM landed in the SHARED
    // dict -- the fit contaminated the package for any operation after it in
    // the same propsDict.  The working tree is now genuinely private.
    DictPtr work = fitSource->deepCopy();
    // When the case system is loaded, `work` IS the
    // authored thermophysicalPropertySystem -- the LM mutates it by the
    // NAMED v2 path (equilibrium.liquid.activityModel.binaryParameters.
    // <i>-<j>.<coef>, order-stable, never pairs[0]) and the copy passes
    // through the translator EVERY iteration, so the fit varies the source
    // grammar itself.  v1 flat dicts keep the exact old path.
    const bool v2Work = work->lookupWordOrDefault("recordType", "")
                        == "thermophysicalPropertySystem";
    auto buildThermo = [&](const std::vector<ParamSpec>& current)
    {
        for (const auto& ps : current)
            work->setScalarAtPath(ps.path, ps.value);
        // The builder's ONE dispatch serves the mutated authored copy
        // directly (native; the fit's inline pairs included).
        if (!v2Work)
            throw std::runtime_error("fitParameters: the case system must"
                " declare `recordType thermophysicalPropertySystem;`.");
        return ThermoPackageBuilder::build(work, *database());
    };

    if (verbosity >= 2)
    {
        std::cout << "\n==========================  FitParameters  ==========================\n"
                  << "  Kind:        " << kind << "\n"
                  << "  Data:        " << N << (kindP ? " (x_1, P_exp) pairs " : " (x_1, T_exp) pairs ")
                  << pressureSpan() << "\n"
                  << "  Parameters:  " << P << "\n";
        for (const auto& ps : params)
            std::cout << "    " << ps.path << " = "
                      << std::fixed << std::setprecision(4) << ps.value
                      << "  [" << ps.lo << ", " << ps.hi << "]\n";
        std::cout << "  LM:  maxIter " << maxIter
                  << "   tol " << tol
                  << "   fdStep " << fdStep
                  << "   lambda0 " << lambda << "\n" << fitobj::describe(objSpec, kind)
                  << "  --------------------------------------------------\n"
                  << "   iter      chi2          lambda     params\n";
    }

    std::ofstream logCsv;
    if (!fitLogPath.empty())
    {
        logCsv.open(fitLogPath);
        logCsv << "iter,chi2,lambda";
        for (const auto& ps : params) logCsv << "," << ps.path;
        logCsv << "\n";
    }

    // -- resolve the explicit component pair (indices in the BUILT package) --
    auto pairIdx = [&](const ThermoPackage& tp) -> std::pair<std::size_t,std::size_t> {
        if (comp1Name.empty()) return {0, 1};
        return { tp.indexOf(comp1Name), tp.indexOf(comp2Name) };
    };

    // ======================  MODE EVALUATE (forum #62-64)  =================
    //  Score parameters against the dataset WITHOUT adjusting them.  Honest
    //  statistics: penalty rows never enter sse/rms/aad/max; all-failed is an
    //  error; some-failed is a PARTIAL result with a loud warning.  Read-only.
    if (evalMode)
    {
        ThermoPackage thermo = buildThermo(params);   // pinned on the deep copy; absent = as-assembled
        const auto [i1, i2] = pairIdx(thermo);

        // ---- Consume the CANONICAL pair resolution (forum #62/#67) --------
        //  The assembled package recorded WHERE the scored pair came from
        //  (ThermoResolutionLog).  Evaluate inherits that artefact's origin /
        //  validity / promotedDespite and REPEATS the warning at consumption
        //  -- an override or a prediction never washes out between the
        //  catalogue and the verdict.  A pinned what-if replaces the
        //  artefact's numbers, so its provenance does NOT apply and we say so.
        const PairResolution* res = nullptr;
        if (params.empty())
        {
            const std::string n1 = thermo.comp(i1).name();
            const std::string n2 = thermo.comp(i2).name();
            for (const auto& e : ThermoResolutionLog::instance().entries())
                if ((e.i == n1 && e.j == n2) || (e.i == n2 && e.j == n1))
                { res = &e; break; }
        }
        int nOutside = 0;                       // data points outside declared validity
        bool validityDeclared = false;
        if (res && res->validity.temperature)
        {
            validityDeclared = true;
            for (std::size_t k = 0; k < N; ++k)
                if (tExp[k] < res->validity.temperature->lo
                 || tExp[k] > res->validity.temperature->hi)
                    ++nOutside;
        }
        if (res)
        {
            if (res->origin == Origin::predictive)
                AdvisoryLog::instance().add("provenance", "warning",
                    res->i + "-" + res->j,
                    "evaluate consumes a PREDICTIVE pair (" + res->source
                    + ") -- a model's prediction transcribed as a value, "
                    "not a regression against data");
            if (res->promotedDespite)
                AdvisoryLog::instance().add("provenance", "warning",
                    res->i + "-" + res->j,
                    "evaluate consumes a pair promoted DESPITE diagnostics "
                    "(identifiable " + std::to_string(res->promotedDespite->identifiable)
                    + "; reason \"" + res->promotedDespite->reason + "\"; by "
                    + res->promotedDespite->by + ", " + res->promotedDespite->date + ")");
        }
        if (nOutside > 0)
            AdvisoryLog::instance().add("validity", "warning",
                res->i + "-" + res->j,
                std::to_string(nOutside) + " of " + std::to_string(N)
                + " data point(s) lie OUTSIDE the pair's declared validity ["
                + std::to_string(res->validity.temperature->lo) + ", "
                + std::to_string(res->validity.temperature->hi)
                + "] K -- the verdict extrapolates the artefact");

        sVector r; int nFailed = 0;
        computeResiduals(thermo, pExp, xExp, tExp, r, &nFailed, i1, i2); const sVector liquids = s_liquids;

        scalar sse = 0.0, aad = 0.0, maxAbs = 0.0;
        std::size_t maxIdx = 0, nGood = 0;
        for (std::size_t k = 0; k < N; ++k)
        {
            if (std::abs(r[k]) >= 9.99e2) continue;      // penalty row: out of stats
            sse += r[k] * r[k];
            aad += std::abs(r[k]);
            if (std::abs(r[k]) > maxAbs) { maxAbs = std::abs(r[k]); maxIdx = k; }
            ++nGood;
        }
        if (nGood == 0)
            throw std::runtime_error("fitParameters(evaluate): EVERY "
                + std::string(kindP ? "bubble-P" : "bubble-T")
                + " point failed to converge -- nothing to score (check "
                + std::string(kindP ? "T" : "P") + ", the component pair, and"
                  " the model parameters)");
        const scalar rms = std::sqrt(sse / scalar(nGood));
        aad /= scalar(nGood);

        if (!parityPath.empty())
        {
            std::ofstream pcsv(parityPath);
            pcsv << (kindP ? "x_1,P_exp_Pa,P_model_Pa,residual_rel,status\n"
                           : "x_1,T_exp,T_model,residual,status\n");
            for (std::size_t k = 0; k < N; ++k)
            {
                const bool bad = std::abs(r[k]) >= 9.99e2;
                pcsv << xExp[k] << "," << tExp[k] << ",";
                if (bad) pcsv << ",,nonconverged\n";
                //  the model value: T_exp + dT, or P_exp (1 + dP/P) under P_bubble
                else pcsv << (kindP ? tExp[k] * (1.0 + r[k]) : tExp[k] + r[k])
                          << "," << r[k] << ",ok\n";
            }
        }

        if (verbosity >= 2)
        {
            std::cout << "\n=====================  FitParameters (EVALUATE)  ====================\n"
                      << "  Pair:        " << thermo.comp(i1).name() << " / "
                      << thermo.comp(i2).name() << "   " << pressureSpan() << "\n"
                      << "  Parameters:  " << (params.empty()
                          ? "package AS ASSEMBLED (nothing pinned)"
                          : std::to_string(params.size()) + " pinned (what-if)") << "\n";
            if (!params.empty())
                std::cout << "  Provenance:  pinned in the op -- the artefact's "
                             "provenance/validity do not apply to a what-if\n";
            else if (res)
            {
                std::cout << "  Provenance:  " << originToWord(res->origin)
                          << "  [" << res->status << ": " << res->source << "]";
                if (!res->method.empty()) std::cout << "  method " << res->method;
                if (res->validity.temperature)
                    std::cout << "  validity [" << res->validity.temperature->lo
                              << ", " << res->validity.temperature->hi << "] K";
                std::cout << "\n";
                if (res->promotedDespite)
                    std::cout << "  WARNING: pair promoted DESPITE diagnostics "
                              << "(identifiable " << res->promotedDespite->identifiable
                              << "; \"" << res->promotedDespite->reason << "\"; by "
                              << res->promotedDespite->by << ", "
                              << res->promotedDespite->date << ")\n";
                if (validityDeclared && nOutside > 0)
                    std::cout << "  WARNING: " << nOutside << " of " << N
                              << " data point(s) OUTSIDE the declared validity -- "
                                 "the verdict extrapolates the artefact\n";
            }
            else
                std::cout << "  Provenance:  no pair resolution recorded for this "
                             "pair in the assembled package\n";
            if (verbosity >= 3)
            {
                std::cout << "   x_1        T_exp      T_model    resid\n";
                for (std::size_t k = 0; k < N; ++k)
                {
                    std::cout << "   " << std::fixed << std::setprecision(4) << xExp[k]
                              << "   " << std::setprecision(2) << std::setw(8) << tExp[k];
                    if (std::abs(r[k]) >= 9.99e2) std::cout << "   nonconverged\n";
                    else std::cout << "   " << std::setw(8)
                                   << (kindP ? tExp[k] * (1.0 + r[k]) : tExp[k] + r[k])
                                   << "   " << std::showpos << r[k] << std::noshowpos << (liquids[k] > 1.0 ? "   two liquids\n" : "\n");
                }
            }
            std::cout << "  --------------------------------------------------\n"
                      << "  sse = " << std::scientific << std::setprecision(4) << sse
                      << " " << yUnit << "^2   rms = " << std::fixed << std::setprecision(4) << rms
                      << " " << yUnit << "   aad = " << aad << " " << yUnit << "\n"
                      << "  max|resid| = " << maxAbs << " " << yUnit << "  (at x_1 = "
                      << xExp[maxIdx] << ")   n_data = " << N
                      << "   feasible = " << nGood << "\n";
            sayTwoLiquids(liquids, kindP); if (nFailed > 0)
                std::cout << "  WARNING: PARTIAL result -- " << nFailed
                          << " point(s) did not converge (status=nonconverged in "
                             "the parity CSV); statistics cover the feasible rows only\n";
            std::cout << "=====================================================================\n\n";
        }

        diag_.clear();
        diag_["mode_evaluate"]    = 1.0; if (countTwo(liquids) > 0) diag_["two_liquid_points"] = scalar(countTwo(liquids));
        diag_["sse"]              = sse;
        diag_["chi2"]             = sse;    // legacy alias, same feasible-only sum
        diag_["rms"]              = rms;
        diag_["aad"]              = aad;
        diag_["max_abs_resid"]    = maxAbs;
        diag_["max_resid_x1"]     = xExp[maxIdx];
        diag_["n_data"]           = scalar(N);
        diag_["n_feasible"]       = scalar(nGood);
        diag_["penalised_points"] = scalar(nFailed);
        diag_["partial"]          = (nFailed > 0) ? 1.0 : 0.0;
        // Canonical-resolution consumption (forum #62/#67): whether the scored
        // artefact DECLARES a validity domain, and how many data rows fall
        // outside it.  Only meaningful when the artefact's provenance applies
        // (nothing pinned) -- a what-if replaced the numbers, so no claim.
        if (params.empty())
        {
            diag_["validity_declared"] = validityDeclared ? 1.0 : 0.0;
            if (validityDeclared)
                diag_["n_outside_validity"] = scalar(nOutside);
        }
        headline_ = { "rms", "aad", "penalised_points" };
        if (nOutside > 0) headline_.push_back("n_outside_validity");
        return 0;
    }
    const sVector wExp = lle::withRows(fitWeights(resDict, partPtr.get(), xNames, yNames, zNames, verbosity), lleFit); const sVector* wPtr = wExp.empty() ? nullptr : &wExp;
    // -- LM loop -----------------------------------------------------------
    //
    //  THE SEARCH IS FRAMED, because a regression WALKS.  Levenberg-Marquardt
    //  visits parameter sets it invents and discards almost all of them, and
    //  each visit prices bubble points whose Newton starts from a
    //  mole-fraction-weighted normal boiling temperature -- 371.8 K for this
    //  case's first datum, which is 37 K above the answer and outside
    //  ethanol's declared Antoine window.  The resulting caveat is TRUE of the
    //  initial guess and true of nothing the run publishes.  The frame stamps
    //  those entries `trial`, so the end-of-run block puts them under the
    //  solver's path instead of beside the fitted parameters; anything that
    //  really does qualify the answer is raised again by the final residual
    //  pass and the held-out pass below, with the frame CLOSED, and a matching
    //  trial entry is promoted rather than duplicated.
    AdvisoryFrame search("fitParameters: Levenberg-Marquardt parameter search"); lle::Scope lleScope(&lleFit);
    sVector r_curr;
    ThermoPackage thermo = buildThermo(params);
    const auto pairF = pairIdx(thermo);
    const auto iF1 = pairF.first;
    const auto iF2 = pairF.second;
    scalar chi2 = computeResiduals(thermo, pExp, xExp, tExp, r_curr,
                                   nullptr, iF1, iF2, wPtr); { sVector sv, slo, shi; std::vector<std::string> sp; std::vector<std::size_t> sw; for (const auto& q : params) { sw.push_back(sp.size()); sp.push_back(q.path); sv.push_back(q.value); slo.push_back(q.lo); shi.push_back(q.hi); } if (lle::startThatSplits(lleFit, r_curr, sp, sw, slo, shi, sv, [&](const sVector& v) { auto pp = params; for (std::size_t q = 0; q < pp.size(); ++q) pp[q].value = v[q]; ThermoPackage th = buildThermo(pp); sVector rr; computeResiduals(th, pExp, xExp, tExp, rr, nullptr, iF1, iF2, wPtr); return rr; }, std::cout)) { for (std::size_t q = 0; q < params.size(); ++q) params[q].value = sv[q]; thermo = buildThermo(params); chi2 = computeResiduals(thermo, pExp, xExp, tExp, r_curr, nullptr, iF1, iF2, wPtr); } }

    auto logIter = [&](int iter)
    {
        if (verbosity >= 2)
        {
            std::cout << "  " << std::setw(4) << iter
                      << "   " << std::scientific << std::setprecision(5)
                      << std::setw(13) << chi2
                      << "   " << std::setprecision(2)
                      << std::setw(9) << lambda;
            for (const auto& ps : params)
                std::cout << "  " << std::fixed << std::setprecision(4)
                          << ps.value;
            std::cout << "\n";
        }
        if (logCsv.is_open())
        {
            logCsv << iter << "," << chi2 << "," << lambda;
            for (const auto& ps : params) logCsv << "," << ps.value;
            logCsv << "\n";
        }
    };
    logIter(0);

    bool converged = replay;     // a replay has no search to converge
    int iter = 0;
    for (iter = 1; iter <= maxIter; ++iter)
    {
        // Build Jacobian by forward-difference.
        std::vector<sVector> J(N, sVector(P, 0.0));
        for (std::size_t j = 0; j < P; ++j)
        {
            scalar p0 = params[j].value;
            scalar h  = fdStep * std::max(std::abs(p0), 1.0);
            params[j].value = p0 + h;
            ThermoPackage thermoH = buildThermo(params);
            sVector r_h;
            computeResiduals(thermoH, pExp, xExp, tExp, r_h, nullptr, iF1, iF2, wPtr);
            for (std::size_t k = 0; k < N; ++k)
                J[k][j] = (r_h[k] - r_curr[k]) / h;
            params[j].value = p0;
        }

        // Solve LM step, clamp to bounds, evaluate.
        sVector dp;
        try { dp = solveDamped(J, r_curr, lambda); }
        catch (...) { lambda *= 10.0; logIter(iter); continue; }

        std::vector<ParamSpec> trial = params;
        for (std::size_t j = 0; j < P; ++j)
        {
            trial[j].value = std::clamp(trial[j].value + dp[j],
                                        trial[j].lo, trial[j].hi);
        }
        ThermoPackage thermoTrial = buildThermo(trial);
        sVector r_trial;
        scalar chi2_trial = computeResiduals(thermoTrial, pExp,
                                              xExp, tExp, r_trial,
                                              nullptr, iF1, iF2, wPtr);

        if (chi2_trial < chi2)
        {
            // Accept step.
            scalar rel = std::abs(chi2 - chi2_trial)
                       / std::max(chi2, 1.0e-30);
            params = trial;
            chi2 = chi2_trial;
            r_curr = r_trial;
            thermo = std::move(thermoTrial);
            lambda *= 0.7;
            logIter(iter);
            if (rel < tol) { converged = true; break; }
        }
        else
        {   // Reject, inflate damping -- unless the step is already below 1e-3 of the FD step, which the Jacobian cannot resolve: the search has CONVERGED there (C245; at a chi2 floor every step is rejected and lambda used to be inflated to a fatal "diverged").
            { bool tiny = true; for (std::size_t j = 0; j < P; ++j) tiny = tiny && std::abs(dp[j]) < 1.0e-3 * fdStep * std::max(std::abs(params[j].value), 1.0); if (tiny) { logIter(iter); converged = true; break; } }
            lambda *= 2.5;
            if (lambda > 1.0e12)
                throw std::runtime_error("FitParameters: lambda diverged --- "
                    "bad initial guess or non-identifiable parameters");
            logIter(iter);
        }
    }
    //  THE SEARCH ENDS HERE, and everything below is about the ANSWER: the
    //  parity table, the identifiability Jacobian at the converged
    //  parameters, and the held-out comparison.  A caveat raised by any of
    //  those qualifies what this operation publishes, so the frame must be
    //  closed before them -- and closed EXPLICITLY rather than left to the
    //  destructor, because the destructor runs after they do.
    const std::vector<ParamSpec> paramsLS = params; fitobj::Outcome obj2; if (objSpec.runsMinimax() && !replay) { sVector x0, lo, hi; for (const auto& ps : params) { x0.push_back(ps.value); lo.push_back(ps.lo); hi.push_back(ps.hi); } auto scaledMax = [&, iF1 = iF1, iF2 = iF2](const sVector& v) { std::vector<ParamSpec> t = params; for (std::size_t j = 0; j < P; ++j) t[j].value = v[j]; ThermoPackage th = buildThermo(t); sVector r; computeResiduals(th, pExp, xExp, tExp, r, nullptr, iF1, iF2, wPtr); return fitobj::maxAbs(r); }; if (verbosity >= 2) std::cout << "  Stage 2:     minimising the largest scaled residual, max|r|, from the " << (objSpec.runsLeastSquares() ? "least-squares answer" : "declared start") << "\n"; obj2 = fitobj::minimise(scaledMax, x0, lo, hi, objSpec.maxEvaluations, verbosity); for (std::size_t j = 0; j < P; ++j) params[j].value = obj2.x[j]; thermo = buildThermo(params); chi2 = computeResiduals(thermo, pExp, xExp, tExp, r_curr, nullptr, iF1, iF2, wPtr); } search.close();

    // -- Parity CSV --------------------------------------------------------
    //  The NAMED pair's indices (iF1/iF2, resolved for the LM above), never
    //  slots 0/1 (forum #87-P1: in a package whose components are not ordered
    //  (LK, HK) the parity plotted a DIFFERENT pair than the one optimised).
    //  THE FIT'S POINTS (DEV.md 4c C149) -- one row per datum, the measured
    //  bubble point beside the fitted one, published whether or not a parity
    //  CSV is asked for, because any fit earns its parity and residuals views
    //  from this table (src/postProcessing/views, genericDefaultViews).  The
    //  parity CSV, when declared, is written from the SAME numbers by
    //  bubbleFitPoints (the end of this file), so the file and the view can
    //  never be two evaluations of the model.
    //
    //  The columns: point, x_1, the fixed coordinate (T_K for a bubble-P fit,
    //  P_Pa for a bubble-T one), measured, model and residual (relative for
    //  P, in kelvin for T).  A point whose bubble point does not converge
    //  carries NaN, which the CSV writes as an empty cell and no view draws.
    //
    //  Why a call and not the loop inline: this block keeps the line count of
    //  the one it replaced, because the EduTools lessons cite this file's
    //  lines by number (gui/tests/numericsLessons.test.ts holds them), and
    //  a slice that moves them breaks a lesson for no gain to the engine.
    tables_.clear();
    tables_.push_back(bubbleFitPoints(thermo, fitalpha::cut(lle::head(xExp, lleFit), fitalpha::fitRows), fitalpha::cut(lle::head(pExp, lleFit), fitalpha::fitRows), fitalpha::cut(lle::head(tExp, lleFit), fitalpha::fitRows), iF1, iF2,
                                      kindP, parityPath)); if (!kindP) tables_.push_back(bubbleFitCurve(thermo, fitalpha::cut(lle::head(pExp, lleFit), fitalpha::fitRows), iF1, iF2)); if (!lleFit.ties.empty()) tables_.push_back(lle::fitPointsTable(thermo, lleFit, iF1, iF2)); if (!lleFit.he.empty()) tables_.push_back(lle::fitPointsTableHE(thermo, lleFit, iF1, iF2)); if (!lleFit.tern.empty()) tables_.push_back(lle::fitPointsTableTern(thermo, lleFit));
    //  The parameters' PATHS, so the default parameter table names
    //  fit.<i>.value by what it varied (diagnosticLabel); recorded here,
    //  beside the points, so the two descriptions of one fit are taken in
    //  one place.
    paramPaths_.clear();
    for (const auto& ps : params) paramPaths_.push_back(ps.path);

    if (verbosity >= 2)
    {
        std::cout << "  --------------------------------------------------\n"
                  << "  Converged:   " << (converged ? "yes" : "max iters reached")
                  << "   after " << iter << " iterations\n"
                  << "  Final chi2:  " << std::scientific << std::setprecision(5)
                  << chi2 << "\n"
                  << "  Fitted parameters:\n";
        for (const auto& ps : params)
            std::cout << "    " << ps.path << " = "
                      << std::fixed << std::setprecision(4) << ps.value << "\n";
    }

    // -- Identifiability statistics (the bar we hold: a fit with no CIs and an
    //    unexamined correlation matrix is a guess wearing a "converged"
    //    badge).  Recompute J at the converged params, form J^T J, invert it,
    //    and report standard errors, 95% (Student-t) confidence intervals,
    //    the parameter correlation matrix, and a condition-number proxy.
    //    These are emitted into the choupoProps result JSON for the GUI Fit
    //    view -- the engineer JUDGES the fit; nothing here certifies it.
    //  THE PROPOSAL IS CAPTURED HERE AND WRITTEN AFTER THE VERDICT.
    //
    //  It used to be written INSIDE this block, which runs before the held-out
    //  comparison -- so the record could not carry the one fact a reader most
    //  needs before running `mv`: whether the fitted pair reproduced evidence
    //  it never saw.  The run knew (it prints the verdict thirty lines later)
    //  and the artefact did not, which is the published-but-unpinned shape in
    //  another register: the console says it, the file that outlives the
    //  console does not.
    PairProposal proposal;
    int nFailed = 0; lle::Stats lleIn;
    {
        sVector r_final;
        computeResiduals(thermo, pExp, xExp, tExp, r_final, &nFailed, iF1, iF2, wPtr);
        sVector r_kelvin; if (wPtr) computeResiduals(thermo, pExp, xExp, tExp, r_kelvin, nullptr, iF1, iF2); else r_kelvin = r_final;   // rms/max stay in K
        // A PENALTY RESIDUAL IS NOT A DERIVATIVE, AND NEITHER IS A JUMP
        // (C123, found on the Brunner CO- and CO2-methanol fits).  One FD
        // step away from the answer a single row's bubble pressure moved from
        // 4.19 to 22.7 MPa (CO2, 298.15 K, x = 0.3323): the search took
        // another sign change of S(P), a second branch, and the row entered J
        // as 4.5/1e-4 = 4.5e4, so J^T J was dominated by the jump and the
        // standard error printed 0.0000 -- infinite precision.  The penalty
        // sentinel does the same thing by another route.  So the slope of a
        // row is taken from the side that STAYS ON THE ANSWER'S BRANCH:
        //   - a row penalised AT the answer carries no slope (it is already
        //     out of chi2);
        //   - the forward difference stands, bit for bit as before, unless
        //     it is a penalty or disagrees with the BACKWARD difference by
        //     more than half the larger of the two -- on a smooth residual
        //     the two agree to O(h);
        //   - then the smaller-magnitude side is taken (the jump is the
        //     large one), a penalised side is never taken, and a row with
        //     no usable side carries no slope;
        // and the count of each is said beside the statistics.
        auto isPenalty = [](scalar v) { return std::abs(v) >= 9.99e2; };
        std::vector<sVector> Jf(N, sVector(P, 0.0));
        int nBackward = 0, nNoSlope = 0;
        for (std::size_t j = 0; j < P; ++j)
        {
            scalar p0 = params[j].value;
            scalar h  = fdStep * std::max(std::abs(p0), 1.0);
            params[j].value = p0 + h;
            ThermoPackage thH = buildThermo(params);
            sVector rh;
            computeResiduals(thH, pExp, xExp, tExp, rh, nullptr, iF1, iF2, wPtr);
            params[j].value = p0 - h;
            ThermoPackage thM = buildThermo(params);
            sVector rmh;
            computeResiduals(thM, pExp, xExp, tExp, rmh, nullptr, iF1, iF2, wPtr);
            for (std::size_t k = 0; k < N; ++k)
            {
                if (isPenalty(r_final[k])) { Jf[k][j] = 0.0; continue; }
                const bool fOk = !isPenalty(rh[k]), bOk = !isPenalty(rmh[k]);
                const scalar fwd = (rh[k] - r_final[k]) / h;
                const scalar bwd = (r_final[k] - rmh[k]) / h;
                if (fOk && bOk
                    && std::abs(fwd - bwd) <= 0.5 * std::max(std::abs(fwd), std::abs(bwd)))
                { Jf[k][j] = fwd; continue; }
                if (fOk && !bOk) { Jf[k][j] = fwd; continue; }
                if (bOk && (!fOk || std::abs(bwd) < std::abs(fwd)))
                { Jf[k][j] = bwd; ++nBackward; continue; }
                if (fOk) { Jf[k][j] = fwd; ++nBackward; continue; }   // the jump was backward
                Jf[k][j] = 0.0; ++nNoSlope;
            }
            params[j].value = p0;
        }
        //  Published only when non-zero, so a fit whose every row is smooth
        //  publishes exactly the keys it always did.
        if (nBackward > 0) diag_["fd_one_side_rows"] = static_cast<scalar>(nBackward);
        if (nNoSlope > 0)  diag_["fd_no_slope_rows"] = static_cast<scalar>(nNoSlope);
        // Restore the converged thermo (the FD probes mutated `work`).
        thermo = buildThermo(params);

        // J^T J
        std::vector<sVector> JtJ(P, sVector(P, 0.0));
        for (std::size_t i = 0; i < P; ++i)
            for (std::size_t j = 0; j < P; ++j)
                for (std::size_t k = 0; k < N; ++k)
                    JtJ[i][j] += Jf[k][i] * Jf[k][j];

        bool ok = false; scalar cond = 1.0e300;
        auto Cinv = invertGaussJordan(JtJ, ok, cond);

        // EXCLUDE infeasible (penalty) rows from the REPORTED statistics.  The LM
        // uses a fixed 1e3-K penalty residual to steer away from non-converging
        // regions; folding (1e3)^2 into sigma^2 = chi2/dof would silently wreck
        // every standard error / CI whenever a row is infeasible (a no-silent-
        // crutch violation).  Score sigma^2 + rms on the FEASIBLE rows only.
        scalar chi2Feasible = 0.0, sseKelvin = 0.0; int nGood = 0, nGoodK = 0;
        for (std::size_t k = 0; k < N; ++k)
            if (std::abs(r_kelvin[k]) < 9.99e2) { chi2Feasible += r_final[k] * r_final[k]; if (!lle::inRows(lleFit, k)) { sseKelvin += r_kelvin[k] * r_kelvin[k]; ++nGoodK; } ++nGood; }
        const int dof = nGood - static_cast<int>(P);
        const scalar sigma2 = (dof > 0) ? chi2Feasible / static_cast<scalar>(dof) : 0.0;
        const scalar tcrit  = tCrit95(dof);
        const bool wellConditioned = ok && cond < 1.0e8;

        diag_["dof"]              = static_cast<scalar>(dof);
        diag_["chi2_reduced"]     = sigma2;
        diag_["t_crit95"]         = tcrit;
        diag_["cond_JtJ"]         = cond;
        diag_["invertible"]       = ok ? 1.0 : 0.0;              // J^T J numerically invertible?
        diag_["well_conditioned"] = wellConditioned ? 1.0 : 0.0; // cond < 1e8?

        // Correlation matrix needs only the SHAPE of the inverse (sigma^2
        // cancels), so it is available whenever J^T J inverted -- independent
        // of dof.  ALWAYS publish whether it was computed + the max, so the GUI
        // never mistakes "not computed" for "all uncorrelated" (a zero matrix).
        bool corrComputed = false;
        scalar maxAbsCorr = 0.0;
        if (ok)
        {
            corrComputed = true;
            for (std::size_t i = 0; i < P; ++i)
                for (std::size_t j = i + 1; j < P; ++j)
                {
                    scalar denom = std::sqrt(Cinv[i][i] * Cinv[j][j]);
                    scalar c = (denom > 0.0) ? Cinv[i][j] / denom : 0.0;
                    c = std::clamp(c, -1.0, 1.0);   // roundoff on an ill-cond inverse can exceed 1
                    diag_["corr." + std::to_string(i) + "." + std::to_string(j)] = c;
                    maxAbsCorr = std::max(maxAbsCorr, std::abs(c));
                }
        }
        diag_["corr_computed"] = corrComputed ? 1.0 : 0.0;
        if (corrComputed) diag_["max_abs_corr"] = maxAbsCorr;

        // THE VERDICT.  A fit is identifiable only if J^T J inverted, there are
        // degrees of freedom, the system is well-conditioned, AND no two
        // parameters are essentially perfectly correlated.  (The naive "did it
        // invert?" is exactly the test that passed on the cond~3.6e11 / corr=1
        // ethanol-water example -- the case this feature exists to flag.)
        const bool identifiable =
            ok && dof > 0 && wellConditioned && (!corrComputed || maxAbsCorr < 0.999);
        diag_["identifiable"] = identifiable ? 1.0 : 0.0;

        // Standard errors + CIs need sigma^2 (dof>0).  A non-positive variance
        // (ill-conditioning) yields NaN -- NOT 0, which would read as infinite
        // precision.  The JSON emitter drops non-finite values, so the GUI
        // shows "--" for these.
        sVector stderrv(P, std::numeric_limits<scalar>::quiet_NaN());
        if (ok && dof > 0)
        {
            for (std::size_t i = 0; i < P; ++i)
            {
                scalar var_i = sigma2 * Cinv[i][i];
                stderrv[i] = (var_i > 0.0) ? std::sqrt(var_i)
                                           : std::numeric_limits<scalar>::quiet_NaN();
            }
        }

        // Per-parameter: index-keyed (the GUI matches index -> path via the
        // propsDict it already holds), plus path-keyed value (CLI readback).
        scalar maxAbsResid = 0.0;
        for (std::size_t k = 0; k < N; ++k)
            if (!lle::inRows(lleFit, k)) maxAbsResid = std::max(maxAbsResid, std::abs(r_kelvin[k]));
        diag_["chi2"]             = chi2Feasible;   // feasible rows only (honest); weighted iff `weighted`
        diag_["rms"]              = (nGoodK > 0) ? std::sqrt(sseKelvin / static_cast<scalar>(nGoodK))
                                                : std::numeric_limits<scalar>::quiet_NaN();   // K, always
        diag_["max_abs_resid"]    = maxAbsResid;
        diag_["penalised_points"] = static_cast<scalar>(nFailed);
        diag_["weighted"]         = wPtr ? 1.0 : 0.0; lle::publish(diag_, lleFit, r_kelvin); lleIn = lle::statsOf(lleFit, r_kelvin); fitobj::publishBubble(diag_, "fit", lle::head(r_kelvin, lleFit)); { sVector lsV, finV; for (const auto& ps : paramsLS) lsV.push_back(ps.value); for (const auto& ps : params) finV.push_back(ps.value); fitobj::publish(diag_, objSpec, lsV, finV, obj2); }
        int atBound = 0;
        for (std::size_t i = 0; i < P; ++i)
        {
            const auto& ps = params[i];
            scalar span = std::max(std::abs(ps.hi - ps.lo), 1.0e-30);
            scalar tolB = std::max(1.0e-6 * span, 1.0e-8);
            bool pinned = (std::abs(ps.value - ps.lo) < tolB)
                       || (std::abs(ps.value - ps.hi) < tolB);
            if (pinned) ++atBound;
            diag_["fit." + std::to_string(i) + ".value"]    = ps.value;
            diag_["fit." + std::to_string(i) + ".stderr"]   = stderrv[i];
            diag_["fit." + std::to_string(i) + ".ci95"]     = tcrit * stderrv[i];
            diag_["fit." + std::to_string(i) + ".at_bound"] = pinned ? 1.0 : 0.0;
        }
        diag_["params_at_bound"] = static_cast<scalar>(atBound);

        if (verbosity >= 2)
        {
            std::cout << "  Identifiability:  "
                      << (identifiable ? "parameters individually determined"
                                       : "NOT individually identifiable") << "\n"
                      << "    dof = " << dof
                      << "   reduced chi2 = " << std::scientific << std::setprecision(3) << sigma2
                      << "   cond(JtJ) ~ " << std::setprecision(2) << cond
                      << (wellConditioned ? "" : "  (ill-conditioned)") << "\n";
            if (ok && dof > 0)
            {
                for (std::size_t i = 0; i < P; ++i)
                    std::cout << "    " << params[i].path << " = "
                              << std::fixed << std::setprecision(4) << params[i].value
                              << "  +/- " << std::setprecision(4) << (tcrit * stderrv[i])
                              << "  (t95, sigma = " << std::setprecision(4) << stderrv[i] << ")\n";
            }
            if (corrComputed)
            {
                std::cout << "    max|correlation| = " << std::fixed << std::setprecision(3)
                          << maxAbsCorr;
                if (maxAbsCorr > 0.999)
                    std::cout << "   <-- unidentifiable (two params perfectly trade off)";
                else if (maxAbsCorr > 0.9)
                    std::cout << "   <-- strongly correlated";
                std::cout << "\n";
            }
            else
                std::cout << "    (correlation matrix not computed -- J^T J singular)\n";
            if (nFailed > 0)
                std::cout << "    " << nFailed << " data point(s) hit the "
                          << (kindP ? "bubble-P" : "bubble-T")
                          << " penalty (non-converged: the model has no bubble"
                             " point there)\n";
            if (nBackward > 0)
                std::cout << "    " << nBackward << " row slope(s) taken from ONE side"
                             " only: one FD step the other way the "
                          << (kindP ? "bubble pressure" : "bubble temperature")
                          << " left the answer's branch or has none (a jump is not"
                             " a derivative)\n";
            if (nNoSlope > 0)
                std::cout << "    " << nNoSlope << " row slope(s) set to ZERO: the"
                             " point is infeasible one FD step either way, so it"
                             " informs no standard error\n";
            std::cout << "=====================================================================\n\n";
        }

        // -- PROMOTE (opt-in): CAPTURE the binary-pair proposal -------------
        // Migrated from FitBinaryPair so FitParameters is the single canonical
        // fit engine (fit + judge + promote).  Only when every fitted path is a
        // coefficient of ONE activityModel pair (a_ij/b_ij/a_ji/b_ji).
        //
        // NOTHING IS WRITTEN HERE.  The record is emitted after the held-out
        // pass, because a promoted parameter file must carry the verdict and
        // the evidence, not only the fit statistics -- see PairProposal.
        if (!proposalPath.empty())
        {
            // Two recognised path grammars, ONE pair either way:
            //   v1 flat :  activityModel.pairs[K].<coef>       (index-based)
            //   v2 named:  equilibrium.liquid.activityModel.binaryParameters
            //              .<i>-<j>.<coef>                     (order-stable)
            int pairIdx = -1; bool singlePair = true;
            std::string v2PairKey;
            bool eosKey = false;                  // the key is under equationOfState.binaryInteractions
            std::map<std::string, scalar> coef;   // a_ij/b_ij/a_ji/b_ji (or kij) -> value
            for (const auto& ps : params)
            {
                auto dot = ps.path.rfind('.');
                if (dot == std::string::npos) { singlePair = false; break; }
                //  THE CUBIC's PAIR (2026-10-21): the same named-key grammar
                //  one block over, `equilibrium.equationOfState
                //  .binaryInteractions.<i>-<j>.kij` -- the inline form the
                //  builder accepts only under regression.
                if (ps.path.find(".binaryInteractions.") != std::string::npos)
                {
                    auto pdot = ps.path.rfind('.', dot - 1);
                    if (pdot == std::string::npos) { singlePair = false; break; }
                    const std::string key =
                        ps.path.substr(pdot + 1, dot - pdot - 1);
                    if (v2PairKey.empty()) { v2PairKey = key; eosKey = true; }
                    else if (v2PairKey != key || !eosKey) { singlePair = false; break; }
                    coef[ps.path.substr(dot + 1)] = ps.value;
                    continue;
                }
                if (ps.path.find(".binaryParameters.") != std::string::npos)
                {
                    auto pdot = ps.path.rfind('.', dot - 1);
                    if (pdot == std::string::npos) { singlePair = false; break; }
                    const std::string key =
                        ps.path.substr(pdot + 1, dot - pdot - 1);
                    if (v2PairKey.empty()) v2PairKey = key;
                    else if (v2PairKey != key) { singlePair = false; break; }
                    coef[ps.path.substr(dot + 1)] = ps.value;
                    continue;
                }
                auto lb = ps.path.find("pairs[");
                auto rb = ps.path.find(']');
                if (lb == std::string::npos || rb == std::string::npos
                    || rb < lb)
                { singlePair = false; break; }
                int k = std::atoi(ps.path.substr(lb + 6, rb - lb - 6).c_str());
                if (pairIdx == -1) pairIdx = k;
                else if (pairIdx != k) { singlePair = false; break; }
                coef[ps.path.substr(dot + 1)] = ps.value;
            }
            if (pairIdx >= 0 && !v2PairKey.empty()) singlePair = false;

            DictPtr pd;                            // the fitted pair's block
            std::string model = "NRTL";
            if (singlePair && eosKey)
            {
                auto eo = work->subDict("equilibrium")->subDict("equationOfState");
                model = eo->lookupWordOrDefault("model", "PengRobinson");
                auto bi = eo->subDict("binaryInteractions");
                if (bi->found(v2PairKey)) pd = bi->subDict(v2PairKey);
            }
            else if (singlePair && !v2PairKey.empty())
            {
                auto am = work->subDict("equilibrium")->subDict("liquid")
                              ->subDict("activityModel");
                model = am->lookupWordOrDefault("model", "NRTL");
                auto bp = am->subDict("binaryParameters");
                if (bp->found(v2PairKey)) pd = bp->subDict(v2PairKey);
            }
            else if (singlePair && pairIdx >= 0)
            {
                auto am = work->subDict("activityModel");
                model = am->lookupWordOrDefault("model", "NRTL");
                auto pairs = am->lookupDictList("pairs");
                if (pairIdx < static_cast<int>(pairs.size()))
                    pd = pairs[static_cast<std::size_t>(pairIdx)];
            }

            if (pd)
            {
                const std::string ci = pd->lookupWord("i");
                const std::string cj = pd->lookupWord("j");
                auto co = [&](const std::string& k)
                          { auto it = coef.find(k); return it == coef.end() ? 0.0 : it->second; };

                proposal.ready        = true;
                proposal.model        = model;
                proposal.ci           = ci;
                proposal.cj           = cj;
                proposal.pairName     = (ci < cj ? ci + "-" + cj : cj + "-" + ci);
                proposal.alpha        = pd->lookupScalarOrDefault("alpha", 0.30);
                proposal.a_ij         = co("a_ij");
                proposal.b_ij         = co("b_ij");
                proposal.a_ji         = co("a_ji");
                proposal.b_ji         = co("b_ji"); proposal.c_ij = co("c_ij"); proposal.c_ji = co("c_ji"); proposal.A_ij = co("A_ij"); proposal.A_ji = co("A_ji");
                proposal.eosPair      = eosKey;
                proposal.kij          = co("kij");
                proposal.chi2         = chi2;
                proposal.rmsK         = wPtr ? ((nGoodK > 0) ? std::sqrt(sseKelvin / static_cast<scalar>(nGoodK)) : 0.0) : std::sqrt(chi2 / static_cast<scalar>(N));
                proposal.nFit         = N;
                proposal.identifiable = identifiable;
                proposal.corrComputed = corrComputed;
                proposal.maxAbsCorr   = maxAbsCorr;

                namespace fs = std::filesystem;
                proposal.outPath = proposalPath;
                if (proposalPath == "auto")
                {
                    fs::path outDir = fs::path("constant") / "parameters" / model;
                    std::error_code ec; fs::create_directories(outDir, ec);
                    proposal.outPath =
                        (outDir / (proposal.pairName + ".fit-" + isoDateUtc() + ".dat")).string();
                }
                //  `auto` names a path the declaration could not show, so the
                //  RESOLVED value is checked too.  Guarding only what the case
                //  wrote would wave `auto` through and then write wherever the
                //  resolution happened to land.
                records::refuseStandardsWrite("fitParameters", "proposal",
                                              proposal.outPath);
            }
            else if (verbosity >= 1)
                std::cout << "  (proposal skipped: the fitted parameters are not a single "
                             "activityModel pair)\n";
        }
    }

    //  ===================================================================
    //  THE TWO CLAIMS, PHYSICALLY SEPARATED (Vitor, 2026-08-11).
    //
    //  "the model fits the data it saw" and "the fitted model predicted
    //  evidence it never saw" are different scientific statements, and until
    //  now this operation printed only the first, unlabelled.  A student
    //  reading `Final chi2` had no way to know it was in-sample.
    //
    //  No new vocabulary: the verdict is CurationDossier::verdictOf, the same
    //  five states the pure-property fits use.  A display surface may phrase
    //  `validated` as "agrees"; the engine keeps one set of words.
    //  ===================================================================
    scalar aadHeldOut = 0.0;
    scalar aadHeldOutK_ = 0.0;   // the same residual in kelvin
    scalar heldOutXmin = 0.0, heldOutXmax = 0.0;
    std::size_t nHeldOut = 0;
    std::string heldOutSets; lle::Stats lleHeld; std::vector<fitobj::DatasetError> heldBubble;
    if (engaged)
    {
        const EvidencePartition& part = *partPtr;
        sVector xVal, tVal, pVal, alphaVal;
        std::size_t nValWithP = 0;
        for (const auto& pt : EvidencePartition::loadAll(
                 lle::vleSets(part.validation(), lleMode), xNames, yNames,
                 "fitParameters(" + kind + ")", zNames, fitalpha::wNames(alphaPlan)))
        {
            xVal.push_back(pt.x); tVal.push_back(pt.y); pVal.push_back(pt.z); alphaVal.push_back(pt.w);
            if (pt.hasZ()) ++nValWithP;
        }
        //  THE HELD-OUT SET IS PRICED THE SAME WAY THE FIT SET WAS.  If the
        //  fit's pressure came from the data, the validation's must too --
        //  otherwise the held-out residual would measure the difference
        //  between two pressures and report it as a model error, which is the
        //  most convincing kind of wrong number this operation can produce.
        if (nValWithP != 0 && nValWithP != xVal.size())
            throw std::runtime_error("fitParameters(T_bubble): the held-out"
                " evidence is inconsistent about its pressure -- "
                + std::to_string(nValWithP) + " of "
                + std::to_string(xVal.size()) + " points carry a pressure"
                  " column.  Give every `role validation` dataset one, or"
                  " none.");
        if (nValWithP == 0 && !xVal.empty())
        {
            if (evidenceCarriesP)
                throw std::runtime_error("fitParameters(T_bubble): the fit"
                    " evidence carries its own pressure per point but the"
                    " held-out evidence does not.  The two subsets must be"
                    " priced the same way; otherwise the held-out residual"
                    " measures the difference between two pressures and"
                    " reports it as a model error.  Give the validation"
                    " dataset a pressure column.");
            pVal.assign(xVal.size(), pExp.empty() ? 0.0 : pExp[0]);
        }

        //  R4: the caller is the only one that knows how many survived.
        part.requireNonEmptyValidation(xVal.size() + lleVal.ties.size(),
                                       "fitParameters(" + kind + ")");
        for (const auto& ds : part.validation())
            heldOutSets += (heldOutSets.empty() ? "" : ", ") + ds.path;

        if (!xVal.empty())
        {
            //  The fitted parameters meet evidence the fitter was never
            //  handed.  Same residual routine as the fit -- one evaluator, so
            //  a difference between the two cannot look like a model error.
            ThermoPackage thV = buildThermo(params); lleScope.set(nullptr); fitalpha::stack(alphaPlan, fitalpha::valRows, xVal, tVal, pVal, alphaVal, false, "held-out");
            sVector rV;
            computeResiduals(thV, pVal, xVal, tVal, rV, nullptr, iF1, iF2);
            for (std::size_t k = 0; k < rV.size(); ++k)
            {
                //  per cent of the measured value: |dT|/T, or |dP|/P --
                //  which under P_bubble the residual already IS
                aadHeldOut   += kindP ? std::fabs(rV[k]) : std::fabs(rV[k]) / tVal[k];
                aadHeldOutK_ += std::fabs(rV[k]);
            }
            aadHeldOut   = 100.0 * aadHeldOut / static_cast<scalar>(rV.size());
            //  THE SAME QUANTITY IN KELVIN, and it is not decoration.  The
            //  per-cent form is what the acceptance band is declared in; the
            //  kelvin form is what a reader can put beside `evaluate` mode's
            //  `aad`, which has always been in kelvin.  Two operations
            //  reporting "AAD" in two units invite exactly the comparison the
            //  units make wrong -- and fitNRTL02 exists to make that
            //  comparison, between a fitted pair and the catalogue pair on the
            //  same held-out file.  Both are printed with their unit, always.
            aadHeldOutK_ /= static_cast<scalar>(rV.size());
            nHeldOut = rV.size(); fitobj::publishBubble(diag_, "heldout", rV); fitalpha::publish(diag_, rV); fitalpha::g_rows = nullptr; for (const auto& ds : lle::vleSets(part.validation(), lleMode)) { sVector xs, ts, ps; for (const auto& pt : EvidencePartition::loadAll(std::vector<EvidenceDataset>{ds}, xNames, yNames, "fitParameters(" + kind + ")", zNames)) { xs.push_back(pt.x); ts.push_back(pt.y); ps.push_back(pt.hasZ() ? pt.z : pExp[0]); } if (xs.empty()) continue; sVector rd; computeResiduals(thV, ps, xs, ts, rd, nullptr, iF1, iF2); fitobj::DatasetError de; de.name = ds.path; de.n = rd.size(); for (const scalar v : rd) { de.mean += std::fabs(v) / static_cast<scalar>(rd.size()); de.max = std::max(de.max, std::fabs(v)); } heldBubble.push_back(de); } appendHeldOutPoints(tables_, thV, fitalpha::cut(pVal, fitalpha::valRows), fitalpha::cut(xVal, fitalpha::valRows), fitalpha::cut(tVal, fitalpha::valRows), iF1, iF2, kindP);
            heldOutXmin = *std::min_element(xVal.begin(), xVal.end());
            heldOutXmax = *std::max_element(xVal.begin(), xVal.end());
        } if (lleVal.active()) { ThermoPackage thL = buildThermo(params); lleHeld = lle::heldOut(thL, lleVal, iF1, iF2, verbosity, partPtr->lleBand()); lle::publishHeldOut(diag_, lleHeld); }
    }

    //  ===================================================================
    //  THE VERDICT IS TAKEN ONCE, HERE, AND EVERY SINK READS THIS ONE WORD.
    //
    //  `CurationDossier::verdictOf` is the one home for the RULE; it was
    //  being CALLED three times, with three separately-assembled argument
    //  lists, for one decision -- the console's, the dossier's and the
    //  promotable record's.  Three sinks that recompute a decision can
    //  disagree the day one argument list drifts, and one of them already
    //  differed in a way nothing would have caught: the console's copy sat
    //  INSIDE `if (verbosity >= 2)`, so at verbosity 0 or 1 the run took the
    //  decision twice instead of three times.  A verdict that depends on how
    //  loudly the run was asked to speak is not a verdict.
    //
    //  It is also what the MACHINE channel was missing.  The verdict reached
    //  the human (console), the work record (dossier) and the promotable
    //  file, and not the result JSON -- so the GUI's own fit panel could not
    //  show it and no golden could pin it.  `validation()` below publishes
    //  exactly this word, plus the band it was judged against.
    publishTwoLiquids(diag_, tables_, kindP, verbosity); const std::string curationVerdict = engaged
        ? lle::verdict(*partPtr, CurationDossier::verdictOf(*partPtr, nHeldOut > 0, aadHeldOut), nHeldOut > 0, lleVal.active(), lleHeld)
        : std::string("notClaimed");

    if (verbosity >= 2)
    {
        std::cout << "\n  FIT QUALITY\n"
                  << "    chi2   " << std::scientific << std::setprecision(5)
                  << chi2 << "   over " << N << " points\n"
                  << "    [IN-SAMPLE]  this is the model reproducing the very"
                     " points it was fitted to.\n";

        if (!engaged)
        {
            std::cout << "\n  HELD-OUT EVIDENCE\n"
                      << "    none declared -- this operation used the legacy"
                         " inline `residual.data ( )` form, which fits every\n"
                         "    point and claims no validation.  Declare"
                         " `evidence ( ... role validation ... )` to make one.\n";
        }
        else
        {
            const EvidencePartition& part = *partPtr;
            std::cout << "\n  HELD-OUT EVIDENCE\n";
            if (nHeldOut == 0)
                std::cout << "    none -- every declared dataset was fitted.\n";
            else
                std::cout << "    dataset(s)  " << heldOutSets << "\n"
                          << "    points      " << nHeldOut << "\n"
                          << "    AAD         " << std::fixed
                          << std::setprecision(4) << aadHeldOut << " %"
                          << "   (" << std::setprecision(4) << aadHeldOutK_
                          << " " << yUnit << ")\n";

            fitobj::printReport(std::cout, objSpec, yUnit, diag_, lleFit.active() ? &lleIn : nullptr, lleVal.active() ? &lleHeld : nullptr, nHeldOut > 0, heldBubble); std::cout << "\n  ACCEPTANCE CRITERION\n";
            if (part.hasAcceptance())
                std::cout << "    maxAAD      " << part.acceptanceMaxAADPct()
                          << " %\n"
                          << "    origin      " << part.acceptanceOrigin()
                          << "\n";
            else
                std::cout << "    none declared BEFORE the fit.\n";

            const std::string& verdict = curationVerdict;   // taken once, above
            std::cout << "\n  VERDICT\n    " << verdict << "\n" << verdictCaveats(thermo);
            if (verdict == "validationRefused")
                std::cout << "    VALIDATION REFUSED: no independent"
                             " experimental evidence remains after fitting.\n"
                             "    The chi2 above is IN-SAMPLE and is not an"
                             " external validation.\n";
            else if (verdict == "heldOutPerformed")
                std::cout << "    Genuinely held-out evidence was tested, but"
                             " no acceptance criterion was declared\n"
                             "    beforehand -- so the residual above is"
                             " reported and NO pass/fail claim is made.\n";
            else if (verdict == "notValidated")
                std::cout << "    The held-out test was performed and the"
                             " declared criterion was MISSED.  This is a\n"
                             "    completed experiment with a negative result"
                             " -- not a refusal to test.\n";
            else if (verdict == "validated")
                std::cout << "    The held-out test was performed and the"
                             " criterion declared before the fit was met.\n";
        }
        std::cout << "\n";
    }

    //  THE CURATION DOSSIER -- the SAME representation the pure-property
    //  fits write, not a second one for phase equilibrium.  Evidence
    //  semantics: it lands in <case>/curation/, which no resolver root
    //  reaches, so nothing here can be read back as runtime data.
    if (engaged)
    {
        const EvidencePartition& part = *partPtr;
        CurationDossier::PropertyRecord rec;
        rec.property   = kindP ? "binaryVLE.P_bubble" : "binaryVLE.T_bubble";
        rec.opName     = dict->lookupWordOrDefault("name", "fitParameters");
        rec.opType     = "fitParameters";
        rec.model      = kindP ? "binary pair, relative bubble-P residual at fixed T"
                               : [&]{ DictPtr e = fitSource->found("equilibrium") ? fitSource->subDict("equilibrium") : nullptr, l = (e && e->found("liquid")) ? e->subDict("liquid") : nullptr, a = (l && l->found("activityModel")) ? l->subDict("activityModel") : nullptr; return (a ? a->lookupWordOrDefault("model", "NRTL") : std::string("NRTL")) + " binary pair, bubble-T residual at fixed P"; }();   // the model the op fits (C294), NRTL as before
        for (const auto& ps : params)
            rec.parameters.push_back({ps.path, ps.value});
        for (std::size_t i = 0; i < params.size(); ++i)   // the fit's own sigma, NaN where it could not be computed (C483)
        {
            const auto it = diag_.find("fit." + std::to_string(i) + ".stderr");
            rec.parameterStdErr.push_back(it != diag_.end() ? it->second
                                                            : std::numeric_limits<scalar>::quiet_NaN());
        }
        rec.engaged     = true;
        rec.fingerprint = part.fingerprint();
        rec.fitSets        = part.fit();
        rec.validationSets = part.validation();
        scalar xlo = 1e30, xhi = -1e30;
        for (scalar x : xExp) { xlo = std::min(xlo, x); xhi = std::max(xhi, x); }
        rec.fitMin = xlo; rec.fitMax = xhi; rec.domainUnit = "x1";
        rec.nFit   = xExp.size();
        rec.heldOut = nHeldOut > 0;
        if (rec.heldOut)
        {
            rec.nValidation   = nHeldOut;
            rec.aadHeldOutPct = aadHeldOut;
            rec.rmsUnit       = yUnit;
            //  The held-out DOMAIN, not left at its 0.0 default: a dossier
            //  reporting `validation { min 0; max 0; }` states that three
            //  points were tested at a composition none of them has.
            rec.valMin = heldOutXmin;
            rec.valMax = heldOutXmax;
        }
        rec.hasAcceptance   = part.hasAcceptance();
        rec.acceptMaxAADPct = part.acceptanceMaxAADPct();
        rec.acceptOrigin    = part.acceptanceOrigin();
        rec.verdict = curationVerdict;                     // taken once, above
        if (part.validationRefused())
            rec.refusal = "No independent experimental evidence remains after fitting.";
        CurationDossier::instance().add(
            dict->subDict("residual")->found("components")
                ? dict->subDict("residual")->lookupWordList("components")[0]
                : std::string("binaryPair"),
            std::move(rec));
    }

    //  ===================================================================
    //  THE PROMOTABLE RECORD, ON THE FIVE AXES (2026-09-03).
    //
    //  This file is what a student MOVES into `constant/parameters/<model>/`
    //  and then simulates with, so it outlives every console line that
    //  qualified it.  Until today it carried a `provenance {}` block holding
    //  the ORIGIN word (`source fitted;`), the METHOD (`algorithm`), and the
    //  fit statistics -- three axes in the slot whose one job is to say WHERE
    //  THE DATA CAME FROM, and it named no dataset, no DOI, and no verdict.
    //  The run had all four: it printed the evidence, the held-out AAD, the
    //  acceptance band declared before the fit, and the verdict, and then
    //  wrote a file that mentioned none of them.
    //
    //  The axes are docs/design/provenance-semantics-five-axes.md:
    //    origin      HOW the number was produced          -> `fitted`
    //    provenance  WHERE the evidence came from         -> the datasets
    //    method      WHICH operation, which revision      -> LM, this op
    //    validation  what MATURITY it has                 -> the verdict
    //
    //  THE FILE LAYOUT FOLLOWS THE CURATED CORPUS, NOT A NEW ONE.  `origin`,
    //  `method` and `methodVersion` are keys INSIDE `provenance {}` -- that is
    //  where `data/standards/parameters/NRTL/*.dat` carry them, and where
    //  `thermo/PairAudit.H` (the ONE parser every family loader shares) reads
    //  them.  A proposal written in a shape its own reader cannot see would be
    //  the writer/reader split in another register: `origin` one level out
    //  resolves to `unattributed` at run time, silently.  Only `validation {}`
    //  is new, because the corpus has no home for a held-out verdict yet.
    //  ===================================================================
    if (proposal.ready)
    {
        std::ofstream f(proposal.outPath);
        if (f)
        {
            const std::string& verdict = curationVerdict;  // taken once, above

            f << "/*---------------------------------------------------------------------------*\\\n"
              << "  fitParameters proposal -- pair " << proposal.pairName
              << " -- model " << proposal.model << "\n"
              << "  generated " << isoDateUtc() << " by choupoProps fitParameters\n"
              << "\n"
              << "  VERDICT: " << verdict << "\n";
            //  THE VERDICT IS SPELT OUT IN THE HEADER, not left as a word.
            //  The header is what a reader sees before running `mv`, and
            //  `notClaimed` and `validated` differ by everything.
            if (verdict == "validated")
                f << "  The fitted pair reproduced held-out evidence within an acceptance band\n"
                     "  declared BEFORE the fit.  See the validation block below.\n";
            else if (verdict == "notValidated")
                f << "  !! The held-out test was PERFORMED and the declared criterion was MISSED.\n"
                     "  !! This is a completed experiment with a negative result.  Promoting these\n"
                     "  !! parameters ships a pair known not to meet its own acceptance band.\n";
            else if (verdict == "heldOutPerformed")
                f << "  Held-out evidence was tested and its residual is recorded below, but NO\n"
                     "  acceptance criterion was declared beforehand -- so no pass/fail is claimed.\n";
            else if (verdict == "validationRefused")
                f << "  !! VALIDATION REFUSED: no independent experimental evidence remains after\n"
                     "  !! fitting.  The chi2 below is IN-SAMPLE and is not an external validation.\n";
            else
                f << "  !! NO VALIDATION CLAIM: this fit used the legacy single-`dataset` form, which\n"
                     "  !! fits every point and withholds none.  The chi2 below is IN-SAMPLE.\n"
                     "  !! Declare `evidence ( ... role validation ... )` to make a held-out claim.\n";
            if (!proposal.identifiable)
                f << "\n  !! WARNING: these parameters are NOT individually identifiable";
            if (!proposal.identifiable && proposal.corrComputed)
                f << "\n  !! (max|correlation| = " << std::fixed << std::setprecision(3)
                  << proposal.maxAbsCorr << ").  The fit reproduces the data, but the individual\n"
                     "  !! a/b values are not uniquely determined -- promote with care, or add data\n"
                     "  !! at another pressure to separate a from b/T.\n";
            else if (!proposal.identifiable)
                f << " (correlation matrix not computed).\n";
            f << "\n  Promote by:\n"
              << "      mv " << proposal.outPath << "  constant/parameters/"
              << proposal.model << "/" << proposal.pairName << ".dat\n"
              << "\\*---------------------------------------------------------------------------*/\n\n";
            if (proposal.eosPair)
                //  THE CUBIC's PAIR RECORD, in the shape the phi-phi builder
                //  reads (`recordType eosBinaryInteraction; i; j; kij; eos;`,
                //  data/standards/parameters/SRK/N2-CH4.dat is the model) --
                //  the provenance and validation blocks below are the same
                //  five axes the activity record carries.
                f << "recordType  eosBinaryInteraction;\n"
                  << "schemaVersion 1;\n"
                  << "i           " << proposal.ci << ";\n"
                  << "j           " << proposal.cj << ";\n"
                  << std::fixed << std::setprecision(8)
                  << "kij         " << proposal.kij << ";\n"
                  << "eos         " << proposal.model << ";\n\n";
            else
                f << "components  ( " << proposal.ci << "  " << proposal.cj << " );\n"
                  << "model       " << proposal.model << ";\n\n"
                  << "parameters\n{\n"
                  << "    i           " << proposal.ci << ";\n"
                  << "    j           " << proposal.cj << ";\n"
                  << std::fixed << std::setprecision(8)
                  //  THE RECORD CARRIES THE KEYS OF ITS OWN MODEL (A3, C226).
                  //  This block wrote NRTL's five keys for every model: a
                  //  Wilson fit published its A_ij/A_ji nowhere (the record
                  //  read a_ij = 0, b_ij = 0 -- the ideal pair) and a UNIQUAC
                  //  one carried an `alpha` no UNIQUAC reads.
                  << (proposal.model == "Wilson"
                        ? "    A_ij        " + lle::fmt8(proposal.A_ij) + ";   // J/mol\n"
                          "    A_ji        " + lle::fmt8(proposal.A_ji) + ";   // J/mol\n"
                        : proposal.model == "UNIQUAC"
                        ? "    a_ij        " + lle::fmt8(proposal.a_ij) + ";\n"
                          "    b_ij        " + lle::fmt8(proposal.b_ij) + ";\n"
                          "    c_ij        " + lle::fmt8(proposal.c_ij) + ";\n"
                          "    a_ji        " + lle::fmt8(proposal.a_ji) + ";\n"
                          "    b_ji        " + lle::fmt8(proposal.b_ji) + ";\n"
                          "    c_ji        " + lle::fmt8(proposal.c_ji) + ";\n"
                        : "    a_ij        " + lle::fmt8(proposal.a_ij) + ";\n"
                          "    b_ij        " + lle::fmt8(proposal.b_ij) + ";\n"
                          "    a_ji        " + lle::fmt8(proposal.a_ji) + ";\n"
                          "    b_ji        " + lle::fmt8(proposal.b_ji) + ";\n"
                          "    alpha       " + lle::fmt8(proposal.alpha) + ";\n")
                  << "}\n\n";
            f << std::fixed << std::setprecision(8)
              << "provenance\n{\n"
              //  AXIS 1 -- HOW.  One typed word, and it is `fitted` whatever
              //  the verdict: a fit that missed its band is still a fit.
              //  It replaces `source fitted;`, which put the origin word in
              //  the slot that says where the DATA came from -- and which
              //  PairAudit then read as a legacy source word, raising a
              //  deprecation advisory on every promoted proposal.
              << "    origin        fitted;\n"
              //  AXIS 3 -- WHICH OPERATION, and which revision of it.
              << "    method        \"fitParameters(" << kind
              << "), Levenberg-Marquardt\";\n"
              << "    methodVersion \"choupoProps " << CHOUPO_VERSION << "\";\n"
              << "    fitDate       \"" << isoDateUtc() << "\";\n\n"
              //  AXIS 2 -- WHERE THE EVIDENCE CAME FROM.  The axis's one job,
              //  and the one the record used to leave empty.
              ;
            if (engaged)
            {
                const EvidencePartition& part = *partPtr;
                f << "    evidence\n    (\n";
                CurationDossier::writeEvidenceSets(f, "fit", part.fit(), "        ");
                CurationDossier::writeEvidenceSets(f, "validation", part.validation(), "        ");
                f << "    );\n"
                  << "    fingerprint \"" << part.fingerprint()
                  << "\";   // of the declaration, frozen before the fit\n";
            }
            else
                f << "    evidence    undeclared;   // legacy single-`dataset` form: the op\n"
                     "                             // named one file, fitted every point in it,\n"
                     "                             // and froze no fit/validation partition\n";
            //  THE OPERATION'S OWN OUTCOME, in the same block and the same
            //  keys the curated records use (`chi2`, `nDataPoints`).  It is
            //  IN-SAMPLE and labelled so: the held-out claim is `validation`.
            f << "\n    //  IN-SAMPLE: the model reproducing the very points it was\n"
                 "    //  fitted to.  It is NOT a validation; see the block below.\n"
              << "    weighting     " << (wPtr ? "uncertainty" : "equal") << ";"
              << (alphaPlan.active ? "   // chi2 is sum w ((model - exp)/exp)^2 over the pressure rows and the alpha rows, weights declared in residual.weights\n" : kindP ? "   // chi2 is sum ((P_model - P_exp)/P_exp)^2, dimensionless\n"
                 : wPtr ? "   // chi2 is sum ((T_model - T_exp)/U)^2, dimensionless\n"
                        : "   // chi2 is sum (T_model - T_exp)^2, K^2\n")
              << "    chi2          " << std::setprecision(8) << proposal.chi2 << ";\n"
              << (kindP ? "    rms_rel       " : "    rms_K         ") << proposal.rmsK << ";\n"
              << "    nDataPoints   " << proposal.nFit << ";\n"
              << "    identifiable  " << (proposal.identifiable ? "true" : "false") << ";\n";
            if (proposal.corrComputed)
                f << "    maxAbsCorr    " << proposal.maxAbsCorr << ";\n";
            else
                f << "    maxAbsCorr    undeclared;   // J^T J singular -- not computed\n";
            //  THE DOMAIN THE FIT EVIDENCE SPANS (2026-09-28), written as the
            //  `validity {}` block PairAudit reads -- a pair record that does
            //  not say over which temperatures and pressures it was regressed
            //  invites use anywhere.  The FIT set only: that is what the
            //  coefficients were adjusted to; the held-out domain is under
            //  `validation`.
            //  Under P_bubble the roles are swapped: the FIXED coordinate
            //  (pExp, pLo..pHi) is T and the MEASURED one (tExp) is P.
            const sVector& tSpan = kindP ? pExp : tExp;
            const scalar   pMin  = kindP ? *std::min_element(tExp.begin(), tExp.end()) : pLo;
            const scalar   pMax  = kindP ? *std::max_element(tExp.begin(), tExp.end()) : pHi;
            if (!tExp.empty())
                f << "\n    validity\n    {\n"
                  << std::setprecision(2)
                  << "        temperature { min " << *std::min_element(tSpan.begin(), tSpan.end())
                  << " K; max " << *std::max_element(tSpan.begin(), tSpan.end()) << " K; }\n"
                  << std::setprecision(0)
                  << "        pressure    { min " << pMin << " Pa; max " << pMax << " Pa; }\n"
                  << "        note        \"the span of the FIT evidence; outside it"
                     " the pair is an extrapolation\";\n"
                  << "    }\n"
                  << std::setprecision(8);
            f << "}\n\n"
              //  AXIS 4 -- MATURITY.  The verdict and the numbers behind it.
              //  The one block with no home in the corpus yet, because until
              //  today no promotable record could state a held-out result.
              << "validation\n{\n"
              << "    verdict     " << verdict << ";\n";
            if (engaged && nHeldOut > 0)
                f << "\n    heldOut\n    {\n"
                  << "        points      " << nHeldOut << ";\n"
                  << "        aad_pct     " << std::setprecision(6) << aadHeldOut << ";\n"
                  << (kindP ? "        aad_rel     " : "        aad_K       ")
                  << std::setprecision(6) << aadHeldOutK_ << ";\n"
                  << "        domain_x1   ( " << heldOutXmin << " " << heldOutXmax << " );\n"
                  << "    }\n";
            else if (engaged && lleHeld.ties > 0)
                f << "\n    heldOut     none;   // no bubble temperature was held out; the held-out tie lines are under `gap`\n";
            else if (engaged)
                f << "\n    heldOut     none;   // every declared dataset carried `role fit`\n";
            if (engaged && partPtr->hasAcceptance())
                f << "\n    acceptance\n    {\n"
                  << "        maxAAD      " << std::setprecision(6)
                  << partPtr->acceptanceMaxAADPct() << ";   // per cent\n"
                  //  THE BAND's own origin -- where the LIMIT came from, not
                  //  where the parameters came from.  Same key, different
                  //  subject, and it is spelt out because one file now
                  //  carries both.
                  << "        origin      \"" << partPtr->acceptanceOrigin() << "\";\n"
                  << (partPtr->hasLleBand() ? "        maxLLE      " + std::to_string(partPtr->lleBand()) + ";   // mole fraction, the binodal band\n" : std::string())
                  << "    }\n";
            else if (engaged)
                f << "\n    acceptance  none;   // no band was declared before the fit, so no\n"
                     "                        // pass/fail may be read out of the residual above\n";
            if (engaged) f << lle::recordBlock(*partPtr, lleFit, lleIn, lleHeld.ties > 0 ? &lleHeld : nullptr, engaged ? partPtr->lleBand() : 0.0);
            f << "}\n";

            if (verbosity >= 2)
                std::cout << "  proposal written to: " << proposal.outPath
                          << "  (verdict " << verdict
                          << (proposal.identifiable ? "" : ", NOT individually identifiable")
                          << " -- see header)\n\n";
        }
        else if (verbosity >= 1)
            std::cerr << "  fitParameters: could not write proposal "
                      << proposal.outPath << "\n";
    }

    diag_["n_data"]    = static_cast<scalar>(N);
    diag_["n_params"]  = static_cast<scalar>(P);
    diag_["iter"]      = static_cast<scalar>(iter);
    diag_["chi2"]      = chi2;
    diag_["chi2_in_sample"] = chi2;   // the same number, named for what it is
    diag_["n_heldout"] = static_cast<scalar>(nHeldOut);
    if (nHeldOut > 0) diag_["aad_heldout_pct"] = aadHeldOut;
    if (nHeldOut > 0 && !kindP) diag_["aad_heldout_K"] = aadHeldOutK_;
    if (nHeldOut > 0 &&  kindP) diag_["aad_heldout_rel"] = aadHeldOutK_;
    diag_["converged"] = converged ? 1.0 : 0.0;
    for (const auto& ps : params)
        diag_[ps.path] = ps.value;

    //  ---- THE CURATION AXIS reaches the machine channel ------------------
    //  The verdict, and the two facts a reader needs to judge it WITH: the
    //  band declared before the fit, and where that band came from.  A
    //  verdict published without its criterion is a badge; this project's
    //  whole posture on fitting is "see, then decide", and the criterion is
    //  half of what there is to see.
    //
    //  ALWAYS present, including `notClaimed` -- an op that ran and claims
    //  nothing must say so, because an ABSENT key reads as "the block did not
    //  run" and those are different states (core/AdvisorySummary.H makes the
    //  same distinction for caveats).
    curation_["verdict"] = curationVerdict;
    if (engaged)
    {
        curation_["partitionFingerprint"] = partPtr->fingerprint();
        if (partPtr->hasAcceptance())
        {
            std::ostringstream b;
            b << partPtr->acceptanceMaxAADPct();
            curation_["acceptanceMaxAADPct"] = b.str();
            curation_["acceptanceOrigin"]    = partPtr->acceptanceOrigin();
            curation_["acceptanceUnit"]      = partPtr->acceptanceUnit();   // the band's own word (C172)
        }
        else
            //  NAMED, not omitted: "nobody said what would count as passing"
            //  is a finding about the CASE, and the verdict above is
            //  `heldOutPerformed` precisely because of it.
            curation_["acceptanceMaxAADPct"] = "none declared before the fit";
    }
    else
        curation_["evidence"] = "legacy inline residual.data ( ) -- every point"
                           " fitted, no validation claimed";

    return converged ? 0 : 1;
}

// ===========================================================================
//  residual.kind == isotherm  (A1b --- adsorption contract sections 2/5)
//
//  Self-contained van't Hoff Langmuir regression: analytic Jacobian LM in
//  TRANSFORMED space (theta = ln q_max, ln b_ref, dH_ads natural) --- positive
//  parameters are positive by construction, never clamped.  Identifiability
//  is structural: single-T data refuses dH_ads; Henry-regime data reports
//  only the product q_max*b; the SVD condition number of the relative-scaled
//  Jacobian flags any other rank deficiency.
// ===========================================================================

namespace {

struct IsoPoint { scalar T, p, q, sigma; };   // K, Pa, mol/kg, mol/kg

// Fit modes.  LANG_SINGLE_T anchors b at T_data (tRefEff = T_data, no dH);
// the HENRY modes fit the linear surface q = H(T) p when the data cannot
// separate q_max from b (max b p < 0.05).
enum class IsoMode { LangFull, LangSingleT, HenryMulti, HenrySingle };

std::size_t isoNParams(IsoMode m)
{
    switch (m)
    {
        case IsoMode::LangFull:    return 3;
        case IsoMode::LangSingleT: return 2;
        case IsoMode::HenryMulti:  return 2;
        default:                   return 1;
    }
}

// Residuals + analytic Jacobian in theta-space.  Langmuir:
//   b = e^{th1} exp(-dH/R (1/T - 1/tRef)),  s = b p,  q = e^{th0} s/(1+s)
//   dq/d(ln qm) = q;  dq/d(ln b) = q/(1+s);  dq/d(dH) = q/(1+s) * (-(1/T-1/tRef)/R)
// Henry:  q = e^{th0} exp(-dH/R (1/T-1/tRef)) p;  dq/d(ln H) = q;
//   dq/d(dH) = q * (-(1/T-1/tRef)/R).
scalar isoResiduals(IsoMode mode, const sVector& th, scalar tRef,
                    const std::vector<IsoPoint>& data,
                    sVector& r, std::vector<sVector>* J)
{
    const std::size_t n = data.size();
    const std::size_t P = isoNParams(mode);
    r.assign(n, 0.0);
    if (J) J->assign(n, sVector(P, 0.0));
    scalar chi2 = 0.0;

    for (std::size_t k = 0; k < n; ++k)
    {
        const IsoPoint& d = data[k];
        const scalar vh = (1.0 / d.T - 1.0 / tRef);   // van't Hoff abscissa

        scalar q = 0.0;
        if (mode == IsoMode::LangFull || mode == IsoMode::LangSingleT)
        {
            const scalar qm = std::exp(th[0]);
            const scalar dH = (mode == IsoMode::LangFull) ? th[2] : 0.0;
            const scalar b  = std::exp(th[1]) * std::exp(-dH / constant::R * vh);
            const scalar s  = b * d.p;
            q = qm * s / (1.0 + s);
            if (J)
            {
                (*J)[k][0] = q / d.sigma;
                (*J)[k][1] = q / (1.0 + s) / d.sigma;
                if (mode == IsoMode::LangFull)
                    (*J)[k][2] = q / (1.0 + s) * (-vh / constant::R) / d.sigma;
            }
        }
        else
        {
            const scalar dH = (mode == IsoMode::HenryMulti) ? th[1] : 0.0;
            const scalar H  = std::exp(th[0]) * std::exp(-dH / constant::R * vh);
            q = H * d.p;
            if (J)
            {
                (*J)[k][0] = q / d.sigma;
                if (mode == IsoMode::HenryMulti)
                    (*J)[k][1] = q * (-vh / constant::R) / d.sigma;
            }
        }

        r[k] = (q - d.q) / d.sigma;
        chi2 += r[k] * r[k];
    }
    return chi2;
}

// THE FIT'S POINTS, as a published table (DEV.md 4c C149): the dataset and
// the fitted surface at each point -- the model value is q + r sigma, the
// residual's own definition read backwards, so nothing is evaluated twice.
PublishedTable isoFitPoints(IsoMode mode, const sVector& th, scalar tRef,
                            const std::vector<IsoPoint>& data)
{
    sVector r;
    isoResiduals(mode, th, tRef, data, r, nullptr);
    PublishedTable tab;
    tab.name = "fitPoints";
    tab.description = "one row per isotherm datum: the measured loading and the fitted one";
    tab.columns = { {"point", "-"}, {"p_Pa", "Pa"}, {"T_K", "K"}, {"measured", "mol/kg"},
                    {"model", "mol/kg"}, {"residual", "mol/kg"}, {"sigma", "mol/kg"} };
    for (std::size_t k = 0; k < data.size(); ++k)
    {
        const scalar qm = data[k].q + r[k] * data[k].sigma;
        tab.rows.push_back({ static_cast<scalar>(k + 1), data[k].p, data[k].T, data[k].q,
                             qm, qm - data[k].q, data[k].sigma });
    }
    return tab;
}

// Per-component step caps: a trust-region safeguard against an early wild
// step, NOT a bound on the parameter (nothing is clamped at the optimum).
// ln-space columns cap at 5 (a factor e^5 per step); the NATURAL dH_ads
// column caps at 2e4 J/mol per step --- capping it at 5 would crawl at
// 5 J/mol per iteration (the classic scale trap).
sVector isoStepCaps(IsoMode m)
{
    switch (m)
    {
        case IsoMode::LangFull:   return { 5.0, 5.0, 2.0e4 };
        case IsoMode::LangSingleT:return { 5.0, 5.0 };
        case IsoMode::HenryMulti: return { 5.0, 2.0e4 };
        default:                  return { 5.0 };
    }
}

// LM driver in theta-space.
struct IsoFitResult
{
    sVector th;
    scalar  chi2 = 0.0;
    int     iter = 0;
    bool    converged = false;
};

IsoFitResult isoLm(IsoMode mode, sVector th0, scalar tRef,
                   const std::vector<IsoPoint>& data,
                   int maxIter, scalar tol, scalar lambda0, int verbosity)
{
    IsoFitResult out;
    out.th = std::move(th0);
    sVector r;
    out.chi2 = isoResiduals(mode, out.th, tRef, data, r, nullptr);
    scalar lambda = lambda0;
    const sVector caps = isoStepCaps(mode);

    for (out.iter = 1; out.iter <= maxIter; ++out.iter)
    {
        std::vector<sVector> J;
        isoResiduals(mode, out.th, tRef, data, r, &J);

        sVector dth;
        try { dth = solveDamped(J, r, lambda); }
        catch (...) { lambda *= 10.0; continue; }
        for (std::size_t j = 0; j < dth.size(); ++j)
            dth[j] = std::clamp(dth[j], -caps[j], caps[j]);

        sVector trial = out.th;
        for (std::size_t j = 0; j < trial.size(); ++j) trial[j] += dth[j];
        sVector rT;
        const scalar chi2T = isoResiduals(mode, trial, tRef, data, rT, nullptr);

        if (chi2T < out.chi2)
        {
            const scalar rel = std::abs(out.chi2 - chi2T)
                             / std::max(out.chi2, 1.0e-30);
            scalar stepInf = 0.0;
            for (scalar d : dth) stepInf = std::max(stepInf, std::abs(d));
            out.th = trial;
            out.chi2 = chi2T;
            lambda *= 0.7;
            if (verbosity >= 4)
                std::cout << "    [isoLm] iter " << out.iter << "  chi2 "
                          << std::scientific << std::setprecision(5)
                          << out.chi2 << "  lambda " << lambda << "\n";
            if (rel < tol || out.chi2 < 1.0e-28 || stepInf < 1.0e-13)
            { out.converged = true; break; }
        }
        else
        {
            lambda *= 2.5;
            if (lambda > 1.0e12)
                throw std::runtime_error("fitParameters(isotherm): lambda "
                    "diverged --- bad initial guess or a surface the data "
                    "cannot constrain (check the dataset and the initials)");
        }
    }
    return out;
}

// Eigenvalues (ascending) of a small symmetric matrix by cyclic Jacobi;
// optional eigenvectors as COLUMNS of V.  P <= 3 here --- exact enough.
sVector jacobiEig(std::vector<sVector> A, std::vector<sVector>* V)
{
    const std::size_t P = A.size();
    std::vector<sVector> Vloc(P, sVector(P, 0.0));
    for (std::size_t i = 0; i < P; ++i) Vloc[i][i] = 1.0;

    for (int sweep = 0; sweep < 100; ++sweep)
    {
        scalar off = 0.0;
        for (std::size_t i = 0; i < P; ++i)
            for (std::size_t j = i + 1; j < P; ++j)
                off += A[i][j] * A[i][j];
        if (off < 1.0e-300) break;

        for (std::size_t pi = 0; pi < P; ++pi)
            for (std::size_t qi = pi + 1; qi < P; ++qi)
            {
                if (std::abs(A[pi][qi]) < 1.0e-300) continue;
                const scalar theta = (A[qi][qi] - A[pi][pi])
                                   / (2.0 * A[pi][qi]);
                const scalar t = (theta >= 0.0 ? 1.0 : -1.0)
                    / (std::abs(theta) + std::sqrt(theta * theta + 1.0));
                const scalar c = 1.0 / std::sqrt(t * t + 1.0);
                const scalar s = t * c;
                for (std::size_t k = 0; k < P; ++k)
                {
                    const scalar akp = A[k][pi], akq = A[k][qi];
                    A[k][pi] = c * akp - s * akq;
                    A[k][qi] = s * akp + c * akq;
                }
                for (std::size_t k = 0; k < P; ++k)
                {
                    const scalar apk = A[pi][k], aqk = A[qi][k];
                    A[pi][k] = c * apk - s * aqk;
                    A[qi][k] = s * apk + c * aqk;
                }
                for (std::size_t k = 0; k < P; ++k)
                {
                    const scalar vkp = Vloc[k][pi], vkq = Vloc[k][qi];
                    Vloc[k][pi] = c * vkp - s * vkq;
                    Vloc[k][qi] = s * vkp + c * vkq;
                }
            }
    }

    sVector ev(P);
    for (std::size_t i = 0; i < P; ++i) ev[i] = A[i][i];
    // sort ascending, permuting V's columns alongside
    std::vector<std::size_t> idx(P);
    for (std::size_t i = 0; i < P; ++i) idx[i] = i;
    std::sort(idx.begin(), idx.end(),
              [&](std::size_t a, std::size_t b){ return ev[a] < ev[b]; });
    sVector evs(P);
    std::vector<sVector> Vs(P, sVector(P, 0.0));
    for (std::size_t i = 0; i < P; ++i)
    {
        evs[i] = ev[idx[i]];
        for (std::size_t k = 0; k < P; ++k) Vs[k][i] = Vloc[k][idx[i]];
    }
    if (V) *V = Vs;
    return evs;
}

// Read the (T, p, q [, sigma]) dataset: a self-describing columns file (each
// column DECLARES its unit; converted to canonical SI here, at the data
// boundary), or inline flat (T p q) triples already in SI.
std::vector<IsoPoint> readIsoData(const DictPtr& resDict, bool& haveSigma,
                                  std::string& citation)
{
    std::vector<IsoPoint> data;
    haveSigma = false;

    if (resDict->found("dataset"))
    {
        const std::string path = resDict->lookupWord("dataset");
        auto ds = Dictionary::fromFile(path);   // relative to the case dir
        if (!ds->found("columns"))
            throw std::runtime_error("fitParameters(isotherm): dataset '"
                + path + "' must be self-describing (columns ( { name ...; "
                "unit ...; } ... ) + data ( ... )) --- units are declared, "
                "never guessed");
        auto cols = ds->lookupDictList("columns");
        auto grid = ds->lookupList("data");
        const std::size_t nc = cols.size();
        if (nc < 3 || grid.empty() || grid.size() % nc != 0)
            throw std::runtime_error("fitParameters(isotherm): dataset '"
                + path + "': need >= 3 columns (T, p, q [, sigma]) and a "
                "data grid divisible by the column count");

        int iT = -1, iP = -1, iQ = -1, iS = -1;
        std::vector<std::string> cunit(nc);
        for (std::size_t j = 0; j < nc; ++j)
        {
            const std::string nm = cols[j]->lookupWord("name");
            cunit[j] = cols[j]->lookupWord("unit");
            if      (nm == "T")                       iT = static_cast<int>(j);
            else if (nm == "p")                       iP = static_cast<int>(j);
            else if (nm == "q")                       iQ = static_cast<int>(j);
            else if (nm == "sigma" || nm == "weight") iS = static_cast<int>(j);
        }
        if (iT < 0 || iP < 0 || iQ < 0)
            throw std::runtime_error("fitParameters(isotherm): dataset '"
                + path + "' must name columns T, p and q");
        haveSigma = (iS >= 0);

        auto convT = [&](scalar v) -> scalar
        {
            const std::string& u = cunit[static_cast<std::size_t>(iT)];
            if (u == "K") return v;
            auto sp = units::lookupUnit(u);
            if (sp && sp->affine) return units::affineToK(v, u);
            throw std::runtime_error("fitParameters(isotherm): T column unit '"
                + u + "' not a temperature");
        };
        auto convP = [&](scalar v) -> scalar
        {
            const std::string& u = cunit[static_cast<std::size_t>(iP)];
            if (u == "Pa") return v;
            auto sp = units::lookupUnit(u);
            if (sp && !sp->affine) return v * sp->factor;
            throw std::runtime_error("fitParameters(isotherm): p column unit '"
                + u + "' not a pressure");
        };
        auto convQ = [&](scalar v, int col) -> scalar
        {
            const std::string& u = cunit[static_cast<std::size_t>(col)];
            if (u == "mol/kg" || u == "mmol/g") return v;   // numerically equal
            throw std::runtime_error("fitParameters(isotherm): loading unit '"
                + u + "' not implemented --- declare mol/kg (canonical) or "
                "mmol/g (numerically identical); other bases are a curation-"
                "time conversion, recorded in the dataset header");
        };

        const std::size_t rows = grid.size() / nc;
        data.reserve(rows);
        for (std::size_t rrow = 0; rrow < rows; ++rrow)
        {
            IsoPoint d;
            d.T = convT(grid[rrow * nc + static_cast<std::size_t>(iT)]);
            d.p = convP(grid[rrow * nc + static_cast<std::size_t>(iP)]);
            d.q = convQ(grid[rrow * nc + static_cast<std::size_t>(iQ)], iQ);
            d.sigma = haveSigma
                ? convQ(grid[rrow * nc + static_cast<std::size_t>(iS)], iS)
                : 1.0;
            data.push_back(d);
        }

        if (ds->found("provenance"))
        {
            auto pv = ds->subDict("provenance");
            citation = pv->lookupWordOrDefault("citation", "");
            if (citation.empty())
                citation = pv->lookupWordOrDefault("source", "");
        }
        if (citation.empty()) citation = "dataset " + path + " (uncited)";
    }
    else
    {
        auto flat = resDict->lookupList("data");
        if (flat.empty() || flat.size() % 3 != 0)
            throw std::runtime_error("fitParameters(isotherm): inline "
                "residual.data must be flat (T p q) triples in canonical SI "
                "(K, Pa, mol/kg) --- or point `dataset` at a columns file");
        for (std::size_t k = 0; k + 2 < flat.size(); k += 3)
            data.push_back({ flat[k], flat[k + 1], flat[k + 2], 1.0 });
        citation = "inline residual.data (synthetic / case-local)";
    }

    for (const auto& d : data)
        if (d.T <= 0.0 || d.p <= 0.0 || d.q < 0.0 || d.sigma <= 0.0)
            throw std::runtime_error("fitParameters(isotherm): every data row "
                "needs T > 0 K, p > 0 Pa, q >= 0 mol/kg (and sigma > 0) --- "
                "drop the trivial (0,0) anchor rows, the model satisfies "
                "them identically");
    return data;
}

} // anonymous namespace

//  The small dense algebra of the fits, exported for the membrane residual
//  (FitParametersMembrane.cpp) so it is not a second copy (FitAlgebra.H).
namespace fitAlgebra {
std::vector<sVector> invertGaussJordan(const std::vector<sVector>& A, bool& ok,
                                       scalar& condEstimate)
{ return ::Choupo::invertGaussJordan(A, ok, condEstimate); }
scalar tCrit95(int dof) { return ::Choupo::tCrit95(dof); }
sVector solveDamped(const std::vector<sVector>& J, const sVector& r, scalar lambda)
{ return ::Choupo::solveDamped(J, r, lambda); }
sVector jacobiEig(const std::vector<sVector>& A, std::vector<sVector>* V)
{ return ::Choupo::jacobiEig(A, V); }
} // namespace fitAlgebra

int FitParameters::runIsothermFit(const DictPtr& dict, int verbosity)
{
    diag_.clear();

    auto resDict = dict->subDict("residual");
    const std::string model = resDict->lookupWordOrDefault("model", "langmuir");
    if (model != "langmuir")
        throw std::runtime_error("fitParameters(isotherm): only model "
            "`langmuir` (van't Hoff) is implemented (got '" + model + "')");
    const std::string adsName = resDict->lookupWord("adsorbent");
    const std::string species = resDict->lookupWord("adsorbate");
    const scalar tRef = resDict->lookupScalar("tRef");        // K, mandatory
    if (tRef <= 0.0)
        throw std::runtime_error("fitParameters(isotherm): tRef must be a "
            "positive absolute temperature [K] --- the van't Hoff anchor is "
            "declared, never an implicit 298");

    // ---- data + weighting -------------------------------------------------
    bool haveSigma = false;
    std::string citation;
    std::vector<IsoPoint> data = readIsoData(resDict, haveSigma, citation);
    const std::size_t n = data.size();

    const std::string weighting =
        resDict->lookupWordOrDefault("weighting",
                                     haveSigma ? "sigma" : "absolute");
    std::string sigmaNote;
    if (weighting == "relative")
    {
        if (haveSigma)
            throw std::runtime_error("fitParameters(isotherm): `weighting "
                "relative;` clashes with the dataset's sigma column --- "
                "declare ONE weighting, not two");
        const scalar floor = resDict->lookupScalar("floor");  // mol/kg, mandatory
        if (floor <= 0.0)
            throw std::runtime_error("fitParameters(isotherm): relative "
                "weighting needs a declared positive `floor` [mol/kg]");
        for (auto& d : data) d.sigma = std::max(d.q, floor);
        std::ostringstream os;
        os << "relative residuals: sigma_j = max(q_j, " << floor << " mol/kg)";
        sigmaNote = os.str();
    }
    else if (weighting == "sigma")
    {
        if (!haveSigma)
            throw std::runtime_error("fitParameters(isotherm): `weighting "
                "sigma;` but the dataset carries no sigma column");
        sigmaNote = "per-point sigma column from the dataset [mol/kg]";
    }
    else if (weighting == "absolute")
    {
        if (haveSigma)
            throw std::runtime_error("fitParameters(isotherm): the dataset "
                "carries a sigma column but the op declares `weighting "
                "absolute;` --- remove the declaration (the column wins by "
                "default) or drop the column; a silent tie-break is a lie");
        sigmaNote = "UNWEIGHTED absolute-q residuals (sigma = 1 mol/kg; no "
                    "sigma column, none declared)";
    }
    else
        throw std::runtime_error("fitParameters(isotherm): weighting must be "
            "absolute | relative (or a dataset sigma column); got '"
            + weighting + "'");

    // ---- parameters: the declared trio, positives fitted in ln-space ------
    if (!dict->hasDictList("parameters"))
        throw std::runtime_error("fitParameters(isotherm): declare the "
            "parameter trio q_max / b_ref / dH_ads with initials");
    scalar qm0 = 0.0, b0 = 0.0, dH0 = 0.0;
    bool haveQm = false, haveB = false, haveDH = false;
    // Optional DECLARED domain per parameter (forum #119 P2): checked at the
    // OPTIMUM as a verdict, never a clamp inside the iteration -- positivity
    // still comes from the ln-space transformation.  An optimum outside its
    // declared domain refuses the proposal BY NAME (active-bound diagnostic).
    std::map<std::string, std::pair<scalar, scalar>> declaredBounds;
    for (const auto& p : dict->lookupDictList("parameters"))
    {
        const std::string nm = p->lookupWord("name");
        const scalar v = p->lookupScalar("initial");
        if      (nm == "q_max")  { qm0 = v; haveQm = true; }
        else if (nm == "b_ref")  { b0  = v; haveB  = true; }
        else if (nm == "dH_ads") { dH0 = v; haveDH = true; }
        else
            throw std::runtime_error("fitParameters(isotherm): unknown "
                "parameter '" + nm + "' (the langmuir surface has q_max "
                "[mol/kg], b_ref [1/Pa] and dH_ads [J/mol])");
        if (p->found("min") || p->found("max"))
        {
            const scalar lo = p->found("min")
                ? p->lookupScalar("min")
                : -std::numeric_limits<scalar>::infinity();
            const scalar hi = p->found("max")
                ? p->lookupScalar("max")
                :  std::numeric_limits<scalar>::infinity();
            if (!(lo < hi))
                throw std::runtime_error("fitParameters(isotherm): parameter '"
                    + nm + "' declares min >= max");
            declaredBounds[nm] = { lo, hi };
        }
    }
    if (!haveQm || !haveB || !haveDH)
        throw std::runtime_error("fitParameters(isotherm): declare ALL of "
            "q_max, b_ref and dH_ads --- the ENGINE decides which are "
            "identifiable from the data, the author does not pre-trim");
    if (qm0 <= 0.0 || b0 <= 0.0)
        throw std::runtime_error("fitParameters(isotherm): initial q_max and "
            "b_ref must be > 0 (they are fitted in ln-space)");

    // ---- options -----------------------------------------------------------
    int    maxIter = 200;
    scalar tol     = 1.0e-12;
    scalar lambda0 = 1.0e-3;
    if (dict->found("options"))
    {
        auto o = dict->subDict("options");
        if (o->found("maxIter"))   maxIter = static_cast<int>(o->lookupScalar("maxIter"));
        if (o->found("tolerance")) tol     = o->lookupScalar("tolerance");
        if (o->found("lambda0"))   lambda0 = o->lookupScalar("lambda0");
    }

    // ---- structural identifiability, part 1: distinct temperatures --------
    std::vector<scalar> distinctT;
    for (const auto& d : data)
    {
        bool seen = false;
        for (scalar T : distinctT)
            if (std::abs(d.T - T) < 1.0e-6 * T) { seen = true; break; }
        if (!seen) distinctT.push_back(d.T);
    }
    const bool singleT = (distinctT.size() == 1);
    const scalar tRefEff = singleT ? distinctT[0] : tRef;
    IsoMode mode = singleT ? IsoMode::LangSingleT : IsoMode::LangFull;
    std::size_t P = isoNParams(mode);

    if (n < P + 1)
        throw std::runtime_error("fitParameters(isotherm): "
            + std::to_string(n) + " data point(s) cannot determine "
            + std::to_string(P) + " parameter(s) --- need at least "
            + std::to_string(P + 1) + ".  A fit on fewer points is a "
            "fabrication; REFUSED by name.");

    if (verbosity >= 2)
    {
        std::cout << "\n====================  FitParameters (ISOTHERM)  ====================\n"
                  << "  Pair:        " << species << " on " << adsName
                  << "   model " << model << " (van't Hoff)\n"
                  << "  Data:        " << n << " (T, p, q) points at "
                  << distinctT.size() << " temperature(s)";
        if (!distinctT.empty())
        {
            scalar lo = distinctT[0], hi = distinctT[0];
            for (scalar T : distinctT) { lo = std::min(lo, T); hi = std::max(hi, T); }
            std::cout << "  [" << std::fixed << std::setprecision(2) << lo
                      << ", " << hi << "] K";
        }
        std::cout << "\n  Source:      " << citation << "\n"
                  << "  Weighting:   " << sigmaNote << "\n"
                  << "  tRef:        " << std::fixed << std::setprecision(2)
                  << tRefEff << " K"
                  << (singleT ? "  (:= T_data --- single-T dataset)" : "") << "\n";
        if (singleT)
            std::cout << "  NOTE:        SINGLE-temperature dataset -- dH_ads "
                         "is STRUCTURALLY unidentifiable;\n"
                         "               fitting q_max and b(T_data) only; "
                         "dH_ads will NOT be reported.\n";
    }

    // ---- fit ---------------------------------------------------------------
    sVector th0;
    if (mode == IsoMode::LangFull)  th0 = { std::log(qm0), std::log(b0), dH0 };
    else                            th0 = { std::log(qm0), std::log(b0) };

    IsoFitResult fit = isoLm(mode, th0, tRefEff, data,
                             maxIter, tol, lambda0, verbosity);

    scalar qm = std::exp(fit.th[0]);
    scalar bRef = std::exp(fit.th[1]);                        // 1/Pa at tRefEff
    scalar dH = (mode == IsoMode::LangFull) ? fit.th[2] : 0.0;

    // ---- structural identifiability, part 2: the Henry regime -------------
    //  max b(T_j) p_j at the optimum.  Below 0.05 the data never bends: only
    //  the PRODUCT q_max*b (the Henry slope) is determined.
    scalar bpMax = 0.0;
    for (const auto& d : data)
    {
        const scalar b = bRef * std::exp(-dH / constant::R
                                         * (1.0 / d.T - 1.0 / tRefEff));
        bpMax = std::max(bpMax, b * d.p);
    }
    const bool henryRegime = bpMax < 0.05;

    diag_["n_data"]   = static_cast<scalar>(n);
    diag_["bp_max"]   = bpMax;
    tables_.clear();
    isoTemperatures_.clear();
    for (const auto& d : data)
        if (std::find(isoTemperatures_.begin(), isoTemperatures_.end(), d.T)
            == isoTemperatures_.end())
            isoTemperatures_.push_back(d.T);
    isoUnweighted_ = std::all_of(data.begin(), data.end(),
                                 [](const IsoPoint& d) { return d.sigma == 1.0; });
    diag_["single_T"] = singleT ? 1.0 : 0.0;
    diag_["henry_regime"] = henryRegime ? 1.0 : 0.0;

    if (henryRegime)
    {
        //  Case (ii): REFIT the reduced (linear) surface and report the
        //  product with an honest uncertainty --- no misleading covariances
        //  on factors the data cannot separate.
        mode = singleT ? IsoMode::HenrySingle : IsoMode::HenryMulti;
        P = isoNParams(mode);
        sVector thH0 = singleT
            ? sVector{ std::log(qm0 * b0) }
            : sVector{ std::log(qm0 * b0), dH0 };
        fit = isoLm(mode, thH0, tRefEff, data, maxIter, tol, lambda0, verbosity);
        const scalar Hslope = std::exp(fit.th[0]);            // mol/kg/Pa
        dH = (mode == IsoMode::HenryMulti) ? fit.th[1] : 0.0;

        sVector r; std::vector<sVector> J;
        const scalar chi2 = isoResiduals(mode, fit.th, tRefEff, data, r, &J);
        const int dof = static_cast<int>(n) - static_cast<int>(P);
        const scalar s2 = (dof > 0) ? chi2 / dof : 0.0;
        std::vector<sVector> JtJ(P, sVector(P, 0.0));
        for (std::size_t i = 0; i < P; ++i)
            for (std::size_t j = 0; j < P; ++j)
                for (std::size_t k = 0; k < n; ++k)
                    JtJ[i][j] += J[k][i] * J[k][j];
        bool ok = false; scalar condPivot = 0.0;
        auto C = invertGaussJordan(JtJ, ok, condPivot);
        const scalar seLnH = (ok && dof > 0) ? std::sqrt(s2 * C[0][0])
                                             : std::numeric_limits<scalar>::quiet_NaN();
        const scalar seH   = Hslope * seLnH;                  // delta method
        const scalar seDH  = (mode == IsoMode::HenryMulti && ok && dof > 0)
            ? std::sqrt(s2 * C[1][1])
            : std::numeric_limits<scalar>::quiet_NaN();
        const scalar tc = tCrit95(dof);

        //  The REDUCED surface's verdict is EARNED, not declared (#119 P1):
        //  convergence + degrees of freedom + a successful J^T J inversion
        //  with finite standard errors.  On failure the values and CIs are
        //  REFUSED BY NAME -- a NaN stderr next to "identifiable 1" would be
        //  a lie wearing a diagnostic.
        const bool henryOk = fit.converged && ok && dof > 0
                             && std::isfinite(seLnH);
        diag_["converged"]    = fit.converged ? 1.0 : 0.0;
        diag_["iter"]         = static_cast<scalar>(fit.iter);
        diag_["chi2"]         = chi2;
        diag_["chi2_reduced"] = s2;
        diag_["dof"]          = static_cast<scalar>(dof);
        diag_["rms"]          = std::sqrt(chi2 / static_cast<scalar>(n));
        diag_["n_params"]     = static_cast<scalar>(P);
        diag_["identifiable"] = henryOk ? 1.0 : 0.0;  // of the REDUCED surface
        diag_["q_max_identifiable"] = 0.0;
        diag_["b_ref_identifiable"] = 0.0;
        diag_["dH_identifiable"]    =
            (mode == IsoMode::HenryMulti && henryOk) ? 1.0 : 0.0;
        if (henryOk)
        {
            diag_["fit.henry_slope.value"]  = Hslope;
            diag_["fit.henry_slope.stderr"] = seH;
            diag_["fit.henry_slope.ci95"]   = tc * seH;
            if (mode == IsoMode::HenryMulti)
            {
                diag_["fit.dH_ads.value"]  = dH;
                diag_["fit.dH_ads.stderr"] = seDH;
                diag_["fit.dH_ads.ci95"]   = tc * seDH;
            }
        }
        const bool endo = henryOk && (mode == IsoMode::HenryMulti) && dH > 0.0;
        diag_["endothermic_suspicious"] = endo ? 1.0 : 0.0;
        tables_.push_back(isoFitPoints(mode, fit.th, tRefEff, data));

        if (verbosity >= 2)
        {
            std::cout << "  --------------------------------------------------\n"
                      << "  HENRY REGIME: max b*p = " << std::scientific
                      << std::setprecision(3) << bpMax << " < 0.05 --- the data "
                         "never bends off the linear\n"
                      << "  surface, so q_max and b_ref are NOT separable.\n";
            if (!henryOk)
                std::cout << "  REDUCED FIT REFUSED BY NAME: "
                          << (!fit.converged ? "LM did not converge"
                              : (dof <= 0 ? "zero degrees of freedom (n <= P)"
                                          : "J^T J inversion failed / non-finite stderr"))
                          << " --- no values, no CIs (identifiable 0).\n";
            else
            {
                std::cout << "  Reporting the PRODUCT only:\n"
                          << "    henry slope q_max*b = " << std::setprecision(6)
                          << Hslope << " +/- " << (tc * seH)
                          << " mol/kg/Pa  (95% CI, t" << dof << ")\n";
                if (mode == IsoMode::HenryMulti)
                    std::cout << "    dH_ads              = " << std::fixed
                              << std::setprecision(1) << dH << " +/- "
                              << (tc * seDH) << " J/mol\n";
            }
            std::cout << "    q_max, b_ref: UNIDENTIFIABLE from this dataset "
                         "(add points with b*p >= O(1)\n"
                      << "    to bend the isotherm; no covariance is quoted "
                         "for factors the data cannot see).\n";
            if (endo)
                std::cout << "  *** ENDOTHERMIC ADSORPTION FITTED (dH_ads > 0)"
                             " --- physically suspicious, check the dataset ***\n";
            std::cout << "  Converged:   " << (fit.converged ? "yes" : "NO")
                      << " after " << fit.iter << " iterations   chi2 = "
                      << std::scientific << std::setprecision(5) << chi2 << "\n"
                      << "=====================================================================\n\n";
        }
        if (endo)
            AdvisoryLog::instance().add("physics", "warning",
                adsName + "/" + species,
                "endothermic adsorption fitted (dH_ads > 0) --- physically "
                "suspicious, check the dataset");
        if (dict->found("output")
            && dict->subDict("output")->found("proposal")
            && verbosity >= 1)
            std::cout << "  (proposal skipped: Henry-regime data determines "
                         "only the product q_max*b --- a langmuir record "
                         "would transcribe unidentifiable factors)\n";
        return fit.converged ? 0 : 1;
    }

    // ---- statistics at the optimum (langmuir, full or single-T) -----------
    sVector r; std::vector<sVector> J;
    const scalar chi2 = isoResiduals(mode, fit.th, tRefEff, data, r, &J);
    const int dof = static_cast<int>(n) - static_cast<int>(P);
    const scalar s2 = (dof > 0) ? chi2 / dof : 0.0;
    const scalar tc = tCrit95(dof);

    std::vector<sVector> JtJ(P, sVector(P, 0.0));
    for (std::size_t i = 0; i < P; ++i)
        for (std::size_t j = 0; j < P; ++j)
            for (std::size_t k = 0; k < n; ++k)
                JtJ[i][j] += J[k][i] * J[k][j];
    bool ok = false; scalar condPivot = 0.0;
    auto C = invertGaussJordan(JtJ, ok, condPivot);   // cov/s2 in theta-space

    //  SVD identifiability on the RELATIVE-scaled Jacobian J diag(theta):
    //  the ln-space columns (q_max, b_ref) are already d r / d ln(param);
    //  the dH column is scaled by |dH| (guarded >= 1 J/mol so a fitted
    //  dH ~ 0 cannot fake a zero column).  cond > 1e8 => rank-deficient.
    scalar condScaled = std::numeric_limits<scalar>::infinity();
    sVector nullDir;
    {
        sVector colScale(P, 1.0);
        if (mode == IsoMode::LangFull)
            colScale[2] = std::max(std::abs(fit.th[2]), scalar(1.0));
        std::vector<sVector> G(P, sVector(P, 0.0));
        for (std::size_t i = 0; i < P; ++i)
            for (std::size_t j = 0; j < P; ++j)
                G[i][j] = JtJ[i][j] * colScale[i] * colScale[j];
        std::vector<sVector> V;
        sVector ev = jacobiEig(G, &V);
        const scalar evMax = ev.back();
        const scalar evMin = ev.front();
        if (evMin > 0.0 && evMax > 0.0)
            condScaled = std::sqrt(evMax / evMin);
        nullDir.assign(P, 0.0);
        for (std::size_t k = 0; k < P; ++k) nullDir[k] = V[k][0];
    }
    const bool rankDeficient = !(condScaled < 1.0e8);

    // correlation matrix (shape of the inverse; invariant under the positive
    // delta-method rescaling to natural space)
    const std::vector<std::string> pname =
        (mode == IsoMode::LangFull)
            ? std::vector<std::string>{ "q_max", "b_ref", "dH_ads" }
            : std::vector<std::string>{ "q_max", "b_at_T" };
    scalar maxAbsCorr = 0.0;
    if (ok)
        for (std::size_t i = 0; i < P; ++i)
            for (std::size_t j = i + 1; j < P; ++j)
            {
                const scalar den = std::sqrt(C[i][i] * C[j][j]);
                scalar c = (den > 0.0) ? C[i][j] / den : 0.0;
                c = std::clamp(c, -1.0, 1.0);
                diag_["corr." + pname[i] + "." + pname[j]] = c;
                maxAbsCorr = std::max(maxAbsCorr, std::abs(c));
            }

    const bool identifiable =
        ok && dof > 0 && !rankDeficient && maxAbsCorr < 0.999;

    //  Declared-domain verdict (#119 P2): each declared min/max is checked at
    //  the OPTIMUM -- never a clamp inside the LM iteration (positivity stays
    //  with the ln-space transformation).  An optimum outside its declared
    //  domain is an ACTIVE BOUND: named, diagnosed, and it refuses the
    //  proposal below -- the data and the declared domain disagree, and the
    //  engine does not paper over that by projecting the number.
    std::vector<std::string> activeBounds;
    {
        std::map<std::string, scalar> optimum{ { "q_max", qm } };
        if (mode == IsoMode::LangFull)
        {
            optimum["b_ref"]  = bRef;
            optimum["dH_ads"] = dH;
        }
        for (const auto& [nm, lohi] : declaredBounds)
        {
            auto it = optimum.find(nm);
            if (it == optimum.end()) continue;
            const bool active =
                it->second < lohi.first || it->second > lohi.second;
            diag_["bound_active_" + nm] = active ? 1.0 : 0.0;
            if (active) activeBounds.push_back(nm);
        }
    }

    // standard errors: theta-space, then delta method to natural space
    sVector seTh(P, std::numeric_limits<scalar>::quiet_NaN());
    if (ok && dof > 0)
        for (std::size_t i = 0; i < P; ++i)
        {
            const scalar var = s2 * C[i][i];
            seTh[i] = (var > 0.0) ? std::sqrt(var)
                                  : std::numeric_limits<scalar>::quiet_NaN();
        }
    const scalar seQm = qm * seTh[0];
    const scalar seB  = bRef * seTh[1];
    const scalar seDH = (mode == IsoMode::LangFull)
        ? seTh[2] : std::numeric_limits<scalar>::quiet_NaN();

    //  The FULL verdict is EARNED (forum #121, same policy as the Henry
    //  branch): convergence AND inversion AND dof AND rank AND finite
    //  standard errors.  Only under statOk are ANY fit.* keys published --
    //  a non-converged LM must not leave parameters or CIs behind (the
    //  return code does not un-emit diagnostics).
    bool seFinite = true;
    for (std::size_t i = 0; i < P; ++i)
        if (!std::isfinite(seTh[i])) seFinite = false;
    const bool statOk = fit.converged && identifiable && seFinite;

    const bool endo = statOk && (mode == IsoMode::LangFull) && dH > 0.0;

    diag_["converged"]    = fit.converged ? 1.0 : 0.0;
    diag_["iter"]         = static_cast<scalar>(fit.iter);
    diag_["chi2"]         = chi2;
    diag_["chi2_reduced"] = s2;
    diag_["dof"]          = static_cast<scalar>(dof);
    diag_["rms"]          = std::sqrt(chi2 / static_cast<scalar>(n));
    diag_["n_params"]     = static_cast<scalar>(P);
    diag_["cond_scaledJ"] = condScaled;
    diag_["identifiable"] = statOk ? 1.0 : 0.0;
    diag_["max_abs_corr"] = maxAbsCorr;
    diag_["endothermic_suspicious"] = endo ? 1.0 : 0.0;
    tables_.push_back(isoFitPoints(mode, fit.th, tRefEff, data));
    if (statOk)
    {
        diag_["fit.q_max.value"]  = qm;
        diag_["fit.q_max.stderr"] = seQm;
        diag_["fit.q_max.ci95"]   = tc * seQm;
    }
    if (mode == IsoMode::LangFull)
    {
        if (statOk)
        {
            diag_["fit.b_ref.value"]  = bRef;                 // 1/Pa @ tRef
            diag_["fit.b_ref.stderr"] = seB;
            diag_["fit.b_ref.ci95"]   = tc * seB;
            diag_["fit.dH_ads.value"]  = dH;
            diag_["fit.dH_ads.stderr"] = seDH;
            diag_["fit.dH_ads.ci95"]   = tc * seDH;
        }
        //  structurally multi-T, but the VERDICT is earned (#119/#121): a
        //  failed/rank-deficient fit cannot certify the van't Hoff slope.
        diag_["dH_identifiable"]   = statOk ? 1.0 : 0.0;
    }
    else
    {
        //  Case (i): single-T --- b is b(T_data); dH_ads is NOT reported (a
        //  number with +/-3000% would be a fabrication wearing error bars).
        if (statOk)
        {
            diag_["fit.b_at_T.value"]  = bRef;                // 1/Pa @ T_data
            diag_["fit.b_at_T.stderr"] = seB;
            diag_["fit.b_at_T.ci95"]   = tc * seB;
        }
        diag_["T_data"]            = tRefEff;
        diag_["dH_identifiable"]   = 0.0;
    }

    if (verbosity >= 2)
    {
        std::cout << "  --------------------------------------------------\n"
                  << "  Converged:   " << (fit.converged ? "yes" : "NO")
                  << " after " << fit.iter << " iterations   chi2 = "
                  << std::scientific << std::setprecision(5) << chi2
                  << "   s2 = " << s2 << " (dof " << dof << ")\n";
        if (!statOk)
            std::cout << "  FIT REFUSED BY NAME: "
                      << (!fit.converged ? "LM did not converge"
                          : (!identifiable ? "parameters not individually "
                                             "identifiable (rank/correlation)"
                                           : "non-finite standard errors"))
                      << " --- NO fit.* values, NO CIs are published"
                         " (identifiable 0); raw diagnostics only.\n";
        else
        {
        std::cout << "  Fitted parameters (95% CI, t" << dof << "):\n"
                  << "    q_max   = " << std::fixed << std::setprecision(5)
                  << qm << " +/- " << (tc * seQm) << " mol/kg  ("
                  << std::setprecision(2) << (100.0 * seQm / qm) << "% rel se)\n";
        if (mode == IsoMode::LangFull)
        {
            std::cout << "    b_ref   = " << std::scientific << std::setprecision(5)
                      << bRef << " +/- " << (tc * seB) << " 1/Pa at "
                      << std::fixed << std::setprecision(2) << tRef << " K  (= "
                      << std::setprecision(4) << (bRef / constant::Pa_to_bar)
                      << " 1/bar; " << std::setprecision(2)
                      << (100.0 * seB / bRef) << "% rel se)\n"
                      << "    dH_ads  = " << std::setprecision(1) << dH
                      << " +/- " << (tc * seDH) << " J/mol  ("
                      << std::setprecision(2)
                      << std::abs(100.0 * seDH / dH) << "% rel se)\n";
        }
        else
            std::cout << "    b(T)    = " << std::scientific << std::setprecision(5)
                      << bRef << " +/- " << (tc * seB) << " 1/Pa at T_data = "
                      << std::fixed << std::setprecision(2) << tRefEff << " K\n"
                      << "    dH_ads  : NOT REPORTED --- one temperature "
                         "cannot see the van't Hoff slope\n"
                      << "              (structurally unidentifiable; add "
                         "isotherms at other temperatures)\n";
        }
        std::cout << "  Identifiability:  "
                  << (identifiable ? "parameters individually determined"
                                   : "NOT individually identifiable")
                  << "\n    cond(J*diag(theta)) = " << std::scientific
                  << std::setprecision(2) << condScaled
                  << (rankDeficient ? "  (> 1e8: RANK-DEFICIENT)" : "")
                  << "   max|corr| = " << std::fixed << std::setprecision(3)
                  << maxAbsCorr << "\n";
        if (ok && P >= 2)
        {
            std::cout << "    correlation matrix:\n";
            for (std::size_t i = 0; i < P; ++i)
            {
                std::cout << "      " << std::left << std::setw(8) << pname[i]
                          << std::right;
                for (std::size_t j = 0; j < P; ++j)
                {
                    scalar c = (i == j) ? 1.0
                        : ((i < j) ? diag_["corr." + pname[i] + "." + pname[j]]
                                   : diag_["corr." + pname[j] + "." + pname[i]]);
                    std::cout << "  " << std::fixed << std::setprecision(3)
                              << std::setw(7) << c;
                }
                std::cout << "\n";
            }
        }
        if (rankDeficient && !nullDir.empty())
        {
            std::cout << "    weakest direction (unit vector, theta-space):";
            for (std::size_t k = 0; k < P; ++k)
                std::cout << "  " << pname[k] << " " << std::fixed
                          << std::setprecision(3) << nullDir[k];
            std::cout << "\n";
        }
        if (endo)
            std::cout << "  *** ENDOTHERMIC ADSORPTION FITTED (dH_ads = +"
                      << std::fixed << std::setprecision(0) << dH
                      << " J/mol > 0) ---\n"
                      << "  *** physically suspicious, check the dataset "
                         "(sign convention, T ordering) ***\n";
        std::cout << "=====================================================================\n\n";
    }
    if (endo)
        AdvisoryLog::instance().add("physics", "warning",
            adsName + "/" + species,
            "endothermic adsorption fitted (dH_ads > 0) --- physically "
            "suspicious, check the dataset");
    if (!activeBounds.empty())
    {
        std::string list;
        for (const auto& nm : activeBounds)
            list += (list.empty() ? "" : ", ") + nm;
        AdvisoryLog::instance().add("fit", "warning",
            adsName + "/" + species,
            "fitted optimum outside the declared domain of " + list
            + " (active bound) --- proposal refused; the data and the "
              "declared bounds disagree");
    }

    // ---- proposal (opt-in): schema-exact record under data/local/ ---------
    //  Only an HONEST record is proposed: full van't Hoff fit, individually
    //  identifiable.  Human promotion (Vitor) moves it to standards; the
    //  engine NEVER writes the standards catalogue.
    if (dict->found("output") && dict->subDict("output")->found("proposal"))
    {
        const std::string prop = dict->subDict("output")->lookupWord("proposal");
        records::refuseStandardsWrite("fitParameters(isotherm)", "proposal", prop);
        if (mode != IsoMode::LangFull)
        {
            if (verbosity >= 1)
                std::cout << "  (proposal skipped: single-T fit carries no "
                             "dH_ads --- a van't Hoff record cannot be "
                             "written honestly)\n";
        }
        else if (!statOk)
        {
            if (verbosity >= 1)
                std::cout << "  (proposal skipped: the fit did not EARN its "
                             "verdict (non-converged, unidentifiable or "
                             "non-finite errors) --- transcribing it into a "
                             "record would launder the uncertainty)\n";
        }
        else if (!activeBounds.empty())
        {
            if (verbosity >= 1)
            {
                std::cout << "  (proposal REFUSED: optimum outside the declared"
                             " domain of";
                for (const auto& nm : activeBounds) std::cout << " " << nm;
                std::cout << " --- the data and the declared bounds disagree;"
                             " fix one, never project the number)\n";
            }
        }
        else
        {
            namespace fs = std::filesystem;
            std::string outPath = prop;
            if (prop == "auto")
            {
                fs::path dir = fs::path(Database::currentRoot()) / "local"
                    / "adsorption" / "equilibria" / adsName;
                std::error_code ec;
                fs::create_directories(dir, ec);
                outPath = (dir / (species + ".dat")).string();
            }
            records::refuseStandardsWrite("fitParameters(isotherm)", "proposal",
                                          outPath);
            scalar Tlo = distinctT[0], Thi = distinctT[0];
            for (scalar T : distinctT)
            { Tlo = std::min(Tlo, T); Thi = std::max(Thi, T); }
            std::ofstream f(outPath);
            if (f)
            {
                f << "/*--------------------------------*- Choupo -*--------------------------------*\\\n"
                  << "  PROPOSED adsorption equilibrium record --- " << species
                  << " on " << adsName << ".\n\n"
                  << "  Regressed by choupoProps fitParameters (kind isotherm, "
                     "analytic-Jacobian LM,\n"
                  << "  ln-space positivity) on " << isoDateUtc() << ".  "
                  << n << " points, " << distinctT.size() << " temperatures ["
                  << std::fixed << std::setprecision(2) << Tlo << ", " << Thi
                  << "] K.\n"
                  << "  rms = " << std::scientific << std::setprecision(3)
                  << std::sqrt(chi2 / static_cast<scalar>(n))
                  << " (weighted), s2 = " << s2 << ", cond(J*diag(theta)) = "
                  << std::setprecision(2) << condScaled
                  << ", max|corr| = " << std::fixed << std::setprecision(3)
                  << maxAbsCorr << ".\n"
                  << "  95% CIs (t" << dof << "): q_max +/- "
                  << std::setprecision(4) << (tc * seQm) << " mol/kg, b_298 +/- "
                  << std::scientific << std::setprecision(3)
                  << (tc * seB / constant::Pa_to_bar) << " 1/bar, dH_ads +/- "
                  << std::fixed << std::setprecision(0) << (tc * seDH)
                  << " J/mol.\n\n"
                  << "  FOR HUMAN PROMOTION ONLY: review, then move to\n"
                  << "  data/standards/parameters/adsorption/equilibria/"
                  << adsName << "/" << species << ".dat\n"
                  << "  (the engine never writes the standards catalogue).\n"
                  << "\\*-----------------------------------------------------------------------------*/\n\n"
                  << "recordType      adsorptionIsotherm;\n"
                  << "schemaVersion   1;\n\n"
                  << "adsorbent       " << adsName << ";\n"
                  << "adsorbate       " << species << ";\n\n"
                  << "model           langmuir;\n\n"
                  << "parameters\n{\n"
                  << std::setprecision(8)
                  << "    q_max   " << std::defaultfloat << std::setprecision(9)
                  << qm << ";      // saturation loading [mol/kg]\n"
                  << "    b_298   " << (bRef / constant::Pa_to_bar)
                  << ";      // affinity at tRef [1/bar]\n"
                  << "    dH_ads  " << dH
                  << ";      // isosteric heat of adsorption [J/mol]"
                  << (dH > 0.0 ? "  // !! ENDOTHERMIC --- suspicious" : "")
                  << "\n}\n\n"
                  << "tRef            " << tRef << ";               // van't Hoff anchor [K]\n"
                  << "loadingBasis    molPerKgAdsorbent;    // q = mol adsorbate per kg adsorbent\n"
                  << "pressureBasis   partialPressureBar;   // p = partial pressure in bar (b_298 per bar)\n\n"
                  << "provenance\n{\n"
                  << "    origin    regressed;\n"
                  << "    method    \"" << citation << "; " << n
                  << " points, T in [" << std::fixed << std::setprecision(2)
                  << Tlo << ", " << Thi << "] K; weighted rms = "
                  << std::scientific << std::setprecision(3)
                  << std::sqrt(chi2 / static_cast<scalar>(n)) << " mol/kg, s2 = "
                  << s2 << "; LM (choupoProps fitParameters kind isotherm), "
                  << "ln-space positivity, identifiable\";\n"
                  << "    curation  \"PROPOSAL " << isoDateUtc()
                  << " --- pending human review and promotion; never "
                  << "auto-promoted\";\n"
                  << "}\n";
                if (verbosity >= 1)
                    std::cout << "  proposal written to: " << outPath << "\n\n";
            }
            else if (verbosity >= 1)
                std::cerr << "  fitParameters(isotherm): could not write "
                             "proposal " << outPath << "\n";
        }
    }

    return fit.converged ? 0 : 1;
}

//  The units of the isotherm fit's diagnostics, where the fit knows them.
std::string FitParameters::diagnosticUnit(const std::string& key) const
{
    auto starts = [&](const char* p) { return key.rfind(p, 0) == 0; };
    //  the membrane residual (C149): each fit.<i>.* in its field's raw unit
    if (!memSets_.empty())
    {
        if (starts("fit."))
        {
            const auto dot = key.find('.', 4);
            const auto it = memUnits_.find(key.substr(0, dot));
            if (it != memUnits_.end()) return it->second;
        }
        //  each in the unit of what it averages (DEV.md 4c C172): points over
        //  rejections, % over fluxes, nothing over a mixture of the two
        if (key == "heldOut_AAD_pct")  return memHeldOutUnit_;
        if (key == "inSample_AAD_pct") return memInSampleUnit_;
        return key == "feedC_mean_molm3" ? std::string("mol/m3") : std::string();   // C177: the isotherm's abscissa
    }
    //  A fitted pair parameter in the unit its MODEL declares (C172):
    //  fit.<i>.value / .stderr / .ci95, and the path-keyed readback.
    if (!pairParamUnits_.empty())
    {
        if (starts("fit."))
        {
            const auto dot = key.find('.', 4);
            if (dot != std::string::npos)
            {
                const std::string stat = key.substr(dot + 1);
                std::size_t i = 0;
                try { i = std::stoul(key.substr(4, dot - 4)); }
                catch (const std::exception&) { i = pairParamUnits_.size(); }
                if (i < pairParamUnits_.size()
                    && (stat == "value" || stat == "stderr" || stat == "ci95"))
                    return pairParamUnits_[i];
            }
        }
        for (std::size_t i = 0; i < paramPaths_.size() && i < pairParamUnits_.size(); ++i)
            if (key == paramPaths_[i]) return pairParamUnits_[i];
    }
    //  THE HELD-OUT STATISTIC IN ITS OWN UNIT (DEV.md 4c C172 item 6).  A
    //  bubble-point fit's held-out AAD is a RELATIVE deviation in per cent and
    //  its kelvin twin an absolute one; the membrane fit's (above) is in
    //  rejection POINTS.  The keys differ because the statistics do, so the
    //  unit is published rather than left for a reader to infer from a name.
    if (key == HeldOutStatistic::relativeAAD().key)
        return HeldOutStatistic::relativeAAD().unit;   // the unit its band is held to
    if (key == "aad_heldout_K")   return "K";
    //  the binodal's statistics are mole fractions: dimensionless (T_bubble+LLE)
    if (starts("lle_aad_dx") || key == "lle_max_abs_dx") return "-";
    if (isoTemperatures_.empty()) return {};
    if (starts("fit.q_max.")) return "mol/kg";
    if (starts("fit.b_ref.") || starts("fit.b_at_T.")) return "1/Pa";
    if (starts("fit.dH_ads.")) return "J/mol";
    if (starts("fit.henry_slope.")) return "mol/kg/Pa";
    //  rms = sqrt(chi2/n) over (q - q_data)/sigma: a loading only where sigma
    //  is the unweighted 1 mol/kg; weighted (relative or a sigma column) it is
    //  a pure number
    if (key == "rms") return isoUnweighted_ ? "mol/kg" : "-";
    if (key == "T_data") return "K";
    return {};
}

//  fit.<i>.<stat> is the i-th declared parameter: name it by its path.
std::string FitParameters::diagnosticLabel(const std::string& key) const
{
    if (key.rfind("fit.", 0) != 0) return {};
    const auto dot = key.find('.', 4);
    if (dot == std::string::npos) return {};
    const std::string idx = key.substr(4, dot - 4);
    if (idx.empty() || idx.find_first_not_of("0123456789") != std::string::npos) return {};
    const std::size_t i = std::stoul(idx);
    return i < paramPaths_.size() ? paramPaths_[i] : std::string();
}

//  THE ISOTHERM ITSELF (DEV.md 4c C149): the data of every temperature as
//  markers and the fitted surface through them as a line -- the figure a
//  reviewer reads first; the parity, residuals and parameters come generically.
std::string FitParameters::defaultViews(const std::string& op) const
{
    if (!compositeViews_.empty()) { std::string s = compositeViews_; for (std::size_t q; (q = s.find("@OP@")) != std::string::npos; ) s.replace(q, 4, op); return s; }
    //  THE MEMBRANE FIT ITSELF (C149): every measured quantity of every
    //  dataset against the permeate flux -- the data as markers and the
    //  fitted law at the same points as a line, fit and held-out sets alike
    //  (the legend says which); parity, residuals and the parameter table
    //  come generically from fitPoints and fit.<i>.*.
    //  A HELD-OUT SET'S LINE IS A PREDICTION, never "fitted" (DEV.md 4c C172
    //  item 6): the fit never saw those points, so the legend says what the
    //  line is -- the model, with the fitted parameters, predicting them.
    if (!memSets_.empty())
    {
        std::string s = "{ name rejections; type series; title \"" + op + ": measured (markers)"
                        " and the model (lines: fitted on the fit sets, PREDICTED on the held-out"
                        " sets) against the permeate flux, every dataset\";"
                        " xAxis { label \"permeate flux J_v\"; } yAxis { label \"rejection\"; }"
                        " series ( ";
        for (std::size_t k = 0; k < memSets_.size(); ++k)
            for (const std::size_t q : memSetQuantities_[k])
            {
                const std::string g = "s" + std::to_string(k + 1) + "q" + std::to_string(q + 1);
                const std::string sel = "select { set " + std::to_string(k + 1) + "; quantity "
                                      + std::to_string(q + 1) + "; }";
                const bool held = k < memSetHeldOut_.size() && memSetHeldOut_[k];
                const std::string lab = memQuantities_[q] + ", " + memSets_[k]
                                      + (held ? " (held out)" : "");
                s += "{ name data" + g + "; label \"measured " + lab + "\"; op " + op
                   + "; table fitPoints; " + sel + " x Jv_mps; y measured; style markers; group "
                   + g + "; } ";
                s += "{ name model" + g + "; label \"" + (held ? "predicted " : "fitted ")
                   + lab + "\"; op " + op
                   + "; table fitPoints; " + sel + " x Jv_mps; y model; style lines; group "
                   + g + "; } ";
            }
        return s + "); }\n";
    }
    if (isoTemperatures_.empty()) return bubbleCurveViews(op);
    std::string s = "{ name isotherm; type series; title \"" + op + ": loading against pressure"
                    " -- the data (markers) and the fitted isotherm (lines), every temperature\";"
                    " xAxis { label \"pressure p\"; } yAxis { label \"loading q\"; } series ( ";
    for (std::size_t i = 0; i < isoTemperatures_.size(); ++i)
    {
        std::ostringstream T; T << std::setprecision(12) << isoTemperatures_[i];
        std::ostringstream lab; lab << std::fixed << std::setprecision(2) << isoTemperatures_[i];
        const std::string g = "T" + std::to_string(i + 1);
        s += "{ name data" + g + "; label \"measured, " + lab.str() + " K\"; op " + op
           + "; table fitPoints; select { T_K " + T.str() + "; } x p_Pa; y measured; style markers;"
             " group " + g + "; } ";
        s += "{ name model" + g + "; label \"fitted, " + lab.str() + " K\"; op " + op
           + "; table fitPoints; select { T_K " + T.str() + "; } x p_Pa; y model; style lines;"
             " group " + g + "; } ";
    }
    return s + "); }\n";
}

namespace {
//  THE POINTS THAT BOIL AS TWO LIQUIDS (C1078): counted, said, and marked in the
//  table, because the reader of a residual must know which boiling point it is.
int countTwo(const sVector& l)
{
    int n = 0;
    for (const scalar v : l) if (v > 1.0) ++n;
    return n;
}

void addLiquidsColumn(PublishedTable& tab, const sVector& liquids)
{
    tab.columns.push_back({ "liquids", "-" });
    for (std::size_t k = 0; k < tab.rows.size(); ++k) tab.rows[k].push_back(liquids[k]);
    tab.description += "; liquids = 2 marks a point inside the model's gap, where the boiling point"
                       " is that of the two liquids and does not depend on x";
}

void sayTwoLiquids(const sVector& l, bool kindP)
{
    if (countTwo(l) == 0) return;
    std::cout << "  TWO LIQUIDS: " << countTwo(l) << " of " << l.size() << " point(s) lie inside the gap this model"
                 " predicts and are scored on the " << (kindP ? "boiling pressure" : "boiling temperature")
              << " of the TWO liquids (it does not depend on x there), not on that of one liquid that"
                 " cannot exist.\n";
}

void publishTwoLiquids(std::map<std::string, scalar>& d, const std::vector<PublishedTable>& t,
                       bool kindP, int verbosity)
{
    if (t.empty() || t[0].name != "fitPoints") return;
    std::size_t cL = 0, cH = 0;
    for (std::size_t c = 0; c < t[0].columns.size(); ++c)
    {
        if (t[0].columns[c].name == "liquids") cL = c;
        if (t[0].columns[c].name == "heldOut") cH = c;
    }
    if (cL == 0) return;
    sVector fit, held;
    for (const auto& r : t[0].rows) ((cH > 0 && r[cH] > 0.0) ? held : fit).push_back(r[cL]);
    d["two_liquid_points"] = static_cast<scalar>(countTwo(fit));
    if (!held.empty()) d["heldout.two_liquid_points"] = static_cast<scalar>(countTwo(held));
    if (verbosity < 2) return;
    if (countTwo(held) > 0) std::cout << "  (fitted points first, then held-out)\n";
    sayTwoLiquids(fit, kindP);
    sayTwoLiquids(held, kindP);
}
} // namespace

//  The bubble fit's points as a published table, and the parity CSV (when
//  declared) written from the same numbers.  The arithmetic is the block it
//  was moved out of, verbatim (DEV.md 4c C149).
PublishedTable FitParameters::bubbleFitPoints(const ThermoPackage& thermo,
    const sVector& xExp, const sVector& pExp, const sVector& tExp,
    std::size_t iF1, std::size_t iF2, bool kindP, const std::string& parityPath)
{
    const std::size_t N = xExp.size();
    PublishedTable tab;
    tab.name = "fitPoints";
    tab.description = "one row per datum: the measured bubble point and the fitted one";
    const char* fixed = kindP ? "T_K" : "P_Pa";
    const char* fixedU = kindP ? "K" : "Pa";
    const char* measU = kindP ? "Pa" : "K";
    const char* resU = kindP ? "-" : "K";
    tab.columns.push_back({ "point", "-" });
    tab.columns.push_back({ "x_1", "-" });
    tab.columns.push_back({ fixed, fixedU });
    tab.columns.push_back({ "measured", measU });
    tab.columns.push_back({ "model", measU });
    tab.columns.push_back({ "residual", resU });
    sVector liquids;                  // how many liquids each point boils as
    std::ofstream pcsv;
    if (!parityPath.empty())
    {
        pcsv.open(parityPath);
        //  P_Pa is a COLUMN and not a header note: a parity plot of a fit
        //  spanning three isobars is unreadable without it -- the same x with
        //  two different T's is not scatter, it is two experiments.
        pcsv << (kindP ? "x_1,T_K,P_exp_Pa,P_model_Pa,residual_rel\n"
                       : "x_1,P_Pa,T_exp,T_model,residual\n");
    }
    for (std::size_t k = 0; k < N; ++k)
    {
        sVector x(thermo.n(), 0.0);
        x[iF1] = xExp[k]; x[iF2] = 1.0 - xExp[k];
        twoLiquidBubble::Liquids split;
        if (kindP)
        {
            auto br = twoLiquidBubble::pressure(thermo, x, pExp[k], tExp[k], &split);
            liquids.push_back(split.two ? 2.0 : 1.0);
            const scalar Pm = (br.converged && !br.belowFloor) ? br.P : std::nan("");
            if (pcsv.is_open())
                pcsv << xExp[k] << "," << pExp[k] << "," << tExp[k] << "," << Pm
                     << "," << ((Pm - tExp[k]) / tExp[k]) << "\n";
            tab.rows.push_back(std::vector<scalar>{ static_cast<scalar>(k + 1), xExp[k],
                pExp[k], tExp[k], Pm, (Pm - tExp[k]) / tExp[k] });
            continue;
        }
        auto br = twoLiquidBubble::temperature(thermo, x, pExp[k], &split);
        liquids.push_back(split.two ? 2.0 : 1.0);
        const scalar Tm = br.converged ? br.T : std::nan("");
        if (pcsv.is_open())
            pcsv << xExp[k] << "," << pExp[k] << "," << tExp[k] << "," << Tm
                 << "," << (Tm - tExp[k]) << "\n";
        tab.rows.push_back(std::vector<scalar>{ static_cast<scalar>(k + 1), xExp[k],
            pExp[k], tExp[k], Tm, Tm - tExp[k] });
    }
    if (countTwo(liquids) > 0) addLiquidsColumn(tab, liquids);
    return tab;
}

//  THE HELD-OUT POINTS JOIN THE FIT'S TABLE (DEV.md 4c C443).  The bubble fit's
//  `fitPoints` held only the points it was fitted to, so a view could not draw
//  the held-out ones apart.  When the run held points out, every row of the
//  table gains a `heldOut` column (0 = fitted, 1 = held out) and the held-out
//  points follow, priced by the SAME routine on the same fitted package, so the
//  default parity and residual views (genericDefaultViews) and any declared
//  view can `select { heldOut 1; }`.  A fit that held nothing out publishes the
//  table it always did.
void FitParameters::appendHeldOutPoints(std::vector<PublishedTable>& tables,
    const ThermoPackage& thermo, const sVector& fixedVal, const sVector& xVal,
    const sVector& measVal, std::size_t iF1, std::size_t iF2, bool kindP)
{
    if (tables.empty() || tables[0].name != "fitPoints" || xVal.empty()) return;
    PublishedTable held = bubbleFitPoints(thermo, xVal, fixedVal, measVal, iF1, iF2, kindP, "");
    PublishedTable& tab = tables[0];
    //  `liquids` is written when one row of a table boils as two: both or none.
    const auto marked = [](const PublishedTable& t)
        { return !t.columns.empty() && t.columns.back().name == "liquids"; };
    if (marked(tab) != marked(held))
    {
        PublishedTable& bare = marked(tab) ? held : tab;
        addLiquidsColumn(bare, sVector(bare.rows.size(), 1.0));
    }
    const scalar nFit = static_cast<scalar>(tab.rows.size());
    tab.columns.push_back({ "heldOut", "-" });
    for (auto& r : tab.rows) r.push_back(0.0);
    for (auto r : held.rows)
    {
        r[0] += nFit;
        r.push_back(1.0);
        tab.rows.push_back(std::move(r));
    }
    tab.description += "; heldOut = 1 marks a point the fit never saw (predicted, not fitted)";
}

//  THE FITTED CURVE beside the points (proof 3, R2): the model's bubble line
//  T(x) and dew line T(y) at each distinct fitted pressure (at most three),
//  from the SAME package the points were priced on.
PublishedTable FitParameters::bubbleFitCurve(const ThermoPackage& thermo, const sVector& pFit,
                                             std::size_t iF1, std::size_t iF2)
{
    PublishedTable tab;
    tab.name = "fitCurve";
    tab.description = "the fitted model's bubble line T(x1) and its vapour y1 at each fitted pressure: T-x-y and y-x curves";
    tab.columns.push_back({ "P_Pa", "Pa" });
    tab.columns.push_back({ "x_1", "-" });
    tab.columns.push_back({ "T_K", "K" });
    tab.columns.push_back({ "y_1", "-" });
    std::vector<scalar> Ps;
    for (const scalar P : pFit)
    {
        bool seen = false;
        for (const scalar q : Ps) seen = seen || std::fabs(q - P) <= 1e-6 * std::fabs(P);
        if (!seen && std::isfinite(P) && Ps.size() < 3) Ps.push_back(P);
    }
    const int nPts = 41;
    for (const scalar P : Ps)
        for (int k = 0; k <= nPts; ++k)
        {
            sVector x(thermo.n(), 0.0);
            x[iF1] = static_cast<scalar>(k) / nPts; x[iF2] = 1.0 - x[iF1];
            const auto br = twoLiquidBubble::temperature(thermo, x, P);
            if (!br.converged) continue;
            tab.rows.push_back(std::vector<scalar>{ P, x[iF1], br.T, br.y.size() > iF1 ? br.y[iF1] : std::nan("") });
        }
    return tab;
}

//  The figures: T-x-y (markers = measured, bubble and dew lines = the fitted
//  model) and y-x, one group per fitted pressure.
std::string FitParameters::bubbleCurveViews(const std::string& op) const
{
    if (tables_.size() < 2 || tables_[1].name != "fitCurve" || tables_[1].rows.empty()) return {};
    std::vector<scalar> Ps;
    for (const auto& r : tables_[1].rows)
    {
        bool seen = false;
        for (const scalar q : Ps) seen = seen || q == r[0];
        if (!seen) Ps.push_back(r[0]);
    }
    bool held = false;
    for (const auto& c : tables_[0].columns) held = held || c.name == "heldOut";
    std::string s = "{ name txy; type series; title \"" + op + ": T-x-y -- measured bubble points (markers), the fitted model's bubble line"
                    " and dew line (lines)\"; xAxis { label \"mole fraction x1, y1\"; } yAxis { label \"T [K]\"; } series ( ";
    std::string yx = "{ name yx; type series; title \"" + op + ": y-x of the fitted model\"; xAxis { label \"x1\"; } yAxis { label \"y1\"; } series ( ";
    for (std::size_t i = 0; i < Ps.size(); ++i)
    {
        std::ostringstream P, lab; P << std::setprecision(12) << Ps[i]; lab << std::fixed << std::setprecision(1) << Ps[i] / 1000.0;
        const std::string g = "P" + std::to_string(i + 1), sel = "select { P_Pa " + P.str() + "; }";
        s += "{ name data" + g + "; label \"measured, " + lab.str() + " kPa\"; op " + op + "; table fitPoints; "
           + (held ? "select { P_Pa " + P.str() + "; heldOut 0; }" : sel) + " x x_1; y measured; style markers; group " + g + "; } ";
        s += "{ name bub" + g + "; label \"fitted bubble line, " + lab.str() + " kPa\"; op " + op + "; table fitCurve; " + sel + " x x_1; y T_K; style lines; group " + g + "b; } ";
        s += "{ name dew" + g + "; label \"fitted dew line, " + lab.str() + " kPa\"; op " + op + "; table fitCurve; " + sel + " x y_1; y T_K; style lines; group " + g + "d; } ";
        yx += "{ name yx" + g + "; label \"y(x), " + lab.str() + " kPa\"; op " + op + "; table fitCurve; " + sel + " x x_1; y y_1; style lines; group " + g + "; } ";
    }
    //  The held-out points may sit at another pressure than the fitted ones: one series, no pressure select.
    if (held)
        s += "{ name held; label \"held out (predicted, never fitted)\"; op " + op
           + "; table fitPoints; select { heldOut 1; } x x_1; y measured; style markers; group held; } ";
    return s + "); }\n" + yx + "); }\n";
}

//  A fit is only as good as the vapour pressures under it: the fitted pair
//  absorbs any error in them.  Said in the verdict when a constituent's
//  vapour pressure is an estimate, and the y the fit does NOT judge is said
//  every time (R3, R5).
std::string FitParameters::verdictCaveats(const ThermoPackage& thermo)
{
    std::string out;
    for (std::size_t i = 0; i < thermo.n(); ++i)
    {
        const std::string src = thermo.comp(i).lawSource("vaporPressure", "");
        if (src.find("origin predictive") != std::string::npos || src.find("origin estimated") != std::string::npos)
            out += "    CAUTION: the vapour pressure of " + thermo.comp(i).name() + " is an ESTIMATE (" + src
                 + "); the fitted pair ABSORBS its error -- fix the vapour pressure first (props operation `vaporPressureFit` on measured data).\n";
    }
    out += "    Judged on the bubble temperature only: any vapour composition y in the data is NOT scored by this fit"
           " (compare the fitted y-x curve with it in the app).\n";
    return out;
}

} // namespace Choupo
