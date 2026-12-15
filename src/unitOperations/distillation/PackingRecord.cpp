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
\*---------------------------------------------------------------------------*/

#include "PackingRecord.H"

#include "core/Constants.H"
#include "core/Dimensions.H"
#include "core/RegistryRefusal.H"
#include "core/RegistryScan.H"
#include "thermo/Database.H"
#include "thermo/RecordResolver.H"

#include <algorithm>
#include <cmath>
#include <filesystem>
#include <iostream>
#include <map>
#include <mutex>
#include <set>
#include <sstream>
#include <stdexcept>

namespace Choupo
{

namespace fs = std::filesystem;

namespace
{

//  The two correlations the engine ships for a corrugated structured packing
//  and the per-packing constants each may carry in a record.  Delft has no
//  per-packing constant (Fair et al. 2000, Tables 2 and 4: geometry only).
const std::map<std::string, std::vector<std::string>>& correlationConstants()
{
    static const std::map<std::string, std::vector<std::string>> c = {
        { "RochaBravoFair", { "surfaceEnhancement" } },
        { "Delft",          { } },
        //  Billet & Schultes 1999, Table 2: the six constants of the packing.
        { "BilletSchultes", { "CS", "CFl", "Ch", "CP0", "CL", "CV" } },
        //  Onda, Takeuchi & Okumoto 1968: the packing's nominal size d_p (m) and
        //  the critical surface tension sigma_c (N/m) of its material.  Onda has
        //  no hydraulics: the record serves `model Onda;` with its six
        //  Billet-Schultes constants beside these two.
        { "Onda", { "nominalSize", "criticalSurfaceTension" } },
        //  Wang 2015 (Table 5.3, p. 82): the calculated mixing-point densities of a
        //  RANDOM packing, 1/m3, for k_L and k_G (`filmCoefficients Wang;`, Eq 5-13,
        //  Mi = M/a_p^3).  Back-calculated from the packing's own k_L, k_G data.
        { "Wang", { "MkL", "MkG" } },
        //  The GPDC hydraulics (`hydraulics GPDC;`, PackingGPDC.H, C715 S4h): the
        //  packing factor F_P, 1/m (Perry 9th ed. Table 14-13 random, 14-14 structured).
        { "GPDC", { "packingFactor" } },
    };
    return c;
}

//  The packing correlations the engine knows, for every refusal that lists them.
const std::vector<std::string>& modelNames()
{
    static const std::vector<std::string> n = { "RochaBravoFair", "Delft", "BilletSchultes", "Onda" };
    return n;
}

bool isLength(const std::string& f)
{
    return f == "corrugationSide" || f == "corrugationBase"
        || f == "corrugationHeight" || f == "elementHeight";
}

std::string unitLabel(const std::string& f)
{
    if (f == "specificArea")     return " m2/m3";
    if (f == "corrugationAngle") return " deg";
    if (isLength(f))             return " m";
    return "";
}

//  What each field IS, for a refusal that names it.
std::string meaning(const std::string& f)
{
    if (f == "specificArea")       return "the specific geometric area a_p, m2/m3";
    if (f == "voidFraction")       return "the void fraction";
    if (f == "corrugationAngle")   return "the corrugation angle from the horizontal, deg";
    if (f == "corrugationSide")    return "the corrugation side S, m";
    if (f == "corrugationBase")    return "the corrugation base b, m";
    if (f == "corrugationHeight")  return "the corrugation (crimp) height h, m";
    if (f == "elementHeight")      return "the height of one packing element h_pe, m";
    if (f == "holeFraction")       return "the fraction of the surface occupied by holes, Omega";
    if (f == "surface")            return "the surface, gauze or sheetMetal";
    if (f == "packingFactor")      return "the packing factor F_P, 1/m, of `hydraulics GPDC;` (Perry 9th ed. Table 14-13/14-14)";
    if (f == "CS")  return "Billet-Schultes' loading-point constant C_S (1999 Table 2)";
    if (f == "CFl") return "Billet-Schultes' flooding-point constant C_Fl (1999 Table 2)";
    if (f == "Ch")  return "Billet-Schultes' hydraulic-area constant C_h (1999 Table 2)";
    if (f == "CP0") return "Billet-Schultes' dry pressure-drop constant C_P,0 (1999 Table 2)";
    if (f == "CL")  return "Billet-Schultes' liquid-film constant C_L (1999 Table 2)";
    if (f == "CV")  return "Billet-Schultes' gas-film constant C_V (1999 Table 2)";
    if (f == "nominalSize") return "Onda's nominal packing size d_p, m (1968 Eqs 2 and 3)";
    if (f == "criticalSurfaceTension") return "Onda's critical surface tension sigma_c of the packing material, N/m (1968 Eq 1)";
    if (f == "MkL") return "Wang's mixing-point density M_kL of a random packing, 1/m3 (2015 Table 5.3), for k_L";
    if (f == "MkG") return "Wang's mixing-point density M_kG of a random packing, 1/m3 (2015 Table 5.3), for k_G";
    if (f == "surfaceEnhancement") return "Rocha-Bravo-Fair's surface-enhancement factor F_SE of a"
                                          " sheet-metal packing (1996 Eq 10 and Table 1), a constant of"
                                          " the packing under that correlation";
    return f;
}

//  The range a geometry value must lie in, wherever it is written: in a
//  record, under `installed {}`, borrowed, or inline in `packing {}` (PK-03).
bool inRange(const std::string& f, scalar v)
{
    if (f == "voidFraction")     return v > 0.0 && v < 1.0;
    if (f == "holeFraction")     return v >= 0.0 && v < 1.0;
    if (f == "corrugationAngle") return v > 0.0 && v < 90.0;
    return v > 0.0;
}

void requireInRange(const std::string& locus, const std::string& f, scalar v)
{
    if (!inRange(f, v))
    {
        std::ostringstream o;
        o << locus << ": `" << f << "` = " << v << " is outside its range ("
          << meaning(f) << (f == "voidFraction" ? ", between 0 and 1" : "")
          << (f == "holeFraction" ? ", from 0 to below 1" : "")
          << (f == "corrugationAngle" ? ", between 0 and 90 deg" : "")
          << ").";
        throw std::runtime_error(o.str());
    }
}

//  The fields each correlation reads (Rocha-Bravo-Fair 1993 Eqs 23-25 and
//  1996 Eqs 5-14; Fair et al. 2000 Tables 2 and 4, as in PackingRBF.H and
//  PackingDelft.H).  The surface and F_SE of Rocha-Bravo-Fair are handled
//  beside this list.
std::vector<std::string> fieldsRead(const std::string& model)
{
    if (model == "RochaBravoFair")
        return { "specificArea", "voidFraction", "corrugationAngle", "corrugationSide" };
    if (model == "Delft")
        return { "specificArea", "voidFraction", "corrugationAngle", "corrugationBase",
                 "corrugationHeight", "elementHeight", "holeFraction" };
    if (model == "BilletSchultes" || model == "Onda")
        return { "specificArea", "voidFraction" };       // + the six constants (+ Onda's two)
    return {};
}

std::string joined(const std::vector<std::string>& v)
{
    std::string s;
    for (std::size_t i = 0; i < v.size(); ++i) s += (i ? ", " : "") + v[i];
    return s;
}

std::map<std::string, PackingRecord>& registry()
{
    static std::map<std::string, PackingRecord> r;
    return r;
}

} // anonymous namespace


// ===========================================================================
//  The record
// ===========================================================================
void PackingRecord::read(const DictPtr& d, const std::string& sourcePath)
{
    sourcePath_ = sourcePath;
    const std::string locus = "packing record '" + sourcePath + "'";
    if (!d->found("name"))
        throw std::runtime_error(locus + ": no `name` entry.");
    name_ = d->lookupWord("name");

    if (!d->found("arrangement"))
        throw std::runtime_error(locus + ": no `arrangement` -- declare `arrangement"
            " structured;` (a corrugated or lamella packing laid in elements) or"
            " `arrangement random;` (dumped pieces).");
    arrangement_ = d->lookupWord("arrangement");
    if (arrangement_ != "structured" && arrangement_ != "random")
        throw std::runtime_error(locus + ": " + registryRefusal::message(
            "packing arrangement", arrangement_, {"structured", "random"}, "Accepted"));

    //  Every top-level key is one the reader knows: a misspelt field would
    //  otherwise sit in the record, unread, while a correlation refused for
    //  its absence.
    std::set<std::string> known = { "name", "kind", "arrangement", "surface",
                                    "correlations", "provenance" };
    for (const auto& f : packingRecord::geometryFields()) known.insert(f);
    for (const auto& k : d->keys())
        if (!known.count(k))
        {
            std::vector<std::string> list(known.begin(), known.end());
            throw std::runtime_error(locus + ": " + registryRefusal::message(
                "packing record key", k, list, "Accepted"));
        }

    for (const auto& f : packingRecord::geometryFields())
    {
        if (!d->found(f)) continue;
        const scalar v = isLength(f) ? d->lookupScalar(f, Dims::length)
                       : f == "corrugationAngle" ? packingRecord::angleDegrees(*d)
                       : d->lookupScalar(f);
        requireInRange(locus, f, v);
        geometry_[f] = v;
    }
    if (d->found("surface"))
    {
        surface_ = d->lookupWord("surface");
        if (surface_ != "gauze" && surface_ != "sheetMetal")
            throw std::runtime_error(locus + ": " + registryRefusal::message(
                "packing surface", surface_, {"gauze", "sheetMetal"}, "Accepted"));
    }

    if (d->found("correlations"))
    {
        auto c = d->subDict("correlations");
        for (const auto& model : c->keys())
        {
            auto it = correlationConstants().find(model);
            if (it == correlationConstants().end())
                throw std::runtime_error(locus + ": `correlations { " + model + " }`: "
                    + registryRefusal::message("packing correlation", model,
                        {"RochaBravoFair", "Delft", "BilletSchultes", "Onda", "Wang", "GPDC"}, "Accepted"));
            auto m = c->subDict(model);
            for (const auto& k : m->keys())
            {
                if (std::find(it->second.begin(), it->second.end(), k) == it->second.end())
                    throw std::runtime_error(locus + ": `correlations { " + model + " { " + k
                        + " } }`: " + (it->second.empty()
                            ? model + " has no per-packing constant (geometry only)."
                            : registryRefusal::message(model + " packing constant", k,
                                                       it->second, "Accepted")));
                const scalar v = m->lookupScalar(k);
                if (!(v > 0.0))
                    throw std::runtime_error(locus + ": `" + model + "." + k + "` must be positive.");
                constants_[model][k] = v;
            }
        }
    }

    //  Provenance: one source for the record, and optionally one entry per
    //  value (a field, `surface`, or a correlation's constants).  An ESTIMATE
    //  carries its review status and the note saying how to verify it (the
    //  contract of the membrane-module and stack records).
    if (!d->found("provenance"))
        throw std::runtime_error(locus + ": no `provenance { source \"...\"; }` -- every"
            " value in an asset record says where it was read.");
    auto pv = d->subDict("provenance");
    if (!pv->found("source"))
        throw std::runtime_error(locus + ": `provenance {}` has no `source`.");
    for (const auto& k : pv->keys())
    {
        if (k == "source") { (void)pv->lookupWord(k); continue; }
        const bool stated = geometry_.count(k) || (k == "surface" && !surface_.empty())
                         || constants_.count(k);
        if (!stated)
            throw std::runtime_error(locus + ": `provenance { " + k + " }` describes a"
                " value the record does not state.");
        auto e = pv->subDict(k);
        Provenance p;
        p.origin       = e->lookupWordOrDefault("origin", "");
        p.method       = e->lookupWordOrDefault("method", "");
        p.notes        = e->lookupWordOrDefault("notes", "");
        p.reviewStatus = e->lookupWordOrDefault("reviewStatus", "");
        if (p.origin != "literature" && p.origin != "estimated")
            throw std::runtime_error(locus + ": `provenance { " + k + " { origin "
                + p.origin + "; } }`: " + registryRefusal::message("origin", p.origin,
                    {"literature", "estimated"}, "Accepted"));
        if (p.origin == "estimated" && (p.notes.empty() || p.reviewStatus.empty()))
            throw std::runtime_error(locus + ": `" + k + "` is an ESTIMATE without"
                " `notes` (how to verify it) or `reviewStatus`; an estimate is"
                " marked, explained and reviewed, or it is not written.");
        provenance_[k] = p;
    }
}

bool PackingRecord::hasConstant(const std::string& model, const std::string& key) const
{
    auto it = constants_.find(model);
    return it != constants_.end() && it->second.count(key) > 0;
}

scalar PackingRecord::constant(const std::string& model, const std::string& key) const
{
    return constants_.at(model).at(key);
}

const PackingRecord::Provenance* PackingRecord::provenanceOf(const std::string& field) const
{
    auto it = provenance_.find(field);
    return it == provenance_.end() ? nullptr : &it->second;
}

std::string PackingRecord::where() const
{
    const fs::path p(sourcePath_);
    const bool catalogue = sourcePath_.find("standards/assets") != std::string::npos;
    return (catalogue ? "catalogue " : "case constant/assets/") + p.filename().string();
}


// ===========================================================================
//  The registry
// ===========================================================================
void PackingRegistry::loadFrom(const std::string& dataRoot)
{
    auto scan = [&](const fs::path& dir, records::ScanGuard& guard)
    {
        if (!fs::exists(dir)) return;
        for (auto& e : fs::directory_iterator(dir))
        {
            if (!e.is_regular_file()) continue;
            if (e.path().extension() != ".dat") continue;
            auto rec = Dictionary::fromFile(e.path().string());
            if (rec->lookupWordOrDefault("kind", "") != "packing") continue;
            PackingRecord p;
            p.read(rec, e.path().string());
            //  The seal mirrors a record by its FILE name and the registry
            //  finds it by its `name` (PK-08): the two must be one word, or a
            //  case runs unsealed and cannot be sealed.
            if (p.name() != e.path().stem().string())
                throw std::runtime_error("packing record '" + e.path().string()
                    + "': `name " + p.name() + ";` differs from the file name '"
                    + e.path().stem().string() + "'.  A record's name is its file's"
                    " name (the seal copies it by that name); rename one of them.");
            guard.claim(p.name(), e.path().string());
            registry()[p.name()] = std::move(p);
        }
    };
    if (!dataRoot.empty())
    {
        records::ScanGuard guard("PackingRegistry", "packing");
        scan(fs::path(dataRoot) / "standards" / "assets", guard);
    }
    {
        //  One guard over every case-local directory (the CatalystRegistry
        //  rule): a name is a record's identity across the whole case.
        records::ScanGuard guard("PackingRegistry", "packing");
        for (const auto& d : records::localScanDirs("assets")) scan(d, guard);
    }
}

const PackingRecord& PackingRegistry::byName(const std::string& name,
                                             const std::string& locus)
{
    auto it = registry().find(name);
    if (it == registry().end())
    {
        std::string avail;
        for (const auto& kv : registry()) avail += " " + kv.first;
        throw std::runtime_error(locus + ": unknown packing record '" + name
            + "'.  Loaded:" + (avail.empty()
                ? std::string(" (none -- no `kind packing;` record was found in"
                  " data/standards/assets/ or in the case's constant/assets/)")
                : avail)
            + ".  A packing the catalogue does not hold is declared by the case in"
              " constant/assets/<name>.dat with `kind packing;`, its nominal"
              " geometry and its source.");
    }
    return it->second;
}


// ===========================================================================
//  The column's side
// ===========================================================================
namespace packingRecord
{

scalar angleDegrees(const Dictionary& d, const std::string& key)
{
    scalar v = d.lookupScalar(key);
    const std::string w = d.unitWordOf(key);
    if (w == "deg" || w == "rad") v = v * 180.0 / constant::pi;   // parsed to rad
    else if (!w.empty())
        throw std::runtime_error("`" + key + "` is an angle: write a bare number"
            " (degrees), `deg` or `rad`; read the unit `" + w + "`.");
    if (!(v > 0.0 && v < 90.0))
        throw std::runtime_error("`" + key + "` = " + std::to_string(v)
            + " deg is outside (0, 90) deg (the corrugation angle from the horizontal).");
    return v;
}


const std::vector<std::string>& geometryFields()
{
    static const std::vector<std::string> f = {
        "specificArea", "voidFraction", "corrugationAngle", "corrugationSide",
        "corrugationBase", "corrugationHeight", "elementHeight", "holeFraction" };
    return f;
}

DictPtr resolveUnit(const DictPtr& unitDict, int /*verbosity*/)
{
    if (!unitDict->found("operation")) return nullptr;
    auto oper = unitDict->subDict("operation");
    if (!oper->found("packing")) return nullptr;
    auto pk = oper->subDict("packing");
    if (!pk->found("record")) return nullptr;

    //  The registry is loaded on the first record a column names, from the
    //  catalogue root the rest of the run resolves through (Database), then
    //  the case's own constant/assets/ -- not at start-up, so a run that
    //  names no packing record scans nothing more than it did before.
    static std::once_flag loaded;
    std::call_once(loaded, [] { PackingRegistry::loadFrom(Database::currentRoot()); });

    const std::string unit  = unitDict->name();
    const std::string locus = "DistillationColumn '" + unit + "': packing";
    const std::string recName = pk->lookupWord("record");
    const PackingRecord& rec = PackingRegistry::byName(recName, locus);
    const std::string recAt = "record '" + recName + "' (" + rec.where() + ")";

    //  A value typed beside `record` would override the record in silence.
    std::vector<std::string> recordOwned = geometryFields();
    recordOwned.push_back("surface");
    recordOwned.push_back("surfaceEnhancement");
    //  What each kind of value may become (PK-02), and the refusal says only
    //  what the reader accepts:
    //    * a geometry value: installed (measured on this bed) or borrowed;
    //    * the surface: a property of the PRODUCT -- gauze is not measured on
    //      a bed nor lent by another packing -- so neither; the remedy is a
    //      record whose surface it is;
    //    * F_SE: a constant of a packing under one correlation, so a record's
    //      value; borrowable from another record, never "installed".
    for (const auto& f : recordOwned)
        if (pk->found(f))
        {
            std::string remedy;
            if (f == "surface")
                remedy = "  The surface is a property of the packing itself: it is"
                         " the record's, and is neither installed nor borrowed.  A"
                         " bed of another surface is another packing -- name the"
                         " record whose surface it is.";
            else if (f == "surfaceEnhancement")
                remedy = "  F_SE is a constant of a packing under Rocha-Bravo-Fair:"
                         " the record's value, or another packing's under `borrowed"
                         " { surfaceEnhancement { from <record>; reason \"...\"; } }`"
                         " (a hypothesis of the case, printed as such).  It is not"
                         " measured on a bed, so it is never `installed`.";
            else
                remedy = "  With a record the nominal value is the record's; a value"
                         " MEASURED on this installation goes under `installed { "
                         + f + " ...; source \"where it was measured\"; }`, a value"
                         " taken from another packing under `borrowed { " + f
                         + " { from <record>; reason \"...\"; } }` -- both printed as"
                         " replacing the record.";
            throw std::runtime_error(locus + ": `" + f + "` is typed beside `record "
                + recName + ";`." + remedy);
        }

    //  An unknown correlation word is refused FIRST, with the inline form's
    //  message (PK-01): every check below is about what a KNOWN correlation
    //  reads, and would otherwise blame `installed` or `borrowed`.
    const std::string model = pk->lookupWordOrDefault("model", "RochaBravoFair");
    if (std::find(modelNames().begin(), modelNames().end(), model) == modelNames().end())
        throw std::runtime_error("DistillationColumn '" + unit + "': "
            + registryRefusal::message("packing model", model, modelNames(), "Accepted"));
    if (rec.arrangement() != "structured" && model != "BilletSchultes" && model != "Onda")
        throw std::runtime_error(locus + " " + recAt + " is a RANDOM packing; `model "
            + model + ";` is a model of a corrugated STRUCTURED packing.  Select `model"
            " BilletSchultes;` (Billet & Schultes 1999: random and structured packings) or"
            " `model Onda;` (Onda 1968: random packings), the correlations the engine has"
            " for a random one.");

    //  ---- installed: measured on THIS bed, the case's ------------------------
    std::map<std::string, scalar> installed;
    std::string installedSource;
    if (pk->found("installed"))
    {
        auto in = pk->subDict("installed");
        for (const auto& k : in->keys())
        {
            if (k == "source") { installedSource = in->lookupWord(k); continue; }
            const auto& g = geometryFields();
            if (std::find(g.begin(), g.end(), k) == g.end())
                throw std::runtime_error(locus + ": `installed { " + k + " }`: "
                    + registryRefusal::message("installed packing value", k, g, "Accepted")
                    + "  (The column's diameter and bed height are not installed"
                      " overrides of a record: they are declared in `packing {}`"
                      " itself.)");
            installed[k] = isLength(k) ? in->lookupScalar(k, Dims::length) : in->lookupScalar(k);
            requireInRange(locus + " installed", k, installed[k]);
        }
        if (!installed.empty() && installedSource.empty())
            throw std::runtime_error(locus + ": `installed {}` carries no `source`."
                "  A value measured on the installed bed replaces the record's"
                " nominal one; the case says where it was measured.");
    }

    //  ---- borrowed: another packing's value, a HYPOTHESIS of the case --------
    struct Borrow { scalar v; std::string from, reason, at, mark; };
    std::map<std::string, Borrow> borrowed;
    if (pk->found("borrowed"))
    {
        auto b = pk->subDict("borrowed");
        std::vector<std::string> allowed = geometryFields();
        allowed.push_back("surfaceEnhancement");
        for (const auto& k : b->keys())
        {
            if (std::find(allowed.begin(), allowed.end(), k) == allowed.end())
                throw std::runtime_error(locus + ": `borrowed { " + k + " }`: "
                    + registryRefusal::message("borrowed packing value", k, allowed, "Accepted"));
            if (installed.count(k))
                throw std::runtime_error(locus + ": `" + k + "` is both installed and"
                    " borrowed; declare one.");
            auto e = b->subDict(k);
            if (!e->found("from") || !e->found("reason"))
                throw std::runtime_error(locus + ": `borrowed { " + k + " { from <record>;"
                    " reason \"...\"; } }` -- a value of another packing is a hypothesis"
                    " of this case, and a hypothesis states its reason.");
            Borrow br;
            br.from   = e->lookupWord("from");
            br.reason = e->lookupWord("reason");
            if (br.from == recName)
                throw std::runtime_error(locus + ": `borrowed { " + k + " { from " + br.from
                    + "; } }` names the column's own record.");
            const std::string borrowLocus = locus + " borrowed " + k;
            const PackingRecord& src = PackingRegistry::byName(br.from, borrowLocus);
            br.at = src.where();
            //  A borrowed value keeps its source record's estimate mark (PK-04):
            //  lending a number does not make it measured.
            if (const auto* p = src.provenanceOf(k == "surfaceEnhancement" ? "RochaBravoFair" : k))
                if (p->origin == "estimated")
                    br.mark += "; in record '" + br.from + "' an ESTIMATE ("
                             + p->reviewStatus + "): " + p->notes;
            //  Borrowing from a RANDOM packing is ANNOUNCED, not refused (PK-09):
            //  a geometric value (an area, a void fraction) can be shared across
            //  arrangements, and whether it transfers is exactly the hypothesis
            //  the case states; but the reader must see that the lender is not a
            //  structured packing.
            if (src.arrangement() != "structured")
                br.mark += "; NOTE: record '" + br.from + "' is a RANDOM packing";
            if (k == "surfaceEnhancement")
            {
                if (!src.hasConstant("RochaBravoFair", k))
                    throw std::runtime_error(locus + ": `borrowed { " + k + " { from "
                        + br.from + "; } }`: record '" + br.from + "' states no"
                        " `correlations { RochaBravoFair { surfaceEnhancement } }`.");
                br.v = src.constant("RochaBravoFair", k);
            }
            else
            {
                if (!src.has(k))
                    throw std::runtime_error(locus + ": `borrowed { " + k + " { from "
                        + br.from + "; } }`: record '" + br.from + "' states no `" + k + "`.");
                br.v = src.value(k);
            }
            requireInRange(locus + " borrowed", k, br.v);
            borrowed[k] = br;
        }
    }

    //  ---- the fields the chosen correlation reads -----------------------------
    //  (The model word is a known one here: an unknown word was refused above.)
    std::vector<std::string> need = fieldsRead(model);
    const bool rbf = (model == "RochaBravoFair");
    const std::string areaLaw = pk->lookupWordOrDefault("effectiveArea", "RochaBravoFair");
    if (areaLaw != "RochaBravoFair" && areaLaw != "Tsai")
        throw std::runtime_error(locus + ": " + registryRefusal::message("effective-area law",
            areaLaw, {"RochaBravoFair", "Tsai"}, "Accepted"));
    if (areaLaw == "Tsai" && !rbf)
        throw std::runtime_error(locus + ": `effectiveArea Tsai;` replaces the area law of `model"
            " RochaBravoFair;` (Tsai et al. 2011 Eq 21 with Rocha-Bravo-Fair's k_L, k_G); `model "
            + model + ";` has its own area.");
    const bool tsai = rbf && areaLaw == "Tsai";
    const std::string filmLaw = pk->lookupWordOrDefault("filmCoefficients", "RochaBravoFair");
    if (filmLaw != "RochaBravoFair" && filmLaw != "Wang")
        throw std::runtime_error(locus + ": " + registryRefusal::message("film-coefficient law",
            filmLaw, {"RochaBravoFair", "Wang"}, "Accepted"));
    if (filmLaw == "Wang" && !rbf && model != "BilletSchultes")
        throw std::runtime_error(locus + ": `filmCoefficients Wang;` replaces k_L and k_G of `model"
            " RochaBravoFair;` (Wang 2015 Eqs 5-16, 5-17, structured packings) or of `model"
            " BilletSchultes;` on a random packing that states Wang's mixing-point densities;"
            " `model " + model + ";` has its own films.");
    const bool wangf = rbf && filmLaw == "Wang";
    const bool wangRandom = (model == "BilletSchultes") && filmLaw == "Wang";
    if (tsai || wangf)
    {
        need.push_back("corrugationBase");
        need.push_back("corrugationHeight");
    }
    std::vector<std::string> missing;
    for (const auto& f : need)
        if (!installed.count(f) && !borrowed.count(f) && !rec.has(f)) missing.push_back(f);
    const bool onda = (model == "Onda");
    const bool bs = (model == "BilletSchultes") || onda;   // Onda's hydraulics are Billet-Schultes'
    if (bs)
        for (const auto& c : correlationConstants().at("BilletSchultes"))
            if (!rec.hasConstant("BilletSchultes", c)) missing.push_back(c);
    if (onda)
        for (const auto& c : correlationConstants().at("Onda"))
            if (!rec.hasConstant("Onda", c)) missing.push_back(c);
    if (wangRandom)
        for (const auto& c : correlationConstants().at("Wang"))
            if (!rec.hasConstant("Wang", c)) missing.push_back(c);
    const bool gpdcH = pk->found("hydraulics") && pk->lookupWord("hydraulics") == "GPDC";
    if (gpdcH && !pk->found("packingFactor") && !rec.hasConstant("GPDC", "packingFactor"))
        missing.push_back("packingFactor");
    if (rbf && !tsai && rec.surface().empty()) missing.push_back("surface");
    const bool sheet = rbf && !tsai && rec.surface() == "sheetMetal";
    if (sheet && !borrowed.count("surfaceEnhancement")
              && !rec.hasConstant("RochaBravoFair", "surfaceEnhancement"))
        missing.push_back("surfaceEnhancement");
    //  A value the correlation does not read is refused, not carried silently.
    for (const auto& kv : installed)
        if (std::find(need.begin(), need.end(), kv.first) == need.end())
            throw std::runtime_error(locus + ": `installed { " + kv.first + " }` is not"
                " read by `model " + model + ";` (it reads " + joined(need) + ").");
    for (const auto& kv : borrowed)
        if (std::find(need.begin(), need.end(), kv.first) == need.end()
            && !(kv.first == "surfaceEnhancement" && sheet))
            throw std::runtime_error(locus + ": `borrowed { " + kv.first + " }` is not"
                " read by `model " + model + ";`" + (rbf ? " on this surface" : "") + ".");
    if (!missing.empty())
    {
        std::ostringstream o;
        o << locus << " " << recAt << " lacks what `model " << model << ";` reads:";
        for (const auto& f : missing)
            o << "\n    `" << (f == "surfaceEnhancement"
                                   ? "correlations { RochaBravoFair { surfaceEnhancement } }"
                                   : (bs && f.size() <= 3 && f[0] == 'C')
                                   ? "correlations { BilletSchultes { " + f + " } }"
                                   : (f == "nominalSize" || f == "criticalSurfaceTension")
                                   ? "correlations { Onda { " + f + " } }"
                                   : (f == "MkL" || f == "MkG")
                                   ? "correlations { Wang { " + f + " } }"
                                   : (f == "packingFactor")
                                   ? "correlations { GPDC { " + f + " } }"
                                   : f)
              << "` -- " << meaning(f);
        o << "\n  The record states only what its source printed.  Add the value to"
             " the record with its source; or, for this column, declare a geometry"
             " value measured on this bed under `installed {}` (with its source),"
             " or any of them from another packing under `borrowed { <field> {"
             " from <record>; reason \"...\"; } }` (a hypothesis of the case); or"
             " choose a correlation the record can serve.";
        throw std::runtime_error(o.str());
    }

    //  ---- the resolved inline form, and its print ----------------------------
    DictPtr work = unitDict->deepCopy();
    auto wpk = work->subDict("operation")->subDict("packing");
    wpk->erase("record");
    wpk->erase("installed");
    wpk->erase("borrowed");

    std::ostringstream rep;
    rep << "\n  Packing of '" << unit << "' from " << recAt << ", model " << model
        << ":\n";
    auto line = [&](const std::string& f, const std::string& val, const std::string& how)
    {
        rep << "    " << f << std::string(f.size() < 19 ? 19 - f.size() : 1, ' ')
            << val << "  " << how << "\n";
    };
    auto fmt = [](scalar v) { std::ostringstream s; s << v; return s.str(); };
    for (const auto& f : need)
    {
        scalar v;
        std::string how;
        if (installed.count(f))
        {
            v = installed.at(f);
            how = rec.has(f)
                ? "installed (case) replaces nominal " + fmt(rec.value(f)) + unitLabel(f)
                  + " (record)"
                : "installed (case); the record states none";
        }
        else if (borrowed.count(f))
        {
            const Borrow& br = borrowed.at(f);
            v = br.v;
            how = "BORROWED from record '" + br.from + "' (" + br.at + ") -- a hypothesis"
                  " of this case: " + br.reason
                + (rec.has(f) ? "; replaces nominal " + fmt(rec.value(f)) + unitLabel(f) : "")
                + br.mark;
        }
        else
        {
            v = rec.value(f);
            how = "nominal (record)";
            if (const auto* p = rec.provenanceOf(f))
                if (p->origin == "estimated")
                    how += ", an ESTIMATE (" + p->reviewStatus + "): " + p->notes;
        }
        wpk->insert(f, EntryValue(v));
        line(f, fmt(v) + unitLabel(f), how);
    }
    if (bs)
        for (const auto& c : correlationConstants().at("BilletSchultes"))
        {
            const scalar v = rec.constant("BilletSchultes", c);
            std::string how = "record, a constant of this packing under BilletSchultes (Table 2)";
            if (const auto* pv = rec.provenanceOf("BilletSchultes"))
                if (pv->origin == "estimated")
                    how += ", an ESTIMATE (" + pv->reviewStatus + "): " + pv->notes;
            wpk->insert(c, EntryValue(v));
            line(c, fmt(v), how);
        }
    if (onda)
    {
        rep << "    (Onda has no hydraulics: holdup, pressure drop and flooding are"
               " Billet-Schultes' on this record's six constants above)\n";
        for (const auto& c : correlationConstants().at("Onda"))
        {
            const scalar v = rec.constant("Onda", c);
            std::string how = "record, a constant of this packing under Onda (1968)";
            if (const auto* pv = rec.provenanceOf("Onda"))
                if (pv->origin == "estimated")
                    how += ", an ESTIMATE (" + pv->reviewStatus + "): " + pv->notes;
            wpk->insert(c, EntryValue(v));
            line(c, fmt(v), how);
        }
    }
    if (wangRandom)
    {
        rep << "    filmCoefficients   Wang  (Wang 2015 Eqs 5-16, 5-17 with the packing's mixing-point densities;"
               " area and hydraulics stay Billet-Schultes')\n";
        for (const auto& c : correlationConstants().at("Wang"))
        {
            const scalar v = rec.constant("Wang", c);
            std::string how = "record, a constant of this packing under Wang (2015 Table 5.3), 1/m3";
            if (const auto* pv = rec.provenanceOf("Wang"))
                if (pv->origin == "estimated")
                    how += ", an ESTIMATE (" + pv->reviewStatus + "): " + pv->notes;
            wpk->insert(c, EntryValue(v));
            line(c, fmt(v), how);
        }
    }
    if (gpdcH && !pk->found("packingFactor"))
    {
        rep << "    hydraulics         GPDC  (pressure drop and flood: the GPDC of Wang 2015 Eq 6-22 with the"
               " Kister-Gill flood drop, Perry 9th Eq 14-142; holdup, area and films stay the model's)\n";
        const scalar v = rec.constant("GPDC", "packingFactor");
        std::string how = "record, a constant of this packing under GPDC, 1/m";
        if (const auto* pv = rec.provenanceOf("GPDC"))
            if (pv->origin == "estimated")
                how += ", an ESTIMATE (" + pv->reviewStatus + "): " + pv->notes;
        wpk->insert("packingFactor", EntryValue(v));
        line("packingFactor", fmt(v) + " 1/m", how);
    }
    if (tsai)
        rep << "    effectiveArea      Tsai  (Tsai et al. 2011 Eq 21; k_L, k_G, hydraulics: Rocha-Bravo-Fair;"
               " no surface, no F_SE)\n";
    if (wangf)
        rep << "    filmCoefficients   Wang  (Wang 2015 Eqs 5-16, 5-17: Sh_L = 1.79 Re^0.74 Mi^0.42 Sc^0.5,"
               " Sh_G = 0.83 Re^0.58 Mi^0.30 Sc^0.5, Mi = 6/(a_p^3 B^2 h tan th); aqueous data)\n";
    if (rbf && !tsai)
    {
        wpk->insert("surface", EntryValue(rec.surface()));
        line("surface", rec.surface(), "record");
        if (sheet)
        {
            scalar v;
            std::string how;
            if (borrowed.count("surfaceEnhancement"))
            {
                const Borrow& br = borrowed.at("surfaceEnhancement");
                v = br.v;
                how = "BORROWED from record '" + br.from + "' (" + br.at + ") -- a"
                      " hypothesis of this case: " + br.reason + br.mark;
            }
            else
            {
                v = rec.constant("RochaBravoFair", "surfaceEnhancement");
                how = "record, a constant of this packing under RochaBravoFair";
                if (const auto* p = rec.provenanceOf("RochaBravoFair"))
                    if (p->origin == "estimated")
                        how += ", an ESTIMATE (" + p->reviewStatus + "): " + p->notes;
            }
            wpk->insert("surfaceEnhancement", EntryValue(v));
            line("surfaceEnhancement", fmt(v), how);
        }
    }
    if (!installed.empty())
        rep << "    installed values measured at: " << installedSource << "\n";
    std::cout << rep.str();
    return work;
}

void checkInlineRanges(const DictPtr& unitDict)
{
    //  Read on a COPY, so the check marks nothing read in the case's own
    //  dictionary: a geometry key the chosen correlation ignores must still be
    //  reported unread by the audit.
    if (!unitDict->found("operation")) return;
    auto oper = unitDict->subDict("operation");
    if (!oper->found("packing")) return;
    const DictPtr pk = oper->subDict("packing")->deepCopy();
    for (const auto& f : geometryFields())
    {
        if (!pk->found(f)) continue;
        const scalar v = isLength(f) ? pk->lookupScalar(f, Dims::length)
                       : f == "corrugationAngle" ? angleDegrees(*pk)
                       : pk->lookupScalar(f);
        requireInRange("DistillationColumn '" + unitDict->name() + "': packing", f, v);
    }
}

void transferReads(const Dictionary& from, const Dictionary& to)
{
    const std::set<std::string> present(to.keys().begin(), to.keys().end());
    const std::set<std::string> read = from.readKeys();   // a copy: lookups below note
    for (const auto& k : read)
    {
        if (!present.count(k)) continue;
        const EntryValue& fv = from.entryValue(k);
        const EntryValue& tv = to.entryValue(k);           // marks `k` read in `to`
        if (std::holds_alternative<DictPtr>(fv) && std::holds_alternative<DictPtr>(tv))
            transferReads(*std::get<DictPtr>(fv), *std::get<DictPtr>(tv));
        else if (std::holds_alternative<std::vector<DictPtr>>(fv)
              && std::holds_alternative<std::vector<DictPtr>>(tv))
        {
            const auto& a = std::get<std::vector<DictPtr>>(fv);
            const auto& b = std::get<std::vector<DictPtr>>(tv);
            for (std::size_t i = 0; i < std::min(a.size(), b.size()); ++i)
                transferReads(*a[i], *b[i]);
        }
    }
}

PackingBlock readBlock(const Dictionary& pk, const std::string& who,
                       bool allowBilletSchultes, bool allowGPDC)
{
    PackingBlock b;
    if (pk.found("hydraulics"))
    {
        const std::string hw = pk.lookupWord("hydraulics");
        if (hw != "GPDC")
            throw std::runtime_error(who + registryRefusal::message("packing hydraulics law",
                hw, {"GPDC"}, "Accepted") + "  Absent, the bed's model gives its own pressure"
                " drop and flood.");
        if (!allowGPDC)
            throw std::runtime_error(who + "`hydraulics GPDC;` is implemented in the packedAbsorber"
                " only (C715 S4h); this unit reads the pressure drop and flood of its packing model.");
        if (!pk.found("packingFactor"))
            throw std::runtime_error(who + "`hydraulics GPDC;` reads the packing factor F_P (1/m) of"
                " the packing, `packingFactor`, which neither the block nor its record states (a record"
                " states it under `correlations { GPDC { packingFactor; } }`, from Perry 9th ed."
                " Table 14-13 or 14-14 with its source).  The engine does not default it.");
        b.Fp = pk.lookupScalar("packingFactor");
        if (!(b.Fp > 0.0) || !std::isfinite(b.Fp))
            throw std::runtime_error(who + "`packingFactor` must be positive (1/m); read "
                + std::to_string(b.Fp) + ".");
        b.gpdc = true;
    }
    b.modelDeclared = pk.found("model");
    b.model = pk.lookupWordOrDefault("model", "RochaBravoFair");
    const bool ok = (b.model == "RochaBravoFair" || b.model == "Delft"
                     || (allowBilletSchultes && (b.model == "BilletSchultes" || b.model == "Onda")));
    if (!ok)
    {
        if (allowBilletSchultes)
            throw std::runtime_error(who + "no mass-transfer correlation for this"
                " packing: " + registryRefusal::message("packing model", b.model,
                    {"RochaBravoFair", "Delft", "BilletSchultes", "Onda"}, "Accepted")
                + "  Rocha-Bravo-Fair and Delft are corrugated STRUCTURED packings;"
                  " Billet-Schultes serves random and structured ones; Onda serves random ones.");
        throw std::runtime_error(who + registryRefusal::message("packing model",
            b.model, {"RochaBravoFair", "Delft"}, "Accepted"));
    }
    if (b.model != "RochaBravoFair" && pk.lookupWordOrDefault("effectiveArea", "RochaBravoFair") == "Tsai")
        throw std::runtime_error(who + "`effectiveArea Tsai;` is not implemented with `model "
            + b.model + ";`: Tsai's area replaces the area of `model RochaBravoFair;`.");
    b.delft = (b.model == "Delft");
    b.onda = (b.model == "Onda");
    b.wang = (pk.lookupWordOrDefault("filmCoefficients", "RochaBravoFair") == "Wang");
    if (b.wang && (b.model == "Onda" || b.model == "Delft"))
        throw std::runtime_error(who + "`filmCoefficients Wang;` is not implemented with `model "
            + b.model + ";`: it replaces the films of `model RochaBravoFair;` (structured) or of"
            " `model BilletSchultes;` (random, with Wang's mixing-point densities); " + b.model
            + " has its own films.");
    b.bs = (b.model == "BilletSchultes") || b.onda;     // Onda's hydraulics are Billet-Schultes'
    b.Dcol = pk.lookupScalar("diameter", Dims::length);
    b.Hbed = pk.lookupScalar("height", Dims::length);
    if (!(b.Dcol > 0.0) || !std::isfinite(b.Dcol))
        throw std::runtime_error(who + "`packing { diameter }` must be positive; read "
            + std::to_string(b.Dcol) + " m.");
    if (!(b.Hbed > 0.0) || !std::isfinite(b.Hbed))
        throw std::runtime_error(who + "`packing { height }` must be positive; read "
            + std::to_string(b.Hbed) + " m (the bed's packed height).");
    PackingRBF::Geometry& pg = b.pg;
    pg.ap  = pk.lookupScalar("specificArea");
    pg.eps = pk.lookupScalar("voidFraction");
    if (!b.bs) pg.theta = angleDegrees(pk) * constant::pi / 180.0;
    if (b.bs)
    {
        PackingBS::Geometry& bg = b.bg;
        bg.ap = pg.ap; bg.eps = pg.eps; bg.colDiameter = b.Dcol;
        const char* names[] = {"CS", "CFl", "Ch", "CP0", "CL", "CV"};
        scalar* slots[] = {&bg.CS, &bg.CFl, &bg.Ch, &bg.CP0, &bg.CL, &bg.CV};
        for (int i = 0; i < 6; ++i)
        {
            if (!pk.found(names[i]))
                throw std::runtime_error(who + "`packing {}` lacks `" + names[i] + "`, a constant"
                    " of the packing under BilletSchultes (Billet & Schultes 1999, Table 2; a"
                    " blank cell of that table is a constant the authors did not publish, and"
                    " the engine does not default it).");
            *slots[i] = pk.lookupScalar(names[i]);
        }
        if (b.wang)
        {
            for (const char* k : {"MkL", "MkG"})
                if (!pk.found(k))
                    throw std::runtime_error(who + "`packing {}` lacks `" + k + "`, Wang's"
                        " mixing-point density of the packing (2015 Table 5.3, 1/m3) that"
                        " `filmCoefficients Wang;` reads under BilletSchultes; the packing"
                        " record states it under `correlations { Wang { MkL; MkG; } }`.");
            b.MiL = pk.lookupScalar("MkL") / (pg.ap * pg.ap * pg.ap);
            b.MiG = pk.lookupScalar("MkG") / (pg.ap * pg.ap * pg.ap);
        }
        if (b.onda)
        {
            for (const char* k : {"nominalSize", "criticalSurfaceTension"})
                if (!pk.found(k))
                    throw std::runtime_error(who + "`packing {}` lacks `" + k + "`, a constant of the"
                        " packing under Onda (1968): the nominal size d_p, m, and the critical surface"
                        " tension sigma_c of its material, N/m.  The 1968 paper does not tabulate"
                        " sigma_c; a record states it with its source.");
            b.og.ap = pg.ap;
            b.og.dp = pk.lookupScalar("nominalSize");
            b.og.sigmaC = pk.lookupScalar("criticalSurfaceTension");
        }
    }
    else if (b.delft)
    {
        PackingDelft::Geometry& dg = b.dg;
        dg.ap = pg.ap; dg.eps = pg.eps; dg.alpha = pg.theta;
        dg.b   = pk.lookupScalar("corrugationBase", Dims::length);
        dg.h   = pk.lookupScalar("corrugationHeight", Dims::length);
        dg.hpe = pk.lookupScalar("elementHeight", Dims::length);
        dg.hpb = b.Hbed; dg.dc = b.Dcol;
        dg.Omega = pk.lookupScalarOrDefault("holeFraction", 0.0);
    }
    else
    {
        pg.S = pk.lookupScalar("corrugationSide", Dims::length);
        const std::string law = pk.lookupWordOrDefault("effectiveArea", "RochaBravoFair");
        if (law != "RochaBravoFair" && law != "Tsai")
            throw std::runtime_error(who + registryRefusal::message("effective-area law",
                law, {"RochaBravoFair", "Tsai"}, "Accepted"));
        const std::string flaw = pk.lookupWordOrDefault("filmCoefficients", "RochaBravoFair");
        if (flaw != "RochaBravoFair" && flaw != "Wang")
            throw std::runtime_error(who + registryRefusal::message("film-coefficient law",
                flaw, {"RochaBravoFair", "Wang"}, "Accepted"));
        if (flaw == "Wang")
        {
            pg.wangFilms = true;
            pg.B = pk.lookupScalar("corrugationBase", Dims::length);
            pg.h = pk.lookupScalar("corrugationHeight", Dims::length);
        }
        if (law == "Tsai")
        {
            //  Tsai et al. 2011 Eq 21: geometry S, B, h; no surface, no F_SE.
            pg.tsaiArea = true;
            pg.B = pk.lookupScalar("corrugationBase", Dims::length);
            pg.h = pk.lookupScalar("corrugationHeight", Dims::length);
        }
        else
        {
            const std::string surf = pk.lookupWordOrDefault("surface", "gauze");
            if (surf != "gauze" && surf != "sheetMetal")
                throw std::runtime_error(who + registryRefusal::message("packing surface",
                    surf, {"gauze", "sheetMetal"}, "Accepted"));
            pg.gauze = (surf == "gauze");
            if (!pg.gauze) pg.FSE = pk.lookupScalar("surfaceEnhancement");
        }
    }
    return b;
}

FilmHeat filmHeatCoefficients(scalar kG, scalar kL, scalar cG, scalar cL,
                              scalar cpV, scalar cpL, scalar lamG, scalar lamL,
                              scalar DG, scalar DL)
{
    const scalar rcpG = cG * 1000.0 * cpV, rcpL = cL * 1000.0 * cpL;   // J/(m3 K)
    FilmHeat f;
    f.hG = kG * rcpG * std::pow(lamG / rcpG / DG, 2.0 / 3.0);
    f.hL = kL * rcpL * std::sqrt(lamL / rcpL / DL);
    return f;
}

} // namespace packingRecord

} // namespace Choupo
