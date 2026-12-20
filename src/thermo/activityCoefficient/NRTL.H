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
Class
    Choupo::NRTL

Description
    Non-Random Two-Liquid activity-coefficient model (Renon & Prausnitz,
    1968).  For each ordered pair (i,j):

        τ_ij = a_ij + b_ij / T          τ_ii = 0
        G_ij = exp( -α_ij τ_ij )        G_ii = 1     α_ii = 0

    The activity coefficient of component i in a mixture of composition x is:

        ln γ_i = Σ_j τ_ji G_ji x_j / Σ_k G_ki x_k
               + Σ_j [ x_j G_ij / Σ_k G_kj x_k ]
                   ·{ τ_ij - Σ_k τ_kj G_kj x_k / Σ_l G_lj x_l }

    The non-randomness parameter α is symmetric (α_ij = α_ji).
    Typical α values: 0.20–0.47.

Optional TERNARY TERM (Connemann et al. 1990; Keil et al. 1994, as printed
    in Mueller & Marquardt 1997, Ind. Eng. Chem. Res. 36, 5410, Appendix eq 4):
    the dimensionless interaction parameter of the pair (i,j) gains a
    composition-dependent part,

        τ'_ij = τ_ij + Σ_k x_k Δg_ijk / (R T)       (k distinct from i, j)

    and G^E/RT is the SAME NRTL sum with τ' (and G' = exp(-α τ')).  ln γ_i is
    the exact derivative of n·G^E/RT with τ' a function of the mole numbers
    (Theory Guide, \\ref{sec:nrtl-ternary}); with no `ternaryTerms` declared
    the code path is the plain NRTL above, bit for bit.  The Δg_ijk (J/mol)
    are CASE-CARRIED:

        ternaryTerms ( { i ethanol; j water; k cyclohexane; dg 5789.98; } );

Dictionary form:

        activityModel
        {
            model       NRTL;
            pairs
            (
                {
                    i         ethanol;     // component name in thermoPackage
                    j         water;
                    a_ij     -0.8009;      // τ_ij = a_ij + b_ij / T
                    b_ij      246.18;      // [K]
                    a_ji      3.4578;
                    b_ji     -586.0809;
                    alpha     0.30;
                }
                //... more pairs for >2 components
            );
        }

\*---------------------------------------------------------------------------*/

#pragma once

#include "ActivityModel.H"
#include "thermo/PairAudit.H"
#include "thermo/ThermoPackage.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo {

class NRTL : public ActivityModel
{
public:
    // The model needs the component-name -> index map from the thermo
    // package so it can resolve `i` and `j` words in the dictionary.
    NRTL(const DictPtr& dict, const std::vector<std::string>& componentNames);

    std::size_t n() const override { return n_; }
    sVector gamma(scalar T_K, const sVector& x) const override;

    //  The extended form: n G^E / RT as the function the analytic ln gamma
    //  differentiates (used by the proof against finite differences).
    //  `nMol` are mole NUMBERS (any scale; x = n / sum n).
    scalar nGE_RT(scalar T_K, const sVector& nMol) const;
    bool hasTernaryTerms() const { return !dgMat_.empty(); }

    const std::string& modelName() const override { return name_; }

    //  Analytic d ln gamma / dx and d ln gamma / dT (C545; Theory Guide
    //  sec:nrtlDerivatives).  Convention in ActivityModel.H.
    //  With ternary terms lnGammaDerivatives differences nG^E: not analytic.
    bool hasAnalyticDerivatives() const override { return !hasTernaryTerms(); }
    void lnGammaDerivatives(scalar T_K, const sVector& x,
                            sVector& dlng_dn, sVector& dlng_dT) const override;

    //  Interval enclosure of ln gamma over a box (C550 S2b1; convention in
    //  ActivityModel.H; Theory Guide sec:stability-certificate).  Plain NRTL
    //  only: with `ternaryTerms` the model answers "not certifiable".
    std::string notCertifiableReason() const override;
    void lnGammaInterval(scalar T_K, const std::vector<Interval>& x,
                         std::vector<Interval>& lnGamma,
                         std::vector<Interval>& excessPart) const override;

    //  THE UNIT OF EACH PAIR PARAMETER THIS MODEL READS (DEV.md 4c C172),
    //  declared once, beside the formula that gives it its unit (the .cpp).
    //  A fit publishes it for a fitted pair parameter; a key absent here has
    //  no declared unit and none is published.  Never read off the key's
    //  spelling: `b_ij` is kelvin in NRTL and a pure number in UNIQUAC.
    static const std::map<std::string, std::string>& pairParameterUnits();

private:
    std::size_t n_;
    // active-set mask (empty/all-true = no domain declared)
    std::vector<bool> activeMask_;
    inline static const std::string name_ = "NRTL";

    // Pair parameter matrices (n × n), row-major.
    bool calFitAll_ = true;      // AND over pairs: measured-H_E refit flag
    std::vector<scalar> aMat_;   // a_ij
    std::vector<scalar> bMat_;   // b_ij  [K]
    std::vector<scalar> alphaMat_;
    // Ternary terms Δg_ijk [J/mol], (i*n+j)*n+k; EMPTY = plain NRTL.
    std::vector<scalar> dgMat_;
    sVector gammaTernary(scalar T_K, const sVector& x) const;

    // The declared temperature span of each pair RECORD, read at gamma().
    PairSpanGuard spanGuard_;

    // Helper indexing
    scalar a    (std::size_t i, std::size_t j) const { return aMat_    [i*n_ + j]; }
    scalar b    (std::size_t i, std::size_t j) const { return bMat_    [i*n_ + j]; }
    scalar alpha(std::size_t i, std::size_t j) const { return alphaMat_[i*n_ + j]; }

public:
    // True only when every resolved pair carries `calorimetricFit true;`
    // (ideal-defaulted pairs count as unfitted).  Gates excessEnthalpy.
    bool calorimetricFit() const override { return calFitAll_; }

private:
};

} // namespace Choupo
