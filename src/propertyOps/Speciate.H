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

/*---------------------------------------------------------------------------*\
  Speciate --- aqueous speciation of ONE water analysis: free molality,
  activity and Davies activity coefficient of every species, the ionic
  strength, and the saturation index SI = log10(IAP/K(T)) of every mineral in
  the catalogue whose ions are present.  pH is GIVEN (`pH 7.8;`) or SOLVED
  (`pH solve;` -- H+ joins the unknowns, ELECTRONEUTRALITY closes the system,
  and the feed charge imbalance is ANNOUNCED before solving); optionally OPEN
  to the atmosphere (`atmosphere { pCO2 4.2e-4 atm; O2 0.2095 atm; ... }` --
  EACH listed gas pins its dissolved species by Henry, the pinned family's
  master mole balance is REPLACED by the pin and its total becomes a solved
  outcome; `pCO2` = legacy spelling of `CO2`).  The math (and the full
  given-vs-solved / closed-vs-open contract) is
  thermo/electrolyte/SpeciationSolver.

  Reactions/minerals are CURATED data (case constant/electrolyte/speciation.dat
  overlay, else chemistry/ (recordType aqueousSpeciation)  + components/ solidPhases), charges
  from species/<name>.dat.

  Dictionary form:

        {
            name      feed;
            type      speciate;
            totals    { Ca 84 mg/L; SO4 2.6 mmol/kg; HCO3 0.0030 mol/kg; ... }
            pH        solve;                // or a number (given): pH 7.8;
            atmosphere                      // optional: OPEN system; one gas
            {                               //   per key, pressure unit
                pCO2 4.2e-4 atm;            //   MANDATORY (pCO2 = legacy CO2)
                O2   0.2095 atm;
            }
            temperature 298.15;             // [K] optional, default 25 C
            totalsBasis stoichiometric;     // optional: totals are FAMILY totals
                                            //   of neutral weak-electrolyte feeds
                                            //   (NH3 declared as NH4), so the
                                            //   master basis carries formal
                                            //   charge and the feed-imbalance
                                            //   advisory does not apply.
                                            //   Default `analytical` (a measured
                                            //   ion analysis).
            diagSpecies ( OH CaSO4aq );     // optional: emit m_<name> diagnostics
            vapour                          // optional: Eq 5/6/11 of Edwards
            {                               //   (1978) over the solved liquid --
                fugacity ideal;             //   REQUIRED declared approximation
                solutes                     //   (phi = 1; nothing else curated)
                (
                    { species NH3aq; henry henry-NH3-water; }
                );                          //   each solute names its curated
            }                               //   Henry record (kg-atm/mol, KK
                                            //   correction from its vInfinity)
            output    { file speciation.csv; }
        }

  CSV columns: species, molality, activity, gamma.  Diagnostics: I, aw, pH
  (solved or echoed), one SI_<mineral> per available mineral, and m_<name>
  per diagSpecies entry --- the golden master locks all of them.  With a
  vapour{} block also: P_atm, p_<species>_atm, y_<species>, p_water_atm,
  y_water (partial pressures of the declared volatiles by p = m gamma H, the
  solvent by p_w = a_w Psat; the anchor case is edwards02_table7_vle).
\*---------------------------------------------------------------------------*/

#pragma once

#include "PropertyOperation.H"
#include "thermo/electrolyte/SpeciationSolver.H"

#include <map>
#include <string>

namespace Choupo {

namespace propertyOps {
// Read the water analysis off an op dict (shared by speciate / scalingScan):
// optional `totals {}` (absent/empty = pure water; units mandatory per entry),
// REQUIRED `pH` (a number = given, or the word `solve` = electroneutrality
// closure), optional `atmosphere { <gas> <p> <unit>; ... }` (OPEN system, one
// gas per key, `pCO2` = legacy `CO2`, pressure unit mandatory), optional
// `temperature` [K] (default 25 C).
electrolyte::SpeciationInput readAnalysis(const DictPtr& dict);

// Read the optional `equilibrate { minerals ( calcite gypsum ); }` block off an
// op dict (sibling of readAnalysis -- a SEPARATE reader, NOT an extension of it)
// and append the allowed-mineral set to `in`.  Absent block = empty set (today's
// SI-only behaviour, byte-identical by construction).  Unknown keys inside
// equilibrate{} are REFUSED naming the v1 grammar (seed{}/targetSI{} reserved,
// not implemented).
//  Returns the ADMITTED mineral list (empty = no block, SI-only).  Since S3b
//  it RETURNS rather than filling SpeciationInput::equilibrate: that channel
//  is the SolidEquilibriumService's private one -- the one door material
//  takes into a solid phase -- and no reader hands anyone a filled key to
//  walk around it with.
std::vector<std::string> readEquilibrate(const DictPtr& dict);
} // namespace propertyOps

class Speciate : public PropertyOperation
{
public:
    const std::string& type() const override { static const std::string t = "speciate"; return t; }
    int run(const DictPtr& dict, const ThermoPackage& thermo, int verbosity) override;
    std::map<std::string, scalar> diagnostics() const override { return diag_; }

    std::vector<std::string> headline() const override
    {
        //  low-T D4: a Pitzer set with `reportsPH no;` writes no pH row, so
        //  the headline names pH only when this run published it.
        std::vector<std::string> h;
        if (diag_.count("pH")) h.push_back("pH");
        h.push_back("I");
        h.push_back("aw");
        return h;
    }

    // T_K, the amounts and masses precipitated, and the saturation indices
    // carry their units so a propsDict view can draw them across operations
    // (DEV.md 4c C180: precipitation against temperature).
    std::string diagnosticUnit(const std::string& key) const override;

private:
    std::map<std::string, scalar> diag_;
};

} // namespace Choupo
