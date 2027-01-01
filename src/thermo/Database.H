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
    Choupo::Database

Description
    Locates and loads component files from a `data/components/` directory.

    Resolution order for the data root:
        1. constructor argument          (explicit override)
        2. $CHOUPO_HOME/data   (env var)
        3../data                        (case-relative)
        4.../../data                    (tutorial-relative, depth 2)
\*---------------------------------------------------------------------------*/

#pragma once

#include "Component.H"

#include <filesystem>
#include <map>
#include <memory>
#include <string>
#include <vector>

namespace Choupo {

//  A CASE PIN OF A RECORD'S LAW, APPLIED WHERE THE COMPONENT IS BUILT
//  (DEV.md 4c C398 slice (b), review row SB-01).  A pin of a vapour-pressure
//  or heat-capacity law (`equilibrium.vaporPressure`, `caloric.<record
//  block>`) must reach EVERY copy of the component the assembly takes: the
//  reactive electrolyte engine, the electrolyte builders and the package
//  each load their own copy.  So the builder opens a scope holding the
//  system's pins for the whole assembly, and Database::loadComponent applies
//  them to every component it builds while the scope is open -- one place,
//  before any copy exists.  Scopes nest (a variant built inside another
//  build uses its own pins).  One thread's scope is invisible to another.
struct RecordLawPin
{
    std::string component;   // as the pin names it
    std::string property;    // vaporPressure | idealGasHeatCapacity | liquidHeatCapacity | solidHeatCapacity
    std::string law;         // the law chosen (a case table: the table's name)
    std::string reason;
    //  A CASE'S TABLE (C398 slice (c)): when the pin names `table <name>`,
    //  the law read from constant/experiments/<name>.dat, added to the
    //  constituent's block before the pin chooses it; null otherwise.
    std::shared_ptr<const recordLaws::Law> caseLaw;
    OriginInfo                             caseSource;
};

//  Read a pin entry's `table <name>` form (C398 slice (c)), shared by the
//  caloric pins (readRecordLawPins) and the liquid transport pins
//  (ThermoPackage::resolveLiquidLaws): the case's experiments file, checked
//  against the pin (its `property`, a `system` of exactly the pinned
//  component), with the pin's `interpolation` and optional `extend`.  Fills
//  `law` (the table's name), `caseLaw` and `caseSource`.  `where` names the
//  pin in every refusal.
void readCaseTablePin(const DictPtr& entry, const std::string& property,
                      RecordLawPin& pin, const std::string& where);

class RecordLawPinScope
{
public:
    explicit RecordLawPinScope(std::vector<RecordLawPin> pins);
    ~RecordLawPinScope();
    RecordLawPinScope(const RecordLawPinScope&) = delete;
    RecordLawPinScope& operator=(const RecordLawPinScope&) = delete;
    //  The pins of the innermost open scope, or nullptr.
    static const std::vector<RecordLawPin>* active();
private:
    std::vector<RecordLawPin>        pins_;
    const std::vector<RecordLawPin>* previous_;
};

class Database
{
    static std::vector<std::string>& tables_() { static std::vector<std::string> t; return t; }
    static int& accepted_() { static int a = 2; return a; }
public:
    explicit Database(const std::string& explicitRoot = "");

    Component loadComponent(const std::string& name) const;

    //  THE RESOLVED RECORD, as a dictionary, before a Component is built
    //  from it (2026-10-21, DEV.md 4c C128).  Same resolution, same
    //  overlay merge, same announcements as loadComponent -- it IS
    //  loadComponent minus the last two lines.  It exists for a reader that
    //  needs a record the Component grammar cannot hold: the hansenMixture
    //  op's TARGET is a polymer or resin record carrying a `hansen {}` block
    //  and no MW, Tc or vapour pressure, which `readFromDict` would refuse
    //  for the right reason (a flash could not use it) and which this op
    //  never puts in a package.  One resolver, two readers.
    DictPtr componentDict(const std::string& name) const;

