/* Copyright (C) 2026 Vítor Geraldes */
/*  SPDX-License-Identifier: GPL-3.0-or-later
    Part of Choupo (GPL-3.0-or-later); see NOTICE and AUTHORS.

    PredictedTier -- what EVERY predicted value read from the catalogue says,
    in one home.  A predicted record is the lowest tier of its lookup: it is
    read only when no measured or fitted record exists at any level, and a
    record of those kinds, when one arrives, wins by construction.

    Members today: the UNIQUAC predicted-pairs table (thermo/PredictedPairs.H).
    A later kind of predicted record (a pure component built from structure,
    a model evaluated in the engine) joins by producing the same three things
    and calling announce(): its table's `provenance {}` block (origin
    predicted, method, methodVersion, source, doi, licence, reviewStatus),
    its error figures as `<quantity>Error { median; p90; unit; systems;
    basis; graded; }` blocks, and its window.  The run then prints the same
    `[predicted]` block, the same advisory and the same provenance fields,
    whatever the kind.
*/
#pragma once

#include "core/Advisory.H"
#include "core/Dictionary.H"
#include "thermo/RecordResolver.H"

#include <filesystem>
#include <iostream>
#include <memory>
#include <sstream>
#include <string>
#include <vector>

namespace Choupo {
namespace predictedtier {

//  One error-figure block, as a phrase: "bubble pressure 6 % (90th
//  percentile 20.29 %), graded on its family (8 measured systems)".
inline std::string describeError(const DictPtr& e, const std::string& what)
{
    if (!e) return "";
    std::ostringstream o;
    const std::string unit = e->lookupWordOrDefault("unit", "");
    const std::string u = unit == "percent" ? "%" : unit;
    o << what << " " << e->lookupScalarOrDefault("median", 0.0) << " " << u;
    if (e->found("p90"))
        o << " (90th percentile " << e->lookupScalar("p90") << " " << u << ")";
    o << ", graded on its " << e->lookupWordOrDefault("basis", "family");
    if (e->found("systems"))
        o << " (" << static_cast<long>(e->lookupScalar("systems"))
          << " measured systems)";
    const std::string graded = e->lookupWordOrDefault("graded", "");
    if (!graded.empty() && graded != "storedForm" && graded != "storedUNIQUAC")
        o << ", the figure of " << graded
          << " itself (too few systems to grade the stored form)";
    return o.str();
}

//  The per-value provenance a predicted value carries into the run's audit:
//  the table's own fields, origin forced to `predicted`, and the window.
inline DictPtr auditProvenance(const DictPtr& tableProv,
                               const std::string& validityBlock)
{
    auto prov = std::make_shared<Dictionary>("provenance");
    prov->insert("origin", std::string("predicted"));
    for (const char* k : { "method", "methodVersion", "source", "doi",
                           "licence", "reviewStatus" })
        if (tableProv && tableProv->found(k))
            prov->insert(k, tableProv->entryValue(k));
    if (!validityBlock.empty())
        prov->insert("validity", Dictionary::fromString(validityBlock,
                                                         "predicted tier"));
    return prov;
}

struct Notice
{
    std::string kind;        // "UNIQUAC pair", later e.g. "component"
    std::string subject;     // "ethylAcetate-water"
    std::string file;        // the table as the run prints it
    DictPtr     provenance;  // the table's provenance {} block
    std::string group;       // the error figures' group ("family esterCarbonate-water")
    std::vector<std::string> errors;   // describeError() phrases
    std::string standing;    // how this kind did in tests, a plain sentence
    std::string window;      // "280-428.15 K"
    std::string refuse;      // how a case refuses this kind
    DictPtr     figures;     // the group's block holding the ruler-unit errors
};

//  THE RULER (data/standards/conventions/PredictionRuler-v1.dat, its one
//  home): read once per process.  Null when absent (a strictly sealed case
//  that does not carry it): every predicted value is then flagged unknown.
inline DictPtr ruler()
{
    static bool read = false;
    static DictPtr r;
    if (!read)
    {
        read = true;
        const auto f = records::resolveRecord("conventions/PredictionRuler-v1.dat");
        if (!f.empty() && std::filesystem::exists(f))
            r = Dictionary::fromFile(f.string());
    }
    return r;
}

//  The ruler as a run prints it, from its record: "mean <= 2 K and 15 %, max
//  <= 4 K and 30 %".
inline std::string rulerText()
{
    const DictPtr r = ruler();
    if (!r) return "not available";
    auto get = [&](const char* q, const char* k) {
        std::ostringstream o;
        if (r->found(q) && r->subDict(q)->found(k)) o << r->subDict(q)->lookupScalar(k);
        else o << "?";
        return o.str();
    };
    std::string s = "mean <= " + get("bubbleTemperature", "mean") + " K and " + get("massFraction", "mean")
         + " %, max <= " + get("bubbleTemperature", "max") + " K and " + get("massFraction", "max") + " %";
    if (r->found("traceMassFraction"))
        s += "; below " + get("traceMassFraction", "below") + " in mass fraction "
           + get("traceMassFraction", "mean") + " % and " + get("traceMassFraction", "max") + " %";
    return s;
}

//  A group's errors in the ruler's units, as a run prints them.
inline std::string rulerFigures(const DictPtr& figures)
{
    std::string s;
    for (const auto& [blk, label] : { std::pair<const char*, const char*>{ "bubbleTemperatureError", "bubble temperature" },
                                      std::pair<const char*, const char*>{ "massFractionError", "mass fraction" } })
    {
        std::ostringstream o;
        if (figures && figures->found(blk))
        {
            const DictPtr e = figures->subDict(blk);
            const std::string u = e->lookupWordOrDefault("unit", "") == "percent" ? "%" : e->lookupWordOrDefault("unit", "");
            o << label << " mean " << e->lookupScalarOrDefault("mean", 0.0) << " " << u
              << ", max " << e->lookupScalarOrDefault("max", 0.0) << " " << u;
            if (e->found("systems"))
                o << " (" << static_cast<long>(e->lookupScalar("systems")) << " systems)";
        }
        else
            o << label << " unknown";
        s += (s.empty() ? "" : "; ") + o.str();
    }
    return s;
}

//  The ruler's findings for one group's figures: empty when every quantity
//  the ruler names is known and within it; otherwise one phrase per
//  quantity that exceeds it or is unknown.  The figures' blocks share the
//  ruler's names: `bubbleTemperatureError` against `bubbleTemperature`,
//  `massFractionError` against `massFraction`, each `{ mean; max; }`.
inline std::vector<std::string> rulerFindings(const DictPtr& figures)
{
    std::vector<std::string> out;
    const DictPtr r = ruler();
    if (!r) { out.push_back("the ruler record is not available"); return out; }
    struct Q { const char* rule; const char* fig; const char* label; const char* unit; bool required; };
    for (const Q q : { Q{ "bubbleTemperature", "bubbleTemperatureError", "bubble temperature", "K", true },
                       Q{ "massFraction", "massFractionError", "mass fraction", "%", true },
                       Q{ "traceMassFraction", "traceMassFractionError", "trace mass fraction", "%", false } })
    {
        if (!r->found(q.rule)) continue;
        const DictPtr lim = r->subDict(q.rule);
        if (!figures || !figures->found(q.fig))
        {
            //  The trace band judges only a member that states trace
            //  figures; its absence is not an unknown (the record says why).
            if (!q.required) continue;
            out.push_back(std::string(q.label) + " error unknown");
            continue;
        }
        const DictPtr e = figures->subDict(q.fig);
        for (const char* k : { "mean", "max" })
        {
            if (!lim->found(k)) continue;
            const double L = lim->lookupScalar(k);
            if (!e->found(k)) { out.push_back(std::string(q.label) + " " + k + " unknown"); continue; }
            const double v = e->lookupScalar(k);
            if (v > L)
            {
                std::ostringstream o;
                o << q.label << " " << k << " " << v << " " << q.unit << " > " << L << " " << q.unit;
                out.push_back(o.str());
            }
        }
    }
    return out;
}

//  A verdict word of a predicted table, as the sentence a run prints.
inline std::string standingSentence(const std::string& verdict)
{
    if (verdict == "better")
        return "for this family the prediction beat the ideal solution and group contribution (UNIFAC)";
    if (verdict == "noBetterThanUNIFAC")
        return "for this family the prediction was NO better than group contribution (UNIFAC)";
    if (verdict == "noBetterThanIdeal")
        return "for this family the prediction was NO better than an ideal mixture";
    if (verdict == "untested")
        return "NOT tested: no measured system of this kind";
    return verdict;
}

//  THE words of the predicted tier: once per subject per run, on stdout and
//  as a provenance warning that rides the result.
inline void announce(const Notice& n)
{
    auto field = [&](const char* k) {
        return n.provenance ? n.provenance->lookupWordOrDefault(k, "") : std::string();
    };
    std::string errs;
    for (const auto& e : n.errors)
        if (!e.empty()) errs += (errs.empty() ? "" : "; ") + e;
    const std::string locus = n.kind + " " + n.subject;
    //  Always announced as a prediction (info); a WARNING besides when the
    //  group's error exceeds the ruler or is unknown.
    const std::vector<std::string> beyond = rulerFindings(n.figures);
    std::string why;
    for (const auto& b : beyond) why += (why.empty() ? "" : "; ") + b;
    const std::string rulerName = ruler() ? ruler()->lookupWordOrDefault("name", "") : std::string("the ruler");
    if (!AdvisoryLog::instance().add("provenance", "info", locus,
            "PREDICTED, not measured or fitted (" + n.file + ", " + n.group
            + "): " + (n.standing.empty() ? "" : n.standing + "; ")
            + "typical error " + (errs.empty() ? std::string("not graded") : errs)
            + "; window " + n.window
            + "; a measured or fitted record, when one arrives, wins"))
        return;
    if (!beyond.empty())
        AdvisoryLog::instance().add("provenance", "warning", locus + " (ruler)",
            "prediction not shown to be within " + rulerName + ": " + why);
    std::cout << "  [predicted] " << locus << ": NO measured or fitted record"
                 " exists, so this is a PREDICTION, read from " << n.file << ".\n"
              << "      method: " << field("method") << "\n"
              << "      source: " << field("source") << "\n"
              << (n.standing.empty() ? std::string()
                  : "      in tests: " + n.standing + ".\n")
              << "      typical error (" << n.group << "): "
              << (errs.empty() ? std::string("not graded (no measured system)") : errs)
              << ".  Optimistic: the model was very probably trained on the"
                 " data that graded it.\n"
              << "      in the ruler's units (" << rulerName << ": " << rulerText()
              << "): " << rulerFigures(n.figures) << ".\n"
              << (beyond.empty()
                  ? "      within " + rulerName + " for its group.\n"
                  : "      WARNING: not shown to be within " + rulerName + ": " + why + ".\n")
              << "      window: " << n.window
              << " (a use outside it is announced).\n"
              << "      A measured or fitted record, when one arrives, wins."
              << (n.refuse.empty() ? "" : "  To refuse: " + n.refuse + ".")
              << "\n";
}

}} // namespace Choupo::predictedtier
