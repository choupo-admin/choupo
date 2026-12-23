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
  ElectrolyteModel -- the molality+charge SURFACE (water activity, mean-ionic
  activity, osmotic coefficient, Ksp, the aqueous-reference salt enthalpy) that
  unit operations read via ThermoPackage::electrolyte().

  It is a PURE INTERFACE, NOT a separately-selected model.  There is NO
  `electrolyteModel {}` case block and no second factory: the engine is chosen
  through the ONE ActivityModel slot --

        aqueous { activityModel { model Pitzer; } }   // or eNRTL | OlssonNaOH
                       // (formulation electrolyteGammaPhi; the builder's
                       //  spelling, case-sensitive -- `pitzer` refuses)

  -- where the selected model (ElectrolyteActivity) IS-A ActivityModel AND exposes
  this interface (see ElectrolyteActivity.H).  The salt's ions, solubility, and
  Pitzer/eNRTL pairs are INTRINSIC data read from the salt component's
  `electrolyte{}` block + species/<name>.dat + parameters/Pitzer/pairs/ -- declared once,
  called by name, never re-typed per case.  ThermoPackage builds an
  ElectrolyteModel ONLY when an electrolyte activity model is selected, so the
  molecular cases are byte-identical and stay green.  Saturation (Ksp) and the
  boiling-point elevation (a_w) come from HERE, never from a per-unit dict block.

  NB the factory KEY `pitzerHMW` (AqueousActivity -- the per-ion, multi-ion
  speciation engine selected by `activityModel pitzerHMW;` in a propsDict speciate
  op) is a DIFFERENT model from the single-salt Pitzer here (ElectrolyteActivity
  -- the salt-level VLE adapter, declared `model Pitzer;` in the aqueous slot
  above and reporting itself as "pitzer").  Distinct names since 2026-06-29 so
  the two granularities can never be confused (A3).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Types.H"

#include <string>

namespace Choupo {

struct DedicatedFormulation;

class ElectrolyteModel
{
public:
    virtual ~ElectrolyteModel() = default;

    // All on the molality scale [mol/kg solvent].  T [K] defaults to the 25 C
    // reference; off 25 C the models carry the proper temperature dependence
    // (eNRTL: tau(T), A_DH(T) via eps_w(T)/rho_w(T), Born at T; Pitzer: A_phi(T)).
    virtual scalar waterActivity(scalar molality, scalar T = 298.15) const = 0;  // a_w (-> BPE)
    virtual scalar gammaPM(scalar molality, scalar T = 298.15)      const = 0;   // mean ionic gamma
    virtual scalar osmotic(scalar molality, scalar T = 298.15)      const = 0;   // osmotic coeff phi

    virtual scalar solubility() const = 0;             // measured m_sat [mol/kg], 25 C datum; 0 if absent
    // Infinite-dilution heat of solution [J/mol]; 0 if absent.  Single-sources the
    // heat of crystallisation for the Crystalliser (the model owns the salt thermo,
    // not the component -- so a component-basis package works identically).
    virtual scalar dissolutionEnthalpy() const { return 0.0; }
    // Saturation ion-activity product (gamma_pm*m_sat)^nu.  Anchored at the 25 C
    // solubility datum, then shifted to T by van't Hoff with the salt's enthalpy
    // of solution (Ksp(T) = Ksp(298) exp[-dHsol/R (1/T - 1/298)]); flat in T if
    // dHsol is absent (e.g. NaCl, ~T-independent).
    virtual scalar saturationKsp(scalar T = 298.15) const = 0;

    // gamma_pm with an antisolvent present (mole fraction xAnti of a 2nd solvent,
    // with its molar mass / relative permittivity / molar volume) -- the
    // drowning-out (mixed-solvent) effect.  Default: ignore it (aqueous models
    // like Pitzer have no mixed-solvent term); eNRTL overrides it.
    virtual scalar gammaPMMixed(scalar m, scalar xAnti, scalar MwAnti,
                                scalar epsAnti, scalar vAnti, scalar T = 298.15) const
    { (void)xAnti; (void)MwAnti; (void)epsAnti; (void)vAnti; return gammaPM(m, T); }
    virtual const std::string& soluteName() const = 0; // salt component name in the streams
    virtual const std::string& modelName() const = 0;

    // Were this salt's parameters regressed against CALORIMETRY (heats of
    // dilution / apparent molar Cp)?  Only then is the apparent molar enthalpy
    // L_phi (the heat-of-dilution curve) trustworthy enough to enter an energy
    // balance.  Default FALSE: the 25 C ACTIVITY anchor says nothing about the
    // T-derivative, so until a salt is explicitly fitted its solution enthalpy
    // stays ideal-mixture and the omission is ANNOUNCED (no silent crutch).
    // Flipped per-salt only after the AAD gate passes.  Build spec:
    // docs/electrolyte-enthalpy-spec.md.
    virtual bool calorimetricFit() const { return false; }

    // Relative apparent molar enthalpy L_phi(m,T) [J/mol salt] -- the heat-of-
    // dilution curve, anchored at 0 at infinite dilution.  Concrete models build
    // it from the temperature derivative of the SAME excess-Gibbs surface that
    // gives the activity (the universal identity g^ex = nu*((1-phi)+ln gamma_pm),
    // L_phi = -R T^2 dg^ex/dT).  Default 0 (no enthalpy contribution).  It ONLY
    // enters the energy balance when calorimetricFit() is true (slice 4); until
    // then it is computed but gated off.  docs/electrolyte-enthalpy-spec.md.
    virtual scalar apparentMolarEnthalpy(scalar molality, scalar T = 298.15) const
    { (void)molality; (void)T; return 0.0; }

