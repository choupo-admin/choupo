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
    See LleResidual.H.
\*---------------------------------------------------------------------------*/

#include "LleResidual.H"
#include "thermo/PropertyDomainError.H"

#include "core/Advisory.H"
#include "thermo/ThermoPackage.H"
#include "thermo/activityCoefficient/ActivityModel.H"
#include "unitOperations/flash/IsothermalFlash.H"
#include "solver/StabilityTest.H"
#include "thermo/phase/Phase.H"

#include <algorithm>
#include <cmath>
#include <iomanip>
#include <iostream>
#include <functional>
#include <map>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace lle {

const Rows* current = nullptr;

namespace {

const char* const WHO = "fitParameters(T_bubble+LLE)";
const char* const propertyVLE = "binaryVLE.T_bubble";
const char* const WHO_HE = "fitParameters(T_bubble+HE)";
const char* const WHO_TERN = "fitParameters(T_bubble+ternaryLLE)";

std::string propertyOf(const EvidenceDataset& ds)
{
    auto d = Dictionary::fromFile(ds.path);
    return d->lookupWordOrDefault("property", "");
}

//  The tie line the last even row solved, shared with the odd row.
struct Cache { bool valid = false; std::size_t tie = 0; Binodal b; };
Cache s_cache;

}  // namespace

bool isMixed(const std::string& kind) { return kind == kindMixed || kind == kindHE || kind == kindTern; }
bool isHE(const std::string& kind) { return kind == kindHE; }
bool isTern(const std::string& kind) { return kind == kindTern; }

bool inRows(const Rows& r, std::size_t k) { return r.active() && r.isRow(k); }

std::vector<EvidenceDataset> vleSets(const std::vector<EvidenceDataset>& all, bool mixed)
{
    if (!mixed) return all;
    std::vector<EvidenceDataset> out;
    for (const auto& ds : all)
    {
        const std::string p = propertyOf(ds);
        if (p == propertyLLE || p == propertyHE || p == propertyTern) continue;
        if (p != propertyVLE)
            throw std::runtime_error(std::string(WHO) + ": dataset '" + ds.path
                + "' declares `property " + p + ";`.  Under `kind "
                + kindMixed + ";` every dataset is either `" + propertyVLE
                + "` (the bubble-temperature rows) or `" + propertyLLE
                + "` (the tie lines) or `" + propertyHE + "` (the excess enthalpies, kind "
                + kindHE + ") or `" + propertyTern + "` (the ternary tie lines, kind "
                + kindTern + "); any other kind of evidence is not read"
                  " here and is refused rather than skipped.");
        out.push_back(ds);
    }
    return out;
}

std::vector<EvidenceDataset> lleSets(const std::vector<EvidenceDataset>& all)
{
    std::vector<EvidenceDataset> out;
    for (const auto& ds : all)
        if (propertyOf(ds) == propertyLLE) out.push_back(ds);
    return out;
}

std::vector<EvidenceDataset> heSets(const std::vector<EvidenceDataset>& all)
{
    std::vector<EvidenceDataset> out;
    for (const auto& ds : all)
        if (propertyOf(ds) == propertyHE) out.push_back(ds);
    return out;
}

std::vector<EvidenceDataset> ternSets(const std::vector<EvidenceDataset>& all)
{
    std::vector<EvidenceDataset> out;
    for (const auto& ds : all)
        if (propertyOf(ds) == propertyTern) out.push_back(ds);
    return out;
}

void refuseTernValidation(const EvidencePartition& part)
{
    if (!ternSets(part.validation()).empty())
        throw std::runtime_error(std::string(WHO_TERN) + ": a ternary tie-line"
            " dataset is declared `role validation`.  The ternary rows are FIT"
            " evidence (they constrain the ternary behaviour the binary data"
            " cannot); a held-out ternary verdict is not built, and the engine"
            " will not skip the dataset silently.  Declare `role fit;`.");
}

std::vector<std::string> readTernComponents(const DictPtr& resDict)
{
    if (!resDict->found("ternaryLLE"))
        throw std::runtime_error(std::string(WHO_TERN) + ": `residual { ternaryLLE"
            " { components ( a b c ); sigma <ln a>; origin \"...\"; } }` is"
            " REQUIRED.  The ternary rows are the iso-activity residuals"
            " ln(gamma_i x_i)^I - ln(gamma_i x_i)^II over sigma, dimensionless,"
            " added to the bubble-temperature rows (dT/U) in one chi2; sigma is"
            " the ln-activity difference the author judges equivalent to one"
            " standard uncertainty of a measured tie line, and the engine will"
            " not choose it.");
    auto b = resDict->subDict("ternaryLLE");
    std::vector<std::string> c;
    for (const auto& w : b->lookupWordList("components")) c.push_back(w);
    if (c.size() != 3)
        throw std::runtime_error(std::string(WHO_TERN) + ": `ternaryLLE.components`"
            " names THREE components (the system of the tie lines); got "
            + std::to_string(c.size()) + ".");
    return c;
}

scalar readSigmaTern(const DictPtr& resDict)
{
    auto b = resDict->subDict("ternaryLLE");
    if (!b->found("sigma") || !b->found("origin") || b->lookupWord("origin").empty())
        throw std::runtime_error(std::string(WHO_TERN) + ": `residual.ternaryLLE`"
            " needs BOTH `sigma <ln-activity>;` and a non-empty `origin \"...\";`"
            " (where the weight came from: the measurement's stated"
            " uncertainty propagated to ln a, or a stated engineering choice).");
    const scalar s = b->lookupScalar("sigma");
    if (!(s > 0.0 && s <= 10.0))
        throw std::runtime_error(std::string(WHO_TERN) + ": `ternaryLLE.sigma` = "
            + std::to_string(s) + " -- a ln-activity difference, in (0, 10].");
    return s;
}

