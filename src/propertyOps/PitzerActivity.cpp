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

#include "core/Advisory.H"
#include "PitzerActivity.H"

#include "core/Constants.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"
#include "EvidencePartition.H"
#include "EvidencePartition.H"

#include "thermo/RecordResolver.H"
#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <stdexcept>

namespace Choupo {

int PitzerActivity::run(const DictPtr& dict, const ThermoPackage& /*thermo*/, int verbosity)
{
    diag_.clear();
    const std::string cation = dict->lookupWord("cation");
    const std::string anion  = dict->lookupWord("anion");

    // Charges, stoichiometry and Pitzer parameters from the curated catalogue.
    PitzerSingleSalt model = electrolyte::loadSalt(cation, anion);

    // Temperature [K] -- the model is T-dependent (A_phi(T) via eps_w(T)/rho_w(T));
    // defaults to 25 C so a bench with no `temperature` reads the 25 C curve.
    const scalar T = dict->lookupScalarOrDefault("temperature", 298.15);
    // T-validity is the RECORD's (EL-02): the same call, the same line and the
    // same once-per-run entry as the package route and the pitzerHMW route
    // (ElectrolyteTemperatureSpan.H).  The structured advisory lands in the
    // result JSON regardless of verbosity (#101); the console line is its
    // presentation.
    model.span.check(T);

    // -- molality grid --------------------------------------------------------
    scalar mFrom = 0.1, mTo = 6.0;
    std::size_t n = 30;
    if (dict->found("molality"))
    {
        auto md = dict->subDict("molality");
        mFrom = md->lookupScalarInOrDefault("from", mFrom, Dims::molality, "mol/kg");   // bare = mol/kg (C454 family 9)
        mTo   = md->lookupScalarInOrDefault("to",   mTo, Dims::molality, "mol/kg");
        if (md->found("n")) n = std::max<std::size_t>(2, static_cast<std::size_t>(md->lookupScalar("n")));
    }

    // -- output ---------------------------------------------------------------
    const std::string outFile_ = dict->subDict("output")->lookupWord("file");
    records::refuseStandardsWrite("pitzerActivity", "file", outFile_);
    std::ofstream csv(outFile_);
    if (!csv.is_open())
        throw std::runtime_error("pitzerActivity: cannot open output file");
    // L_phi by the universal identity (the slice-1 FD, J/mol salt).  TWO
    // curves on purpose: the FITTED kernel (catalogue T-slots) and the
    // ANCHORED one (slots zeroed -- Gibbs-Helmholtz-consistent but
    // calorimetrically uncalibrated).  Their split IS the lesson: beyond the
    // Debye-Huckel tail only the calorimetric fit tracks the measured curve.
    PitzerSingleSalt anchored = model;
    anchored.dbeta0_dT = anchored.dbeta1_dT = anchored.dCphi_dT = anchored.dbeta2_dT = 0.0;
    anchored.spForm = false;                       // the full SP77 form too
    auto Lphi = [&](const PitzerSingleSalt& k_, scalar m) -> scalar
    { return k_.Lphi(m, T); };   // ONE implementation: the kernel's own

    csv << "m,gamma_pm,phi,a_w,L_phi_fit,L_phi_anchored\n";
    csv << std::scientific << std::setprecision(8);
    PublishedTable tab;
    tab.name = "curve";
    tab.description = "one row per molality: the mean ionic activity coefficient, the osmotic coefficient, the water activity and the apparent relative molar enthalpy L_phi (fitted and anchored kernels)";
    tab.columns = { { "m", "mol/kg" }, { "gamma_pm", "-" }, { "phi", "-" }, { "a_w", "-" },
                    { "L_phi_fit", "J/mol" }, { "L_phi_anchored", "J/mol" } };
    const scalar dm = (n > 1) ? (mTo - mFrom) / static_cast<scalar>(n - 1) : 0.0;
    for (std::size_t k = 0; k < n; ++k)
    {
        const scalar m = mFrom + dm * static_cast<scalar>(k);
        csv << m << "," << model.gammaPM(m, T) << "," << model.osmoticCoefficient(m, T)
            << "," << model.waterActivity(m, T)
            << "," << Lphi(model, m) << "," << Lphi(anchored, m) << "\n";
        tab.rows.push_back({ m, model.gammaPM(m, T), model.osmoticCoefficient(m, T),
                             model.waterActivity(m, T), Lphi(model, m), Lphi(anchored, m) });
    }
    tables_.clear();
    tables_.push_back(std::move(tab));

    // -- optional VALIDATION vs a measured L_phi dataset -----------------------
    //   validation { dataset "constant/experiments/...dat"; series naoh; }
    // Explicit and glass-box: the op names the file + the series it compares
    // against, computes the AAD at the MEASURED molalities inside the scan
    // window (skipping the near-zero band |meas| < 50 cal/mol -- the curve
    // crosses zero; a ratio there is noise), prints it aloud and emits it as
    // diagnostics so the golden master locks it.
    //  R5: this operation EVALUATES curated Pitzer parameters -- it fits
    //  nothing -- so a FIT / HELD-OUT partition cannot mean here what it
    //  means on a fit.  Refuse the declaration rather than parse and drop it.
    EvidencePartition::refuseOnNonFittingOp(dict, "pitzerActivity",
        "evaluates Pitzer parameters read from the curated catalogue and"
        " compares them against a measured series");

    if (dict->found("validation"))
    {
        auto v   = dict->subDict("validation");
        auto ds  = Dictionary::fromFile(v->lookupWord("dataset"));
        auto pts = ds->lookupDictList(v->lookupWord("series"));
        if (verbosity >= 2)
            std::cout << EvidencePartition::comparisonCaveat() << "\n";
        const scalar CALORIE = 4.184;
        // The fit's data window (the calorimetric contract): in-window points
        // make the headline AAD; beyond it the comparison is an EXTRAPOLATION
        // and is reported SEPARATELY (one blended number would mislead).
        scalar wLo = mFrom, wHi = mTo;
        if (v->found("window"))
        {
            auto w = v->lookupList("window");
            if (w.size() == 2) { wLo = w[0]; wHi = w[1]; }
        }
        scalar sumRel = 0.0, sumAbs = 0.0, extrapMax = 0.0, extrapAtM = 0.0;
        int nRel = 0, nAbs = 0, nExtrap = 0;
        // gamma_pm / osmotic phi points (e.g. Hamer & Wu 1972 evaluated tables):
        //   { m 0.1; gamma 0.778; }   { m 1.0; phi 0.936; }
        scalar gSum = 0.0, pSum = 0.0; int gN = 0, pN = 0;
        for (const auto& e : pts)
        {
            const scalar m = e->lookupScalarIn("m", Dims::molality, "mol/kg");   // mol/kg (C454 family 9)
            if (m < mFrom || m > mTo) continue;
            if (e->found("gamma") && m >= wLo && m <= wHi)
            {
                const scalar meas = e->lookupScalar("gamma");
                gSum += std::fabs(model.gammaPM(m, T) - meas) / meas; ++gN;
            }
            if (e->found("phi") && m >= wLo && m <= wHi)
            {
                const scalar meas = e->lookupScalar("phi");
                pSum += std::fabs(model.osmoticCoefficient(m, T) - meas) / meas; ++pN;
            }
            if (!e->found("phiL")) continue;
            const scalar meas = e->lookupScalarIn("phiL", Dims::molarEnergy, "cal/mol") * CALORIE;   // bare = cal/mol, then -> J/mol (C454 family 15: a declared unit is converted ONCE)
            const scalar pred = Lphi(model, m);
            const scalar dev  = std::fabs(pred - meas);
            if (m >= wLo && m <= wHi)
            {
                sumAbs += dev; ++nAbs;
                if (std::fabs(meas) >= 50.0 * CALORIE)
                { sumRel += dev / std::fabs(meas); ++nRel; }
            }
            else
            {
                ++nExtrap;
                if (dev > extrapMax) { extrapMax = dev; extrapAtM = m; }
            }
        }
        if (gN > 0)
        {
            diag_["gamma_AAD_pct"] = 100.0 * gSum / gN;
            diag_["gamma_nMeas"]   = static_cast<scalar>(gN);
            if (verbosity >= 1)
                std::cout << "  gamma_pm COMPARISON vs " << v->lookupWord("dataset")
                          << " [" << v->lookupWord("series") << "]: AAD "
                          << std::fixed << std::setprecision(2) << (100.0 * gSum / gN)
                          << " % over " << gN << " points\n";
        }
        if (pN > 0)
        {
            diag_["phi_AAD_pct"] = 100.0 * pSum / pN;
            diag_["phi_nMeas"]   = static_cast<scalar>(pN);
            if (verbosity >= 1)
                std::cout << "  osmotic phi COMPARISON vs " << v->lookupWord("dataset")
                          << " [" << v->lookupWord("series") << "]: AAD "
                          << std::fixed << std::setprecision(2) << (100.0 * pSum / pN)
                          << " % over " << pN << " points\n";
        }
        if (nAbs > 0)
        {
            const scalar relPct = (nRel > 0) ? 100.0 * sumRel / nRel : 0.0;
            diag_["Lphi_AAD_rel_pct"]  = relPct;
            diag_["Lphi_AAD_abs_Jmol"] = sumAbs / nAbs;
            diag_["Lphi_nMeas"]        = static_cast<scalar>(nAbs);
            if (verbosity >= 1)
                std::cout << "  L_phi COMPARISON vs " << v->lookupWord("dataset")
                          << " [" << v->lookupWord("series") << "], window "
                          << wLo << "-" << wHi << " mol/kg: rel-AAD "
                          << std::fixed << std::setprecision(2) << relPct
                          << " % (" << nRel << " pts, near-zero skipped), abs-AAD "
                          << std::setprecision(1) << (sumAbs / nAbs)
                          << " J/mol over " << nAbs << " points\n";
        }
        if (nExtrap > 0)
        {
            diag_["Lphi_extrap_maxdev_Jmol"] = extrapMax;
            if (verbosity >= 1)
                std::cout << "  L_phi EXTRAPOLATION beyond the window: " << nExtrap
                          << " measured points; worst deviation "
                          << std::fixed << std::setprecision(0) << extrapMax
                          << " J/mol at m = " << std::setprecision(1) << extrapAtM
                          << " -- the fit is NOT data-backed there.\n";
        }
    }

    // -- KPIs for the golden master (word-char keys; lock the curve shape) -----
    diag_["gamma_pm_1m"] = model.gammaPM(1.0, T);
    diag_["gamma_pm_3m"] = model.gammaPM(3.0, T);
    diag_["phi_1m"]      = model.osmoticCoefficient(1.0, T);
    diag_["aw_1m"]       = model.waterActivity(1.0, T);

    if (verbosity >= 2)
        std::cout << "pitzerActivity: " << cation << "/" << anion
                  << " (nu " << model.nu_c << ":" << model.nu_a << ", "
                  << std::fixed << std::setprecision(1) << (T - 273.15)
                  << " C), m = " << std::setprecision(2)
                  << mFrom << "-" << mTo << " mol/kg, " << n << " pts.  gamma_pm(1.0) = "
                  << std::setprecision(4) << model.gammaPM(1.0, T) << "\n";
    return 0;
}

std::string PitzerActivity::defaultViews(const std::string& op) const
{
    if (tables_.empty() || tables_[0].rows.empty()) return {};
    return "{ name activity; type series; op " + op + "; table curve; x m; y ( gamma_pm phi ); style lines;"
           " title \"" + op + ": mean ionic activity coefficient and osmotic coefficient against molality (Pitzer)\";"
           " xAxis { label \"molality, m\"; } yAxis { label \"gamma_pm, phi\"; } }\n"
           "{ name waterActivity; type series; op " + op + "; table curve; x m; y ( a_w ); style lines;"
           " title \"" + op + ": water activity against molality\"; xAxis { label \"molality, m\"; } yAxis { label \"a_w\"; } }\n"
           "{ name enthalpy; type series; op " + op + "; table curve; x m; y ( L_phi_fit L_phi_anchored ); style lines;"
           " title \"" + op + ": apparent relative molar enthalpy L_phi -- the calorimetrically fitted kernel and the anchored one\";"
           " xAxis { label \"molality, m\"; } yAxis { label \"L_phi\"; } }\n";
}
} // namespace Choupo
