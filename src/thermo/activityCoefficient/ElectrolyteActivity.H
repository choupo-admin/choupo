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
  ElectrolyteActivity -- the electrolyte (ionic) activity model, an
  ActivityModel like ideal/NRTL/Wilson, selected in the case's
  constant/thermoPhysPropDict through the aqueous activity slot:

        equilibrium
        {
            formulation electrolyteGammaPhi;
            aqueous { activityModel { model Pitzer; } }  // or eNRTL | OlssonNaOH
            ...
        }

  The spelling is the BUILDER's and is case-sensitive: ThermoPackageBuilder
  accepts exactly `Pitzer | eNRTL | OlssonNaOH` and refuses any other word by
  name (`pitzer` included).  It is not a registered factory key -- the builder
  constructs this model from the resolved assembly; the lower-case "pitzer"
  is only the name the built model reports (model_ below).

  This is the classical, OpenFOAM-style organization: ONE liquid-activity slot,
  one named model, no parallel `electrolyteModel{}` block.  The salt's ions and
  solubility are NOT re-typed in the case -- they are read from the salt
  component's `electrolyte{}` block (intrinsic data, declared once, called by
  name; see Component / data/standards/components/NaCl.dat).

  It IS-A ActivityModel (so the package/factory/VLE path see a normal activity
  model: gamma(T,x) returns 1 for the nonvolatile salt and a_w/x_w for the
  solvent) AND exposes the ElectrolyteModel interface (the molality+charge
  surface -- waterActivity, gammaPM, osmotic, solubility, saturationKsp -- that
  unit operations read via ThermoPackage::electrolyte()).  The molality+charge
  math lives behind this adapter; the molecular gamma(T,x) hot path is untouched.

  SELF-CONFIGURED in the constructor from the resolved components (the activity
  factory now receives them): the salt's electrolyte{} block + solvent MW are
  wired in `configure(components)`, called by the constructor -- no
  post-construction dance, no dynamic_cast in the package assembler.
\*---------------------------------------------------------------------------*/

#pragma once

#include "ActivityModel.H"
#include "core/Constants.H"
#include "thermo/electrolyte/ElectrolyteModel.H"
#include "thermo/electrolyte/PitzerSingleSalt.H"
#include "thermo/electrolyte/ENRTLSingleSalt.H"
#include "thermo/electrolyte/OlssonNaOH.H"
#include "thermo/DedicatedFormulation.H"

#include <memory>

#include <cmath>
#include <string>
#include <utility>
#include <vector>

namespace Choupo {

class Component;

// The fully-resolved electrolyte state the ThermoPackageBuilder hands to
// ElectrolyteActivity -- it single-sources configure()'s tail (the kernel + the
// Ksp + enthalpy members), so the property-package path is byte-identical to the
// legacy configure() path by construction.
struct ElectrolyteAssembly
{
    bool             isENRTL = false;
    PitzerSingleSalt pitzer;              // used when !isENRTL
    ENRTLSingleSalt  enrtl;               // used when  isENRTL
    std::size_t      soluteIdx = 0, solventIdx = 0;
    std::string      soluteName;
    scalar           solventMW = 18.015;  // g/mol
    scalar           solubility = 0.0;    // m_sat [mol/kg], 25 C
    scalar           dHsolution = 0.0;    // [J/mol]; 0 -> Ksp flat in T
    bool             calorimetricFit = false;
    bool             hasAqRef = false;
    scalar           hfAqSum = 0.0;       // Sum nu*hfAq  [J/mol salt]
    scalar           cpAqSum = 0.0;       // Sum nu*cpAq  [J/(mol K) salt]
    scalar           lphiValidityMax = 0.0;  // fitted window [mol/kg]
    // Criss-Cobble 1964 T-averaged salt Cp at 25/60/100/150/200 C [J/(mol K)];
    // preloaded by the builder (crissCobbleNodes), interpolated in T by the
    // kernel.  ccAvail false -> the constant cpAqSum is the (announced) fallback.
    bool             ccAvail = false;
    scalar           ccNodes[5] = {0, 0, 0, 0, 0};
    // C661 A1: Sum nu*sAq [J/(mol K) salt]; hasAqEntropy false when an ion
    // lacks sAq (the door then refuses the liquid's entropy, R1).
    bool             hasAqEntropy = false;
    scalar           sAqSum = 0.0;
    // C377 (b): the OlssonNaOH route -- the Olsson-Jernqvist-Aly correlations
    // above the handover molality, the Na-OH Pitzer pair (`pitzer`, loaded
    // too) below it.  Only for NaOH in water; the builder refuses the rest.
    bool                   isOlsson = false;
    electrolyte::OlssonNaOH olsson;
    // C776 S3: the dedicated formulation of the exact set, found by the
    // lookup BEFORE this route was assembled (ThermoPackageBuilder::buildV2).
    // When set it answers a_w, the salt's enthalpy and its entropy over its
    // whole window and refuses outside it; the general kernel above is not
    // consulted for them.  No per-salt branch: the formulation's kernel is
    // whatever the lookup loaded.
    std::shared_ptr<const DedicatedFormulation> dedicated;
};

class ElectrolyteActivity : public ActivityModel, public ElectrolyteModel
{
public:
    // The ONLY ctor (the legacy (comps, model) ctor + configure() were retired
    // 2026-06-30): the ThermoPackageBuilder hands a FULLY-RESOLVED
    // ElectrolyteAssembly (kernel + Ksp + enthalpy state, resolved from the
    // unified substance records via the SaltFromCatalogue helpers).  Sets EVERY member
    // explicitly -- no silent default, no post-construction dance.
    ElectrolyteActivity(std::vector<std::string> names, ElectrolyteAssembly a);