void loadTern(Rows& r, const std::vector<EvidenceDataset>& sets,
              const std::vector<std::string>& comps, const std::string& label)
{
    (void)label;
    if (sets.empty()) return;
    r.ternNames = comps;
    for (const auto& ds : sets)
    {
        const auto tab = EvidencePartition::loadTable(ds, WHO_TERN);
        const int cT = tab.column("T");
        if (cT < 0)
            throw std::runtime_error(std::string(WHO_TERN) + " dataset '" + ds.path
                + "': needs a column `T` (K).");
        int c1[3], c2[3];
        for (int i = 0; i < 3; ++i)
        {
            c1[i] = tab.column("x_" + comps[i] + "_phase1");
            c2[i] = tab.column("x_" + comps[i] + "_phase2");
            if (c1[i] < 0 || c2[i] < 0)
                throw std::runtime_error(std::string(WHO_TERN) + " dataset '" + ds.path
                    + "': needs the columns x_" + comps[i] + "_phase1 and x_"
                    + comps[i] + "_phase2 (mole fraction of " + comps[i]
                    + " in each liquid).");
        }
        for (const auto& row : tab.rows)
        {
            TernTie t;
            t.T = row[static_cast<std::size_t>(cT)];
            scalar s1 = 0.0, s2 = 0.0;
            for (int i = 0; i < 3; ++i)
            {
                t.xI[i]  = row[static_cast<std::size_t>(c1[i])];
                t.xII[i] = row[static_cast<std::size_t>(c2[i])];
                if (!(t.xI[i] > 0.0) || !(t.xII[i] > 0.0))
                    throw std::runtime_error(std::string(WHO_TERN) + " dataset '" + ds.path
                        + "': a tie line at T = " + std::to_string(t.T) + " K has a"
                        " mole fraction of " + std::to_string(std::min(t.xI[i], t.xII[i]))
                        + " (" + comps[i] + ").  ln(gamma x) of zero is undefined and"
                        " the engine will not floor it: drop the tie line.");
                s1 += t.xI[i]; s2 += t.xII[i];
            }
            if (std::fabs(s1 - 1.0) > 0.02 || std::fabs(s2 - 1.0) > 0.02)
                throw std::runtime_error(std::string(WHO_TERN) + " dataset '" + ds.path
                    + "': a tie line at T = " + std::to_string(t.T) + " K has"
                    " mole fractions summing to " + std::to_string(s1) + " and "
                    + std::to_string(s2) + " (tolerance 0.02): a transcription"
                    " error or mass fractions; correct the data.");
            //  the measured compositions are renormalised to the simplex: the
            //  activity model is evaluated on mole fractions that sum to 1
            for (int i = 0; i < 3; ++i) { t.xI[i] /= s1; t.xII[i] /= s2; }
            scalar d = 0.0;
            for (int i = 0; i < 3; ++i) d = std::max(d, std::fabs(t.xI[i] - t.xII[i]));
            if (!(d > 1.0e-3))
                throw std::runtime_error(std::string(WHO_TERN) + " dataset '" + ds.path
                    + "': a tie line at T = " + std::to_string(t.T) + " K has the"
                    " same composition in both liquids -- one liquid, not a tie line.");
            r.tern.push_back(t);
        }
    }
}

void ternLnActivity(const ThermoPackage& thermo, const Rows& r, scalar T,
                    const scalar* x3, scalar* lnA3)
{
    sVector x(thermo.n(), 0.0);
    std::size_t idx[3];
    for (int i = 0; i < 3; ++i)
    {
        idx[i] = thermo.indexOf(r.ternNames[static_cast<std::size_t>(i)]);
        x[idx[i]] = x3[i];
    }
    const sVector g = thermo.activity().gamma(T, x);
    for (int i = 0; i < 3; ++i)
        lnA3[i] = std::log(g[idx[i]] * x3[i]);
}

TieLineSpec readTieLineSpec(const DictPtr& bd)
{
    const std::string who = "fitParameters(composite, tieLine)";
    if (!bd->found("tieLine"))
        throw std::runtime_error(who + ": a `kind tieLine;` block needs `tieLine {"
            " components ( a b c ); distributed <a|b|c>; sigmaX <mole fraction>;"
            " sigmaLnD <->; sigmaStability <->; origin \"...\"; }`.  Its rows are"
            " the FLASHED layer compositions, ln D of the distributed component"
            " and the tangent-plane distance of the flashed liquids; the engine"
            " chooses none of the three scales.");
    auto b = bd->subDict("tieLine");
    TieLineSpec s;
    if (!b->found("components") || (s.comps = b->lookupWordList("components")).size() != 3
        || s.comps[0] == s.comps[1] || s.comps[0] == s.comps[2] || s.comps[1] == s.comps[2])
        throw std::runtime_error(who + ": `tieLine.components` names exactly THREE"
            " distinct components (the dataset's columns are x_<component>_phase1 /"
            " x_<component>_phase2).");
    const std::string d = b->lookupWordOrDefault("distributed", "");
    const auto it = std::find(s.comps.begin(), s.comps.end(), d);
    if (it == s.comps.end())
        throw std::runtime_error(who + ": `tieLine.distributed` = '" + d + "' is not one"
            " of `components`; it names the component whose partition D ="
            " x^phase2/x^phase1 the ln D row holds.");
    s.distributed = static_cast<std::size_t>(it - s.comps.begin());
    if (!b->found("origin") || b->lookupWord("origin").empty())
        throw std::runtime_error(who + ": `tieLine` needs a non-empty `origin \"...\";`"
            " (where the three scales came from).");
    s.origin = b->lookupWord("origin");
    for (const char* key : {"sigmaX", "sigmaLnD", "sigmaStability"})
    {
        if (!b->found(key))
            throw std::runtime_error(who + ": `tieLine." + key + "` is REQUIRED (no default).");
        const scalar v = b->lookupScalar(key);
        if (!(v > 0.0 && v <= 10.0))
            throw std::runtime_error(who + ": `tieLine." + key + "` = " + std::to_string(v)
                + ", in (0, 10].");
    }
    s.sigmaX = b->lookupScalar("sigmaX");
    s.sigmaLnD = b->lookupScalar("sigmaLnD");
    s.sigmaStability = b->lookupScalar("sigmaStability");
    return s;
}

