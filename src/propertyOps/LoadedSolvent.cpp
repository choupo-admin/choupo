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

#include "LoadedSolvent.H"
#include "core/Constants.H"
#include "thermo/Component.H"
#include "thermo/ThermoPackage.H"
#include "thermo/electrolyte/ReactiveVLE.H"
#include "thermo/RecordResolver.H"

#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <stdexcept>
#include <map>

namespace Choupo {

namespace {

constexpr scalar kAtm = 101325.0;

struct Basis
{
    std::size_t iA, iG, iW;
    scalar nA, nW;       // mol absorbent and water per the same liquid
};

sVector apparentAmounts(const ThermoPackage& p, const Basis& b, scalar loading)
{
    sVector n(p.n(), 0.0);
    n[b.iA] = b.nA;
    n[b.iG] = loading * b.nA;
    n[b.iW] = b.nW;
    return n;
}

scalar liquidH(const ThermoPackage& p, scalar T, const sVector& n)
{
    scalar N = 0.0;
    for (scalar v : n) N += v;
    sVector x(n.size());
    for (std::size_t i = 0; i < n.size(); ++i) x[i] = n[i] / N;
    return N * p.H_liquid_formation(T, x);
}

}   // namespace

int LoadedSolvent::run(const DictPtr& dict, const ThermoPackage& thermo, int verbosity)
{
    diag_.clear();
    const std::string opName = dict->lookupWordOrDefault("name", type());
    if (!thermo.hasReactiveEquilibrium())
        throw std::runtime_error("loadedSolvent '" + opName + "': the case's package is"
            " not a reactive electrolyte package (no `equilibrium { formulation"
            " electrolyteGammaPhi; ... }`), so there is no speciated liquid whose"
            " CO2 partial pressure could be read.");

    auto sd = dict->subDict("solvent");
    Basis b{};
    b.iA = thermo.indexOf(sd->lookupWord("absorbent"));
    b.iG = thermo.indexOf(sd->lookupWord("gas"));
    // The solvent water is the package's declared aqueous solvent (one home,
    // check_aqueous_solvent_home); a legacy `water <comp>;` key is not read.
    b.iW = thermo.aqueousSolventIndex();
    const scalar w = sd->lookupScalar("massFraction");
    if (!(w > 0.0 && w < 1.0))
        throw std::runtime_error("loadedSolvent '" + opName + "': solvent.massFraction"
            " must lie in (0, 1).");
    b.nA = 1.0;
    b.nW = (1.0 - w) / w * thermo.comp(b.iA).MW() / thermo.comp(b.iW).MW();
    const scalar P = dict->found("pressure")
        ? dict->lookupScalar("pressure", Dims::pressure) : kAtm;

    const std::string outFile = dict->subDict("output")->lookupWord("file");
    records::refuseStandardsWrite("loadedSolvent", "file", outFile);
    std::ofstream csv(outFile);
    if (!csv.is_open())
        throw std::runtime_error("loadedSolvent: cannot open output file " + outFile);
    csv << "kind,name,group,T_K,loading,measured,model,ratio,ln_ratio\n"
        << std::scientific << std::setprecision(8);

    struct Acc { scalar sumAbs = 0.0, sum = 0.0; int n = 0; };
    std::map<std::string, Acc> groups;

    if (dict->found("pPoints"))
    {
        if (verbosity >= 1)
            std::cout << "\n  [loadedSolvent " << opName << "] equilibrium CO2 partial"
                         " pressure over the loaded liquid (incipient, fully speciated):\n"
                      << "    name              group     T[K]   loading   measured[kPa]"
                         "    model[kPa]   model/meas   ln ratio\n";
        for (const auto& e : dict->lookupDictList("pPoints"))
        {
            const std::string nm = e->lookupWord("name");
            const std::string grp = e->lookupWordOrDefault("group", "all");
            const scalar T = e->lookupScalar("T", Dims::temperature);
            const scalar L = e->lookupScalar("loading");
            const scalar meas = e->lookupScalar("measured", Dims::pressure);   // Pa
            const sVector n = apparentAmounts(thermo, b, L);
            scalar N = 0.0; for (scalar v : n) N += v;
            sVector z(n.size()); for (std::size_t i = 0; i < n.size(); ++i) z[i] = n[i] / N;
            const auto r = thermo.equilibrate(T, P, 1.0, z, 0, true);
            const scalar pm = r.pEqAtm.at(b.iG) * kAtm;                         // Pa
            const scalar lr = std::log(pm / meas);
            diag_[nm + "_p_kPa"]  = pm / 1e3;
            diag_[nm + "_ratio"]  = pm / meas;
            diag_[nm + "_dlnp"]   = lr;
            auto& a = groups[grp];
            a.sumAbs += std::fabs(lr); a.sum += lr; ++a.n;
            csv << "p," << nm << "," << grp << "," << T << "," << L << ","
                << meas / 1e3 << "," << pm / 1e3 << "," << pm / meas << "," << lr << "\n";
            if (verbosity >= 1)
                std::cout << "    " << std::left << std::setw(16) << nm << "  "
                          << std::setw(8) << grp << std::right << std::fixed
                          << std::setprecision(2) << std::setw(8) << T
                          << std::setprecision(4) << std::setw(9) << L
                          << std::scientific << std::setprecision(4) << std::setw(14)
                          << meas / 1e3 << std::setw(14) << pm / 1e3
                          << std::fixed << std::setprecision(3) << std::setw(11)
                          << pm / meas << std::setw(11) << lr << "\n";
        }
        for (const auto& g : groups)
        {
            diag_["AADlnp_" + g.first]      = g.second.sumAbs / g.second.n;
            diag_["meanLnRatio_" + g.first] = g.second.sum / g.second.n;
            diag_["n_" + g.first]           = g.second.n;
            if (verbosity >= 1)
                std::cout << "    group " << g.first << ": N = " << g.second.n
                          << ", AAD of ln p = " << std::fixed << std::setprecision(3)
                          << g.second.sumAbs / g.second.n << " (mean ln ratio "
                          << g.second.sum / g.second.n << ")\n";
        }
    }

    //  TRUE mole fractions of the speciated liquid against a measured
    //  speciation (C715 E4-Z: Boettinger, Maiwald & Hasse 2008 Table 3).  The
    //  lumps are the measurement's: NMR sees MEA/MEAH+ as one signal and
    //  HCO3-/CO3-- as one (fast proton exchange).  x_i = m_i / (r_w 1000/M_w
    //  + sum_j m_j), molalities per kg APPARENT water, r_w the true/apparent
    //  water ratio of the solved state (SpeciationResult::waterRatio).
    if (dict->found("speciesPoints"))
    {
        static const std::vector<std::pair<std::string, std::vector<std::string>>> lumps{
            { "MEAtotal", { "MEA", "HMEA" } }, { "MEACOO", { "MEACOO" } },
            { "HCO3total", { "HCO3", "CO3" } }, { "CO2", { "CO2aq" } } };
        struct XAcc { scalar sumAbs = 0.0; int n = 0; };
        std::map<std::string, XAcc> xgroups;
        if (verbosity >= 1)
            std::cout << "\n  [loadedSolvent " << opName << "] true mole fractions of the"
                         " speciated liquid, model vs measured:\n"
                      << "    name              group       T[K]  loading   lump        measured     model     model-meas\n";
        for (const auto& e : dict->lookupDictList("speciesPoints"))
        {
            const std::string nm = e->lookupWord("name");
            const std::string grp = e->lookupWordOrDefault("group", "all");
            const scalar T = e->lookupScalar("T", Dims::temperature);
            const scalar L = e->lookupScalar("loading");
            const sVector n = apparentAmounts(thermo, b, L);
            scalar N = 0.0; for (scalar v : n) N += v;
            sVector z(n.size()); for (std::size_t i = 0; i < n.size(); ++i) z[i] = n[i] / N;
            const auto r = thermo.equilibrate(T, P, 1.0, z, 0, true);
            const auto& st = r.trueState;
            scalar Ntrue = st.waterRatio * 1000.0 / 18.01528;
            for (const auto& row : st.rows) Ntrue += row.molality;
            for (const auto& lump : lumps)
            {
                const std::string key = "x" + lump.first;
                if (!e->found(key)) continue;
                const scalar meas = e->lookupScalar(key);
                scalar m = 0.0;
                for (const auto& row : st.rows)
                    for (const auto& s : lump.second)
                        if (row.name == s) m += row.molality;
                const scalar xm = m / Ntrue;
                diag_[nm + "_" + key] = xm;
                auto& a = xgroups[grp + "_" + lump.first];
                a.sumAbs += std::fabs(xm - meas); ++a.n;
                csv << "x," << nm << "," << grp << "," << T << "," << L << ","
                    << meas << "," << xm << "," << lump.first << "," << xm - meas << "\n";
                if (verbosity >= 1)
                    std::cout << "    " << std::left << std::setw(16) << nm << "  "
                              << std::setw(10) << grp << std::right << std::fixed
                              << std::setprecision(2) << std::setw(8) << T
                              << std::setprecision(3) << std::setw(9) << L << "   "
                              << std::left << std::setw(10) << lump.first << std::right
                              << std::setprecision(4) << std::setw(10) << meas
                              << std::setw(10) << xm << std::setw(12) << xm - meas << "\n";
            }
        }
        for (const auto& g : xgroups)
        {
            diag_["MADx_" + g.first] = g.second.sumAbs / g.second.n;
            if (verbosity >= 1)
                std::cout << "    " << g.first << ": N = " << g.second.n
                          << ", mean |x_model - x_meas| = " << std::fixed
                          << std::setprecision(4) << g.second.sumAbs / g.second.n << "\n";
        }
    }

    if (dict->found("heatPoints"))
    {
        if (verbosity >= 1)
            std::cout << "\n  [loadedSolvent " << opName << "] differential heat of"
                         " absorption, -(dH_L/dn - h_ig) at constant T (a PREDICTION):\n"
                      << "    name              T[K]   loading   measured[kJ/mol]   model[kJ/mol]   diff\n";
        for (const auto& e : dict->lookupDictList("heatPoints"))
        {
            const std::string nm = e->lookupWord("name");
            const scalar T = e->lookupScalar("T", Dims::temperature);
            const scalar L = e->lookupScalar("loading");
            const scalar meas = e->lookupScalar("measured", Dims::molarEnergy) / 1e3;  // kJ/mol (molarEnergy is J/mol numerically)
            const scalar dn = 1e-3 * b.nA;
            const scalar hig = thermo.comp(b.iG).h_pure_ig(T);
            const scalar dHdn = (liquidH(thermo, T, apparentAmounts(thermo, b, L + 1e-3))
                               - liquidH(thermo, T, apparentAmounts(thermo, b, L - 1e-3)))
                              / (2.0 * dn);
            const scalar q = -(dHdn - hig) / 1e3;                                       // kJ/mol
            diag_[nm + "_q_kJmol"]    = q;
            diag_[nm + "_qdev_kJmol"] = q - meas;
            csv << "q," << nm << ",heat," << T << "," << L << "," << meas << "," << q
                << "," << q / meas << "," << std::log(q / meas) << "\n";
            if (verbosity >= 1)
                std::cout << "    " << std::left << std::setw(16) << nm << "  " << std::right
                          << std::fixed << std::setprecision(2) << std::setw(8) << T
                          << std::setprecision(3) << std::setw(9) << L
                          << std::setprecision(2) << std::setw(16) << meas
                          << std::setw(16) << q << std::setw(10) << q - meas << "\n";
        }
    }
    return 0;
}

} // namespace Choupo