    // ---- ActivityModel interface ----------------------------------------
    std::size_t n() const override { return n_; }
    sVector gamma(scalar T_K, const sVector& x) const override;
    const std::string& modelName() const override { return model_; }
    // The molecular-frame excess enthalpy is ILL-POSED for an electrolyte
    // (no ideal-molecular-mixture reference exists); the asymmetric path is
    // aqueousSaltEnthalpy/apparentMolarEnthalpy.  Return 0 explicitly.
    scalar excessEnthalpy(scalar, const sVector&) const override { return 0.0; }

    // A2: expose the engine (this IS-A ElectrolyteModel) so the package reaches
    // the molality+charge surface through asElectrolyte(), not a dynamic_cast.
    const ElectrolyteModel* asElectrolyte() const override { return this; }

    // ---- ElectrolyteModel interface (molality scale) -- routed pitzer|eNRTL --
    //  Each of the three reads the record's temperature validity first
    //  (EL-01/EL-02): outside it ONE `[pair-span]` line per pair per run, no
    //  number changes.  The same call is made by the pitzerActivity op and the
    //  pitzerHMW route, so the three say the same thing.
    void checkSpan_(scalar T) const
    { if (isENRTL_) enrtl_.span.check(T); else salt_.span.check(T); }
    scalar waterActivity(scalar m, scalar T = 298.15) const override
    { if (dedicated_) return dedicatedWaterActivity_(m, T);
      if (isOlsson_) return olssonWaterActivity_(m, T);
      checkSpan_(T); return isENRTL_ ? enrtl_.waterActivity(m, T) : salt_.waterActivity(m, T); }
    scalar gammaPM(scalar m, scalar T = 298.15) const override
    { if (dedicated_) refuseDedicatedGammaPM_();
      if (isOlsson_) return olssonGammaPM_(m, T);
      checkSpan_(T); return isENRTL_ ? enrtl_.gammaPM(m, T) : salt_.gammaPM(m, T); }
    scalar osmotic(scalar m, scalar T = 298.15) const override
    { if (dedicated_) return dedicatedOsmotic_(m, T);
      if (isOlsson_) return olssonOsmotic_(m, T);
      checkSpan_(T); return isENRTL_ ? enrtl_.osmoticCoefficient(m, T) : salt_.osmoticCoefficient(m, T); }
    scalar gammaPMMixed(scalar m, scalar xAnti, scalar MwAnti,
                        scalar epsAnti, scalar vAnti, scalar T = 298.15) const override
    { return isENRTL_ ? enrtl_.gammaPMMixed(m, xAnti, MwAnti, epsAnti, vAnti, T) : gammaPM(m, T); }
    scalar solubility()                const override { return solubility_; }
    scalar dissolutionEnthalpy()       const override { return dHsolution_; }
    bool calorimetricFit()             const override { return calorimetricFit_; }
    bool hasAqueousReference()         const override { return hasAqRef_ || dedicated_; }
    std::size_t soluteIndex()          const override { return soluteIdx_; }
    std::size_t solventIndex()         const override { return solventIdx_; }
    scalar lphiValidityMax()           const override { return lphiValidityMax_; }
    scalar lphiValidityMaxAt(scalar T) const override
    { return isOlsson_ ? olssonLphiMaxAt_(T) : lphiValidityMax_; }
    scalar lphiConsistencyGap(scalar m, scalar T) const override;
    scalar lphiConsistencyTolerance() const override
    { return isOlsson_ ? electrolyte::OlssonNaOH::enthalpyMaxError_kJkg : 0.0; }
    std::string lphiSource() const override
    { return dedicated_ ? dedicated_->citation
           : (isOlsson_ ? std::string("Olsson-Jernqvist-Aly 1997") : std::string("Parker")); }

