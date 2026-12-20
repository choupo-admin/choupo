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
  loadSalt(cation, anion) -- the ONE place that turns a pair of ion NAMES into a
  configured single-salt Pitzer kernel, reading the curated catalogue
  (species/<name>.dat + parameters/Pitzer/pairs/).  Charges come from
  the species record;
  the salt stoichiometry is DERIVED from electroneutrality (Ca + Cl -> CaCl2).

  Single source of the catalogue-loading + stoichiometry logic, shared by every
  choupoProps op that consumes the electrolyte model (pitzerActivity,
  crystallizer, singleEffectEvaporator) -- so the Pitzer math is never duplicated
  per op (the forum's "single-source-of-math" rule).
\*---------------------------------------------------------------------------*/

#pragma once

#include "core/Identifiers.H"
#include "thermo/Database.H"
#include "thermo/RecordResolver.H"
#include "thermo/ThermoAnnounce.H"
#include "thermo/PairAudit.H"
#include "thermo/electrolyte/PitzerSingleSalt.H"
#include "thermo/electrolyte/ENRTLSingleSalt.H"
#include "thermo/electrolyte/ElectrolyteTemperatureSpan.H"
#include "core/Advisory.H"
#include "core/Origin.H"
#include "core/Dictionary.H"

#include <cstdlib>
#include <filesystem>
#include <iomanip>
#include <iostream>
#include <numeric>
#include <map>
#include <set>
#include <sstream>
#include <stdexcept>
#include <string>
#include <vector>

namespace Choupo {
namespace electrolyte {

namespace fs = std::filesystem;

// ---- Case-local overlay for the electrolyte catalogue -------------------
//  EXACTLY like the component overlay (Database): the NEAREST
//  `constant/electrolyte/<file>` walking UP from the cwd OVERRIDES the standard
//  `standards/electrolyte/<file>` -- so a case that copies the ion/pair/tau
//  entries it uses into `constant/electrolyte/` is FULLY self-contained (every
//  parameter the solver reads lives in the case), while the standard catalogue
//  fills any entry the case did not localise (per-ENTRY merge, case wins).
inline fs::path caseElectrolytePath(const std::string& file)
{
    fs::path p = fs::current_path();
    for (int up = 0; up < 6; ++up)
    {
        fs::path cand = p / "constant" / "electrolyte" / file;
        if (fs::exists(cand)) return cand;
        if (!p.has_parent_path()) break;
        p = p.parent_path();
    }
    return {};
}

// A parsed dictionary, held for the life of the run.  `findPitzerPair` is called
// once per (cation, anion) per activity-model construction, and a scaling scan
// constructs one model per grid point -- so re-reading and re-parsing the pair
// file from disk on every call turned a 40-point scan into thousands of file
// parses.  The flagship brine case ran at 100 % CPU for minutes and was written
// off as a non-convergent solve; it was neither.  Parse once, keyed by path.
inline const DictPtr& parsedOnce(const fs::path& p)
{
    static std::map<std::string, DictPtr> cache;
    auto it = cache.find(p.string());
    if (it == cache.end())
        it = cache.emplace(p.string(), Dictionary::fromFile(p.string())).first;
    return it->second;
}

// The overlay announcement is a CURATION fact -- which file won for which pair --
// so it belongs in the log exactly ONCE, not once per solver iteration.
inline bool announceOnce(const std::string& key)
{
    static std::set<std::string> said;
    return said.insert(key).second;
}

// Catalogue files to scan, case-local FIRST (overlay) then standard (base).
inline std::vector<fs::path> electrolytePaths(const std::string& file)
{
    std::vector<fs::path> v;
    fs::path cl = caseElectrolytePath(file);
    if (!cl.empty()) v.push_back(cl);
    fs::path st = fs::path(Database::currentRoot()) / "standards" / "electrolyte" / file;
    if (fs::exists(st)) v.push_back(st);
    return v;
}

// Find a (cation,anion)-keyed entry, case-local first; LOUD announce when a
// case-local file supplies it (no silent crutch -- the student sees the overlay).
inline DictPtr findPair(const std::string& file, const std::string& listKey,
                        const std::string& cation, const std::string& anion)
{
    bool first = true;
    for (const auto& path : electrolytePaths(file))
    {
        const bool isCase = first && !caseElectrolytePath(file).empty();
        first = false;
        auto d = parsedOnce(path);
        for (const auto& p : d->lookupDictList(listKey))
            if (p->lookupWord("cation") == cation && p->lookupWord("anion") == anion)
            {
                if (isCase && thermoAnnounce())
                    std::cerr << "[overlay] electrolyte (" << cation << "," << anion
                              << ") from case-local " << path.string() << "\n";
                return p;
            }
    }
    return nullptr;
}

// Bridge a NESTED species/<name>.dat record to the FLAT inline keys every
// ion accessor expects (z/MW/hfAq/sAq/cpAq/radius/D0).  CONDITIONAL emission
// preserves found() semantics (so e.g. Electrochem's LOUD !found("radius") still
// fires for ions without a transport tier, and ionAqReference returns false for
// an hfAq-less ion).  setprecision(17) = double max_digits10 -> bit-exact
// round-trip, so no golden KPI drifts.
inline DictPtr bridgeTrueIon(const DictPtr& r, const std::string& species)
{
    std::ostringstream os;  os << std::setprecision(17);
    os << "species " << species << "; ";
    // P0 semantico (2026-07-18): the species' display identity is its
    // FORMULA ("Na+", "O2") -- `ion` was ontologically wrong for the neutral
    // dissolved gases (O2(aq) is NOT an ion).  The flat key keeps the old
    // name for its consumers; the DATA key is `formula`.
    if (r->found("formula")) os << "ion \"" << r->lookupWord("formula") << "\"; ";
    os << "z " << static_cast<int>(r->lookupScalar("charge")) << "; ";
    if (r->found("MW")) os << "MW " << r->subDict("MW")->lookupScalar("value") << "; ";
    if (r->found("aqueousThermo"))
    {
        auto a = r->subDict("aqueousThermo");
        if (a->found("hfAq")) os << "hfAq " << a->subDict("hfAq")->lookupScalar("value") << "; ";
        if (a->found("sAq"))  os << "sAq "  << a->subDict("sAq")->lookupScalar("value")  << "; ";
        if (a->found("cpAq")) os << "cpAq " << a->subDict("cpAq")->lookupScalar("value") << "; ";
        //  THE REDUCED-IDENTITY RULE, fifth encounter (C376): the per-datum
        //  provenance of the formation data rides as flat keys
        //  (<datum>origin, <datum>method) so ionAqReference() can announce
        //  an estimate when a run consumes it.  No provenance, no keys.
        if (a->found("provenance"))
        {
            auto pv = a->subDict("provenance");
            for (const char* datum : { "hfAq", "sAq", "cpAq" })
            {
                if (!pv->found(datum)) continue;
                auto d = pv->subDict(datum);
                if (d->found("origin"))
                    os << datum << "origin " << d->lookupWord("origin") << "; ";
                if (d->found("method"))
                {
                    std::string m = d->lookupWord("method");
                    for (auto& c : m) if (c == '"') c = '\'';
                    os << datum << "method \"" << m << "\"; ";
                }
            }
        }
    }
    if (r->found("transport"))
    {
        auto t = r->subDict("transport");
        if (t->found("radius")) os << "radius " << t->subDict("radius")->lookupScalar("value") << "; ";
        if (t->found("D0"))     os << "D0 "     << t->subDict("D0")->lookupScalar("value")     << "; ";
        //  THE REDUCED-IDENTITY RULE, fourth encounter (2026-09-19): a
        //  species record may declare WHERE its D0 came from --
        //  `transport { provenance { D0 { origin; method; reviewStatus;
        //  notes; } } }`, the shape the stack and module records use --
        //  and this bridge dropped it, so an ESTIMATED diffusivity was read
        //  in the same silence as a measured one.  The wine tutorial's
        //  organic anions carry exactly that block.  Flat keys, so ionD0()
        //  can announce the estimate once per run.
        if (t->found("provenance") && t->subDict("provenance")->found("D0"))
        {
            auto pv = t->subDict("provenance")->subDict("D0");
            auto quote = [](std::string s)
            {
                for (auto& c : s) if (c == '"') c = '\'';
                return "\"" + s + "\"";
            };
            if (pv->found("origin"))
                os << "D0origin " << pv->lookupWord("origin") << "; ";
            if (pv->found("reviewStatus"))
                os << "D0reviewStatus " << pv->lookupWord("reviewStatus") << "; ";
            if (pv->found("method"))
                os << "D0method " << quote(pv->lookupWord("method")) << "; ";
            if (pv->found("notes"))
                os << "D0notes " << quote(pv->lookupWord("notes")) << "; ";
        }
    }
    //  THE REDUCED-IDENTITY RULE, third encounter (first: dissociatesTo;
    //  second: formula -- CLAUDE.md sec.5): this bridge REBUILDS the record,
    //  so every fact it does not copy is silently absent downstream.  The
    //  volumetric block (rung 1, 2026-08-11) rides as flat keys; when you
    //  add a field the runtime reads off a species, add it HERE too.
    if (r->found("volumetric"))
    {
        auto v = r->subDict("volumetric");
        if (v->found("V0"))
            os << "V0 " << v->subDict("V0")->lookupScalar("value") << "; ";
        if (v->found("convention"))
            os << "volConvention " << v->lookupWord("convention") << "; ";
    }
    return Dictionary::fromString(os.str());
}

// The RAW model-species record: ONE typed file per model species
// (species/<name>.dat, the 2026-07-18 flat-file decision -- the aqueous
// monolith dismantled; a sealed case copies exactly the species it reaches).
// The case-local ions.dat overlay is a separate first-wins leg handled by the
// callers (findAqueousSpecies); here the resolution is the standard record
// ladder: case-local constant/species/<name>.dat (walk-up) -> standards
// species/<name>.dat, sealed-forbidden past the case.  nullptr when absent.
inline DictPtr rawSpeciesRecord(const std::string& species)
{
    const fs::path f = records::resolveRecord("species/" + species + ".dat");
    if (!f.empty() && fs::exists(f)) return parsedOnce(f);
    return nullptr;
}

// The GENERIC aqueous model-species lookup (charged AND neutral -- O2(aq) is
// a neutral molecular species, NOT an ion; P0 semantico 2026-07-18).  Bridged
// flat record, or nullptr.
inline DictPtr findAqueousSpecies(const std::string& species)
{
    //  RETIRED 2026-08-02.  `constant/electrolyte/ions.dat` was a monolith
    //  LIST of inline identities, read FIRST and whole-row-first-wins -- so it
    //  SHADOWED the very record it duplicated.  It did, in the corpus: the
    //  tartrate case shipped Tart and HTart in the sidecar while
    //  constant/species/Tart.dat and HTart.dat sat beside it holding the same
    //  four numbers, and a correction to the curated record would have been
    //  silently ignored.  Every field the sidecar could carry (formula,
    //  charge, MW, hfAq/sAq/cpAq, radius/D0) has a canonical home in the
    //  typed per-species record, so this leg bought nothing but a second
    //  home.  Refuse it by name rather than keep reading it.
    const fs::path legacyIons = caseElectrolytePath("ions.dat");
    if (!legacyIons.empty())
        throw std::runtime_error("electrolyte: " + legacyIons.string()
            + " is the RETIRED monolith identity list -- it shadowed the typed"
              " per-species records instead of extending them, which is the"
              " arity failure it existed to avoid.  Write ONE file per species"
              " at constant/species/<name>.dat (recordType modelSpecies;"
              " name; formula; charge; MW { value; unit } and, where curated,"
              " aqueousThermo { hfAq { value; unit } }) and delete this file;"
              " data/standards/species/ holds the shape to copy.");
    DictPtr rec = rawSpeciesRecord(species);
    if (rec) return bridgeTrueIon(rec, species);
    if (records::sealed())
        records::refuseSealed("species/" + species + ".dat",
                              "aqueous species record");
    return nullptr;
}

// The CHARGED wrapper: ion physics only (Pitzer pair legs, salt stoichiometry
// from electroneutrality).  A charge-0 species here is a GRAMMAR error --
// refuse loudly, never treat a neutral as a cation/anion.
inline DictPtr findIon(const std::string& species)
{
    DictPtr r = findAqueousSpecies(species);
    if (r && static_cast<int>(r->lookupScalar("z")) == 0)
        throw std::runtime_error("electrolyte: species '" + species
            + "' is NEUTRAL (charge 0) -- it is a dissolved molecular"
              " species, not an ion; the ion-physics path refuses it.");
    return r;
}

// Bridge a NESTED per-pair record (parameters{ beta0.. }) to the FLAT inline keys
// the callers expect (loadSalt/readPair/pairCalorimetricFit/ElectrolyteActivity).
// beta0/beta1/Cphi are REQUIRED (lookupScalar throws if absent); beta2/alpha1/
// alpha2 + the optional T-slots/lphiValidityMax are emitted when present (faithful,
// NOT defaulted); calorimetricFit is a WORD.  setprecision(17) -> bit-exact.
// A salt record Choupo REGRESSED (DEV.md 4c C311) carries a `provenance {}`
// block: its review status, its `review {}` block and its fit grade are voiced
// through the SAME reader the molecular pairs use (PairAudit.H -- one
// sentence, one once-per-process channel).  A record with no provenance block
// (every literature record before C311) is not touched: nothing is printed and
// nothing is read that was not read before.
inline void auditRegressedSaltRecord(const DictPtr& raw, const std::string& label)
{
    if (!raw || !raw->found("provenance")) return;
    PairResolution r;
    fillPairAudit(r, raw->subDict("provenance"), label, /*requireOrigin=*/true);
}

// The record's DECLARED temperature validity, flattened for the bridges
// (`validityTmin`/`validityTmax` [K]); nothing is written when the record
// declares none.  One reader for both kernels (ElectrolyteTemperatureSpan.H).
inline void appendDeclaredTemperatureSpan(std::ostringstream& os, const DictPtr& r)
{
    if (!r->found("provenance")) return;
    auto prov = r->subDict("provenance");
    if (!prov->found("validity")) return;
    auto v = prov->subDict("validity");
    if (!v->found("temperature")) return;
    auto t = v->subDict("temperature");
    if (!t->found("min") || !t->found("max")) return;
    os << "validityTmin " << t->lookupScalar("min", Dims::temperature) << "; ";
    os << "validityTmax " << t->lookupScalar("max", Dims::temperature) << "; ";
}

// C696 S2a: the record's `temperatureSeries { <q> ( { basis <word>; coefficient <c>;
// [T0 <K>;] } ... ); }` block, flattened to the INTERNAL keys PitzerTemperatureSeries.H
// reads (tSeries_<q>, tSeries_<q>_<word>, tSeries_<q>_<word>_T0).  The grammar's
// refusals that need the raw record (unknown quantity, unknown basis word, a repeated
// basis, a pole word without T0 / a plain word with one) fire here, by name.
inline void appendTemperatureSeries(std::ostringstream& os, const DictPtr& r)
{
    if (!r->found("temperatureSeries")) return;
    const std::string who = "pitzer pair record temperatureSeries";
    if (!r->found("tCorrelationForm") || r->lookupWord("tCorrelationForm") != "temperatureSeries")
        throw std::runtime_error(who + ": the record carries a temperatureSeries block but does"
            " not declare `tCorrelationForm temperatureSeries;` -- dead data is a lie; declare"
            " the form or remove the block");
    os << "tSeries 1; ";
    auto blk = r->subDict("temperatureSeries");
    for (const auto& k : blk->keys())
    {
        bool known = false;
        for (const char* const* q = electrolyte::seriesQuantities(); *q; ++q)
            if (k == *q) known = true;
        if (!known)
            throw std::runtime_error(who + ": quantity '" + k
                + "' is not allowed (legal: beta0 | beta1 | beta2 | Cphi)");
    }
    for (const char* const* q = electrolyte::seriesQuantities(); *q; ++q)
    {
        if (!blk->found(*q)) continue;
        electrolyte::TemperatureSeries s;
        for (const auto& t : blk->lookupDictList(*q))
            s.add(t->lookupWord("basis"), t->lookupScalar("coefficient"),
                  t->found("T0"), t->found("T0") ? t->lookupScalar("T0") : 0.0,
                  who + " " + *q);
        os << "tSeries_" << *q << " " << s.terms.size() << "; ";
        for (const auto& t : s.terms)
        {
            const std::string key = std::string("tSeries_") + *q + "_"
                                  + electrolyte::seriesBasisWord(t.basis);
            os << key << " " << t.c << "; ";
            if (electrolyte::seriesBasisHasPole(t.basis)) os << key << "_T0 " << t.T0 << "; ";
        }
    }
}

inline DictPtr bridgePitzerPair(const DictPtr& r)
{
    auto pr = r->subDict("parameters");
    std::ostringstream os;  os << std::setprecision(17);
    os << "beta0 " << pr->lookupScalar("beta0") << "; ";
    os << "beta1 " << pr->lookupScalar("beta1") << "; ";
    os << "Cphi "  << pr->lookupScalar("Cphi")  << "; ";
    for (const char* k : {"beta2", "alpha1", "alpha2",
                          "dbeta0_dT", "dbeta1_dT", "dbeta2_dT", "dCphi_dT", "lphiValidityMax",
                          "sp_q1", "sp_q2", "sp_q3", "sp_q4", "sp_q5",
                          "sp_q6", "sp_q9", "sp_q10",
                          "sp_q11", "sp_q12", "sp_q13", "sp_q14",
                          "TvalidLo", "TvalidHi"})
        if (pr->found(k)) os << k << " " << pr->lookupScalar(k) << "; ";
    if (pr->found("calorimetricFit"))
        os << "calorimetricFit " << pr->lookupWord("calorimetricFit") << "; ";
    // The record's DECLARED T-correlation form sits at the TOP LEVEL of the
    // record, beside `model`, not inside `parameters {}` -- so it is carried
    // across explicitly.  Dropping it (as this bridge did until 2026-11-12)
    // told every run that a record declaring its form had not, and left the
    // declared-form-vs-fields refusal of resolveTCorrelationForm unreachable
    // for every standards record.
    if (r->found("tCorrelationForm"))
        os << "tCorrelationForm " << r->lookupWord("tCorrelationForm") << "; ";
    //  C697: the complexes this pair's coefficients were fitted WITH (top
    //  level of the record, beside `model`).  Carried across so the
    //  speciation network can read the declaration; absent = undeclared.
    if (r->found("complexes"))
    {
        os << "complexes ( ";
        for (const auto& c : r->lookupWordList("complexes")) os << c << " ";
        os << "); ";
    }
    //  C697: the solid phases whose solubility constant was fitted with
    //  these coefficients (top level, beside `complexes`).
    if (r->found("solidPhases"))
    {
        os << "solidPhases ( ";
        for (const auto& c : r->lookupWordList("solidPhases")) os << c << " ";
        os << "); ";
    }
    appendDeclaredTemperatureSpan(os, r);
    appendTemperatureSeries(os, r);
    return Dictionary::fromString(os.str());
}

// The pair record's temperature-correlation form, DECLARED + cross-checked
// (forum #101/#103: `tCorrelationForm` is a typed contract, never a silent
// field probe).  Legal words: `constant298` | `linearSlopes` |
// `silvesterPitzer1977`.  A record that declares one form but carries the
// fields of another REFUSES (dead data is a lie); an UNDECLARED record with
// T-fields resolves by the historical inference and files a deduped
// "provenance" advisory asking for the declaration -- byte-identical
// behaviour, now with the gap on the record's ledger.  Shared by BOTH
// Pitzer readers (single-salt loadSalt + PitzerHMW::readPair): one contract.
inline std::string resolveTCorrelationForm(const DictPtr& p,
                                           const std::string& pairName)
{
    const bool hasSp    = p->found("sp_q1");
    const bool hasSlope = p->found("dbeta0_dT") || p->found("dbeta1_dT")
                       || p->found("dCphi_dT") || p->found("dbeta2_dT");
    const std::string declared =
        p->found("tCorrelationForm") ? p->lookupWord("tCorrelationForm") : "";
    if (declared == "temperatureSeries")
    {
        if (!electrolyte::flatHasAnySeries(p))
            throw std::runtime_error("pitzer pair " + pairName
                + ": tCorrelationForm temperatureSeries declared but the record carries"
                  " no temperatureSeries block");
        if (hasSp || hasSlope)
            throw std::runtime_error("pitzer pair " + pairName
                + ": tCorrelationForm temperatureSeries declared but sp_q* or"
                  " dbeta*_dT/dCphi_dT keys are present -- dead data under a new form;"
                  " remove them (one parameterisation per record)");
        if (!p->found("validityTmin") || !p->found("validityTmax"))
            throw std::runtime_error("pitzer pair " + pairName
                + ": a temperatureSeries record must declare"
                  " provenance { validity { temperature { min; max; } } } (one home for the span)");
        const double lo = p->lookupScalar("validityTmin");
        const double hi = p->lookupScalar("validityTmax");
        for (const char* const* q = electrolyte::seriesQuantities(); *q; ++q)
            electrolyte::readSeries(p, *q, "pitzer pair " + pairName + " " + *q)
                .guardPoles(lo, hi, "pitzer pair " + pairName + " " + *q);
        return declared;
    }
    //  TWO PARAMETERISATIONS IN ONE RECORD, ONE OF THEM READ (2026-09-03).
    //  Na-Cl.dat carries the SP77 T-functions AND the linear calorimetric
    //  slots fitted to Parker; the SP form wins (declared or inferred) and
    //  the slots are NOT read.  That is exactly why pitzer01's in-engine
    //  L_phi AAD vs Parker is 10.24 % (SP77's own disagreement, fitted
    //  0-300 C) while the fit tool, which evaluates the slots, reports
    //  ~2.5 % -- two true numbers about two parameterisations, and a reader
    //  who sees the record's slots assumes the engine runs them.  Said where
    //  the choice is made, on both routes to it, never silently.
    auto announceUnreadSlots = [&]()
    {
        if (hasSlope)
            AdvisoryLog::instance().add("provenance", "info",
                "pitzer pair " + pairName,
                "tCorrelationForm silvesterPitzer1977 is read; the record's"
                " dbeta*_dT/dCphi_dT linear slots are present but NOT read"
                " (the SP77 form supersedes them)");
    };
    if (declared.empty())
    {
        const std::string inferred =
            hasSp ? "silvesterPitzer1977"
                  : (hasSlope ? "linearSlopes" : "constant298");
        if (hasSp || hasSlope)
            AdvisoryLog::instance().add("provenance", "info",
                "pitzer pair " + pairName,
                "tCorrelationForm not declared -- inferred '" + inferred
                + "' from the record's fields; declare it in the record");
        if (inferred == "silvesterPitzer1977") announceUnreadSlots();
        return inferred;
    }
    if (declared == "silvesterPitzer1977")
    {
        if (!hasSp)
            throw std::runtime_error("pitzer pair " + pairName
                + ": tCorrelationForm silvesterPitzer1977 declared but the"
                " record carries no sp_q1..q14 coefficients");
        announceUnreadSlots();
    }
    else if (declared == "linearSlopes")
    {
        if (!hasSlope)
            throw std::runtime_error("pitzer pair " + pairName
                + ": tCorrelationForm linearSlopes declared but the record"
                " carries no dbeta*_dT/dCphi_dT slopes");
        if (hasSp)
            throw std::runtime_error("pitzer pair " + pairName
                + ": tCorrelationForm linearSlopes declared but sp_q*"
                " coefficients are present -- AMBIGUOUS; declare"
                " silvesterPitzer1977 or remove the sp_q* fields");
    }
    else if (declared == "constant298")
    {
        if (hasSp || hasSlope)
            throw std::runtime_error("pitzer pair " + pairName
                + ": tCorrelationForm constant298 declared but T-extension"
                " fields are present -- dead data is a lie; declare the"
                " real form or remove the fields");
    }
    else
        throw std::runtime_error("pitzer pair " + pairName
            + ": unknown tCorrelationForm '" + declared
            + "' (legal: constant298 | linearSlopes | silvesterPitzer1977 | temperatureSeries)");
    return declared;
}

// Pitzer pair by (cation,anion).  Two legs (the pairs kind is now stored ONLY as
// per-pair records under parameters/Pitzer/pairs/; the monolithic
// electrolyte/pairs.dat is gone) -- sibling of findIon, NOT a change to the
// generic findPair (which enrtl.dat/mixing.dat still use as a list):
//   (1) case-local constant/electrolyte/pairs.dat -- OLD FLAT list, whole-row
//       FIRST-FILE-WINS, NO merge (a case may ship a divergent value, e.g.
//       enthalpy_naoh_water's Li-Cl beta0 0.1494 vs the standards 0.17).
//   (2) standards per-file, bridged to flat keys.
//
// `inPlay` (default true): the caller USES the pair's coefficients, so the
// record's provenance is audited and announced (once per run).  false: the
// caller only READS A DECLARATION of the record (the speciation network asks
// every catalogue pair which complexes it was fitted with, C697) -- nothing is
// announced, because the pair's ions may be absent from the system: an
// NH4-Na-Cl run reported "[unreviewed] pair Pitzer K-F" for a fluoride it does
// not contain.  The announcement is owed, and made, at the first in-play call.
inline DictPtr findPitzerPair(const std::string& cation, const std::string& anion,
                              bool inPlay = true)
{
    // Memoise the RESOLVED pair, not just the parsed file: the flat case-local list
    // is scanned linearly with string compares, and an activity model asks for every
    // (cation, anion) combination on every gamma evaluation.
    struct Resolved
    {
        DictPtr  pair;            // flat keys; nullptr = no record
        DictPtr  raw;             // standards-form record to audit, if any
        fs::path caseLocal;       // case-local flat list it came from, if any
        bool     announced = false;
    };
    static std::map<std::string, Resolved> resolved;
    const std::string key = cation + "," + anion;
    auto announce = [&](Resolved& r)
    {
        if (!inPlay || r.announced) return;
        r.announced = true;
        if (!r.caseLocal.empty())
        {
            if (thermoAnnounce() && announceOnce("pair:" + cation + "," + anion))
                std::cerr << "[overlay] electrolyte pair (" << cation << "," << anion
                          << ") from case-local " << r.caseLocal.string() << "\n";
        }
        else if (r.raw)
            auditRegressedSaltRecord(r.raw, "Pitzer " + cation + "-" + anion);
    };
    {
        auto it = resolved.find(key);
        if (it != resolved.end()) { announce(it->second); return it->second.pair; }
    }
    auto memo = [&](Resolved r)
    {
        announce(r);
        DictPtr d = r.pair;
        resolved[key] = std::move(r);
        return d;
    };

    const fs::path cl = caseElectrolytePath("pairs.dat");
    if (!cl.empty())
    {
        const DictPtr& d = parsedOnce(cl);
        for (const auto& p : d->lookupDictList("pairs"))
            if (p->lookupWord("cation") == cation && p->lookupWord("anion") == anion)
            {
                for (const auto& k : p->keys())
                    if (k.rfind("tSeries", 0) == 0 || k == "alternativeSets")
                        throw std::runtime_error("pitzer pair " + cation + "-" + anion
                            + ": '" + k + "' in the flat list " + cl.string()
                            + " -- write the record in the mirrored per-file home"
                              " constant/parameters/Pitzer/pairs/" + cation + "-"
                            + anion + ".dat (the flat spelling is internal)");
                return memo({p, nullptr, cl, false});
            }
    }
    // ONE resolver (sealing redesign): case-local mirrored home -> legacy
    // snapshot -> standards.  ABSENCE-TOLERANT (resolveRecord, not
    // resolveRequired): the multi-ion Pitzer-HMW engine asks for EVERY
    // (cation, anion) combination, and most pairs legitimately DO NOT exist
    // (a missing pair is zero interaction, never an error).  A sealed case
    // returns EMPTY for a locally-absent pair -> nullptr -> the caller decides:
    // HMW readPair treats it as zero; the single-salt loadSalt throws (a salt
    // that has no pair IS an error).  The seal closure pulls every pair that
    // exists, so a sealed run never silently drops a present pair.
    const fs::path tp = records::resolveRecord(
        "parameters/Pitzer/pairs/" + cation + "-" + anion + ".dat");
    if (!tp.empty() && fs::exists(tp))
        return memo({bridgePitzerPair(parsedOnce(tp)), parsedOnce(tp), {}, false});
    //  C661 C1: the ABSENCE is memoised too.  Most (cation, anion) combinations
    //  of a multi-ion brine have no record, and an unmemoised miss walked the
    //  file system (getcwd + stat) on every activity evaluation: 6 minutes per
    //  flowsheet pass on a 14-ion seawater with three membrane modules.
    return memo({nullptr, nullptr, {}, false});
}

inline int ionCharge(const SpeciesId& id)
{
    const std::string& species = id.key;
    auto i = findIon(species);
    if (!i)
        throw std::runtime_error("electrolyte: ion '" + species
            + "' not in constant/electrolyte/ions.dat (case) or standards species/<name>.dat");
    return static_cast<int>(i->lookupScalar("z"));
}

// Molar mass [g/mol] of a named ion; 0.0 if not tabulated (a few complex ions
// ship with MW pending -- not needed for the gamma math).
inline double ionMW(const std::string& species)
{
    auto i = findIon(species);
    return (i && i->found("MW")) ? i->lookupScalar("MW") : 0.0;
}

// Molar mass [g/mol] of a named AQUEOUS model species, charged OR neutral;
// 0.0 if its record states none.  A mineral's dissolution masters and a
// water-analysis total are aqueous species and need not be ions -- silica
// dissolves to the NEUTRAL H4SiO4 -- so they are weighed here, through the
// generic lookup.  ionMW stays the ion-physics wrapper and keeps findIon's
// refusal of a neutral species; both read the same record, so the molar mass
// has one home.
inline double aqueousSpeciesMW(const std::string& species)
{
    auto r = findAqueousSpecies(species);
    return (r && r->found("MW")) ? r->lookupScalar("MW") : 0.0;
}

// Build a configured PitzerSingleSalt for the salt M(nu_c) X(nu_a) named by its
// cation/anion species keys.  Throws (loudly) if either ion or the pair is absent.
//  `setPair` (low-T L1a): the member pair of a Pitzer SET, read in place of
//  the tree's (PitzerSet::pair); null = the tree, as always.
inline PitzerSingleSalt loadSalt(const std::string& cation, const std::string& anion,
                                 const DictPtr& setPair = nullptr)
{
    const int zc = ionCharge(SpeciesId(cation));   // > 0 (declared ref)
    const int za = ionCharge(SpeciesId(anion));    // < 0 (declared ref)
    if (zc <= 0 || za >= 0)
        throw std::runtime_error("electrolyte: '" + cation + "' must be a cation and '"
            + anion + "' an anion (check ions.dat charges)");

    const int g = std::gcd(zc, -za);
    PitzerSingleSalt s;
    s.z_c = zc; s.z_a = -za;                    // magnitudes into the kernel
    s.nu_c = (-za) / g;                         // nu_c*zc = nu_a*|za| (electroneutral)
    s.nu_a = zc / g;

    auto p = setPair ? setPair : findPitzerPair(cation, anion);
    if (!p)
        throw std::runtime_error("electrolyte: no Pitzer pair (" + cation + ", " + anion
            + ") in constant/electrolyte/pairs.dat (case) or "
              "standards/parameters/Pitzer/pairs/" + cation + "-" + anion + ".dat");
    s.beta0  = p->lookupScalar("beta0");
    s.beta1  = p->lookupScalar("beta1");
    s.beta2  = p->lookupScalarOrDefault("beta2", 0.0);
    s.Cphi   = p->lookupScalar("Cphi");
    s.alpha1 = p->lookupScalarOrDefault("alpha1", 2.0);
    s.alpha2 = p->lookupScalarOrDefault("alpha2", 12.0);
    // The record's T-correlation form, DECLARED and cross-checked (never
    // inferred silently) -- see resolveTCorrelationForm.
    const std::string tForm =
        resolveTCorrelationForm(p, cation + "-" + anion);
    // Silvester-Pitzer calorimetric T-slots (default 0 = frozen-beta; fitted
    // at curation time against Parker Phi_L -- bin/curate/fit_lphi_pitzer.py).
    s.dbeta0_dT = p->lookupScalarOrDefault("dbeta0_dT", 0.0);
    s.dbeta1_dT = p->lookupScalarOrDefault("dbeta1_dT", 0.0);
    s.dCphi_dT  = p->lookupScalarOrDefault("dCphi_dT",  0.0);
    s.dbeta2_dT = p->lookupScalarOrDefault("dbeta2_dT", 0.0);
    // full Silvester-Pitzer 1977 T-functions (eqs 30-32), deviation form --
    // gated by the RESOLVED form (identical to the historical sp_q1 probe
    // for undeclared records; a declared record that lies about its fields
    // has already been refused above).
    if (tForm == "temperatureSeries")
    {
        const std::string who = "pitzer pair " + cation + "-" + anion;
        s.seriesForm = true;
        s.sB0 = electrolyte::readSeries(p, "beta0", who);
        s.sB1 = electrolyte::readSeries(p, "beta1", who);
        s.sB2 = electrolyte::readSeries(p, "beta2", who);
        s.sCp = electrolyte::readSeries(p, "Cphi",  who);
    }
    if (tForm == "silvesterPitzer1977")
    {
        s.spForm = true;
        s.spB0[0]=p->lookupScalar("sp_q1");  s.spB0[1]=p->lookupScalar("sp_q2");
        s.spB0[2]=p->lookupScalar("sp_q3");  s.spB0[3]=p->lookupScalar("sp_q4");
        s.spB0[4]=p->lookupScalar("sp_q5");
        s.spB1[0]=p->lookupScalar("sp_q6");  s.spB1[1]=p->lookupScalar("sp_q9");
        s.spB1[2]=p->lookupScalar("sp_q10");
        s.spCp[0]=p->lookupScalar("sp_q11"); s.spCp[1]=p->lookupScalar("sp_q12");
        s.spCp[2]=p->lookupScalar("sp_q13"); s.spCp[3]=p->lookupScalar("sp_q14");
        s.TvalidLo = p->lookupScalarOrDefault("TvalidLo", 273.15);
        s.TvalidHi = p->lookupScalarOrDefault("TvalidHi", 573.15);
    }
    s.span = pitzerSpan(p, cation + "-" + anion);
    return s;
}

// A datum that is NOT a measurement and is USED is ANNOUNCED (C376,
// 2026-11-13; the reaction road ES-01, the same day).  ONE HOME FOR THE
// SENTENCE: the species formation data (hfAq, sAq, cpAq) and a chemistry
// record's reaction enthalpy (dH) are announced here, by the readers that
// consume them, never anywhere else.  `locus` names the record ("species
// 'OH'", "reaction 'HGlut-formation'"); `subject` the datum in it; `word` and
// `method` are the record's per-value provenance as written; `usedFor` says
// what in the run depends on the number.  Reading a record is not consuming
// it: callers invoke this only where the number enters a result.  Once per
// `onceKey` per run (the entry rides every pass; the console line is printed
// once), console tag [estimate], AdvisoryLog category "provenance" -- the
// same channel as the ion D0 estimate, so it reaches the caveat block and the
// result record.  An ABSENT word says nothing: silence keeps meaning
// "nothing was declared"; a present word the vocabulary does not know is
// announced as such (ES-03, below).
inline void announceDatumProvenance(const std::string& locus,
                                    const std::string& onceKey,
                                    const std::string& subject,
                                    const std::string& word,
                                    const std::string& method,
                                    const std::string& usedFor)
{
    if (word.empty()) return;
    //  ES-03: a PRESENT word the vocabulary does not know is said to be
    //  unknown -- never read as an absence in silence -- and is not refused
    //  (the tolerant reader serves the whole tree).
    if (!isRegisteredOriginWord(word))
    {
        const std::string msg = subject + " declares the provenance word '"
            + word + "', which is not registered: it is read as unattributed,"
              " so this run cannot say whether the value is measured or an"
              " estimate; use a registered word (" + originClassWords()
            + ", or a synonym core/Origin.H lists)";
        if (AdvisoryLog::instance().addAnnouncedOnce(
                "unregisteredOriginWord:" + onceKey, "provenance", "warning",
                locus, msg))
            std::cerr << "[provenance] " << locus << ": " << msg << "\n";
        return;
    }
    const Origin o = originFromWord(word);
    if (o != Origin::estimated && o != Origin::predictive
        && o != Origin::assumed && o != Origin::placeholder)
        return;
    std::string msg = subject + " is " + std::string(originToWord(o))
        + ", not measured" + (method.empty() ? "" : " (" + method + ")")
        + "; used by " + usedFor;
    if (AdvisoryLog::instance().addAnnouncedOnce(
            onceKey, "provenance", "warning", locus, msg))
        std::cerr << "[estimate] " << locus << ": " << msg << "\n";
}

// The species-datum reader of the sentence above: `datum` is hfAq, sAq or
// cpAq, read from the bridged record's flat `<datum>origin` / `<datum>method`.
inline void announceEstimatedSpeciesDatum(const std::string& species,
                                          const std::string& datum,
                                          const std::string& usedFor)
{
    auto row = findAqueousSpecies(species);
    if (!row) return;
    announceDatumProvenance("species '" + species + "'",
        "estimatedSpeciesDatum:" + species + ":" + datum,
        "`" + datum + "` of the aqueous species",
        row->lookupWordOrDefault(datum + "origin", ""),
        row->lookupWordOrDefault(datum + "method", ""), usedFor);
}

// The reaction-enthalpy reader of the same sentence (ES-01): a chemistry
// record's `dH` whose record-level `provenance { dH { origin; method; } }`
// says it is not a measurement (the C373 diacid records: the difference of
// formation enthalpies one of which is an estimate) is announced when the run
// MOVES log K with it -- the caller invokes this only where the van 't Hoff
// term is applied (T other than the record's 298.15 K).
inline void announceEstimatedReactionEnthalpy(const std::string& record,
                                              const std::string& word,
                                              const std::string& method)
{
    announceDatumProvenance("reaction '" + record + "'",
        "estimatedReactionEnthalpy:" + record,
        "`dH` of the reaction record", word, method,
        "the van 't Hoff temperature dependence of log K (this run evaluates"
        " K away from the record's 298.15 K)");
}

// Aqueous infinite-dilution ion reference for a salt: Sum nu_i * (hfAq_i +
// cpAq_i (T-298.15)) [J/mol salt], on the H+(aq)=0 convention (the convention
// cancels for any neutral salt, so the sum sits on the ELEMENTS datum --
// consistent with h_pure_ig).  Returns false when an ion lacks the tier
// (ions.dat slice-2 fields) -- the caller must then keep the legacy path.
//
// ONE home, a bridge LIST (C631 S3a): the cation-anion pair below is the
// two-entry case of it.  `missing`, when given, receives the first species
// that has no record or no `hfAq` (the caller's refusal names it).
inline bool ionAqReference(
    const std::vector<std::pair<std::string, double>>& bridge,
    double& hfAqSum, double& cpAqSum, std::string* missing = nullptr)
{
    std::vector<DictPtr> rows;
    for (const auto& [sp, nu] : bridge)
    {
        (void)nu;
        auto r = findAqueousSpecies(sp);   // charged OR neutral (C661 C1): a neutral master (H3BO3, H4SiO4) carries hfAq on the same datum; findIon would refuse it
        if (!r || !r->found("hfAq"))
        {
            if (missing) *missing = sp;
            return false;
        }
        rows.push_back(r);
    }
    for (const auto& [sp, nu] : bridge)
    {
        (void)nu;
        announceEstimatedSpeciesDatum(sp, "hfAq",
            "the aqueous ion reference of the salt (sum nu*hfAq: the energy"
            " balance's enthalpy datum for the electrolyte)");
    }
    hfAqSum = 0.0;
    cpAqSum = 0.0;
    for (std::size_t k = 0; k < bridge.size(); ++k)
    {
        hfAqSum += bridge[k].second * rows[k]->lookupScalar("hfAq");
        cpAqSum += bridge[k].second
                 * rows[k]->lookupScalarOrDefault("cpAq", 0.0);
    }
    return true;
}

inline bool ionAqReference(const std::string& cation, const std::string& anion,
                           double nu_c, double nu_a,
                           double& hfAqSum, double& cpAqSum)
{
    return ionAqReference({ { cation, nu_c }, { anion, nu_a } },
                          hfAqSum, cpAqSum);
}

// C661 A1: the entropy partner of ionAqReference -- Sum nu_i * sAq_i
// [J/(mol K) salt], the conventional partial molar entropies at infinite
// dilution (S(H+,aq) = 0; the convention cancels for a neutral salt).  False
// when an ion has no record or no `sAq` (the aqueous caloric door then
// refuses the liquid's entropy by name).
inline bool ionAqEntropy(
    const std::vector<std::pair<std::string, double>>& bridge,
    double& sAqSum, std::string* missing = nullptr)
{
    sAqSum = 0.0;
    for (const auto& [sp, nu] : bridge)
    {
        auto r = findAqueousSpecies(sp);
        if (!r || !r->found("sAq"))
        {
            if (missing) *missing = sp;
            return false;
        }
        sAqSum += nu * r->lookupScalar("sAq");
    }
    return true;
}

inline bool ionAqEntropy(const std::string& cation, const std::string& anion,
                         double nu_c, double nu_a, double& sAqSum)
{
    return ionAqEntropy({ { cation, nu_c }, { anion, nu_a } }, sAqSum);
}

// Criss-Cobble 1964 (JACS 86, 5390, Table II): the salt's T-AVERAGED ionic
// heat capacity Sum nu*Cp-bar]_25^T at the published nodes 25/60/100/150/200 C,
// converted cal -> J.  Single-ion values sit on the CC "absolute" scale
// (Cp(H+) = 28 cal), which CANCELS in any neutral-salt sum -- the only thing
// this function returns.  false when either ion lacks a CC entry (caller
// falls back to the constant cpAq tier).  Read at BUILD time only (the
// builder preloads the five nodes; the hot path interpolates in memory).
// One ion's five CC nodes from ITS OWN aqueous-species record (the arity-1
// home, migrated 2026-07-18: aqueousThermo.cpAvg298.averageFrom298, cal/mol/K
// on the CC absolute scale).  Reads the RAW catalogue record (same resolution
// legs as findIon -- case-local first, sealed refusal, standards) because the
// bridged flat form deliberately carries only the constant tier.  false when
// the ion carries no cpAvg298 block (caller falls to the cpAq tier).
inline bool ionCCNodes(const std::string& ion, double v[5])
{
    DictPtr rec = rawSpeciesRecord(ion);
    if (!rec || !rec->found("aqueousThermo")) return false;
    auto at = rec->subDict("aqueousThermo");
    if (!at->found("cpAvg298")) return false;
    auto cc = at->subDict("cpAvg298");
    const auto pts = cc->lookupDictList("averageFrom298");
    if (pts.size() != 5) return false;              // the published node grid
    for (int k = 0; k < 5; ++k)
        v[k] = pts[static_cast<std::size_t>(k)]->lookupScalar("value");
    return true;
}

inline bool crissCobbleNodes(const std::string& cation, const std::string& anion,
                             double nu_c, double nu_a, double nodes[5])
{
    // The salt's neutral sum from EACH ion's own record (species/<name>.dat
    // aqueousThermo.cpAvg298 -- ONE home per ion, no parallel monolith).  The
    // single-ion CC "absolute" scale (Cp(H+)=28 cal) cancels in this sum.
    // Absence-TOLERANT: an ion without the block degrades the pair to the
    // constant-cpAq tier (the builder announces which tier runs).
    double vc[5], va[5];
    if (!ionCCNodes(cation, vc) || !ionCCNodes(anion, va)) return false;
    for (int k = 0; k < 5; ++k)
        nodes[k] = 4.184 * (nu_c * vc[k] + nu_a * va[k]);
    return true;
}

// Was this pair's T-dependence regressed against calorimetry?  Read the
// per-row flag (default false -- the slice-0 honesty gate).
inline bool pairCalorimetricFit(const std::string& cation, const std::string& anion)
{
    auto p = findPitzerPair(cation, anion);
    return p && p->lookupWordOrDefault("calorimetricFit", "false") == "true";
}

// Build a configured ENRTLSingleSalt (electrolyte-NRTL) for the named salt,
// reading tau/alpha from the curated catalogue electrolyte/enrtl.dat.
// Bridge a NESTED per-salt eNRTL record (parameters{ tau.. }) to the FLAT keys
// loadENRTL expects.  tau_m_ca/tau_ca_m REQUIRED (lookupScalar); alpha CONDITIONAL
// (loadENRTL uses lookupScalarOrDefault(0.2), so a missing alpha must stay missing).
inline DictPtr bridgeENRTLPair(const DictPtr& r)
{
    auto pr = r->subDict("parameters");
    std::ostringstream os;  os << std::setprecision(17);
    os << "tau_m_ca " << pr->lookupScalar("tau_m_ca") << "; ";
    os << "tau_ca_m " << pr->lookupScalar("tau_ca_m") << "; ";
    if (pr->found("alpha")) os << "alpha " << pr->lookupScalar("alpha") << "; ";
    appendDeclaredTemperatureSpan(os, r);
    return Dictionary::fromString(os.str());
}

// eNRTL params by (cation,anion).  Dual leg (the eNRTL kind is now stored ONLY as
// per-salt records under parameters/eNRTL/; the monolithic
// electrolyte/enrtl.dat is gone) -- sibling of findPitzerPair, NOT a change to the
// generic findPair (which mixing.dat still uses as a list).
inline DictPtr findENRTLPair(const std::string& cation, const std::string& anion)
{
    const fs::path cl = caseElectrolytePath("enrtl.dat");
    if (!cl.empty())
    {
        auto d = parsedOnce(cl);
        for (const auto& p : d->lookupDictList("enrtl"))
            if (p->lookupWord("cation") == cation && p->lookupWord("anion") == anion)
            {
                if (thermoAnnounce())
                    std::cerr << "[overlay] eNRTL pair (" << cation << "," << anion
                              << ") from case-local " << cl.string() << "\n";
                return p;
            }
    }
    // ONE resolver (sealing redesign), mirroring findPitzerPair: case-local
    // mirrored home -> legacy snapshot -> standards.  ABSENCE-TOLERANT: a
    // locally-absent pair returns nullptr (the caller decides -- loadENRTL
    // throws for a salt that needs one; a multi-salt survey treats it as zero).
    const fs::path tp = records::resolveRecord(
        "parameters/eNRTL/" + cation + "-" + anion + ".dat");
    if (!tp.empty() && fs::exists(tp))
    {
        auditRegressedSaltRecord(parsedOnce(tp), "eNRTL " + cation + "-" + anion);
        return bridgeENRTLPair(parsedOnce(tp));
    }
    return nullptr;
}

inline ENRTLSingleSalt loadENRTL(const std::string& cation, const std::string& anion)
{
    const int zc = ionCharge(SpeciesId(cation)), za = ionCharge(SpeciesId(anion));
    if (zc <= 0 || za >= 0)
        throw std::runtime_error("eNRTL: '" + cation + "' must be a cation and '"
            + anion + "' an anion (check ion charges)");
    const int g = std::gcd(zc, -za);
    ENRTLSingleSalt s;
    s.z_c = zc; s.z_a = -za;
    s.nu_c = (-za) / g; s.nu_a = zc / g;

    auto p = findENRTLPair(cation, anion);
    if (!p)
        throw std::runtime_error("eNRTL: no parameters for (" + cation + ", " + anion
            + ") in constant/electrolyte/enrtl.dat (case) or "
              "standards/parameters/eNRTL/" + cation + "-" + anion + ".dat");
    s.tau_m_ca = p->lookupScalar("tau_m_ca");
    s.tau_ca_m = p->lookupScalar("tau_ca_m");
    s.alpha    = p->lookupScalarOrDefault("alpha", 0.2);
    s.span     = enrtlSpan(p, cation + "-" + anion);
    return s;
}

} // namespace electrolyte
} // namespace Choupo