bool tieLineFlash(const ThermoPackage& thermo, const TieLineSpec& spec,
                  const TernTie& tie, scalar* unw, scalar* xI, scalar* xII,
                  scalar& tmMin)
{
    const std::size_t n = thermo.n();
    std::size_t idx[3];
    for (int i = 0; i < 3; ++i) idx[i] = thermo.indexOf(spec.comps[static_cast<std::size_t>(i)]);
    for (int q = 0; q < 5; ++q) unw[q] = penalty;
    unw[5] = 0.0;
    tmMin = 0.0;
    for (int i = 0; i < 3; ++i) { xI[i] = 0.0; xII[i] = 0.0; }

    FlashOptions opts;
    opts.phaseSet  = PhaseSet::LL;
    opts.verbosity = 0;
    FlashInput in;
    in.F = 1.0; in.T = tie.T; in.P = 101325.0;
    in.z = sVector(n, 0.0);
    for (int i = 0; i < 3; ++i) in.z[idx[i]] = 0.5 * (tie.xI[i] + tie.xII[i]);
    FlashSolution s;
    try { s = IsothermalFlash::solveCore(in, thermo, opts); }
    catch (const std::exception& e)
    {
        rethrowHardRefusal();
        if (std::string(e.what()).find("needs >= 2 liquid phases") != std::string::npos)
            throw std::runtime_error("fitParameters(composite, tieLine): the case's"
                " thermophysicalPropertySystem carries ONE liquid phase, and the"
                " tie-line block asks the liquid-liquid flash, which needs two:"
                " `liquidPhases ( { name liquid1; } { name liquid2; } );`.");
        return false;      // no verified answer at these parameters
    }
    if (!s.liquidLiquid || s.x.size() != n || s.y.size() != n) return false;
    scalar a[3], b[3], dmax = 0.0;
    for (int i = 0; i < 3; ++i)
    {
        a[i] = s.x[idx[i]]; b[i] = s.y[idx[i]];
        dmax = std::max(dmax, std::fabs(a[i] - b[i]));
    }
    if (!(dmax > 1.0e-3)) return false;
    //  the unordered pair, matched to the measured phases
    scalar dAB = 0.0, dBA = 0.0;
    for (int i = 0; i < 3; ++i)
    {
        dAB += std::fabs(a[i] - tie.xI[i]) + std::fabs(b[i] - tie.xII[i]);
        dBA += std::fabs(b[i] - tie.xI[i]) + std::fabs(a[i] - tie.xII[i]);
    }
    const bool swap = dBA < dAB;
    for (int i = 0; i < 3; ++i) { xI[i] = swap ? b[i] : a[i]; xII[i] = swap ? a[i] : b[i]; }
    const std::size_t d = spec.distributed;
    if (!(xI[d] > 0.0) || !(xII[d] > 0.0) || !(tie.xI[d] > 0.0) || !(tie.xII[d] > 0.0)) return false;

    //  the four composition rows: in each layer, the two components that are
    //  not its largest measured one
    int q = 0;
    for (int layer = 0; layer < 2; ++layer)
    {
        const scalar* meas = layer == 0 ? tie.xI : tie.xII;
        const scalar* mod  = layer == 0 ? xI : xII;
        int big = 0;
        for (int i = 1; i < 3; ++i) if (meas[i] > meas[big]) big = i;
        for (int i = 0; i < 3; ++i)
            if (i != big) unw[q++] = mod[i] - meas[i];
    }
    unw[4] = std::log(xII[d] / xI[d]) - std::log(tie.xII[d] / tie.xI[d]);

    //  the stability row: Michelsen's test of each flashed liquid, with more
    //  starts than the flash's own check (binary midpoints and the centroid)
    const auto liqs = thermo.phasesOfType("liquid");
    const Phase& ph = thermo.phase(liqs.empty() ? 0 : liqs[0]);
    solver::StabilityStarts starts;
    starts.binaryMidpoints = true;
    sVector centroid(n, 0.0);
    for (int i = 0; i < 3; ++i) centroid[idx[i]] = 1.0 / 3.0;
    starts.compositions.push_back(centroid);
    for (int layer = 0; layer < 2; ++layer)
    {
        sVector x(n, 0.0);
        for (int i = 0; i < 3; ++i) x[idx[i]] = layer == 0 ? xI[i] : xII[i];
        const auto st = solver::michelsenTPD(ph, tie.T, in.P, x, -1.0e-3, 100, 1.0e-6, starts);
        tmMin = std::min(tmMin, st.tmMin);
    }
    unw[5] = std::max<scalar>(0.0, -tmMin);
    return true;
}

void refuseHEValidation(const EvidencePartition& part)
{
    if (!heSets(part.validation()).empty())
        throw std::runtime_error(std::string(WHO_HE) + ": an excess-enthalpy dataset"
            " is declared `role validation`.  H^E rows are FIT evidence (they"
            " constrain the direction the bubble temperatures cannot); a held-out"
            " H^E verdict is not built, and the engine will not skip the dataset"
            " silently.  Declare `role fit;`.");
}

scalar readSigmaHE(const DictPtr& resDict)
{
    if (!resDict->found("excessEnthalpy"))
        throw std::runtime_error(std::string(WHO_HE) + ": `residual { excessEnthalpy"
            " { sigma <J/mol>; origin \"...\"; } }` is REQUIRED.  The H^E rows are"
            " (H^E_model - H^E_measured)/sigma, dimensionless, added to the"
            " bubble-temperature rows (dT/U) in one chi2; sigma is the J/mol the"
            " author judges equivalent to one standard uncertainty of a"
            " calorimetric heat of mixing, and the engine will not choose it.");
    auto b = resDict->subDict("excessEnthalpy");
    if (!b->found("sigma") || !b->found("origin") || b->lookupWord("origin").empty())
        throw std::runtime_error(std::string(WHO_HE) + ": `residual.excessEnthalpy`"
            " needs BOTH `sigma <J/mol>;` and a non-empty `origin \"...\";` (where"
            " the weight came from: the measurement's stated uncertainty, a"
            " stated engineering choice).");
    const scalar s = b->lookupScalar("sigma");
    if (!(s > 0.0 && s <= 1.0e4))
        throw std::runtime_error(std::string(WHO_HE) + ": `excessEnthalpy.sigma` = "
            + std::to_string(s) + " -- J/mol, in (0, 10000].");
    return s;
}

void loadHE(Rows& r, const std::vector<EvidenceDataset>& sets,
            const std::string& comp1, const std::string& label)
{
    if (sets.empty()) return;
    if (comp1.empty())
        throw std::runtime_error(std::string(WHO_HE) + ": `residual.components`"
            " must name the pair -- the H^E mole fractions are those of the"
            " FIRST component named.");
    const std::vector<std::string> tNames{"T", "temperature"};
    const std::vector<std::string> xNames{"x_" + comp1, "x[" + comp1 + "]"};
    const std::vector<std::string> hNames{"H_E", "HE", "excessEnthalpy"};
    for (const auto& pt : EvidencePartition::loadAll(sets, tNames, xNames, label, hNames))
    {
        if (!pt.hasZ())
            throw std::runtime_error(std::string(WHO_HE) + ": an H^E dataset needs"
                " the columns T, x[" + comp1 + "] and H_E (J/mol of mixture).");
        if (!(pt.y > 0.0 && pt.y < 1.0))
            throw std::runtime_error(std::string(WHO_HE) + ": an H^E row at x = "
                + std::to_string(pt.y) + " is a pure component (H^E = 0 by"
                  " definition) and constrains nothing: extract with --interior-only.");
        r.he.push_back(HeRow{pt.x, pt.y, pt.z});
    }
}

