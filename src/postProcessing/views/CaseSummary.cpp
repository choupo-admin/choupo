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
Namespace
    Choupo::summary

Description
    See CaseSummary.H.
\*---------------------------------------------------------------------------*/

#include "postProcessing/views/CaseSummary.H"

#include "core/Units.H"
#include "postProcessing/views/HeadlineResolve.H"
#include "postProcessing/views/RunPublications.H"
#include "result/LawDecisions.H"
#include "result/ResultEmitter.H"

#include <unistd.h>

#include <algorithm>
#include <cctype>
#include <cmath>
#include <cstring>
#include <ctime>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <locale>
#include <map>
#include <set>
#include <sstream>
#include <stdexcept>

namespace Choupo {
namespace summary {

namespace {

[[noreturn]] void refuse(const std::string& where, const std::string& why)
{
    throw std::runtime_error("summary: " + where + ": " + why);
}

bool isWord(const std::string& s)
{
    if (s.empty()) return false;
    for (char c : s)
        if (!(std::isalnum(static_cast<unsigned char>(c)) || c == '_')) return false;
    return true;
}

std::string sanitize(std::string s)
{
    for (char& c : s)
        if (!(std::isalnum(static_cast<unsigned char>(c)) || c == '_')) c = '_';
    return s;
}

//  A candidate for the headline, before it is resolved.
struct Cand
{
    std::string name, label, origin;
    std::string source;      // the publication it points at ("stream:x", "unit:u", an op name)
    std::string refPrefix;   // "stream:x" / "unit:u" / "op:name"
    std::string key;
    std::string unit;        // the author's display unit ("" = the published one)
    //  a number that is not a publication (the boundary ledger): copied here
    bool        direct = false;
    double      directValue = 0.0;
    std::string directUnit, directRef;
    bool        fromCase = false;
};

struct Item
{
    Cand        c;
    bool        published = false;
    double      value = 0.0;
    std::string pubUnit, ref, reason;
    std::string displayUnit;
    double      displayValue = 0.0;
    std::string displayText;
};

std::string joinKeys(const views::Publication& p)
{
    std::string s;
    std::size_t n = 0;
    for (const auto& kv : p.diagnostics)
    {
        if (n++ == 30) { s += ", ..."; break; }
        s += (s.empty() ? "" : ", ") + kv.first;
    }
    return s.empty() ? std::string("(none)") : s;
}

//  The published number in the author's unit.  A change of SCALE only; two
//  words of different dimensions refuse.
void makeDisplay(Item& it, const std::string& where)
{
    std::string want = it.c.unit.empty() ? it.pubUnit : it.c.unit;
    it.displayUnit = want;
    it.displayValue = it.value;
    if (want == it.pubUnit) { it.displayText = formatDisplay(it.value, want); return; }
    const auto pu = units::lookupUnit(it.pubUnit);
    const auto wu = units::lookupUnit(want);
    if (!wu) refuse(where, "unit `" + want + "` is not a unit the catalogue knows");
    if (!pu || it.pubUnit.empty())
        refuse(where, "the original publishes no unit, so it cannot be shown in `" + want + "`");
    if (!(pu->dims == wu->dims))
        refuse(where, "`" + want + "` and the published `" + it.pubUnit + "` are different dimensions");
    const double si = pu->affine ? units::affineToK(it.value, it.pubUnit) : it.value * pu->factor;
    it.displayValue = units::fromSI(si, want);
    it.displayText = formatDisplay(it.displayValue, want);
}

Item resolve(const Cand& c, const std::map<std::string, const views::Publication*>& byName,
             bool refuseUnpublished, bool canRefuse)
{
    Item it; it.c = c;
    const std::string where = "headline `" + c.name + "`";
    if (c.direct)
    {
        it.published = true; it.value = c.directValue; it.pubUnit = c.directUnit; it.ref = c.directRef;
        makeDisplay(it, where);
        return it;
    }
    it.ref = c.refPrefix + "/" + c.key;
    std::string why;
    const auto b = byName.find(c.source);
    if (b == byName.end())
    {
        std::string have;
        for (const auto& kv : byName)
            if (kv.first.compare(0, c.source.find(':') == std::string::npos ? 0 : c.source.find(':') + 1,
                                 c.source, 0, c.source.find(':') == std::string::npos ? 0 : c.source.find(':') + 1) == 0)
                have += (have.empty() ? "" : ", ") + kv.first;
        why = c.refPrefix + " is not published by the run (published: " + have + ")";
    }
    else
    {
        const auto d = b->second->diagnostics.find(c.key);
        if (d == b->second->diagnostics.end())
            why = c.refPrefix + " does not publish `" + c.key + "`; it publishes: " + joinKeys(*b->second);
        else
        {
            it.published = true; it.value = d->second;
            const auto u = b->second->units.find(c.key);
            if (u != b->second->units.end()) it.pubUnit = u->second;
        }
    }
    if (!it.published)
    {
        if (refuseUnpublished && canRefuse) refuse(where, why);
        it.reason = why;
        return it;
    }
    makeDisplay(it, where);
    return it;
}

//  ---- the case's own block --------------------------------------------------

struct CaseBlock
{
    std::vector<Cand> items;
    std::string       sentence;
    bool              hasSentence = false;
};

CaseBlock readCaseBlock(const DictPtr& d, bool flowsheetRun)
{
    CaseBlock cb;
    if (!d || !d->found("summary")) return cb;
    const DictPtr s = d->subDict("summary");
    if (s->found("headline"))
    {
        const auto list = s->lookupDictList("headline");
        if (list.size() > 4)
            refuse("summary headline", "a case names at most 4 items (it names "
                   + std::to_string(list.size()) + "); the engine ranks the rest into `more`");
        std::set<std::string> seen;
        for (std::size_t k = 0; k < list.size(); ++k)
        {
            const auto& e = list[k];
            const std::string at = "summary headline[" + std::to_string(k) + "]";
            Cand c; c.fromCase = true; c.origin = "case";
            if (!e->found("name")) refuse(at, "declare `name <word>;`");
            c.name = e->lookupWord("name");
            if (!isWord(c.name)) refuse(at, "a name is a word (letters, digits, _)");
            if (!seen.insert(c.name).second) refuse(at, "name `" + c.name + "` declared twice");
            if (!e->found("key")) refuse(at, "declare `key <published key>;`");
            c.key = e->lookupWord("key");
            c.label = e->found("label") ? e->lookupWord("label") : c.name;
            c.unit = e->found("unit") ? e->lookupWord("unit") : "";
            const int nsrc = int(e->found("stream")) + int(e->found("unitOp")) + int(e->found("op"));
            if (nsrc != 1) refuse(at, "name exactly one source: `stream <name>;`, `unitOp <name>;` or `op <name>;`");
            if (e->found("stream"))
            {
                if (!flowsheetRun) refuse(at, "`stream` belongs to a flowsheet case; a props case points at `op <name>;`");
                c.refPrefix = "stream:" + e->lookupWord("stream"); c.source = c.refPrefix;
            }
            else if (e->found("unitOp"))
            {
                if (!flowsheetRun) refuse(at, "`unitOp` belongs to a flowsheet case; a props case points at `op <name>;`");
                c.refPrefix = "unit:" + e->lookupWord("unitOp"); c.source = c.refPrefix;
            }
            else
            {
                if (flowsheetRun) refuse(at, "`op` belongs to a props case; a flowsheet case points at `stream` or `unitOp`");
                c.source = e->lookupWord("op"); c.refPrefix = "op:" + c.source;
            }
            cb.items.push_back(std::move(c));
        }
    }
    if (s->found("sentence")) { cb.sentence = s->lookupWord("sentence"); cb.hasSentence = true; }
    if (s->found("profile")) (void) s->subDict("profile");   // read by S2b/S5
    return cb;
}

//  ---- JSON ------------------------------------------------------------------

std::string jnum(double v) { return std::isfinite(v) ? jsonNumber(v) : std::string("null"); }

std::string itemJson(const Item& it, std::size_t rank)
{
    std::ostringstream o;
    o << "{ \"name\": " << jsonEscape(it.c.name) << ", \"label\": " << jsonEscape(it.c.label)
      << ", \"ref\": " << jsonEscape(it.ref) << ", \"origin\": " << jsonEscape(it.c.origin)
      << ", \"rank\": " << rank;
    if (it.published)
        o << ", \"value\": " << jnum(it.value) << ", \"unit\": " << jsonEscape(it.pubUnit)
          << ", \"display\": { \"unit\": " << jsonEscape(it.displayUnit)
          << ", \"value\": " << jnum(it.displayValue)
          << ", \"text\": " << jsonEscape(it.displayText) << " }"
          << ", \"state\": \"published\", \"reason\": \"\" }";
    else
        o << ", \"state\": \"NOT_PUBLISHED\", \"reason\": " << jsonEscape(it.reason) << " }";
    return o.str();
}

struct SentenceOut { std::string text; std::string partsJson; };

SentenceOut makeSentence(const std::string& tmpl, const std::vector<Item>& all)
{
    SentenceOut out;
    std::string cur;
    std::ostringstream parts;
    bool firstPart = true;
    auto flushText = [&]() {
        if (cur.empty()) return;
        parts << (firstPart ? "" : ", ") << "{ \"text\": " << jsonEscape(cur) << " }";
        firstPart = false; out.text += cur; cur.clear();
    };
    for (std::size_t i = 0; i < tmpl.size(); ++i)
    {
        if (tmpl[i] != '{') { cur += tmpl[i]; continue; }
        const auto close = tmpl.find('}', i);
        if (close == std::string::npos) refuse("summary sentence", "`{` without its `}`");
        const std::string nm = tmpl.substr(i + 1, close - i - 1);
        const Item* hit = nullptr;
        for (const auto& it : all) if (it.c.name == nm) { hit = &it; break; }
        if (!hit)
        {
            std::string have;
            for (const auto& it : all) have += (have.empty() ? "" : ", ") + it.c.name;
            refuse("summary sentence", "slot {" + nm + "} names no item; the items are: " + have);
        }
        flushText();
        parts << (firstPart ? "" : ", ") << "{ \"item\": " << jsonEscape(nm) << " }";
        firstPart = false;
        out.text += hit->published ? hit->displayText : std::string("not published");
        i = close;
    }
    flushText();
    out.partsJson = "[" + parts.str() + "]";
    return out;
}

//  ---- flags -----------------------------------------------------------------

struct FlagRow { int rank; std::string level, text, ref; };

std::string flagsJson(std::vector<FlagRow> f)
{
    std::stable_sort(f.begin(), f.end(), [](const FlagRow& a, const FlagRow& b) { return a.rank < b.rank; });
    std::ostringstream o;
    o << "[";
    for (std::size_t i = 0; i < f.size(); ++i)
        o << (i ? ",\n    " : "\n    ") << "{ \"level\": " << jsonEscape(f[i].level)
          << ", \"text\": " << jsonEscape(f[i].text) << ", \"ref\": " << jsonEscape(f[i].ref) << " }";
    o << (f.empty() ? "" : "\n  ") << "]";
    return o.str();
}

//  Law decisions -> flags (bad news first); advisories folded by category.
void lawFlags(std::vector<FlagRow>& f)
{
    for (const auto& kv : reporting::lawDecisions())
    {
        const auto& d = kv.second;
        if (d.verdict.find("VIOLATES") != std::string::npos)
            f.push_back({ 1, "violates", d.law + " " + d.verdict + ": " + d.detail, d.ref });
        else if (d.nViolates > 0)
            f.push_back({ 2, "band", d.law + ": boundary holds, " + std::to_string(d.nViolates)
                          + " unit(s) outside their own band", d.ref });
        else if (d.verdict.find("NOT_JUDGED") != std::string::npos || d.verdict.find("PARTIAL") != std::string::npos)
            f.push_back({ 5, "notJudged", d.law + " " + d.verdict
                          + (d.reason.empty() ? "" : " (" + d.reason + ")"), d.ref });
    }
}

void advisoryFlags(std::vector<FlagRow>& f, const std::vector<Advisory>& adv)
{
    std::map<std::string, std::pair<std::size_t, std::string>> g;   // category/severity -> n, first message
    for (const auto& a : adv)
    {
        auto& e = g[a.category + "/" + a.severity];
        if (e.first++ == 0) e.second = a.message;
    }
    for (const auto& kv : g)
        f.push_back({ kv.first.find("/warning") != std::string::npos ? 3 : 4, "advisory",
                      std::to_string(kv.second.first) + " " + kv.first + " advisor"
                      + (kv.second.first == 1 ? "y" : "ies") + "; first: " + kv.second.second, "advisories" });
}

std::string verdictsWithConverged(bool converged, const std::string& failure)
{
    std::string inner = reporting::lawVerdictsJson();      // "[...]"
    std::string body = inner.size() > 2 ? inner.substr(1, inner.size() - 2) : std::string();
    if (converged) return "[" + body + "]";
    std::string c = "{\"law\":\"converged\",\"verdict\":\"VIOLATES\",\"severity\":\"GROSS\",\"value\":\"\","
                    "\"band\":\"\",\"scope\":\"run\",\"reason\":\"\",\"detail\":" + jsonEscape(failure.empty()
                    ? std::string("the run did not converge") : failure) + ",\"ref\":\"converged\",\"binary\":\"\"}";
    return "[" + c + (body.empty() ? "" : ",") + body + "]";
}

//  ---- assembly ----------------------------------------------------------------

std::string assemble(const std::string& runId, const std::string& kind, const std::string& driver,
                     const std::string& description, bool converged, const std::string& failure,
                     const CaseBlock& cb, std::vector<Item> items, const std::string& verdicts,
                     std::vector<FlagRow> flags, const std::string& fixedSentence,
                     std::string* logOut)
{
    std::vector<Item> head, more;
    std::set<std::string> names;
    for (auto& it : items)
    {
        //  a unique, word-shaped name per item
        std::string n = it.c.name; int k = 2;
        while (!names.insert(n).second) n = it.c.name + "_" + std::to_string(k++);
        it.c.name = n;
        (head.size() < 4 ? head : more).push_back(it);
    }
    std::vector<Item> all = head; all.insert(all.end(), more.begin(), more.end());
    SentenceOut sen;
    if (!fixedSentence.empty())
    {
        sen.text = fixedSentence;
        sen.partsJson = "[{ \"text\": " + jsonEscape(fixedSentence) + " }]";
    }
    else if (cb.hasSentence)
    {
        checkSentence(cb.sentence, "summary sentence");
        sen = makeSentence(cb.sentence, all);
    }
    else
    {
        //  the default sentence: the headline items, each in its slot
        std::string t;
        for (std::size_t i = 0; i < head.size(); ++i)
            t += (i ? "; " : "") + head[i].c.label + " {" + head[i].c.name + "}";
        sen = makeSentence(head.empty() ? std::string() : t + ".", all);
        if (head.empty()) { sen.text = converged ? "Nothing published to headline." : "The run did not converge."; sen.partsJson = "[{ \"text\": " + jsonEscape(sen.text) + " }]"; }
    }
    if (logOut)
    {
        std::ostringstream l;
        l << "[summary] run " << runId << "  (" << kind << ", " << driver << ")\n  " << sen.text << "\n";
        for (const auto& it : all)
            l << "    " << it.c.name << " = " << (it.published ? it.displayText : "not published (" + it.reason + ")")
              << "   <- " << it.ref << "\n";
        for (const auto& f : flags) l << "  [" << f.level << "] " << f.text << "\n";
        *logOut = l.str();
    }
    std::ostringstream o;
    o << "{\n  \"runId\": " << jsonEscape(runId) << ",\n  \"kind\": " << jsonEscape(kind)
      << ",\n  \"driver\": " << jsonEscape(driver) << ",\n  \"description\": " << jsonEscape(description)
      << ",\n  \"converged\": " << (converged ? "true" : "false");
    if (!failure.empty()) o << ",\n  \"failure\": " << jsonEscape(failure);
    o << ",\n  \"sentence\": { \"text\": " << jsonEscape(sen.text) << ", \"parts\": " << sen.partsJson << " }";
    auto arr = [&](const char* key, const std::vector<Item>& v, std::size_t base) {
        o << ",\n  \"" << key << "\": [";
        for (std::size_t i = 0; i < v.size(); ++i)
            o << (i ? ",\n    " : "\n    ") << itemJson(v[i], base + i + 1);
        o << (v.empty() ? "" : "\n  ") << "]";
    };
    arr("headline", head, 0);
    arr("more", more, head.size());
    o << ",\n  \"verdicts\": " << verdicts;
    o << ",\n  \"flags\": " << flagsJson(std::move(flags));
    o << "\n}";
    return o.str();
}

void addUnique(std::vector<Cand>& v, const Cand& c)
{
    for (const auto& e : v)
        if (!c.direct && !e.direct && e.source == c.source && e.key == c.key) return;
        else if (c.direct && e.direct && e.directRef == c.directRef) return;
    v.push_back(c);
}

} // namespace

//  ---- public ----------------------------------------------------------------

std::string newRunId()
{
    const std::time_t t = std::time(nullptr);
    char b[32];
    std::strftime(b, sizeof b, "%Y%m%dT%H%M%SZ", std::gmtime(&t));
    return std::string(b) + "-" + std::to_string(static_cast<long>(::getpid()));
}

std::string formatDisplay(double v, const std::string& unit)
{
    if (!std::isfinite(v)) return "not a number";
    std::ostringstream o;
    o.imbue(std::locale::classic());
    const double a = std::fabs(v);
    const int sig = 4;
    if (a == 0.0) o << "0";
    else if (a < 1.0e-3 || a >= 1.0e6)
        o << std::scientific << std::setprecision(sig - 1) << v;
    else
    {
        int dec = sig - 1 - static_cast<int>(std::floor(std::log10(a)));
        //  a purity just under its ceiling keeps two figures of what is missing
        //  (99.9993 wt% is not "100"): the distance to the ceiling sets the decimals.
        const bool pct = unit == "%" || unit == "wt%" || unit == "mol%" || unit == "percent";
        const double ceiling = pct ? 100.0 : (unit == "-" || unit.empty() ? 1.0 : 0.0);
        if (ceiling > 0.0 && a < ceiling && a >= 0.99 * ceiling)
            dec = std::max(dec, 1 - static_cast<int>(std::floor(std::log10(ceiling - a))));
        dec = std::max(0, std::min(dec, 9));
        o << std::fixed << std::setprecision(dec) << v;
    }
    const std::string s = o.str();
    //  "MW_power" is a unit WORD that disambiguates from MPa (Units.cpp); a person reads "MW"
    const std::string shown = unit == "MW_power" ? std::string("MW") : unit;
    return unit.empty() || unit == "-" ? s : s + " " + shown;
}

void checkSentence(const std::string& text, const std::string& where)
{
    //  the text outside the {slots}, token by token
    std::string out;
    for (std::size_t i = 0; i < text.size(); ++i)
    {
        if (text[i] == '{')
        {
            const auto c = text.find('}', i);
            if (c == std::string::npos) refuse(where, "`{` without its `}`");
            out += ' '; i = c; continue;
        }
        out += text[i];
    }
    std::istringstream is(out);
    std::string tok;
    auto isNumber = [](const std::string& s) {
        std::size_t i = 0;
        if (i < s.size() && (s[i] == '+' || s[i] == '-')) ++i;
        std::size_t d = 0;
        while (i < s.size() && std::isdigit(static_cast<unsigned char>(s[i]))) { ++i; ++d; }
        if (i < s.size() && s[i] == '.')
        {
            ++i;
            while (i < s.size() && std::isdigit(static_cast<unsigned char>(s[i]))) { ++i; ++d; }
        }
        if (d == 0) return false;
        if (i < s.size() && (s[i] == 'e' || s[i] == 'E'))
        {
            ++i;
            if (i < s.size() && (s[i] == '+' || s[i] == '-')) ++i;
            std::size_t e = 0;
            while (i < s.size() && std::isdigit(static_cast<unsigned char>(s[i]))) { ++i; ++e; }
            if (e == 0) return false;
        }
        return i == s.size();
    };
    while (is >> tok)
    {
        std::size_t b = 0, e = tok.size();
        while (b < e && std::strchr("([\"'", tok[b])) ++b;
        while (e > b && std::strchr(")]\"',;:!?.%", tok[e - 1])) --e;
        const std::string core = tok.substr(b, e - b);
        if (!core.empty() && isNumber(core))
            refuse(where, "the number `" + core + "` stands outside a slot.  A number in a sentence is a "
                   "published item ({name}), never typed: point at the original in `headline` and write its "
                   "slot (names such as CO2, H2, C4 and 1-butene are fine)");
    }
}

std::string writeFile(const std::string& dir, const std::string& json)
{
    namespace fs = std::filesystem;
    const fs::path p = fs::path(dir) / "reports" / "summary";
    std::error_code ec;
    fs::create_directories(p, ec);
    const fs::path f = p / "summary.json";
    std::ofstream(f) << json << "\n";
    return f.string();
}

std::string buildSteady(const SteadyInput& in)
{
    const SimulationResult& r = in.result;
    const auto pubs = views::publicationsOfRun(r);
    std::map<std::string, const views::Publication*> byName;
    for (const auto& p : pubs) byName[p.name] = &p;
    const std::string kind = r.topology.size() > 1 ? "plant" : (r.profiles.empty() ? "unit" : "profileUnit");

    CaseBlock cb = readCaseBlock(in.postDict, true);
    std::vector<Flag> none;
    std::vector<FlagRow> flags;
    if (!in.failure.empty()) flags.push_back({ 0, "refusal", in.failure, "failure" });
    for (const auto& kv : r.sizingRefusals) flags.push_back({ 0, "refusal", kv.first + ": " + kv.second, "sizing" });
    lawFlags(flags);
    advisoryFlags(flags, r.advisories);

    if (in.verdictsOnly)
    {
        return assemble(in.runId, kind, in.driver, in.description, r.converged, in.failure, CaseBlock(), {},
                        verdictsWithConverged(r.converged, in.failure), flags, in.verdictsOnlyReason, in.logOut);
    }

    std::vector<Cand> cands;
    for (const auto& c : cb.items) addUnique(cands, c);

    if (r.converged)
    {
        //  products: outputs nothing consumes, not supplies, not a utility circuit, not an alias
        std::set<std::string> consumed, supplied;
        for (const auto& fu : r.topology)
        {
            for (const auto& s : fu.ins) consumed.insert(s);
            for (const auto& s : fu.supplies) supplied.insert(s);
        }
        std::vector<std::string> products;
        std::set<std::string> seenP;
        for (const auto& fu : r.topology)
            for (const auto& s : fu.outs)
                if (!consumed.count(s) && !supplied.count(s) && !r.utilityCircuitOf.count(s)
                    && !r.boundaryAliases.count(s) && r.streams.count(s) && seenP.insert(s).second)
                    products.push_back(s);
        std::set<std::string> productSet(products.begin(), products.end());

        //  (2) the units' own headlines: units that produce a product, at most 2 each
        std::vector<Cand> spill;
        std::map<std::string, std::size_t> perUnit;
        for (const auto& h : r.headlines)
        {
            if (!h.published) continue;
            const auto fu = std::find_if(r.topology.begin(), r.topology.end(),
                                         [&](const FlatUnit& u) { return u.name == h.unit; });
            bool makesProduct = false;
            if (fu != r.topology.end())
                for (const auto& s : fu->outs) if (productSet.count(s)) makesProduct = true;
            Cand c; c.origin = "unit:" + h.unit; c.label = h.unit + " " + h.label;
            c.source = h.source;
            c.refPrefix = h.source; c.key = h.key;
            c.name = sanitize(h.unit + "_" + h.key);
            if (makesProduct && perUnit[h.unit]++ < 2) addUnique(cands, c);
            else spill.push_back(c);
        }
        //  (3) rule 1: each product's mass flow, then its dominant mass fraction
        for (const auto& s : products)
        {
            const auto p = byName.find("stream:" + s);
            if (p == byName.end()) continue;
            Cand c; c.origin = "rule:1"; c.source = "stream:" + s; c.refPrefix = c.source;
            c.key = "F_mass"; c.name = sanitize(s + "_F_mass"); c.label = s + " mass flow"; c.unit = "t/h";
            if (p->second->diagnostics.count("F_mass")) addUnique(cands, c);
            std::string best; double bw = -1.0;
            for (const auto& kv : p->second->diagnostics)
                if (kv.first.compare(0, 2, "w_") == 0 && kv.second > bw) { bw = kv.second; best = kv.first; }
            if (!best.empty())
            {
                Cand d = c; d.key = best; d.name = sanitize(s + "_" + best);
                d.label = best.substr(2) + " in " + s; d.unit = "wt%";
                addUnique(cands, d);
            }
        }
        //  (4) rule 2: the boundary heat and work
        if (r.globalEnergyBoundary.present && !r.globalEnergyBoundary.noBoundary)
        {
            Cand q; q.origin = "rule:2"; q.direct = true; q.directUnit = "kW";
            q.name = "Q_boundary"; q.label = "boundary heat (+ added to the process)";
            q.directValue = r.globalEnergyBoundary.Q_heat_kW; q.directRef = "globalEnergyBoundary/Q_heat_kW"; 
            addUnique(cands, q);
            Cand w = q; w.name = "W_boundary"; w.label = "boundary shaft work (+ added to the process)";
            w.directValue = r.globalEnergyBoundary.W_shaft_kW; w.directRef = "globalEnergyBoundary/W_shaft_kW";
            addUnique(cands, w);
        }
        for (const auto& c : spill) addUnique(cands, c);
    }

    std::vector<Item> items;
    for (const auto& c : cands)
        items.push_back(resolve(c, byName, in.refuseUnpublished, c.fromCase));
    return assemble(in.runId, kind, in.driver, in.description, r.converged, in.failure, cb,
                    std::move(items), verdictsWithConverged(r.converged, in.failure), flags, "", in.logOut);
}

std::string buildProps(const PropsInput& in)
{
    std::map<std::string, const views::Publication*> byName;
    for (const auto& p : in.publications) byName[p.name] = &p;
    CaseBlock cb = readCaseBlock(in.propsDict, false);
    std::vector<Cand> cands;
    for (const auto& c : cb.items) addUnique(cands, c);
    //  each operation's FIRST item before any operation's second
    for (std::size_t rank = 0;; ++rank)
    {
        bool any = false;
        for (const auto& oh : in.headlines)
            if (rank < oh.second.size())
            {
                any = true;
                const auto p = byName.find(oh.first);
                Cand c; c.origin = "op:" + oh.first; c.source = oh.first; c.refPrefix = "op:" + oh.first;
                c.key = oh.second[rank]; c.name = sanitize(oh.first + "_" + c.key);
                c.label = oh.first + " " + (p != byName.end() && p->second->labels.count(c.key)
                                            ? p->second->labels.at(c.key) : c.key);
                addUnique(cands, c);
            }
        if (!any) break;
    }
    std::vector<Item> items;
    for (const auto& c : cands)
        items.push_back(resolve(c, byName, in.refuseUnpublished, c.fromCase));
    std::vector<FlagRow> flags;
    if (!in.failure.empty()) flags.push_back({ 0, "refusal", in.failure, "failure" });
    lawFlags(flags);
    advisoryFlags(flags, AdvisoryLog::instance().entries());
    return assemble(in.runId, "props", in.variant.empty() ? "direct" : "variant:" + in.variant,
                    in.description, in.converged, in.failure, cb, std::move(items),
                    verdictsWithConverged(in.converged, in.failure), flags, "", in.logOut);
}

} // namespace summary
} // namespace Choupo
