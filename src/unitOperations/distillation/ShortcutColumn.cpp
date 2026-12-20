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

#include "ShortcutColumn.H"
#include "core/ProblemDivergence.H"
#include "unitOperations/saturation/BubblePoint.H"
#include "unitOperations/saturation/DewPoint.H"
#include "unitOperations/flash/StreamEquilibrium.H"

#include <cmath>
#include <iomanip>
#include <iostream>
#include <stdexcept>

namespace Choupo {

int ShortcutColumn::solve(const DictPtr& dict,
                          const ThermoPackage& thermo,
                          int verbosity)
{
    //  A DECLARED APPROXIMATION, recorded -- not refused.
    //
    //  FUG is what the author asked for, so nothing here is a substitution:
    //  the problem posed and the problem solved are the same problem.  But a
    //  reader six months later cannot tell from a stream table that the column
    //  was a shortcut, and FUG's own assumptions -- constant relative
    //  volatility evaluated at ONE reference state, and therefore no azeotrope
    //  representable at all -- may be exactly what the process turns on.  So it
    //  rides the result beside the answer it produced.
    //
    //  This is the second of the two kinds in core/ProblemDivergence.H, and the
    //  reason that class carries a `kind` field rather than being a refusal
    //  list: an approximation the author chose and an approximation the engine
    //  imposed are both divergences from the rigorous problem, and a reader
    //  needs to see both -- but only one of them is anybody's mistake.
    ProblemDivergence::instance().add("declaredApproximation",
        //  The augmented dict STRIPS the `name` entry and carries the unit
        //  name as the dictionary's own name -- a locus read from
        //  lookupWordOrDefault("name") silently reports the type instead, and
        //  in a flowsheet with three shortcut columns that names none of them.
        "unit " + (dict->name().empty() ? std::string("shortcutColumn")
                                        : dict->name()),
        "distillation separation",
        "Fenske-Underwood-Gilliland shortcut (constant relative volatility at"
        " the feed bubble point; no azeotrope representable)",
        "the case declares `type shortcutColumn;`");

    // ---- Feed ----------------------------------------------------------
    auto feed = dict->subDict("feed");
    auto comp = dict->subDict("composition");
    const scalar F  = feed->lookupScalar("F", Dims::molarFlow);
    const scalar Tf = feed->lookupScalar("T", Dims::temperature);
    const scalar P  = feed->lookupScalar("P", Dims::pressure);

    const std::size_t n = thermo.n();
    sVector z(n, 0.0);
    {
        scalar s = 0.0;
        for (const auto& k : comp->keys()) z[thermo.indexOf(k)] = comp->lookupScalar(k);
        for (auto v : z) s += v;
        if (s > 0.0) for (auto& v : z) v /= s;
    }
    //  The feed's thermal state sets q, and q sets R_min.  An UNPINNED
    //  authored feed means its own equilibrium (R-E2), single phase
    //  included: the carried default 0 made a vapour feed q = 1 (DEV.md
    //  C33/C34).  A produced feed keeps its producer's answer.
    //  A two-phase feed keeps its SPLIT: the same resolved state gives q here
    //  and the feed enthalpy of the reboiler balance below.
    auto feedState = flashState::resolveStreamThermalState(
        feed, Tf, P, z, thermo, "shortcutColumn feed", "model");
    if (!feedState.split)
        feedState.vf = flashState::resolvedInletVaporFraction(
            feed, Tf, P, z, thermo, "shortcutColumn feed");
    const scalar vf = feedState.vf;

    // ---- Operation -----------------------------------------------------
    auto oper = dict->subDict("operation");
    const std::size_t iLK = thermo.indexOf(oper->lookupWord("lightKey"));
    const std::size_t iHK = thermo.indexOf(oper->lookupWord("heavyKey"));
    const scalar rLK = oper->lookupScalar("recoveryLK");   // LK fraction to distillate
    const scalar rHK = oper->lookupScalar("recoveryHK");   // HK fraction to distillate
    if (rLK <= 0.0 || rLK >= 1.0 || rHK <= 0.0 || rHK >= 1.0)
        throw std::runtime_error("ShortcutColumn: recoveryLK / recoveryHK must be in (0,1)");

    // ---- Relative volatilities at the feed bubble point -----------------
    //  THE WHOLE METHOD RESTS ON ONE THERMODYNAMIC EVALUATION.  Every alpha,
    //  and therefore N_min, theta, R_min, N and the feed stage, is computed at
    //  the FEED BUBBLE POINT and nowhere else.  This line used to read
    //
    //      const scalar Tref = bub.converged ? bub.T : Tf;
    //
    //  -- so a bubble point that failed to converge fell back on the feed's
    //  DECLARED temperature, silently, at exit 0, and the column answered a
    //  different question with a plausible number.  Nobody authorised that
    //  substitution, and the contract for an unauthorised one is refusal with
    //  the remedies named (docs/design/problem-divergence-contract.md).
    auto bub = BubblePoint::compute(thermo, z, P, Tf);
    if (!bub.converged)
        throw std::runtime_error("ShortcutColumn: the FEED BUBBLE POINT did not"
            " converge at P = " + std::to_string(P) + " Pa from the initial"
            " guess T = " + std::to_string(Tf) + " K.  This method has no other"
            " thermodynamic input: every relative volatility, and hence N_min,"
            " R_min, N and the feed stage, is evaluated there.  It used to fall"
            " back on the feed's declared temperature and answer anyway, which"
            " is a different question reported as this one.  Remedies: (a) check"
            " that the feed is actually a liquid at this pressure -- a feed"
            " above its bubble point has none; (b) give the feed stream a"
            " temperature nearer the expected bubble point, since that value is"
            " the solver's initial guess; (c) check that every component"
            " carries a vapour-pressure model valid near this temperature.");
    const scalar Tref = bub.T;
    const sVector K = thermo.Kvec(Tref, P, z, bub.y);
    const scalar Khk = K[iHK];
    if (!(Khk > 0.0))
        throw std::runtime_error("ShortcutColumn: heavy-key K-value is zero "
            "(is the heavy key non-volatile?)");
    sVector alpha(n, 0.0);
    for (std::size_t i = 0; i < n; ++i) alpha[i] = K[i] / Khk;   // α_i,HK
    const scalar aLK = alpha[iLK];
    if (aLK <= 1.0)
        throw std::runtime_error("ShortcutColumn: light key is not more "
            "volatile than the heavy key (α_LK,HK <= 1) --- check the keys.");

    // ---- Fenske: N_min and the non-key distribution --------------------
    const scalar Nmin = std::log((rLK / (1.0 - rLK)) * ((1.0 - rHK) / rHK))
                      / std::log(aLK);
    // d_i / b_i = (rHK/(1-rHK)) · α_i^{N_min};  d_i + b_i = F z_i
    sVector d(n, 0.0), b(n, 0.0);
    const scalar hkRatio = rHK / (1.0 - rHK);
    for (std::size_t i = 0; i < n; ++i)
    {
        const scalar fi = F * z[i];
        const scalar ratio = hkRatio * std::pow(alpha[i], Nmin);
        d[i] = fi * ratio / (1.0 + ratio);
        b[i] = fi - d[i];
    }
    scalar D = 0.0, B = 0.0;
    for (std::size_t i = 0; i < n; ++i) { D += d[i]; B += b[i]; }
    sVector xD(n, 0.0), xB(n, 0.0);
    for (std::size_t i = 0; i < n; ++i)
    {
        if (D > 0.0) xD[i] = d[i] / D;
        if (B > 0.0) xB[i] = b[i] / B;
    }

    // ---- Underwood: root θ in (1, α_LK), then R_min --------------------
    const scalar q = 1.0 - vf;                          // liquid fraction of feed
    auto gU = [&](scalar th) {
        scalar s = 0.0;
        for (std::size_t i = 0; i < n; ++i) s += alpha[i] * z[i] / (alpha[i] - th);
        return s - (1.0 - q);
    };
    // Bisection between the HK (α=1) and LK volatilities, off the poles.
    //  NO SIGN CHANGE IS NOT A ROOT, AND THE MIDPOINT IS NOT AN ANSWER.
    //
    //  This bracket used to fall back to `theta = (lo + hi)/2` when the
    //  Underwood function did not change sign across it -- a number with no
    //  claim behind it, fed straight into R_min, which then came out
    //  PLAUSIBLE (theta sits between the two volatilities, so the sum stays
    //  finite and positive) and the run exited 0.  Every downstream number --
    //  R, the Gilliland stage count, the feed stage, the reflux duty a
    //  condenser is sized on -- descends from it.
    //
    //  A sign change genuinely can be absent: a distributed non-key whose
    //  alpha lies between the two keys puts a POLE inside this interval, so
    //  the root Underwood wants is in a different sub-interval, and the
    //  correct method is to bracket between each adjacent pair of alphas and
    //  take one root per pair.  That is a real extension and it is not built
    //  here, so the refusal says which case it is and what to do instead
    //  rather than inventing a theta.
    scalar lo = 1.0 + 1.0e-6, hi = aLK - 1.0e-6, theta = 0.5 * (lo + hi);
    {
        //  A DISTRIBUTED NON-KEY IS REFUSED BEFORE ANY BISECTION (C467 R-006).
        //  A component present in the feed whose alpha lies strictly between
        //  the keys puts a pole of Underwood's function inside (1, alpha_LK).
        //  The end signs can still differ (they did for benzene / toluene /
        //  ethylbenzene), the bisection then closes on a pole or on a root of
        //  one sub-interval, and a plausible R_min is published for a column
        //  this shortcut does not model.  The refusal does not depend on the
        //  sign test.
        {
            std::string between;
            for (std::size_t i = 0; i < n; ++i)
                if (i != iLK && i != iHK && z[i] > 0.0
                    && alpha[i] > 1.0 && alpha[i] < aLK)
                {
                    if (!between.empty()) between += ", ";
                    between += thermo.comp(i).name() + " (alpha = "
                             + std::to_string(alpha[i]) + ")";
                }
            if (!between.empty())
                throw std::runtime_error("ShortcutColumn: a distributed"
                    " non-key lies BETWEEN the keys (relative volatility"
                    " strictly between 1 and alpha_LK = "
                    + std::to_string(aLK) + "): " + between
                    + ".  Underwood's equation then has a pole inside the"
                      " bracket and needs one root per adjacent alpha pair,"
                      " which this shortcut does not implement -- use `model"
                      " simultaneous;` on a rigorous distillationColumn, or"
                      " choose the keys adjacent in volatility.");
        }
        scalar glo = gU(lo);
        const scalar ghi = gU(hi);
        if (!(glo * ghi < 0.0))
        {
            //  Name the alphas that sit inside the bracket: with a
            //  distributed non-key they ARE the diagnosis.
            std::string inside;
            for (std::size_t i = 0; i < n; ++i)
                if (z[i] > 0.0 && alpha[i] > lo && alpha[i] < hi)
                {
                    if (!inside.empty()) inside += ", ";
                    inside += thermo.comp(i).name() + " (alpha = "
                            + std::to_string(alpha[i]) + ")";
                }
            throw std::runtime_error("ShortcutColumn: Underwood's equation"
                " does not change sign across the bracket (1, alpha_LK = "
                + std::to_string(aLK) + "), so no root can be isolated there."
                + (inside.empty()
                     ? std::string("  No component's relative volatility lies"
                         " strictly between the keys, so this is not the"
                         " distributed-non-key case: check q (the feed's"
                         " vapour fraction vf = " + std::to_string(vf)
                         + " gives q = " + std::to_string(q) + ") and the key"
                           " assignment.")
                     : std::string("  These component(s) lie BETWEEN the keys"
                         " and put a pole inside the bracket: ") + inside
                       + ".  Underwood then needs one root per adjacent alpha"
                         " pair, which this shortcut does not implement --"
                         " use `model simultaneous;` on a rigorous"
                         " distillationColumn for a distributed non-key.")
                + "  It will NOT fall back to the bracket midpoint: that"
                  " yields a plausible R_min with nothing behind it.");
        }
        scalar gFinal = 0.0;
        bool   rootFound = false;
        for (int it = 0; it < 200; ++it)
        {
            theta = 0.5 * (lo + hi);
            const scalar g = gU(theta);
            gFinal = g;
            if (std::abs(g) < 1.0e-10) { rootFound = true; break; }
            if (glo * g < 0.0) { hi = theta; } else { lo = theta; glo = g; }
        }
        //  The iteration cap is not an answer: the residual at the returned
        //  theta is checked (C467 R-006).
        if (!rootFound && !(std::abs(gFinal) < 1.0e-8))
            throw std::runtime_error("ShortcutColumn: Underwood's bisection"
                " did not reach a root in 200 halvings (residual "
                + std::to_string(gFinal) + " at theta = "
                + std::to_string(theta) + ") -- no theta is published.");
    }
    scalar Rmin = 0.0;
    for (std::size_t i = 0; i < n; ++i) Rmin += alpha[i] * xD[i] / (alpha[i] - theta);
    Rmin -= 1.0;
    if (Rmin < 0.0) Rmin = 0.0;

    // ---- Operating reflux: refluxRatio OR refluxFactor (= R/R_min) -----
    //  THE OPERATING REFLUX IS THE DESIGN DECISION, and it is not derivable.
    //  This used to default to `1.3 * Rmin` with the comment "sensible
    //  default" -- and it IS the usual heuristic, which is exactly what makes
    //  the silence expensive: a student reads N off the output, is asked at a
    //  viva why the column has that many stages, and cannot answer, because
    //  the number that decided it was never theirs.  Declaring it is one line
    //  and BOTH cases in the corpus already do (`refluxFactor 1.3`), so the
    //  default was reached by nothing.  Refused, with the heuristic named so
    //  it can be adopted deliberately.
    scalar R;
    if (oper->found("refluxRatio"))       R = oper->lookupScalar("refluxRatio");
    else if (oper->found("refluxFactor")) R = oper->lookupScalar("refluxFactor") * Rmin;
    else
        throw std::runtime_error("ShortcutColumn: no operating reflux declared."
            "  Give the unit's `operation {}` block ONE of:\n"
            "      refluxFactor 1.3;    // R = 1.3 * R_min, the usual rule of"
            " thumb -- economic optimum is commonly cited at 1.1-1.5\n"
            "      refluxRatio  2.5;    // R = L/D directly, if you have a"
            " number to defend\n"
            "  This is not a value the engine can derive: R_min is"
            " thermodynamics, R is your decision about how much you are willing"
            " to boil to save stages, and the stage count you get is only as"
            " defensible as that choice.  R_min for this feed and these"
            " recoveries is " + std::to_string(Rmin) + ".");
    if (R <= Rmin)
        throw std::runtime_error("ShortcutColumn: operating reflux R = "
            + std::to_string(R) + " <= R_min = " + std::to_string(Rmin)
            + " --- infeasible; increase refluxRatio.");

    // ---- Gilliland (Molokanov): actual stage count N ------------------
    const scalar X = (R - Rmin) / (R + 1.0);
    const scalar Y = 1.0 - std::exp((1.0 + 54.4 * X) / (11.0 + 117.2 * X)
                                    * (X - 1.0) / std::sqrt(X));
    const scalar N = (Y + Nmin) / (1.0 - Y);

    // ---- Kirkbride: feed-stage location -------------------------------
    //  N_R/N_S = [ (z_HK/z_LK)·(x_LK,B/x_HK,D)^2·(B/D) ]^0.206
    //  Kirkbride needs a heavy key present in the distillate and a light key
    //  present in the feed.  When it cannot be formed, the feed stage is
    //  UNAVAILABLE -- it used to be published as 0.0, and stage 0 is not a
    //  stage: a reader takes it for the top of the column.  Absent and zero
    //  are different claims (the batch dryer's t_critical precedent), so the
    //  KPI is simply not emitted and the reason is said aloud.
    scalar feedStage = 0.0;
    bool   feedStageAvailable = false;
    if (xD[iHK] > 0.0 && z[iLK] > 0.0)
    {
        feedStageAvailable = true;
        const scalar inside = (z[iHK] / z[iLK])
                            * std::pow(xB[iLK] / xD[iHK], 2.0)
                            * (B / D);
        const scalar NR_NS = std::pow(std::max(inside, 1.0e-12), 0.206);
        const scalar N_S = N / (1.0 + NR_NS);
        feedStage = N - N_S;                  // counted from the top
    }

    // ---- Streams -------------------------------------------------------
    produced_.clear();
    ProcessStream dist; dist.name = "distillate";
    //  Products leave at their OWN bubble points (the condenser's liquid and
    //  the reboiler's liquid), not at the feed's: publishing the feed
    //  temperature on both made the energy ledger price a column that
    //  separates at constant T (shortcut01 printed 365.27 K on both).
    const auto bubD = BubblePoint::compute(thermo, xD, P, Tref);
    const auto bubB = BubblePoint::compute(thermo, xB, P, Tref);
    if (!bubD.converged || !bubB.converged)
        throw std::runtime_error("ShortcutColumn: the DISTILLATE or BOTTOMS"
            " bubble point did not converge at P = " + std::to_string(P)
            + " Pa; the product temperatures are not published from the feed's.");
    dist.F = D; dist.T = bubD.T; dist.P = P; dist.z = xD; dist.vf = 0.0;
    //  PARTIAL CONDENSER: a distillate carrying a component whose critical
    //  temperature lies below its own bubble point (H2, CH4 at 35 bar) cannot
    //  be a total-condenser liquid; the bubble point is not a physical state.
    //  The distillate then leaves as saturated VAPOUR at its dew point, the
    //  vapour product of a partial condenser.  Announced, never silent.
    bool partialCondenser = false;
    std::string supercritical;
    for (std::size_t i = 0; i < xD.size(); ++i)
        if (xD[i] > 1.0e-9 && thermo.comp(i).Tc() > 0.0
            && thermo.comp(i).Tc() < bubD.T)
        {
            partialCondenser = true;
            supercritical += (supercritical.empty() ? "" : ", ")
                           + thermo.comp(i).name();
        }
    if (partialCondenser)
    {
        const auto dewD = DewPoint::compute(thermo, xD, P, bubD.T);
        if (!dewD.converged)
            throw std::runtime_error("ShortcutColumn: the distillate carries "
                + supercritical + " (above its critical temperature at the"
                " bubble point) and its dew point did not converge at P = "
                + std::to_string(P) + " Pa; no product temperature is invented.");
        dist.T = dewD.T; dist.vf = 1.0;
        std::cout << "  [ShortcutColumn] distillate carries " << supercritical
                  << ": no total-condenser liquid exists at " << P
                  << " Pa; PARTIAL CONDENSER, the distillate leaves as saturated"
                     " vapour at its dew point T = " << dewD.T << " K.\n";
    }
    ProcessStream bot;  bot.name = "bottoms";
    bot.F = B;  bot.T = bubB.T; bot.P = P; bot.z = xB; bot.vf = 0.0;
    produced_.push_back(dist);
    produced_.push_back(bot);

    // ---- KPIs ----------------------------------------------------------
    kpis_.clear();
    kpis_["N_min"]        = Nmin;
    kpis_["R_min"]        = Rmin;
    kpis_["N_theoretical"]= N;
    kpis_["R"]            = R;
    if (feedStageAvailable) kpis_["feed_stage"] = feedStage;
    kpis_["alpha_LK_HK"]  = aLK;
    kpis_["T_alpha_K"]    = Tref;   // the temperature (feed bubble point) at which alpha, N_min, R_min are evaluated
    kpis_["theta"]        = theta;
    kpis_["D"]            = D;
    kpis_["B"]            = B;
    kpis_["x_D_LK"]       = xD[iLK];
    kpis_["x_B_HK"]       = xB[iHK];

    //  DUTIES, so the first law closes now that the products leave at their
    //  own bubble points.  Condenser: total condensation of V = (R+1) D at
    //  the distillate's bubble point (latent heat of the distillate).
    //  Reboiler: the remainder of the column's enthalpy balance (the same
    //  contract as the CMO columns: the reboiler duty is a remainder).
    {
        const scalar Td = dist.T;
        const scalar lambdaD = thermo.H_stream_formation(Td, P, 1.0, xD)
                             - thermo.H_stream_formation(Td, P, 0.0, xD);
        //  Partial condenser: the reflux R D is liquid at the dew point and the
        //  distillate is the vapour there: Q = R D (H_liq - H_vap).
        const scalar Q_cond = partialCondenser
            ? R * D * (thermo.H_stream_formation(Td, P, 0.0, xD)
                     - thermo.H_stream_formation(Td, P, 1.0, xD))
            : -(R + 1.0) * D * lambdaD;                           // kW (kmol/s x J/mol)
        //  The feed is priced as the energy report prices its stream: a split at
        //  its own phase compositions (x, y).  H_stream_formation(T, P, vf, z)
        //  puts both phases at the overall z, exact only for a pure fluid
        //  (propane/n-butane at 300 K, 5 bar: 357.776 kW short of 10 668 kW).
        const scalar hF = feedState.split
            ? flashState::hOfState(*feedState.split, Tf, P, z, thermo)
            : thermo.H_stream_formation(Tf, P, vf, z);
        const scalar dH = D * thermo.H_stream_formation(dist.T, P, dist.vf, xD)
                        + B * thermo.H_stream_formation(bot.T, P, 0.0, xB)
                        - F * hF;
        kpis_["Q_condenser_kW"] = Q_cond;
        kpis_["Q_reboiler_kW"]  = dH - Q_cond;
    }

    // ---- Report --------------------------------------------------------
    if (verbosity >= 2)
    {
        std::cout << "\n==================  Shortcut Column (FUG)  =======================\n"
                  << "  Keys: LK = " << thermo.comp(iLK).name()
                  << ",  HK = " << thermo.comp(iHK).name()
                  << "   (α_LK,HK = " << std::fixed << std::setprecision(3) << aLK
                  << " at " << std::setprecision(1) << Tref << " K)\n"
                  << "  Recoveries to distillate:  LK " << std::setprecision(3) << rLK
                  << ",  HK " << rHK << "\n"
                  << "  Fenske    N_min = " << std::setprecision(2) << Nmin << "\n"
                  << "  Underwood R_min = " << Rmin << "  (θ = " << std::setprecision(3)
                  << theta << ")\n"
                  << "  Operating R     = " << std::setprecision(2) << R
                  << "  (R/R_min = " << std::setprecision(2) << (R / std::max(Rmin,1e-9)) << ")\n"
                  << "  Gilliland N     = " << std::setprecision(1) << N
                  << " theoretical stages,  ";
        if (feedStageAvailable)
            std::cout << "feed at stage " << std::setprecision(1)
                      << feedStage << " (from top)\n";
        else
            std::cout << "feed stage UNAVAILABLE (Kirkbride needs the heavy key"
                         " present in the distillate and the light key in the"
                         " feed; no value is published)\n";
        std::cout 
                  << "  D = " << std::scientific << std::setprecision(4) << D
                  << " kmol/s,  B = " << B << " kmol/s\n"
                  << "  Assumptions: constant alpha (feed bubble pt), sharp split,\n"
                  << "               ideal stages.  No azeotropes.\n"
                  << "==================================================================\n\n";
    }
    return 0;
}

//  WHAT THE UNIT ACCEPTS (DEV.md 4c C188 item 5, slice D): the unit models
//  whatever component it is handed, in any phase, as its sentence says; it
//  has no component-subset rule, so the sentence is the whole contract.
UnitAcceptance ShortcutColumn::acceptance() const
{
    UnitAcceptance a;
    a.declared = true;
    a.models.sentence =
        "every component of the feed, at the constant relative volatilities "
        "of the feed bubble point (Fenske-Underwood-Gilliland); no "
        "azeotrope is representable, and the model is a declared "
        "approximation, recorded on every run";
    return a;
}

} // namespace Choupo
