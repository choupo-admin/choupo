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
};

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
    if (!AdvisoryLog::instance().add("provenance", "warning", locus,
            "PREDICTED, not measured or fitted (" + n.file + ", " + n.group
            + "): " + (n.standing.empty() ? "" : n.standing + "; ")
            + "typical error " + (errs.empty() ? std::string("not graded") : errs)
            + "; window " + n.window
            + "; a measured or fitted record, when one arrives, wins"))
        return;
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
              << "      window: " << n.window
              << " (a use outside it is announced).\n"
              << "      A measured or fitted record, when one arrives, wins."
              << (n.refuse.empty() ? "" : "  To refuse: " + n.refuse + ".")
              << "\n";
}

}} // namespace Choupo::predictedtier