scalar readSigma(const DictPtr& resDict, bool relative)
{
    if (!resDict->found("liquidLiquid"))
        throw std::runtime_error(std::string(WHO) + ": `residual { liquidLiquid"
            " { sigma <x>; origin \"...\"; } }` is REQUIRED.  The tie-line rows"
            " are (x_model - x_measured)/sigma, a dimensionless number added to"
            " the bubble-temperature rows (dT/U) in one chi2; sigma is the mole"
            " fraction the author judges equivalent to one standard uncertainty"
            " of the binodal measurement, and the engine will not choose a"
            " scale for the two kinds of evidence.");
    auto b = resDict->subDict("liquidLiquid");
    if (relative)
    {
        if (!b->found("sigmaRelative") || !b->found("origin"))
            throw std::runtime_error(std::string(WHO) + ": under `objective { scale"
                " { binodal relative; } }` (the default) `residual.liquidLiquid`"
                " needs BOTH `sigmaRelative <fraction>;` (the relative uncertainty"
                " of one tie-line composition, dimensionless) and `origin \"...\";`;"
                " or declare `scale { binodal absolute; }` and keep `sigma`.");
        const scalar sr = b->lookupScalar("sigmaRelative");
        if (!(sr > 0.0 && sr <= 1.0) || b->lookupWord("origin").empty())
            throw std::runtime_error(std::string(WHO) + ": `liquidLiquid.sigmaRelative`"
                " is a fraction in (0, 1] and `origin` may not be empty.");
        return sr;
    }
    if (!b->found("sigma") || !b->found("origin"))
        throw std::runtime_error(std::string(WHO) + ": `residual.liquidLiquid`"
            " needs BOTH `sigma <mole fraction>;` and `origin \"...\";` (where"
            " that weight came from -- the measurement's own uncertainty, a"
            " stated engineering choice); a weight with no provenance cannot"
            " be told from one tuned after the fit.");
    const scalar s = b->lookupScalar("sigma");
    if (!(s > 0.0 && s < 1.0))
        throw std::runtime_error(std::string(WHO) + ": `liquidLiquid.sigma` ="
            " " + std::to_string(s) + " -- a mole fraction in (0, 1).");
    if (b->lookupWord("origin").empty())
        throw std::runtime_error(std::string(WHO) + ": `liquidLiquid.origin`"
            " is empty; an empty provenance is not a provenance.");
    return s;
}

void requireFitMode(const std::string& kind, bool evalMode,
                    const std::string& weighting)
{
    if (!isMixed(kind)) return;
    if (evalMode)
        throw std::runtime_error(std::string(WHO) + ": the tie-line residual is"
            " a FIT residual; mode evaluate scores the bubble-temperature"
            " kinds only.");
    if (weighting != "uncertainty")
        throw std::runtime_error(std::string(WHO) + ": mixed evidence needs"
            " `weighting uncertainty;`.  Bubble temperatures (kelvin) and"
            " binodal mole fractions cannot be added unweighted; with `"
            "uncertainty` both enter as dimensionless (dT/U and dx/sigma) and"
            " the weights are the ones the author declared.");
}

Rows load(const std::vector<EvidenceDataset>& sets, const std::string& comp1,
          scalar sigma, std::size_t first, const std::string& label, bool relative)
{
    Rows r;
    r.first = first;
    r.sigma = sigma;
    r.relative = relative;
    if (sets.empty()) return r;
    if (comp1.empty())
        throw std::runtime_error(std::string(WHO) + ": `residual.components`"
            " must name the pair -- the tie-line mole fractions are those of"
            " the FIRST component named.");
    const std::vector<std::string> tNames{"T", "temperature"};
    const std::vector<std::string> loNames{"x_" + comp1 + "_phase1", "x[" + comp1 + "]_phase1"};
    const std::vector<std::string> hiNames{"x_" + comp1 + "_phase2", "x[" + comp1 + "]_phase2"};
    for (const auto& pt : EvidencePartition::loadAll(sets, tNames, loNames, label, hiNames))
    {
        if (!pt.hasZ())
            throw std::runtime_error(std::string(WHO) + ": a tie-line dataset"
                " needs the columns T, x_" + comp1 + "_phase1 and x_" + comp1
                + "_phase2 (the mole fraction of " + comp1 + " in each liquid).");
        Tie t;
        t.T = pt.x;
        t.xLo = std::min(pt.y, pt.z);
        t.xHi = std::max(pt.y, pt.z);
        if (!(t.xHi - t.xLo > 1.0e-3))
            throw std::runtime_error(std::string(WHO) + ": a tie line at T = "
                + std::to_string(t.T) + " K has both liquids at x = "
                + std::to_string(t.xLo) + " -- that is one liquid, not a tie"
                  " line.");
        if (relative && !(t.xLo > 0.0))
            throw std::runtime_error(std::string(WHO) + ": a tie line at T = "
                + std::to_string(t.T) + " K has a measured mole fraction of "
                + std::to_string(t.xLo) + ".  A RELATIVE error against zero is"
                  " undefined and the engine will not floor it: declare `objective"
                  " { scale { binodal absolute; } }`, or drop the tie line.");
        r.ties.push_back(t);
    }
    return r;
}

void append(const Rows& r, sVector& xExp, sVector& tExp, sVector& pExp)
{
    for (const auto& t : r.ties)
        for (const scalar x : {t.xLo, t.xHi})
        {
            xExp.push_back(x);
            tExp.push_back(t.T);        // the tie's temperature (the validity span reads it)
            pExp.push_back(101325.0);   // unused: the liquid-liquid flash is liquid-only
        }
    for (const auto& h : r.he)
    {
        xExp.push_back(h.x);
        tExp.push_back(h.T);
        pExp.push_back(101325.0);       // unused: H^E is a liquid property at T, x
    }
    for (const auto& t : r.tern)
        for (int i = 0; i < 3; ++i)
        {
            xExp.push_back(t.xI[0]);    // placeholder (the first named component): the row reads the tie line itself
            tExp.push_back(t.T);
            pExp.push_back(101325.0);   // unused: liquid-phase activity at T, x
        }
}

