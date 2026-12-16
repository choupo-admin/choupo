/*---------------------------------------------------------------------------*\
  MolecularActivity -- see MolecularActivity.H.
  Copyright (C) 2026 Vítor Geraldes
  SPDX-License-Identifier: GPL-3.0-or-later
\*---------------------------------------------------------------------------*/

#include "propertyOps/MolecularActivity.H"
#include "thermo/activityCoefficient/HenryMixedSolventActivity.H"
#include <cmath>
#include <iostream>

#include "thermo/ThermoPackage.H"

#include <fstream>
#include <iomanip>
#include <stdexcept>
#include "thermo/activityCoefficient/ActivityModel.H"

#include "thermo/RecordResolver.H"
#include "thermo/PairAudit.H"
namespace Choupo {

int MolecularActivity::run(const DictPtr& dict, const ThermoPackage& thermo, int /*verbosity*/)
{
    diag_.clear();

    const scalar T = dict->lookupScalarOrDefault("temperature", 298.15);

    const std::size_t n = thermo.n();
    if (!dict->found("composition"))
        throw std::runtime_error("activityCoefficients: a `composition { <comp> <x>; ... }`"
            " block is required.");
    auto cd = dict->subDict("composition");

    sVector x(n, 0.0);
    scalar sum = 0.0;
    for (std::size_t i = 0; i < n; ++i)
    {
        x[i] = cd->lookupScalarOrDefault(thermo.comp(i).name(), 0.0);
        sum += x[i];
    }
    if (sum <= 0.0)
        throw std::runtime_error("activityCoefficients: composition sums to zero.");
    for (auto& xi : x) xi /= sum;

    //  The op's SUBJECT is gamma at exactly this composition, so a component at
    //  zero is the infinite-dilution value, not an absent one: the pair-span
    //  guard must read it (PO-01; thermo/PairAudit.H, InfiniteDilutionScope).
    PairSpanGuard::InfiniteDilutionScope infiniteDilution;
    const sVector g = thermo.activity().gamma(T, x);

    if (dict->found("output"))
    {
        const std::string outFile_ = dict->subDict("output")->lookupWord("file");
        records::refuseStandardsWrite("activityCoefficients", "file", outFile_);
        std::ofstream csv(outFile_);
        if (csv.is_open())
        {
            csv << "component,x,gamma\n";
            csv << std::setprecision(8);
            for (std::size_t i = 0; i < n; ++i)
                csv << thermo.comp(i).name() << "," << x[i] << "," << g[i] << "\n";
        }
    }

    for (std::size_t i = 0; i < n; ++i)
        diag_["gamma_" + thermo.comp(i).name()] = g[i];

    //  A MIXED-SOLVENT HENRY GROUP (C729 S5): the subject of a solute's gamma
    //  is its Henry constant in this solvent, so print H_i,mix with what it is
    //  made of -- each declared solvent's own H_i,j(T), the log-linear value
    //  sum x'_j ln H_i,j (the rule with g^E = 0) and g^E(x'')/RT -- from the
    //  ONE kernel call the package's K reads (HenryMixedSolventActivity::
    //  evaluate), never a second formula.  Units: Pa (mole-fraction basis).
    if (const auto* hm = thermo.activity().asHenryMixedSolvent())
    {
        const HenryMixture::Result r = hm->evaluate(T, x);
        const auto& solv = hm->solventIndices();
        scalar xS = 0.0;
        for (std::size_t j : solv) xS += x[j];
        std::cout << "  mixed-solvent Henry at T = " << T << " K over "
                  << hm->solventList() << "  (g^E(x'')/RT = "
                  << std::setprecision(6) << r.gE << ")\n";
        diag_["gE_over_RT"] = r.gE;
        for (std::size_t a = 0; a < hm->soluteNames().size(); ++a)
        {
            const std::string& su = hm->soluteNames()[a];
            scalar lnLin = 0.0;
            std::cout << "    " << su << ":";
            for (std::size_t b = 0; b < solv.size(); ++b)
            {
                const scalar Hj = hm->record(a, b).H(T);
                if (xS > 0.0) lnLin += x[solv[b]] / xS * std::log(Hj);
                std::cout << "  H(" << hm->solventNames()[b] << ") = "
                          << std::setprecision(6) << Hj / 1e6 << " MPa;";
                diag_["H_" + su + "_" + hm->solventNames()[b]] = Hj;
            }
            const scalar Hmix = std::exp(r.lnHmix[a]);
            std::cout << "  H_mix = " << Hmix / 1e6 << " MPa"
                      << "  (log-linear, g^E = 0: " << std::exp(lnLin) / 1e6
                      << " MPa)\n";
            diag_["Hmix_" + su] = Hmix;
            diag_["HmixLogLinear_" + su] = std::exp(lnLin);
        }
    }
    return 0;
}

} // namespace Choupo
