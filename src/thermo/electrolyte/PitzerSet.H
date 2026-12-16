/* Copyright (C) 2026 Vítor Geraldes */
/*  SPDX-License-Identifier: GPL-3.0-or-later
    Part of Choupo (GPL-3.0-or-later); see NOTICE and AUTHORS.

Class
    Choupo::electrolyte::PitzerSet

Description
    A Pitzer parameter SET (low-T design D1, slice L1a): a FAMILY of Pitzer
    records fitted together, with the Debye-Hueckel slope A_phi(T) they were
    fitted with, read together and never mixed silently with the tree.

    STORAGE.  A directory, spelled as the eNRTL sets spell it:
        parameters/Pitzer/<Name>/set.dat
        parameters/Pitzer/<Name>/{pairs,theta,psi,lambda,zeta}/<stem>.dat
    resolved case-local first (constant/parameters/Pitzer/<Name>/), then the
    standards (records::resolveRecord).  A directory is a set if and only if it
    holds set.dat; the flat tree globs (parameters/Pitzer/pairs/<pair>.dat and its siblings)
    never see it.  The member records are the tree's own record forms
    (electrolytePairParameters, electrolyteMixingParameter), each carrying
    `convention <the set's convention>;`.

    set.dat:
        recordType  pitzerSet;
        name        <Name>;              // the directory's name
        model       pitzerHMW;
        convention  <word>;
        closed      yes | no;
        admits      ( H OH );            // closed only: trace ions, zero terms
        aPhi { value <A_phi at 298.15 K>;
               temperatureSeries ( { basis <word>; coefficient <c>; } ... ); }

    A_phi(T) = value + sum c [phi(T) - phi(298.15)] (PitzerTemperatureSeries,
    the deviation form; exactly `value` at 298.15 K: identity I2).  Under a set
    it REPLACES the solvent's Born-Bjerrum A_phi at every A site of both Pitzer
    kernels (E-theta included): a set's betas were fitted against its own
    A_phi and are wrong against any other.

    CLOSED / OPEN.  `closed yes`: the set owns the whole liquid; a charged
    species in play that is neither a member ion nor `admits`-listed REFUSES
    (R-P1), and no tree record is read.  `closed no`: the set's records replace
    the tree's where it holds them; every other term is the tree's, and the
    first use of a tree term is printed (`[set-open]`).

    SELECTION (D1).  `activityModel { model pitzerHMW; set <Name>; reason
    "..."; }` (or the op's `activitySet <Name>; activitySetReason "...";`).
    `reason` is required for a Pitzer set.  One selection per process,
    written once: a second, different one refuses (R-P3).

    REFUSALS, one home (this file):
        R-P1  a foreign ion in play in a closed set;
        R-P2  a member record without the set's `convention`;
        R-P3  a second, different set selection in one process;
        R-P4  an unknown set (no set.dat).

    PairSets.H is a DIFFERENT "set": per-record alternatives of one molecular
    pair (NRTL, UNIQUAC, Wilson) inside one model, with no set-level physics.
\*---------------------------------------------------------------------------*/
#pragma once

#include "core/Dictionary.H"
#include "thermo/electrolyte/PitzerTemperatureSeries.H"

#include <map>
#include <memory>
#include <set>
#include <string>
#include <vector>

namespace Choupo
{
namespace electrolyte
{

class PitzerSet
{
public:
    //  A mixing term (theta, psi, lambda, zeta): its 25 C value and its
    //  optional temperature series (deviation form).
    struct Term
    {
        double            value = 0.0;
        TemperatureSeries ts;
    };

    //  A solid the set owns (low-T D3, slice L1b): its constant as the record
    //  prints it.  The STOICHIOMETRY is the catalogue component's
    //  (`solidPhases { <name> { dissolutionReaction ... } }`); the set holds
    //  the constant only.  `form` names the printed form, today one word:
    //  toner2017eq32, ln K = a0 + a1 (1/T - 1/Tr) + a2 ln(T/Tr) + a3 (T - Tr)
    //  + a4 (T^2 - Tr^2) + a5 (1/T^2 - 1/Tr^2), Tr = 298.15 K, converted to the
    //  engine's analytic log K by ONE function (toner32ToAnalytic,
    //  SpeciationSolver.H).
    struct Solid
    {
        std::string              name;      // the catalogue's solid phase name
        std::vector<std::string> aliases;   // the set's own names (starkeyite)
        std::string              form;
        std::vector<double>      coefficients;
        std::string              source;
    };