    // C661 A1 -- the entropy partner (ElectrolyteModel.H states the contract).
    bool hasLnGammaAccessor() const override { return !isOlsson_; }
    void saltStoichiometry(scalar& nu_c, scalar& nu_a,
                           scalar& z_c, scalar& z_a) const override
    {
        if (isENRTL_) { nu_c = enrtl_.nu_c; nu_a = enrtl_.nu_a; z_c = enrtl_.z_c; z_a = enrtl_.z_a; }
        else          { nu_c = salt_.nu_c;  nu_a = salt_.nu_a;  z_c = salt_.z_c;  z_a = salt_.z_a; }
    }
    bool hasAqueousEntropy() const override { return (hasAqRef_ && hasAqEntropy_) || dedicated_; }
    scalar standardSaltEntropy(scalar T) const override;   // .cpp

    // h_ions_aq(T) + L_phi(m,T) [J/mol salt] -- the salt's enthalpy on the
    // aqueous infinite-dilution reference (elements datum; the H+(aq)=0
    // convention cancels for a neutral salt).  Slice 4 consumer:
    // ThermoPackage::H_liquid_formation's per-ROLE branch.
    scalar aqueousSaltEnthalpy(scalar m, scalar T = 298.15) const override
    {
        // C776 S3: the dedicated formulation, Phi_H(T, m) + B_h on the engine
        // datum (the water leg is the engine's own, in H_liquid_formation).
        if (dedicated_) return dedicatedSaltEnthalpy_(m, T);
        // The infinite-dilution ION REFERENCE (hfAqSum + cpAqSum*(T-298)) is EXACT
        // and calorimetry-free -- it always applies once the ions carry the aq tier.
        // The L_phi heat-of-dilution curve is Gibbs-Helmholtz-consistent but
        // calorimetrically UNCALIBRATED (anchored tau(T)/A_phi(T)), so it enters the
        // energy balance ONLY when the pair is calorimetrically fitted.  Gated HERE
        // (not at the call site) so the reference is never lost with the L_phi.
        return hfAqSum_ + cpAvg25T_(T) * (T - 298.15)
             + (calorimetricFit_ ? apparentMolarEnthalpy(m, T) : 0.0);
    }
    scalar saturationKsp(scalar T = 298.15) const override;
    const std::string& soluteName()    const override { return soluteName_; }

    // L_phi(m,T): relative apparent molar enthalpy [J/mol salt] -- the heat-of-
    // dilution curve.  Universal identity g^ex = nu*((1-phi)+ln gamma_pm), so
    // L_phi = -R T^2 d g^ex/dT, by CENTRAL FINITE DIFFERENCE on this model's own
    // (validated) osmotic()/gammaPM() -- glass-box, sign-safe (the kernel is
    // reused verbatim).  -> 0 at infinite dilution.  SLICE 1: with the anchored
    // tau(T)/A_phi(T) this is Gibbs-Helmholtz-CONSISTENT but calorimetrically
    // UNCALIBRATED, so it stays gated off the energy balance by calorimetricFit()
    // until the T-dependence is refit (slice 2-3).  docs/electrolyte-enthalpy-spec.md.
    scalar apparentMolarEnthalpy(scalar m, scalar T = 298.15) const override
    {
        if (dedicated_) return dedicatedSaltEnthalpy_(m, T) - dedicatedSaltEnthalpy_(0.0, T);
        if (isOlsson_) return olssonLphi_(m, T);
        if (m <= 1.0e-12) return 0.0;                      // infinite-dilution anchor
        const scalar nu = isENRTL_ ? (enrtl_.nu_c + enrtl_.nu_a)
                                   : (salt_.nu_c + salt_.nu_a);
        const scalar dT = 0.05;                            // K, central difference
        auto gex = [&](scalar TT)
        { return nu * ((1.0 - osmotic(m, TT)) + std::log(gammaPM(m, TT))); };
        const scalar dgex_dT = (gex(T + dT) - gex(T - dT)) / (2.0 * dT);
        return -constant::R * T * T * dgex_dT;             // J/mol salt
    }

private:
    std::size_t n_;
    std::vector<std::string> names_;
    std::string      model_;           // "pitzer", "eNRTL" or "OlssonNaOH" (reported name)
    bool             isENRTL_ = false;
    PitzerSingleSalt salt_;            // used when !isENRTL_
    ENRTLSingleSalt  enrtl_;           // used when  isENRTL_
    std::size_t soluteIdx_ = 0, solventIdx_ = 0;
    scalar      solventMW_ = 18.015;   // g/mol
    scalar      solubility_ = 0.0;     // m_sat [mol/kg], 25 C datum
    bool        calorimetricFit_ = false;  // pairs.dat per-row flag (slice 3)
    bool        hasAqRef_ = false;          // ions carry the slice-2 aq tier
    scalar      hfAqSum_ = 0.0;             // Sum nu*hfAq   [J/mol salt]
    scalar      cpAqSum_ = 0.0;             // Sum nu*cpAq   [J/(mol K) salt]
    bool        ccAvail_ = false;           // Criss-Cobble nodes preloaded?
    bool        hasAqEntropy_ = false;      // both ions carry sAq (C661 A1)
    scalar      sAqSum_ = 0.0;              // Sum nu*sAq    [J/(mol K) salt]
    scalar      ccNodes_[5] = {0, 0, 0, 0, 0};

