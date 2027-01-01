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

#include "Database.H"

#include "core/Advisory.H"
#include "FitGrade.H"
#include "ReviewRecord.H"
#include "RecordResolver.H"
#include "ThermoAnnounce.H"
#include "liquidProperty/ExperimentsFile.H"

#include <iostream>
#include <map>
#include <memory>
#include <cstdlib>
#include <filesystem>
#include <cctype>
#include <algorithm>
#include <set>
#include <vector>
#include <variant>
#include <fstream>
#include <stdexcept>
#include <sstream>

namespace Choupo {

namespace fs = std::filesystem;

std::string Database::resolveRoot(const std::string& explicitRoot) const
{
    auto check = [](const fs::path& p) -> bool
    {
        return fs::exists(p / "standards" / "components")
            && fs::is_directory(p / "standards" / "components");
    };

    // A fully SELF-CONTAINED case carries its own property manifest
    // (constant/propertyManifest; legacy: constant/propertyData/manifest.dat)
    // and needs NO installation catalogue -- so an absent standards/ must not
    // stop the run.  Detect it via the ONE record resolver (walks UP from the
    // cwd); when present, accept a catalogue-less root (the relocation test:
    // move the case anywhere, hide the catalogue, it still runs).
    auto caseHasSnapshot = []() -> bool { return records::hasManifest(); };

    if (!explicitRoot.empty())
    {
        if (check(explicitRoot) || caseHasSnapshot()) return explicitRoot;
        throw std::runtime_error("Database: explicit root '" + explicitRoot
            + "' does not contain a 'components/' sub-directory");
    }

    if (const char* env = std::getenv("CHOUPO_HOME"))
    {
        fs::path p = fs::path(env) / "data";
        if (check(p)) return p.string();
    }

    if (check("data"))          return "data";
    if (check("../data"))       return "../data";
    if (check("../../data"))    return "../../data";
    if (check("../../../data")) return "../../../data";

    // SEALED case, catalogue nowhere (relocated / hidden installation): the
    // snapshot IS the catalogue.  Return the nominal root anyway -- every
    // loader guards with fs::exists, and the snapshot legs supply the records.
    if (caseHasSnapshot())
    {
        if (const char* env = std::getenv("CHOUPO_HOME"))
            return (fs::path(env) / "data").string();
        return "data";
    }

    throw std::runtime_error(
        "Database: cannot find data/standards/components.  "
        "Set CHOUPO_HOME or run from a directory that has 'data/' "
        "in the cwd or a parent up to three levels up.");
}

Database::Database(const std::string& explicitRoot)
:   root_(resolveRoot(explicitRoot))
{
    current_ = root_;     // expose globally for ActivityModel file lookup
}

Database::ResolvedComponentDict
Database::applyCaseOverlay(const std::string& name, DictPtr baseDict,
                           const std::string& baseFile)
{
    ResolvedComponentDict out;
    out.dict     = baseDict;
    out.baseFile = baseFile;
    // Walk UP from the cwd (folder cascade) for a case-local partial overlay.
    fs::path p = fs::current_path();
    for (int up = 0; up < 6; ++up)
    {
        fs::path cand = p / "constant" / "components" / (name + ".dat");
        if (fs::exists(cand))
        {
            auto ov = Dictionary::fromFile(cand.string());
            if (ov->found("overlayOf"))
            {
                const std::string of = ov->lookupWord("overlayOf");
                if (of != name)
                    throw std::runtime_error(
                        "component overlay " + cand.string() + ": `overlayOf "
                        + of + "` does not match the component '" + name
                        + "' it patches.");
                baseDict->deepMerge(ov, &out.overlaidPaths);  // skips the overlayOf key
                baseDict->erase("overlayOf");                 // loader metadata, never thermo data
                out.overlayFile = cand.string();
            }
            break;   // a case-local file WITHOUT overlayOf is a full shadow (loadComponent's job)
        }
        if (!p.has_parent_path()) break;
        p = p.parent_path();
    }
    return out;
}

namespace {
thread_local const std::vector<RecordLawPin>* activePins = nullptr;
}

RecordLawPinScope::RecordLawPinScope(std::vector<RecordLawPin> pins)
:   pins_(std::move(pins)), previous_(activePins)
{
    activePins = &pins_;
}

RecordLawPinScope::~RecordLawPinScope()
{
    activePins = previous_;
}

const std::vector<RecordLawPin>* RecordLawPinScope::active()
{
    return activePins;
}

//  THE PER-VALUE ANNOUNCEMENT of one provenance entry of a record (moved here
//  from the loader so a property held by a record law is voiced at its first
//  evaluation: C398 review row CN-06).
void announceValueProvenance(const std::string& component, const std::string& key,
                             const DictPtr& entry)
{
    //  The grade a curation fit earned (DEV.md 4c C285): ONE home,
    //  shared with the pair loaders (FitGrade.H).
    announceFitGrade("component '" + component + "'", key, entry);
    if (entry->lookupWordOrDefault("reviewStatus", "") != "autoPromoted"
        || announceReviewBlock("component '" + component + "'", "component:" + component + ":" + key, key, entry)) return;
    const std::string where =
        entry->lookupWordOrDefault("fittedInCase", "");
    if (AdvisoryLog::instance().addAnnouncedOnce(
            "autoPromoted:" + component + ":" + key,
            "provenance", "warning", "component '" + component + "'",
            "`" + key + "` reviewStatus autoPromoted -- promoted"
            " AUTOMATICALLY by its fitting pipeline; NO human has"
            " reviewed it"))
        std::cerr << "[unreviewed] component '" << component << "': `"
                  << key << "` reviewStatus autoPromoted -- this value"
                     " was promoted into the catalogue AUTOMATICALLY by"
                     " its fitting pipeline (accepted by the acceptance"
                     " its case declared before the fit) and NO"
                     " human has reviewed it (humanReviewed false)"
                  << (where.empty() ? std::string()
                                    : "; its fit is reproduced by "
                                      + where)
                  << ".  Read its provenance entry before the result is"
                     " cited; a curator who has read it back marks"
                     " `reviewStatus reviewed; humanReviewed true;`.\n";
}

namespace {
//  What componentDict learned about the record it read, handed to
//  loadComponent: where it came from, and the entries voiced at first use.
struct LastLoad
{
    std::string home;
    std::vector<std::pair<std::string, DictPtr>> deferred;
};
LastLoad& lastLoad()
{
    static thread_local LastLoad l;
    return l;
}
} // namespace

int Database::confidenceRank(const std::string& w)
{
    static const char* words[] = { "project", "screening", "indicative" };
    for (int i = 0; i < 3; ++i) if (w == words[i]) return i;
    throw std::runtime_error("confidence '" + w + "' is not one of: project, screening, indicative.");
}

namespace {

//  property -> the rank its provenance entry declares; a property that
//  declares none is not in the map.
std::map<std::string, int> confidences(const DictPtr& d)
{
    std::map<std::string, int> out;
    if (!d->found("provenance") || !std::holds_alternative<DictPtr>(d->entryValue("provenance"))) return out;
    const auto p = d->subDict("provenance");
    for (const auto& k : p->keys())
        if (std::holds_alternative<DictPtr>(p->entryValue(k)) && p->subDict(k)->found("confidence"))
            out[k] = Database::confidenceRank(p->subDict(k)->lookupWord("confidence"));
    return out;
}

bool isPrediction(const DictPtr& d, const std::string& property)
{
    if (!d->found("provenance")) return false;
    const auto p = d->subDict("provenance");
    if (!p->found(property) || !std::holds_alternative<DictPtr>(p->entryValue(property))) return false;
    const Origin o = originFromWord(p->subDict(property)->lookupWordOrDefault("origin", ""));
    //  `derived` here is a number computed from the record's other predictions.
    return o == Origin::predictive || o == Origin::estimated
        || (o == Origin::derived && p->subDict(property)->found("confidence"));
}

//  A MEASUREMENT OF ONE'S OWN BEATS A PREDICTION, property by property: where
//  the catalogue's value is a prediction and data/local/ holds one that is not.
void preferLocalMeasurements(const DictPtr& dict, const fs::path& local, const std::string& name)
{
    const auto l = Dictionary::fromFile(local.string());
    std::string taken;
    for (const auto& k : dict->keys())
    {
        if (!isPrediction(dict, k) || !l->found(k) || isPrediction(l, k)) continue;
        dict->insert(k, l->entryValue(k));
        dict->subDict("provenance")->erase(k);
        if (l->found("provenance") && l->subDict("provenance")->found(k))
            dict->subDict("provenance")->insert(k, l->subDict("provenance")->entryValue(k));
        taken += " " + k;
    }
    if (!taken.empty() && announceOnce("localOverPredicted:" + name))
        std::cerr << "[local] component '" << name << "': data/local/ gives, in place of the"
                     " catalogue's prediction:" << taken << "\n";
}

void applyConfidence(const DictPtr& dict, const std::string& name)
{
    std::string used, refused;
    for (const auto& [k, rank] : confidences(dict))
    {
        const std::string word = dict->subDict("provenance")->subDict(k)->lookupWord("confidence");
        if (rank <= Database::acceptedConfidence()) { if (isPrediction(dict, k)) used += (used.empty() ? "" : ", ") + k + " (" + word + ")"; continue; }
        refused += (refused.empty() ? "" : ", ") + k + " (" + word + ")";
        //  The formation data are keys of one block; every other property is a key of the record.
        if (!dict->found(k) && dict->found("standardThermochemistry")) dict->subDict("standardThermochemistry")->erase(k);
        else dict->erase(k);
    }
    if (!used.empty() && announceOnce("predicted:" + name))
        std::cerr << "[predicted] component '" << name << "': predicted values, with their confidence: " << used
                  << ".  A value below `project` is for screening, not for a final design.\n";
    if (!refused.empty() && announceOnce("notAccepted:" + name))
        std::cerr << "[acceptedConfidence] component '" << name << "': absent from this case, below the"
                     " confidence it accepts: " << refused << "\n";
}

} // namespace


Component Database::loadComponent(const std::string& name) const
{
    Component c;
    lastLoad() = LastLoad{};
    c.readFromDict(componentDict(name));
    for (const auto& a : c.aliases()) records::noteLoadedAlias(a);   // C390: a reference equation names its fluid by one
    c.setRecordHome(lastLoad().home);
    c.setPackageTag(recordLaws::currentPackageTag());   // the shared holder
    for (const auto& [property, entry] : lastLoad().deferred) c.deferProvenance(property, entry);
    //  THE CASE'S PINS (SB-01): applied here, where every copy is born, so
    //  no assembly path can hold the record's preferred law while the view
    //  prints the pin.
    if (const auto* pins = RecordLawPinScope::active())
        for (const auto& p : *pins)
            if (p.component == name || p.component == c.name())
                c.applyPin(p);
    return c;
}

DictPtr Database::componentDict(const std::string& name) const
{
    // Resolution order (OVERLAY semantics):
    //   1.  $CHOUPO_HOME/data/standards/components/<name>.dat  (base)
    //   2.  <case>/constant/components/<name>.dat               (overlay)
    //
    // The standard catalogue carries the UNIVERSAL pure-component
    // properties (MW, Tc, ρ_p, Cp...).  The case-local file carries
    // SAMPLE-SPECIFIC data that cannot be tabulated once for all ---
    // sorption isotherm, critical moisture, any measured-for-this-feed
    // quantity.  Solids especially: a real powder is a sample, not a
    // pure compound, so its drying/sorption data belong to the case.
    //
    // When both exist, they are MERGED field-by-field with the case
    // winning: the author writes ONLY what is specific (e.g. a `sorption
    // {}` block), not a full copy of the.dat.  A case-local file for a
    // component absent from the standard catalogue still works alone
    // (a textbook problem with made-up properties, an industry mixture).
    // Case-local override: the NEAREST `constant/components/<name>.dat` found
    // walking UP from the cwd (folder cascade) --- so a sector inherits
    // a material's sample data (sorption isotherm,...) declared at the plant
    // level, exactly as thermoPackage/controlDict cascade in main.
    fs::path caseLocal;
    {
        fs::path p = fs::current_path();
        for (int up = 0; up < 6; ++up)
        {
            fs::path cand = p / "constant" / "components" / (name + ".dat");
            if (fs::exists(cand)) { caseLocal = cand; break; }
            if (!p.has_parent_path()) break;
            p = p.parent_path();
        }
    }
    records::noteLoadedComponent(name);    // C413: the names a scanned registry's pairs are relevant to
    // SEALED: the property manifest FORBIDS the catalogue.
    const bool sealed = records::sealed();
    if (sealed)
    {
        //  The consumption ledger must see COMPONENT asks too: this refusal
        //  is how a sealed case whose reach GREW announces the missing
        //  record, and until 2026-08-30 the ask died here unrecorded -- so
        //  bin/choupo-import's learn-from-observation loop could never see
        //  it, and the "re-run bin/choupo-import" advice below was advice
        //  that could not work.  Noted at the same seam-format the resolver
        //  uses ("components/<name>.dat"), miss and hit alike.
        records::ledger::note("components/" + name + ".dat",
                              !caseLocal.empty());
        if (caseLocal.empty())
            throw std::runtime_error("SEALED case: component '" + name
                + "' is NOT in the case's constant/components/ --"
                  " re-run `bin/choupo-import` (the importer re-stages the"
                  " case, observes the missing record at the resolver seam,"
                  " and grows the seal; the installation catalogue stays"
                  " forbidden at run time).");
    }
    fs::path standard  = fs::path(root_) / "standards" / "components" / (name + ".dat");
    // ONE home (sealing redesign, 2026-07-17): in a STRICTLY sealed case the
    // mirrored constant/components/<name>.dat IS the record -- the imported
    // full copy claimed by constant/propertyManifest, or the author's ADOPTED
    // record (an explicit adopt-local decision at import time).  There is no
    // catalogue base to merge: read it alone.  (Unsealed cases keep the
    // overlay doctrine below byte-identically: standards base, case-local
    // full-shadow / overlayOf on top.)
    bool readAlone = false;     // C413: a declared variation / held copy
    bool heldCopy  = false;     // C413: ... and it is a held copy
    if (records::sealedStrict())
    {
        standard  = caseLocal;      // the ONE home is the base...
        caseLocal = fs::path();     // ...and there is no separate overlay file
    }
    else if (!caseLocal.empty())
    {
        //  C413: a local record whose name is the catalogue's must say what it
        //  is (ONE rule, records::checkLocalShadow), and a declared VARIATION
        //  (`variationOf` / `distinctFrom`) or a HELD copy is the record, read
        //  alone exactly as a sealed case reads it -- the top-level insertion
        //  over the catalogue base below stays only for the undeclared shadow.
        const std::string sub = "components/" + name + ".dat";
        records::checkLocalShadow(sub, caseLocal);
        if (records::readsAlone(sub, caseLocal))
        {
            standard  = caseLocal;
            caseLocal = fs::path();
            readAlone = true;
            heldCopy  = records::pinsActive() && records::isHeld(sub);
        }
    }
    // Third tier (LOWEST precedence): data/local/ (gitignored) holds UNVERIFIED, student-
    // review-pending proposals (estimates / bulk-ingested VLE skeletons).
    // Precedence, lowest -> highest:  proposed  <  standards  <  case-local.
    // A fixed path like the other two -- NO directory walk.  A verified standard
    // ALWAYS shadows a same-named proposal; a proposal is used only when nothing
    // verified exists.
    fs::path proposed  = fs::path(root_) / "local"  / "components" / (name + ".dat");

    //  A DECLARED species table (Database::speciesTables, header): only when
    //  components/ holds no record of this name, only in an unsealed case,
    //  and only for a table the case named.  The table's record is then the
    //  base, labelled and announced once per component -- never a fallback
    //  nobody asked for.  A case-local record of the name outranks the table
    //  and is read alone (case > components > table, DEV.md 4c C458: found
    //  when claus01 declared the table and its own S8 met the table's S8).
    std::string tableHit;
    if (!sealed && caseLocal.empty() && !fs::exists(standard))
        for (const auto& t : speciesTables())
        {
            const fs::path cand = tableHome(root_, t) / (name + ".dat");
            if (fs::exists(cand)) { standard = cand; tableHit = t; break; }
        }
    //  C458 slice 2, point 4.  A case-local record with `overlayOf` patches a
    //  base record; a species that lives ONLY in a thermo table has a base
    //  the overlay never merges with (the record would be read alone, its
    //  `overlayOf` key and all, with the table's data silently absent).
    //  Refused by name instead.
    if (!sealed && !caseLocal.empty() && !fs::exists(standard))
        for (const auto& t : speciesTables())
        {
            const fs::path cand = tableHome(root_, t) / (name + ".dat");
            if (!fs::exists(cand)) continue;
            if (Dictionary::fromFile(caseLocal.string())->found("overlayOf"))
                throw std::runtime_error(
                    "component overlay " + caseLocal.string() + ": `overlayOf` on '"
                    + name + "', a species that lives only in the thermo table '"
                    + t + "'.  An overlay of a table species is not supported"
                    " (the overlay would not merge with the table record).  Copy"
                    " the table's record whole into constant/components/ and edit"
                    " it (drop `overlayOf`), or use the table's record as it is.");
        }
    if (!tableHit.empty())
    {
        static std::set<std::string> said;
        if (said.insert(name).second)
            std::cerr << "[thermoTable] component '" << name << "' read from the declared species table "
                      << tableHit << " (data/standards/thermoTables/" << tableHit
                      << "/, machine-transcribed, reviewStatus interim)\n";
    }

    const bool hasCase       = !caseLocal.empty();
    const bool hasStd        = fs::exists(standard);
    const bool hasProposed   = fs::exists(proposed);
    const bool usingProposed = !hasStd && hasProposed;     // proposal provides the base
    const fs::path base      = hasStd ? standard : proposed;
    const bool hasBase       = hasStd || hasProposed;
    //  WHERE THE RECORD COMES FROM, for the resolved view (review row CV-05).
    auto rel = [](const fs::path& p)
    {
        std::error_code ec;
        const fs::path r = fs::relative(p, fs::current_path(), ec);
        return (!ec && !r.empty() && r.string().rfind("..", 0) != 0) ? r.string() : p.string();
    };
    //  A HELD copy is the sealed copy it was, read the same way, so it is
    //  labelled the same: the flip from `sealed` to `pins` then moves no byte
    //  of a result (the migration's proof, DEV.md 4c C413 slice 2).
    lastLoad().home = (records::sealedStrict() || heldCopy) ? "sealed case copy " + rel(standard)
        : readAlone ? "case record " + rel(standard)
                    + " (declared variation or held copy, read alone)"
        : hasCase ? "case copy " + rel(caseLocal)
                    + (hasBase ? " (on the catalogue record)" : std::string())
        : usingProposed ? "data/local (UNVERIFIED) " + proposed.string()
        : "catalogue data/standards/components/" + name + ".dat";
    if (!hasCase && !hasBase)
    {
        // Remedy-bearing, not a dead end (no silent crutch): a missing component
        // is the START of a curation act.  Point the student at the estimate →
        // review → promote path (the same one the Property Explorer drives).
        const std::string caseMsg = caseLocal.empty()
            ? "(no case-local constant/components/" + name + ".dat up the tree)"
            : caseLocal.string();

        //  ---- BEFORE ANY REMEDY: IS IT ALREADY HERE UNDER ANOTHER SPELLING?
        //
        //  The lookup is exact by filename and stays that way (settled
        //  2026-06-07: O(1) path concatenation, no startup directory walk).
        //  What was missing is what happens AFTER it misses.  A student who
        //  writes `ethylbenzene` -- which is how the word is spelled, and how
        //  ChemSep itself spells it -- was told the component does not exist
        //  and, in the next breath, told to ESTIMATE it.  The curated record
        //  is `ethylBenzene.dat`, one capital letter away.  The message did
        //  not merely fail to help: it actively sent the reader to invent a
        //  number that was already curated three directories down.
        //
        //  MEASURED: 444 of the 603 catalogue components carry an internal
        //  capital, so a lower-case spelling misses three quarters of the
        //  tree; and NOT ONE pair of names collides when case is ignored, so
        //  a case-only mismatch has exactly ONE candidate, always.  There is
        //  no ambiguity here to be careful about.
        //
        //  IT STILL REFUSES.  Resolving the name silently would be the
        //  crutch: `CH4` and `ch4` are one substance today and need not be
        //  tomorrow, and a case that runs under a name the author did not
        //  write is a case whose components nobody can audit.  So the engine
        //  NAMES the candidate and stops -- the author makes the edit.
        //
        //  This search runs ONLY on the failure path.  The happy path never
        //  lists a directory.
        std::string nearby;
        {
            auto fold = [](std::string t)
            {
                std::string o;
                for (char c : t)
                    if (std::isalnum(static_cast<unsigned char>(c)))
                        o += static_cast<char>(std::tolower(
                                 static_cast<unsigned char>(c)));
                return o;
            };
            const std::string want = fold(name);
            std::vector<std::string> exact, partial;
            for (const auto& dir : { fs::path(root_) / "standards" / "components",
                                     fs::path(root_) / "local" / "components" })
            {
                std::error_code ec;
                if (!fs::is_directory(dir, ec)) continue;
                for (const auto& e : fs::directory_iterator(dir, ec))
                {
                    if (e.path().extension() != ".dat") continue;
                    const std::string stem = e.path().stem().string();
                    const std::string f = fold(stem);
                    if (f == want) { exact.push_back(stem); continue; }
                    //  A CONTAINMENT IS ONLY A HINT WHEN THE SHORTER NAME
                    //  CARRIES MOST OF THE LONGER.  The first version asked
                    //  only that one contain the other, and 'methylglyoxalate'
                    //  duly suggested `H, O` -- the catalogue's hydrogen and
                    //  oxygen, whose folded names are single letters found
                    //  inside almost anything.  Noise in a refusal is worse
                    //  than silence: it teaches the reader that the hints are
                    //  not worth reading.  So both names must be substantial
                    //  and the overlap must be most of the longer one.
                    if (f.size() < 4 || want.size() < 4) continue;
                    const bool contains = f.find(want) != std::string::npos
                                       || want.find(f) != std::string::npos;
                    if (!contains) continue;
                    const std::size_t shorter = std::min(f.size(), want.size());
                    const std::size_t longer  = std::max(f.size(), want.size());
                    if (shorter * 10 >= longer * 6) partial.push_back(stem);
                }
            }
            std::sort(partial.begin(), partial.end());
            if (partial.size() > 6) partial.resize(6);
            if (!exact.empty())
            {
                nearby = "  IT IS HERE, UNDER A DIFFERENT SPELLING: '"
                       + exact.front() + "'.\n"
                         "    The two names differ only in punctuation or"
                         " capitalisation, and the lookup is\n"
                         "    exact by filename -- deliberately, so that two"
                         " spellings can never become two\n"
                         "    records for one substance.  Write '"
                       + exact.front() + "' in your components list.\n"
                         "    DO NOT estimate this component: it is curated,"
                         " and the remedy below does not\n"
                         "    apply to it.\n";
            }
            else if (!partial.empty())
            {
                nearby = "  NOT FOUND, but these catalogue names contain or"
                         " are contained by yours:\n    ";
                for (std::size_t i = 0; i < partial.size(); ++i)
                    nearby += (i ? ", " : "") + partial[i];
                nearby += "\n    If one of them is your substance, write it"
                          " exactly.  If none is, the remedy\n"
                          "    below applies.\n";
            }
        }

        throw std::runtime_error(
            "Database: component '" + name + "' not found.\n"
            + nearby +
            "  looked in: " + caseMsg + "\n"
            "         and: " + standard.string() + "  (verified)\n"
            "         and: " + proposed.string() + "  (proposed/unverified)\n"
            +
                 "  remedy: if it is not curated data, create a case-local proposal — add\n"
                 "    to your propsDict an estimateComponent operation (component " + name + ";\n"
                 "    groups ( ... );  // Joback groups, see docs/ai/components.md).\n"
            "    NOTE: do NOT list '" + name + "' in thermoPackage's components yet --\n"
            "    it has no .dat, which is exactly what failed here.  estimateComponent\n"
            "    reads its groups from the propsDict, so keep an existing placeholder\n"
            "    component in thermoPackage meanwhile.  Then run choupoProps <caseDir>,\n"
            "    REVIEW the generated constant/components/" + name + ".estimated.dat,\n"
            "    fill the gaps, then rename it to constant/components/" + name + ".dat.\n"
            "  if you expected it to exist: check spelling/casing — lookup is by the\n"
            "    exact <name>.dat filename (CAS and aliases are NOT resolved).");
    }

    // LOUD proposal use (no silent crutch): an UNVERIFIED proposal is supplying the
    // values -- say so unmistakably; and if a verified standard shadowed a proposal
    // of the same name, announce that too.
    //
    //  The ENTRY goes on this pass's log every time the record is consumed;
    //  the console LINE is printed once per process.  Both latches live in
    //  `core/Advisory.H` (addAnnouncedOnce) -- see "THE LOG IS PER PASS"
    //  there for the sweep that lost these facts from every pass after the
    //  first.  The same holds for [synthetic] and [unreviewed] below.
    if (usingProposed)
        if (AdvisoryLog::instance().addAnnouncedOnce("proposed:" + name,
                "provenance", "warning", "component '" + name + "'",
                "read from data/local/ -- UNVERIFIED, not part of the curated "
                "catalogue"))
        {
            std::cerr << "[local] component '" << name
                  << "': loaded from data/local/ -- UNVERIFIED; a student must review"
                     " and promote it to data/standards/ before the result is trusted.\n";
        }
    if (hasStd && hasProposed)
        if (caseLocal.empty() && announceOnce("shadowed:" + name)) std::cerr << "[shadowed] component '" << name
                  << "': a data/local/ record exists but the verified data/standards/"
                     " entry is used instead (standards beats local; local fills gaps).\n";

    DictPtr dict;
    if (hasBase && hasCase)
    {
        // LOUD overlay (no silent crutch): a case-local file silently shadowing
        // a curated component is exactly the risk a promoted estimate creates --
        // announce it so it is never an invisible default.
        if (thermoAnnounce())
            if (announceOnce("overlay:" + name)) std::cerr << "[overlay] component '" << name
                      << "': case-local " << caseLocal.string()
                      << " overrides the " << (hasStd ? "standard catalogue" : "data/proposed")
                      << " entry.\n";
        dict = Dictionary::fromFile(base.string());
        auto local = Dictionary::fromFile(caseLocal.string());
        const bool isEstimate =
            local->found("provenance") &&
            local->subDict("provenance")->lookupWordOrDefault("status", "")
                .find("ESTIMATE") != std::string::npos;
        // Two kinds of case-local file (roadmap Phase A):
        //  - `overlayOf <name>;` present -> a PARTIAL deep-merge through the ONE
        //    shared entry point (validates overlayOf==name, strips it, records
        //    provenance) -- only the declared leaves override.
        //  - no `overlayOf` -> a FULL REPLACEMENT / shadow record: its top-level
        //    keys overlay the base (the classic sample-specific override).
        if (local->found("overlayOf"))
        {
            auto rc = Database::applyCaseOverlay(name, dict, base.string());
            dict = rc.dict;
            if (thermoAnnounce() && !rc.overlaidPaths.empty())
            {
                std::cerr << "[overlay] " << name << ": deep-merge of "
                          << rc.overlaidPaths.size() << " leaf(s) from caseOverlay "
                          << rc.overlayFile << " (all other values from standard "
                          << rc.baseFile << "):";
                for (const auto& p : rc.overlaidPaths) std::cerr << " " << p;
                std::cerr << "\n";
            }
        }
        else
            //  THE SILENT BACKFILL IS CLOSED (2026-11-18).  An undeclared
            //  record was refused by records::checkLocalShadow above, and a
            //  `variationOf` / `distinctFrom` record or a held copy is read
            //  ALONE (readsAlone), so only an `overlayOf` delta reaches this
            //  point -- the one kind that takes keys from the catalogue.
            throw std::logic_error("Database: component '" + name
                + "': a case-local record with a catalogue homonym reached the"
                  " merge without an `overlayOf` declaration (checkLocalShadow"
                  " should have refused it)");

        //  `overlayOf` takes every key it LACKS from the catalogue record, and
        //  says so, once per key per run, with where each came from; the
        //  provenance block of the catalogue record travels with the keys.
        if (thermoAnnounce())
            for (const auto& k : dict->keys())
                if (!local->found(k) && announceOnce("overlayKey:" + name + "." + k))
                    std::cerr << "[overlay] " << name << "." << k << " from "
                              << (hasStd ? "data/standards/components/" : "data/local/components/")
                              << name << ".dat\n";

        //  `VliqT` is the temperature OF `Vliq` (C378): a local file that
        //  writes its own `Vliq` and no `VliqT` states a 25 C volume, and
        //  must not inherit the base record's datum temperature.
        if (local->found("Vliq") && !local->found("VliqT") && dict->found("VliqT"))
            dict->erase("VliqT");

        // No silent crutch: a Joback ESTIMATE leaves Psat / Vliq / standardThermochemistry
        // as declared GAPS (omitted).  If the FROZEN standard backfills them, the
        // merged component is a HYBRID (estimated constants + curated gap data) --
        // announce it per key, never let the estimate look self-sufficient.
        if (isEstimate)
        {
            const char* baseLabel = hasStd ? "FROZEN catalogue"
                                            : "PROPOSED catalogue";
            if (dict->found("vaporPressure")
                && !local->found("vaporPressure"))
                std::cerr << "[backfill] component '" << name
                          << "'.vaporPressure: the ESTIMATE leaves this a GAP, but the "
                          << baseLabel << " is filling it -- the merged component is a hybrid,"
                             " not a pure estimate.\n";
            if (dict->found("Vliq")
                && !local->found("Vliq"))
                std::cerr << "[backfill] component '" << name
                          << "'.Vliq: the ESTIMATE leaves this a GAP, but the "
                          << baseLabel << " is filling it -- the merged component is a hybrid,"
                             " not a pure estimate.\n";
            if (dict->found("standardThermochemistry") && !local->found("standardThermochemistry"))
                std::cerr << "[backfill] component '" << name
                          << "'.standardThermochemistry: the ESTIMATE leaves this a GAP, but the "
                          << baseLabel << " is filling it -- the merged component is a hybrid,"
                             " not a pure estimate.\n";
        }
    }
    else
    {
        dict = Dictionary::fromFile((hasCase ? caseLocal : base).string());
        if (!hasCase && hasStd && hasProposed) preferLocalMeasurements(dict, proposed, name);
    }
    applyConfidence(dict, name);

    //  The declaration keys are loader metadata, never thermo data (C413).
    for (const char* k : { "overlayOf", "variationOf", "distinctFrom", "variationReason" })
        dict->erase(k);

    // Identity guard (no silent crutch): the filename stem is the canonical key
    // -- it is what `components ( ... )` resolves to.  The stored `name` must
    // match it; absence or mismatch is a curation slip, so ANNOUNCE it and keep
    // the stem as canonical (silently adopting a divergent in-file name would
    // itself be a hidden crutch, and would diverge from how the GUI refers to it).
    const std::string storedName =
        dict->found("name") ? dict->lookupWord("name") : std::string();
    if (storedName.empty())
    {
        std::cerr << "[identity] component '" << name
                  << "': no `name` field -- inferred from the filename.\n";
        dict->insert("name", std::string(name));
    }
    else if (storedName != name)
    {
        std::cerr << "[identity] component '" << name << "': stored name '"
                  << storedName << "' != filename stem '" << name
                  << "' -- keeping the stem as canonical (it is the resolution key).\n";
        dict->insert("name", std::string(name));
    }

    // LOUD estimate (no silent crutch): a promoted Joback proposal carries
    // provenance.status = "ESTIMATE ...".  If a solve consumes it, say so --
    // an unvalidated estimate (gaps for Vliq/Psat/s_298) is in the result.
    if (dict->found("provenance"))
    {
        const std::string st =
            dict->subDict("provenance")->lookupWordOrDefault("status", "");
        if (st.find("ESTIMATE") != std::string::npos)
        {
            AdvisoryLog::instance().add(
                "provenance", "info", "component '" + name + "'",
                "carries group-contribution ESTIMATES, not measured values");
            std::cerr << "[estimate] component '" << name
                      << "' carries an ESTIMATE provenance -- an UNVALIDATED estimate is in "
                         "use; review its gaps (Vliq / Psat / s_298) before trusting the result.\n";
        }
    }

    //  A SYNTHETIC STAND-IN SAYS SO AT RUN TIME (2026-08-12).
    //  compA / compB / compC are numerical test species for the VLLE audit --
    //  no elements, no real heat of formation, formula "A", CAS 00-00-0.  All
    //  three headers said "NOT A REAL SUBSTANCE" in a BANNER COMMENT, which
    //  the parser discards, so nothing downstream could know: a student
    //  browsing the catalogue met `compA` between two real compounds with no
    //  way to tell, and a result computed with one carried no mark at all.
    //
    //  The same shape as the reviewStatus finding above, and the third time
    //  this file has paid for it: A FIELD THE ENGINE CANNOT SEE IS A COMMENT.
    //  `provenance { source synthetic; }` is the value the ThermoML fixture
    //  already uses -- no new vocabulary, and it sits on the axis that answers
    //  "where did the data come from".
    if (dict->found("provenance")
        && dict->subDict("provenance")->lookupWordOrDefault("source", "")
           == "synthetic")
    {
        const std::string why = dict->subDict("provenance")
                                    ->lookupWordOrDefault("reason", "");
        if (AdvisoryLog::instance().addAnnouncedOnce("synthetic:" + name,
                "provenance", "warning", "component '" + name + "'",
                "provenance source synthetic -- NOT a real substance"
                + (why.empty() ? std::string() : " (" + why + ")")))
        {
            std::cerr << "[synthetic] component '" << name
                      << "' is NOT a real substance: it is a numerical"
                         " stand-in with no physical primary"
                      << (why.empty() ? "" : " -- " + why)
                      << ".  Any number computed with it describes the"
                         " algorithm, never a chemical.\n";
        }
    }

    //  AN UNREVIEWED RECORD SAYS SO AT RUN TIME (AP2, 2026-08-05).
    //  67 standard records carried "PROPOSAL TIER -- UNVERIFIED" in the
    //  BANNER COMMENT, which the parser discards -- so the doctrine that
    //  every substitution is announced could not see them, and a student
    //  running cavett01 (7 of its 16 records are such imports) was told
    //  nothing.  `interim_review_dossier.py` had already declared
    //  `reviewStatus` the PREFERRED form; one record used it and no engine
    //  code read it.  A field the engine cannot see is a comment.
    //
    //  Announced beside [local] and [estimate], because a record's
    //  trustworthiness is voiced in ONE place.
    //
    //  AND ABSENCE SPEAKS TOO (2026-08-26).  The rule used to be that an
    //  unmarked record "says nothing, so this says nothing about it".  That
    //  is right as logic and wrong as an interface, and measuring it settled
    //  it: 180 of 603 component records carry no `reviewStatus` key at all,
    //  and they are ALL the hand-curated ones -- water, ethanol, benzene,
    //  toluene, acetic acid -- while the 611 marked `interim` are bulk
    //  imports the corpus rarely loads.  So the warning was ANTI-CORRELATED
    //  WITH USE: flash01_benzene_toluene, the flagship tutorial, touched two
    //  records and raised nothing, while a xylene nobody runs shouted.  A
    //  reader draws the only available conclusion -- benzene is fine, the
    //  xylene is suspect -- and it is backwards: one of those files has been
    //  read by a human and the other has not.
    //
    //  This is the absence-reads-as-affirmation shape the project already
    //  closed once, on the other side, when `reviewStatus checked` was made
    //  to announce itself on a dataset: a status a curator had verified was
    //  indistinguishable in the output from one declaring nothing.
    //
    //  A SEPARATE TAG, deliberately.  `[unmarked]` is not `[unreviewed]`:
    //  the first says nobody has stated anything, the second says somebody
    //  stated that it is unverified.  Collapsing them would destroy the
    //  distinction AND break check_review_status's negative, whose whole job
    //  is that a case with no interim record prints no [unreviewed] line.
    //  It claims nothing about the values -- only that the file makes no
    //  claim, which is exactly what is true of it.
    if (dict->lookupWordOrDefault("reviewStatus", "") == "interim")
        if (AdvisoryLog::instance().addAnnouncedOnce("interim:" + name,
                "provenance", "warning", "component '" + name + "'",
                "reviewStatus interim -- imported, not yet checked against "
                "primary sources"))
        {
            std::cerr << "[unreviewed] component '" << name
                      << "': reviewStatus interim -- imported, not yet checked"
                         " against primary sources"
                      << (dict->found("reviewReason")
                            ? " (" + dict->lookupWordOrDefault("reviewReason", "") + ")"
                            : std::string())
                      << ".  The values are usable but UNVERIFIED; review them"
                         " and mark `reviewStatus reviewed;` before the result"
                         " is cited.\n";
        }

    //  A PROPERTY A PIPELINE PROMOTED SAYS SO AT RUN TIME (DEV.md 4c C281
    //  step 2, 2026-11-10).  `bin/choupo-curate vp` replaces a record's
    //  estimated vapour-pressure curve with an Antoine fitted to archive
    //  measurements and marks THAT VALUE -- not the record -- `reviewStatus
    //  autoPromoted; humanReviewed false;` in its per-value provenance entry
    //  (`provenance { vaporPressure { ... } }`).  The record-level status
    //  above says whether the FILE was read back; this says that one of its
    //  values was put there by a machine and no human has read it.  Same
    //  tag, same once-per-process channel and the same sentence shape as the
    //  pair loader's autoPromoted line (src/thermo/PairAudit.H), so a reader
    //  meets one convention whatever kind of record carries it.  Generic over
    //  the provenance entries: the property is named by the entry, never
    //  hard-coded here.
    if (dict->found("provenance")
        && std::holds_alternative<DictPtr>(dict->entryValue("provenance")))
    {
        const DictPtr prov = dict->subDict("provenance");
        for (const std::string& key : prov->keys())
        {
            if (!std::holds_alternative<DictPtr>(prov->entryValue(key))) continue;
            const DictPtr entry = prov->subDict(key);
            //  A PROPERTY HELD BY A RECORD LAW IS VOICED WHEN A RUN CONSUMES
            //  IT (review row CN-06): every run that loads water used to list
            //  its surface tension's autoPromoted status, evaluated or not.
            //  Its entry waits on the component (loadComponent hands it over)
            //  and is voiced at the law's first evaluation; a scalar fact is
            //  voiced here, at loading, as before.
            //  Vapour pressure and the heat capacities keep C281's voicing at
            //  loading (check_regressed_pairs arm (i) holds it: their fit case
            //  reads the record outside the law object), so only these wait:
            static const std::set<std::string> lawProperties = {
                "liquidViscosity", "liquidThermalConductivity", "surfaceTension" };
            if (lawProperties.count(key)) { lastLoad().deferred.push_back({ key, entry }); continue; }
            announceValueProvenance(name, key, entry);
        }
    }

    //  CONSOLE ONLY, AND THE REASON IS WORTH KEEPING.  The first version put
    //  this on the AdvisoryLog like its `interim` sibling, and the corpus
    //  answered immediately: the 180 unmarked records are the ones EVERY case
    //  loads, so every run in the tree grew a permanent caveat, and the gate
    //  whose subject was a run with nothing to say lost its subject
    //  (heatExchanger01_water_water). That is the objection this change was
    //  warned about -- a warning on every run stops being read -- arriving as
    //  a measurement rather than as an opinion.
    //
    //  So the channel is the difference.  The caveat block replays what
    //  QUALIFIES THE ANSWER: an extrapolated correlation, an authorised
    //  approximation, a datum declared unverified.  "Nobody has written down
    //  whether this file was checked" is a fact about the CATALOGUE, not
    //  about this run's number.  It belongs where a reader meets the record
    //  -- at load, once, at the normal verbosity -- and not in the block that
    //  has to stay short enough to read.
    if (!dict->found("reviewStatus"))
        if (announceOnce("unmarked:" + name))
        {
            std::cerr << "[unmarked] component '" << name
                      << "': no `reviewStatus` declared -- this record makes"
                         " no claim either way about whether its values were"
                         " checked, which is not the same as claiming they are"
                         " fine.  Add `reviewStatus interim;`, or `reviewed;`"
                         " once a human has read them back against the sources"
                         " its header already names.\n";
        }

    return dict;
}

std::string Database::canonicalName(const std::string& token) const
{
    // Exact-name ALWAYS wins: a real standard component is never aliased away,
    // and the lookup stays the O(1) path concat the doctrine fixes.
    if (fs::exists(fs::path(root_) / "standards" / "components" / (token + ".dat")))
        return token;
    // A CASE-LOCAL override named by the token wins too (self-contained credo):
    // a case carrying its own constant/components/<token>.dat must not be aliased
    // away to the standard catalogue.  Same folder cwd-walk as loadComponent.
    {
        fs::path p = fs::current_path();
        for (int up = 0; up < 6; ++up)
        {
            if (fs::exists(p / "constant" / "components" / (token + ".dat")))
                return token;
            if (!p.has_parent_path()) break;
            p = p.parent_path();
        }
    }
    // Lazy-load the generated alias index ONCE (a single dict read, never a
    // directory walk).  An unknown token returns unchanged so the existing
    // not-found error still fires in loadComponent.
    if (!aliasLoaded_)
    {
        aliasLoaded_ = true;
        fs::path idx = fs::path(root_) / "standards" / "components" / "ALIASES";
        if (fs::exists(idx))
        {
            auto d = Dictionary::fromFile(idx.string());
            if (d->found("aliases"))
            {
                auto a = d->subDict("aliases");
                for (const auto& k : a->keys())
                    aliasIndex_[k] = a->lookupWord(k);
            }
        }
    }
    auto it = aliasIndex_.find(token);
    return (it != aliasIndex_.end()) ? it->second : token;
}

void readCaseTablePin(const DictPtr& entry, const std::string& property, RecordLawPin& pin,
                      const std::string& where)
{
    const bool hasTable = entry->found("table");
    if (!hasTable)
    {
        //  A pin of a RECORD's law: the interpolation and the extension belong
        //  to a case's table only (a record law carries its own interpolation;
        //  a record holds what its source measured).
        for (const char* k : { "interpolation", "extend" })
            if (entry->found(k))
                throw std::runtime_error(where + ": `" + std::string(k) + "` belongs to a pin that names a"
                    " case's `table <name>`; a pin of a record law (`law <name>`) takes the law as the"
                    " record states it.");
        return;
    }
    if (entry->found("law"))
        throw std::runtime_error(where + ": a pin names `law <name>` (a law the record holds) OR"
            " `table <name>` (the case's points), never both.");
    experiments::refuseWrittenExperimentsDir(entry, where);
    for (const auto& k : entry->keys())
        if (k != "component" && k != "table" && k != "interpolation" && k != "reason" && k != "extend"
            && k != experiments::experimentsDirKey())
            throw std::runtime_error(where + ": `" + k + "` is read by nothing -- a table pin reads"
                " component, table, interpolation, reason and, optionally, extend.");
    if (property != "liquidViscosity" && property != "liquidHeatCapacity"
        && property != "solidHeatCapacity" && property != "idealGasHeatCapacity")
        throw std::runtime_error(where + ": a case table of " + property + " is not accepted in this"
            " slice (C398 (c): liquid viscosity, liquid and solid heat capacity).");
    const std::string name = entry->lookupWord("table");
    const experiments::File f = experiments::readFile(name, property, where,
        entry->lookupWordOrDefault(experiments::experimentsDirKey(), ""));
    for (const auto& k : f.dict->keys())
        if (k != "provenance" && k != "system" && k != "property" && k != "columns" && k != "data"
            && k != "uncertainty")
            throw std::runtime_error(f.where + ": `" + k + "` is read by nothing -- a pure-component"
                " table reads provenance, system, property, columns, data and, optionally, uncertainty.");
    if (f.system.size() != 1 || f.system[0] != pin.component)
    {
        std::string s;
        for (const auto& c : f.system) s += (s.empty() ? "" : " ") + c;
        throw std::runtime_error(f.where + ": `system ( " + s + " );` -- a table pinned to '"
            + pin.component + "' names exactly that one component (a mixture's measurement is"
            " another grammar: `measured {}`).");
    }
    if (!entry->found("interpolation"))
        throw std::runtime_error(where + ": the pin of table `" + name + "` needs `interpolation"
            " <word>;` -- linear, logLinear, logReciprocal or monotoneCubic (always declared).");

    auto body = std::make_shared<Dictionary>("table");
    body->insert("model", EntryValue(std::string("table")));
    body->insert("interpolation", entry->entryValue("interpolation"));
    body->insert("columns", f.dict->entryValue("columns"));
    body->insert("data", f.dict->entryValue("data"));
    if (entry->found("extend")) body->insert("extend", entry->entryValue("extend"));

    auto law = std::make_shared<recordLaws::Law>();
    law->name = name;
    law->type = "table";
    law->body = body;
    law->home = "case " + f.where;
    recordLaws::readTableLaw(*law, property, where + " (" + f.where + ")", true);

    pin.law     = name;
    pin.caseLaw = law;
    pin.caseSource = OriginInfo{};
    pin.caseSource.origin = originFromWord(f.origin.empty() ? std::string("literature") : f.origin);
    pin.caseSource.method = f.citation + (f.via.empty() ? std::string() : ", via " + f.via);
    pin.caseSource.uncertainty = f.uncertainty;
}

} // namespace Choupo
