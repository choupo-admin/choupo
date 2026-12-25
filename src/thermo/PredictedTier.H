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

#include <algorithm>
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
    std::string tune;        // where a case puts its own record to tune it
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

//  How a group's figures stand against the ruler.  The figure blocks a
//  member states and the ruler quantity each is held to (a later member adds
//  its own line here: heats, liquid density, osmotic coefficient ...).
struct RulerJudgement
{
    std::string level;      // green | yellow | red | notVerified
    std::string detail;     // "bubble temperature mean 0.97 K, p90 3.1 K (72 systems) against 2 K"
};

inline RulerJudgement judgeAgainstRuler(const DictPtr& figures)
{
    struct Q { const char* fig; const char* rule; const char* key; const char* label; const char* unit; };
    static const Q qs[] = {
        { "bubbleTemperatureError", "temperature", "tolerance", "bubble temperature", "K" },
        { "massFractionError",      "composition", "relative",  "mass fraction",      "%" },
    };
    RulerJudgement j{ "notVerified", "" };
    const DictPtr r = ruler();
    if (!r) { j.detail = "the ruler record is not available"; return j; }
    const DictPtr jd = r->found("judgement") ? r->subDict("judgement") : DictPtr{};
    const double kMean = jd ? jd->lookupScalarOrDefault("mean", 1.0) : 1.0;
    const double kP90  = jd ? jd->lookupScalarOrDefault("p90", 2.0) : 2.0;
    const double kRed  = jd ? jd->lookupScalarOrDefault("red", 2.0) : 2.0;
    double worst = -1.0;
    for (const Q& q : qs)
    {
        if (!figures || !figures->found(q.fig) || !r->found(q.rule)) continue;
        const DictPtr e = figures->subDict(q.fig);
        const double R = r->subDict(q.rule)->lookupScalarOrDefault(q.key, 0.0);
        if (!(R > 0.0) || !e->found("mean")) continue;
        const double m = e->lookupScalar("mean");
        double ratio = m / (kMean * R);
        std::ostringstream o;
        o << q.label << " mean " << m << " " << q.unit;
        if (e->found("p90"))
        {
            const double p = e->lookupScalar("p90");
            ratio = std::max(ratio, p / (kP90 * R));
            o << ", 90th percentile " << p << " " << q.unit;
        }
        if (e->found("systems"))
            o << " (" << static_cast<long>(e->lookupScalar("systems")) << " systems)";
        o << " against " << R << " " << q.unit;
        j.detail += (j.detail.empty() ? "" : "; ") + o.str();
        worst = std::max(worst, ratio);
    }
    if (worst < 0.0) return j;
    j.level = worst <= 1.0 ? "green" : (worst <= kRed ? "yellow" : "red");
    return j;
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
    //  Always announced as a prediction (info).  The ruler's level adds:
    //  green nothing; yellow a WARNING; red a STRONG WARNING naming where to
    //  tune; notVerified a WARNING (conventions/PredictionRuler-v1.dat).
    const RulerJudgement rj = judgeAgainstRuler(n.figures);
    const std::string rulerName = ruler() ? ruler()->lookupWordOrDefault("name", "") : std::string("the ruler");
    if (!AdvisoryLog::instance().add("provenance", "info", locus,
            "PREDICTED, not measured or fitted (" + n.file + ", " + n.group
            + "): " + (n.standing.empty() ? "" : n.standing + "; ")
            + "typical error " + (errs.empty() ? std::string("not graded") : errs)
            + "; window " + n.window
            + "; a measured or fitted record, when one arrives, wins"))
        return;
    std::string rulerLine;
    if (rj.level == "yellow")
        rulerLine = "WARNING (" + rulerName + ", yellow): typical error up to twice the ruler -- " + rj.detail;
    else if (rj.level == "red")
        rulerLine = "STRONG WARNING (" + rulerName + ", red): typical error above twice the ruler -- "
                  + rj.detail + ".  Tune it with records local to the case"
                  + (n.tune.empty() ? std::string() : ": " + n.tune);
    else if (rj.level == "notVerified")
        rulerLine = "WARNING (" + rulerName + ", not verified): nothing to check it against"
                  + (rj.detail.empty() ? std::string() : " (" + rj.detail + ")");
    if (!rulerLine.empty())
        AdvisoryLog::instance().add("provenance", "warning", locus + " (ruler)", rulerLine);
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
              << (rulerLine.empty() ? std::string() : "      " + rulerLine + ".\n")
              << "      window: " << n.window
              << " (a use outside it is announced).\n"
              << "      A measured or fitted record, when one arrives, wins."
              << (n.refuse.empty() ? "" : "  To refuse: " + n.refuse + ".")
              << "\n";
}

}} // namespace Choupo::predictedtier
