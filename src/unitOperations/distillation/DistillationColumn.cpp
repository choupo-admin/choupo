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

#include "unitOperations/distillation/ColumnInternal.H"
#include "unitOperations/distillation/ColumnSpec.H"
#include "core/InfeasibleTrial.H"
#include "unitOperations/distillation/ColumnWork.H"
#include "thermo/PropertyDomainError.H"
#include "core/PropertySourceLog.H"
#include "thermo/LiquidPropertyDoor.H"
#include "core/Formula.H"
#include "core/Advisory.H"
#include "core/RegistryRefusal.H"
#include "unitOperations/distillation/ColumnReactionRate.H"
#include "unitOperations/flash/StreamEquilibrium.H"   // the ONE resolve-and-price home
#include "unitOperations/flash/IncipientPhase.H"      // the ONE incipient-vapour iteration
#include "thermo/equationOfState/EquationOfState.H"  // isIdeal(): does phi depend on y?
#include "unitOperations/saturation/BubblePoint.H"
#include "unitOperations/saturation/DewPoint.H"
#include "DistillationColumn.H"
#include "TrayHydraulics.H"
#include "TrayEfficiency.H"
#include "PackingRBF.H"
#include "PackingDelft.H"
#include "core/Constants.H"
#include "ColumnTypedProperties.H"
#include "ColumnDiagnosis.H"
#include "ColumnLayout.H"
#include "ColumnState.H"
#include "ColumnResidual.H"
#include "ColumnMurphreeJacobian.H"
#include "ColumnJacobian.H"
#include "ColumnLadder.H"
#include "ColumnPublish.H"
#include "ColumnTrayEfficiency.H"
#include <chrono>
#include "solver/NewtonRaphson.H"
#include "thermo/electrolyte/ReactiveVLE.H"
#include "solver/NewtonND.H"
#include "solver/BlockTridiagonal.H"
#include "unitOperations/analytic/ColumnAnalytic.H"
#include "unitOperations/analytic/ChainJacobian.H"
#include "solver/PseudoTransient.H"
#include "unitOperations/distillation/ColumnStageSplit.H"
#include "unitOperations/distillation/ColumnLiquidStability.H"
#include "unitOperations/distillation/ColumnPhasePolicy.H"
#include "thermo/phase/Phase.H"
#include "thermo/phase/LiquidPhase.H"
#include "solver/StabilityTest.H"
#include "unitOperations/flash/IsothermalFlash.H"
#include "thermo/SaturationCurves.H"
#include "thermo/reaction/ReactionRate.H"
#include "thermo/reaction/Reaction.H"   // Reaction::forwardOrder -- the ONE home of the forward order
#include "unitOperations/reactor/ReactionHeat.H"
#include <numeric>
#include <algorithm>
#include <atomic>
#include <functional>
#include <cmath>
#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <memory>
#include <mutex>
#include <limits>
#include <map>
#include <optional>
#include <set>
#include <sstream>
#include <stdexcept>
#include <vector>
#include "thermo/activityCoefficient/ActivityModel.H"
#include "unitOperations/distillation/ColumnDecanter.H"

namespace Choupo
{
using namespace columnInternal;

namespace {

//  ---- THE THERMODYNAMIC STARTING PROFILE (DEV.md 4c C184 slice 2) ----------
//
//  A seed for the stage Newton built from the package's own equilibrium, not
//  from the feed temperature.  Used ONLY (a) as the first rung of a retry when
//  the MESH from the default seed returned NOT converged, and (b) when the case
//  declares `seed thermodynamic;`.  Theory Guide, `sec:column-thermo-seed`.
//
//  Four steps, each readable on its own:
//    1. the feed's bubble temperature T_b and dew temperature T_d at P, from the
//       package (`bubbleTWithItsVapour`, `DewPoint::compute`);
//    2. constant relative volatilities from the K-values AT T_b:
//       alpha_i = K_i / K_ref, K_ref the smallest K of a component present;
//    3. a Fenske-like split that honours the declared distillate rate:
//       d_i / b_i = c alpha_i^S with S = (N-1)/2 (the total-reflux separation
//       is about twice what a column at finite reflux does, Gilliland's
//       N_min ~ N/2) and c found by bisection so that sum d_i = (D/(D+B)) sum f_i;
//    4. stage compositions x_ji ~ b_i alpha_i^(S (N-1-j)/(N-1)), j = 0 the
//       top (so stage 0 is the distillate's composition, stage N-1 the
//       bottoms'), and T_j = the bubble temperature of x_j at P.
//  The flows stay the constant-molal-overflow ones the caller already has.

struct ThermodynamicProfile
{
    bool                 ok = false;
    std::string          why;                // when !ok: what stopped it
    sVector              T;                  // stage temperatures [K]
    std::vector<sVector> x;                  // stage liquid compositions
    scalar               Tbubble = 0.0, Tdew = 0.0;   // of the feed at P (Tdew 0 = not found)
    sVector              alpha;              // K_i / K_ref at T_b
};

ThermodynamicProfile thermodynamicProfile(const ThermoPackage& thermo,
                                          const sVector&       feedFlow,   // sum of the feeds, per component
                                          scalar               P,
                                          std::size_t          N,
                                          scalar               distillateFraction,
                                          bool                 partialCondenser)
{
    ThermodynamicProfile out;
    const std::size_t n = thermo.n();
    try
    {
        scalar F = 0.0;
        for (auto v : feedFlow) F += v;
        if (!(F > 0.0) || N < 2) { out.why = "no feed or fewer than two stages"; return out; }
        sVector z(n);
        for (std::size_t i = 0; i < n; ++i) z[i] = feedFlow[i] / F;
        //  1. the feed's bubble and dew points
        scalar Tg = 0.0;
        for (std::size_t i = 0; i < n; ++i) Tg += z[i] * thermo.comp(i).Tb();
        if (!(Tg > 0.0)) Tg = 350.0;
        bool ok = true;
        sVector yb = z;
        out.Tbubble = bubbleTWithItsVapour(thermo, z, P, Tg, 1.0e-9, &ok, &yb);
        if (!ok || !(out.Tbubble > 0.0)) { out.why = "the feed's bubble point at P did not converge"; return out; }
        try
        {
            const DewPoint::Result dp = DewPoint::compute(thermo, z, P, out.Tbubble);
            if (dp.converged) out.Tdew = dp.T;
        }
        catch (const std::exception&) { /* the dew point is only reported */ }
        //  2. relative volatilities at the feed's bubble point
        const sVector K = thermo.Kvec(out.Tbubble, P, z, yb);
        scalar Kref = std::numeric_limits<scalar>::infinity();
        for (std::size_t i = 0; i < n; ++i)
            if (z[i] > 0.0 && K[i] > 0.0) Kref = std::min(Kref, K[i]);
        if (!(Kref > 0.0) || !std::isfinite(Kref)) { out.why = "no K-value at the feed's bubble point is positive"; return out; }
        out.alpha.assign(n, 1.0);
        for (std::size_t i = 0; i < n; ++i)
            out.alpha[i] = (K[i] > 0.0 && std::isfinite(K[i])) ? K[i] / Kref : 1.0;
        //  3. the Fenske-like split d_i/b_i = c alpha_i^S with sum d_i = phi sum f_i
        const scalar S   = std::max(1.0, 0.5 * static_cast<scalar>(N - 1));
        const scalar phi = std::min(std::max(distillateFraction, 1.0e-6), 1.0 - 1.0e-6);
        auto distilled = [&](scalar lnc) {
            scalar d = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                const scalar lr = lnc + S * std::log(out.alpha[i]);
                d += feedFlow[i] / (1.0 + std::exp(-lr));
            }
            return d / F;
        };
        scalar lo = -2000.0, hi = 2000.0;
        for (int it = 0; it < 200; ++it)
        {
            const scalar mid = 0.5 * (lo + hi);
            (distilled(mid) < phi ? lo : hi) = mid;
        }
        const scalar lnc = 0.5 * (lo + hi);
        //  ln b_i = ln f_i - ln(1 + exp(lr_i)), in log space: with a relative
        //  volatility of 270 on 40 stages lr_i reaches 100 and
        //  1 - 1/(1 + exp(-lr)) rounds to 0, which seeded every stage pure heavy.
        sVector lnb(n, -std::numeric_limits<scalar>::infinity());
        for (std::size_t i = 0; i < n; ++i)
        {
            if (!(feedFlow[i] > 0.0)) continue;
            const scalar lr = lnc + S * std::log(out.alpha[i]);
            const scalar softplus = (lr > 0.0) ? lr + std::log1p(std::exp(-lr)) : std::log1p(std::exp(lr));
            lnb[i] = std::log(feedFlow[i]) - softplus;
        }
        //  4. compositions by the total-reflux interpolation, T_j by bubble point
        constexpr scalar kFloor = 1.0e-10;
        out.x.assign(N, sVector(n, 0.0));
        out.T.assign(N, 0.0);
        scalar Tprev = out.Tbubble;
        for (std::size_t k = 0; k < N; ++k)
        {
            const std::size_t j = N - 1 - k;                   // from the bottom up
            scalar e = S * static_cast<scalar>(N - 1 - j) / static_cast<scalar>(N - 1);
            //  a PARTIAL condenser's stage 0 holds the liquid in equilibrium with
            //  the distillate VAPOUR, x_0 ~ d / alpha, one power of alpha below
            //  the total condenser's x_0 ~ d.
            if (partialCondenser && j == 0) e = std::max(0.0, e - 1.0);
            sVector& xj = out.x[j];
            //  log-sum-exp: ln x_ji = ln b_i + e ln alpha_i, normalised on the largest
            scalar lmax = -std::numeric_limits<scalar>::infinity();
            sVector lx(n, -std::numeric_limits<scalar>::infinity());
            for (std::size_t i = 0; i < n; ++i)
                if (feedFlow[i] > 0.0)
                { lx[i] = lnb[i] + e * std::log(out.alpha[i]); lmax = std::max(lmax, lx[i]); }
            if (!std::isfinite(lmax)) { out.why = "a stage composition vanished"; return out; }
            scalar s = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                xj[i] = std::isfinite(lx[i]) ? std::exp(lx[i] - lmax) : 0.0;
                s += xj[i];
            }
            scalar s2 = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                xj[i] /= s;
                if (feedFlow[i] > 0.0) xj[i] = std::max(xj[i], kFloor);
                s2 += xj[i];
            }
            for (std::size_t i = 0; i < n; ++i) xj[i] /= s2;
            bool okj = true;
            out.T[j] = bubbleTWithItsVapour(thermo, xj, P, Tprev, 1.0e-9, &okj);
            if (!okj || !(out.T[j] > 0.0))
            { out.why = "the bubble point of stage " + std::to_string(j + 1) + " did not converge"; return out; }
            Tprev = out.T[j];
        }
        out.ok = true;
    }
    catch (const std::exception& e)
    {
        //  A refusal here is a reason the profile cannot be built, said by name; the
        //  caller (a retry, which is optional, or a case that asked for it) decides.
        out.ok = false;
        const std::string m = e.what();
        out.why = "the package refused: " + m.substr(0, m.find('\n'));
    }
    return out;
}

// (bubble-T lives in src/thermo/SaturationCurves.H -- shared with the
//  T-x-y sweep that the GUI's Plots tab consumes.)

} // anonymous namespace

//  ---- THE INTERIOR THE CASE DECLARED, OR THE ONE THE UNIT INVENTS --------
//
//  Until 2026-09-06 this class seeded its own stage profile in code -- "initial
//  T-profile (linear between guesses)" -- and said nothing about it.  Every
//  other solver aid in Choupo is explicit in a dict and announced when it
//  binds (the 2026-05-30 rule); this one was neither, on the unit whose
//  interior a student is most likely to have an opinion about.  Both routes
//  now speak, and the declared one is a FILE the case owns:
//  `0/internalStates/<SECTOR>/<unit>` (its `stageProfile` block), in the very
//  grammar `converged/` writes.
//
//  A DECLARED PROFILE THAT DOES NOT SATISFY THE BALANCES IS A SEED, NOT AN
//  ANSWER.  Nothing here checks the profile against the column equations --
//  the iteration does that, and it moves off any profile that is wrong.  What
//  IS checked is that the declaration describes THIS column: the stage count,
//  the component set, and that every number is a number.
bool DistillationColumn::seedFromDeclaredInterior(std::size_t           N,
                                                  const ThermoPackage&  thermo,
                                                  sVector&              T,
                                                  std::vector<sVector>& x,
                                                  int                   verbosity,
                                                  const char*           methodName,
                                                  const char*           unitSeedWording) const
{
    const UnitProfile* p = declaredInterior("stageProfile");
    if (!p)
    {
        if (verbosity >= 2)
            std::cout << "  [seed] interior seeded by the unit: "
                      << (unitSeedWording ? unitSeedWording
                                          : "linear T between the guesses, feed composition on every stage")
                      << " (" << methodName << ") -- declare a stageProfile block"
                         " in 0/internalStates/<SECTOR>/<unit> to own it\n";
        return false;
    }

    const std::size_t n = thermo.n();
    auto refuse = [&](const std::string& why) {
        throw std::runtime_error(
            "DistillationColumn: the stageProfile block declared in"
            " 0/internalStates/<SECTOR>/<unit> does not describe this column -- "
            + why + ".  A declared interior is read as this unit's starting"
              " state; it must carry `stage`, `T` and one `x_<component>`"
              " column per component of the case, all of length nStages."
              "  Re-copy the file from converged/internalStates/<SECTOR>/<unit>"
              " after a run of THIS case, or delete it and let the unit seed"
              " itself.");
    };

    if (p->xAxis != "stage")
        refuse("its xAxis is `" + p->xAxis + "`, not `stage`");

    //  A PROFILE DECLARED FOR ANOTHER STAGE COUNT IS RESAMPLED, ANNOUNCED
    //  (ledger E39: a sweep or an optimiser integer that varies nStages
    //  could not run from one declared seed).  Each column is interpolated
    //  linearly on the RELATIVE height j/(M-1) of the declared profile onto
    //  j/(N-1) of this column; the reader below then sees N values as ever.
    //  A seed whose count matches is used untouched.
    std::map<std::string, sVector> resampled;
    bool   didResample = false;
    std::size_t declaredM = N;
    {
        auto itS = p->columns.find("stage");
        if (itS != p->columns.end() && itS->second.size() != N)
        {
            declaredM = itS->second.size();
            if (declaredM < 2 || N < 2)
                refuse("it carries " + std::to_string(declaredM)
                       + " stages and this column declares nStages "
                       + std::to_string(N) + " (too few to resample)");
            for (const auto& [cname, vals] : p->columns)
            {
                if (vals.size() != declaredM)
                    refuse("its `" + cname + "` column has "
                           + std::to_string(vals.size()) + " values for "
                           + std::to_string(declaredM) + " stages");
                sVector out(N, 0.0);
                for (std::size_t j = 0; j < N; ++j)
                {
                    const scalar h = (scalar(j) / scalar(N - 1))
                                   * scalar(declaredM - 1);
                    std::size_t k = static_cast<std::size_t>(h);
                    if (k >= declaredM - 1) k = declaredM - 2;
                    const scalar w = h - scalar(k);
                    out[j] = (1.0 - w) * vals[k] + w * vals[k + 1];
                }
                if (cname == "stage")
                    for (std::size_t j = 0; j < N; ++j) out[j] = scalar(j + 1);
                resampled[cname] = std::move(out);
            }
            didResample = true;
        }
    }

    auto column = [&](const std::string& name) -> const sVector& {
        if (didResample)
        {
            auto ir = resampled.find(name);
            if (ir == resampled.end())
                refuse("it carries no `" + name + "` column");
            return ir->second;
        }
        auto it = p->columns.find(name);
        if (it == p->columns.end())
            refuse("it carries no `" + name + "` column");
        return it->second;
    };

    const sVector& stageCol = column("stage");
    if (stageCol.size() != N)
        refuse("it carries " + std::to_string(stageCol.size())
               + " stages and this column declares nStages "
               + std::to_string(N));

    const sVector& Tcol = column("T");
    if (Tcol.size() != N)
        refuse("its `T` column has " + std::to_string(Tcol.size())
               + " values for " + std::to_string(N) + " stages");

    //  THE COMPONENT SET IS THE CASE'S, both ways.  A missing component would
    //  seed a composition that is not a composition; an extra one is a profile
    //  written for a different case, and reading it silently would be name
    //  identity between two unrelated systems.
    std::vector<const sVector*> xcol(n, nullptr);
    for (std::size_t i = 0; i < n; ++i)
        xcol[i] = &column("x_" + thermo.comp(i).name());
    for (const auto& [cname, vals] : p->columns)
    {
        (void)vals;
        if (cname.rfind("x_", 0) != 0) continue;
        const std::string comp = cname.substr(2);
        bool known = false;
        for (std::size_t i = 0; i < n; ++i)
            if (thermo.comp(i).name() == comp) { known = true; break; }
        if (!known)
            refuse("it carries a column `" + cname + "` and this case has no"
                   " component `" + comp + "`");
    }
    for (std::size_t i = 0; i < n; ++i)
        if (xcol[i]->size() != N)
            refuse("its `x_" + thermo.comp(i).name() + "` column has "
                   + std::to_string(xcol[i]->size()) + " values for "
                   + std::to_string(N) + " stages");

    //  EVERY VALUE FINITE.  A `nan` in a state file is a fact about the run
    //  that produced it, and seeding an iteration with one guarantees a
    //  rank-deficient Jacobian that reads like a modelling failure.
    auto finite = [&](const sVector& v, const std::string& what) {
        for (std::size_t j = 0; j < v.size(); ++j)
            if (!std::isfinite(v[j]))
                refuse("its `" + what + "` column holds a non-finite value at"
                       " stage " + std::to_string(j + 1));
    };
    finite(Tcol, "T");
    for (std::size_t i = 0; i < n; ++i) finite(*xcol[i], "x_" + thermo.comp(i).name());

    //  NORMALISED, AND SAID WHEN IT MATTERED.  A hand-authored profile need
    //  not sum to one; the iteration normalises anyway.  Renormalising in
    //  silence would hide a declaration that is not a composition.
    scalar worst = 0.0;
    std::size_t worstStage = 0;
    for (std::size_t j = 0; j < N; ++j)
    {
        scalar s = 0.0;
        for (std::size_t i = 0; i < n; ++i) s += (*xcol[i])[j];
        if (s <= 0.0)
            refuse("the mole fractions at stage " + std::to_string(j + 1)
                   + " sum to " + std::to_string(s));
        if (std::abs(s - 1.0) > worst) { worst = std::abs(s - 1.0); worstStage = j + 1; }
        T[j] = Tcol[j];
        for (std::size_t i = 0; i < n; ++i) x[j][i] = (*xcol[i])[j] / s;
    }

    if (didResample)
        std::cout << "  [seed] seed resampled from " << declaredM << " to " << N
                  << " stages (declared stageProfile, linear in relative"
                     " height) -- a start only, the balances still decide\n";
    if (verbosity >= 2)
    {
        std::cout << "  [seed] interior read from 0/ (stageProfile): " << N
                  << " stages, T " << std::fixed << std::setprecision(2)
                  << T.front() << " .. " << T.back()
                  << " K (" << methodName << ") -- a declared profile is a SEED,"
                     " not an answer: the balances still decide\n"
                  << std::defaultfloat;
        if (worst > 1.0e-9)
            std::cout << "  [seed] the declared mole fractions do not sum to 1"
                         " (worst " << worst << " at stage " << worstStage
                      << ") -- normalised on read\n";
    }
    return true;
}

int DistillationColumn::solveModel(const DictPtr& dict,
                              const ThermoPackage& thermo,
                              int verbosity)
{
    auto operDict = dict->subDict("operation");   columnTypedProperties::refuse(operDict, "DistillationColumn '" + dict->name() + "': ");   // C398 A4

    // Model selector.  The variant goes in the `model` slot RIGHT AFTER
    // `type` (the project-wide convention: type = which unit, model =
    // which variant, operation = the values).  Default Wang-Henke;
    // `model simultaneous;` switches to the MESH Newton below.  Falls back
    // to the legacy `method` key inside operation for old cases.
    const std::string method = dict->lookupWordOrDefault(
        "model", operDict->lookupWordOrDefault("method", "WangHenke"));
    refusePressureProfile(dict, method);   // C765 S1b: before any solver reads the block
    (void)columnStageExchange::read(dict, method);   // C1016: refused by name on a model with no stage energy balance

    //  A BLOCK ONLY `totalReflux` READS IS REFUSED ELSEWHERE (RB-03, 2026-11-12).
    //  `efficiency { model AIChE|ChanFair|SyedaChuang; }` and `packing { ... }`
    //  are read by `model totalReflux;` and by nothing else.  On a Wang-Henke,
    //  simultaneous or recovery column they were ignored: the column ran on
    //  IDEAL stages at exit 0 and the only notice was one "[dict] key written
    //  and never read" line mid-log, absent from the caveat block -- a student
    //  who declared a computed efficiency received E_MV = 1.
    //  C734 S3: `model fullMESH;` reads `efficiency {}` too (the computed tray efficiency,
    //  binary, by the outer loop of ColumnTrayEfficiency); the constant-molal-overflow MESH
    //  (`simultaneous`) and Wang-Henke still refuse it -- their flows are section constants.
    if (method != "totalReflux" && method != "rateBased")   // rateBased: RateBasedSegment.cpp
        for (const char* blk : {"efficiency", "packing"})
            if (operDict->found(blk) && !(std::string(blk) == "efficiency"
                    && (method == "fullMESH" || method == "MESH" || method == "NaphtaliSandholm")))
                throw std::runtime_error("DistillationColumn '" + dict->name()
                    + "': `" + blk + " { ... }` is read ONLY by `model totalReflux;`"
                    + (std::string(blk) == "packing" ? std::string(" and `model rateBased;`")
                                                     : std::string(" and `model fullMESH;`"))
                    + " (binary columns, C329/C734) and this column"
                      " runs `model " + method + ";`, which would ignore it and"
                      " solve on ideal stages.  Select "
                    + (std::string(blk) == "efficiency"
                           ? std::string("`model fullMESH;` (a column with feeds and products,"
                                         " C734) or `model totalReflux;`")
                           : std::string("`model totalReflux;`"))
                    + " to compute the "
                    + (std::string(blk) == "efficiency"
                           ? std::string("tray efficiency (`efficiency { model"
                                         " AIChE|ChanFair|SyedaChuang; }`)")
                           : std::string("packed-bed HETP and pressure drop"
                                         " (`packing { model RochaBravoFair|Delft; }`)"))
                    + ", or remove the block; for a fixed Murphree efficiency on"
                      " this column declare `murphreeEfficiency <E>;` where the"
                      " model reads it.");

    //  C587 S-B3a1/S-B3a2: reflux and feed shares are built in the CMO MESH (`model
    //  simultaneous;`) and the full MESH (`model fullMESH;`) only; every other method would
    //  read the column as if the reflux returned to stage 1.
    if (method != "simultaneous" && method != "fullMESH")
    {
        bool shares = operDict->found("refluxReturn");
        if (operDict->found("feeds"))
            for (const auto& fe : operDict->lookupDictList("feeds"))
                shares = shares || fe->found("stages");
        if (shares)
            throw std::runtime_error("DistillationColumn '" + dict->name() + "': reflux or feed"
                " shares (`refluxReturn`, a feed's `stages`) are solved by `model simultaneous;`"
                " and `model fullMESH;` only; this column runs `model "
                + method + ";`.");
    }
    //  A recovery specification wraps whichever method is selected (DistillationColumn.H).
    if (method == "totalReflux") return solvePackedReadingRecord(dict, thermo, verbosity, false);
    if (method == "rateBased")   return solvePackedReadingRecord(dict, thermo, verbosity, true);
    if (operDict->found("distillateRecovery"))
        return solveForRecovery(dict, thermo, verbosity);

    if (method == "simultaneous" || method == "MESH"
        || method == "NaphtaliSandholm" || method == "fullMESH")
        return solveSimultaneous(dict, thermo, verbosity);
    if (operDict->found("liquidPhases") && operDict->lookupWord("liquidPhases") == "two")
        throw std::runtime_error("DistillationColumn '" + dict->name() + "': `liquidPhases two;` is built"
            " for `model simultaneous;` and `model fullMESH;` (the stage rows carry the split unknowns);"
            " the '" + method + "' model keeps the refusal of a stage that splits.");

    //  THE ELSE IS NOT A CATCH-ALL (2026-09-07).  Everything below this point
    //  is Wang-Henke, so a word the chain above does not recognise used to
    //  select it silently: `model simultaneou;` ran the bubble-point sweep
    //  (79 outer iterations) where the author had asked for the MESH Newton
    //  (5), at exit 0, publishing a different KPI set and slightly different
    //  temperatures.  Refuse the word instead, naming what this slot takes.
    if (method != "WangHenke")
        throw std::runtime_error("DistillationColumn: "
            + registryRefusal::message("distillation column model", method,
                {"WangHenke", "simultaneous", "MESH", "NaphtaliSandholm",
                 "fullMESH", "totalReflux", "rateBased"}, "Accepted"));

    return solveWangHenke(dict, thermo, verbosity);
}

// ===========================================================================
//   Rigorous simultaneous-correction method (MESH Newton).
//
//   Variables, per stage j:  x_{j,0..n-2}  (the last fraction by Σx=1)
//                            and T_j.   ->  N·n unknowns.
//   Equations, per stage j:  n-1 component balances M_{j,i} (same CMO
//   coefficients as Wang-Henke, but with K_j(T_j) live) + the bubble-
//   point Σ_i K_{j,i} x_{j,i} − 1 = 0 that fixes T_j.   ->  N·n residuals.
//
//   Solved by solver::newtonND (finite-difference Jacobian, dense Gauss,
//   Armijo backtracking).  This is the SIMULTANEOUS Newton on the MESH
//   set --- the part that converges azeotropes; the Naphtali-Sandholm
//   block-tridiagonal Jacobian is an efficiency refinement left for later.
// ===========================================================================
// ---------------------------------------------------------------------------
//  DISTILLATE BY RECOVERY -- an announced outer secant on the rate.
// ---------------------------------------------------------------------------
int DistillationColumn::solveForRecovery(const DictPtr& dict,
                                         const ThermoPackage& thermo,
                                         int verbosity)
{
    auto operDict = dict->subDict("operation");
    auto specDict = operDict->subDict("distillateRecovery");

    //  ---- DOF guard.  Exactly one distillate specification ---------------
    if (operDict->found("distillateRate"))
        throw std::runtime_error("DistillationColumn: `distillateRate` AND "
            "`distillateRecovery` are BOTH declared, and they specify the same "
            "degree of freedom -- the column cannot honour two.  Keep the rate "
            "for a fixed-duty column, or the recovery for one whose feed moves "
            "(a column inside a recycle); delete the other.");

    const std::string comp = specDict->lookupWord("component");
    const scalar target    = specDict->lookupScalar("fraction");
    if (target <= 0.0 || target >= 1.0)
        throw std::runtime_error("DistillationColumn: distillateRecovery "
            "`fraction` must be strictly between 0 and 1 (got "
            + std::to_string(target) + ").  A recovery of 1 asks for a perfect "
            "separation, which no finite column performs and which no rate can "
            "deliver.");

    const std::size_t ic = thermo.indexOf(comp);

    //  ---- READ THE COLUMN'S OWN KEYS, ON THE CASE'S OWN DICT ---------------
    //  Not decoration, and not only for the announcement.  Every inner
    //  evaluation below runs on a `deepCopy`, so without this the case's
    //  operation block is never touched by the run at all -- and
    //  `check_unread_keys` reported exactly that: nStages, refluxRatio,
    //  feedStage, P and feedQuality all DEAD on the acetone plant's C1.  They
    //  were being read, on a copy; from outside, a column whose geometry a
    //  typo had silently dropped would look identical.
    //
    //  So they are read HERE, where the case declares them, and they buy two
    //  real things: the geometry is validated BEFORE the search spends dozens
    //  of full MESH solves on a column that cannot run, and the announcement
    //  says which column is being searched.
    //  The keys the inner solves publish their KPIs for (C504): read on the
    //  case's own dict as well, so a declared pair is not "dead" (the inner
    //  solves run on a deepCopy) and a misspelt name is refused up front.
    for (const char* kw : {"lightKey", "heavyKey"})
        if (operDict->found(kw)) (void)thermo.indexOf(operDict->lookupWord(kw));
    const int nSt = operDict->lookupCount("nStages");
    const int nFd = operDict->lookupCount("feedStage");
    const scalar RR =operDict->lookupScalar("refluxRatio");
    const scalar Pc = operDict->lookupScalarOrDefault("P", 0.0, Dims::pressure);
    //  The condenser type too: read (and refused, if misspelled) here on the
    //  case's own dict, for the same reason as the geometry above.
    if (readCondenserType(operDict, dict->name(), verbosity) == CondenserType::decanter)
        throw std::runtime_error("DistillationColumn '" + dict->name() + "': `condenser { type decanter; }`"
            " is built for `model simultaneous;` and `model fullMESH;` only (not the rate-based column).");
    if (nFd < 2 || nFd > nSt)
        throw std::runtime_error("DistillationColumn: feedStage " +
            std::to_string(nFd) + " is outside 2.." + std::to_string(nSt) +
            " -- refused BEFORE the recovery search, which would otherwise "
            "have spent dozens of column solves discovering it.");

    //  ---- The component's FEED flow, which is what a recovery is OF ------
    //  Single feed only, and the refusal says so rather than summing an
    //  arbitrary subset: with several feeds "the recovery" needs to name
    //  which of them it is referenced to, and that is a grammar decision
    //  nobody has taken.
    if (dict->found("inputStreams") || operDict->found("feeds"))
        throw std::runtime_error("DistillationColumn: `distillateRecovery` is "
            "implemented for a SINGLE-feed column only.  With several feeds a "
            "recovery must state which feed it is referenced to, and that is "
            "not declarable today -- use `distillateRate` here, or merge the "
            "feeds upstream with a mixer.");

    auto feedDict = dict->subDict("feed");
    auto compDict = dict->subDict("composition");
    const scalar Ff = feedDict->lookupScalar("F", Dims::molarFlow);
    scalar zsum = 0.0, zc = 0.0;
    for (const auto& key : compDict->keys())
    {
        const scalar v = compDict->lookupScalar(key);
        zsum += v;
        if (thermo.indexOf(key) == ic) zc = v;
    }
    //  ---- THE FEED'S THERMAL STATE, on the CASE'S OWN DICT ---------------
    //  `feedQuality` used to be read a few lines above with a default, purely
    //  so `check_unread_keys` would see the key touched (the inner solves all
    //  run on a `deepCopy`).  After 2026-09-12 the column does not compute
    //  with that number at all -- and the recovery banner went on PRINTING it
    //  as "q = ...", which is a banner describing a model that is not running:
    //  the same defect the speciation banner was caught in on 2026-08-04.
    //
    //  So the state is RESOLVED here, from this case's own feed, and the
    //  banner prints THAT.  Cross-checking here as well as inside each inner
    //  solve is not a second home for the rule -- it is the same function,
    //  called where the case's own dict lives, so a contradiction is refused
    //  once and up front instead of dozens of MESH solves later.
    sVector zFeed(thermo.n(), 0.0);
    for (const auto& key : compDict->keys())
        zFeed[thermo.indexOf(key)] = compDict->lookupScalar(key);
    if (zsum > 0.0) for (auto& v : zFeed) v /= zsum;
    const scalar Tf0 = feedDict->lookupScalar("T", Dims::temperature);
    const scalar Pfeed0 = feedDict->lookupScalar("P", Dims::pressure);
    const scalar Pf0 = (Pc > 0.0) ? Pc : Pfeed0;   // the column's pressure
    const FeedThermalState recoveryFeed =
        resolveFeedThermalState(feedDict, Tf0, Pfeed0, zFeed, thermo, dict->name());
    const ColumnEnthalpy recoveryH =
        columnEnthalpySurface(thermo, Pf0, {{Tf0, zFeed}});
    const CmoFeedQuality recoveryQ =
        cmoFeedQuality(recoveryFeed, Tf0, Pfeed0, Pf0, zFeed, thermo, recoveryH);
    refuseContradictoryFeedQuality(operDict, feedDict, recoveryFeed, recoveryQ,
                                   Tf0, dict->name());
    const scalar qF = recoveryQ.q;

    const scalar feedOfComp = (zsum > 0.0) ? Ff * zc / zsum : 0.0;
    if (feedOfComp <= 0.0)
        throw std::runtime_error("DistillationColumn: distillateRecovery names "
            "'" + comp + "', which this column's feed does not carry -- a "
            "recovery of a component that is not there is not a specification.");

    //  ---- One evaluation: set the rate, run the column, read the recovery -
    //  Returns false when the column does not solve AT THAT RATE.  A rate is
    //  not merely a number here: too much material asked overhead has to be
    //  made up with the heavy component, and past some point no set of stage
    //  compositions satisfies the MESH at all.  That is a real boundary of
    //  the feasible region, not a numerical wobble, so the outer search has
    //  to RETREAT from it rather than treat it as a fatal error -- which is
    //  what the first version did, aborting the plant on its second guess.
    auto tryEvaluate = [&](scalar D, scalar& recovery) -> bool
    {
        DictPtr work = dict->deepCopy();
        auto wOper = work->subDict("operation");
        //  The inner call must not see the recovery block again; erasing it
        //  is what makes this a wrapper rather than a recursion.
        wOper->erase("distillateRecovery");
        wOper->insert("distillateRate", D, Dims::molarFlow);
        try
        {
            const int rc = solveModel(work, thermo, verbosity >= 4 ? verbosity : 0);
            if (rc != 0 || produced_.empty()) return false;
        }
        catch (const std::exception&) { rethrowHardRefusal(); return false; }
        const ProcessStream& d = produced_.front();
        recovery = d.F * d.z[ic] / feedOfComp;
        return true;
    };

    //  Step from a KNOWN-FEASIBLE rate towards a trial one, halving until the
    //  column solves.  Announced when it bites: a bound that moves the answer
    //  and says nothing is the silent crutch the doctrine forbids.
    scalar lastGood = 0.0;
    auto evaluateNear = [&](scalar trial, scalar& accepted) -> scalar
    {
        scalar r = 0.0;
        scalar D = trial;
        for (int back = 0; back < 12; ++back)
        {
            if (tryEvaluate(D, r)) { accepted = D; lastGood = D; return r; }
            if (lastGood <= 0.0)
                throw std::runtime_error("DistillationColumn: the column does "
                    "not solve at ANY distillate rate tried while searching for "
                    "a recovery of '" + comp + "' -- the first trial was "
                    + std::to_string(trial * 3600.0) + " kmol/h.  The recovery "
                    "specification is not the problem; the column is not "
                    "solving.");
            if (verbosity >= 2)
                std::cout << "      [bound] " << (D * 3600.0)
                          << " kmol/h is outside the feasible region -- halving"
                             " back towards " << (lastGood * 3600.0) << " kmol/h\n";
            D = 0.5 * (D + lastGood);
        }
        throw std::runtime_error("DistillationColumn: could not find a feasible "
            "distillate rate near " + std::to_string(trial * 3600.0)
            + " kmol/h while searching for a recovery of '" + comp + "'.");
    };

    //  ---- Announced secant.  The bracket is physical: the rate cannot be
    //  negative and cannot exceed the feed.  The first guess assumes a pure
    //  distillate (D = recovered component), the second allows for the
    //  co-distilled remainder -- so the pair straddles the answer for any
    //  column that concentrates the named component at all.
    const scalar tol     = specDict->lookupScalarOrDefault("tolerance", 1.0e-6);
    const int    maxIter = solver::requireIterationBudget(
                               specDict->lookupScalarOrDefault("maxIter", 40), "specification maxIter");

    //  D0 is the PURE-DISTILLATE lower bound: if the overhead were the named
    //  component alone, this rate would deliver the target exactly.  Any real
    //  column carries something else over too, so the answer lies ABOVE it --
    //  which is why the search starts here and steps up, never down into a
    //  region where the recovery cannot be reached at all.
    scalar D0 = target * feedOfComp, a0 = D0;
    scalar f0 = evaluateNear(D0, a0) - target;
    D0 = a0;
    scalar D1 = std::min(1.05 * D0, 0.999 * Ff), a1 = D1;
    scalar f1 = evaluateNear(D1, a1) - target;
    D1 = a1;

    if (verbosity >= 2)
        std::cout << "  [recovery] " << nSt << " stages, feed " << nFd
                  << ", R = " << RR << ", q = " << qF
                  << (Pc > 0.0 ? ", P = " + std::to_string(Pc * 1.0e-5) + " bar"
                               : std::string(", P from the feed"))
                  << "\n  [recovery] targeting " << target << " of " << comp
                  << " (" << (feedOfComp * 3600.0) << " kmol/h in the feed)"
                  << " by secant on the distillate rate:\n"
                  << "      " << (D0 * 3600.0) << " kmol/h -> " << (f0 + target)
                  << "\n      " << (D1 * 3600.0) << " kmol/h -> " << (f1 + target)
                  << "\n";

    int it = 2;
    scalar D = D1;
    for (; it < maxIter && std::abs(f1) > tol; ++it)
    {
        const scalar den = f1 - f0;
        if (std::abs(den) < 1.0e-14)
            throw std::runtime_error("DistillationColumn: the recovery secant "
                "stalled -- two distillate rates gave the same recovery of '"
                + comp + "', so the specification does not select a rate here.");
        D = D1 - f1 * (D1 - D0) / den;
        D = std::max(1.0e-9 * Ff, std::min(D, 0.999 * Ff));
        D0 = D1; f0 = f1;
        scalar acc = D;
        f1 = evaluateNear(D, acc) - target;
        D1 = acc;
        if (verbosity >= 2)
            std::cout << "      " << (D1 * 3600.0) << " kmol/h -> "
                      << (f1 + target) << "\n";
    }
    if (std::abs(f1) > tol)
        throw std::runtime_error("DistillationColumn: the distillate recovery "
            "of '" + comp + "' did not reach its target (" + std::to_string(target)
            + ") in " + std::to_string(maxIter) + " outer iterations; the last "
              "recovery was " + std::to_string(f1 + target) + ".  A recovery "
              "above what the column's stages and reflux can deliver has no "
              "rate that satisfies it -- check the specification against the "
              "separation, do not raise maxIter.");

    //  A final evaluation at the accepted rate, at the CALLER's verbosity, so
    //  the printed profile and the stored produced_/kpis_ are the accepted
    //  answer and not the last search step.
    DictPtr fin = dict->deepCopy();
    auto fOper = fin->subDict("operation");
    fOper->erase("distillateRecovery");
    fOper->insert("distillateRate", D1, Dims::molarFlow);
    const int rc = solveModel(fin, thermo, verbosity);

    kpis_["recovery_" + comp]        = f1 + target;
    kpis_["recoveryOuterIterations"] = static_cast<scalar>(it);
    if (verbosity >= 2)
        std::cout << "  [recovery] accepted D = " << (D1 * 3600.0)
                  << " kmol/h, recovery of " << comp << " = " << (f1 + target)
                  << " after " << it << " outer iteration(s)\n";
    return rc;
}

