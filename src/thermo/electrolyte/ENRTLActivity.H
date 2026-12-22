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
  ENRTLActivity -- the Austgen 1989 eNRTL kernel (ENRTLMixedAqueous) served
  through the speciation framework's per-ion AqueousActivity contract, as a
  SET-OWNED model: registered under `eNRTL/<set>` only, never under the bare
  word `eNRTL` (that word is the single-salt adapter's; design note C715 E4-0a
  Rev 1, section 4 [S2-2]).  C715 E4-0d.

  The framework speaks molality per kg of APPARENT water and the mass action
  m_s gamma_s = K_s prod a_j^nu a_w^nuWater.  Austgen speaks eq 2 on the
  mole-fraction basis over every species (molecular and ionic), the water of the speciated liquid included.  The adapter
  serves, per kg of apparent water, with r_w = n_w,true / n_w,app handed in
  IonState::waterRatio and N = r_w 1000/M_w + sum_j m_j (design 2.1 [S1-1]):

      unsymmetric solute i (ions, CO2aq):  gamma'_i  = gamma*_i x_w / r_w
      H (bare H+, the engine's master):    gamma'_H  = gamma*_H3O x_w / (r_w a_w)
      symmetric solvent (MEA, a master):   gamma'_MEA = gamma_MEA (M_w/1000) x_w / r_w
      water:  phi = -ln(gamma_w x_w) / ((M_w/1000) sum_j m_j)  =>  a_w = gamma_w x_w

  with x_w the TRUE water mole fraction, so gamma' m_app is Austgen's rational
  activity times 1000/M_w (the x-to-m shift the set loader puts into each K,
  SpeciationSolver::setFormationFromRow, one function).  The H+ convention
  (design 2.2 [S2-1]): mu_H+ := mu_H3O+ - mu_H2O, a_H = a_H3O / a_w.  H3O+
  carries one water more than bare H+; that relative difference in x_w is
  x_H3O ~ 1e-12, stated and neglected.

  The solvent long-range inputs: water's static permittivity is the engine's
  epsWater(T) (SolventProperties.H); MEA's is the set's Table II law (Ikada
  1968, set.dat `dielectricConstant`); the pure-liquid DENSITIES come through
  setSolventDensity from liquidProperty::evaluate (the caller's; CLAUDE.md
  section 6).  Water falls back to the anchored Kell volume vWater(T) (the
  same water law every electrolyte kernel's A_phi uses); any other solvent
  without an injected density is REFUSED, never given a constant.
\*---------------------------------------------------------------------------*/

#pragma once

#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/ENRTLMixedAqueous.H"

#include <array>
#include <functional>
#include <map>
#include <memory>
#include <string>
#include <vector>

namespace Choupo {
namespace electrolyte {

//  The engine species a set's printed LABEL names (Austgen p. 1061: H2O, MEA,
//  CO2, MEAH+, MEACOO-, HCO3-, CO3--, OH-, H3O+).  ONE home for the reading of
//  a set's labels: the reaction strings of the set's aqueousSpeciation rows,
//  the species of pairs.dat and the solvents of set.dat all resolve here.
//  Resolution: a species record of that name (charge suffix stripped);
//  else a NEUTRAL species whose record `formula` is the label (CO2 -> CO2aq);
//  else a component whose `aqueousMapping` names one species (water ->
//  H2O, monoethanolamine -> MEA); else the set's printed protonated-amine
//  label `<amine>H` -> the species record `H<amine>` (MEAH+ -> HMEA).
//  "H3O" resolves to "H" (the engine's bare proton, design 2.2) and
//  "H2O"/"water" to "H2O".  Throws naming the label when none matches.
std::string setLabelSpecies(const std::string& label);

class ENRTLActivity : public AqueousActivity
{
public:
    explicit ENRTLActivity(const std::string& set);

    ActivityDomain validityDomain() const override;
    const std::string& modelName() const override { return name_; }
    const std::string& pHScale() const override { return pHScale_; }

    // ln gamma of a molecule at infinite dilution in water, on the set's
    // symmetric scale (pure-liquid reference), from the set's own taus: the
    // conversion of a K printed on the infinite-dilution reference of a species
    // the set treats as a solvent (Hessen et al. 2010 Table 1 footnote a).
    double lnGammaInfiniteDilution(const std::string& label, double T) const;
    ActivityResult evaluate(const IonState& st, double T) const override;
    bool wantsTrueWater() const override { return true; }
    std::string domainNote(const IonState& st) const override;
    void setSolventDensity(const std::string& solvent,
                           std::function<double(double)> rho) override;
    void announceParameters(const IonState& st, std::ostream& os) const override;

    //  The kernel's served ln gamma (rational: gamma for solvents, gamma* for
    //  solutes; index 0 is water) at the last evaluate(), and the species
    //  order; for the tests and E4-0e.  Empty before the first evaluate().
    const std::vector<std::string>& lastSpecies() const { return lastSpecies_; }
    const std::vector<double>& lastLnGamma() const { return lastLnGamma_; }
    //  The solvent state handed to the kernel at T (D, density), species order
    //  as `species` (index 0 water).  Public so a test can hand the SAME
    //  inputs to an independent code.
    ENRTLSolventState solventState(double T, const std::vector<std::string>& species) const;

    //  C715 E4-0e: the caloric side of the ONE G*.  `species[0]` is "H2O";
    //  n in mol (any scale: n G*/RT is extensive).  nGstarRT is n G*/RT [-];
    //  excessEnthalpy is H^ex = -R T^2 d(n G*/RT)/dT at fixed n [J], the
    //  kernel's analytic d/dT with the solvents' permittivity and density
    //  slopes (design note E4-0a Rev 1, sections 1.4 and E4-0e).
    double nGstarRT(double T, const std::vector<std::string>& species,
                    const std::vector<int>& charge, const std::vector<double>& n) const;
    double excessEnthalpy(double T, const std::vector<std::string>& species,
                          const std::vector<int>& charge, const std::vector<double>& n) const;
    //  The same at a solved state, per kg of APPARENT water [J/kg]: true water
    //  r_w 1000/M_w beside the species' molalities, as evaluate() builds it.
    double excessEnthalpy(const IonState& st, double T) const;

    //  The frame's water molar mass [g/mol]: the solver's a_w uses 18.015e-3
    //  kg/mol (SpeciationSolver.cpp, a_w = exp(-M_w phi sum m)); the adapter
    //  uses the SAME number, so a_w = gamma_w x_w holds to round-off.
    static constexpr double Mw = 18.015;

private:
    struct Pair { ENRTLTau t12, t21; double alpha = 0.2; };
    struct IonPair { std::string molecule, cation, anion; ENRTLTau tmca, tcam; double alpha = 0.2; };
    enum class Kind { water, amine, acidGas, inert, ion };

    std::string set_, name_, pHScale_;
    double rho_ = 14.9, bornRadius_ = 3.0e-10;
    ENRTLDerivative derivative_ = ENRTLDerivative::chenEvans1986;   // set.dat `derivative`
    double alphaMM_ = 0.2, alphaWaterIon_ = 0.2, alphaAmineIon_ = 0.1, alphaAcidGasIon_ = 0.1;
    ENRTLTau defWaterIon_[2], defAmineIon_[2], defAcidGasIon_[2];
    std::map<std::string, std::array<double,3>> dielectric_;   // species -> D0 D1 T0
    std::vector<std::string> solventSpecies_;                    // engine species (H2O, MEA)
    std::map<std::pair<std::string,std::string>, Pair> molPairs_; // engine species
    std::vector<IonPair> ionPairs_;
    std::map<std::string, std::function<double(double)>> density_;
    double TloReg_ = 0.0, ThiReg_ = 0.0, loadLo_ = 0.0, loadHi_ = 0.0;
    std::vector<std::string> loadingOf_, loadingPer_;   // from the set record

    //  The kernel for one species list (cached by the joined names).
    mutable std::string kernelKey_;
    mutable std::unique_ptr<ENRTLMixedAqueous> kernel_;
    mutable std::vector<std::string> lastSpecies_;
    mutable std::vector<double> lastLnGamma_;

    Kind kindOf(const std::string& sp, int z) const;
    ENRTLMixedAqueousParameters parametersFor(const std::vector<std::string>& species,
                                              const std::vector<int>& charge) const;
    const ENRTLMixedAqueous& kernelFor(const std::vector<std::string>& species,
                                       const std::vector<int>& charge) const;
};

} // namespace electrolyte
} // namespace Choupo
