/* Copyright (C) 2026 Vítor Geraldes */
/*  SPDX-License-Identifier: GPL-3.0-or-later
    Part of Choupo (GPL-3.0-or-later); see NOTICE and AUTHORS.

    PitzerSet -- the Pitzer parameter-set loader, its write-once selection
    and refusals R-P1..R-P4 (low-T design D1, slice L1a).  See PitzerSet.H.
*/
#include "thermo/electrolyte/PitzerSet.H"
#include "thermo/electrolyte/SaltFromCatalogue.H"
#include "thermo/RecordResolver.H"

#include <algorithm>
#include <filesystem>
#include <iostream>
#include <map>
#include <memory>
#include <mutex>
#include <set>
#include <sstream>
#include <stdexcept>

namespace Choupo
{
namespace electrolyte
{

namespace fs = std::filesystem;

namespace
{

std::vector<std::string> splitStem(const std::string& stem)
{
    std::vector<std::string> out;
    std::string cur;
    for (char ch : stem)
    {
        if (ch == '-') { out.push_back(cur); cur.clear(); }
        else cur += ch;
    }
    out.push_back(cur);
    return out;
}

const char* const kMemberKinds[] = {"pairs", "theta", "psi", "lambda", "zeta"};

struct Selection
{
    std::mutex  m;
    std::string name;
    std::string reason;
    std::string who;
};
Selection& selection()
{
    static Selection s;
    return s;
}

//  `lnK { form <word>; coefficients ( ... ); }` as printed (D6): the form is
//  checked here, converted only by toner32ToAnalytic (SpeciationSolver.H).
void readPrintedLnK(const DictPtr& host, const std::string& where, PitzerSet::Solid& s)
{
    if (!host->found("lnK"))
        throw std::runtime_error("Pitzer set: " + where + " carries no `lnK { form ...;"
            " coefficients ( ... ); }` -- a solid of a set is its constant");
    const DictPtr k = host->subDict("lnK");
    s.form = k->lookupWord("form");
    s.coefficients = k->lookupList("coefficients");
    if (s.form != "toner2017eq32")
        throw std::runtime_error("Pitzer set: " + where + " `lnK { form " + s.form
            + "; }` is not a known printed form (legal: toner2017eq32)");
    if (s.coefficients.size() != 6)
        throw std::runtime_error("Pitzer set: " + where + " toner2017eq32 needs six"
            " coefficients a0..a5 as printed, found "
            + std::to_string(s.coefficients.size()));
    s.source = host->lookupWordOrDefault("source", "");
}

} // namespace

const PitzerSet::Solid* PitzerSet::solid(const std::string& phase) const
{
    auto it = solids.find(phase);
    if (it != solids.end()) return &it->second;
    for (const auto& [k, s] : solids)
        if (std::find(s.aliases.begin(), s.aliases.end(), phase) != s.aliases.end())
            return &s;
    return nullptr;
}

DictPtr PitzerSet::pair(const std::string& cation, const std::string& anion) const
{
    auto it = pairs_.find(cation + "," + anion);
    return it == pairs_.end() ? DictPtr() : it->second;
}

std::vector<std::pair<std::string, std::string>> PitzerSet::pairs() const
{
    std::vector<std::pair<std::string, std::string>> out;
    for (const auto& [k, d] : pairs_)
    {
        (void)d;
        const auto c = k.find(',');
        out.emplace_back(k.substr(0, c), k.substr(c + 1));
    }
    return out;
}

const PitzerSet::Term* PitzerSet::term(const std::string& kind,
                                       const std::string& stem) const
{
    auto it = terms_.find(kind + "/" + stem);
    return it == terms_.end() ? nullptr : &it->second;
}

void PitzerSet::checkIonsInPlay(const std::vector<std::string>& names,
                                const std::vector<double>& charges) const
{
    if (!closed) return;
    for (std::size_t i = 0; i < names.size() && i < charges.size(); ++i)
    {
        if (charges[i] == 0.0 || admitsIon(names[i])) continue;
        std::string members;
        for (const auto& s : ions_) members += " " + s;
        for (const auto& s : admits_) members += " " + s + "(trace)";
        throw std::runtime_error("Pitzer set " + name + " [R-P1]: the ion '" + names[i]
            + "' is in play, but the set is CLOSED (`closed yes;` in " + dir
            + "/set.dat) and neither holds it nor admits it.  A closed set owns the"
              " whole liquid: a tree record beside it is a hybrid of two fits.  Its"
              " ions:" + members + ".  Remove the species from the case, or add it"
              " to the set with its records (or to `admits` as a trace ion).");
    }
}

std::shared_ptr<const PitzerSet> PitzerSet::load(const std::string& setName,
                                                 const std::string& dirOverride)
{
    static std::mutex m;
    static std::map<std::string, std::shared_ptr<const PitzerSet>> memo;
    std::lock_guard<std::mutex> lock(m);
    const std::string memoKey = setName + "|" + dirOverride;
    {
        auto it = memo.find(memoKey);
        if (it != memo.end()) return it->second;
    }

    fs::path setDat;
    if (!dirOverride.empty())
        setDat = fs::path(dirOverride) / "set.dat";
    else
        setDat = records::resolveRecord("parameters/Pitzer/" + setName + "/set.dat");
    if (setName.empty() || setDat.empty() || !fs::exists(setDat))
        throw std::runtime_error("Pitzer set '" + setName + "' [R-P4]: no such set -- no"
            " set.dat in constant/parameters/Pitzer/" + setName + "/ (case) or"
            " data/standards/parameters/Pitzer/" + setName + "/.  A directory is a"
            " Pitzer set if and only if it holds set.dat; check the spelling of"
            " `set " + setName + ";`.");

    auto s = std::make_shared<PitzerSet>();
    s->dir = setDat.parent_path().string();
    const DictPtr& d = parsedOnce(setDat);
    const std::string where = s->dir + "/set.dat";
    if (d->lookupWordOrDefault("recordType", "") != "pitzerSet")
        throw std::runtime_error("Pitzer set " + setName + ": " + where
            + " is not `recordType pitzerSet;`");
    s->name = d->lookupWord("name");
    if (s->name != setName)
        throw std::runtime_error("Pitzer set " + setName + ": " + where + " names itself '"
            + s->name + "'; a set's `name` is its directory's name");
    s->convention = d->lookupWordOrDefault("convention", "");
    if (s->convention.empty())
        throw std::runtime_error("Pitzer set " + setName + ": " + where
            + " declares no `convention` (every member carries it; R-P2 reads it)");
    if (!d->found("closed"))
        throw std::runtime_error("Pitzer set " + setName + ": " + where
            + " declares no `closed yes|no;` -- whether the set owns the whole liquid"
              " is the set's statement, never a default");
    const std::string cl = d->lookupWord("closed");
    if (cl != "yes" && cl != "no")
        throw std::runtime_error("Pitzer set " + setName + ": `closed " + cl
            + ";` in " + where + " (legal: yes | no)");
    s->closed = (cl == "yes");
    if (d->found("admits"))
    {
        if (!s->closed)
            throw std::runtime_error("Pitzer set " + setName + ": `admits` in " + where
                + " of an OPEN set -- an open set reads the tree for every ion it"
                  " does not hold; `admits` belongs to a closed set");
        for (const auto& w : d->lookupWordList("admits")) s->admits_.insert(w);
    }
    if (!d->found("aPhi"))
        throw std::runtime_error("Pitzer set " + setName + ": " + where
            + " carries no `aPhi { value ...; }` -- a set's betas were fitted against"
              " its own Debye-Hueckel slope");
    {
        const DictPtr a = d->subDict("aPhi");
        s->aPhi25_ = a->lookupScalar("value");
        if (a->found("temperatureSeries"))
            for (const auto& t : a->lookupDictList("temperatureSeries"))
                s->aPhiSeries_.add(t->lookupWord("basis"), t->lookupScalar("coefficient"),
                                   t->found("T0"), t->found("T0") ? t->lookupScalar("T0") : 0.0,
                                   "Pitzer set " + setName + " aPhi temperatureSeries");
    }
    //  D4 (slice L1b): the set's network and whether it reports a pH.
    if (d->found("complexes"))
    {
        s->complexesDeclared = true;
        s->complexes = d->lookupWordList("complexes");
    }
    {
        const std::string rp = d->lookupWordOrDefault("reportsPH", "yes");
        if (rp != "yes" && rp != "no")
            throw std::runtime_error("Pitzer set " + setName + ": `reportsPH " + rp
                + ";` in " + where + " (legal: yes | no)");
        s->reportsPH = (rp == "yes");
    }
    if (d->found("ice"))
    {
        s->ice.name = "ice";
        readPrintedLnK(d->subDict("ice"), where + " ice", s->ice);
    }
    //  D3 (slice L1b): <set>/solids.dat, the set's solids by catalogue name.
    {
        const fs::path sf = fs::path(s->dir) / "solids.dat";
        if (fs::exists(sf))
        {
            const DictPtr& sd = parsedOnce(sf);
            const std::string sw = sf.string();
            if (sd->lookupWordOrDefault("recordType", "") != "pitzerSetSolids")
                throw std::runtime_error("Pitzer set " + setName + ": " + sw
                    + " is not `recordType pitzerSetSolids;`");
            const std::string conv = sd->lookupWordOrDefault("convention", "");
            if (conv != s->convention)
                throw std::runtime_error("Pitzer set " + setName + " [R-P2]: " + sw
                    + " carries `convention " + conv + ";`, not the set's `convention "
                    + s->convention + ";`");
            s->hasSolids = true;
            std::set<std::string> seen;
            const DictPtr sol = sd->subDict("solids");
            for (const auto& k : sol->keys())
            {
                PitzerSet::Solid x;
                x.name = k;
                const DictPtr e = sol->subDict(k);
                if (e->found("aliases")) x.aliases = e->lookupWordList("aliases");
                readPrintedLnK(e, sw + " solid " + k, x);
                std::vector<std::string> names = x.aliases;
                names.push_back(k);
                for (const auto& n : names)
                    if (!seen.insert(n).second)
                        throw std::runtime_error("Pitzer set " + setName + ": " + sw
                            + " names the solid '" + n + "' twice (as a key or an"
                              " alias) -- one solid, one constant");
                s->solids.emplace(k, std::move(x));
            }
        }
    }

    for (const char* kind : kMemberKinds)
    {
        const fs::path sub = fs::path(s->dir) / kind;
        if (!fs::is_directory(sub)) continue;
        std::vector<fs::path> files;
        for (const auto& e : fs::directory_iterator(sub))
            if (e.path().extension() == ".dat") files.push_back(e.path());
        std::sort(files.begin(), files.end());
        for (const auto& f : files)
        {
            const DictPtr& r = parsedOnce(f);
            const std::string conv = r->lookupWordOrDefault("convention", "");
            if (conv != s->convention)
                throw std::runtime_error("Pitzer set " + setName + " [R-P2]: the member "
                    + f.string() + (conv.empty() ? std::string(" carries no `convention`")
                                                 : " carries `convention " + conv + ";`")
                    + ", not the set's `convention " + s->convention + ";`.  A record"
                      " inside a set directory must say it belongs to the set's fit.");
            const std::string stem = f.stem().string();
            const auto parts = splitStem(stem);
            if (std::string(kind) == "pairs")
            {
                const DictPtr pr = r->subDict("pair");
                const std::string c = pr->lookupWord("cation"), a = pr->lookupWord("anion");
                s->pairs_[c + "," + a] = bridgePitzerPair(r);
                s->ions_.insert(c);
                s->ions_.insert(a);
                continue;
            }
            Term t;
            t.value = r->lookupScalar("value");
            if (r->found("temperatureSeries"))
                for (const auto& ts : r->lookupDictList("temperatureSeries"))
                    t.ts.add(ts->lookupWord("basis"), ts->lookupScalar("coefficient"),
                             ts->found("T0"), ts->found("T0") ? ts->lookupScalar("T0") : 0.0,
                             "Pitzer set " + setName + " " + kind + "/" + stem);
            s->terms_[std::string(kind) + "/" + stem] = std::move(t);
            const bool neutralFirst = (std::string(kind) == "lambda" || std::string(kind) == "zeta");
            for (std::size_t i = neutralFirst ? 1 : 0; i < parts.size(); ++i)
                s->ions_.insert(parts[i]);
        }
    }
    if (s->pairs_.empty())
        throw std::runtime_error("Pitzer set " + setName + ": " + s->dir
            + "/pairs/ holds no pair record -- a set without a binary is not a set");

    std::shared_ptr<const PitzerSet> out = s;
    memo.emplace(memoKey, out);
    return out;
}

std::shared_ptr<const PitzerSet> PitzerSet::select(const std::string& setName,
                                                   const std::string& reason,
                                                   const std::string& who)
{
    if (reason.empty())
        throw std::runtime_error(who + ": the Pitzer set " + setName + " is selected"
            " with no `reason`.  A Pitzer set replaces the tree's parameters and its"
            " A_phi for the whole run; say why, in the case: `activityModel { model"
            " pitzerHMW; set " + setName + "; reason \"...\"; }` (or the op's"
            " `activitySetReason \"...\";`).");
    auto s = load(setName);
    Selection& sel = selection();
    std::lock_guard<std::mutex> lock(sel.m);
    if (sel.name.empty())
    {
        sel.name = setName;  sel.reason = reason;  sel.who = who;
        std::cerr << "[pitzer-set] " << setName << " (" << (s->closed ? "closed" : "open")
                  << ", " << s->dir << ") selected by " << who << ": " << reason
                  << "; A_phi(298.15 K) = " << s->aPhi25() << " from the set\n";
        return s;
    }
    if (sel.name != setName)
        throw std::runtime_error(who + " [R-P3]: selects the Pitzer set " + setName
            + ", but this process already selected " + sel.name + " (" + sel.who
            + ").  One selection per process, written once: two sets in one run"
              " would price one liquid with two fits.");
    return s;
}

const std::string& PitzerSet::selected()
{
    return selection().name;
}

void PitzerSet::resetSelectionForTest()
{
    Selection& sel = selection();
    std::lock_guard<std::mutex> lock(sel.m);
    sel.name.clear();  sel.reason.clear();  sel.who.clear();
}

} // namespace electrolyte
} // namespace Choupo