int DistillationColumn::solveSimultaneous(const DictPtr& dict,
                                          const ThermoPackage& thermo,
                                          int verbosity)
{
    //  C566 S1: the books of this column's Newton solves (counters only).
    columnwork::ColumnWork work;
    struct WorkPrinter
    {
        columnwork::ColumnWork& w; int v;
        ~WorkPrinter() { if (v >= 2 && !w.rungs.empty()) std::cout << w.line(); }
    } workPrinter{work, verbosity};
    //  C566 S4a: the dictionary's declarations are READ by one function
    //  (ColumnSpec.cpp, the lookups moved verbatim); the names below are
    //  references to its fields (or copies, where this body changes them).
    const std::size_t advisoryMark = AdvisoryLog::instance().entries().size();
    auto operDict = dict->subDict("operation");
    ColumnSpec spec = readColumnSpec(dict, thermo, verbosity, companion("condenser"),
        [&]() { return readDecanter(operDict, dict->name(), thermo); }, decanterR_);
    //  C566 S4b: the reaction block is read here too, and every refusal that depends on the
    //  declaration alone is raised BEFORE the first feed is priced or a line printed.
    spec.rx = readColumnReaction(dict, thermo, spec.fullMeshWord);
    refuseDeclaredColumnKeys(dict, thermo, spec);
    //  C734 S3: THE COMPUTED TRAY EFFICIENCY on the full MESH (`efficiency {}`), read by the one
    //  reader the total-reflux path uses (ColumnTrayEfficiency::readSpec), with the tray geometry
    //  of `hydraulics {}`; refused, before anything is priced, where no model of these trays exists.
    columnTrayEfficiency::Spec effSpec;
    TrayHydraulics::Geometry effGeo;
    if (spec.fullMeshWord && spec.operDict->found("efficiency"))
    {
        const DictPtr& od = spec.operDict;
        const std::string who = "DistillationColumn '" + dict->name() + "' (fullMESH, computed tray efficiency): ";
        const bool hasHydE = od->found("hydraulics");
        if (hasHydE) effGeo = TrayHydraulics::readGeometry(od->subDict("hydraulics"));
        const scalar A_TE = (effGeo.diameter > 0.0) ? 0.25 * constant::pi * effGeo.diameter * effGeo.diameter : 0.0;
        effSpec = columnTrayEfficiency::readSpec(od, thermo, dict->name(), thermo.n(), hasHydE, effGeo, A_TE, true);
        auto refuseE = [&](bool c, const std::string& what)
        {
            if (c) throw std::runtime_error(who + what + " -- the efficiency kernel has no model"
                " for these trays; declare `murphreeEfficiency <E>;` instead, or remove the feature.");
        };
        refuseE(spec.twoLiq, "`liquidPhases two;` (a tray with two liquids)");
        refuseE(spec.decant, "a decanter on the condenser");
        refuseE(spec.rx.reactive, "a reaction on the column's stages");
        refuseE(!spec.refluxShare.empty(), "reflux or feed shares (`refluxReturn`, split feeds)");
        refuseE(spec.nDraws > 0, "side draws (the tray hydraulics do not count a draw's flow yet)");
    }
    const bool&        fullMeshWord = spec.fullMeshWord;
    const scalar&      EmvMesh = spec.EmvMesh;
    //  C734 S2: one E per stage (today every entry EmvMesh); read by reference by the map,
    //  the chain-rule Jacobians and the publication, written only between Newtons.
    const sVector&     EmvStage = spec.EmvStage;
    const bool&        murphreeMesh = spec.murphreeMesh;
    const bool&        multiFeed = spec.multiFeed;
    const DictPtr&     feedDict = spec.feedDict;
    //  C765 S1a: THE PRESSURE PER STAGE.  No scalar P in this body: every reader names its stage
    //  (Pstage[j]), the top (Pstage[0]: condenser, reflux, decanter, distillate) or the bottom.
    const sVector&     Pstage = spec.Pstage;
    stagePressure_ = spec.Pstage;     // what the post-solve stability check reads
    const std::size_t  n = thermo.n();
    const std::size_t& N = spec.N;
    const bool&        hasR = spec.hasR;
    const bool&        specBoil = spec.specBoil;
    const CondenserType& condenser = spec.condenser;
    const bool&        decant = spec.decant;
    columnDecanter::Spec& decSpec = spec.decSpec;
    const bool&        partialCond = spec.partialCond;
    const bool&        murphreeTopIsDevice = spec.murphreeTopIsDevice;
    const bool&        twoLiq = spec.twoLiq;
    scalar R = spec.R;                             // this body moves R and D
    //  C566 S6a: the CMO flows and the continuation's switches live in these two records
    //  (ColumnState.H); the old names below are references into them.
    columnState::Traffic traffic;
    columnState::Continuation cont;
    traffic.D = spec.D;
    scalar& D = traffic.D;
    const scalar&      Bspec = spec.Bspec;
    const scalar&      boilup = spec.boilup;
    const std::vector<scalar>&  Ffeed = spec.Ffeed;
    //  C587 S-B3a1: the reflux shares (nullptr = the whole reflux on stage 1, today).
    const std::vector<scalar>* refluxShare = spec.refluxShare.empty() ? nullptr : &spec.refluxShare;
    std::vector<scalar>         feedLiq = spec.feedLiq;     // reassigned below
    const std::vector<scalar>&  feedTmol = spec.feedTmol;
    const std::vector<scalar>&  Udraw = spec.Udraw;
    const std::vector<scalar>&  Wdraw = spec.Wdraw;
    const std::vector<sVector>& feedComp = spec.feedComp;
    std::vector<FeedRecord>&    feedRecords = spec.feedRecords;   // q is set below
    const scalar&      Tf = spec.Tf;
    const std::size_t& NF = spec.NF;
    const sVector&     z = spec.z;
    const std::size_t& nDraws = spec.nDraws;

    auto applyMurphree = [&EmvStage, murphreeTopIsDevice](std::vector<sVector>& y)
    {
        //  the one map (ColumnMurphreeJacobian.cpp, applyMap), tray by tray
        columnMurphree::applyMap(y, EmvStage, murphreeTopIsDevice ? 1 : 0);
    };

    //  THE ONE ENTHALPY SURFACE of this column (C169): the CMO q below, the
    //  full MESH's rows, its feeds, its energy scale and both duties read it.
    std::vector<std::pair<scalar, sVector>> enteringStates;
    for (const auto& r : feedRecords) enteringStates.emplace_back(r.T, r.z);
    const ColumnEnthalpy hs = columnEnthalpySurface(thermo, Pstage[0], enteringStates);   // hs.P: the top

    //  EVERY STREAM FEED'S CMO q FROM ITS ENTHALPY (C169 item 4), and every
    //  declared quality cross-checked against the q the column USES -- the
    //  rule of `cmoFeedQuality`, one home for both branches and Wang-Henke.
    //  An inline `feeds` entry keeps its declared quality: it is a dict
    //  declaration with no state to resolve.
    feedLiq.assign(N, 0.0);
    //  The saturation temperatures and q each stream feed was given, kept for
    //  the KPIs below: a feed's dew point is a published, pinned number, so a
    //  change in the dew solver moves a golden row instead of a log line.
    std::vector<std::pair<std::string, CmoFeedQuality>> feedQualityPublished;
    for (std::size_t k = 0; k < feedRecords.size(); ++k)
    {
        auto& r = feedRecords[k];
        if (r.state)
        {
            const CmoFeedQuality fq =
                cmoFeedQuality(*r.state, r.T, r.P > 0.0 ? r.P : Pstage[r.j], Pstage[r.j], r.z, thermo, hs);
            if (fq.enthalpic) feedQualityPublished.emplace_back(r.name, fq);
            announceFeedQuality(dict->name(), r.name, *r.state, fq, r.T, verbosity);
            if (!multiFeed && k == 0)
                refuseContradictoryFeedQuality(operDict, feedDict, *r.state, fq,
                                               r.T, dict->name());
            if (r.qDeclared && std::abs(*r.qDeclared - fq.q) > 1.0e-3)
                throw std::runtime_error("DistillationColumn: feed '" + r.name
                    + "': operation.feeds.quality = " + std::to_string(*r.qDeclared)
                    + " contradicts the feed STREAM (vapour fraction "
                    + std::to_string(r.state->vf) + ", " + r.state->origin
                    + " => q = " + std::to_string(fq.q) + ", "
                    + feedQualityOrigin(*r.state, fq)
                    + ").  A feed's thermal state lives in the stream, not the"
                    " column -- delete the `quality` and set the stream's"
                    " T and P (or its `phase gas|liquid;` pin) so the two"
                    " can never disagree.");
            r.q = fq.q;
        }
        if (r.split.empty()) feedLiq[r.j] += r.q * r.F;
        else for (const auto& [js, phi] : r.split) feedLiq[js] += r.q * (phi * r.F);   // C587
    }

    // resolve merged feed composition / quality per stage
    std::vector<scalar>  qfeed(N, 1.0), feedT(N, Tf);
    std::vector<sVector> zfeed(N, sVector(n, 0.0));
    for (std::size_t j = 0; j < N; ++j)
        if (Ffeed[j] > 0.0)
        {
            qfeed[j] = feedLiq[j] / Ffeed[j];
            feedT[j] = feedTmol[j] / Ffeed[j];
            for (std::size_t i = 0; i < n; ++i) zfeed[j][i] = feedComp[j][i] / Ffeed[j];
        }

    //  THE DECANTER'S HETEROGENEOUS START (C538 B4b).  The reflux ratio is an unknown of
    //  the column's Newton (the decanter rows ride at its tail), so it needs a start that
    //  is already on the heterogeneous branch: the condensate of the heteroazeotrope and
    //  its two layers (ColumnDecanter.H), and R = the lever-rule ratio of those layers.
    columnDecanter::Seed decSeed;
    if (decant)
    {
        sVector zAll(n, 0.0);
        for (std::size_t j = 0; j < N; ++j)
            for (std::size_t i = 0; i < n; ++i) zAll[i] += Ffeed[j] * zfeed[j][i];
        //  C732: a component no feed carries has the identity decanter row (ColumnDecanter.H).
        decSpec.absent.assign(n, false);
        for (std::size_t i = 0; i < n; ++i) decSpec.absent[i] = !(zAll[i] > 0.0);
        decSeed = columnDecanter::heterogeneousSeed(thermo, decSpec, Pstage[0], zAll);
        if (!decSeed.ok)
            throw std::runtime_error("DistillationColumn '" + dict->name() + "': decanter: no"
                " heterogeneous start exists: neither the three-phase flash of the overall feed"
                " (scanned from " + std::to_string(decSpec.T) + " K up) nor the feed itself is"
                " two liquids at the decanter temperature.  A decanter needs a condensate inside"
                " the miscibility gap; use `type total`, or lower the decanter T."
                + [&]() -> std::string
                {
                    //  E24: an entrainer that enters elsewhere (make-up, recycle) is absent from this
                    //  column's own feed, and the default start can only carry what the feed carries.
                    std::string trace;
                    for (std::size_t i = 0; i < n; ++i)
                        if (zAll[i] < 1.0e-3 * std::accumulate(zAll.begin(), zAll.end(), 0.0))
                            trace += (trace.empty() ? "" : ", ") + thermo.comp(i).name();
                    if (trace.empty()) return {};
                    return "  NOTE: the feed of this column carries " + trace + " at less than 0.1 % of its moles."
                           "  If that component is the ENTRAINER (it reaches the flowsheet only as make-up or recycle),"
                           " the default start (feed composition on every stage) holds no inventory of it, and the"
                           " condensate cannot split at any decanter temperature.  The unit cannot know the"
                           " entrainer: declare a `stageProfile` in 0/internalStates/<unit> with an entrainer-rich"
                           " top (docs/ai/stream-state.md section 7), or `seed thermodynamic;`.";
                }());
        //  A DECLARED INTERIOR SEEDS THE DECANTER TOO (C538 Young).  The reflux ratio and the
        //  layers are unknowns of the same Newton as the stages; a declared stage profile next
        //  to a decanter start taken from the heteroazeotrope is an inconsistent seed whenever
        //  the design's overhead is not the heteroazeotrope (a dehydrating column run above its
        //  minimum boil-up has a drier overhead and a much larger lever-rule R).  So the declared
        //  top stage's own vapour is condensed at the decanter T, and when it is two liquids its
        //  layers and its lever-rule R are the start.  Announced below by `how`; a start only.
        if (const UnitProfile* dp = declaredInterior("stageProfile"))
        {
            try
            {
                sVector x1(n, 0.0);
                scalar  sx = 0.0;
                bool    have = true;
                for (std::size_t i = 0; i < n && have; ++i)
                {
                    const auto it = dp->columns.find("x_" + thermo.comp(i).name());
                    have = (it != dp->columns.end()) && !it->second.empty()
                           && std::isfinite(it->second.front()) && it->second.front() >= 0.0;
                    if (have) { x1[i] = it->second.front();  sx += x1[i]; }
                }
                const auto itT = dp->columns.find("T");
                have = have && sx > 0.0 && itT != dp->columns.end() && !itT->second.empty()
                       && std::isfinite(itT->second.front()) && itT->second.front() > 0.0;
                if (have)
                {
                    for (auto& v : x1) v /= sx;
                    const scalar  T1 = itT->second.front();
                    const sVector K1 = stageVapourK(thermo, T1, Pstage[0], x1);
                    sVector y1(n, 0.0);
                    scalar  sy = 0.0;
                    for (std::size_t i = 0; i < n; ++i) { y1[i] = K1[i] * x1[i];  sy += y1[i]; }
                    if (sy > 0.0 && std::isfinite(sy))
                    {
                        for (auto& v : y1) v /= sy;
                        const columnDecanter::Result lay = columnDecanter::split(thermo, decSpec, Pstage[0], y1, 1.0, 1.0);
                        if (lay.split && lay.wOrg > 0.0 && lay.wAq > 0.0)
                        {
                            decSeed.layers = lay;
                            decSeed.yCond  = y1;
                            decSeed.Tvlle  = T1;
                            decSeed.R = (decSpec.word == "organic") ? lay.wOrg / lay.wAq : lay.wAq / lay.wOrg;
                            if (decSpec.mixedReflux()) decSeed.R = columnDecanter::refluxRatioOf(decSpec, lay.wOrg);
                            decSeed.how = "the declared stage profile's top vapour (stage 1 at "
                                          + std::to_string(T1) + " K) condensed at the decanter T";
                        }
                    }
                }
            }
            catch (const std::exception&) { /* the heteroazeotrope's start stands */ }
        }
        R = decSeed.R;
        if (verbosity >= 1)
            std::cout << "  [decanter] heterogeneous start: " << decSeed.how << "; condensate seed x = ("
                      << [&]{ std::ostringstream o; o << std::setprecision(4);
                              for (std::size_t i = 0; i < n; ++i)
                                  o << (i ? ", " : "") << thermo.comp(i).name() << " " << decSeed.yCond[i];
                              return o.str(); }()
                      << "), reflux ratio seed R = " << std::setprecision(5) << R
                      << " (the lever rule of its two layers: organic fraction "
                      << decSeed.layers.wOrg << ")\n";
    }
    const scalar Rseed = R;
    scalar& decHomS = cont.decHomS;      // reflux blend: 0 = total condenser at R = decRhom, 1 = the decanter (continuation)
    const scalar decRhom = 8.0;
    columnDecanter::Trial& decFrozen = cont.decFrozen;      // the held decanter of the continuation's first rung
    if (decant)
    {
        decFrozen.R = decRhom;  decFrozen.w = decSeed.layers.wOrg;
        decFrozen.xOrg = decSeed.layers.xOrg;  decFrozen.xAq = decSeed.layers.xAq;
    }

    // ---- CMO flow profile L[j] (down), V[j] (up) -----------------------
    traffic.L.assign(N, 0.0);  traffic.V.assign(N, 0.0);
    std::vector<scalar>& L = traffic.L;
    std::vector<scalar>& V = traffic.V;
    if (specBoil)
    {
        //  The SEED's D and R from the two declared specs, ANNOUNCED (no silent
        //  crutch): the non-reactive overall balance gives D = F - draws - B,
        //  and the boil-up fixes the vapour leaving the reboiler, from which
        //  the constant-molal vapour profile climbs to V_2 = (R+1) D.  The
        //  full MESH then solves D and R as unknowns.
        scalar tF = 0.0, tD = 0.0;
        for (std::size_t j = 0; j < N; ++j) { tF += Ffeed[j]; tD += Udraw[j] + Wdraw[j]; }
        D = tF - tD - Bspec;
        if (!(D > 0.0))
            throw InfeasibleTrial("DistillationColumn '" + dict->name()
                + "': bottomsRate >= the feed less the draws -- no distillate"
                " is left for the seed profile.");
        scalar Vup = boilup * Bspec;               // vapour leaving the reboiler
        for (std::size_t j = N - 2; j >= 1; --j)
            Vup += (1.0 - qfeed[j]) * Ffeed[j] - Wdraw[j];
        R = Vup / D - 1.0;
        if (!(R > 0.0))
            throw InfeasibleTrial("DistillationColumn '" + dict->name()
                + "': the boil-up leaves no reflux in the seed profile"
                " (R = " + std::to_string(R) + ").");
        if (verbosity >= 2)
            std::cout << "  [solver] bottomsRate/boilupRatio: the CMO seed"
                         " takes D = F - B = " << D*3600.0 << " kmol/h and"
                         " R = " << R << " from the boil-up; the full MESH"
                         " solves D as an unknown\n";
    }
    if (refluxShare)
    {
        //  C587 S-B3a1: stage j receives c_j R D of the reflux, so L_j = R D sum_{k<=j} c_k
        //  + sum (q F - U): EXACTLY 0 on the dry stages above the topmost share (no feed or
        //  draw is admitted there).  V is unchanged: all the vapour still rises to the condenser.
        const std::vector<scalar>& c = *refluxShare;
        L[0] = c[0] * (R * D);
        for (std::size_t j = 1; j < N; ++j)
            L[j] = L[j-1] + c[j] * (R * D) + qfeed[j]*Ffeed[j] - Udraw[j];
    }
    else
    {
    L[0] = R * D;                                  // reflux
    for (std::size_t j = 1; j < N; ++j) L[j] = L[j-1] + qfeed[j]*Ffeed[j] - Udraw[j];
    }
    if (N > 1) V[1] = (R + 1.0) * D;               // vapour rising into stage 1
    //  V[0] is the vapour LEAVING stage 1.  Under a TOTAL condenser stage 1 is
    //  the top tray and sends (R+1) D up to the condenser, which returns R D as
    //  reflux; the stage-1 rows below carry that as their net, D y_1, so V[0]
    //  enters no balance -- but it is the tray's traffic, which the
    //  hydraulics rate and the full MESH solves.  Under a PARTIAL condenser
    //  stage 1 IS the condenser: no vapour rises out of it, and its vapour
    //  product is the distillate.
    V[0] = partialCond ? 0.0 : (R + 1.0) * D;
    for (std::size_t j = 1; j + 1 < N; ++j) V[j+1] = V[j] - (1.0 - qfeed[j])*Ffeed[j] + Wdraw[j];

    scalar totFeed = 0.0, totDraw = 0.0;
    for (std::size_t j = 0; j < N; ++j) { totFeed += Ffeed[j]; totDraw += Udraw[j] + Wdraw[j]; }
    traffic.Bf = totFeed - D - totDraw;            // bottoms by overall balance
    scalar& Bf = traffic.Bf;
    if (Bf <= 0.0)
        throw InfeasibleTrial(columnDiagnosis::noBottomsSentence(dict->name(), totFeed, D, totDraw) + "  (B = sumF - D - sumDraws <= 0, infeasible trial)");
    for (std::size_t j = 1; j < N; ++j)
        if (V[j] <= 0.0 || L[j] < 0.0)
            throw std::runtime_error("DistillationColumn(simultaneous): column '" + dict->name()
                + "': (A) the specification is physically infeasible: the constant-molal-overflow flows"
                " leave stage " + std::to_string(j + 1) + " with a vapour rate of "
                + std::to_string(V[j] * 3600.0) + " kmol/h and a liquid rate of "
                + std::to_string(L[j] * 3600.0) + " kmol/h -- a feed/draw combination starves the column"
                " there.  Lower the side draws or the distillate rate, or raise the reflux.");

    // ---- Optional reaction: equilibrium reactive distillation ----------
    //  Mole-conserving (Σν = 0) reactions only (esterification, transester.):
    //  total moles are preserved, so the CMO flow profile above is untouched.
    //  Each reactive stage gains ONE unknown -- the molar extent ξ_j -- closed
    //  by an activity-based equilibrium residual  Σ_i ν_i ln(γ_i x_i) = ln K_a.
    //  The reaction HEAT is NOT fed back into the CMO flows: this is the honest
    //  bubble-point SCREENING model for reactive distillation; the full energy
    //  coupling is the deferred full-MESH step.
    ColumnReaction& rxs = spec.rx;
    const sVector& nu = rxs.nu;
    std::vector<std::size_t>& rxStages = rxs.rxStages;
    const scalar& Ka298 = rxs.Ka298;
    const scalar& dHrxn = rxs.dHrxn;
    const KaForm& kaForm = rxs.kaForm;
    const std::shared_ptr<Formula>& lnKaFormula = rxs.lnKaFormula;
    const scalar& kaTmin = rxs.kaTmin;
    const scalar& kaTmax = rxs.kaTmax;
    const bool& kinetic = rxs.kinetic;
    const bool& adsorption = rxs.adsorption;
    const bool& kineticExpr = rxs.kineticExpr;
    const scalar& mCatPerStage = rxs.mCatPerStage;
    const bool& reactive = rxs.reactive;
    //  ln K_a(T): THE ONE HOME of the equilibrium constant, whatever form the
    //  case declared.  `Ka298`/`dHrxn`/`Ka` keep their arithmetic exactly (the
    //  logarithm of the same product), so the esterification columns are
    //  byte-identical.  `fromRecords` is ln K_a = -Sum nu_i [g_ig,i(T)/(R T) +
    //  ln(Psat_i(T)/P0)] on the SAME records that price the energy rows, so a
    //  column cannot carry one heat of reaction in its K and another in its
    //  energy balance; it needs no more than the records and refuses by name
    //  where one lacks a datum.
    auto lnKaAt = [&](scalar T) -> scalar {
        if (kaForm == KaForm::formula)
            return lnKaFormula->evaluate(std::vector<scalar>{T});
        if (kaForm == KaForm::records)
        {
            //  The pure-liquid standard state of each species is the liquid
            //  in equilibrium with its own ideal-gas datum:
            //  mu_L = g_ig + RT ln(f_ref/P0), f_ref the package's reference
            //  fugacity (Psat for an ideal vapour; phi_sat Psat exp(Vliq (P -
            //  Psat)/RT) for a real one -- C235, the same factor K reads).
            const scalar Rg = 8.314462, P0 = 1.0e5;
            scalar acc = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                if (nu[i] == 0.0) continue;
                acc += nu[i] * (thermo.comp(i).g_pure_ig(T) / (Rg * T)
                                + std::log(thermo.pureLiquidReference(i, T, Pstage[0]) / P0));   // reactive: one P (S1-10)
            }
            return -acc;
        }
        return std::log(Ka298 * std::exp(-dHrxn / 8.314462 * (1.0/T - 1.0/298.15)));
    };
    //  A species whose record states no s_298 is refused HERE, by name: the
    //  start-up trials below swallow a throw as a failed trial.
    if (reactive && kaForm == KaForm::records)
        for (std::size_t i = 0; i < n; ++i)
            if (nu[i] != 0.0 && thermo.comp(i).hasGibbsData()) (void)thermo.comp(i).S298();
    const std::size_t nRx = rxStages.size();
    std::vector<int> extentOf(N, -1);
    for (std::size_t k = 0; k < nRx; ++k) extentOf[rxStages[k]] = static_cast<int>(k);

    //  A REACTIVE FULL MESH PRICES THE HEAT OF REACTION ON THE ELEMENTS DATUM
    //  AND ON NOTHING ELSE (C231): every species that reacts must carry its
    //  formation datum, or the energy rows would silently lose the reaction
    //  heat (the sensible-datum fallback deletes it).  Refused by name here.
    if (spec.hasPressureProfile && !hs.formation)
        throw std::runtime_error("DistillationColumn '" + dict->name() + "': `pressureProfile` is refused"
            " on the sensible-datum enthalpy surface (a species without a formation datum, see the"
            " enthalpy-GAP announcement above): that surface prices H(T, x) with no pressure, so only"
            " the K values would see the stage pressure and the energy rows would not.  Supply"
            " `standardThermochemistry` for every species, or remove the block.");
    if (reactive && fullMeshWord)
    {
        if (!hs.formation)
            throw std::runtime_error("DistillationColumn '" + dict->name()
                + "': a reactive full MESH needs the formation (elements)"
                " datum, because the heat of reaction rides on it and the"
                " stage energy rows carry no separate reaction term; the feeds"
                " fall back to the sensible datum (see the enthalpy-GAP"
                " announcement above).  Supply `standardThermochemistry` for"
                " the species.");
        for (std::size_t i = 0; i < n; ++i)
        {
            if (nu[i] == 0.0) continue;
            try { (void)thermo.comp(i).h_pure_ig(298.15);
                  if (kaForm == KaForm::records)
                      (void)thermo.comp(i).g_pure_ig(298.15); }
            catch (const std::exception& e)
            {
                rethrowHardRefusal();   // C398 TG-01: a hard refusal is never a number
                throw std::runtime_error("DistillationColumn '" + dict->name()
                    + "': the reacting species '" + thermo.comp(i).name()
                    + "' has no formation datum the reactive full MESH can"
                    " price (" + std::string(e.what()).substr(0,
                        std::string(e.what()).find('\n')) + ").  The heat of"
                    " reaction is the difference of the species' formation"
                    " enthalpies on the elements datum; declare"
                    " `standardThermochemistry { dHf_298 ...; s_298 ...; }` in"
                    " the component record (or a case-local overlay) -- no"
                    " value is invented.");
            }
        }
        if (kaForm == KaForm::records)
        {
            //  The announced origin of every datum that is an ESTIMATE: K_a and
            //  the heat of reaction inherit its error.
            for (std::size_t i = 0; i < n; ++i)
            {
                if (nu[i] == 0.0) continue;
                for (const char* fld : { "dHf_298", "dGf_298", "s_298" })
                {
                    const OriginInfo oi = thermo.comp(i).provenanceFor(fld);
                    if (oi.origin != Origin::estimated) continue;
                    const std::string msg = "column '" + dict->name()
                        + "': K_a(T) `fromRecords` and the heat of reaction"
                        " inherit the ESTIMATED " + std::string(fld)
                        + " of '" + thermo.comp(i).name() + "' ("
                        + (oi.method.empty() ? "estimate" : oi.method)
                        + "); an error in it is an error in the equilibrium"
                        " constant (exp of the Gibbs error / RT).  Hold the"
                        " result against a measured K_a(T) before trusting it.";
                    if (AdvisoryLog::instance().addAnnouncedOnce(
                            "ka-estimated:" + thermo.comp(i).name() + ":" + fld,
                            "approximation", "warning",
                            "distillationColumn '" + dict->name() + "' K_a(T)", msg))
                        std::cerr << "  [reaction] " << msg << "\n";
                }
            }
        }
    }

    const std::size_t nv = n;                      // vars per stage
    const std::size_t nExtents = kinetic ? 0 : nRx; // kinetic: extent is COMPUTED, not an unknown
    const std::size_t nDec = decant ? columnDecanter::nUnknowns(n) : 0;   // R, w, x_org, x_aq
    const std::size_t iDec = N * nv + nExtents;
    const std::size_t nU = iDec + nDec;
    //  THE MAP OF THE UNKNOWNS AND ROWS (C566 S5, ColumnLayout.H): the CMO MESH's, and the
    //  full MESH's, built once; the stage unpack/pack, the box and the names read them.
    columnLayout::Layout cmoLay;
    cmoLay.kind = columnLayout::Layout::Kind::cmo;
    cmoLay.N = N;  cmoLay.n = n;  cmoLay.blockSize = nv;
    cmoLay.nExtents = nExtents;  cmoLay.nDecanter = nDec;
    cmoLay.partialCondenser = partialCond;
    for (std::size_t j = 0; j < N; ++j) if (Ffeed[j] > 0.0) { cmoLay.feedStage = static_cast<int>(j); break; }
    for (std::size_t i = 0; i < n; ++i) cmoLay.comp.push_back(thermo.comp(i).name());
    columnLayout::Layout fullLay = cmoLay;
    fullLay.kind = columnLayout::Layout::Kind::full;
    fullLay.blockSize = n + 2;
    fullLay.distillateUnknown = specBoil;

    //  EVERY MESH SOLVES ON DIMENSIONLESS BALANCES (DEV.md §5 A7, 2026-09-27;
    //  taken first for the kinetic column alone, then for every column).  A
    //  component balance is a molar flow (kmol/s); the bubble-point row beside
    //  it, Sum(y) - 1, is a pure number.  newtonND takes ONE absolute
    //  tolerance and ONE line-search merit, ||F||_2, over both, so on a small
    //  column (column05's feeds are ~1e-5 kmol/s) the balances weighed 1e-5
    //  of the Sum(y) rows and the 1e-9 tolerance let a balance stay open by
    //  ~5e-5 of the feed.  On the kinetic column that failed twice, measured
    //  on column05's system: a charge whose imbalance stayed under 1e-9
    //  kmol/s was never solved at all (ZERO Newton iterations, the profile
    //  left non-reactive), and a larger one was refused by the line search
    //  (alpha fell to 1/32 and the run stalled at a floor proportional to the
    //  charge).  The same absolute tolerance on a column fed 1e-8 kmol/s is
    //  met by the SEED wherever the seed already satisfies the other rows --
    //  which is what `check_degenerate_limits` A8 runs to see it.
    //
    //  WHICH SCALE, and why not a per-row one.  src/solver/Convergence.H
    //  normalises a residual by the terms its equation balances.  Summed over
    //  the stages a column's component balances TELESCOPE: the internal L and
    //  V cancel and what is left is feed = products, so what the column
    //  balances is its feed.  Dividing every balance row by the total feed
    //  makes it a fraction of what enters -- exactly the closure a reader
    //  checks -- and it is a CONSTANT row scale, so the Newton direction and
    //  the root are unchanged; only what the tolerance and the line search
    //  count as progress moves.  The per-row alternative (each row over the
    //  sum of its own |terms|) was measured and rejected: it inflates a trace
    //  component's row by the inverse of its own ~1e-10 flows, asking for a
    //  relative precision the finite-difference Jacobian cannot resolve, and
    //  it moves with the iterate -- 11 of the corpus's 15 MESH cases failed
    //  to converge under it, and the other four took 13-60 iterations where
    //  the feed scale takes 5-20 on all but stripper02.
    const scalar balanceScale = 1.0 / totFeed;     // totFeed > Bf > 0 (above)
    //  THE DECANTER'S REFLUX (C538 B4): the condensate (the vapour y_1 leaving
    //  stage 1, flow C) is split at the decanter T by the flash's own LL kernel
    //  and the reflux Lr is drawn from the declared liquid.  A trial the liquid
    //  cannot supply is continued by the other liquid (continuous residual); the
    //  converged column that stands on it is refused by name below.
    auto decanterReflux = [&](const sVector& yv, scalar C, scalar Lr)
    {
        sVector yy = yv;
        scalar sy = 0.0;
        for (auto& v : yy) { v = std::max<scalar>(v, 0.0); sy += v; }
        if (sy > 0.0) for (auto& v : yy) v /= sy;
        return columnDecanter::split(thermo, decSpec, Pstage[0], yy, C, Lr);
    };
    if (verbosity >= 2)
    {
        std::ostringstream f;                      // leave std::cout's format as found
        f << std::scientific << std::setprecision(4) << totFeed;
        std::cout << "  [solver] MESH: each component balance"
                     " is divided by the total feed (" << f.str() << " kmol/s),"
                     " so it is a fraction like the Sum(y) - 1 row beside it and"
                     " the 1e-9 tolerance is relative\n";
    }

    // Reaction rate r [mol/(g_cat·s)] at a stage (pseudo-homogeneous or adsorption
    // LHHW).  a_i = γ_i x_i; for the adsorption model a'_i = K_i a_i / M_i and the
    // rate is divided by (Σ a'_i)².  Forward over the declared forward orders
    // (Reaction::forwardOrder), reverse over the products (ν>0) at their
    // stoichiometry.  The stage extent is then r · m_cat (per stage).
    //
    //  AN ABSENT SPECIES IS THE SAME LIMIT ON BOTH LEGS (D06, 2026-09-27).
    //  This loop used to multiply only when a > 0 and then patch the forward
    //  leg alone -- `else if (nu < 0) af = 0` -- so an ABSENT PRODUCT left
    //  `ar` at 1.0: the reverse rate priced as though that product sat at
    //  unit activity.  Reachable two ways: a Newton trial that drives a
    //  product's x to or below zero (the clamp below makes it exactly zero,
    //  and the residual then jumped by kr·Π(others) across that boundary),
    //  and an adsorption law whose product had no K.  The rule is now the
    //  one RateLaw::netRate and every reactor in reactor/, batch/ and
    //  dynamic/ already use: a^p with p > 0 is 0 at a = 0, on BOTH legs, by
    //  std::pow and with no special case -- so the two legs cannot be
    //  patched apart again.  For a > 0 and a mass-action order (order = |nu|)
    //  the arithmetic is unchanged.
    auto rateAt = [&](const sVector& xj, scalar Tj, const sVector& gam) -> scalar {
        return columnReaction::rate(rxs, thermo, xj, Tj, Pstage[0], gam);   // reactive: one P (S1-10)
    };

    // Pack/unpack u = [x_{0,0..n-2}, T_0, x_{1,...}, T_1,...].
    auto unpack = [&](const sVector& u, std::size_t j, sVector& xj, scalar& Tj) {
        cmoLay.unpackStage(u, j, xj, Tj);
    };
    //  A STATE WITH A NEGATIVE MOLE FRACTION IS NOT A STATE (C245 slice 2,
    //  kernel audit Rank 1/2).  The box of the Newton (below) keeps every
    //  carried x_i >= 0 by the fraction-to-boundary rule, but 1 - sum(x) is a
    //  linear inequality a box cannot hold; a trial that breaks it is REFUSED
    //  here -- the solver's own "shorten the step" -- instead of being priced
    //  at a clamped composition.
    //  The room is 0.05, not rounding: measured 2026-11-08, a refusal at
    //  1e-9 (or 1e-6) makes the face 1 - sum(x) = 0 a WALL -- every Newton
    //  step that points through it is shortened to nothing and column05
    //  went from 17 to 285 iterations, column19/20's CMO seed stopped
    //  NOT converged; at 0.05 they converge in 20 / 16 / 16.  What 0.05
    //  refuses is a composition no stage model could price.
    //  The refusals below belong to the bounded contract.  A case may DECLARE
    //  `newton legacy;` in the column's operation to keep the legacy Newton
    //  and its legacy residual (DEV.md 4c C245 slice 3, C246 knob 1): the
    //  default is the bounded Armijo contract for every package, aqueous
    //  chemistry included -- stripper01 and column13 converge in 6 iterations
    //  under it (measured 2026-11-08); stripper02, a heel case (NH4HS in the
    //  liquid, V -> 1), stalls at |F| = 1.1e-2 and declares legacy.
    //  ONE HOME for the choice (DEV.md 4c C246 (3)): the operation's
    //  `newton bounded|legacy` and the solverDict block's
    //  `distillationColumn { lineSearch armijo|none; }` mean the same thing
    //  (armijo = bounded, none = legacy); a case declares it ONCE, and both
    //  at once is refused.  The block's keys reach `dict` through
    //  buildAugmentedDict, so they are read here as top-level entries.
    //  (C566 S4b: the word's refusals -- not bounded|legacy, both homes declared,
    //  lineSearch not armijo|none -- are raised in refuseDeclaredColumnKeys at read time.)
    std::string newtonWord =
        operDict->lookupWordOrDefault("newton", "bounded");
    if (dict->found("lineSearch"))
    {
        const std::string ls = dict->lookupWord("lineSearch");
        newtonWord = (ls == "none") ? "legacy" : "bounded";
        if (verbosity >= 1)
            std::cout << "  [solver] column Newton: lineSearch " << ls
                      << " (system/solverDict)\n";
    }
    const bool meshBoxed = (newtonWord != "legacy");
    //  The residual reads the contract as the Continuation's two flags (C566 S10): both
    //  follow the declared word; `refuseFractions` is also switched off while the rung
    //  "reaction-off seed" runs (see there).
    cont.refuseFractions = meshBoxed;
    cont.refuseQuotient  = meshBoxed;
    bool& refuseFractions = cont.refuseFractions;

    // Residual: n-1 component balances + bubble-point per stage (+ reaction).
    //  rxnActive is a HOMOTOPY switch: phase 1 solves the column with the
    //  reaction OFF (extents driven to 0 -- robust, converges in a few iters);
    //  phase 2 turns the reaction ON, seeded from the converged non-reactive
    //  profile.  This is the standard way to converge reactive distillation.
    bool& rxnActive = cont.rxnActive;
    scalar& mCatScale = cont.mCatScale;                            // catalyst-mass continuation (kinetic mode)
    //  The equilibrium-mode K_a continuation (phase 2, below): the reactive
    //  row reads  ln Q - ln K_a - (1 - s) * lnOffset_k,  so s = 1 is the
    //  column the case declared and s = 0 is the seed's own quotient.
    scalar& homotopyS = cont.homotopyS;
    cont.lnOffset.assign(nRx, 0.0);
    sVector& lnOffset = cont.lnOffset;

    //  A STAGE REFUSAL ON A NEWTON TRIAL IS A FACT ABOUT THE TRIAL.  After
    //  the seed has been priced, every stage model has shown it can price
    //  this column; a refusal the Newton provokes later (the line search
    //  probing a full step that puts a reactive stage at 63 K, or its
    //  solvent below zero) says the TRIAL is not a state, and it becomes an
    //  InfeasibleTrial -- the solver's own "shorten the step", never an
    //  answer.  Found by this slice on stripper02: with the balances
    //  dimensionless its Newton sat on the same |F| ~ 0.012 plateau the old
    //  one sat on, probed the same absurd full step, and the old run survived
    //  it only because its accept/reject pattern happened to differ.  A
    //  refusal at the SEED still propagates (a missing record refuses there),
    //  and the converged profile is re-priced below with no such catch, so
    //  nothing refused is ever inside an answer.  Announced once, after the
    //  search, like every stage aid.
    //  C566 S6a: the recorder and the evaluation context of the free-function residual
    //  (ColumnResidual.{H,cpp}); the old names are references/wrappers kept for the call sites.
    columnState::TrialRecorder trialRec;
    std::atomic<bool>& seedPriced = trialRec.seedPriced;
    std::atomic<bool>& trialRefused = trialRec.trialRefused;
    std::string&       trialRefusal = trialRec.trialRefusal;
    std::mutex&        trialRefusalLock = trialRec.trialRefusalLock;
    columnState::ColumnEval ev{
        thermo, Pstage, cmoLay, trialRec, traffic, cont,
        N, n, nv, nU, iDec, nDec, nRx,
        R, Rseed, balanceScale,
        Ffeed, zfeed, Udraw, Wdraw,
        murphreeMesh, applyMurphree,
        decant, decSpec,
        reactive, kinetic, extentOf, rxStages, nu, mCatPerStage,
        lnKaAt, rateAt };
    ev.refluxShare = refluxShare;                  // C587 S-B3a1 (nullptr: stage 1)
    ev.refluxT = spec.hasRefluxT ? &spec.Treflux : nullptr;   // C603 S1 (nullptr: bubble point)
    ev.exchange = spec.exchange.empty() ? nullptr : &spec.exchange;   // C1016 (nullptr: no stage duty)
    auto requireFractions = [&](const sVector& xj) { columnResidual::requireFractions(ev, xj); };
    auto stageKOnTrial = [&](std::size_t j, scalar Tj, const sVector& xj) -> sVector
    { return columnResidual::stageKOnTrial(ev, j, Tj, xj); };
    auto announceTrialRefusals = [&]()
    {
        if (!trialRefused.load() || verbosity < 1) return;
        std::cout << "  [solver] a MESH line-search trial could not be priced by"
                     " a stage model (first: \"" << trialRefusal << "\") -- each"
                     " such trial was treated as INFEASIBLE and the step"
                     " shortened.  A solver aid on the PATH only: the seed and"
                     " the converged profile are priced without it.\n";
        trialRefused.store(false);
    };

    using SplitCtx = columnResidual::SplitCtx;
    //  Per stage of the split set: 1 when the stage's EXPLICIT liquid is liquid I (its minority liquid
    //  at the seed) and the lever rule gives liquid II; 0 when liquid II is explicit.  Written by
    //  the phase policy (its restart and the hand-off) for the Newton it runs, read by the padded system's rows and analytic Jacobian.
    std::vector<char> splitExplicitI;
    //  THE EXPLICIT COMPOSITION TERM OF THE EQUILIBRIUM ROW, IN CLOSED FORM
    //  (C545; Theory Guide sec:reactive-lnq-closed-form).  The row reads
    //  sum_i nu_i ln(gamma_i x_i) - ln K_a; its explicit part sum_i nu_i ln x_i
    //  has d/dx_i = nu_i / x_i - nu_n / x_n (x_n = 1 - sum of the carried
    //  fractions), which is 1e8 .. 5e10 where a reactant is exhausted to
    //  x = 1e-9 .. 1e-11 and which no finite-difference step resolves there:
    //  a step small enough for the trace entry is below round-off for the
    //  O(1) entries of the same column (measured 2026-11-30: solver -3.8e7
    //  against -4.3e8 on column19, -2.9e9 against -4.8e10 on column05, and a
    //  Newton that stalls for 80 iterations).  So the Newton differences the
    //  residual WITHOUT that part (`lnXClosed`: the rest -- ln gamma, ln K_a(T),
    //  every other row -- is smooth and stays finite-difference) and this adds
    //  the part's derivative exactly.  A fraction at or below zero keeps its
    //  clamped logarithm in the differenced residual and adds nothing here,
    //  as the finite difference of a clamp gave.
    //  The closed form, its audit and the pair's builder live in ColumnJacobian.{H,cpp}
    //  (C566 S9a): one builder for the simultaneous MESH and the full MESH.
    const columnJacobian::LnQProblem lnQProb{n, &nu, &rxStages};
    //  THE CLOSED FORM MEASURED (CHOUPO_COLUMN_LNQ_AUDIT=1, a developer's check, silent
    //  otherwise): at the converged profile and, from S9a, at the first accepted step of the
    //  K_a continuation; see columnJacobian::lnQAudit.
    auto lnQAudit = [&](const std::function<sVector(const sVector&)>& full,
                        const std::function<sVector(const sVector&)>& smooth,
                        const std::function<void(const sVector&, std::vector<sVector>&)>& closed,
                        const sVector& u, std::size_t row0, std::size_t stride, const char* tag)
    { columnJacobian::lnQAudit(lnQProb, full, smooth, closed, u, row0, stride, tag); };
    auto residualWith = [&](const sVector& u, const SplitCtx* sctx,
                            bool lnXClosed = false) -> sVector
    { return columnResidual::residualWith(ev, u, sctx, lnXClosed); };
    auto residual = [&](const sVector& u) -> sVector { return residualWith(u, nullptr); };
    //  The same residual less the closed-form part, and that part's derivative
    //  (C545, above): what the dense Newton differences and what it adds.
    //  `solverDict { jacobian fd; }` keeps that term on finite differences too
    //  (the word's meaning: finite differences everywhere, for comparison).
    const bool lnQClosed = reactive && !kinetic
                        && dict->lookupWordOrDefault("jacobian", "auto") != "fd";
    auto residualSmooth = [&](const sVector& u) -> sVector { return residualWith(u, nullptr, true); };
    const auto lnQPair = columnJacobian::lnQPair(lnQProb, residualSmooth,
        [&]() { return rxnActive; },                         // phase 1: the row is xi_k
        [&](const sVector& u, std::size_t j, sVector& xj) { scalar Tj = 0.0; unpack(u, j, xj, Tj); },
        N*nv, nv);
    const auto& lnQJacobian = lnQPair.closedFormJacobian;

    // Initial guess: linear T, feed composition at every stage; extents ξ_j = 0.
    //  Non-reactive: the primary feed z + a Tf-anchored ramp (unchanged).
    //  Reactive: the AVERAGED feed composition blended toward uniform (so all
    //  species, incl. products, are present -- avoids ln(0) in the equilibrium
    //  residual) and a T ramp spanning the components' boiling points (the cold
    //  feed T is a poor anchor for a hot reactive column).
    sVector zGuess = z;
    scalar Ttop = Tf - 5.0, Tbot = Tf + 15.0;
    if (reactive)
    {
        sVector zAvg(n, 0.0); scalar Ftot = 0.0;
        for (std::size_t j = 0; j < N; ++j)
        { for (std::size_t i = 0; i < n; ++i) zAvg[i] += Ffeed[j]*zfeed[j][i]; Ftot += Ffeed[j]; }
        if (Ftot > 0.0) for (auto& v : zAvg) v /= Ftot;
        zGuess.assign(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) zGuess[i] = 0.5*zAvg[i] + 0.5/static_cast<scalar>(n);
        scalar tbMin = 1.0e9, tbMax = 0.0;
        for (std::size_t i = 0; i < n; ++i)
        { const scalar tb = thermo.comp(i).Tb();
          if (tb > 0.0) { tbMin = std::min(tbMin, tb); tbMax = std::max(tbMax, tb); } }
        if (tbMax > tbMin) { Ttop = tbMin; Tbot = tbMax; }
        //  A REAL VAPOUR IS SEEDED AT THE PRESSURE'S SATURATION, NOT AT 1 atm
        //  (C235).  The ramp above spans the NORMAL boiling points, which at
        //  the column's P are subcooled states: an ideal vapour prices them
        //  smoothly (phi = 1), a cubic EoS has no vapour root there and
        //  returns the liquid-like root (phi ~ 0.05), so every K on the seed
        //  is a wild number and the CMO Newton starts in a nonphysical basin
        //  (column19 under SRK: stage temperatures of 140 K at iteration 4,
        //  stopped NOT converged).  With a non-ideal vapour both ends move to
        //  the coldest and hottest PURE SATURATION TEMPERATURE at P of the
        //  package's own curves (`saturationCurveSeed`, capped at each
        //  Tc).  Measured on column19: a Trouton estimate overshot methanol's
        //  by 18 K and a ramp end above the C4s' Tc failed the (R, D) form,
        //  so the curve itself is read.  An ideal vapour keeps the ramp it
        //  always had, byte-identical.
        if (tbMax > tbMin && thermo.vapourFugacityDependsOnComposition())
        {
            scalar tsMin = 1.0e9, tsMax = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                if (!(zAvg[i] > 0.0)) continue;
                const scalar ts = saturationCurveSeed(thermo, i, Pstage[0]);   // a seed: the top's P
                if (ts > 0.0) { tsMin = std::min(tsMin, ts); tsMax = std::max(tsMax, ts); }
            }
            if (tsMax > tsMin)
            {
                Ttop = tsMin;  Tbot = tsMax;
                if (verbosity >= 3)
                    std::cout << "  [seed] real-vapour package: the reactive T ramp is"
                                 " taken between the components' own saturation"
                                 " temperatures at P (" << Ttop << " -> " << Tbot
                              << " K) rather than at the normal boiling points\n";
            }
        }
    }
    //  The unit's OWN seed, built first and then offered to the case: linear T
    //  between the end guesses, `zGuess` on every stage.  A declared
    //  `stageProfile` block in `0/internalStates/<SECTOR>/<unit>` replaces
    //  both; with none the two
    //  vectors are exactly what this method has always packed into u0.
    sVector              Tseed(N, 0.0);
    std::vector<sVector> xseed(N, zGuess);
    for (std::size_t j = 0; j < N; ++j)
    {
        const scalar a = static_cast<scalar>(j) / static_cast<scalar>(N - 1);
        Tseed[j] = Ttop + a * (Tbot - Ttop);
    }
    //  THE THERMODYNAMIC SEED (DEV.md 4c C184 slice 2), the ONE place both uses
    //  read it from.  `seed thermodynamic;` in the operation asks for it from
    //  the start; otherwise it is the first rung of a RETRY after a MESH that
    //  returned NOT converged (below, once per Newton phase), never the
    //  default.  A declared `stageProfile` wins over both.
    const std::string seedWord = operDict->lookupWordOrDefault("seed", "default");
    const bool seedThermoAsked = (seedWord == "thermodynamic");
    sVector seedFeedFlow(n, 0.0);                  // the feeds' component flows, [kmol/s]
    if (reactive)                                  // the blended composition the default seed uses
        for (std::size_t i = 0; i < n; ++i) seedFeedFlow[i] = totFeed * zGuess[i];
    else
        for (std::size_t j = 0; j < N; ++j)
            for (std::size_t i = 0; i < n; ++i) seedFeedFlow[i] += Ffeed[j] * zfeed[j][i];
    //  Builds the profile and says so; `why` is the rung it serves.  False
    //  when the package could not build it (the caller refuses or reports).
    auto thermodynamicSeed = [&](sVector& Tp, std::vector<sVector>& xp, std::string& whyNot) -> bool
    {
        const ThermodynamicProfile tp = thermodynamicProfile(
            thermo, seedFeedFlow, Pstage[0], N, D / (D + Bf), partialCond);   // a seed: at the top's P, announced
        if (!tp.ok) { whyNot = tp.why; return false; }
        Tp = tp.T;  xp = tp.x;
        if (verbosity >= 2)
        {
            scalar aMax = 1.0;
            for (auto a : tp.alpha) aMax = std::max(aMax, a);
            std::ostringstream m;                  // a fresh stream: no inherited precision or fixed flags
            m << "  [seed] thermodynamic profile at P = " << Pstage[0] << " Pa: feed bubble point "
              << tp.Tbubble << " K"
              << (tp.Tdew > 0.0 ? ", dew point " + std::to_string(tp.Tdew) + " K" : std::string())
              << "; relative volatilities up to " << aMax
              << " at the bubble point; Fenske-like split for D/F = " << D / (D + Bf)
              << "; stage T " << tp.T.front() << " K (top) -> " << tp.T.back()
              << " K (bottom)\n";
            std::cout << m.str();
        }
        return true;
    };
    //  A declared interior wins outright: the profile is neither built nor printed,
    //  and the case is never refused because it could not be.
    const bool profileDeclared = (declaredInterior("stageProfile") != nullptr);
    if (seedThermoAsked && !profileDeclared)
    {
        std::string whyNot;
        if (!thermodynamicSeed(Tseed, xseed, whyNot))
            throw std::runtime_error("DistillationColumn '" + dict->name() + "': `seed"
                " thermodynamic;` was asked and the profile could not be built -- "
                + whyNot + ".  Delete the key (the default seed) or declare a"
                " stageProfile.");
    }
    //  Announced once per column; under `fullMESH` this CMO solve is only the seed.
    if (verbosity >= 1 && !fullMeshWord)
        std::cout << cmoModelLine(dict->name());
    if (verbosity >= 1 && (refluxShare || spec.feedSplit))
    {
        //  C587 S-B3a1: what the shares declare, under the column header.
        std::ostringstream o;
        o << std::setprecision(6);
        if (refluxShare)
        {
            const std::vector<scalar>& c = *refluxShare;
            std::size_t kTop = 0;
            while (kTop < N && !(c[kTop] > 0.0)) ++kTop;
            scalar kMean = 0.0;
            o << "  [shares] reflux returned by shares:";
            for (std::size_t j = 0; j < N; ++j)
                if (c[j] > 0.0) { o << " stage " << j + 1 << " " << c[j] << ";"; kMean += j * c[j]; }
            o << "\n";
            if (kTop > 0)
                o << "  [shares] stages 1-" << kTop << " receive no liquid (dry): vapour passes, L = 0\n";
            const scalar nActive = static_cast<scalar>(N) - kMean;
            o << "  [shares] active stages N - sum k c_k = " << nActive << " of " << N
              << " (reboiler included; k 0-based from stage 1); trays " << nActive - 1.0
              << " of " << N - 1 << "\n";
        }
        for (const auto& r : feedRecords)
            if (!r.split.empty())
            {
                o << "  [shares] feed '" << r.name << "' split:";
                for (const auto& [js, phi] : r.split) o << " stage " << js + 1 << " " << phi << ";";
                o << "\n";
            }
        std::cout << o.str();
    }
    const bool seedDeclared = seedFromDeclaredInterior(N, thermo, Tseed, xseed, verbosity,
        "simultaneous", seedThermoAsked
            ? "thermodynamic profile (feed bubble point, relative volatilities, Fenske-like split; `seed thermodynamic;`)"
            : nullptr);
    //  A retry may not override a declaration, nor repeat what was asked.
    const bool retryWithThermoSeed = !seedThermoAsked && !seedDeclared;

    auto packSeed = [&](const sVector& Tp, const std::vector<sVector>& xp) {
        sVector u(nU, 0.0);
        for (std::size_t j = 0; j < N; ++j) cmoLay.packStage(u, j, xp[j], Tp[j]);
        if (decant) columnDecanter::pack(decSeed.layers, Rseed, u, iDec);
        return u;
    };
    //  THE DECANTER'S COLUMN SEED: the rectifying stages start benzene-rich, i.e. on the
    //  heterogeneous branch: stage 1 carries the refluxed layer, the profile blends linearly
    //  to the main feed's stage; temperatures from the heterogeneous vapour's temperature.
    //  A declared interior is never touched.
    std::size_t decFeedStage = 0;
    for (std::size_t j = 0; j < N; ++j) if (Ffeed[j] > Ffeed[decFeedStage]) decFeedStage = j;
    auto decanterTop = [&](sVector& Tp, std::vector<sVector>& xp)
    {
        if (!decant || seedDeclared || decFeedStage == 0) return;
        const sVector& xl = (decSpec.word == "organic") ? decSeed.layers.xOrg : decSeed.layers.xAq;
        const scalar Ttop0 = (decSeed.Tvlle > 0.0) ? decSeed.Tvlle : Tp[0];
        for (std::size_t j = 0; j < decFeedStage; ++j)
        {
            const scalar t = static_cast<scalar>(j) / static_cast<scalar>(decFeedStage);
            scalar sx = 0.0;
            for (std::size_t i = 0; i < n; ++i)
            {
                xp[j][i] = std::max<scalar>((1.0 - t) * xl[i] + t * xp[decFeedStage][i], 1.0e-6);
                sx += xp[j][i];
            }
            for (auto& v : xp[j]) v /= sx;
            Tp[j] = (1.0 - t) * Ttop0 + t * Tp[decFeedStage];
        }
    };
    decanterTop(Tseed, xseed);
    sVector u0 = packSeed(Tseed, xseed);
    //  THE WARM START FROM THE PREVIOUS RECYCLE PASS (C545).  Inside a recycle
    //  the flowsheet hands this column the profile its own converged solve
    //  published on the previous pass (UnitOperation::previousPassProfile; the
    //  unit keeps nothing between passes).  From the second pass on the first
    //  Newton starts there instead of repeating, on every pass, whatever the
    //  default seed costs -- measured on column23: a default-seed Newton that
    //  fails through its Levenberg-Marquardt steps and is rescued by the
    //  thermodynamic profile, on every pass.  A START, never an answer: same
    //  equations, same tolerance, same box (built from the default seed
    //  below).  A declared stageProfile wins; reactive and decanter columns
    //  carry unknowns the stage profile does not hold and are not warm-started;
    //  a profile that does not describe this column (stage count, component
    //  set, a non-finite entry) is not used.  When the Newton from it does not
    //  converge the pass is re-solved from the default seed with the whole
    //  ladder, announced.
    sVector uWarm;
    if (!seedDeclared && !reactive && !decant)
        if (const UnitProfile* pp = previousPassProfile())
        {
            bool ok = (pp->xAxis == "stage");
            sVector Tw;  std::vector<sVector> xw(N, sVector(n, 0.0));
            auto tcol = pp->columns.find("T");
            ok = ok && tcol != pp->columns.end() && tcol->second.size() == N;
            if (ok) Tw = tcol->second;
            for (std::size_t i = 0; ok && i < n; ++i)
            {
                auto xc = pp->columns.find("x_" + thermo.comp(i).name());
                ok = xc != pp->columns.end() && xc->second.size() == N;
                for (std::size_t j = 0; ok && j < N; ++j) xw[j][i] = xc->second[j];
            }
            for (std::size_t j = 0; ok && j < N; ++j)
            {
                ok = std::isfinite(Tw[j]) && Tw[j] > 0.0;
                for (std::size_t i = 0; ok && i < n; ++i)
                    ok = std::isfinite(xw[j][i]) && xw[j][i] >= 0.0 && xw[j][i] <= 1.0;
            }
            if (ok) uWarm = packSeed(Tw, xw);
        }

    solver::NDOptions opts = columnLadder::baseNewtonOptions(80);   // the MESH residual is a pure function (thread-safe)

    //  THE SIMULTANEOUS MESH DECLARES ITS BOX AND TAKES THE ARMIJO CONTRACT
    //  (DEV.md 4c C245 slice 2; the full MESH below was slice 1's proof
    //  caller).  Every carried x_i in [0, 1]; every stage T in
    //  [0.5 Tsat,min, 1.2 Tsat,max] of the components fed (pure saturation at
    //  P), never so tight that the seed lies outside; the equilibrium extents
    //  free.  typX per block (x 0.1, T 300 K, extent = the total feed) turns
    //  the finite-difference step into h = sqrt(eps) max(|u|, typX), one-sided
    //  at a bound.  (V and L are not unknowns of this MESH; they are the CMO
    //  flows.)  The residual refuses -- InfeasibleTrial -- a trial with a
    //  negative mole fraction or gamma x <= 0 in the reactive row.
    //  EXCEPT where the case declares `newton legacy;` (stripper02: a heel
    //  case -- NH3 bound as NH4HS leaves the vapour balance as V -> 1 -- on
    //  which the monotone Armijo search stops NOT converged at |F| = 1.1e-2
    //  after 80 iterations, with the old K surface and with a continuous one
    //  alike, while the legacy search converges in 43; kernel audit Rank 3e,
    //  slice 3, check_stagek_continuity's docstring has the diagnosis).  The
    //  declaration is announced: a solver aid is visible and the student's.
    if (!meshBoxed)
    {
        if (verbosity >= 1)
            std::cout << "  [solver] simultaneous MESH: `newton legacy;` is"
                         " DECLARED by the case, so the legacy Newton (monotone"
                         " line search, no bounds, clamped residual) is used"
                         " instead of the bounded Armijo contract\n";
    }
    else
    {
        const auto satRange = columnLadder::feedSaturationRange(thermo, Pstage[0], Pstage[N-1], N, n, Ffeed, zfeed);
        const scalar tsMin = satRange.tsMin, tsMax = satRange.tsMax;
        cmoLay.box(opts.lower, opts.upper, tsMin, tsMax, Tseed);
        cmoLay.typX(opts.typX, totFeed, Rseed);
        opts.globalisation = solver::Globalisation::armijo;
        //  The per-unknown step caps a case may declare (DEV.md 4c C246 (3)):
        //  `maxStepT` (K per stage temperature) and `maxStepX` (mole-fraction
        //  change per iteration).  Absent = no cap, as before.  Extents are
        //  uncapped.  Announced with the value: the aid is the student's.
        if (dict->found("maxStepT") || dict->found("maxStepX"))
        {
            const scalar mT = dict->found("maxStepT")
                ? dict->lookupScalar("maxStepT")
                : std::numeric_limits<scalar>::infinity();
            const scalar mX = dict->found("maxStepX")
                ? dict->lookupScalar("maxStepX")
                : std::numeric_limits<scalar>::infinity();
            //  (maxStepT / maxStepX > 0 is refused at read time, refuseDeclaredColumnKeys.)
            opts.maxStep.assign(nU, std::numeric_limits<scalar>::infinity());
            for (std::size_t j = 0; j < N; ++j)
            {
                for (std::size_t i = 0; i + 1 < n; ++i) opts.maxStep[j*nv + i] = mX;
                opts.maxStep[j*nv + (n-1)] = mT;
            }
            if (verbosity >= 1)
                std::cout << "  [solver] column Newton step caps (system/solverDict):"
                          << (dict->found("maxStepT") ? " maxStepT = " + std::to_string(mT) + " K" : "")
                          << (dict->found("maxStepX") ? " maxStepX = " + std::to_string(mX) : "")
                          << "\n";
        }
    }

    //  THE MESH JACOBIAN IS BLOCK-TRIDIAGONAL, AND THE SOLVER IS TOLD SO.
    //  Stage j's residual sees only stages j-1, j, j+1 (measured on the
    //  corpus before this was written: max off-band |J| = 0, exactly).
    //  Declaring the structure buys the Curtis-Powell-Reid colored
    //  Jacobian -- ~3*nv residual evaluations per iteration, INDEPENDENT
    //  of the stage count, where dense costs N*nv -- and a block-Thomas
    //  solve.  The declaration is VERIFIED on the first iteration against
    //  the dense Jacobian and refuses by name if false; the measured
    //  off-band maximum is announced below, because a declared structure
    //  is a solver aid and aids report aloud (the no-silent-crutch rule).
    //  C587 S-B3a1: with reflux shares every receiving stage's row reads stage 1's vapour, so
    //  the Jacobian is not block-tridiagonal: dense differences (announced with the Jacobian).
    if (!murphreeMesh && !refluxShare) opts.blockTri = { N, nv };   // C538: Murphree couples every stage below
    //  The audit (structure, analytic derivatives) is taken once per unit per
    //  run (the flowsheet holds the ledger across recycle passes; architect's
    //  decision of 2026-11-30): the reaction-off and reaction-on rows are two
    //  systems, and a later Newton on the same rows reads the verdict.
    opts.auditLedger = jacobianAuditLedger();
    opts.auditPhase  = [&rxnActive]() { return std::string(rxnActive ? "CMO MESH, reaction on" : "CMO MESH"); };
    //  THE ANALYTIC MESH JACOBIAN (C545).  Where every K_i of the package is
    //  gamma_i(T, x) R_i(T, P) (ThermoPackage::gammaTimesTemperatureFactorK)
    //  and the activity model differentiates itself (NRTL), the CMO MESH's
    //  Jacobian bands are assembled by the CHAIN RULE from the model's
    //  d ln gamma / dx, d ln gamma / dT and d ln R / dT (the analytic
    //  d ln Psat / dT of each record's own correlation where R = Psat/P; a
    //  forward difference of ln R otherwise, said), instead of ~3 nv residual
    //  evaluations that each re-price every stage.  `solverDict { jacobian
    //  fd; }` forces the coloured differences; `analytic` refuses where the
    //  analytic path does not apply; the default `auto` takes it where it
    //  applies and says so.  The first iteration's dense FD audit still
    //  measures the analytic bands against finite differences.
    const std::string jacWord = dict->lookupWordOrDefault("jacobian", "auto");
    long analyticPackageEvals = 0;
    std::mutex analyticCountLock;
    std::string analyticWhyNot;
    //  The activity model of the EQUAL-ACTIVITY rows (two liquids on a stage, the decanter's
    //  layers): the first liquid phase's own, the one `activityCoefficients` of those rows reads.
    const ActivityModel* liquidRowsActivity = nullptr;
    {
        const auto liqIdx = thermo.phasesOfType("liquid");
        if (!liqIdx.empty())
            if (const auto* lp = dynamic_cast<const LiquidPhase*>(&thermo.phase(liqIdx[0])))
                liquidRowsActivity = &lp->activity();
    }
    //  The decanter's rows: the model ColumnDecanter names (its own variant's when declared).
    const ActivityModel* decanterRowsActivity =
        decant ? columnDecanter::rowsActivity(thermo, decSpec) : nullptr;
    {
        if (refluxShare)          analyticWhyNot = "reflux shares: the receiving-stage term is non-local;"
                                                   " dense differences";
        else if (murphreeMesh)    analyticWhyNot = "a Murphree efficiency below 1 (stages coupled)";
        else if (reactive)        analyticWhyNot = "a reactive column";
        else if (!gammaTimesTemperatureFactorK(thermo))
                                  analyticWhyNot = "the package's K is not gamma x R(T)";
        else if (vapourFugacityDependsOnY(thermo))
                                  analyticWhyNot = "the vapour fugacity depends on its composition";
        else if (!thermo.activity().hasAnalyticDerivatives())
                                  analyticWhyNot = "the activity model '" + thermo.activity().modelName()
                                                 + "' has no analytic derivatives";
        else if (!(N > 1))        analyticWhyNot = "a single stage";
        else if (decant && decSpec.mixedReflux())
                                  analyticWhyNot = "a decanter whose reflux is drawn from both layers"
                                                   " (its reflux-ratio row and reflux composition are"
                                                   " not in the analytic Jacobian)";
        else if ((twoLiq && !(liquidRowsActivity && liquidRowsActivity->hasAnalyticDerivatives()))
                 || (decant && !(decanterRowsActivity && decanterRowsActivity->hasAnalyticDerivatives())))
                                  analyticWhyNot = "the liquid phase of the equal-activity rows (two liquids on a"
                                                   " stage, the decanter) has no analytic ln gamma derivatives";
    }
    if (jacWord == "analytic" && !analyticWhyNot.empty())
        throw std::runtime_error("DistillationColumn(simultaneous): solverDict `jacobian"
            " analytic;` was asked and does not apply: " + analyticWhyNot + ".");
    const bool analyticJac = (jacWord != "fd") && analyticWhyNot.empty();
    //  C603 S3: A MURPHREE COLUMN'S JACOBIAN BY THE CHAIN RULE.  The tray vapour
    //  reads every stage below (y_j = E y*_j + (1 - E) y_{j+1}), so F's Jacobian
    //  is dense above the diagonal; its factors are not: dF/du = H_u + H_y M Y*_u
    //  with Y*_u block-diagonal, H_u block-tridiagonal, H_y banded and M the
    //  map's closed-form derivative (columnMurphree, ColumnMurphreeJacobian.H).
    //  About 6 nv + 6 n residual passes and nv + 1 K sweeps (2 probes each) in
    //  place of 2 N nv residual passes.  The first iteration's dense audit
    //  measures it (announced); `jacobian fd;` keeps the dense differences.  Not
    //  with reflux shares or a decanter (rows read y_1 everywhere) or a tail.
    std::atomic<long> murphreeSweeps[2] = {{0}, {0}};
    //  Which Jacobian the Murphree Newton ran, for the publication's line (C603 S4): the last
    //  solve to run (CMO, then the full MESH) overwrites it.
    std::string murphreeJacobianRan = "the dense finite-difference Jacobian";
    columnMurphree::ChainProblem murphreeChain;
    const bool murphreeChainOn = murphreeMesh && !refluxShare && !decant && nU == N*nv
                              && jacWord != "fd";
    if (murphreeChainOn)
    {
        murphreeJacobianRan = "the chain-rule Jacobian (Murphree map in closed form, C603 S3)";
        murphreeChain.N = N;  murphreeChain.bs = nv;  murphreeChain.n = n;
        murphreeChain.E = EmvStage;  murphreeChain.jTop = murphreeTopIsDevice ? 1 : 0;
        murphreeChain.yStarStage = [&](const sVector& uu, std::size_t k)
        { return columnResidual::stageVapourStar(ev, uu, k); };
        murphreeChain.rowsGivenY = [&](const sVector& uu, const std::vector<sVector>& yy)
        { return columnResidual::residualWith(ev, uu, nullptr, false, &yy); };
        opts.denseJacobian = [&](const sVector& uu, std::vector<sVector>& J)
        {
            murphreeChain.h0 = opts.fdStep;  murphreeChain.typX = &opts.typX;
            murphreeChain.lower = &opts.lower;  murphreeChain.upper = &opts.upper;
            murphreeChain.E = EmvStage;     // the vector as it stands for this Newton
            columnMurphree::jacobian(murphreeChain, uu, J, murphreeSweeps);
        };
    }
    if (lnQClosed)             // C545: the explicit ln x term of the equilibrium row, exact
    columnJacobian::install(opts, lnQPair);
    //  A GATE'S SABOTAGE, never a setting: CHOUPO_COLUMN_JACOBIAN_SABOTAGE=1 plants ONE wrong
    //  derivative term (d E_j / d T_j times 1.02) in the analytic Jacobian of a two-liquid or
    //  decanter column, said aloud, so check_column_analytic_jacobian can show that the
    //  analytic-against-finite-difference measurement sees a wrong term.
    const bool analyticSabotage = [] {
        const char* e = std::getenv("CHOUPO_COLUMN_JACOBIAN_SABOTAGE");
        return e && std::string(e) == "1"; }();
    if (analyticSabotage && analyticJac && (decant || twoLiq))
        std::cout << "  [solver] SABOTAGED analytic Jacobian (CHOUPO_COLUMN_JACOBIAN_SABOTAGE=1: a gate's"
                     " planted wrong term; this run is not a result)\n";
    //  R_i = Psat_i(T)/P exactly when the vapour is ideal and no saturated-
    //  vapour / Poynting factor is priced: then d ln R_i/dT is the vapour-
    //  pressure correlation's own closed derivative (C545 step 3;
    //  ThermoPackage::dlnPsatdT), with no extra pricing of the stage.  With a
    //  real vapour (phi and the reference factor move with T) ln R is still
    //  differenced forward, and the run says which.
    const bool psatOnlyR = !thermo.phiSatActive() && thermo.eos().isIdeal();
    //  ONE DIFFERENTIATED CMO BALANCE (C566 S9b).  The chain rule of the CMO MESH is written
    //  once, in columnJacobian::cmoBalanceTerms (ColumnJacobian.cpp): N stage blocks of `bs`
    //  unknowns [x_0..x_{n-2}, T] or, padded for `liquidPhases two;`, [x_0..x_{n-2}, T,
    //  xII_0..xII_{n-2}, beta], then the decanter's tail [R, w, x_org, x_aq].  It emits each
    //  term to a sink: the three block bands where the system is block-tridiagonal (no tail),
    //  a dense matrix where the decanter's tail couples to every stage.  The first iteration's
    //  finite-difference Jacobian measures it (NDResult::analyticMismatch), announced.
    columnJacobian::CmoTerms cmoTerms;
    cmoTerms.N = N;  cmoTerms.n = n;  cmoTerms.nv = nv;  cmoTerms.nDec = nDec;
    cmoTerms.thermo = &thermo;  cmoTerms.Pstage = &Pstage;
    cmoTerms.L = &L;  cmoTerms.V = &V;  cmoTerms.Udraw = &Udraw;  cmoTerms.Wdraw = &Wdraw;
    cmoTerms.D = &D;  cmoTerms.Bf = &Bf;  cmoTerms.R = &R;  cmoTerms.Rseed = Rseed;
    cmoTerms.balanceScale = balanceScale;
    cmoTerms.decant = decant;  cmoTerms.decSpec = &decSpec;  cmoTerms.decHomS = &decHomS;
    cmoTerms.splitExplicitI = &splitExplicitI;
    cmoTerms.liquidRowsActivity = liquidRowsActivity;
    cmoTerms.decanterRowsActivity = decanterRowsActivity;
    cmoTerms.psatOnlyR = psatOnlyR;
    cmoTerms.sabotage = analyticSabotage;
    cmoTerms.requireFractions = [&](const sVector& xj) { requireFractions(xj); };
    cmoTerms.countEvaluations = [&](long k)
    { std::lock_guard<std::mutex> g(analyticCountLock);  analyticPackageEvals += k; };
    const auto cmoDenseJacobian = [&](const sVector& u, std::size_t bs, const std::vector<char>* in,
                                      std::vector<sVector>& J)
    {
        columnJacobian::JacobianSink sink(J);
        columnJacobian::cmoBalanceTerms(cmoTerms, u, bs, in, sink);
    };
    const auto cmoBands = [&](const sVector& u, std::size_t bs, const std::vector<char>* in,
                              solver::BlockBands& B)
    {
        columnJacobian::JacobianSink sink(B, bs);
        columnJacobian::cmoBalanceTerms(cmoTerms, u, bs, in, sink);
    };
    std::atomic<int> cmoAuditCalls{0};
    if (analyticJac && !murphreeMesh && !decant)
        opts.blockTri.jacobian = [&](const sVector& u, solver::BlockBands& B)
        {
            cmoBands(u, nv, nullptr, B);
            if (columnJacobian::bandsAuditAsked() && cmoAuditCalls.fetch_add(1) < 3)
                columnJacobian::bandsAudit(residual, u, B, "CMO MESH");
        };
    if (analyticJac && decant)
        opts.denseJacobian = [&](const sVector& u, std::vector<sVector>& J)
        { cmoDenseJacobian(u, nv, nullptr, J); };
    if (verbosity >= 3)
        opts.onIter = [this](const solver::NDTrace& tr) {
            recordResidual(tr.normF);
        };
    //  THE MESH NEWTON WALKS, AND SAYS SO.
    //
    //  Every residual evaluation below prices a stage at a composition the
    //  Newton invented, and all but the last are thrown away.  Advisories
    //  raised in here are facts about the PATH -- on a reactive column,
    //  ~99 of them for four stages -- and the caveat block would otherwise
    //  bury the handful that describe the converged profile among them.
    //
    //  The frame is opened around the whole campaign, on this thread, never
    //  inside the residual: `opts.parallel` runs the finite-difference
    //  Jacobian on a pool, and the workers raising advisories underneath are
    //  exactly who this frame speaks for (core/Advisory.H).  It closes here,
    //  so the reporting passes below -- which re-price every stage at the
    //  CONVERGED profile -- raise their advisories unmarked, and those are
    //  the ones a reader meets in full.
    //  Named from the flowsheet's own `name` where the author declared one,
    //  so two columns in one flowsheet are told apart; the type is the
    //  honest fallback when nothing named it.
    AdvisoryFrame walk(
        //  The augmented dict carries the unit's name as the DICTIONARY'S OWN
        //  name and strips the `name` entry: lookupWordOrDefault("name") took
        //  the fallback every time, so every column in the corpus framed its
        //  MESH search as "column 'distillationColumn'" -- the type, naming
        //  none of them.  ShortcutColumn.cpp records the same finding.
        "column '" + (dict->name().empty() ? type() : dict->name())
        + "' MESH search");

    //  PHASE 1 OF A REACTIVE COLUMN KEEPS THE LEGACY NEWTON (C245 slice 2,
    //  measured 2026-11-08 on column05 and the kinetic column05 probe).  With
    //  the reaction off, the products nobody feeds (water, methyl acetate)
    //  sit EXACTLY on x = 0, a degenerate face: the bounded Armijo search
    //  stalls against it (|F| = 1.0 after 37 iterations, x_water = -0.05 on
    //  the refusal wall) and the unconverged iterate then seeded phase 2 / the
    //  full MESH, which failed.  Phase 1 only seeds, so it takes the legacy
    //  search, without the box or the refusals; phase 2 -- where every species
    //  of the quotient is lifted off zero -- takes the bounded contract.
    //  Since C566 S10 this is the NAMED rung "reaction-off seed"
    //  (columnLadder::reactionOffSeed), announced at verbosity >= 1.
    const solver::NDOptions boxedOpts = opts;
    //  THE CMO PHASES AS ONE CALLABLE (C184 slice 2): phase 1 and, for a
    //  reactive simultaneous column, phase 2, from a given start.  The body is
    //  the code that always ran, unindented so the diff reads with `-w`; it is
    //  run once from the seed, and once more from the thermodynamic profile
    //  only if that run returned NOT converged (the retry rung, below).
    auto cmoPhases = [&](const sVector& uStart) -> solver::NDResult
    {
    //  Phase 1 (reaction OFF).  A column with a `reaction` block under the default
    //  `newton bounded` runs it as the NAMED rung "reaction-off seed" (C566 S10;
    //  columnLadder::reactionOffSeed: legacy line search, no box, fraction refusals
    //  off, announced at verbosity >= 1); every other column runs it on `opts` as
    //  declared.
    auto phase1 = [&]() { return columnwork::columnNewton(work, "cmo.phase1", residual, uStart, opts); };
    auto res = columnLadder::reactionOffSeedApplies(reactive, meshBoxed)
             ? columnLadder::reactionOffSeed(opts, boxedOpts, refuseFractions, phase1, verbosity)
             : phase1();
    //  UNDER THE FULL MESH THE CMO IS ONLY THE SEED, and it is the NON-REACTIVE
    //  one: the reaction enters through the full MESH's own homotopy below
    //  (C231, announced).
    if (reactive && !fullMeshWord)
    {
        rxnActive = true;                              // phase 2: reaction ON, seeded from phase 1
        if (kinetic)                                   // ramp the catalyst mass (continuation):
        {                                              // a fast rate is stiff if switched on whole
            //  THE ONE CATALYST CONTINUATION (C566 S8): the adaptive one the full MESH
            //  always ran (columnLadder::catalystContinuation); the fixed table
            //  {0.01, 0.05, 0.2, 0.5, 1} that stood here is gone -- no shipped case
            //  walked it (a kinetic column with Sum nu = 0 under `simultaneous`).
            res = columnLadder::catalystContinuation(
                [&](scalar sc) { mCatScale = sc; },
                [&](const sVector& u0c) { return columnwork::columnNewton(work, "cmo.catalystRamp", residual, u0c, opts); },
                res.x, verbosity, "kinetic MESH",
                "  [solver] kinetic MESH: the non-reactive MESH seeds it; the catalyst mass was"
                " raised to its declared value");
        }
        else
        {
            //  THE EQUILIBRIUM PHASE 2: SEED THE QUOTIENT OFF ZERO, THEN RAMP
            //  K_a FROM WHERE THE SEED STANDS (DEV.md §5 A7, 2026-09-27).
            //
            //  Phase 1 carries no reaction, so a product nobody feeds leaves it
            //  at x = 0 -- measured on column05, slightly BELOW zero (-4e-15)
            //  -- and ln(gamma x) is clamped at ln(1e-300) = -690.8.  The row
            //  ln Q - ln K_a then starts at ~730 on every reactive stage and,
            //  worse, is FLAT there: the clamp gives the Jacobian no column for
            //  the product, so a Newton cannot see which way to move it.  With
            //  the balances in kmol/s the old run got through anyway, because
            //  a balance weighing 1e-5 of the other rows let the line search
            //  ignore them (|F| 2.2e3 at the start, alpha 1/8, dT = 134 K
            //  steps); with dimensionless balances the same start diverged
            //  (exit 2, |F| 9e21).
            //
            //  Three routes were measured on column05 and on a 3 x 3 grid
            //  around it (Ka298 5 / 38.7 / 500 x reflux 1.5 / 2.1 / 4; the old
            //  engine converged 2 of the 9):
            //    * RAMP K_a alone (K = s K_a, s = 1e-6 ... 1): converged on 6
            //      of 9, and its first step spent 30 iterations climbing out of
            //      the clamp -- the ramp works AROUND the flat row, not on it;
            //    * SEED the quotient's species to 1e-4 alone: 5 of 9 (16
            //      iterations on column05 -- fewer than the old 29);
            //    * seed each stage to its own local chemical equilibrium: 50
            //      iterations on column05 with alpha crawling at 1/64.
            //  What is taken is the pair: every species in the quotient is
            //  raised to at least 1e-4 on each reactive stage (renormalised;
            //  the balances it disturbs are the Newton's to close), then the
            //  target is K_eff = K_a exp(-(1 - s) lnOffset), where lnOffset is
            //  the SEED's own ln Q - ln K_a -- so s = 0 is satisfied by the
            //  seed and s = 1 is the declared column.  The full step s = 1 is
            //  tried FIRST (16 iterations on column05, the shipped case); a
            //  step that fails is halved and retried from the last accepted
            //  s, a step that succeeds doubles.  9 of 9 on the grid, the SAME
            //  conversion wherever the older routes also converged.  Below
            //  1/64 it gives up and says so -- the column is then NOT
            //  converged, never quietly returned.
            constexpr scalar kQuotientSeedFloor = 1.0e-4;
            sVector uDone = res.x;
            for (std::size_t k = 0; k < nRx; ++k)
            {
                const std::size_t j = rxStages[k];
                sVector xj;
                scalar  Tj;
                unpack(uDone, j, xj, Tj);
                scalar sx = 0.0;
                for (std::size_t i = 0; i < n; ++i)
                {
                    if (nu[i] != 0.0) xj[i] = std::max(xj[i], kQuotientSeedFloor);
                    sx += xj[i];
                }
                for (std::size_t i = 0; i + 1 < n; ++i) uDone[j*nv + i] = xj[i] / sx;
            }
            homotopyS = 1.0;                           // lnOffset is the seed's own quotient gap
            {
                const sVector g0 = residual(uDone);
                for (std::size_t k = 0; k < nRx; ++k) lnOffset[k] = g0[N*nv + k];
            }
            std::string kaHead;
            {
                std::ostringstream m;                  // leave std::cout's format as found
                m << "  [solver] equilibrium reactive column: every species"
                     " in the quotient seeded to >= " << kQuotientSeedFloor
                  << " on the reactive stages, then K_a reached from the"
                     " seed's own quotient";
                kaHead = m.str();
            }
            res = columnLadder::kaContinuation(
                [&](scalar sc) { homotopyS = sc; },
                [&](const sVector& uK) { return columnwork::columnNewton(work, "cmo.kaHomotopy", residual, uK, opts); },
                uDone, verbosity, kaHead,
                [&](const sVector& uAcc)     // S9a: the C545 audit at the first accepted step
                { if (lnQClosed && rxnActive) lnQAudit(residual, residualSmooth, lnQJacobian, uAcc, N*nv, nv, "CMO MESH (first K_a step)"); });
        }
    }
    return res;
    };   // cmoPhases

    //  PSEUDO-TRANSIENT CONTINUATION (C538 P1; src/solver/PseudoTransient.H).
    //  A convergence aid, ANNOUNCED: (i) a retry rung after today's seed
    //  ladder fails, (ii) the first attempt when the case declares a
    //  `pseudoTransient { ... }` block in its solver settings.  No block and a
    //  ladder that succeeds = today's path, byte for byte (this lambda is not
    //  called).  The time term is the relaxation method's: holdup = the total
    //  feed (the rows' own scale, 1/totFeed), so dt is in units of that
    //  residence time and the weight of every component row is 1; the
    //  bubble-point row has no time term.  One GLOBAL dt (no local time
    //  stepping).  Step 0 is a consistent-T initialisation (index-1 DAE).
    const bool ptAsked = dict->found("pseudoTransient");
    solver::PTOptions ptOpt;
    std::string ptTable;
    if (ptAsked || !reactive)
    {
        solver::PTOptions& o = ptOpt;
        DictPtr pd = ptAsked ? dict->subDict("pseudoTransient") : DictPtr();
        //  (the block's unknown keys and out-of-range values are refused at read time,
        //  refuseDeclaredColumnKeys; a default is in range by construction.)
        std::ostringstream tb;
        auto rd = [&](const char* k, scalar def, scalar lo) -> scalar
        {
            scalar v = def;
            const bool decl = pd && pd->found(k);
            if (decl) v = pd->lookupScalar(k);
            (void)lo;
            tb << (tb.tellp() > 0 ? ", " : "") << k << " " << v << (decl ? " (declared)" : " (default)");
            return v;
        };
        o.dt0         = rd("Co0", o.dt0, 0.0);
        o.dtMax       = rd("maxCo", o.dtMax, 0.0);
        o.growthMax   = rd("growthMax", o.growthMax, 1.0);
        o.serExponent = rd("serExponent", o.serExponent, 0.0);
        o.nInner      = static_cast<int>(rd("nOuterCorrectors", o.nInner, 0.0));
        o.maxSteps    = static_cast<int>(rd("maxSteps", o.maxSteps, 0.0));
        o.handOffTol  = rd("handOffTol", o.handOffTol, 0.0);
        o.acceptRatio = rd("acceptRatio", o.acceptRatio, 0.0);
        o.maxRejected = static_cast<int>(rd("maxRejected", o.maxRejected, -1.0));
        ptTable = tb.str();
    }
    //  Runs the march from `uStart`, announces it, then polishes with today's
    //  Newton (cmoPhases) from the hand-off point.  `rung` names the caller.
    auto ptSolve = [&](const sVector& uStart, const std::string& rung, bool explicitAsk) -> solver::NDResult
    {
        std::vector<scalar> weight(nU, 0.0);
        for (std::size_t j = 0; j < N; ++j)
            for (std::size_t i = 0; i + 1 < n; ++i) weight[j*nv + i] = 1.0;
        auto consistentT = [&](const sVector& w) -> sVector
        {
            sVector wc = w;
            for (std::size_t j = 0; j < N; ++j)
            {
                sVector xj; scalar Tj;
                unpack(w, j, xj, Tj);
                try
                {
                    for (int it = 0; it < 60; ++it)
                    {
                        auto sumy = [&](scalar Tt) {
                            const sVector K = stageKOnTrial(j, Tt, xj);
                            scalar s = 0.0;
                            for (std::size_t i = 0; i < n; ++i) s += K[i]*xj[i];
                            return s; };
                        const scalar f0 = std::log(sumy(Tj));
                        const scalar h = 1.0e-4 * Tj;
                        const scalar f1 = std::log(sumy(Tj + h));
                        scalar dT = -f0 / ((f1 - f0) / h);
                        dT = std::max(-50.0, std::min(50.0, dT));
                        Tj += dT;
                        if (std::fabs(dT) < 1.0e-10) break;
                    }
                }
                catch (const std::exception&) { Tj = w[j*nv + (n-1)]; }
                wc[j*nv + (n-1)] = Tj;
            }
            return wc;
        };
        solver::NDOptions inner = opts;
        const solver::PTResult pr = solver::pseudoTransient(residual, uStart, weight, inner, ptOpt, consistentT);
        if (verbosity >= 1)
            std::cout << "  [solver] pseudo-transient continuation (" << rung << "): " << ptTable << "\n";
        if (explicitAsk && !pr.handedOff)
        {
            const std::string fb = "column '" + dict->name() + "': pseudo-transient did not reach"
                " hand-off (|F| " + sciStr(pr.residual) + ", " + pr.stopReason
                + "); falling back to the seed ladder";
            std::ostringstream mm;
            mm << std::scientific << std::setprecision(3);
            mm << "column '" << dict->name() << "' (" << rung << "): pseudo-transient continuation, "
               << pr.steps << " step(s), " << pr.rejected << " rejected, " << pr.innerIterations
               << " inner Newton iterations, |F| " << pr.residual0 << " -> " << pr.residual
               << " (NO hand-off: " << pr.stopReason << ")";
            AdvisoryLog::instance().add("solver", "warning", "distillationColumn", mm.str());
            std::cerr << "  [solver] " << mm.str() << "\n";
            AdvisoryLog::instance().add("solver", "warning", "distillationColumn", fb);
            std::cerr << "  [solver] " << fb << "\n";
            return cmoPhases(uStart);
        }
        //  Newton starts from the better of the march's final iterate and the
        //  plain seed (an aid never starts the finisher worse than no aid).
        auto nrm = [&](const sVector& u) { scalar a = 0.0; for (scalar v : residual(u)) a += v*v; return std::sqrt(a); };
        bool startFromSeed = false;
        try { startFromSeed = !(pr.residual <= nrm(uStart)); } catch (const std::exception&) {}
        //  A MARCH THAT TOOK NO STEP LEAVES THE START (C1068).  A seed already under the hand-off
        //  is handed over as it came, and this rung follows a Newton that failed from that same
        //  seed: repeating it repeats its iterations and its failure, digit for digit.
        if (!explicitAsk && pr.steps == 0)
        {
            scalar moved = startFromSeed ? 0.0 : std::numeric_limits<scalar>::infinity();
            if (!startFromSeed && pr.x.size() == uStart.size())
            {
                moved = 0.0;
                for (std::size_t i = 0; i < uStart.size(); ++i)
                    moved = std::max(moved, std::fabs(pr.x[i] - uStart[i])/std::max(1.0, std::fabs(uStart[i])));
            }
            if (moved < 1.0e-9)
            {
                const std::string same = "column '" + dict->name() + "' (" + rung + "): the seed is already under"
                    " the march's hand-off (|F| " + sciStr(pr.residual) + " <= " + sciStr(ptOpt.handOffTol)
                    + "), so the march takes no step and the Newton that failed from this seed is NOT repeated";
                AdvisoryLog::instance().add("solver", "info", "distillationColumn", same);
                std::cerr << "  [solver] " << same << "\n";
                solver::NDResult none;
                none.x = uStart;  none.converged = false;  none.iterations = 0;
                none.residual = pr.residual;  none.stopReason = "the march took no step";
                return none;
            }
        }
        solver::NDResult polish = cmoPhases(startFromSeed ? uStart : pr.x);
        std::ostringstream m;
        m << std::scientific << std::setprecision(3);
        m << "column '" << dict->name() << "' (" << rung << "): pseudo-transient continuation, "
          << pr.steps << " step(s), " << pr.rejected << " rejected, " << pr.innerIterations
          << " inner Newton iterations, |F| " << pr.residual0 << " -> " << pr.residual
          << (pr.handedOff ? " (hand-off to the steady Newton at |F| <= "
                             + std::to_string(ptOpt.handOffTol) + ")"
                           : " (NO hand-off: " + pr.stopReason + ")")
          << "; the steady Newton then " << (polish.converged ? "CONVERGED in " : "stopped NOT converged after ")
          << polish.iterations << " iteration(s), |F| = " << polish.residual;
        AdvisoryLog::instance().add("solver", polish.converged ? "info" : "warning",
                                    "distillationColumn", m.str());
        std::cerr << "  [solver] " << m.str() << "\n";
        //  An aid the user asked for must never turn a converging column into a
        //  failing one: when the march did not carry the column to the answer,
        //  today's ladder runs from the plain seed (the caller's rung 1 follows
        //  if that fails too).  Rung 2 itself already follows a failed seed.
        if (!polish.converged && explicitAsk)
        {
            const std::string fb = "column '" + dict->name() + "': pseudo-transient did not reach"
                " hand-off / convergence (|F| " + sciStr(pr.residual) + "); falling back to the seed ladder";
            AdvisoryLog::instance().add("solver", "warning", "distillationColumn", fb);
            std::cerr << "  [solver] " << fb << "\n";
            polish = cmoPhases(uStart);
        }
        return polish;
    };
    const bool warmStart = !uWarm.empty() && !ptAsked;
    const bool historyEmptyBefore = residuals().empty();
    //  A warm start that is near converges in a handful of iterations; one
    //  that has not in kWarmMaxIter is not near, and the pass goes back to the
    //  default seed rather than spend the full budget finding that out.
    constexpr int kWarmMaxIter = 40;
    const int maxIterDeclared = opts.maxIter;
    if (warmStart) opts.maxIter = std::min(opts.maxIter, kWarmMaxIter);
    auto res = ptAsked ? ptSolve(u0, "explicit pseudoTransient block", true)
                       : cmoPhases(warmStart ? uWarm : u0);
    opts.maxIter = maxIterDeclared;
    if (lnQClosed && res.converged && rxnActive)
        lnQAudit(residual, residualSmooth, lnQJacobian, res.x, N*nv, nv, "CMO MESH");
    if (warmStart)
    {
        if (res.converged)
        {
            //  Once per column per run: the console line is the published
            //  (loud) pass's, and the advisory log is the published pass's.
            if (verbosity >= 2)
                std::cout << "  [seed] warm start from the previous recycle pass: the"
                             " first Newton started from this column's own converged"
                             " profile of the previous pass (the same equations and"
                             " tolerance; the seed above is what a first pass starts"
                             " from) and converged in " << res.iterations
                          << " iterations\n";
            AdvisoryLog::instance().add("solver", "info", "distillationColumn",
                "column '" + dict->name() + "': warm start from the previous recycle"
                " pass -- inside the recycle each pass after the first started from"
                " this column's own converged profile of the pass before (the same"
                " equations and tolerance), not from the default seed");
        }
        else
        {
            const std::string msg = "column '" + dict->name() + "': the warm start from the"
                " previous recycle pass did NOT converge (|F| = " + sciStr(res.residual)
                + " after " + std::to_string(res.iterations) + " of at most "
                + std::to_string(std::min(maxIterDeclared, kWarmMaxIter))
                + " iterations); this pass is re-solved from the default seed, with the whole seed ladder";
            AdvisoryLog::instance().add("solver", "warning", "distillationColumn", msg);
            std::cerr << "  [solver] " << msg << "\n";
            if (historyEmptyBefore) clearResiduals();
            { std::lock_guard<std::mutex> lk(trialRefusalLock); trialRefusal.clear(); }
            trialRefused.store(false);
            seedPriced.store(false);
            res = cmoPhases(u0);
        }
    }
    //  THE DECANTER'S HOMOTOPY (C538 B4b), announced and counted: a first Newton that did not
    //  converge is retried while the reflux composition is blended from the total condensate
    //  (s = 0) to the refluxed layer (s = 1), each rung started from the last.
    if (decant && !res.converged)
    {
        int rungs = 0, iters = res.iterations;
        sVector uc = u0;
        uc[iDec] = decRhom;                       // the s = 0 column is a total condenser at R = decRhom
        bool ok = true;
        //  s = 0 first, then an ADAPTIVE ladder: a rung that fails is retried at half the step
        //  from the last accepted s (floor 1/512); a rung that converges grows the step.
        scalar sGood = -1.0, step = 0.1;
        while (sGood < 1.0)
        {
            const scalar sTry = (sGood < 0.0) ? 0.0 : std::min<scalar>(1.0, sGood + step);
            decHomS = sTry;
            auto r = columnwork::columnNewton(work, "cmo.decanterHomotopy", residual, uc, opts);
            ++rungs;  iters += r.iterations;
            if (verbosity >= 2)
                std::cout << "    [decanter homotopy] s = " << sTry << (r.converged ? " converged in " : " FAILED after ")
                          << r.iterations << " iterations, R = " << r.x[iDec] << ", organic fraction w = "
                          << r.x[iDec + 1] << "\n";
            if (r.converged) { uc = r.x; res = r; sGood = sTry; if (sTry > 0.0) step = std::min<scalar>(0.25, step * 1.5); }
            else
            {
                res = r;
                if (sGood < 0.0 || step < 1.0 / 512.0) { ok = false; break; }
                step *= 0.5;
            }
        }
        decHomS = 1.0;
        if (verbosity >= 1)
            std::cout << "  [decanter] the first Newton did not converge; homotopy of the reflux"
                         " composition from the total condensate to the " << decSpec.word
                      << " layer: " << rungs << " rung(s), " << iters << " Newton iterations, "
                      << (ok ? std::string("CONVERGED")
                              : "its ladder stopped at s = " + std::to_string(std::max<scalar>(sGood, 0.0))
                                + " of 1 (the homotopy is a seed, not the verdict: the CMO solve below"
                                  " decides whether the column converged)") << "\n";
        if (!ok) res.converged = false;
    }
    //  RETRY RUNG 1 (C184 slice 2), the CMO / simultaneous MESH.  Only when the
    //  default seed returned NOT converged and the model IS this MESH (under
    //  `fullMESH` the CMO is only the seed of the rigorous solve, whose own
    //  rung is below); the same equations are re-solved from the thermodynamic
    //  profile, the verdict is this model's own residual, and the first
    //  attempt's iterate is kept when the retry fails too.
    std::string retryNote;              // non-empty: a retry was tried and did not rescue the column
    //  THE FIRST ATTEMPT'S EVIDENCE, FROZEN BEFORE A RETRY RUNS.  When the retry
    //  fails the first iterate is the one kept and the one diagnosed, so the
    //  diagnosis reads the trial refusal and the advisories of THAT run only
    //  (the retry's are facts about another path).  Unfrozen (no retry), the
    //  diagnosis reads them live, exactly as before.
    bool        evidenceFrozen = false;
    std::size_t evidenceEnd = 0;
    std::string firstTrialRefusal;
    int         retryHistoryMark = -1;  // residuals_ index where the retry's trace begins; -1 = no retry ran
    auto freezeFirstAttempt = [&]()
    {
        evidenceFrozen = true;
        evidenceEnd = AdvisoryLog::instance().entries().size();
        { std::lock_guard<std::mutex> lk(trialRefusalLock); firstTrialRefusal = trialRefusal;  trialRefusal.clear(); }
        retryHistoryMark = static_cast<int>(residuals().size());
        trialRefused.store(false);
        seedPriced.store(false);
    };
    //  The announcement names the run that failed, its |F| and the choice made:
    //  a retry that ends LOWER than the first attempt but does not converge is
    //  still not published -- the first iterate is kept (the diagnosis is about
    //  it) and the line says so.
    auto announceRetry = [&](const std::string& rung, const std::string& failedRun,
                             const std::string& outcome, bool rescued)
    {
        const std::string msg = "column '" + dict->name() + "' (" + rung + "): " + failedRun
            + " did NOT converge; it was re-solved from the thermodynamic profile"
              " (the same equations, never another model) -- " + outcome;
        AdvisoryLog::instance().add("solver", rescued ? "info" : "warning",
                                    "distillationColumn", msg);
        std::cerr << "  [solver] " << msg << "\n";
    };
    const std::string kFirstRun = "the MESH from the default seed";
    announceTrialRefusals();           // the first attempt's own announcement, before any retry resets it
    //  The state the first attempt left (reaction switch, continuation, box,
    //  fraction refusals): restored whenever its iterate is the one kept.
    struct CmoState { bool rxn; scalar mcat, hs; bool refuse; solver::NDOptions o; };
    //  The rung is named for what it re-solves: under `model fullMESH` it is the
    //  CMO phase that SEEDS the rigorous Newton (C536 extractive diagnosis).
    const std::string cmoRung = fullMeshWord ? "fullMESH, CMO seed phase" : "simultaneous";
    if (!res.converged && !(fullMeshWord && reactive) && retryWithThermoSeed)
    {
        const CmoState first{ rxnActive, mCatScale, homotopyS, refuseFractions, opts };
        auto keepFirst = [&]() {
            rxnActive = first.rxn;  mCatScale = first.mcat;  homotopyS = first.hs;
            refuseFractions = first.refuse;  opts = first.o;
            trialRefused.store(false);
        };
        columnLadder::ThermoRetry rr;
        rr.rung = cmoRung;  rr.failedRun = kFirstRun;  rr.firstStopped = "the default seed";
        rr.firstResidual = res.residual;
        rr.freezeFirstAttempt  = freezeFirstAttempt;
        rr.thermodynamicSeed   = [&](sVector& Tr, std::vector<sVector>& xr, std::string& why)
                                 { return thermodynamicSeed(Tr, xr, why); };
        rr.announce            = announceRetry;
        rr.prepare             = [&](const sVector&, const std::vector<sVector>&)
                                 { rxnActive = false;  mCatScale = 1.0;  homotopyS = 1.0;  refuseFractions = meshBoxed; };
        rr.run                 = [&](sVector& Tr, std::vector<sVector>& xr)
                                 { decanterTop(Tr, xr); return cmoPhases(packSeed(Tr, xr)); };
        rr.onRescued           = [&](const solver::NDResult& r2) { res = r2;  evidenceFrozen = false; };
        rr.keepFirst           = keepFirst;
        { const std::string note = columnLadder::thermodynamicRetry(rr); if (!note.empty()) retryNote = note; }
    }
    //  RETRY RUNG 2 (C538 P1): pseudo-transient continuation, after today's
    //  ladder (default seed, then -- when it applies -- the thermodynamic
    //  profile) has failed.  Same equations, same Newton as the finisher; the
    //  first attempt's iterate is kept when the march fails too.  Not tried
    //  when the case asked for the march itself (it was the first attempt).
    if (!res.converged && !reactive && !ptAsked)
    {
        const solver::NDOptions optsBefore = opts;
        solver::PTOptions ptBefore;  std::string ptTableBefore;
        columnLadder::PseudoTransientRungs pr;
        pr.unitName = dict->name();
        pr.freezeFirstAttempt = [&]() { if (!evidenceFrozen) freezeFirstAttempt(); };
        pr.march        = [&](const std::string& label) { return ptSolve(u0, label, false); };
        pr.restoreFirst = [&]() { opts = optsBefore;  trialRefused.store(false); };
        pr.tighten      = [&]() -> std::pair<scalar, int>
        {
            ptBefore = ptOpt;  ptTableBefore = ptTable;
            ptOpt.handOffTol = ptBefore.handOffTol * 1.0e-4;
            if (ptOpt.maxSteps < 3000) ptOpt.maxSteps = 3000;
            ptTable = "the settings of rung 2 except handOffTol " + sciStr(ptOpt.handOffTol)
                      + " and maxSteps " + std::to_string(ptOpt.maxSteps) + " (set by retry rung 3)";
            return { ptOpt.handOffTol, ptOpt.maxSteps };
        };
        pr.untighten    = [&]() { ptOpt = ptBefore;  ptTable = ptTableBefore; };
        pr.onRescued    = [&](const solver::NDResult& r) { res = r;  evidenceFrozen = false;  retryNote.clear(); };
        columnLadder::pseudoTransientRungs(pr);
    }
    announceTrialRefusals();

    if (verbosity >= 2 && res.stalledSteps > 0)
        std::cout << "  [solver] MESH: " << res.stalledSteps
                  << " floor-damped line-search step(s) were taken (the line"
                     " search exhausted without reducing |F|; announced,"
                     " limited by NDOptions::maxStalledSteps)\n";
    if (verbosity >= 2 && analyticJac && std::isfinite(res.analyticMismatch))
        std::cout << "  [solver] ANALYTIC MESH Jacobian (chain rule on the activity model's"
                     " d ln gamma/dx, d ln gamma/dT; " << (psatOnlyR
                         ? "d ln Psat/dT analytic, each record's own correlation"
                         : "ln R(T) by a forward difference: a real vapour") << "): largest"
                     " departure from the dense finite-difference Jacobian on the first"
                     " iteration = " << std::scientific << std::setprecision(2)
                  << res.analyticMismatch << std::defaultfloat << " (relative to the row's"
                     " largest entry; " << analyticPackageEvals << " stage gamma-derivative"
                     " evaluations in all)\n";
    else if (verbosity >= 2 && murphreeChainOn)
    {
        std::cout << "  [solver] MESH Jacobian of the Murphree column by the CHAIN RULE (C603 S3: dF/du ="
                     " H_u + H_y M Y*_u, the Murphree map M in closed form, the three factors by coloured"
                     " central differences): " << murphreeSweeps[0].load() << " K sweeps and "
                  << murphreeSweeps[1].load() << " residual passes in all";
        if (std::isfinite(res.analyticMismatch))
            std::cout << "; largest departure from the dense finite-difference Jacobian"
                      << (res.auditReused ? " (this unit's first audit)" : " on the first iteration")
                      << " = " << std::scientific << std::setprecision(2) << res.analyticMismatch
                      << std::defaultfloat << " (relative to the row's largest entry)";
        std::cout << "\n";
    }
    else if (verbosity >= 2 && jacWord == "auto" && !analyticWhyNot.empty())
        std::cout << "  [solver] MESH Jacobian by "
                  << (murphreeMesh ? "DENSE finite differences (" : "coloured finite differences (")
                  << analyticWhyNot << ")\n";
    if (verbosity >= 2 && analyticJac && decant)
        std::cout << "  [solver] the decanter's rows and unknowns are inside the analytic Jacobian (R shifts"
                     " every stage's traffic, the reflux composition, the layers' equal-activity and lever"
                     " rows: a dense matrix, the tail couples to every stage); " << res.jacobianEvals
                  << " residual evaluations in the last Newton (its first iteration's finite-difference"
                     " audit)\n";
    if (verbosity >= 2 && std::isfinite(res.offBandMax))
        std::cout << "  [solver] block-tridiagonal structure VERIFIED on the"
                  << (res.auditReused ? " first solve of these rows in this run (the audit is taken once"
                                        " per unit per run, not repeated in this Newton)"
                                      : " first iteration")
                  << ": max |J| outside the bands = "
                  << std::scientific << std::setprecision(2) << res.offBandMax
                  << std::defaultfloat
                  << (analyticJac ? "; Jacobians assembled analytically (the residual evaluations counted"
                                    " are the first iteration's dense audit: "
                                  : "; Jacobians built with 3-color finite differences (")
                  << res.jacobianEvals << " residual evaluations total)\n";

    //  C603: THE SUBCOOLED REFLUX'S SEED.  The CMO rows have no energy row and never see T_R:
    //  solved at the external R they carry about a fifth less rectifying traffic than the
    //  column the full MESH will find.  So, under `refluxTemperature`, the CMO phase is solved
    //  AGAIN at the internal reflux R_int = R (1 + phi_0), phi_0 = sensible / latent at the
    //  first CMO top (the Wang-Henke formula, priced once on this column's surface):
    //      phi_0 = [hL(y_D, T_bub) - hL(y_D, T_R)] / [hV(y_D, T_1) - hL(y_D, T_bub)].
    //  CMO + Murphree at R_int is the Wang-Henke system, flows included; the full MESH then
    //  starts from it and solves the DECLARED R with the reflux at T_R (R is restored below).
    //  Announced; absent the key nothing here runs.
    if (spec.hasRefluxT)
    {
        std::vector<sVector> xs1(N, sVector(n, 0.0)), ys1(N, sVector(n, 0.0));
        sVector Ts1(N, 0.0);
        bool ok = true;
        scalar phi0 = 0.0, Tbub0 = 0.0;
        try
        {
            for (std::size_t j = 0; j < N; ++j)
            {
                unpack(res.x, j, xs1[j], Ts1[j]);
                const sVector K = stageKOnTrial(j, Ts1[j], xs1[j]);
                for (std::size_t i = 0; i < n; ++i) ys1[j][i] = K[i] * xs1[j][i];
            }
            if (murphreeMesh) applyMurphree(ys1);
            sVector yD = ys1[0];
            { scalar sy0 = 0.0; for (auto v : yD) sy0 += v;
              if (sy0 > 0.0) for (auto& v : yD) v /= sy0; }
            Tbub0 = bubbleTWithItsVapour(thermo, yD, Pstage[0], Ts1[0], 1.0e-12, &ok);   // the reflux: top
            if (ok)
                phi0 = (hs.hL(yD, Tbub0) - hs.hL(yD, spec.Treflux))
                     / (hs.hV(yD, Ts1[0]) - hs.hL(yD, Tbub0));
        }
        catch (const InfeasibleTrial&) { ok = false; }
        if (ok && std::isfinite(phi0) && phi0 > 0.0)
        {
            const scalar Rint = R * (1.0 + phi0);
            const scalar dRD  = (Rint - R) * D;
            for (auto& v : L) v += dRD;
            for (auto& v : V) v += dRD;
            R = Rint;
            const std::string note = "column '" + dict->name() + "' (subcooled reflux): the"
                " constant-molal-overflow phase that seeds the full MESH is solved again at the"
                " INTERNAL reflux R_int = R (1 + phi_0) = " + std::to_string(spec.R) + " x (1 + "
                + std::to_string(phi0) + ") = " + std::to_string(Rint) + " (phi_0 = sensible /"
                " latent at its first top: T_1 " + std::to_string(Ts1[0]) + " K, bubble point "
                + std::to_string(Tbub0) + " K, reflux " + std::to_string(spec.Treflux) + " K);"
                " the full MESH then solves the declared R with the reflux at T_R in stage 1's"
                " energy row.";
            AdvisoryLog::instance().add("solver", "info", "distillationColumn", note);
            if (verbosity >= 1) std::cout << "  [subcooled reflux] " << note << "\n";
            res = cmoPhases(res.x);
        }
        else
        {
            const std::string note = "column '" + dict->name() + "' (subcooled reflux): phi_0 could"
                " not be priced at the first CMO top (bubble point or K refused, or the reflux is"
                " not below its bubble point); the full MESH starts from the CMO at the external R.";
            AdvisoryLog::instance().add("solver", "warning", "distillationColumn", note);
            std::cerr << "  [subcooled reflux] " << note << "\n";
        }
    }
    const std::vector<scalar> decL0 = L, decV0 = V;     // the seed traffic (C538 P3c: the split solve restarts from it)
    const scalar              decR0 = R;
    if (decant)      //  R is the Newton's result: the CMO traffic moves with it
    {
        const scalar dRD = (res.x[iDec] - R) * D;
        R = res.x[iDec];
        for (auto& v : L) v += dRD;
        for (auto& v : V) v += dRD;
    }
    std::vector<sVector> x(N);
    sVector T(N);
    for (std::size_t j = 0; j < N; ++j) unpack(res.x, j, x[j], T[j]);
    //  The converged extents [kmol/s] (equilibrium form), in one place for the
    //  KPIs: the CMO's unknowns, replaced by the full MESH's when it runs.
    sVector xiFinal(nRx, 0.0);
    if (reactive && !kinetic)
        for (std::size_t k = 0; k < nRx; ++k) xiFinal[k] = res.x[N*nv + k];
    scalar sumNuAll = 0.0;
    for (auto v : nu) sumNuAll += v;

    //  WHY A COLUMN DID NOT CONVERGE (DEV.md 4c C184 slice 1).  Called ONLY
    //  when a Newton below has returned NOT converged; it reads the residual,
    //  the best iterate and what the run raised, writes its verdict to the log
    //  and the advisory list, and moves no number (ColumnDiagnosis.H).
    std::string driedStageNote;        // C1016: the stage a declared duty dried, from the stage-duty rung
    auto diagnoseFailure = [&](const std::function<sVector(const sVector&)>& Fn, const solver::NDResult& r,
                               bool full, bool distillateUnknown, bool seedFailed)
    {
        columnDiagnosis::Layout lay = full ? fullLay : cmoLay;
        lay.distillateUnknown = full && distillateUnknown;
        columnDiagnosis::Facts fa;
        fa.unit = dict->name();
        fa.model = full ? "fullMESH" : "simultaneous";
        fa.totalFeed = totFeed;  fa.totalDraws = totDraw;
        fa.distillate = D;  fa.reflux = R;  fa.rateIsUnknown = specBoil;
        fa.refluxDeclared = hasR;  fa.decanterCondenser = decant;
        fa.feedComponent.assign(n, 0.0);
        for (std::size_t j = 0; j < N; ++j)
            for (std::size_t i = 0; i < n; ++i) fa.feedComponent[i] += Ffeed[j] * zfeed[j][i];
        fa.iterations = r.iterations;  fa.residual = r.residual;  fa.stopReason = r.stopReason;
        fa.stalledSteps = r.stalledSteps;  fa.lmSteps = r.lmSteps;
        fa.trialRefusals = r.trialRefusals;  fa.boundedSteps = r.boundedSteps;
        fa.seedFailed = seedFailed;
        fa.retryTried = retryNote;
        if (full) fa.driedStage = driedStageNote;        // C1016
        {
            std::lock_guard<std::mutex> lk(trialRefusalLock);
            fa.trialRefusal = evidenceFrozen ? firstTrialRefusal : trialRefusal;
        }
        const auto adv = AdvisoryLog::instance().entries();
        const std::size_t advEnd = evidenceFrozen ? std::min(evidenceEnd, adv.size()) : adv.size();
        for (std::size_t k = advisoryMark; k < advEnd; ++k)
            fa.advisories.emplace_back(adv[k].category, adv[k].locus + ": " + adv[k].message);
        const columnDiagnosis::Verdict vd = columnDiagnosis::diagnose(fa, lay, Fn, r.x);
        std::cerr << columnDiagnosis::render(vd, dict->name());
        AdvisoryLog::instance().add("solver", "warning", "distillationColumn",
            "column '" + dict->name() + "' did not converge: "
            + (vd.cause == columnDiagnosis::Cause::couldNotTell
                   ? std::string("could not tell why")
                   : std::string("(") + columnDiagnosis::letter(vd.cause) + ") " + vd.headline)
            + (vd.lines.empty() ? std::string() : " -- " + vd.lines.front()));
    };


    // ===== TWO LIQUIDS ON A STAGE (C538 P3a, `liquidPhases two;`) ============
    //  The one-liquid solve above is the SEED.  The Michelsen tangent-plane test (the stage-
    //  stability check's own search) flags the stages whose liquid splits; those form the split
    //  set, which is FIXED during one Newton and UPDATED between Newtons: the converged (or stalled)
    //  profile is re-tested and re-seeded by the same functions until the set no longer changes (C566).
    //  Every stage block is padded to the same size (the base unknowns + n: xII and beta), so the
    //  block-tridiagonal structure stays uniform; a stage outside the set carries identity rows.
    SplitCtx splitCtx;
    std::vector<char> splitIn(N, 0);
    bool   splitRan = false;
    int    splitIters = 0;
    scalar splitIsoMax = 0.0, splitLeverMax = 0.0, splitBetaMin = 0.0, splitBetaMax = 0.0;
    std::vector<scalar> splitTm(N, 0.0);
    scalar splitFinalResidual = 0.0;
    scalar splitJacMismatch = 0.0;      // worst analytic-against-FD departure of the padded system's Jacobians
    //  WHY the split Newton stopped, in the column's words (the stage, the row, the state of each split
    //  stage); empty when the last split solve converged.  The failure sites print it as the diagnosis:
    //  the one-liquid diagnosis reads the ONE-liquid residual and Newton, which here had converged, so
    //  it answered "could not tell" about a system that was not the one that failed.
    std::string splitFailNote;
    //  C562: a two-liquid solve may rewrite `splitIn` before it throws (a padded start it cannot evaluate), while
    //  `splitCtx` and the iterate stay those of the last COMMITTED Newton.  After a throw the set is put
    //  back to the committed one, so the published liquids (K, beta, xI/xII, enthalpies) all read one
    //  consistent state -- before, a stage in the new set with no liquid I in the old context reached
    //  NRTL::gamma with an empty composition.
    const auto restoreCommittedSplitSet = [&]()
    {
        if (splitRan) splitIn = splitCtx.in;
        else std::fill(splitIn.begin(), splitIn.end(), static_cast<char>(0));
    };
    //  THE SPLIT OF ONE STAGE AT FIXED (T, P, x) (C566 S12: one home, read by the phase policy's
    //  `initialise`, on the seed and on the fullMESH since S13a).  The ladder: the
    //  liquid-liquid flash's own split, then the tangent-plane trial mirrored through x with the
    //  shortening factors, each through `columnStageSplit::polish`; the first that polishes wins.
    //  The lever fraction returned is the POLISHED one.
    struct SplitCandidate { bool ok = false; columnStageSplit::Split s; std::string why; std::size_t nCands = 0; };
    const auto splitCandidate = [&](const columnStageSplit::LiquidModel& lm, const sVector& molarMass,
                                    std::size_t j, scalar Tj, const sVector& xj, const solver::StabilityResult& st) -> SplitCandidate
    {
        SplitCandidate out;
        columnStageSplit::Split sd;
        bool seeded = false;
        try
        {
            FlashInput fin;  fin.F = 1.0;  fin.T = Tj;  fin.P = Pstage[j];  fin.z = xj;
            FlashOptions fo;  fo.phaseSet = PhaseSet::LL;  fo.verbosity = 0;
            const auto sol = IsothermalFlash::solveCore(fin, thermo, fo);
            if (sol.converged && sol.liquidLiquid)
            { sd = columnStageSplit::label(sol.x, sol.y, sol.V_over_F, molarMass); seeded = true; }
        }
        catch (const std::exception&) {}
        std::vector<columnStageSplit::Split> cands;
        if (seeded) cands.push_back(sd);
        if (!st.trialY.empty())
        {
            //  The tangent-plane test's own trial pair (also the seed of a package with ONE named
            //  liquid phase, which has no liquid-liquid flash): liquid II the incipient trial
            //  composition, liquid I its mirror image through x, the displacement shortened in
            //  steps (every component kept positive); the lever fraction follows from the pair.
            const sVector& tr = st.trialY;
            for (scalar sh : {1.0, 0.5, 0.25, 0.1, 0.05})
            {
                sVector xa = xj;
                bool ok = true;
                for (std::size_t i = 0; i < n; ++i)
                { xa[i] = xj[i] - sh * (tr[i] - xj[i]); if (!(xa[i] > 0.0)) ok = false; }
                if (ok) cands.push_back(columnStageSplit::label(xa, tr, columnStageSplit::betaOfPair(xj, xa, tr), molarMass));
            }
        }
        out.nCands = cands.size();
        if (cands.empty()) return out;
        columnStageSplit::Polished pol;
        std::string why;
        for (const auto& c0 : cands)
        {
            pol = columnStageSplit::polish(lm, Tj, xj, c0);
            if (pol.ok) break;
            why = pol.reason;
        }
        out.ok = pol.ok;  out.s = pol.s;  out.why = why;
        return out;
    };
    //  ONE NEWTON SOLVE OF THE PADDED SYSTEM AT A FROZEN SET (C566 S12: the body of the phase policy's
    //  `solve`, on the CMO seed and, since S13a, on the fullMESH).  Reads the set from `splitIn` and the explicit-liquid
    //  choice from `splitExplicitI`; `u2` is the padded start.  Commits the end state (wBase, splitCtx,
    //  the split measures, the failure note) and prints it.  The pseudo-transient fallback runs only
    //  when `allowPT`; `*usedPT` says it ran.  `*uEnd` is the padded end vector, `*evals` the residual
    //  evaluations of the padded system in this call.
    bool paddedByPolicy = false;      // the phase policy froze the set (its own wording below)
    const auto paddedSolve = [&](std::size_t mvB, sVector& wBase, sVector u2, const solver::NDOptions& obase,
                                 const std::function<sVector(const sVector&, const SplitCtx&)>& resBase,
                                 bool& converged, const std::string& modelName,
                                 const columnStageSplit::LiquidModel& lm, bool allowPT,
                                 bool* usedPT, sVector* uEnd, long* evals) -> void
    {
        const std::size_t tail = wBase.size() - N * mvB;
        std::vector<char>& explicitI = splitExplicitI;
        std::vector<std::size_t> flagged;
        for (std::size_t j = 0; j < N; ++j) if (splitIn[j]) flagged.push_back(j);
        std::atomic<long> padEvals{0};
        bool triedPT = false;
        const std::size_t bs = mvB + n;                       // the padded block
        auto unpack2 = [&](const sVector& u2, SplitCtx& c, sVector& rowsAll) -> sVector
        {
            sVector wb(N * mvB + tail, 0.0);
            for (std::size_t k = 0; k < tail; ++k) wb[N*mvB + k] = u2[N*bs + k];
            c.in = splitIn;  c.xI.assign(N, sVector());  c.xII.assign(N, sVector());  c.beta.assign(N, 0.0);
            rowsAll.assign(N * n, 0.0);
            for (std::size_t j = 0; j < N; ++j)
            {
                for (std::size_t k = 0; k < mvB; ++k) wb[j*mvB + k] = u2[j*bs + k];
                sVector xx(n, 0.0), xII(n, 0.0);
                scalar sx = 0.0, s2 = 0.0;
                for (std::size_t i = 0; i + 1 < n; ++i)
                { xx[i] = u2[j*bs + i]; sx += xx[i]; xII[i] = u2[j*bs + mvB + i]; s2 += xII[i]; }
                xx[n-1] = 1.0 - sx;  xII[n-1] = 1.0 - s2;
                const scalar beta = u2[j*bs + mvB + n - 1];
                sVector r;
                if (splitIn[j])
                {
                    if (explicitI[j])
                    {
                        r = columnStageSplit::splitRows(lm, u2[j*bs + (n-1)], xx, xII, beta, c.xII[j]);
                        c.xI[j] = xII;  c.beta[j] = 1.0 - beta;
                    }
                    else
                    {
                        r = columnStageSplit::splitRows(lm, u2[j*bs + (n-1)], xx, xII, beta, c.xI[j]);
                        c.xII[j] = xII;  c.beta[j] = beta;
                    }
                }
                else r = columnStageSplit::identityRows(xx, xII, beta);
                for (std::size_t i = 0; i < n; ++i) rowsAll[j*n + i] = r[i];
            }
            return wb;
        };
        auto residual2 = [&](const sVector& u2) -> sVector
        {
            SplitCtx c;  sVector rowsAll;
            const sVector wb = unpack2(u2, c, rowsAll);
            padEvals.fetch_add(1, std::memory_order_relaxed);
            const sVector g1 = resBase(wb, c);
            sVector g2(N * bs + tail, 0.0);
            for (std::size_t k = 0; k < tail; ++k) g2[N*bs + k] = g1[N*mvB + k];
            for (std::size_t j = 0; j < N; ++j)
            {
                for (std::size_t k = 0; k < mvB; ++k) g2[j*bs + k] = g1[j*mvB + k];
                for (std::size_t i = 0; i < n; ++i) g2[j*bs + mvB + i] = rowsAll[j*n + i];
            }
            return g2;
        };
        solver::NDOptions ob = columnJacobian::clearForPadded(obase);   // S9a: asserts none was carried
        if (obase.blockTri.declared())
        {
            //  the padded blocks; the caller's solve and fallback words are kept
            ob.blockTri.nBlocks = N;  ob.blockTri.blockSize = bs;
            ob.blockTri.audit = true;  ob.blockTri.jacobian = nullptr;
        }
        //  THE PADDED SYSTEM'S JACOBIAN: analytic on the CMO MESH (`simultaneous`) where the
        //  package allows it (cmoDenseJacobian: the split stages' vapour, the equal-activity rows,
        //  the identity rows, the decanter's tail); the full MESH's rows stay on finite differences.
        ob.denseJacobian = nullptr;
        bool anyExplicitI = false;
        for (std::size_t j = 0; j < N; ++j) anyExplicitI = anyExplicitI || explicitI[j];
        const bool splitAnalytic = analyticJac && modelName == "simultaneous" && mvB == nv;
        if (splitAnalytic)
        {
            if (tail == 0 && ob.blockTri.declared())
                ob.blockTri.jacobian = [&, bs](const sVector& uu, solver::BlockBands& B)
                { cmoBands(uu, bs, &splitIn, B); };      // the bands, read off the general terms
            else
                ob.denseJacobian = [&, bs](const sVector& uu, std::vector<sVector>& Jd)
                { cmoDenseJacobian(uu, bs, &splitIn, Jd); };
        }
        const auto widen = [&](sVector& v, scalar fillVal)
        {
            if (v.empty()) return;
            sVector w(N * bs + tail, 0.0);
            for (std::size_t j = 0; j < N; ++j)
            {
                for (std::size_t k = 0; k < mvB; ++k) w[j*bs + k] = v[j*mvB + k];
                for (std::size_t k = mvB; k < bs; ++k) w[j*bs + k] = fillVal;
            }
            for (std::size_t k = 0; k < tail; ++k) w[N*bs + k] = v[N*mvB + k];
            v = w;
        };
        widen(ob.lower, 0.0);  widen(ob.upper, 1.0);
        widen(ob.maxStep, 0.3);
        widen(ob.typX, 1.0);
        if (paddedByPolicy)
            std::cout << "  [two liquids] liquidPhases two (" << modelName << "): Newton at the split set the phase"
                         " policy froze, " << flagged.size() << " stage(s) (stage";
        else
            std::cout << "  [two liquids] liquidPhases two (" << modelName << "): the one-liquid profile is the seed; the"
                         " tangent-plane test puts " << flagged.size() << " stage(s) in the split set (stage";
        for (std::size_t j : flagged) std::cout << " " << (j + 1) << " tm " << std::setprecision(4) << splitTm[j];
        std::cout << (paddedByPolicy ? ", tm when it entered), a stage entering this round from its polished pair, a"
                                       " stage already in the set from its last state; blocks padded to "
                                     : "), each seeded from the liquid-liquid flash and polished by Newton; blocks padded to ")
                  << bs << " unknowns (the n equal-activity rows and the lever rule on explicit xII, beta);"
                     " the set is fixed during the solve.\n";
        if (anyExplicitI)
        {
            std::cout << "  [two liquids] explicit liquid: on stage(s)";
            for (std::size_t j : flagged) if (explicitI[j]) std::cout << " " << (j + 1);
            std::cout << " liquid I is the minority liquid (beta of the seed above 0.5), so those stages carry"
                         " liquid I and 1 - beta as their explicit unknowns and the lever rule gives liquid II"
                         " (the lever rule always derives the majority liquid); labels and published beta unchanged.\n";
        }
        splitFailNote.clear();
        solver::NDResult r2 = columnwork::columnNewton(work, "twoLiquid.split", residual2, u2, ob);
        splitIters = r2.iterations;
        if (r2.structureFallback && verbosity >= 2)
            std::cout << "  [two liquids] the padded system's block-tridiagonal structure is FALSE here (max |J|"
                         " outside the bands = " << std::scientific << std::setprecision(2) << r2.offBandMax
                      << std::defaultfloat << "): its Jacobians are built DENSE\n";
        if (splitAnalytic && std::isfinite(r2.analyticMismatch))
        {
            splitJacMismatch = std::max(splitJacMismatch, r2.analyticMismatch);
            std::cout << "  [two liquids] ANALYTIC Jacobian of the padded system (chain rule on the activity"
                         " model's d ln gamma/dn and d ln gamma/dT: the split stages' vapour through the lever"
                         " identity, the equal-activity rows, the identity rows"
                      << (tail ? ", the decanter's tail" : "") << "): largest departure from the dense"
                         " finite-difference Jacobian on the first iteration = " << std::scientific
                      << std::setprecision(2) << r2.analyticMismatch << std::defaultfloat
                      << " (relative to the row's largest entry)\n";
        }
        else if (!splitAnalytic && verbosity >= 2)
            std::cout << "  [two liquids] Jacobian of the padded system by finite differences ("
                      << (jacWord == "fd" ? std::string("`jacobian fd;`")
                          : !analyticWhyNot.empty() ? analyticWhyNot
                          : std::string("the full MESH's rows have no analytic Jacobian")) << ")\n";
        //  PSEUDO-TRANSIENT MARCH ON THE PADDED SPLIT SYSTEM (C538 P3c), announced.  The time term is
        //  the relaxation method's, on the OVERALL stage liquid x (the balances' own unknown): the
        //  stage holdup is the total feed (the rows' scale, 1/totFeed), so every component row has
        //  weight 1.  The bubble-point row, the n split rows (xII, beta) and the decanter's rows are
        //  ALGEBRAIC (weight 0): the two liquids of a stage are at equal activity at every pseudo-time,
        //  the lever rule is an identity and the decanter is at its own equilibrium.  Taken only when
        //  the plain Newton did not converge; the Newton finishes from the march's end.
        if (!r2.converged && allowPT)
        {
            if (usedPT) *usedPT = true;
            triedPT = true;
            std::vector<scalar> wt(N * bs + tail, 0.0);
            for (std::size_t j = 0; j < N; ++j)
                for (std::size_t i = 0; i + 1 < n; ++i) wt[j*bs + i] = 1.0;
            const solver::PTResult pr = solver::pseudoTransient(residual2, u2, wt, ob, ptOpt);
            std::ostringstream pm;
            pm << std::scientific << std::setprecision(3);
            pm << "the plain Newton on the padded system stopped NOT converged (|F| " << r2.residual
               << "); pseudo-transient march on it (" << ptTable << "): " << pr.steps << " step(s), "
               << pr.rejected << " rejected, " << pr.innerIterations << " inner iterations, |F| "
               << pr.residual0 << " -> " << pr.residual
               << (pr.handedOff ? " (hand-off)" : " (NO hand-off: " + pr.stopReason + ")");
            sVector uStart = u2;
            try
            {
                scalar a0 = 0.0, a1 = 0.0;
                for (scalar v : residual2(u2)) a0 += v*v;
                for (scalar v : residual2(pr.x)) a1 += v*v;
                if (a1 <= a0) uStart = pr.x;
            }
            catch (const std::exception&) {}
            const solver::NDResult r3 = columnwork::columnNewton(work, "twoLiquid.afterMarch", residual2, uStart, ob);
            pm << "; the steady Newton then " << (r3.converged ? "CONVERGED in " : "stopped NOT converged after ")
               << r3.iterations << " iteration(s), |F| = " << r3.residual;
            splitIters += pr.innerIterations + r3.iterations;
            if (r3.converged || r3.residual < r2.residual) r2 = r3;
            AdvisoryLog::instance().add("solver", r3.converged ? "info" : "warning", "distillationColumn",
                                        "column '" + dict->name() + "' (" + modelName + ", two liquids): " + pm.str());
            std::cout << "  [two liquids] " << pm.str() << "\n";
        }
        SplitCtx cf;  sVector rowsF;
        const sVector wb = unpack2(r2.x, cf, rowsF);
        wBase = wb;
        splitCtx = cf;
        splitRan = true;
        splitFinalResidual = r2.residual;
        converged = r2.converged;
        for (std::size_t j : flagged)
        {
            scalar iso = 0.0;
            for (std::size_t i = 0; i < n; ++i) iso = std::max(iso, std::abs(rowsF[j*n + i]));
            splitIsoMax = std::max(splitIsoMax, iso);
            scalar lev = 0.0;
            sVector xx(n, 0.0);  scalar sx = 0.0;
            for (std::size_t i = 0; i + 1 < n; ++i) { xx[i] = wb[j*mvB + i]; sx += xx[i]; }
            xx[n-1] = 1.0 - sx;
            for (std::size_t i = 0; i < n; ++i)
                lev = std::max(lev, std::abs(xx[i] - (1.0 - cf.beta[j]) * cf.xI[j][i] - cf.beta[j] * cf.xII[j][i]));
            splitLeverMax = std::max(splitLeverMax, lev);
            splitBetaMin = (splitBetaMin == 0.0) ? cf.beta[j] : std::min(splitBetaMin, cf.beta[j]);
            splitBetaMax = std::max(splitBetaMax, cf.beta[j]);
        }
        if (!r2.converged)
        {
            //  WHERE THE RESIDUAL SITS: the five largest rows of the padded system at the best iterate.
            try
            {
                const sVector gF = residual2(r2.x);
                //  The padded system's own map, read by name (ColumnLayout.H).
                columnLayout::Layout padLay = (mvB == n) ? cmoLay : fullLay;
                padLay.padded = true;
                std::vector<std::size_t> idx(gF.size());
                for (std::size_t k = 0; k < idx.size(); ++k) idx[k] = k;
                std::sort(idx.begin(), idx.end(), [&](std::size_t a, std::size_t b) { return std::fabs(gF[a]) > std::fabs(gF[b]); });
                std::cout << "  [two liquids] largest residual rows at the best iterate:";
                for (std::size_t m = 0; m < std::min<std::size_t>(5, idx.size()); ++m)
                {
                    const std::size_t k = idx[m];
                    std::ostringstream w;
                    w << padLay.rowName(k);
                    std::cout << (m ? "; " : " ") << w.str() << " " << std::scientific << std::setprecision(2) << gF[k];
                }
                std::cout << std::defaultfloat << "\n";
            }
            catch (const std::exception&) {}
        }
        if (!r2.converged)
        {
            std::ostringstream w;
            w << "column '" << dict->name() << "' did not converge with two liquids on its stages (" << modelName
              << ", split set: stage(s)";
            for (std::size_t j : flagged) w << " " << (j + 1);
            w << std::scientific << std::setprecision(3) << "): the Newton on the padded system stopped at |F| = "
              << r2.residual;
            if (!r2.stopReason.empty()) w << " (" << r2.stopReason.substr(0, r2.stopReason.find('\n')) << ")";
            w << ".";
            try
            {
                const sVector gF = residual2(r2.x);
                std::size_t k = 0;
                for (std::size_t i = 0; i < gF.size(); ++i) if (std::fabs(gF[i]) > std::fabs(gF[k])) k = i;
                w << "  The largest residual (" << gF[k] << ") is on ";
                if (k >= N * bs) w << "the rows beyond the stages (decanter, extents or distillate), row " << (k - N * bs);
                else
                {
                    const std::size_t jj = k / bs, kk = k % bs;
                    w << "stage " << (jj + 1) << " (1 = top), ";
                    if (kk + 1 < n) w << "the material balance of " << thermo.comp(kk).name();
                    else if (kk == n - 1) w << "the summation Sum(y) - 1";
                    else if (kk < mvB) w << (kk == n ? "the total material balance" : "the energy balance");
                    else if (splitIn[jj]) w << "the equal-activity row of " << thermo.comp(kk - mvB).name();
                    else w << "an identity row of a stage outside the split set";
                }
                w << ".";
            }
            catch (const std::exception&) {}
            w << std::defaultfloat << std::setprecision(4);
            for (std::size_t j : flagged)
            {
                scalar gap = 0.0;
                for (std::size_t i = 0; i < n; ++i) gap = std::max(gap, std::abs(cf.xI[j][i] - cf.xII[j][i]));
                w << "  Stage " << (j + 1) << ": beta = " << cf.beta[j] << ", largest |xI - xII| = " << gap;
                if (gap < 0.02)
                    w << ": its two liquids have COLLAPSED onto one (the trivial solution of the equal-activity"
                         " rows); at this iterate the stage's liquid is outside the miscibility gap, so the stage"
                         " does not belong to the split set";
                else if (cf.beta[j] < 1.0e-3 || cf.beta[j] > 1.0 - 1.0e-3)
                    w << ": one of its liquids is VANISHING (lever fraction below 0.001); the stage sits on the"
                         " edge of the miscibility gap and is leaving the split set";
                else w << ": a genuine split at this iterate";
                w << ".";
            }
            w << "  The split set is fixed during one Newton and updated by re-testing between Newtons; what was"
                 " tried: the plain Newton" << (triedPT ? ", the pseudo-transient march and the Newton from its end."
                                                         : " (the pseudo-transient march ran once on this problem already).");
            splitFailNote = w.str();
        }
        std::cout << "  [two liquids] Newton on the padded system: " << (r2.converged ? "CONVERGED" : "did NOT converge")
                  << " in " << r2.iterations << " iterations, |F| = " << std::scientific << std::setprecision(3)
                  << r2.residual << std::defaultfloat << "\n";
        for (std::size_t j : flagged)
        {
            std::cout << "    stage " << (j + 1) << ": T = " << std::fixed << std::setprecision(3) << wb[j*mvB + (n-1)]
                      << " K, beta (liquid II) = " << std::setprecision(6) << cf.beta[j] << ", liquid I (";
            for (std::size_t i = 0; i < n; ++i)
                std::cout << (i ? ", " : "") << thermo.comp(i).name() << " " << cf.xI[j][i];
            std::cout << "), liquid II (";
            for (std::size_t i = 0; i < n; ++i)
                std::cout << (i ? ", " : "") << thermo.comp(i).name() << " " << cf.xII[j][i];
            std::cout << ")\n" << std::defaultfloat;
        }
        std::cout << "  [two liquids] logic: iso-activity max " << std::scientific << std::setprecision(2) << splitIsoMax
                  << ", lever rule max " << splitLeverMax << std::defaultfloat
                  << "; the vapour of a split stage is in equilibrium with liquid I (equal activities make it the"
                     " vapour of liquid II too)\n";
        if (uEnd) *uEnd = r2.x;
        if (evals) *evals = padEvals.load();
    };
    // ===== THE OUTER PHASE POLICY ON ONE PROBLEM (C566 step 4, S12) ==========
    //  WHICH stages carry two liquids is decided by columnPhasePolicy::Policy (ColumnPhasePolicy.H: the
    //  loop, entry, the pinned exit, repetition, budget); this lambda gives it the column: one Newton
    //  at a FROZEN set (`paddedSolve`; an empty set is the unpadded base problem), the tangent-plane
    //  verdict on each stage's overall liquid (columnLiquidStability::stageStability, the published
    //  check's own search), the test of each liquid of a split stage (the published check's own call),
    //  the polished pair of an entering stage (`splitCandidate`) and the start of the next solve.
    //  ONE Policy object per column solve: the budget, the one bit of memory per stage and the counts
    //  are shared by the seed problem and (S13a) the fullMESH problem.  The policy's last verdict on an
    //  ACCEPTED state is the published one (`phaseVerdict`, read by columnLiquidStability::check).
    //  Stage numbers are printed from 1 (top), as everywhere in the column.
    columnPhasePolicy::Policy  phasePolicy(columnPhasePolicy::setChangeBudget, 1);
    columnPhasePolicy::Outcome phaseOutcome;                // the last problem's outcome (the hand-off reads it)
    bool                       phasePolicyRan = false;
    std::vector<solver::StabilityResult>& phaseVerdict = phaseVerdict_;   // per stage; empty unless the policy ACCEPTED
    phaseVerdict.clear();
    std::vector<char>          phaseExplicitAtConverged;    // the explicit-liquid choice of the last converged round
    std::vector<char>          phaseExplicitAtLast;         // the explicit-liquid choice of the last solve
    //  The CMO seed of a `fullMESH` column (S13a): its outcome is handed over, so it neither refuses,
    //  nor diagnoses, nor warns, nor prints the report (the fullMESH's report carries its rounds).
    bool                       phasePolicySeedOfFull = false;
    //  `startSet`/`startU`/`startExplicit` (S13a, the hand-off of DESIGN 2.6): the problem's first solve
    //  is the padded one at the handed set from the handed padded start; `first` then only gives the
    //  base layout (its size).  `firstEvals` (>= 0) is the base ladder's own evaluation count.
    auto runPhasePolicy = [&](const std::string& problemName, const std::string& modelName, std::size_t mvB,
                              const solver::NDOptions& obase,
                              const std::function<sVector(const sVector&)>& baseResidual,
                              const std::function<sVector(const sVector&, const SplitCtx&)>& resBase,
                              const solver::NDResult& first, sVector& wBase, bool& converged,
                              const columnPhasePolicy::StageSet* startSet = nullptr,
                              const sVector* startU = nullptr,
                              const std::vector<char>* startExplicit = nullptr,
                              long firstEvals = -1) -> bool
    {
        namespace cpp = columnPhasePolicy;
        const auto liq = thermo.phasesOfType("liquid");
        if (liq.empty() || n < 2) return false;
        const Phase& ph = thermo.phase(liq[0]);
        const std::size_t tail = first.x.size() - N * mvB;
        const std::size_t bs = mvB + n;
        std::vector<scalar> Pbar(N);                 // C765: bar, per stage
        for (std::size_t j = 0; j < N; ++j) Pbar[j] = Pstage[j] / 1.0e5;
        columnStageSplit::LiquidModel lm;
        lm.gamma = [&](scalar T, const sVector& xx) { return ph.activityCoefficients(T, xx); };
        lm.K = [&](std::size_t j, scalar T, const sVector& xx) { return stageKOnTrial(j, T, xx); };
        sVector molarMass(n, 0.0);
        for (std::size_t i = 0; i < n; ++i) molarMass[i] = thermo.comp(i).MW();

        std::fill(splitIn.begin(), splitIn.end(), static_cast<char>(0));
        splitExplicitI.assign(N, 0);
        if (startExplicit && startExplicit->size() == N) splitExplicitI = *startExplicit;
        if (!startSet) std::fill(splitTm.begin(), splitTm.end(), 0.0);   // a handed set keeps the tm it entered with
        splitIsoMax = 0.0;  splitLeverMax = 0.0;  splitBetaMin = 0.0;  splitBetaMax = 0.0;
        phaseVerdict.clear();

        std::vector<solver::StabilityResult> lastStab(N), liqStab(N);
        std::vector<sVector> lastX(N, sVector(n, 0.0));
        sVector lastT(N, 0.0);
        std::vector<char> explicitAtSolve(N, 0);
        bool   firstCall = true, testFailed = false, lastWasBase = true;
        int    itersTotal = 0;
        scalar baseResidualNorm = first.residual;
        sVector wbLast = first.x;
        bool   ptAnyUsed = false;

        const auto isBase = [&](const sVector& u) { return u.size() == N * mvB + tail; };

        cpp::Problem prob;
        prob.name = problemName;
        prob.nStages = static_cast<int>(N);
        //  The reboiler's own energy envelope is priced for one liquid: the reboiler and the stage
        //  above it are never entered (stages 1 .. N-2 may split).
        prob.neverEnters.assign(N, 0);
        for (std::size_t j = 0; j < N; ++j) if (j + 3 > N) prob.neverEnters[j] = 1;

        prob.solve = [&](const cpp::StageSet& set, const sVector& start, bool allowPT) -> cpp::SolveResult
        {
            cpp::SolveResult sr;
            if (cpp::empty(set))
            {
                std::fill(splitIn.begin(), splitIn.end(), static_cast<char>(0));
                splitExplicitI.assign(N, 0);
                explicitAtSolve = splitExplicitI;
                lastWasBase = true;
                if (firstCall)
                {
                    //  The base problem was solved, with its ladder, before the policy: its end is
                    //  round 1.  An iterate that did NOT converge may hold a negative or non-normalised
                    //  liquid; the tangent-plane test and the split seeds need a positive one.  The
                    //  clamp is a START only, never an answer.
                    firstCall = false;
                    sr.converged = first.converged;
                    sr.u = first.x;
                    sr.residualEvals = firstEvals >= 0 ? firstEvals    // the base ladder's, before the policy
                                                       : work.totalResidualEvals();
                    if (!first.converged)
                        for (std::size_t j = 0; j < N; ++j)
                        {
                            scalar sx = 0.0;
                            for (std::size_t i = 0; i + 1 < n; ++i)
                            { sr.u[j*mvB + i] = std::max<scalar>(sr.u[j*mvB + i], 1.0e-10); sx += sr.u[j*mvB + i]; }
                            if (sx > 1.0 - 1.0e-10)
                                for (std::size_t i = 0; i + 1 < n; ++i) sr.u[j*mvB + i] *= (1.0 - 1.0e-10) / sx;
                        }
                    return sr;
                }
                //  The set emptied: back to the base problem, a plain Newton from the state left.
                std::atomic<long> ev{0};
                const auto rb = [&](const sVector& w) { ev.fetch_add(1, std::memory_order_relaxed); return baseResidual(w); };
                sVector u0 = start;
                const solver::NDResult rB = columnwork::columnNewton(work, "twoLiquid.base", rb, u0, obase);
                sr.converged = rB.converged;  sr.u = rB.x;  sr.residualEvals = ev.load();
                itersTotal += rB.iterations;  baseResidualNorm = rB.residual;  wbLast = rB.x;
                std::cout << "  [two liquids] the split set is empty again: Newton on the one-liquid system "
                          << (rB.converged ? "CONVERGED" : "did NOT converge") << " in " << rB.iterations
                          << " iterations, |F| = " << std::scientific << std::setprecision(3) << rB.residual
                          << std::defaultfloat << "\n";
                return sr;
            }
            firstCall = false;
            splitIn.assign(set.begin(), set.end());
            explicitAtSolve = splitExplicitI;
            lastWasBase = false;
            sVector wb(N * mvB + tail, 0.0);
            bool conv = true, pt = false;
            long ev = 0;
            paddedByPolicy = true;
            paddedSolve(mvB, wb, start, obase, resBase, conv, modelName, lm, allowPT, &pt, &sr.u, &ev);
            paddedByPolicy = false;
            sr.converged = conv;  sr.residualEvals = ev;  sr.usedPseudoTransient = pt;
            ptAnyUsed = ptAnyUsed || pt;
            itersTotal += splitIters;
            wbLast = wb;
            if (conv) phaseExplicitAtConverged = splitExplicitI;
            return sr;
        };

        prob.overall = [&](const cpp::StageSet&, const sVector& u) -> std::vector<cpp::Verdict>
        {
            const std::size_t st = isBase(u) ? mvB : bs;
            for (std::size_t j = 0; j < N; ++j)
            {
                scalar sx = 0.0;
                for (std::size_t i = 0; i + 1 < n; ++i) { lastX[j][i] = u[j*st + i]; sx += lastX[j][i]; }
                lastX[j][n-1] = 1.0 - sx;
                lastT[j] = u[j*st + (n-1)];
            }
            std::vector<cpp::Verdict> v(N);
            try { lastStab = columnLiquidStability::stageStability(ph, Pbar, lastT, lastX); }
            catch (const std::exception& e)
            {
                std::cout << "  [two liquids] liquidPhases two: the stage liquids could not be tested ("
                          << e.what() << "); no stage enters or leaves on this state\n";
                lastStab.assign(N, solver::StabilityResult());
                testFailed = true;
                return v;
            }
            for (std::size_t j = 0; j < N; ++j) v[j] = cpp::verdictOf(lastStab[j]);
            return v;
        };

        prob.beta = [&](const cpp::StageSet& set, const sVector& u) -> std::vector<scalar>
        {
            std::vector<scalar> b(N, 0.0);
            if (isBase(u)) return b;
            for (std::size_t j = 0; j < N; ++j)
                if (set[j])
                {
                    const scalar be = u[j*bs + mvB + n - 1];        // of the EXPLICIT liquid
                    b[j] = explicitAtSolve[j] ? 1.0 - be : be;      // of liquid II
                }
            return b;
        };

        //  Each liquid of a split stage, tested separately: the published check's own call
        //  (ColumnLiquidStability.cpp, the per-liquid test of `check`).  Read on the state the last
        //  padded solve committed (splitCtx), which is the `u` the policy passes.
        prob.liquids = [&](const sVector&, int stage) -> std::pair<cpp::Verdict, cpp::Verdict>
        {
            const std::size_t j = static_cast<std::size_t>(stage);
            solver::StabilityStarts st;
            st.binaryMidpoints = true;
            const auto rI  = solver::michelsenTPD(ph, lastT[j], Pbar[j], splitCtx.xI[j],  -1.0e-3, 100, 1.0e-6, st);
            const auto rII = solver::michelsenTPD(ph, lastT[j], Pbar[j], splitCtx.xII[j], -1.0e-3, 100, 1.0e-6, st);
            liqStab[j] = (rI.tmMin <= rII.tmMin) ? rI : rII;
            return {cpp::verdictOf(rI), cpp::verdictOf(rII)};
        };

        std::vector<columnStageSplit::Split> polished(N);
        prob.initialise = [&](const sVector&, int stage, const cpp::Verdict&) -> cpp::Candidate
        {
            const std::size_t j = static_cast<std::size_t>(stage);
            cpp::Candidate c;
            const SplitCandidate sc = splitCandidate(lm, molarMass, j, lastT[j], lastX[j], lastStab[j]);
            c.ok = sc.ok;
            if (sc.ok) { c.xI = sc.s.xI;  c.xII = sc.s.xII;  c.beta = sc.s.beta; }
            else c.reason = sc.nCands == 0 ? std::string("the test gives no second-liquid trial composition")
                                           : "none of " + std::to_string(sc.nCands) + " seed pairs polished (" + sc.why + ")";
            if (!sc.ok)
                std::cout << "  [two liquids] stage " << (j + 1) << " (tm " << lastStab[j].tmMin
                          << ") is not initialised as two liquids: " << c.reason << "\n";
            return c;
        };

        prob.restart = [&](const cpp::StageSet& from, const cpp::StageSet& to, const sVector& u,
                           const std::vector<cpp::Entry>& entering, const std::vector<cpp::Exit>& leaving) -> sVector
        {
            if (cpp::empty(to))
            {
                //  every split stage left: re-pack to the base problem (the overall x is untouched)
                splitExplicitI.assign(N, 0);
                std::fill(splitTm.begin(), splitTm.end(), 0.0);
                if (isBase(u)) return u;
                sVector w(N * mvB + tail, 0.0);
                for (std::size_t j = 0; j < N; ++j)
                    for (std::size_t k = 0; k < mvB; ++k) w[j*mvB + k] = u[j*bs + k];
                for (std::size_t k = 0; k < tail; ++k) w[N*mvB + k] = u[N*bs + k];
                return w;
            }
            sVector u2;
            if (cpp::empty(from) || isBase(u))
            {
                //  first entry: every stage block is padded; a stage outside the set starts on its
                //  identity rows (xII = x, beta = 0)
                u2.assign(N * bs + tail, 0.0);
                for (std::size_t k = 0; k < tail; ++k) u2[N*bs + k] = u[N*mvB + k];
                for (std::size_t j = 0; j < N; ++j)
                {
                    for (std::size_t k = 0; k < mvB; ++k) u2[j*bs + k] = u[j*mvB + k];
                    for (std::size_t i = 0; i + 1 < n; ++i) u2[j*bs + mvB + i] = u[j*mvB + i];
                    u2[j*bs + mvB + n - 1] = 0.0;
                }
            }
            else u2 = u;                                    // the padded state carries over
            for (const auto& e : entering)
            {
                //  the POLISHED pair and its polished lever fraction; the explicit liquid of the stage
                //  is its minority liquid (the lever rule then derives the majority liquid)
                const std::size_t j = static_cast<std::size_t>(e.stage);
                const bool exI = e.pair.beta > 0.5;
                splitExplicitI[j] = exI ? 1 : 0;
                for (std::size_t i = 0; i + 1 < n; ++i) u2[j*bs + mvB + i] = exI ? e.pair.xI[i] : e.pair.xII[i];
                u2[j*bs + mvB + n - 1] = exI ? 1.0 - e.pair.beta : e.pair.beta;
                splitTm[j] = e.verdict.tm > -1.0e-10 ? 0.0 : e.verdict.tm;
            }
            for (const auto& x : leaving)
            {
                //  xII := x, beta := 0; the overall x is untouched
                const std::size_t j = static_cast<std::size_t>(x.stage);
                splitExplicitI[j] = 0;
                for (std::size_t i = 0; i + 1 < n; ++i) u2[j*bs + mvB + i] = u2[j*bs + i];
                u2[j*bs + mvB + n - 1] = 0.0;
                splitTm[j] = 0.0;
            }
            return u2;
        };

        const cpp::Outcome out = phasePolicy.run(prob, startSet ? *startSet : cpp::StageSet(N, 0),
                                                 startU ? *startU : first.x);
        phaseOutcome = out;
        phasePolicyRan = true;
        const bool accepted = (out.end == cpp::End::accepted);
        //  the state published is the LAST SOLVE's: its set and its explicit-liquid choice (a change
        //  decided after it and never solved is not carried)
        splitIn.assign(out.set.begin(), out.set.end());
        splitIn.resize(N, 0);
        splitExplicitI = explicitAtSolve;
        phaseExplicitAtLast = explicitAtSolve;
        const bool oneRoundOneLiquid = (out.nRounds == 1 && cpp::empty(out.set));
        bool everySetEmpty = true;                  // every round of the column solve so far (seed and fullMESH)
        for (const auto& rd : phasePolicy.rounds()) if (!cpp::empty(rd.set)) everySetEmpty = false;
        if (verbosity >= 1 && !phasePolicySeedOfFull && !(oneRoundOneLiquid && accepted && everySetEmpty))
            std::cout << phasePolicy.report();
        if (verbosity >= 1)
            std::cout << "  [phase policy] " << out.message << "\n";
        if (out.end == cpp::End::structuralSplit && !phasePolicySeedOfFull)
            throw std::runtime_error("DistillationColumn '" + dict->name() + "': " + out.message
                + "  The reboiler's own energy envelope is priced for one liquid, so two liquids there are"
                  " not built (stages 1 .. N-2 may split).");
        //  The verdict of the accepted round is the published one.  Not when no set change was made:
        //  that column is the one-liquid column, and its check runs as the one-liquid column's does
        //  (the same search on the published profile), so the two stay equal bit for bit.
        if (accepted && !oneRoundOneLiquid && !testFailed && out.overall.size() == N)
        {
            phaseVerdict.assign(N, solver::StabilityResult());
            for (std::size_t j = 0; j < N; ++j) phaseVerdict[j] = splitIn[j] ? liqStab[j] : lastStab[j];
            if (verbosity >= 1)
                std::cout << "  [phase policy] the verdict of this round is the published stage-stability verdict"
                             " (columnLiquidStability::check prints it and does not derive it again)\n";
        }
        if (!accepted && !oneRoundOneLiquid && !phasePolicySeedOfFull)
        {
            const std::string note = out.message + (splitFailNote.empty() || lastWasBase ? std::string() : "  " + splitFailNote);
            std::cerr << "  [diagnosis] " << note << "\n";
            AdvisoryLog::instance().add("solver", "warning", "distillationColumn",
                                        "column '" + dict->name() + "' (" + modelName + ", two liquids): " + note);
        }
        if (oneRoundOneLiquid)
        {
            //  No set change was made: the base solve stands as it is (accepted: the column that asks
            //  for two liquids and has no unstable stage IS the one-liquid column, bit for bit).
            splitRan = false;
            if (accepted && verbosity >= 1 && !phasePolicySeedOfFull)
                std::cout << "  [two liquids] liquidPhases two: every stage liquid is stable as ONE liquid"
                             " (tangent-plane test, " << N << " stages); the column is the one-liquid column.\n";
            return false;
        }
        splitIters = itersTotal;
        wBase = wbLast;
        converged = accepted;
        if (lastWasBase) { splitRan = false;  splitFinalResidual = baseResidualNorm; }
        (void)ptAnyUsed;
        return true;
    };

    // ===== THE SEED'S PHASE POLICY (C566 S12; S13a: also the CMO seed of `fullMESH`, DESIGN 2.6) =====
    //  Under `simultaneous` the CMO problem IS the column and this is its whole two-liquid solve.  Under
    //  `fullMESH` the CMO seed runs the same policy first (before S13a it ran no split solve at all); its
    //  outcome is HANDED to the fullMESH (`Policy::handOff`), whose own policy run gives the verdict, so
    //  here the seed neither refuses, nor diagnoses, nor warns (`phasePolicySeedOfFull`).
    auto seedPhasePolicy = [&](bool underFull) -> void
    {
        const std::string seedModel = underFull ? "fullMESH, CMO seed phase" : "simultaneous";
        phasePolicySeedOfFull = underFull;
        //  A one-liquid column whose liquid sits in a miscibility gap on some stage may well be one
        //  the one-liquid Newton cannot solve (Young's dehydration column): its best iterate is then
        //  the START of the split system, announced, and the column is judged on the split Newton.
        const bool oneLiquidOk = res.converged;
        sVector wb = res.x;
        bool conv = true;
        //  The decanter shifted the CMO traffic by (R - R0) D above; the residual re-applies the
        //  shift from the SEED traffic, so the solve starts from the seed and the shift is redone.
        std::vector<scalar> Lsv = L, Vsv = V;
        if (decant) { L = decL0;  V = decV0; }
        if (!oneLiquidOk && verbosity >= 1)
            std::cout << "  [two liquids] the one-liquid Newton did not converge (|F| = " << std::scientific
                      << std::setprecision(3) << res.residual << std::defaultfloat << "); its best iterate is"
                         " the start of the split system (tangent-plane test on it)\n";
        bool ran = false;
        const auto resSplit = [&](const sVector& w, const SplitCtx& c) { return residualWith(w, &c); };
        //  THE PHASE POLICY (C566 step 4, S12) decides the split set: the base solve above is its first
        //  round; every unstable stage enters at once, a pinned stage that is no longer unstable leaves,
        //  and the run is accepted only on a converged round with no unstable liquid.  It replaced the
        //  set logic of the two-liquid solve, the twenty re-seeding rounds and the heterogeneous start.
        //  A stage the reboiler rule forbids is never entered; the run is refused by name (thrown) when
        //  such a stage is still unstable at the round that would otherwise be accepted.
        try
        {
            ran = runPhasePolicy("seed", seedModel, nv, opts, residual, resSplit, res, wb, conv);
        }
        catch (const std::exception& e)
        {
            if (phasePolicyRan && phaseOutcome.end == columnPhasePolicy::End::structuralSplit) throw;
            //  a padded system that could not be evaluated at its start: the last committed state stands
            restoreCommittedSplitSet();
            ran = splitRan;  conv = false;
            const std::string note = std::string("the two-liquid solve stopped: ") + e.what();
            std::cout << "  [two liquids] " << note << "\n";
            AdvisoryLog::instance().add("solver", "warning", "distillationColumn",
                                        "column '" + dict->name() + "' (" + seedModel + ", two liquids): " + note);
        }
        if (ran)
        {
            res.x = wb;
            res.iterations += splitIters;
            res.residual = splitFinalResidual;
            res.converged = conv;
            if (decant)
            {
                const scalar dRD2 = (wb[iDec] - decR0) * D;
                R = wb[iDec];
                for (std::size_t j = 0; j < N; ++j) { L[j] = decL0[j] + dRD2; V[j] = decV0[j] + dRD2; }
            }
            for (std::size_t j = 0; j < N; ++j) unpack(res.x, j, x[j], T[j]);
        }
        else
        {
            L = Lsv;  V = Vsv;
            if (!oneLiquidOk && !underFull) diagnoseFailure(residual, res, false, false, false);
        }
        phasePolicySeedOfFull = false;
    };

    // ===== FULL-MESH refinement (Naphtali-Sandholm) =========================
    // `model fullMESH`: promote V_j, L_j to UNKNOWNS and add the per-stage TOTAL-
    // mass + ENERGY balances, SEEDED from the converged CMO profile (the cheap
    // bubble-point model bootstraps the rigorous one -- Vitor's idea).  The energy
    // balance lets V_j, L_j follow the REAL latent heats instead of assuming
    // equimolal overflow -> the enthalpy residual the CMO never carried.  Stage
    // 1 by condenser type (`readCondenserType`): TOTAL -- the top tray, with an
    // energy balance like any tray, the reflux R D entering it at its own
    // bubble point and V_1 = (R+1) D leaving it; PARTIAL -- the condenser
    // itself, V_1 = 0 and L_1 = R D, its duty free.  Reboiler: L_{N-1} = B.
    // The free duties are computed post hoc.  A REACTIVE full MESH (C231) adds
    // the equilibrium extents as unknowns after the stage blocks (and D, under
    // bottomsRate/boilupRatio); see the row comments in residualF.
    const std::string fmModel = dict->lookupWordOrDefault(
        "model", operDict->lookupWordOrDefault("method", "WangHenke"));
    //  The banner's own numbers under `fullMESH`: the full MESH's iterations and
    //  residual (res.iterations stays the CMO seed's, which the KPI publishes).
    bool bannerFull = false;  int bannerIters = 0;  scalar bannerResid = 0.0;
    //  THE SEED'S PHASE POLICY UNDER `fullMESH` (C566 S13a, DESIGN 2.6): the CMO seed runs the policy
    //  first, and its outcome is HANDED to the fullMESH by `Policy::handOff` -- accepted: its state and
    //  set; not accepted but a round converged: that round's state and set, announced; no round
    //  converged: the one-liquid iterate with no split stage, announced.  An unconverged split state is
    //  never handed over.  One Policy, one budget, for both problems.
    columnPhasePolicy::HandOff phaseHandOff;
    bool phaseHandOffSet = false;
    if (fullMeshWord && twoLiq)
    {
        seedPhasePolicy(true);
        if (phasePolicyRan)
        {
            phaseHandOff = phasePolicy.handOff(phaseOutcome);
            phaseHandOffSet = true;
        }
    }
    //  C734 S3: what the computed efficiency's loop leaves for the publication.
    columnTrayEfficiency::SettleResult effSettle;
    std::vector<TrayEfficiency::Result> effRes;
    std::vector<scalar> effSigma, effPassSeconds;
    columnTrayEfficiency::NegativeTrace effNeg;
    bool effRan = false;
    if (fullMeshWord)
    {
        //  C603: the CMO seed ran at R_int; the full MESH's rows take the DECLARED R.
        if (spec.hasRefluxT) R = spec.R;
        //  C734 S3 (design 2.4, review S2-2): a COMPUTED efficiency runs the Murphree
        //  configuration from the first full-MESH Newton, map on at E = 1 on every tray, so the
        //  Jacobian's options (dense, chain rule) never switch mid-run.  The CMO seed above ran
        //  without the map, as it always has.
        if (effSpec.computed) { spec.murphreeMesh = true;  ev.murphreeMesh = true; }
        int effPassNow = 1;                          // the audit phase's pass (1 = E start)
        const std::size_t mv = n + 2;              // x_{0..n-2}, T, V, L per stage
        //  Unknown layout: N stage blocks, then the nRx equilibrium extents
        //  [kmol/s], then (bottomsRate/boilupRatio) the distillate D.
        const std::size_t iXi = N * mv;
        //  The equilibrium form carries nRx extent unknowns; the kinetic form
        //  COMPUTES each extent (rate x catalyst mass), so it carries none.
        const std::size_t nXiU = kinetic ? 0 : nRx;
        const std::size_t iD  = iXi + nXiU;
        const std::size_t iDecF = iD + (specBoil ? 1 : 0);   // the decanter's tail (R, w, layers)
        const std::size_t mU  = iDecF + nDec;
        //  Reaction ON/OFF and the K_a continuation, as in the CMO MESH.
        columnState::FullSwitches swF;                 // C566 S6b: the old names are references into it
        swF.lnOff.assign(nRx, 0.0);
        bool&    rxnOnF = swF.rxnOn;
        scalar&  sF = swF.s;
        sVector& lnOffF = swF.lnOff;
        scalar  totDrawF = 0.0;
        for (std::size_t j = 0; j < N; ++j) totDrawF += Udraw[j] + Wdraw[j];
        auto unpackF = [&](const sVector& w, std::size_t j, sVector& xj,
                           scalar& Tj, scalar& Vj, scalar& Lj) {
            fullLay.unpackStage(w, j, xj, Tj, Vj, Lj);
        };
        //  EVERY ROW DIMENSIONLESS HERE TOO (DEV.md §5 A7, 2026-09-27).  The
        //  material rows (component, total, the reflux and bottoms specs) are
        //  divided by the total feed, as in the CMO MESH above; the ENERGY
        //  rows by the total feed times the mean latent heat of the CMO
        //  profile's stage liquids, lambda = mean_j [hV(x_j) - hL(x_j)] --
        //  evaluated at ONE composition, so the enthalpy datum cancels and
        //  the scale is the heat that moves the column, per mole of feed.
        //  An energy row is then a fraction of the heat it takes to vaporise
        //  the feed.  In kW the energy rows had dominated the merit and a
        //  1e-7 kW tolerance meant a different thing on every column (1e-10
        //  of column06's latent load, 1e-11 of column07's); the material rows
        //  carried 1e-7 kmol/s, up to 3.6e-6 of column06's feed.  One
        //  tolerance, 1e-9, now means the same fraction on every row of every
        //  MESH.  Measured on the three fullMESH cases: 3-4 iterations as
        //  before, every golden row unmoved.
        scalar lambdaMean = 0.0;
        for (std::size_t j = 0; j < N; ++j)
            lambdaMean += std::abs(hs.hV(x[j], T[j]) - hs.hL(x[j], T[j]));   // a SCALE: at the top's P
        lambdaMean /= static_cast<scalar>(N);
        if (!(lambdaMean > 0.0))
            throw std::runtime_error("DistillationColumn(fullMESH): the stage"
                " liquids' mean latent heat is not positive ("
                + std::to_string(lambdaMean) + " kJ/kmol) -- the energy rows"
                " have no scale to be measured against.");
        const scalar energyScale = balanceScale / lambdaMean;
        //  Each stage's feed enthalpy [kW], summed feed by feed, by the ONE
        //  home the duty block prices the same feeds with (`feedEnthalpy`):
        //  a feed resolved from its stream at its own resolution -- the
        //  equilibrium phases (x, y) when it splits -- and an inline `feeds`
        //  entry at its declared quality.  Until C169 the rows priced every
        //  feed on Hliquid / Hvapour while the duty priced it here, so the
        //  profile was solved against one feed enthalpy and the reboiler plug
        //  closed against another.  Fixed by the feeds, so computed once.
        std::vector<scalar> stageFeedEnthalpy(N, 0.0);
        for (const auto& r : feedRecords)
        {
            //  C587 S-B3a1: a feed split over stages puts phi F on each (feedEnthalpy is linear in F).
            auto hOf = [&](scalar Fpart) {
                return r.state
                    ? feedEnthalpy(*r.state, Fpart, r.T, r.P > 0.0 ? r.P : Pstage[r.j], r.z, thermo, hs)
                    : Fpart * hs.hQualityAt(1.0 - r.q, r.z, r.T, Pstage[r.j]); };
            if (r.split.empty()) stageFeedEnthalpy[r.j] += hOf(r.F);
            else for (const auto& [js, phi] : r.split) stageFeedEnthalpy[js] += hOf(phi * r.F);
        }
        if (verbosity >= 2)
        {
            std::ostringstream f;
            f << std::scientific << std::setprecision(4) << lambdaMean;
            std::cout << "  [solver] full-MESH: the material rows are divided by"
                         " the total feed and the energy rows by the total feed"
                         " times the stage liquids' mean latent heat ("
                      << f.str() << " kJ/kmol), so every row is a fraction and"
                         " the 1e-9 tolerance is relative\n";
        }
        columnState::FullEval fullEv{
            ev, fullLay, hs, swF, mv, iXi, iD, iDecF, mU,
            specBoil, partialCond, Bspec, boilup, totFeed, sumNuAll, totDrawF,
            energyScale, stageFeedEnthalpy };
        auto residualFwith = [&](const sVector& w, const SplitCtx* sctx,
                                 bool lnXClosed = false) -> sVector
        { return columnResidual::residualFullWith(fullEv, w, sctx, lnXClosed); };
        //  The full MESH counts its own work (announced below): every residual
        //  evaluation, and those spent building Jacobians, over every Newton of
        //  this solve (the seed ladder, the continuation, the retry).
        std::atomic<long> fullResidualEvals{0};
        long fullJacobianEvals = 0, fullNewtonIters = 0, fullNewtons = 0;
        auto residualF = [&](const sVector& w) -> sVector
        { fullResidualEvals.fetch_add(1, std::memory_order_relaxed); return residualFwith(w, nullptr); };
        //  The equilibrium row's explicit composition term in closed form (C545,
        //  lnQClosedForm above): the full MESH differences the rest.
        auto residualFSmooth = [&](const sVector& w) -> sVector
        { fullResidualEvals.fetch_add(1, std::memory_order_relaxed); return residualFwith(w, nullptr, true); };
        const auto lnQPairF = columnJacobian::lnQPair(lnQProb, residualFSmooth,
            [&]() { return rxnOnF; },                        // reaction off: the row is xi_k
            [&](const sVector& w, std::size_t j, sVector& xj)
            { scalar Tj = 0.0, Vj = 0.0, Lj = 0.0; unpackF(w, j, xj, Tj, Vj, Lj); },
            iXi, mv);
        const auto& lnQJacobianF = lnQPairF.closedFormJacobian;
        //  AN UNCONVERGED CMO PHASE SEEDS THE MESH ONLY AS AN ANNOUNCED SEED
        //  (DEV.md 4c C184 defect A).  This phase used to start on the model
        //  word alone: a CMO iterate that had NOT met its tolerance seeded the
        //  rigorous Newton in silence, and a full MESH that then converged was
        //  still reported NOT converged by the CMO's flag.  Seeds are the
        //  student's to own (no silent crutch), so: the failed bootstrap is
        //  announced with its stage count, iterations and residual; the
        //  rigorous Newton still runs from it (it solves different rows, and
        //  refusing would discard a run it may rescue); and the verdict is
        //  THE FULL MESH'S -- the equations the case declared -- never the
        //  bootstrap's.
        const bool cmoSeedFailed = !res.converged;
        auto fmtSci = [](scalar v) {
            std::ostringstream o;
            o << std::scientific << std::setprecision(3) << v;
            return o.str();
        };
        if (phaseHandOffSet && phaseHandOff.announced)
        {
            const std::string msg = "column '" + dict->name() + "' (" + fmModel + "): " + phaseHandOff.note;
            AdvisoryLog::instance().add("solver", "warning", "distillationColumn", msg);
            std::cerr << "  [solver] " << msg << "\n";
        }
        if (cmoSeedFailed && !(phaseHandOffSet && phaseHandOff.from == columnPhasePolicy::HandOff::From::lastConverged))
        {
            const std::string msg = "column '" + dict->name() + "' (" + fmModel
                + "): the constant-molal-overflow phase that seeds the full"
                " MESH did NOT converge (" + std::to_string(N) + " stages, "
                + std::to_string(res.iterations) + " iterations, |F| = "
                + fmtSci(res.residual) + " against 1e-9).  The full"
                " MESH is started from that unconverged iterate as an"
                " ANNOUNCED seed; the verdict below is the full MESH's own.";
            AdvisoryLog::instance().add("solver", "warning",
                                        "distillationColumn", msg);
            std::cerr << "  [solver] " << msg << "\n";
        }
        sVector w0(mU, 0.0);                                       // seed from the CMO profile
        for (std::size_t j = 0; j < N; ++j) {
            for (std::size_t i = 0; i + 1 < n; ++i) w0[j*mv+i] = x[j][i];
            w0[j*mv + (n-1)] = T[j];  w0[j*mv + n] = V[j];  w0[j*mv + n+1] = L[j];
        }
        if (specBoil) w0[iD] = D;
        if (decant) for (std::size_t k = 0; k < nDec; ++k) w0[iDecF + k] = res.x[iDec + k];
        //  THE HANDED STATE (S13a).  Accepted: the seed's last solve, already unpacked into x, T, V, L
        //  above, so w0 is it.  Otherwise the state handed over is not the last solve's: x, T and the
        //  decanter's tail (with the traffic it shifts) are read from it.  A non-empty handed set starts
        //  the fullMESH PADDED: each stage block [x, T, V, L] then the seed's [explicit liquid, its lever
        //  fraction], with the seed's explicit-liquid choice.
        const bool handPadded = phaseHandOffSet && !columnPhasePolicy::empty(phaseHandOff.set);
        sVector u2Hand;
        std::vector<char> explicitHand;
        if (phaseHandOffSet && phaseHandOff.from != columnPhasePolicy::HandOff::From::accepted
            && !phaseHandOff.u.empty())
        {
            const sVector& uh = phaseHandOff.u;
            const std::size_t tailS = res.x.size() - N * nv;
            const std::size_t blk = (uh.size() - tailS) / N;
            for (std::size_t j = 0; j < N; ++j)
            {
                for (std::size_t i = 0; i + 1 < n; ++i) w0[j*mv+i] = uh[j*blk + i];
                w0[j*mv + (n-1)] = uh[j*blk + (n-1)];
            }
            if (decant)
            {
                for (std::size_t k = 0; k < nDec; ++k) w0[iDecF + k] = uh[N*blk + (iDec - N*nv) + k];
                const scalar dRD2 = (w0[iDecF] - decR0) * D;
                for (std::size_t j = 0; j < N; ++j)
                { w0[j*mv + n] = decV0[j] + dRD2;  w0[j*mv + n+1] = decL0[j] + dRD2; }
            }
        }
        if (handPadded)
        {
            const sVector& uh = phaseHandOff.u;
            const std::size_t tailS = res.x.size() - N * nv;
            const std::size_t blk = (uh.size() - tailS) / N;          // the seed's padded block, nv + n
            const std::size_t bsF = mv + n, tailF = mU - N * mv;
            u2Hand.assign(N * bsF + tailF, 0.0);
            for (std::size_t j = 0; j < N; ++j)
            {
                for (std::size_t k = 0; k < mv; ++k) u2Hand[j*bsF + k] = w0[j*mv + k];
                for (std::size_t k = 0; k < n; ++k)  u2Hand[j*bsF + mv + k] = uh[j*blk + nv + k];
            }
            for (std::size_t k = 0; k < tailF; ++k) u2Hand[N*bsF + k] = w0[N*mv + k];
            explicitHand = phaseHandOff.from == columnPhasePolicy::HandOff::From::accepted
                         ? phaseExplicitAtLast : phaseExplicitAtConverged;
        }
        solver::NDOptions optsF = columnLadder::baseNewtonOptions(reactive ? 80 : 60);
        //  C536: a stalled full MESH fails fast and by name (NDOptions::stallWindow).
        optsF.stallWindow = 5;  optsF.stallFactor = 0.9;
        //  THE FULL MESH DECLARES ITS BOX AND TAKES THE ARMIJO CONTRACT
        //  (DEV.md 4c C245 slice 1, the proof caller of NDOptions'
        //  globalisation contract).  Without it the Newton took the whole
        //  step: from the built-in seed column08 visited thousands of kelvin
        //  and stalled at |F| = 8.4 after 60 iterations and 20 uphill steps.
        //  With it the descent is monotone (11.3 -> 0.37 in 60) but column08
        //  STILL does not converge unseeded, and the reason is the seed, not
        //  this Newton: the CMO phase converges there to a trivial SRK
        //  profile (T 287-300 K at 16 bar, mean latent heat 930 kJ/kmol
        //  against 16067 from its declared seed) -- an EoS-root defect
        //  (kernel audit Rank 4/5), which is why column08 keeps its seed.
        //  Measured 2026-11-08 on the five full-MESH cases: no golden row
        //  moved; column19/20 take 24/35 iterations against 19/26.
        //  Declared here, every stage temperature stays in
        //  [0.5 Tsat,min, 1.2 Tsat,max] -- the coldest and hottest pure
        //  saturation temperatures at P of the components fed -- every
        //  carried fraction in [0, 1], every V and L >= 0 and a distillate
        //  unknown >= 0, each by the fraction-to-boundary rule on the whole
        //  step; the line search is a true Armijo test, and when it fails the
        //  step is a Levenberg-Marquardt step, never an uphill one.  The
        //  eliminated fraction 1 - sum(x) is NOT boxed here (a linear
        //  inequality; slice 2).  Extents carry no bound.
        {
            const auto satRange = columnLadder::feedSaturationRange(thermo, Pstage[0], Pstage[N-1], N, n, Ffeed, zfeed);
            const scalar tsMin = satRange.tsMin, tsMax = satRange.tsMax;
            fullLay.box(optsF.lower, optsF.upper, tsMin, tsMax, T);
            optsF.globalisation = solver::Globalisation::armijo;
            if (verbosity >= 2)
            {
                std::cout << "  [solver] full-MESH: bounded Newton (Armijo line"
                             " search, Levenberg-Marquardt when it fails): ";
                if (tsMax > 0.0)
                    std::cout << "T in [0.5 x " << tsMin << ", 1.2 x " << tsMax
                              << "] K (pure saturation at P), ";
                else
                    std::cout << "T unbounded (no saturation curve), ";
                std::cout << "fractions in [0, 1], V and L >= 0\n";
            }
        }
        //  THE FULL MESH DECLARES ITS STRUCTURE WHERE IT HOLDS, AND KEEPS ITS
        //  DENSE SOLVE.  With no unknown beyond the stage blocks (no D tail:
        //  bottomsRate/boilupRatio; no extents; no decanter), no reaction (the
        //  bottoms row reads every extent) and no Murphree efficiency (each
        //  tray's vapour reads every tray below), stage j's rows read stages
        //  j-1, j, j+1 only: the Jacobian is block-tridiagonal and is built by
        //  3-colour finite differences, 6 (n+2) residual evaluations instead
        //  of 2 N (n+2).  The claim is MEASURED on the first Newton of the run
        //  (strictly: any non-zero entry outside the bands is a refutation)
        //  and a refuted claim falls back to the dense Jacobian, announced.
        //  The linear solve stays the dense Gauss elimination (settled
        //  contract of 2026-08-25): the matrix is the dense builder's own,
        //  entry for entry, so the iterates are the same doubles.
        //  C587 S-B3a2: with reflux shares every receiving stage's rows read stage 1's vapour
        //  (and the reflux's bubble point), so the structure is not block-tridiagonal: dense.
        const bool fullBlockTri = (mU == N * mv) && !reactive && !kinetic && !murphreeMesh
                                  && !refluxShare;
        if (fullBlockTri)
        {
            optsF.blockTri.nBlocks = N;  optsF.blockTri.blockSize = mv;
            optsF.blockTri.denseSolve = true;
            optsF.blockTri.fallBackDense = true;
        }
        //  C603 S3: the Murphree chain rule on the full MESH (see the CMO MESH above).
        std::atomic<long> murphreeSweepsF[2] = {{0}, {0}};
        columnMurphree::ChainProblem murphreeChainF;
        const bool murphreeChainFOn = murphreeMesh && (mU == N * mv) && !reactive && !kinetic
                                      && !refluxShare && !decant && jacWord != "fd";
        if (murphreeMesh)
            murphreeJacobianRan = murphreeChainFOn
                ? "the chain-rule Jacobian (Murphree map in closed form, C603 S3)"
                : "the dense finite-difference Jacobian";
        if (murphreeChainFOn)
        {
            murphreeChainF.N = N;  murphreeChainF.bs = mv;  murphreeChainF.n = n;
            murphreeChainF.E = EmvStage;  murphreeChainF.jTop = murphreeTopIsDevice ? 1 : 0;
            murphreeChainF.yStarStage = [&](const sVector& ww, std::size_t k)
            { return columnResidual::stageVapourStarFull(fullEv, ww, k); };
            murphreeChainF.rowsGivenY = [&](const sVector& ww, const std::vector<sVector>& yy)
            { return columnResidual::residualFullWith(fullEv, ww, nullptr, false, &yy); };
            optsF.denseJacobian = [&](const sVector& ww, std::vector<sVector>& J)
            {
                murphreeChainF.h0 = optsF.fdStep;  murphreeChainF.typX = &optsF.typX;
                murphreeChainF.lower = &optsF.lower;  murphreeChainF.upper = &optsF.upper;
                murphreeChainF.E = EmvStage;    // the vector as it stands for this Newton
                columnMurphree::jacobian(murphreeChainF, ww, J, murphreeSweepsF);
                static std::atomic<int> auditedF{0};
                if (std::getenv("CHOUPO_MURPHREE_AUDIT") && auditedF.fetch_add(1) == 0)
                    columnMurphree::auditWorst(murphreeChainF, ww, J, std::cout);
            };
        }
        if (lnQClosed)
            columnJacobian::install(optsF, lnQPairF);
        optsF.auditLedger = jacobianAuditLedger();
        optsF.auditPhase  = [&effPassNow, computed = effSpec.computed]()
        {
            if (!computed) return std::string("full MESH");
            return std::string(effPassNow <= 1 ? "full MESH, E start" : "full MESH, computed E");
        };
        if (verbosity >= 3)
            optsF.onIter = [this](const solver::NDTrace& tr){ recordResidual(tr.normF); };
        //  THE FULL MESH PHASES AS ONE CALLABLE (C184 slice 2): the Newton with
        //  the reaction off (reactive) or the column itself, then the reaction
        //  continuation.  The body is what always ran, unindented so the diff
        //  reads with `-w`; it runs once from the CMO seed, and once more from
        //  the thermodynamic profile only if that run returned NOT converged.
        auto newtonF = [&](const sVector& wStart) -> solver::NDResult
        {
            solver::NDResult r = columnwork::columnNewton(work, "full", residualF, wStart, optsF);
            fullJacobianEvals += r.jacobianEvals;  fullNewtonIters += r.iterations;  ++fullNewtons;
            return r;
        };
        auto fullPhases = [&](const sVector& wStart) -> solver::NDResult
        {
        auto resF = newtonF(wStart);   // reaction OFF (reactive) / the column
        if (reactive && resF.converged)
        {
            //  THE REACTION ENTERS BY THE EXISTING HOMOTOPY, ANNOUNCED (C231):
            //  the non-reactive full MESH just solved is the seed; every
            //  species in the quotient is raised to >= 1e-4 on the reactive
            //  stages (renormalised), then K_eff = K_a exp(-(1-s) lnOffset)
            //  with lnOffset the seed's own quotient gap, s from 0 to 1 by
            //  halving/doubling steps (the CMO's rule, 1/64 floor).
            if (kinetic)
            {
                //  THE CATALYST MASS ENTERS BY CONTINUATION, ANNOUNCED (C233):
                //  the non-reactive full MESH is the seed, the reaction is
                //  switched on at a fraction s of the declared catalyst mass
                //  (m_cat,j -> s m_cat,j) and s is raised by growth while the
                //  Newton converges, bisected toward the last accepted s when
                //  it does not (floor: a step of 1e-4).  s = 1 is the column
                //  the case declared; the column is NOT converged unless it
                //  is reached.
                rxnOnF = true;
                resF = columnLadder::catalystContinuation(
                    [&](scalar sc) { mCatScale = sc; },
                    [&](const sVector& wK) { return newtonF(wK); },
                    resF.x, verbosity, "kinetic full MESH",
                    "  [solver] kinetic full MESH: the non-reactive full MESH"
                    " seeds it; the catalyst mass was raised to its declared"
                    " value");
            }
            else {
            constexpr scalar kFloor = 1.0e-4;
            rxnOnF = true;
            sVector wDone = resF.x;
            for (std::size_t k = 0; k < nRx; ++k)
            {
                const std::size_t j = rxStages[k];
                sVector xj; scalar Tj, Vj, Lj;
                unpackF(wDone, j, xj, Tj, Vj, Lj);
                scalar sx = 0.0;
                for (std::size_t i = 0; i < n; ++i)
                {
                    if (nu[i] != 0.0) xj[i] = std::max(xj[i], kFloor);
                    sx += xj[i];
                }
                for (std::size_t i = 0; i + 1 < n; ++i) wDone[j*mv + i] = xj[i] / sx;
            }
            sF = 1.0;
            { const sVector g0 = residualF(wDone);
              for (std::size_t k = 0; k < nRx; ++k) lnOffF[k] = g0[iXi + k]; }
            std::string kaHeadF;
            {
                std::ostringstream m;
                m << "  [solver] reactive full MESH: the non-reactive full MESH"
                     " seeds it (the CMO seeds that one); K_a reached from the"
                     " seed's own quotient (species floored at " << kFloor
                  << " on the reactive stages)";
                kaHeadF = m.str();
            }
            resF = columnLadder::kaContinuation(
                [&](scalar sc) { sF = sc; },
                [&](const sVector& wK) { return newtonF(wK); },
                wDone, verbosity, kaHeadF,
                [&](const sVector& wAcc)     // S9a: the C545 audit at the first accepted step
                { if (lnQClosed && rxnOnF) lnQAudit(residualF, residualFSmooth, lnQJacobianF, wAcc, iXi, mv, "full MESH (first K_a step)"); });
            }   // equilibrium form
        }
        return resF;
        };   // fullPhases
        //  A padded hand-off starts the fullMESH on the padded system at the handed set: the phase
        //  policy's first round below; the one-liquid ladder is not run.
        solver::NDResult resF;
        if (!handPadded) resF = fullPhases(w0);
        else
        {
            resF.x = w0;  resF.converged = false;  resF.iterations = 0;
            resF.residual = std::numeric_limits<scalar>::quiet_NaN();
        }
        //  THE STAGE-DUTY RUNG (C1016 S1).  The run above carried the declared duties from its first
        //  Newton.  Only when it did NOT converge: the same column with no stage duty, then the duties
        //  raised from 0 to the declared value, the full step first and a failed step halved.  If the
        //  declared value is not reached, the last fraction that solved is read for a stage that ran dry,
        //  and the first attempt stands.
        if (!handPadded && !resF.converged && ev.exchange)
        {
            const solver::NDResult first = resF;
            const bool firstRxnOnF = rxnOnF;  const scalar firstSF = sF;
            const scalar firstMCat = mCatScale;  const sVector firstLnOffF = lnOffF;
            rxnOnF = false;  sF = 1.0;  mCatScale = 1.0;  cont.stageHeatScale = 0.0;
            const solver::NDResult plain = fullPhases(w0);
            auto percent = [](scalar s) { std::ostringstream o; o << 100.0 * s; return o.str(); };
            scalar sDone = 0.0;
            sVector wDone = plain.x;
            if (plain.converged)
                for (scalar ds = 1.0; sDone < 1.0 && ds >= 1.0 / 128.0; )
                {
                    cont.stageHeatScale = std::min(1.0, sDone + ds);
                    const solver::NDResult r = newtonF(wDone);
                    if (verbosity >= 3)
                        std::cout << "  [solver] stage duties at " << percent(cont.stageHeatScale) << " %: "
                                  << (r.converged ? "converged in " : "NOT converged after ") << r.iterations
                                  << " iterations (|F| = " << r.residual << ")\n";
                    if (r.converged)
                    {
                        sDone = cont.stageHeatScale;  wDone = r.x;  resF = r;
                        ds = std::min(2.0 * ds, 1.0 - sDone);
                    }
                    else ds *= 0.5;
                }
            cont.stageHeatScale = 1.0;
            const bool reached = sDone >= 1.0;
            if (!reached)
            {
                resF = first;
                rxnOnF = firstRxnOnF;  sF = firstSF;  mCatScale = firstMCat;  lnOffF = firstLnOffF;
                if (plain.converged)
                {
                    sVector V0(N), L0(N), V1(N), L1(N), xj;
                    scalar Tj = 0.0;
                    for (std::size_t j = 0; j < N; ++j)
                    {
                        unpackF(plain.x, j, xj, Tj, V0[j], L0[j]);
                        unpackF(wDone, j, xj, Tj, V1[j], L1[j]);
                    }
                    driedStageNote = columnStageExchange::driedStage(spec.exchange, sDone, V0, L0, V1, L1);
                }
            }
            std::ostringstream m;
            m << "column '" << dict->name() << "' (" << fmModel << "): the run with the declared `stageHeat`"
                 " from the start did not converge; "
              << (reached ? "the same column without it did, and the duties were raised from there to the"
                            " declared value"
                  : plain.converged ? "the same column without it did, and the duties could be raised to "
                                      + percent(sDone) + " % of the declared value only"
                                    : std::string("the same column without it did not converge either"))
              << ".";
            AdvisoryLog::instance().add("solver", reached ? "info" : "warning", "distillationColumn", m.str());
            std::cerr << "  [solver] " << m.str() << "\n";
        }
        //  RETRY RUNG (C184 slice 2), the full MESH: from the thermodynamic
        //  profile's T and x with the constant-molal flows the CMO already
        //  gave, only when the run from the CMO seed returned NOT converged.
        //  The same residual, the same box, the same verdict rule: the final
        //  answer is the full MESH's own, never another model's.
        //  (Not after a stage the declared duties dried, C1016: another start finds no other column.)
        if (!handPadded && !resF.converged && retryWithThermoSeed)
        if (driedStageNote.empty())
        {
            announceTrialRefusals();   // the CMO-seeded run's own announcement, before the retry resets it
            const std::string kFullFirst = "the full MESH seeded from the constant-molal-overflow profile";
            //  the state the first attempt left, restored whenever its iterate is kept
            const bool firstRxnOnF = rxnOnF;  const scalar firstSF = sF;
            const scalar firstMCat = mCatScale;  const sVector firstLnOffF = lnOffF;
            auto keepFirstF = [&]() {
                rxnOnF = firstRxnOnF;  sF = firstSF;  mCatScale = firstMCat;  lnOffF = firstLnOffF;
                trialRefused.store(false);
            };
            sVector wr(mU, 0.0);
            columnLadder::ThermoRetry rr;
            rr.rung = "fullMESH";  rr.failedRun = kFullFirst;  rr.firstStopped = "the CMO-seeded run";
            rr.firstResidual = resF.residual;
            rr.freezeFirstAttempt  = freezeFirstAttempt;
            rr.thermodynamicSeed   = [&](sVector& Tr, std::vector<sVector>& xr, std::string& why)
                                     { return thermodynamicSeed(Tr, xr, why); };
            rr.announce            = announceRetry;
            rr.prepare             = [&](const sVector& Tr, const std::vector<sVector>& xr)
            {
                for (std::size_t j = 0; j < N; ++j) {
                    for (std::size_t i = 0; i + 1 < n; ++i) wr[j*mv+i] = xr[j][i];
                    wr[j*mv + (n-1)] = Tr[j];  wr[j*mv + n] = V[j];  wr[j*mv + n+1] = L[j];
                }
                if (specBoil) wr[iD] = D;
                if (decant) for (std::size_t k = 0; k < nDec; ++k) wr[iDecF + k] = res.x[iDec + k];
                rxnOnF = false;  sF = 1.0;  mCatScale = 1.0;
            };
            rr.run                 = [&](sVector&, std::vector<sVector>&) { return fullPhases(wr); };
            rr.onRescued           = [&](const solver::NDResult& r2)
            {
                resF = r2;
                res.iterations = r2.iterations;     // the count printed is the published run's
                evidenceFrozen = false;
            };
            rr.keepFirst           = keepFirstF;
            { const std::string note = columnLadder::thermodynamicRetry(rr); if (!note.empty()) retryNote = note; }
        }
        //  C734 S3: THE COMPUTED TRAY EFFICIENCY, BY THE OUTER LOOP (design 2.2).  The profile
        //  just solved at E = 1 is pass 1; each pass evaluates the kernel on every tray of the
        //  solved profile (the ONE tray vapour, its flood approach), hands the new E to the next
        //  full-MESH Newton (warm, from the last profile) and measures the contraction.
        if (effSpec.computed && resF.converged)
        {
            effRan = true;
            const std::size_t jTopE = murphreeTopIsDevice ? 1 : 0;
            const std::string who = "DistillationColumn '" + dict->name() + "' (fullMESH, computed tray efficiency): ";
            auto bubbleE = [&](const sVector& xl, scalar Tg)
            { return bubbleTWithItsVapour(thermo, xl, Pstage[0], Tg, 1.0e-12); };   // stage j: S3 (ColumnTrayEfficiency)
            auto equilibriumE = [&](const sVector& xl, scalar Tl)
            { return normalisedVapour(stageVapourK(thermo, Tl, Pstage[0], xl), xl); };   // stage j: S3
            const std::function<void(std::vector<sVector>&)> mapE = applyMurphree;
            columnTrayEfficiency::ProfilePass lastPass;
            auto passOn = [&](const sVector& u)
            {
                std::vector<scalar> Tp(N), Vp(N), Lp(N);
                std::vector<sVector> xp(N), ys(N);
                for (std::size_t j = 0; j < N; ++j)
                {
                    unpackF(u, j, xp[j], Tp[j], Vp[j], Lp[j]);
                    ys[j] = columnResidual::stageVapourStarFull(fullEv, u, j);
                }
                const auto yRows = columnTrayEfficiency::trayVapour(ys, xp, &mapE);
                lastPass = columnTrayEfficiency::evaluateProfile(effSpec, thermo, Pstage[0], Tp, xp, Vp, Lp,   // one P until S3
                    yRows, jTopE, effGeo, bubbleE, equilibriumE);
                return lastPass.Phi;
            };
            std::vector<scalar> Ework(EmvStage.begin(), EmvStage.end());
            effRes.assign(N, TrayEfficiency::Result{});
            auto tPass = std::chrono::steady_clock::now();
            columnTrayEfficiency::SettlePolicy pol;
            pol.jTop = jTopE;
            pol.qMin = -5.0;  pol.qMax = 0.8;
            pol.innerAt = [&](const std::vector<scalar>& En)
            {
                spec.EmvStage.assign(En.begin(), En.end());   // between Newtons only
                ++effPassNow;
                auto r2 = newtonF(resF.x);
                if (!r2.converged) return false;
                resF = r2;
                return true;
            };
            pol.describeTray = [&](std::size_t j)
            {
                std::string d = "stage " + std::to_string(j + 1);
                if (j < lastPass.eff.size())
                {
                    if (lastPass.eff[j].plugFlow) d += " (Chan-Fair plug flow)";
                    if (lastPass.eff[j].ShOutOfRange) d += " (Syeda-Chuang Sh out of range)";
                    if (effSpec.model == TrayEfficiency::Model::SyedaChuang && lastPass.eff[j].fj == 0.0)
                        d += " (Syeda-Chuang f_j = 0)";
                }
                return d;
            };
            pol.onPass = [&](const columnTrayEfficiency::PassRecord& rec)
            {
                const auto t1 = std::chrono::steady_clock::now();
                effPassSeconds.push_back(std::chrono::duration<double>(t1 - tPass).count());
                tPass = t1;
                if (verbosity >= 2)
                {
                    std::ostringstream o;
                    o << "  [efficiency] pass " << rec.pass << ": max |dE_MV| = " << std::scientific
                      << std::setprecision(3) << rec.dE << " on stage " << rec.jStar + 1;
                    if (rec.ratio >= 0.0) o << ", contraction rho = " << std::setprecision(4) << rec.ratio;
                    o << std::defaultfloat;
                    if (rec.relaxed)  o << " [Wegstein]";
                    if (rec.halfStep) o << " [half step: the full step did not converge]";
                    o << " (" << std::fixed << std::setprecision(2) << effPassSeconds.back() << " s)\n";
                    std::cout << o.str();
                }
            };
            try
            {
                effSettle = columnTrayEfficiency::settle(N, Ework, effRes, 1.0e-8, 30,
                    [&]() { return passOn(resF.x); },
                    [&](std::size_t j, scalar) { return lastPass.eff[j]; },
                    pol);
            }
            catch (const std::exception& ex)
            {
                throw std::runtime_error(who + ex.what());
            }
            effNeg = lastPass.neg;
            effSigma = lastPass.sigma;
            //  E is the efficiency the published profile was solved at (Ework == spec.EmvStage)
            if (effSettle.relaxedFrom > 0 && verbosity >= 1)
                std::cout << "  [efficiency] Wegstein relaxation ENGAGED at pass " << effSettle.relaxedFrom
                          << " (measured trigger: contraction > 0.5 twice, or an alternating tray), q in ["
                          << effSettle.qLo << ", " << effSettle.qHi << "] (bounds -5, 0.8; clamped "
                          << effSettle.clampsMin << " low, " << effSettle.clampsMax << " high)\n";
            if (effSettle.halfSteps > 0 && verbosity >= 1)
                std::cout << "  [efficiency] " << effSettle.halfSteps << " pass(es) re-solved at the half step"
                             " (the full step's Newton did not converge)\n";
            if (effNeg.stages > 0 && verbosity >= 1)
                std::cout << "  [efficiency] " << effNeg.stages << " tray(s) had a negative trace vapour (worst: "
                          << thermo.comp(effNeg.comp).name() << ", stage " << effNeg.stage + 1 << ", "
                          << std::scientific << std::setprecision(3) << effNeg.worst << std::defaultfloat
                          << "); the efficiency and the hydraulics read it as zero\n";
            if (verbosity >= 1)
            {
                double tsum = 0.0;
                for (double t : effPassSeconds) tsum += t;
                std::cout << "  [efficiency] " << effSpec.modelName << " tray efficiency computed in "
                          << effSettle.passes << " pass(es) of the full MESH (" << std::fixed
                          << std::setprecision(2) << tsum << " s after pass 1); fixed-point residual max |f(u) - E| = "
                          << std::scientific << std::setprecision(3) << effSettle.dE
                          << ", last contraction " << std::setprecision(4) << effSettle.ratio
                          << std::defaultfloat << "\n";
            }
        }
        else if (effSpec.computed && verbosity >= 1)
            std::cout << "  [efficiency] the column at E = 1 did NOT converge: the tray efficiencies were not"
                         " computed (E_MV = 1 is published, it is not the column's efficiency)\n";
        announceTrialRefusals();
        for (std::size_t j = 0; j < N; ++j) unpackF(resF.x, j, x[j], T[j], V[j], L[j]);
        //  THE PHASE POLICY ON THE FULLMESH (C566 S13a, DESIGN 2.1 and 2.6).  The loop continues on the
        //  padded fullMESH with what is left of the column's budget (at least one set change): from the
        //  base fullMESH just solved (its end, converged or not, is the round's state), or -- a padded
        //  hand-off -- from the seed's set and state.  It replaced the fullMESH's own two-liquid solve,
        //  which ran once from a converged one-liquid fullMESH, with its private threshold, its twenty
        //  re-seeding rounds and the reboiler refusal it caught.  The verdict is the fullMESH's.
        bool fullPolicyReported = false;
        if (twoLiq)
        {
            sVector wb = resF.x;
            bool conv = resF.converged;
            const auto resFull = [&](const sVector& w, const SplitCtx& c)
            { fullResidualEvals.fetch_add(1, std::memory_order_relaxed); return residualFwith(w, &c); };
            const long evBase = fullResidualEvals.load();
            bool ran = false;
            phaseOutcome = columnPhasePolicy::Outcome();
            phasePolicyRan = false;
            try
            {
                ran = handPadded
                    ? runPhasePolicy("fullMESH", "fullMESH", mv, optsF, residualF, resFull, resF, wb, conv,
                                     &phaseHandOff.set, &u2Hand, &explicitHand)
                    : runPhasePolicy("fullMESH", "fullMESH", mv, optsF, residualF, resFull, resF, wb, conv,
                                     nullptr, nullptr, nullptr, evBase);
            }
            catch (const std::exception& e)
            {
                if (phasePolicyRan && phaseOutcome.end == columnPhasePolicy::End::structuralSplit) throw;
                //  a padded system that could not be evaluated at its start: the last committed state stands
                restoreCommittedSplitSet();
                ran = false;  conv = false;
                resF.converged = false;  res.converged = false;
                const std::string note = std::string("the two-liquid solve stopped: ") + e.what();
                std::cout << "  [two liquids] " << note << "\n";
                AdvisoryLog::instance().add("solver", "warning", "distillationColumn",
                                            "column '" + dict->name() + "' (fullMESH, two liquids): " + note);
                fullPolicyReported = true;
            }
            if (ran)
            {
                resF.x = wb;
                resF.iterations += splitIters;
                res.iterations += splitIters;
                resF.converged = conv;
                resF.residual = splitFinalResidual;
                if (!conv) { res.converged = false;  resF.stopReason.clear();  fullPolicyReported = true; }
                for (std::size_t j = 0; j < N; ++j) unpackF(resF.x, j, x[j], T[j], V[j], L[j]);
            }
        }
        if (reactive)
        {
            if (kinetic)
                for (std::size_t k = 0; k < nRx; ++k)
                {
                    const std::size_t jr = rxStages[k];
                    xiFinal[k] = rateAt(x[jr], T[jr], thermo.activity().gamma(T[jr], x[jr]))
                                 * mCatPerStage * mCatScale / 1000.0;
                }
            else
            for (std::size_t k = 0; k < nRx; ++k) xiFinal[k] = resF.x[iXi + k];
            scalar xs2 = 0.0; for (auto v : xiFinal) xs2 += v;
            if (specBoil) D = resF.x[iD];
            Bf = specBoil ? Bspec : (totFeed + sumNuAll*xs2 - D - totDrawF);
        }
        else if (specBoil) { D = resF.x[iD]; Bf = Bspec; }
        if (specBoil) R = L[0] / D;
        if (decant) R = resF.x[iDecF];
        bannerFull = true;  bannerIters = resF.iterations;  bannerResid = resF.residual;
        if (lnQClosed && resF.converged)
            lnQAudit(residualF, residualFSmooth, lnQJacobianF, resF.x, iXi, mv, "full MESH");
        if (cmoSeedFailed) { res.converged = resF.converged; res.residual = resF.residual; }
        else if (!resF.converged) res.converged = false;
        //  A STALLED full MESH (NDOptions::stallWindow) fails by NAME: the stage
        //  and the kind of equation holding the largest residual at the best
        //  iterate, and the remedy.  Announced; it moves no number.
        if (!resF.converged && resF.stopReason.find("STALLED") != std::string::npos)
        {
            try
            {
                const sVector Fb = residualF(resF.x);
                std::size_t k = 0;
                for (std::size_t i = 0; i < Fb.size(); ++i)
                    if (std::abs(Fb[i]) > std::abs(Fb[k])) k = i;
                std::string where;
                if (k >= N * mv) where = "the specification row (the distillate or reaction unknown)";
                else
                {
                    const std::size_t js = k / mv, r = k % mv;
                    where = "stage " + std::to_string(js + 1) + " (1 = top), "
                          + (r + 1 < n ? "the material balance of component " + std::to_string(r)
                             : r == n - 1 ? "the summation Sum(y) - 1"
                             : r == n ? "the total material balance" : "the energy balance");
                }
                const std::string msg = "column '" + dict->name() + "' (fullMESH): STALLED, stopped early instead of"
                    " running to the iteration limit (" + resF.stopReason.substr(0, resF.stopReason.find('\n'))
                    + ").  The largest residual (" + sciStr(std::abs(Fb[k])) + ") is on " + where
                    + ".  Remedy: give the CMO phase a seed that converges (`seed thermodynamic;` or a declared"
                      " profile), or relax the specification (a distillate rate near the light key fed, or a very"
                      " high reflux, leaves the rows nearly dependent).";
                AdvisoryLog::instance().add("solver", "warning", "distillationColumn", msg);
                std::cerr << "  [solver] " << msg << "\n";
            }
            catch (const std::exception&) {}
        }
        if (fullPolicyReported) {}       // the phase policy gave the verdict by name (S13a)
        else if (!resF.converged && twoLiq && !splitFailNote.empty())
        {
            //  the system that failed is the padded one: its own account, never the one-liquid diagnosis
            std::cerr << "  [diagnosis] " << splitFailNote << "\n";
            AdvisoryLog::instance().add("solver", "warning", "distillationColumn", splitFailNote);
        }
        else if (!resF.converged)
            diagnoseFailure(residualF, resF, true, specBoil, cmoSeedFailed);
        if (resF.stalledSteps > 0 && verbosity >= 2)
            std::cerr << "  [solver] full-MESH: " << resF.stalledSteps
                      << " floor-damped line-search step(s) were taken"
                         " (announced; NDOptions::maxStalledSteps)\n";
        if (verbosity >= 2)
        {
            const std::string once = resF.auditReused
                ? " (measured on this column's first full-MESH solve of the run; the audit is taken"
                  " once per unit per run)" : " on the first iteration";
            if (murphreeChainFOn)
            {
                std::cout << "  [solver] full-MESH Jacobian of the Murphree column by the CHAIN RULE (C603 S3:"
                             " dF/du = H_u + H_y M Y*_u, the Murphree map M in closed form, the three factors"
                             " by coloured central differences): " << murphreeSweepsF[0].load()
                          << " K sweeps and " << murphreeSweepsF[1].load() << " residual passes in all";
                if (std::isfinite(resF.analyticMismatch))
                    std::cout << "; largest departure from the dense finite-difference Jacobian"
                              << (resF.auditReused ? " (this unit's first audit)" : " on the first iteration")
                              << " = " << std::scientific << std::setprecision(2) << resF.analyticMismatch
                              << std::defaultfloat << " (relative to the row's largest entry)";
                std::cout << "; " << resF.jacobianEvals << " residual evaluations in the last Newton\n";
            }
            if (murphreeMesh && resF.converged && resF.x.size() == N * mv)
            {
                //  C603 S3: the smallest tray-vapour fraction of the answer, y = M(y*) -- printed,
                //  never clamped.  With E > 1 the map's (1 - E) < 0 can carry a trace component
                //  below zero; the vapour's ideal-gas enthalpy prices y_i <= 0 at zero
                //  (ThermoPackage.cpp:1912), so a negative entry here is a kink the energy rows sit on.
                std::vector<sVector> ysol(N);
                for (std::size_t k = 0; k < N; ++k) ysol[k] = columnResidual::stageVapourStarFull(fullEv, resF.x, k);
                columnMurphree::applyMap(ysol, EmvStage, murphreeTopIsDevice ? 1 : 0);
                scalar ymin = std::numeric_limits<scalar>::infinity();
                std::size_t jmin = 0, imin = 0;
                for (std::size_t k = 0; k < N; ++k)
                    for (std::size_t i = 0; i < ysol[k].size(); ++i)
                        if (ysol[k][i] < ymin) { ymin = ysol[k][i]; jmin = k; imin = i; }
                std::cout << "  [solver] Murphree trays: smallest vapour fraction of the answer y = "
                          << std::scientific << std::setprecision(3) << ymin << std::defaultfloat
                          << " (" << thermo.comp(imin).name() << ", stage " << jmin + 1
                          << "; printed, not clamped)\n";
            }
            else if (!fullBlockTri)
                std::cout << "  [solver] full-MESH Jacobian by DENSE finite differences ("
                          << (refluxShare ? "reflux shares: every receiving stage reads stage 1's vapour"
                              : murphreeMesh ? "a Murphree efficiency couples every tray below"
                              : (reactive || kinetic) ? "the reaction's extents reach the bottoms row"
                              : decant ? "the decanter's unknowns ride beyond the stage blocks"
                              : "the distillate is an unknown beyond the stage blocks")
                          << "): " << resF.jacobianEvals << " residual evaluations in the last Newton\n";
            else if (resF.structureFallback)
                std::cout << "  [solver] full-MESH: the block-tridiagonal structure is FALSE for this column"
                          << once << ": max |J| outside the bands = " << std::scientific << std::setprecision(2)
                          << resF.offBandMax << std::defaultfloat << "; Jacobians built DENSE ("
                          << resF.jacobianEvals << " residual evaluations in the last Newton)\n";
            else if (std::isfinite(resF.offBandMax))
                std::cout << "  [solver] full-MESH: block-tridiagonal structure VERIFIED" << once
                          << ": max |J| outside the bands = " << std::scientific << std::setprecision(2)
                          << resF.offBandMax << std::defaultfloat << "; Jacobians built with 3-color finite"
                             " differences, the linear solve kept dense (" << resF.jacobianEvals
                          << " residual evaluations in the last Newton)\n";
        }
        if (verbosity >= 2)
            std::cout << "  [solver] full-MESH work in this solve: " << fullResidualEvals.load()
                      << " residual evaluations of the " << mU << "-unknown system, "
                      << fullJacobianEvals << " of them in Jacobians (" << fullNewtonIters
                      << " Newton iterations in " << fullNewtons << " Newton solve(s)"
                      << (twoLiq ? "; the two-liquid polish's evaluations are in the first number only" : "") << ")\n";
        if (verbosity >= 2)
            std::cerr << "  full-MESH (Naphtali-Sandholm): "
                      << (resF.converged ? "converged" : "NOT converged")
                      << " in " << resF.iterations << " iters, ||F|| = " << resF.residual
                      << (!resF.converged && resF.residual <= 1.0e-8
                              ? "  (the residual itself is below tolerance: the state was REFUSED by a check after the"
                                " Newton -- stage stability or admissibility, named above -- not for want of iterations)"
                              : "")
                      << "  (V,L now energy-consistent, not CMO)\n";
        //  THE ANALYTIC VIEW (C587 S-B2, PROVISIONAL): the sensitivities of
        //  the products and the duties to the feeds and to the column's
        //  specification pair, at this solved regime.  OFF unless asked twice
        //  -- verbosity >= 3 AND the environment variable
        //  CHOUPO_ANALYTIC_SENSITIVITIES, the flash's own switch (S-B1) --
        //  because tutorials at verbosity 3 pin their log.  It reads the
        //  converged state and writes nothing back: no number of the solve
        //  moves.
        //  THE VIEW THE RECYCLE LOOP READS (C587 S-C1, PROVISIONAL): kept on
        //  the unit ONLY while the flowsheet records for its chain-product
        //  tear Jacobian (`recycleJacobian chain;`); nothing is printed.
        chainView_.reset();
        if (analytic::chainRecording())
        {
            std::string why;
            std::vector<std::string> outs;
            if (dict->found("outputs")) outs = dict->lookupWordList("outputs");
            if (!analytic::ColumnAnalytic::describes(fullEv, resF.converged, twoLiq, why))
                chainView_ = analytic::unavailableChainView(why);
            else if (outs.size() != 2)
                chainView_ = analytic::unavailableChainView(
                    "the column has draws beyond the distillate and the bottoms");
            else
            {
                analytic::ColumnAnalytic view(fullEv, feedRecords, resF.x,
                                              fullBlockTri && !resF.structureFallback);
                const auto s = analytic::sensitivities(view);
                const std::size_t nS = view.rows().size();
                const std::size_t n = fullEv.ev.n;
                const auto ports = view.inlets();
                std::vector<std::string> inNames;
                std::vector<std::vector<long>> inCols;
                std::string bad;
                for (std::size_t k = 0; k < ports.size() && bad.empty(); ++k)
                {
                    if (!ports[k].sensitivitiesAvailable)
                    { bad = "feed '" + feedRecords[k].name + "': " + ports[k].whyNot; break; }
                    inNames.push_back(feedRecords[k].name);
                    std::vector<long> c;
                    for (std::size_t w = 0; w < n + 2; ++w)
                        c.push_back(static_cast<long>(ports[k].first - nS + w));
                    inCols.push_back(c);
                }
                if (!bad.empty()) chainView_ = analytic::unavailableChainView(bad);
                else
                    chainView_ = analytic::makeChainView(s, view.regime(), n,
                        {outs[0], outs[1]}, {0, n + 2}, inNames, inCols,
                        view.outletDerivative(), s.residualEvals);
            }
        }
        //  THE DESIGN VIEW (C587 S-B4a, `method columnRelaxation;`): kept as a VALUE only while
        //  the outer driver records it (analytic::designRecording, off by default); nothing is
        //  printed and no number of the solve moves.
        if (analytic::designRecording())
        {
            auto rec = std::make_shared<analytic::DesignRecord>();
            std::string why;
            if (!analytic::ColumnAnalytic::describes(fullEv, resF.converged, twoLiq, why))
                rec->why = why;
            else
            {
                analytic::ColumnAnalytic view(fullEv, feedRecords, resF.x,
                                              fullBlockTri && !resF.structureFallback);
                rec->s = analytic::sensitivities(view);
                rec->regime = view.regime();
                rec->outletNames = view.outletNames();
                rec->nComp = fullEv.ev.n;
                for (std::size_t i = 0; i < fullEv.ev.n; ++i)
                    rec->components.push_back(fullEv.lay.compName(i));
                rec->available = (rec->s.status == analytic::Status::ok);
                if (!rec->available) rec->why = "the view's sensitivities: " + rec->s.message;
            }
            analytic::recordDesign(dict->name(), rec);
        }
        if (verbosity >= 3 && std::getenv("CHOUPO_ANALYTIC_SENSITIVITIES"))
        {
            std::string why;
            if (analytic::ColumnAnalytic::describes(fullEv, resF.converged, twoLiq, why))
            {
                analytic::ColumnAnalytic view(fullEv, feedRecords, resF.x,
                                              fullBlockTri && !resF.structureFallback);
                analytic::printSensitivities(std::cout, view,
                                             analytic::sensitivities(view));
            }
            else
                std::cout << "\nAnalytic view (PROVISIONAL, C587): not available: "
                          << why << "\n";
        }
    }
    else if (!res.converged && !twoLiq)
        diagnoseFailure(residual, res, false, false, false);
    else if (twoLiq)
        seedPhasePolicy(false);
    // ========================================================================

    // Distillate: x_D = y_1 = K_1·x_1, normalised -- the condensate of stage
    // 1's vapour under a total condenser, the vapour product of a partial one.
    //  THE SEARCH IS OVER.  Everything from here re-prices the stages at the
    //  CONVERGED profile, so its advisories are about the answer and are
    //  reported in full.  The reset must sit BELOW the full-MESH refinement
    //  above -- placed between the two Newtons it left the second one's ~96
    //  discarded states marked `accepted`, which is the defect wearing the
    //  fix's clothes.
    walk.close();

    //  C566 S16: the publication (the vapour each stage sends up, the profile, the products, the KPIs,
    //  the duties and their closures, the per-tray chemistry, the hydraulics) lives in ColumnPublish.cpp.
    const columnPublish::In pubIn{
        n, N, NF, nDraws, nRx,
        Pstage, R, D, Bf, EmvMesh, EmvStage, kaTmin, kaTmax, mCatPerStage, bannerResid, splitIsoMax, splitLeverMax, splitBetaMin, splitBetaMax,
        murphreeMesh, partialCond, decant, fullMeshWord, reactive, kinetic, adsorption, kineticExpr, splitRan, bannerFull, evidenceFrozen,
        bannerIters, retryHistoryMark, splitIters,
        condenser, kaForm,
        nu, T, xiFinal,
        x, zfeed,
        V, L, Ffeed, Udraw, Wdraw,
        splitIn, splitCtx, feedRecords, extentOf, rxStages, feedQualityPublished,
        decSpec, decSeed, hs, operDict,
        applyMurphree, lnKaAt, rateAt, decanterReflux,
        res.converged, res.iterations, res.residual, murphreeJacobianRan, spec.hasPressureProfile, ev.exchange, refluxShare};
    const int published = publishSimultaneous(dict, thermo, verbosity, pubIn);
    //  C734 S3: the computed efficiency's profile columns and KPIs (design 2.2).  E_MV is the
    //  value the published rows were solved at; E_OG, Pe, F_active and sigma are the kernel's on
    //  the published profile (the last pass), whose E_MV differs from it by the fixed-point
    //  residual, printed and published (< 1e-8).
    if (effRan)
    {
        const std::size_t jTopE = murphreeTopIsDevice ? 1 : 0;
        auto& cols = profile_.columns;
        cols["E_MV"].assign(N, 1.0);
        cols["E_OG"].assign(N, 1.0);
        cols["Pe"].assign(N, 0.0);
        cols["F_active"].assign(N, 0.0);
        cols["sigma_efficiency"].assign(N, 0.0);
        if (effSpec.pseudoBinary) cols["m_pseudoBinary"].assign(N, 0.0);
        //  C734 S6 / C737: the DRY point quantities (they do not depend on pooling, eddy diffusion or
        //  entrainment) and N_tG under BOTH readings of the AIChE liquid term 104.6 q/l: per WEIR
        //  LENGTH (the engine since C735, TrayEfficiency.cpp pointAIChE; Perry 13-77, Klemola & Ilme
        //  p. 4581) and per flow PATH Z (Treybal 6.61 as printed).  AIChE only; the per-path columns
        //  are a printed comparison, never read back by the solve.
        const bool aicheDry = effSpec.model == TrayEfficiency::Model::AIChE;
        if (aicheDry)
        {
            cols["N_tG"].assign(N, 0.0);  cols["N_tL"].assign(N, 0.0);  cols["N_tOG"].assign(N, 0.0);
            cols["N_tG_perPath"].assign(N, 0.0);  cols["N_tOG_perPath"].assign(N, 0.0);
            cols["E_OG_perPath"].assign(N, 0.0);
        }
        scalar sNG = 0.0, sNL = 0.0, sNOG = 0.0, sEOG = 0.0, sNGp = 0.0, sNOGp = 0.0, sEOGp = 0.0;
        scalar sum = 0.0, lo = 1.0e300, hi = -1.0e300;
        for (std::size_t j = jTopE; j + 1 < N; ++j)
        {
            cols["E_MV"][j] = EmvStage[j];
            cols["E_OG"][j] = effRes[j].EOG;
            cols["Pe"][j] = effRes[j].Pe;
            cols["F_active"][j] = effRes[j].Fa;
            cols["sigma_efficiency"][j] = effSigma[j];
            if (effSpec.pseudoBinary) cols["m_pseudoBinary"][j] = effRes[j].m;
            if (aicheDry)
            {
                const auto& r = effRes[j];  const auto& g = effSpec.tg;
                const scalar qPass = r.hL * g.flowWidth * g.flowPath / r.thetaL;   // liquid rate of one pass
                const scalar lead = 0.776 + 4.57 * g.weirHeight - 0.238 * r.Fa;
                const scalar sqrtSc = (lead + 104.6 * qPass / g.weirLength) / r.NG;   // engine reading: q / weir length
                const scalar NGp = (lead + 104.6 * qPass / g.flowPath) / sqrtSc;      // Treybal 6.61 as printed: q / Z
                const scalar lambdaNL = 1.0 / r.NOG - 1.0 / r.NG;            // lambda / N_tL
                const scalar NOGp = 1.0 / (1.0 / NGp + lambdaNL);
                cols["N_tG"][j] = r.NG;  cols["N_tL"][j] = r.NL;  cols["N_tOG"][j] = r.NOG;
                cols["N_tG_perPath"][j] = NGp;  cols["N_tOG_perPath"][j] = NOGp;
                cols["E_OG_perPath"][j] = 1.0 - std::exp(-NOGp);
                sNG += r.NG;  sNL += r.NL;  sNOG += r.NOG;  sEOG += r.EOG;
                sNGp += NGp;  sNOGp += NOGp;  sEOGp += 1.0 - std::exp(-NOGp);
            }
            sum += EmvStage[j];  lo = std::min(lo, EmvStage[j]);  hi = std::max(hi, EmvStage[j]);
        }
        const scalar nt = static_cast<scalar>(N - 1 - jTopE);
        kpis_["E_MV_mean"] = sum / nt;
        kpis_["E_MV_min"]  = lo;
        kpis_["E_MV_max"]  = hi;
        if (aicheDry)
        {
            kpis_["N_tG_mean"] = sNG / nt;   kpis_["N_tL_mean"] = sNL / nt;
            kpis_["N_tOG_mean"] = sNOG / nt; kpis_["E_OG_mean"] = sEOG / nt;
            kpis_["N_tG_perPath_mean"] = sNGp / nt;  kpis_["N_tOG_perPath_mean"] = sNOGp / nt;
            kpis_["E_OG_perPath_mean"] = sEOGp / nt;
        }
        kpis_["efficiencyPasses"] = static_cast<scalar>(effSettle.passes);
        kpis_["efficiencyContraction"] = effSettle.ratio;
        kpis_["efficiencyFixedPointResidual"] = effSettle.dE;
        kpis_["efficiencyRelaxedFromPass"] = static_cast<scalar>(effSettle.relaxedFrom);
        kpis_["negativeTraceVapourTrays"] = static_cast<scalar>(effNeg.stages);
        if (verbosity >= 1)
        {
            std::ostringstream o;
            o << "\n  Computed tray efficiency (" << effSpec.modelName << ", the full MESH's leaving"
                 " flows V_j, L_j):\n    stage      E_MV      E_OG        Pe   F_active\n";
            for (std::size_t j = jTopE; j + 1 < N; ++j)
                o << "    " << std::setw(4) << j + 1 << std::fixed << std::setprecision(5)
                  << std::setw(10) << EmvStage[j] << std::setw(10) << effRes[j].EOG
                  << std::setprecision(3) << std::setw(10) << effRes[j].Pe
                  << std::setw(11) << effRes[j].Fa << "\n";
            o << effSpec.note;
            if (aicheDry)
            {
                o << "\n  Dry point quantities (no pooling, eddy diffusion or entrainment), AIChE; N_tG twice: per WEIR LENGTH"
                     " (the engine, q/l_w, Perry 13-77, Klemola p. 4581) and per flow PATH (Treybal 6.61 as printed, q/Z):\n"
                     "    stage      N_tG   N_tG/path      N_tL     N_tOG  N_tOG/path\n";
                for (std::size_t j = jTopE; j + 1 < N; ++j)
                    o << "    " << std::setw(4) << j + 1 << std::fixed << std::setprecision(4)
                      << std::setw(10) << cols["N_tG"][j] << std::setw(13) << cols["N_tG_perPath"][j]
                      << std::setw(10) << cols["N_tL"][j] << std::setw(10) << cols["N_tOG"][j]
                      << std::setw(13) << cols["N_tOG_perPath"][j] << "\n";
                o << "    mean" << std::setw(10) << sNG / nt << std::setw(13) << sNGp / nt << std::setw(10) << sNL / nt
                  << std::setw(10) << sNOG / nt << std::setw(13) << sNOGp / nt << "   E_OG mean " << sEOG / nt
                  << " (per weir length), " << sEOGp / nt << " (per path)\n";
            }
            if (effSpec.pseudoBinary)
            {
                o << "\n  Pseudo-binary of the keys " << thermo.comp(effSpec.lk).name() << " / "
                  << thermo.comp(effSpec.hk).name() << " (Klemola & Ilme 1996 p. 4580; Y = y_LK/(y_LK + y_HK)),"
                     " local slope m = dY*/dX at the tray's own non-key liquid:\n    stage         m\n";
                for (std::size_t j = jTopE; j + 1 < N; ++j)
                    o << "    " << std::setw(4) << j + 1 << std::fixed << std::setprecision(5)
                      << std::setw(10) << effRes[j].m << "\n";
            }
            o << "    pass    max|dE_MV|  stage       rho\n" << std::scientific << std::setprecision(3);
            for (const auto& h : effSettle.history)
            {
                o << "    " << std::setw(4) << h.pass << std::setw(14) << h.dE << std::setw(7) << h.jStar + 1;
                if (h.ratio >= 0.0) o << std::setw(12) << h.ratio;
                else              o << std::setw(12) << "-";
                o << (h.relaxed ? "  Wegstein" : "") << (h.halfStep ? "  half step" : "") << "\n";
            }
            o << std::defaultfloat;
            std::cout << o.str();
        }
    }
    //  C587 S-B3a2: the active stage count N - sum_k k c_k (k 0-based from stage 1, reboiler
    //  included; Kraemer et al. 2009 eq. 12), published ONLY when reflux shares are declared,
    //  so no ordinary column's KPI set moves.
    if (refluxShare)
    {
        scalar kMean = 0.0;
        for (std::size_t j = 0; j < N; ++j) kMean += static_cast<scalar>(j) * (*refluxShare)[j];
        kpis_["nStagesActive"] = static_cast<scalar>(N) - kMean;
    }
    return published;
}