sVector head(const sVector& v, const Rows& r)
{
    if (!r.active()) return v;
    return sVector(v.begin(), v.begin() + static_cast<std::ptrdiff_t>(r.first));
}

sVector withRows(sVector w, const Rows& r)
{
    if (!r.active()) return w;
    if (w.size() != r.first)
        throw std::runtime_error(std::string(WHO) + ": " + std::to_string(w.size())
            + " bubble weights for " + std::to_string(r.first)
            + " bubble rows (internal).");
    w.insert(w.end(), 2 * r.ties.size(), 1.0 / r.sigma);
    w.insert(w.end(), r.he.size(), 1.0 / r.sigmaHE);
    w.insert(w.end(), 3 * r.tern.size(), 1.0 / r.sigmaTern);
    return w;
}

Binodal solveTie(const ThermoPackage& thermo, scalar T, scalar xLo, scalar xHi,
                 std::size_t i1, std::size_t i2)
{
    Binodal out;
    FlashOptions opts;
    opts.phaseSet  = PhaseSet::LL;
    opts.verbosity = 0;
    //  The tie line is the same for any feed inside the model's gap; the
    //  measured pair brackets where the gap is, so feeds are taken between
    //  its two compositions, the middle first.
    for (const scalar f : {0.5, 0.25, 0.75, 0.1, 0.9})
    {
        FlashInput in;
        in.F = 1.0;
        in.T = T;
        in.P = 101325.0;
        in.z = sVector(thermo.n(), 0.0);
        const scalar z1 = xLo + f * (xHi - xLo);
        in.z[i1] = z1;
        in.z[i2] = 1.0 - z1;
        try
        {
            const FlashSolution s = IsothermalFlash::solveCore(in, thermo, opts);
            if (s.liquidLiquid && s.x.size() == thermo.n() && s.y.size() == thermo.n()
                && std::fabs(s.x[i1] - s.y[i1]) > 1.0e-3)
            {
                out.split = true;
                out.xLo = std::min(s.x[i1], s.y[i1]);
                out.xHi = std::max(s.x[i1], s.y[i1]);
                return out;
            }
        }
        catch (const std::exception& e)
        {
            rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
            //  ONE liquid in the package is a property of the CASE, not of a
            //  feed: refuse by name instead of reading it as "no split".
            if (std::string(e.what()).find("needs >= 2 liquid phases") != std::string::npos)
                throw std::runtime_error(std::string(WHO) + ": the case's"
                    " thermophysicalPropertySystem carries ONE liquid phase, and the"
                    " tie-line residual asks the liquid-liquid flash, which needs"
                    " two.  Declare them as binary01_lle_water_nbutanol does:"
                    " `equilibrium { formulation gammaGamma; liquid { activityModel"
                    " { ... } } liquidPhases ( { name liquid1; } { name liquid2; } );"
                    " vapour { fugacityModel idealGas; } }` (both liquids share the"
                    " one activity model, so the pair being fitted is one number).");
            /* any other failure: a feed with no answer -- try the next */
        }
    }
    return out;
}

scalar row(const ThermoPackage& thermo, const Rows& r, std::size_t k,
           std::size_t i1, std::size_t i2, const sVector* weights)
{
    const std::size_t j = k - r.first;
    if (j >= 2 * r.ties.size() + r.he.size())
    {
        //  a ternary row: the iso-activity residual of component i of tie t,
        //  ln(gamma_i x_i)^I - ln(gamma_i x_i)^II, from the full package.
        const std::size_t q = j - 2 * r.ties.size() - r.he.size();
        const TernTie& tt = r.tern[q / 3];
        const std::size_t i = q % 3;
        scalar a1[3], a2[3];
        try
        {
            ternLnActivity(thermo, r, tt.T, tt.xI, a1);
            ternLnActivity(thermo, r, tt.T, tt.xII, a2);
        }
        catch (const std::exception&) { return penalty; }
        const scalar d = a1[i] - a2[i];
        if (!std::isfinite(d)) return penalty;
        if (!weights) return d;
        return d * (*weights)[k];
    }
    if (j >= 2 * r.ties.size())
    {
        //  an H^E row: the model's own excess enthalpy at (T, x), J/mol of
        //  mixture, from the SAME activity model that gives the bubble points.
        const HeRow& h = r.he[j - 2 * r.ties.size()];
        sVector x(thermo.n(), 0.0);
        x[i1] = h.x;
        x[i2] = 1.0 - h.x;
        const scalar model = thermo.activity().excessEnthalpy(h.T, x);
        if (!std::isfinite(model)) return penalty;
        if (!weights) return model - h.hE;
        return (model - h.hE) * (*weights)[k];
    }
    const std::size_t t = j / 2;
    const bool hi = (j % 2) == 1;
    if (!hi || !s_cache.valid || s_cache.tie != t)
    {
        s_cache.b = solveTie(thermo, r.ties[t].T, r.ties[t].xLo, r.ties[t].xHi, i1, i2);
        s_cache.tie = t;
        s_cache.valid = true;
    }
    if (!s_cache.b.split) return penalty;
    const scalar meas  = hi ? r.ties[t].xHi : r.ties[t].xLo;
    const scalar model = hi ? s_cache.b.xHi : s_cache.b.xLo;
    //  unweighted = the physical dx; weighted = the scaled row of the objective
    if (!weights) return model - meas;
    return (model - meas) * (*weights)[k] / (r.relative ? meas : 1.0);
}

void requireSplitAtStart(const Rows& r, const sVector& res)
{
    if (r.ties.empty()) return;
    std::size_t nBad = 0;
    for (std::size_t t = 0; t < r.ties.size(); ++t)
        if (std::fabs(res[r.first + 2 * t]) >= 9.99e2) ++nBad;
    if (nBad == r.ties.size())
        throw std::runtime_error(std::string(WHO) + ": at the STARTING parameters"
            " the model predicts ONE liquid at all " + std::to_string(nBad)
            + " measured tie line(s).  The penalty for a missing split is flat,"
              " so the search has no gradient to follow and would not move.  A"
              " start that splits nothing cannot locate the gap: begin from"
              " parameters that predict a split (a literature pair, or a hand"
              " choice with the right sign of the interaction) -- an ideal"
              " start (all zero) never does.");
    if (nBad > 0)
        std::cerr << "[fitParameters] LLE: at the starting parameters the model"
                     " leaves " << nBad << " of " << r.ties.size()
                  << " measured tie line(s) as ONE liquid (penalised rows); the"
                     " fit proceeds on the others.\n";
}

