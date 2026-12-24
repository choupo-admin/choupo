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
    Choupo::electrolyte::AqueousActivity

Description
    Abstract base for an AQUEOUS-PHASE, PER-ION activity-coefficient model on a
    MOLALITY basis -- the currency the SpeciationSolver's mass-action network
    speaks (gamma_i m_i = a_i, with i an ion / dissolved complex referenced to
    the infinite-dilution-in-water state).

    WHY A NEW BASE (and not Choupo::ActivityModel) -----------------------------
    The settled property contract forbids a "parallel I* taxonomy", i.e. a
    DUPLICATE of an existing hierarchy.  This is NOT a duplicate: it is the
    FIRST interface of its kind in Choupo.  The molecular `ActivityModel`
    (src/thermo/activityCoefficient/) is a mole-fraction, SYMMETRIC-frame,
    per-component model -- gamma_i(T, x) on the Lewis-Randall reference with
    pure-liquid standard states.  An aqueous electrolyte gamma is a DIFFERENT
    object: molality currency, an UNSYMMETRIC (infinite-dilution-in-water)
    reference, charged species, and (for Pitzer/eNRTL) a gamma that depends on
    the FULL composition through ionic strength and specific-ion interaction --
    not on a single mole-fraction vector.  The two cannot share a signature
    without lying about one of them, so `ActivityModel` is left untouched and
    this sibling base is introduced for the aqueous per-ion currency.

    THE INTERFACE SHAPE (settled design) ---------------------------------------
    `evaluate(IonState, T)` is handed the WHOLE frozen state of one
    gamma-fixed-point pass:
      * the full molality vector + matching charges of every aqueous species,
      * the ionic strength I [mol/kg] computed from them,
      * the temperature T [K].
    Davies needs only (z, I, T) and ignores the rest; PitzerHMW (slice S2) will
    need the FULL molality vector and charges (its ln gamma_i is a double sum
    over ALL species, not a function of I alone).  Passing the whole state now
    means S2 adds a builtin with ZERO interface churn.

    `evaluate` returns an `ActivityResult` that carries, frozen for the pass:
      * `A`        -- the Debye-Huckel slope at T (echoed into the report;
                      Davies' log10-base A, 0.51 at 25 C),
      * `gamma(z)` -- gamma for an ion of charge z (the per-ion accessor the
                      SpeciationSolver calls for each master / complex / H+;
                      Davies is a pure function of |z|, I, A so a charge-keyed
                      accessor reproduces today's per-species call EXACTLY).
                      The accessor returns the activity COEFFICIENT itself (not
                      its log) computed by the SAME expression as the inline
                      Davies it replaces -- so the byte-for-byte values the
                      solver feeds into log/multiply downstream are unchanged.
    S2 (LANDED): Pitzer gamma is species-SPECIFIC (not a function of charge
    alone).  `IonState` now carries per-species identity (`name`, parallel to
    molality/charge) and `ActivityResult` gains an OPTIONAL per-IDENTITY
    accessor `gammaNamed(name, z)` alongside `gamma(z)`; the Davies builtin
    leaves `gammaNamed` null and keeps the charge-only form, so the solver falls
    back to `gamma(z)` everywhere for Davies and that path stays byte-identical.
    PitzerHMW (builtin "pitzerHMW") fills `name`/`gammaNamed`; the solver prefers
    the named accessor whenever it is set.

    The water activity: ln a_w = -(M_w/1000) phi sum_i m_i.  The osmotic
    coefficient phi is the solvent's non-ideality -- it is NOT 1 in a real brine
    (a_w < x_w; this is the osmotic pressure).  A model that can supply phi fills
    `ActivityResult::osmotic`; PitzerHMW returns the rigorous HMW osmotic sum on
    the SAME virial parameters as its gammas, so a_w is Pitzer-consistent (the
    gypsum a_w^2 leg, the boiling-point elevation, the osmotic pressure all use
    it).  When `osmotic` is null (Davies), the solver keeps phi = 1 (the dilute
    approximation, consistent with Davies being indicative beyond I ~ 0.5).
\*---------------------------------------------------------------------------*/

#pragma once

#include <functional>
#include <iosfwd>
#include <map>
#include <memory>
#include <string>
#include <vector>

namespace Choupo {
namespace electrolyte {

// The frozen state of one gamma-fixed-point pass handed to an activity model.
// Davies reads only {I, T}; PitzerHMW (S2) reads the full {name, molality,
// charge} vectors as well.  `name`, `molality` and `charge` are parallel arrays
// over the aqueous species in the pass (masters + H + complexes), EXCLUDING any
// species not in the aqueous phase (e.g. the exchange site X-, which the solver
// keeps out of I / a_w by construction).
//
// `name` is the per-species identity (e.g. "Na", "Cl", "H", "CaCO3aq").  Davies
// ignores it (gamma is a pure function of |z|, I); Pitzer NEEDS it -- ln gamma_i
// is a double sum over EVERY other ion, keyed by the (cation,anion) pair params
// in pairs.dat, so the model must know WHICH ions are present, not just their
// charges.  S1 left `name` empty (Davies-only); S2 fills it.
struct SetSolids;      // the solids of a parameter set (SetSolids.H)

struct IonState
{
    std::vector<std::string> name;  // species identity (parallel to molality)
    std::vector<double> molality;   // m_i [mol/kg water]
    std::vector<double> charge;     // z_i (parallel to molality)
    double              I = 0.0;    // ionic strength [mol/kg] (solver-computed)
    double              T = 298.15; // [K]
    //  r_w = n_w,true / n_w,apparent (C715 E4-0d, design note E4-0a 2.1).
    //  The framework's molality is per kg of APPARENT water; a model whose
    //  activities are on TRUE water (the Austgen 1989 eNRTL set) needs the
    //  water the formations consumed or released.  The solver fills it from
    //  an oxygen balance ONLY for a model that asks (`wantsTrueWater`); every
    //  other model sees 1.0 and is byte-identical.
    double              waterRatio = 1.0;
};

// The model's output for the pass: the Debye-Huckel slope echoed into the
// report plus the per-ion gamma accessors the mass-action network calls.
//
//   gamma(z)            -- gamma for an ion of charge z (the ONLY accessor
//                          Davies needs; a pure function of |z|, I, A).
//   gammaNamed(name, z) -- OPTIONAL per-IDENTITY gamma (Pitzer).  When a model
//                          sets it, the solver PREFERS it for every species it
//                          can name (masters, H, complexes), passing the charge
//                          as the fallback the implementation uses for a species
//                          whose name is absent from its parameter set.  When it
//                          is null (Davies), the solver falls back to gamma(z)
//                          EVERYWHERE -- so the Davies path is byte-identical to
//                          the charge-only form it had before this field existed.
struct ActivityResult
{
    double A = 0.51;                        // Debye-Huckel slope at T (log10 base)
    std::function<double(double z)> gamma;  // gamma_i for an ion of charge z
    std::function<double(const std::string& name, double z)> gammaNamed; // optional (Pitzer)
    // OPTIONAL osmotic coefficient phi for the frozen pass (the solvent's non-
    // ideality).  When a model sets it, the solver computes the water activity
    // as  a_w = exp(-M_w/1000 * phi * sum_i m_i)  instead of the phi = 1 dilute
    // approximation.  PitzerHMW fills it (the rigorous HMW osmotic sum on the
    // SAME parameters as the gammas); Davies leaves it null -> the solver keeps
    // phi = 1 (consistent with Davies being a dilute/indicative model).
    std::function<double()> osmotic;
};

// THE VALIDITY DOMAIN AN ACTIVITY MODEL DECLARES ABOUT ITSELF (DEV.md 4c C188
// item 4, 2026-10-31).  Until then the only domain check in the engine was a
// branch in SpeciationSolver on the model's NAME with Davies' 0.5 mol/kg band
// written inline, and two property ops restated the number in their own text:
// three homes for one fact about one model, and a model added later would
// have been silently "in domain" everywhere because nobody had written its
// name into the branch.  Now each model states its band HERE, with the source
// that states it, and every caller asks `beyond(I)` and prints `sentence(I)`
// -- no caller decides a domain, and no caller names a model.
//
// An ABSENT bound is a fact too: `I_max <= 0` means "no bound stated in the
// tree", and then nothing is announced.  A number nobody can cite is never
// written here to fill the slot (a default here would be a second Davies band
// under another model's name).
//
// Ionic strength only.  Temperature is checked where a model's PARAMETERS are
// read (each Edwards record's Trange, the K(T) fits' ranges), because a
// temperature window is a property of a parameter set, not of the equation.
struct ActivityDomain
{
    double      I_max = 0.0;   // upper ionic strength [mol/kg]; <= 0: no stated bound
    std::string source;        // who states the bound (cited, never inferred)
    std::string subject;       // how the sentence names the model ("Davies")
    std::string bandLabel;     // what the band is ("trust range")
    std::string consequence;   // what a result beyond it is
    std::string beyondPhrase;  // short form for a banner ("indicative beyond")
    std::string criterion;     // what "trustworthy" means, MEASURED (an error
                               // limit and against what); empty: none stated

    bool stated() const { return I_max > 0.0; }
    bool beyond(double I) const { return stated() && I > I_max; }

    // "~0.5 mol/kg trust range" -- the band as the model names it.
    std::string band() const;
    // "trustworthy to I ~ 0.5 mol/kg (<criterion>), indicative beyond"
    // (banner form; the parenthesis only when a criterion is stated), or
    // "no ionic-strength bound stated" when the model states none.
    std::string bannerPhrase() const;
    // "<subject> activity at I = 1.66 mol/kg -- beyond its <band>;
    //  <consequence>" -- THE sentence every caller prints.
    std::string sentence(double I) const;
};

class AqueousActivity
{
public:
    virtual ~AqueousActivity() = default;

    // THE VALIDITY DOMAIN THIS MODEL STATES (see ActivityDomain above).  PURE
    // VIRTUAL for the reason pHScale is: a new model must declare its band,
    // or that it has none, or it does not compile.
    virtual ActivityDomain validityDomain() const = 0;

    // The activity model's registered name (e.g. "davies").
    virtual const std::string& modelName() const = 0;

    // THE pH SCALE THIS MODEL DEFINES.  PURE VIRTUAL, deliberately: a pH is
    // -log10(gamma_H * m_H), so the number a model reports is meaningless
    // without the single-ion convention its gamma_H rides on -- and single-ion
    // activity coefficients are NOT measurable, they exist only relative to a
    // convention.  At I = 0.68 the free, total and NBS scales differ by 0.1 to
    // 0.3 units, more than many differences this project treats as
    // significant.  A default here would let a new model inherit somebody
    // else's convention silently, so there is none: declare it or do not
    // compile.  (Choupo doctrine everywhere else too -- the case declares its
    // convention and the engine reads it, never the reverse.)
    virtual const std::string& pHScale() const = 0;

    // Freeze the per-ion activity coefficients for the current pass state.
    virtual ActivityResult evaluate(const IonState& st, double T) const = 0;

    // OPTIONAL glass-box parameter dump: print, ONCE per solve at verbosity >= 3,
    // exactly which model parameters are ACTIVE for the present ion set, so the
    // student SEES the parameter set in play (not a black box).  Default no-op
    // (Davies has only A; nothing to enumerate).  PitzerHMW overrides it to list
    // the live beta/Cphi binaries, the theta/psi ternaries, and the lambda/zeta
    // neutral terms.  Takes the same frozen IonState the gammas were built from.
    virtual void announceParameters(const IonState& /*st*/,
                                    std::ostream& /*os*/) const {}

    // Whether the model's set OWNS ITS NETWORK and leaves this complex out: it
    // declares the complexes it was fitted with, carries no species of this
    // name and does not list it, so the association is in its coefficients.
    // Default false: the set does not say, and the pair rule below decides.
    virtual bool leavesOut(const std::string& /*complex*/) const { return false; }

    // WHICH COMPLEXES A PAIR'S PARAMETERS WERE FITTED WITH (C697).  A virial
    // set regressed on complete dissociation carries a cation-anion pair's
    // association INSIDE its coefficients (the beta2 of a 2-2 sulfate is that
    // association); activating the network's ion pair for the same two ions
    // beside it counts the association twice.  The pair's own record says
    // which complexes its fit assumed (`complexes ( HSO4 );`, or the empty
    // list for complete dissociation), and the speciation network activates
    // only those.  `hasRecord` false: the set holds nothing for this pair, so
    // nothing can be counted twice.  `declared` false: a record written
    // before the key existed -- the network is left as it was and the solver
    // says so.  Default: a charge-only model (Davies) has no pair records.
    struct PairComplexes
    {
        bool hasRecord = false;
        bool declared  = false;
        std::vector<std::string> complexes;
        //  The solid phases whose solubility constant was fitted WITH these
        //  coefficients (record key `solidPhases`): a constant is valid only
        //  with the activity coefficients it was regressed with, so on this
        //  set the solid is judged on that constant and on no other.
        std::vector<std::string> solidPhases;
    };
    virtual PairComplexes pairComplexes(const std::string& /*cation*/,
                                        const std::string& /*anion*/) const
    { return {}; }

    //  Whether this model NEEDS a record per cation-anion pair: with none, the
    //  pair's coefficients count as zero and what is left is the long-range
    //  term alone.  In a mixture that is an approximation; for the one salt a
    //  caller asks about it is no answer, and the caller refuses.  Default
    //  false: a charge-only model (Davies) has no pair records to miss.
    virtual bool needsPairRecord() const { return false; }

    //  THE SOLIDS OF THE MODEL'S PARAMETER SET (SetSolids.H): the constants
    //  that go with these activity coefficients.  Null (the default): the
    //  model reads the catalogue tree and the catalogue's constants serve.
    //  A closed set prices its own solids and no other.
    virtual const SetSolids* setSolids() const { return nullptr; }

    //  THE HEAT OF MIXING (X2; sec:extended-uniquac).  One rule, named after
    //  no model: the relative enthalpy of the solution enters the liquid
    //  enthalpy only when the model supplies the temperature derivative of
    //  its OWN excess Gibbs energy for every interaction present.  Then
    //      L = -R T^2 sum_j n_j (d ln gamma_j/dT)_{n}   [J per kg of water]
    //  over water and every species of `st` (n_j = m_j, n_w = waterRatio/M_w),
    //  the analytic derivative of the same G^E the gammas come from.  Not
    //  supplied (the default): `supplied` false and `why` names the reason;
    //  the heat of dilution then stays an announced omission.
    struct HeatOfMixing
    {
        bool        supplied = false;
        double      perKgWater = 0.0;
        std::string why;
    };
    virtual HeatOfMixing heatOfMixing(const IonState& /*st*/, double /*T*/) const
    {
        HeatOfMixing h;
        h.why = "the model supplies no temperature derivative of its own excess"
                " Gibbs energy";
        return h;
    }

    //  TRUE WATER (C715 E4-0d).  True: the solver computes r_w from the
    //  oxygen balance of the apparent material once per gamma pass and hands
    //  it in IonState::waterRatio, and it iterates the pass until the frozen
    //  gammas themselves have converged (the gammas then depend on the
    //  composition through x_w,true, not on I and a_w alone).  Default false:
    //  davies, pitzerHMW, ... stay byte-identical.
    virtual bool wantsTrueWater() const { return false; }

    //  THE COMPOSITION WINDOW a parameter SET was regressed on (design note
    //  E4-0a section 5): a sentence when the state is beyond it, else empty.
    //  `validityDomain()` stays the ionic-strength band; this is the set's
    //  own (amine concentration, loading).  Default: no set, no window.
    virtual std::string domainNote(const IonState& /*st*/) const { return {}; }

    //  A PLACEHOLDER INTERACTION IN PLAY: the sentence when `present` holds for
    //  both species of a pair whose printed value is not a fit (declared by the
    //  set's record), else empty.  It depends on WHICH species are present, never
    //  on their amounts, so it is true at every state of a search and the
    //  speciation says it at any solve (domainNote carries numbers and is said
    //  at an answer only).  Default: none declared.
    virtual std::string placeholderNote(
        const std::function<bool(const std::string&)>& /*present*/) const { return {}; }

    //  A model whose long-range term needs a pure SOLVENT's liquid density
    //  (the mixed-solvent A_phi of eNRTL) receives it from the caller, who
    //  takes it from liquidProperty::evaluate (CLAUDE.md section 6: a liquid
    //  density has ONE door).  Default: the model needs none; ignored.
    virtual void setSolventDensity(const std::string& /*solvent*/,
                                   std::function<double(double T)> /*rho*/) {}

    // ---- explicit factory (the settled Choupo pattern; NO auto-registration) -
    using Factory = std::function<std::unique_ptr<AqueousActivity>()>;

    static void registerType(const std::string& name, Factory f);

    // Build a model by name; throws listing the available names on an unknown
    // one (only "davies" is registered in S1).
    static std::unique_ptr<AqueousActivity> New(const std::string& name);

    // The names currently registered (for the unknown-name refusal message).
    static std::vector<std::string> availableTypes();

    // Register the builtins (S1: Davies only).  Called EXPLICITLY in main.cpp,
    // mirroring every other Choupo registry -- no static-init magic.
    static void registerBuiltins();

private:
    static std::map<std::string, Factory>& registry();
};

//  RETIRED MODELS (owner's decision, 2026-12-23).  The per-ion models
//  `bromley` and `meissner` were removed from the engine: measured on the
//  same NaCl data against Pitzer and eNRTL they err several times more in
//  the osmotic coefficient and in the heat of dilution, and neither is an
//  excess-Gibbs function from which a heat of mixing and a heat capacity
//  follow.  Git history keeps the code and the records.  This returns the
//  refusal sentence when `name` (any spelling case, any of the doors that
//  name an aqueous activity model) is one of them, else an empty string;
//  every door throws it as is.  Nothing falls back to another model.
//  The parameter set `extendedUNIQUAC/Garcia2006` left on 2026-12-24 and is
//  answered here too: no open licence, and Leal2025 prints its 91 pairs.
std::string retiredActivityModelRefusal(const std::string& name);

} // namespace electrolyte
} // namespace Choupo
