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
-------------------------------------------------------------------------------
    See AqueousIonActivity.H.
\*---------------------------------------------------------------------------*/

#include "propertyOps/AqueousIonActivity.H"

#include "core/Advisory.H"
#include "propertyOps/EvidencePartition.H"
#include "thermo/RecordResolver.H"
#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/ExtendedUNIQUAC.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"

#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <numeric>
#include <sstream>
#include <algorithm>
#include <stdexcept>

namespace Choupo {

int AqueousIonActivity::run(const DictPtr& dict, const ThermoPackage& /*thermo*/,
                            int verbosity)
{
    diag_.clear();
    const std::string modelName = dict->lookupWord("model");
    const std::string cation = dict->lookupWord("cation");
    const std::string anion  = dict->lookupWord("anion");
    const scalar T = dict->lookupScalarOrDefault("temperature", 298.15);

    const int zc = electrolyte::ionCharge(SpeciesId(cation));
    const int za = -electrolyte::ionCharge(SpeciesId(anion));
    if (zc <= 0 || za <= 0)
        throw std::runtime_error("ionActivity: '" + cation + "' must be a cation"
            " and '" + anion + "' an anion");
    const int g = std::gcd(zc, za);
    const int nuc = za / g, nua = zc / g;          // nu_c z_c = nu_a |z_a|
    const int nu = nuc + nua;

    auto model = electrolyte::AqueousActivity::New(modelName);
    //  The one salt asked about must be in the model's own records: with no
    //  record its coefficients count as zero, and the answer is the
    //  long-range term alone (Al2(SO4)3 at 1 mol/kg gave a_w = 1.057).
    if (model->needsPairRecord() && !model->pairComplexes(cation, anion).hasRecord)
        throw std::runtime_error("ionActivity: the model " + modelName + " has no"
            " parameter record for the pair " + cation + "-" + anion + ", so it has"
            " no answer for this salt.  Remedy: a record of the pair with its"
            " source, or another model that covers both ions.");
    //  A model whose excess Gibbs function carries its own temperature
    //  dependence (extended UNIQUAC) also gives L_phi, the apparent relative
    //  molal enthalpy, from the SAME function: one more column and the
    //  self-test.  Every other model's output is unchanged.
    const auto* euq = dynamic_cast<const electrolyte::ExtendedUNIQUAC*>(model.get());
    auto Lphi = [&](scalar m) -> scalar
    { return euq->apparentRelativeEnthalpy(T, cation, nuc, anion, nua, m); };

    scalar mFrom = 0.1, mTo = 6.0;
    std::size_t n = 30;
    if (dict->found("molality"))
    {
        auto md = dict->subDict("molality");
        mFrom = md->lookupScalarInOrDefault("from", mFrom, Dims::molality, "mol/kg");
        mTo   = md->lookupScalarInOrDefault("to",   mTo,   Dims::molality, "mol/kg");
        if (md->found("n"))
            n = std::max<std::size_t>(2, static_cast<std::size_t>(md->lookupScalar("n")));
    }

    struct Pt { scalar gamma, phi, aw; };
    auto stateAt = [&](scalar m)
    {
        electrolyte::IonState st;
        st.name = { cation, anion };
        st.charge = { scalar(zc), scalar(-za) };
        st.molality = { nuc * m, nua * m };
        st.I = 0.5 * (nuc * m * zc * zc + nua * m * za * za);
        st.T = T;
        return st;
    };
    auto at = [&](scalar m) -> Pt
    {
        const electrolyte::IonState st = stateAt(m);
        auto ar = model->evaluate(st, T);
        //  A charge-only model (Davies) gives gamma(z) and no gamma by name.
        auto lnGamma = [&](const std::string& ion, scalar z)
        { return std::log(ar.gammaNamed ? ar.gammaNamed(ion, z) : ar.gamma(z)); };
        Pt p;
        p.gamma = std::exp((nuc * lnGamma(cation, zc) + nua * lnGamma(anion, -za)) / nu);
        p.phi = ar.osmotic ? ar.osmotic() : 1.0;
        p.aw  = std::exp(-18.015e-3 * p.phi * nu * m);
        return p;
    };

    //  What the answer is worth, said before the table: a model with no
    //  osmotic coefficient, and the most concentrated state against the
    //  windows the model states (ionic strength, and its set's own).
    auto say = [&](const std::string& text)
    {
        AdvisoryLog::instance().add("model", "warning", "ionActivity", text);
        if (verbosity >= 1) std::cout << "  [ionActivity] " << text << "\n";
    };
    {
        const electrolyte::IonState top = stateAt(std::max(mFrom, mTo));
        if (!model->evaluate(top, T).osmotic)
            say("the model " + modelName + " gives no osmotic coefficient: phi = 1 and"
                " the water activity that follows from it are the ideal values");
        const auto domain = model->validityDomain();
        if (domain.beyond(top.I)) say(domain.sentence(top.I));
        const std::string note = model->domainNote(top);
        if (!note.empty()) say(note);
    }

    const std::string outFile = dict->subDict("output")->lookupWord("file");
    records::refuseStandardsWrite("ionActivity", "file", outFile);
    std::ofstream csv(outFile);
    if (!csv.is_open())
        throw std::runtime_error("ionActivity: cannot open output file");
    csv << "m,gamma_pm,phi,a_w" << (euq ? ",Lphi_Jmol" : "") << "\n"
        << std::scientific << std::setprecision(8);
    const scalar dm = (n > 1) ? (mTo - mFrom) / static_cast<scalar>(n - 1) : 0.0;
    for (std::size_t k = 0; k < n; ++k)
    {
        const scalar m = mFrom + dm * static_cast<scalar>(k);
        const Pt p = at(m);
        csv << m << "," << p.gamma << "," << p.phi << "," << p.aw;
        if (euq) csv << "," << Lphi(m);
        csv << "\n";
    }

    EvidencePartition::refuseOnNonFittingOp(dict, "ionActivity",
        "evaluates a curated activity model and compares it against a"
        " measured series; it fits nothing");

    if (dict->found("validation"))
    {
        auto v   = dict->subDict("validation");
        auto ds  = Dictionary::fromFile(v->lookupWord("dataset"));
        //  Two shapes of measured file: `<series> ( { m ..; gamma ..; phi ..; } ... )`
        //  (the evaluated NBS tables) or the columnar `columns (..); data (..);`
        //  (the curated evaluations under data/curation); both give rows of
        //  { m, gamma, phi }.
        std::vector<DictPtr> pts;
        if (v->found("series"))
            pts = ds->lookupDictList(v->lookupWord("series"));
        else
        {
            std::vector<std::string> cols;
            for (const auto& c : ds->lookupDictList("columns"))
                cols.push_back(c->lookupWord("name"));
            const auto flat = ds->lookupList("data");
            if (cols.empty() || flat.size() % cols.size() != 0)
                throw std::runtime_error("ionActivity: " + v->lookupWord("dataset")
                    + ": `data` is not a whole number of rows of "
                    + std::to_string(cols.size()) + " columns");
            for (std::size_t r = 0; r < flat.size() / cols.size(); ++r)
            {
                std::ostringstream row;
                row << std::setprecision(12);
                for (std::size_t k = 0; k < cols.size(); ++k)
                    row << cols[k] << " " << flat[r * cols.size() + k] << "; ";
                pts.push_back(Dictionary::fromString(row.str()));
            }
        }
        if (verbosity >= 2)
            std::cout << EvidencePartition::comparisonCaveat() << "\n";
        scalar gSum = 0.0, pSum = 0.0, lSum = 0.0;
        int gN = 0, pN = 0, lN = 0;
        //  phiL rows (measured L_phi) are read only for a model that gives
        //  L_phi; the dataset names their unit (`phiLUnit "cal/mol";`, the
        //  thermochemical calorie, 4.184 J, or "J/mol").
        scalar lUnit = 0.0;
        std::string lWord;
        if (euq && ds->found("phiLUnit"))
        {
            lWord = ds->lookupWord("phiLUnit");
            if (lWord == "cal/mol")     lUnit = 4.184;
            else if (lWord == "J/mol")  lUnit = 1.0;
            else throw std::runtime_error("ionActivity: phiLUnit '" + lWord
                + "' is neither \"cal/mol\" nor \"J/mol\"");
        }
        //  X2: `bands ( 1 6 );` splits the L_phi comparison at those
        //  molalities (Lphi_AAD_band<k>_Jmol, k = 0 below the first edge) and
        //  prints every row; absent, nothing of this is computed or said.
        std::vector<scalar> edges;
        if (v->found("bands")) edges = v->lookupList("bands");
        std::vector<scalar> bSum(edges.size() + 1, 0.0), bN(edges.size() + 1, 0.0);
        for (const auto& e : pts)
        {
            const scalar m = e->lookupScalar("m");   // mol/kg (the datasets' unit)
            if (m < mFrom || m > mTo) continue;
            if (lUnit > 0.0 && !edges.empty() && e->found("phiL"))
            {
                const scalar meas = lUnit * e->lookupScalarIn("phiL", Dims::molarEnergy, lWord), mod = Lphi(m);
                std::size_t k = 0;
                while (k < edges.size() && m > edges[k]) ++k;
                bSum[k] += std::fabs(mod - meas);
                bN[k]   += 1.0;
                if (verbosity >= 1)
                    std::cout << "  L_phi row  m " << std::setprecision(6) << m
                              << "  measured " << std::fixed << std::setprecision(1) << meas
                              << "  model " << mod << "  dev " << (mod - meas)
                              << " J/mol\n" << std::defaultfloat;
            }
            const Pt p = at(m);
            if (e->found("gamma"))
            { const scalar x = e->lookupScalar("gamma"); gSum += std::fabs(p.gamma - x) / x; ++gN; }
            if (e->found("phi"))
            { const scalar x = e->lookupScalar("phi");   pSum += std::fabs(p.phi - x) / x;   ++pN; }
            if (lUnit > 0.0 && e->found("phiL"))
            { lSum += std::fabs(Lphi(m) - lUnit * e->lookupScalarIn("phiL", Dims::molarEnergy, lWord)); ++lN; }
        }
        if (gN > 0)
        {
            diag_["gamma_AAD_pct"] = 100.0 * gSum / gN;
            diag_["gamma_nMeas"]   = scalar(gN);
            if (verbosity >= 1)
                std::cout << "  gamma_pm COMPARISON (" << modelName << ") vs "
                          << v->lookupWord("dataset")
                          << (v->found("series") ? " [" + v->lookupWord("series") + "]" : std::string())
                          << ": AAD " << std::fixed << std::setprecision(2)
                          << diag_["gamma_AAD_pct"] << " % over " << gN << " points\n";
        }
        if (pN > 0)
        {
            diag_["phi_AAD_pct"] = 100.0 * pSum / pN;
            diag_["phi_nMeas"]   = scalar(pN);
            if (verbosity >= 1)
                std::cout << "  osmotic phi COMPARISON (" << modelName << ") vs "
                          << v->lookupWord("dataset")
                          << (v->found("series") ? " [" + v->lookupWord("series") + "]" : std::string())
                          << ": AAD " << std::fixed << std::setprecision(2)
                          << diag_["phi_AAD_pct"] << " % over " << pN << " points\n";
        }

        for (std::size_t k = 0; k < bN.size() && !edges.empty(); ++k)
            if (bN[k] > 0.0)
            {
                const std::string key = "Lphi_AAD_band" + std::to_string(k) + "_Jmol";
                diag_[key] = bSum[k] / bN[k];
                diag_["Lphi_nMeas_band" + std::to_string(k)] = bN[k];
                if (verbosity >= 1)
                    std::cout << "  L_phi band " << k << " ("
                              << (k == 0 ? std::string("m <= ") + std::to_string(edges[0])
                                         : std::string("m > ") + std::to_string(edges[k - 1])
                                           + (k < edges.size() ? " to " + std::to_string(edges[k])
                                                               : std::string()))
                              << " mol/kg): AAD " << std::fixed << std::setprecision(1)
                              << diag_[key] << " J/mol over " << bN[k] << " points\n"
                              << std::defaultfloat;
            }
        if (lN > 0)
        {
            diag_["Lphi_AAD_abs_Jmol"] = lSum / lN;
            diag_["Lphi_nMeas"]        = scalar(lN);
            if (verbosity >= 1)
                std::cout << "  L_phi COMPARISON (" << modelName << ") vs "
                          << v->lookupWord("dataset")
                          << (v->found("series") ? " [" + v->lookupWord("series") + "]" : std::string())
                          << ": AAD " << std::fixed << std::setprecision(1)
                          << diag_["Lphi_AAD_abs_Jmol"] << " J/mol over " << lN << " points\n";
        }
    }

    diag_["gamma_pm_1m"] = at(1.0).gamma;
    diag_["gamma_pm_3m"] = at(3.0).gamma;
    diag_["phi_1m"]      = at(1.0).phi;
    diag_["aw_1m"]       = at(1.0).aw;

    if (euq)
    {
        diag_["Lphi_1m_Jmol"] = Lphi(1.0);
        diag_["Lphi_3m_Jmol"] = Lphi(3.0);
        const auto chk = euq->verify(verbosity);
        diag_["dev_euq_DHLL"]        = chk.devDHLL;
        diag_["dev_euq_gibbsDuhem"]  = chk.devGibbsDuhem;
        diag_["dev_euq_partialMolar"] = chk.devPartial;
        diag_["dev_euq_enthalpyFD"]  = chk.devEnthalpy;
    }
    return 0;
}

} // namespace Choupo