bool startThatSplits(const Rows& r, const sVector& res,
                     const std::vector<std::string>& paths,
                     const std::vector<std::size_t>& which,
                     const sVector& lo, const sVector& hi, sVector& v,
                     const std::function<sVector(const sVector&)>& residualsAt,
                     std::ostream& os, std::size_t* tried)
{
    if (tried) *tried = 0;
    if (r.ties.empty()) return false;
    auto count = [&](const sVector& rr, scalar& sse)
    {
        std::size_t n = 0; sse = 0.0;
        for (std::size_t t = 0; t < r.ties.size(); ++t)
        {
            const scalar a = rr[r.first + 2 * t], b = rr[r.first + 2 * t + 1];
            if (std::fabs(a) >= 9.99e2 || std::fabs(b) >= 9.99e2) continue;
            ++n; sse += a * a + b * b;
        }
        return n;
    };
    scalar sse0 = 0.0;
    if (count(res, sse0) > 0) { requireSplitAtStart(r, res); return false; }

    //  the scannable axes: the energy parameters, each on its own range
    struct Axis { std::size_t i; scalar a, b; };
    std::vector<Axis> axes;
    for (std::size_t i : which)
    {
        const std::string key = paths[i].substr(paths[i].rfind('.') + 1);
        scalar cap = 0.0;
        if (key.rfind("b_", 0) == 0) cap = 3000.0;
        else if (key.rfind("a_", 0) == 0) cap = 10.0;
        else if (key.rfind("A_", 0) == 0) cap = 25000.0;
        else continue;
        const scalar a = std::max(lo[i], -cap), b = std::min(hi[i], cap);
        if (b > a) axes.push_back({i, a, b});
    }
    if (axes.empty() || axes.size() > 6) { requireSplitAtStart(r, res); return false; }
    const std::size_t m = axes.size() <= 2 ? 13 : axes.size() == 3 ? 7 : axes.size() == 4 ? 5 : 3;
    std::size_t total = 1;
    for (std::size_t q = 0; q < axes.size(); ++q) total *= m;
    sVector best; std::size_t bestN = 0; scalar bestSse = 0.0; std::size_t nTried = 0;
    for (std::size_t g = 0; g < total; ++g)
    {
        sVector trial = v;
        std::size_t rem = g;
        for (const Axis& ax : axes)
        {
            trial[ax.i] = ax.a + (ax.b - ax.a) * static_cast<scalar>(rem % m) / static_cast<scalar>(m - 1);
            rem /= m;
        }
        sVector rr;
        try { rr = residualsAt(trial); } catch (...) { continue; }
        ++nTried;
        scalar sse = 0.0;
        const std::size_t n = count(rr, sse);
        if (n > bestN || (n == bestN && n > 0 && sse < bestSse)) { bestN = n; bestSse = sse; best = trial; }
    }
    if (tried) *tried = nTried;
    if (bestN == 0)
        throw std::runtime_error(std::string(WHO) + ": at the STARTING parameters the model"
            " predicts ONE liquid at all " + std::to_string(r.ties.size()) + " measured tie"
            " line(s), and the engine's own start scan (" + std::to_string(nTried) + " starts on"
            " a grid of the pair's free energy parameters, inside their bounds) found none that"
            " splits.  Widen the bounds of the pair's b (or a) parameters, or check that the"
            " package declares two `liquidPhases` and that the dataset names this pair.");
    os << "\n  START SCAN (an ANNOUNCED numerical aid, never a datum): the declared start leaves ONE"
          " liquid at all " << r.ties.size() << " measured tie line(s); a flat penalty gives the"
          " search no gradient.\n    " << nTried << " starts tried on a grid of";
    for (const Axis& ax : axes) os << " " << paths[ax.i].substr(paths[ax.i].rfind('.') + 1) << " [" << ax.a << ", " << ax.b << "]";
    os << "; the fit starts from\n";
    for (const Axis& ax : axes)
        os << "      " << paths[ax.i] << " = " << best[ax.i] << "   (declared " << v[ax.i] << ")\n";
    os << "    which splits " << bestN << " of " << r.ties.size() << " tie line(s).  The fitted values are"
          " the result; this start only lets the search begin.\n";
    v = best;
    return true;
}

namespace {
void addBranch(Branch& b, scalar dx, scalar meas)
{
    ++b.n;
    b.aad += std::fabs(dx);
    b.max = std::max(b.max, std::fabs(dx));
    if (meas > 0.0)
    {
        const scalar rel = std::fabs(dx) / meas;
        b.relAad += rel;
        b.relMax = std::max(b.relMax, rel);
    }
    else ++b.relSkipped;
}
void closeBranch(Branch& b)
{
    const std::size_t nRel = b.n - b.relSkipped;
    b.relAad = nRel ? b.relAad / static_cast<scalar>(nRel) : 0.0;
    b.aad    = b.n ? b.aad / static_cast<scalar>(b.n) : 0.0;
}
}  // namespace

Stats statsOf(const Rows& r, const sVector& u)
{
    Stats s;
    s.ties = r.ties.size();
    std::size_t n = 0;
    scalar sum = 0.0;
    for (std::size_t t = 0; t < r.ties.size(); ++t)
    {
        const scalar a = u[r.first + 2 * t], b = u[r.first + 2 * t + 1];
        if (std::fabs(a) >= 9.99e2 || std::fabs(b) >= 9.99e2) { ++s.penalisedTies; continue; }
        sum += std::fabs(a) + std::fabs(b);
        n += 2;
        s.maxAbs = std::max(s.maxAbs, std::max(std::fabs(a), std::fabs(b)));
        addBranch(s.lean, a, r.ties[t].xLo);
        addBranch(s.rich, b, r.ties[t].xHi);
    }
    s.aad = n ? sum / static_cast<scalar>(n) : 0.0;
    closeBranch(s.lean); closeBranch(s.rich);
    //  the H^E rows (unweighted: J/mol), reported apart from the tie lines
    scalar hs = 0.0;
    for (std::size_t j = 0; j < r.he.size(); ++j)
    {
        const scalar d = std::fabs(u[r.heFirst() + j]);
        if (d >= 9.99e2 && d == penalty) continue;
        ++s.heN;
        hs += d;
        s.heMax = std::max(s.heMax, d);
        const scalar rel = d / std::max(std::fabs(r.he[j].hE), 1.0);
        s.heMaxRel = std::max(s.heMaxRel, rel);
    }
    s.heAad = s.heN ? hs / static_cast<scalar>(s.heN) : 0.0;
    //  the ternary rows (unweighted: ln-activity differences), per tie line
    scalar ts = 0.0;
    for (std::size_t q = 0; q < r.tern.size(); ++q)
        for (std::size_t i = 0; i < 3; ++i)
        {
            const scalar d = std::fabs(u[r.ternFirst() + 3 * q + i]);
            if (d >= 9.99e2 && d == penalty) continue;
            ++s.ternN;
            ts += d;
            s.ternMax = std::max(s.ternMax, d);
        }
    s.ternAad = s.ternN ? ts / static_cast<scalar>(s.ternN) : 0.0;
    return s;
}