//  WHAT THE UNIT ACCEPTS (DEV.md 4c C188 item 5, slice D): the unit models
//  whatever component it is handed, in any phase, as its sentence says; it
//  has no component-subset rule, so the sentence is the whole contract.
UnitAcceptance DistillationColumn::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    a.models.sentence =
        "every component of every feed, equilibrated stage by stage on the "
        "package's K-values under constant molar overflow (a nonvolatile, K "
        "= 0, goes to the bottoms); the stage energy balance is NOT solved "
        "by the CMO method (the full MESH route solves it), and a Murphree "
        "efficiency only where declared (`model rateBased;`: a binary packed bed, at total reflux or with one feed and two products, as non-equilibrium segments)";
    return a;
}





// ===========================================================================
//   THE STAGE LIQUID IS TESTED AFTER THE MODEL CONVERGES (C538 slice A).
//   Defined here, at the end of the file, so that no line a lesson cites by
//   file:line moves.  One wrapper for every model: the profile each model
//   publishes is what is tested (ColumnLiquidStability.H).
// ===========================================================================
} // namespace Choupo (reopened below)
#include "unitOperations/distillation/ColumnLiquidStability.H"
namespace Choupo {

//  The decanter's Spec, read in ONE way by every site of this file: the package the
//  flowsheet handed over for `condenser { thermo <variant>; }` (UnitOperation::companion)
//  goes into the Spec, and ColumnDecanter picks it from there.
columnDecanter::Spec DistillationColumn::readDecanter(const DictPtr& operDict, const std::string& unit,
                                                      const ThermoPackage& thermo) const
{
    const Companion* own = companion("condenser");
    return columnDecanter::read(operDict->subDict("condenser"), unit, thermo,
                                own ? own->package : nullptr, own ? own->variant : std::string());
}

int DistillationColumn::solve(const DictPtr& dict,
                              const ThermoPackage& thermo,
                              int verbosity)
{
    int rc = 0;
    phaseVerdict_.clear();           // C566 S12: the policy that accepts this solve sets it
    stagePressure_.clear();          // C765: the rigorous body sets it
    parts_ = ColumnParts{};          // C589: streams are re-published by the path that solves
    {
        auto od0 = dict->subDict("operation");
        const bool dec = od0->found("condenser")
            && readCondenserType(od0, dict->name(), 0) == CondenserType::decanter;
        if (!dec)
            rc = solveModel(dict, thermo, verbosity);
        else
        {
            //  THE DECANTER FIXES THE REFLUX (C538 B4): R = w_chosen / w_other of the
            //  condensate's lever rule.  Since B4b R and the two layers are unknowns of the
            //  column's own Newton (ColumnDecanter.H), so there is ONE solve, no outer loop.
            decanterOneLiquid_ = false;
            rc = solveModel(dict, thermo, verbosity);
            const columnDecanter::Spec sp0 = readDecanter(od0, dict->name(), thermo);
            if (rc == 0 && verbosity >= 1 && sp0.mixedReflux())
                std::cout << "  [decanter] the reflux ratio R = " << std::setprecision(10) << decanterR_
                          << (sp0.mode == columnDecanter::Spec::SplitMode::product
                              ? " is DECLARED (`refluxRatio`); the share of the " + sp0.other()
                                + " layer returned is the RESULT of the decanter rows inside the column's Newton.\n"
                              : " is a RESULT of the decanter rows inside the column's Newton (iso-activity of"
                                " the layers, lever rule, the declared share of the " + sp0.other()
                                + " layer returned).\n");
            else if (rc == 0 && verbosity >= 1)
                std::cout << "  [decanter] the reflux ratio R = " << std::setprecision(10) << decanterR_
                          << " is a RESULT of the decanter rows inside the column's Newton"
                             " (iso-activity of the layers, lever rule, whole-layer reflux).\n";
        }
    }
    if (rc != 0) return rc;
    {
        //  THE PARTS' GRAPH, one for every model path: what the condenser
        //  variant implies.  The streams (if this path published any) stay.
        auto pd = dict->subDict("operation");
        const CondenserType ct = pd->found("condenser")
            ? readCondenserType(pd, dict->name(), 0) : CondenserType::total;
        ColumnParts g = ColumnParts::graph(ct == CondenserType::partial ? "partial"
            : ct == CondenserType::decanter ? "decanter" : "total",
            parts_.atTotalReflux);
        g.atTotalReflux = parts_.atTotalReflux;
        for (auto& p : parts_.parts) g.parts.push_back(std::move(p));   // C1016: the stage exchangers, if any
        g.reboilerEnvelope_kW = parts_.reboilerEnvelope_kW;
        g.streams = std::move(parts_.streams);
        g.returnHeater = parts_.returnHeater;
        parts_ = std::move(g);
    }
    auto operDict = dict->subDict("operation");
    scalar P = 0.0;
    if (operDict->found("P")) P = operDict->lookupScalar("P", Dims::pressure);
    else if (dict->found("feed")) P = dict->subDict("feed")->lookupScalar("P", Dims::pressure);
    //  C765: the stage liquids at their own pressures -- the rigorous body's Pstage when it ran
    //  (stagePressure_), the one P of the other paths otherwise -- in bar, one per profile stage.
    std::vector<scalar> PbarStage;
    {
        const auto itT = profile_.columns.find("T");
        const std::size_t Np = (itT == profile_.columns.end()) ? 0 : itT->second.size();
        if (stagePressure_.size() == Np && Np > 0)
            for (auto p : stagePressure_) PbarStage.push_back(p / 1.0e5);
        else
            PbarStage.assign(Np, P / 1.0e5);
    }
    //  The stage liquids first (the message that names the stage), then the overhead
    //  condensate of a total condenser (the message that names the decanter).
    //  The phase policy's last verdict on an accepted state IS the published one: the check prints it
    //  and does not re-derive it (C566 S12).
    if (columnLiquidStability::check(dict->name(), thermo, PbarStage, profile_, kpis_,
                                     phaseVerdict_.empty() ? nullptr : &phaseVerdict_) != 0)
        return 1;
    //  C550 S2c, COLUMN HALF: the opt-in certificate of the published stage liquids (information only).
    if (operDict->lookupWordOrDefault("certifyLiquids", "no") == "yes")
        columnLiquidStability::certifyStages(dict->name(), thermo, PbarStage, profile_, kpis_, verbosity);
    if (!produced_.empty() && readCondenserType(operDict, dict->name(), 0) == CondenserType::decanter
        && columnDecanter::checkDistillate(dict->name(), thermo,
               readDecanter(operDict, dict->name(), thermo),   // the Spec the solve read
               P / 1.0e5, produced_[0].T, produced_[0].z, verbosity) != 0)
        return 1;
    if (readCondenserType(operDict, dict->name(), 0) == CondenserType::total
        && !produced_.empty() && profile_.xAxis == "stage")
    {
        //  The condensate of a total condenser is y_1 at the distillate's bubble point.
        const std::size_t nn = thermo.n();
        sVector xc(nn, 0.0);
        bool ok = true;
        scalar sc = 0.0;
        for (std::size_t i = 0; i < nn && ok; ++i)
        {
            const auto it = profile_.columns.find("y_" + thermo.comp(i).name());
            if (it == profile_.columns.end() || it->second.empty()) ok = false;
            else { xc[i] = std::max<scalar>(it->second[0], 0.0); sc += xc[i]; }
        }
        if (ok && sc > 0.0 && produced_[0].T > 0.0)
        {
            for (auto& v : xc) v /= sc;
            if (columnLiquidStability::checkCondensate(dict->name(), thermo, P / 1.0e5,
                                                       produced_[0].T, xc) != 0)
                return 1;
        }
    }
    return 0;
}

} // namespace Choupo