    // The salt's molar enthalpy on the aqueous infinite-dilution reference
    // (elements datum): h_ions_aq(T) + L_phi(m,T)  [J/mol salt].  Only
    // meaningful when calorimetricFit() AND the ions carry the slice-2 aq
    // tier; hasAqueousReference() says so.  Slice 4 wires this into
    // H_liquid_formation as the salt's per-ROLE branch (water stays
    // molecular) -- docs/electrolyte-enthalpy-spec.md sec.2-3.
    virtual bool hasAqueousReference() const { return false; }
    virtual scalar aqueousSaltEnthalpy(scalar molality, scalar T = 298.15) const
    { (void)molality; (void)T; return 0.0; }
    // Component indices of the salt + reference solvent inside the package
    // (set at configure); the enthalpy branch needs them to form molality.
    virtual std::size_t soluteIndex()  const { return 0; }
    virtual std::size_t solventIndex() const { return 0; }
    // PARTIAL molar relative enthalpy of the salt, L2_bar(m,T) = L_phi +
    // m dL_phi/dm [J/mol salt] -- the quantity in the DIFFERENTIAL heat of
    // solution at molality m (dissolving/crystallising AT m, not diluting to
    // infinity).  Default: central FD on apparentMolarEnthalpy -- again one
    // identity on the same surface.  Consumers: the crystalliser's heat of
    // crystallisation, dH_cryst(m_sat) = -(dH_soln_inf + L2_bar(m_sat)).
    virtual scalar partialMolarRelativeEnthalpy(scalar m, scalar T = 298.15) const
    {
        if (m <= 1.0e-12) return 0.0;
        const scalar h = (m > 0.01) ? 0.01 * m : 1.0e-4;
        const scalar dLdm = (apparentMolarEnthalpy(m + h, T)
                           - apparentMolarEnthalpy(m - h, T)) / (2.0 * h);
        return apparentMolarEnthalpy(m, T) + m * dLdm;
    }

    // Upper molality of the calorimetric fit's validity (the L_phi data
    // window); beyond it the consumer must ANNOUNCE extrapolation.
    virtual scalar lphiValidityMax() const { return 0.0; }

    // ---- C377 (b), 2026-11-12: added at the END of the class so no line an
    //      EduTool lesson cites above moved. -----------------------------------

    // The same window at a temperature: a correlation whose concentration
    // range depends on T (Olsson 1997, Table VII) answers per T; every other
    // model's window is T-independent and answers the scalar one.
    virtual scalar lphiValidityMaxAt(scalar T) const { (void)T; return lphiValidityMax(); }

    // WHOSE calorimetry the L_phi curve rests on -- named on the evaporator's
    // "heat of dilution INCLUDED" and "EXTRAPOLATED" lines, which used to say
    // "Parker" whatever the model was.
    virtual std::string lphiSource() const { return "Parker"; }

    // A model whose water activity and enthalpy come from SEPARATE fitted
    // correlations need not obey Gibbs-Helmholtz (Pitzer and eNRTL do, by
    // construction: one excess-Gibbs surface gives both).  Such a model
    // reports the gap at (m, T) [kJ/kg of solution] and the tolerance it is
    // judged against (the source's own stated enthalpy error); a consumer
    // ANNOUNCES a gap above it at the state it publishes.  0 / 0 otherwise.
    virtual scalar lphiConsistencyGap(scalar molality, scalar T) const
    { (void)molality; (void)T; return 0.0; }
    virtual scalar lphiConsistencyTolerance() const { return 0.0; }

    // ---- C661 A1, 2026-12-09: the entropy partner of the aqueous reference,
    //      read by the aqueous caloric door (thermo/AqueousCaloric.H).  Added
    //      at the END of the class so no line a lesson cites above moved. ----

    // Does ln gamma_pm come from the SAME excess-Gibbs surface as the water
    // activity (Pitzer, eNRTL: yes)?  A model whose a_w and L_phi are separate
    // fitted correlations answers false, and the door refuses its entropy (R6).
    virtual bool hasLnGammaAccessor() const { return false; }
    // The salt's formula: nu_c cations of charge z_c, nu_a anions of charge
    // magnitude z_a.
    virtual void saltStoichiometry(scalar& nu_c, scalar& nu_a,
                                   scalar& z_c, scalar& z_a) const
    { nu_c = nu_a = z_c = z_a = 1.0; }
    // Do both ions carry sAq (the conventional partial molar entropy at
    // infinite dilution, S(H+,aq) = 0)?
    virtual bool hasAqueousEntropy() const { return false; }
    // s°_salt(T) = sum nu sAq + INT_298.15^T cp_eff/T' dT' [J/(mol K) salt],
    // with cp_eff the heat capacity the standard enthalpy
    // aqueousSaltEnthalpy(0, T) IMPLIES (cp_eff = d h°/dT), so h° and s° are
    // Gibbs-Helmholtz consistent by construction.
    virtual scalar standardSaltEntropy(scalar T) const { (void)T; return 0.0; }

    // ---- C776 S3, 2026-12-23: a DEDICATED formulation of the exact set
    //      (DedicatedFormulation.H), found at package build, answers this
    //      model's water activity and the salt's enthalpy and entropy.  Added
    //      at the END of the class so no line a lesson cites above moved. ----

    // The formulation this model answers from; nullptr for a general model.
    virtual const DedicatedFormulation* dedicated() const { return nullptr; }
    // Phi_S(T, m) + B_s [J/(mol salt K)]: the salt's apparent molar entropy on
    // the engine's datum, so that a liquid of n_w water and n_s salt has
    // S = n_w s_w(T) + n_s dedicatedSaltEntropy(m, T) (aqueous caloric door).
    virtual scalar dedicatedSaltEntropy(scalar molality, scalar T) const
    { (void)molality; (void)T; return 0.0; }
};

} // namespace Choupo