void printTern(std::ostream& os, const Stats& s, const std::string& label)
{
    if (s.ternN == 0) return;
    os << "    " << label << "  (" << s.ternN / 3 << " tie lines, " << s.ternN
       << " rows)   mean |d ln a| " << std::fixed << std::setprecision(4)
       << s.ternAad << "   max " << s.ternMax << "\n";
}

void printHE(std::ostream& os, const Stats& s, const std::string& label)
{
    if (s.heN == 0) return;
    os << "    " << label << "  (" << s.heN << " rows)   mean |dH^E| "
       << std::fixed << std::setprecision(2) << s.heAad << " J/mol   max "
       << s.heMax << " J/mol\n";
}

void printBranches(std::ostream& os, const Stats& s, const std::string& label)
{
    os << "    " << label << "  (" << s.ties << " tie lines, one liquid predicted at "
       << s.penalisedTies << ")\n"
       << "      liquid        mean |dx|    max |dx|   mean |dx|/x   max |dx|/x\n";
    auto row = [&](const char* name, const Branch& b) {
        os << "      " << std::left << std::setw(12) << name << std::right << std::fixed
           << std::setprecision(5) << std::setw(10) << b.aad << std::setw(12) << b.max
           << std::setprecision(4) << std::setw(13) << b.relAad << std::setw(13) << b.relMax
           << (b.relSkipped ? "   (relative: " + std::to_string(b.relSkipped) + " zero-valued rows left out)" : "")
           << "\n";
    };
    row("lean", s.lean);
    row("rich", s.rich);
}

Stats heldOut(const ThermoPackage& thermo, const Rows& r, std::size_t i1,
              std::size_t i2, int verbosity, scalar band)
{
    Stats s;
    s.ties = r.ties.size();
    scalar sum = 0.0;
    std::size_t n = 0;
    for (const auto& t : r.ties)
    {
        const Binodal b = solveTie(thermo, t.T, t.xLo, t.xHi, i1, i2);
        if (!b.split)
        {
            ++s.penalisedTies;
            std::cerr << "[fitParameters] LLE held-out: at T = " << t.T
                      << " K two liquids were MEASURED (x = " << t.xLo << " | "
                      << t.xHi << ") and the fitted model predicts ONE.\n";
            continue;
        }
        const scalar da = std::fabs(b.xLo - t.xLo), db = std::fabs(b.xHi - t.xHi);
        sum += da + db;
        n += 2;
        s.maxAbs = std::max(s.maxAbs, std::max(da, db));
        addBranch(s.lean, b.xLo - t.xLo, t.xLo);
        addBranch(s.rich, b.xHi - t.xHi, t.xHi);
        if (verbosity >= 3)
            std::cout << "      [LLE held-out] T = " << t.T << " K  measured "
                      << t.xLo << " | " << t.xHi << "  model " << b.xLo << " | "
                      << b.xHi << "\n";
    }
    s.aad = n ? sum / static_cast<scalar>(n) : 0.0;
    closeBranch(s.lean); closeBranch(s.rich);
    //  THE HELD-OUT TIE LINES, in words: a tie line the model leaves ONE
    //  liquid was named above and is a MISS of the verdict, never a skip.
    if (verbosity >= 2)
        std::cout << "\n  HELD-OUT TIE LINES\n"
                  << "    tie lines   " << s.ties << "   (one liquid predicted at "
                  << s.penalisedTies << ")\n"
                  << "    AAD         " << std::fixed << std::setprecision(5)
                  << s.aad << "   (mole fraction, band " << band
                  << " declared before the fit)\n";
    return s;
}

void publish(std::map<std::string, scalar>& diag, const Rows& fit,
             const sVector& u)
{
    if (!fit.active()) return;
    const Stats s = statsOf(fit, u);
    if (!fit.he.empty())
    {
        diag["he_n"]       = static_cast<scalar>(s.heN);
        diag["he_aad_Jmol"] = s.heAad;
        diag["he_max_Jmol"] = s.heMax;
    }
    if (!fit.tern.empty())
    {
        diag["tern_n_ties"]     = static_cast<scalar>(s.ternN / 3);
        diag["tern_aad_lna"]    = s.ternAad;
        diag["tern_max_lna"]    = s.ternMax;
    }
    if (fit.ties.empty()) return;
    diag["lle_n_ties"]            = static_cast<scalar>(s.ties);
    diag["lle_penalised_ties"]    = static_cast<scalar>(s.penalisedTies);
    diag["lle_aad_dx"]            = s.aad;
    diag["lle_max_abs_dx"]        = s.maxAbs;
    diag["lle_rel_aad_lean"] = s.lean.relAad; diag["lle_rel_max_lean"] = s.lean.relMax;
    diag["lle_rel_aad_rich"] = s.rich.relAad; diag["lle_rel_max_rich"] = s.rich.relMax;
    if (s.penalisedTies > 0)
        std::cerr << "[fitParameters] LLE: " << s.penalisedTies << " of "
                  << s.ties << " fit tie line(s) are ONE liquid in the fitted"
                     " model (penalised rows, excluded from the statistics).\n";
}

void publishHeldOut(std::map<std::string, scalar>& diag, const Stats& held)
{
    diag["lle_n_ties_heldout"]         = static_cast<scalar>(held.ties);
    diag["lle_penalised_ties_heldout"] = static_cast<scalar>(held.penalisedTies);
    diag["lle_aad_dx_heldout"]         = held.aad;
    diag["lle_rel_aad_lean_heldout"] = held.lean.relAad; diag["lle_rel_max_lean_heldout"] = held.lean.relMax;
    diag["lle_rel_aad_rich_heldout"] = held.rich.relAad; diag["lle_rel_max_rich_heldout"] = held.rich.relMax;
}

