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

#include "unitOperations/distillation/ColumnLiquidStability.H"

#include <algorithm>
#include <cmath>
#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <map>
#include <sstream>
#include <stdexcept>

#include "core/Advisory.H"
#include "solver/StabilityTest.H"
#include "solver/StabilityCertificate.H"
#include <chrono>
#include "thermo/ThermoPackage.H"
#include "thermo/phase/Phase.H"

namespace Choupo::columnLiquidStability {

namespace {
std::string fmtX(const sVector& v, const ThermoPackage& th)
{
    std::ostringstream o;
    o << std::setprecision(4);
    for (std::size_t i = 0; i < v.size(); ++i)
        o << (i ? ", " : "") << th.comp(i).name() << " " << v[i];
    return o.str();
}
}

std::vector<solver::StabilityResult> stageStability(const Phase& ph, const std::vector<scalar>& P_bar,
                                                    const std::vector<scalar>& T,
                                                    const std::vector<sVector>& x)
{
    const std::size_t N = x.size();
    constexpr scalar tmTol = -1.0e-3;
    if (P_bar.size() != N)
        throw std::logic_error("columnLiquidStability::stageStability: one pressure per stage expected");
    std::vector<solver::StabilityResult> res(N);
    for (std::size_t j = 0; j < N; ++j)
    {
        solver::StabilityStarts st;
        st.binaryMidpoints = true;
        if (j > 0)     st.compositions.push_back(x[j - 1]);
        if (j + 1 < N) st.compositions.push_back(x[j + 1]);
        res[j] = solver::michelsenTPD(ph, T[j], P_bar[j], x[j], tmTol, 100, 1.0e-6, st);
    }
    //  A stage that is unstable gives its trial composition to the stages
    //  whose own starts missed it (the gap may open far from every vertex).
    for (std::size_t j = 0; j < N; ++j)
        if (res[j].unstable && !res[j].trialY.empty())
            for (std::size_t k = 0; k < N; ++k)
            {
                if (k == j || res[k].unstable) continue;
                solver::StabilityStarts st;
                st.compositions.push_back(res[j].trialY);
                const auto r = solver::michelsenTPD(ph, T[k], P_bar[k], x[k], tmTol, 100, 1.0e-6, st);
                if (r.tmMin < res[k].tmMin) res[k] = r;
            }
    return res;
}

static std::string fmtP(scalar p) { std::ostringstream o; o << std::setprecision(7) << p; return o.str(); }

int check(const std::string& unitName, const ThermoPackage& thermo, const std::vector<scalar>& P_bar,
          UnitProfile& profile, std::map<std::string, scalar>& kpis,
          const std::vector<solver::StabilityResult>* policyVerdict)
{
    const std::size_t n = thermo.n();
    const auto notTested = [&](const std::string& why)
    {
        kpis["tpdTested"] = 0.0;
        const std::string msg = "distillationColumn '" + unitName
            + "': liquid-liquid stability of the stage liquids not tested: " + why;
        if (AdvisoryLog::instance().add("model", "warning", "distillationColumn", msg))
            std::cout << "  [tpd] " << msg << "\n";
        return 0;
    };

    //  A MEASUREMENT SWITCH, ANNOUNCED, NOT A CASE KEYWORD (C538 slice A).  A gate
    //  that checks arithmetic unrelated to stability (the kinetic mesh's rate law
    //  recomputed from published numbers) must be able to read a profile that
    //  the test would refuse.  The run says so and counts as not tested; a case
    //  has no way to ask for it.
    if (const char* sw = std::getenv("CHOUPO_COLUMN_STABILITY"))
        if (std::string(sw) == "off")
            return notTested("switched off by CHOUPO_COLUMN_STABILITY=off (a gate's measurement, never a case setting)");

    const auto itT = profile.columns.find("T");
    if (itT == profile.columns.end() || profile.xAxis != "stage")
        return notTested("the profile carries no stage compositions on this model");
    const std::size_t N = itT->second.size();
    std::vector<const std::vector<scalar>*> xc(n, nullptr);
    for (std::size_t i = 0; i < n; ++i)
    {
        auto it = profile.columns.find("x_" + thermo.comp(i).name());
        if (it == profile.columns.end() || it->second.size() != N)
            return notTested("the profile carries no stage compositions on this model");
        xc[i] = &it->second;
    }
    if (P_bar.size() != N)
        throw std::logic_error("columnLiquidStability::check: one pressure per stage expected");
    if (n < 2) return notTested("a single component has no liquid-liquid split");
    if (thermo.hasReactiveEquilibrium())
        return notTested("the package resolves reactive equilibrium (its stage liquid is the"
                         " apparent-species one)");
    const auto liq = thermo.phasesOfType("liquid");
    if (liq.empty())
        return notTested("the package has no liquid phase");
    const Phase& ph = thermo.phase(liq[0]);

    std::vector<sVector> x(N, sVector(n));
    for (std::size_t j = 0; j < N; ++j)
    {
        scalar s = 0.0;
        for (std::size_t i = 0; i < n; ++i) { x[j][i] = std::max<scalar>((*xc[i])[j], 0.0); s += x[j][i]; }
        if (s <= 0.0) return notTested("a stage composition is empty");
        for (auto& v : x[j]) v /= s;
    }

    constexpr scalar tmTol = -1.0e-3;
    std::vector<scalar> tpd(N, 0.0);
    std::vector<solver::StabilityResult> res;
    //  THE PHASE POLICY'S LAST VERDICT IS THE PUBLISHED ONE (C566 S12).  A column whose split set was
    //  decided by columnPhasePolicy and ACCEPTED hands over the verdict of its last round: per stage,
    //  the tangent-plane result on the overall liquid of a one-liquid stage (stageStability, the
    //  search below) and the worse of the two liquids of a split stage (the per-liquid call below).
    //  It is printed here and not derived a second time.
    const bool fromPolicy = (policyVerdict && policyVerdict->size() == N);
    if (fromPolicy)
    {
        res = *policyVerdict;
        for (std::size_t j = 0; j < N; ++j) tpd[j] = res[j].tmMin;
    }
    else try
    {
        //  A column that carried two liquids on a stage (`liquidPhases two;`) publishes beta, xI_<c>
        //  and xII_<c>: the liquids that EXIST there are the two, so the overall x of such a stage
        //  is not tested (it is the mixture of a split) and each published liquid is.
        const auto itB = profile.columns.find("beta");
        std::vector<sVector> xt = x;
        if (itB != profile.columns.end() && itB->second.size() == N)
            for (std::size_t j = 0; j < N; ++j)
                if (itB->second[j] > 0.0) xt[j] = sVector();     // replaced below
        std::vector<std::size_t> splitStages;
        for (std::size_t j = 0; j < N; ++j) if (xt[j].empty()) { xt[j] = x[j]; splitStages.push_back(j); }
        res = stageStability(ph, P_bar, itT->second, xt);
        for (std::size_t j : splitStages)
        {
            solver::StabilityResult worst;
            bool first = true;
            for (const char* pre : {"xI_", "xII_"})
            {
                sVector xl(n, 0.0);
                for (std::size_t i = 0; i < n; ++i)
                    xl[i] = profile.columns.at(std::string(pre) + thermo.comp(i).name())[j];
                solver::StabilityStarts st;
                st.binaryMidpoints = true;
                const auto r = solver::michelsenTPD(ph, itT->second[j], P_bar[j], xl, tmTol, 100, 1.0e-6, st);
                if (first || r.tmMin < worst.tmMin) { worst = r; first = false; }
            }
            res[j] = worst;
        }
        for (std::size_t j = 0; j < N; ++j) tpd[j] = res[j].tmMin;
    }
    catch (const std::exception& e)
    {
        return notTested(std::string("the liquid phase cannot be priced by an activity model (")
                         + e.what() + ")");
    }

    //  The trivial solution Y = z returns tm = 0 to roundoff (|tm| ~ 1e-16, either sign, set by the order of the starts):
    //  that is "stable", not an edge; it is published as 0 so that neither the
    //  platform nor the order of the components picks tpdMinStage among the noise
    //  (ties go to the lowest stage).
    for (auto& t : tpd) if (t > -1.0e-10) t = 0.0;

    std::size_t jMin = 0, nBad = 0, nWarn = 0;
    for (std::size_t j = 0; j < N; ++j)
    {
        if (tpd[j] < tpd[jMin]) jMin = j;
        if (tpd[j] < tmTol) ++nBad; else if (tpd[j] < 0.0) ++nWarn;
    }
    profile.columns["tpd"] = tpd;
    kpis["tpdTested"]      = 1.0;
    kpis["tpdMin"]         = tpd[jMin];
    kpis["tpdMinStage"]    = static_cast<scalar>(jMin + 1);
    kpis["stagesUnstable"] = static_cast<scalar>(nBad);

    if (nWarn > 0)
    {
        std::ostringstream m;
        m << "distillationColumn '" << unitName << "': " << nWarn
          << " stage liquid(s) sit within 1e-3 of the edge of a liquid-liquid gap (tangent-plane"
             " distance in [-1e-3, 0)); the single-liquid profile stands, the stage K-values are"
             " those of a liquid at the edge of a split.";
        if (AdvisoryLog::instance().add("model", "warning", "distillationColumn", m.str()))
            std::cout << "  [tpd] " << m.str() << "\n";
    }
    if (nBad == 0) return 0;

    std::ostringstream m;
    m << std::setprecision(5);
    m << "distillationColumn '" << unitName << "': stage " << (jMin + 1) << " liquid (T = "
      << itT->second[jMin] << " K, P = " << P_bar[jMin] << " bar, x = " << fmtX(x[jMin], thermo)
      << ") is unstable as ONE liquid: a second liquid of composition y = ("
      << fmtX(res[jMin].trialY, thermo) << ") lowers the Gibbs energy, tm = " << tpd[jMin]
      << " (Michelsen tangent-plane distance, below -1e-3 means a liquid phase is missing)."
         " This column solves vapour + one liquid per stage, so its K-values, temperatures and"
         " duties on the " << nBad << " affected stage(s) (stages";
    for (std::size_t j = 0; j < N; ++j)
        if (tpd[j] < tmTol) m << " " << (j + 1);
    m << ") are those of a liquid that cannot exist.  A column carrying two liquids on a stage is"
         " built for `model simultaneous` / `fullMESH` under `liquidPhases two;` (C538 slice B), and the"
         " one-liquid column is refused until that is declared.  (An overhead condensate that splits is the decanter's:"
         " `condenser { type decanter; T <K>; reflux organic; }`.)";
    std::cerr << m.str() << "\n";
    AdvisoryLog::instance().add("model", "error", "distillationColumn", m.str());
    return 1;
}


void certifyStages(const std::string& unitName, const ThermoPackage& thermo, const std::vector<scalar>& P_bar,
                   UnitProfile& profile, std::map<std::string, scalar>& kpis, int verbosity)
{
    //  Printed passes only: a flowsheet that recycles solves the column on every tear iteration at
    //  verbosity < 2 (measured on column31: 0.65 s per certificate and +111 s of wall time with the key on every pass) and only the
    //  final pass prints; the certificate, its profile column and its KPIs belong to that pass.
    if (verbosity < 2) return;
    const auto t0 = std::chrono::steady_clock::now();
    const std::size_t n = thermo.n();
    const auto itT = profile.columns.find("T");
    if (itT == profile.columns.end() || profile.xAxis != "stage") return;
    const std::size_t N = itT->second.size();
    std::vector<const std::vector<scalar>*> xc(n, nullptr);
    for (std::size_t i = 0; i < n; ++i)
    {
        auto it = profile.columns.find("x_" + thermo.comp(i).name());
        if (it == profile.columns.end() || it->second.size() != N) return;
        xc[i] = &it->second;
    }
    if (P_bar.size() != N)
        throw std::logic_error("columnLiquidStability::certifyStages: one pressure per stage expected");
    const auto itB = profile.columns.find("beta");
    const bool hasBeta = (itB != profile.columns.end() && itB->second.size() == N);
    const bool reactive = thermo.hasReactiveEquilibrium();
    const bool activity = thermo.hasActivity();

    //  rank: worst verdict of a stage's liquids
    const auto code = [](solver::StabilityVerdict v)
    {
        switch (v)
        {
            case solver::StabilityVerdict::ProvenStable:  return 1;
            case solver::StabilityVerdict::Unstable:      return -1;
            case solver::StabilityVerdict::Undecided:     return 0;
            default:                                      return -2;
        }
    };
    const auto severity = [](int c) { return c == 1 ? 0 : c == -2 ? 1 : c == 0 ? 2 : 3; };
    std::vector<scalar> proven(N, -2.0);
    std::vector<std::string> note(N);
    std::string modelName, firstReason;
    long boxes = 0;
    scalar eps = 0.0;
    for (std::size_t j = 0; j < N; ++j)
    {
        std::vector<std::pair<std::string, sVector>> liqs;
        if (hasBeta && itB->second[j] > 0.0)
            for (const char* pre : {"xI_", "xII_"})
            {
                sVector xl(n, 0.0);
                for (std::size_t i = 0; i < n; ++i)
                    xl[i] = profile.columns.at(std::string(pre) + thermo.comp(i).name())[j];
                liqs.push_back({std::string(pre) == "xI_" ? "I" : "II", xl});
            }
        else
        {
            sVector xl(n, 0.0);
            for (std::size_t i = 0; i < n; ++i) xl[i] = (*xc[i])[j];
            liqs.push_back({"", xl});
        }
        int worst = 1;
        for (auto& l : liqs)
        {
            int c = -2;
            std::string tag;
            if (reactive || !activity || n < 2)
            {
                tag = reactive ? "reactive equilibrium package" : !activity ? "no activity model" : "single component";
            }
            else
            {
                scalar sum = 0.0;
                for (auto v : l.second) sum += v;
                if (sum > 0.0) for (auto& v : l.second) v /= sum;
                try
                {
                    const auto cert = solver::certifyLiquidStability(thermo.activity(), itT->second[j],
                                                                    P_bar[j] * 1.0e5, l.second);
                    c = code(cert.verdict);
                    modelName = cert.model; eps = cert.eps; boxes += cert.boxes;
                    tag = cert.verdictWord();
                    if (cert.verdict == solver::StabilityVerdict::NotCertifiable && firstReason.empty())
                        firstReason = cert.reason;
                }
                catch (const std::exception& e) { tag = std::string("NOT CERTIFIABLE (") + e.what() + ")"; c = -2; }
            }
            if (severity(c) > severity(worst)) worst = c;
            note[j] += (note[j].empty() ? "" : "; ") + (l.first.empty() ? std::string() : "liquid " + l.first + " ") + tag;
        }
        proven[j] = worst;
    }
    long cP = 0, cU = 0, cD = 0, cN = 0;
    for (auto c : proven) { if (c == 1) ++cP; else if (c == -1) ++cU; else if (c == 0) ++cD; else ++cN; }
    profile.columns["proven"]     = proven;
    kpis["stagesProven"]          = static_cast<scalar>(cP);
    kpis["stagesCertUnstable"]    = static_cast<scalar>(cU);
    kpis["stagesUndecided"]       = static_cast<scalar>(cD);
    kpis["stagesNotCertifiable"]  = static_cast<scalar>(cN);
    const scalar secs = std::chrono::duration<scalar>(std::chrono::steady_clock::now() - t0).count();
    bool pUniform = true;
    for (auto p : P_bar) pUniform = pUniform && (p == P_bar.front());
    std::cout << "  [certify] distillationColumn '" << unitName << "': stage liquid stability certificate"
                 " (C550 S2c, `certifyLiquids yes;`; information only: the answer above is unchanged)\n"
              << "    proven (model, T, P):  model = " << (modelName.empty() ? "none" : modelName)
              << ", each stage at its own T and ";
    if (pUniform) std::cout << "P = " << P_bar.front() << " bar\n";
    else          std::cout << "P (the declared pressureProfile, one per stage)\n";
    for (std::size_t j = 0; j < N; ++j)
        std::cout << "    stage " << std::setw(3) << (j + 1) << "  T = " << std::fixed << std::setprecision(2)
                  << itT->second[j] << " K  "
                  << (pUniform ? std::string() : "P = " + fmtP(P_bar[j]) + " bar  ") << note[j] << "\n";
    std::cout << "    stages: proven " << cP << ", unstable " << cU << ", undecided " << cD
              << ", not certifiable " << cN << " (of " << N << ")";
    if (!firstReason.empty()) std::cout << "; first reason: " << firstReason;
    std::cout << "\n    " << boxes << " boxes at eps " << std::scientific << std::setprecision(1) << eps
              << std::defaultfloat << "; certificate time " << std::setprecision(3) << secs << " s\n    "
              << solver::StabilityCertificate::assumptions() << "\n\n";
}


int checkCondensate(const std::string& unitName, const ThermoPackage& thermo, scalar P_bar,
                    scalar T_cond, const sVector& xD)
{
    if (thermo.n() < 2 || thermo.hasReactiveEquilibrium()) return 0;
    if (const char* sw = std::getenv("CHOUPO_COLUMN_STABILITY"))
        if (std::string(sw) == "off") return 0;
    const auto liq = thermo.phasesOfType("liquid");
    if (liq.empty()) return 0;
    constexpr scalar tmTol = -1.0e-3;
    solver::StabilityStarts st;
    st.binaryMidpoints = true;
    solver::StabilityResult r;
    try { r = solver::michelsenTPD(thermo.phase(liq[0]), T_cond, P_bar, xD, tmTol, 100, 1.0e-6, st); }
    catch (const std::exception&) { return 0; }
    if (!(r.tmMin < tmTol)) return 0;
    std::ostringstream m;
    m << std::setprecision(5);
    m << "distillationColumn '" << unitName << "': the overhead condensate (T = " << T_cond
      << " K, P = " << P_bar << " bar, x = " << fmtX(xD, thermo) << ") is unstable as ONE liquid:"
         " a second liquid of composition y = (" << fmtX(r.trialY, thermo) << ") lowers the Gibbs"
         " energy, tm = " << r.tmMin << " (Michelsen tangent-plane distance).  A total condenser"
         " returns it as one liquid, so the reflux and the distillate are those of a liquid that"
         " cannot exist.  This is a heteroazeotropic top: declare the decanter that splits it,"
         " `condenser { type decanter; T <K>; reflux organic|aqueous; }` (needs two named liquid"
         " phases in thermoPhysPropDict).";
    std::cerr << m.str() << "\n";
    AdvisoryLog::instance().add("model", "error", "distillationColumn", m.str());
    return 1;
}


int checkProduct(const std::string& unitName, const ThermoPackage& thermo, scalar P_bar,
                 scalar T, const sVector& x, const std::string& what)
{
    if (thermo.n() < 2 || thermo.hasReactiveEquilibrium()) return 0;
    if (const char* sw = std::getenv("CHOUPO_COLUMN_STABILITY"))
        if (std::string(sw) == "off") return 0;
    const auto liq = thermo.phasesOfType("liquid");
    if (liq.empty()) return 0;
    constexpr scalar tmTol = -1.0e-3;
    solver::StabilityStarts st;
    st.binaryMidpoints = true;
    solver::StabilityResult r;
    try { r = solver::michelsenTPD(thermo.phase(liq[0]), T, P_bar, x, tmTol, 100, 1.0e-6, st); }
    catch (const std::exception&) { return 0; }
    if (!(r.tmMin < tmTol)) return 0;
    std::ostringstream m;
    m << std::setprecision(5);
    m << "distillationColumn '" << unitName << "': the published " << what << " (T = " << T
      << " K, P = " << P_bar << " bar, x = " << fmtX(x, thermo) << ") is unstable as ONE liquid: tm = "
      << r.tmMin << " (Michelsen tangent-plane distance); it is two liquids published as one.";
    std::cerr << m.str() << "\n";
    AdvisoryLog::instance().add("model", "error", "distillationColumn", m.str());
    return 1;
}

}
