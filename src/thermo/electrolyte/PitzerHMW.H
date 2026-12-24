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
    Choupo::electrolyte::PitzerHMW

Description
    The multi-ion Pitzer (Harvie-Moller-Weare) aqueous activity model -- a full
    per-ION ln gamma for the CORE seawater/brine ion system
        cations  Na  K  Ca  Mg  H
        anions   Cl  SO4  OH
    on the molality scale, referenced to infinite dilution in water.  It IS-A
    AqueousActivity (registered "pitzerHMW"), so `activityModel pitzerHMW;` in a
    speciation case routes every per-ion gamma through this model instead of
    Davies.  All the Pitzer arithmetic comes from the shared PitzerForm.H (the
    SAME g/g'/B/C the single-salt kernel uses), so there is ONE Pitzer surface.

    THE LONGHAND (Pitzer 1991 eq. 3; HMW 1984) -- binaries + ternary in S3 -----
      ln gamma_M = z_M^2 F
                 + sum_a m_a (2 B_Ma + Z C_Ma)
                 + |z_M| sum_c sum_a m_c m_a C_ca
                 + sum_c m_c (2 Phi_Mc + sum_a m_a psi_Mca)   <- cation mixing
                 + sum_{a<a'} m_a m_a' psi_Maa'               <- anion triplets
      ln gamma_X = z_X^2 F
                 + sum_c m_c (2 B_cX + Z C_cX)
                 + |z_X| sum_c sum_a m_c m_a C_ca
                 + sum_a m_a (2 Phi_Xa + sum_c m_c psi_Xac)   <- anion mixing
                 + sum_{c<c'} m_c m_c' psi_Xcc'               <- cation triplets
      F = -A_phi [ sqrt(I)/(1 + b sqrt I) + (2/b) ln(1 + b sqrt I) ]
          + sum_c sum_a m_c m_a B'_ca
      Z = sum_i |z_i| m_i,   b = 1.2,   A_phi(T) = 0.3915 * debyeHuckelFactor(T)
    with B_ca, B'_ca, B^phi_ca, C_ca = C^phi_ca / (2 sqrt|z_c z_a|) from
    PitzerForm.H and beta0/beta1/beta2/Cphi/alpha1/alpha2 read per (cation,anion)
    from the SHARED catalogue data/standards/parameters/Pitzer/pairs/ (case-local
    overlay honoured, exactly like the single-salt loader).

    SCOPE -- BINARIES + TERNARY MIXING + E_theta.  theta_ij + psi_ijk are read
    per like-sign pair / triplet from data/standards/parameters/Pitzer/
    (per-entry case-local overlay, same rule as pairs.dat).  The mixing parameter
    is the FULL Pitzer form
        Phi_ij  = theta_ij + E_theta_ij(I)     Phi'_ij = E_theta'_ij(I)
    where E_theta(I) is the higher-order UNSYMMETRIC electrostatic mixing term
    (Pitzer 1975), non-zero only for like-sign pairs of DIFFERENT charge and built
    from the J(x)/J'(x) integrals in PitzerForm.H.  For LIKE-charge pairs E_theta
    vanishes identically (x_ij = x_ii = x_jj), so theta-only same-charge mixing is
    unchanged.  For a single salt there is one cation and one anion, so EVERY
    theta/psi/E_theta sum is empty and the model reduces EXACTLY to
    PitzerSingleSalt -- verify() proves it to floating point for every binary in
    pairs.dat (the skeptic's gate), to the Debye-Huckel limiting law as I -> 0,
    and checks the J(x) kernel vs the published tabulated anchors.

    TEMPERATURE.  A_phi(T) follows the solvent; the pair virials beta0, beta1
    and Cphi follow T through the SAME record forms and the SAME functions the
    single-salt kernel uses (Pair::applyT in PitzerHMW.cpp: the declared
    linear slots or the Silvester-Pitzer 1977 eqs 30-32, a deviation that
    vanishes at 298.15 K; a pair record declaring neither keeps its 25 C
    values).  The mixing terms theta, psi, lambda and zeta are the
    25 C `value` at every T unless their record carries a
    `temperatureSeries ( { basis <word>; coefficient <c>; } ... )` list, the
    pair records' deviation form: value(T) = value + sum c [phi(T) - phi(298.15)],
    exactly `value` at 298.15 K, one implementation (PitzerTemperatureSeries.H).
    A record with a series must declare its span in provenance.validity
    .temperature; a pole within 5 K of it refuses.  A fit's trial theta / psi
    replaces the whole term at every T.

    MIXING RECORDS MAY DECLARE THEIR EVIDENCE (C570 S1).  A theta or psi
    record may carry two OPTIONAL blocks, read here and moving no number:
        validity   { Tmin <K>;  Tmax <K>;  ionicStrengthMax <mol/kg>; }
        provenance { origin regressed;  reviewStatus autoPromoted;  ... }
    `validity`: the first use of the record in a pass with both like-sign
    ions (and, for psi, the opposite ion) present at T outside [Tmin, Tmax]
    or at I above ionicStrengthMax is announced once (`[mixing-span]`); the
    value is still used.  `reviewStatus autoPromoted` (or `interim`) is
    announced once at first use (`[unreviewed] mixing`), the pair records'
    own convention.  A record with neither block reads exactly as before.

    TRIAL VALUES (C570 S1).  `ScopedMixingOverride` lets a fit evaluate THIS
    engine with theta / psi values that are in no record: while one is alive
    on the calling thread, the named terms take its values instead of the
    record's (consulted before the readers' memos, so nothing it sets is ever
    remembered); every other term is read as always.  Empty outside a fit.

    Neutral / non-ion species (z == 0, e.g. dissolved gases, the exchange site
    X-) are EXCLUDED from every sum and get gamma = 1, exactly as Davies excludes
    them -- their molality still enters the solver's ionic strength by the same
    rule (0.5 z^2 m = 0), so nothing about the neutral handling changes.

    PRIMARY SOURCES (cite per value, not the compilation):
      * Pitzer, K.S., J. Phys. Chem. 77 (1973) 268; Pitzer (ed.), Activity
        Coefficients in Electrolyte Solutions, 2nd ed., CRC (1991) ch. 3.
      * Harvie, Moller & Weare, Geochim. Cosmochim. Acta 48 (1984) 723 (the
        multi-ion assembly used here).
      * Pair virials: as cited per row in pairs.dat (Appelo et al., via the USGS
        PHREEQC pitzer.dat public-domain channel).
\*---------------------------------------------------------------------------*/

#pragma once

#include "thermo/electrolyte/AqueousActivity.H"
#include "thermo/electrolyte/PitzerSet.H"

#include <map>
#include <memory>
#include <set>
#include <string>

namespace Choupo {
namespace electrolyte {

class PitzerHMW : public AqueousActivity
{
public:
    PitzerHMW() = default;
    //  Low-T L1a: the model under a Pitzer parameter SET (PitzerSet.H).  The
    //  set's records replace the tree's (all of them for a closed set), and
    //  the set's A_phi replaces the solvent's at every A site (F, the osmotic
    //  sum, E-theta).  Null: the tree, byte-identical to the default model.
    explicit PitzerHMW(std::shared_ptr<const PitzerSet> set) : set_(std::move(set)) {}
    const PitzerSet* pitzerSet() const { return set_.get(); }
    const SetSolids* setSolids() const override { return set_ ? &set_->solids : nullptr; }
    const std::string& modelName() const override;

    //  The HMW parameters are regressed against MEAN activity coefficients
    //  and osmotic data; the individual-ion gammas the model then yields
    //  carry the single-ion split implicit in that parameterisation.  Named,
    //  not defaulted -- see AqueousActivity::pHScale.
    const std::string& pHScale() const override;

    //  NO STATED BOUND.  The HMW pair records under
    //  data/standards/parameters/Pitzer/ carry no molality or ionic-strength
    //  range, and no source in the tree states one for the model as a whole
    //  (the "I ~ 6 mol/kg" in the tutorials guide is a claim about the
    //  SEAWATER system's validation, not a bound the parameter sets declare).
    //  So nothing is announced, and no number is written here to fill the
    //  slot.  The day a curated set carries its range, it is read there.
    ActivityDomain validityDomain() const override;

    // Freeze the per-ion Pitzer gammas for the pass state (full molality + name
    // + charge vectors).  Fills BOTH gamma(z) (charge-keyed fallback, used for
    // species absent from pairs.dat) and gammaNamed(name, z) (the per-identity
    // accessor the solver prefers).
    ActivityResult evaluate(const IonState& st, double T) const override;

    // Glass-box parameter dump (verbosity >= 3, once per solve): enumerate which
    // beta/Cphi binaries, theta/psi ternaries, and lambda/zeta neutral terms are
    // ACTIVE (non-zero) for the present ion set -- the student SEES the parameter
    // set actually in play, not a black box.
    void announceParameters(const IonState& st, std::ostream& os) const override;

    //  The complexes the (cation, anion) pair record declares its virial
    //  coefficients were fitted WITH (record key `complexes`); see
    //  AqueousActivity::pairComplexes.
    PairComplexes pairComplexes(const std::string& cation,
                                const std::string& anion) const override;
    bool needsPairRecord() const override { return true; }

    // TIER-1 self-test (the skeptic's gate): for EVERY binary in the Pitzer
    // pairs catalogue, assert this multi-ion model's single-salt-solution mean
    // ln gamma_pm AND osmotic coefficient phi reproduce PitzerSingleSalt's
    // lnGammaPM / osmoticCoefficient to floating point, and check the I -> 0
    // Debye-Huckel limiting law.  Returns the LARGER of the two max relative
    // single-salt deviations (gamma, phi) across all binaries (0 in exact
    // arithmetic; ~1e-14 from FP reassociation) -- so a caller's threshold
    // gates both.  The limiting-law ratio and the J(x) kernel deviation are
    // PRINTED at verbosity >= 3 and are not part of the returned number.
    // Mirrors IF97::verify().
    // `onlyIons` (Codex seal-audit, 2026-07-18): restrict the single-salt
    // oracle to the pairs whose cation AND anion are in the set -- the
    // per-run gate checks the CASE's ions only (an NaCl run must not depend
    // on the other 54 catalogue pairs); the FULL sweep lives in the dedicated
    // validation case (pitzer_hmw_hot_agreement, verifyGlobal).
    //  `set` (low-T L1a): the oracle runs on the SET's pairs, with the set's
    //  A_phi in both kernels.
    static double verify(int verbosity = 0,
                         const std::set<std::string>* onlyIons = nullptr,
                         const PitzerSet* set = nullptr);

    // C696 S2a-4a: every analytic dX/dT against a Richardson central difference
    // (h = 1 K and 0.5 K) of its own value function, at five temperatures
    // (298.15 K among them): the three pair forms (linear slots, Silvester-
    // Pitzer 1977, temperatureSeries; synthetic records AND every catalogue pair
    // that carries a form, restricted to `onlyIons` like verify()), the
    // TemperatureSeries of the mixing terms (all nine bases), the
    // single-salt kernel's own slopes, daPhi_dT against aPhi, and dEtheta_dA
    // against a difference in A (I = 0.5 and 3; charge pairs (1,2) and (1,3)).
    // Returns the worst relative departure (verify() throws above 1e-5 per run, 1e-8 in the full verifyGlobal sweep).
    static double verifyTemperatureForms(int verbosity = 0,
                                         const std::set<std::string>* onlyIons = nullptr);

    // TRIAL theta / psi FOR A FIT (C570 S1): the seam through which a
    // regression prices its residual with this engine rather than with a
    // second formula.  RAII: while the object lives, evaluate() and
    // announceParameters() on the CONSTRUCTING THREAD read the values set here
    // for the named like-sign pair (theta) or triplet (psi) -- order of the
    // two like-sign ions is irrelevant -- and the records for everything else;
    // the destructor restores the records.  The trial values bypass the
    // readers' process-wide memos in both directions (never served from one,
    // never written to one), so no state survives the scope.  While one is
    // alive the record announcements of the overridden terms are silent: a
    // trial value is not a record.  One at a time per thread; a second
    // construction throws.  Thread-local on purpose: a fit that evaluates on
    // worker threads must open the scope on each of them.
    class ScopedMixingOverride
    {
    public:
        ScopedMixingOverride();
        ~ScopedMixingOverride();
        ScopedMixingOverride(const ScopedMixingOverride&) = delete;
        ScopedMixingOverride& operator=(const ScopedMixingOverride&) = delete;

        // Set (or replace) a trial value; may be called repeatedly in scope.
        void setTheta(const std::string& a, const std::string& b, double value);
        void setPsi(const std::string& a, const std::string& b,
                    const std::string& opposite, double value);

        // The readers' lookups: true (and `value` filled) when a trial is set.
        bool findTheta(const std::string& a, const std::string& b,
                       double& value) const;
        bool findPsi(const std::string& a, const std::string& b,
                     const std::string& opposite, double& value) const;

        // Is a scope alive on this thread?
        static bool active();

    private:
        std::map<std::string, double> theta_;   // "a|b", a < b
        std::map<std::string, double> psi_;     // "a|b|opposite", a < b
    };
private:
    std::shared_ptr<const PitzerSet> set_;
};

} // namespace electrolyte
} // namespace Choupo