    //  D4, the set's network.  `complexes ( ... );` in set.dat: the complexes
    //  the set admits (empty = every association is in the virial terms);
    //  absent = the tree's network, as before L1b.
    bool                     complexesDeclared = false;
    std::vector<std::string> complexes;
    //  `reportsPH no;`: the set carries no H+ of its own (H and OH are trace
    //  ions), so no pH is reported under it.
    bool                     reportsPH = true;
    //  D3, the set's solids (<set>/solids.dat), keyed by the catalogue name.
    //  A closed set that declares solids is closed over them.
    bool                         hasSolids = false;
    std::map<std::string, Solid> solids;
    //  The set's solid for a catalogue phase name OR one of its aliases, or null.
    const Solid* solid(const std::string& phase) const;
    //  The set's ice row as printed (set.dat `ice { lnK { form; coefficients; } }`);
    //  read by the freeze path (slice L3).  Empty form = none.
    Solid ice;
    //  The member ions (every ion a member record names).
    const std::set<std::string>& ions() const { return ions_; }

    std::string name;
    std::string convention;
    std::string dir;                 // the directory it was read from
    bool        closed = true;

    //  A_phi of the set and its first two T-derivatives [1/K, 1/K^2].
    double aPhi(double T) const      { return aPhi25_ + aPhiSeries_.delta(T); }
    double daPhi_dT(double T) const  { return aPhiSeries_.dDelta(T); }
    double d2aPhi_dT2(double T) const { return aPhiSeries_.d2Delta(T); }
    double aPhi25() const            { return aPhi25_; }
    const TemperatureSeries& aPhiSeries() const { return aPhiSeries_; }

    //  The member pair (flat keys, as findPitzerPair returns them), or null.
    DictPtr pair(const std::string& cation, const std::string& anion) const;
    //  Every member pair, (cation, anion).
    std::vector<std::pair<std::string, std::string>> pairs() const;
    //  A member mixing term by kind ("theta", "psi", "lambda", "zeta") and
    //  record stem (the tree's file-name spelling), or null.
    const Term* term(const std::string& kind, const std::string& stem) const;

    //  Is this species a member ion, or admitted as a trace ion?
    bool admitsIon(const std::string& ion) const
    { return ions_.count(ion) != 0 || admits_.count(ion) != 0; }
    //  R-P1: a closed set refuses a charged species in play it does not admit.
    //  `names`/`charges` parallel (the activity model's IonState).
    void checkIonsInPlay(const std::vector<std::string>& names,
                         const std::vector<double>& charges) const;

    //  Load (memoised per process) the set `name`.  R-P4 on no set.dat, R-P2 on
    //  a member without the convention.  `dirOverride` (tests): read that
    //  directory instead of resolving the name.
    static std::shared_ptr<const PitzerSet> load(const std::string& name,
                                                 const std::string& dirOverride = "");

    //  D1's write-once selection: the first call records (name, reason); a
    //  later call with the same name is a no-op; a different name refuses
    //  (R-P3).  An empty `reason` refuses.  Returns the loaded set.
    static std::shared_ptr<const PitzerSet> select(const std::string& name,
                                                   const std::string& reason,
                                                   const std::string& who);
    //  The process's selection ("" = none).
    static const std::string& selected();
    //  Tests only: forget the selection (the write-once rule is per process).
    static void resetSelectionForTest();

private:
    double            aPhi25_ = 0.0;
    TemperatureSeries aPhiSeries_;
    std::map<std::string, DictPtr> pairs_;     // "cation,anion" -> flat
    std::map<std::string, Term>    terms_;     // "kind/stem"
    std::set<std::string>          ions_;      // member ions
    std::set<std::string>          admits_;    // trace ions (closed sets)
};

} // namespace electrolyte
} // namespace Choupo
