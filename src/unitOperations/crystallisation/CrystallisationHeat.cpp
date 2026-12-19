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
    The body moved VERBATIM (2026-07-11, energy phase (d)) from the static
    crystHeatPerMol in Crystalliser.cpp, so the steady unit's behaviour is
    byte-identical; only the SatState fields it read became parameters.
\*---------------------------------------------------------------------------*/

#include "thermo/phase/PurePhase.H"
#include "CrystallisationHeat.H"

#include "thermo/Component.H"
#include "thermo/ThermoPackage.H"
#include "thermo/electrolyte/ElectrolyteModel.H"
#include "thermo/heatCapacity/HeatCapacityModel.H"

#include <algorithm>
#include <cmath>

namespace Choupo {

scalar crystallisationHeatPerMol(const ThermoPackage& thermo,
                                 std::size_t          iSolute,
                                 bool                 useElec,
                                 bool                 mixedSolvent,
                                 scalar               mFrom,
                                 scalar               mTo,
                                 scalar               T_op,
                                 scalar               dHcrystConstant,
                                 std::string&         source)
{
    if (useElec
        && thermo.electrolyte().dissolutionEnthalpy() != 0.0)
    {
        const auto& el = thermo.electrolyte();
        // BASE: the salt at infinite dilution less the crystal, at T_op, both
        // read from the doors the stream table reads (the aqueous ion
        // reference, the pure-phase solid).  At 298.15 K it is the record's
        // dissolutionEnthalpy; away from it the difference carries
        // INT (Sum nu cpAq - Cp_crystal) dT, because both legs do.
        const Component& c = thermo.comp(iSolute);
        scalar dH = 0.0;
        if (el.hasAqueousReference() && c.hasCpSolid()
            && (c.hasDissolutionAnchor() || c.hasRung("pureSolid")))
        {
            dH = el.aqueousSaltEnthalpy(0.0, T_op) - PurePhase::of(c, "solid").h(T_op);
            source = "h_aq(infinite dilution) - h_crystal at T_op, the stream"
                     " enthalpies' own legs (dissolutionEnthalpy at 298.15 K)";
        }
        else
        {
            dH = el.dissolutionEnthalpy();
            source = "dH_soln_inf (electrolyte dissolutionEnthalpy, ion-derived)";
            if (std::abs(T_op - 298.15) > 1.0e-9)
                source += "  ** at 298.15 K: the record cannot carry the crystal"
                          " to T_op (no solidHeatCapacity {}), so the duty omits"
                          " (Sum nu cpAq - Cp_crystal)(T_op - 298.15 K) **";
        }
        // FINITE-CONCENTRATION correction L2_bar(m_sat): ONLY when the Pitzer
        // T-slots are calorimetrically fitted AND the path is aqueous (the
        // mixed-solvent L_phi is its own future fit).
        //  MIXED SOLVENT: the finite-concentration correction is DROPPED, and
        //  the basis must say so.  L_phi is fitted on the aqueous surface, and
        //  its mixed-solvent counterpart is a named future fit -- so skipping
        //  it here is right.  What was wrong is that `source` went on reading
        //  "dH_soln_inf (electrolyte dissolutionEnthalpy, ion-derived)", the
        //  same string an aqueous case with no fit at all produces.  That
        //  string travels into every duty record's basis, so a drowning-out
        //  campaign recorded a heat whose omitted correction was invisible in
        //  the record that exists to explain it.
        if (mixedSolvent && el.calorimetricFit())
            source += "  ** L2_bar(m_sat) NOT applied: the calorimetric L_phi"
                      " fit is aqueous and the solvent is mixed (its"
                      " mixed-solvent counterpart is an unfitted gap) **";
        if (!mixedSolvent && el.calorimetricFit())
        {
            //  The crop leaves a liquor that goes from mFrom to mTo, so the
            //  heat per mole of crystal is the INTEGRAL one,
            //      [m L_phi(m)] from mTo to mFrom / (mFrom - mTo),
            //  the mean of L2_bar = d(m L_phi)/dm over the crop, which is the
            //  difference the stream enthalpies carry.  A crop that does not
            //  move the molality leaves at L2_bar(mTo).
            const bool finite = std::abs(mFrom - mTo) > 1.0e-4 * mTo;
            dH += finite
                ? (mFrom * el.apparentMolarEnthalpy(mFrom, T_op)
                   - mTo * el.apparentMolarEnthalpy(mTo, T_op)) / (mFrom - mTo)
                : el.partialMolarRelativeEnthalpy(mTo, T_op);
            source += finite
                ? " + mean L2_bar over the crop, " + std::to_string(mFrom) + " to "
                  + std::to_string(mTo) + " mol/kg (calorimetric fit)"
                : std::string(" + L2_bar(m_liquor) (calorimetric fit)");
            const scalar mMax = el.lphiValidityMax(), mHigh = std::max(mFrom, mTo);
            if (mMax > 0.0 && mHigh > mMax)
                source += "  ** EXTRAPOLATED: " + std::to_string(mHigh)
                        + " mol/kg > fit window " + std::to_string(mMax)
                        + " mol/kg **";
        }
        return dH;
    }
    // NON-electrolyte (molecular-solute) path.  When the solute carries an
    // aqueous-solution tier (solution/<solute>-<solvent>.dat), the heat of
    // crystallisation EMERGES as the dissolution endotherm released on
    // crystallising: dH_cryst = +dHsoln (dissolution sign).  This is the SAME
    // sourced number the elements-datum stream balance reads through
    // H_liquid_formation -- so the unit duty Q and the stream dH reconcile
    // from one value, instead of the dHcryst placeholder (the `dHcryst 0.0;`
    // that wrongly asserted athermal crystallisation).
    if (!useElec)
    {
        if (auto dHsoln = thermo.dHsolnForSolute(iSolute))
        {
            // Heat RELEASED on crystallising at T_op = +dHsoln, PLUS the
            // Cp-path correction (cp_aq - cp_solid)*(T_op - 298): the dissolved
            // species reached T_op accumulating cp_aq from 298 K, while the
            // crystal carries only cp_solid from 298 K, so crystallisation also
            // releases that sensible-Cp difference.  This makes the unit duty
            // EXACTLY reconcile with the elements-datum stream balance (which
            // puts the crystal on the solid rung Hf + INT cp_solid and the
            // dissolved solute on the aqueous rung Hf + dHsoln + INT cp_aq).
            const Component& c = thermo.comp(iSolute);
            scalar cpCorr = 0.0;
            if (c.hasCpSolid() && c.hasCpLiquid())
            {
                const scalar cpAq    = c.cpLiquid().Cp(T_op);   // dissolved-solute Cp
                const scalar cpSolid = PurePhase::of(c, "solid").cp(T_op);
                cpCorr = (cpAq - cpSolid) * (T_op - 298.15);
            }
            source = "solution tier (dH_cryst = +dHsoln + (cp_aq-cp_solid)*(T-298), "
                     "data/standards/solution/)";
            return *dHsoln + cpCorr;
        }
        source = "solubility-curve dHcryst";
        // A DECLARED simplification confesses itself: an asserted/disabled
        // dHcryst (an intentional value, e.g. 0) is NOT measured chemistry --
        // say so, so the zero duty cannot pass as a physical result.
        const std::string& org = thermo.comp(iSolute).dHcrystOrigin();
        if (!org.empty())
            source += " [" + org + ": a DECLARED value, NOT measured -- "
                      "crystallisation duty intentionally omitted]";
        return dHcrystConstant;
    }
    source = "operation dHcryst constant (salt not calorimetrically fitted on this path)";
    return dHcrystConstant;
}

} // namespace Choupo
