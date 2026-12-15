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
    Choupo::HenryMixedSolventActivity

Description
    The Henry-aware DECORATOR of a liquid's activity model (C729 S2; Theory
    Guide sec:henry-mixed).  A `solutes` group declared inside a gammaPhi or
    gammaGamma liquid installs it around the phase's own model:

        solute i of the group   gamma_i = H_i,mix(T, x) / H_i,r(T)
        every other component   gamma_k = gamma_k^eff(T, x)   (model at x''
                                          plus the Gibbs-Duhem partner term)

    with H_i,mix, the partner and the domain from the ONE kernel
    (thermo/henrysLaw/HenryMixture.H).  The solute's liquid reference
    fugacity is H_i,r(T) (r = the first declared solvent; a normalisation,
    never a key), so  f_i = x_i gamma_i H_i,r = x_i H_i,mix  and every
    consumer that works on (gamma, reference fugacity) works unchanged.

    The INNER model is built on the REDUCED component list (the group's
    solutes removed): a group-contribution model is never asked for the gas's
    groups and no solute-solvent pair is "defaulted to ideal".  The decorator
    owns the one index map.

    modelName() is `henryMixedSolvent(<inner>)`, NEVER "ideal": with an
    ideal inner model gamma_i still varies with the solvent composition.

    Dictionary (written by the builder, never by a case):

        model     henryMixedSolvent;
        solutes   ( H2 );
        solvents  ( aniline water );
        inner     { model UNIQUAC; ... }       // the phase's own model

    Load conditions refused by name here: a solute or solvent that is not a
    component, a solvent that is also a solute, a missing (solute, solvent)
    record, a record with v_inf or margulesA (no mixing rule for either).

    Caloric partner (C729 S3, design sec. 1.5): hHenry(T, x) is the MEASURED
    heat of moving each solute from the reference solvent r to the mixed
    solvent, sum_i x_i (sum_j x'_j DeltaH_i,j - DeltaH_i,r), from the
    records' dissolution enthalpies; the package adds it OUTSIDE the
    calorimetric gate.  excessEnthalpy(T, x) is the UNFITTED part,
    (x_S+ - x_H) h^E_inner(T, x''), and calorimetricFit() forwards the inner
    model's, so that part enters a balance exactly when the inner model's
    own h^E would.
\*---------------------------------------------------------------------------*/

#pragma once

#include "ActivityModel.H"
#include "thermo/henrysLaw/HenryMixture.H"
#include "thermo/henrysLaw/HenrysLaw.H"

#include <memory>
#include <string>
#include <vector>

namespace Choupo {

class HenryMixedSolventActivity : public ActivityModel
{
public:
    HenryMixedSolventActivity(const DictPtr& dict,
                              const std::vector<Component>& components);

    std::size_t n() const override { return n_; }
    sVector gamma(scalar T_K, const sVector& x) const override;
    const std::string& modelName() const override { return modelName_; }

    std::string notCertifiableReason() const override;
    //  The inner model's gate (C729 S3): the unfitted h^E rides on it.
    bool calorimetricFit() const override { return inner_->calorimetricFit(); }
    //  (x_S+ - x_H) h^E_inner(T, x''), J/mol of liquid.
    scalar excessEnthalpy(scalar T_K, const sVector& x) const override;
    //  The measured heat of the solvent change, J/mol of liquid (0 with one
    //  declared solvent and no spectator, bitwise).
    scalar hHenry(scalar T_K, const sVector& x) const;
    std::vector<std::string> requiredComponentProperties() const override
    { return inner_->requiredComponentProperties(); }
    const HenryMixedSolventActivity* asHenryMixedSolvent() const override
    { return this; }

    //  ---- what the package and its consumers read -------------------------
    bool isSolute(std::size_t i) const { return i < n_ && soluteSlot_[i] >= 0; }
    const std::vector<std::string>& soluteNames()  const { return soluteNames_; }
    const std::vector<std::string>& solventNames() const { return solventNames_; }
    const std::vector<std::size_t>& solventIndices() const { return roles_.solvents; }
    //  Components that are neither a group solute nor a declared solvent.
    std::vector<std::string> spectatorNames() const;
    //  "(aniline, water)"
    std::string solventList() const;

    //  The record of (solute i, declared solvent slot j).
    const HenrysLaw& record(std::size_t i, std::size_t j) const;
    //  H_i,r(T), Pa: the composition-free liquid reference fugacity.
    scalar referenceFugacity(std::size_t i, scalar T_K) const;
    //  The kernel's full answer at (T, x): ln H_i,mix, gamma, partner, domain.
    HenryMixture::Result evaluate(scalar T_K, const sVector& x) const;
    //  A CONVERGED liquid outside the dilute convention is refused by name.
    void requireInDomain(scalar T_K, const sVector& x,
                         const std::string& where) const;
    //  The declared solvent with the largest mole fraction in this liquid
    //  (full-list index); the first declared one when none is present.
    std::size_t dominantSolvent(const sVector& x) const;

    const ActivityModel& inner() const { return *inner_; }

private:
    std::size_t n_ = 0;
    std::string modelName_;
    std::vector<std::string> names_;
    std::vector<std::string> soluteNames_, solventNames_;
    HenryMixture::Roles roles_;
    std::vector<int> soluteSlot_;                 // full index -> solute slot, -1
    std::vector<std::vector<HenrysLaw>> records_; // [solute slot][solvent slot]
    std::unique_ptr<ActivityModel> inner_;
};

} // namespace Choupo
