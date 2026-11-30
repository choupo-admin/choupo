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
    Choupo::ElectrolyteMixingFit

Description
    electrolyteMixingFit -- regress the Pitzer (HMW) MIXING terms theta(M,N)
    and psi(M,N,X) of two like-sign ions M, N sharing the opposite ion X
    against measured SOLUBILITIES in the ternary salt + salt + water system
    (DEV.md 4c C570 slice S2).  The sibling of electrolyteFit (one salt,
    gamma_pm and phi, closed forms).

        {
            name     mix_NH4_Na_Cl;
            type     electrolyteMixingFit;
            ions     { like ( NH4 Na );  common Cl; }
            salts    ( { name NaCl;  solid halite; }
                       { name NH4Cl; solid salammoniac; } );
            dataset  "constant/experiments/NaCl-NH4Cl-water-Farelo2005-T1.dat";
            window   { Tmin 293.15 K;  Tmax 303.15 K; }   // optional
            free     ( theta psi );                       // theta | psi | both
            heldOut  ( { column level_molkg; equals 2.566; }
                       { Tmin 301.15 K; Tmax 303.15 K; }
                       { dataset "constant/experiments/...-T3.dat"; } );
            grade    { limits_pct ( 1 2 5 );  maxCondition 1e4; }
            source   "Farelo, Fernandes & Avelino, J. Chem. Eng. Data 50 (2005) 1470, Table 1";
            proposal { theta "theta.NH4-Na.proposal.dat";
                       psi   "psi.NH4-Na-Cl.proposal.dat"; }
        }

    THE DATASET is a plain table (the form the transcriptions under
    data/curation/mixing/ keep): a comment header, one line of column names,
    then one row per measured saturation point.  Columns read: `T_K`; one
    `m_<salt>_molkg` per entry of `salts` (mol per kg of water, the published
    unit); `solid`, the saturating phase, written with the salt's `name` (an
    invariant point `A+B` gives one residual per solid).  Any other column is
    kept as text and can be named by a `heldOut { column; equals; }` rule.

    THE MODEL IS THE ENGINE'S OWN.  Each row's ion totals are speciated by
    electrolyte::SpeciationSolver on PitzerHMW (pH solved) and the residual is

        r_i = ln IAP_solid(i) - ln K_solid(T_i) = ln(10) * SI_solid(i)

    with the trial theta / psi applied through PitzerHMW::ScopedMixingOverride
    -- no second copy of the HMW sums.  r is LINEAR in theta and psi (for an
    anhydrous salt M_a X_b:  dr/dtheta = 2 a m_N,
    dr/dpsi = m_N (a m_X + b m_M)), so three engine evaluations per row
    (both zero, a step in each) give the whole problem and the search is ONE
    weighted linear least-squares step (fitAlgebra::solveDamped, lambda 0).
    As its own check the engine is linearised again AT the result and the
    step repeated until it moves nothing: the departure of the engine from
    the straight line and what the second step moved are printed (not zero
    when an ion is a weak acid: NH4+ shifts parts in 1e5 of itself to NH3 as
    its gamma changes); the closed form above is held to the engine row by
    row and printed too.

    THE WEIGHT of a row is 1 / (dr / d ln m_sat) (one more evaluation), so
    the objective is the relative solubility error in the paper's own
    quantity.  No saturation solve inside the fit.

    HELD FIXED, each announced: both single-salt pair records; logK25 and
    K(T) of each solid EXACTLY as the records have them (never fitted here,
    never refitted on ternary rows); a parameter not in `free` keeps its
    record value.  A row with no co-salt (a pure-salt binary row) cannot see
    theta or psi: its residual is PRINTED, not absorbed, and it is not fitted.

    REPORTED IN THE MEASURED QUANTITY.  After the fit each row's saturation
    molality is re-solved at the fitted values (a secant on ln m of the
    saturating salt, co-salt and T as measured) and compared with the paper;
    the grade is on the largest relative error.  Held-out rows (by a column
    value, a temperature band, or a whole dataset) are never handed to the
    fitter and are graded the same way, labelled by the rule that held them.

    IDENTIFIABILITY: standard errors, the theta-psi correlation, the
    condition number of the column-scaled normal matrix (above
    `maxCondition`: refused), and the fit repeated on each solid's field
    alone -- two sets that disagree beyond their uncertainties say that a
    single-salt surface or a K(T) is leaking into the mixing terms, and the
    grade is `refused`.

    SPECIATION HONESTY: a row in which more than 1e-3 of a master total has
    left the free ion is refused, naming the species.

    `planted { theta <v>; psi <v>; }` is the fitter's SELF-TEST: every
    measured saturation molality is REPLACED by the engine's own under the
    planted values, announced, and the fit must return them.  It refuses to
    run beside `proposal {}`: a record regressed on planted data would be a
    fabricated record.

    THE PROPOSAL: one case-local record per fitted term, in the catalogue's
    form (recordType electrolyteMixingParameter) with `validity {}` from the
    fitted rows and `provenance {}` naming the FIELD it describes (`value`),
    the evidence by role and the grade.  Never written under data/standards.

\*---------------------------------------------------------------------------*/

#pragma once

#include "PropertyOperation.H"

#include <map>
#include <string>
#include <vector>

namespace Choupo
{

class ElectrolyteMixingFit : public PropertyOperation
{
public:
    const std::string& type() const override
    { static const std::string t = "electrolyteMixingFit"; return t; }

    int run(const DictPtr& dict, const ThermoPackage& thermo, int verbosity) override;

    std::map<std::string, scalar> diagnostics() const override { return diag_; }

    std::vector<std::string> headline() const override
    {
        std::vector<std::string> h;
        for (const char* k : { "param_theta", "param_psi", "inSample_max_pct",
                               "heldOut_max_pct" })
            if (diag_.count(k)) h.push_back(k);
        return h;
    }

private:
    std::map<std::string, scalar> diag_;
};

} // namespace Choupo