void requireBands(const EvidencePartition& part, bool bubbleHeldOut, bool lleHeldOut)
{
    if (lleHeldOut && !part.hasLleBand())
        throw std::runtime_error(std::string(WHO) + ": a held-out tie-line"
            " dataset is declared and `acceptance { maxLLE <x>; }` is not.  The"
            " band for the binodal (mean absolute deviation of the mole"
            " fractions) must be declared BEFORE the fit like `maxAAD`; with"
            " none the held-out deviation would be reported with no verdict"
            " and could be read as agreement.");
    if (bubbleHeldOut && !part.hasAcceptance())
        return;   // the bubble rule's own heldOutPerformed, unchanged
}

std::string verdict(const EvidencePartition& part, const std::string& bubbleVerdict,
                    bool bubbleHeldOut, bool lleHeldOut, const Stats& held)
{
    if (!lleHeldOut) return bubbleVerdict;
    //  the binodal band, and a missing split is a miss, named by the run
    const bool lleOk = held.penalisedTies == 0 && held.aad <= part.lleBand();
    if (!lleOk) return "notValidated";
    if (!bubbleHeldOut) return "validated";   // the band declared for the binodal alone
    return bubbleVerdict;
}

PublishedTable fitPointsTable(const ThermoPackage& thermo, const Rows& r,
                              std::size_t i1, std::size_t i2)
{
    PublishedTable tab;
    tab.name = "fitPointsLLE";
    tab.description = "one row per tie line: the measured binodal compositions"
                      " and the fitted ones (NaN where the model leaves one liquid)";
    tab.columns.push_back({ "tie", "-" });
    tab.columns.push_back({ "T_K", "K" });
    tab.columns.push_back({ "x_lo_measured", "-" });
    tab.columns.push_back({ "x_lo_model", "-" });
    tab.columns.push_back({ "x_hi_measured", "-" });
    tab.columns.push_back({ "x_hi_model", "-" });
    std::size_t k = 0;
    for (const auto& t : r.ties)
    {
        const Binodal b = solveTie(thermo, t.T, t.xLo, t.xHi, i1, i2);
        const scalar nan = std::nan("");
        tab.rows.push_back({ static_cast<scalar>(++k), t.T, t.xLo,
                             b.split ? b.xLo : nan, t.xHi, b.split ? b.xHi : nan });
    }
    return tab;
}

PublishedTable fitPointsTableTern(const ThermoPackage& thermo, const Rows& r)
{
    PublishedTable tab;
    tab.name = "fitPointsTernary";
    tab.description = "one row per measured ternary tie line and component (index in"
                      " the declared components): ln(gamma x) in liquid I and II at the"
                      " measured compositions, from the fitted package; equal at"
                      " equilibrium";
    tab.columns.push_back({ "tie", "-" });
    tab.columns.push_back({ "T_K", "K" });
    tab.columns.push_back({ "component", "-" });
    tab.columns.push_back({ "lnA_I", "-" });
    tab.columns.push_back({ "lnA_II", "-" });
    for (std::size_t q = 0; q < r.tern.size(); ++q)
    {
        scalar a1[3], a2[3];
        ternLnActivity(thermo, r, r.tern[q].T, r.tern[q].xI, a1);
        ternLnActivity(thermo, r, r.tern[q].T, r.tern[q].xII, a2);
        for (int i = 0; i < 3; ++i)
            tab.rows.push_back({ static_cast<scalar>(q + 1), r.tern[q].T,
                                 static_cast<scalar>(i + 1), a1[i], a2[i] });
    }
    return tab;
}

PublishedTable fitPointsTableHE(const ThermoPackage& thermo, const Rows& r,
                                std::size_t i1, std::size_t i2)
{
    PublishedTable tab;
    tab.name = "fitPointsHE";
    tab.description = "one row per measured excess enthalpy: the measurement and the"
                      " fitted model's H^E at the same T and x (J/mol of mixture)";
    tab.columns.push_back({ "T_K", "K" });
    tab.columns.push_back({ "x", "-" });
    tab.columns.push_back({ "HE_measured", "J/mol" });
    tab.columns.push_back({ "HE_model", "J/mol" });
    for (const auto& h : r.he)
    {
        sVector x(thermo.n(), 0.0);
        x[i1] = h.x;
        x[i2] = 1.0 - h.x;
        tab.rows.push_back({ h.T, h.x, h.hE, thermo.activity().excessEnthalpy(h.T, x) });
    }
    return tab;
}

std::string recordBlock(const EvidencePartition& part, const Rows& fit,
                        const Stats& inSample, const Stats* held, scalar band)
{
    if (fit.ties.empty()) return {};
    scalar tlo = 1e30, thi = -1e30;
    for (const auto& t : fit.ties) { tlo = std::min(tlo, t.T); thi = std::max(thi, t.T); }
    std::ostringstream os;
    os << std::fixed;
    os << "\n    //  LIQUID-LIQUID EVIDENCE (DEV.md 4c C226): this pair was regressed\n"
          "    //  to measured binodal compositions as well as bubble temperatures,\n"
          "    //  and DECLARES that it splits the liquid.  The band was declared\n"
          "    //  before the fit; bin/curate/check_regressed_pairs.py (arm f) holds\n"
          "    //  the equation to the measured tie lines of the evidence.\n"
          "    liquidLiquid true;\n"
          "    gap\n    {\n"
       << "        ties         " << fit.ties.size() << ";\n"
       << std::setprecision(2)
       << "        T            { min " << tlo << " K; max " << thi << " K; }\n"
       << std::setprecision(6)
       << "        band_dx      " << band << ";   // mole fraction, mean |dx|, declared before the fit\n"
       << "        sigma_dx     " << fit.sigma << ";   // the weight of the tie-line rows\n";
    if (held && held->ties > 0)
        os << "        aad_dx       " << held->aad << ";   // HELD-OUT tie lines\n"
           << "        heldOutTies  " << held->ties << ";\n"
           << "        basis        heldOut;\n";
    else
        os << "        aad_dx       " << inSample.aad << ";   // IN-SAMPLE: no tie line was held out\n"
           << "        heldOutTies  0;\n"
           << "        basis        inSample;\n";
    os << "    }\n";
    (void)part;
    return os.str();
}

}  // namespace lle
}  // namespace Choupo
