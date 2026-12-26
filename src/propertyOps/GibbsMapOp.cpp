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

#include "GibbsMapOp.H"
#include "unitOperations/reactor/gibbsMethod/ElementPotential.H"
#include "unitOperations/reactor/gibbsMethod/ReactiveFlash.H"
#include "unitOperations/reactor/GibbsReactor.H"   // approachDirection: ONE home for the sign rule
#include "unitOperations/reactor/PureSolidPhase.H"  // isPureSolid: the record's own word
#include "core/Advisory.H"

#include "thermo/RecordResolver.H"
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <stdexcept>

namespace Choupo {

int GibbsMapOp::run(const DictPtr& dict, const ThermoPackage& thermo, int verbosity)
{
    // ---- elements + species (the gibbsReactor's own glass-box shape) -------
    const auto elems = dict->lookupWordList("elements");
    const std::size_t M = elems.size();

    GibbsProblem prob;
    prob.thermo = &thermo;
    std::vector<std::string> spNames;
    for (const auto& s : dict->lookupDictList("species"))
    {
        const std::string nm = s->lookupWord("name");
        std::size_t idx = thermo.n();
        for (std::size_t i = 0; i < thermo.n(); ++i)
            if (thermo.comp(i).name() == nm) { idx = i; break; }
        if (idx == thermo.n())
            throw std::runtime_error("gibbsMap: species '" + nm
                + "' is not in the thermoPackage component list");
        auto at = s->lookupList("atoms");
        if (at.size() != M)
            throw std::runtime_error("gibbsMap: species '" + nm + "' atoms list"
                " length != elements length");
        prob.compIdx.push_back(idx);
        prob.condensable.push_back(thermo.comp(idx).hasVaporPressure());
        spNames.push_back(nm);
        if (prob.A.empty()) prob.A.assign(M, {});
        for (std::size_t j = 0; j < M; ++j) prob.A[j].push_back(at[j]);
    }
    const std::size_t N = prob.compIdx.size();

    //  A PURE SOLID IS ITS OWN PHASE (2026-09-29).  A species whose record
    //  declares `referenceState pureSolid;` (graphite, a sugar) is not a
    //  member of the fluid mixture: `GibbsMethod::solve` -- the ONE home for
    //  an equilibrium that may meet a solid, and the call the gibbsReactor
    //  makes -- tests its activity and deposits it only where that exceeds
    //  one.  This op called the fluid-only `equilibrium()` until 2026-09-29,
    //  so a solid species was priced on the ideal-gas rung and its record
    //  refused the whole map.  The CSV gains an `s_<species>` column (the
    //  solid's amount, in the feed's own mole basis) for each such species
    //  and for no other, so a map with no solid writes what it always wrote.
    std::vector<bool> isSolid(N, false);
    bool anySolid = false;
    for (std::size_t i = 0; i < N; ++i)
        if (pureSolidPhase::isPureSolid(thermo.comp(prob.compIdx[i])))
            isSolid[i] = anySolid = true;
    if (anySolid && verbosity >= 1)
    {
        std::cout << "  [gibbsMap] pure solid phase(s), each its own phase at"
                     " activity one, deposited only where the solid-free"
                     " equilibrium would supersaturate it:";
        for (std::size_t i = 0; i < N; ++i) if (isSolid[i]) std::cout << " " << spNames[i];
        std::cout << "  (CSV column s_<name>: the solid's amount, feed basis)\n";
    }

    if (N <= M)
        throw std::runtime_error("gibbsMap: need more species than elements");

    // ---- feed (moles; basis-free) -> element totals -------------------------
    auto feed = dict->subDict("feed");
    prob.nIn.assign(N, 0.0);
    for (std::size_t i = 0; i < N; ++i)
        prob.nIn[i] = feed->lookupScalarOrDefault(spNames[i], 0.0);
    prob.b.assign(M, 0.0);
    for (std::size_t j = 0; j < M; ++j)
        for (std::size_t i = 0; i < N; ++i)
            prob.b[j] += prob.A[j][i] * prob.nIn[i];
    for (std::size_t j = 0; j < M; ++j)
        if (prob.b[j] <= 0.0)
            throw std::runtime_error("gibbsMap: element '" + elems[j]
                + "' has zero feed total");

    // ---- grids ---------------------------------------------------------------
    auto Tg = dict->subDict("Tgrid");
    auto Pg = dict->subDict("Pgrid");
    const scalar T0 = Tg->lookupScalar("from"), T1 = Tg->lookupScalar("to");
    const int    nT = static_cast<int>(Tg->lookupScalarOrDefault("n", 25));
    const scalar P0 = Pg->lookupScalar("from"), P1 = Pg->lookupScalar("to");
    const int    nP = static_cast<int>(Pg->lookupScalarOrDefault("n", 25));
    const bool   logP = Pg->found("log")
                      && Pg->lookupWordOrDefault("log", "false") == "true";

    ElementPotential solver;

    //  THE CASE DECLARES A MAGNITUDE; THE ENGINE ASSIGNS THE DIRECTION, per
    //  cell (Vitor, 2026-09-26; the rule has ONE home,
    //  `GibbsReactor::approachDirection`, and the map calls it at every
    //  (T, P) because the thermicity is read at each cell's own T).  A
    //  negative value is an invalid magnitude, refused by name; the KPI
    //  suffix `_dT<n>` carries the DECLARED magnitude, and the CSV's
    //  `deltaT_K` column carries the SIGNED value each cell was solved with.
    const scalar dTmagnitude = dict->lookupTemperatureDifferenceOrDefault("temperatureApproach", 0.0);
    if (dTmagnitude < 0.0)
    {
        std::ostringstream m;
        m << "gibbsMap: 'temperatureApproach' must be a MAGNITUDE (>= 0 K);"
             " got " << dTmagnitude << ".  Declare the SIZE of the approach;"
             " the engine assigns its sign from the reaction's thermochemistry"
             " at each cell (T + dT for an exothermic overall transformation,"
             " T - dT for an endothermic one) and announces which it chose.";
        throw std::runtime_error(m.str());
    }
    prob.dTapproach = 0.0;
    const int dTtag = static_cast<int>(std::lround(dTmagnitude));
    if (dTmagnitude != 0.0 && verbosity >= 1)
        std::cout << "  [gibbsMap] temperatureApproach = " << dTmagnitude
                  << " K (a MAGNITUDE; the engine assigns the direction at"
                     " each cell from the thermicity of the overall"
                     " transformation at that cell's T, and reports the tally"
                     " below) -- REACTION equilibrium at T +/- dT, physical"
                     " state at T.  Empirical, calibrated, GLOBAL (cannot"
                     " resolve per-reaction approaches); 0 = true"
                     " equilibrium.\n";
    int nExo = 0, nEndo = 0, nUndet = 0;
    std::string firstDirectionMessage;
    auto resolveDirection = [&](scalar T) {
        if (dTmagnitude <= 0.0) { prob.dTapproach = 0.0; return; }
        const auto dir = GibbsReactor::approachDirection(solver, prob, T, dTmagnitude);
        prob.dTapproach = dir.sign * dTmagnitude;
        if (!dir.determined) ++nUndet; else if (dir.sign > 0) ++nExo; else ++nEndo;
        if (firstDirectionMessage.empty()) firstDirectionMessage = dir.message;
    };

    //  A CELL IS THE EQUILIBRIUM OR IT IS NOT CONVERGED (C1067).  The
    //  element-potential kernel condenses ONE pure liquid; where it leaves a
    //  condensable supersaturated its gas is not the equilibrium, and until
    //  this change the map wrote that gas with `converged 1` (benzene +
    //  propylene at 500 K and 10 bar) under a count.  Such a cell is solved
    //  again by `reactiveFlash`, which carries a liquid of several species;
    //  if that answer too leaves one supersaturated, or does not converge,
    //  the cell is NOT converged, with that as its cause.
    int nMixedLiquid = 0;
    ReactiveFlash mixedLiquid;
    //  A solve that REFUSES (a cold gas that all but vanishes beside solid
    //  carbon and liquid water) is that cell's cause, not the end of the map;
    //  a map with no converged cell at all is refused below.
    auto solveCell = [&](scalar T) -> GibbsEquilibrium
    {
        GibbsEquilibrium eq;
        try { eq = solver.solve(prob, T, {}); }
        catch (const std::exception& e)
        {
            eq.notConvergedCause = e.what();
            return eq;
        }
        if (!eq.converged || eq.supersaturatedNotCondensed.empty()) return eq;
        const std::string left = eq.supersaturatedNotCondensed;
        GibbsEquilibrium vl = mixedLiquid.solve(prob, T, {});
        if (vl.converged && vl.supersaturatedNotCondensed.empty())
        {
            ++nMixedLiquid;
            return vl;
        }
        eq.converged = false;
        eq.notConvergedCause = "a condensable stays supersaturated in the gas: "
            + left + "; neither one pure liquid nor the mixed liquid of"
              " `reactiveFlash` gave the equilibrium";
        return eq;
    };

    // ---- metric ---------------------------------------------------------------
    auto met = dict->subDict("metric");
    const std::string mtype = met->lookupWord("type");
    std::size_t mSpecies = N;      // local index into the species list
    std::size_t mElem = M;
    if (mtype == "moleFraction" || mtype == "elementYield")
    {
        const std::string target = met->lookupWord(
            mtype == "moleFraction" ? "species" : "product");
        for (std::size_t i = 0; i < N; ++i)
            if (spNames[i] == target) mSpecies = i;
        if (mSpecies == N)
            throw std::runtime_error("gibbsMap: metric target '" + target
                + "' is not in the species list");
        if (mtype == "moleFraction" && isSolid[mSpecies])
            throw std::runtime_error("gibbsMap: metric target '" + target
                + "' is a pure solid (its record declares referenceState"
                  " pureSolid), so it has no mole fraction in the fluid.  Map"
                  " its amount instead: `metric { type elementYield; product "
                + target + "; element <E>; }`.");
        if (mtype == "elementYield")
        {
            const std::string e = met->lookupWord("element");
            for (std::size_t j = 0; j < M; ++j) if (elems[j] == e) mElem = j;
            if (mElem == M)
                throw std::runtime_error("gibbsMap: metric element '" + e
                    + "' is not in the elements list");
            if (prob.A[mElem][mSpecies] <= 0.0)
                throw std::runtime_error("gibbsMap: product carries none of"
                    " the key element -- yield would be identically 0");
        }
    }
    else
        throw std::runtime_error("gibbsMap: metric type must be moleFraction"
            " or elementYield (banned: species conversion for produced"
            " species, extents -- see the forum record)");

    auto metricOf = [&](const GibbsEquilibrium& eq) -> scalar
    {
        if (mtype == "moleFraction")
            return eq.nGas[mSpecies] / eq.Ntotal_gas;
        // elementYield: atoms of E in the product / E fed -- a solid product
        // counts its deposit (its fluid amount is zero by construction)
        const scalar nP = eq.nGas[mSpecies]
            + (mSpecies < eq.nSolid.size() ? eq.nSolid[mSpecies] : 0.0);
        return prob.A[mElem][mSpecies] * nP / prob.b[mElem];
    };

    // ---- the sweep -------------------------------------------------------------
    const std::string outFile_ = dict->subDict("output")->lookupWord("file");
    records::refuseStandardsWrite("gibbsMap", "file", outFile_);
    std::ofstream csv(outFile_);
    if (!csv.is_open()) throw std::runtime_error("gibbsMap: cannot open output file");
    csv << "T_K,P_Pa,deltaT_K,converged,metric";
    for (const auto& nm : spNames) csv << ",x_" << nm;
    for (std::size_t i = 0; i < N; ++i) if (isSolid[i]) csv << ",s_" << spNames[i];
    csv << "\n" << std::scientific << std::setprecision(8);

    PublishedTable mapTab;
    mapTab.name = "map";
    mapTab.description = "one row per (T, P) cell: T, P, the pressure's index and the metric (NaN where the cell did not converge)";
    mapTab.columns = { { "T_K", "K" }, { "P_bar", "bar" }, { "iP", "-" }, { "metric", "-" } };
    pBar_.clear();
    nT_ = static_cast<std::size_t>(nT);
    metricLabel_ = mtype == "moleFraction" ? "mole fraction of " + met->lookupWord("species") + " in the gas"
                                           : "yield of " + met->lookupWord("element") + " as " + met->lookupWord("product");
    int nBad = 0;
    //  WHY a cell did not converge, as the solver said it -- the first cause
    //  seen, reported once beside the count, so "unconverged" is never a
    //  bare number (the Newton routes fill `notConvergedCause`).
    std::string firstCause;
    scalar firstBadT = 0.0, firstBadP = 0.0;
    nMixedLiquid = 0;
    for (int it = 0; it < nT; ++it)
    {
        const scalar T = T0 + (T1 - T0) * (nT > 1 ? scalar(it) / (nT - 1) : 0.0);
        for (int ip = 0; ip < nP; ++ip)
        {
            const scalar f = (nP > 1 ? scalar(ip) / (nP - 1) : 0.0);
            const scalar P = logP ? P0 * std::pow(P1 / P0, f)
                                  : P0 + (P1 - P0) * f;
            prob.P = P;
            if (it == 0) pBar_.push_back(P / 1.0e5);
            resolveDirection(T);
            const GibbsEquilibrium eq = solveCell(T);
            csv << T << "," << P << "," << prob.dTapproach << ","
                << (eq.converged ? 1 : 0) << ",";
            if (eq.converged)
            {
                csv << metricOf(eq);
                for (std::size_t i = 0; i < N; ++i)
                    csv << "," << eq.nGas[i] / eq.Ntotal_gas;
                for (std::size_t i = 0; i < N; ++i)
                    if (isSolid[i])
                        csv << "," << (i < eq.nSolid.size() ? eq.nSolid[i] : 0.0);
            }
            else
            {
                if (nBad == 0)
                {
                    firstCause = eq.notConvergedCause.empty()
                               ? eq.stopReason : eq.notConvergedCause;
                    firstBadT = T;  firstBadP = P;
                }
                ++nBad;
                csv << "nan";
                for (std::size_t i = 0; i < N; ++i) csv << ",nan";
                for (std::size_t i = 0; i < N; ++i) if (isSolid[i]) csv << ",nan";
            }
            csv << "\n";
            mapTab.rows.push_back({ T, P / 1.0e5, static_cast<scalar>(ip + 1),
                                    eq.converged ? metricOf(eq) : std::nan("") });
        }
    }
    csv.close();
    if (nBad == nT * nP)
        throw std::runtime_error("gibbsMap: none of the " + std::to_string(nBad)
            + " cells has an equilibrium; the first (T = " + std::to_string(firstBadT)
            + " K, P = " + std::to_string(firstBadP) + " Pa) says: " + firstCause);
    const int nMixedCells = nMixedLiquid;       // the grid's own; the anchors solve apart
    tables_.clear();
    tables_.push_back(std::move(mapTab));

    //  PLOT ANNOTATIONS BELONG TO THE GUI, AND ARE NAMED RATHER THAN IGNORED.
    //
    //  `industrialWindow` and `kineticBand` are drawn over this map by
    //  GibbsMapPlot.tsx.  They carry no physics and move no number computed
    //  here, so this op does not read their contents -- but the propsDict
    //  audit reports a key nothing read, and a key another DECLARED reader
    //  owns is not a mistake (DictAudit.H carves this out for exactly the
    //  GUI's layout keys).  A bare `found()` to silence the diagnostic would
    //  be the crutch the audit exists to prevent, so the op ANNOUNCES what it
    //  is deferring: the reader is told the case carries annotations this
    //  calculation ignores, and where they are drawn instead.
    {
        std::vector<std::string> guiOwned;
        for (const char* k : { "industrialWindow", "kineticBand" })
            if (dict->found(k)) { guiOwned.push_back(k);
                                  dict->noteForeignBlock(k); }
        if (!guiOwned.empty() && verbosity >= 2)
        {
            std::cout << "  [gui] " << guiOwned.size() << " plot annotation"
                      << (guiOwned.size() == 1 ? "" : "s") << " declared here"
                         " and drawn by the GUI, not used in this calculation:";
            for (const auto& k : guiOwned) std::cout << " " << k;
            std::cout << "\n";
        }
    }

    // ---- anchor KPIs (deltaT embedded in the NAME -- the goldens break loudly
    //      if someone edits the approach) ---------------------------------------
    if (dict->found("anchors"))
    {
        for (const auto& a : dict->lookupDictList("anchors"))
        {
            const scalar Ta = a->lookupScalar("T");
            const scalar Pa = a->lookupScalar("P");
            prob.P = Pa;
            resolveDirection(Ta);
            const GibbsEquilibrium eq = solveCell(Ta);
            std::ostringstream key;
            key << "metric_T" << static_cast<int>(std::lround(Ta - 273.15))
                << "C_P" << static_cast<int>(std::lround(Pa / 101325.0)) << "atm";
            if (dTtag != 0) key << "_dT" << dTtag;
            diag_[key.str()] = eq.converged ? metricOf(eq)
                                            : std::nan("");
            headline_.push_back(key.str());
        }
    }
    diag_["n_cells"]       = static_cast<scalar>(nT * nP);
    diag_["n_unconverged"] = static_cast<scalar>(nBad);
    if (dTmagnitude != 0.0)
    {
        //  The SIGNED value the engine used where every solve agreed on a
        //  direction; the declared magnitude, with the tally beside it, where
        //  the map crossed a thermicity boundary -- a single signed number
        //  would then be true of some cells and false of the rest.
        const bool uniform = (nEndo == 0 && nUndet == 0) || (nExo == 0 && nUndet == 0);
        diag_["temperatureApproach_K"] = uniform && nExo == 0 && nEndo > 0
                                       ? -dTmagnitude : dTmagnitude;
        diag_["approachDirection_exothermicSolves"]   = static_cast<scalar>(nExo);
        diag_["approachDirection_endothermicSolves"]  = static_cast<scalar>(nEndo);
        diag_["approachDirection_undeterminedSolves"] = static_cast<scalar>(nUndet);
        std::ostringstream tally;
        tally << "temperatureApproach " << dTmagnitude << " K is a MAGNITUDE;"
                 " the engine assigned its direction at each of the "
              << (nExo + nEndo + nUndet) << " solves: " << nExo
              << " exothermic (T + dT), " << nEndo << " endothermic (T - dT), "
              << nUndet << " undetermined (T + dT by announced default)."
              << (uniform ? "" : "  The map CROSSES a thermicity boundary, so"
                                 " no single signed value describes it; the CSV"
                                 " deltaT_K column carries each cell's own.")
              << "  First solve: " << firstDirectionMessage;
        if (verbosity >= 1) std::cout << "  [gibbsMap] " << tally.str() << "\n";
        AdvisoryLog::instance().add("model", uniform && nUndet == 0 ? "info" : "warning",
                                    "gibbsMap", tally.str());
    }
    headline_.push_back("n_unconverged");
    if (nBad > 0 && verbosity >= 1)
        std::cout << "  [gibbsMap] " << nBad << " of " << nT * nP
                  << " cells did not converge; the first (T = " << firstBadT
                  << " K, P = " << firstBadP << " Pa) says: "
                  << (firstCause.empty() ? std::string("(the solver gave no cause)")
                                         : firstCause) << "\n";

    //  CELLS SOLVED WITH A MIXED LIQUID (C150 R07, C1067): the fluid splits,
    //  and the mole fractions written are the GAS's, beside a liquid.
    if (nMixedCells > 0)
    {
        diag_["n_mixed_liquid"] = static_cast<scalar>(nMixedCells);
        std::ostringstream m;
        m << nMixedCells << " of " << nT * nP << " cells form a liquid of"
             " SEVERAL species and were solved by reactiveFlash; their mole"
             " fractions are those of the GAS beside that liquid";
        std::cout << "  [gibbsMap] " << m.str() << ".\n";
        AdvisoryLog::instance().add("model", "info", "gibbsMap", m.str() + ".");
    }

    if (verbosity >= 2)
        std::cout << "gibbsMap: " << nT << " x " << nP << " grid ("
                  << nT * nP << " Gibbs solves), " << nBad
                  << " unconverged (hatched in the GUI, never interpolated);"
                     " metric = " << mtype << ".\n";
    return 0;
}

std::string GibbsMapOp::defaultViews(const std::string& op) const
{
    if (tables_.empty() || tables_[0].rows.empty() || nT_ < 2 || pBar_.empty() || pBar_.size() > 6) return {};
    std::string ser;
    for (std::size_t ip = 0; ip < pBar_.size(); ++ip)
    {
        std::ostringstream lab;
        lab << std::setprecision(4) << pBar_[ip];
        ser += " { name P" + std::to_string(ip + 1) + "; label \"P = " + lab.str() + " bar\"; op " + op
             + "; table map; select { iP " + std::to_string(ip + 1) + "; } x T_K; y metric; style lines; }";
    }
    return "{ name metric; type series; title \"" + op + ": " + metricLabel_ + " at chemical equilibrium against temperature"
           + std::string(pBar_.size() > 1 ? ", one curve per pressure" : "") + "\";"
           " xAxis { label \"temperature, T\"; } yAxis { label \"" + metricLabel_ + "\"; } series (" + ser + " ); }\n";
}
} // namespace Choupo