    // Resolve a token to its CANONICAL component stem.  Exact-name ALWAYS wins
    // (returns the token unchanged if components/<token>.dat exists -- O(1) path
    // concat, the index untouched); only on a miss is the generated ALIASES index
    // consulted (loaded ONCE, never a directory walk); an unknown token is
    // returned unchanged so the existing not-found error still fires downstream.
    std::string canonicalName(const std::string& token) const;

    const std::string& root() const { return root_; }

    // Globally accessible path to the active Database root.
    // Set on every Database construction; used by ActivityModel
    // implementations to locate `data/standards/binaryPairs/...` files
    // without threading the database object through their factory.
    static const std::string& currentRoot() { return current_; }

    //  THE SPECIES TABLES A CASE DECLARES (Vitor's architecture decision,
    //  2026-11-19): `speciesTables ( NASA-TP-2002-211556 );` at the top of a
    //  thermoPhysPropDict names homes under data/standards/thermoTables/
    //  whose machine-transcribed species a component name may resolve to
    //  when components/ has no record of that name.  EXPLICIT by design --
    //  a case that declares no table resolves exactly as before (the silent
    //  backfill was closed 2026-11-18 and must not reopen through here).
    //  Set once by the builder's one dispatch; read by componentDict().
    static void setSpeciesTables(const std::vector<std::string>& t) { tables_() = t; }
    static const std::vector<std::string>& speciesTables() { return tables_(); }

    //  HOW SURE A VALUE MUST BE (Vitor, 2027-01-01): one record per compound,
    //  and each property's provenance entry states two INDEPENDENT things:
    //  `origin`, how the number was produced, and `confidence`, how far it may
    //  be trusted:
    //      project | screening | indicative
    //  (project: errors within the project tolerance, for a prediction on
    //  compounds kept out of its fit).  A measurement may be poor and say
    //  `confidence screening;` too.  A value with no `confidence` has not been
    //  assessed: it is used, and its origin is what the record says of it.  `acceptedConfidence project;` at the top of a
    //  thermoPhysPropDict makes every property below that level absent from
    //  this case; without the key all are accepted and announced.  Set once by
    //  the builder; read where a record is loaded.
    static int  confidenceRank(const std::string& word);          // 0 = project; throws on an unknown word
    static void setAcceptedConfidence(const std::string& word) { accepted_() = confidenceRank(word); }
    static int  acceptedConfidence() { return accepted_(); }

    static std::filesystem::path tableHome(const std::filesystem::path& root, const std::string& table)
    {
        return root / "standards" / "thermoTables" / table;
    }

    // Resolved component dictionary after an optional case-local `overlayOf`
    // PARTIAL deep-merge (roadmap Phase A).  `overlayOf` is loader metadata:
    // validated == the component name, then stripped -- never retained in `dict`.
    struct ResolvedComponentDict
    {
        DictPtr                  dict;          // base, deep-merged with the overlay
        std::vector<std::string> overlaidPaths; // leaves that came from the case tier
        std::string              baseFile;       // the standard/base record path
        std::string              overlayFile;    // case-local overlay, or "" if none
    };

    // THE single overlay entry point: apply a case-local
    // constant/components/<name>.dat `overlayOf` PARTIAL deep-merge over an
    // already-loaded BASE dict (walk up from cwd, folder cascade).  Shared by the
    // SpeciationSolver, the ThermoPackageBuilder and loadComponent so the readers
    // stay one reader.  A case-local file WITHOUT `overlayOf` is a full
    // replacement/shadow record, handled by loadComponent, not here.
    static ResolvedComponentDict applyCaseOverlay(const std::string& name,
                                                  DictPtr baseDict,
                                                  const std::string& baseFile);

private:
    std::string root_;
    std::string resolveRoot(const std::string& explicitRoot) const;

    inline static std::string current_;

    // Alias index (alias -> canonical stem), loaded ONCE from
    // data/standards/components/ALIASES on the first canonicalName miss.
    mutable std::map<std::string, std::string> aliasIndex_;
    mutable bool aliasLoaded_ = false;
};

} // namespace Choupo