    // The salt's AVERAGE heat capacity over [298.15, T]: Criss-Cobble node
    // interpolation when available (linear between 25/60/100/150/200 C,
    // clamped at 200 C -- beyond the CC table is extrapolation the caller
    // must own), else the constant cpAq tier.  At T = 298.15 the caller
    // multiplies by (T-298.15) = 0, so 25 C results are invariant.
    scalar cpAvg25T_(scalar T) const
    {
        if (!ccAvail_) return cpAqSum_;
        static const scalar Tn[5] = {298.15, 333.15, 373.15, 423.15, 473.15};
        if (T <= Tn[0]) return ccNodes_[0];
        if (T >= Tn[4]) return ccNodes_[4];
        for (int k = 1; k < 5; ++k)
            if (T <= Tn[k])
            {
                const scalar w = (T - Tn[k-1]) / (Tn[k] - Tn[k-1]);
                return ccNodes_[k-1] + w * (ccNodes_[k] - ccNodes_[k-1]);
            }
        return ccNodes_[4];
    }
    scalar      lphiValidityMax_ = 0.0;     // fitted-data window [mol/kg]

    // ---- the OlssonNaOH route (C377 b; ElectrolyteActivity.cpp) ----------
    bool                    isOlsson_ = false;
    electrolyte::OlssonNaOH olsson_;
    scalar olssonWaterActivity_(scalar m, scalar T) const;
    scalar olssonOsmotic_(scalar m, scalar T) const;
    scalar olssonGammaPM_(scalar m, scalar T) const;
    scalar olssonLphi_(scalar m, scalar T) const;
    scalar olssonLphiCorrelation_(scalar m, scalar T) const;   // the paper's L_phi, no blend
    mutable scalar olssonLphiOffset_ = 0.0;     // delta, fixed once at 25 C (see .cpp)
    mutable bool   olssonOffsetSet_  = false;
    scalar olssonLphiMaxAt_(scalar T) const;
    scalar pitzerLphi_(scalar m, scalar T) const;   // the Pitzer FD L_phi below the handover
    void   olssonWindow_(electrolyte::OlssonNaOH::Property p, const char* what,
                         scalar m, scalar T) const;
    scalar      dHsolution_ = 0.0;     // enthalpy of solution [J/mol]; 0 -> Ksp flat in T
    std::string soluteName_;
    bool        configured_ = false;

    // ---- the dedicated formulation (C776 S3; ElectrolyteActivity.cpp) ----
    std::shared_ptr<const DedicatedFormulation> dedicated_;
    //  The mole fraction of salt at molality m [mol/kg, on THIS package's
    //  solvent molar mass], after the formulation's window and crystallisation
    //  check: a state outside is refused by name, never handed on.
    scalar dedicatedX_(scalar m, scalar T, const char* what) const;
    scalar dedicatedWaterActivity_(scalar m, scalar T) const;
    scalar dedicatedOsmotic_(scalar m, scalar T) const;
    scalar dedicatedSaltEnthalpy_(scalar m, scalar T) const;
    [[noreturn]] void refuseDedicatedGammaPM_() const;
public:
    const DedicatedFormulation* dedicated() const override { return dedicated_.get(); }
    scalar dedicatedSaltEntropy(scalar m, scalar T) const override;
};

} // namespace Choupo
